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
