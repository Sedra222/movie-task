import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  MAX_AGE_RESTRICTION,
  MIN_AGE_RESTRICTION,
  MOVIE_NAME_MAX_LENGTH,
} from '../../domain/movie.js';
import { CreateSessionDto } from './create-session.dto.js';

/** Most sessions one create request may carry. */
export const MAX_SESSIONS_PER_REQUEST = 50;

/** POST /movies (PLAN §5). */
export class CreateMovieDto {
  @ApiProperty({
    example: 'Arrival',
    minLength: 1,
    maxLength: MOVIE_NAME_MAX_LENGTH,
  })
  @IsString()
  @Length(1, MOVIE_NAME_MAX_LENGTH)
  @Matches(/\S/, { message: 'name must not be blank' })
  name: string;

  @ApiPropertyOptional({
    example: 13,
    minimum: MIN_AGE_RESTRICTION,
    maximum: MAX_AGE_RESTRICTION,
    default: MIN_AGE_RESTRICTION,
    description: 'Youngest age allowed to buy a ticket and watch',
  })
  @IsOptional()
  @IsInt()
  @Min(MIN_AGE_RESTRICTION)
  @Max(MAX_AGE_RESTRICTION)
  ageRestriction?: number;

  @ApiPropertyOptional({
    type: [CreateSessionDto],
    maxItems: MAX_SESSIONS_PER_REQUEST,
    description: 'Optional first sessions, saved together with the movie',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_SESSIONS_PER_REQUEST)
  @ValidateNested({ each: true })
  @Type(() => CreateSessionDto)
  sessions?: CreateSessionDto[];
}
