import { envSchema } from './env.schema.js';

const validSecret = 'x'.repeat(32);

describe('envSchema', () => {
  it('applies defaults when only the required variables are set', () => {
    const env = envSchema.parse({ JWT_SECRET: validSecret });

    expect(env).toEqual({
      NODE_ENV: 'development',
      PORT: 3000,
      DB_PATH: 'data/movies.sqlite',
      JWT_SECRET: validSecret,
      JWT_EXPIRES_IN: '1h',
      APP_TIMEZONE: 'UTC',
      THROTTLE_TTL_MS: 60_000,
      THROTTLE_LIMIT: 100,
      CORS_ORIGINS: [],
    });
  });

  it('coerces numbers and splits CORS_ORIGINS', () => {
    const env = envSchema.parse({
      JWT_SECRET: validSecret,
      PORT: '8080',
      SEED_MANAGER_AGE: '35',
      CORS_ORIGINS: 'http://localhost:4200, https://example.com ,',
    });

    expect(env.PORT).toBe(8080);
    expect(env.SEED_MANAGER_AGE).toBe(35);
    expect(env.CORS_ORIGINS).toEqual([
      'http://localhost:4200',
      'https://example.com',
    ]);
  });

  it.each([
    ['JWT_SECRET is missing', {}],
    ['JWT_SECRET is shorter than 32 characters', { JWT_SECRET: 'short' }],
    ['NODE_ENV is unknown', { JWT_SECRET: validSecret, NODE_ENV: 'staging' }],
    ['PORT is not a number', { JWT_SECRET: validSecret, PORT: 'abc' }],
    [
      'APP_TIMEZONE is not a real zone',
      { JWT_SECRET: validSecret, APP_TIMEZONE: 'Mars/Base' },
    ],
    [
      'JWT_EXPIRES_IN is malformed',
      { JWT_SECRET: validSecret, JWT_EXPIRES_IN: 'one hour' },
    ],
    [
      'SEED_MANAGER_PASSWORD is too short',
      { JWT_SECRET: validSecret, SEED_MANAGER_PASSWORD: '123' },
    ],
    [
      'SEED_MANAGER_AGE is out of range',
      { JWT_SECRET: validSecret, SEED_MANAGER_AGE: '0' },
    ],
  ])('rejects the config when %s', (_case, input) => {
    expect(envSchema.safeParse(input).success).toBe(false);
  });
});
