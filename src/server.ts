import os from 'node:os';
import express, { type Express, type Request, type Response } from 'express';
import mongoose from 'mongoose';
import { dbConfig } from './config/dbConfig';
import { errorHandler } from './middlewares/errorHandler';
import { authRouter } from './routes/authRoutes';
import { movieRouter } from './routes/movieRoutes';
import { userRouter } from './routes/userRoutes';

// Connects to MongoDB and builds the Express app without listening, so tests can import it with supertest.
// Routers are mounted here as features are added (routes/ -> controllers/ -> services/).
export const initApp = async (): Promise<Express> => {
  // Connect first: if this fails, the server doesn't start.
  // The MongoDB driver loads `os` with a dynamic import, which Jest doesn't support, so we pass it in.
  await mongoose.connect(dbConfig.databaseUrl, { runtimeAdapters: { os } });
  // Wait for every model's indexes: the unique ones block duplicates, so they must exist before the first request.
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()));

  const app = express();
  app.use(express.json());

  app.get('/health', (_req: Request, res: Response) => {
    res.status(200).json({ status: 'ok' });
  });

  app.use('/movies', movieRouter);
  app.use('/auth', authRouter);
  app.use('/users', userRouter);

  app.use(errorHandler); // must stay last

  return app;
};
