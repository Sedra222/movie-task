/** What a user is allowed to do (PLAN §6 "Roles"). */
export enum Role {
  /** Manages the catalog: movies and sessions. */
  MANAGER = 'MANAGER',
  /** Buys tickets, watches movies and reads their watch history. */
  CUSTOMER = 'CUSTOMER',
}

export const ROLES: readonly Role[] = Object.values(Role);

export function isRole(value: unknown): value is Role {
  return ROLES.includes(value as Role);
}
