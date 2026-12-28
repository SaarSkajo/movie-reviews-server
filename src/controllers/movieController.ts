import { Movie, type IMovie, type MovieFields } from '../models/movieModel';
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
}

export const movieController = new MovieController();
