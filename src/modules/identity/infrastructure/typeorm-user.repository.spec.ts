import type { TestingModule } from '@nestjs/testing';
import { Test } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { AppModule } from '../../../app.module.js';
import { Role } from '../domain/role.js';
import { User } from '../domain/user.js';
import { UsernameTakenError } from '../domain/user.errors.js';
import {
  USER_REPOSITORY,
  type UserRepository,
} from '../domain/user.repository.js';
import { TypeOrmUserRepository } from './typeorm-user.repository.js';

// Runs against the in-memory SQLite database built by the real migrations,
// so it also checks that the migration and UserOrmEntity agree.
describe('TypeOrmUserRepository', () => {
  const NOW = new Date('2026-12-09T10:00:00.000Z');
  let moduleRef: TestingModule;
  let users: UserRepository;

  beforeEach(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    users = moduleRef.get<UserRepository>(USER_REPOSITORY);
  });

  afterEach(async () => {
    await moduleRef.close();
  });

  function newUser(username = 'alice'): User {
    return User.create({
      username,
      passwordHash: '$2b$12$hash',
      age: 30,
      role: Role.MANAGER,
      now: NOW,
    });
  }

  it('is bound to the USER_REPOSITORY token', () => {
    expect(users).toBeInstanceOf(TypeOrmUserRepository);
  });

  it('saves a user and finds it by id and by username, ignoring case', async () => {
    const user = newUser();
    await users.save(user);

    expect(await users.findById(user.id)).toEqual(user);
    expect(await users.findByUsername('  ALICE ')).toEqual(user);
    expect(await users.existsByUsername('Alice')).toBe(true);
  });

  it('returns null / false for unknown users', async () => {
    expect(
      await users.findById('0b6f8a4e-3c1d-4f2a-9e7b-5d4c3b2a1f00'),
    ).toBeNull();
    expect(await users.findByUsername('nobody')).toBeNull();
    expect(await users.existsByUsername('nobody')).toBe(false);
  });

  it('turns a unique-index violation into USERNAME_TAKEN', async () => {
    await users.save(newUser('alice'));

    await expect(users.save(newUser('ALICE'))).rejects.toThrow(
      UsernameTakenError,
    );
  });

  it('enforces the age CHECK constraint in the database too', async () => {
    const dataSource = moduleRef.get(DataSource);

    await expect(
      dataSource.query(
        `INSERT INTO "users" ("id","username","password_hash","age","created_at","updated_at")
         VALUES ('0b6f8a4e-3c1d-4f2a-9e7b-5d4c3b2a1f00','bob','x',0,'2026-12-09','2026-12-09')`,
      ),
    ).rejects.toMatchObject({
      driverError: { code: 'SQLITE_CONSTRAINT_CHECK' },
    });
  });
});
