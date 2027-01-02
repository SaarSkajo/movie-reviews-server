import type { Express } from 'express';
import request from 'supertest';
import { Movie } from '../models/movieModel';
import { createMovie, type MovieResponse } from './helpers/movieHelper';
import { startTestApp, stopTestApp } from './helpers/testApp';

let app: Express;

// These tests only read, so they share one set of movies.
beforeAll(async () => {
  app = await startTestApp();
  await Movie.deleteMany({});
  const movies = [
    {
      title: 'heat',
      releaseYear: 1995,
      genres: ['Crime', 'Drama'],
      director: 'Michael Mann',
      actors: ['Al Pacino', 'Robert De Niro'],
    },
    {
      title: 'Alien',
      releaseYear: 1979,
      genres: ['Horror', 'Sci-Fi'],
      director: 'Ridley Scott',
      actors: ['Sigourney Weaver', 'Tom Skerritt'],
    },
    {
      title: 'Casino',
      releaseYear: 1995,
      genres: ['Crime'],
      director: 'Martin Scorsese',
      actors: ['Robert De Niro', 'Sharon Stone'],
    },
    {
      title: 'Seven (Se7en)',
      releaseYear: 1995,
      genres: ['Crime', 'Mystery'],
      director: 'David Fincher',
      actors: ['Brad Pitt', 'Morgan Freeman'],
    },
    {
      title: 'Gladiator',
      releaseYear: 2000,
      genres: ['Action', 'Drama'],
      director: 'Ridley Scott',
      actors: ['Russell Crowe', 'Joaquin Phoenix'],
    },
    {
      title: 'Élan.*\\d',
      releaseYear: 2010,
      genres: ['Drama'],
      director: "Conan O'Brien",
      actors: ['Ann Lee', 'Bob Ray'],
    },
  ];
  for (const movie of movies) await createMovie(app, movie); // one by one, so the _id order is known
});

afterAll(async () => {
  await Movie.deleteMany({});
  await stopTestApp();
});

interface MoviePage {
  items: MovieResponse[];
  total: number;
  page: number;
  limit: number;
}

const search = async (query: Record<string, string | number>): Promise<MoviePage> => {
  const res = await request(app).get('/movies').query(query).expect(200);
  return res.body as MoviePage;
};

const titles = async (query: Record<string, string | number>): Promise<string[]> =>
  (await search(query)).items.map(({ title }) => title);

describe('Filters', () => {
  it.each([
    ['part of a title, in any letter case', { title: 'EA' }, ['heat']],
    ['a letter with an accent, in any letter case', { title: 'élan' }, ['Élan.*\\d']],
    ['part of a director', { director: 'scott' }, ['Alien', 'Gladiator']],
    ['part of any actor', { actor: 'de niro' }, ['Casino', 'heat']],
    ['a genre, in any letter case', { genre: 'sci-fi' }, ['Alien']],
    ['an exact year', { year: 2000 }, ['Gladiator']],
    [
      'a range that includes both ends',
      { minYear: 1995, maxYear: 2000 },
      ['Casino', 'Gladiator', 'heat', 'Seven (Se7en)'],
    ],
    ['only minYear', { minYear: 2000 }, ['Gladiator', 'Élan.*\\d']],
    ['only maxYear', { maxYear: 1979 }, ['Alien']],
    ['year together with a range', { year: 1995, minYear: 1996 }, []],
    [
      'all the filters together',
      {
        title: 'a',
        director: 'mann',
        actor: 'pacino',
        genre: 'Drama',
        year: 1995,
        minYear: 1990,
        maxYear: 2000,
      },
      ['heat'],
    ],
    ['filters that no single movie matches', { title: 'heat', genre: 'Horror' }, []],
  ] as [string, Record<string, string | number>, string[]][])(
    'finds %s',
    async (_name, query, expected) => {
      const found = await titles({ ...query, sort: 'title' });
      expect(found.sort()).toEqual([...expected].sort());
    },
  );

  it.each([
    ['(', ['Seven (Se7en)']],
    ['.*', ['Élan.*\\d']],
    ['\\d', ['Élan.*\\d']],
    ['^heat$', []],
    ['a|b', []],
    ['[a-z]', []],
  ])('searches %s as plain text', async (title, expected) => {
    await expect(titles({ title })).resolves.toEqual(expected);
  });
});

describe('Sort', () => {
  it.each([
    ['title', ['Alien', 'Casino', 'Élan.*\\d', 'Gladiator', 'heat', 'Seven (Se7en)']],
    ['-title', ['Seven (Se7en)', 'heat', 'Gladiator', 'Élan.*\\d', 'Casino', 'Alien']],
    ['releaseYear', ['Alien', 'heat', 'Casino', 'Seven (Se7en)', 'Gladiator', 'Élan.*\\d']],
    ['-releaseYear', ['Élan.*\\d', 'Gladiator', 'heat', 'Casino', 'Seven (Se7en)', 'Alien']],
  ])('sorts by %s', async (sort, expected) => {
    await expect(titles({ sort })).resolves.toEqual(expected);
  });

  it('puts the newest movies first by default', async () => {
    await expect(titles({})).resolves.toEqual(await titles({ sort: '-releaseYear' }));
  });
});

describe('Paging', () => {
  it('returns every movie exactly once, also when the years are equal', async () => {
    const pages = await Promise.all([1, 2, 3].map((page) => titles({ page, limit: 2 })));
    expect(pages.map((page) => page.length)).toEqual([2, 2, 2]);
    expect(pages.flat()).toEqual(await titles({}));
  });

  it('counts all the matches in total, not only this page', async () => {
    const page = await search({ year: 1995, limit: 1, page: 2 });
    expect(page).toMatchObject({ total: 3, page: 2, limit: 1 });
    expect(page.items).toHaveLength(1);
  });

  it('returns an empty page after the last one', async () => {
    await expect(search({ page: 99 })).resolves.toEqual({
      items: [],
      total: 6,
      page: 99,
      limit: 20,
    });
  });
});

describe('Bad queries', () => {
  it.each([
    'title=%00',
    'title=a&title=b',
    'genre=Cooking',
    'minYear=2000&maxYear=1990',
    'sort=rating',
    'page=0',
  ])('returns 400 for %s', async (query) => {
    const res = await request(app).get(`/movies?${query}`);
    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ message: 'Invalid input' });
  });

  it('never passes a query operator to the database', async () => {
    await expect(search({ 'title[$ne]': 'heat' })).resolves.toMatchObject({ total: 6 });
  });
});
