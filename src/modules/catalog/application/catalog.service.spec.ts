import { FakeActiveTicketsChecker } from '../../../../test/helpers/fakes/fake-active-tickets.checker.js';
import { FixedClock } from '../../../../test/helpers/fakes/fixed-clock.js';
import { InMemoryMovieRepository } from '../../../../test/helpers/fakes/in-memory-movie.repository.js';
import {
  InvalidAgeRestrictionError,
  MovieHasActiveTicketsError,
  MovieNotFoundError,
  SessionHasActiveTicketsError,
  SessionHasTicketsError,
  SessionInPastError,
  SessionNotFoundError,
} from '../domain/catalog.errors.js';
import { CatalogService } from './catalog.service.js';

const TZ = 'UTC';
const NOW = new Date('2026-12-09T10:00:00.000Z');
const UNKNOWN_ID = '0b6f8a4e-3c1d-4f2a-9e7b-5d4c3b2a1f00';
const TOMORROW = { date: '2026-12-10', timeSlot: '10:00-12:00', roomNumber: 1 };
const TODAY_NOON = {
  date: '2026-12-09',
  timeSlot: '12:00-14:00',
  roomNumber: 2,
};

describe('CatalogService', () => {
  let movies: InMemoryMovieRepository;
  let tickets: FakeActiveTicketsChecker;
  let clock: FixedClock;
  let service: CatalogService;

  beforeEach(() => {
    movies = new InMemoryMovieRepository();
    tickets = new FakeActiveTicketsChecker();
    clock = new FixedClock(NOW);
    service = new CatalogService(movies, tickets, clock, TZ);
  });

  async function createArrival() {
    return service.createMovie({
      name: 'Arrival',
      ageRestriction: 13,
      sessions: [TOMORROW],
    });
  }

  describe('createMovie', () => {
    it('saves the movie with its sessions and returns them with start and end', async () => {
      const { movie, sessions } = await createArrival();

      expect(movie).toMatchObject({ name: 'Arrival', ageRestriction: 13 });
      expect(sessions).toHaveLength(1);
      expect(sessions[0].startsAt.toISOString()).toBe(
        '2026-12-10T10:00:00.000Z',
      );
      expect(sessions[0].endsAt.toISOString()).toBe('2026-12-10T12:00:00.000Z');
      expect((await movies.findById(movie.id))?.sessions).toHaveLength(1);
    });

    it('saves nothing if any session is invalid (all or nothing)', async () => {
      await expect(
        service.createMovie({
          name: 'Arrival',
          sessions: [TOMORROW, { ...TOMORROW, date: '2026-12-01' }],
        }),
      ).rejects.toThrow(SessionInPastError);
      expect(movies.saveCount).toBe(0);
    });
  });

  describe('getMovie and listMovies', () => {
    it('returns only upcoming sessions (PLAN A3)', async () => {
      const { movie } = await service.createMovie({
        name: 'Arrival',
        sessions: [TODAY_NOON, TOMORROW],
      });

      clock.set(new Date('2026-12-09T14:00:00.000Z')); // noon session ended
      const view = await service.getMovie(movie.id);

      expect(view.sessions.map((s) => s.session.date)).toEqual(['2026-12-10']);
    });

    it('answers 404 MOVIE_NOT_FOUND for an unknown or deleted movie', async () => {
      const { movie } = await createArrival();
      await service.deleteMovie(movie.id);

      await expect(service.getMovie(UNKNOWN_ID)).rejects.toThrow(
        MovieNotFoundError,
      );
      await expect(service.getMovie(movie.id)).rejects.toThrow(
        MovieNotFoundError,
      );
    });

    it('defaults to newest first and passes filters through', async () => {
      await service.createMovie({ name: 'Old', ageRestriction: 0 });
      clock.set(new Date(NOW.getTime() + 1000));
      await service.createMovie({ name: 'New', ageRestriction: 18 });

      const all = await service.listMovies({ offset: 0, limit: 10 });
      const filtered = await service.listMovies({
        offset: 0,
        limit: 10,
        filter: { nameContains: 'ol' },
      });

      expect(all.total).toBe(2);
      expect(all.items.map((v) => v.movie.name)).toEqual(['New', 'Old']);
      expect(filtered.items.map((v) => v.movie.name)).toEqual(['Old']);
    });

    it('eligibleOnly: caps the age restriction at the viewer age', async () => {
      await service.createMovie({ name: 'Kids', ageRestriction: 0 });
      await service.createMovie({ name: 'Teens', ageRestriction: 13 });
      await service.createMovie({ name: 'Adults', ageRestriction: 18 });

      const forFifteen = await service.listMovies({
        offset: 0,
        limit: 10,
        viewerAge: 15,
        sortBy: 'ageRestriction',
        order: 'ASC',
      });
      // A looser explicit max can't widen it; a tighter one still applies.
      const tighter = await service.listMovies({
        offset: 0,
        limit: 10,
        viewerAge: 15,
        filter: { maxAgeRestriction: 5 },
      });

      expect(forFifteen.items.map((v) => v.movie.name)).toEqual([
        'Kids',
        'Teens',
      ]);
      expect(tighter.items.map((v) => v.movie.name)).toEqual(['Kids']);
    });
  });

  describe('updateMovie and deleteMovie', () => {
    it('updates the details', async () => {
      const { movie } = await createArrival();

      const view = await service.updateMovie(movie.id, { ageRestriction: 16 });

      expect(view.movie).toMatchObject({ name: 'Arrival', ageRestriction: 16 });
      await expect(
        service.updateMovie(movie.id, { ageRestriction: 30 }),
      ).rejects.toThrow(InvalidAgeRestrictionError);
    });

    it('soft-deletes the movie and its sessions', async () => {
      const { movie, sessions } = await createArrival();

      await service.deleteMovie(movie.id);

      const [stored] = movies.all();
      expect(stored.isDeleted).toBe(true);
      expect(stored.sessionsIncludingDeleted[0].isDeleted).toBe(true);
      await expect(
        service.getSessionForPurchase(sessions[0].session.id),
      ).rejects.toThrow(SessionNotFoundError);
    });

    it('refuses with 409 while a session that has not ended has unused tickets', async () => {
      const { movie, sessions } = await createArrival();
      tickets.unusedTicketSessions.add(sessions[0].session.id);

      await expect(service.deleteMovie(movie.id)).rejects.toThrow(
        MovieHasActiveTicketsError,
      );
      expect(movies.all()[0].isDeleted).toBe(false);
    });

    it('allows the delete once those sessions have ended (A9)', async () => {
      const { movie, sessions } = await createArrival();
      tickets.unusedTicketSessions.add(sessions[0].session.id);
      clock.set(new Date('2026-12-10T12:00:00.000Z')); // 10:00-12:00 ended

      await service.deleteMovie(movie.id);

      expect(movies.all()[0].isDeleted).toBe(true);
    });
  });

  describe('sessions', () => {
    it('adds a session, refusing one in the past (422)', async () => {
      const { movie } = await service.createMovie({ name: 'Arrival' });

      const view = await service.addSession(movie.id, TODAY_NOON);

      expect(view.session).toMatchObject({ movieId: movie.id, roomNumber: 2 });
      await expect(
        service.addSession(movie.id, { ...TOMORROW, date: '2026-12-08' }),
      ).rejects.toThrow(SessionInPastError);
      await expect(service.addSession(UNKNOWN_ID, TOMORROW)).rejects.toThrow(
        MovieNotFoundError,
      );
    });

    it('lists upcoming sessions, or all with includePast', async () => {
      const { movie } = await service.createMovie({
        name: 'Arrival',
        sessions: [TODAY_NOON, TOMORROW],
      });
      clock.set(new Date('2026-12-09T15:00:00.000Z'));

      expect(await service.listSessions(movie.id)).toHaveLength(1);
      expect(
        await service.listSessions(movie.id, { includePast: true }),
      ).toHaveLength(2);
    });

    it('updates a session unless tickets were sold (409, PLAN A10)', async () => {
      const { movie, sessions } = await createArrival();
      const sessionId = sessions[0].session.id;

      const updated = await service.updateSession(movie.id, sessionId, {
        roomNumber: 9,
      });
      expect(updated.session.roomNumber).toBe(9);

      tickets.soldTicketSessions.add(sessionId);
      await expect(
        service.updateSession(movie.id, sessionId, { roomNumber: 3 }),
      ).rejects.toThrow(SessionHasTicketsError);
      await expect(
        service.updateSession(movie.id, UNKNOWN_ID, { roomNumber: 3 }),
      ).rejects.toThrow(SessionNotFoundError);
    });

    it('deletes a session unless it has active tickets (409)', async () => {
      const { movie, sessions } = await createArrival();
      const sessionId = sessions[0].session.id;
      tickets.unusedTicketSessions.add(sessionId);

      await expect(service.deleteSession(movie.id, sessionId)).rejects.toThrow(
        SessionHasActiveTicketsError,
      );

      // Once it has ended, unused tickets no longer block the delete.
      clock.set(new Date('2026-12-10T12:00:00.000Z'));
      await service.deleteSession(movie.id, sessionId);
      expect(await service.listSessions(movie.id)).toEqual([]);
    });
  });

  describe('getSessionDetails', () => {
    it('includes soft-deleted sessions and movies, keyed by session id', async () => {
      const { movie, sessions } = await createArrival();
      const sessionId = sessions[0].session.id;
      await service.deleteMovie(movie.id);

      const details = await service.getSessionDetails([sessionId, UNKNOWN_ID]);

      expect([...details.keys()]).toEqual([sessionId]);
      expect(details.get(sessionId)?.movie.isDeleted).toBe(true);
      expect(details.get(sessionId)?.session.isDeleted).toBe(true);
      expect(details.get(sessionId)?.endsAt.toISOString()).toBe(
        '2026-12-10T12:00:00.000Z',
      );
      expect((await service.getSessionDetails([])).size).toBe(0);
    });
  });

  describe('getSessionForPurchase', () => {
    it('returns the session, its movie and its times', async () => {
      const { movie, sessions } = await createArrival();

      const result = await service.getSessionForPurchase(
        sessions[0].session.id,
      );

      expect(result.movie.id).toBe(movie.id);
      expect(result.session.id).toBe(sessions[0].session.id);
      expect(result.startsAt.toISOString()).toBe('2026-12-10T10:00:00.000Z');
    });

    it('answers 404 SESSION_NOT_FOUND for an unknown session', async () => {
      await expect(service.getSessionForPurchase(UNKNOWN_ID)).rejects.toThrow(
        SessionNotFoundError,
      );
    });
  });
});
