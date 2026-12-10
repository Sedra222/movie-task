import { JwtService } from '@nestjs/jwt';
import { FakePasswordHasher } from '../../../../test/helpers/fakes/fake-password-hasher.js';
import { FixedClock } from '../../../../test/helpers/fakes/fixed-clock.js';
import { InMemoryUserRepository } from '../../../../test/helpers/fakes/in-memory-user.repository.js';
import { Role } from '../domain/role.js';
import { UsernameTakenError } from '../domain/user.errors.js';
import type { AccessTokenPayload } from './access-token.js';
import { InvalidCredentialsError } from './identity.errors.js';
import { IdentityService, type RegisterInput } from './identity.service.js';

const SECRET = 'unit-test-secret-that-is-at-least-32-chars';
const NOW = new Date('2026-12-09T10:00:00.000Z');

describe('IdentityService', () => {
  let users: InMemoryUserRepository;
  let hasher: FakePasswordHasher;
  let jwt: JwtService;
  let service: IdentityService;

  const alice: RegisterInput = {
    username: 'Alice',
    password: 'correct-horse',
    age: 30,
  };

  beforeEach(() => {
    users = new InMemoryUserRepository();
    hasher = new FakePasswordHasher();
    jwt = new JwtService({ secret: SECRET, signOptions: { expiresIn: 3600 } });
    service = new IdentityService(users, hasher, new FixedClock(NOW), jwt);
  });

  describe('register', () => {
    it('saves a CUSTOMER with a hashed password and the clock time', async () => {
      const user = await service.register(alice);

      expect(user).toMatchObject({
        username: 'alice',
        passwordHash: 'hashed:correct-horse',
        age: 30,
        role: Role.CUSTOMER,
        createdAt: NOW,
      });
      expect(await users.findById(user.id)).toBe(user);
    });

    it('creates a CUSTOMER even if the input smuggles in a role', async () => {
      const input = { ...alice, role: Role.MANAGER } as RegisterInput;

      expect((await service.register(input)).role).toBe(Role.CUSTOMER);
    });

    it('rejects a taken username, ignoring case, with 409 USERNAME_TAKEN', async () => {
      await service.register(alice);

      await expect(
        service.register({ ...alice, username: 'ALICE' }),
      ).rejects.toThrow(UsernameTakenError);
      expect(users.users.size).toBe(1);
    });
  });

  describe('login', () => {
    beforeEach(async () => {
      await service.register(alice);
    });

    it('returns a bearer token carrying sub, username and role', async () => {
      const result = await service.login({
        username: 'ALICE',
        password: 'correct-horse',
      });

      expect(result).toMatchObject({ tokenType: 'Bearer', expiresIn: 3600 });
      const payload = jwt.verify<AccessTokenPayload>(result.accessToken);
      const [user] = users.users.values();
      expect(payload).toMatchObject({
        sub: user.id,
        username: 'alice',
        role: Role.CUSTOMER,
      });
    });

    it('rejects a wrong password with the generic error', async () => {
      const attempt = service.login({ username: 'alice', password: 'nope' });

      await expect(attempt).rejects.toThrow(InvalidCredentialsError);
      await expect(attempt).rejects.toMatchObject({
        code: 'INVALID_CREDENTIALS',
        message: 'Invalid credentials',
      });
    });

    it('rejects an unknown username with the same error, after a password check', async () => {
      const attempt = service.login({ username: 'bob', password: 'whatever' });

      await expect(attempt).rejects.toThrow(InvalidCredentialsError);
      await expect(attempt).rejects.toMatchObject({
        code: 'INVALID_CREDENTIALS',
        message: 'Invalid credentials',
      });
      // The hash check still ran (against no hash), so timing doesn't tell.
      expect(hasher.verifyCalls).toContainEqual({
        password: 'whatever',
        hash: undefined,
      });
    });
  });

  describe('authenticate', () => {
    it('returns the stored user for a valid token', async () => {
      const user = await service.register(alice);
      const { accessToken } = await service.login(alice);

      expect(await service.authenticate(accessToken)).toBe(user);
    });

    it('returns null for a malformed token or one signed with another secret', async () => {
      const forged = await new JwtService({
        secret: 'another-secret-that-is-at-least-32-chars',
      }).signAsync({ sub: 'x' });

      expect(await service.authenticate('not-a-jwt')).toBeNull();
      expect(await service.authenticate(forged)).toBeNull();
    });

    it('returns null when the user no longer exists', async () => {
      const user = await service.register(alice);
      const { accessToken } = await service.login(alice);
      users.users.delete(user.id);

      expect(await service.authenticate(accessToken)).toBeNull();
    });
  });

  describe('seedManager', () => {
    const manager = { username: 'boss', password: 'manager-pass', age: 40 };

    it('creates a MANAGER the first time', async () => {
      const { user, created } = await service.seedManager(manager);

      expect(created).toBe(true);
      expect(user.role).toBe(Role.MANAGER);
    });

    it('is idempotent: a second run changes nothing', async () => {
      const first = await service.seedManager(manager);
      const second = await service.seedManager(manager);

      expect(second).toEqual({ user: first.user, created: false });
      expect(users.users.size).toBe(1);
    });
  });
});
