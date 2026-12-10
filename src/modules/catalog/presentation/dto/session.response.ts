import { ApiProperty } from '@nestjs/swagger';
import type { SessionView } from '../../application/catalog.views.js';
import {
  TIME_SLOT_VALUES,
  type TimeSlotValue,
} from '../../domain/time-slot.js';

export class SessionResponse {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ format: 'uuid' })
  movieId: string;

  @ApiProperty({ format: 'date', example: '2026-12-24' })
  date: string;

  @ApiProperty({ enum: TIME_SLOT_VALUES, example: '18:00-20:00' })
  timeSlot: TimeSlotValue;

  @ApiProperty({ example: 3 })
  roomNumber: number;

  @ApiProperty({
    type: String,
    format: 'date-time',
    description: 'Start instant (UTC), from date + timeSlot in APP_TIMEZONE',
  })
  startsAt: Date;

  @ApiProperty({ type: String, format: 'date-time' })
  endsAt: Date;

  static from({ session, startsAt, endsAt }: SessionView): SessionResponse {
    const response = new SessionResponse();
    response.id = session.id;
    response.movieId = session.movieId;
    response.date = session.date;
    response.timeSlot = session.timeSlot.value;
    response.roomNumber = session.roomNumber;
    response.startsAt = startsAt;
    response.endsAt = endsAt;
    return response;
  }
}
