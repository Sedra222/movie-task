import {
  createParamDecorator,
  type ExecutionContext,
  UnauthorizedException,
} from '@nestjs/common';
import type { User } from '../../domain/user.js';
import type { AuthenticatedRequest } from '../authenticated-request.js';

/**
 * The signed-in domain User, as loaded by JwtAuthGuard:
 * `me(@CurrentUser() user: User)`. Not for @Public() routes.
 */
export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): User => {
    const { user } = context.switchToHttp().getRequest<AuthenticatedRequest>();
    // Only reachable if a @Public() route asks for the user by mistake.
    if (!user) throw new UnauthorizedException();
    return user;
  },
);
