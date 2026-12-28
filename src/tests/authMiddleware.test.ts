import express, { type Request, type Response } from 'express';
import request from 'supertest';
import { authMiddleware } from '../middlewares/authMiddleware';
import { errorHandler } from '../middlewares/errorHandler';
import * as authService from '../services/authService';
import * as userService from '../services/userService';
import type { PublicUser } from '../types/auth';

jest.mock('../services/authService');
jest.mock('../services/userService');

const verifyMock = jest.mocked(authService.verifyAccessToken);
const findMock = jest.mocked(userService.findActiveById);

const user: PublicUser = {
  _id: '6766f0a1c2d3e4f5a6b7c8d9',
  email: 'dana@example.com',
  username: 'dana',
  role: 'user',
};

// Stands in for any protected route: it runs only if the middleware calls next().
const handler = jest.fn((req: Request, res: Response) => {
  res.status(200).json(req.user);
});

const app = express();
app.get('/protected', authMiddleware, handler);
app.use(errorHandler);

let consoleError: jest.SpyInstance;

beforeEach(() => {
  jest.clearAllMocks();
  verifyMock.mockReturnValue({ _id: user._id });
  findMock.mockResolvedValue(user);
  consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);
});

afterEach(() => {
  consoleError.mockRestore();
});

it.each(['JWT', 'Bearer'])('sets req.user and continues once (%s)', async (scheme) => {
  const res = await request(app).get('/protected').set('Authorization', `${scheme} the-token`);
  expect(res.status).toBe(200);
  expect(res.body).toEqual(user);
  expect(verifyMock).toHaveBeenCalledWith('the-token');
  expect(findMock).toHaveBeenCalledWith(user._id);
  expect(handler).toHaveBeenCalledTimes(1);
});

it.each([
  ['no header', undefined],
  ['an empty header', ''],
  ['a scheme without a token', 'JWT'],
  ['a scheme followed by a space', 'JWT '],
])('returns 401 for %s, without checking anything', async (_name, header) => {
  const req = request(app).get('/protected');
  if (header !== undefined) req.set('Authorization', header);
  const res = await req;
  expect(res.status).toBe(401);
  expect(res.body).toEqual({ message: 'Missing access token' });
  expect(verifyMock).not.toHaveBeenCalled();
  expect(handler).not.toHaveBeenCalled();
});

it('returns 403 for an invalid token, without looking for the user', async () => {
  verifyMock.mockReturnValue(null);
  const res = await request(app).get('/protected').set('Authorization', 'JWT bad');
  expect(res.status).toBe(403);
  expect(res.body).toEqual({ message: 'Invalid or expired token' });
  expect(findMock).not.toHaveBeenCalled();
  expect(handler).not.toHaveBeenCalled();
});

it('returns 401 when the user is deleted or missing', async () => {
  findMock.mockResolvedValue(null);
  const res = await request(app).get('/protected').set('Authorization', 'JWT the-token');
  expect(res.status).toBe(401);
  expect(res.body).toEqual({ message: 'User no longer exists' });
  expect(handler).not.toHaveBeenCalled();
});

it('returns a generic 500 when the database fails', async () => {
  findMock.mockRejectedValue(new Error('db host 10.0.0.1 is down'));
  const res = await request(app).get('/protected').set('Authorization', 'JWT the-token');
  expect(res.status).toBe(500);
  expect(res.body).toEqual({ message: 'Internal server error' });
  expect(handler).not.toHaveBeenCalled();
});
