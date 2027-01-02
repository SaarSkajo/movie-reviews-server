import { Router } from 'express';
import * as userController from '../controllers/userController';
import { authMiddleware } from '../middlewares/authMiddleware';
import { requireAdmin } from '../middlewares/requireAdmin';

export const userRouter = Router();

userRouter.get('/', authMiddleware, requireAdmin, userController.list);
userRouter.delete('/:id', authMiddleware, requireAdmin, userController.remove);
