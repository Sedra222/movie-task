import { PartialType } from '@nestjs/swagger';
import { CreateSessionDto } from './create-session.dto.js';

/** PATCH /movies/:movieId/sessions/:sessionId: any of date, timeSlot, roomNumber. */
export class UpdateSessionDto extends PartialType(CreateSessionDto) {}
