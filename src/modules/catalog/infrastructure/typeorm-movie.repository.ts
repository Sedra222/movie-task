import { Injectable } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, IsNull, Repository } from 'typeorm';
import type { Movie } from '../domain/movie.js';
import type {
  MovieListQuery,
  MovieRepository,
} from '../domain/movie.repository.js';
import { MovieMapper } from './movie.mapper.js';
import { MovieOrmEntity } from './movie.orm-entity.js';
import { SessionOrmEntity } from './session.orm-entity.js';

/** MovieRepository backed by TypeORM. Bound to MOVIE_REPOSITORY in CatalogModule. */
@Injectable()
export class TypeOrmMovieRepository implements MovieRepository {
  constructor(
    @InjectRepository(MovieOrmEntity)
    private readonly movieRows: Repository<MovieOrmEntity>,
    @InjectRepository(SessionOrmEntity)
    private readonly sessionRows: Repository<SessionOrmEntity>,
    @InjectDataSource() private readonly dataSource: DataSource,
  ) {}

  async findById(id: string): Promise<Movie | null> {
    const row = await this.movieRows.findOneBy({ id, deletedAt: IsNull() });
    if (!row) return null;
    const [movie] = await this.withSessions([row]);
    return movie;
  }

  async findBySessionId(sessionId: string): Promise<Movie | null> {
    const session = await this.sessionRows.findOneBy({
      id: sessionId,
      deletedAt: IsNull(),
    });
    return session ? this.findById(session.movieId) : null;
  }

  async findBySessionIdsIncludingDeleted(
    sessionIds: readonly string[],
  ): Promise<Movie[]> {
    if (sessionIds.length === 0) return [];
    const wanted = await this.sessionRows.findBy({ id: In([...sessionIds]) });
    const movieIds = [...new Set(wanted.map((row) => row.movieId))];
    if (movieIds.length === 0) return [];
    const [movieRows, sessionRows] = await Promise.all([
      this.movieRows.findBy({ id: In(movieIds) }),
      this.sessionRows.findBy({ movieId: In(movieIds) }),
    ]);
    return movieRows.map((row) =>
      MovieMapper.toDomain(
        row,
        sessionRows.filter((sessionRow) => sessionRow.movieId === row.id),
      ),
    );
  }

  async findPage(
    query: MovieListQuery,
  ): Promise<{ items: Movie[]; total: number }> {
    const { filter } = query;
    const qb = this.movieRows
      .createQueryBuilder('movie')
      .where('movie.deletedAt IS NULL');

    if (filter.nameContains !== undefined) {
      qb.andWhere("movie.name LIKE :name ESCAPE '\\'", {
        name: `%${escapeLike(filter.nameContains)}%`,
      });
    }
    if (filter.ageRestriction !== undefined) {
      qb.andWhere('movie.ageRestriction = :ageRestriction', {
        ageRestriction: filter.ageRestriction,
      });
    }
    if (filter.maxAgeRestriction !== undefined) {
      qb.andWhere('movie.ageRestriction <= :maxAgeRestriction', {
        maxAgeRestriction: filter.maxAgeRestriction,
      });
    }
    if (filter.sessionDate !== undefined) {
      qb.andWhere(
        (sub) =>
          'EXISTS ' +
          sub
            .subQuery()
            .select('1')
            .from(SessionOrmEntity, 'session')
            .where('session.movieId = movie.id')
            .andWhere('session.deletedAt IS NULL')
            .andWhere('session.date = :sessionDate')
            .getQuery(),
        { sessionDate: filter.sessionDate },
      );
    }

    // Sort columns come from a whitelist (MOVIE_SORT_FIELDS), never from
    // raw input. Names sort case-insensitively; id breaks ties so pages
    // never overlap.
    if (query.sortBy === 'name') {
      qb.orderBy('movie.name COLLATE NOCASE', query.order);
    } else {
      qb.orderBy(`movie.${query.sortBy}`, query.order);
    }
    qb.addOrderBy('movie.id', 'ASC').skip(query.offset).take(query.limit);

    const [rows, total] = await qb.getManyAndCount();
    return { items: await this.withSessions(rows), total };
  }

  async save(movie: Movie): Promise<void> {
    const { movie: movieRow, sessions } = MovieMapper.toOrm(movie);
    // The movie first (sessions reference it), all or nothing.
    await this.dataSource.transaction(async (manager) => {
      await manager.save(MovieOrmEntity, movieRow);
      if (sessions.length > 0) await manager.save(SessionOrmEntity, sessions);
    });
  }

  /** Loads the non-deleted sessions of these movies in one query. */
  private async withSessions(rows: MovieOrmEntity[]): Promise<Movie[]> {
    if (rows.length === 0) return [];
    const sessionRows = await this.sessionRows.findBy({
      movieId: In(rows.map((row) => row.id)),
      deletedAt: IsNull(),
    });
    return rows.map((row) =>
      MovieMapper.toDomain(
        row,
        sessionRows.filter((sessionRow) => sessionRow.movieId === row.id),
      ),
    );
  }
}

/** Makes % and _ in user input match literally inside LIKE. */
function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`);
}
