import { ApiProperty } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';

/** POST /me/tickets (PLAN §5). */
export class BuyTicketDto {
  @ApiProperty({
    format: 'uuid',
    example: '6a1d2c3b-4e5f-4a6b-8c7d-9e0f1a2b3c4d',
  })
  @IsUUID()
  sessionId: string;
}
