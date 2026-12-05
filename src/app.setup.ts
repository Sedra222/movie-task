import { ClassSerializerInterceptor, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import type { Env } from './config/env.schema.js';
import { createGlobalFilters } from './shared/infrastructure/filters/index.js';
import { LoggingInterceptor } from './shared/infrastructure/interceptors/logging.interceptor.js';

/**
 * Everything the app needs on top of its modules: security headers, CORS,
 * validation, serialization, logging and the uniform error body.
 *
 * main.ts calls it before listening, and e2e tests call it on their test app,
 * so tests run the same pipeline as production.
 */
export function configureApp(app: NestExpressApplication): void {
  const config = app.get<ConfigService<Env, true>>(ConfigService);

  // Security headers (CSP, no sniffing, no X-Powered-By, ...).
  app.use(helmet());

  // Only the listed browser origins may call the API. Auth uses bearer
  // tokens, not cookies, so credentials are not needed.
  app.enableCors({ origin: config.get('CORS_ORIGINS', { infer: true }) });

  // Larger JSON bodies are refused with 413.
  app.useBodyParser('json', { limit: '100kb' });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true, // drop properties that have no decorator
      forbidNonWhitelisted: true, // ...and answer 400 if any were sent
      transform: true, // build DTO instances and convert query strings to numbers
    }),
  );

  app.useGlobalInterceptors(
    new LoggingInterceptor(),
    // Applies @Exclude()/@Expose() on returned class instances.
    new ClassSerializerInterceptor(app.get(Reflector)),
  );

  app.useGlobalFilters(...createGlobalFilters());
}
