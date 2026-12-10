import { SetMetadata } from '@nestjs/common';
import type { Role } from '../../domain/role.js';

export const ROLES_KEY = 'roles';

/** Only users with one of these roles may call the route; others get 403. */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);
