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

## T08 – Catalog domain and persistence (Movie, Session, TimeSlot)

| Decision | Rationale |
|---|---|
| **PLAN §3 field names and ranges** | `ageRestriction` (0–21, default 0), not `minimumAge`; movie name 1–200 characters (trimmed); `roomNumber` a whole number ≥ 1. Both tables also have `deletedAt` (soft delete, PLAN A9). |
| **Movie is the aggregate root; Session lives inside it** | PLAN §4. Sessions are added, changed and removed only through `Movie` (`addSession`, `updateSession`, `removeSession`, `delete`), and there is a single `MovieRepository` that saves a movie and its sessions in one transaction. No separate session repository. |
| **`MovieRepository` already has the reads T09/T10 need** | `findById`, `findBySessionId` (ticket purchase: PLAN §4 `getSessionForPurchase`), `findPage({ offset, limit })` (newest first, with `total`) and `save`. All reads skip soft-deleted movies and sessions. |
| **Deleting a movie soft-deletes it and its sessions** | `Movie.delete(now)` sets `deletedAt` on the movie and every session; `save()` writes them in one transaction (PLAN §6 "Deletes"). Rows stay, so watch history (T11) can still join them. Blocking the delete while unused tickets exist (409) needs ticket data, so the application service checks it in T12 before calling `delete`/`removeSession`. |
| **`sessions.movie_id` → `movies.id` with `ON DELETE RESTRICT`** | PLAN §3. The app never hard-deletes, and RESTRICT guarantees a raw `DELETE` can't take sessions (and later tickets) with it. SQLite reports this violation as `SQLITE_CONSTRAINT_TRIGGER` ("FOREIGN KEY constraint failed"). |
| **`deleted_at` is a plain column, not `@DeleteDateColumn`** | The domain sets it, and queries filter on it explicitly. `@DeleteDateColumn` would hide deleted rows from every TypeORM query, but watch history must still find them. |
| **TimeSlot is a value object over the seven PLAN slots** | `TimeSlot.from('10:00-12:00')` refuses anything else (422 `INVALID_TIME_SLOT`). `TIME_SLOT_VALUES` feeds the DB `CHECK` (simple-enum) and, in T09, the Swagger enum. `startsAt/endsAt(date, timeZone)`; `22:00-00:00` ends at midnight starting the next day (PLAN A8). |
| **Time zone conversion without a library** | `zonedTimeToUtc()` (`src/shared/domain/zoned-time.ts`) uses `Intl.DateTimeFormat` to turn "YYYY-MM-DD hh:00 in APP_TIMEZONE" into a UTC instant, re-checking the offset so daylight-saving days are right. The domain receives `now` (Clock) and the time zone as arguments, like `User.create({ now })`. |
| **"In the future" means `startsAt > now`** | PLAN A13, for both `addSession` and `updateSession` (422 `SESSION_IN_PAST`). `restore()` doesn't apply it, so past sessions load fine. Upcoming = `endsAt > now` (PLAN §6); `hasStarted` (A11) is ready for ticket purchase. |
| **"No edits after tickets are sold" stays in the service** | PLAN A10 needs ticket data, which the Catalog domain doesn't have. `updateSession` documents that the caller checks it first (T09/T12). |
| **Room double-booking (O2) not included** | PLAN puts the partial unique index and the `ROOM_DOUBLE_BOOKED` check in the optional phase P6. |
| **No `Age` value object** | PLAN §4 mentions one, but `User.age` (T05) is already a validated number and `Movie.allowsAge(age)` covers PLAN A4. Adding a wrapper now would mean changing Identity for no gain. |
| **Shared `isUuid` / `isValidDate`** | Moved from `user.ts` to `src/shared/domain/validation.ts`, so both contexts use the same checks. |
| **Migration simplified by hand** | `migration:generate` creates `sessions` without the foreign key and then rebuilds the table to add it (SQLite can't `ALTER` in a foreign key). `CreateCatalog1796864348302` declares the key in `CREATE TABLE` instead; `migration:generate` afterwards reports no changes. |

## T09 – Catalog application service and HTTP API (finishes P3)

| Decision | Rationale |
|---|---|
| **Bulk add/delete not built yet** | PLAN §1 lists it as optional **O1**, and §9 schedules it in phase P6 *after* O2 (room double-booking), because bulk create reuses those checks and must roll back as a whole. It comes with P6. |
| **Sorting and filtering (O3) built now** | Asked for explicitly in this task. `GET /movies` takes PLAN §5's parameters: `name` (contains, case-insensitive), `ageRestriction`, `maxAgeRestriction`, `sessionDate`, `eligibleOnly`, `sortBy=name\|ageRestriction\|createdAt` (whitelist), `order=ASC\|DESC`. Default: newest first. The id breaks ties so pages never overlap. |
| **`GET /movies/:id/sessions?includePast=false`** | Required by PLAN §5 although the task didn't list it. Upcoming sessions by default; `includePast=true` adds the ones that ended. |
| **`eligibleOnly` uses the caller's age from the database** | The service caps `maxAgeRestriction` at the signed-in user's age, so a looser `maxAgeRestriction` in the query can't widen it. |
| **Status codes from PLAN §5** | 201 for create, 200 for PATCH, **204** (no body) for DELETE. |
| **One `CatalogService`** | PLAN §4: one application service per module, like `IdentityService`. Every change loads the Movie aggregate, calls a domain method with `now` (Clock) and the time zone, and saves it. `CatalogModule` exports only the service; the repository token stays private. |
| **`ActiveTicketsChecker` port for the 409 rules** | `movieHasActiveTickets` (delete movie, PLAN A9), `sessionHasActiveTickets` (delete session, A9) and `sessionHasTickets` (edit session, A10). Bound to `ACTIVE_TICKETS_CHECKER`; the default `NoTicketsChecker` answers false. In P4 Ticketing provides a real implementation and `CatalogModule`'s binding points to it; `CatalogService` doesn't change. The 404 checks run before the 409 checks. |
| **`getSessionForPurchase(sessionId)` for Ticketing** | Returns the movie, the session and its start/end instants, or 404 `SESSION_NOT_FOUND` if either is deleted. Ticketing applies the purchase rules itself (A11, A4, A5). |
| **`APP_TIME_ZONE` token in `ClockModule`** | Next to `CLOCK`, from `APP_TIMEZONE`. Services inject both instead of reading `ConfigService`, so unit tests just pass `'UTC'`. |
| **Responses carry `startsAt`/`endsAt`** | Clients don't know the server's time zone, so each session in a response has both instants in UTC, worked out from `date` + `timeSlot` in `APP_TIMEZONE`. The service returns `MovieView`/`SessionView` (domain object + those instants); response DTOs are built field by field. |
| **Creating a movie with sessions is all or nothing** | All sessions are added to the aggregate before the single `save()`, so one session in the past (422) saves nothing. At most 50 sessions per request. |
| **Validation (400) before domain rules (422)** | DTOs check shapes: `name` not blank and ≤ 200, `ageRestriction` 0–21, `date` a real `YYYY-MM-DD` (`@IsCalendarDate()`), `timeSlot` one of the seven, `roomNumber` 1–32767 (PLAN §3 smallint). Ids use `ParseUUIDPipe`. Boolean query values must be `true` or `false` (`parseBooleanQuery`); anything else is a 400 instead of quietly being false. A time in the past is a domain rule: 422 `SESSION_IN_PAST`. |
| **`LIKE` with escaping, `COLLATE NOCASE` for name sorting** | `%` and `_` in the `name` filter match literally. SQLite's `LIKE` is case-insensitive for ASCII letters only; non-ASCII names match case-sensitively. Name sorting ignores case. |
| **Swagger documents the error body** | `ApiErrorResponse` (shared) describes the uniform error shape, used on every 400/401/403/404/409/422 response; `MoviePageResponse` + `PageMetaResponse` describe the page shape. |
| **Guards and decorators come from Identity** | Catalog controllers use `@Roles(Role.MANAGER)` and `@CurrentUser()` from `identity/presentation` (see T06). Reads need any signed-in user via the global `JwtAuthGuard`. |
| **e2e helper `test/helpers/test-app.ts`** | Boots the real app (with `configureApp`) on a fresh in-memory database with a `FixedClock` and a cheap password hash, and gives manager/customer tokens. Unit tests use `InMemoryMovieRepository` (stores copies, like a database) and `FakeActiveTicketsChecker`. |

## T11 – Ticketing: buy, watch, history (phase P4)

| Decision | Rationale |
|---|---|
| **The tickets table is PLAN §3's, nothing more** | `id`, `user_id`, `session_id`, `purchased_at`, `watched_at`. **No `movie_id`** (the session gives it) and **no `status` column**: `valid` / `used` / `expired` is derived by `Ticket.status()` from `watched_at` and the session (A6). A stored status would go stale the moment a session ends. |
| **Indexes** | PLAN's `UQ_tickets_user_session` (one ticket per customer per session, A5, and the race guard) and `IDX_tickets_user_watched` (history). Added `IDX_tickets_session_id` for Catalog's delete/edit checks, which look tickets up by session; the unique index starts with `user_id`, so it can't serve them. Both foreign keys are `ON DELETE RESTRICT`. |
| **Rules and codes from PLAN §6, in PLAN's order** | Buy: session missing or deleted → 404 `SESSION_NOT_FOUND`; started → 422 `SESSION_STARTED` (A11: only *before the start*); too young → **403** `AGE_RESTRICTED`; duplicate → 409 `TICKET_ALREADY_OWNED`. Watch: not mine or unknown → **404** `TICKET_NOT_FOUND` (no probing of other users' ids); used → 409 `TICKET_ALREADY_USED`; session ended, or movie/session deleted → 422 `TICKET_EXPIRED`; too young (checked again, A4) → 403. |
| **Watching is allowed until the session ends** | A6 defines a valid ticket by "the session hasn't ended", so watching before the start is allowed too. |
| **Races** | Two purchases: the unique index rejects the second, mapped to the same 409. Two watches: `UPDATE tickets SET watched_at = ? WHERE id = ? AND watched_at IS NULL` and check that one row changed (PLAN §6 step 5); the loser gets 409. |
| **Buyer's age comes from the database** | `TicketingService` takes only the user id from the request and reads the age through `IdentityService.findById()`. |
| **Managers can't buy or watch** | PLAN §6 "Roles": all ticketing routes are CUSTOMER only, so a manager gets 403. |
| **Cross-context access only through services** | `TicketingService` uses `CatalogService` (`getSessionForPurchase`, new `getSessionDetails`) and `IdentityService`, never their repositories. Session start/end arrive already worked out in `APP_TIMEZONE`, so Ticketing needs only the Clock. |
| **`CatalogService.getSessionDetails(ids)` includes soft-deleted rows** | History must show movies deleted later (PLAN §6 "History"), and watching must tell "deleted" (422) from "unknown". Backed by `MovieRepository.findBySessionIdsIncludingDeleted`, which loads whole aggregates (all sessions, deleted ones too), not partial ones. |
| **The `ActiveTicketsChecker` port changed shape (supersedes T09)** | T09's `movieHasActiveTickets(movieId)` could not be answered from tickets alone: there is no `movie_id`, and "session hasn't ended" is a Catalog time-slot rule. Answering it in Ticketing would mean calling `CatalogService`, which depends on the checker: a cycle. Now Catalog decides which sessions haven't ended and asks `hasUnusedTickets(sessionIds)` / `hasTickets(sessionId)`, two indexed `EXISTS` queries. Three call sites in `CatalogService` changed. A9: deleting is blocked only for sessions that haven't ended; once a session ends, its unused tickets no longer block. |
| **No circular module dependency** | The checker lives in `TicketActivityModule` (Ticketing infrastructure), which imports only `TypeOrmModule.forFeature([TicketOrmEntity])` and exports only `ACTIVE_TICKETS_CHECKER`. `CatalogModule` imports it; `TicketingModule` imports `CatalogModule` and `IdentityModule`. The graph is a line: `TicketingModule → CatalogModule → TicketActivityModule`, no `forwardRef`. The ticket repository is not exported to Catalog. `NoTicketsChecker` was removed. |
| **"My tickets" is filtered and paged in memory** | `GET /me/tickets?status=` needs each session's end instant in `APP_TIMEZONE`, which SQL can't compute. The service loads that one user's tickets, derives each status, filters and slices. Fine for one customer's tickets; if that ever grows large, store the session's end instant on the ticket (safe, since A10 freezes sessions once tickets are sold). History pages in SQL (`watched_at IS NOT NULL`, newest first). |
| **Responses** | `TicketResponse { id, status, purchasedAt, watchedAt, movie, session }` and `WatchHistoryItemResponse { ticketId, watchedAt, movie, session }` (PLAN's `{movie, session, watchedAt}` plus the ticket id). `session` reuses Catalog's `SessionResponse` with `startsAt`/`endsAt`. `POST /me/watch-history` answers 201 (it records a viewing). |
| **Known gap: buying is not one database transaction** | PLAN §6 says "one transaction". The session check (Catalog) and the insert (Ticketing) are separate calls, so a manager deleting a session at the same instant could leave a ticket on a just-deleted session. The foreign key keeps the data consistent, the ticket simply shows as expired, and SQLite's single writer makes the window tiny. A shared unit-of-work across contexts would close it; not worth it for this app. |
