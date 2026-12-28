import type { Express } from 'express';
import mongoose from 'mongoose';
import request from 'supertest';
import { Movie } from '../models/movieModel';
import { initApp } from '../server';

const validMovie = {
  title: 'The Shawshank Redemption',
  releaseYear: 1994,
  genres: ['Drama'],
  director: 'Frank Darabont',
  actors: ['Tim Robbins', 'Morgan Freeman'],
  description: 'A banker is sentenced to life in Shawshank prison.',
};

// What the server adds. toEqual also fails on extra fields, so this checks that __v is hidden.
const serverFields = {
  _id: expect.any(String) as string,
  createdAt: expect.any(String) as string,
  updatedAt: expect.any(String) as string,
};

const unknownId = '507f1f77bcf86cd799439011'; // a valid ObjectId that no movie has

// Each case breaks exactly one rule.
const brokenRules: [string, string, object][] = [
  ['an empty title', 'title', { title: '   ' }],
  ['a title over 200 characters', 'title', { title: 'a'.repeat(201) }],
  ['a year before 1888', 'releaseYear', { releaseYear: 1887 }],
  ['a year too far ahead', 'releaseYear', { releaseYear: new Date().getFullYear() + 6 }],
  ['no genres', 'genres', { genres: [] }],
  ['an unknown genre', 'genres', { genres: ['Drama', 'Cooking'] }],
  ['a director over 100 characters', 'director', { director: 'a'.repeat(101) }],
  ['only 1 actor', 'actors', { actors: ['Tim Robbins'] }],
  ['51 actors', 'actors', { actors: Array.from({ length: 51 }, (_, i) => `Actor ${String(i)}`) }],
  ['a repeated actor', 'actors', { actors: ['Tim Robbins', ' Tim Robbins '] }],
  ['a repeated actor in a different letter case', 'actors', { actors: ['Al Pacino', 'AL PACINO'] }],
  ['an actor over 100 characters', 'actors', { actors: ['Tim Robbins', 'a'.repeat(101)] }],
  ['a description over 2000 characters', 'description', { description: 'a'.repeat(2001) }],
];

let app: Express;

beforeAll(async () => {
  app = await initApp();
  // These tests delete all movies, so never run them on the development database.
  if (!mongoose.connection.name.endsWith('-test')) throw new Error('Not a test database');
});

beforeEach(async () => {
  await Movie.deleteMany({});
});

afterAll(async () => {
  await mongoose.connection.close();
});

// Each test creates the movie it needs, so tests don't depend on each other.
const createMovie = async (change: object = {}): Promise<string> => {
  const res = await request(app)
    .post('/movies')
    .send({ ...validMovie, ...change });
  expect(res.status).toBe(201);
  return String(res.body._id);
};

describe('initApp', () => {
  it('fails when the unique index cannot be created', async () => {
    const init = jest.spyOn(Movie, 'init').mockRejectedValueOnce(new Error('index failed'));
    await expect(initApp()).rejects.toThrow('index failed');
    init.mockRestore();
  });
});

describe('POST /movies', () => {
  it('creates a movie and returns 201', async () => {
    const res = await request(app).post('/movies').send(validMovie);
    expect(res.status).toBe(201);
    expect(res.body).toEqual({ ...validMovie, ...serverFields });
  });

  it('saves the movie in the database', async () => {
    const id = await createMovie();
    await expect(Movie.findById(id).lean()).resolves.toMatchObject(validMovie);
  });

  it('trims strings', async () => {
    const res = await request(app)
      .post('/movies')
      .send({ ...validMovie, title: '  Heat ', actors: [' Al Pacino', 'Robert De Niro '] });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ title: 'Heat', actors: ['Al Pacino', 'Robert De Niro'] });
  });

  it.each(Object.keys(validMovie))('returns 400 when %s is missing', async (field) => {
    const res = await request(app)
      .post('/movies')
      .send({ ...validMovie, [field]: undefined });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      message: 'Invalid input',
      details: {
        [field]: expect.stringMatching(new RegExp(`^${field} (is required|must)`)) as string,
      },
    });
  });

  it.each([
    ['text that is not a number', { releaseYear: 'not a year' }],
    ['a number sent as text', { releaseYear: '1994' }],
    ['a year that is not whole', { releaseYear: 1994.5 }],
    ['a number as the title', { title: 5 }],
  ])('returns 400 for the wrong type: %s', async (_name, change) => {
    const res = await request(app)
      .post('/movies')
      .send({ ...validMovie, ...change });
    expect(res.status).toBe(400);
  });

  it.each(brokenRules)('returns 400 for %s', async (_name, field, change) => {
    const res = await request(app)
      .post('/movies')
      .send({ ...validMovie, ...change });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      message: expect.any(String) as string,
      details: { [field]: expect.any(String) as string },
    });
    await expect(Movie.countDocuments()).resolves.toBe(0);
  });

  it('returns 409 for the same title and year in a different letter case', async () => {
    await createMovie();
    const res = await request(app)
      .post('/movies')
      .send({ ...validMovie, title: validMovie.title.toUpperCase() });
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ message: 'Movie already exists' });
  });

  it('allows the same title in a different year', async () => {
    await createMovie();
    await createMovie({ releaseYear: 2020 });
  });
});

describe('GET /movies', () => {
  it('returns 200 with an empty list when there are no movies', async () => {
    const res = await request(app).get('/movies');
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  it('returns 200 with the saved movies', async () => {
    const id = await createMovie();
    const res = await request(app).get('/movies');
    expect(res.status).toBe(200);
    expect(res.body).toEqual([{ ...validMovie, ...serverFields, _id: id }]);
  });
});

describe('Unexpected error', () => {
  it('returns 500 without internal details', async () => {
    const log = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const find = jest.spyOn(Movie, 'find').mockImplementation(() => {
      throw new Error('secret detail');
    });
    const res = await request(app).get('/movies');
    find.mockRestore();
    log.mockRestore();
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ message: 'Internal server error' });
  });
});

describe('GET /movies/:id', () => {
  it('returns 200 with the movie', async () => {
    const id = await createMovie();
    const res = await request(app).get(`/movies/${id}`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ...validMovie, ...serverFields, _id: id });
  });
});

describe('PUT /movies/:id', () => {
  it('changes only the sent fields, also in the database', async () => {
    const id = await createMovie();
    const res = await request(app).put(`/movies/${id}`).send({ title: 'New title' });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ...validMovie, ...serverFields, _id: id, title: 'New title' });
    await expect(Movie.findById(id).lean()).resolves.toMatchObject({
      ...validMovie,
      title: 'New title',
    });
  });

  it('returns 400 when no editable field is sent', async () => {
    const id = await createMovie();
    const res = await request(app).put(`/movies/${id}`).send({});
    expect(res.status).toBe(400);
  });

  it('returns 400 when a sent field has the wrong type', async () => {
    const id = await createMovie();
    const res = await request(app).put(`/movies/${id}`).send({ actors: 'Tim Robbins' });
    expect(res.status).toBe(400);
  });

  it.each(brokenRules)(
    'returns 400 for %s and keeps the saved movie',
    async (_name, field, change) => {
      const id = await createMovie();
      const res = await request(app).put(`/movies/${id}`).send(change);
      expect(res.status).toBe(400);
      expect(res.body).toHaveProperty(['details', field]);
      await expect(Movie.findById(id).lean()).resolves.toMatchObject(validMovie);
    },
  );

  it('checks the rules (400) before it looks for the movie (404)', async () => {
    const res = await request(app)
      .put(`/movies/${unknownId}`)
      .send({ actors: ['Tim Robbins'] });
    expect(res.status).toBe(400);
  });

  it('returns 409 when the change makes it the same as another movie', async () => {
    await createMovie();
    const id = await createMovie({ title: 'Heat' });
    const res = await request(app)
      .put(`/movies/${id}`)
      .send({ title: validMovie.title.toLowerCase() });
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ message: 'Movie already exists' });
  });

  it('allows changing only the letter case of its own title', async () => {
    const id = await createMovie();
    const res = await request(app)
      .put(`/movies/${id}`)
      .send({ title: validMovie.title.toUpperCase() });
    expect(res.status).toBe(200);
  });
});

describe('DELETE /movies/:id', () => {
  it('returns 204 and the movie is gone', async () => {
    const id = await createMovie();
    const res = await request(app).delete(`/movies/${id}`);
    expect(res.status).toBe(204);
    await expect(Movie.countDocuments()).resolves.toBe(0);
  });
});

describe.each(['get', 'put', 'delete'] as const)('%s /movies/:id with a bad id', (method) => {
  it('returns 400 for a malformed id', async () => {
    const res = await request(app)[method]('/movies/999').send({ title: 'New title' });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ message: 'Invalid movie id' });
  });

  it('returns 404 for a valid id that does not exist', async () => {
    const res = await request(app)[method](`/movies/${unknownId}`).send({ title: 'New title' });
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ message: 'Movie not found' });
  });
});
