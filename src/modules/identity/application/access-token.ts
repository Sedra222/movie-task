import type { Role } from '../domain/role.js';

/** Claims inside the JWT. The role is informative: guards read it from the database. */
export interface AccessTokenPayload {
  sub: string;
  username: string;
  role: Role;
}

/** Body of a successful login (PLAN §5). */
export interface AccessToken {
  accessToken: string;
  tokenType: 'Bearer';
  /** Lifetime in seconds. */
  expiresIn: number;
}
