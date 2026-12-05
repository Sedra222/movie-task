import { Injectable } from '@nestjs/common';
import type { Clock } from '../../domain/clock.js';

/** The real clock used outside tests. */
@Injectable()
export class SystemClock implements Clock {
  now(): Date {
    return new Date();
  }
}
