import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { DatabaseModule } from './config/database.module.js';
import { envSchema } from './config/env.schema.js';
import { CatalogModule } from './modules/catalog/catalog.module.js';
import { IdentityModule } from './modules/identity/identity.module.js';
import { TicketingModule } from './modules/ticketing/ticketing.module.js';
import { ClockModule } from './shared/infrastructure/clock/clock.module.js';
import { RequestIdMiddleware } from './shared/infrastructure/middleware/request-id.middleware.js';
import { RateLimitModule } from './shared/infrastructure/throttling/rate-limit.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      // Validates process.env (and .env) at startup; invalid config stops the app.
      validationSchema: envSchema,
    }),
    DatabaseModule,
    ClockModule,
    IdentityModule,
    CatalogModule,
    TicketingModule,
    // Keep after IdentityModule: global guards run in registration order, so
    // the JWT and roles guards run before the throttler counts the request.
    RateLimitModule,
  ],
  controllers: [],
  providers: [],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    // Every route, so every response carries an x-request-id header.
    consumer.apply(RequestIdMiddleware).forRoutes('*path');
  }
}
