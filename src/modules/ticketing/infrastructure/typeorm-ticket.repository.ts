import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Not, QueryFailedError, Repository } from 'typeorm';
import { isUniqueViolation } from '../../../shared/infrastructure/filters/query-failed.filter.js';
import type { Ticket } from '../domain/ticket.js';
import type {
  TicketPageQuery,
  TicketRepository,
} from '../domain/ticket.repository.js';
import { TicketAlreadyOwnedError } from '../domain/ticketing.errors.js';
import { TicketMapper } from './ticket.mapper.js';
import { TicketOrmEntity } from './ticket.orm-entity.js';

/** TicketRepository backed by TypeORM. Bound to TICKET_REPOSITORY in TicketingModule. */
@Injectable()
export class TypeOrmTicketRepository implements TicketRepository {
  constructor(
    @InjectRepository(TicketOrmEntity)
    private readonly rows: Repository<TicketOrmEntity>,
  ) {}

  async findById(id: string): Promise<Ticket | null> {
    const row = await this.rows.findOneBy({ id });
    return row ? TicketMapper.toDomain(row) : null;
  }

  existsForUserAndSession(userId: string, sessionId: string): Promise<boolean> {
    return this.rows.existsBy({ userId, sessionId });
  }

  async insert(ticket: Ticket): Promise<void> {
    try {
      // insert(), not save(): a new ticket must never overwrite a row.
      await this.rows.insert(TicketMapper.toOrm(ticket));
    } catch (error: unknown) {
      if (
        error instanceof QueryFailedError &&
        isUniqueViolation(error as QueryFailedError<Error>)
      ) {
        throw new TicketAlreadyOwnedError();
      }
      throw error;
    }
  }

  async markWatched(ticket: Ticket): Promise<boolean> {
    const result = await this.rows.update(
      { id: ticket.id, watchedAt: IsNull() },
      { watchedAt: ticket.watchedAt },
    );
    return result.affected === 1;
  }

  async findAllByUser(userId: string): Promise<Ticket[]> {
    const rows = await this.rows.find({
      where: { userId },
      order: { purchasedAt: 'DESC', id: 'ASC' },
    });
    return rows.map((row) => TicketMapper.toDomain(row));
  }

  async findWatchedByUser(
    userId: string,
    page: TicketPageQuery,
  ): Promise<{ items: Ticket[]; total: number }> {
    const [rows, total] = await this.rows.findAndCount({
      where: { userId, watchedAt: Not(IsNull()) },
      order: { watchedAt: 'DESC', id: 'ASC' },
      skip: page.offset,
      take: page.limit,
    });
    return { items: rows.map((row) => TicketMapper.toDomain(row)), total };
  }
}
