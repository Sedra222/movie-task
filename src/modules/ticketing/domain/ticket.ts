import { randomUUID } from 'node:crypto';
import { isUuid, isValidDate } from '../../../shared/domain/validation.js';
import {
  AgeRestrictedError,
  InvalidTicketError,
  SessionStartedError,
  TicketAlreadyUsedError,
  TicketExpiredError,
} from './ticketing.errors.js';

/** Derived, never stored (PLAN §3 has no status column; A6, A7). */
export const TICKET_STATUSES = ['valid', 'used', 'expired'] as const;
export type TicketStatus = (typeof TICKET_STATUSES)[number];

/**
 * What the ticket rules need to know about the session and its movie. The
 * Catalog context supplies it; Ticketing only reads these facts.
 */
export interface Screening {
  startsAt: Date;
  endsAt: Date;
  ageRestriction: number;
  /** false once the movie or the session is soft-deleted. */
  available: boolean;
}

export interface TicketProps {
  id: string;
  userId: string;
  sessionId: string;
  purchasedAt: Date;
  /** null while unused (PLAN §3). Setting it is "watching" (A7). */
  watchedAt: Date | null;
}

/**
 * Ticket aggregate (Ticketing context): one customer's right to watch one
 * session. Plain TypeScript: no Nest or TypeORM.
 */
export class Ticket {
  private constructor(private props: TicketProps) {}

  /**
   * Buying (PLAN §6): the session must not have started yet (422
   * SESSION_STARTED), then the buyer must be old enough (403 AGE_RESTRICTED).
   * "One ticket per session" needs stored data, so the service checks it.
   */
  static purchase(input: {
    userId: string;
    sessionId: string;
    buyerAge: number;
    screening: Screening;
    now: Date;
    id?: string;
  }): Ticket {
    if (input.now.getTime() >= input.screening.startsAt.getTime()) {
      throw new SessionStartedError();
    }
    if (input.buyerAge < input.screening.ageRestriction) {
      throw new AgeRestrictedError();
    }
    return Ticket.restore({
      id: input.id ?? randomUUID(),
      userId: input.userId,
      sessionId: input.sessionId,
      purchasedAt: input.now,
      watchedAt: null,
    });
  }

  static restore(props: TicketProps): Ticket {
    if (
      !isUuid(props.id) ||
      !isUuid(props.userId) ||
      !isUuid(props.sessionId) ||
      !isValidDate(props.purchasedAt) ||
      (props.watchedAt !== null && !isValidDate(props.watchedAt))
    ) {
      throw new InvalidTicketError();
    }
    return new Ticket({ ...props });
  }

  get id(): string {
    return this.props.id;
  }
  get userId(): string {
    return this.props.userId;
  }
  get sessionId(): string {
    return this.props.sessionId;
  }
  get purchasedAt(): Date {
    return this.props.purchasedAt;
  }
  get watchedAt(): Date | null {
    return this.props.watchedAt;
  }
  get isUsed(): boolean {
    return this.props.watchedAt !== null;
  }

  isOwnedBy(userId: string): boolean {
    return this.props.userId === userId;
  }

  /**
   * Watching (PLAN §6, in this order): already used -> 409; session ended
   * or deleted -> 422 TICKET_EXPIRED; too young -> 403. Watching is allowed
   * until the session ends. Ownership (404) is the service's first check.
   */
  watch(input: { viewerAge: number; screening: Screening; now: Date }): void {
    if (this.isUsed) throw new TicketAlreadyUsedError();
    if (!isOpen(input.screening, input.now)) throw new TicketExpiredError();
    if (input.viewerAge < input.screening.ageRestriction) {
      throw new AgeRestrictedError();
    }
    this.props = { ...this.props, watchedAt: input.now };
  }

  /** PLAN A6: valid = unused, session not ended, movie and session not deleted. */
  status(
    screening: Pick<Screening, 'endsAt' | 'available'>,
    now: Date,
  ): TicketStatus {
    if (this.isUsed) return 'used';
    return isOpen(screening, now) ? 'valid' : 'expired';
  }
}

function isOpen(
  screening: Pick<Screening, 'endsAt' | 'available'>,
  now: Date,
): boolean {
  return screening.available && now.getTime() < screening.endsAt.getTime();
}
