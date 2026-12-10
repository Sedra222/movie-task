import type { TestingModule } from '@nestjs/testing';
import { Test } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { AppModule } from '../../../app.module.js';
import {
  ACTIVE_TICKETS_CHECKER,
  type ActiveTicketsChecker,
} from '../../catalog/application/active-tickets-checker.js';
import { CatalogService } from '../../catalog/application/catalog.service.js';
import { IdentityService } from '../../identity/application/identity.service.js';
import { PASSWORD_HASHER } from '../../identity/application/password-hasher.js';
import { ScryptPasswordHasher } from '../../identity/infrastructure/scrypt-password-hasher.js';
import { Ticket } from '../domain/ticket.js';
import {
  TICKET_REPOSITORY,
  type TicketRepository,
} from '../domain/ticket.repository.js';
import { TicketAlreadyOwnedError } from '../domain/ticketing.errors.js';
import { TypeOrmActiveTicketsChecker } from './typeorm-active-tickets.checker.js';
import { TypeOrmTicketRepository } from './typeorm-ticket.repository.js';

// Against the in-memory SQLite database built by the real migrations, so it
// also checks the migration, the foreign keys and the unique index.
describe('TypeOrmTicketRepository and TypeOrmActiveTicketsChecker', () => {
  const NOW = new Date('2026-12-09T10:00:00.000Z');
  const SCREENING = {
    startsAt: new Date('2099-01-01T10:00:00.000Z'),
    endsAt: new Date('2099-01-01T12:00:00.000Z'),
    ageRestriction: 0,
    available: true,
  };
  let moduleRef: TestingModule;
  let tickets: TicketRepository;
  let checker: ActiveTicketsChecker;
  let userId: string;
  let otherUserId: string;
  let sessionIds: string[];

  beforeEach(async () => {
    moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PASSWORD_HASHER)
      .useValue(new ScryptPasswordHasher({ logN: 10, r: 8, p: 1 }))
      .compile();
    tickets = moduleRef.get<TicketRepository>(TICKET_REPOSITORY);
    checker = moduleRef.get<ActiveTicketsChecker>(ACTIVE_TICKETS_CHECKER, {
      strict: false,
    });

    const identity = moduleRef.get(IdentityService);
    userId = (
      await identity.register({
        username: 'alice',
        password: 'password1',
        age: 30,
      })
    ).id;
    otherUserId = (
      await identity.register({
        username: 'bob',
        password: 'password1',
        age: 30,
      })
    ).id;
    const { sessions } = await moduleRef.get(CatalogService).createMovie({
      name: 'Arrival',
      sessions: [
        { date: '2099-01-01', timeSlot: '10:00-12:00', roomNumber: 1 },
        { date: '2099-01-01', timeSlot: '12:00-14:00', roomNumber: 1 },
      ],
    });
    sessionIds = sessions.map((s) => s.session.id);
  });

  afterEach(async () => {
    await moduleRef.close();
  });

  function buy(user = userId, sessionId = sessionIds[0], now = NOW): Ticket {
    return Ticket.purchase({
      userId: user,
      sessionId,
      buyerAge: 30,
      screening: SCREENING,
      now,
    });
  }

  it('binds the tokens to the TypeORM implementations', () => {
    expect(tickets).toBeInstanceOf(TypeOrmTicketRepository);
    expect(checker).toBeInstanceOf(TypeOrmActiveTicketsChecker);
  });

  it('inserts and loads a ticket', async () => {
    const ticket = buy();
    await tickets.insert(ticket);

    expect(await tickets.findById(ticket.id)).toEqual(ticket);
    expect(await tickets.existsForUserAndSession(userId, sessionIds[0])).toBe(
      true,
    );
    expect(
      await tickets.existsForUserAndSession(otherUserId, sessionIds[0]),
    ).toBe(false);
  });

  it('turns the unique (user, session) index into TICKET_ALREADY_OWNED', async () => {
    await tickets.insert(buy());

    await expect(tickets.insert(buy())).rejects.toThrow(
      TicketAlreadyOwnedError,
    );
  });

  it('refuses tickets for unknown users or sessions (foreign keys)', async () => {
    const unknown = '0b6f8a4e-3c1d-4f2a-9e7b-5d4c3b2a1f00';

    await expect(tickets.insert(buy(unknown))).rejects.toThrow(
      'FOREIGN KEY constraint failed',
    );
    await expect(tickets.insert(buy(userId, unknown))).rejects.toThrow(
      'FOREIGN KEY constraint failed',
    );
  });

  it('marks a ticket watched only once, even with a stale copy', async () => {
    const ticket = buy();
    await tickets.insert(ticket);
    const first = (await tickets.findById(ticket.id))!;
    const stale = (await tickets.findById(ticket.id))!;
    const watchedAt = new Date('2099-01-01T11:00:00.000Z');
    first.watch({ viewerAge: 30, screening: SCREENING, now: watchedAt });
    stale.watch({ viewerAge: 30, screening: SCREENING, now: watchedAt });

    expect(await tickets.markWatched(first)).toBe(true);
    expect(await tickets.markWatched(stale)).toBe(false);
    expect((await tickets.findById(ticket.id))?.watchedAt).toEqual(watchedAt);
  });

  it("lists a user's tickets and watch history, newest first", async () => {
    const older = buy(userId, sessionIds[0], NOW);
    const newer = buy(userId, sessionIds[1], new Date(NOW.getTime() + 1000));
    await tickets.insert(older);
    await tickets.insert(newer);
    await tickets.insert(buy(otherUserId));
    for (const [ticket, at] of [
      [older, '2099-01-01T11:30:00.000Z'],
      [newer, '2099-01-01T11:00:00.000Z'],
    ] as const) {
      ticket.watch({ viewerAge: 30, screening: SCREENING, now: new Date(at) });
      await tickets.markWatched(ticket);
    }

    expect((await tickets.findAllByUser(userId)).map((t) => t.id)).toEqual([
      newer.id,
      older.id,
    ]);
    const history = await tickets.findWatchedByUser(userId, {
      offset: 0,
      limit: 1,
    });
    expect(history.total).toBe(2);
    expect(history.items.map((t) => t.id)).toEqual([older.id]);
  });

  it('answers the catalog checks from the tickets table', async () => {
    expect(await checker.hasUnusedTickets(sessionIds)).toBe(false);
    expect(await checker.hasUnusedTickets([])).toBe(false);

    const ticket = buy();
    await tickets.insert(ticket);
    expect(await checker.hasUnusedTickets(sessionIds)).toBe(true);
    expect(await checker.hasUnusedTickets([sessionIds[1]])).toBe(false);
    expect(await checker.hasTickets(sessionIds[0])).toBe(true);
    expect(await checker.hasTickets(sessionIds[1])).toBe(false);

    ticket.watch({ viewerAge: 30, screening: SCREENING, now: NOW });
    await tickets.markWatched(ticket);
    expect(await checker.hasUnusedTickets(sessionIds)).toBe(false);
    expect(await checker.hasTickets(sessionIds[0])).toBe(true);
  });

  it('keeps sessions with tickets from being hard-deleted (RESTRICT)', async () => {
    await tickets.insert(buy());

    await expect(
      moduleRef
        .get(DataSource)
        .query(`DELETE FROM "sessions" WHERE id = ?`, [sessionIds[0]]),
    ).rejects.toThrow('FOREIGN KEY constraint failed');
  });
});
