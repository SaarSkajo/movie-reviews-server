import express from 'express';
import request, { type Response } from 'supertest';
import { errorHandler } from '../middlewares/errorHandler';
import { userRouter } from '../routes/userRoutes';
import * as authService from '../services/authService';
import * as userService from '../services/userService';
import type { PublicUser } from '../types/auth';

jest.mock('../services/authService');
// Mock only the service functions; the real error classes are needed for `instanceof`.
jest.mock('../services/userService', () => ({
  ...jest.requireActual<typeof userService>('../services/userService'),
  findActiveById: jest.fn(),
  listActive: jest.fn(),
  softDelete: jest.fn(),
}));

const verifyMock = jest.mocked(authService.verifyAccessToken);
const findMock = jest.mocked(userService.findActiveById);
const listMock = jest.mocked(userService.listActive);
const deleteMock = jest.mocked(userService.softDelete);

const admin: PublicUser = {
  _id: '6766f0a1c2d3e4f5a6b7c8d9',
  email: 'admin@example.com',
  username: 'admin',
  role: 'admin',
};
const TARGET_ID = '507f1f77bcf86cd799439011';

// Only the user router, so this suite never needs a database.
const app = express();
app.use('/users', userRouter);
app.use(errorHandler);

const send = (method: 'get' | 'delete', path: string): Promise<Response> =>
  request(app)
    [method](path)
    .set('Authorization', 'JWT the-token')
    .then((res) => res);

let consoleError: jest.SpyInstance;

beforeEach(() => {
  jest.resetAllMocks();
  verifyMock.mockReturnValue({ _id: admin._id });
  findMock.mockResolvedValue(admin);
  consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);
});

afterEach(() => {
  consoleError.mockRestore();
});

describe('list', () => {
  it('passes the paging to the service and returns its page', async () => {
    const page = { items: [admin], total: 11, page: 2, limit: 10 };
    listMock.mockResolvedValue(page);
    const res = await send('get', '/users?page=2&limit=10');
    expect(res.status).toBe(200);
    expect(res.body).toEqual(page);
    expect(listMock).toHaveBeenCalledWith({ page: 2, limit: 10 });
  });

  it('returns 400 with details and does not call the service', async () => {
    const res = await send('get', '/users?limit=101');
    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      message: 'Invalid input',
      details: { limit: expect.any(String) as string },
    });
    expect(listMock).not.toHaveBeenCalled();
  });
});

describe('remove', () => {
  it('passes the id and the logged-in admin to the service and returns 204', async () => {
    deleteMock.mockResolvedValue(undefined);
    const res = await send('delete', `/users/${TARGET_ID}`);
    expect(res.status).toBe(204);
    expect(res.text).toBe('');
    expect(deleteMock).toHaveBeenCalledWith(TARGET_ID, admin._id);
  });

  it('returns 400 for a malformed id and does not call the service', async () => {
    const res = await send('delete', '/users/not-an-id');
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ message: 'Invalid user id' });
    expect(deleteMock).not.toHaveBeenCalled();
  });

  it.each<[number, string, Error]>([
    [404, 'User not found', new userService.UserNotFoundError()],
    [403, "You can't delete your own account", new userService.SelfDeleteError()],
  ])('returns %i "%s"', async (status, message, error) => {
    deleteMock.mockRejectedValue(error);
    const res = await send('delete', `/users/${TARGET_ID}`);
    expect(res.status).toBe(status);
    expect(res.body).toEqual({ message });
  });
});

describe.each([
  ['get', '/users', listMock],
  ['delete', `/users/${TARGET_ID}`, deleteMock],
] as const)('%s %s', (method, path, serviceMock) => {
  it('returns a generic 500 for an unexpected error', async () => {
    serviceMock.mockRejectedValue(new Error('db host 10.0.0.1 is down'));
    const res = await send(method, path);
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ message: 'Internal server error' });
  });

  it('returns 401 without a token and does not call the service', async () => {
    const res = await request(app)[method](path);
    expect(res.status).toBe(401);
    expect(serviceMock).not.toHaveBeenCalled();
  });

  it('returns 403 to a normal user and does not call the service', async () => {
    findMock.mockResolvedValue({ ...admin, role: 'user' });
    const res = await send(method, path);
    expect(res.status).toBe(403);
    expect(res.body).toEqual({ message: 'Admin access required' });
    expect(serviceMock).not.toHaveBeenCalled();
  });
});
