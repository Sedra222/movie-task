import {
  BusinessRuleError,
  NotFoundError,
} from '../../../shared/domain/domain-error.js';

// Invariant violations answer 422. The presentation layer validates request
// shapes first (400), so reaching most of these means bad data got past it.

export class InvalidCatalogIdError extends BusinessRuleError {
  constructor() {
    super('INVALID_CATALOG_ID', 'Movie and session ids must be UUIDs');
  }
}

export class InvalidMovieNameError extends BusinessRuleError {
  constructor() {
    super('INVALID_MOVIE_NAME', 'Movie name must be 1-200 characters');
  }
}

export class InvalidAgeRestrictionError extends BusinessRuleError {
  constructor() {
    super(
      'INVALID_AGE_RESTRICTION',
      'Age restriction must be a whole number from 0 to 21',
    );
  }
}

export class InvalidTimeSlotError extends BusinessRuleError {
  constructor() {
    super(
      'INVALID_TIME_SLOT',
      'Time slot must be one of 10:00-12:00, 12:00-14:00, ..., 22:00-00:00',
    );
  }
}

export class InvalidSessionDateError extends BusinessRuleError {
  constructor() {
    super(
      'INVALID_SESSION_DATE',
      'Session date must be a real YYYY-MM-DD date',
    );
  }
}

export class InvalidRoomNumberError extends BusinessRuleError {
  constructor() {
    super(
      'INVALID_ROOM_NUMBER',
      'Room number must be a whole number of 1 or more',
    );
  }
}

export class InvalidCatalogTimestampError extends BusinessRuleError {
  constructor() {
    super(
      'INVALID_CATALOG_TIMESTAMP',
      'Catalog timestamps must be valid dates',
    );
  }
}

/** PLAN A13: sessions are created and moved only into the future. */
export class SessionInPastError extends BusinessRuleError {
  constructor() {
    super('SESSION_IN_PAST', 'The session must start in the future');
  }
}

/** A stored session that points at another movie: corrupt data. */
export class SessionMovieMismatchError extends BusinessRuleError {
  constructor() {
    super('SESSION_MOVIE_MISMATCH', 'Session does not belong to this movie');
  }
}

/** Also used for a soft-deleted movie: to clients it no longer exists. -> 404 */
export class MovieNotFoundError extends NotFoundError {
  constructor() {
    super('MOVIE_NOT_FOUND', 'Movie not found');
  }
}

/** -> 404 */
export class SessionNotFoundError extends NotFoundError {
  constructor() {
    super('SESSION_NOT_FOUND', 'Session not found');
  }
}
