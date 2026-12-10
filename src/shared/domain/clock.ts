/**
 * Source of "now" for every time-based rule (is a session upcoming, can a
 * ticket still be bought or used). Inject it with the CLOCK token instead of
 * calling `new Date()`, so tests can use a fixed time.
 */
export interface Clock {
  now(): Date;
}

/** Injection token for the Clock: `@Inject(CLOCK) private readonly clock: Clock`. */
export const CLOCK = Symbol('CLOCK');

/**
 * Injection token for the IANA time zone of the cinema (APP_TIMEZONE), used
 * with the Clock to turn a session's date and slot into instants:
 * `@Inject(APP_TIME_ZONE) private readonly timeZone: string`.
 */
export const APP_TIME_ZONE = Symbol('APP_TIME_ZONE');
