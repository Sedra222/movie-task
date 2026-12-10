import { Movie } from '../domain/movie.js';
import { InvalidAgeRestrictionError } from '../domain/catalog.errors.js';
import { MovieMapper } from './movie.mapper.js';
import { MovieOrmEntity } from './movie.orm-entity.js';
import { SessionOrmEntity } from './session.orm-entity.js';

const NOW = new Date('2026-12-09T10:00:00.000Z');
const LATER = new Date('2026-12-09T11:00:00.000Z');
const MOVIE_ID = '0b6f8a4e-3c1d-4f2a-9e7b-5d4c3b2a1f00';
const SESSION_ID = '1c6f8a4e-3c1d-4f2a-9e7b-5d4c3b2a1f00';

function movieRow(overrides: Partial<MovieOrmEntity> = {}): MovieOrmEntity {
  return Object.assign(new MovieOrmEntity(), {
    id: MOVIE_ID,
    name: 'Arrival',
    ageRestriction: 13,
    createdAt: NOW,
    updatedAt: LATER,
    deletedAt: null,
    ...overrides,
  });
}

function sessionRow(): SessionOrmEntity {
  return Object.assign(new SessionOrmEntity(), {
    id: SESSION_ID,
    movieId: MOVIE_ID,
    date: '2026-12-10',
    timeSlot: '22:00-00:00',
    roomNumber: 3,
    createdAt: NOW,
    updatedAt: NOW,
    deletedAt: null,
  });
}

describe('MovieMapper', () => {
  it('maps rows to a Movie aggregate with its sessions', () => {
    const movie = MovieMapper.toDomain(movieRow(), [sessionRow()]);

    expect(movie).toBeInstanceOf(Movie);
    expect(movie).toMatchObject({
      id: MOVIE_ID,
      name: 'Arrival',
      ageRestriction: 13,
      createdAt: NOW,
      updatedAt: LATER,
      deletedAt: null,
    });
    expect(movie.sessions).toHaveLength(1);
    expect(movie.sessions[0]).toMatchObject({
      id: SESSION_ID,
      movieId: MOVIE_ID,
      date: '2026-12-10',
      roomNumber: 3,
    });
    expect(movie.sessions[0].timeSlot.value).toBe('22:00-00:00');
  });

  it('round-trips without losing data', () => {
    const movie = movieRow();
    const session = sessionRow();

    const result = MovieMapper.toOrm(MovieMapper.toDomain(movie, [session]));

    expect(result.movie).toBeInstanceOf(MovieOrmEntity);
    expect({ ...result.movie }).toEqual({ ...movie });
    expect(result.sessions.map((row) => ({ ...row }))).toEqual([
      { ...session },
    ]);
  });

  it('includes sessions deleted through the aggregate, so the deletion is saved', () => {
    const movie = MovieMapper.toDomain(movieRow(), [sessionRow()]);
    movie.removeSession(SESSION_ID, LATER);

    const { sessions } = MovieMapper.toOrm(movie);

    expect(sessions).toHaveLength(1);
    expect(sessions[0]).toMatchObject({ id: SESSION_ID, deletedAt: LATER });
  });

  it('refuses rows that break a domain invariant', () => {
    expect(() =>
      MovieMapper.toDomain(movieRow({ ageRestriction: 30 }), []),
    ).toThrow(InvalidAgeRestrictionError);
  });
});
