import os from 'node:os';
import bcrypt from 'bcrypt';
import mongoose from 'mongoose';
import { dbConfig } from '../config/dbConfig';
import { User } from '../models/userModel';
import { seedAdmin } from '../scripts/seedAdmin';
import { emailOfLength } from './helpers/authHelper';

// Needs MongoDB. seedAdmin opens and closes its own connection, so the tests reconnect to look at the result.

const PASSWORD = 'S3cret-admin';
const env = {
  SEED_ADMIN_EMAIL: 'Admin@Example.com',
  SEED_ADMIN_USERNAME: 'admin',
  SEED_ADMIN_PASSWORD: PASSWORD,
};

const connect = async (): Promise<void> => {
  await mongoose.connect(dbConfig.databaseUrl, { runtimeAdapters: { os } });
  // These tests delete all users, so never run them on the development database.
  if (!mongoose.connection.name.endsWith('-test')) throw new Error('Not a test database');
};

const allUsers = (): Promise<unknown[]> =>
  User.find().select('+password +refreshTokens +deletedAt').lean().exec();

beforeEach(async () => {
  await connect();
  await User.deleteMany({});
});

afterEach(async () => {
  if (mongoose.connection.readyState !== mongoose.ConnectionStates.connected) await connect();
  await User.deleteMany({});
  await mongoose.disconnect();
});

it('creates an admin, with the password stored as a hash, and disconnects', async () => {
  await mongoose.disconnect();
  await expect(seedAdmin(env)).resolves.toBe('created');
  expect(mongoose.connection.readyState).toBe(mongoose.ConnectionStates.disconnected);

  await connect();
  const users = await User.find().select('+password').lean();
  expect(users).toHaveLength(1);
  expect(users[0]).toMatchObject({ email: 'admin@example.com', username: 'admin', role: 'admin' });
  await expect(bcrypt.compare(PASSWORD, users[0]?.password ?? '')).resolves.toBe(true);
});

it('changes nothing the second time, even with other values', async () => {
  await mongoose.disconnect();
  await seedAdmin(env);
  await connect();
  const before = await allUsers();
  await mongoose.disconnect();

  await expect(seedAdmin({ ...env, SEED_ADMIN_EMAIL: 'other@example.com' })).resolves.toBe(
    'exists',
  );
  await connect();
  expect(await allUsers()).toEqual(before);
});

it('refuses to promote a normal user, and still disconnects', async () => {
  await User.create({ email: 'admin@example.com', username: 'dana', password: 'some-hash' });
  const before = await allUsers();
  await mongoose.disconnect();

  await expect(seedAdmin(env)).rejects.toThrow('SEED_ADMIN_EMAIL belongs to an existing user');
  expect(mongoose.connection.readyState).toBe(mongoose.ConnectionStates.disconnected);
  await connect();
  expect(await allUsers()).toEqual(before);
});

it.each([
  ['a missing value', { SEED_ADMIN_USERNAME: undefined }, 'SEED_ADMIN_USERNAME'],
  ['an email of 255 characters', { SEED_ADMIN_EMAIL: emailOfLength(255) }, 'SEED_ADMIN_EMAIL'],
  ['a weak password', { SEED_ADMIN_PASSWORD: 'weak-value' }, 'SEED_ADMIN_PASSWORD'],
])('rejects %s, naming the variable but not its value', async (_name, change, variable) => {
  await mongoose.disconnect();
  const error: unknown = await seedAdmin({ ...env, ...change }).catch((e: unknown) => e);
  expect(error).toBeInstanceOf(Error);
  expect(String(error)).toContain(variable);
  expect(String(error)).not.toContain('weak-value');
});
