import type { ActiveTicketsChecker } from '../../../src/modules/catalog/application/active-tickets-checker.js';

/** An ActiveTicketsChecker whose answers a test sets by session id. */
export class FakeActiveTicketsChecker implements ActiveTicketsChecker {
  /** Sessions that have at least one unused ticket. */
  readonly unusedTicketSessions = new Set<string>();
  /** Sessions for which any ticket was sold. */
  readonly soldTicketSessions = new Set<string>();

  hasUnusedTickets(sessionIds: readonly string[]): Promise<boolean> {
    return Promise.resolve(
      sessionIds.some((id) => this.unusedTicketSessions.has(id)),
    );
  }

  hasTickets(sessionId: string): Promise<boolean> {
    return Promise.resolve(
      this.soldTicketSessions.has(sessionId) ||
        this.unusedTicketSessions.has(sessionId),
    );
  }
}
