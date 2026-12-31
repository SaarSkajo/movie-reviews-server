import type { Request, Response } from 'express';
import * as authService from '../services/authService';
import { validateLogin, validateRefreshToken, validateRegister } from '../types/userValidation';

const DUPLICATE_MESSAGES = {
  email: 'Email already exists',
  username: 'Username already exists',
} as const;

// A1.11 replaces the 500 branch with the central error handler.
const sendError = (res: Response, error: unknown): void => {
  if (error instanceof authService.DuplicateUserError) {
    res.status(409).json({ message: DUPLICATE_MESSAGES[error.field] });
    return;
  }
  if (error instanceof authService.InvalidCredentialsError) {
    res.status(401).json({ message: 'Invalid email or password' });
    return;
  }
  console.error('Unexpected auth error', error);
  res.status(500).json({ message: 'Internal server error' });
};

export const register = async (req: Request, res: Response): Promise<void> => {
  const input = validateRegister(req.body);
  if (!input.ok) {
    res.status(400).json({ message: 'Invalid input', details: input.details });
    return;
  }
  try {
    res.status(201).json(await authService.register(input.value));
  } catch (error) {
    sendError(res, error);
  }
};

export const login = async (req: Request, res: Response): Promise<void> => {
  const input = validateLogin(req.body);
  if (!input.ok) {
    res.status(400).json({ message: 'Invalid input', details: input.details });
    return;
  }
  try {
    res.status(200).json(await authService.login(input.value));
  } catch (error) {
    sendError(res, error);
  }
};

// Any other error goes on to errorHandler. It logs only the stack, because a database error can contain the token.
const sendRefreshTokenError = (res: Response, error: unknown): void => {
  if (!(error instanceof authService.InvalidRefreshTokenError)) throw error;
  res.status(403).json({ message: 'Invalid or expired token' });
};

export const refreshToken = async (req: Request, res: Response): Promise<void> => {
  const input = validateRefreshToken(req.body);
  if (!input.ok) {
    res.status(400).json({ message: 'Invalid input', details: input.details });
    return;
  }
  try {
    res.status(200).json(await authService.refresh(input.value));
  } catch (error) {
    sendRefreshTokenError(res, error);
  }
};

export const logout = async (req: Request, res: Response): Promise<void> => {
  const input = validateRefreshToken(req.body);
  if (!input.ok) {
    res.status(400).json({ message: 'Invalid input', details: input.details });
    return;
  }
  try {
    await authService.logout(input.value);
    res.status(204).send();
  } catch (error) {
    sendRefreshTokenError(res, error);
  }
};

// The route runs authMiddleware first, which already loaded the user.
export const me = (req: Request, res: Response): void => {
  if (!req.user) throw new Error('This route needs authMiddleware');
  res.status(200).json(req.user);
};
