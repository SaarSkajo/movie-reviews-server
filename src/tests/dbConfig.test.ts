import { loadDbConfig } from '../config/dbConfig';

describe('loadDbConfig', () => {
  it('returns the database URL', () => {
    const url = 'mongodb://127.0.0.1:27017/example';
    expect(loadDbConfig({ DATABASE_URL: url })).toEqual({ databaseUrl: url });
  });

  it.each([undefined, ''])('names DATABASE_URL when it is missing or empty (%p)', (value) => {
    expect(() => loadDbConfig({ DATABASE_URL: value })).toThrow('DATABASE_URL');
  });
});
