import {
  randomBytes,
  scrypt as scryptCallback,
  timingSafeEqual,
  type ScryptOptions,
} from 'node:crypto';
import { promisify } from 'node:util';
import type { PasswordHasher } from '../application/password-hasher.js';

const scrypt = promisify(scryptCallback) as (
  password: string,
  salt: Buffer,
  keyLength: number,
  options: ScryptOptions,
) => Promise<Buffer>;

/** scrypt cost: N = 2^logN, block size r, parallelism p. */
export interface ScryptCost {
  logN: number;
  r: number;
  p: number;
}

/** OWASP's first scrypt recommendation: N=2^17, r=8, p=1 (~128 MiB, a few hundred ms). */
export const DEFAULT_SCRYPT_COST: ScryptCost = { logN: 17, r: 8, p: 1 };

const PREFIX = 'scrypt';
const SALT_BYTES = 16;
const KEY_BYTES = 32;

/**
 * PasswordHasher on Node's built-in scrypt: no native add-on to compile, so
 * it installs anywhere Node runs. Hashes look like
 * `scrypt$<logN>$<r>$<p>$<salt>$<key>` (base64url, 80 characters by default),
 * so each one carries its own cost and old hashes still verify after the
 * default changes.
 */
export class ScryptPasswordHasher implements PasswordHasher {
  private dummyHash: Promise<string> | undefined;

  constructor(private readonly cost: ScryptCost = DEFAULT_SCRYPT_COST) {}

  async hash(password: string): Promise<string> {
    const salt = randomBytes(SALT_BYTES);
    const key = await derive(password, salt, this.cost, KEY_BYTES);
    const { logN, r, p } = this.cost;
    return [
      PREFIX,
      logN,
      r,
      p,
      salt.toString('base64url'),
      key.toString('base64url'),
    ].join('$');
  }

  async verify(password: string, hash: string | undefined): Promise<boolean> {
    if (hash === undefined) {
      // Unknown user: spend the same time as a real check, then fail.
      this.dummyHash ??= this.hash('dummy-password-for-timing');
      await this.verify(password, await this.dummyHash);
      return false;
    }

    const parsed = parseHash(hash);
    if (!parsed) return false;
    const key = await derive(
      password,
      parsed.salt,
      parsed.cost,
      parsed.key.length,
    );
    return timingSafeEqual(key, parsed.key);
  }
}

function derive(
  password: string,
  salt: Buffer,
  { logN, r, p }: ScryptCost,
  keyLength: number,
): Promise<Buffer> {
  const N = 2 ** logN;
  // scrypt needs about 128 * N * r bytes; Node's default cap is 32 MiB.
  return scrypt(password, salt, keyLength, { N, r, p, maxmem: 256 * N * r });
}

function parseHash(
  hash: string,
): { cost: ScryptCost; salt: Buffer; key: Buffer } | null {
  const parts = hash.split('$');
  if (parts.length !== 6 || parts[0] !== PREFIX) return null;
  const [logN, r, p] = parts.slice(1, 4).map(Number);
  // Bounds keep a corrupt row from asking for gigabytes of memory.
  if (!inRange(logN, 1, 20) || !inRange(r, 1, 32) || !inRange(p, 1, 16)) {
    return null;
  }
  const salt = Buffer.from(parts[4], 'base64url');
  const key = Buffer.from(parts[5], 'base64url');
  if (salt.length === 0 || key.length < 16) return null;
  return { cost: { logN, r, p }, salt, key };
}

function inRange(value: number, min: number, max: number): boolean {
  return Number.isInteger(value) && value >= min && value <= max;
}
