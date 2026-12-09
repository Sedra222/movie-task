import { User } from '../domain/user.js';
import { UserOrmEntity } from './user.orm-entity.js';

/** Converts between the domain User and its TypeORM row. */
export const UserMapper = {
  /** Runs the domain invariants, so a corrupt row fails loudly here. */
  toDomain(row: UserOrmEntity): User {
    return User.restore({
      id: row.id,
      username: row.username,
      passwordHash: row.passwordHash,
      age: row.age,
      role: row.role,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    });
  },

  toOrm(user: User): UserOrmEntity {
    const row = new UserOrmEntity();
    row.id = user.id;
    row.username = user.username;
    row.passwordHash = user.passwordHash;
    row.age = user.age;
    row.role = user.role;
    row.createdAt = user.createdAt;
    row.updatedAt = user.updatedAt;
    return row;
  },
};
