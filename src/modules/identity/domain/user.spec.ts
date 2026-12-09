import { BusinessRuleError } from '../../../shared/domain/domain-error.js';
import { Role } from './role.js';
import { normalizeUsername, User, type UserProps } from './user.js';
import {
  InvalidAgeError,
  InvalidPasswordHashError,
  InvalidRoleError,
  InvalidUserIdError,
  InvalidUsernameError,
  InvalidUserTimestampError,
} from './user.errors.js';

const NOW = new Date('2026-12-09T10:00:00.000Z');
const ID = '0b6f8a4e-3c1d-4f2a-9e7b-5d4c3b2a1f00';

function validInput() {
  return { username: 'alice', passwordHash: '$2b$12$hash', age: 30, now: NOW };
}

function validProps(): UserProps {
  return {
    id: ID,
    username: 'alice',
    passwordHash: '$2b$12$hash',
    age: 30,
    role: Role.MANAGER,
    createdAt: NOW,
    updatedAt: NOW,
  };
}

describe('User.create', () => {
  it('builds a customer with a new UUID and both timestamps set to now', () => {
    const user = User.create(validInput());

    expect(user.id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[0-9a-f]{4}-[0-9a-f]{12}$/,
    );
    expect(user).toMatchObject({
      username: 'alice',
      passwordHash: '$2b$12$hash',
      age: 30,
      role: Role.CUSTOMER,
      createdAt: NOW,
      updatedAt: NOW,
    });
  });

  it('gives each user a different id', () => {
    expect(User.create(validInput()).id).not.toBe(User.create(validInput()).id);
  });

  it('keeps a given id and role', () => {
    const user = User.create({ ...validInput(), id: ID, role: Role.MANAGER });

    expect(user.id).toBe(ID);
    expect(user.role).toBe(Role.MANAGER);
  });

  it('stores the username trimmed and lowercase', () => {
    expect(
      User.create({ ...validInput(), username: '  Alice_99 ' }).username,
    ).toBe('alice_99');
  });

  it.each([1, 120])('accepts the boundary age %i', (age) => {
    expect(User.create({ ...validInput(), age }).age).toBe(age);
  });

  it.each([0, -5, 121, 30.5, Number.NaN, Number.POSITIVE_INFINITY])(
    'rejects age %s with a 422 INVALID_AGE error',
    (age) => {
      const create = () => User.create({ ...validInput(), age });

      expect(create).toThrow(InvalidAgeError);
      expect(create).toThrow(BusinessRuleError);
      expect(create).toThrow(
        expect.objectContaining({ code: 'INVALID_AGE' }) as Error,
      );
    },
  );

  it.each(['abc', 'a'.repeat(30)])('accepts the username %j', (username) => {
    expect(User.create({ ...validInput(), username }).username).toBe(username);
  });

  it.each([
    'ab',
    '  ab  ',
    'a'.repeat(31),
    'with space',
    'dash-name',
    'émile',
    '',
  ])('rejects the username %j', (username) => {
    expect(() => User.create({ ...validInput(), username })).toThrow(
      InvalidUsernameError,
    );
  });

  it.each(['', '   '])('rejects the empty password hash %j', (passwordHash) => {
    expect(() => User.create({ ...validInput(), passwordHash })).toThrow(
      InvalidPasswordHashError,
    );
  });

  it('rejects an id that is not a UUID', () => {
    expect(() => User.create({ ...validInput(), id: 'not-a-uuid' })).toThrow(
      InvalidUserIdError,
    );
  });

  it('rejects an invalid date', () => {
    expect(() =>
      User.create({ ...validInput(), now: new Date('nonsense') }),
    ).toThrow(InvalidUserTimestampError);
  });
});

describe('User.restore', () => {
  it('rebuilds a user with every stored value', () => {
    const updatedAt = new Date('2026-12-10T08:00:00.000Z');

    const user = User.restore({ ...validProps(), updatedAt });

    expect(user).toMatchObject({ ...validProps(), updatedAt });
  });

  it('applies the same invariants as create', () => {
    expect(() => User.restore({ ...validProps(), age: 0 })).toThrow(
      InvalidAgeError,
    );
    expect(() =>
      User.restore({ ...validProps(), role: 'ADMIN' as Role }),
    ).toThrow(InvalidRoleError);
    expect(() =>
      User.restore({ ...validProps(), createdAt: new Date(Number.NaN) }),
    ).toThrow(InvalidUserTimestampError);
  });
});

describe('normalizeUsername', () => {
  it('trims and lowercases', () => {
    expect(normalizeUsername('  BoB ')).toBe('bob');
  });
});
