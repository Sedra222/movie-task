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

## T04 – Shared layer (errors, clock, request id, logging, filters, pagination, security)

| Decision | Rationale |
|---|---|
| **Four filters, registered catch-all first** | `DomainExceptionFilter`, `HttpExceptionFilter`, `QueryFailedFilter` and `AllExceptionsFilter` each handle one kind of error and share one body builder (`filters/error-response.ts`). Nest checks global filters from the **last** registered to the first, so `createGlobalFilters()` puts the catch-all first; otherwise every error would become a 500. An e2e test (`test/app-setup.e2e-spec.ts`) guards this order. |
| **Error `code` values** | Domain errors carry their own code (e.g. `TICKET_ALREADY_USED`). Nest's `HttpException`s get the status name (`NOT_FOUND`, `UNAUTHORIZED`, `TOO_MANY_REQUESTS`, `PAYLOAD_TOO_LARGE`), validation errors get `VALIDATION_FAILED` with the list of messages, unique violations get `UNIQUE_VIOLATION`, and unexpected errors get `INTERNAL_ERROR`. |
| **No stack traces in any response, in any environment** | The 500 body is always `"Internal server error"`; the real error and stack go to the log only. That satisfies "never leak in production" and keeps one body shape everywhere. Developers read the stack in the console. |
| **A domain error class that isn't mapped yet answers 422** | Safer than a 500 and easy to spot; add the new class to `statusForDomainError()`. |
| **Request id: incoming header only if safe** | `x-request-id` is reused only if it matches `^[\w.-]{1,128}$`, otherwise a new UUID is generated. It ends up in logs and headers, so unsafe values (newlines, very long strings) are replaced. The filters also call `ensureRequestId()`, because some errors (a 413 body, for example) happen before the middleware runs. |
| **`LoggingInterceptor` logs on the response's `finish` event** | So the logged status is the final one, including errors turned into responses by the filters. Requests stopped earlier (unknown route, guard, throttler) never reach interceptors and are not logged by it. |
| **Clock in its own `ClockModule`** | It exports the `CLOCK` token instead of being `@Global()`. Feature modules that need "now" import `ClockModule`; tests use `.overrideProvider(CLOCK)`. |
| **Rate limit in `RateLimitModule`** | `ThrottlerModule.forRootAsync` reads `THROTTLE_TTL_MS` (default 60000) and `THROTTLE_LIMIT` (default 100) and registers `ThrottlerGuard` as `APP_GUARD`, counting per IP. In P2 it must stay **after** the authentication module in `AppModule.imports`, so the throttler guard runs after the auth guard. The stricter `/auth/*` limit (5/min) will be a `@Throttle()` on that controller. |
| **class-validator for DTOs, Zod stays for env** | The task asks for `ValidationPipe({ whitelist, forbidNonWhitelisted, transform })`, and Swagger reads class-validator DTOs well. |
| **Offset pagination with `total`** | PLAN §5 fixes the `{ items, meta: { page, limit, total } }` shape, so `PaginationQueryDto` uses page/limit (with an `offset` getter) instead of a cursor. |
| **`configureApp()` does not include Swagger** | Swagger stays in `main.ts` (`setupSwagger`), as asked. `configureApp` runs first so Swagger's routes also get helmet. Swagger UI loads only external scripts, so helmet's default CSP does not block it (checked). |
| **Request-id middleware covers Nest routes only** | It is registered with `forRoutes('*path')`. Swagger's own routes (`/api/docs`) are served outside Nest's router and don't get the header; error responses always do. |

## T05 – User domain and persistence (Identity)

| Decision | Rationale |
|---|---|
| **Fields follow PLAN §3, not the shorter task list** | The User also has `updatedAt`, the username is 3–30 characters (`a-z`, `0-9`, `_`) and stored lowercase, age is an integer from **1 to 120**, and role defaults to `CUSTOMER`. |
| **The domain generates the UUID** | `User.create()` uses `randomUUID()` from `node:crypto`, so a User has its id before it is saved. The ORM column is therefore `@PrimaryColumn varchar(36)`, not `@PrimaryGeneratedColumn('uuid')`. |
| **Timestamps come from the caller's Clock** | `User.create({ ..., now })` sets `createdAt` and `updatedAt`. The ORM uses plain `datetime` columns, not `@CreateDateColumn`, so tests with a fixed clock get exact values. |
| **`create()` and `restore()` run the same checks** | No invalid User can exist in memory, even one loaded from a corrupt row. Violations throw `BusinessRuleError` subclasses (`INVALID_AGE`, `INVALID_USERNAME`, …), so they answer 422. |
| **Case-insensitive usernames via `normalizeUsername()`** | Trim + lowercase before storing and before every lookup. A plain unique index on `username` is then enough; no `COLLATE NOCASE` or functional index. |
| **Age is checked twice** | In the domain (422) and by a `CHECK ("age" BETWEEN 1 AND 120)` constraint, so a bad row can't be written even by raw SQL. |
| **Migration generated, then formatted** | `CreateUsers1796859324674` came from `migration:generate`, so it matches `UserOrmEntity` exactly; running `migration:generate` again reports no changes. |
| **The repository port is not exported from IdentityModule** | Only Identity's own services use it. Other contexts will use `IdentityService` (PLAN §4), which is exported when it exists. |
| **A repository test against the in-memory database** | Besides the requested unit tests, `typeorm-user.repository.spec.ts` saves and reads users through the real migration, and checks the unique index and the age CHECK. |

## T06 – Authentication and authorization (Identity)

| Decision | Rationale |
|---|---|
| **Passwords hashed with Node's built-in `scrypt`, not bcrypt** | No dependency and no native add-on to compile, so `npm install` works on Windows without build tools. `ScryptPasswordHasher` uses OWASP's N=2^17, r=8, p=1, a 16-byte salt and a 32-byte key, and compares with `timingSafeEqual`. Hashes look like `scrypt$17$8$1$<salt>$<key>` (80 characters, fits `password_hash varchar(100)`) and carry their own cost, so raising it later keeps old hashes valid. Tests use N=2^10. |
| **`PasswordHasher` port in `application/`** | Hashing is a use-case concern, not a domain rule; the domain only stores the hash. Bound to `PASSWORD_HASHER` in `IdentityModule`. |
| **One `IdentityService`, not separate use-case classes** | PLAN §4: one application service per module. It holds `register`, `login`, `authenticate`, `findById` and `seedManager`, and is the only thing `IdentityModule` exports. |
| **`@nestjs/jwt` + own guards, not `@nestjs/authentication`** | PLAN §2 and the task fix `@nestjs/jwt`, a global `JwtAuthGuard`, `@Public()`, `RolesGuard` + `@Roles()` and `@CurrentUser()`. HS256 only, for signing and verifying. |
| **Login takes the same time for an unknown user** | `login()` always calls `hasher.verify()`; with no user it checks a dummy hash and fails. Both failures answer 401 `INVALID_CREDENTIALS` / "Invalid credentials". New shared `UnauthorizedError` (→ 401) for this. |
| **The guard loads the user on every request** | `request.user` is the domain `User` from the database, and `RolesGuard` reads the role from it, not from the token, so a deleted user or a changed role takes effect at once (PLAN §7). The `role` claim in the JWT is informative only. |
| **Sending `role` to `/auth/register` is a 400** | `RegisterDto` has no `role`, and the global `ValidationPipe` rejects unknown properties. As a second line of defence, the service has no role input and always creates a `CUSTOMER`. |
| **`JWT_EXPIRES_IN` is converted to seconds** | `durationToSeconds()` (`src/config/duration.ts`) turns `3600`, `15m`, `1h`, `7d` into a number. jsonwebtoken reads a bare numeric string as milliseconds, so it never gets the raw value. `expiresIn` in the login response comes from the token's `exp - iat`. |
| **Login returns 200** | It creates nothing (PLAN §5). Register returns 201. |
| **`/auth/*` limited to 5 requests a minute** | `@Throttle()` on `AuthController` (PLAN §7). The global guards run in registration order: `JwtAuthGuard`, `RolesGuard` (both in `IdentityModule`), then `ThrottlerGuard` (`RateLimitModule`, imported after it). |
| **Guards and `@Roles`/`@CurrentUser` live in `identity/presentation/`, `@Public` in `shared/`** | PLAN §4 lists them under `shared/infrastructure`, but the guards need `IdentityService` and `@Roles` needs the `Role` enum; putting them in `shared/` would make shared code depend on a module. `@Public()` has no such dependency, so it stays shared. Other modules import `@Roles`/`@CurrentUser` from Identity. |
| **`GET /users/me`** | PLAN §5's path, not `/auth/me`. |
| **A racing duplicate registration is still `USERNAME_TAKEN`** | `TypeOrmUserRepository.save()` turns a unique-index violation into `UsernameTakenError`, so the client gets the same 409 code as from the normal check. |
| **Seed through the Nest app context** | `npm run seed` builds and runs `dist/database/seeds/seed-manager.js`, which boots `AppModule` (so migrations run first), reads `SEED_MANAGER_*` and calls `IdentityService.seedManager()`. If the username exists, nothing changes; it never promotes or edits an existing user. |
| **Test fakes in `test/helpers/fakes/`** | `InMemoryUserRepository`, `FakePasswordHasher` and `FixedClock`, shared by unit tests. E2E tests override `PASSWORD_HASHER` with a cheap scrypt cost and build a fresh app per test (fresh database and rate limit). |
