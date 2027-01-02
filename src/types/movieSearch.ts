import { GENRES } from '../models/movieModel';
import { parsePaging, type Paging } from './pagination';
import type { FieldErrors, ValidationResult } from './userValidation';

// The rating sorts are added after A1.7, which calculates the average rating.
const SORTS = ['title', '-title', 'releaseYear', '-releaseYear'] as const;
export type MovieSort = (typeof SORTS)[number];
const DEFAULT_SORT: MovieSort = '-releaseYear';

// A filter that wasn't sent is missing.
export interface MovieFilters {
  title?: string;
  director?: string;
  actor?: string;
  genre?: string;
  year?: number;
  minYear?: number;
  maxYear?: number;
}

export interface MovieSearch extends MovieFilters, Paging {
  sort: MovieSort;
}

// The longest text each field can hold in a movie. MongoDB fails on very long patterns.
const TEXT_LIMITS = { title: 200, director: 100, actor: 100 } as const;
const YEARS = ['year', 'minYear', 'maxYear'] as const;

// Checks the query of GET /movies (000, "Search"). Unknown params are ignored.
export const parseMovieSearch = (query: Record<string, unknown>): ValidationResult<MovieSearch> => {
  const filters: MovieFilters = {};
  const details: FieldErrors = {};

  // Returns null when the param wasn't sent. A repeated param is an array, so it becomes '', which no check accepts.
  const read = (name: string): string | null => {
    const value = query[name];
    if (value === undefined) return null;
    return typeof value === 'string' ? value.trim() : '';
  };

  for (const [name, max] of Object.entries(TEXT_LIMITS) as [keyof typeof TEXT_LIMITS, number][]) {
    const text = read(name);
    if (text === null) continue;
    // MongoDB fails on a null character too.
    if (text !== '' && text.length <= max && !text.includes('\0')) filters[name] = text;
    else details[name] = `Must be sent once, with 1 to ${String(max)} characters`;
  }

  const genreText = read('genre');
  if (genreText !== null) {
    const genre = GENRES.find((name) => name.toLowerCase() === genreText.toLowerCase());
    if (genre) filters.genre = genre;
    else details.genre = `Must be one of: ${GENRES.join(', ')}`;
  }

  for (const name of YEARS) {
    const text = read(name);
    if (text === null) continue;
    if (/^\d+$/.test(text) && Number.isSafeInteger(Number(text))) filters[name] = Number(text);
    else details[name] = 'Must be a whole number';
  }
  const { minYear, maxYear } = filters;
  if (minYear !== undefined && maxYear !== undefined && minYear > maxYear) {
    details.minYear = "Can't be after maxYear";
  }

  const sortText = read('sort') ?? DEFAULT_SORT;
  const sort = SORTS.find((name) => name === sortText);
  if (!sort) details.sort = `Must be one of: ${SORTS.join(', ')}`;

  const paging = parsePaging(query);
  if (!paging.ok) Object.assign(details, paging.details);

  return sort && paging.ok && Object.keys(details).length === 0
    ? { ok: true, value: { ...filters, sort, ...paging.value } }
    : { ok: false, details };
};
