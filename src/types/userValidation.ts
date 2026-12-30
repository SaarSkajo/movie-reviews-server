import type { LoginInput, RegisterInput } from './auth';

// Manual checks until Zod arrives in Lecture 03.

export type FieldErrors = Record<string, string>;
export type ValidationResult<T> = { ok: true; value: T } | { ok: false; details: FieldErrors };

const EMAIL_PATTERN = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/;
const EMAIL_MAX_CHARACTERS = 254;
const RESERVED_EMAIL_DOMAIN = '@deleted.invalid'; // used for soft-deleted users
const USERNAME_PATTERN = /^[A-Za-z0-9_-]{3,30}$/;
const PASSWORD_MIN_CHARACTERS = 8;
export const PASSWORD_MAX_BYTES = 72; // bcrypt ignores everything after this

// Shared with the User model, so both layers apply the same rules.
export const isValidEmail = (email: string): boolean =>
  email.length <= EMAIL_MAX_CHARACTERS && EMAIL_PATTERN.test(email);
export const isValidUsername = (username: string): boolean => USERNAME_PATTERN.test(username);

// Anything that isn't a string becomes '', so objects like { $ne: null } never reach a query.
const readString = (body: unknown, field: string): string => {
  if (typeof body !== 'object' || body === null) return '';
  const value = (body as Record<string, unknown>)[field];
  return typeof value === 'string' ? value : '';
};

const isStrongPassword = (password: string): boolean =>
  password.length >= PASSWORD_MIN_CHARACTERS &&
  /[A-Z]/.test(password) &&
  /[0-9]/.test(password) &&
  /[^\p{L}\p{Nd}\s]/u.test(password); // a symbol: not a letter (in any language), digit or whitespace

const readEmail = (body: unknown): string => readString(body, 'email').trim().toLowerCase();

const toResult = <T>(value: T, details: FieldErrors): ValidationResult<T> =>
  Object.keys(details).length === 0 ? { ok: true, value } : { ok: false, details };

export const validateRegister = (body: unknown): ValidationResult<RegisterInput> => {
  const email = readEmail(body);
  const username = readString(body, 'username').trim();
  const password = readString(body, 'password'); // never trimmed
  const details: FieldErrors = {};

  if (!isValidEmail(email) || email.endsWith(RESERVED_EMAIL_DOMAIN)) {
    details.email = `Must be a valid email address, up to ${String(EMAIL_MAX_CHARACTERS)} characters`;
  }
  if (!isValidUsername(username)) {
    details.username = 'Must be 3-30 characters: letters, digits, _ and -';
  }
  if (Buffer.byteLength(password) > PASSWORD_MAX_BYTES) {
    details.password = `Must be at most ${String(PASSWORD_MAX_BYTES)} bytes`;
  } else if (!isStrongPassword(password)) {
    details.password = `Must be at least ${String(PASSWORD_MIN_CHARACTERS)} characters, with a capital letter, a number and a symbol`;
  }

  return toResult({ email, username, password }, details);
};

// Only checks that the fields are there: a value that breaks the registration rules is just a wrong login (401).
export const validateLogin = (body: unknown): ValidationResult<LoginInput> => {
  const email = readEmail(body);
  const password = readString(body, 'password');
  const details: FieldErrors = {};

  if (email === '') details.email = 'Required';
  if (password === '') details.password = 'Required';

  return toResult({ email, password }, details);
};

export const validateRefreshToken = (body: unknown): ValidationResult<string> => {
  const refreshToken = readString(body, 'refreshToken');
  return toResult(refreshToken, refreshToken === '' ? { refreshToken: 'Required' } : {});
};
