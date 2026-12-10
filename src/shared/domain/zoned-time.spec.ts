import { isCalendarDate, zonedTimeToUtc } from './zoned-time.js';

describe('zonedTimeToUtc', () => {
  it('is the same wall time in UTC', () => {
    expect(zonedTimeToUtc('2026-12-09', 10, 'UTC').toISOString()).toBe(
      '2026-12-09T10:00:00.000Z',
    );
  });

  it('treats hour 24 as midnight at the end of the day', () => {
    expect(zonedTimeToUtc('2026-12-31', 24, 'UTC').toISOString()).toBe(
      '2027-01-01T00:00:00.000Z',
    );
  });

  it('applies a fixed offset (Asia/Riyadh is UTC+3)', () => {
    expect(zonedTimeToUtc('2026-12-09', 10, 'Asia/Riyadh').toISOString()).toBe(
      '2026-12-09T07:00:00.000Z',
    );
    expect(zonedTimeToUtc('2026-12-09', 24, 'Asia/Riyadh').toISOString()).toBe(
      '2026-12-09T21:00:00.000Z',
    );
  });

  it('follows daylight saving time (Europe/Berlin)', () => {
    // Winter UTC+1, summer UTC+2.
    expect(
      zonedTimeToUtc('2026-01-15', 10, 'Europe/Berlin').toISOString(),
    ).toBe('2026-01-15T09:00:00.000Z');
    expect(
      zonedTimeToUtc('2026-07-15', 10, 'Europe/Berlin').toISOString(),
    ).toBe('2026-07-15T08:00:00.000Z');
    // 29 March 2026: clocks jump from 02:00 to 03:00. 10:00 is already summer time.
    expect(
      zonedTimeToUtc('2026-03-29', 10, 'Europe/Berlin').toISOString(),
    ).toBe('2026-03-29T08:00:00.000Z');
    // 25 October 2026: back to winter time; midnight ending the day is UTC+1.
    expect(
      zonedTimeToUtc('2026-10-25', 24, 'Europe/Berlin').toISOString(),
    ).toBe('2026-10-25T23:00:00.000Z');
  });
});

describe('isCalendarDate', () => {
  it.each(['2026-12-09', '2028-02-29'])('accepts %s', (value) => {
    expect(isCalendarDate(value)).toBe(true);
  });

  it.each([
    '2026-02-29',
    '2026-13-01',
    '2026-12-32',
    '2026-1-9',
    '09-12-2026',
    '',
    20261209,
  ])('rejects %s', (value) => {
    expect(isCalendarDate(value)).toBe(false);
  });
});
