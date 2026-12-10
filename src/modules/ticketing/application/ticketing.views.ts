import type { SessionDetails } from '../../catalog/application/catalog.views.js';
import type { Ticket, TicketStatus } from '../domain/ticket.js';

/** A ticket with its derived status and what it is for. */
export interface TicketView {
  ticket: Ticket;
  status: TicketStatus;
  details: SessionDetails;
}

/** One watched movie (PLAN §5 WatchHistoryItem {movie, session, watchedAt}). */
export interface WatchHistoryItemView {
  ticket: Ticket;
  watchedAt: Date;
  details: SessionDetails;
}
