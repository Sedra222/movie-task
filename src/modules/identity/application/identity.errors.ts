import { UnauthorizedError } from '../../../shared/domain/domain-error.js';

/**
 * Wrong username OR wrong password: one error, one message, so the answer
 * never tells which usernames exist. -> 401
 */
export class InvalidCredentialsError extends UnauthorizedError {
  constructor() {
    super('INVALID_CREDENTIALS', 'Invalid credentials');
  }
}
