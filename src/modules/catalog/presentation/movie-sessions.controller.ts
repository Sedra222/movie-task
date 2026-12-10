import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger';
import { ApiErrorResponse } from '../../../shared/infrastructure/swagger/api-error.response.js';
import { Role } from '../../identity/domain/role.js';
import { Roles } from '../../identity/presentation/decorators/roles.decorator.js';
import { CatalogService } from '../application/catalog.service.js';
import { CreateSessionDto } from './dto/create-session.dto.js';
import { ListSessionsQueryDto } from './dto/list-sessions-query.dto.js';
import { SessionResponse } from './dto/session.response.js';
import { UpdateSessionDto } from './dto/update-session.dto.js';

const UUID = new ParseUUIDPipe();

@ApiTags('sessions')
@ApiBearerAuth()
@ApiUnauthorizedResponse({
  type: ApiErrorResponse,
  description: 'Missing, invalid or expired token',
})
@ApiNotFoundResponse({
  type: ApiErrorResponse,
  description: 'MOVIE_NOT_FOUND or SESSION_NOT_FOUND',
})
@Controller('movies/:movieId/sessions')
export class MovieSessionsController {
  constructor(private readonly catalog: CatalogService) {}

  @Get()
  @ApiOperation({
    summary: "A movie's sessions, upcoming only unless includePast",
  })
  @ApiOkResponse({ type: [SessionResponse] })
  @ApiBadRequestResponse({
    type: ApiErrorResponse,
    description: 'Invalid id or query',
  })
  async list(
    @Param('movieId', UUID) movieId: string,
    @Query() query: ListSessionsQueryDto,
  ): Promise<SessionResponse[]> {
    const views = await this.catalog.listSessions(movieId, {
      includePast: query.includePast,
    });
    return views.map((view) => SessionResponse.from(view));
  }

  @Post()
  @Roles(Role.MANAGER)
  @ApiOperation({ summary: 'Add a session to a movie (manager)' })
  @ApiCreatedResponse({ type: SessionResponse })
  @ApiBadRequestResponse({
    type: ApiErrorResponse,
    description: 'Invalid body or id',
  })
  @ApiForbiddenResponse({
    type: ApiErrorResponse,
    description: 'Not a manager',
  })
  @ApiUnprocessableEntityResponse({
    type: ApiErrorResponse,
    description: 'SESSION_IN_PAST',
  })
  async create(
    @Param('movieId', UUID) movieId: string,
    @Body() body: CreateSessionDto,
  ): Promise<SessionResponse> {
    return SessionResponse.from(
      await this.catalog.addSession(movieId, {
        date: body.date,
        timeSlot: body.timeSlot,
        roomNumber: body.roomNumber,
      }),
    );
  }

  @Patch(':sessionId')
  @Roles(Role.MANAGER)
  @ApiOperation({ summary: 'Move a session or change its room (manager)' })
  @ApiOkResponse({ type: SessionResponse })
  @ApiBadRequestResponse({
    type: ApiErrorResponse,
    description: 'Invalid body or id',
  })
  @ApiForbiddenResponse({
    type: ApiErrorResponse,
    description: 'Not a manager',
  })
  @ApiConflictResponse({
    type: ApiErrorResponse,
    description: 'SESSION_HAS_TICKETS: tickets were already sold',
  })
  @ApiUnprocessableEntityResponse({
    type: ApiErrorResponse,
    description: 'SESSION_IN_PAST',
  })
  async update(
    @Param('movieId', UUID) movieId: string,
    @Param('sessionId', UUID) sessionId: string,
    @Body() body: UpdateSessionDto,
  ): Promise<SessionResponse> {
    return SessionResponse.from(
      await this.catalog.updateSession(movieId, sessionId, {
        date: body.date,
        timeSlot: body.timeSlot,
        roomNumber: body.roomNumber,
      }),
    );
  }

  @Delete(':sessionId')
  @Roles(Role.MANAGER)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Soft-delete a session (manager)' })
  @ApiNoContentResponse({ description: 'Deleted' })
  @ApiBadRequestResponse({
    type: ApiErrorResponse,
    description: 'id is not a UUID',
  })
  @ApiForbiddenResponse({
    type: ApiErrorResponse,
    description: 'Not a manager',
  })
  @ApiConflictResponse({
    type: ApiErrorResponse,
    description: 'SESSION_HAS_ACTIVE_TICKETS',
  })
  async remove(
    @Param('movieId', UUID) movieId: string,
    @Param('sessionId', UUID) sessionId: string,
  ): Promise<void> {
    await this.catalog.deleteSession(movieId, sessionId);
  }
}
