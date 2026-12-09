import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * T05: the "users" table (PLAN §3). Generated from UserOrmEntity with
 * `npm run migration:generate`, then formatted.
 * - username: unique index; the domain stores it lowercase.
 * - age: CHECK 1-120, the same range the domain User enforces.
 * - role: TypeORM "simple-enum", a text column with a CHECK on the values.
 */
export class CreateUsers1796859324674 implements MigrationInterface {
  name = 'CreateUsers1796859324674';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "users" (` +
        `"id" varchar(36) PRIMARY KEY NOT NULL, ` +
        `"username" varchar(30) NOT NULL, ` +
        `"password_hash" varchar(100) NOT NULL, ` +
        `"age" integer NOT NULL, ` +
        `"role" varchar CHECK( "role" IN ('MANAGER','CUSTOMER') ) NOT NULL DEFAULT ('CUSTOMER'), ` +
        `"created_at" datetime NOT NULL, ` +
        `"updated_at" datetime NOT NULL, ` +
        `CONSTRAINT "CHK_users_age" CHECK ("age" BETWEEN 1 AND 120))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_users_username" ON "users" ("username")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "UQ_users_username"`);
    await queryRunner.query(`DROP TABLE "users"`);
  }
}
