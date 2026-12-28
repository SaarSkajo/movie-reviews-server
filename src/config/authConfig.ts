// Manual checks until Zod arrives in Lecture 03.

export interface AuthConfig {
  accessTokenSecret: string;
  refreshTokenSecret: string;
  accessTokenSeconds: number;
  refreshTokenSeconds: number;
}

const SECONDS_PER_UNIT: Record<string, number> = { s: 1, m: 60, h: 3600, d: 86400 };

const readRequired = (env: NodeJS.ProcessEnv, name: string): string => {
  const value = env[name];
  if (value === undefined || value === '') throw new Error(`Missing env variable ${name}`);
  return value;
};

// "15m" -> 900
const readSeconds = (env: NodeJS.ProcessEnv, name: string): number => {
  const [, amount, unit] = /^([1-9]\d*)([smhd])$/.exec(readRequired(env, name)) ?? [];
  const unitSeconds = SECONDS_PER_UNIT[unit ?? ''];
  if (amount === undefined || unitSeconds === undefined) {
    throw new Error(`${name} must look like 30s, 15m, 1h or 7d`);
  }
  return Number(amount) * unitSeconds;
};

export const loadAuthConfig = (env: NodeJS.ProcessEnv): AuthConfig => {
  const config: AuthConfig = {
    accessTokenSecret: readRequired(env, 'ACCESS_TOKEN_SECRET'),
    refreshTokenSecret: readRequired(env, 'REFRESH_TOKEN_SECRET'),
    accessTokenSeconds: readSeconds(env, 'JWT_TOKEN_EXPIRATION'),
    refreshTokenSeconds: readSeconds(env, 'REFRESH_TOKEN_EXPIRATION'),
  };
  // With equal secrets, a refresh token would also be accepted as an access token.
  if (config.accessTokenSecret === config.refreshTokenSecret) {
    throw new Error('ACCESS_TOKEN_SECRET and REFRESH_TOKEN_SECRET must be different');
  }
  return config;
};

// Read once at startup, so a bad configuration stops the server immediately.
export const authConfig = loadAuthConfig(process.env);
