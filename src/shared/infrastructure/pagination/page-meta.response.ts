import { ApiProperty } from '@nestjs/swagger';

/** OpenAPI schema of `meta` in every paginated response (PLAN §5). */
export class PageMetaResponse {
  @ApiProperty({ example: 1 })
  page: number;

  @ApiProperty({ example: 20 })
  limit: number;

  @ApiProperty({ example: 57, description: 'Matching items on all pages' })
  total: number;
}
