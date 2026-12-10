import { JwtService } from '@nestjs/jwt';
import { FakeActiveTicketsChecker } from '../../../../test/helpers/fakes/fake-active-tickets.checker.js';
import { FakePasswordHasher } from '../../../../test/helpers/fakes/fake-password-hasher.js';
import { FixedClock } from '../../../../test/helpers/fakes/fixed-clock.js';
import { InMemoryMovieRepository } from '../../../../test/helpers/fakes/in-memory-movie.repository.js';
import { InMemoryTicketRepository } from '../../../../test/helpers/fakes/in-memory-ticket.repository.js';
import { InMemoryUserRepository } from '../../../../test/helpers/fakes/in-memory-user.repository.js';
import { CatalogService } from '../../catalog/application/catalog.service.js';
import { SessionNotFoundError } from '../../catalog/domain/catalog.errors.js';
import { IdentityService } from '../../identity/application/identity.service.js';
import {
  AgeRestrictedError,
  SessionStartedError,
  TicketAlreadyOwnedError,
  TicketAlreadyUsedError,
  TicketExpiredError,
  TicketNotFoundError,
} from '../domain/ticketing.errors.js';
import { TicketingService } from './ticketing.service.js';

const NOW = new Date('2026-12-09T10:00:00.000Z');
const UNKNOWN_ID = '0b6f8a4e-3c1d-4f2a-9e7b-5d4c3b2a1f00';
// 18:00-20:00 UTC today.
const EVENING = { date: '2026-12-09', timeSlot: '18:00-20:00', roomNumber: 1 };
const DURING = new Date('2026-12-09T19:00:00.000Z');
const AFTER = new Date('2026-12-09T20:00:00.000Z');

describe('TicketingService', () => {
  let clock: FixedClock;
  let tickets: InMemoryTicketRepository;
  let catalog: CatalogService;
  let identity: IdentityService;
  let service: TicketingService;
  let adultId: string;
  let teenId: string;
  let sessionId: string;
  let movieId: string;

  beforeEach(async () => {
    clock = new FixedClock(NOW);
    tickets = new InMemoryTicketRepository();
    catalog = new CatalogService(
      new InMemoryMovieRepository(),
      new FakeActiveTicketsChecker(),
      clock,
      'UTC',
    );
    identity = new IdentityService(
      new InMemoryUserRepository(),
      new FakePasswordHasher(),
      clock,
      new JwtService({ secret: 'unit-test-secret-that-is-at-least-32-chars' }),
    );
    service = new TicketingService(tickets, catalog, identity, clock);

    adultId = (
      await identity.register({
        username: 'adult',
        password: 'password1',
        age: 30,
      })
    ).id;
    teenId = (
      await identity.register({
        username: 'teen',
        password: 'password1',
        age: 14,
      })
    ).id;
    const { movie, sessions } = await catalog.createMovie({
      name: 'Arrival',
      ageRestriction: 13,
      sessions: [EVENING],
    });
    movieId = movie.id;
    sessionId = sessions[0].session.id;
  });

  describe('buyTicket', () => {
    it('sells a valid ticket with the movie and session', async () => {
      const view = await service.buyTicket(adultId, sessionId);

      expect(view.status).toBe('valid');
      expect(view.ticket).toMatchObject({
        userId: adultId,
        sessionId,
        purchasedAt: NOW,
      });
      expect(view.details.movie.name).toBe('Arrival');
      expect(tickets.all()).toHaveLength(1);
    });

    it('uses the age stored for the user (403 AGE_RESTRICTED)', async () => {
      await catalog.updateMovie(movieId, { ageRestriction: 16 });

      await expect(service.buyTicket(teenId, sessionId)).rejects.toThrow(
        AgeRestrictedError,
      );
      expect(tickets.all()).toHaveLength(0);
    });

    it('refuses once the session has started (422 SESSION_STARTED)', async () => {
      clock.set(new Date('2026-12-09T18:00:00.000Z'));

      await expect(service.buyTicket(adultId, sessionId)).rejects.toThrow(
        SessionStartedError,
      );
    });

    it('answers 404 for an unknown or deleted session', async () => {
      await expect(service.buyTicket(adultId, UNKNOWN_ID)).rejects.toThrow(
        SessionNotFoundError,
      );
      await catalog.deleteSession(movieId, sessionId);
      await expect(service.buyTicket(adultId, sessionId)).rejects.toThrow(
        SessionNotFoundError,
      );
    });

    it('sells one ticket per customer per session (409 TICKET_ALREADY_OWNED)', async () => {
      await service.buyTicket(adultId, sessionId);

      await expect(service.buyTicket(adultId, sessionId)).rejects.toThrow(
        TicketAlreadyOwnedError,
      );
      // Another customer may still buy.
      await service.buyTicket(teenId, sessionId);
      expect(tickets.all()).toHaveLength(2);
    });
  });

  describe('watch', () => {
    let ticketId: string;

    beforeEach(async () => {
      ticketId = (await service.buyTicket(teenId, sessionId)).ticket.id;
    });

    it('marks the ticket watched and returns the history item', async () => {
      clock.set(DURING);

      const item = await service.watch(teenId, ticketId);

      expect(item.watchedAt).toEqual(DURING);
      expect(item.details.session.id).toBe(sessionId);
      expect(tickets.all()[0].watchedAt).toEqual(DURING);
    });

    it("answers 404 for someone else's ticket or an unknown one", async () => {
      await expect(service.watch(adultId, ticketId)).rejects.toThrow(
        TicketNotFoundError,
      );
      await expect(service.watch(teenId, UNKNOWN_ID)).rejects.toThrow(
        TicketNotFoundError,
      );
      expect(tickets.all()[0].isUsed).toBe(false);
    });

    it('works only once (409 TICKET_ALREADY_USED)', async () => {
      await service.watch(teenId, ticketId);

      await expect(service.watch(teenId, ticketId)).rejects.toThrow(
        TicketAlreadyUsedError,
      );
    });

    it('loses cleanly to a concurrent watch (409)', async () => {
      // Another request used the ticket between our read and our update.
      const markWatched = tickets.markWatched.bind(tickets);
      vi.spyOn(tickets, 'markWatched').mockImplementationOnce(async (t) => {
        await markWatched(t);
        return false;
      });

      await expect(service.watch(teenId, ticketId)).rejects.toThrow(
        TicketAlreadyUsedError,
      );
    });

    it('refuses after the session ended (422 TICKET_EXPIRED)', async () => {
      clock.set(AFTER);

      await expect(service.watch(teenId, ticketId)).rejects.toThrow(
        TicketExpiredError,
      );
    });

    it('checks the age again (403), e.g. after the restriction was raised', async () => {
      await catalog.updateMovie(movieId, { ageRestriction: 16 });

      await expect(service.watch(teenId, ticketId)).rejects.toThrow(
        AgeRestrictedError,
      );
    });
  });

  describe('listMyTickets', () => {
    it('lists my tickets with a derived status, filtered and paginated', async () => {
      const { sessions } = await catalog.createMovie({
        name: 'Later',
        sessions: [{ ...EVENING, date: '2026-12-10' }],
      });
      const first = await service.buyTicket(teenId, sessionId);
      clock.set(new Date(NOW.getTime() + 1000));
      await service.buyTicket(teenId, sessions[0].session.id);
      await service.buyTicket(adultId, sessionId); // someone else's
      await service.watch(teenId, first.ticket.id);

      clock.set(AFTER); // today's evening session ended
      const all = await service.listMyTickets(teenId, { offset: 0, limit: 10 });
      const valid = await service.listMyTickets(teenId, {
        offset: 0,
        limit: 10,
        status: 'valid',
      });
      const page2 = await service.listMyTickets(teenId, {
        offset: 1,
        limit: 1,
      });

      expect(all.total).toBe(2);
      expect(all.items.map((v) => [v.details.movie.name, v.status])).toEqual([
        ['Later', 'valid'],
        ['Arrival', 'used'],
      ]);
      expect(valid.items.map((v) => v.details.movie.name)).toEqual(['Later']);
      expect(page2.items.map((v) => v.details.movie.name)).toEqual(['Arrival']);
      expect(page2.total).toBe(2);
    });

    it('shows an unused ticket as expired once its session ended', async () => {
      await service.buyTicket(teenId, sessionId);
      clock.set(AFTER);

      const expired = await service.listMyTickets(teenId, {
        offset: 0,
        limit: 10,
        status: 'expired',
      });

      expect(expired.total).toBe(1);
    });
  });

  describe('watchHistory', () => {
    it('lists watched movies newest first, even after the movie was deleted', async () => {
      const { sessions } = await catalog.createMovie({
        name: 'Second',
        sessions: [{ ...EVENING, timeSlot: '20:00-22:00' }],
      });
      const a = await service.buyTicket(teenId, sessionId);
      const b = await service.buyTicket(teenId, sessions[0].session.id);
      await service.buyTicket(
        teenId,
        (
          await catalog.createMovie({
            name: 'Unwatched',
            sessions: [EVENING],
          })
        ).sessions[0].session.id,
      );

      clock.set(DURING);
      await service.watch(teenId, a.ticket.id);
      clock.set(new Date('2026-12-09T20:30:00.000Z'));
      await service.watch(teenId, b.ticket.id);
      clock.set(new Date('2026-12-10T09:00:00.000Z'));
      await catalog.deleteMovie(movieId); // "Arrival" removed later

      const history = await service.watchHistory(teenId, {
        offset: 0,
        limit: 10,
      });

      expect(history.total).toBe(2);
      expect(history.items.map((i) => i.details.movie.name)).toEqual([
        'Second',
        'Arrival',
      ]);
      expect(history.items[1].details.movie.isDeleted).toBe(true);
      expect(history.items[1].watchedAt).toEqual(DURING);
    });
  });
});
