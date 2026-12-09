import type { User } from './user.js';

/**
 * Port for storing users. The domain and application layers depend on this
 * interface; infrastructure provides the TypeORM implementation.
 *
 * Usernames passed in are normalised (trimmed, lowercased) by the
 * implementation, so "Alice" finds "alice".
 */
export interface UserRepository {
  findById(id: string): Promise<User | null>;
  findByUsername(username: string): Promise<User | null>;
  existsByUsername(username: string): Promise<boolean>;
  /** Inserts a new user or updates an existing one with the same id. */
  save(user: User): Promise<void>;
}

/** Injection token: `@Inject(USER_REPOSITORY) private readonly users: UserRepository`. */
export const USER_REPOSITORY = Symbol('USER_REPOSITORY');
