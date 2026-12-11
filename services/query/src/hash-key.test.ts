import { describe, expect, it } from 'vitest';
import { hashKeyFrom } from './hash-key.js';

describe('the key of the hashes (DEC-PL-34)', () => {
  it('is read once and kept, as it never changes', async () => {
    let reads = 0;
    const key = hashKeyFrom(async () => {
      reads += 1;
      return ' k3y\n';
    }, () => {});
    expect(await key()).toBe('k3y');
    expect(await key()).toBe('k3y');
    expect(reads).toBe(1);
  });

  it('is null while the secret has no value, and asked again after ten minutes', async () => {
    let at = 0;
    let value: string | Error = new Error('The secret projects/p/secrets/datahub-clearance-hash-key/versions/latest could not be read: 404 NOT_FOUND');
    const missing: unknown[] = [];
    const key = hashKeyFrom(
      async () => {
        if (value instanceof Error) throw value;
        return value;
      },
      (error) => missing.push(error),
      () => at,
    );
    expect(await key()).toBeNull();
    expect(missing).toHaveLength(1);
    value = 'k3y';
    expect(await key()).toBeNull();
    at = 10 * 60 * 1000 + 1;
    expect(await key()).toBe('k3y');
  });

  it('lets any other failure through, rather than run without it', async () => {
    const key = hashKeyFrom(async () => {
      throw new Error('The secret could not be read: 403 PERMISSION_DENIED');
    }, () => {});
    await expect(key()).rejects.toThrow(/403/);
  });
});
