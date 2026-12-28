import { Router } from 'express';
import { movieController } from '../controllers/movieController';

export const movieRouter = Router();

// bind keeps `this` connected to movieController when Express calls the method (Lecture 01 C).
movieRouter.get('/', movieController.getAll.bind(movieController));
movieRouter.get('/:id', movieController.getById.bind(movieController));
movieRouter.post('/', movieController.create.bind(movieController));
movieRouter.put('/:id', movieController.update.bind(movieController));
movieRouter.delete('/:id', movieController.remove.bind(movieController));
