import { ApiProperty } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';

/** POST /me/tickets (PLAN §5). */
export class BuyTicketDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  sessionId: string;
}
