import { ApiProperty } from '@nestjs/swagger';
import type { AccessToken } from '../../application/access-token.js';

export class AccessTokenResponse implements AccessToken {
  @ApiProperty({
    example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
    description: 'JWT to send as "Authorization: Bearer <token>"',
  })
  accessToken: string;

  @ApiProperty({ enum: ['Bearer'], example: 'Bearer' })
  tokenType: 'Bearer';

  @ApiProperty({ example: 3600, description: 'Lifetime in seconds' })
  expiresIn: number;
}
