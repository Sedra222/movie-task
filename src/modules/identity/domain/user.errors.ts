import {
  BusinessRuleError,
  ConflictError,
} from '../../../shared/domain/domain-error.js';

// Rule violations raised while building a User answer 422: the
// presentation layer validates the request shape first (400), so reaching
// these means a caller skipped validation or bad data came from elsewhere.

export class InvalidUserIdError extends BusinessRuleError {
  constructor() {
    super('INVALID_USER_ID', 'User id must be a UUID');
  }
}

export class InvalidUsernameError extends BusinessRuleError {
  constructor() {
    super(
      'INVALID_USERNAME',
      'Username must be 3-30 characters: letters, digits or underscore',
    );
  }
}

export class InvalidPasswordHashError extends BusinessRuleError {
  constructor() {
    super('INVALID_PASSWORD_HASH', 'Password hash must not be empty');
  }
}

export class InvalidAgeError extends BusinessRuleError {
  constructor() {
    super('INVALID_AGE', 'Age must be a whole number from 1 to 120');
  }
}

export class InvalidRoleError extends BusinessRuleError {
  constructor() {
    super('INVALID_ROLE', 'Role must be MANAGER or CUSTOMER');
  }
}

export class InvalidUserTimestampError extends BusinessRuleError {
  constructor() {
    super('INVALID_USER_TIMESTAMP', 'User timestamps must be valid dates');
  }
}

/** Usernames are unique, case-insensitively. -> 409 */
export class UsernameTakenError extends ConflictError {
  constructor() {
    super('USERNAME_TAKEN', 'This username is already taken');
  }
}
