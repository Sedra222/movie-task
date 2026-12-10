import { ApiProperty } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';

/** POST /me/watch-history (PLAN §5): use one of my tickets. */
export class WatchMovieDto {
  @ApiProperty({
    format: 'uuid',
    example: '9c8b7a6d-5e4f-4d3c-a2b1-0f9e8d7c6b5a',
  })
  @IsUUID()
  ticketId: string;
}
