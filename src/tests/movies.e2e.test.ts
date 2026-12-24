import type { Express } from 'express';
import request from 'supertest';
import { initApp } from '../server';

const validMovie = {
  title: 'The Shawshank Redemption',
  releaseYear: 1994,
  genres: ['Drama'],
  director: 'Frank Darabont',
  actors: ['Tim Robbins', 'Morgan Freeman'],
  description: 'A banker is sentenced to life in Shawshank prison.',
};

let app: Express;

beforeAll(async () => {
  app = await initApp();
});

// Each test creates the movie it needs, so tests don't depend on each other.
const createMovie = async (): Promise<string> => {
  const res = await request(app).post('/movies').send(validMovie);
  expect(res.status).toBe(201);
  return String(res.body._id);
};

describe('POST /movies', () => {
  it('creates a movie and returns 201 with an _id', async () => {
    const res = await request(app).post('/movies').send(validMovie);
    expect(res.status).toBe(201);
    expect(res.body).toEqual({ ...validMovie, _id: expect.any(String) as string });
  });

  it('returns 400 when a required field is missing', async () => {
    const res = await request(app)
      .post('/movies')
      .send({ ...validMovie, title: undefined });
    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty('message');
  });

  it('returns 400 when a field has the wrong type', async () => {
    const res = await request(app)
      .post('/movies')
      .send({ ...validMovie, releaseYear: 'not a year' });
    expect(res.status).toBe(400);
  });
});

describe('GET /movies', () => {
  it('returns 200 with a list that includes a new movie', async () => {
    const id = await createMovie();
    const res = await request(app).get('/movies');
    expect(res.status).toBe(200);
    expect(res.body).toContainEqual({ ...validMovie, _id: id });
  });
});

describe('GET /movies/:id', () => {
  it('returns 200 with the movie', async () => {
    const id = await createMovie();
    const res = await request(app).get(`/movies/${id}`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ...validMovie, _id: id });
  });

  it('returns 404 with a message for an unknown id', async () => {
    const res = await request(app).get('/movies/999');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ message: 'Movie not found' });
  });
});

describe('PUT /movies/:id', () => {
  it('changes only the sent fields', async () => {
    const id = await createMovie();
    const res = await request(app).put(`/movies/${id}`).send({ title: 'New title' });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ...validMovie, _id: id, title: 'New title' });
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

  it('returns 404 with a message for an unknown id', async () => {
    const res = await request(app).put('/movies/999').send({ title: 'New title' });
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ message: 'Movie not found' });
  });
});

describe('DELETE /movies/:id', () => {
  it('returns 204 and the movie is gone', async () => {
    const id = await createMovie();
    const res = await request(app).delete(`/movies/${id}`);
    expect(res.status).toBe(204);
    expect((await request(app).get(`/movies/${id}`)).status).toBe(404);
  });

  it('returns 404 with a message for an unknown id', async () => {
    const res = await request(app).delete('/movies/999');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ message: 'Movie not found' });
  });
});
