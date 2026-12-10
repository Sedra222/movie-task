import {
  ArgumentsHost,
  BadRequestException,
  ForbiddenException,
  HttpException,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { QueryFailedError } from 'typeorm';
import {
  BusinessRuleError,
  ConflictError,
  DomainError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
} from '../../domain/domain-error.js';
import { AllExceptionsFilter } from './all-exceptions.filter.js';
import { DomainExceptionFilter } from './domain-exception.filter.js';
import type { ErrorResponseBody } from './error-response.js';
import { HttpExceptionFilter } from './http-exception.filter.js';
import { QueryFailedFilter } from './query-failed.filter.js';

/** A fake Express request/response pair behind an ArgumentsHost. */
function createHost(requestId = 'req-123') {
  const res = {
    headersSent: false,
    status: vi.fn().mockReturnThis(),
    json: vi.fn().mockReturnThis(),
    setHeader: vi.fn(),
  };
  const req = {
    url: '/movies/42',
    originalUrl: '/movies/42',
    headers: { 'x-request-id': requestId },
  };
  const host = {
    switchToHttp: () => ({ getRequest: () => req, getResponse: () => res }),
  } as unknown as ArgumentsHost;

  const sent = () => {
    const [status] = res.status.mock.calls[0] as [number];
    const [body] = res.json.mock.calls[0] as [ErrorResponseBody];
    return { status, body };
  };
  return { host, sent };
}

function queryFailed(code: string): QueryFailedError {
  const driverError = Object.assign(new Error(`${code}: constraint failed`), {
    code,
  });
  return new QueryFailedError('INSERT INTO users ...', [], driverError);
}

let logError: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  // Filters log unexpected errors; keep the test output clean.
  logError = vi
    .spyOn(Logger.prototype, 'error')
    .mockImplementation(() => undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('DomainExceptionFilter', () => {
  it.each<[string, DomainError, number, string]>([
    [
      'NotFoundError',
      new NotFoundError('MOVIE_NOT_FOUND', 'Movie not found'),
      404,
      'Not Found',
    ],
    [
      'ForbiddenError',
      new ForbiddenError('AGE_RESTRICTED', 'Too young'),
      403,
      'Forbidden',
    ],
    [
      'ConflictError',
      new ConflictError('TICKET_ALREADY_OWNED', 'Already owned'),
      409,
      'Conflict',
    ],
    [
      'BusinessRuleError',
      new BusinessRuleError('SESSION_STARTED', 'Too late'),
      422,
      'Unprocessable Entity',
    ],
    [
      'UnauthorizedError',
      new UnauthorizedError('INVALID_CREDENTIALS', 'Invalid credentials'),
      401,
      'Unauthorized',
    ],
  ])('maps %s to %i', (_name, error, status, reason) => {
    const { host, sent } = createHost();

    new DomainExceptionFilter().catch(error, host);

    expect(sent().status).toBe(status);
    expect(sent().body).toEqual({
      statusCode: status,
      error: reason,
      code: error.code,
      message: error.message,
      path: '/movies/42',
      timestamp: expect.any(String) as string,
      requestId: 'req-123',
    });
  });
});

describe('HttpExceptionFilter', () => {
  it('keeps the status of Nest exceptions and uses the status name as code', () => {
    const { host, sent } = createHost();

    new HttpExceptionFilter().catch(
      new NotFoundException('Cannot GET /nope'),
      host,
    );

    expect(sent().status).toBe(404);
    expect(sent().body).toMatchObject({
      statusCode: 404,
      error: 'Not Found',
      code: 'NOT_FOUND',
      message: 'Cannot GET /nope',
    });
  });

  it('returns validation messages as a list with code VALIDATION_FAILED', () => {
    const { host, sent } = createHost();
    const messages = [
      'page must not be less than 1',
      'limit must be an integer number',
    ];

    new HttpExceptionFilter().catch(new BadRequestException(messages), host);

    expect(sent().status).toBe(400);
    expect(sent().body).toMatchObject({
      statusCode: 400,
      error: 'Bad Request',
      code: 'VALIDATION_FAILED',
      message: messages,
    });
  });

  it.each([
    [new UnauthorizedException(), 401, 'UNAUTHORIZED'],
    [new ForbiddenException(), 403, 'FORBIDDEN'],
    [new HttpException('Slow down', 429), 429, 'TOO_MANY_REQUESTS'],
  ])('passes %s through with status %i', (exception, status, code) => {
    const { host, sent } = createHost();

    new HttpExceptionFilter().catch(exception, host);

    expect(sent().status).toBe(status);
    expect(sent().body.code).toBe(code);
  });
});

describe('QueryFailedFilter', () => {
  it.each(['SQLITE_CONSTRAINT_UNIQUE', '23505'])(
    'maps a unique violation (%s) to 409',
    (code) => {
      const { host, sent } = createHost();

      new QueryFailedFilter().catch(queryFailed(code), host);

      expect(sent().status).toBe(409);
      expect(sent().body).toMatchObject({
        statusCode: 409,
        error: 'Conflict',
        code: 'UNIQUE_VIOLATION',
      });
      // The SQL and driver message must not reach the client.
      expect(JSON.stringify(sent().body)).not.toContain('INSERT');
    },
  );

  it('maps any other database error to a generic 500', () => {
    const { host, sent } = createHost();

    new QueryFailedFilter().catch(
      queryFailed('SQLITE_CONSTRAINT_FOREIGNKEY'),
      host,
    );

    expect(sent().status).toBe(500);
    expect(sent().body).toMatchObject({
      code: 'INTERNAL_ERROR',
      message: 'Internal server error',
    });
    expect(logError).toHaveBeenCalled();
  });
});

describe('AllExceptionsFilter', () => {
  it('answers a generic 500, logs the real error and leaks no details', () => {
    const { host, sent } = createHost();
    const bug = new TypeError('Cannot read properties of undefined (secret)');

    new AllExceptionsFilter().catch(bug, host);

    expect(sent().status).toBe(500);
    expect(sent().body).toEqual({
      statusCode: 500,
      error: 'Internal Server Error',
      code: 'INTERNAL_ERROR',
      message: 'Internal server error',
      path: '/movies/42',
      timestamp: expect.any(String) as string,
      requestId: 'req-123',
    });
    expect(JSON.stringify(sent().body)).not.toContain('secret');
    expect(logError).toHaveBeenCalledWith(bug.message, bug.stack);
  });

  it('handles thrown values that are not Error objects', () => {
    const { host, sent } = createHost();

    new AllExceptionsFilter().catch('boom', host);

    expect(sent().status).toBe(500);
  });
});
