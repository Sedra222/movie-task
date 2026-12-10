import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ACTIVE_TICKETS_CHECKER } from '../../catalog/application/active-tickets-checker.js';
import { TicketOrmEntity } from './ticket.orm-entity.js';
import { TypeOrmActiveTicketsChecker } from './typeorm-active-tickets.checker.js';

/**
 * The one piece of Ticketing that Catalog uses: the ActiveTicketsChecker
 * behind Catalog's ACTIVE_TICKETS_CHECKER port.
 *
 * Why a separate module: TicketingModule imports CatalogModule (to sell
 * tickets for sessions). If CatalogModule imported TicketingModule back
 * for the checker, the modules would form a cycle. This module imports
 * only TypeORM, so the graph is a line:
 *   TicketingModule -> CatalogModule -> TicketActivityModule
 * It exports only the checker; the ticket repository stays inside Ticketing.
 */
@Module({
  imports: [TypeOrmModule.forFeature([TicketOrmEntity])],
  providers: [
    { provide: ACTIVE_TICKETS_CHECKER, useClass: TypeOrmActiveTicketsChecker },
  ],
  exports: [ACTIVE_TICKETS_CHECKER],
})
export class TicketActivityModule {}
