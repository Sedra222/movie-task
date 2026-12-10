import type { Server } from 'node:http';
import { Body, Controller, Get, Logger, Post, Query } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { Throttle } from '@nestjs/throttler';
import { IsString } from 'class-validator';
import request from 'supertest';
import { QueryFailedError } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { ConflictError } from '../src/shared/domain/domain-error.js';
import { Public } from '../src/shared/infrastructure/decorators/public.decorator.js';
import type { ErrorResponseBody } from '../src/shared/infrastructure/filters/error-response.js';
import { PaginationQueryDto } from '../src/shared/infrastructure/pagination/pagination-query.dto.js';

class EchoDto {
  @IsString()
  name: string;
}

/** Routes that only exist in this test, one per kind of error. */
@Public()
@Controller('test')
class PipelineTestController {
  @Get('domain-error')
  domainError() {
    throw new ConflictError('TICKET_ALREADY_OWNED', 'You already own a ticket');
  }

  @Get('unique-violation')
  uniqueViolation() {
    const driverError = Object.assign(new Error('UNIQUE constraint failed'), {
      code: 'SQLITE_CONSTRAINT_UNIQUE',
    });
    throw new QueryFailedError('INSERT ...', [], driverError);
  }

  @Get('bug')
  bug() {
    throw new Error('database password is hunter2');
  }

  @Get('page')
  page(@Query() query: PaginationQueryDto) {
    return { page: query.page, limit: query.limit };
  }

  @Get('limited')
  @Throttle({ default: { limit: 2, ttl: 60_000 } })
  limited() {
    return { ok: true };
  }

  @Post('echo')
  echo(@Body() body: EchoDto) {
    return body;
  }
}

describe('configureApp pipeline (e2e)', () => {
  let app: NestExpressApplication;
  let server: Server;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
      controllers: [PipelineTestController],
    }).compile();
    moduleRef.useLogger(false);

    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
    server = app.getHttpServer();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('maps a domain error through the domain filter, not the catch-all', async () => {
    const res = await request(server)
      .get('/test/domain-error')
      .set('x-request-id', 'trace-1');

    expect(res.status).toBe(409);
    expect(res.headers['x-request-id']).toBe('trace-1');
    expect(res.body).toEqual({
      statusCode: 409,
      error: 'Conflict',
      code: 'TICKET_ALREADY_OWNED',
      message: 'You already own a ticket',
      path: '/test/domain-error',
      timestamp: expect.any(String) as string,
      requestId: 'trace-1',
    });
  });

  it('maps a SQLite unique violation to 409', async () => {
    const res = await request(server).get('/test/unique-violation');

    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({ code: 'UNIQUE_VIOLATION' });
  });

  it('hides unexpected errors behind a generic 500', async () => {
    const res = await request(server).get('/test/bug');

    expect(res.status).toBe(500);
    expect(res.body).toMatchObject({
      code: 'INTERNAL_ERROR',
      message: 'Internal server error',
    });
    expect(res.text).not.toContain('hunter2');
    expect(res.text).not.toContain('stack');
  });

  it('answers unknown routes with the uniform 404 body and a request id', async () => {
    const res = await request(server).get('/does-not-exist');

    expect(res.status).toBe(404);
    expect(res.body).toMatchObject({ statusCode: 404, code: 'NOT_FOUND' });
    expect((res.body as ErrorResponseBody).requestId).toBe(
      res.headers['x-request-id'],
    );
  });

  it('validates and converts query parameters', async () => {
    const ok = await request(server).get('/test/page?page=2');
    expect(ok.body).toEqual({ page: 2, limit: 20 });

    const bad = await request(server).get('/test/page?limit=500');
    expect(bad.status).toBe(400);
    expect(bad.body).toMatchObject({
      code: 'VALIDATION_FAILED',
      message: ['limit must not be greater than 100'],
    });
  });

  it('rejects unknown body properties', async () => {
    const res = await request(server)
      .post('/test/echo')
      .send({ name: 'Ann', role: 'MANAGER' });

    expect(res.status).toBe(400);
    expect((res.body as ErrorResponseBody).message).toEqual([
      'property role should not exist',
    ]);
  });

  it('refuses JSON bodies over 100kb with 413', async () => {
    const res = await request(server)
      .post('/test/echo')
      .set('content-type', 'application/json')
      .send(JSON.stringify({ name: 'x'.repeat(110 * 1024) }));

    expect(res.status).toBe(413);
    expect(res.body).toMatchObject({
      statusCode: 413,
      code: 'PAYLOAD_TOO_LARGE',
    });
    expect((res.body as ErrorResponseBody).requestId).toEqual(
      expect.any(String),
    );
  });

  it('applies the global rate limit guard (429 with Retry-After)', async () => {
    const statuses: number[] = [];
    let last: request.Response | undefined;
    for (let i = 0; i < 3; i++) {
      last = await request(server).get('/test/limited');
      statuses.push(last.status);
    }

    expect(statuses).toEqual([200, 200, 429]);
    expect(last?.headers['retry-after']).toEqual(expect.any(String));
    expect(last?.body).toMatchObject({ code: 'TOO_MANY_REQUESTS' });
  });

  it('sets security headers with helmet', async () => {
    const res = await request(server).get('/test/page');

    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });
});
