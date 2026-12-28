import type { NextFunction, Request, Response } from 'express';
import * as authService from '../services/authService';
import * as userService from '../services/userService';

// Lets a request through only with a valid access token of an active user, and sets req.user.
// Express 5 passes a rejected promise to errorHandler, so a database failure becomes a generic 500.
export const authMiddleware = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  // "JWT <token>" or "Bearer <token>"
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) {
    res.status(401).json({ message: 'Missing access token' });
    return;
  }

  const payload = authService.verifyAccessToken(token);
  if (!payload) {
    res.status(403).json({ message: 'Invalid or expired token' });
    return;
  }

  // A token stays valid after its user is deleted, so the user is checked on every request.
  const user = await userService.findActiveById(payload._id);
  if (!user) {
    res.status(401).json({ message: 'User no longer exists' });
    return;
  }

  req.user = user;
  next();
};
