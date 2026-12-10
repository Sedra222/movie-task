import type { Server } from 'node:http';
import request from 'supertest';
import type { MovieResponse } from '../src/modules/catalog/presentation/dto/movie.response.js';
import type {
  TicketResponse,
  WatchHistoryItemResponse,
} from '../src/modules/ticketing/presentation/dto/ticket.response.js';
import { createTestApp, type TestApp } from './helpers/test-app.js';

const NOW = new Date('2026-12-09T10:00:00.000Z');
const DURING = new Date('2026-12-09T19:00:00.000Z');
const UNKNOWN_ID = '0b6f8a4e-3c1d-4f2a-9e7b-5d4c3b2a1f00';
// Today 18:00-20:00 UTC (APP_TIMEZONE=UTC in tests).
const EVENING = { date: '2026-12-09', timeSlot: '18:00-20:00', roomNumber: 1 };

interface Page<T> {
  items: T[];
  meta: { page: number; limit: number; total: number };
}

describe('Ticketing (e2e)', () => {
  let t: TestApp;
  let server: Server;
  let manager: string;
  let alice: string; // 25 years old
  let teen: string; // 14 years old
  let movie: MovieResponse;
  let sessionId: string;

  beforeEach(async () => {
    t = await createTestApp(NOW);
    server = t.server;
    manager = await t.managerAuth();
    alice = await t.customerAuth('alice', 25);
    teen = await t.customerAuth('teen', 14);
    movie = (
      await request(server)
        .post('/movies')
        .set('authorization', manager)
        .send({ name: 'Arrival', ageRestriction: 13, sessions: [EVENING] })
        .expect(201)
    ).body as MovieResponse;
    sessionId = movie.sessions[0].id;
  });

  afterEach(async () => {
    await t.app.close();
  });

  function buy(auth: string, session = sessionId) {
    return request(server)
      .post('/me/tickets')
      .set('authorization', auth)
      .send({ sessionId: session });
  }

  function watch(auth: string, ticketId: string) {
    return request(server)
      .post('/me/watch-history')
      .set('authorization', auth)
      .send({ ticketId });
  }

  async function addMovie(body: object): Promise<MovieResponse> {
    const res = await request(server)
      .post('/movies')
      .set('authorization', manager)
      .send(body)
      .expect(201);
    return res.body as MovieResponse;
  }

  it('a customer buys a ticket (201)', async () => {
    const res = await buy(alice);

    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      id: expect.any(String) as string,
      status: 'valid',
      purchasedAt: NOW.toISOString(),
      watchedAt: null,
      movie: { id: movie.id, name: 'Arrival', ageRestriction: 13 },
      session: {
        id: sessionId,
        movieId: movie.id,
        date: '2026-12-09',
        timeSlot: '18:00-20:00',
        roomNumber: 1,
        startsAt: '2026-12-09T18:00:00.000Z',
        endsAt: '2026-12-09T20:00:00.000Z',
      },
    });
  });

  it('rejects an under-age buyer with 403 AGE_RESTRICTED', async () => {
    const adultsOnly = await addMovie({
      name: 'Adults only',
      ageRestriction: 18,
      sessions: [EVENING],
    });

    const res = await buy(teen, adultsOnly.sessions[0].id);

    expect(res.status).toBe(403);
    expect(res.body).toMatchObject({ code: 'AGE_RESTRICTED' });
  });

  it('rejects a session that has started with 422 SESSION_STARTED', async () => {
    t.clock.set(new Date('2026-12-09T18:00:00.000Z'));

    const res = await buy(alice);

    expect(res.status).toBe(422);
    expect(res.body).toMatchObject({ code: 'SESSION_STARTED' });
  });

  it('answers 404 for an unknown session and 400 for a malformed id', async () => {
    const unknown = await buy(alice, UNKNOWN_ID);
    expect(unknown.status).toBe(404);
    expect(unknown.body).toMatchObject({ code: 'SESSION_NOT_FOUND' });

    await buy(alice, 'not-a-uuid').expect(400);
  });

  it('sells one ticket per customer per session (409)', async () => {
    await buy(alice).expect(201);

    const again = await buy(alice);

    expect(again.status).toBe(409);
    expect(again.body).toMatchObject({ code: 'TICKET_ALREADY_OWNED' });
  });

  it('managers cannot buy or watch (403), and a token is required (401)', async () => {
    await buy(manager).expect(403);
    await request(server)
      .get('/me/tickets')
      .set('authorization', manager)
      .expect(403);
    await request(server).post('/me/tickets').send({ sessionId }).expect(401);
  });

  it('watching works once; the second time is 409 TICKET_ALREADY_USED', async () => {
    const ticket = (await buy(alice).expect(201)).body as TicketResponse;
    t.clock.set(DURING);

    const first = await watch(alice, ticket.id);
    expect(first.status).toBe(201);
    expect(first.body).toEqual({
      ticketId: ticket.id,
      watchedAt: DURING.toISOString(),
      movie: { id: movie.id, name: 'Arrival', ageRestriction: 13 },
      session: expect.objectContaining({ id: sessionId }) as object,
    });

    const second = await watch(alice, ticket.id);
    expect(second.status).toBe(409);
    expect(second.body).toMatchObject({ code: 'TICKET_ALREADY_USED' });
  });

  it("another customer can't watch my ticket (404, no probing)", async () => {
    const ticket = (await buy(alice).expect(201)).body as TicketResponse;

    const res = await watch(teen, ticket.id);

    expect(res.status).toBe(404);
    expect(res.body).toMatchObject({ code: 'TICKET_NOT_FOUND' });
    // Same answer as for a ticket that doesn't exist.
    const unknown = await watch(teen, UNKNOWN_ID);
    expect(unknown.body).toMatchObject({ code: 'TICKET_NOT_FOUND' });
    // Still usable by its owner.
    await watch(alice, ticket.id).expect(201);
  });

  it('a ticket expires when its session ends (422 TICKET_EXPIRED)', async () => {
    const ticket = (await buy(alice).expect(201)).body as TicketResponse;
    t.clock.set(new Date('2026-12-09T20:00:00.000Z'));

    const res = await watch(alice, ticket.id);

    expect(res.status).toBe(422);
    expect(res.body).toMatchObject({ code: 'TICKET_EXPIRED' });
  });

  it('lists my tickets with their status, filtered and paginated', async () => {
    const later = await addMovie({
      name: 'Later',
      sessions: [{ ...EVENING, date: '2026-12-10' }],
    });
    const used = (await buy(alice).expect(201)).body as TicketResponse;
    t.clock.set(new Date(NOW.getTime() + 1000));
    await buy(alice, later.sessions[0].id).expect(201);
    await buy(teen).expect(201); // not alice's
    t.clock.set(DURING);
    await watch(alice, used.id).expect(201);

    const all = await request(server)
      .get('/me/tickets')
      .set('authorization', alice)
      .expect(200);
    const body = all.body as Page<TicketResponse>;
    expect(body.meta).toEqual({ page: 1, limit: 20, total: 2 });
    expect(body.items.map((i) => [i.movie.name, i.status])).toEqual([
      ['Later', 'valid'],
      ['Arrival', 'used'],
    ]);

    const valid = await request(server)
      .get('/me/tickets?status=valid&limit=1')
      .set('authorization', alice)
      .expect(200);
    expect(
      (valid.body as Page<TicketResponse>).items.map((i) => i.movie.name),
    ).toEqual(['Later']);

    await request(server)
      .get('/me/tickets?status=lost')
      .set('authorization', alice)
      .expect(400);
  });

  it('history shows watched movies, newest first, still after the movie is deleted', async () => {
    const second = await addMovie({
      name: 'Second',
      sessions: [{ ...EVENING, timeSlot: '20:00-22:00' }],
    });
    const a = (await buy(alice).expect(201)).body as TicketResponse;
    const b = (await buy(alice, second.sessions[0].id).expect(201))
      .body as TicketResponse;

    t.clock.set(DURING);
    await watch(alice, a.id).expect(201);
    t.clock.set(new Date('2026-12-09T21:00:00.000Z'));
    await watch(alice, b.id).expect(201);

    // The manager deletes "Arrival" the next day: its session has ended.
    t.clock.set(new Date('2026-12-10T09:00:00.000Z'));
    await request(server)
      .delete(`/movies/${movie.id}`)
      .set('authorization', manager)
      .expect(204);
    await request(server)
      .get(`/movies/${movie.id}`)
      .set('authorization', alice)
      .expect(404);

    const res = await request(server)
      .get('/me/watch-history')
      .set('authorization', alice)
      .expect(200);
    const history = res.body as Page<WatchHistoryItemResponse>;
    expect(history.meta.total).toBe(2);
    expect(history.items.map((i) => i.movie.name)).toEqual([
      'Second',
      'Arrival',
    ]);
    expect(history.items[1]).toMatchObject({
      ticketId: a.id,
      watchedAt: DURING.toISOString(),
      session: { id: sessionId, date: '2026-12-09' },
    });

    // Someone else's history is separate.
    const teenHistory = await request(server)
      .get('/me/watch-history')
      .set('authorization', teen)
      .expect(200);
    expect((teenHistory.body as Page<unknown>).meta.total).toBe(0);
  });

  it('blocks catalog deletes and edits while tickets depend on them (409)', async () => {
    const ticket = (await buy(alice).expect(201)).body as TicketResponse;

    const delMovie = await request(server)
      .delete(`/movies/${movie.id}`)
      .set('authorization', manager);
    expect(delMovie.status).toBe(409);
    expect(delMovie.body).toMatchObject({ code: 'MOVIE_HAS_ACTIVE_TICKETS' });

    const delSession = await request(server)
      .delete(`/movies/${movie.id}/sessions/${sessionId}`)
      .set('authorization', manager);
    expect(delSession.status).toBe(409);
    expect(delSession.body).toMatchObject({
      code: 'SESSION_HAS_ACTIVE_TICKETS',
    });

    const edit = await request(server)
      .patch(`/movies/${movie.id}/sessions/${sessionId}`)
      .set('authorization', manager)
      .send({ roomNumber: 2 });
    expect(edit.status).toBe(409);
    expect(edit.body).toMatchObject({ code: 'SESSION_HAS_TICKETS' });

    // Once the ticket is used, nothing is "active": the delete goes through.
    t.clock.set(DURING);
    await watch(alice, ticket.id).expect(201);
    await request(server)
      .delete(`/movies/${movie.id}`)
      .set('authorization', manager)
      .expect(204);
  });
});
