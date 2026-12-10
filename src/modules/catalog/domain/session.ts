import { randomUUID } from 'node:crypto';
import { isUuid, isValidDate } from '../../../shared/domain/validation.js';
import { isCalendarDate } from '../../../shared/domain/zoned-time.js';
import {
  InvalidCatalogIdError,
  InvalidCatalogTimestampError,
  InvalidRoomNumberError,
  InvalidSessionDateError,
  InvalidTimeSlotError,
  SessionInPastError,
} from './catalog.errors.js';
import { TimeSlot } from './time-slot.js';

/** When and where a session runs. `timeSlot` may be given as its text value. */
export interface SessionSchedule {
  /** Local calendar date, "YYYY-MM-DD" (APP_TIMEZONE). */
  date: string;
  timeSlot: TimeSlot | string;
  roomNumber: number;
}

export interface SessionProps {
  id: string;
  movieId: string;
  date: string;
  timeSlot: TimeSlot;
  roomNumber: number;
  createdAt: Date;
  updatedAt: Date;
  /** Soft delete (PLAN A9): set once, never cleared. */
  deletedAt: Date | null;
}

/**
 * One screening of a movie. Part of the Movie aggregate: create, change and
 * delete sessions through Movie (addSession, updateSession, removeSession),
 * which keeps the movie's rules in one place.
 */
export class Session {
  private constructor(private props: SessionProps) {}

  /** Used by Movie.addSession. The session must start after `now`. */
  static create(input: {
    movieId: string;
    schedule: SessionSchedule;
    now: Date;
    timeZone: string;
    id?: string;
  }): Session {
    const session = Session.restore({
      id: input.id ?? randomUUID(),
      movieId: input.movieId,
      date: input.schedule.date,
      timeSlot: toTimeSlot(input.schedule.timeSlot),
      roomNumber: input.schedule.roomNumber,
      createdAt: input.now,
      updatedAt: input.now,
      deletedAt: null,
    });
    session.assertStartsAfter(input.now, input.timeZone);
    return session;
  }

  /** Rebuilds a stored session. Checks every field but not "in the future". */
  static restore(props: SessionProps): Session {
    if (!isUuid(props.id) || !isUuid(props.movieId)) {
      throw new InvalidCatalogIdError();
    }
    assertSchedule(props);
    if (
      !isValidDate(props.createdAt) ||
      !isValidDate(props.updatedAt) ||
      (props.deletedAt !== null && !isValidDate(props.deletedAt))
    ) {
      throw new InvalidCatalogTimestampError();
    }
    return new Session({ ...props });
  }

  get id(): string {
    return this.props.id;
  }
  get movieId(): string {
    return this.props.movieId;
  }
  get date(): string {
    return this.props.date;
  }
  get timeSlot(): TimeSlot {
    return this.props.timeSlot;
  }
  get roomNumber(): number {
    return this.props.roomNumber;
  }
  get createdAt(): Date {
    return this.props.createdAt;
  }
  get updatedAt(): Date {
    return this.props.updatedAt;
  }
  get deletedAt(): Date | null {
    return this.props.deletedAt;
  }
  get isDeleted(): boolean {
    return this.props.deletedAt !== null;
  }

  startsAt(timeZone: string): Date {
    return this.timeSlot.startsAt(this.date, timeZone);
  }

  endsAt(timeZone: string): Date {
    return this.timeSlot.endsAt(this.date, timeZone);
  }

  /** PLAN §6: upcoming means it hasn't ended yet. */
  isUpcoming(now: Date, timeZone: string): boolean {
    return this.endsAt(timeZone).getTime() > now.getTime();
  }

  /** PLAN A11: tickets can be bought only before this. */
  hasStarted(now: Date, timeZone: string): boolean {
    return this.startsAt(timeZone).getTime() <= now.getTime();
  }

  /**
   * Used by Movie.updateSession. The new schedule must start in the future.
   * "No changes once tickets are sold" (PLAN A10) needs ticket data, so the
   * application service checks it before calling this.
   */
  reschedule(
    changes: Partial<SessionSchedule>,
    now: Date,
    timeZone: string,
  ): void {
    const next: SessionProps = {
      ...this.props,
      date: changes.date ?? this.props.date,
      timeSlot:
        changes.timeSlot === undefined
          ? this.props.timeSlot
          : toTimeSlot(changes.timeSlot),
      roomNumber: changes.roomNumber ?? this.props.roomNumber,
      updatedAt: now,
    };
    assertSchedule(next);
    const candidate = new Session(next);
    candidate.assertStartsAfter(now, timeZone);
    this.props = next;
  }

  /** Used by Movie.removeSession and Movie.delete. */
  markDeleted(now: Date): void {
    if (this.props.deletedAt) return;
    this.props = { ...this.props, deletedAt: now, updatedAt: now };
  }

  private assertStartsAfter(now: Date, timeZone: string): void {
    if (this.hasStarted(now, timeZone)) throw new SessionInPastError();
  }
}

function toTimeSlot(value: TimeSlot | string): TimeSlot {
  return value instanceof TimeSlot ? value : TimeSlot.from(value);
}

function assertSchedule(
  props: Pick<SessionProps, 'date' | 'timeSlot' | 'roomNumber'>,
): void {
  if (!isCalendarDate(props.date)) throw new InvalidSessionDateError();
  if (!(props.timeSlot instanceof TimeSlot)) throw new InvalidTimeSlotError();
  if (!Number.isSafeInteger(props.roomNumber) || props.roomNumber < 1) {
    throw new InvalidRoomNumberError();
  }
}
