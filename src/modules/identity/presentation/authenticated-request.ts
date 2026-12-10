import type { Request } from 'express';
import type { User } from '../domain/user.js';

/** An Express request after JwtAuthGuard: `user` is set on every non-public route. */
export type AuthenticatedRequest = Request & { user?: User };
