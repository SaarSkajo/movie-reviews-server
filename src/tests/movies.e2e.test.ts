import type { Express } from 'express';
import request from 'supertest';
import { Movie } from '../models/movieModel';
import { initApp } from '../server';
import { brokenRules, createMovie, validMovie } from './helpers/movieHelper';
import { startTestApp, stopTestApp, UNKNOWN_ID } from './helpers/testApp';

// What the server adds. toEqual also fails on extra fields, so this checks that __v is hidden.
const serverFields = {
  _id: expect.any(String) as string,
  createdAt: expect.any(String) as string,
  updatedAt: expect.any(String) as string,
};

let app: Express;

beforeAll(async () => {
  app = await startTestApp();
});

// Each test creates the movie it needs, so tests don't depend on each other.
beforeEach(async () => {
  await Movie.deleteMany({});
});

afterAll(stopTestApp);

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
    const { _id: id } = await createMovie(app);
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
    await createMovie(app);
    const res = await request(app)
      .post('/movies')
      .send({ ...validMovie, title: validMovie.title.toUpperCase() });
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ message: 'Movie already exists' });
  });

  it('saves only one movie when several requests create it at the same moment', async () => {
    const responses = await Promise.all(
      Array.from({ length: 5 }, () => request(app).post('/movies').send(validMovie)),
    );
    expect(responses.map((res) => res.status).sort()).toEqual([201, 409, 409, 409, 409]);
    await expect(Movie.countDocuments()).resolves.toBe(1);
  });

  it('allows the same title in a different year', async () => {
    await createMovie(app);
    await createMovie(app, { releaseYear: 2020 });
  });
});

describe('Fields that only the server sets', () => {
  const forged = { _id: UNKNOWN_ID, createdAt: '2000-01-01', updatedAt: '2000-01-01' };

  it('POST ignores them', async () => {
    const res = await request(app)
      .post('/movies')
      .send({ ...validMovie, ...forged });
    expect(res.status).toBe(201);
    expect(res.body._id).not.toBe(UNKNOWN_ID);
    expect(res.body.createdAt).not.toMatch(/^2000/);
    expect(res.body.updatedAt).not.toMatch(/^2000/);
  });

  it('PUT ignores them', async () => {
    const movie = await createMovie(app);
    const res = await request(app)
      .put(`/movies/${movie._id}`)
      .send({ ...forged, title: 'Heat' });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ _id: movie._id, createdAt: movie.createdAt, title: 'Heat' });
    expect(res.body.updatedAt).not.toMatch(/^2000/);
  });

  it('PUT changes updatedAt and keeps createdAt', async () => {
    const { _id } = await createMovie(app);
    const old = new Date('2020-01-01');
    await Movie.updateOne(
      { _id },
      { createdAt: old, updatedAt: old },
      { timestamps: false, overwriteImmutable: true },
    );
    const res = await request(app).put(`/movies/${_id}`).send({ title: 'Heat' });
    expect(res.body.createdAt).toBe(old.toISOString());
    expect(new Date(String(res.body.updatedAt)).getTime()).toBeGreaterThan(old.getTime());
  });
});

describe('GET /movies', () => {
  it('returns 200 with an empty list when there are no movies', async () => {
    const res = await request(app).get('/movies');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ items: [], total: 0, page: 1, limit: 20 });
  });

  it('returns 200 with the saved movies', async () => {
    const { _id: id } = await createMovie(app);
    const res = await request(app).get('/movies');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      items: [{ ...validMovie, ...serverFields, _id: id }],
      total: 1,
      page: 1,
      limit: 20,
    });
  });
});

describe('Unexpected error', () => {
  it.each([
    ['reading', 'get', 'find'],
    ['saving', 'post', 'save'],
  ] as const)('returns 500 without internal details when %s fails', async (_name, method, step) => {
    const log = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const fail = (): never => {
      throw new Error('secret detail');
    };
    const broken =
      step === 'find'
        ? jest.spyOn(Movie, 'find').mockImplementation(fail)
        : jest.spyOn(Movie.prototype, 'save').mockImplementation(fail);
    const res = await request(app)[method]('/movies').send(validMovie);
    broken.mockRestore();
    log.mockRestore();
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ message: 'Internal server error' });
  });
});

describe('GET /movies/:id', () => {
  it('returns 200 with the movie', async () => {
    const { _id: id } = await createMovie(app);
    const res = await request(app).get(`/movies/${id}`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ...validMovie, ...serverFields, _id: id });
  });
});

describe('PUT /movies/:id', () => {
  it('changes only the sent fields, also in the database', async () => {
    const { _id: id } = await createMovie(app);
    const res = await request(app).put(`/movies/${id}`).send({ title: 'New title' });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ...validMovie, ...serverFields, _id: id, title: 'New title' });
    await expect(Movie.findById(id).lean()).resolves.toMatchObject({
      ...validMovie,
      title: 'New title',
    });
  });

  it('returns 400 when no editable field is sent', async () => {
    const { _id: id } = await createMovie(app);
    const res = await request(app).put(`/movies/${id}`).send({});
    expect(res.status).toBe(400);
  });

  it('returns 400 when a sent field has the wrong type', async () => {
    const { _id: id } = await createMovie(app);
    const res = await request(app).put(`/movies/${id}`).send({ actors: 'Tim Robbins' });
    expect(res.status).toBe(400);
  });

  it.each(brokenRules)(
    'returns 400 for %s and keeps the saved movie',
    async (_name, field, change) => {
      const { _id: id } = await createMovie(app);
      const res = await request(app).put(`/movies/${id}`).send(change);
      expect(res.status).toBe(400);
      expect(res.body).toHaveProperty(['details', field]);
      await expect(Movie.findById(id).lean()).resolves.toMatchObject(validMovie);
    },
  );

  it('checks the rules (400) before it looks for the movie (404)', async () => {
    const res = await request(app)
      .put(`/movies/${UNKNOWN_ID}`)
      .send({ actors: ['Tim Robbins'] });
    expect(res.status).toBe(400);
  });

  it('returns 409 when the change makes it the same as another movie', async () => {
    await createMovie(app);
    const { _id: id } = await createMovie(app, { title: 'Heat' });
    const res = await request(app)
      .put(`/movies/${id}`)
      .send({ title: validMovie.title.toLowerCase() });
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ message: 'Movie already exists' });
  });

  it('allows changing only the letter case of its own title', async () => {
    const { _id: id } = await createMovie(app);
    const res = await request(app)
      .put(`/movies/${id}`)
      .send({ title: validMovie.title.toUpperCase() });
    expect(res.status).toBe(200);
  });
});

describe('DELETE /movies/:id', () => {
  it('returns 204 and the movie is gone', async () => {
    const { _id: id } = await createMovie(app);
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
    const res = await request(app)[method](`/movies/${UNKNOWN_ID}`).send({ title: 'New title' });
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ message: 'Movie not found' });
  });
});
