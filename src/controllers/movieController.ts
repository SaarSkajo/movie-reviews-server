import type { Request, Response } from 'express';
import { Movie, type IMovie, type MovieFields } from '../models/movieModel';
import { searchMovies } from '../services/movieService';
import { parseMovieSearch } from '../types/movieSearch';
import { BaseController, isNumber, isText, isTextList, type FieldChecks } from './baseController';

// `satisfies` makes TypeScript report a movie field that is missing here.
const movieFields = {
  title: isText,
  releaseYear: isNumber,
  genres: isTextList,
  director: isText,
  actors: isTextList,
  description: isText,
} satisfies Record<keyof MovieFields, FieldChecks[string]>;

class MovieController extends BaseController<IMovie> {
  constructor() {
    super(Movie, 'Movie', movieFields);
  }

  // Movies are searched and returned in pages, instead of the plain list of BaseController.
  override async getAll(req: Request, res: Response): Promise<void> {
    const search = parseMovieSearch(req.query);
    if (!search.ok) {
      res.status(400).json({ message: 'Invalid input', details: search.details });
      return;
    }
    res.status(200).json(await searchMovies(search.value));
  }
}

export const movieController = new MovieController();
