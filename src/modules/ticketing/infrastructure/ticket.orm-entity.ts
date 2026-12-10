import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
} from 'typeorm';
import { SessionOrmEntity } from '../../catalog/infrastructure/session.orm-entity.js';
import { UserOrmEntity } from '../../identity/infrastructure/user.orm-entity.js';

/**
 * TypeORM row for "tickets" (PLAN §3). Status is not stored: it follows
 * from watched_at and the session (see Ticket.status()).
 */
@Entity('tickets')
// PLAN A5: one ticket per customer per session; also the race guard.
@Index('UQ_tickets_user_session', ['userId', 'sessionId'], { unique: true })
// PLAN §3: watch history and "my tickets" by user.
@Index('IDX_tickets_user_watched', ['userId', 'watchedAt'])
export class TicketOrmEntity {
  @PrimaryColumn({ type: 'varchar', length: 36 })
  id: string;

  @Column({ name: 'user_id', type: 'varchar', length: 36 })
  userId: string;

  // Foreign keys only: RESTRICT, because users, sessions and movies are
  // never hard-deleted while tickets point at them.
  @ManyToOne(() => UserOrmEntity, {
    nullable: false,
    onDelete: 'RESTRICT',
    onUpdate: 'NO ACTION',
  })
  @JoinColumn({
    name: 'user_id',
    foreignKeyConstraintName: 'FK_tickets_user_id',
  })
  user?: UserOrmEntity;

  // For the catalog's delete/edit checks, which look tickets up by session.
  @Index('IDX_tickets_session_id')
  @Column({ name: 'session_id', type: 'varchar', length: 36 })
  sessionId: string;

  @ManyToOne(() => SessionOrmEntity, {
    nullable: false,
    onDelete: 'RESTRICT',
    onUpdate: 'NO ACTION',
  })
  @JoinColumn({
    name: 'session_id',
    foreignKeyConstraintName: 'FK_tickets_session_id',
  })
  session?: SessionOrmEntity;

  @Column({ name: 'purchased_at', type: 'datetime' })
  purchasedAt: Date;

  @Column({ name: 'watched_at', type: 'datetime', nullable: true })
  watchedAt: Date | null;
}
