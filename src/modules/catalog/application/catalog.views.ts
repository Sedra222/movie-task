import type { Movie } from '../domain/movie.js';
import type { Session } from '../domain/session.js';

/** A session with its start and end worked out in APP_TIMEZONE. */
export interface SessionView {
  session: Session;
  startsAt: Date;
  endsAt: Date;
}

/** A movie with the sessions a client should see (upcoming ones, PLAN A3). */
export interface MovieView {
  movie: Movie;
  sessions: SessionView[];
}

/** A session with its movie and instants, for Ticketing (PLAN §4). */
export interface SessionDetails {
  movie: Movie;
  session: Session;
  startsAt: Date;
  endsAt: Date;
}
