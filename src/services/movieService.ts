import type { QueryFilter, SortOrder } from 'mongoose';
import { Movie, TITLE_COLLATION, type IMovie } from '../models/movieModel';
import type { MovieFilters, MovieSearch, MovieSort } from '../types/movieSearch';
import type { Page } from '../types/pagination';

// Finds the text anywhere in the field, ignoring letter case. Special characters such as ( are escaped,
// so they are searched as plain text. (RegExp.escape needs Node 24.)
const contains = (text: string): { $regex: string; $options: 'i' } => ({
  $regex: text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
  $options: 'i',
});

// Every filter is a separate condition, and a movie must match all of them.
const buildFilter = (filters: MovieFilters): QueryFilter<IMovie> => {
  const { title, director, actor, genre, year, minYear, maxYear } = filters;
  const conditions: QueryFilter<IMovie>[] = [];
  if (title !== undefined) conditions.push({ title: contains(title) });
  if (director !== undefined) conditions.push({ director: contains(director) });
  if (actor !== undefined) conditions.push({ actors: contains(actor) });
  if (genre !== undefined) conditions.push({ genres: genre });
  if (year !== undefined) conditions.push({ releaseYear: year });
  if (minYear !== undefined) conditions.push({ releaseYear: { $gte: minYear } });
  if (maxYear !== undefined) conditions.push({ releaseYear: { $lte: maxYear } });
  return conditions.length === 0 ? {} : { $and: conditions };
};

// _id is the last key, so movies that are equal keep one order and paging never repeats or skips a movie.
const SORT_KEYS: Record<MovieSort, Record<string, SortOrder>> = {
  title: { title: 1, _id: 1 },
  '-title': { title: -1, _id: 1 },
  releaseYear: { releaseYear: 1, _id: 1 },
  '-releaseYear': { releaseYear: -1, _id: 1 },
};

export const searchMovies = async (search: MovieSearch): Promise<Page<IMovie>> => {
  const { sort, page, limit, ...filters } = search;
  const filter = buildFilter(filters);
  const [items, total] = await Promise.all([
    Movie.find(filter)
      .collation(TITLE_COLLATION) // sort titles without looking at letter case
      .sort(SORT_KEYS[sort])
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Movie.countDocuments(filter),
  ]);
  return { items, total, page, limit };
};
