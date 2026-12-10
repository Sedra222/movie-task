import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ClockModule } from '../../shared/infrastructure/clock/clock.module.js';
import { CatalogModule } from '../catalog/catalog.module.js';
import { IdentityModule } from '../identity/identity.module.js';
import { TicketingService } from './application/ticketing.service.js';
import { TICKET_REPOSITORY } from './domain/ticket.repository.js';
import { TicketOrmEntity } from './infrastructure/ticket.orm-entity.js';
import { TypeOrmTicketRepository } from './infrastructure/typeorm-ticket.repository.js';
import { MeController } from './presentation/me.controller.js';

/**
 * Ticketing bounded context: buying, watching and watch history.
 *
 * Module graph (no cycle): TicketingModule -> CatalogModule ->
 * TicketActivityModule. Catalog's delete/edit checks use
 * TicketActivityModule, which only reads the tickets table.
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([TicketOrmEntity]),
    ClockModule,
    IdentityModule, // IdentityService: the buyer's age
    CatalogModule, // CatalogService: sessions and movies
  ],
  controllers: [MeController],
  providers: [
    TicketingService,
    { provide: TICKET_REPOSITORY, useClass: TypeOrmTicketRepository },
  ],
})
export class TicketingModule {}
