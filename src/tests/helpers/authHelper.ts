import { randomUUID } from 'node:crypto';
import type { Express } from 'express';
import request from 'supertest';
import type { LoginResult } from '../../types/auth';

// Creates a new user through the API and logs in, for tests of protected routes:
//   const { accessToken, user } = await registerAndLogin(app);
//   request(app).post('/movies').set('Authorization', `JWT ${accessToken}`)
export const registerAndLogin = async (app: Express): Promise<LoginResult> => {
  const username = `user-${randomUUID().slice(0, 13)}`;
  const credentials = { email: `${username}@example.com`, password: 'S3cret-pass' };

  // expect() makes a failed setup stop here, not later in the test that needed the user.
  await request(app)
    .post('/auth/register')
    .send({ ...credentials, username })
    .expect(201);
  const res = await request(app).post('/auth/login').send(credentials).expect(200);
  return res.body as LoginResult;
};
