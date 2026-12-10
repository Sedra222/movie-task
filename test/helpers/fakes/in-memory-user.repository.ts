import {
  normalizeUsername,
  type User,
} from '../../../src/modules/identity/domain/user.js';
import { UsernameTakenError } from '../../../src/modules/identity/domain/user.errors.js';
import type { UserRepository } from '../../../src/modules/identity/domain/user.repository.js';

/** UserRepository kept in a Map, for unit tests of the application layer. */
export class InMemoryUserRepository implements UserRepository {
  readonly users = new Map<string, User>();

  findById(id: string): Promise<User | null> {
    return Promise.resolve(this.users.get(id) ?? null);
  }

  findByUsername(username: string): Promise<User | null> {
    const wanted = normalizeUsername(username);
    const found = [...this.users.values()].find((u) => u.username === wanted);
    return Promise.resolve(found ?? null);
  }

  async existsByUsername(username: string): Promise<boolean> {
    return (await this.findByUsername(username)) !== null;
  }

  async save(user: User): Promise<void> {
    const other = await this.findByUsername(user.username);
    if (other && other.id !== user.id) throw new UsernameTakenError();
    this.users.set(user.id, user);
  }
}
