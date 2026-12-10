# Movie Management API

A REST API for a small cinema. Managers maintain movies and their sessions. Customers buy tickets, watch the movie with a ticket, and see their watch history.

Repository: https://github.com/Sedra222/movie-task

- [Overview](#overview)
- [Getting started](#getting-started)
- [Environment variables](#environment-variables)
- [API](#api)
- [Business rules](#business-rules)
- [Assumptions](#assumptions)
- [Design decisions](#design-decisions)
- [Testing](#testing)
- [Challenges and limitations](#challenges-and-limitations)
- [Project structure](#project-structure)

## Overview

**Stack:** NestJS 12, TypeScript (strict), TypeORM with SQLite (`better-sqlite3`), JWT bearer tokens (`@nestjs/jwt`), Zod for environment validation, `class-validator` for request bodies, Vitest and Supertest for tests, and Swagger (`@nestjs/swagger`) for the API docs. The project is ESM only.

The code follows a DDD layout with one folder per bounded context:

| Module      | What it owns                                                                                     |
| ----------- | ------------------------------------------------------------------------------------------------ |
| `identity`  | Users, roles, registration, login, JWT, the global auth and role guards, the manager seed        |
| `catalog`   | Movies and their sessions (date, time slot, room), listing, filters and sorting                  |
| `ticketing` | Tickets, watching a movie, "my tickets" and watch history                                        |
| `shared`    | Domain error types, the clock, request ids, logging, the error filter, pagination, rate limiting |

Each context has four layers:

- `domain`: plain TypeScript entities, value objects, rules and repository interfaces. It has no Nest or TypeORM imports.
- `application`: one service per context, which runs the use cases.
- `infrastructure`: TypeORM entities, mappers and repository implementations.
- `presentation`: controllers and DTOs.

## Getting started

I tested these steps in Windows CMD on a fresh clone. They work the same in PowerShell, except that you use `Copy-Item` instead of `copy`. On macOS or Linux, use `cp`.

**Requirements:** Node.js 22 (the version CI uses) and npm 10. You don't need a database server, because SQLite is a file.

```bat
git clone https://github.com/Sedra222/movie-task.git
cd movie-task

:: Install exactly what package-lock.json pins. .npmrc sets
:: legacy-peer-deps=true, because some Nest packages still declare older
:: peer ranges. Keep that file. See below for why --ignore-scripts.
npm ci --ignore-scripts

:: Set up the git hooks (lint-staged on commit), which --ignore-scripts skipped.
npm run prepare

:: Create your local config. Before using it for anything real, change
:: JWT_SECRET and SEED_MANAGER_PASSWORD.
copy .env.example .env

:: Build, then create the tables in data/movies.sqlite.
npm run migration:run

:: Create the first manager (SEED_MANAGER_* in .env). It is safe to run again.
npm run seed

:: Start in watch mode on http://localhost:3000
npm run start:dev
```

**Why `--ignore-scripts`:** `better-sqlite3` ships a prebuilt binary for each platform (`prebuilds/win32-x64.node` and others) and loads it at runtime. However, the package also contains a `binding.gyp`, so a plain `npm install` runs `node-gyp rebuild`. That compile step needs Python and the Visual Studio C++ build tools, and it fails on a Windows machine without them. Skipping install scripts skips that step. The only other install scripts in the tree are `@swc/core`'s check (its binary comes from an optional dependency), `@scarf/scarf` (usage analytics) and `fsevents` (macOS only), so nothing else is lost. If you have the build tools, or you're on Linux or macOS, a plain `npm install` also works.

`npm run start:dev` also applies any pending migrations on startup, so `migration:run` is only strictly needed the first time or when you want to see what ran.

Open **http://localhost:3000/api/docs** for Swagger UI. The raw OpenAPI JSON is at `/api/docs-json`. To call protected routes:

1. Open `POST /auth/login`, click **Try it out**, and send the seeded manager, for example `{ "username": "manager", "password": "change-me-please" }` with the values from `.env`.
2. Copy `accessToken` from the response.
3. Click **Authorize** at the top of the page, paste the token (without `Bearer `), and click **Authorize**.

You are now the manager and can create movies and sessions. To try the customer side, register a new user with `POST /auth/register`, log in as that user, and authorize again with the new token.

Other scripts:

| Script                                                       | What it does                             |
| ------------------------------------------------------------ | ---------------------------------------- |
| `npm run build`                                              | Compile to `dist/`                       |
| `npm run start:prod`                                         | Run the compiled app (`node dist/main`)  |
| `npm run lint` / `npm run lint:check`                        | ESLint with or without `--fix`           |
| `npm test`                                                   | Unit tests                               |
| `npm run test:e2e`                                           | End-to-end tests                         |
| `npm run test:cov`                                           | Unit tests with coverage                 |
| `npm run migration:generate -- src/database/migrations/Name` | Generate a migration from entity changes |
| `npm run migration:revert`                                   | Undo the last migration                  |

## Environment variables

The app validates these at startup with Zod (`src/config/env.schema.ts`). It refuses to start if a required value is missing or a value is invalid.

| Variable                | Required           | Default                        | Rule                                                                                                 |
| ----------------------- | ------------------ | ------------------------------ | ---------------------------------------------------------------------------------------------------- |
| `NODE_ENV`              | no                 | `development`                  | `development`, `production` or `test`                                                                |
| `PORT`                  | no                 | `3000`                         | Integer from 1 to 65535                                                                              |
| `DB_PATH`               | no                 | `data/movies.sqlite`           | Path of the SQLite file (the folder is created if missing), or `:memory:`                            |
| `JWT_SECRET`            | **yes**            | none                           | At least 32 characters                                                                               |
| `JWT_EXPIRES_IN`        | no                 | `1h`                           | Seconds, or a number followed by `s`, `m`, `h` or `d` (`900`, `15m`, `7d`)                           |
| `APP_TIMEZONE`          | no                 | `UTC`                          | A valid IANA time zone, such as `Asia/Damascus`. Session dates and time slots are read in this zone. |
| `THROTTLE_TTL_MS`       | no                 | `60000`                        | Positive integer, the rate limit window in milliseconds                                              |
| `THROTTLE_LIMIT`        | no                 | `100`                          | Positive integer, the number of requests per window per client                                       |
| `CORS_ORIGINS`          | no                 | empty (no cross-origin access) | Comma-separated list of allowed origins                                                              |
| `SEED_MANAGER_USERNAME` | for `npm run seed` | none                           | 3 to 30 letters, digits or `_`                                                                       |
| `SEED_MANAGER_PASSWORD` | for `npm run seed` | none                           | 8 to 72 characters                                                                                   |
| `SEED_MANAGER_AGE`      | for `npm run seed` | none                           | Integer from 1 to 120                                                                                |

`.env.example` lists every variable with placeholder values. `.env` is git-ignored.

## API

Every route except `/auth/*` needs `Authorization: Bearer <accessToken>`. Role names are `MANAGER` and `CUSTOMER`. "Any" means any signed-in user.

| Method | Path                                   | Role     | Description                                                                                                                                                                                                                                                                       |
| ------ | -------------------------------------- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| POST   | `/auth/register`                       | public   | Create an account. Always a CUSTOMER. Returns 201.                                                                                                                                                                                                                                |
| POST   | `/auth/login`                          | public   | Exchange username and password for an access token. Returns 200.                                                                                                                                                                                                                  |
| GET    | `/users/me`                            | any      | The signed-in user                                                                                                                                                                                                                                                                |
| GET    | `/movies`                              | any      | Paginated list of movies, each with its upcoming sessions. Filters: `name` (substring), `ageRestriction`, `maxAgeRestriction`, `sessionDate`, `eligibleOnly`. Sort: `sortBy` = `name`, `ageRestriction` or `createdAt`, and `order` = `ASC` or `DESC` (default `createdAt DESC`). |
| GET    | `/movies/:id`                          | any      | One movie with its upcoming sessions                                                                                                                                                                                                                                              |
| POST   | `/movies`                              | MANAGER  | Create a movie, optionally with up to 50 sessions in the same request. Returns 201.                                                                                                                                                                                               |
| PATCH  | `/movies/:id`                          | MANAGER  | Change the name and/or age restriction                                                                                                                                                                                                                                            |
| DELETE | `/movies/:id`                          | MANAGER  | Soft-delete the movie and its sessions. Returns 204.                                                                                                                                                                                                                              |
| GET    | `/movies/:movieId/sessions`            | any      | A movie's sessions. Only upcoming ones, unless `includePast=true`.                                                                                                                                                                                                                |
| POST   | `/movies/:movieId/sessions`            | MANAGER  | Add a session. Returns 201.                                                                                                                                                                                                                                                       |
| PATCH  | `/movies/:movieId/sessions/:sessionId` | MANAGER  | Change the date, time slot or room                                                                                                                                                                                                                                                |
| DELETE | `/movies/:movieId/sessions/:sessionId` | MANAGER  | Soft-delete a session. Returns 204.                                                                                                                                                                                                                                               |
| POST   | `/me/tickets`                          | CUSTOMER | Buy a ticket: `{ "sessionId": "..." }`. Returns 201.                                                                                                                                                                                                                              |
| GET    | `/me/tickets`                          | CUSTOMER | My tickets, paginated, optionally `?status=valid\|used\|expired`                                                                                                                                                                                                                  |
| POST   | `/me/watch-history`                    | CUSTOMER | Watch a movie with one of my tickets: `{ "ticketId": "..." }`. Returns 201.                                                                                                                                                                                                       |
| GET    | `/me/watch-history`                    | CUSTOMER | Movies I watched, most recent first, paginated                                                                                                                                                                                                                                    |

A session has a `date` (`YYYY-MM-DD`), a `timeSlot` and a `roomNumber` (an integer of 1 or more). The time slot is one of `10:00-12:00`, `12:00-14:00`, `14:00-16:00`, `16:00-18:00`, `18:00-20:00`, `20:00-22:00` or `22:00-00:00`. Responses also include the computed `startsAt` and `endsAt` as UTC timestamps.

**Pagination.** List endpoints take `page` (from 1, default 1) and `limit` (1 to 100, default 20), and return:

```json
{ "items": [], "meta": { "page": 1, "limit": 20, "total": 0 } }
```

**Errors.** Every error, whether from validation, auth, a business rule or an unexpected failure, has the same body:

```json
{
  "statusCode": 409,
  "error": "Conflict",
  "code": "TICKET_ALREADY_OWNED",
  "message": "You already have a ticket for this session",
  "path": "/me/tickets",
  "timestamp": "2026-12-09T10:15:30.000Z",
  "requestId": "3f2c9a1e-7b4d-4c8e-9a6f-1d2e3f4a5b6c"
}
```

`code` is stable, so clients should match on it rather than on `message`. For validation errors (400, `VALIDATION_FAILED`), `message` is a list of the failing fields. `requestId` is also returned in the `X-Request-Id` response header and appears in the logs.

| Status | Meaning                                                                                                                                                                         |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 400    | Invalid body, query or path parameter. Unknown body fields are rejected too, so sending `role` at registration fails.                                                           |
| 401    | No token, a bad or expired token, or wrong login credentials (`INVALID_CREDENTIALS`, the same answer for an unknown user and a wrong password)                                  |
| 403    | Wrong role, or too young for the movie (`AGE_RESTRICTED`)                                                                                                                       |
| 404    | Unknown, deleted, or not yours (`MOVIE_NOT_FOUND`, `SESSION_NOT_FOUND`, `TICKET_NOT_FOUND`)                                                                                     |
| 409    | Conflicts with current state (`USERNAME_TAKEN`, `TICKET_ALREADY_OWNED`, `TICKET_ALREADY_USED`, `MOVIE_HAS_ACTIVE_TICKETS`, `SESSION_HAS_ACTIVE_TICKETS`, `SESSION_HAS_TICKETS`) |
| 422    | Valid input that breaks a business rule (`SESSION_IN_PAST`, `SESSION_STARTED`, `TICKET_EXPIRED`)                                                                                |
| 429    | Rate limit exceeded                                                                                                                                                             |

## Business rules

- Registration always creates a CUSTOMER. The only way to get a MANAGER is the seed script.
- Usernames are unique, 3 to 30 characters, letters, digits and `_`. Ages are 1 to 120.
- A movie's age restriction is a whole number from 0 to 21. A user may buy or watch it if `user.age >= ageRestriction`. The check runs when buying and again when watching, using the age stored in the database, not a token claim.
- Sessions can only be created in, or moved to, the future (date plus time slot in `APP_TIMEZONE`). The `22:00-00:00` slot ends at midnight the next day.
- Movie lists and movie details show only sessions that haven't ended. Deleted movies and sessions disappear from all catalog reads.
- A customer can hold one ticket per session. There are no seats or capacity.
- Tickets can be bought only before the session starts (`SESSION_STARTED`).
- A ticket is **valid** if it is unused, its session hasn't ended, and neither the movie nor the session is deleted. It is **used** after watching. Otherwise it is **expired**.
- Watching is allowed with a valid ticket of your own, up to the end of the session. A ticket can be watched once. Two concurrent requests with the same ticket cannot both succeed.
- Watch history is the list of used tickets, most recent first. It still shows the movie and session if they were deleted later.
- A movie can't be deleted while it has unused tickets for sessions that haven't ended (`MOVIE_HAS_ACTIVE_TICKETS`). The same goes for a session (`SESSION_HAS_ACTIVE_TICKETS`).
- A session can't be changed once any ticket was sold for it (`SESSION_HAS_TICKETS`), because that would change what customers paid for.
- `/auth/register` and `/auth/login` allow 5 requests a minute per client. All other routes use `THROTTLE_LIMIT` per `THROTTLE_TTL_MS`.

## Assumptions

The task description left several points open. This is what I decided and implemented:

1. **Who becomes a manager:** not through the API. `npm run seed` creates the first manager from `SEED_MANAGER_*`.
2. **"All users can list movies":** this means registered users, so listing requires a token.
3. **"Available movies":** movies that aren't deleted, each with its upcoming sessions only.
4. **Age restriction:** `user.age >= movie.ageRestriction`, checked when buying and again when watching.
5. **Seats and capacity:** neither is modelled. One ticket per customer per session.
6. **"Watch":** a state change. It sets `watchedAt` on the ticket, and watch history is the list of watched tickets, not a separate table.
7. **Time zone:** sessions are local times in `APP_TIMEZONE` (default `UTC`). Start and end instants are computed from `date` and `timeSlot`, with daylight saving handled through `Intl`.
8. **Deleting things customers depend on:** soft delete, so history survives. It is refused with 409 while unused, still-usable tickets exist.
9. **Editing a session after tickets were sold:** refused with 409.
10. **Buying after a session started:** refused with 422.
11. **Rooms:** `roomNumber` is a plain integer of 1 or more. There is no Room entity, because the task defines no room attributes.
12. **Sessions in the past:** a manager can't create one or move one into the past.

## Design decisions

**Approach.** Before writing code, I wrote a plan covering:

- the requirements
- every open question in the task with the answer I chose (the [Assumptions](#assumptions) above)
- the database schema
- the module layout
- the API
- an order of work

I then built the project in phases:

1. setup
2. the shared layer
3. identity
4. catalog
5. ticketing
6. documentation

Each phase came with its own unit and e2e tests and ended with a passing CI run and a commit. Where the code had to differ from the plan, I wrote down what changed and why in [docs/DECISIONS.md](docs/DECISIONS.md).

That file records every decision with its reasoning, grouped by topic. These are the main ones:

- **SQLite instead of PostgreSQL.** My plan said PostgreSQL. Docker wasn't available on my machine and the deadline was short. SQLite needs no server, and the tests run against an in-memory database, so `npm test` needs nothing installed. TypeORM hides most of the dialect, so moving to PostgreSQL means a new connection config and regenerated migrations. `synchronize` is off: the schema comes only from migrations, and the app applies pending ones at startup.

- **Modules talk through application services, not each other's repositories.** Ticketing needs the session's times and the movie's age restriction. It gets them from `CatalogService`, and it gets the buyer's age from `IdentityService`. No module reads another module's tables, so each context's rules stay in one place.

- **The `ActiveTicketsChecker` port, and how I avoided a module cycle.** Catalog must refuse to delete a movie or session that still has unused tickets, but tickets belong to Ticketing, which already depends on Catalog. Catalog therefore declares a small port in its own domain: `hasUnusedTickets(sessionIds)` and `hasTickets(sessionId)`. Ticketing implements it in a separate `TicketActivityModule` that only needs the tickets table. The dependency graph is Ticketing → Catalog → TicketActivity, so there is no cycle and no `forwardRef`.

- **Ticket status is derived, not stored.** `valid`, `used` and `expired` are computed from `watchedAt`, the session's end time and the deleted flags at read time. A stored status would go stale when a session ends or a manager deletes a movie, and a job would be needed to fix it.

- **Passwords use Node's built-in `scrypt`, not bcrypt.** `scrypt` is built into Node, so there is no extra dependency and no native add-on to compile. The cost is N=2^17, r=8, p=1, with a random salt, compared with `timingSafeEqual`. Each stored hash carries its own parameters, so the cost can be raised later without breaking old hashes. Login also hashes against a dummy value when the user doesn't exist, so response time doesn't reveal which usernames are registered.

- **The auth guard loads the user from the database on every request.** The token only identifies the user. Role and age come from the database, so a changed role or a deleted user takes effect immediately rather than when the token expires. It costs one indexed lookup per request.

- **Database constraints are a second line of defense.** The domain checks every rule first, but the schema enforces the important ones as well:
  - unique usernames
  - one ticket per user per session (`UNIQUE(user_id, session_id)`)
  - `CHECK` constraints on ages, age restrictions and room numbers
  - foreign keys with `ON DELETE RESTRICT`

  Watching uses a conditional `UPDATE ... WHERE watched_at IS NULL` and checks the affected row count. When two requests race, the database decides, and the loser gets a clean 409 rather than a 500.

- **Domain errors map to HTTP in one place.** The domain throws typed errors (`NotFoundError`, `ConflictError`, `BusinessRuleError` and so on), each with a stable `code`. A single exception filter turns them into the error body shown above.

- **The clock is injected.** Services read the time from a `Clock` port, so tests fix the time and can check "session started" and "session ended" without waiting or mocking `Date`.

## Testing

```bat
npm run lint:check
npx tsc --noEmit
npm test
npm run test:e2e
```

- **Unit tests** (`src/**/*.spec.ts`, next to the code): domain rules, value objects, services with in-memory fakes, and the TypeORM repositories against an in-memory SQLite database. Currently **23 files, 236 tests**.
- **End-to-end tests** (`test/*.e2e-spec.ts`): the real app over HTTP with Supertest. They cover auth and roles, the movie and session API, buying and watching, the error format, security headers and Swagger. Each test builds a fresh app with an in-memory database and a fixed clock. Currently **6 files, 46 tests**.

Tests set `DB_PATH=:memory:`, so they never touch `data/movies.sqlite`. CI (`.github/workflows/ci.yml`) runs lint, unit tests, e2e tests and the build on Node 22 for every push and pull request.

## Challenges and limitations

- **Buying a ticket is not one database transaction.** The session check (Catalog) and the ticket insert (Ticketing) are separate calls. If a manager deletes the session at the same moment, a ticket can end up on a just-deleted session. The foreign key keeps the data consistent and the ticket shows as expired, and SQLite's single writer makes the window very small. Closing it fully would need a unit of work shared across contexts, which I decided wasn't worth it here.
- **"My tickets" is filtered and paginated in memory.** Ticket status depends on catalog data (session times, deleted flags), which Ticketing can't join without reading Catalog's tables. I load the user's tickets, compute statuses, and then filter and page. This is fine for one customer's tickets, but wouldn't scale to very large histories.
- **SQLite limits.**
  - The `name` filter uses `LIKE`, which ignores case only for ASCII letters.
  - SQLite allows one writer at a time.
  - Generated migrations needed hand-editing, because TypeORM rebuilds tables to add foreign keys in SQLite.
  - Applying migrations at startup is safe only with a single instance.
  - On Windows without C++ build tools, a plain `npm install` fails. `better-sqlite3` tries to compile even though it ships prebuilt binaries, so I install with `--ignore-scripts` (see [Getting started](#getting-started)). CI runs on Linux, where the compile succeeds, so it didn't catch this. I only found it by following the README on a clean clone.
- **The circular dependency between Catalog and Ticketing** took the most design work. The solution is described under [Design decisions](#design-decisions).
- **Optional features I did not build:**
  - Bulk add and delete of movies. Creating a movie with up to 50 sessions in one request is the only bulk operation.
  - Preventing two sessions from being booked in the same room at the same time.
  - Automatic deployment.

  Sorting and filtering of the movie list are done.

- **Not included:** refresh tokens, logout or token revocation (tokens stay valid until `JWT_EXPIRES_IN`), payments, and a health endpoint.

## Project structure

```text
.
├── .github/workflows/ci.yml      lint, unit, e2e and build on Node 22
├── docs/
│   └── DECISIONS.md              design decisions and their reasons, by topic
├── src/
│   ├── main.ts                   creates the app, Swagger, listens on PORT
│   ├── app.module.ts             root module
│   ├── app.setup.ts              helmet, CORS, body limit, validation, filters
│   ├── config/                   env schema, TypeORM config and CLI data source, Swagger
│   ├── database/
│   │   ├── migrations/           CreateUsers, CreateCatalog, CreateTickets
│   │   └── seeds/                seed-manager.ts
│   ├── shared/
│   │   ├── domain/               DomainError family, Clock port, zoned time
│   │   └── infrastructure/       filters, request id, logging, pagination, throttling, Swagger types
│   └── modules/
│       ├── identity/             domain / application / infrastructure / presentation
│       ├── catalog/              same layers
│       └── ticketing/            same layers, plus TicketActivityModule
├── test/                         e2e specs, plus helpers/ (test app and fakes)
├── .env.example
└── .npmrc                        legacy-peer-deps=true
```
