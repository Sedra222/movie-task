import { Movie } from '../domain/movie.js';
import { Session } from '../domain/session.js';
import { TimeSlot } from '../domain/time-slot.js';
import { MovieOrmEntity } from './movie.orm-entity.js';
import { SessionOrmEntity } from './session.orm-entity.js';

/** Converts between the Movie aggregate and its rows (one movie, many sessions). */
export const MovieMapper = {
  /** Runs the domain invariants, so a corrupt row fails loudly here. */
  toDomain(row: MovieOrmEntity, sessionRows: SessionOrmEntity[]): Movie {
    return Movie.restore({
      id: row.id,
      name: row.name,
      ageRestriction: row.ageRestriction,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      deletedAt: row.deletedAt,
      sessions: sessionRows.map((sessionRow) =>
        MovieMapper.sessionToDomain(sessionRow),
      ),
    });
  },

  sessionToDomain(row: SessionOrmEntity): Session {
    return Session.restore({
      id: row.id,
      movieId: row.movieId,
      date: row.date,
      timeSlot: TimeSlot.from(row.timeSlot),
      roomNumber: row.roomNumber,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      deletedAt: row.deletedAt,
    });
  },

  /** The movie row plus every session the aggregate holds, deleted ones included. */
  toOrm(movie: Movie): { movie: MovieOrmEntity; sessions: SessionOrmEntity[] } {
    const row = new MovieOrmEntity();
    row.id = movie.id;
    row.name = movie.name;
    row.ageRestriction = movie.ageRestriction;
    row.createdAt = movie.createdAt;
    row.updatedAt = movie.updatedAt;
    row.deletedAt = movie.deletedAt;
    return {
      movie: row,
      sessions: movie.sessionsIncludingDeleted.map((session) =>
        MovieMapper.sessionToOrm(session),
      ),
    };
  },

  sessionToOrm(session: Session): SessionOrmEntity {
    const row = new SessionOrmEntity();
    row.id = session.id;
    row.movieId = session.movieId;
    row.date = session.date;
    row.timeSlot = session.timeSlot.value;
    row.roomNumber = session.roomNumber;
    row.createdAt = session.createdAt;
    row.updatedAt = session.updatedAt;
    row.deletedAt = session.deletedAt;
    return row;
  },
};
