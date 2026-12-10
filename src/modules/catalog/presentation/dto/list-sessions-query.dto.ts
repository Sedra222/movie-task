import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsOptional } from 'class-validator';
import { parseBooleanQuery } from '../../../../shared/infrastructure/validation/boolean-query.js';

/** GET /movies/:id/sessions (PLAN §5). */
export class ListSessionsQueryDto {
  @ApiPropertyOptional({
    description: 'Also return sessions that have already ended',
    type: Boolean,
    default: false,
  })
  @IsOptional()
  @Transform(parseBooleanQuery)
  @IsBoolean()
  includePast: boolean = false;
}
