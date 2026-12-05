import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { QueryFailedError } from 'typeorm';
import { sendErrorResponse } from './error-response.js';

// better-sqlite3 reports unique violations with this code; PostgreSQL uses
// 23505. Both are accepted so a later switch to Postgres keeps working.
const UNIQUE_VIOLATION_CODES = new Set(['SQLITE_CONSTRAINT_UNIQUE', '23505']);

export function isUniqueViolation(error: QueryFailedError): boolean {
  const driverError = error.driverError as { code?: unknown } | undefined;
  return (
    typeof driverError?.code === 'string' &&
    UNIQUE_VIOLATION_CODES.has(driverError.code)
  );
}

/**
 * Database errors. A unique-constraint violation means "this already exists"
 * (two requests racing past a service check) and becomes 409. Any other
 * database error is a bug: log it and answer a generic 500, never the SQL.
 */
@Catch(QueryFailedError)
export class QueryFailedFilter implements ExceptionFilter<QueryFailedError> {
  private readonly logger = new Logger(QueryFailedFilter.name);

  catch(exception: QueryFailedError, host: ArgumentsHost): void {
    if (isUniqueViolation(exception)) {
      sendErrorResponse(host, {
        statusCode: HttpStatus.CONFLICT,
        code: 'UNIQUE_VIOLATION',
        message: 'A resource with the same unique value already exists',
      });
      return;
    }

    this.logger.error(exception.message, exception.stack);
    sendErrorResponse(host, {
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      code: 'INTERNAL_ERROR',
      message: 'Internal server error',
    });
  }
}
