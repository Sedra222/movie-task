import { Inject, Injectable } from '@nestjs/common';
import { CLOCK, type Clock } from '../../../shared/domain/clock.js';
import { NotFoundError } from '../../../shared/domain/domain-error.js';
import { CatalogService } from '../../catalog/application/catalog.service.js';
import type { SessionDetails } from '../../catalog/application/catalog.views.js';
import { IdentityService } from '../../identity/application/identity.service.js';
import type { User } from '../../identity/domain/user.js';
import { type Screening, Ticket, type TicketStatus } from '../domain/ticket.js';
import {
  TICKET_REPOSITORY,
  type TicketPageQuery,
  type TicketRepository,
} from '../domain/ticket.repository.js';
import {
  TicketAlreadyOwnedError,
  TicketAlreadyUsedError,
  TicketExpiredError,
  TicketNotFoundError,
} from '../domain/ticketing.errors.js';
import type { TicketView, WatchHistoryItemView } from './ticketing.views.js';

export interface ListTicketsInput extends TicketPageQuery {
  status?: TicketStatus;
}

/**
 * The Ticketing context's application service (PLAN §4: one per module):
 * buying, watching, "my tickets" and watch history.
 *
 * It talks to other contexts only through their services (PLAN §4):
 * IdentityService for the buyer's age (from the database, never from the
 * request) and CatalogService for sessions and movies. Session start and end
 * instants arrive from Catalog already worked out in APP_TIMEZONE, so this
 * service needs only the Clock.
 */
@Injectable()
export class TicketingService {
  constructor(
    @Inject(TICKET_REPOSITORY) private readonly tickets: TicketRepository,
    private readonly catalog: CatalogService,
    private readonly identity: IdentityService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /**
   * PLAN §6 "Buying a ticket", in order: session exists (404) -> not started
   * (422) -> old enough (403) -> not already owned (409) -> save.
   */
  async buyTicket(userId: string, sessionId: string): Promise<TicketView> {
    const buyer = await this.requireUser(userId);
    const details = await this.catalog.getSessionForPurchase(sessionId);
    const now = this.clock.now();

    const ticket = Ticket.purchase({
      userId,
      sessionId,
      buyerAge: buyer.age,
      screening: screeningOf(details),
      now,
    });
    if (await this.tickets.existsForUserAndSession(userId, sessionId)) {
      throw new TicketAlreadyOwnedError();
    }
    // The unique (user, session) index turns a racing duplicate into 409 too.
    await this.tickets.insert(ticket);
    return {
      ticket,
      status: ticket.status(screeningOf(details), now),
      details,
    };
  }

  /**
   * PLAN §6 "Watching", in order: the caller's own ticket (404) -> unused
   * (409) -> session not ended, movie and session not deleted (422) -> old
   * enough (403) -> conditional update (409 if another request won).
   */
  async watch(userId: string, ticketId: string): Promise<WatchHistoryItemView> {
    const ticket = await this.tickets.findById(ticketId);
    if (!ticket || !ticket.isOwnedBy(userId)) throw new TicketNotFoundError();

    const viewer = await this.requireUser(userId);
    const details = (
      await this.catalog.getSessionDetails([ticket.sessionId])
    ).get(ticket.sessionId);
    // The foreign key keeps the session row, so this is only a safety net.
    if (!details) throw new TicketExpiredError();

    const now = this.clock.now();
    ticket.watch({
      viewerAge: viewer.age,
      screening: screeningOf(details),
      now,
    });
    if (!(await this.tickets.markWatched(ticket))) {
      throw new TicketAlreadyUsedError();
    }
    return { ticket, watchedAt: now, details };
  }

  /**
   * The caller's tickets, newest purchase first, optionally by status.
   * Status depends on each session's end instant in APP_TIMEZONE, which SQL
   * can't work out, so filtering and paging happen here, over one user's
   * tickets.
   */
  async listMyTickets(
    userId: string,
    input: ListTicketsInput,
  ): Promise<{ items: TicketView[]; total: number }> {
    const tickets = await this.tickets.findAllByUser(userId);
    const details = await this.catalog.getSessionDetails(
      unique(tickets.map((ticket) => ticket.sessionId)),
    );
    const now = this.clock.now();

    const views = tickets.flatMap((ticket): TicketView[] => {
      const found = details.get(ticket.sessionId);
      if (!found) return [];
      return [
        {
          ticket,
          status: ticket.status(screeningOf(found), now),
          details: found,
        },
      ];
    });
    const matching = input.status
      ? views.filter((view) => view.status === input.status)
      : views;
    return {
      items: matching.slice(input.offset, input.offset + input.limit),
      total: matching.length,
    };
  }

  /**
   * PLAN §6 "History": used tickets, most recently watched first, with their
   * movie and session even if those were soft-deleted afterwards.
   */
  async watchHistory(
    userId: string,
    page: TicketPageQuery,
  ): Promise<{ items: WatchHistoryItemView[]; total: number }> {
    const { items, total } = await this.tickets.findWatchedByUser(userId, page);
    const details = await this.catalog.getSessionDetails(
      unique(items.map((ticket) => ticket.sessionId)),
    );
    return {
      items: items.flatMap((ticket): WatchHistoryItemView[] => {
        const found = details.get(ticket.sessionId);
        return found && ticket.watchedAt
          ? [{ ticket, watchedAt: ticket.watchedAt, details: found }]
          : [];
      }),
      total,
    };
  }

  private async requireUser(userId: string): Promise<User> {
    const user = await this.identity.findById(userId);
    // The auth guard already loaded this user; only a race with a deletion lands here.
    if (!user) throw new NotFoundError('USER_NOT_FOUND', 'User not found');
    return user;
  }
}

function screeningOf(details: SessionDetails): Screening {
  return {
    startsAt: details.startsAt,
    endsAt: details.endsAt,
    ageRestriction: details.movie.ageRestriction,
    available: !details.movie.isDeleted && !details.session.isDeleted,
  };
}

function unique(values: string[]): string[] {
  return [...new Set(values)];
}
