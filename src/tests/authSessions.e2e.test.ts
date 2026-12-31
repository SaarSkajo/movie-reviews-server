import { setTimeout as wait } from 'node:timers/promises';
import type { Express } from 'express';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import request, { type Response } from 'supertest';
import { authConfig } from '../config/authConfig';
import { User } from '../models/userModel';
import { initApp } from '../server';
import type { LoginResult } from '../types/auth';
import { registerAndLogin, TEST_PASSWORD } from './helpers/authHelper';

// API contract of refresh and logout: docs/features/010-auth-sessions-and-permissions.md, section 2.
// Needs MongoDB: initApp() connects to it.

const FORBIDDEN = { message: 'Invalid or expired token' };

let app: Express;

const post = (path: string, body: object): Promise<Response> =>
  request(app)
    .post(path)
    .send(body)
    .then((res) => res);

const refresh = (refreshToken: unknown): Promise<Response> =>
  post('/auth/refreshToken', { refreshToken });

const logout = (refreshToken: unknown): Promise<Response> => post('/auth/logout', { refreshToken });

const getMe = (accessToken: string): Promise<Response> =>
  request(app)
    .get('/auth/me')
    .set('Authorization', `JWT ${accessToken}`)
    .then((res) => res);

// Logs an existing user in again, as if from another device.
const loginAgain = async (email: string): Promise<LoginResult> => {
  const res = await post('/auth/login', { email, password: TEST_PASSWORD });
  expect(res.status).toBe(200);
  return res.body as LoginResult;
};

const storedTokens = async (userId: string): Promise<string[] | undefined> => {
  const user = await User.findById(userId).select('+refreshTokens').lean();
  return user?.refreshTokens;
};

// Signed as already expired, so the test doesn't have to wait.
const expiredRefreshToken = (userId: string): string =>
  jwt.sign({ _id: userId }, authConfig.refreshTokenSecret, { expiresIn: -10 });

beforeAll(async () => {
  app = await initApp();
  // These tests delete all users, so never run them on the development database.
  if (!mongoose.connection.name.endsWith('-test')) throw new Error('Not a test database');
  await User.deleteMany({});
});

afterAll(async () => {
  await User.deleteMany({});
  await mongoose.connection.close();
});

describe('POST /auth/refreshToken', () => {
  it('returns 200 with a new pair of tokens that work', async () => {
    const { refreshToken, user } = await registerAndLogin(app);
    const first = await refresh(refreshToken);
    expect(first.status).toBe(200);
    expect(first.body).toEqual({
      accessToken: expect.any(String) as string,
      refreshToken: expect.any(String) as string,
    });
    expect(first.body.refreshToken).not.toBe(refreshToken);

    const me = await getMe(String(first.body.accessToken));
    expect(me.status).toBe(200);
    expect(me.body).toEqual(user);
    const second = await refresh(first.body.refreshToken);
    expect(second.status).toBe(200);
  });

  it(
    'lets a user continue after the access token expires',
    async () => {
      const { accessToken, refreshToken } = await registerAndLogin(app);
      await wait(authConfig.accessTokenSeconds * 1000 + 100);
      const expired = await getMe(accessToken);
      expect(expired.status).toBe(403);

      const res = await refresh(refreshToken);
      expect(res.status).toBe(200);
      const me = await getMe(String(res.body.accessToken));
      expect(me.status).toBe(200);
    },
    authConfig.accessTokenSeconds * 1000 + 10000,
  );

  it('replaces only the used token, so other devices stay logged in', async () => {
    const phone = await registerAndLogin(app);
    const laptop = await loginAgain(phone.user.email);
    const res = await refresh(phone.refreshToken);
    expect(res.status).toBe(200);
    const stored = await storedTokens(phone.user._id);
    expect(stored).toHaveLength(2);
    expect(stored).toEqual(expect.arrayContaining([res.body.refreshToken, laptop.refreshToken]));
  });

  it('logs out every device when a token is used twice', async () => {
    const phone = await registerAndLogin(app);
    const laptop = await loginAgain(phone.user.email);
    const renewed = await refresh(phone.refreshToken);
    expect(renewed.status).toBe(200);

    const reused = await refresh(phone.refreshToken);
    expect(reused.status).toBe(403);
    expect(reused.body).toEqual(FORBIDDEN);
    await expect(storedTokens(phone.user._id)).resolves.toEqual([]);

    const newest = await refresh(renewed.body.refreshToken);
    expect(newest.status).toBe(403);
    const otherDevice = await refresh(laptop.refreshToken);
    expect(otherDevice.status).toBe(403);
  });

  it('accepts only one of two simultaneous requests with the same token', async () => {
    const { refreshToken, user } = await registerAndLogin(app);
    const responses = await Promise.all([refresh(refreshToken), refresh(refreshToken)]);
    expect(responses.map((res) => res.status).sort()).toEqual([200, 403]);
    await expect(storedTokens(user._id)).resolves.toEqual([]); // the second one counts as reuse
  });

  it('removes expired tokens from the database', async () => {
    const { refreshToken, user } = await registerAndLogin(app);
    await User.updateOne(
      { _id: user._id },
      { $push: { refreshTokens: expiredRefreshToken(user._id) } },
    );
    const res = await refresh(refreshToken);
    expect(res.status).toBe(200);
    await expect(storedTokens(user._id)).resolves.toEqual([res.body.refreshToken]);
  });
});

describe('POST /auth/logout', () => {
  it('returns 204 and logs out only this device', async () => {
    const phone = await registerAndLogin(app);
    const laptop = await loginAgain(phone.user.email);
    const res = await logout(phone.refreshToken);
    expect(res.status).toBe(204);
    expect(res.text).toBe('');
    await expect(storedTokens(phone.user._id)).resolves.toEqual([laptop.refreshToken]);
  });

  it('makes the token useless for a refresh', async () => {
    const { refreshToken } = await registerAndLogin(app);
    const loggedOut = await logout(refreshToken);
    expect(loggedOut.status).toBe(204);
    const res = await refresh(refreshToken);
    expect(res.status).toBe(403);
    expect(res.body).toEqual(FORBIDDEN);
  });

  it('logs out every device when the token was already used', async () => {
    const phone = await registerAndLogin(app);
    await loginAgain(phone.user.email);
    const renewed = await refresh(phone.refreshToken);
    expect(renewed.status).toBe(200);
    const res = await logout(phone.refreshToken);
    expect(res.status).toBe(403);
    expect(res.body).toEqual(FORBIDDEN);
    await expect(storedTokens(phone.user._id)).resolves.toEqual([]);
  });
});

describe.each(['/auth/refreshToken', '/auth/logout'])('POST %s with a bad token', (path) => {
  it.each([
    ['missing', {}],
    ['empty', { refreshToken: '' }],
    ['an object', { refreshToken: { $ne: null } }],
  ])('returns 400 when the token is %s', async (_name, body) => {
    const res = await post(path, body);
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ message: 'Invalid input', details: { refreshToken: 'Required' } });
  });

  it('returns 400 when there is no body', async () => {
    const res = await request(app).post(path);
    expect(res.status).toBe(400);
  });

  // We can't trust whose token it is, so nobody may be logged out because of it.
  it.each([
    ['garbage', () => 'not-a-token'],
    ['expired', (login: LoginResult) => expiredRefreshToken(login.user._id)],
    ['an access token', (login: LoginResult) => login.accessToken],
    [
      'signed with another secret',
      (login: LoginResult) => jwt.sign({ _id: login.user._id }, 'other-secret'),
    ],
  ])('returns 403 and logs nobody out when the token is %s', async (_name, badToken) => {
    const login = await registerAndLogin(app);
    const res = await post(path, { refreshToken: badToken(login) });
    expect(res.status).toBe(403);
    expect(res.body).toEqual(FORBIDDEN);
    await expect(storedTokens(login.user._id)).resolves.toEqual([login.refreshToken]);
  });

  it('returns 403 when the user is soft-deleted', async () => {
    const { refreshToken, user } = await registerAndLogin(app);
    await User.updateOne({ _id: user._id }, { deletedAt: new Date() });
    const res = await post(path, { refreshToken });
    expect(res.status).toBe(403);
    expect(res.body).toEqual(FORBIDDEN);
  });
});
