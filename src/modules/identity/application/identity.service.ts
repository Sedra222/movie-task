import { Inject, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { CLOCK, type Clock } from '../../../shared/domain/clock.js';
import { Role } from '../domain/role.js';
import { User } from '../domain/user.js';
import { UsernameTakenError } from '../domain/user.errors.js';
import {
  USER_REPOSITORY,
  type UserRepository,
} from '../domain/user.repository.js';
import type { AccessToken, AccessTokenPayload } from './access-token.js';
import { InvalidCredentialsError } from './identity.errors.js';
import { PASSWORD_HASHER, type PasswordHasher } from './password-hasher.js';

export interface RegisterInput {
  username: string;
  password: string;
  age: number;
}

export interface LoginInput {
  username: string;
  password: string;
}

export interface SeedManagerResult {
  user: User;
  /** false when a user with that username already existed. */
  created: boolean;
}

/**
 * The Identity context's application service (PLAN §4: one per module):
 * registration, login, token checks and the manager seed. Other contexts use
 * it (findById), never the repository.
 */
@Injectable()
export class IdentityService {
  constructor(
    @Inject(USER_REPOSITORY) private readonly users: UserRepository,
    @Inject(PASSWORD_HASHER) private readonly hasher: PasswordHasher,
    @Inject(CLOCK) private readonly clock: Clock,
    private readonly jwt: JwtService,
  ) {}

  /** Public registration. Always a CUSTOMER (PLAN A1); managers come from the seed. */
  async register(input: RegisterInput): Promise<User> {
    return this.createUser(input, Role.CUSTOMER);
  }

  /** Same answer for an unknown username and a wrong password. */
  async login(input: LoginInput): Promise<AccessToken> {
    const user = await this.users.findByUsername(input.username);
    // Verify even when the user is missing (against a dummy hash), so both
    // failures take the same time.
    const passwordMatches = await this.hasher.verify(
      input.password,
      user?.passwordHash,
    );
    if (!user || !passwordMatches) throw new InvalidCredentialsError();

    const payload: AccessTokenPayload = {
      sub: user.id,
      username: user.username,
      role: user.role,
    };
    const accessToken = await this.jwt.signAsync(payload);
    const { iat, exp } = this.jwt.decode<{ iat: number; exp: number }>(
      accessToken,
    );
    return { accessToken, tokenType: 'Bearer', expiresIn: exp - iat };
  }

  /**
   * The user behind a bearer token, or null if the token is invalid, expired
   * or its user no longer exists. The user is loaded fresh, so a deleted user
   * or a changed role takes effect at once.
   */
  async authenticate(token: string): Promise<User | null> {
    let payload: Partial<AccessTokenPayload>;
    try {
      payload = await this.jwt.verifyAsync<Partial<AccessTokenPayload>>(token);
    } catch {
      return null;
    }
    if (typeof payload.sub !== 'string') return null;
    return this.users.findById(payload.sub);
  }

  findById(id: string): Promise<User | null> {
    return this.users.findById(id);
  }

  /**
   * Creates the MANAGER account used by the seed script. Idempotent: if the
   * username already exists, nothing changes and that user is returned.
   */
  async seedManager(input: RegisterInput): Promise<SeedManagerResult> {
    const existing = await this.users.findByUsername(input.username);
    if (existing) return { user: existing, created: false };
    return { user: await this.createUser(input, Role.MANAGER), created: true };
  }

  private async createUser(input: RegisterInput, role: Role): Promise<User> {
    if (await this.users.existsByUsername(input.username)) {
      throw new UsernameTakenError();
    }
    const user = User.create({
      username: input.username,
      passwordHash: await this.hasher.hash(input.password),
      age: input.age,
      role,
      now: this.clock.now(),
    });
    await this.users.save(user);
    return user;
  }
}
