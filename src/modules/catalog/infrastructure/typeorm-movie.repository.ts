import { Injectable } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, IsNull, Repository } from 'typeorm';
import type { Movie } from '../domain/movie.js';
import type {
  MoviePageQuery,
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

  async findPage(
    query: MoviePageQuery,
  ): Promise<{ items: Movie[]; total: number }> {
    const [rows, total] = await this.movieRows.findAndCount({
      where: { deletedAt: IsNull() },
      order: { createdAt: 'DESC', id: 'ASC' },
      skip: query.offset,
      take: query.limit,
    });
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
