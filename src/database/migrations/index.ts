import type { MigrationInterface } from 'typeorm';

// Every migration class, in the order they were created.
// After `npm run migration:generate`, import the new class here and add it to
// the end of this list: the app, the tests and the TypeORM CLI all read it.
export const migrations: (new () => MigrationInterface)[] = [];
