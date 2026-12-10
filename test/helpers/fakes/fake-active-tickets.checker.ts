import type { ActiveTicketsChecker } from '../../../src/modules/catalog/application/active-tickets-checker.js';

/** An ActiveTicketsChecker whose answers a test sets by id. */
export class FakeActiveTicketsChecker implements ActiveTicketsChecker {
  readonly moviesWithActiveTickets = new Set<string>();
  readonly sessionsWithActiveTickets = new Set<string>();
  readonly sessionsWithTickets = new Set<string>();

  movieHasActiveTickets(movieId: string): Promise<boolean> {
    return Promise.resolve(this.moviesWithActiveTickets.has(movieId));
  }

  sessionHasActiveTickets(sessionId: string): Promise<boolean> {
    return Promise.resolve(this.sessionsWithActiveTickets.has(sessionId));
  }

  sessionHasTickets(sessionId: string): Promise<boolean> {
    return Promise.resolve(this.sessionsWithTickets.has(sessionId));
  }
}
