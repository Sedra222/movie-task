import { z } from 'zod';

function isValidTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

/**
 * Environment variables, validated once at startup by ConfigModule.
 * A missing or invalid required value stops the app before it serves anything.
 */
export const envSchema = z.object({
  NODE_ENV: z
    .enum(['development', 'production', 'test'])
    .default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),

  // Path to the SQLite file, or ":memory:" for a throwaway database (tests).
  DB_PATH: z.string().min(1).default('data/movies.sqlite'),

  JWT_SECRET: z
    .string()
    .min(32, 'JWT_SECRET must be at least 32 characters long'),
  // A number of seconds, or a number followed by s, m, h or d (e.g. "1h").
  JWT_EXPIRES_IN: z
    .string()
    .regex(/^\d+[smhd]?$/, 'JWT_EXPIRES_IN must look like 3600, 15m, 1h or 7d')
    .default('1h'),

  APP_TIMEZONE: z
    .string()
    .refine(isValidTimeZone, 'APP_TIMEZONE must be an IANA time zone')
    .default('UTC'),

  // Global rate limit: at most THROTTLE_LIMIT requests per THROTTLE_TTL_MS per client.
  THROTTLE_TTL_MS: z.coerce.number().int().positive().default(60_000),
  THROTTLE_LIMIT: z.coerce.number().int().positive().default(100),

  // Comma-separated list of allowed origins; empty means none.
  CORS_ORIGINS: z
    .string()
    .default('')
    .transform((value) =>
      value
        .split(',')
        .map((origin) => origin.trim())
        .filter((origin) => origin.length > 0),
    ),

  // Only the manager seed script needs these, so the app starts without them.
  SEED_MANAGER_USERNAME: z
    .string()
    .regex(
      /^\w{3,30}$/,
      'SEED_MANAGER_USERNAME must be 3-30 letters, digits or _',
    )
    .optional(),
  SEED_MANAGER_PASSWORD: z.string().min(8).max(72).optional(),
  SEED_MANAGER_AGE: z.coerce.number().int().min(1).max(120).optional(),
});

export type Env = z.infer<typeof envSchema>;
