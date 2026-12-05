import { Test } from '@nestjs/testing';
import { CLOCK, type Clock } from '../../domain/clock.js';
import { ClockModule } from './clock.module.js';
import { SystemClock } from './system-clock.js';

describe('ClockModule', () => {
  it('provides SystemClock under the CLOCK token, returning the current time', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ClockModule],
    }).compile();
    const clock = moduleRef.get<Clock>(CLOCK);

    const before = Date.now();
    const now = clock.now().getTime();

    expect(clock).toBeInstanceOf(SystemClock);
    expect(now).toBeGreaterThanOrEqual(before);
    expect(now).toBeLessThanOrEqual(Date.now());
  });
});
