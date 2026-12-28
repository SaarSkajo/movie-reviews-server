import { loadAuthConfig } from '../config/authConfig';

const env = {
  ACCESS_TOKEN_SECRET: 'access',
  REFRESH_TOKEN_SECRET: 'refresh',
  JWT_TOKEN_EXPIRATION: '15m',
  REFRESH_TOKEN_EXPIRATION: '7d',
};

describe('loadAuthConfig', () => {
  it('returns the secrets and the expirations in seconds', () => {
    expect(loadAuthConfig(env)).toEqual({
      accessTokenSecret: 'access',
      refreshTokenSecret: 'refresh',
      accessTokenSeconds: 900,
      refreshTokenSeconds: 604800,
    });
  });

  it.each([
    ['3s', 3],
    ['1h', 3600],
  ])('converts %s', (value, seconds) => {
    expect(loadAuthConfig({ ...env, JWT_TOKEN_EXPIRATION: value }).accessTokenSeconds).toBe(
      seconds,
    );
  });

  it.each(Object.keys(env))('names %s when it is missing or empty', (name) => {
    expect(() => loadAuthConfig({ ...env, [name]: undefined })).toThrow(name);
    expect(() => loadAuthConfig({ ...env, [name]: '' })).toThrow(name);
  });

  it.each(['15', '0s', '-3s', '15 minutes', 'abc'])('rejects the duration "%s"', (value) => {
    expect(() => loadAuthConfig({ ...env, JWT_TOKEN_EXPIRATION: value })).toThrow(
      'JWT_TOKEN_EXPIRATION',
    );
  });

  it('rejects equal secrets, without printing them', () => {
    const equal = { ...env, ACCESS_TOKEN_SECRET: 'same-value', REFRESH_TOKEN_SECRET: 'same-value' };
    expect(() => loadAuthConfig(equal)).toThrow('must be different');
    expect(() => loadAuthConfig(equal)).not.toThrow('same-value');
  });
});
