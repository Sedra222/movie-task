# Decisions log

Record deviations from `docs/PLAN.md` and other non-obvious choices here.

## T01 – Project foundation

| Decision | Rationale |
|---|---|
| **Vitest instead of Jest** for unit and e2e tests | The NestJS 12 CLI scaffold ships with Vitest (ESM-first). Keeping Vitest avoids fighting the scaffold and matches Nest's current defaults. Wherever the plan mentions Jest / `jest-e2e.json`, use Vitest / `vitest.config.ts` + `vitest.config.e2e.ts` instead. Mocks use `vi.fn()`, not `jest.fn()`. |
| **`unplugin-swc` + `.swcrc` for tests** | Vite/esbuild does not emit TypeScript decorator metadata. NestJS dependency injection relies on `emitDecoratorMetadata`, so Vitest is configured with `unplugin-swc` and `.swcrc` enables `legacyDecorator` + `decoratorMetadata`. |
| **`strictPropertyInitialization: false`** | `strict: true` is on. Nest/TypeORM-style classes often declare properties that are set by the framework rather than the constructor; turning this flag off avoids false positives without weakening the other strict checks. |
| **ESLint (flat config) instead of the scaffold's oxlint** | PLAN §2 lists ESLint + Prettier. Replaced the scaffold's oxlint lint script with `eslint` + `typescript-eslint` + `eslint-plugin-prettier`, and wired them through Husky + lint-staged on pre-commit. |
| **No `@nestjs/observe`** | Telemetry is out of scope for this assignment. The scaffold's `ObserveModule` and placeholder app key/secret were removed and the package uninstalled. |
| **Empty DDD folders with `.gitkeep`** | PLAN §4 folder layout is created up front so later tasks drop files into known places; `.gitkeep` keeps empty directories in git. |
| **`.npmrc` keeps `legacy-peer-deps=true`** | Required on this machine for installs to succeed; do not remove it. |

## T02 – Finish phase P0 (config, migrations, Swagger, CI)

| Decision | Rationale |
|---|---|
| **SQLite (`better-sqlite3`) instead of PostgreSQL** | Docker is not installed on the development machine and the deadline is 5 days. SQLite needs no server, and TypeORM hides most of the dialect, so moving to PostgreSQL later only means a new `type`/connection in `src/config/typeorm.config.ts` plus regenerated migrations. |
| **Zod instead of Joi for env validation** | `@nestjs/config` 12 validates with any Standard Schema library (AGENTS.md), and Zod also gives the parsed, typed values (`Env`) through `ConfigService`. Same behaviour as PLAN §7: invalid env stops the app at startup. |
| **`SEED_MANAGER_*` are optional for the app** | Only the seed script (P2) needs them; the app should not refuse to start without them. They are still validated when present, and the seed script will require them. |
| **Migrations listed in `src/database/migrations/index.ts`** | The app, the Vitest tests and the TypeORM CLI all import that one array, so no file globbing is needed (globbing `.ts` files breaks under Vitest and ESM). After `npm run migration:generate`, add the new class to the list. |
| **TypeORM CLI runs against `dist/`** | The project is ESM with `.js` import paths, which TypeORM's ts-node wrappers don't handle well. The `migration:*` scripts run `npm run build` first and use `dist/config/data-source.js`. ORM entities for the CLI are found by the `*.orm-entity.js` naming convention under `modules/*/infrastructure/`. |
| **`migrationsRun: true`** | One SQLite file and one app instance, so applying pending migrations at startup is safe. It also builds the schema of the in-memory test database. `synchronize` stays `false`. |
| **Tests use `DB_PATH=:memory:`** | Set in `vitest.test-env.ts`, used by both Vitest configs. Values set there win over a local `.env`. |
| **Swagger setup lives in `src/config/swagger.ts`** | `main.ts` calls `setupSwagger(app)`, and e2e tests can call it too. UI at `/api/docs`, JSON at `/api/docs-json`, bearer auth enabled. |
| **CI uses `npm run lint:check`** | `npm run lint` runs `--fix`, which would quietly fix problems in CI instead of failing. `lint:check` is the same command without `--fix`. |

### How the PostgreSQL parts of PLAN.md map to SQLite

| PLAN.md (PostgreSQL) | SQLite / TypeORM equivalent |
|---|---|
| `enum` columns (`role`, `time_slot`) | `type: 'simple-enum'`, stored as text with a `CHECK` constraint listing the allowed values. |
| `timestamptz` | `type: 'datetime'`, always written in **UTC** (from `Date` objects / the Clock). Local time (`APP_TIMEZONE`) is only used to work out session start and end. |
| `date` | `type: 'date'`, stored as a `YYYY-MM-DD` string. |
| `uuid` primary keys | `@PrimaryGeneratedColumn('uuid')`. SQLite has no uuid type, so TypeORM generates the value in JavaScript and stores it as text. |
| `smallint` + `CHECK` | `integer` + `@Check(...)`. SQLite supports `CHECK` constraints. |
| `ILIKE` (O3 name filter) | `LIKE`. SQLite's `LIKE` is already case-insensitive, but only for ASCII letters. |
| Partial unique index `WHERE deleted_at IS NULL` (O2) | Supported by SQLite: `@Index([...], { unique: true, where: '"deleted_at" IS NULL' })`. |
| Unique violation `23505` → 409 | `QueryFailedError` with `driverError.code === 'SQLITE_CONSTRAINT_UNIQUE'` (the filter should accept both codes). |
| Concurrent writes and transactions | SQLite allows one writer at a time. The `UPDATE … WHERE watched_at IS NULL` row-count check (PLAN §6) still works. |
| Foreign keys `ON DELETE RESTRICT` | Supported. TypeORM's `better-sqlite3` driver turns on `PRAGMA foreign_keys = ON`. |
| `docker-compose.test.yml` test database | Not needed: tests use an in-memory SQLite database. |
