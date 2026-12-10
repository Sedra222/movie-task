import {
  InvalidAgeRestrictionError,
  InvalidCatalogIdError,
  InvalidMovieNameError,
  InvalidRoomNumberError,
  InvalidSessionDateError,
  InvalidTimeSlotError,
  MovieNotFoundError,
  SessionInPastError,
  SessionMovieMismatchError,
  SessionNotFoundError,
} from './catalog.errors.js';
import { Movie } from './movie.js';
import { Session } from './session.js';
import { TimeSlot } from './time-slot.js';

const TZ = 'UTC';
const NOW = new Date('2026-12-09T10:00:00.000Z');
const LATER = new Date('2026-12-09T11:00:00.000Z');
const MOVIE_ID = '0b6f8a4e-3c1d-4f2a-9e7b-5d4c3b2a1f00';

const TOMORROW_10 = {
  date: '2026-12-10',
  timeSlot: '10:00-12:00',
  roomNumber: 1,
};

function newMovie(): Movie {
  return Movie.create({ name: 'Arrival', ageRestriction: 13, now: NOW });
}

describe('Movie.create', () => {
  it('builds a movie with a new UUID, both timestamps and no sessions', () => {
    const movie = newMovie();

    expect(movie.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(movie).toMatchObject({
      name: 'Arrival',
      ageRestriction: 13,
      createdAt: NOW,
      updatedAt: NOW,
      deletedAt: null,
      isDeleted: false,
    });
    expect(movie.sessions).toEqual([]);
  });

  it('defaults the age restriction to 0 and trims the name', () => {
    const movie = Movie.create({ name: '  Up  ', now: NOW });

    expect(movie.name).toBe('Up');
    expect(movie.ageRestriction).toBe(0);
  });

  it.each(['', '   ', 'x'.repeat(201)])('rejects the name %j', (name) => {
    expect(() => Movie.create({ name, now: NOW })).toThrow(
      InvalidMovieNameError,
    );
  });

  it.each([0, 21])('accepts the boundary age restriction %i', (age) => {
    expect(
      Movie.create({ name: 'A', ageRestriction: age, now: NOW }).ageRestriction,
    ).toBe(age);
  });

  it.each([-1, 22, 12.5, Number.NaN])(
    'rejects the age restriction %s with 422 INVALID_AGE_RESTRICTION',
    (ageRestriction) => {
      expect(() =>
        Movie.create({ name: 'A', ageRestriction, now: NOW }),
      ).toThrow(
        expect.objectContaining({ code: 'INVALID_AGE_RESTRICTION' }) as Error,
      );
      expect(() =>
        Movie.create({ name: 'A', ageRestriction, now: NOW }),
      ).toThrow(InvalidAgeRestrictionError);
    },
  );

  it('rejects an id that is not a UUID', () => {
    expect(() => Movie.create({ name: 'A', now: NOW, id: 'abc' })).toThrow(
      InvalidCatalogIdError,
    );
  });
});

describe('Movie.update', () => {
  it('changes name and age restriction and bumps updatedAt', () => {
    const movie = newMovie();

    movie.update({ name: 'Arrival (2016)', ageRestriction: 12 }, LATER);

    expect(movie).toMatchObject({
      name: 'Arrival (2016)',
      ageRestriction: 12,
      createdAt: NOW,
      updatedAt: LATER,
    });
  });

  it('keeps fields that are not given, and checks the new values', () => {
    const movie = newMovie();
    movie.update({ ageRestriction: 16 }, LATER);

    expect(movie.name).toBe('Arrival');
    expect(() => movie.update({ ageRestriction: 30 }, LATER)).toThrow(
      InvalidAgeRestrictionError,
    );
    expect(movie.ageRestriction).toBe(16);
  });
});

describe('Movie sessions', () => {
  it('adds a future session that belongs to the movie', () => {
    const movie = newMovie();

    const session = movie.addSession(TOMORROW_10, NOW, TZ);

    expect(session).toMatchObject({
      movieId: movie.id,
      date: '2026-12-10',
      roomNumber: 1,
      createdAt: NOW,
      deletedAt: null,
    });
    expect(session.timeSlot).toBe(TimeSlot.from('10:00-12:00'));
    expect(movie.sessions).toEqual([session]);
    expect(movie.findSession(session.id)).toBe(session);
  });

  it('refuses a session that has already started or is in the past (A13)', () => {
    const movie = newMovie();

    // Today 10:00-12:00 started exactly at NOW.
    expect(() =>
      movie.addSession({ ...TOMORROW_10, date: '2026-12-09' }, NOW, TZ),
    ).toThrow(SessionInPastError);
    expect(() =>
      movie.addSession({ ...TOMORROW_10, date: '2026-12-01' }, NOW, TZ),
    ).toThrow(SessionInPastError);
    // Later today is fine.
    expect(
      movie.addSession(
        { ...TOMORROW_10, date: '2026-12-09', timeSlot: '12:00-14:00' },
        NOW,
        TZ,
      ),
    ).toBeInstanceOf(Session);
  });

  it('judges "in the future" in the configured time zone', () => {
    // 2026-12-09 12:00 in Riyadh is 09:00 UTC, before NOW (10:00 UTC).
    expect(() =>
      newMovie().addSession(
        { ...TOMORROW_10, date: '2026-12-09', timeSlot: '12:00-14:00' },
        NOW,
        'Asia/Riyadh',
      ),
    ).toThrow(SessionInPastError);
  });

  it.each<[string, object, new () => Error]>([
    ['an impossible date', { date: '2026-02-30' }, InvalidSessionDateError],
    ['a badly written date', { date: '10/12/2026' }, InvalidSessionDateError],
    ['an unknown slot', { timeSlot: '09:00-11:00' }, InvalidTimeSlotError],
    ['room 0', { roomNumber: 0 }, InvalidRoomNumberError],
    ['a fractional room', { roomNumber: 1.5 }, InvalidRoomNumberError],
  ])('refuses %s', (_case, override, error) => {
    expect(() =>
      newMovie().addSession({ ...TOMORROW_10, ...override }, NOW, TZ),
    ).toThrow(error);
  });

  it('lists sessions earliest first', () => {
    const movie = newMovie();
    const late = movie.addSession(
      { ...TOMORROW_10, timeSlot: '22:00-00:00' },
      NOW,
      TZ,
    );
    const nextWeek = movie.addSession(
      { ...TOMORROW_10, date: '2026-12-16' },
      NOW,
      TZ,
    );
    const early = movie.addSession(TOMORROW_10, NOW, TZ);

    expect(movie.sessions).toEqual([early, late, nextWeek]);
  });

  it('reschedules a session into the future only', () => {
    const movie = newMovie();
    const session = movie.addSession(TOMORROW_10, NOW, TZ);

    movie.updateSession(
      session.id,
      { timeSlot: '18:00-20:00', roomNumber: 4 },
      LATER,
      TZ,
    );
    expect(session).toMatchObject({
      date: '2026-12-10',
      roomNumber: 4,
      updatedAt: LATER,
    });
    expect(session.timeSlot.value).toBe('18:00-20:00');

    expect(() =>
      movie.updateSession(session.id, { date: '2026-12-08' }, LATER, TZ),
    ).toThrow(SessionInPastError);
    expect(session.date).toBe('2026-12-10');
  });

  it('soft-deletes a session; it disappears from the list but is kept for saving', () => {
    const movie = newMovie();
    const session = movie.addSession(TOMORROW_10, NOW, TZ);

    movie.removeSession(session.id, LATER);

    expect(session.deletedAt).toEqual(LATER);
    expect(movie.sessions).toEqual([]);
    expect(movie.sessionsIncludingDeleted).toEqual([session]);
    expect(() => movie.removeSession(session.id, LATER)).toThrow(
      SessionNotFoundError,
    );
  });

  it('answers SESSION_NOT_FOUND for an unknown session', () => {
    expect(() =>
      newMovie().updateSession(MOVIE_ID, { roomNumber: 2 }, NOW, TZ),
    ).toThrow(SessionNotFoundError);
  });

  it('lists upcoming sessions: not ended yet (A3)', () => {
    const movie = newMovie();
    const session = movie.addSession(
      { ...TOMORROW_10, date: '2026-12-09', timeSlot: '12:00-14:00' },
      NOW,
      TZ,
    );

    expect(movie.upcomingSessions(NOW, TZ)).toEqual([session]);
    // Running: started but not ended, still upcoming.
    expect(
      movie.upcomingSessions(new Date('2026-12-09T13:00:00Z'), TZ),
    ).toEqual([session]);
    expect(session.hasStarted(new Date('2026-12-09T13:00:00Z'), TZ)).toBe(true);
    // Ended exactly at 14:00.
    expect(
      movie.upcomingSessions(new Date('2026-12-09T14:00:00Z'), TZ),
    ).toEqual([]);
  });
});

describe('Movie.delete', () => {
  it('soft-deletes the movie and all its sessions together', () => {
    const movie = newMovie();
    const a = movie.addSession(TOMORROW_10, NOW, TZ);
    const b = movie.addSession({ ...TOMORROW_10, roomNumber: 2 }, NOW, TZ);

    movie.delete(LATER);

    expect(movie).toMatchObject({ isDeleted: true, deletedAt: LATER });
    expect(a.deletedAt).toEqual(LATER);
    expect(b.deletedAt).toEqual(LATER);
  });

  it('can no longer be changed (404 MOVIE_NOT_FOUND)', () => {
    const movie = newMovie();
    movie.delete(LATER);

    expect(() => movie.update({ name: 'X' }, LATER)).toThrow(
      MovieNotFoundError,
    );
    expect(() => movie.addSession(TOMORROW_10, NOW, TZ)).toThrow(
      MovieNotFoundError,
    );
    expect(() => movie.delete(LATER)).toThrow(MovieNotFoundError);
  });
});

describe('Movie.allowsAge (A4)', () => {
  it('allows ages at or above the restriction', () => {
    const movie = newMovie();

    expect(movie.allowsAge(12)).toBe(false);
    expect(movie.allowsAge(13)).toBe(true);
    expect(movie.allowsAge(40)).toBe(true);
  });
});

describe('Movie.restore', () => {
  it('refuses a session that belongs to another movie', () => {
    const session = newMovie().addSession(TOMORROW_10, NOW, TZ);

    expect(() =>
      Movie.restore({
        id: MOVIE_ID,
        name: 'A',
        ageRestriction: 0,
        createdAt: NOW,
        updatedAt: NOW,
        deletedAt: null,
        sessions: [session],
      }),
    ).toThrow(SessionMovieMismatchError);
  });

  it('restores past sessions: "in the future" applies only when creating', () => {
    const past = Session.restore({
      id: '1c6f8a4e-3c1d-4f2a-9e7b-5d4c3b2a1f00',
      movieId: MOVIE_ID,
      date: '2020-01-01',
      timeSlot: TimeSlot.from('10:00-12:00'),
      roomNumber: 1,
      createdAt: NOW,
      updatedAt: NOW,
      deletedAt: null,
    });

    const movie = Movie.restore({
      id: MOVIE_ID,
      name: 'A',
      ageRestriction: 0,
      createdAt: NOW,
      updatedAt: NOW,
      deletedAt: null,
      sessions: [past],
    });

    expect(movie.sessions).toEqual([past]);
    expect(movie.upcomingSessions(NOW, TZ)).toEqual([]);
  });
});
