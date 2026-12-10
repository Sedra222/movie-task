import { ApiProperty } from '@nestjs/swagger';
import type { SessionDetails } from '../../../catalog/application/catalog.views.js';
import { SessionResponse } from '../../../catalog/presentation/dto/session.response.js';
import { PageMetaResponse } from '../../../../shared/infrastructure/pagination/page-meta.response.js';
import { TICKET_STATUSES, type TicketStatus } from '../../domain/ticket.js';
import type {
  TicketView,
  WatchHistoryItemView,
} from '../../application/ticketing.views.js';

/** The movie a ticket is for, as it is now (it may have been deleted since). */
export class TicketMovieResponse {
  @ApiProperty({
    format: 'uuid',
    example: '0b6f8a4e-3c1d-4f2a-9e7b-5d4c3b2a1f00',
  })
  id: string;

  @ApiProperty({ example: 'Arrival' })
  name: string;

  @ApiProperty({ example: 13 })
  ageRestriction: number;

  static from({ movie }: SessionDetails): TicketMovieResponse {
    const response = new TicketMovieResponse();
    response.id = movie.id;
    response.name = movie.name;
    response.ageRestriction = movie.ageRestriction;
    return response;
  }
}

export class TicketResponse {
  @ApiProperty({
    format: 'uuid',
    example: '9c8b7a6d-5e4f-4d3c-a2b1-0f9e8d7c6b5a',
  })
  id: string;

  @ApiProperty({ enum: TICKET_STATUSES, example: 'valid' })
  status: TicketStatus;

  @ApiProperty({
    type: String,
    format: 'date-time',
    example: '2026-12-20T12:00:00.000Z',
  })
  purchasedAt: Date;

  @ApiProperty({
    type: String,
    format: 'date-time',
    nullable: true,
    example: null,
  })
  watchedAt: Date | null;

  @ApiProperty({ type: TicketMovieResponse })
  movie: TicketMovieResponse;

  @ApiProperty({ type: SessionResponse })
  session: SessionResponse;

  static from({ ticket, status, details }: TicketView): TicketResponse {
    const response = new TicketResponse();
    response.id = ticket.id;
    response.status = status;
    response.purchasedAt = ticket.purchasedAt;
    response.watchedAt = ticket.watchedAt;
    response.movie = TicketMovieResponse.from(details);
    response.session = SessionResponse.from(details);
    return response;
  }
}

/** PLAN §5 WatchHistoryItem {movie, session, watchedAt}, plus the ticket id. */
export class WatchHistoryItemResponse {
  @ApiProperty({
    format: 'uuid',
    example: '9c8b7a6d-5e4f-4d3c-a2b1-0f9e8d7c6b5a',
  })
  ticketId: string;

  @ApiProperty({
    type: String,
    format: 'date-time',
    example: '2026-12-24T18:10:00.000Z',
  })
  watchedAt: Date;

  @ApiProperty({ type: TicketMovieResponse })
  movie: TicketMovieResponse;

  @ApiProperty({ type: SessionResponse })
  session: SessionResponse;

  static from({
    ticket,
    watchedAt,
    details,
  }: WatchHistoryItemView): WatchHistoryItemResponse {
    const response = new WatchHistoryItemResponse();
    response.ticketId = ticket.id;
    response.watchedAt = watchedAt;
    response.movie = TicketMovieResponse.from(details);
    response.session = SessionResponse.from(details);
    return response;
  }
}

export class TicketPageResponse {
  @ApiProperty({ type: [TicketResponse] })
  items: TicketResponse[];

  @ApiProperty({ type: PageMetaResponse })
  meta: PageMetaResponse;
}

export class WatchHistoryPageResponse {
  @ApiProperty({ type: [WatchHistoryItemResponse] })
  items: WatchHistoryItemResponse[];

  @ApiProperty({ type: PageMetaResponse })
  meta: PageMetaResponse;
}
