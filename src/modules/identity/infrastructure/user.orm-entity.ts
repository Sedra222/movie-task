import { Check, Column, Entity, Index, PrimaryColumn } from 'typeorm';
import { Role } from '../domain/role.js';

/**
 * TypeORM row for the "users" table (PLAN §3). Persistence only: business
 * rules live in the domain User, and UserMapper converts between the two.
 *
 * The schema is created by the CreateUsers migration, never by synchronize;
 * keep the two in step (`npm run migration:generate` must find no changes).
 */
@Entity('users')
@Check('CHK_users_age', '"age" BETWEEN 1 AND 120')
export class UserOrmEntity {
  // The domain generates the UUID, so this is not a generated column.
  @PrimaryColumn({ type: 'varchar', length: 36 })
  id: string;

  // Always stored lowercase (see normalizeUsername), so a plain unique index
  // is enough to make usernames case-insensitively unique.
  @Index('UQ_users_username', { unique: true })
  @Column({ type: 'varchar', length: 30 })
  username: string;

  @Column({ name: 'password_hash', type: 'varchar', length: 100 })
  passwordHash: string;

  @Column({ type: 'integer' })
  age: number;

  @Column({ type: 'simple-enum', enum: Role, default: Role.CUSTOMER })
  role: Role;

  // Set by the domain from the Clock, not by the database, so no
  // @CreateDateColumn / @UpdateDateColumn.
  @Column({ name: 'created_at', type: 'datetime' })
  createdAt: Date;

  @Column({ name: 'updated_at', type: 'datetime' })
  updatedAt: Date;
}
