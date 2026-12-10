import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { APP_TIME_ZONE, CLOCK, type Clock } from '../../domain/clock.js';
import { ClockModule } from './clock.module.js';
import { SystemClock } from './system-clock.js';

describe('ClockModule', () => {
  async function compile() {
    return Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true }), ClockModule],
    }).compile();
  }

  it('provides SystemClock under the CLOCK token, returning the current time', async () => {
    const moduleRef = await compile();
    const clock = moduleRef.get<Clock>(CLOCK);

    const before = Date.now();
    const now = clock.now().getTime();

    expect(clock).toBeInstanceOf(SystemClock);
    expect(now).toBeGreaterThanOrEqual(before);
    expect(now).toBeLessThanOrEqual(Date.now());
  });

  it('provides APP_TIMEZONE under the APP_TIME_ZONE token', async () => {
    const moduleRef = await compile();

    // vitest.test-env.ts sets APP_TIMEZONE=UTC.
    expect(moduleRef.get<string>(APP_TIME_ZONE)).toBe('UTC');
  });
});
