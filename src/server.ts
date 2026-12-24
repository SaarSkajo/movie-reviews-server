import express, { type Express, type Request, type Response } from 'express';
import { movieRouter } from './routes/movieRoutes';

// Builds the Express app without listening, so tests can import it with supertest.
// Routers are mounted here as features are added (routes/ -> controllers/ -> services/).
export const initApp = (): Promise<Express> => {
  const app = express();
  app.use(express.json());

  app.get('/health', (_req: Request, res: Response) => {
    res.status(200).json({ status: 'ok' });
  });

  app.use('/movies', movieRouter);

  // TODO(feature #1): await mongoose.connect(...) here and make this function async again.
  return Promise.resolve(app);
};
