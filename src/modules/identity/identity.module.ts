import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { durationToSeconds } from '../../config/duration.js';
import type { Env } from '../../config/env.schema.js';
import { ClockModule } from '../../shared/infrastructure/clock/clock.module.js';
import { IdentityService } from './application/identity.service.js';
import { PASSWORD_HASHER } from './application/password-hasher.js';
import { USER_REPOSITORY } from './domain/user.repository.js';
import { ScryptPasswordHasher } from './infrastructure/scrypt-password-hasher.js';
import { TypeOrmUserRepository } from './infrastructure/typeorm-user.repository.js';
import { UserOrmEntity } from './infrastructure/user.orm-entity.js';
import { AuthController } from './presentation/auth.controller.js';
import { JwtAuthGuard } from './presentation/guards/jwt-auth.guard.js';
import { RolesGuard } from './presentation/guards/roles.guard.js';
import { UsersController } from './presentation/users.controller.js';

/**
 * Identity bounded context: users, registration, login and JWTs.
 *
 * Also registers the two global guards, in this order: JwtAuthGuard (who are
 * you?) then RolesGuard (may you?). AppModule imports this module before
 * RateLimitModule, so the throttler guard runs after them.
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([UserOrmEntity]),
    ClockModule,
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => ({
        secret: config.get('JWT_SECRET', { infer: true }),
        signOptions: {
          algorithm: 'HS256',
          expiresIn: durationToSeconds(
            config.get('JWT_EXPIRES_IN', { infer: true }),
          ),
        },
        verifyOptions: { algorithms: ['HS256'] },
      }),
    }),
  ],
  controllers: [AuthController, UsersController],
  providers: [
    IdentityService,
    { provide: USER_REPOSITORY, useClass: TypeOrmUserRepository },
    // A factory, so Nest doesn't try to inject the optional cost argument.
    { provide: PASSWORD_HASHER, useFactory: () => new ScryptPasswordHasher() },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
  exports: [IdentityService],
})
export class IdentityModule {}
