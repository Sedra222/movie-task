import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsInt, Max, Min } from 'class-validator';
import { IsCalendarDate } from '../../../../shared/infrastructure/validation/is-calendar-date.decorator.js';
import {
  TIME_SLOT_VALUES,
  type TimeSlotValue,
} from '../../domain/time-slot.js';

/** PLAN §3: room_number is a smallint. */
const MAX_ROOM_NUMBER = 32_767;

/** POST /movies/:id/sessions, and each item of CreateMovieDto.sessions. */
export class CreateSessionDto {
  @ApiProperty({
    example: '2026-12-24',
    format: 'date',
    description:
      'Local date in APP_TIMEZONE. Must be in the future with its slot.',
  })
  @IsCalendarDate()
  date: string;

  @ApiProperty({ enum: TIME_SLOT_VALUES, example: '18:00-20:00' })
  @IsIn(TIME_SLOT_VALUES)
  timeSlot: TimeSlotValue;

  @ApiProperty({ example: 3, minimum: 1, maximum: MAX_ROOM_NUMBER })
  @IsInt()
  @Min(1)
  @Max(MAX_ROOM_NUMBER)
  roomNumber: number;
}
