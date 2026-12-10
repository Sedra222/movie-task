import { Ticket } from '../domain/ticket.js';
import { TicketOrmEntity } from './ticket.orm-entity.js';

/** Converts between the domain Ticket and its TypeORM row. */
export const TicketMapper = {
  /** Runs the domain checks, so a corrupt row fails loudly here. */
  toDomain(row: TicketOrmEntity): Ticket {
    return Ticket.restore({
      id: row.id,
      userId: row.userId,
      sessionId: row.sessionId,
      purchasedAt: row.purchasedAt,
      watchedAt: row.watchedAt,
    });
  },

  toOrm(ticket: Ticket): TicketOrmEntity {
    const row = new TicketOrmEntity();
    row.id = ticket.id;
    row.userId = ticket.userId;
    row.sessionId = ticket.sessionId;
    row.purchasedAt = ticket.purchasedAt;
    row.watchedAt = ticket.watchedAt;
    return row;
  },
};
