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
import { paginate } from '../../../shared/infrastructure/pagination/paginated.js';
import { ApiErrorResponse } from '../../../shared/infrastructure/swagger/api-error.response.js';
import { Role } from '../../identity/domain/role.js';
import type { User } from '../../identity/domain/user.js';
import { CurrentUser } from '../../identity/presentation/decorators/current-user.decorator.js';
import { Roles } from '../../identity/presentation/decorators/roles.decorator.js';
import { CatalogService } from '../application/catalog.service.js';
import { CreateMovieDto } from './dto/create-movie.dto.js';
import { ListMoviesQueryDto } from './dto/list-movies-query.dto.js';
import { MoviePageResponse, MovieResponse } from './dto/movie.response.js';
import { UpdateMovieDto } from './dto/update-movie.dto.js';

const UUID = new ParseUUIDPipe();

@ApiTags('movies')
@ApiBearerAuth()
@ApiUnauthorizedResponse({
  type: ApiErrorResponse,
  description: 'Missing, invalid or expired token',
})
@Controller('movies')
export class MoviesController {
  constructor(private readonly catalog: CatalogService) {}

  @Get()
  @ApiOperation({
    summary: 'List movies with their upcoming sessions (any signed-in user)',
  })
  @ApiOkResponse({ type: MoviePageResponse })
  @ApiBadRequestResponse({
    type: ApiErrorResponse,
    description: 'Invalid query',
  })
  async list(
    @Query() query: ListMoviesQueryDto,
    @CurrentUser() user: User,
  ): Promise<MoviePageResponse> {
    const page = await this.catalog.listMovies({
      offset: query.offset,
      limit: query.limit,
      filter: {
        nameContains: query.name,
        ageRestriction: query.ageRestriction,
        maxAgeRestriction: query.maxAgeRestriction,
        sessionDate: query.sessionDate,
      },
      viewerAge: query.eligibleOnly ? user.age : undefined,
      sortBy: query.sortBy,
      order: query.order,
    });
    return paginate(
      page.items.map((view) => MovieResponse.from(view)),
      page.total,
      query,
    );
  }

  @Get(':id')
  @ApiOperation({ summary: 'One movie with its upcoming sessions' })
  @ApiOkResponse({ type: MovieResponse })
  @ApiBadRequestResponse({
    type: ApiErrorResponse,
    description: 'id is not a UUID',
  })
  @ApiNotFoundResponse({
    type: ApiErrorResponse,
    description: 'MOVIE_NOT_FOUND',
  })
  async get(@Param('id', UUID) id: string): Promise<MovieResponse> {
    return MovieResponse.from(await this.catalog.getMovie(id));
  }

  @Post()
  @Roles(Role.MANAGER)
  @ApiOperation({
    summary: 'Create a movie, optionally with sessions (manager)',
  })
  @ApiCreatedResponse({ type: MovieResponse })
  @ApiBadRequestResponse({
    type: ApiErrorResponse,
    description: 'Invalid body',
  })
  @ApiForbiddenResponse({
    type: ApiErrorResponse,
    description: 'Not a manager',
  })
  @ApiUnprocessableEntityResponse({
    type: ApiErrorResponse,
    description: 'SESSION_IN_PAST or another domain rule',
  })
  async create(@Body() body: CreateMovieDto): Promise<MovieResponse> {
    return MovieResponse.from(
      await this.catalog.createMovie({
        name: body.name,
        ageRestriction: body.ageRestriction,
        sessions: body.sessions?.map((session) => ({
          date: session.date,
          timeSlot: session.timeSlot,
          roomNumber: session.roomNumber,
        })),
      }),
    );
  }

  @Patch(':id')
  @Roles(Role.MANAGER)
  @ApiOperation({ summary: 'Change name and/or age restriction (manager)' })
  @ApiOkResponse({ type: MovieResponse })
  @ApiBadRequestResponse({
    type: ApiErrorResponse,
    description: 'Invalid body or id',
  })
  @ApiForbiddenResponse({
    type: ApiErrorResponse,
    description: 'Not a manager',
  })
  @ApiNotFoundResponse({
    type: ApiErrorResponse,
    description: 'MOVIE_NOT_FOUND',
  })
  @ApiUnprocessableEntityResponse({ type: ApiErrorResponse })
  async update(
    @Param('id', UUID) id: string,
    @Body() body: UpdateMovieDto,
  ): Promise<MovieResponse> {
    return MovieResponse.from(
      await this.catalog.updateMovie(id, {
        name: body.name,
        ageRestriction: body.ageRestriction,
      }),
    );
  }

  @Delete(':id')
  @Roles(Role.MANAGER)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Soft-delete a movie and its sessions (manager)',
    description:
      'Watch history keeps the movie. Blocked while unused tickets exist.',
  })
  @ApiNoContentResponse({ description: 'Deleted' })
  @ApiBadRequestResponse({
    type: ApiErrorResponse,
    description: 'id is not a UUID',
  })
  @ApiForbiddenResponse({
    type: ApiErrorResponse,
    description: 'Not a manager',
  })
  @ApiNotFoundResponse({
    type: ApiErrorResponse,
    description: 'MOVIE_NOT_FOUND',
  })
  @ApiConflictResponse({
    type: ApiErrorResponse,
    description: 'MOVIE_HAS_ACTIVE_TICKETS',
  })
  async remove(@Param('id', UUID) id: string): Promise<void> {
    await this.catalog.deleteMovie(id);
  }
}
