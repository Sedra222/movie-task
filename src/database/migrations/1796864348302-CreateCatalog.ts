import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * T08: the "movies" and "sessions" tables (PLAN §3). Generated from the ORM
 * entities with `npm run migration:generate`, then simplified: SQLite can't
 * add a foreign key to an existing table, so the generator created
 * "sessions" without it and rebuilt it; here the key is declared up front.
 *
 * - Soft delete on both tables (deleted_at), so watch history survives.
 * - sessions.movie_id -> movies.id ON DELETE RESTRICT: a movie row can never
 *   be hard-deleted while it has sessions. Deleting a movie in the app
 *   soft-deletes it and its sessions together (Movie.delete()).
 * - Indexes from PLAN §3: movies(name), movies(age_restriction),
 *   sessions(movie_id), sessions(date). The room double-booking index (O2)
 *   comes later, with that feature.
 */
export class CreateCatalog1796864348302 implements MigrationInterface {
  name = 'CreateCatalog1796864348302';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "movies" (` +
        `"id" varchar(36) PRIMARY KEY NOT NULL, ` +
        `"name" varchar(200) NOT NULL, ` +
        `"age_restriction" integer NOT NULL DEFAULT (0), ` +
        `"created_at" datetime NOT NULL, ` +
        `"updated_at" datetime NOT NULL, ` +
        `"deleted_at" datetime, ` +
        `CONSTRAINT "CHK_movies_age_restriction" CHECK ("age_restriction" BETWEEN 0 AND 21))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_movies_name" ON "movies" ("name")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_movies_age_restriction" ON "movies" ("age_restriction")`,
    );

    await queryRunner.query(
      `CREATE TABLE "sessions" (` +
        `"id" varchar(36) PRIMARY KEY NOT NULL, ` +
        `"movie_id" varchar(36) NOT NULL, ` +
        `"date" date NOT NULL, ` +
        `"time_slot" varchar CHECK( "time_slot" IN ('10:00-12:00','12:00-14:00','14:00-16:00','16:00-18:00','18:00-20:00','20:00-22:00','22:00-00:00') ) NOT NULL, ` +
        `"room_number" integer NOT NULL, ` +
        `"created_at" datetime NOT NULL, ` +
        `"updated_at" datetime NOT NULL, ` +
        `"deleted_at" datetime, ` +
        `CONSTRAINT "CHK_sessions_room_number" CHECK ("room_number" >= 1), ` +
        `CONSTRAINT "FK_sessions_movie_id" FOREIGN KEY ("movie_id") REFERENCES "movies" ("id") ON DELETE RESTRICT ON UPDATE NO ACTION)`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_sessions_movie_id" ON "sessions" ("movie_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_sessions_date" ON "sessions" ("date")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "IDX_sessions_date"`);
    await queryRunner.query(`DROP INDEX "IDX_sessions_movie_id"`);
    await queryRunner.query(`DROP TABLE "sessions"`);
    await queryRunner.query(`DROP INDEX "IDX_movies_age_restriction"`);
    await queryRunner.query(`DROP INDEX "IDX_movies_name"`);
    await queryRunner.query(`DROP TABLE "movies"`);
  }
}
