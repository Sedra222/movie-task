import type { Server } from 'node:http';
import { Controller, Get } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { IdentityService } from '../src/modules/identity/application/identity.service.js';
import { PASSWORD_HASHER } from '../src/modules/identity/application/password-hasher.js';
import { Role } from '../src/modules/identity/domain/role.js';
import { ScryptPasswordHasher } from '../src/modules/identity/infrastructure/scrypt-password-hasher.js';
import { Roles } from '../src/modules/identity/presentation/decorators/roles.decorator.js';

/** A manager-only route that exists only in this test. */
@Controller('test')
class ManagerOnlyController {
  @Get('managers-only')
  @Roles(Role.MANAGER)
  managersOnly() {
    return { ok: true };
  }
}

const CUSTOMER = { username: 'Alice_1', password: 'correct-horse', age: 25 };

describe('Authentication (e2e)', () => {
  let app: NestExpressApplication;
  let server: Server;

  // A fresh app per test: a new in-memory database and a new /auth/* rate
  // limit (5 a minute), so tests don't depend on each other.
  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
      controllers: [ManagerOnlyController],
    })
      .overrideProvider(PASSWORD_HASHER)
      .useValue(new ScryptPasswordHasher({ logN: 10, r: 8, p: 1 }))
      .compile();
    moduleRef.useLogger(false);

    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
    server = app.getHttpServer();
  });

  afterEach(async () => {
    await app.close();
  });

  async function tokenFor(username: string, password: string) {
    const res = await request(server)
      .post('/auth/login')
      .send({ username, password });
    expect(res.status).toBe(200);
    return (res.body as { accessToken: string }).accessToken;
  }

  it('registers a CUSTOMER without exposing the password, and refuses a duplicate', async () => {
    const res = await request(server).post('/auth/register').send(CUSTOMER);

    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      id: expect.any(String) as string,
      username: 'alice_1',
      age: 25,
      role: 'CUSTOMER',
      createdAt: expect.any(String) as string,
    });
    expect(res.text).not.toContain('correct-horse');
    expect(res.text).not.toMatch(/password/i);

    const duplicate = await request(server)
      .post('/auth/register')
      .send({ ...CUSTOMER, username: 'ALICE_1' });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body).toMatchObject({ code: 'USERNAME_TAKEN' });
  });

  it('never lets registration choose a role', async () => {
    const res = await request(server)
      .post('/auth/register')
      .send({ ...CUSTOMER, role: 'MANAGER' });

    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({
      code: 'VALIDATION_FAILED',
      message: ['property role should not exist'],
    });
    // Nothing was created: the same username is still free.
    const retry = await request(server).post('/auth/register').send(CUSTOMER);
    expect(retry.status).toBe(201);
    expect(retry.body).toMatchObject({ role: 'CUSTOMER' });
  });

  it('logs in, and gives the same 401 for a wrong password and an unknown user', async () => {
    await request(server).post('/auth/register').send(CUSTOMER).expect(201);

    const ok = await request(server)
      .post('/auth/login')
      .send({ username: 'alice_1', password: 'correct-horse' });
    expect(ok.status).toBe(200);
    expect(ok.body).toEqual({
      accessToken: expect.any(String) as string,
      tokenType: 'Bearer',
      expiresIn: 3600,
    });

    const wrongPassword = await request(server)
      .post('/auth/login')
      .send({ username: 'alice_1', password: 'wrong-horse' });
    const unknownUser = await request(server)
      .post('/auth/login')
      .send({ username: 'nobody', password: 'correct-horse' });

    for (const res of [wrongPassword, unknownUser]) {
      expect(res.status).toBe(401);
      expect(res.body).toMatchObject({
        code: 'INVALID_CREDENTIALS',
        message: 'Invalid credentials',
      });
    }
  });

  it('GET /users/me needs a valid token and returns the caller', async () => {
    await request(server).post('/auth/register').send(CUSTOMER).expect(201);
    const token = await tokenFor('alice_1', 'correct-horse');

    const noToken = await request(server).get('/users/me');
    expect(noToken.status).toBe(401);
    expect(noToken.body).toMatchObject({ code: 'UNAUTHORIZED' });

    const badToken = await request(server)
      .get('/users/me')
      .set('authorization', 'Bearer not.a.jwt');
    expect(badToken.status).toBe(401);

    const me = await request(server)
      .get('/users/me')
      .set('authorization', `Bearer ${token}`);
    expect(me.status).toBe(200);
    expect(me.body).toMatchObject({
      username: 'alice_1',
      age: 25,
      role: 'CUSTOMER',
    });
    expect(me.body).not.toHaveProperty('passwordHash');
  });

  it('@Roles(MANAGER): 401 without a token, 403 for a customer, 200 for a manager', async () => {
    await request(server).post('/auth/register').send(CUSTOMER).expect(201);
    await app
      .get(IdentityService)
      .seedManager({ username: 'boss', password: 'manager-pass', age: 40 });
    const customerToken = await tokenFor('alice_1', 'correct-horse');
    const managerToken = await tokenFor('boss', 'manager-pass');

    await request(server).get('/test/managers-only').expect(401);

    const asCustomer = await request(server)
      .get('/test/managers-only')
      .set('authorization', `Bearer ${customerToken}`);
    expect(asCustomer.status).toBe(403);
    expect(asCustomer.body).toMatchObject({ code: 'FORBIDDEN' });

    await request(server)
      .get('/test/managers-only')
      .set('authorization', `Bearer ${managerToken}`)
      .expect(200, { ok: true });
  });

  it('limits /auth/* to 5 requests a minute', async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) {
      const res = await request(server)
        .post('/auth/login')
        .send({ username: 'nobody', password: 'whatever' });
      statuses.push(res.status);
    }

    expect(statuses).toEqual([401, 401, 401, 401, 401, 429]);
  });
});
