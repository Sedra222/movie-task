import type { Ticket } from './ticket.js';

export interface TicketPageQuery {
  offset: number;
  limit: number;
}

/** Port for storing tickets. */
export interface TicketRepository {
  findById(id: string): Promise<Ticket | null>;
  existsForUserAndSession(userId: string, sessionId: string): Promise<boolean>;
  /**
   * Stores a new ticket. Throws TicketAlreadyOwnedError if the unique
   * (user, session) index rejects it: two purchases racing (PLAN §6 step 4).
   */
  insert(ticket: Ticket): Promise<void>;
  /**
   * Stores watchedAt with `UPDATE ... WHERE watched_at IS NULL`. Returns
   * false if another request used the ticket first (PLAN §6 watching step 5).
   */
  markWatched(ticket: Ticket): Promise<boolean>;
  /** All of a user's tickets, newest purchase first. */
  findAllByUser(userId: string): Promise<Ticket[]>;
  /** One page of a user's watched tickets, most recently watched first. */
  findWatchedByUser(
    userId: string,
    page: TicketPageQuery,
  ): Promise<{ items: Ticket[]; total: number }>;
}

/** Injection token: `@Inject(TICKET_REPOSITORY) private readonly tickets: TicketRepository`. */
export const TICKET_REPOSITORY = Symbol('TICKET_REPOSITORY');
