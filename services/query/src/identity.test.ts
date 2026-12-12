import { describe, expect, it, vi } from 'vitest';
import { createGroupOf, IdentityUnavailable } from './identity.js';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

describe('How the User stands to a Group, from identity (DEC-UX-462)', () => {
  it('asks GET /groups/{id} with the Access Token of the User, and tells whether they are in it or manage it', async () => {
    const request = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => json({ group: { id: 'g/nl', name: 'Sales NL', isMember: false, managedBy: { id: 'g-mgmt', name: 'Sales management', isMember: true } } }));
    const groupOf = createGroupOf('https://identity.example', request as unknown as typeof fetch);
    expect(await groupOf('g/nl', 'Bearer token-of-the-user')).toEqual({ id: 'g/nl', name: 'Sales NL', isMember: false, manages: true });
    const [url, init] = request.mock.calls[0]!;
    expect(String(url)).toBe('https://identity.example/groups/g%2Fnl');
    expect(new Headers(init?.headers).get('authorization')).toBe('Bearer token-of-the-user');
  });

  it('tells a Group of others as neither, and no such Group as undefined', async () => {
    const others = createGroupOf('https://identity.example', (async () => json({ group: { id: 'g-ext', name: 'Externals', isMember: false, managedBy: { id: 'g-dt', name: 'Data Team', isMember: false } } })) as unknown as typeof fetch);
    expect(await others('g-ext', 'Bearer t')).toEqual({ id: 'g-ext', name: 'Externals', isMember: false, manages: false });
    const none = createGroupOf('https://identity.example', (async () => json({ error: 'not_found' }, 404)) as unknown as typeof fetch);
    expect(await none('g-gone', 'Bearer t')).toBeUndefined();
  });

  it('never guesses when identity does not answer', async () => {
    const down = createGroupOf('https://identity.example', (async () => json({ error: 'unavailable' }, 503)) as unknown as typeof fetch);
    await expect(down('g-ext', 'Bearer t')).rejects.toBeInstanceOf(IdentityUnavailable);
    const gone = createGroupOf('https://identity.example', (async () => Promise.reject(new Error('connection refused'))) as unknown as typeof fetch);
    await expect(gone('g-ext', 'Bearer t')).rejects.toBeInstanceOf(IdentityUnavailable);
  });
});
