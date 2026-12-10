import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';

/**
 * Opens a route (or a whole controller) to callers without a token.
 * Every other route needs a valid JWT: the auth guard is global (PLAN §7).
 */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
