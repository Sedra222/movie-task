import type { Server } from 'node:http';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../../src/app.module.js';
import { configureApp } from '../../src/app.setup.js';
import { IdentityService } from '../../src/modules/identity/application/identity.service.js';
import { PASSWORD_HASHER } from '../../src/modules/identity/application/password-hasher.js';
import { ScryptPasswordHasher } from '../../src/modules/identity/infrastructure/scrypt-password-hasher.js';
import { CLOCK } from '../../src/shared/domain/clock.js';
import { FixedClock } from './fakes/fixed-clock.js';

export interface TestApp {
  app: NestExpressApplication;
  server: Server;
  clock: FixedClock;
  /** Signs in (or first creates) a manager and returns a bearer header value. */
  managerAuth(): Promise<string>;
  /** Registers a customer of this age and returns a bearer header value. */
  customerAuth(username?: string, age?: number): Promise<string>;
}

/**
 * The real app on a fresh in-memory database, with the production pipeline
 * (configureApp), a FixedClock and a cheap password hash.
 */
export async function createTestApp(now: Date): Promise<TestApp> {
  const clock = new FixedClock(now);
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(CLOCK)
    .useValue(clock)
    .overrideProvider(PASSWORD_HASHER)
    .useValue(new ScryptPasswordHasher({ logN: 10, r: 8, p: 1 }))
    .compile();
  moduleRef.useLogger(false);

  const app = moduleRef.createNestApplication<NestExpressApplication>();
  configureApp(app);
  await app.init();
  const server = app.getHttpServer();

  async function login(username: string, password: string): Promise<string> {
    const res = await request(server)
      .post('/auth/login')
      .send({ username, password })
      .expect(200);
    return `Bearer ${(res.body as { accessToken: string }).accessToken}`;
  }

  return {
    app,
    server,
    clock,
    async managerAuth() {
      await app
        .get(IdentityService)
        .seedManager({ username: 'boss', password: 'manager-pass', age: 40 });
      return login('boss', 'manager-pass');
    },
    async customerAuth(username = 'alice', age = 25) {
      await request(server)
        .post('/auth/register')
        .send({ username, password: 'customer-pass', age })
        .expect(201);
      return login(username, 'customer-pass');
    },
  };
}
