import type { PasswordHasher } from '../../../src/modules/identity/application/password-hasher.js';

/** Instant, readable "hashes" for unit tests. Records every verify call. */
export class FakePasswordHasher implements PasswordHasher {
  readonly verifyCalls: { password: string; hash: string | undefined }[] = [];

  hash(password: string): Promise<string> {
    return Promise.resolve(`hashed:${password}`);
  }

  verify(password: string, hash: string | undefined): Promise<boolean> {
    this.verifyCalls.push({ password, hash });
    return Promise.resolve(hash === `hashed:${password}`);
  }
}
