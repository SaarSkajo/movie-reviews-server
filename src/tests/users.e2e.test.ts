import type { Express } from 'express';
import request, { type Response } from 'supertest';
import { User } from '../models/userModel';
import type { PublicUser } from '../types/auth';
import { loginAsAdmin, registerAndLogin, TEST_PASSWORD } from './helpers/authHelper';
import { startTestApp, stopTestApp, UNKNOWN_ID } from './helpers/testApp';

// API contract of the admin routes: docs/features/010-auth-sessions-and-permissions.md, section 2 (PR 2).
// Needs MongoDB.

const ADMIN_ONLY = { message: 'Admin access required' };
const NOT_FOUND = { message: 'User not found' };

let app: Express;

const send = (method: 'get' | 'delete', path: string, accessToken: string): Promise<Response> =>
  request(app)
    [method](path)
    .set('Authorization', `JWT ${accessToken}`)
    .then((res) => res);

const listUsers = (accessToken: string, query = ''): Promise<Response> =>
  send('get', `/users${query}`, accessToken);

const deleteUser = (accessToken: string, id: string): Promise<Response> =>
  send('delete', `/users/${id}`, accessToken);

// Saves a user directly: faster than registering, and the test chooses the creation time.
const saveUser = async (
  username: string,
  createdAt: Date,
  deletedAt?: Date,
): Promise<PublicUser> => {
  const email = `${username}@example.com`;
  const user = await User.create({
    email,
    username,
    password: 'bcrypt-hash',
    refreshTokens: ['private-token'],
    createdAt,
    ...(deletedAt && { deletedAt }),
  });
  return { _id: user._id.toString(), email, username, role: 'user' };
};

const isActive = async (_id: string): Promise<boolean> =>
  (await User.exists({ _id, deletedAt: { $exists: false } })) !== null;

beforeAll(async () => {
  app = await startTestApp();
});

beforeEach(async () => {
  await User.deleteMany({});
});

afterAll(async () => {
  await User.deleteMany({});
  await stopTestApp();
});

describe.each([
  ['get', '/users'],
  ['delete', `/users/${UNKNOWN_ID}`],
] as const)('%s %s without admin rights', (method, path) => {
  it('returns 401 to a guest', async () => {
    const res = await request(app)[method](path);
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ message: 'Missing access token' });
  });

  it('returns 403 for a bad token', async () => {
    const res = await send(method, path, 'not-a-token');
    expect(res.status).toBe(403);
    expect(res.body).toEqual({ message: 'Invalid or expired token' });
  });

  it('returns 403 to a normal user', async () => {
    const { accessToken } = await registerAndLogin(app);
    const res = await send(method, path, accessToken);
    expect(res.status).toBe(403);
    expect(res.body).toEqual(ADMIN_ONLY);
  });
});

// The role is checked before the input, so a normal user learns nothing about which ids exist.
describe('a normal user with other input', () => {
  it.each([
    ['get', '/users?page=0'],
    ['delete', '/users/not-an-id'],
  ] as const)('gets 403, not 400: %s %s', async (method, path) => {
    const { accessToken } = await registerAndLogin(app);
    const res = await send(method, path, accessToken);
    expect(res.status).toBe(403);
    expect(res.body).toEqual(ADMIN_ONLY);
  });

  it("can't delete an existing user", async () => {
    const { accessToken } = await registerAndLogin(app);
    const target = await saveUser('dana', new Date());
    const res = await deleteUser(accessToken, target._id);
    expect(res.status).toBe(403);
    expect(res.body).toEqual(ADMIN_ONLY);
    await expect(isActive(target._id)).resolves.toBe(true);
  });
});

describe('GET /users', () => {
  it('returns active users, newest first, with only their public fields', async () => {
    const { accessToken, user: admin } = await loginAsAdmin(app);
    const oldest = await saveUser('oldest', new Date('2020-01-01'));
    const newer = await saveUser('newer', new Date('2022-01-01'));
    await saveUser('gone', new Date('2021-01-01'), new Date());

    const res = await listUsers(accessToken);
    expect(res.status).toBe(200);
    // toEqual on the whole body also proves that no private field is returned.
    expect(res.body).toEqual({ items: [admin, newer, oldest], total: 3, page: 1, limit: 20 });
  });

  it('splits the list into pages without repeating or skipping a user', async () => {
    const { accessToken, user: admin } = await loginAsAdmin(app);
    // Created at the same moment, so only the second sort field (_id) decides their order.
    const sameTime = new Date('2020-01-01');
    const first = await saveUser('first', sameTime);
    const second = await saveUser('second', sameTime);

    const page1 = await listUsers(accessToken, '?page=1&limit=2');
    expect(page1.status).toBe(200);
    expect(page1.body).toEqual({ items: [admin, second], total: 3, page: 1, limit: 2 });
    const page2 = await listUsers(accessToken, '?page=2&limit=2');
    expect(page2.body).toEqual({ items: [first], total: 3, page: 2, limit: 2 });
  });

  it('returns an empty list for a page past the end', async () => {
    const { accessToken } = await loginAsAdmin(app);
    const res = await listUsers(accessToken, '?page=5');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ items: [], total: 1, page: 5, limit: 20 });
  });

  it('accepts the highest limit, 100', async () => {
    const { accessToken } = await loginAsAdmin(app);
    const res = await listUsers(accessToken, '?limit=100');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ limit: 100 });
  });

  it.each([
    ['page', 'page=0'],
    ['page', 'page=-1'],
    ['page', 'page=1.5'],
    ['page', 'page=abc'],
    ['page', 'page='],
    ['page', 'page=1&page=2'],
    ['page', 'page=99999999999999999999'],
    ['limit', 'limit=0'],
    ['limit', 'limit=abc'],
    ['limit', 'limit=101'],
  ])('returns 400 naming %s for ?%s', async (field, query) => {
    const { accessToken } = await loginAsAdmin(app);
    const res = await listUsers(accessToken, `?${query}`);
    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      message: 'Invalid input',
      details: { [field]: expect.any(String) as string },
    });
  });
});

describe('DELETE /users/:id', () => {
  it('returns 204 and locks the user out everywhere', async () => {
    const admin = await loginAsAdmin(app);
    const target = await registerAndLogin(app);
    const res = await deleteUser(admin.accessToken, target.user._id);
    expect(res.status).toBe(204);
    expect(res.text).toBe('');

    const me = await send('get', '/auth/me', target.accessToken);
    expect(me.status).toBe(401);
    const refreshed = await request(app)
      .post('/auth/refreshToken')
      .send({ refreshToken: target.refreshToken });
    expect(refreshed.status).toBe(403);
    const login = await request(app)
      .post('/auth/login')
      .send({ email: target.user.email, password: TEST_PASSWORD });
    expect(login.status).toBe(401);
  });

  it('returns 404 the second time', async () => {
    const { accessToken } = await loginAsAdmin(app);
    const target = await saveUser('dana', new Date());
    const first = await deleteUser(accessToken, target._id);
    expect(first.status).toBe(204);
    const second = await deleteUser(accessToken, target._id);
    expect(second.status).toBe(404);
    expect(second.body).toEqual(NOT_FOUND);
  });

  it('frees the email and username for a new registration', async () => {
    const { accessToken } = await loginAsAdmin(app);
    const target = await saveUser('dana', new Date());
    const deleted = await deleteUser(accessToken, target._id);
    expect(deleted.status).toBe(204);

    const res = await request(app)
      .post('/auth/register')
      .send({ email: target.email, username: target.username, password: TEST_PASSWORD });
    expect(res.status).toBe(201);
    expect(res.body).not.toMatchObject({ _id: target._id });
  });

  it.each([
    ['as is', (id: string) => id],
    ['in uppercase', (id: string) => id.toUpperCase()],
  ])("returns 403 for the admin's own id, %s", async (_name, change) => {
    const { accessToken, user } = await loginAsAdmin(app);
    const res = await deleteUser(accessToken, change(user._id));
    expect(res.status).toBe(403);
    expect(res.body).toEqual({ message: "You can't delete your own account" });
    await expect(isActive(user._id)).resolves.toBe(true);
  });

  it('lets an admin delete another admin', async () => {
    const { accessToken } = await loginAsAdmin(app);
    const other = await loginAsAdmin(app);
    const res = await deleteUser(accessToken, other.user._id);
    expect(res.status).toBe(204);
    await expect(isActive(other.user._id)).resolves.toBe(false);
  });

  it('returns 400 for a malformed id', async () => {
    const { accessToken } = await loginAsAdmin(app);
    const res = await deleteUser(accessToken, 'not-an-id');
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ message: 'Invalid user id' });
  });

  it('returns 404 for an unknown id', async () => {
    const { accessToken } = await loginAsAdmin(app);
    const res = await deleteUser(accessToken, UNKNOWN_ID);
    expect(res.status).toBe(404);
    expect(res.body).toEqual(NOT_FOUND);
  });
});
