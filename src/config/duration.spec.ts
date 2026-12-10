import { durationToSeconds } from './duration.js';

describe('durationToSeconds', () => {
  it.each([
    ['3600', 3600],
    ['45s', 45],
    ['15m', 900],
    ['1h', 3600],
    ['7d', 604_800],
  ])('%s -> %i seconds', (value, seconds) => {
    expect(durationToSeconds(value)).toBe(seconds);
  });

  it('throws on anything else', () => {
    expect(() => durationToSeconds('one hour')).toThrow('Invalid duration');
  });
});
