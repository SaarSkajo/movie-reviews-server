import express, { type NextFunction, type Request, type Response } from 'express';
import request from 'supertest';
import { errorHandler } from '../middlewares/errorHandler';
import { requireAdmin } from '../middlewares/requireAdmin';
import type { PublicUser, UserRole } from '../types/auth';

const userWithRole = (role: UserRole): PublicUser => ({
  _id: '6766f0a1c2d3e4f5a6b7c8d9',
  email: 'dana@example.com',
  username: 'dana',
  role,
});

// Stands in for any admin route: it runs only if the middleware calls next().
const handler = jest.fn((_req: Request, res: Response) => {
  res.status(200).json({ reached: true });
});

// The first middleware stands in for authMiddleware, which sets req.user.
const appFor = (user?: PublicUser): express.Express => {
  const app = express();
  app.use((req: Request, _res: Response, next: NextFunction) => {
    if (user) req.user = user;
    next();
  });
  app.get('/admin', requireAdmin, handler);
  app.use(errorHandler);
  return app;
};

beforeEach(() => {
  jest.clearAllMocks();
});

it('lets an admin through', async () => {
  const res = await request(appFor(userWithRole('admin'))).get('/admin');
  expect(res.status).toBe(200);
  expect(handler).toHaveBeenCalledTimes(1);
});

it('returns 403 to a normal user', async () => {
  const res = await request(appFor(userWithRole('user'))).get('/admin');
  expect(res.status).toBe(403);
  expect(res.body).toEqual({ message: 'Admin access required' });
  expect(handler).not.toHaveBeenCalled();
});

it('returns a generic 500, and lets nobody through, on a route that is missing authMiddleware', async () => {
  const consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  const res = await request(appFor()).get('/admin');
  consoleError.mockRestore();
  expect(res.status).toBe(500);
  expect(res.body).toEqual({ message: 'Internal server error' });
  expect(handler).not.toHaveBeenCalled();
});
