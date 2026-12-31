import { inspect } from 'node:util';
import express from 'express';
import request from 'supertest';
import * as authController from '../controllers/authController';
import { errorHandler } from '../middlewares/errorHandler';
import { authRouter } from '../routes/authRoutes';
import * as authService from '../services/authService';
import * as userService from '../services/userService';
import type { PublicUser } from '../types/auth';

// Mock only the service functions; the real error classes are needed for `instanceof`.
jest.mock('../services/authService', () => ({
  ...jest.requireActual<typeof authService>('../services/authService'),
  register: jest.fn(),
  login: jest.fn(),
  refresh: jest.fn(),
  logout: jest.fn(),
  verifyAccessToken: jest.fn(),
}));
jest.mock('../services/userService');

const registerMock = jest.mocked(authService.register);
const loginMock = jest.mocked(authService.login);
const refreshMock = jest.mocked(authService.refresh);
const logoutMock = jest.mocked(authService.logout);
const verifyMock = jest.mocked(authService.verifyAccessToken);
const findMock = jest.mocked(userService.findActiveById);

// Only the auth router, so this suite never needs a database.
const app = express();
app.use(express.json());
app.use('/auth', authRouter);
app.use(errorHandler);

const user: PublicUser = {
  _id: '6766f0a1c2d3e4f5a6b7c8d9',
  email: 'dana@example.com',
  username: 'dana',
  role: 'user',
};
const registerBody = { email: 'dana@example.com', username: 'dana', password: 'S3cret-pass' };
const loginBody = { email: 'dana@example.com', password: 'S3cret-pass' };

let consoleError: jest.SpyInstance;

beforeEach(() => {
  jest.resetAllMocks();
  consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);
});

afterEach(() => {
  consoleError.mockRestore();
});

describe('register', () => {
  it('passes the validated input to the service and returns 201', async () => {
    registerMock.mockResolvedValue(user);
    const res = await request(app)
      .post('/auth/register')
      .send({
        ...registerBody,
        email: ' Dana@Example.com ',
        password: ' S3cret!  ',
        role: 'admin',
      });
    expect(res.status).toBe(201);
    expect(res.body).toEqual(user);
    expect(registerMock).toHaveBeenCalledWith({ ...registerBody, password: ' S3cret!  ' });
  });

  it('returns 400 with details and does not call the service', async () => {
    const res = await request(app)
      .post('/auth/register')
      .send({ ...registerBody, username: 'x' });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      message: 'Invalid input',
      details: { username: expect.any(String) as string },
    });
    expect(registerMock).not.toHaveBeenCalled();
  });

  it('returns 400 when there is no body', async () => {
    const res = await request(app).post('/auth/register');
    expect(res.status).toBe(400);
  });

  it.each([
    ['email', 'Email already exists'],
    ['username', 'Username already exists'],
  ] as const)('returns 409 for a duplicate %s', async (field, message) => {
    registerMock.mockRejectedValue(new authService.DuplicateUserError(field));
    const res = await request(app).post('/auth/register').send(registerBody);
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ message });
  });

  it('returns a generic 500 for an unexpected error', async () => {
    registerMock.mockRejectedValue(new Error('db host 10.0.0.1 is down'));
    const res = await request(app).post('/auth/register').send(registerBody);
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ message: 'Internal server error' });
    expect(consoleError).toHaveBeenCalled();
  });
});

describe('login', () => {
  it('returns 200 with the tokens and user', async () => {
    const result = { accessToken: 'access', refreshToken: 'refresh', user };
    loginMock.mockResolvedValue(result);
    const res = await request(app).post('/auth/login').send(loginBody);
    expect(res.status).toBe(200);
    expect(res.body).toEqual(result);
    expect(loginMock).toHaveBeenCalledWith(loginBody);
  });

  it('returns 400 and does not call the service when a field is missing', async () => {
    const res = await request(app).post('/auth/login').send({ email: loginBody.email });
    expect(res.status).toBe(400);
    expect(loginMock).not.toHaveBeenCalled();
  });

  it('returns 401 for invalid credentials', async () => {
    loginMock.mockRejectedValue(new authService.InvalidCredentialsError());
    const res = await request(app).post('/auth/login').send(loginBody);
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ message: 'Invalid email or password' });
  });

  it('returns a generic 500 for an unexpected error', async () => {
    loginMock.mockRejectedValue(new Error('db host 10.0.0.1 is down'));
    const res = await request(app).post('/auth/login').send(loginBody);
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ message: 'Internal server error' });
  });
});

describe('refreshToken', () => {
  it('returns 200 with the new pair of tokens', async () => {
    const pair = { accessToken: 'new-access', refreshToken: 'new-refresh' };
    refreshMock.mockResolvedValue(pair);
    const res = await request(app).post('/auth/refreshToken').send({ refreshToken: 'old' });
    expect(res.status).toBe(200);
    expect(res.body).toEqual(pair);
    expect(refreshMock).toHaveBeenCalledWith('old');
  });
});

describe('logout', () => {
  it('returns 204 without a body', async () => {
    logoutMock.mockResolvedValue(undefined);
    const res = await request(app).post('/auth/logout').send({ refreshToken: 'old' });
    expect(res.status).toBe(204);
    expect(res.text).toBe('');
    expect(logoutMock).toHaveBeenCalledWith('old');
  });
});

describe.each([
  ['/auth/refreshToken', refreshMock],
  ['/auth/logout', logoutMock],
] as const)('errors of %s', (path, serviceMock) => {
  it('returns 400 and does not call the service when the token is missing', async () => {
    const res = await request(app).post(path).send({});
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ message: 'Invalid input', details: { refreshToken: 'Required' } });
    expect(serviceMock).not.toHaveBeenCalled();
  });

  it('returns 403 when the service refuses the token', async () => {
    serviceMock.mockRejectedValue(new authService.InvalidRefreshTokenError());
    const res = await request(app).post(path).send({ refreshToken: 'old' });
    expect(res.status).toBe(403);
    expect(res.body).toEqual({ message: 'Invalid or expired token' });
  });

  it('returns a generic 500 for an unexpected error, and never logs the token', async () => {
    // Database errors can carry the query, and with it the token.
    const error = Object.assign(new Error('db is down'), { query: 'secret-token' });
    serviceMock.mockRejectedValue(error);
    const res = await request(app).post(path).send({ refreshToken: 'secret-token' });
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ message: 'Internal server error' });
    expect(consoleError).toHaveBeenCalledTimes(1);
    expect(inspect(consoleError.mock.calls)).not.toContain('secret-token');
  });
});

describe('me', () => {
  it('returns 200 with the user that authMiddleware loaded', async () => {
    verifyMock.mockReturnValue({ _id: user._id });
    findMock.mockResolvedValue(user);
    const res = await request(app).get('/auth/me').set('Authorization', 'JWT the-token');
    expect(res.status).toBe(200);
    expect(res.body).toEqual(user);
  });

  it('returns a generic 500 on a route that is missing authMiddleware', async () => {
    const unprotectedApp = express();
    unprotectedApp.get('/me', authController.me);
    unprotectedApp.use(errorHandler);
    const res = await request(unprotectedApp).get('/me');
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ message: 'Internal server error' });
  });

  it('is protected: returns 401 without a token', async () => {
    const res = await request(app).get('/auth/me');
    expect(res.status).toBe(401);
  });
});
