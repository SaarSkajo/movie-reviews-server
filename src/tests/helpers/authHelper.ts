import { randomUUID } from 'node:crypto';
import type { Express } from 'express';
import request from 'supertest';
import { User } from '../../models/userModel';
import type { LoginResult } from '../../types/auth';

// The password of every user that registerAndLogin creates.
export const TEST_PASSWORD = 'S3cret-pass';

// A valid email of exactly this many characters, for testing the length limit.
export const emailOfLength = (length: number): string => '@example.com'.padStart(length, 'a');

// Creates a new user through the API and logs in, for tests of protected routes:
//   const { accessToken, user } = await registerAndLogin(app);
//   request(app).post('/movies').set('Authorization', `JWT ${accessToken}`)
export const registerAndLogin = async (app: Express): Promise<LoginResult> => {
  const username = `user-${randomUUID().slice(0, 13)}`;
  const credentials = { email: `${username}@example.com`, password: TEST_PASSWORD };

  // expect() makes a failed setup stop here, not later in the test that needed the user.
  await request(app)
    .post('/auth/register')
    .send({ ...credentials, username })
    .expect(201);
  const res = await request(app).post('/auth/login').send(credentials).expect(200);
  return res.body as LoginResult;
};

// Same, but for an admin. Nobody can register as one, so the role is changed in the database.
// The token works right away, because authMiddleware loads the role on every request.
export const loginAsAdmin = async (app: Express): Promise<LoginResult> => {
  const login = await registerAndLogin(app);
  await User.updateOne({ _id: login.user._id }, { role: 'admin' });
  return { ...login, user: { ...login.user, role: 'admin' } };
};
