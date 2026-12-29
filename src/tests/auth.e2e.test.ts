import type { Express } from 'express';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import request, { type Response } from 'supertest';
import { authConfig } from '../config/authConfig';
import { User } from '../models/userModel';
import { initApp } from '../server';
import { emailOfLength, registerAndLogin } from './helpers/authHelper';

// API contract: docs/features/009-auth.md, section 2.
// Needs MongoDB: initApp() connects to it.

const PASSWORD = 'S3cret-pass';

let app: Express;
let userCount = 0;

interface Credentials {
  email: string;
  username: string;
  password: string;
}

// Every test gets its own user, so tests don't depend on each other.
const newUser = (): Credentials => {
  userCount += 1;
  const name = `dana${String(userCount)}`;
  return { email: `${name}@example.com`, username: name, password: PASSWORD };
};

const register = (body: object): Promise<Response> =>
  request(app)
    .post('/auth/register')
    .send(body)
    .then((res) => res);

const login = (body: object): Promise<Response> =>
  request(app)
    .post('/auth/login')
    .send(body)
    .then((res) => res);

const getMe = (authorization?: string): Promise<Response> => {
  const req = request(app).get('/auth/me');
  if (authorization !== undefined) req.set('Authorization', authorization);
  return req.then((res) => res);
};

beforeAll(async () => {
  app = await initApp();
  // These tests delete all users, so never run them on the development database.
  if (!mongoose.connection.name.endsWith('-test')) throw new Error('Not a test database');
});

afterAll(async () => {
  await mongoose.connection.close();
});

describe('invalid input', () => {
  describe('POST /auth/register', () => {
    it.each([
      ['missing email', { email: undefined }, 'email'],
      ['malformed email', { email: 'not-an-email' }, 'email'],
      ['email of 255 characters', { email: emailOfLength(255) }, 'email'],
      ['reserved email domain', { email: 'x@deleted.invalid' }, 'email'],
      ['missing username', { username: undefined }, 'username'],
      ['username with a space', { username: 'da na' }, 'username'],
      ['missing password', { password: undefined }, 'password'],
      ['password of 7 characters', { password: 'Abc-123' }, 'password'],
      ['password without a symbol', { password: 'S3cretpass' }, 'password'],
      ['password over 72 bytes', { password: `S3cret-${'a'.repeat(66)}` }, 'password'],
      ['object instead of a string', { email: { $ne: null } }, 'email'],
    ])('returns 400 for %s', async (_name, change, field) => {
      const res = await register({ ...newUser(), ...change });
      expect(res.status).toBe(400);
      expect(res.body).toEqual({
        message: 'Invalid input',
        details: { [field]: expect.any(String) as string },
      });
    });

    it('returns 400 when there is no body', async () => {
      const res = await request(app).post('/auth/register');
      expect(res.status).toBe(400);
    });
  });

  describe('POST /auth/login', () => {
    it.each([
      ['missing email', { password: PASSWORD }],
      ['missing password', { email: 'dana@example.com' }],
      ['object instead of a string', { email: { $ne: null }, password: PASSWORD }],
    ])('returns 400 for %s', async (_name, body) => {
      const res = await login(body);
      expect(res.status).toBe(400);
    });
  });
});

describe('with a database', () => {
  beforeAll(async () => {
    await User.init(); // wait for the unique indexes
    await User.deleteMany({});
  });

  afterAll(async () => {
    await User.deleteMany({});
  });

  describe('POST /auth/register', () => {
    it('returns 201 with only the public user fields', async () => {
      const user = newUser();
      const res = await register(user);
      expect(res.status).toBe(201);
      expect(res.body).toEqual({
        _id: expect.stringMatching(/^[0-9a-f]{24}$/) as string,
        email: user.email,
        username: user.username,
        role: 'user',
      });
    });

    it('trims and lowercases the email and trims the username', async () => {
      const user = newUser();
      const res = await register({
        ...user,
        email: `  ${user.email.toUpperCase()} `,
        username: ` ${user.username} `,
      });
      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({ email: user.email, username: user.username });
    });

    it('accepts an email of 254 characters, not counting the spaces around it', async () => {
      const email = emailOfLength(254);
      const res = await register({ ...newUser(), email: `  ${email}  ` });
      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({ email });
    });

    it('ignores a role in the body', async () => {
      const res = await register({ ...newUser(), role: 'admin' });
      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({ role: 'user' });
    });

    it('returns 409 for a taken email, ignoring letter case', async () => {
      const user = newUser();
      await register(user);
      const res = await register({ ...newUser(), email: user.email.toUpperCase() });
      expect(res.status).toBe(409);
      expect(res.body).toEqual({ message: 'Email already exists' });
    });

    it('returns 409 for a taken username, ignoring letter case', async () => {
      const user = newUser();
      await register(user);
      const res = await register({ ...newUser(), username: user.username.toUpperCase() });
      expect(res.status).toBe(409);
      expect(res.body).toEqual({ message: 'Username already exists' });
    });

    it('accepts only one of two simultaneous requests for the same user', async () => {
      const user = newUser();
      const responses = await Promise.all([register(user), register(user)]);
      expect(responses.map((res) => res.status).sort()).toEqual([201, 409]);
    });

    it('stores the password as a bcrypt hash, never as typed', async () => {
      const user = newUser();
      await register(user);
      const stored = await User.findOne({ email: user.email }).select('+password').lean();
      expect(stored?.password).toMatch(/^\$2b\$10\$/);
    });
  });

  describe('POST /auth/login', () => {
    it('returns 200 with both tokens and the public user', async () => {
      const user = newUser();
      await register(user);
      const res = await login({ email: user.email, password: user.password });
      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        accessToken: expect.any(String) as string,
        refreshToken: expect.any(String) as string,
        user: {
          _id: expect.any(String) as string,
          email: user.email,
          username: user.username,
          role: 'user',
        },
      });
    });

    it('gives a different refresh token for every login', async () => {
      const user = newUser();
      await register(user);
      const first = await login({ email: user.email, password: user.password });
      const second = await login({ email: user.email, password: user.password });
      expect(first.status).toBe(200);
      expect(second.status).toBe(200);
      expect(first.body.refreshToken).not.toBe(second.body.refreshToken);
    });

    it('returns the same 401 for a wrong email and a wrong password', async () => {
      const user = newUser();
      await register(user);
      const wrongPassword = await login({ email: user.email, password: 'wrong-pass' });
      const wrongEmail = await login({ email: 'nobody@example.com', password: user.password });
      expect(wrongPassword.status).toBe(401);
      expect(wrongEmail.status).toBe(401);
      expect(wrongPassword.body).toEqual({ message: 'Invalid email or password' });
      expect(wrongEmail.body).toEqual(wrongPassword.body);
    });

    it('does not accept the right password with spaces around it', async () => {
      const user = newUser();
      await register(user);
      const res = await login({ email: user.email, password: ` ${user.password} ` });
      expect(res.status).toBe(401);
    });

    it('stores the refresh token of every login', async () => {
      const user = newUser();
      await register(user);
      const first = await login({ email: user.email, password: user.password });
      const second = await login({ email: user.email, password: user.password });
      const stored = await User.findOne({ email: user.email }).select('+refreshTokens').lean();
      expect(stored?.refreshTokens).toEqual([first.body.refreshToken, second.body.refreshToken]);
    });
  });

  describe('GET /auth/me', () => {
    it.each(['JWT', 'Bearer'])('returns 200 with only the public fields (%s)', async (scheme) => {
      const { accessToken, user } = await registerAndLogin(app);
      const res = await getMe(`${scheme} ${accessToken}`);
      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        _id: user._id,
        email: user.email,
        username: user.username,
        role: 'user',
      });
    });

    it.each([
      ['there is no Authorization header', undefined],
      ['the header has a scheme but no token', 'JWT'],
    ])('returns 401 when %s', async (_name, header) => {
      const res = await getMe(header);
      expect(res.status).toBe(401);
      expect(res.body).toEqual({ message: 'Missing access token' });
    });

    it('returns 403 for a garbage token', async () => {
      const res = await getMe('JWT not-a-token');
      expect(res.status).toBe(403);
      expect(res.body).toEqual({ message: 'Invalid or expired token' });
    });

    it('returns 403 for an expired token', async () => {
      const { user } = await registerAndLogin(app);
      // Signed as already expired, so the test doesn't have to wait.
      const expired = jwt.sign({ _id: user._id }, authConfig.accessTokenSecret, { expiresIn: -10 });
      const res = await getMe(`JWT ${expired}`);
      expect(res.status).toBe(403);
      expect(res.body).toEqual({ message: 'Invalid or expired token' });
    });

    it('returns 403 for a refresh token', async () => {
      const { refreshToken } = await registerAndLogin(app);
      const res = await getMe(`JWT ${refreshToken}`);
      expect(res.status).toBe(403);
      expect(res.body).toEqual({ message: 'Invalid or expired token' });
    });

    it('returns 401 when the user no longer exists', async () => {
      const { accessToken, user } = await registerAndLogin(app);
      await User.deleteOne({ _id: user._id });
      const res = await getMe(`JWT ${accessToken}`);
      expect(res.status).toBe(401);
      expect(res.body).toEqual({ message: 'User no longer exists' });
    });

    it('returns 401 when the user is soft-deleted', async () => {
      const { accessToken, user } = await registerAndLogin(app);
      await User.updateOne({ _id: user._id }, { deletedAt: new Date() });
      const res = await getMe(`JWT ${accessToken}`);
      expect(res.status).toBe(401);
      expect(res.body).toEqual({ message: 'User no longer exists' });
    });
  });

  describe('registerAndLogin helper', () => {
    it('logs in a different new user on every call', async () => {
      const first = await registerAndLogin(app);
      const second = await registerAndLogin(app);
      expect(first).toEqual({
        accessToken: expect.any(String) as string,
        refreshToken: expect.any(String) as string,
        user: expect.objectContaining({ role: 'user' }) as object,
      });
      expect(first.user._id).not.toBe(second.user._id);
    });
  });
});
