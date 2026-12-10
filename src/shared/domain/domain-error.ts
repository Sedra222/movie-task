/**
 * Base class for errors that break a business rule.
 *
 * Services throw these instead of HTTP exceptions, so the domain and
 * application layers know nothing about HTTP. DomainExceptionFilter turns
 * each subclass into a status code (see PLAN §6 "Error mapping").
 *
 * `code` is a stable, machine-readable value such as "TICKET_ALREADY_USED"
 * that clients can rely on; `message` is for humans.
 */
export abstract class DomainError extends Error {
  protected constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = new.target.name;
  }
}

/** The thing asked for does not exist (or the caller may not see it). -> 404 */
export class NotFoundError extends DomainError {
  constructor(code: string, message: string) {
    super(code, message);
  }
}

/** The request clashes with the current state, e.g. a duplicate. -> 409 */
export class ConflictError extends DomainError {
  constructor(code: string, message: string) {
    super(code, message);
  }
}

/** The caller is known but not allowed to do this, e.g. too young. -> 403 */
export class ForbiddenError extends DomainError {
  constructor(code: string, message: string) {
    super(code, message);
  }
}

/** The input is well-formed but a business rule rejects it, e.g. a past session. -> 422 */
export class BusinessRuleError extends DomainError {
  constructor(code: string, message: string) {
    super(code, message);
  }
}

/** The caller could not be identified, e.g. wrong username or password. -> 401 */
export class UnauthorizedError extends DomainError {
  constructor(code: string, message: string) {
    super(code, message);
  }
}
