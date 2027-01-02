import type { Request, Response } from 'express';
import mongoose from 'mongoose';
import * as userService from '../services/userService';
import { parsePaging } from '../types/pagination';

// Errors that no method here expects go on to the central errorHandler, which sends 500.

export const list = async (req: Request, res: Response): Promise<void> => {
  const paging = parsePaging(req.query);
  if (!paging.ok) {
    res.status(400).json({ message: 'Invalid input', details: paging.details });
    return;
  }
  res.status(200).json(await userService.listActive(paging.value));
};

const sendDeleteError = (res: Response, error: unknown): void => {
  if (error instanceof userService.UserNotFoundError) {
    res.status(404).json({ message: 'User not found' });
    return;
  }
  if (error instanceof userService.SelfDeleteError) {
    res.status(403).json({ message: "You can't delete your own account" });
    return;
  }
  throw error;
};

export const remove = async (req: Request, res: Response): Promise<void> => {
  if (!req.user) throw new Error('This route needs authMiddleware');
  const { id } = req.params;
  if (typeof id !== 'string' || !mongoose.isObjectIdOrHexString(id)) {
    res.status(400).json({ message: 'Invalid user id' });
    return;
  }
  try {
    await userService.softDelete(id, req.user._id);
    res.status(204).send();
  } catch (error) {
    sendDeleteError(res, error);
  }
};
