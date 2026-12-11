import { describe, expect, it } from 'vitest';
import { createExcelKeyExchanger, excelKeyFrom } from './excel-key.js';

const token = (exp: number) => `e30.${Buffer.from(JSON.stringify({ sub: 'an', exp })).toString('base64url')}.sig`;

describe('the Excel key (TR-PF-07, DEC-CH-06)', () => {
  it('is read from Basic, as password, whatever the user name', () => {
    const basic = (text: string) => `Basic ${Buffer.from(text).toString('base64')}`;
    expect(excelKeyFrom(basic('an@immoscoop.be:dhx_abc:def'))).toBe('dhx_abc:def');
    expect(excelKeyFrom(basic('an@immoscoop.be:'))).toBeUndefined();
    expect(excelKeyFrom('Bearer dhx_abc')).toBeUndefined();
    expect(excelKeyFrom(undefined)).toBeUndefined();
  });

  it('is exchanged at identity once per token lifetime, and refused when identity does not know it', async () => {
    const calls: { url: string; body: string; authorization: string }[] = [];
    let clock = 1_000_000;
    const exchanger = createExcelKeyExchanger({
      identityUrl: 'https://identity.test',
      idToken: async (audience) => `id-token-for-${audience}`,
      now: () => clock,
      request: (async (url: string, init: RequestInit) => {
        calls.push({ url, body: String(init.body), authorization: new Headers(init.headers).get('authorization') ?? '' });
        const key = (JSON.parse(String(init.body)) as { key: string }).key;
        return key === 'dhx_good'
          ? new Response(JSON.stringify({ accessToken: token(Math.floor(clock / 1000) + 900) }), { status: 200 })
          : new Response('{}', { status: 401 });
      }) as typeof fetch,
    });
    const first = await exchanger.accessToken('dhx_good');
    expect(first).toBeTruthy();
    expect(await exchanger.accessToken('dhx_good')).toBe(first);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ url: 'https://identity.test/internal/excel-keys/exchange', authorization: 'Bearer id-token-for-https://identity.test' });
    clock += 15 * 60 * 1000;
    await exchanger.accessToken('dhx_good');
    expect(calls).toHaveLength(2);
    expect(await exchanger.accessToken('dhx_bad')).toBeUndefined();
  });

  it('exchanges a key for one Lens only at its own address, and a key of before only at that of a Lens (DEC-CH-07)', async () => {
    const asked: { key: string; ref?: string }[] = [];
    const exchanger = createExcelKeyExchanger({
      identityUrl: 'https://identity.test',
      idToken: async (audience) => `id-token-for-${audience}`,
      now: () => 1_000_000,
      request: (async (url: string, init: RequestInit) => {
        if (url.endsWith('/lens-deleted')) return new Response(JSON.stringify({ stopped: 2 }), { status: 200 });
        const body = JSON.parse(String(init.body)) as { key: string; ref?: string };
        asked.push(body);
        if (body.key === 'dhx_lens' && body.ref === '9b2e41d7c35a') return new Response(JSON.stringify({ accessToken: token(2000), lensId: 'l-1', ref: '9b2e41d7c35a' }), { status: 200 });
        if (body.key === 'dhx_older' && body.ref === undefined) return new Response(JSON.stringify({ accessToken: token(2000), lensId: null, ref: null }), { status: 200 });
        return new Response('{}', { status: 401 });
      }) as typeof fetch,
    });
    expect(await exchanger.exchange('dhx_lens', '9b2e41d7c35a')).toMatchObject({ lensId: 'l-1' });
    expect(asked.at(-1)).toEqual({ key: 'dhx_lens', ref: '9b2e41d7c35a' });
    expect(await exchanger.exchange('dhx_lens', 'aaaaaaaaaaaa')).toBeUndefined();
    // A key for one Lens never opens the address of a Lens, nor a key of before an address of its own.
    expect(await exchanger.accessToken('dhx_lens')).toBeUndefined();
    expect(await exchanger.accessToken('dhx_older')).toBeTruthy();
    expect(await exchanger.exchange('dhx_older', '9b2e41d7c35a')).toBeUndefined();
    await expect(exchanger.lensDeleted('l-1')).resolves.toBeUndefined();
  });
});
