import mongoose from 'mongoose';
import request from 'supertest';
import { initApp } from '../server';

afterAll(async () => {
  await mongoose.connection.close();
});

describe('GET /health', () => {
  it('returns 200 with status ok', async () => {
    const app = await initApp();
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });
});
