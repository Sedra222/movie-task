/**
 * Port: what Catalog needs to know about tickets before it deletes or edits
 * (PLAN A9, A10). Catalog decides which sessions matter (it owns the "has
 * this session ended?" rule); the implementation only looks at tickets.
 *
 * The real implementation (TypeOrmActiveTicketsChecker) comes from
 * Ticketing's TicketActivityModule, which CatalogModule imports. That module
 * depends on nothing in Catalog, so there is no module cycle.
 */
export interface ActiveTicketsChecker {
  /** Whether any of these sessions has a ticket that hasn't been used yet. */
  hasUnusedTickets(sessionIds: readonly string[]): Promise<boolean>;
  /** Whether any ticket at all was ever sold for this session (A10). */
  hasTickets(sessionId: string): Promise<boolean>;
}

/** Injection token: `@Inject(ACTIVE_TICKETS_CHECKER) private readonly tickets: ActiveTicketsChecker`. */
export const ACTIVE_TICKETS_CHECKER = Symbol('ACTIVE_TICKETS_CHECKER');
