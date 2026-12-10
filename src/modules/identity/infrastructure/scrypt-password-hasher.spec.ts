import { ScryptPasswordHasher } from './scrypt-password-hasher.js';

describe('ScryptPasswordHasher', () => {
  // Low cost keeps the tests fast; the default is checked separately.
  const hasher = new ScryptPasswordHasher({ logN: 10, r: 8, p: 1 });

  it('verifies the right password and rejects a wrong one', async () => {
    const hash = await hasher.hash('correct-horse');

    expect(await hasher.verify('correct-horse', hash)).toBe(true);
    expect(await hasher.verify('wrong-horse', hash)).toBe(false);
  });

  it('salts every hash and stores the cost in it', async () => {
    const first = await hasher.hash('same');
    const second = await hasher.hash('same');

    expect(first).not.toBe(second);
    expect(first).toMatch(/^scrypt\$10\$8\$1\$[\w-]{22}\$[\w-]{43}$/);
  });

  it('verifies hashes made with another cost', async () => {
    const other = new ScryptPasswordHasher({ logN: 11, r: 8, p: 1 });

    expect(await hasher.verify('pw', await other.hash('pw'))).toBe(true);
  });

  it('returns false without a hash or for a malformed one', async () => {
    expect(await hasher.verify('pw', undefined)).toBe(false);
    expect(await hasher.verify('pw', 'not-a-hash')).toBe(false);
    expect(await hasher.verify('pw', 'scrypt$40$8$1$c2FsdA$a2V5')).toBe(false);
  });

  it('fits the 100-character password_hash column with the default cost', async () => {
    const hash = await new ScryptPasswordHasher().hash('pw');

    expect(hash.startsWith('scrypt$17$8$1$')).toBe(true);
    expect(hash.length).toBeLessThanOrEqual(100);
  });
});
