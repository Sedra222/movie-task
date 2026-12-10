import type { Movie } from './movie.js';

/** Columns a movie list can be sorted by (PLAN §5, O3: a whitelist). */
export const MOVIE_SORT_FIELDS = [
  'name',
  'ageRestriction',
  'createdAt',
] as const;
export type MovieSortField = (typeof MOVIE_SORT_FIELDS)[number];

export const SORT_ORDERS = ['ASC', 'DESC'] as const;
export type SortOrder = (typeof SORT_ORDERS)[number];

/** Filters for a movie list. Every one given must match. */
export interface MovieFilter {
  /** Part of the name, case-insensitive (ASCII letters, see DECISIONS). */
  nameContains?: string;
  ageRestriction?: number;
  maxAgeRestriction?: number;
  /** Movies with at least one non-deleted session on this date (YYYY-MM-DD). */
  sessionDate?: string;
}

export interface MovieListQuery {
  offset: number;
  limit: number;
  filter: MovieFilter;
  sortBy: MovieSortField;
  order: SortOrder;
}

/**
 * Port for storing Movie aggregates (a movie and its sessions). Reads return
 * only movies and sessions that aren't soft-deleted.
 */
export interface MovieRepository {
  findById(id: string): Promise<Movie | null>;
  /** The movie that owns this session, for buying a ticket (PLAN §4). */
  findBySessionId(sessionId: string): Promise<Movie | null>;
  /**
   * The movies owning these sessions, **soft-deleted ones included**, each
   * with all its sessions (deleted ones too). For history-style reads.
   */
  findBySessionIdsIncludingDeleted(
    sessionIds: readonly string[],
  ): Promise<Movie[]>;
  /** One page of matching movies; `total` counts every match. Ties are broken by id. */
  findPage(query: MovieListQuery): Promise<{ items: Movie[]; total: number }>;
  /** Inserts or updates the movie and every session it holds, in one transaction. */
  save(movie: Movie): Promise<void>;
}

/** Injection token: `@Inject(MOVIE_REPOSITORY) private readonly movies: MovieRepository`. */
export const MOVIE_REPOSITORY = Symbol('MOVIE_REPOSITORY');
