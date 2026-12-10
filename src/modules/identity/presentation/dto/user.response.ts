import { ApiProperty } from '@nestjs/swagger';
import { Role } from '../../domain/role.js';
import type { User } from '../../domain/user.js';

/** A user as the API shows it. Built field by field, so passwordHash can't leak. */
export class UserResponse {
  @ApiProperty({
    format: 'uuid',
    example: '2d4e6f80-1a3b-4c5d-8e7f-90a1b2c3d4e5',
  })
  id: string;

  @ApiProperty({ example: 'alice_99' })
  username: string;

  @ApiProperty({ example: 25 })
  age: number;

  @ApiProperty({ enum: Role, example: Role.CUSTOMER })
  role: Role;

  @ApiProperty({
    type: String,
    format: 'date-time',
    example: '2026-12-01T09:30:00.000Z',
  })
  createdAt: Date;

  static from(user: User): UserResponse {
    const response = new UserResponse();
    response.id = user.id;
    response.username = user.username;
    response.age = user.age;
    response.role = user.role;
    response.createdAt = user.createdAt;
    return response;
  }
}
