// The name comes after the host and before any ?options. An address in any other form is refused.
const DATABASE_NAME = /^mongodb(?:\+srv)?:\/\/[^/?#]+\/([^/?#]+)(?:\?|$)/;

// The tests delete whole collections, so they must never run on a real database.
// The messages never include the address, because it can contain a password.
export const assertTestDatabase = (databaseUrl: string | undefined): void => {
  if (databaseUrl === undefined || databaseUrl === '') {
    throw new Error(
      'Missing env variable DATABASE_URL for the tests. Copy .env.test.example to .env.test',
    );
  }
  const name = DATABASE_NAME.exec(databaseUrl)?.[1];
  if (!name?.endsWith('-test')) {
    throw new Error(
      'The tests delete data, so the database name in DATABASE_URL must end with "-test". Check .env.test',
    );
  }
};
