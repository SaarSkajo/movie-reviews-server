import type { Express } from 'express';
import request from 'supertest';
import type { MovieFields } from '../../models/movieModel';

export const validMovie: MovieFields = {
  title: 'The Shawshank Redemption',
  releaseYear: 1994,
  genres: ['Drama'],
  director: 'Frank Darabont',
  actors: ['Tim Robbins', 'Morgan Freeman'],
  description: 'A banker is sentenced to life in Shawshank prison.',
};

// A movie as the API returns it.
export type MovieResponse = MovieFields & { _id: string; createdAt: string; updatedAt: string };

// Creates a movie through the API, for any test that needs one:
//   const { _id } = await createMovie(app, { title: 'Heat' });
export const createMovie = async (
  app: Express,
  change: Partial<MovieFields> = {},
): Promise<MovieResponse> => {
  // expect() makes a failed setup stop here, not later in the test that needed the movie.
  const res = await request(app)
    .post('/movies')
    .send({ ...validMovie, ...change })
    .expect(201);
  return res.body as MovieResponse;
};

export const manyActors = (count: number): string[] =>
  Array.from({ length: count }, (_, i) => `Actor ${String(i)}`);

// Each case breaks exactly one rule, just past the limit: [description, field, change].
export const brokenRules: [string, string, Partial<MovieFields>][] = [
  ['an empty title', 'title', { title: '   ' }],
  ['a title over 200 characters', 'title', { title: 'a'.repeat(201) }],
  ['a year before 1888', 'releaseYear', { releaseYear: 1887 }],
  ['a year too far ahead', 'releaseYear', { releaseYear: new Date().getFullYear() + 6 }],
  ['no genres', 'genres', { genres: [] }],
  ['an unknown genre', 'genres', { genres: ['Drama', 'Cooking'] }],
  ['a director over 100 characters', 'director', { director: 'a'.repeat(101) }],
  ['only 1 actor', 'actors', { actors: ['Tim Robbins'] }],
  ['51 actors', 'actors', { actors: manyActors(51) }],
  ['an empty actor name', 'actors', { actors: ['Tim Robbins', ' '] }],
  ['a repeated actor', 'actors', { actors: ['Tim Robbins', ' Tim Robbins '] }],
  ['a repeated actor in a different letter case', 'actors', { actors: ['Al Pacino', 'AL PACINO'] }],
  ['an actor over 100 characters', 'actors', { actors: ['Tim Robbins', 'a'.repeat(101)] }],
  ['a description over 2000 characters', 'description', { description: 'a'.repeat(2001) }],
];
