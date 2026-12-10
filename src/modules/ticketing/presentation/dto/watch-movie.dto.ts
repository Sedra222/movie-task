import { ApiProperty } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';

/** POST /me/watch-history (PLAN §5): use one of my tickets. */
export class WatchMovieDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  ticketId: string;
}
