import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import type { Env } from '../../../config/env.schema.js';

/**
 * Global rate limit (PLAN §7: 100 requests per minute by default), counted per
 * client IP. Limits come from THROTTLE_TTL_MS and THROTTLE_LIMIT.
 * Routes can tighten it with @Throttle() (e.g. /auth/* in P2) or opt out
 * with @SkipThrottle(). Over the limit: 429 with a Retry-After header.
 */
@Module({
  imports: [
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => ({
        throttlers: [
          {
            ttl: config.get('THROTTLE_TTL_MS', { infer: true }),
            limit: config.get('THROTTLE_LIMIT', { infer: true }),
          },
        ],
      }),
    }),
  ],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class RateLimitModule {}
