import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger';
import { paginate } from '../../../shared/infrastructure/pagination/paginated.js';
import { PaginationQueryDto } from '../../../shared/infrastructure/pagination/pagination-query.dto.js';
import { ApiErrorResponse } from '../../../shared/infrastructure/swagger/api-error.response.js';
import { Role } from '../../identity/domain/role.js';
import type { User } from '../../identity/domain/user.js';
import { CurrentUser } from '../../identity/presentation/decorators/current-user.decorator.js';
import { Roles } from '../../identity/presentation/decorators/roles.decorator.js';
import { TicketingService } from '../application/ticketing.service.js';
import { BuyTicketDto } from './dto/buy-ticket.dto.js';
import { ListTicketsQueryDto } from './dto/list-tickets-query.dto.js';
import {
  TicketPageResponse,
  TicketResponse,
  WatchHistoryItemResponse,
  WatchHistoryPageResponse,
} from './dto/ticket.response.js';
import { WatchMovieDto } from './dto/watch-movie.dto.js';

/**
 * The signed-in customer's tickets and watch history (PLAN §5). Customers
 * only: a manager gets 403 (PLAN §6 "Roles").
 */
@ApiTags('me')
@ApiBearerAuth()
@Roles(Role.CUSTOMER)
@ApiUnauthorizedResponse({
  type: ApiErrorResponse,
  description: 'Missing, invalid or expired token',
})
@ApiForbiddenResponse({
  type: ApiErrorResponse,
  description: 'Not a customer (FORBIDDEN)',
})
@Controller('me')
export class MeController {
  constructor(private readonly ticketing: TicketingService) {}

  @Post('tickets')
  @ApiOperation({ summary: 'Buy a ticket for a session' })
  @ApiCreatedResponse({ type: TicketResponse })
  @ApiBadRequestResponse({
    type: ApiErrorResponse,
    description: 'sessionId is not a UUID',
  })
  @ApiForbiddenResponse({
    type: ApiErrorResponse,
    description:
      'AGE_RESTRICTED: younger than the movie allows, or not a customer',
  })
  @ApiNotFoundResponse({
    type: ApiErrorResponse,
    description: 'SESSION_NOT_FOUND',
  })
  @ApiConflictResponse({
    type: ApiErrorResponse,
    description: 'TICKET_ALREADY_OWNED',
  })
  @ApiUnprocessableEntityResponse({
    type: ApiErrorResponse,
    description: 'SESSION_STARTED: tickets are sold only before the start',
  })
  async buy(
    @CurrentUser() user: User,
    @Body() body: BuyTicketDto,
  ): Promise<TicketResponse> {
    return TicketResponse.from(
      await this.ticketing.buyTicket(user.id, body.sessionId),
    );
  }

  @Get('tickets')
  @ApiOperation({ summary: 'My tickets, newest first, optionally by status' })
  @ApiOkResponse({ type: TicketPageResponse })
  @ApiBadRequestResponse({
    type: ApiErrorResponse,
    description: 'Invalid query',
  })
  async tickets(
    @CurrentUser() user: User,
    @Query() query: ListTicketsQueryDto,
  ): Promise<TicketPageResponse> {
    const page = await this.ticketing.listMyTickets(user.id, {
      offset: query.offset,
      limit: query.limit,
      status: query.status,
    });
    return paginate(
      page.items.map((view) => TicketResponse.from(view)),
      page.total,
      query,
    );
  }

  @Post('watch-history')
  @ApiOperation({
    summary: 'Watch a movie with one of my tickets',
    description: 'Uses the ticket (once). Allowed until the session ends.',
  })
  @ApiCreatedResponse({ type: WatchHistoryItemResponse })
  @ApiBadRequestResponse({
    type: ApiErrorResponse,
    description: 'ticketId is not a UUID',
  })
  @ApiForbiddenResponse({
    type: ApiErrorResponse,
    description: 'AGE_RESTRICTED, or not a customer',
  })
  @ApiNotFoundResponse({
    type: ApiErrorResponse,
    description: "TICKET_NOT_FOUND: unknown, or someone else's ticket",
  })
  @ApiConflictResponse({
    type: ApiErrorResponse,
    description: 'TICKET_ALREADY_USED',
  })
  @ApiUnprocessableEntityResponse({
    type: ApiErrorResponse,
    description: 'TICKET_EXPIRED: the session ended or was deleted',
  })
  async watch(
    @CurrentUser() user: User,
    @Body() body: WatchMovieDto,
  ): Promise<WatchHistoryItemResponse> {
    return WatchHistoryItemResponse.from(
      await this.ticketing.watch(user.id, body.ticketId),
    );
  }

  @Get('watch-history')
  @ApiOperation({
    summary: 'Movies I watched, most recent first',
    description: 'Still lists movies and sessions deleted afterwards.',
  })
  @ApiOkResponse({ type: WatchHistoryPageResponse })
  @ApiBadRequestResponse({
    type: ApiErrorResponse,
    description: 'Invalid query',
  })
  async watchHistory(
    @CurrentUser() user: User,
    @Query() query: PaginationQueryDto,
  ): Promise<WatchHistoryPageResponse> {
    const page = await this.ticketing.watchHistory(user.id, {
      offset: query.offset,
      limit: query.limit,
    });
    return paginate(
      page.items.map((view) => WatchHistoryItemResponse.from(view)),
      page.total,
      query,
    );
  }
}
