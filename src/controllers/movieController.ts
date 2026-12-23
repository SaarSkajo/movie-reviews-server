import { randomUUID } from 'node:crypto';
import type { Request, Response } from 'express';
import type { IMovie, MovieFields } from '../types/movie';

// In-memory data (Lecture 01 A): lost on restart. A1.2 replaces it with MongoDB.
const movies: IMovie[] = [];

const isText = (value: unknown): boolean => typeof value === 'string' && value.trim() !== '';
const isTextList = (value: unknown): boolean =>
  Array.isArray(value) && value.length > 0 && value.every(isText);

// Basic type checks only. The full rules (lengths, genre list, year range) come with the Mongoose model in A1.2.
const fieldChecks: Record<keyof MovieFields, (value: unknown) => boolean> = {
  title: isText,
  releaseYear: Number.isInteger,
  genres: isTextList,
  director: isText,
  actors: isTextList,
  description: isText,
};
const fieldNames = Object.keys(fieldChecks) as (keyof MovieFields)[];

// Takes only the known movie fields from the body, so a client can't set _id or add unknown fields.
const readFields = (body: unknown): { fields: Partial<MovieFields>; invalid: string[] } => {
  const source = (body ?? {}) as Record<string, unknown>;
  const sent = fieldNames.filter((name) => source[name] !== undefined);
  return {
    fields: Object.fromEntries(sent.map((name) => [name, source[name]])),
    invalid: sent.filter((name) => !fieldChecks[name](source[name])),
  };
};

export const getMovies = (_req: Request, res: Response): void => {
  res.status(200).json(movies);
};

export const getMovieById = (req: Request, res: Response): void => {
  const movie = movies.find((m) => m._id === req.params.id);
  if (!movie) {
    res.status(404).json({ message: 'Movie not found' });
    return;
  }
  res.status(200).json(movie);
};

export const createMovie = (req: Request, res: Response): void => {
  const { fields, invalid } = readFields(req.body);
  const missing = fieldNames.filter((name) => fields[name] === undefined);
  if (missing.length > 0 || invalid.length > 0) {
    res
      .status(400)
      .json({ message: `Missing or invalid fields: ${[...missing, ...invalid].join(', ')}` });
    return;
  }
  // Safe cast: the checks above made sure every field is present and has the right type.
  const movie: IMovie = { _id: randomUUID(), ...(fields as MovieFields) };
  movies.push(movie);
  res.status(201).json(movie);
};

export const updateMovie = (req: Request, res: Response): void => {
  const { fields, invalid } = readFields(req.body);
  if (invalid.length > 0) {
    res.status(400).json({ message: `Invalid fields: ${invalid.join(', ')}` });
    return;
  }
  if (Object.keys(fields).length === 0) {
    res.status(400).json({ message: 'No editable fields were sent' });
    return;
  }
  const movie = movies.find((m) => m._id === req.params.id);
  if (!movie) {
    res.status(404).json({ message: 'Movie not found' });
    return;
  }
  Object.assign(movie, fields);
  res.status(200).json(movie);
};

export const deleteMovie = (req: Request, res: Response): void => {
  const index = movies.findIndex((m) => m._id === req.params.id);
  if (index === -1) {
    res.status(404).json({ message: 'Movie not found' });
    return;
  }
  movies.splice(index, 1);
  res.status(204).send();
};
