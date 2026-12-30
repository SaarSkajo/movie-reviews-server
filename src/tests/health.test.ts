import request from 'supertest';
import { startTestApp, stopTestApp } from './helpers/testApp';

afterAll(stopTestApp);

describe('GET /health', () => {
  it('returns 200 with status ok', async () => {
    const app = await startTestApp();
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });
});
