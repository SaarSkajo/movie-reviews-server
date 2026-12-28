export type UserRole = 'user' | 'admin';

// The only user fields that may leave the server.
export interface PublicUser {
  _id: string;
  email: string;
  username: string;
  role: UserRole;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface RegisterInput extends LoginInput {
  username: string;
}

export interface LoginResult {
  accessToken: string;
  refreshToken: string;
  user: PublicUser;
}
