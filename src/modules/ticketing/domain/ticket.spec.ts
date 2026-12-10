import { Ticket, type Screening } from './ticket.js';
import {
  AgeRestrictedError,
  InvalidTicketError,
  SessionStartedError,
  TicketAlreadyUsedError,
  TicketExpiredError,
} from './ticketing.errors.js';

const USER_ID = '0b6f8a4e-3c1d-4f2a-9e7b-5d4c3b2a1f00';
const OTHER_ID = '1c6f8a4e-3c1d-4f2a-9e7b-5d4c3b2a1f00';
const SESSION_ID = '2d6f8a4e-3c1d-4f2a-9e7b-5d4c3b2a1f00';
const NOW = new Date('2026-12-09T10:00:00.000Z');

const SCREENING: Screening = {
  startsAt: new Date('2026-12-09T18:00:00.000Z'),
  endsAt: new Date('2026-12-09T20:00:00.000Z'),
  ageRestriction: 13,
  available: true,
};

function buy(
  overrides: {
    buyerAge?: number;
    screening?: Partial<Screening>;
    now?: Date;
  } = {},
) {
  return Ticket.purchase({
    userId: USER_ID,
    sessionId: SESSION_ID,
    buyerAge: overrides.buyerAge ?? 20,
    screening: { ...SCREENING, ...overrides.screening },
    now: overrides.now ?? NOW,
  });
}

describe('Ticket.purchase', () => {
  it('creates an unused ticket bought now', () => {
    const ticket = buy();

    expect(ticket).toMatchObject({
      userId: USER_ID,
      sessionId: SESSION_ID,
      purchasedAt: NOW,
      watchedAt: null,
      isUsed: false,
    });
    expect(ticket.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(ticket.isOwnedBy(USER_ID)).toBe(true);
    expect(ticket.isOwnedBy(OTHER_ID)).toBe(false);
  });

  it('is refused once the session has started (422 SESSION_STARTED, A11)', () => {
    expect(() => buy({ now: SCREENING.startsAt })).toThrow(SessionStartedError);
    expect(() => buy({ now: new Date('2026-12-09T19:00:00Z') })).toThrow(
      SessionStartedError,
    );
  });

  it('enforces the age restriction (403 AGE_RESTRICTED, A4)', () => {
    expect(() => buy({ buyerAge: 12 })).toThrow(AgeRestrictedError);
    expect(buy({ buyerAge: 13 })).toBeInstanceOf(Ticket);
  });

  it('checks "started" before age, as PLAN §6 orders them', () => {
    expect(() => buy({ buyerAge: 5, now: SCREENING.startsAt })).toThrow(
      SessionStartedError,
    );
  });
});

describe('Ticket.watch', () => {
  const during = new Date('2026-12-09T19:00:00.000Z');

  it('uses the ticket: watchedAt is set', () => {
    const ticket = buy();

    ticket.watch({ viewerAge: 20, screening: SCREENING, now: during });

    expect(ticket.watchedAt).toEqual(during);
    expect(ticket.isUsed).toBe(true);
  });

  it('is allowed before the session starts too, until it ends (A6)', () => {
    const ticket = buy();

    ticket.watch({ viewerAge: 20, screening: SCREENING, now: NOW });

    expect(ticket.isUsed).toBe(true);
  });

  it('works only once (409 TICKET_ALREADY_USED)', () => {
    const ticket = buy();
    ticket.watch({ viewerAge: 20, screening: SCREENING, now: during });

    expect(() =>
      ticket.watch({ viewerAge: 20, screening: SCREENING, now: during }),
    ).toThrow(TicketAlreadyUsedError);
  });

  it('is refused after the session ended or once it was deleted (422 TICKET_EXPIRED)', () => {
    expect(() =>
      buy().watch({
        viewerAge: 20,
        screening: SCREENING,
        now: SCREENING.endsAt,
      }),
    ).toThrow(TicketExpiredError);
    expect(() =>
      buy().watch({
        viewerAge: 20,
        screening: { ...SCREENING, available: false },
        now: during,
      }),
    ).toThrow(TicketExpiredError);
  });

  it('checks the age again (403), e.g. after the restriction was raised', () => {
    expect(() =>
      buy().watch({
        viewerAge: 20,
        screening: { ...SCREENING, ageRestriction: 21 },
        now: during,
      }),
    ).toThrow(AgeRestrictedError);
  });
});

describe('Ticket.status', () => {
  it('is valid, then expired, or used once watched (A6, A7)', () => {
    const ticket = buy();

    expect(ticket.status(SCREENING, NOW)).toBe('valid');
    expect(ticket.status(SCREENING, SCREENING.endsAt)).toBe('expired');
    expect(ticket.status({ ...SCREENING, available: false }, NOW)).toBe(
      'expired',
    );

    ticket.watch({ viewerAge: 20, screening: SCREENING, now: NOW });
    expect(ticket.status(SCREENING, SCREENING.endsAt)).toBe('used');
  });
});

describe('Ticket.restore', () => {
  it('refuses bad ids and dates', () => {
    const props = {
      id: OTHER_ID,
      userId: USER_ID,
      sessionId: SESSION_ID,
      purchasedAt: NOW,
      watchedAt: null,
    };

    expect(Ticket.restore(props).id).toBe(OTHER_ID);
    expect(() => Ticket.restore({ ...props, userId: 'x' })).toThrow(
      InvalidTicketError,
    );
    expect(() =>
      Ticket.restore({ ...props, watchedAt: new Date('nope') }),
    ).toThrow(InvalidTicketError);
  });
});
