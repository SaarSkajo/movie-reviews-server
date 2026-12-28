import express, { type Express } from 'express';
import request from 'supertest';
import { errorHandler } from '../middlewares/errorHandler';

// A small app without a database, with routes that fail on purpose.
const buildApp = (): Express => {
  const app = express();
  app.use(express.json({ limit: '1kb' }));
  app.post('/unexpected', () => {
    throw Object.assign(new Error('secret detail'), { body: 'S3cret-pass' });
  });
  app.get('/items/:id', (_req, res) => {
    res.sendStatus(200);
  });
  app.use(errorHandler);
  return app;
};

let logged: jest.SpyInstance;

beforeEach(() => {
  logged = jest.spyOn(console, 'error').mockImplementation(() => undefined);
});

afterEach(() => {
  logged.mockRestore();
});

describe('errorHandler', () => {
  it('returns 400 for malformed JSON and logs nothing', async () => {
    const res = await request(buildApp())
      .post('/unexpected')
      .set('Content-Type', 'application/json')
      .send('{"password":"S3cret-pass"');
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ message: 'Malformed JSON' });
    expect(logged).not.toHaveBeenCalled();
  });

  it('returns a generic 500 and logs the error without the request body', async () => {
    const res = await request(buildApp()).post('/unexpected').send({ password: 'S3cret-pass' });
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ message: 'Internal server error' });
    expect(logged).toHaveBeenCalledTimes(1);
    const output = JSON.stringify(logged.mock.calls);
    expect(output).toContain('secret detail');
    expect(output).not.toContain('S3cret-pass');
  });

  it('keeps the status of other client errors, without internal details', async () => {
    const badUrl = await request(buildApp()).get('/items/%zz');
    expect(badUrl.status).toBe(400);
    expect(badUrl.body).toEqual({ message: 'Invalid request' });

    const tooLarge = await request(buildApp())
      .post('/unexpected')
      .send({ text: 'a'.repeat(2000) });
    expect(tooLarge.status).toBe(413);
    expect(tooLarge.body).toEqual({ message: 'Invalid request' });
    expect(logged).not.toHaveBeenCalled();
  });
});
