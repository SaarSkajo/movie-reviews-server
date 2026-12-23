import type { LoginInput, LoginResult, PublicUser, RegisterInput } from '../types/auth';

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

// Stubs: implemented in the service layer step.
export const register = (_input: RegisterInput): Promise<PublicUser> =>
  Promise.reject(new Error('Not implemented'));

export const login = (_input: LoginInput): Promise<LoginResult> =>
  Promise.reject(new Error('Not implemented'));
