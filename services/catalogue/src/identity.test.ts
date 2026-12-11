import { describe, expect, it } from 'vitest';
import { createMovements, createTestUsers, IdentityUnavailable } from './identity.js';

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

describe('who joined or left Groups, as identity tells catalogue (FR-PL-30)', () => {
  it('asks identity as catalogue for the Groups and the moment given', async () => {
    const sent: { url: string; body: unknown }[] = [];
    const identity = (async (url: string | URL | Request, init?: RequestInit) => {
      sent.push({ url: String(url), body: JSON.parse(String(init?.body)) });
      return new Response(JSON.stringify({ movements: [], newUsers: [{ day: '2026-12-10', count: 2 }] }), { status: 200 });
    }) as typeof fetch;
    const movements = createMovements('https://identity.test', async () => 'catalogue-id-token', identity);
    expect(await movements({ groups: ['g-sales'], since: new Date('2026-09-12T00:00:00Z'), allUsers: true })).toEqual({ movements: [], newUsers: [{ day: '2026-12-10', count: 2 }] });
    expect(sent).toEqual([{ url: 'https://identity.test/internal/groups/movements', body: { groups: ['g-sales'], since: '2026-09-12T00:00:00.000Z', allUsers: true } }]);
    const down = createMovements('https://identity.test', async () => 'catalogue-id-token', (async () => new Response('{}', { status: 503 })) as typeof fetch);
    await expect(down({ groups: [], since: new Date(), allUsers: false })).rejects.toBeInstanceOf(IdentityUnavailable);
  });
});
