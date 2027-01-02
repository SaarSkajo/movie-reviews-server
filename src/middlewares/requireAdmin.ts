import type { NextFunction, Request, Response } from 'express';

// Lets only admins through. It must run after authMiddleware, which loads the user and the role from the database.
export const requireAdmin = (req: Request, res: Response, next: NextFunction): void => {
  if (!req.user) throw new Error('This route needs authMiddleware');
  if (req.user.role !== 'admin') {
    res.status(403).json({ message: 'Admin access required' });
    return;
  }
  next();
};
