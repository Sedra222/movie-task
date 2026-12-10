import {
  Check,
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
} from 'typeorm';
import { TIME_SLOT_VALUES, type TimeSlotValue } from '../domain/time-slot.js';
import { MovieOrmEntity } from './movie.orm-entity.js';

/** TypeORM row for "sessions" (PLAN §3). */
@Entity('sessions')
@Check('CHK_sessions_room_number', '"room_number" >= 1')
export class SessionOrmEntity {
  @PrimaryColumn({ type: 'varchar', length: 36 })
  id: string;

  @Index('IDX_sessions_movie_id')
  @Column({ name: 'movie_id', type: 'varchar', length: 36 })
  movieId: string;

  // Only for the foreign key: RESTRICT, because movies are soft-deleted and
  // a hard delete must never take sessions (and their tickets) with it.
  @ManyToOne(() => MovieOrmEntity, {
    nullable: false,
    onDelete: 'RESTRICT',
    onUpdate: 'NO ACTION',
  })
  @JoinColumn({
    name: 'movie_id',
    foreignKeyConstraintName: 'FK_sessions_movie_id',
  })
  movie?: MovieOrmEntity;

  // Local calendar date "YYYY-MM-DD" in APP_TIMEZONE.
  @Index('IDX_sessions_date')
  @Column({ type: 'date' })
  date: string;

  @Column({ name: 'time_slot', type: 'simple-enum', enum: TIME_SLOT_VALUES })
  timeSlot: TimeSlotValue;

  @Column({ name: 'room_number', type: 'integer' })
  roomNumber: number;

  @Column({ name: 'created_at', type: 'datetime' })
  createdAt: Date;

  @Column({ name: 'updated_at', type: 'datetime' })
  updatedAt: Date;

  @Column({ name: 'deleted_at', type: 'datetime', nullable: true })
  deletedAt: Date | null;
}
