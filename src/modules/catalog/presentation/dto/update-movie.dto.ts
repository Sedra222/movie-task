import { OmitType, PartialType } from '@nestjs/swagger';
import { CreateMovieDto } from './create-movie.dto.js';

/** PATCH /movies/:id: name and/or ageRestriction. Sessions have their own routes. */
export class UpdateMovieDto extends PartialType(
  OmitType(CreateMovieDto, ['sessions'] as const),
) {}
