import { Inject, Injectable } from '@nestjs/common';
import {
  APP_TIME_ZONE,
  CLOCK,
  type Clock,
} from '../../../shared/domain/clock.js';
import {
  MovieHasActiveTicketsError,
  MovieNotFoundError,
  SessionHasActiveTicketsError,
  SessionHasTicketsError,
  SessionNotFoundError,
} from '../domain/catalog.errors.js';
import { Movie, type MovieDetails } from '../domain/movie.js';
import {
  MOVIE_REPOSITORY,
  type MovieFilter,
  type MovieRepository,
  type MovieSortField,
  type SortOrder,
} from '../domain/movie.repository.js';
import type { Session, SessionSchedule } from '../domain/session.js';
import {
  ACTIVE_TICKETS_CHECKER,
  type ActiveTicketsChecker,
} from './active-tickets-checker.js';
import type {
  MovieView,
  SessionDetails,
  SessionView,
} from './catalog.views.js';

export interface CreateMovieInput {
  name: string;
  ageRestriction?: number;
  sessions?: SessionSchedule[];
}

export interface ListMoviesInput {
  offset: number;
  limit: number;
  filter?: MovieFilter;
  /** Only movies this age may watch (PLAN O3 `eligibleOnly`). */
  viewerAge?: number;
  sortBy?: MovieSortField;
  order?: SortOrder;
}

/**
 * The Catalog context's application service (PLAN §4: one per module):
 * movie and session use cases for the controllers, and the reads Ticketing
 * needs (getSessionForPurchase). Other contexts use this service, never the
 * repository.
 *
 * Every change loads the Movie aggregate, applies a domain method with
 * "now" from the Clock and the cinema's time zone, and saves the aggregate.
 */
@Injectable()
export class CatalogService {
  constructor(
    @Inject(MOVIE_REPOSITORY) private readonly movies: MovieRepository,
    @Inject(ACTIVE_TICKETS_CHECKER)
    private readonly tickets: ActiveTicketsChecker,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(APP_TIME_ZONE) private readonly timeZone: string,
  ) {}

  // ---- Movies -------------------------------------------------------------

  /** A movie, optionally with its first sessions; all saved together or not at all. */
  async createMovie(input: CreateMovieInput): Promise<MovieView> {
    const now = this.clock.now();
    const movie = Movie.create({
      name: input.name,
      ageRestriction: input.ageRestriction,
      now,
    });
    for (const schedule of input.sessions ?? []) {
      movie.addSession(schedule, now, this.timeZone);
    }
    await this.movies.save(movie);
    return this.toMovieView(movie, now);
  }

  async getMovie(id: string): Promise<MovieView> {
    return this.toMovieView(await this.requireMovie(id), this.clock.now());
  }

  /** Movies that aren't deleted, each with its upcoming sessions (PLAN A3). */
  async listMovies(
    input: ListMoviesInput,
  ): Promise<{ items: MovieView[]; total: number }> {
    const filter: MovieFilter = { ...input.filter };
    if (input.viewerAge !== undefined) {
      filter.maxAgeRestriction = Math.min(
        filter.maxAgeRestriction ?? input.viewerAge,
        input.viewerAge,
      );
    }
    const page = await this.movies.findPage({
      offset: input.offset,
      limit: input.limit,
      filter,
      sortBy: input.sortBy ?? 'createdAt',
      order: input.order ?? 'DESC',
    });
    const now = this.clock.now();
    return {
      items: page.items.map((movie) => this.toMovieView(movie, now)),
      total: page.total,
    };
  }

  async updateMovie(
    id: string,
    changes: Partial<MovieDetails>,
  ): Promise<MovieView> {
    const movie = await this.requireMovie(id);
    const now = this.clock.now();
    movie.update(changes, now);
    await this.movies.save(movie);
    return this.toMovieView(movie, now);
  }

  /**
   * Soft-deletes the movie and its sessions. 409 while any session that
   * hasn't ended has unused tickets (PLAN A9).
   */
  async deleteMovie(id: string): Promise<void> {
    const movie = await this.requireMovie(id);
    const now = this.clock.now();
    const notEnded = movie
      .upcomingSessions(now, this.timeZone)
      .map((session) => session.id);
    if (await this.tickets.hasUnusedTickets(notEnded)) {
      throw new MovieHasActiveTicketsError();
    }
    movie.delete(now);
    await this.movies.save(movie);
  }

  // ---- Sessions -----------------------------------------------------------

  /** Upcoming sessions by default; with includePast, every non-deleted one. */
  async listSessions(
    movieId: string,
    options: { includePast?: boolean } = {},
  ): Promise<SessionView[]> {
    const movie = await this.requireMovie(movieId);
    const sessions = options.includePast
      ? movie.sessions
      : movie.upcomingSessions(this.clock.now(), this.timeZone);
    return sessions.map((session) => this.toSessionView(session));
  }

  async addSession(
    movieId: string,
    schedule: SessionSchedule,
  ): Promise<SessionView> {
    const movie = await this.requireMovie(movieId);
    const session = movie.addSession(schedule, this.clock.now(), this.timeZone);
    await this.movies.save(movie);
    return this.toSessionView(session);
  }

  /** 409 once any ticket was sold (PLAN A10); the new time must be in the future (A13). */
  async updateSession(
    movieId: string,
    sessionId: string,
    changes: Partial<SessionSchedule>,
  ): Promise<SessionView> {
    const movie = await this.requireMovie(movieId);
    requireSession(movie, sessionId);
    if (await this.tickets.hasTickets(sessionId)) {
      throw new SessionHasTicketsError();
    }
    const session = movie.updateSession(
      sessionId,
      changes,
      this.clock.now(),
      this.timeZone,
    );
    await this.movies.save(movie);
    return this.toSessionView(session);
  }

  /** Soft-deletes the session. 409 while it hasn't ended and has unused tickets (PLAN A9). */
  async deleteSession(movieId: string, sessionId: string): Promise<void> {
    const movie = await this.requireMovie(movieId);
    const session = requireSession(movie, sessionId);
    const now = this.clock.now();
    if (
      session.isUpcoming(now, this.timeZone) &&
      (await this.tickets.hasUnusedTickets([sessionId]))
    ) {
      throw new SessionHasActiveTicketsError();
    }
    movie.removeSession(sessionId, now);
    await this.movies.save(movie);
  }

  // ---- For other contexts -------------------------------------------------

  /**
   * The session and its movie, for Ticketing to sell a ticket (PLAN §4).
   * 404 if either is deleted or unknown. Ticketing applies the purchase
   * rules (started, age, duplicate) itself.
   */
  async getSessionForPurchase(sessionId: string): Promise<SessionDetails> {
    const movie = await this.movies.findBySessionId(sessionId);
    const session = movie?.findSession(sessionId);
    if (!movie || !session) throw new SessionNotFoundError();
    return { movie, ...this.toSessionView(session) };
  }

  /**
   * Sessions with their movies, **including soft-deleted ones**, keyed by
   * session id; unknown ids are left out. For Ticketing's watch, ticket
   * list and watch history, which must still show what was deleted later
   * (PLAN §6 "History"). Check `movie.isDeleted` / `session.isDeleted`.
   */
  async getSessionDetails(
    sessionIds: readonly string[],
  ): Promise<Map<string, SessionDetails>> {
    const details = new Map<string, SessionDetails>();
    if (sessionIds.length === 0) return details;
    const wanted = new Set(sessionIds);
    for (const movie of await this.movies.findBySessionIdsIncludingDeleted(
      sessionIds,
    )) {
      for (const session of movie.sessionsIncludingDeleted) {
        if (wanted.has(session.id)) {
          details.set(session.id, { movie, ...this.toSessionView(session) });
        }
      }
    }
    return details;
  }

  // ---- Helpers ------------------------------------------------------------

  private async requireMovie(id: string): Promise<Movie> {
    const movie = await this.movies.findById(id);
    if (!movie) throw new MovieNotFoundError();
    return movie;
  }

  private toMovieView(movie: Movie, now: Date): MovieView {
    return {
      movie,
      sessions: movie
        .upcomingSessions(now, this.timeZone)
        .map((session) => this.toSessionView(session)),
    };
  }

  private toSessionView(session: Session): SessionView {
    return {
      session,
      startsAt: session.startsAt(this.timeZone),
      endsAt: session.endsAt(this.timeZone),
    };
  }
}

function requireSession(movie: Movie, sessionId: string): Session {
  const session = movie.findSession(sessionId);
  if (!session) throw new SessionNotFoundError();
  return session;
}
