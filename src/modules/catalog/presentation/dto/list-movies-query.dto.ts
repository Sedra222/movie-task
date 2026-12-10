import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Max,
  Min,
} from 'class-validator';
import { PaginationQueryDto } from '../../../../shared/infrastructure/pagination/pagination-query.dto.js';
import { parseBooleanQuery } from '../../../../shared/infrastructure/validation/boolean-query.js';
import { IsCalendarDate } from '../../../../shared/infrastructure/validation/is-calendar-date.decorator.js';
import {
  MAX_AGE_RESTRICTION,
  MIN_AGE_RESTRICTION,
  MOVIE_NAME_MAX_LENGTH,
} from '../../domain/movie.js';
import {
  MOVIE_SORT_FIELDS,
  type MovieSortField,
  SORT_ORDERS,
  type SortOrder,
} from '../../domain/movie.repository.js';

/** GET /movies: pagination plus the O3 filters and sorting (PLAN §5). */
export class ListMoviesQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    description: 'Part of the movie name, case-insensitive',
    example: 'arr',
  })
  @IsOptional()
  @IsString()
  @Length(1, MOVIE_NAME_MAX_LENGTH)
  name?: string;

  @ApiPropertyOptional({
    description: 'Exact age restriction',
    example: 13,
    minimum: MIN_AGE_RESTRICTION,
    maximum: MAX_AGE_RESTRICTION,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(MIN_AGE_RESTRICTION)
  @Max(MAX_AGE_RESTRICTION)
  ageRestriction?: number;

  @ApiPropertyOptional({
    description: 'Age restriction at most this',
    example: 16,
    minimum: MIN_AGE_RESTRICTION,
    maximum: MAX_AGE_RESTRICTION,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(MIN_AGE_RESTRICTION)
  @Max(MAX_AGE_RESTRICTION)
  maxAgeRestriction?: number;

  @ApiPropertyOptional({
    description: 'Only movies with a session on this local date',
    format: 'date',
    example: '2026-12-24',
  })
  @IsOptional()
  @IsCalendarDate()
  sessionDate?: string;

  @ApiPropertyOptional({
    description: "Only movies the caller is old enough to watch (caller's age)",
    type: Boolean,
    default: false,
  })
  @IsOptional()
  @Transform(parseBooleanQuery)
  @IsBoolean()
  eligibleOnly: boolean = false;

  @ApiPropertyOptional({ enum: MOVIE_SORT_FIELDS, default: 'createdAt' })
  @IsOptional()
  @IsIn(MOVIE_SORT_FIELDS)
  sortBy: MovieSortField = 'createdAt';

  @ApiPropertyOptional({ enum: SORT_ORDERS, default: 'DESC' })
  @IsOptional()
  @IsIn(SORT_ORDERS)
  order: SortOrder = 'DESC';
}
