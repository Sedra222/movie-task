import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ClockModule } from '../../shared/infrastructure/clock/clock.module.js';
import { ACTIVE_TICKETS_CHECKER } from './application/active-tickets-checker.js';
import { CatalogService } from './application/catalog.service.js';
import { MOVIE_REPOSITORY } from './domain/movie.repository.js';
import { MovieOrmEntity } from './infrastructure/movie.orm-entity.js';
import { NoTicketsChecker } from './infrastructure/no-tickets.checker.js';
import { SessionOrmEntity } from './infrastructure/session.orm-entity.js';
import { TypeOrmMovieRepository } from './infrastructure/typeorm-movie.repository.js';
import { MovieSessionsController } from './presentation/movie-sessions.controller.js';
import { MoviesController } from './presentation/movies.controller.js';

/**
 * Catalog bounded context: movies and their sessions. Exports CatalogService
 * for Ticketing (getSessionForPurchase); the repository stays private.
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([MovieOrmEntity, SessionOrmEntity]),
    ClockModule,
  ],
  controllers: [MoviesController, MovieSessionsController],
  providers: [
    CatalogService,
    { provide: MOVIE_REPOSITORY, useClass: TypeOrmMovieRepository },
    // Phase P4: Ticketing rebinds this to an implementation that reads
    // tickets. CatalogService only knows the port.
    { provide: ACTIVE_TICKETS_CHECKER, useClass: NoTicketsChecker },
  ],
  exports: [CatalogService],
})
export class CatalogModule {}
