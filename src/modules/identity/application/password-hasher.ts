/**
 * Port for one-way password hashing. The application layer only sees this
 * interface; infrastructure provides the scrypt implementation.
 */
export interface PasswordHasher {
  /** A self-describing hash (algorithm, cost and salt included). */
  hash(password: string): Promise<string>;
  /**
   * Whether `password` matches `hash`. With no hash (unknown user) it still
   * does the same amount of work and returns false, so a login for a missing
   * username takes as long as one with a wrong password.
   */
  verify(password: string, hash: string | undefined): Promise<boolean>;
}

/** Injection token: `@Inject(PASSWORD_HASHER) private readonly hasher: PasswordHasher`. */
export const PASSWORD_HASHER = Symbol('PASSWORD_HASHER');
