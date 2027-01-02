import express from 'express';
import request from 'supertest';
import { movieRouter } from '../routes/movieRoutes';
import * as movieService from '../services/movieService';

jest.mock('../services/movieService');
const searchMock = jest.mocked(movieService.searchMovies);

// Only the movie router and a mocked service, so this suite never needs a database.
const app = express();
app.use('/movies', movieRouter);

beforeEach(() => {
  jest.resetAllMocks();
});

describe('GET /movies', () => {
  it('passes the checked search to the service and returns its page', async () => {
    const page = { items: [], total: 0, page: 2, limit: 5 };
    searchMock.mockResolvedValue(page);
    const res = await request(app).get('/movies?genre=drama&page=2&limit=5');
    expect(res.status).toBe(200);
    expect(res.body).toEqual(page);
    expect(searchMock).toHaveBeenCalledWith({
      genre: 'Drama',
      sort: '-releaseYear',
      page: 2,
      limit: 5,
    });
  });

  it('returns 400 with details for a bad query, without calling the service', async () => {
    const res = await request(app).get('/movies?minYear=abc&limit=500');
    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      message: 'Invalid input',
      details: {
        minYear: 'Must be a whole number',
        limit: 'Must be a whole number from 1 to 100',
      },
    });
    expect(searchMock).not.toHaveBeenCalled();
  });
});
