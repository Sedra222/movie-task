import { randomUUID } from 'node:crypto';
import { isRole, Role } from './role.js';
import {
  InvalidAgeError,
  InvalidPasswordHashError,
  InvalidRoleError,
  InvalidUserIdError,
  InvalidUsernameError,
  InvalidUserTimestampError,
} from './user.errors.js';

// PLAN §3 (users table) and §5 (RegisterDto).
export const USERNAME_MIN_LENGTH = 3;
export const USERNAME_MAX_LENGTH = 30;
export const MIN_AGE = 1;
export const MAX_AGE = 120;

const USERNAME_PATTERN = /^[a-z0-9_]+$/;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Usernames are case-insensitive: "Alice" and "alice" are the same account.
 * They are stored lowercase, and every lookup goes through this function.
 */
export function normalizeUsername(username: string): string {
  return username.trim().toLowerCase();
}

export interface UserProps {
  id: string;
  username: string;
  passwordHash: string;
  age: number;
  role: Role;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateUserInput {
  username: string;
  /** Already hashed (bcrypt). The domain never sees the plain password. */
  passwordHash: string;
  age: number;
  /** Defaults to CUSTOMER: public registration never creates a manager (PLAN A1). */
  role?: Role;
  /** "Now", taken from the Clock by the caller. */
  now: Date;
  /** Optional, for tests and seeds; a new UUID otherwise. */
  id?: string;
}

/**
 * User aggregate (Identity context). Plain TypeScript: no Nest or TypeORM.
 *
 * Every instance is valid: both factories run the same checks, so a User
 * with a bad age or username can't exist in memory, whether it was just
 * registered or loaded from the database.
 */
export class User {
  readonly id: string;
  readonly username: string;
  readonly passwordHash: string;
  readonly age: number;
  readonly role: Role;
  readonly createdAt: Date;
  readonly updatedAt: Date;

  private constructor(props: UserProps) {
    this.id = props.id;
    this.username = props.username;
    this.passwordHash = props.passwordHash;
    this.age = props.age;
    this.role = props.role;
    this.createdAt = props.createdAt;
    this.updatedAt = props.updatedAt;
  }

  /** A brand-new user (registration or seed). */
  static create(input: CreateUserInput): User {
    return User.restore({
      id: input.id ?? randomUUID(),
      username: input.username,
      passwordHash: input.passwordHash,
      age: input.age,
      role: input.role ?? Role.CUSTOMER,
      createdAt: input.now,
      updatedAt: input.now,
    });
  }

  /** Rebuilds a stored user (used by the mapper). Same invariants as create(). */
  static restore(props: UserProps): User {
    if (!UUID_PATTERN.test(props.id)) throw new InvalidUserIdError();

    const username = normalizeUsername(props.username);
    if (
      username.length < USERNAME_MIN_LENGTH ||
      username.length > USERNAME_MAX_LENGTH ||
      !USERNAME_PATTERN.test(username)
    ) {
      throw new InvalidUsernameError();
    }

    if (props.passwordHash.trim().length === 0) {
      throw new InvalidPasswordHashError();
    }

    if (
      !Number.isInteger(props.age) ||
      props.age < MIN_AGE ||
      props.age > MAX_AGE
    ) {
      throw new InvalidAgeError();
    }

    if (!isRole(props.role)) throw new InvalidRoleError();

    if (!isValidDate(props.createdAt) || !isValidDate(props.updatedAt)) {
      throw new InvalidUserTimestampError();
    }

    return new User({ ...props, username });
  }
}

function isValidDate(value: unknown): value is Date {
  return value instanceof Date && !Number.isNaN(value.getTime());
}
