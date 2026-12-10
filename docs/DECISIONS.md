# Design decisions

The non-obvious choices in this project, grouped by topic, each with its reason. The [README](../README.md) has the short version.

- [Tooling](#tooling)
- [Database and migrations](#database-and-migrations)
- [Configuration](#configuration)
- [Architecture and module boundaries](#architecture-and-module-boundaries)
- [Errors and HTTP conventions](#errors-and-http-conventions)
- [Validation](#validation)
- [Users, passwords and authentication](#users-passwords-and-authentication)
- [Movies and sessions](#movies-and-sessions)
- [Tickets and watching](#tickets-and-watching)
- [API documentation](#api-documentation)
- [Testing](#testing)
- [Installation on Windows](#installation-on-windows)
- [Known gaps and features not built](#known-gaps-and-features-not-built)

## Tooling

- **Vitest, not Jest.** The NestJS 12 CLI generates an ESM project with Vitest, so I kept it. Unit tests use `vitest.config.ts` and e2e tests use `vitest.config.e2e.ts`. Mocks are `vi.fn()`.
- **`unplugin-swc` and `.swcrc` for tests.** Vite's default transform doesn't emit TypeScript decorator metadata, and Nest's dependency injection needs it. SWC is configured with `legacyDecorator` and `decoratorMetadata`.
- **`strict: true` with `strictPropertyInitialization: false`.** DTOs and ORM entities declare properties that the framework fills in, not the constructor. Turning off only this one check avoids false errors and keeps the other strict checks.
- **ESLint and Prettier, not the scaffold's oxlint.** ESLint uses the flat config with `typescript-eslint` and `eslint-plugin-prettier`. Husky runs lint-staged on every commit.
- **CI runs `npm run lint:check`.** `npm run lint` uses `--fix`, which in CI would quietly fix problems instead of failing.
- **No telemetry package.** The scaffold included a telemetry module with placeholder keys. Telemetry is outside the scope of this task, so I removed it.
- **`.npmrc` sets `legacy-peer-deps=true`.** Some Nest packages still declare older peer ranges, and without this setting the install fails.

## Database and migrations

- **SQLite (`better-sqlite3`) instead of PostgreSQL.**
  - I first planned PostgreSQL. Docker wasn't available on the development machine and the deadline was short.
  - SQLite needs no server, and the tests use an in-memory database.
  - TypeORM hides most of the dialect, so moving to PostgreSQL means a new connection in `src/config/typeorm.config.ts` and regenerated migrations.
- **`synchronize: false`, `migrationsRun: true`.**
  - The schema comes only from migrations.
  - With one SQLite file and one app instance, applying pending migrations at startup is safe.
  - The same mechanism builds the schema of the in-memory test database.
- **Migrations are listed in `src/database/migrations/index.ts`.** The app, the tests and the TypeORM CLI all import that one array. Globbing `.ts` files breaks under Vitest and ESM. A new migration must be added to the list.
- **The TypeORM CLI runs against `dist/`.**
  - TypeORM's ts-node wrappers don't handle this ESM project with `.js` import paths well.
  - The `migration:*` scripts therefore build first and use `dist/config/data-source.js`.
  - The CLI finds entities by the `*.orm-entity.js` naming convention.
- **Generated migrations, simplified by hand where SQLite needs it.**
  - SQLite can't add a foreign key with `ALTER TABLE`, so `migration:generate` creates the table without the key and then rebuilds it.
  - The catalog and tickets migrations declare their foreign keys in `CREATE TABLE` instead.
  - `migration:generate` afterwards reports no changes, so the migrations match the entities exactly.
- **Foreign keys use `ON DELETE RESTRICT`.**
  - The app never hard-deletes. RESTRICT makes sure a raw `DELETE` can't take sessions or tickets with it.
  - SQLite reports such a violation as `SQLITE_CONSTRAINT_TRIGGER` ("FOREIGN KEY constraint failed").
- **Soft delete with a plain `deleted_at` column, not `@DeleteDateColumn`.** `@DeleteDateColumn` would hide deleted rows from every TypeORM query, but watch history must still find them. The domain sets the column and queries filter on it explicitly.
- **Ids and timestamps come from the domain.**
  - Entities generate their UUID with `randomUUID()` in `create()`, so an object has its id before it is saved. The columns are therefore `@PrimaryColumn varchar(36)`.
  - Timestamps come from the injected clock and are stored in plain `datetime` columns, so tests with a fixed clock get exact values.

How the PostgreSQL types map to SQLite:

| PostgreSQL                           | SQLite through TypeORM                                                                            |
| ------------------------------------ | ------------------------------------------------------------------------------------------------- |
| `enum` columns (`role`, `time_slot`) | `simple-enum`: text with a `CHECK` listing the allowed values                                     |
| `timestamptz`                        | `datetime`, always written in UTC. `APP_TIMEZONE` is only used to work out session start and end. |
| `date`                               | `date`, stored as a `YYYY-MM-DD` string                                                           |
| `uuid`                               | `varchar(36)`                                                                                     |
| `smallint` with `CHECK`              | `integer` with `CHECK`                                                                            |
| `ILIKE`                              | `LIKE`, which ignores case for ASCII letters only                                                 |
| Unique violation `23505`             | `SQLITE_CONSTRAINT_UNIQUE`. The error filter maps it to 409.                                      |
| Concurrent writers                   | One writer at a time. The conditional `UPDATE ... WHERE watched_at IS NULL` still works.          |

## Configuration

- **Zod validates the environment.** `@nestjs/config` accepts any Standard Schema library. Zod also gives typed values (`Env`) through `ConfigService`. An invalid value stops the app at startup.
- **`SEED_MANAGER_*` are optional for the app.** Only the seed script needs them, and it refuses to run without them. They are still validated when present.
- **`JWT_EXPIRES_IN` is converted to seconds.** `durationToSeconds()` turns values such as `3600`, `15m`, `1h` and `7d` into a number. jsonwebtoken would read a bare numeric string as milliseconds, so it never gets the raw value.
- **The time zone is injected.** `ClockModule` provides `CLOCK` and `APP_TIME_ZONE`, so services don't read `ConfigService` and unit tests just pass `'UTC'`.

## Architecture and module boundaries

- **Three bounded contexts plus a shared kernel.**
  - The contexts are `identity`, `catalog` and `ticketing`.
  - Each has `domain` (plain TypeScript, no Nest or TypeORM), `application`, `infrastructure` and `presentation` layers.
- **One application service per module.** `IdentityService`, `CatalogService` and `TicketingService` hold the use cases. Each module exports only its service, and repository tokens stay private.
- **Modules talk only through services.**
  - Ticketing reads sessions and movies through `CatalogService` and the buyer's age through `IdentityService`.
  - No module reads another module's tables, so each context's rules stay in one place.
  - Session start and end arrive already computed in `APP_TIMEZONE`, so Ticketing only needs the clock.
- **Movie is the aggregate root, and Session lives inside it.**
  - Sessions are added, changed and removed only through `Movie`.
  - One `MovieRepository` saves a movie and its sessions in one transaction.
  - There is no separate session repository.
- **The `ActiveTicketsChecker` port, without a module cycle.**
  - Catalog must refuse to delete or edit while tickets depend on a movie or session, but tickets belong to Ticketing, which already depends on Catalog.
  - Catalog therefore owns a small port with two methods: `hasUnusedTickets(sessionIds)` and `hasTickets(sessionId)`.
  - Catalog decides which sessions still matter, because the "has this session ended?" rule is Catalog's. The port only looks at tickets, with two indexed `EXISTS` queries.
  - The implementation lives in `TicketActivityModule`, which needs only the tickets table and exports only the port.
  - The module graph is a line: Ticketing → Catalog → TicketActivity. There is no `forwardRef`.
  - An earlier version of the port asked "does this movie have active tickets?". Ticketing couldn't answer that without calling `CatalogService`, which would have closed a cycle. Narrowing the question fixed it.
- **The auth guards live in Identity, `@Public()` in shared.** The guards need `IdentityService`, and `@Roles` needs the `Role` enum. Putting them in `shared/` would make shared code depend on a module. `@Public()` has no such dependency.
- **A Clock port instead of `new Date()`.** The domain receives `now` as an argument. Tests fix the time and can cover "started" and "ended" without waiting.

## Errors and HTTP conventions

- **Domain errors, mapped in one place.**
  - Services throw `NotFoundError` (404), `ConflictError` (409), `ForbiddenError` (403), `BusinessRuleError` (422) or `UnauthorizedError` (401) subclasses, each with a stable `code`.
  - `DomainExceptionFilter` turns them into HTTP responses, so the domain and application layers know nothing about HTTP.
  - A new error class that hasn't been mapped yet answers 422: safer than a 500, and easy to spot.
- **Four filters with one body builder.**
  - The four are domain errors, Nest `HttpException`s, TypeORM `QueryFailedError`s and a catch-all.
  - Nest checks global filters from the last registered to the first, so the catch-all is registered first. Otherwise every error would become a 500.
  - An e2e test guards this order.
- **Error codes.**
  - Domain errors carry their own code.
  - Nest's `HttpException`s get the status name (`NOT_FOUND`, `TOO_MANY_REQUESTS`, ...).
  - Validation errors get `VALIDATION_FAILED` with the list of messages.
  - Unique violations get `UNIQUE_VIOLATION`, and anything unexpected gets `INTERNAL_ERROR`.
- **No stack traces in any response.** The 500 body is always "Internal server error". The real error goes to the log.
- **Request ids.**
  - An incoming `x-request-id` is reused only if it matches `^[\w.-]{1,128}$`; otherwise a new UUID is generated. It ends up in logs and headers, so unsafe values are replaced.
  - The filters also make sure an id exists, because some errors (an oversized body, for example) happen before the middleware runs.
  - Swagger's own routes are served outside Nest's router, so they don't get the header.
- **`LoggingInterceptor` logs on the response's `finish` event**, so the logged status is the final one, including errors turned into responses by the filters.
- **Status codes.** Create returns 201, PATCH 200, DELETE 204 with no body. Login returns 200 because it creates nothing. Buying a ticket and watching return 201, because each records something.
- **Offset pagination with `total`.** Every list returns `{ items, meta: { page, limit, total } }`. Ties in sorting are broken by id, so pages never overlap.
- **Unknown, deleted and someone else's resources all answer 404.** A customer can't tell another user's ticket from one that doesn't exist.

## Validation

- **class-validator DTOs for requests, Zod for the environment.** The global `ValidationPipe` runs with `whitelist`, `forbidNonWhitelisted` and `transform`, and Swagger reads class-validator DTOs directly.
- **Shape errors are 400; business rules are 422.**
  - DTOs check shapes:
    - name not blank and at most 200 characters
    - `ageRestriction` 0 to 21
    - `date` a real `YYYY-MM-DD`
    - `timeSlot` one of the seven slots
    - `roomNumber` 1 to 32767
  - Ids go through `ParseUUIDPipe`.
  - A date in the past is a business rule, so it gets 422 `SESSION_IN_PAST`.
- **Boolean query values must be `true` or `false`.** Anything else is a 400, rather than quietly counting as false.
- **The domain validates too.**
  - `create()` and `restore()` run the same checks, so no invalid object can exist in memory, not even one loaded from a corrupt row.
  - The database repeats the important checks with `CHECK` constraints and unique indexes.
- **Unknown body fields are rejected.** For example, `role` at registration is a 400. The service also has no role input, so a customer is the only possible result.

## Users, passwords and authentication

- **Usernames are case-insensitive.** They are trimmed and lowercased before storing and before every lookup, so a plain unique index is enough.
- **Passwords are hashed with Node's built-in `scrypt`, not bcrypt.**
  - There is no dependency and nothing to compile.
  - The parameters follow OWASP: N=2^17, r=8, p=1, a 16-byte salt, a 32-byte key, compared with `timingSafeEqual`.
  - Hashes look like `scrypt$17$8$1$<salt>$<key>` and carry their own cost, so the cost can be raised later without breaking old hashes.
- **Login takes the same time for an unknown user.** Login always runs the hash check, against a dummy hash when the user doesn't exist. Both failures answer the same 401 `INVALID_CREDENTIALS`, so response time and body don't reveal which usernames exist.
- **`@nestjs/jwt` with my own guards.**
  - The global `JwtAuthGuard` puts every route behind sign-in unless it has `@Public()`.
  - `RolesGuard` with `@Roles()` checks the role, and `@CurrentUser()` gives the handler the user.
  - Tokens are HS256 only.
- **The guard loads the user from the database on every request.** The role and age come from the database, not from token claims, so a changed role or a deleted user takes effect immediately. The cost is one indexed lookup per request.
- **Registration always creates a customer.** Managers come only from `npm run seed`. The seed script boots the app (so migrations run first) and leaves an existing username untouched; it never promotes or edits a user.
- **A racing duplicate registration still gets `USERNAME_TAKEN`.** The repository turns a unique-index violation into the same 409 the normal check gives.
- **Rate limits.**
  - The default is 100 requests a minute per client; `/auth/*` allows 5.
  - The global guards run in order: auth, roles, then the throttler. For that reason `RateLimitModule` is imported after `IdentityModule`.

## Movies and sessions

- **Time slots are a value object.**
  - `TimeSlot` accepts only the seven fixed two-hour slots.
  - Its values feed the database `CHECK` and the Swagger enum.
  - The `22:00-00:00` slot ends at midnight starting the next day.
- **Time zones are handled without a library.**
  - `zonedTimeToUtc()` uses `Intl.DateTimeFormat` to turn a local date and hour in `APP_TIMEZONE` into a UTC instant.
  - It re-checks the offset, so daylight-saving days come out right.
  - Responses include `startsAt` and `endsAt` in UTC, so clients don't need to know the server's time zone.
- **Sessions only in the future.** Adding or moving a session requires `startsAt > now`. Loading old sessions from the database doesn't apply this check.
- **"Upcoming" means not ended yet.**
  - Movie lists and details show only upcoming sessions.
  - `GET /movies/:movieId/sessions?includePast=true` also returns the ones that ended.
- **Creating a movie with sessions is all or nothing.** All sessions are added to the aggregate before the single save, so one invalid session saves nothing. At most 50 sessions per request.
- **Deleting is a soft delete of the movie and its sessions.** The rows stay, so watch history can still show them.
- **Deletes and edits that would hurt ticket holders are refused (409).**
  - A movie or session can't be deleted while unused tickets exist for sessions that haven't ended. Once a session ends, its unused tickets no longer block.
  - A session can't be changed at all once any ticket was sold for it, because that would change what customers bought.
  - The 404 checks run before the 409 checks.
- **Listing filters and sorting.**
  - Filters:
    - `name` (contains, ignoring case)
    - `ageRestriction`
    - `maxAgeRestriction`
    - `sessionDate`
    - `eligibleOnly`
  - Sorting: `sortBy` takes `name`, `ageRestriction` or `createdAt` from a whitelist, and `order` takes `ASC` or `DESC`. The default is newest first.
  - `eligibleOnly` caps the age restriction at the caller's age from the database, so a looser query value can't widen it.
- **`LIKE` with escaping.** `%` and `_` in the name filter match literally. Name sorting ignores case (`COLLATE NOCASE`).
- **No `Age` value object.** `User.age` is already a validated number, and `Movie.allowsAge(age)` covers the rule.

## Tickets and watching

- **The tickets table is minimal.** It has `id`, `user_id`, `session_id`, `purchased_at` and `watched_at`. There is no `movie_id`, because the session gives it.
- **Status is derived, not stored.**
  - `valid`, `used` and `expired` are computed from `watched_at`, the session's end time and the deleted flags.
  - A stored status would go stale the moment a session ends or a manager deletes a movie, and fixing it would need a background job.
- **Buying, checked in this order:**
  1. The session exists and isn't deleted (404).
  2. It hasn't started (422 `SESSION_STARTED`).
  3. The buyer is old enough (403 `AGE_RESTRICTED`).
  4. The buyer doesn't already hold a ticket for it (409 `TICKET_ALREADY_OWNED`).
- **Watching, checked in this order:**
  1. The ticket is the caller's own (404 otherwise).
  2. It is unused (409 `TICKET_ALREADY_USED`).
  3. The session hasn't ended, and neither the movie nor the session is deleted (422 `TICKET_EXPIRED`).
  4. The viewer is still old enough (403).

  Watching before the start is allowed, because a ticket is valid until the session ends.

- **The age check uses the database.** The service takes only the user id from the request and reads the age through `IdentityService`.
- **Only customers buy and watch.** All `/me/*` ticketing routes are customer-only, so a manager gets 403.
- **Races are settled by the database.**
  - For two purchases, the unique index on `(user_id, session_id)` rejects the second, which gets the same 409.
  - For two watches, `UPDATE ... WHERE watched_at IS NULL` must change exactly one row; the loser gets 409.
- **Indexes.**
  - The unique `(user_id, session_id)` index enforces one ticket per customer per session.
  - `(user_id, watched_at)` serves history.
  - `session_id` serves Catalog's delete and edit checks.
- **History includes deleted movies.** `CatalogService.getSessionDetails(ids)` returns sessions and movies including soft-deleted ones. History can then still show them, and watching can tell "deleted" (422) from "unknown" (404).
- **Responses.**
  - A ticket is `{ id, status, purchasedAt, watchedAt, movie, session }`.
  - A history entry is `{ ticketId, watchedAt, movie, session }`.
  - `session` reuses the catalog's session response, with `startsAt` and `endsAt`.

## API documentation

- **Swagger at `/api/docs`, the OpenAPI JSON at `/api/docs-json`.**
  - Setup lives in `src/config/swagger.ts`, so e2e tests can use it too.
  - `configureApp()` runs first, so Swagger's routes also get helmet. Helmet's default CSP doesn't block Swagger UI.
- **What the document contains.**
  - Every route has a tag and a summary, and every tag has a description.
  - Every scalar field has an example.
  - Error responses reference one shared error schema.
  - The document description explains sign-in, roles, pagination and the error body.
  - Bearer auth is declared, so the **Authorize** button works.
- **The README describes only what is built.** Endpoints, variables, rules and error codes in it were taken from the code.

## Testing

- **Tests use an in-memory database.** `vitest.test-env.ts` sets `DB_PATH=:memory:` for both configs, and it wins over a local `.env`, so tests never touch `data/movies.sqlite`.
- **Unit tests run beside the code.**
  - They cover domain objects and value objects, and the services with in-memory fakes from `test/helpers/fakes/`: repositories, password hasher, fixed clock and ticket checker.
  - The fake repositories store copies, like a real database would.
  - Each TypeORM repository is also tested against the real migrations on an in-memory database, including the unique indexes, `CHECK` constraints and foreign keys.
- **E2e tests boot the real app.**
  - `test/helpers/test-app.ts` builds a fresh app per test, with `configureApp`, a fresh in-memory database, a fixed clock and a cheap password hash.
  - It provides manager and customer tokens.
  - Each test gets its own database and rate-limit counters.

## Installation on Windows

- **The README installs with `npm ci --ignore-scripts`, then runs `npm run prepare`.**
  - I found this by following the README on a fresh clone.
  - `better-sqlite3` 13 ships prebuilt binaries and loads them at runtime. Because the package also contains `binding.gyp`, npm adds a default `node-gyp rebuild` install script.
  - Without Python and the Visual Studio C++ tools that step fails, and npm rolls back the whole install.
  - None of the other install scripts in the tree is needed: `@swc/core`'s check, `@scarf/scarf` analytics and the macOS-only `fsevents`.
  - `npm run prepare` sets up the Husky hooks afterwards.
  - CI runs on Linux, where the compile succeeds, so it never showed this.
- **`engines` requires Node 22 or later**, because `better-sqlite3` 13 does.

## Known gaps and features not built

- **Buying a ticket is not one database transaction.**
  - The session check (Catalog) and the insert (Ticketing) are separate calls. A manager deleting the session at the same instant could leave a ticket on a just-deleted session.
  - The foreign key keeps the data consistent, the ticket shows as expired, and SQLite's single writer makes the window tiny.
  - A unit of work shared across contexts would close it. That wasn't worth it for this app.
- **"My tickets" is filtered and paged in memory.**
  - The status filter needs each session's end instant in `APP_TIMEZONE`, which SQL can't compute here.
  - The service loads one user's tickets, derives each status, then filters and slices. That is fine for one customer.
  - If it ever grows large, the session's end instant could be stored on the ticket. That is safe, because a session can't change once tickets are sold.
  - History pages in SQL.
- **Optional features not built:**
  - bulk add and delete of movies
  - preventing two sessions from using the same room at the same time
  - automatic deployment

  Bulk create was meant to reuse the room check and roll back as a whole, so it would come after it.
