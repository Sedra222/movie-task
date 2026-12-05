import { Module } from '@nestjs/common';
import { CLOCK } from '../../domain/clock.js';
import { SystemClock } from './system-clock.js';

/**
 * Provides the Clock under the CLOCK token.
 * Import ClockModule in any module whose services need "now".
 * Tests replace it with `.overrideProvider(CLOCK).useValue(fixedClock)`.
 */
@Module({
  providers: [{ provide: CLOCK, useClass: SystemClock }],
  exports: [CLOCK],
})
export class ClockModule {}
