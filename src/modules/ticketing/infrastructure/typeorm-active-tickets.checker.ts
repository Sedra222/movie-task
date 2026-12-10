import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, Repository } from 'typeorm';
import type { ActiveTicketsChecker } from '../../catalog/application/active-tickets-checker.js';
import { TicketOrmEntity } from './ticket.orm-entity.js';

/**
 * Catalog's ActiveTicketsChecker port, answered from the tickets table only
 * (two indexed EXISTS queries). Catalog passes the session ids it cares
 * about, so this needs no movie or time-slot knowledge.
 */
@Injectable()
export class TypeOrmActiveTicketsChecker implements ActiveTicketsChecker {
  constructor(
    @InjectRepository(TicketOrmEntity)
    private readonly rows: Repository<TicketOrmEntity>,
  ) {}

  hasUnusedTickets(sessionIds: readonly string[]): Promise<boolean> {
    if (sessionIds.length === 0) return Promise.resolve(false);
    return this.rows.existsBy({
      sessionId: In([...sessionIds]),
      watchedAt: IsNull(),
    });
  }

  hasTickets(sessionId: string): Promise<boolean> {
    return this.rows.existsBy({ sessionId });
  }
}
