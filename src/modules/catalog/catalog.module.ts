import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ClockModule } from '../../shared/infrastructure/clock/clock.module.js';
import { TicketActivityModule } from '../ticketing/infrastructure/ticket-activity.module.js';
import { CatalogService } from './application/catalog.service.js';
import { MOVIE_REPOSITORY } from './domain/movie.repository.js';
import { MovieOrmEntity } from './infrastructure/movie.orm-entity.js';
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
    // Provides ACTIVE_TICKETS_CHECKER, answered from the tickets table. It
    // imports nothing from Catalog, so Ticketing -> Catalog -> TicketActivity
    // has no cycle.
    TicketActivityModule,
  ],
  controllers: [MoviesController, MovieSessionsController],
  providers: [
    CatalogService,
    { provide: MOVIE_REPOSITORY, useClass: TypeOrmMovieRepository },
  ],
  exports: [CatalogService],
})
export class CatalogModule {}
