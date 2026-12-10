import { ApiProperty } from '@nestjs/swagger';
import { IsInt, IsString, Length, Matches, Max, Min } from 'class-validator';
import {
  MAX_AGE,
  MIN_AGE,
  USERNAME_MAX_LENGTH,
  USERNAME_MIN_LENGTH,
} from '../../domain/user.js';

/**
 * POST /auth/register (PLAN §5). There is no `role` field: the global
 * ValidationPipe rejects unknown properties with 400, and the service always
 * creates a CUSTOMER anyway.
 */
export class RegisterDto {
  @ApiProperty({
    example: 'alice_99',
    minLength: USERNAME_MIN_LENGTH,
    maxLength: USERNAME_MAX_LENGTH,
    pattern: '^[A-Za-z0-9_]+$',
    description: 'Letters, digits or underscore. Stored lowercase.',
  })
  @IsString()
  @Length(USERNAME_MIN_LENGTH, USERNAME_MAX_LENGTH)
  @Matches(/^[A-Za-z0-9_]+$/, {
    message: 'username may only contain letters, digits and underscore',
  })
  username: string;

  @ApiProperty({
    example: 'correct-horse-battery',
    minLength: 8,
    maxLength: 72,
  })
  @IsString()
  @Length(8, 72)
  password: string;

  @ApiProperty({ example: 25, minimum: MIN_AGE, maximum: MAX_AGE })
  @IsInt()
  @Min(MIN_AGE)
  @Max(MAX_AGE)
  age: number;
}
