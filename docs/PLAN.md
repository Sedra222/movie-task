# Movie Management System: NestJS Implementation Blueprint

## 0. Ambiguities and assumptions

| # | Ambiguity in the PDF | Decision |
|---|---|---|
| A1 | Who can become a manager? | Public registration always creates a **CUSTOMER**. Managers are created by a seed script that reads `SEED_MANAGER_*` from env. |
| A2 | Does "all users can list movies" include anonymous visitors? | No. "Users" means registered users, so a valid JWT is required. |
| A3 | What does "available movies" mean? | Movies that aren't deleted. Each one is returned with its **upcoming** sessions only. |
| A4 | How does the age restriction work? | `user.age >= movie.ageRestriction`. It's checked when buying **and** again when watching. |
| A5 | Seats or capacity? | Neither is mentioned, so there's no capacity and no seat numbers. A customer can hold **one ticket per session**. |
| A6 | What makes a ticket "valid"? | It belongs to the caller, hasn't been used, the session hasn't ended, and the movie and session aren't deleted. |
| A7 | What does "watch" mean in an API? | It's a state change: the ticket gets `watchedAt` set and becomes used. Watch history is the list of used tickets, so there's no separate table. |
| A8 | Time zone for sessions? | `APP_TIMEZONE` env (default `UTC`). A session's start and end come from `date` + `timeSlot`. The 22:00–00:00 slot ends at 00:00 the next day. |
| A9 | Deleting movies or sessions that customers already used or bought? | **Soft delete**, so watch history survives. Returns **409** if unused tickets exist for sessions that haven't ended. |
| A10 | Editing a session after tickets were sold? | Blocked with **409**. |
| A11 | Buying a ticket after the session started? | Rejected. Tickets can be bought only before the session starts. |
| A12 | Room model? | `roomNumber` is a plain integer ≥ 1. There's no Room entity because the PDF doesn't define room attributes. |
| A13 | Can a manager create a session in the past? | No. The date and slot must be in the future. |
| A14 | Heroku (named in the optional deploy feature) has no free tier anymore. | Use **Render** (Docker + managed Postgres) instead. Railway or Fly.io would also work. |

---

## 1. Requirements

**Mandatory (M)**
- M1: Register and log in with username, password and age. Two roles: MANAGER and CUSTOMER.
- M2: Managers can create, update and delete movies. A movie has a name, an age restriction and multiple sessions. A session has a date, a time slot (fixed: 10–12, 12–14, …, 22–00) and a room number.
- M3: Every authenticated user can list movies.
- M4: Customers can buy a ticket for a session.
- M5: Customers can watch a movie if they hold a valid ticket.
- M6: Customers can view their watch history.
- M7: Unit tests and E2E tests.
- Technical: Node ≥14, NestJS, DDD structure, any database, DTO validation, middleware/guards/interceptors/modules, REST naming, error handling, public GitHub repo, Swagger, authentication and security.
- Deliverables: README, `.env` setup (an `.env.example`), API docs, controller/service/repository separation, and a write-up of approach, decisions and challenges.

**Optional (O)** — built in a separate phase
- O1: Bulk add and bulk delete of movies.
- O2: Room double-booking check.
- O3: Sorting and filtering of movie listings.
- O4: Automatic deployment from GitHub.

---

## 2. Tech stack

| Concern | Choice | Why |
|---|---|---|
| Runtime | Node 22 LTS, TypeScript strict | Meets ≥14 |
| Framework | Current stable NestJS, `@nestjs/config` | Required |
| Database | PostgreSQL 16 (Docker Compose) | Relational data, partial unique indexes, transactions |
| ORM | TypeORM + **migrations** (`synchronize: false`) | First-class Nest integration, repository pattern |
| Auth | `@nestjs/jwt` + `passport-jwt`, `bcrypt` | Stateless access token, 1-hour expiry, no refresh tokens |
| Validation | `class-validator`, `class-transformer`, Joi for env | DTO validation is required |
| Docs | `@nestjs/swagger` + CLI plugin, served at `/api/docs` with bearer auth | Required |
| Security | `helmet`, `@nestjs/throttler`, CORS | |
| Logging | Nest `Logger` + request ID | |
| Testing | Jest, `supertest`, a dedicated Postgres test DB | |
| Quality | ESLint, Prettier, Husky + lint-staged | |
| CI/CD | GitHub Actions (lint, unit, e2e, build), Render deploy hook | |

---

## 3. Database (ERD)

```
users 1───N tickets N───1 sessions N───1 movies
```

**users**
- `id` uuid PK
- `username` varchar(30) **UNIQUE**, stored lowercase
- `password_hash` varchar(100) NOT NULL
- `age` smallint NOT NULL, CHECK 1–120
- `role` enum(`MANAGER`,`CUSTOMER`) NOT NULL, default `CUSTOMER`
- `created_at`, `updated_at` timestamptz

**movies**
- `id` uuid PK
- `name` varchar(200) NOT NULL
- `age_restriction` smallint NOT NULL, default 0, CHECK 0–21
- `created_at`, `updated_at`, `deleted_at` (soft delete)
- Indexes: `name`, `age_restriction` (these support O3)

**sessions**
- `id` uuid PK
- `movie_id` FK → movies, ON DELETE RESTRICT, NOT NULL
- `date` date NOT NULL
- `time_slot` enum(`10:00-12:00` … `22:00-00:00`) NOT NULL
- `room_number` smallint NOT NULL, CHECK ≥ 1
- `created_at`, `updated_at`, `deleted_at`
- Indexes: `movie_id`, `date`
- O2: partial **UNIQUE**(`room_number`,`date`,`time_slot`) WHERE `deleted_at IS NULL`

**tickets**
- `id` uuid PK
- `user_id` FK → users, RESTRICT
- `session_id` FK → sessions, RESTRICT
- `purchased_at` timestamptz NOT NULL
- `watched_at` timestamptz NULL (NULL means unused)
- **UNIQUE**(`user_id`,`session_id`)
- Index (`user_id`,`watched_at`) for watch-history queries

---

## 4. Architecture (DDD)

**Bounded contexts, one Nest module each**
- **Identity**: User aggregate, registration, login, JWT strategy.
- **Catalog**: Movie aggregate root, which owns its Session entities.
- **Ticketing**: Ticket aggregate. Buying, watching and history all live here.

**Layers inside each module**
- **domain/**: plain TypeScript entities with behaviour (for example `Movie.addSession()`, `Ticket.watch(now)`, `Session.startsAt/endsAt`). Also value objects (`TimeSlot`, `Age`), the repository interface plus an injection token, and domain errors. No Nest or TypeORM imports.
- **application/**: **one service per module**, plus DTOs (input) and response models (output). Transactions are coordinated here.
- **infrastructure/**: TypeORM ORM entities, a mapper (ORM ↔ domain), and the repository implementation. Identity also holds the JWT strategy here.
- **presentation/**: controllers only. They map HTTP to service calls.

**Dependencies between contexts**
- Ticketing calls `CatalogService.getSessionForPurchase(id)` and `IdentityService.findById(id)`, which their modules export.
- No context imports another context's repository.

**Folder layout**
```
src/
  main.ts, app.module.ts
  config/            env schema (Joi), typeorm config, data-source.ts
  database/          migrations/, seeds/
  shared/
    domain/          DomainError, Clock (interface)
    infrastructure/  SystemClock, filters/, interceptors/, middleware/,
                     guards/ (JwtAuthGuard, RolesGuard), decorators/
                     (@Public, @Roles, @CurrentUser), pagination dto
  modules/
    identity/{domain,application,infrastructure,presentation}
    catalog/{...}
    ticketing/{...}
test/                e2e specs, jest-e2e.json, helpers (factories, db reset)
```

**Required Nest building blocks**
- Middleware: `RequestIdMiddleware` adds an `x-request-id` header and puts it in the log context.
- Guards: global `JwtAuthGuard` (opt out with `@Public`) and `RolesGuard` (`@Roles`).
- Interceptors: `LoggingInterceptor` (method, path, status, duration) and `ClassSerializerInterceptor`.
- Pipes: global `ValidationPipe` and `ParseUUIDPipe`.
- Filters: `DomainExceptionFilter` and `QueryFailedFilter` (Postgres error 23505 → 409).

**Why there is a Clock abstraction:** "now" decides whether a session is upcoming, whether a ticket can be bought and whether it's still valid. Injecting the clock keeps those rules testable. It is the only extra abstraction in the design.

---

## 5. API

All routes require a JWT except those marked Public. Lists are paginated with `?page=1&limit=20` (max 100) and return `{ items, meta: { page, limit, total } }`.

**Auth and identity**

| Method | Path | Role | Body / query | Response |
|---|---|---|---|---|
| POST | `/auth/register` | Public | `RegisterDto {username (3–30, alphanumeric/_), password (8–72), age (int 1–120)}` | 201 `UserResponse` (no password) |
| POST | `/auth/login` | Public | `LoginDto {username, password}` | 200 `{accessToken, tokenType, expiresIn}` |
| GET | `/users/me` | Any | none | 200 `UserResponse` |

**Catalog**

| Method | Path | Role | Body / query | Response |
|---|---|---|---|---|
| GET | `/movies` | Any | `ListMoviesQueryDto` (pagination; O3 adds fields) | 200 page of `MovieResponse` with upcoming sessions |
| GET | `/movies/:id` | Any | none | 200 / 404 |
| POST | `/movies` | MANAGER | `CreateMovieDto {name (1–200), ageRestriction (0–21), sessions?: CreateSessionDto[]}` | 201 |
| PATCH | `/movies/:id` | MANAGER | `UpdateMovieDto` (partial name and ageRestriction) | 200 |
| DELETE | `/movies/:id` | MANAGER | none | 204 / 409 if active tickets |
| GET | `/movies/:id/sessions` | Any | `?includePast=false` | 200 |
| POST | `/movies/:id/sessions` | MANAGER | `CreateSessionDto {date (YYYY-MM-DD), timeSlot (enum), roomNumber (int ≥1)}` | 201 |
| PATCH | `/movies/:movieId/sessions/:sessionId` | MANAGER | `UpdateSessionDto` (partial) | 200 / 409 if tickets sold |
| DELETE | `/movies/:movieId/sessions/:sessionId` | MANAGER | none | 204 / 409 if active tickets |

**Ticketing**

| Method | Path | Role | Body / query | Response |
|---|---|---|---|---|
| POST | `/me/tickets` | CUSTOMER | `BuyTicketDto {sessionId: uuid}` | 201 `TicketResponse` |
| GET | `/me/tickets` | CUSTOMER | `?status=valid\|used\|expired` + pagination | 200 |
| POST | `/me/watch-history` | CUSTOMER | `WatchMovieDto {ticketId: uuid}` | 201 `WatchHistoryItem {movie, session, watchedAt}` |
| GET | `/me/watch-history` | CUSTOMER | pagination, newest first | 200 |

**Optional endpoints**
- `POST /movies/bulk` (MANAGER): `{movies: CreateMovieDto[]}`, 1–100 movies, all-or-nothing. Returns 201.
- `DELETE /movies?ids=uuid,uuid` (MANAGER): up to 100 ids, all-or-nothing. Returns 204, 404 if any id is missing, 409 if any has active tickets.
- O3 query parameters on `GET /movies`: `name` (ILIKE), `ageRestriction`, `maxAgeRestriction`, `sessionDate`, `eligibleOnly` (filters by the caller's age), `sortBy=name|ageRestriction|createdAt`, `order=ASC|DESC`. `sortBy` is checked against a whitelist.
- `GET /health` (Public, `@nestjs/terminus`) for deployment health checks.

Declare the bulk routes **before** the `:id` routes so they aren't captured as ids.

---

## 6. Business logic

**Roles**
- MANAGER: everything in Catalog, plus listing.
- CUSTOMER: listing plus all Ticketing endpoints.
- Calling an endpoint with the wrong role returns 403.

**TimeSlot value object**
- Seven constant slots, from `10:00-12:00` to `22:00-00:00`.
- `startsAt(date, tz)` and `endsAt(date, tz)`. The last slot ends at the next day's midnight.
- `GET /movies` exposes the slots through the Swagger enum.

**Sessions**
- The date and slot must be in the future when a session is created or updated.
- A session can't be edited once tickets are sold (A10).
- Upcoming means `endsAt > now`.

**Room conflicts (O2)**
- Domain check: the service queries `existsActive(room, date, slot, excludeId?)` and returns **409 `ROOM_DOUBLE_BOOKED`** if one exists.
- The partial unique index is the guarantee under concurrent requests.
- Duplicates inside the same create or bulk payload are also rejected.

**Buying a ticket** (one transaction)
1. The session exists and isn't deleted; otherwise 404.
2. `now < startsAt`; otherwise 422 `SESSION_STARTED`.
3. `user.age >= movie.ageRestriction`; otherwise 403 `AGE_RESTRICTED`.
4. The customer doesn't already hold a ticket for this session; otherwise 409 `TICKET_ALREADY_OWNED`. The unique constraint backs this up.
5. Save the ticket with `purchasedAt = now`.

**Watching**
1. The ticket exists **and belongs to the caller**; otherwise 404, so other users' ticket ids can't be probed.
2. `watchedAt` is null; otherwise 409 `TICKET_ALREADY_USED`.
3. The session and movie aren't deleted, and `now < endsAt`; otherwise 422 `TICKET_EXPIRED`.
4. The age check runs again.
5. Set `watchedAt = now` with `UPDATE … WHERE id=? AND watched_at IS NULL`. If no row changed, return 409 (this handles two requests racing).

**History**
- Tickets where `watched_at IS NOT NULL`, joined with session and movie including soft-deleted rows, newest first.

**Deletes**
- Soft delete. Blocked with 409 while unused tickets exist for sessions that haven't ended.
- Deleting a movie also soft-deletes its sessions, in one transaction.

**Error mapping** in `DomainExceptionFilter`:

| Error | Status |
|---|---|
| NotFound | 404 |
| AgeRestricted, Forbidden | 403 |
| Conflict (already owned, already used, double-booked, has active tickets) | 409 |
| Rule violation (past session, session started, ticket expired) | 422 |
| Validation | 400 |
| Bad credentials | 401 |

Every error has the same shape: `{statusCode, error, code, message, path, timestamp, requestId}`.

---

## 7. Security and validation

**Passwords and tokens**
- `bcrypt` with cost 12.
- Login always returns the same message, "Invalid credentials", so it can't be used to find out which usernames exist.
- JWT payload is `{sub, role}`. The secret (≥32 characters) and expiry come from env.
- The user is loaded on each request in the JWT strategy, so a deleted user's token stops working.

**Global guards**
- JWT is required by default and opted out with `@Public`.
- `@Roles` is enforced per route.

**Validation**
- `ValidationPipe({whitelist, forbidNonWhitelisted, transform})`.
- `ParseUUIDPipe` on every id.
- Nested DTOs use `@ValidateNested` + `@Type`, with an array size limit.
- Request body limit of 100 kB.

**Hardening**
- `helmet` and a CORS allowlist from env.
- Throttler: 100 requests/min globally, 5/min on `/auth/*`.
- `password_hash` is excluded from serialization.
- Stack traces are hidden when `NODE_ENV=production`.
- Queries are parameterized only. Sort fields come from a whitelist.
- The app checks env with Joi at startup and fails fast if anything is wrong. Commit `.env.example` and never `.env`.

---

## 8. Testing strategy

**Unit tests** (Jest, no database)
- Domain:
  - `TimeSlot` boundaries, including the midnight slot.
  - `Session` upcoming and ended logic.
  - `Movie` add/update session rules.
  - `Ticket.watch()` in every state.
  - Age checks.
- Application services:
  - Use in-memory repository fakes and a `FixedClock`.
  - Cover every success path and every error code listed in section 6.
- Infrastructure and presentation:
  - `RolesGuard` and the `@Public` path through `JwtAuthGuard`.
  - `DomainExceptionFilter` mapping.
  - Mappers.
  - DTO validation through `validate()`.
- Coverage target: **≥ 85%** on the domain and application layers.

**E2E tests** (Jest + supertest)
- Setup:
  - Run against real Postgres (`docker-compose.test.yml`).
  - Run migrations once and truncate tables before each test.
  - Override `Clock` with a `FixedClock` for time scenarios.
- Scenarios:
  1. Register and log in; duplicate username → 409; bad input → 400; wrong password → 401.
  2. Protected route with no token → 401.
  3. Customer creating a movie → 403.
  4. Manager movie and session CRUD, plus 404s and the 409 when tickets exist.
  5. Listing is paginated and only shows upcoming sessions.
  6. Buying a ticket: happy path; under age → 403; session started → 422; duplicate → 409.
  7. Watching: happy path; already used → 409; expired → 422; someone else's ticket → 404.
  8. Watch history shows watched movies in order, including a movie deleted afterwards.
  9. Optional features: bulk add with partial invalid input rolls back everything; bulk delete; double-booking → 409; filter and sort.
- CI: a GitHub Actions job with a Postgres service runs lint → unit → e2e → build on every push and PR.

---

## 9. Implementation roadmap

| Phase | Work | Depends on |
|---|---|---|
| **P0 Setup** | Nest CLI project, strict TS, ESLint/Prettier/Husky, Docker Compose (Postgres app + test DBs), config module + Joi, TypeORM data source and migration scripts, Swagger bootstrap, `.env.example`, CI skeleton | none |
| **P1 Shared** | `DomainError` family, Clock, `RequestIdMiddleware`, `LoggingInterceptor`, exception filters, `ValidationPipe`, helmet/CORS/throttler, pagination DTO, decorators | P0 |
| **P2 Identity** | User domain + migration, repository, register and login, JWT strategy, global guards, `GET /users/me`, manager seed script; unit + e2e tests | P1 |
| **P3 Catalog** | Movie and Session domain + migrations, `TimeSlot`, repository, movie and session CRUD, listing with upcoming sessions, soft delete; unit + e2e tests | P2 (needs roles) |
| **P4 Ticketing** | Ticket domain + migration, buy, watch, my tickets, history, row-count guard against races, the delete-blocking rule (wired back into Catalog); unit + e2e tests | P3 |
| **P5 Hardening** | Fill Swagger details (examples, error responses, bearer), check error codes, coverage pass, README (setup, env, scripts, endpoint summary, assumptions, decisions, challenges) | P4 |
| **P6 Optional** | O2 double-booking (partial index migration + domain check) → O1 bulk add/delete (transactions, reuses O2 checks) → O3 filter and sort → `/health`; tests for each | P5 (O1 after O2) |
| **P7 Deploy (O4)** | Multi-stage Dockerfile, Render service + Postgres, migrations run on release, Actions calls the deploy hook only after CI passes on `main`, live URL in README | P6 |

Write tests inside each phase rather than at the end. Each phase ends with a green CI run and a commit.

---

## 10. Final checklist

**Features**
- [ ] Register and log in with username, password and age; MANAGER and CUSTOMER roles (M1)
- [ ] Managers add, modify and delete movies (name, age restriction, multiple sessions) (M2)
- [ ] Sessions have date, constant time slot (10–12 … 22–00) and room number (M2)
- [ ] All users list available movies (M3)
- [ ] Customers buy a ticket for a session, with age restriction enforced (M4)
- [ ] Customers watch only with a valid ticket (M5)
- [ ] Customers view their watch history (M6)
- [ ] Unit tests and E2E tests, running in CI (M7)

**Technical**
- [ ] Node ≥14 and NestJS
- [ ] DDD layers per bounded context
- [ ] PostgreSQL with migrations
- [ ] DTO validation on every input
- [ ] Middleware, guards, interceptors and modules all used
- [ ] REST naming, correct status codes, consistent error format
- [ ] Swagger at `/api/docs`
- [ ] JWT authentication, role checks, helmet, throttling, hashed passwords
- [ ] Controller / service / repository separation

**Deliverables**
- [ ] Public GitHub repo
- [ ] Comprehensive README
- [ ] `.env.example`
- [ ] API docs
- [ ] Approach, decisions and challenges section, including the assumptions in section 0

**Optional**
- [ ] O1 bulk add and delete
- [ ] O2 no room double-booking
- [ ] O3 sort and filter listings
- [ ] O4 automatic deployment
