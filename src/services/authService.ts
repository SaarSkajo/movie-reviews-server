import { randomUUID } from 'node:crypto';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { isValidObjectId, mongo } from 'mongoose';
import { authConfig } from '../config/authConfig';
import { User, USERNAME_COLLATION } from '../models/userModel';
import type {
  LoginInput,
  LoginResult,
  PublicUser,
  RegisterInput,
  TokenPair,
  TokenPayload,
  UserRole,
} from '../types/auth';
import { PASSWORD_MAX_BYTES } from '../types/userValidation';
import { toPublicUser } from './userService';

const BCRYPT_COST = 10;
// Hash of a random value nobody knows. Compared when the email is unknown, so that both cases take the same time.
const DUMMY_HASH = '$2b$10$iIwyz6p3aklKsuRicvfY4.HmEAjHRxVrpKJQNajzdujdfaMYT00vC';
const DUPLICATE_KEY_CODE = 11000;

export class DuplicateUserError extends Error {
  constructor(readonly field: 'email' | 'username') {
    super(`Duplicate ${field}`);
    this.name = 'DuplicateUserError';
  }
}

// Used for both a wrong email and a wrong password, so callers can't tell which accounts exist.
export class InvalidCredentialsError extends Error {
  constructor() {
    super('Invalid credentials');
    this.name = 'InvalidCredentialsError';
  }
}

// The refresh token is invalid, expired, already used, or belongs to a deleted user.
export class InvalidRefreshTokenError extends Error {
  constructor() {
    super('Invalid refresh token');
    this.name = 'InvalidRefreshTokenError';
  }
}

// Which unique field a failed save collided on, or null if the error is something else.
const duplicateField = (error: unknown): 'email' | 'username' | null => {
  if (!(error instanceof mongo.MongoServerError) || error.code !== DUPLICATE_KEY_CODE) return null;
  const keyPattern: unknown = error.keyPattern;
  if (typeof keyPattern !== 'object' || keyPattern === null) return null;
  if ('email' in keyPattern) return 'email';
  return 'username' in keyPattern ? 'username' : null;
};

const signAccessToken = (_id: string): string =>
  jwt.sign({ _id }, authConfig.accessTokenSecret, {
    algorithm: 'HS256',
    expiresIn: authConfig.accessTokenSeconds,
  });

// The random jti makes every refresh token different, even within the same second.
const signRefreshToken = (_id: string): string =>
  jwt.sign({ _id }, authConfig.refreshTokenSecret, {
    algorithm: 'HS256',
    expiresIn: authConfig.refreshTokenSeconds,
    jwtid: randomUUID(),
  });

const isTokenPayload = (payload: unknown): payload is TokenPayload =>
  typeof payload === 'object' &&
  payload !== null &&
  '_id' in payload &&
  typeof payload._id === 'string' &&
  isValidObjectId(payload._id);

// Returns null when the token is invalid or expired.
const verifyToken = (token: string, secret: string): TokenPayload | null => {
  try {
    // Only the algorithm we sign with, so a token can't choose a weaker one.
    const payload: unknown = jwt.verify(token, secret, { algorithms: ['HS256'] });
    return isTokenPayload(payload) ? { _id: payload._id } : null;
  } catch {
    return null; // whatever the reason, the token can't be trusted
  }
};

export const verifyAccessToken = (token: string): TokenPayload | null =>
  verifyToken(token, authConfig.accessTokenSecret);

const verifyRefreshToken = (token: string): TokenPayload | null =>
  verifyToken(token, authConfig.refreshTokenSecret);

const createUser = async (
  input: RegisterInput,
  privileges: { role?: UserRole } = {},
): Promise<PublicUser> => {
  const { email, username, password } = input;
  if (await User.exists({ email })) throw new DuplicateUserError('email');
  if (await User.exists({ username }).collation(USERNAME_COLLATION)) {
    throw new DuplicateUserError('username');
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_COST);
  try {
    return toPublicUser(
      await User.create({ email, username, password: passwordHash, ...privileges }),
    );
  } catch (error) {
    // Two simultaneous requests can both pass the checks above; the unique index stops the second one.
    const field = duplicateField(error);
    if (field) throw new DuplicateUserError(field);
    throw error;
  }
};

// Takes only the input, so a request can never choose the role.
export const register = (input: RegisterInput): Promise<PublicUser> => createUser(input);

// For the seed script. If the email or username belongs to a normal user it throws, and never promotes them.
export const ensureAdmin = async (input: RegisterInput): Promise<'created' | 'exists'> => {
  if (await User.exists({ role: 'admin', deletedAt: { $exists: false } })) return 'exists';
  await createUser(input, { role: 'admin' });
  return 'created';
};

export const login = async (input: LoginInput): Promise<LoginResult> => {
  const { email, password } = input;
  const user = await User.findOne({ email, deletedAt: { $exists: false } })
    .select('+password')
    .lean();

  const matches = await bcrypt.compare(password, user?.password ?? DUMMY_HASH);
  // bcrypt ignores everything after 72 bytes, so a longer password could match by accident.
  const tooLong = Buffer.byteLength(password) > PASSWORD_MAX_BYTES;
  if (!user || !matches || tooLong) throw new InvalidCredentialsError();

  const publicUser = toPublicUser(user);
  const accessToken = signAccessToken(publicUser._id);
  const refreshToken = signRefreshToken(publicUser._id);

  const saved = await User.updateOne(
    { _id: user._id, deletedAt: { $exists: false } },
    { $push: { refreshTokens: refreshToken } },
  );
  if (saved.matchedCount === 0) throw new InvalidCredentialsError(); // deleted during the login

  return { accessToken, refreshToken, user: publicUser };
};

const activeUser = (_id: string): { _id: string; deletedAt: { $exists: false } } => ({
  _id,
  deletedAt: { $exists: false },
});

// A real token that isn't stored was already used, so someone may have stolen it: log out every device.
const rejectReusedToken = async (_id: string): Promise<never> => {
  await User.updateOne(activeUser(_id), { $set: { refreshTokens: [] } });
  throw new InvalidRefreshTokenError();
};

// Exchanges a refresh token for a new pair. Each refresh token works only once.
export const refresh = async (token: string): Promise<TokenPair> => {
  const payload = verifyRefreshToken(token);
  if (!payload) throw new InvalidRefreshTokenError();
  const { _id } = payload;

  const user = await User.findOne(activeUser(_id)).select('+refreshTokens').lean();
  if (!user) throw new InvalidRefreshTokenError();

  // Before the exchange, so if this fails the client can still use its token. That token is never cleaned up here:
  // if it expired during this request, removing it would look like reuse and log out every device.
  const expired = user.refreshTokens.filter(
    (stored) => stored !== token && !verifyRefreshToken(stored),
  );
  if (expired.length > 0) {
    await User.updateOne(activeUser(_id), { $pull: { refreshTokens: { $in: expired } } });
  }

  const accessToken = signAccessToken(_id);
  const refreshToken = signRefreshToken(_id);
  // Finding and replacing the old token is one step in the database, so two requests can't both use it.
  const replaced = await User.updateOne(
    { ...activeUser(_id), refreshTokens: token },
    { $set: { 'refreshTokens.$': refreshToken } },
  );
  if (replaced.matchedCount === 0) return rejectReusedToken(_id);

  return { accessToken, refreshToken };
};

// Logs out one device. Its access token still works until it expires.
export const logout = async (token: string): Promise<void> => {
  const payload = verifyRefreshToken(token);
  if (!payload) throw new InvalidRefreshTokenError();

  const removed = await User.updateOne(
    { ...activeUser(payload._id), refreshTokens: token },
    { $pull: { refreshTokens: token } },
  );
  if (removed.matchedCount === 0) await rejectReusedToken(payload._id);
};
