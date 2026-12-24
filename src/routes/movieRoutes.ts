import { Router } from 'express';
import {
  createMovie,
  deleteMovie,
  getMovieById,
  getMovies,
  updateMovie,
} from '../controllers/movieController';

export const movieRouter = Router();

movieRouter.get('/', getMovies);
movieRouter.get('/:id', getMovieById);
movieRouter.post('/', createMovie);
movieRouter.put('/:id', updateMovie);
movieRouter.delete('/:id', deleteMovie);
