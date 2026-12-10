import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional } from 'class-validator';
import { PaginationQueryDto } from '../../../../shared/infrastructure/pagination/pagination-query.dto.js';
import { TICKET_STATUSES, type TicketStatus } from '../../domain/ticket.js';

/** GET /me/tickets: pagination plus an optional status (PLAN §5). */
export class ListTicketsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    enum: TICKET_STATUSES,
    description:
      'valid: unused and the session has not ended; used: watched; expired: unused but the session ended or was deleted',
  })
  @IsOptional()
  @IsIn(TICKET_STATUSES)
  status?: TicketStatus;
}
