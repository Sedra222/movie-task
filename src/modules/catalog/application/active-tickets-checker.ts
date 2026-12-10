/**
 * Port: what Catalog needs to know about tickets before it deletes or edits
 * (PLAN A9, A10). Catalog has no ticket data, so the Ticketing context
 * provides the real answer in phase P4 by rebinding ACTIVE_TICKETS_CHECKER;
 * CatalogService doesn't change. Until then NoTicketsChecker answers false.
 */
export interface ActiveTicketsChecker {
  /** Unused tickets for any of the movie's sessions that haven't ended. Blocks deleting the movie. */
  movieHasActiveTickets(movieId: string): Promise<boolean>;
  /** Unused tickets, and the session hasn't ended. Blocks deleting the session. */
  sessionHasActiveTickets(sessionId: string): Promise<boolean>;
  /** Any ticket at all was sold. Blocks editing the session (A10). */
  sessionHasTickets(sessionId: string): Promise<boolean>;
}

/** Injection token: `@Inject(ACTIVE_TICKETS_CHECKER) private readonly tickets: ActiveTicketsChecker`. */
export const ACTIVE_TICKETS_CHECKER = Symbol('ACTIVE_TICKETS_CHECKER');
