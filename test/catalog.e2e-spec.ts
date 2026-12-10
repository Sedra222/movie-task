import type { Server } from 'node:http';
import request from 'supertest';
import type { MovieResponse } from '../src/modules/catalog/presentation/dto/movie.response.js';
import type { SessionResponse } from '../src/modules/catalog/presentation/dto/session.response.js';
import { createTestApp, type TestApp } from './helpers/test-app.js';

const NOW = new Date('2026-12-09T10:00:00.000Z');
const UNKNOWN_ID = '0b6f8a4e-3c1d-4f2a-9e7b-5d4c3b2a1f00';
const TOMORROW = { date: '2026-12-10', timeSlot: '18:00-20:00', roomNumber: 1 };

interface Page {
  items: MovieResponse[];
  meta: { page: number; limit: number; total: number };
}

describe('Catalog (e2e)', () => {
  let t: TestApp;
  let server: Server;
  let manager: string;
  let customer: string;

  // A fresh app per test: new in-memory database and rate limits.
  beforeEach(async () => {
    t = await createTestApp(NOW);
    server = t.server;
    manager = await t.managerAuth();
    customer = await t.customerAuth('alice', 15);
  });

  afterEach(async () => {
    await t.app.close();
  });

  async function createMovie(body: object): Promise<MovieResponse> {
    const res = await request(server)
      .post('/movies')
      .set('authorization', manager)
      .send(body)
      .expect(201);
    return res.body as MovieResponse;
  }

  async function list(query = ''): Promise<Page> {
    const res = await request(server)
      .get(`/movies${query}`)
      .set('authorization', customer)
      .expect(200);
    return res.body as Page;
  }

  it('manager creates a movie with a session, then adds another', async () => {
    const movie = await createMovie({
      name: 'Arrival',
      ageRestriction: 13,
      sessions: [TOMORROW],
    });

    expect(movie).toEqual({
      id: expect.any(String) as string,
      name: 'Arrival',
      ageRestriction: 13,
      sessions: [
        {
          id: expect.any(String) as string,
          movieId: movie.id,
          date: '2026-12-10',
          timeSlot: '18:00-20:00',
          roomNumber: 1,
          startsAt: '2026-12-10T18:00:00.000Z',
          endsAt: '2026-12-10T20:00:00.000Z',
        },
      ],
      createdAt: NOW.toISOString(),
      updatedAt: NOW.toISOString(),
    });

    const added = await request(server)
      .post(`/movies/${movie.id}/sessions`)
      .set('authorization', manager)
      .send({ date: '2026-12-10', timeSlot: '22:00-00:00', roomNumber: 2 });
    expect(added.status).toBe(201);
    expect(added.body).toMatchObject({
      timeSlot: '22:00-00:00',
      endsAt: '2026-12-11T00:00:00.000Z',
    });
  });

  it('only managers may change the catalog: 401 without a token, 403 for a customer', async () => {
    const body = { name: 'Arrival' };

    await request(server).post('/movies').send(body).expect(401);
    const res = await request(server)
      .post('/movies')
      .set('authorization', customer)
      .send(body);
    expect(res.status).toBe(403);
    expect(res.body).toMatchObject({ code: 'FORBIDDEN' });

    const movie = await createMovie(body);
    for (const req of [
      request(server).patch(`/movies/${movie.id}`).send({ name: 'X' }),
      request(server).delete(`/movies/${movie.id}`),
      request(server).post(`/movies/${movie.id}/sessions`).send(TOMORROW),
    ]) {
      await req.set('authorization', customer).expect(403);
    }
  });

  it('a customer can list movies and read one, with upcoming sessions only', async () => {
    const movie = await createMovie({
      name: 'Arrival',
      sessions: [
        { date: '2026-12-09', timeSlot: '12:00-14:00', roomNumber: 1 },
        TOMORROW,
      ],
    });
    t.clock.set(new Date('2026-12-09T15:00:00.000Z')); // first session ended

    const page = await list();
    expect(page.meta).toEqual({ page: 1, limit: 20, total: 1 });
    expect(page.items[0].sessions.map((s) => s.date)).toEqual(['2026-12-10']);

    const one = await request(server)
      .get(`/movies/${movie.id}`)
      .set('authorization', customer)
      .expect(200);
    expect((one.body as MovieResponse).sessions).toHaveLength(1);

    const all = await request(server)
      .get(`/movies/${movie.id}/sessions?includePast=true`)
      .set('authorization', customer)
      .expect(200);
    expect(all.body as SessionResponse[]).toHaveLength(2);
  });

  it.each<[string, object, string]>([
    ['a missing name', { ageRestriction: 3 }, 'name must be a string'],
    ['a blank name', { name: '   ' }, 'name must not be blank'],
    [
      'an age restriction over 21',
      { name: 'A', ageRestriction: 22 },
      'ageRestriction must not be greater than 21',
    ],
    [
      'an unknown field',
      { name: 'A', rating: 5 },
      'property rating should not exist',
    ],
    [
      'an unknown time slot',
      { name: 'A', sessions: [{ ...TOMORROW, timeSlot: '09:00-11:00' }] },
      'sessions.0.timeSlot must be one of the following values',
    ],
    [
      'an impossible date',
      { name: 'A', sessions: [{ ...TOMORROW, date: '2026-02-30' }] },
      'sessions.0.date must be a real date written as YYYY-MM-DD',
    ],
    [
      'room 0',
      { name: 'A', sessions: [{ ...TOMORROW, roomNumber: 0 }] },
      'sessions.0.roomNumber must not be less than 1',
    ],
  ])('rejects %s with 400', async (_case, body, message) => {
    const res = await request(server)
      .post('/movies')
      .set('authorization', manager)
      .send(body);

    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ code: 'VALIDATION_FAILED' });
    expect((res.body as { message: string[] }).message.join(' | ')).toContain(
      message,
    );
  });

  it('rejects a non-UUID id and bad list queries with 400', async () => {
    await request(server)
      .get('/movies/abc')
      .set('authorization', customer)
      .expect(400);
    for (const query of [
      '?sortBy=password',
      '?order=sideways',
      '?eligibleOnly=yes',
      '?limit=500',
      '?sessionDate=2026-13-01',
    ]) {
      await request(server)
        .get(`/movies${query}`)
        .set('authorization', customer)
        .expect(400);
    }
  });

  it('refuses a session in the past with 422 SESSION_IN_PAST', async () => {
    const movie = await createMovie({ name: 'Arrival' });

    for (const date of ['2026-12-08', '2026-12-09']) {
      // 2026-12-09 10:00-12:00 started exactly at NOW.
      const res = await request(server)
        .post(`/movies/${movie.id}/sessions`)
        .set('authorization', manager)
        .send({ date, timeSlot: '10:00-12:00', roomNumber: 1 });
      expect(res.status).toBe(422);
      expect(res.body).toMatchObject({ code: 'SESSION_IN_PAST' });
    }

    const withMovie = await request(server)
      .post('/movies')
      .set('authorization', manager)
      .send({ name: 'Old', sessions: [{ ...TOMORROW, date: '2026-12-01' }] });
    expect(withMovie.status).toBe(422);
    expect((await list()).meta.total).toBe(1); // nothing saved
  });

  it('answers 404 for unknown movies and sessions', async () => {
    const movie = await createMovie({ name: 'Arrival' });
    const cases: [request.Test, string][] = [
      [request(server).get(`/movies/${UNKNOWN_ID}`), 'MOVIE_NOT_FOUND'],
      [
        request(server).patch(`/movies/${UNKNOWN_ID}`).send({ name: 'X' }),
        'MOVIE_NOT_FOUND',
      ],
      [request(server).delete(`/movies/${UNKNOWN_ID}`), 'MOVIE_NOT_FOUND'],
      [
        request(server).get(`/movies/${UNKNOWN_ID}/sessions`),
        'MOVIE_NOT_FOUND',
      ],
      [
        request(server)
          .patch(`/movies/${movie.id}/sessions/${UNKNOWN_ID}`)
          .send({ roomNumber: 2 }),
        'SESSION_NOT_FOUND',
      ],
      [
        request(server).delete(`/movies/${movie.id}/sessions/${UNKNOWN_ID}`),
        'SESSION_NOT_FOUND',
      ],
    ];

    for (const [req, code] of cases) {
      const res = await req.set('authorization', manager);
      expect(res.status).toBe(404);
      expect(res.body).toMatchObject({ code });
    }
  });

  it('updates a movie and a session', async () => {
    const movie = await createMovie({ name: 'Arrival', sessions: [TOMORROW] });
    t.clock.set(new Date('2026-12-09T11:00:00.000Z'));

    const updated = await request(server)
      .patch(`/movies/${movie.id}`)
      .set('authorization', manager)
      .send({ ageRestriction: 16 })
      .expect(200);
    expect(updated.body).toMatchObject({
      name: 'Arrival',
      ageRestriction: 16,
      updatedAt: '2026-12-09T11:00:00.000Z',
    });

    const session = await request(server)
      .patch(`/movies/${movie.id}/sessions/${movie.sessions[0].id}`)
      .set('authorization', manager)
      .send({ timeSlot: '20:00-22:00', roomNumber: 5 })
      .expect(200);
    expect(session.body).toMatchObject({
      date: '2026-12-10',
      timeSlot: '20:00-22:00',
      roomNumber: 5,
    });
  });

  it('deletes (204): a deleted movie or session disappears from reads', async () => {
    const keep = await createMovie({ name: 'Keep', sessions: [TOMORROW] });
    const gone = await createMovie({ name: 'Gone' });

    await request(server)
      .delete(`/movies/${keep.id}/sessions/${keep.sessions[0].id}`)
      .set('authorization', manager)
      .expect(204, '');
    await request(server)
      .delete(`/movies/${gone.id}`)
      .set('authorization', manager)
      .expect(204, '');

    const page = await list();
    expect(page.items.map((m) => m.name)).toEqual(['Keep']);
    expect(page.items[0].sessions).toEqual([]);
    await request(server)
      .get(`/movies/${gone.id}`)
      .set('authorization', customer)
      .expect(404);
    await request(server)
      .delete(`/movies/${gone.id}`)
      .set('authorization', manager)
      .expect(404);
  });

  it('paginates, sorts and filters the list', async () => {
    const at = (s: number) => new Date(NOW.getTime() + s * 1000);
    t.clock.set(at(1));
    await createMovie({
      name: 'Cars',
      ageRestriction: 0,
      sessions: [TOMORROW],
    });
    t.clock.set(at(2));
    await createMovie({ name: 'arrival', ageRestriction: 13 });
    t.clock.set(at(3));
    await createMovie({ name: 'Blade Runner', ageRestriction: 18 });

    const names = (page: Page) => page.items.map((m) => m.name);

    // Default: newest first.
    expect(names(await list())).toEqual(['Blade Runner', 'arrival', 'Cars']);

    const second = await list('?page=2&limit=2');
    expect(second.meta).toEqual({ page: 2, limit: 2, total: 3 });
    expect(names(second)).toEqual(['Cars']);

    expect(names(await list('?sortBy=name&order=ASC'))).toEqual([
      'arrival',
      'Blade Runner',
      'Cars',
    ]);
    expect(names(await list('?sortBy=ageRestriction&order=DESC'))).toEqual([
      'Blade Runner',
      'arrival',
      'Cars',
    ]);
    expect(names(await list('?name=AR'))).toEqual(['arrival', 'Cars']);
    expect(names(await list('?ageRestriction=13'))).toEqual(['arrival']);
    expect(
      names(await list('?maxAgeRestriction=13&sortBy=name&order=ASC')),
    ).toEqual(['arrival', 'Cars']);
    expect(names(await list('?sessionDate=2026-12-10'))).toEqual(['Cars']);

    // The customer is 15: the 18+ movie is hidden.
    const eligible = await list('?eligibleOnly=true');
    expect(names(eligible)).toEqual(['arrival', 'Cars']);
    expect(eligible.meta.total).toBe(2);
  });
});
