import type { MigrationInterface } from 'typeorm';
import { CreateUsers1796859324674 } from './1796859324674-CreateUsers.js';
import { CreateCatalog1796864348302 } from './1796864348302-CreateCatalog.js';

// Every migration class, in the order they were created.
// After `npm run migration:generate`, import the new class here and add it to
// the end of this list: the app, the tests and the TypeORM CLI all read it.
export const migrations: (new () => MigrationInterface)[] = [
  CreateUsers1796859324674,
  CreateCatalog1796864348302,
];
