import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../../../shared/infrastructure/decorators/public.decorator.js';
import { IdentityService } from '../application/identity.service.js';
import { AccessTokenResponse } from './dto/access-token.response.js';
import { LoginDto } from './dto/login.dto.js';
import { RegisterDto } from './dto/register.dto.js';
import { UserResponse } from './dto/user.response.js';

/** Stricter than the global limit (PLAN §7): 5 requests per minute per client. */
const AUTH_THROTTLE = { default: { limit: 5, ttl: 60_000 } };

@ApiTags('auth')
@ApiTooManyRequestsResponse({ description: 'More than 5 requests a minute' })
@Public()
@Throttle(AUTH_THROTTLE)
@Controller('auth')
export class AuthController {
  constructor(private readonly identity: IdentityService) {}

  @Post('register')
  @ApiOperation({ summary: 'Create a customer account' })
  @ApiCreatedResponse({ type: UserResponse, description: 'Always a CUSTOMER' })
  @ApiBadRequestResponse({ description: 'Invalid body (or a role was sent)' })
  @ApiConflictResponse({ description: 'USERNAME_TAKEN' })
  async register(@Body() body: RegisterDto): Promise<UserResponse> {
    const user = await this.identity.register({
      username: body.username,
      password: body.password,
      age: body.age,
    });
    return UserResponse.from(user);
  }

  // Signing in creates nothing, so 200 rather than POST's default 201.
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Log in and get a bearer access token' })
  @ApiOkResponse({ type: AccessTokenResponse })
  @ApiUnauthorizedResponse({ description: 'INVALID_CREDENTIALS' })
  login(@Body() body: LoginDto): Promise<AccessTokenResponse> {
    return this.identity.login({
      username: body.username,
      password: body.password,
    });
  }
}
