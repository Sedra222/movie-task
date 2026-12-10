import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { QueryFailedError, Repository } from 'typeorm';
import { isUniqueViolation } from '../../../shared/infrastructure/filters/query-failed.filter.js';
import { normalizeUsername, User } from '../domain/user.js';
import { UsernameTakenError } from '../domain/user.errors.js';
import type { UserRepository } from '../domain/user.repository.js';
import { UserMapper } from './user.mapper.js';
import { UserOrmEntity } from './user.orm-entity.js';

/** UserRepository backed by TypeORM. Bound to USER_REPOSITORY in IdentityModule. */
@Injectable()
export class TypeOrmUserRepository implements UserRepository {
  constructor(
    @InjectRepository(UserOrmEntity)
    private readonly rows: Repository<UserOrmEntity>,
  ) {}

  async findById(id: string): Promise<User | null> {
    const row = await this.rows.findOneBy({ id });
    return row ? UserMapper.toDomain(row) : null;
  }

  async findByUsername(username: string): Promise<User | null> {
    const row = await this.rows.findOneBy({
      username: normalizeUsername(username),
    });
    return row ? UserMapper.toDomain(row) : null;
  }

  existsByUsername(username: string): Promise<boolean> {
    return this.rows.existsBy({ username: normalizeUsername(username) });
  }

  async save(user: User): Promise<void> {
    try {
      await this.rows.save(UserMapper.toOrm(user));
    } catch (error: unknown) {
      // Two registrations racing past existsByUsername: the unique index
      // stops the second one. Report it like the normal duplicate check.
      if (
        error instanceof QueryFailedError &&
        isUniqueViolation(error as QueryFailedError<Error>)
      ) {
        throw new UsernameTakenError();
      }
      throw error;
    }
  }
}
