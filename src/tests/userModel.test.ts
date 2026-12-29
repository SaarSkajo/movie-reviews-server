import { User } from '../models/userModel';
import { emailOfLength } from './helpers/authHelper';

// No database needed: validate() runs in memory. Tests that need one are in userModel.db.test.ts.

const valid = { email: 'dana@example.com', username: 'dana', password: 'bcrypt-hash' };

const invalidFields = async (values: object): Promise<string[]> => {
  try {
    await new User(values).validate();
    return [];
  } catch (error) {
    if (error instanceof Error && 'errors' in error) return Object.keys(error.errors as object);
    throw error;
  }
};

describe('User model', () => {
  it('accepts a valid user and fills in the defaults', async () => {
    const user = new User(valid);
    await expect(user.validate()).resolves.toBeUndefined();
    expect(user.role).toBe('user');
    expect([...user.refreshTokens]).toEqual([]);
    expect(user.deletedAt).toBeUndefined();
  });

  it('trims the email and username, and lowercases only the email', () => {
    const user = new User({ ...valid, email: ' Dana@Example.com ', username: ' Dana ' });
    expect(user.email).toBe('dana@example.com');
    expect(user.username).toBe('Dana');
  });

  it('accepts an email of 254 characters', async () => {
    await expect(invalidFields({ ...valid, email: emailOfLength(254) })).resolves.toEqual([]);
  });

  it.each(['email', 'username', 'password'])('requires %s', async (field) => {
    await expect(invalidFields({ ...valid, [field]: undefined })).resolves.toEqual([field]);
  });

  it.each([
    ['malformed email', { email: 'not-an-email' }, 'email'],
    ['email of 255 characters', { email: emailOfLength(255) }, 'email'],
    ['username of 2 characters', { username: 'ab' }, 'username'],
    ['username of 31 characters', { username: 'a'.repeat(31) }, 'username'],
    ['username with a space', { username: 'da na' }, 'username'],
    ['unknown role', { role: 'owner' }, 'role'],
  ])('rejects a %s', async (_name, change, field) => {
    await expect(invalidFields({ ...valid, ...change })).resolves.toEqual([field]);
  });

  it('accepts a soft-deleted user: long username, reserved email, no password', async () => {
    const user = new User(valid);
    const id = user._id.toString();
    user.set({
      deletedAt: new Date(),
      email: `deleted-${id}@deleted.invalid`,
      username: `deleted-${id}`, // 32 characters, over the normal limit
      password: undefined,
      refreshTokens: [],
    });
    await expect(user.validate()).resolves.toBeUndefined();
  });

  it('skips the email, username and password rules once the user is deleted', async () => {
    await expect(invalidFields({ deletedAt: new Date() })).resolves.toEqual([]);
  });

  it.each(['password', 'refreshTokens', 'deletedAt'])('hides %s from queries', (field) => {
    expect(User.schema.path(field).options.select).toBe(false);
  });

  it('declares unique indexes, with the username one ignoring letter case', () => {
    expect(User.schema.indexes()).toEqual([
      [{ email: 1 }, expect.objectContaining({ unique: true })],
      [
        { username: 1 },
        expect.objectContaining({ unique: true, collation: { locale: 'en', strength: 2 } }),
      ],
    ]);
  });
});
