import type { Clock } from '../../../src/shared/domain/clock.js';

/** A Clock that always returns the same time (PLAN §8 "FixedClock"). */
export class FixedClock implements Clock {
  constructor(private time: Date) {}

  now(): Date {
    return new Date(this.time);
  }

  set(time: Date): void {
    this.time = time;
  }
}
