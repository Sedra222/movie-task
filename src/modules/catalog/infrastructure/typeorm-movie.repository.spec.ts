import type { TestingModule } from '@nestjs/testing';
import { Test } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { AppModule } from '../../../app.module.js';
import { Movie } from '../domain/movie.js';
import {
  MOVIE_REPOSITORY,
  type MovieListQuery,
  type MovieRepository,
} from '../domain/movie.repository.js';
import { TypeOrmMovieRepository } from './typeorm-movie.repository.js';

// Runs against the in-memory SQLite database built by the real migrations,
// so it also checks that the migration and the ORM entities agree.
describe('TypeOrmMovieRepository', () => {
  const TZ = 'UTC';
  const NOW = new Date('2026-12-09T10:00:00.000Z');
  const LATER = new Date('2026-12-09T11:00:00.000Z');
  const SCHEDULE = {
    date: '2026-12-10',
    timeSlot: '10:00-12:00',
    roomNumber: 1,
  };
  let moduleRef: TestingModule;
  let movies: MovieRepository;
  let dataSource: DataSource;

  beforeEach(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    movies = moduleRef.get<MovieRepository>(MOVIE_REPOSITORY);
    dataSource = moduleRef.get(DataSource);
  });

  afterEach(async () => {
    await moduleRef.close();
  });

  function newMovie(name = 'Arrival', now = NOW, ageRestriction = 13): Movie {
    return Movie.create({ name, ageRestriction, now });
  }

  function query(overrides: Partial<MovieListQuery> = {}): MovieListQuery {
    return {
      offset: 0,
      limit: 10,
      filter: {},
      sortBy: 'createdAt',
      order: 'DESC',
      ...overrides,
    };
  }

  async function names(overrides: Partial<MovieListQuery>): Promise<string[]> {
    const page = await movies.findPage(query(overrides));
    return page.items.map((movie) => movie.name);
  }

  it('is bound to the MOVIE_REPOSITORY token', () => {
    expect(movies).toBeInstanceOf(TypeOrmMovieRepository);
  });

  it('saves a movie with its sessions and loads it back by id and by session id', async () => {
    const movie = newMovie();
    const session = movie.addSession(SCHEDULE, NOW, TZ);
    movie.addSession({ ...SCHEDULE, timeSlot: '22:00-00:00' }, NOW, TZ);
    await movies.save(movie);

    const byId = await movies.findById(movie.id);
    expect(byId).toMatchObject({
      id: movie.id,
      name: 'Arrival',
      ageRestriction: 13,
      createdAt: NOW,
    });
    expect(byId?.sessions.map((s) => s.timeSlot.value)).toEqual([
      '10:00-12:00',
      '22:00-00:00',
    ]);
    expect(byId?.sessions[0]).toMatchObject({
      id: session.id,
      date: '2026-12-10',
      roomNumber: 1,
      createdAt: NOW,
      deletedAt: null,
    });

    expect((await movies.findBySessionId(session.id))?.id).toBe(movie.id);
  });

  it('saves changes to an existing aggregate', async () => {
    const movie = newMovie();
    const session = movie.addSession(SCHEDULE, NOW, TZ);
    await movies.save(movie);

    const loaded = (await movies.findById(movie.id))!;
    loaded.update({ name: 'Arrival (2016)' }, LATER);
    loaded.updateSession(session.id, { roomNumber: 7 }, LATER, TZ);
    await movies.save(loaded);

    const reloaded = await movies.findById(movie.id);
    expect(reloaded).toMatchObject({
      name: 'Arrival (2016)',
      updatedAt: LATER,
    });
    expect(reloaded?.sessions[0]).toMatchObject({
      roomNumber: 7,
      updatedAt: LATER,
    });
  });

  it('hides soft-deleted sessions but keeps their rows', async () => {
    const movie = newMovie();
    const gone = movie.addSession(SCHEDULE, NOW, TZ);
    const kept = movie.addSession({ ...SCHEDULE, roomNumber: 2 }, NOW, TZ);
    await movies.save(movie);

    movie.removeSession(gone.id, LATER);
    await movies.save(movie);

    expect(
      (await movies.findById(movie.id))?.sessions.map((s) => s.id),
    ).toEqual([kept.id]);
    expect(await movies.findBySessionId(gone.id)).toBeNull();
    const [{ count }] = await dataSource.query<{ count: number }[]>(
      `SELECT COUNT(*) AS count FROM "sessions"`,
    );
    expect(count).toBe(2);
  });

  it('soft-deletes a movie with its sessions: hidden everywhere, rows kept', async () => {
    const movie = newMovie();
    const session = movie.addSession(SCHEDULE, NOW, TZ);
    await movies.save(movie);

    movie.delete(LATER);
    await movies.save(movie);

    expect(await movies.findById(movie.id)).toBeNull();
    expect(await movies.findBySessionId(session.id)).toBeNull();
    expect((await movies.findPage(query())).total).toBe(0);
    const rows = await dataSource.query<{ deleted_at: string | null }[]>(
      `SELECT deleted_at FROM "sessions" WHERE id = ?`,
      [session.id],
    );
    expect(rows[0].deleted_at).not.toBeNull();
  });

  it('pages movies newest first with the total count', async () => {
    for (let i = 0; i < 3; i++) {
      await movies.save(
        newMovie(`Movie ${i}`, new Date(NOW.getTime() + i * 1000)),
      );
    }

    const page = await movies.findPage(query({ offset: 1, limit: 1 }));

    expect(page.total).toBe(3);
    expect(page.items.map((m) => m.name)).toEqual(['Movie 1']);
  });

  describe('findPage filters and sorting', () => {
    beforeEach(async () => {
      const seconds = (n: number) => new Date(NOW.getTime() + n * 1000);
      const arrival = newMovie('Arrival', seconds(0), 13);
      arrival.addSession(SCHEDULE, NOW, TZ);
      await movies.save(arrival);
      await movies.save(newMovie('barbie', seconds(1), 0));
      const cars = newMovie('Cars', seconds(2), 7);
      cars.addSession({ ...SCHEDULE, date: '2026-12-11' }, NOW, TZ);
      await movies.save(cars);
      await movies.save(newMovie('100% Wolf', seconds(3), 7));
    });

    it('sorts by a whitelisted column, names case-insensitively', async () => {
      expect(await names({ sortBy: 'name', order: 'ASC' })).toEqual([
        '100% Wolf',
        'Arrival',
        'barbie',
        'Cars',
      ]);
      expect(await names({ sortBy: 'ageRestriction', order: 'DESC' })).toEqual(
        // Ties (7) are broken by id, so only check the ends.
        expect.arrayContaining(['Arrival', 'barbie']) as string[],
      );
      expect(
        (await names({ sortBy: 'ageRestriction', order: 'DESC' }))[0],
      ).toBe('Arrival');
      expect(await names({ sortBy: 'createdAt', order: 'ASC' })).toEqual([
        'Arrival',
        'barbie',
        'Cars',
        '100% Wolf',
      ]);
    });

    it('filters by part of the name, ignoring case', async () => {
      expect(await names({ filter: { nameContains: 'AR' } })).toEqual(
        expect.arrayContaining(['Arrival', 'barbie', 'Cars']) as string[],
      );
      expect(await names({ filter: { nameContains: 'rriv' } })).toEqual([
        'Arrival',
      ]);
    });

    it('treats % and _ in the name filter literally', async () => {
      expect(await names({ filter: { nameContains: '%' } })).toEqual([
        '100% Wolf',
      ]);
      expect(await names({ filter: { nameContains: '_' } })).toEqual([]);
    });

    it('filters by exact and maximum age restriction', async () => {
      const page = await movies.findPage(
        query({ filter: { ageRestriction: 7 } }),
      );
      expect(page.total).toBe(2);
      expect(await names({ filter: { maxAgeRestriction: 7 } })).not.toContain(
        'Arrival',
      );
    });

    it('filters by a date with a non-deleted session', async () => {
      expect(await names({ filter: { sessionDate: '2026-12-10' } })).toEqual([
        'Arrival',
      ]);
      expect(await names({ filter: { sessionDate: '2026-12-11' } })).toEqual([
        'Cars',
      ]);
      expect(await names({ filter: { sessionDate: '2026-12-12' } })).toEqual(
        [],
      );
    });

    it('combines filters with pagination and counts all matches', async () => {
      const page = await movies.findPage(
        query({
          filter: { maxAgeRestriction: 7 },
          sortBy: 'name',
          order: 'ASC',
          offset: 1,
          limit: 1,
        }),
      );

      expect(page.total).toBe(3);
      expect(page.items.map((m) => m.name)).toEqual(['barbie']);
    });
  });

  it('returns null for unknown ids', async () => {
    const id = '0b6f8a4e-3c1d-4f2a-9e7b-5d4c3b2a1f00';

    expect(await movies.findById(id)).toBeNull();
    expect(await movies.findBySessionId(id)).toBeNull();
  });

  it('enforces the constraints in the database too', async () => {
    const movie = newMovie();
    await movies.save(movie);
    const insertSession = (movieId: string, slot: string, room: number) =>
      dataSource.query(
        `INSERT INTO "sessions" ("id","movie_id","date","time_slot","room_number","created_at","updated_at")
         VALUES (lower(hex(randomblob(16))), ?, '2026-12-10', ?, ?, '2026-12-09', '2026-12-09')`,
        [movieId, slot, room],
      );

    await expect(
      dataSource.query(
        `UPDATE "movies" SET "age_restriction" = 22 WHERE id = ?`,
        [movie.id],
      ),
    ).rejects.toMatchObject({
      driverError: { code: 'SQLITE_CONSTRAINT_CHECK' },
    });
    await expect(
      insertSession(movie.id, '09:00-11:00', 1),
    ).rejects.toMatchObject({
      driverError: { code: 'SQLITE_CONSTRAINT_CHECK' },
    });
    await expect(
      insertSession(movie.id, '10:00-12:00', 0),
    ).rejects.toMatchObject({
      driverError: { code: 'SQLITE_CONSTRAINT_CHECK' },
    });
    await expect(
      insertSession('0b6f8a4e-3c1d-4f2a-9e7b-5d4c3b2a1f00', '10:00-12:00', 1),
    ).rejects.toMatchObject({
      driverError: { code: 'SQLITE_CONSTRAINT_FOREIGNKEY' },
    });

    // ON DELETE RESTRICT: a movie with sessions can't be hard-deleted.
    // (SQLite reports RESTRICT with the code SQLITE_CONSTRAINT_TRIGGER.)
    await insertSession(movie.id, '10:00-12:00', 1);
    await expect(
      dataSource.query(`DELETE FROM "movies" WHERE id = ?`, [movie.id]),
    ).rejects.toThrow('FOREIGN KEY constraint failed');
  });
});
