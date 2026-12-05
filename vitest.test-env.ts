// Environment for unit and e2e tests: an in-memory SQLite database, so every
// test run starts from an empty schema built by the migrations.
// Values set here win over a local .env file.
export const testEnv = {
  NODE_ENV: 'test',
  DB_PATH: ':memory:',
  JWT_SECRET: 'test-only-secret-that-is-at-least-32-chars',
  JWT_EXPIRES_IN: '1h',
  APP_TIMEZONE: 'UTC',
};
