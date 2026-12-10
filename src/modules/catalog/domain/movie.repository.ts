import type { Movie } from './movie.js';

export interface MoviePageQuery {
  offset: number;
  limit: number;
}

/**
 * Port for storing Movie aggregates (a movie and its sessions). Reads return
 * only movies and sessions that aren't soft-deleted.
 */
export interface MovieRepository {
  findById(id: string): Promise<Movie | null>;
  /** The movie that owns this session, for buying a ticket (PLAN §4). */
  findBySessionId(sessionId: string): Promise<Movie | null>;
  /** Newest first. `total` counts every movie that isn't deleted. */
  findPage(query: MoviePageQuery): Promise<{ items: Movie[]; total: number }>;
  /** Inserts or updates the movie and every session it holds, in one transaction. */
  save(movie: Movie): Promise<void>;
}

/** Injection token: `@Inject(MOVIE_REPOSITORY) private readonly movies: MovieRepository`. */
export const MOVIE_REPOSITORY = Symbol('MOVIE_REPOSITORY');
