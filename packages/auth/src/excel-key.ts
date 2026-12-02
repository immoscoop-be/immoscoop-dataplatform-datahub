import { createHash } from 'node:crypto';
import { decodeJwt } from 'jose';

/**
 * Excel signs in with an Excel key (TR-PF-07, DEC-CH-06): Power Query sends it with Basic, as password, with
 * the e-mail of the User as user name. A service exchanges it at identity for an Access Token of its User,
 * kept for the lifetime of that token, so that services only ever handle Access Tokens.
 */
export interface ExcelKeyExchanger {
  /** The Access Token of the User of a key of before, for every Lens (DEC-CH-06); undefined when the key is not known, revoked or expired, or is for one Lens. */
  accessToken(key: string): Promise<string | undefined>;
  /**
   * A key at its own address `ref` (DEC-CH-07): the Access Token of its User, and the Lens it opens; undefined when the
   * key is not known, revoked or expired, or is not the key of that address.
   */
  exchange(key: string, ref: string): Promise<{ accessToken: string; lensId: string } | undefined>;
  /** Tells identity that a Lens was deleted, so that its keys stop at once (DEC-CH-07). */
  lensDeleted(lensId: string): Promise<void>;
}

export interface ExcelKeyExchangerOptions {
  /** The address of identity, also the audience of the Google ID token of the service that asks. */
  identityUrl: string;
  /** Google ID tokens of the service itself (TR-PF-05). */
  idToken: (audience: string) => Promise<string>;
  request?: typeof fetch;
  now?: () => number;
}

/** The Excel key in a header `Authorization: Basic …`, its password; undefined when there is none. */
export function excelKeyFrom(authorization: string | undefined): string | undefined {
  const encoded = /^Basic\s+([A-Za-z0-9+/=]+)$/i.exec(authorization ?? '')?.[1];
  if (!encoded) return undefined;
  const decoded = Buffer.from(encoded, 'base64').toString('utf8');
  const colon = decoded.indexOf(':');
  const key = colon >= 0 ? decoded.slice(colon + 1) : '';
  return key.length > 0 ? key : undefined;
}

/** Tokens are used again until a minute before they expire; at most this many keys are kept. */
const MARGIN_MS = 60 * 1000;
const KEPT = 1000;

export function createExcelKeyExchanger(options: ExcelKeyExchangerOptions): ExcelKeyExchanger {
  const request = options.request ?? fetch;
  const now = options.now ?? Date.now;
  // By the hash of a key and the address it was used at, never the key itself.
  const kept = new Map<string, { token: string; lensId: string | null; until: number }>();

  async function exchanged(key: string, ref?: string): Promise<{ token: string; lensId: string | null } | undefined> {
    const id = createHash('sha256').update(`${ref ?? ''}:${key}`).digest('base64url');
    const cached = kept.get(id);
    if (cached && cached.until > now()) return cached;
    kept.delete(id);
    const response = await request(`${options.identityUrl}/internal/excel-keys/exchange`, {
      method: 'POST',
      headers: { authorization: `Bearer ${await options.idToken(options.identityUrl)}`, 'content-type': 'application/json' },
      body: JSON.stringify({ key, ...(ref ? { ref } : {}) }),
    });
    if (response.status === 401) return undefined;
    if (!response.ok) throw new Error(`identity answered ${response.status} to the exchange of an Excel key`);
    const { accessToken, lensId = null } = (await response.json()) as { accessToken: string; lensId?: string | null };
    const exp = decodeJwt(accessToken).exp;
    if (exp) {
      if (kept.size >= KEPT) kept.delete(kept.keys().next().value!);
      kept.set(id, { token: accessToken, lensId, until: exp * 1000 - MARGIN_MS });
    }
    return { token: accessToken, lensId };
  }

  return {
    async accessToken(key) {
      const found = await exchanged(key);
      return found && found.lensId === null ? found.token : undefined;
    },
    async exchange(key, ref) {
      const found = await exchanged(key, ref);
      return found && found.lensId ? { accessToken: found.token, lensId: found.lensId } : undefined;
    },
    async lensDeleted(lensId) {
      const response = await request(`${options.identityUrl}/internal/excel-keys/lens-deleted`, {
        method: 'POST',
        headers: { authorization: `Bearer ${await options.idToken(options.identityUrl)}`, 'content-type': 'application/json' },
        body: JSON.stringify({ lensId }),
      });
      if (!response.ok) throw new Error(`identity answered ${response.status} when told that a Lens was deleted`);
    },
  };
}
