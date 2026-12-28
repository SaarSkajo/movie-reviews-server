import type { Request, RequestHandler, Response } from 'express';
import mongoose from 'mongoose';
import { Movie, type MovieFields } from '../models/movieModel';

const isText = (value: unknown): boolean => typeof value === 'string';
const isTextList = (value: unknown): boolean => Array.isArray(value) && value.every(isText);

// Type checks only, because Mongoose converts types silently ("1994" becomes 1994). The rules are in the model.
const fieldChecks: Record<keyof MovieFields, (value: unknown) => boolean> = {
  title: isText,
  releaseYear: (value) => typeof value === 'number',
  genres: isTextList,
  director: isText,
  actors: isTextList,
  description: isText,
};
const fieldNames = Object.keys(fieldChecks) as (keyof MovieFields)[];

// Takes only the known movie fields from the body, so a client can't set _id or add unknown fields.
const readFields = (
  body: unknown,
): { fields: Partial<MovieFields>; wrongTypes: Record<string, string> } => {
  const source = (body ?? {}) as Record<string, unknown>;
  const sent = fieldNames.filter((name) => source[name] !== undefined);
  const wrong = sent.filter((name) => !fieldChecks[name](source[name]));
  return {
    fields: Object.fromEntries(sent.map((name) => [name, source[name]])),
    wrongTypes: Object.fromEntries(wrong.map((name) => [name, `${name} has the wrong type`])),
  };
};

const sendInvalidInput = (res: Response, details: Record<string, string>): void => {
  res.status(400).json({ message: 'Invalid input', details });
};

const sendNotFound = (res: Response): void => {
  res.status(404).json({ message: 'Movie not found' });
};

const isDuplicateError = (error: unknown): boolean =>
  error instanceof mongoose.mongo.MongoServerError && error.code === 11000;

// Turns errors from the model and the database into status codes. A1.11 moves this to one central handler.
const sendError = (error: unknown, res: Response): void => {
  if (error instanceof mongoose.Error.ValidationError) {
    const messages = Object.entries(error.errors).map(([field, e]) => [field, e.message]);
    sendInvalidInput(res, Object.fromEntries(messages) as Record<string, string>);
    return;
  }
  if (isDuplicateError(error)) {
    res.status(409).json({ message: 'Movie already exists' });
    return;
  }
  console.error('Movie request failed', error);
  res.status(500).json({ message: 'Internal server error' });
};

type Handler = (req: Request, res: Response) => Promise<void>;

const withErrors =
  (handler: Handler): RequestHandler =>
  async (req, res) => {
    try {
      await handler(req, res);
    } catch (error) {
      sendError(error, res);
    }
  };

// For the routes with an :id. A malformed id is answered here, before any database call.
const withMovieId = (
  handler: (id: string, req: Request, res: Response) => Promise<void>,
): RequestHandler =>
  withErrors(async (req, res) => {
    const { id } = req.params;
    if (typeof id !== 'string' || !mongoose.isObjectIdOrHexString(id)) {
      res.status(400).json({ message: 'Invalid movie id' });
      return;
    }
    await handler(id, req, res);
  });

export const getMovies: RequestHandler = withErrors(async (_req, res) => {
  res.status(200).json(await Movie.find().lean());
});

export const getMovieById: RequestHandler = withMovieId(async (id, _req, res) => {
  const movie = await Movie.findById(id).lean();
  if (!movie) {
    sendNotFound(res);
    return;
  }
  res.status(200).json(movie);
});

export const createMovie: RequestHandler = withErrors(async (req, res) => {
  const { fields, wrongTypes } = readFields(req.body);
  if (Object.keys(wrongTypes).length > 0) {
    sendInvalidInput(res, wrongTypes);
    return;
  }
  const movie = await new Movie(fields).save(); // save() checks all the rules first
  res.status(201).json(movie);
});

export const updateMovie: RequestHandler = withMovieId(async (id, req, res) => {
  const { fields, wrongTypes } = readFields(req.body);
  if (Object.keys(wrongTypes).length > 0) {
    sendInvalidInput(res, wrongTypes);
    return;
  }
  if (Object.keys(fields).length === 0) {
    res.status(400).json({ message: 'No editable fields were sent' });
    return;
  }
  // Check the sent fields before looking for the movie, so 400 comes before 404.
  await new Movie(fields).validate(Object.keys(fields));

  const movie = await Movie.findById(id);
  if (!movie) {
    sendNotFound(res);
    return;
  }
  movie.set(fields);
  await movie.save();
  res.status(200).json(movie);
});

export const deleteMovie: RequestHandler = withMovieId(async (id, _req, res) => {
  const movie = await Movie.findByIdAndDelete(id).lean();
  if (!movie) {
    sendNotFound(res);
    return;
  }
  res.status(204).send();
});
