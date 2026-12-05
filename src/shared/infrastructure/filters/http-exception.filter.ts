import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { sendErrorResponse } from './error-response.js';

/**
 * Nest's own exceptions: validation errors from ValidationPipe, 401 from
 * guards, 404 for unknown routes, 429 from the throttler, 413 for a body that
 * is too large, and any HttpException a controller throws.
 * The status is kept; only the body shape changes.
 */
@Catch(HttpException)
export class HttpExceptionFilter implements ExceptionFilter<HttpException> {
  catch(exception: HttpException, host: ArgumentsHost): void {
    const statusCode = exception.getStatus();
    const response = exception.getResponse();

    // ValidationPipe puts a list of messages in `message`.
    const message =
      typeof response === 'string'
        ? response
        : ((response as { message?: string | string[] }).message ??
          exception.message);

    const isValidation =
      statusCode === Number(HttpStatus.BAD_REQUEST) && Array.isArray(message);

    sendErrorResponse(host, {
      statusCode,
      code: isValidation ? 'VALIDATION_FAILED' : codeForStatus(statusCode),
      message,
    });
  }
}

/** 404 -> "NOT_FOUND", 429 -> "TOO_MANY_REQUESTS", ... */
function codeForStatus(statusCode: number): string {
  const name = (HttpStatus as Record<number, string | undefined>)[statusCode];
  return name ?? `HTTP_${statusCode}`;
}
