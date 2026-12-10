import { InvalidTimeSlotError } from './catalog.errors.js';
import { TIME_SLOT_VALUES, TimeSlot } from './time-slot.js';

describe('TimeSlot', () => {
  it('has exactly the seven slots from 10:00 to midnight', () => {
    expect(TimeSlot.values()).toEqual([
      '10:00-12:00',
      '12:00-14:00',
      '14:00-16:00',
      '16:00-18:00',
      '18:00-20:00',
      '20:00-22:00',
      '22:00-00:00',
    ]);
  });

  it.each(TIME_SLOT_VALUES)('%s lasts two hours', (value) => {
    const slot = TimeSlot.from(value);
    const length =
      slot.endsAt('2026-12-09', 'UTC').getTime() -
      slot.startsAt('2026-12-09', 'UTC').getTime();

    expect(length).toBe(2 * 60 * 60 * 1000);
  });

  it.each(['09:00-11:00', '10:00-12:30', '22:00-24:00', '', 'morning'])(
    'refuses %j with a 422 INVALID_TIME_SLOT error',
    (value) => {
      expect(() => TimeSlot.from(value)).toThrow(InvalidTimeSlotError);
    },
  );

  it('returns the same instance for the same slot', () => {
    expect(TimeSlot.from('10:00-12:00')).toBe(TimeSlot.from('10:00-12:00'));
    expect(
      TimeSlot.from('10:00-12:00').equals(TimeSlot.from('12:00-14:00')),
    ).toBe(false);
  });

  it('works out start and end in the given time zone', () => {
    const slot = TimeSlot.from('10:00-12:00');

    expect(slot.startsAt('2026-12-09', 'Asia/Riyadh').toISOString()).toBe(
      '2026-12-09T07:00:00.000Z',
    );
    expect(slot.endsAt('2026-12-09', 'Asia/Riyadh').toISOString()).toBe(
      '2026-12-09T09:00:00.000Z',
    );
  });

  it('ends the 22:00-00:00 slot at midnight starting the next day', () => {
    const slot = TimeSlot.from('22:00-00:00');

    expect(slot.startsAt('2026-12-31', 'UTC').toISOString()).toBe(
      '2026-12-31T22:00:00.000Z',
    );
    expect(slot.endsAt('2026-12-31', 'UTC').toISOString()).toBe(
      '2027-01-01T00:00:00.000Z',
    );
  });
});
