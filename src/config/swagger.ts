import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

export const SWAGGER_PATH = 'api/docs';

/** Serves Swagger UI at /api/docs and the OpenAPI JSON at /api/docs-json. */
export function setupSwagger(app: INestApplication): void {
  const config = new DocumentBuilder()
    .setTitle('Movie Management API')
    .setDescription(
      [
        'Movies, sessions, tickets and watch history for a cinema.',
        '',
        '**Sign in:** call POST /auth/login, click "Authorize" and paste the ' +
          '`accessToken`. Every route except /auth/* needs it.',
        '',
        '**Roles:** MANAGER manages movies and sessions. CUSTOMER buys ' +
          'tickets and watches movies. Anyone signed in can browse.',
        '',
        '**Lists** take `page` (from 1) and `limit` (1-100, default 20) and ' +
          'return `{ items, meta: { page, limit, total } }`.',
        '',
        '**Errors** share one body: `{ statusCode, error, code, message, ' +
          'path, timestamp, requestId }`. `code` is stable, so match on it.',
      ].join('\n'),
    )
    .setVersion('1.0.0')
    .addTag('auth', 'Register and log in (public, 5 requests a minute)')
    .addTag('users', 'The signed-in user')
    .addTag('movies', 'Browse movies; managers create, edit and delete them')
    .addTag('sessions', 'Screenings of a movie; managers manage them')
    .addTag('me', 'Customer tickets and watch history')
    .addBearerAuth()
    .build();

  SwaggerModule.setup(SWAGGER_PATH, app, () =>
    SwaggerModule.createDocument(app, config),
  );
}
