import { describe, expect, it } from 'vitest';
import { createTestUsers, IdentityUnavailable } from './identity.js';

describe('who a User of Test is, as identity tells catalogue (DEC-PL-35)', () => {
  it('asks identity as catalogue, and reads an unknown User as none', async () => {
    const sent: { url: string; body: unknown; authorization: string | null }[] = [];
    const identity = (async (url: string | URL | Request, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body)) as { user: string };
      sent.push({ url: String(url), body, authorization: new Headers(init?.headers).get('authorization') });
      if (body.user === 'u-gone') return new Response('{}', { status: 404 });
      if (body.user === 'u-broken') return new Response('{}', { status: 500 });
      return new Response(JSON.stringify({ user: { id: body.user, name: 'Sam Example', active: true, groups: ['g-sales'], permissions: [] } }), { status: 200 });
    }) as typeof fetch;
    const users = createTestUsers('https://identity.test', async () => 'catalogue-id-token', identity);

    expect(await users('u-sam')).toEqual({ id: 'u-sam', name: 'Sam Example', active: true, groups: ['g-sales'], permissions: [] });
    expect(sent).toEqual([{ url: 'https://identity.test/internal/users/test', body: { user: 'u-sam' }, authorization: 'Bearer catalogue-id-token' }]);
    expect(await users('u-gone')).toBeUndefined();
    await expect(users('u-broken')).rejects.toBeInstanceOf(IdentityUnavailable);
  });
});
