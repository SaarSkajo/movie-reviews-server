export interface DbConfig {
  databaseUrl: string;
}

export const loadDbConfig = (env: NodeJS.ProcessEnv): DbConfig => {
  const databaseUrl = env.DATABASE_URL;
  if (databaseUrl === undefined || databaseUrl === '') {
    throw new Error('Missing env variable DATABASE_URL');
  }
  return { databaseUrl };
};

// Read once at startup, so a missing value stops the server immediately.
export const dbConfig = loadDbConfig(process.env);
