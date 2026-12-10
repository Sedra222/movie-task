import { Movie } from '../../../src/modules/catalog/domain/movie.js';
import type {
  MovieListQuery,
  MovieRepository,
} from '../../../src/modules/catalog/domain/movie.repository.js';
import { Session } from '../../../src/modules/catalog/domain/session.js';

/**
 * MovieRepository kept in memory, for unit tests of the application layer.
 * It stores copies, like a database: changing a loaded Movie has no effect
 * until it is saved. Filters and sorting follow the TypeORM implementation.
 */
export class InMemoryMovieRepository implements MovieRepository {
  private readonly stored = new Map<string, Movie>();
  saveCount = 0;

  /** Every stored movie, deleted ones included (copies). */
  all(): Movie[] {
    return [...this.stored.values()].map(copy);
  }

  findById(id: string): Promise<Movie | null> {
    const movie = this.stored.get(id);
    return Promise.resolve(movie && !movie.isDeleted ? copy(movie) : null);
  }

  findBySessionId(sessionId: string): Promise<Movie | null> {
    const movie = [...this.stored.values()].find(
      (m) => !m.isDeleted && m.findSession(sessionId),
    );
    return Promise.resolve(movie ? copy(movie) : null);
  }

  findBySessionIdsIncludingDeleted(
    sessionIds: readonly string[],
  ): Promise<Movie[]> {
    const found = [...this.stored.values()].filter((m) =>
      m.sessionsIncludingDeleted.some((s) => sessionIds.includes(s.id)),
    );
    return Promise.resolve(found.map(copy));
  }

  findPage(query: MovieListQuery): Promise<{ items: Movie[]; total: number }> {
    const { filter } = query;
    const matches = [...this.stored.values()].filter(
      (m) =>
        !m.isDeleted &&
        (filter.nameContains === undefined ||
          m.name.toLowerCase().includes(filter.nameContains.toLowerCase())) &&
        (filter.ageRestriction === undefined ||
          m.ageRestriction === filter.ageRestriction) &&
        (filter.maxAgeRestriction === undefined ||
          m.ageRestriction <= filter.maxAgeRestriction) &&
        (filter.sessionDate === undefined ||
          m.sessions.some((s) => s.date === filter.sessionDate)),
    );
    const direction = query.order === 'ASC' ? 1 : -1;
    matches.sort((a, b) => {
      const byField =
        query.sortBy === 'name'
          ? a.name.toLowerCase().localeCompare(b.name.toLowerCase())
          : query.sortBy === 'ageRestriction'
            ? a.ageRestriction - b.ageRestriction
            : a.createdAt.getTime() - b.createdAt.getTime();
      return byField * direction || a.id.localeCompare(b.id);
    });
    return Promise.resolve({
      items: matches.slice(query.offset, query.offset + query.limit).map(copy),
      total: matches.length,
    });
  }

  save(movie: Movie): Promise<void> {
    this.saveCount++;
    this.stored.set(movie.id, copy(movie));
    return Promise.resolve();
  }
}

function copy(movie: Movie): Movie {
  return Movie.restore({
    id: movie.id,
    name: movie.name,
    ageRestriction: movie.ageRestriction,
    createdAt: movie.createdAt,
    updatedAt: movie.updatedAt,
    deletedAt: movie.deletedAt,
    sessions: movie.sessionsIncludingDeleted.map((s) =>
      Session.restore({
        id: s.id,
        movieId: s.movieId,
        date: s.date,
        timeSlot: s.timeSlot,
        roomNumber: s.roomNumber,
        createdAt: s.createdAt,
        updatedAt: s.updatedAt,
        deletedAt: s.deletedAt,
      }),
    ),
  });
}
