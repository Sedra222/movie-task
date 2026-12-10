import {
  BusinessRuleError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from '../../../shared/domain/domain-error.js';

/** Unknown ticket, or one that belongs to someone else (so ids of other users can't be probed). -> 404 */
export class TicketNotFoundError extends NotFoundError {
  constructor() {
    super('TICKET_NOT_FOUND', 'Ticket not found');
  }
}

/** Tickets are sold only before the session starts. -> 422 */
export class SessionStartedError extends BusinessRuleError {
  constructor() {
    super('SESSION_STARTED', 'The session has already started');
  }
}

/** user.age >= movie.ageRestriction, when buying and when watching. -> 403 */
export class AgeRestrictedError extends ForbiddenError {
  constructor() {
    super('AGE_RESTRICTED', 'You are too young for this movie');
  }
}

/** One ticket per customer per session. -> 409 */
export class TicketAlreadyOwnedError extends ConflictError {
  constructor() {
    super('TICKET_ALREADY_OWNED', 'You already have a ticket for this session');
  }
}

/** A ticket is watched once. -> 409 */
export class TicketAlreadyUsedError extends ConflictError {
  constructor() {
    super('TICKET_ALREADY_USED', 'This ticket has already been used');
  }
}

/** The session ended, or the movie or session was deleted. -> 422 */
export class TicketExpiredError extends BusinessRuleError {
  constructor() {
    super('TICKET_EXPIRED', 'This ticket is no longer valid');
  }
}

/** Corrupt ticket data (bad id or timestamp). -> 422 */
export class InvalidTicketError extends BusinessRuleError {
  constructor() {
    super(
      'INVALID_TICKET',
      'Ticket ids must be UUIDs and its times valid dates',
    );
  }
}
