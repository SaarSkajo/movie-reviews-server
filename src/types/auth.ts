export type UserRole = 'user' | 'admin';

// The only user fields that may leave the server.
export interface PublicUser {
  _id: string;
  email: string;
  username: string;
  role: UserRole;
}

// What an access token carries. A JWT is encoded, not encrypted, so nothing private goes in it.
export interface TokenPayload {
  _id: string;
}

// authMiddleware sets req.user. It stays optional because public routes don't have it.
declare module 'express-serve-static-core' {
  interface Request {
    user?: PublicUser;
  }
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface RegisterInput extends LoginInput {
  username: string;
}

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

export interface LoginResult extends TokenPair {
  user: PublicUser;
}
