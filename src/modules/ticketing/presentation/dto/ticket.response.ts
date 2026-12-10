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
  @ApiProperty({ format: 'uuid' })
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
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ enum: TICKET_STATUSES, example: 'valid' })
  status: TicketStatus;

  @ApiProperty({ type: String, format: 'date-time' })
  purchasedAt: Date;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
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
  @ApiProperty({ format: 'uuid' })
  ticketId: string;

  @ApiProperty({ type: String, format: 'date-time' })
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
