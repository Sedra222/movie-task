import { randomUUID } from 'node:crypto';
import { isUuid, isValidDate } from '../../../shared/domain/validation.js';
import {
  InvalidAgeRestrictionError,
  InvalidCatalogIdError,
  InvalidCatalogTimestampError,
  InvalidMovieNameError,
  MovieNotFoundError,
  SessionMovieMismatchError,
  SessionNotFoundError,
} from './catalog.errors.js';
import { Session, type SessionSchedule } from './session.js';

// PLAN §3 (movies table) and §5 (CreateMovieDto).
export const MOVIE_NAME_MAX_LENGTH = 200;
export const MIN_AGE_RESTRICTION = 0;
export const MAX_AGE_RESTRICTION = 21;

export interface MovieDetails {
  name: string;
  ageRestriction: number;
}

export interface MovieProps extends MovieDetails {
  id: string;
  createdAt: Date;
  updatedAt: Date;
  /** Soft delete (PLAN A9): watch history keeps pointing at the movie. */
  deletedAt: Date | null;
  sessions: Session[];
}

/**
 * Movie aggregate root (Catalog context). It owns its sessions: every change
 * to a session goes through the movie, and MovieRepository saves both
 * together. Plain TypeScript: no Nest or TypeORM.
 *
 * Methods that depend on time take `now` (from the Clock) and the time zone
 * (APP_TIMEZONE) from the caller.
 */
export class Movie {
  private constructor(
    private props: Omit<MovieProps, 'sessions'>,
    private readonly allSessions: Session[],
  ) {}

  static create(input: {
    name: string;
    ageRestriction?: number;
    now: Date;
    id?: string;
  }): Movie {
    return Movie.restore({
      id: input.id ?? randomUUID(),
      name: input.name,
      ageRestriction: input.ageRestriction ?? MIN_AGE_RESTRICTION,
      createdAt: input.now,
      updatedAt: input.now,
      deletedAt: null,
      sessions: [],
    });
  }

  /** Rebuilds a stored movie with its sessions. Same invariants as create(). */
  static restore(props: MovieProps): Movie {
    if (!isUuid(props.id)) throw new InvalidCatalogIdError();
    const details = normalizeDetails(props);
    if (
      !isValidDate(props.createdAt) ||
      !isValidDate(props.updatedAt) ||
      (props.deletedAt !== null && !isValidDate(props.deletedAt))
    ) {
      throw new InvalidCatalogTimestampError();
    }
    if (props.sessions.some((session) => session.movieId !== props.id)) {
      throw new SessionMovieMismatchError();
    }
    const { sessions, ...rest } = props;
    return new Movie({ ...rest, ...details }, [...sessions]);
  }

  get id(): string {
    return this.props.id;
  }
  get name(): string {
    return this.props.name;
  }
  get ageRestriction(): number {
    return this.props.ageRestriction;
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

  /** Sessions that aren't deleted, earliest first. */
  get sessions(): readonly Session[] {
    return this.allSessions
      .filter((session) => !session.isDeleted)
      .sort(compareSessions);
  }

  /**
   * Every session the aggregate holds, including the ones deleted through it.
   * For the repository, which must save those deletions too.
   */
  get sessionsIncludingDeleted(): readonly Session[] {
    return [...this.allSessions];
  }

  /** PLAN §6 / A3: sessions that haven't ended yet, earliest first. */
  upcomingSessions(now: Date, timeZone: string): Session[] {
    return this.sessions.filter((session) => session.isUpcoming(now, timeZone));
  }

  /** PLAN A4: may someone of this age buy a ticket or watch? */
  allowsAge(age: number): boolean {
    return age >= this.ageRestriction;
  }

  findSession(sessionId: string): Session | undefined {
    return this.sessions.find((session) => session.id === sessionId);
  }

  /** PATCH /movies/:id: change the name and/or the age restriction. */
  update(changes: Partial<MovieDetails>, now: Date): void {
    this.assertNotDeleted();
    const details = normalizeDetails({
      name: changes.name ?? this.props.name,
      ageRestriction: changes.ageRestriction ?? this.props.ageRestriction,
    });
    this.props = { ...this.props, ...details, updatedAt: now };
  }

  addSession(
    schedule: SessionSchedule,
    now: Date,
    timeZone: string,
    id?: string,
  ): Session {
    this.assertNotDeleted();
    const session = Session.create({
      movieId: this.id,
      schedule,
      now,
      timeZone,
      id,
    });
    this.allSessions.push(session);
    return session;
  }

  updateSession(
    sessionId: string,
    changes: Partial<SessionSchedule>,
    now: Date,
    timeZone: string,
  ): Session {
    const session = this.requireSession(sessionId);
    session.reschedule(changes, now, timeZone);
    return session;
  }

  /** Soft-deletes one session. Blocking it while tickets are active is the service's job (PLAN A9). */
  removeSession(sessionId: string, now: Date): Session {
    const session = this.requireSession(sessionId);
    session.markDeleted(now);
    return session;
  }

  /** Soft-deletes the movie and all its sessions (PLAN §6 "Deletes"). */
  delete(now: Date): void {
    this.assertNotDeleted();
    for (const session of this.allSessions) session.markDeleted(now);
    this.props = { ...this.props, deletedAt: now, updatedAt: now };
  }

  private requireSession(sessionId: string): Session {
    this.assertNotDeleted();
    const session = this.findSession(sessionId);
    if (!session) throw new SessionNotFoundError();
    return session;
  }

  private assertNotDeleted(): void {
    if (this.isDeleted) throw new MovieNotFoundError();
  }
}

function normalizeDetails(details: MovieDetails): MovieDetails {
  const name = details.name.trim();
  if (name.length === 0 || name.length > MOVIE_NAME_MAX_LENGTH) {
    throw new InvalidMovieNameError();
  }
  const { ageRestriction } = details;
  if (
    !Number.isInteger(ageRestriction) ||
    ageRestriction < MIN_AGE_RESTRICTION ||
    ageRestriction > MAX_AGE_RESTRICTION
  ) {
    throw new InvalidAgeRestrictionError();
  }
  return { name, ageRestriction };
}

/** By date, then slot (text order matches time order), then room. */
function compareSessions(a: Session, b: Session): number {
  return (
    a.date.localeCompare(b.date) ||
    a.timeSlot.value.localeCompare(b.timeSlot.value) ||
    a.roomNumber - b.roomNumber
  );
}
