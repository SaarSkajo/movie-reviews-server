import { Router } from 'express';
import * as authController from '../controllers/authController';
import { authMiddleware } from '../middlewares/authMiddleware';

export const authRouter = Router();

authRouter.post('/register', authController.register);
authRouter.post('/login', authController.login);
// No authMiddleware here: the access token has usually expired by now.
authRouter.post('/refreshToken', authController.refreshToken);
authRouter.post('/logout', authController.logout);
authRouter.get('/me', authMiddleware, authController.me);
