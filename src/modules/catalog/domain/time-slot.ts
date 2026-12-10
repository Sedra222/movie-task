import { zonedTimeToUtc } from '../../../shared/domain/zoned-time.js';
import { InvalidTimeSlotError } from './catalog.errors.js';

/** The seven fixed two-hour slots (PLAN §6). The last one ends at midnight. */
export const TIME_SLOT_VALUES = [
  '10:00-12:00',
  '12:00-14:00',
  '14:00-16:00',
  '16:00-18:00',
  '18:00-20:00',
  '20:00-22:00',
  '22:00-00:00',
] as const;

export type TimeSlotValue = (typeof TIME_SLOT_VALUES)[number];

const SLOT_HOURS = 2;

/**
 * Value object for a session's time slot. Only the seven constant slots
 * exist: `TimeSlot.from()` refuses anything else.
 */
export class TimeSlot {
  private static readonly all = new Map<TimeSlotValue, TimeSlot>(
    TIME_SLOT_VALUES.map((value) => [value, new TimeSlot(value)]),
  );

  private constructor(readonly value: TimeSlotValue) {}

  static from(value: string): TimeSlot {
    const slot = TimeSlot.all.get(value as TimeSlotValue);
    if (!slot) throw new InvalidTimeSlotError();
    return slot;
  }

  static values(): readonly TimeSlotValue[] {
    return TIME_SLOT_VALUES;
  }

  /** Local start hour: 10, 12, ..., 22. */
  get startHour(): number {
    return Number(this.value.slice(0, 2));
  }

  /** The instant the slot starts on `date` (YYYY-MM-DD) in `timeZone`. */
  startsAt(date: string, timeZone: string): Date {
    return zonedTimeToUtc(date, this.startHour, timeZone);
  }

  /** The instant it ends; 22:00-00:00 ends at midnight starting the next day (PLAN A8). */
  endsAt(date: string, timeZone: string): Date {
    return zonedTimeToUtc(date, this.startHour + SLOT_HOURS, timeZone);
  }

  equals(other: TimeSlot): boolean {
    return this.value === other.value;
  }

  toString(): string {
    return this.value;
  }
}
