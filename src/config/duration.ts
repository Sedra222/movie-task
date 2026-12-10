const SECONDS_PER_UNIT = { s: 1, m: 60, h: 3_600, d: 86_400 } as const;

/**
 * "3600" -> 3600, "15m" -> 900, "1h" -> 3600, "7d" -> 604800.
 * The format is the one env.schema.ts accepts for JWT_EXPIRES_IN.
 *
 * jsonwebtoken reads a bare numeric *string* as milliseconds, so the JWT
 * options always get the number of seconds from here instead.
 */
export function durationToSeconds(value: string): number {
  const match = /^(\d+)([smhd]?)$/.exec(value);
  if (!match) throw new Error(`Invalid duration: "${value}"`);
  const unit = (match[2] || 's') as keyof typeof SECONDS_PER_UNIT;
  return Number(match[1]) * SECONDS_PER_UNIT[unit];
}
