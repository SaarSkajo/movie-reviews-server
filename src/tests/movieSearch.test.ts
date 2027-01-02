import { parseMovieSearch } from '../types/movieSearch';

const details = (query: Record<string, unknown>): string[] => {
  const result = parseMovieSearch(query);
  return result.ok ? [] : Object.keys(result.details);
};

describe('parseMovieSearch', () => {
  it('uses the defaults when nothing is sent, and ignores unknown params', () => {
    expect(parseMovieSearch({ color: 'red', 'title[$ne]': 'x' })).toEqual({
      ok: true,
      value: { sort: '-releaseYear', page: 1, limit: 20 },
    });
  });

  it('reads and trims every param', () => {
    const query = {
      title: ' heat ',
      director: ' mann',
      actor: 'pacino ',
      genre: ' sci-fi ',
      year: '1995',
      minYear: '1990',
      maxYear: '2000',
      sort: '-title',
      page: '2',
      limit: '5',
    };
    expect(parseMovieSearch(query)).toEqual({
      ok: true,
      value: {
        title: 'heat',
        director: 'mann',
        actor: 'pacino',
        genre: 'Sci-Fi',
        year: 1995,
        minYear: 1990,
        maxYear: 2000,
        sort: '-title',
        page: 2,
        limit: 5,
      },
    });
  });

  it.each(['title', 'director', 'actor', 'genre', 'year', 'minYear', 'maxYear', 'sort', 'page'])(
    'refuses %s when it is empty, only spaces or sent twice',
    (name) => {
      expect(details({ [name]: '' })).toEqual([name]);
      expect(details({ [name]: '  ' })).toEqual([name]);
      expect(details({ [name]: ['1995', '1995'] })).toEqual([name]);
    },
  );

  it.each([
    ['title', 200],
    ['director', 100],
    ['actor', 100],
  ])('accepts %s up to %i characters, and no null character', (name, max) => {
    expect(details({ [name]: 'a'.repeat(max) })).toEqual([]);
    expect(details({ [name]: 'a'.repeat(max + 1) })).toEqual([name]);
    expect(details({ [name]: 'a\0b' })).toEqual([name]);
  });

  it.each(['abc', '1.5', '-1', '1e3', '0x10', '9'.repeat(400)])('refuses the year %s', (year) => {
    expect(details({ year, minYear: year, maxYear: year })).toEqual(['year', 'minYear', 'maxYear']);
  });

  it('accepts a range of one year, but not one that ends before it starts', () => {
    expect(details({ minYear: '1995', maxYear: '1995' })).toEqual([]);
    expect(details({ minYear: '1996', maxYear: '1995' })).toEqual(['minYear']);
  });

  it.each(['title', '-title', 'releaseYear', '-releaseYear'])('accepts sort=%s', (sort) => {
    expect(details({ sort })).toEqual([]);
  });

  // The rating sorts arrive after A1.7.
  it.each(['rating', '-rating', 'director', 'Title', 'constructor'])('refuses sort=%s', (sort) => {
    expect(details({ sort })).toEqual(['sort']);
  });

  it('reports all the bad params together, including paging', () => {
    expect(details({ genre: 'Cooking', year: 'x', limit: '101' }).sort()).toEqual([
      'genre',
      'limit',
      'year',
    ]);
  });
});
