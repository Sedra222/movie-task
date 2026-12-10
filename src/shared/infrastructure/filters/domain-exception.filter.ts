import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpStatus,
} from '@nestjs/common';
import {
  BusinessRuleError,
  ConflictError,
  DomainError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
} from '../../domain/domain-error.js';
import { sendErrorResponse } from './error-response.js';

/** PLAN §6 "Error mapping": which status each kind of domain error gets. */
export function statusForDomainError(error: DomainError): HttpStatus {
  if (error instanceof UnauthorizedError) return HttpStatus.UNAUTHORIZED;
  if (error instanceof NotFoundError) return HttpStatus.NOT_FOUND;
  if (error instanceof ForbiddenError) return HttpStatus.FORBIDDEN;
  if (error instanceof ConflictError) return HttpStatus.CONFLICT;
  if (error instanceof BusinessRuleError)
    return HttpStatus.UNPROCESSABLE_ENTITY;
  // A new DomainError subclass that is not mapped yet: treat as a rule violation.
  return HttpStatus.UNPROCESSABLE_ENTITY;
}

/** Turns errors thrown by the domain/application layers into HTTP responses. */
@Catch(DomainError)
export class DomainExceptionFilter implements ExceptionFilter<DomainError> {
  catch(exception: DomainError, host: ArgumentsHost): void {
    sendErrorResponse(host, {
      statusCode: statusForDomainError(exception),
      code: exception.code,
      message: exception.message,
    });
  }
}
