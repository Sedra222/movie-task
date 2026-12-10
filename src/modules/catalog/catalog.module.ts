import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MOVIE_REPOSITORY } from './domain/movie.repository.js';
import { MovieOrmEntity } from './infrastructure/movie.orm-entity.js';
import { SessionOrmEntity } from './infrastructure/session.orm-entity.js';
import { TypeOrmMovieRepository } from './infrastructure/typeorm-movie.repository.js';

/**
 * Catalog bounded context: movies and their sessions. CatalogService and
 * the controllers arrive in the next task; for now it wires the repository.
 */
@Module({
  imports: [TypeOrmModule.forFeature([MovieOrmEntity, SessionOrmEntity])],
  providers: [{ provide: MOVIE_REPOSITORY, useClass: TypeOrmMovieRepository }],
})
export class CatalogModule {}
