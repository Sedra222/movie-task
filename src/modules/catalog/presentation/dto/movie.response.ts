import { ApiProperty } from '@nestjs/swagger';
import { PageMetaResponse } from '../../../../shared/infrastructure/pagination/page-meta.response.js';
import type { MovieView } from '../../application/catalog.views.js';
import { SessionResponse } from './session.response.js';

export class MovieResponse {
  @ApiProperty({
    format: 'uuid',
    example: '0b6f8a4e-3c1d-4f2a-9e7b-5d4c3b2a1f00',
  })
  id: string;

  @ApiProperty({ example: 'Arrival' })
  name: string;

  @ApiProperty({ example: 13 })
  ageRestriction: number;

  @ApiProperty({
    type: [SessionResponse],
    description: 'Upcoming sessions only (not ended yet), earliest first',
  })
  sessions: SessionResponse[];

  @ApiProperty({
    type: String,
    format: 'date-time',
    example: '2026-12-01T09:30:00.000Z',
  })
  createdAt: Date;

  @ApiProperty({
    type: String,
    format: 'date-time',
    example: '2026-12-01T09:30:00.000Z',
  })
  updatedAt: Date;

  static from({ movie, sessions }: MovieView): MovieResponse {
    const response = new MovieResponse();
    response.id = movie.id;
    response.name = movie.name;
    response.ageRestriction = movie.ageRestriction;
    response.sessions = sessions.map((view) => SessionResponse.from(view));
    response.createdAt = movie.createdAt;
    response.updatedAt = movie.updatedAt;
    return response;
  }
}

/** GET /movies: `{ items, meta: { page, limit, total } }` (PLAN §5). */
export class MoviePageResponse {
  @ApiProperty({ type: [MovieResponse] })
  items: MovieResponse[];

  @ApiProperty({ type: PageMetaResponse })
  meta: PageMetaResponse;
}
