import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../../config/env.schema.js';
import { APP_TIME_ZONE, CLOCK } from '../../domain/clock.js';
import { SystemClock } from './system-clock.js';

/**
 * Provides the Clock under the CLOCK token and the cinema's time zone
 * (APP_TIMEZONE) under APP_TIME_ZONE.
 * Import ClockModule in any module whose services need "now".
 * Tests replace it with `.overrideProvider(CLOCK).useValue(fixedClock)`.
 */
@Module({
  providers: [
    { provide: CLOCK, useClass: SystemClock },
    {
      provide: APP_TIME_ZONE,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): string => {
        const timeZone: string = config.get('APP_TIMEZONE', { infer: true });
        return timeZone;
      },
    },
  ],
  exports: [CLOCK, APP_TIME_ZONE],
})
export class ClockModule {}
