import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import type { DataSourceOptions } from 'typeorm';
import { migrations } from '../database/migrations/index.js';

const IN_MEMORY = ':memory:';

/**
 * TypeORM options shared by the Nest app (database.module.ts) and the
 * TypeORM CLI (data-source.ts), so both always see the same database setup.
 */
export function buildDataSourceOptions(dbPath: string): DataSourceOptions {
  if (dbPath !== IN_MEMORY) {
    // better-sqlite3 creates the file but not its folder.
    mkdirSync(dirname(dbPath), { recursive: true });
  }

  return {
    type: 'better-sqlite3',
    database: dbPath,
    // The schema only changes through migrations, never automatically.
    synchronize: false,
    migrations,
    // Single SQLite file, single instance: apply pending migrations at startup.
    // This also builds the schema of the in-memory database in tests.
    migrationsRun: true,
  };
}
