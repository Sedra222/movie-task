import { ApiProperty } from '@nestjs/swagger';
import type { ErrorResponseBody } from '../filters/error-response.js';

/** OpenAPI schema of the uniform error body (PLAN §6), for @Api...Response({ type }). */
export class ApiErrorResponse implements ErrorResponseBody {
  @ApiProperty({ example: 404 })
  statusCode: number;

  @ApiProperty({ example: 'Not Found' })
  error: string;

  @ApiProperty({ example: 'MOVIE_NOT_FOUND' })
  code: string;

  @ApiProperty({
    oneOf: [{ type: 'string' }, { type: 'array', items: { type: 'string' } }],
    example: 'Movie not found',
  })
  message: string | string[];

  @ApiProperty({ example: '/movies/0b6f8a4e-3c1d-4f2a-9e7b-5d4c3b2a1f00' })
  path: string;

  @ApiProperty({ format: 'date-time', example: '2026-12-09T10:15:30.000Z' })
  timestamp: string;

  @ApiProperty({ example: '3f2c9a1e-7b4d-4c8e-9a6f-1d2e3f4a5b6c' })
  requestId: string;
}
