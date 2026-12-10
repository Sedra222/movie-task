// Creates the first MANAGER account (PLAN A1): public registration only ever
// creates customers. Reads SEED_MANAGER_USERNAME, SEED_MANAGER_PASSWORD and
// SEED_MANAGER_AGE from the environment or .env.
//
// Run with `npm run seed`. Safe to run again: an existing username is left
// unchanged, so there is never a duplicate.
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../../app.module.js';
import type { Env } from '../../config/env.schema.js';
import { IdentityService } from '../../modules/identity/application/identity.service.js';

async function seedManager(): Promise<void> {
  // Booting the app context also applies pending migrations (migrationsRun).
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn'],
  });
  try {
    const config = app.get<ConfigService<Env, true>>(ConfigService);
    const username = config.get('SEED_MANAGER_USERNAME', { infer: true });
    const password = config.get('SEED_MANAGER_PASSWORD', { infer: true });
    const age = config.get('SEED_MANAGER_AGE', { infer: true });
    if (!username || !password || age === undefined) {
      throw new Error(
        'Set SEED_MANAGER_USERNAME, SEED_MANAGER_PASSWORD and SEED_MANAGER_AGE (see .env.example).',
      );
    }

    const { user, created } = await app
      .get(IdentityService)
      .seedManager({ username, password, age });

    if (created) {
      console.log(`Created manager "${user.username}" (${user.id}).`);
    } else {
      console.log(
        `User "${user.username}" already exists with role ${user.role}; nothing changed.`,
      );
    }
  } finally {
    await app.close();
  }
}

try {
  await seedManager();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
