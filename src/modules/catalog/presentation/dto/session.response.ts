import { ApiProperty } from '@nestjs/swagger';
import type { SessionView } from '../../application/catalog.views.js';
import {
  TIME_SLOT_VALUES,
  type TimeSlotValue,
} from '../../domain/time-slot.js';

export class SessionResponse {
  @ApiProperty({
    format: 'uuid',
    example: '6a1d2c3b-4e5f-4a6b-8c7d-9e0f1a2b3c4d',
  })
  id: string;

  @ApiProperty({
    format: 'uuid',
    example: '0b6f8a4e-3c1d-4f2a-9e7b-5d4c3b2a1f00',
  })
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
    example: '2026-12-24T18:00:00.000Z',
    description: 'Start instant (UTC), from date + timeSlot in APP_TIMEZONE',
  })
  startsAt: Date;

  @ApiProperty({
    type: String,
    format: 'date-time',
    example: '2026-12-24T20:00:00.000Z',
  })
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
