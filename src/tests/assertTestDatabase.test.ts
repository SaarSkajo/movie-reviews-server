import { assertTestDatabase } from './helpers/assertTestDatabase';

const check = (url: string | undefined) => (): void => {
  assertTestDatabase(url);
};

it.each([
  'mongodb://127.0.0.1:27017/movie-reviews-test',
  'mongodb://127.0.0.1:27017/movie-reviews-test?retryWrites=true&w=majority',
  'mongodb+srv://dana:pass@cluster.example.net/movie-reviews-test?appName=x/y',
  'mongodb://one:27017,two:27017/movie-reviews-test?replicaSet=rs0',
])('accepts %s', (url) => {
  expect(check(url)).not.toThrow();
});

it.each([
  ['another database', 'mongodb://127.0.0.1:27017/movie-reviews'],
  ['another database, with options', 'mongodb://127.0.0.1:27017/movie-reviews?retryWrites=true'],
  ['"-test" only in the options', 'mongodb://127.0.0.1:27017/movie-reviews?appName=/x-test'],
  ['"-test" only in the host', 'mongodb://db-test/movie-reviews'],
  ['"-test" only after a #', 'mongodb://127.0.0.1:27017/movie-reviews#-test'],
  ['no database name', 'mongodb://127.0.0.1:27017'],
  ['no database name, with options', 'mongodb://127.0.0.1:27017/?appName=x-test'],
  ['"-test" in the middle of the name', 'mongodb://127.0.0.1:27017/movie-test-reviews'],
  ['something that is not an address', 'movie-reviews-test'],
])('refuses %s', (_name, url) => {
  expect(check(url)).toThrow('must end with "-test"');
});

it.each([undefined, ''])('says how to create .env.test when there is no address (%p)', (url) => {
  expect(check(url)).toThrow('Copy .env.test.example to .env.test');
});

it('never shows the address, because it can contain a password', () => {
  let message = '';
  try {
    assertTestDatabase('mongodb://dana:top-secret@private-host/real-data');
  } catch (error) {
    message = String(error);
  }
  expect(message).toContain('DATABASE_URL');
  expect(message).not.toMatch(/top-secret|private-host|real-data|dana/);
});
