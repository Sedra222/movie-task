import { ApiProperty } from '@nestjs/swagger';
import { Role } from '../../domain/role.js';
import type { User } from '../../domain/user.js';

/** A user as the API shows it. Built field by field, so passwordHash can't leak. */
export class UserResponse {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'alice_99' })
  username: string;

  @ApiProperty({ example: 25 })
  age: number;

  @ApiProperty({ enum: Role, example: Role.CUSTOMER })
  role: Role;

  @ApiProperty({ type: String, format: 'date-time' })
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
