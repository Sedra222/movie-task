import { Controller, Get } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { User } from '../domain/user.js';
import { CurrentUser } from './decorators/current-user.decorator.js';
import { UserResponse } from './dto/user.response.js';

@ApiTags('users')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Missing, invalid or expired token' })
@Controller('users')
export class UsersController {
  /** PLAN §5: the signed-in user's own profile. */
  @Get('me')
  @ApiOkResponse({ type: UserResponse })
  me(@CurrentUser() user: User): UserResponse {
    return UserResponse.from(user);
  }
}
