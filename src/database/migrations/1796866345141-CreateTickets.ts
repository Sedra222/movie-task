import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Phase P4: the "tickets" table (PLAN §3). Generated from TicketOrmEntity
 * with `npm run migration:generate`, then simplified like CreateCatalog:
 * the foreign keys are declared in CREATE TABLE instead of rebuilding it.
 *
 * - user_id -> users.id and session_id -> sessions.id, ON DELETE RESTRICT.
 * - UQ_tickets_user_session: one ticket per customer per session (A5); it
 *   also turns two racing purchases into a single row.
 * - IDX_tickets_user_watched (user_id, watched_at): watch history (PLAN §3).
 * - IDX_tickets_session_id: Catalog's "unused tickets for these sessions?"
 *   checks before a delete or edit (the unique index starts with user_id,
 *   so it can't serve them).
 * - No status column: valid/used/expired is derived (see Ticket.status()).
 */
export class CreateTickets1796866345141 implements MigrationInterface {
  name = 'CreateTickets1796866345141';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "tickets" (` +
        `"id" varchar(36) PRIMARY KEY NOT NULL, ` +
        `"user_id" varchar(36) NOT NULL, ` +
        `"session_id" varchar(36) NOT NULL, ` +
        `"purchased_at" datetime NOT NULL, ` +
        `"watched_at" datetime, ` +
        `CONSTRAINT "FK_tickets_user_id" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE RESTRICT ON UPDATE NO ACTION, ` +
        `CONSTRAINT "FK_tickets_session_id" FOREIGN KEY ("session_id") REFERENCES "sessions" ("id") ON DELETE RESTRICT ON UPDATE NO ACTION)`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_tickets_session_id" ON "tickets" ("session_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_tickets_user_watched" ON "tickets" ("user_id", "watched_at")`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_tickets_user_session" ON "tickets" ("user_id", "session_id")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "UQ_tickets_user_session"`);
    await queryRunner.query(`DROP INDEX "IDX_tickets_user_watched"`);
    await queryRunner.query(`DROP INDEX "IDX_tickets_session_id"`);
    await queryRunner.query(`DROP TABLE "tickets"`);
  }
}
