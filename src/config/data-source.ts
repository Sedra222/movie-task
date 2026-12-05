// DataSource for the TypeORM CLI (migration:generate / run / revert).
// The npm scripts build the app first and point the CLI at
// dist/config/data-source.js, so this file always runs as plain JavaScript.
import 'reflect-metadata';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { DataSource } from 'typeorm';
import { envSchema } from './env.schema.js';
import { buildDataSourceOptions } from './typeorm.config.js';

// The CLI only needs the database path, so read just that variable and keep
// the same default and validation as the app.
if (existsSync('.env')) {
  process.loadEnvFile('.env');
}
const { DB_PATH } = envSchema.pick({ DB_PATH: true }).parse(process.env);

export default new DataSource({
  ...buildDataSourceOptions(DB_PATH),
  // ORM entities live in each module's infrastructure folder.
  entities: [
    join(
      import.meta.dirname,
      '..',
      'modules',
      '*',
      'infrastructure',
      '**',
      '*.orm-entity.js',
    ),
  ],
  migrationsRun: false,
});
