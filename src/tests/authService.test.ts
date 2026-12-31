import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { mongo } from 'mongoose';
import { User } from '../models/userModel';
import * as authService from '../services/authService';

// The database and bcrypt are mocked. jsonwebtoken is real, so the tests check real tokens.
jest.mock('bcrypt', () => ({ hash: jest.fn(), compare: jest.fn() }));
jest.mock('../models/userModel', () => ({
  USERNAME_COLLATION: { locale: 'en', strength: 2 },
  User: { exists: jest.fn(), create: jest.fn(), findOne: jest.fn(), updateOne: jest.fn() },
}));

const hash = bcrypt.hash as unknown as jest.Mock;
const compare = bcrypt.compare as unknown as jest.Mock;
const userMock = User as unknown as Record<
  'exists' | 'create' | 'findOne' | 'updateOne',
  jest.Mock
>;

const ID = '6766f0a1c2d3e4f5a6b7c8d9';
const publicUser = { _id: ID, email: 'dana@example.com', username: 'dana', role: 'user' };
const storedUser = {
  ...publicUser,
  _id: new mongo.ObjectId(ID),
  password: 'stored-hash',
  refreshTokens: ['old-token'],
};
const registerInput = { email: 'dana@example.com', username: 'dana', password: ' S3cret-pass ' };
const loginInput = { email: 'dana@example.com', password: ' S3cret-pass ' };

const collation = jest.fn();
const givenTaken = (taken: { email?: boolean; username?: boolean; admin?: boolean }): void => {
  userMock.exists.mockImplementation((filter: object) => {
    const user = 'email' in filter ? taken.email : taken.username;
    const found = 'role' in filter ? taken.admin : user;
    const result = Promise.resolve(found === true ? { _id: ID } : null);
    return Object.assign(result, { collation: collation.mockReturnValue(result) });
  });
};
const givenStoredUser = (user: object | null): void => {
  userMock.findOne.mockReturnValue({
    select: () => ({ lean: () => Promise.resolve(user) }),
  });
};

beforeEach(() => {
  jest.resetAllMocks();
  givenTaken({});
  givenStoredUser(storedUser);
  hash.mockResolvedValue('new-hash');
  compare.mockResolvedValue(true);
  userMock.create.mockResolvedValue(storedUser);
  userMock.updateOne.mockResolvedValue({ matchedCount: 1 });
});

describe('register', () => {
  it('saves the hash of the password exactly as typed, and returns only public fields', async () => {
    await expect(authService.register(registerInput)).resolves.toEqual(publicUser);
    expect(hash).toHaveBeenCalledWith(' S3cret-pass ', 10);
    expect(userMock.create).toHaveBeenCalledWith({
      email: 'dana@example.com',
      username: 'dana',
      password: 'new-hash',
    });
  });

  it.each(['email', 'username'] as const)('rejects a taken %s before hashing', async (field) => {
    givenTaken({ [field]: true });
    await expect(authService.register(registerInput)).rejects.toMatchObject({
      name: 'DuplicateUserError',
      field,
    });
    expect(hash).not.toHaveBeenCalled();
    expect(userMock.create).not.toHaveBeenCalled();
  });

  it('looks the username up ignoring letter case', async () => {
    await authService.register(registerInput);
    expect(collation).toHaveBeenCalledWith({ locale: 'en', strength: 2 });
  });

  it.each(['email', 'username'] as const)(
    'reports a duplicate %s when two requests race',
    async (field) => {
      userMock.create.mockRejectedValue(
        new mongo.MongoServerError({ message: 'E11000', code: 11000, keyPattern: { [field]: 1 } }),
      );
      await expect(authService.register(registerInput)).rejects.toMatchObject({
        name: 'DuplicateUserError',
        field,
      });
    },
  );

  it('passes on any other database error', async () => {
    const error = new Error('connection lost');
    userMock.create.mockRejectedValue(error);
    await expect(authService.register(registerInput)).rejects.toBe(error);
  });
});

describe('login', () => {
  it('returns the public user and two tokens signed with different secrets', async () => {
    const result = await authService.login(loginInput);
    expect(result.user).toEqual(publicUser);
    expect(compare).toHaveBeenCalledWith(' S3cret-pass ', 'stored-hash');

    const access = jwt.verify(result.accessToken, process.env.ACCESS_TOKEN_SECRET ?? '');
    const refresh = jwt.verify(result.refreshToken, process.env.REFRESH_TOKEN_SECRET ?? '');
    const time = expect.any(Number) as number;
    expect(access).toEqual({ _id: ID, iat: time, exp: time });
    expect(refresh).toEqual({ _id: ID, jti: expect.any(String) as string, iat: time, exp: time });
  });

  it('adds the refresh token to the stored list', async () => {
    const { refreshToken } = await authService.login(loginInput);
    expect(userMock.updateOne).toHaveBeenCalledWith(
      { _id: storedUser._id, deletedAt: { $exists: false } },
      { $push: { refreshTokens: refreshToken } },
    );
  });

  it('gives a different refresh token every time', async () => {
    const first = await authService.login(loginInput);
    const second = await authService.login(loginInput);
    expect(first.refreshToken).not.toBe(second.refreshToken);
  });

  it('only looks for users that are not deleted', async () => {
    await authService.login(loginInput);
    expect(userMock.findOne).toHaveBeenCalledWith({
      email: 'dana@example.com',
      deletedAt: { $exists: false },
    });
  });

  it('rejects a wrong password', async () => {
    compare.mockResolvedValue(false);
    await expect(authService.login(loginInput)).rejects.toThrow(
      authService.InvalidCredentialsError,
    );
    expect(userMock.updateOne).not.toHaveBeenCalled();
  });

  it('still compares a password when the email is unknown, then rejects', async () => {
    givenStoredUser(null);
    await expect(authService.login(loginInput)).rejects.toThrow(
      authService.InvalidCredentialsError,
    );
    expect(compare).toHaveBeenCalledWith(
      ' S3cret-pass ',
      expect.stringMatching(/^\$2b\$10\$.{53}$/),
    );
  });

  it('rejects a password over 72 bytes even if bcrypt says it matches', async () => {
    await expect(authService.login({ ...loginInput, password: 'a'.repeat(73) })).rejects.toThrow(
      authService.InvalidCredentialsError,
    );
  });

  it('rejects when the user was deleted during the login', async () => {
    userMock.updateOne.mockResolvedValue({ matchedCount: 0 });
    await expect(authService.login(loginInput)).rejects.toThrow(
      authService.InvalidCredentialsError,
    );
  });
});

// Tokens that authService itself would accept, or not.
const refreshSecret = process.env.REFRESH_TOKEN_SECRET ?? '';
const signRefresh = (jwtid: string, expiresIn = 60): string =>
  jwt.sign({ _id: ID }, refreshSecret, { jwtid, expiresIn });
const activeUser = { _id: ID, deletedAt: { $exists: false } };
const clearAllTokens = [activeUser, { $set: { refreshTokens: [] } }];

const badRefreshTokens: [string, string][] = [
  ['garbage', 'not-a-token'],
  ['an expired token', signRefresh('old', -10)],
  ['an access token', jwt.sign({ _id: ID }, process.env.ACCESS_TOKEN_SECRET ?? '')],
  ['a payload without _id', jwt.sign({ name: 'dana' }, refreshSecret)],
];

describe('refresh', () => {
  const token = signRefresh('phone');
  const otherDevice = signRefresh('laptop');

  beforeEach(() => {
    givenStoredUser({ _id: storedUser._id, refreshTokens: [token, otherDevice] });
  });

  it('returns a new pair, and replaces the old token only if it is still stored', async () => {
    const pair = await authService.refresh(token);
    expect(authService.verifyAccessToken(pair.accessToken)).toEqual({ _id: ID });
    expect(jwt.verify(pair.refreshToken, refreshSecret)).toMatchObject({ _id: ID });
    expect(pair.refreshToken).not.toBe(token);
    // One update both checks and replaces, so two requests can't both succeed.
    expect(userMock.updateOne.mock.calls).toEqual([
      [{ ...activeUser, refreshTokens: token }, { $set: { 'refreshTokens.$': pair.refreshToken } }],
    ]);
  });

  it('first removes stored tokens that have expired', async () => {
    const expired = signRefresh('tablet', -10);
    givenStoredUser({ _id: storedUser._id, refreshTokens: [expired, token] });
    await authService.refresh(token);
    expect(userMock.updateOne).toHaveBeenCalledTimes(2);
    expect(userMock.updateOne).toHaveBeenNthCalledWith(1, activeUser, {
      $pull: { refreshTokens: { $in: [expired] } },
    });
  });

  it('does not treat a token that expires during the request as reused', async () => {
    const later = Date.now() + 120_000; // the token lives 60 seconds
    const clock = jest.spyOn(Date, 'now');
    const user = { _id: storedUser._id, refreshTokens: [token] };
    userMock.findOne.mockReturnValue({
      select: () => ({
        lean: () => {
          clock.mockReturnValue(later); // it was valid when the request started
          return Promise.resolve(user);
        },
      }),
    });
    try {
      const { refreshToken } = await authService.refresh(token);
      // Only the exchange: a cleanup that removed the token would log out every device.
      expect(userMock.updateOne.mock.calls).toEqual([
        [{ ...activeUser, refreshTokens: token }, { $set: { 'refreshTokens.$': refreshToken } }],
      ]);
    } finally {
      clock.mockRestore();
    }
  });

  it('removes all tokens when the token was already used', async () => {
    userMock.updateOne.mockResolvedValue({ matchedCount: 0 });
    await expect(authService.refresh(token)).rejects.toThrow(authService.InvalidRefreshTokenError);
    expect(userMock.updateOne).toHaveBeenLastCalledWith(...clearAllTokens);
  });

  it('refuses the token of a deleted user, and changes nothing', async () => {
    givenStoredUser(null);
    await expect(authService.refresh(token)).rejects.toThrow(authService.InvalidRefreshTokenError);
    expect(userMock.findOne).toHaveBeenCalledWith(activeUser);
    expect(userMock.updateOne).not.toHaveBeenCalled();
  });

  it.each(badRefreshTokens)('refuses %s without using the database', async (_name, bad) => {
    await expect(authService.refresh(bad)).rejects.toThrow(authService.InvalidRefreshTokenError);
    expect(userMock.findOne).not.toHaveBeenCalled();
    expect(userMock.updateOne).not.toHaveBeenCalled();
  });
});

describe('logout', () => {
  const token = signRefresh('phone');

  it('removes only this token', async () => {
    await expect(authService.logout(token)).resolves.toBeUndefined();
    expect(userMock.updateOne.mock.calls).toEqual([
      [{ ...activeUser, refreshTokens: token }, { $pull: { refreshTokens: token } }],
    ]);
  });

  it('removes all tokens when the token was already used', async () => {
    userMock.updateOne.mockResolvedValue({ matchedCount: 0 });
    await expect(authService.logout(token)).rejects.toThrow(authService.InvalidRefreshTokenError);
    expect(userMock.updateOne).toHaveBeenLastCalledWith(...clearAllTokens);
  });

  it.each(badRefreshTokens)('refuses %s without using the database', async (_name, bad) => {
    await expect(authService.logout(bad)).rejects.toThrow(authService.InvalidRefreshTokenError);
    expect(userMock.updateOne).not.toHaveBeenCalled();
  });
});

describe('verifyAccessToken', () => {
  const secret = process.env.ACCESS_TOKEN_SECRET ?? '';

  it('returns the payload of a token from login', async () => {
    const { accessToken } = await authService.login(loginInput);
    expect(authService.verifyAccessToken(accessToken)).toEqual({ _id: ID });
  });

  it('refuses a refresh token', async () => {
    const { refreshToken } = await authService.login(loginInput);
    expect(authService.verifyAccessToken(refreshToken)).toBeNull();
  });

  it.each([
    ['garbage', 'not-a-token'],
    ['an expired token', jwt.sign({ _id: ID }, secret, { expiresIn: -10 })],
    ['a token signed with another secret', jwt.sign({ _id: ID }, 'other-secret')],
    ['an unsigned token', jwt.sign({ _id: ID }, '', { algorithm: 'none' })],
    [
      'a token signed with another algorithm',
      jwt.sign({ _id: ID }, secret, { algorithm: 'HS512' }),
    ],
    ['a payload without _id', jwt.sign({ name: 'dana' }, secret)],
    ['an _id that is not a string', jwt.sign({ _id: { $ne: null } }, secret)],
    ['an _id that is not an ObjectId', jwt.sign({ _id: 'dana' }, secret)],
    ['a payload that is only text', jwt.sign(ID, secret)],
  ])('refuses %s', (_name, token) => {
    expect(authService.verifyAccessToken(token)).toBeNull();
  });
});

describe('ensureAdmin', () => {
  it('creates an admin with a hashed password when there is none', async () => {
    await expect(authService.ensureAdmin(registerInput)).resolves.toBe('created');
    expect(userMock.create).toHaveBeenCalledWith({
      email: 'dana@example.com',
      username: 'dana',
      password: 'new-hash',
      role: 'admin',
    });
  });

  it('does nothing when an active admin exists', async () => {
    givenTaken({ admin: true });
    await expect(authService.ensureAdmin(registerInput)).resolves.toBe('exists');
    expect(userMock.exists).toHaveBeenCalledWith({
      role: 'admin',
      deletedAt: { $exists: false },
    });
    expect(userMock.create).not.toHaveBeenCalled();
  });

  it.each(['email', 'username'] as const)(
    'refuses to promote a normal user with the same %s',
    async (field) => {
      givenTaken({ [field]: true });
      await expect(authService.ensureAdmin(registerInput)).rejects.toMatchObject({
        name: 'DuplicateUserError',
        field,
      });
      expect(userMock.create).not.toHaveBeenCalled();
      expect(userMock.updateOne).not.toHaveBeenCalled();
    },
  );
});
