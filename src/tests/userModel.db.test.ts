import mongoose, { type HydratedDocument } from 'mongoose';
import { User, type IUser } from '../models/userModel';
import { initApp } from '../server';

// Needs MongoDB: initApp() connects to it. Rules that need no database are in userModel.test.ts.

const dana = { email: 'dana@example.com', username: 'dana', password: 'bcrypt-hash' };
const noa = { email: 'noa@example.com', username: 'noa', password: 'bcrypt-hash' };

const softDelete = async (user: HydratedDocument<IUser>): Promise<void> => {
  const id = user._id.toString();
  user.set({
    deletedAt: new Date(),
    email: `deleted-${id}@deleted.invalid`,
    username: `deleted-${id}`,
    password: undefined,
    refreshTokens: [],
  });
  await user.save();
};

beforeAll(async () => {
  await initApp();
  // These tests delete all users, so never run them on the development database.
  if (!mongoose.connection.name.endsWith('-test')) throw new Error('Not a test database');
  await User.init(); // wait for the unique indexes
});

beforeEach(async () => {
  await User.deleteMany({});
});

afterAll(async () => {
  await User.deleteMany({});
  await mongoose.connection.close();
});

describe('User model with a database', () => {
  it.each([
    ['email', { email: 'DANA@example.com' }],
    ['username', { username: 'DANA' }],
  ])('rejects a duplicate %s in a different letter case', async (field, change) => {
    await User.create(dana);
    await expect(User.create({ ...noa, ...change })).rejects.toMatchObject({
      code: 11000,
      keyPattern: { [field]: 1 },
    });
  });

  it('returns private fields only when asked for', async () => {
    await User.create({ ...dana, refreshTokens: ['token'], deletedAt: new Date() });
    const normal = await User.findOne({ email: dana.email }).lean();
    expect(normal).toMatchObject({ email: dana.email, username: dana.username, role: 'user' });
    expect(normal).not.toHaveProperty('password');
    expect(normal).not.toHaveProperty('refreshTokens');
    expect(normal).not.toHaveProperty('deletedAt');

    const full = await User.findOne({ email: dana.email })
      .select('+password +refreshTokens +deletedAt')
      .lean();
    expect(full).toMatchObject({ password: 'bcrypt-hash', refreshTokens: ['token'] });
    expect(full?.deletedAt).toBeInstanceOf(Date);
  });

  it('saves soft-deleted users and frees their email and username', async () => {
    await softDelete(await User.create(dana));
    await softDelete(await User.create(noa));
    await expect(User.create(dana)).resolves.toMatchObject({ email: dana.email });
    await expect(User.countDocuments()).resolves.toBe(3);
  });
});
