import type { Express } from 'express';
import mongoose from 'mongoose';
import request from 'supertest';
import { initApp } from '../server';

let app: Express;

beforeAll(async () => {
  app = await initApp();
});

afterAll(async () => {
  await mongoose.connection.close();
});

describe('malformed JSON', () => {
  it.each(['/auth/register', '/auth/login', '/movies'])(
    'POST %s returns 400 without details, and does not log the body',
    async (path) => {
      const logged = jest.spyOn(console, 'error').mockImplementation(() => undefined);
      const res = await request(app)
        .post(path)
        .set('Content-Type', 'application/json')
        .send('{"password":"S3cret-pass"');
      const calls = logged.mock.calls.length;
      logged.mockRestore();

      expect(res.status).toBe(400);
      expect(res.body).toEqual({ message: 'Malformed JSON' });
      expect(calls).toBe(0);
    },
  );
});
