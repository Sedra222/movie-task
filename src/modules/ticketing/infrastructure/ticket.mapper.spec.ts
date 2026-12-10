import { Ticket } from '../domain/ticket.js';
import { InvalidTicketError } from '../domain/ticketing.errors.js';
import { TicketMapper } from './ticket.mapper.js';
import { TicketOrmEntity } from './ticket.orm-entity.js';

function row(overrides: Partial<TicketOrmEntity> = {}): TicketOrmEntity {
  return Object.assign(new TicketOrmEntity(), {
    id: '0b6f8a4e-3c1d-4f2a-9e7b-5d4c3b2a1f00',
    userId: '1c6f8a4e-3c1d-4f2a-9e7b-5d4c3b2a1f00',
    sessionId: '2d6f8a4e-3c1d-4f2a-9e7b-5d4c3b2a1f00',
    purchasedAt: new Date('2026-12-09T10:00:00.000Z'),
    watchedAt: new Date('2026-12-09T19:00:00.000Z'),
    ...overrides,
  });
}

describe('TicketMapper', () => {
  it('round-trips without losing data', () => {
    const original = row();

    const ticket = TicketMapper.toDomain(original);

    expect(ticket).toBeInstanceOf(Ticket);
    expect(ticket.isUsed).toBe(true);
    expect({ ...TicketMapper.toOrm(ticket) }).toEqual({ ...original });
  });

  it('keeps an unused ticket unused', () => {
    expect(TicketMapper.toDomain(row({ watchedAt: null })).isUsed).toBe(false);
  });

  it('refuses a corrupt row', () => {
    expect(() => TicketMapper.toDomain(row({ sessionId: 'nope' }))).toThrow(
      InvalidTicketError,
    );
  });
});
