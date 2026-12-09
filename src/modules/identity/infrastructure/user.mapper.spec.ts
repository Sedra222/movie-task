import { Role } from '../domain/role.js';
import { User } from '../domain/user.js';
import { InvalidAgeError } from '../domain/user.errors.js';
import { UserMapper } from './user.mapper.js';
import { UserOrmEntity } from './user.orm-entity.js';

const CREATED = new Date('2026-12-09T10:00:00.000Z');
const UPDATED = new Date('2026-12-10T10:00:00.000Z');

function row(overrides: Partial<UserOrmEntity> = {}): UserOrmEntity {
  return Object.assign(new UserOrmEntity(), {
    id: '0b6f8a4e-3c1d-4f2a-9e7b-5d4c3b2a1f00',
    username: 'alice',
    passwordHash: '$2b$12$hash',
    age: 30,
    role: Role.MANAGER,
    createdAt: CREATED,
    updatedAt: UPDATED,
    ...overrides,
  });
}

describe('UserMapper', () => {
  it('maps a row to a domain User', () => {
    const user = UserMapper.toDomain(row());

    expect(user).toBeInstanceOf(User);
    expect(user).toMatchObject({
      id: '0b6f8a4e-3c1d-4f2a-9e7b-5d4c3b2a1f00',
      username: 'alice',
      passwordHash: '$2b$12$hash',
      age: 30,
      role: Role.MANAGER,
      createdAt: CREATED,
      updatedAt: UPDATED,
    });
  });

  it('maps a domain User to a row', () => {
    const user = User.create({
      username: 'Bob',
      passwordHash: '$2b$12$other',
      age: 18,
      now: CREATED,
    });

    const result = UserMapper.toOrm(user);

    expect(result).toBeInstanceOf(UserOrmEntity);
    expect({ ...result }).toEqual({
      id: user.id,
      username: 'bob',
      passwordHash: '$2b$12$other',
      age: 18,
      role: Role.CUSTOMER,
      createdAt: CREATED,
      updatedAt: CREATED,
    });
  });

  it('round-trips without losing data', () => {
    const original = row();

    expect({ ...UserMapper.toOrm(UserMapper.toDomain(original)) }).toEqual({
      ...original,
    });
  });

  it('refuses a row that breaks a domain invariant', () => {
    expect(() => UserMapper.toDomain(row({ age: 0 }))).toThrow(InvalidAgeError);
  });
});
