import { Injectable } from '@nestjs/common';
import type { ActiveTicketsChecker } from '../application/active-tickets-checker.js';

/**
 * Default ActiveTicketsChecker while tickets don't exist yet: nothing ever
 * blocks a delete or an edit. Replaced by Ticketing in phase P4.
 */
@Injectable()
export class NoTicketsChecker implements ActiveTicketsChecker {
  movieHasActiveTickets(): Promise<boolean> {
    return Promise.resolve(false);
  }

  sessionHasActiveTickets(): Promise<boolean> {
    return Promise.resolve(false);
  }

  sessionHasTickets(): Promise<boolean> {
    return Promise.resolve(false);
  }
}
