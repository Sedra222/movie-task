import { Ticket } from '../../../src/modules/ticketing/domain/ticket.js';
import type {
  TicketPageQuery,
  TicketRepository,
} from '../../../src/modules/ticketing/domain/ticket.repository.js';
import { TicketAlreadyOwnedError } from '../../../src/modules/ticketing/domain/ticketing.errors.js';

/**
 * TicketRepository kept in memory, for unit tests. Stores copies and keeps
 * the same guarantees as the database: unique (user, session) and
 * "mark watched only if unused".
 */
export class InMemoryTicketRepository implements TicketRepository {
  private readonly stored = new Map<string, Ticket>();

  all(): Ticket[] {
    return [...this.stored.values()].map(copy);
  }

  findById(id: string): Promise<Ticket | null> {
    const ticket = this.stored.get(id);
    return Promise.resolve(ticket ? copy(ticket) : null);
  }

  existsForUserAndSession(userId: string, sessionId: string): Promise<boolean> {
    return Promise.resolve(
      [...this.stored.values()].some(
        (t) => t.userId === userId && t.sessionId === sessionId,
      ),
    );
  }

  async insert(ticket: Ticket): Promise<void> {
    if (await this.existsForUserAndSession(ticket.userId, ticket.sessionId)) {
      throw new TicketAlreadyOwnedError();
    }
    this.stored.set(ticket.id, copy(ticket));
  }

  markWatched(ticket: Ticket): Promise<boolean> {
    const stored = this.stored.get(ticket.id);
    if (!stored || stored.isUsed) return Promise.resolve(false);
    this.stored.set(ticket.id, copy(ticket));
    return Promise.resolve(true);
  }

  findAllByUser(userId: string): Promise<Ticket[]> {
    return Promise.resolve(
      [...this.stored.values()]
        .filter((t) => t.userId === userId)
        .sort(
          (a, b) =>
            b.purchasedAt.getTime() - a.purchasedAt.getTime() ||
            a.id.localeCompare(b.id),
        )
        .map(copy),
    );
  }

  findWatchedByUser(
    userId: string,
    page: TicketPageQuery,
  ): Promise<{ items: Ticket[]; total: number }> {
    const watched = [...this.stored.values()]
      .filter((t) => t.userId === userId && t.watchedAt !== null)
      .sort(
        (a, b) =>
          (b.watchedAt?.getTime() ?? 0) - (a.watchedAt?.getTime() ?? 0) ||
          a.id.localeCompare(b.id),
      );
    return Promise.resolve({
      items: watched.slice(page.offset, page.offset + page.limit).map(copy),
      total: watched.length,
    });
  }
}

function copy(ticket: Ticket): Ticket {
  return Ticket.restore({
    id: ticket.id,
    userId: ticket.userId,
    sessionId: ticket.sessionId,
    purchasedAt: ticket.purchasedAt,
    watchedAt: ticket.watchedAt,
  });
}
