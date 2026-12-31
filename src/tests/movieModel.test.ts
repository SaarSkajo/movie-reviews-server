import mongoose from 'mongoose';
import { GENRES, Movie } from '../models/movieModel';
import { brokenRules, manyActors, validMovie } from './helpers/movieHelper';

// No database needed: validate() runs in memory. That a broken rule returns 400 is tested in movies.e2e.test.ts.

const invalidFields = async (change: object): Promise<string[]> => {
  try {
    await new Movie({ ...validMovie, ...change }).validate();
    return [];
  } catch (error) {
    if (error instanceof mongoose.Error.ValidationError) return Object.keys(error.errors);
    throw error;
  }
};

describe('Movie model', () => {
  it.each([
    ['the year 1888', { releaseYear: 1888 }],
    ['a year 5 years ahead', { releaseYear: new Date().getFullYear() + 5 }],
    ['a title of 200 characters', { title: 'a'.repeat(200) }],
    ['a title of 200 characters with spaces around it', { title: ` ${'a'.repeat(200)} ` }],
    ['a director of 100 characters', { director: 'a'.repeat(100) }],
    ['a description of 2000 characters', { description: 'a'.repeat(2000) }],
    ['2 actors', { actors: manyActors(2) }],
    ['50 actors', { actors: manyActors(50) }],
    ['an actor name of 100 characters', { actors: ['Tim Robbins', 'a'.repeat(100)] }],
    ['all the genres', { genres: [...GENRES] }],
  ])('accepts %s', async (_name, change) => {
    await expect(invalidFields(change)).resolves.toEqual([]);
  });

  it.each(brokenRules)('rejects %s', async (_name, field, change) => {
    await expect(invalidFields(change)).resolves.toEqual([field]);
  });

  it('has the 21 agreed genres', () => {
    expect(new Set(GENRES).size).toBe(21);
  });

  it('has one unique index, on title and year, that ignores letter case', () => {
    expect(Movie.schema.indexes()).toEqual([
      [
        { title: 1, releaseYear: 1 },
        expect.objectContaining({ unique: true, collation: { locale: 'en', strength: 2 } }),
      ],
    ]);
  });
});
