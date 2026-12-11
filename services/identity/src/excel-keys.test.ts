import { createHash, randomBytes } from 'node:crypto';
import { type ServiceCallerVerifier, TokenError } from '@datahub/auth';
import { createTestIssuer } from '@datahub/auth/testing';
import { type Permissions, type StartingGroup, startingPermissions } from '@datahub/contracts';
import { createDatabase, migrate, type Database } from '@datahub/db';
import type { FastifyInstance } from 'fastify';
import { decodeJwt } from 'jose';
import { type Kysely, sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from './app.js';
import type { IdentityDatabase } from './database.js';
import { createExcelKeys, type KeyNotice } from './excel-keys.js';
import { migrations } from './migrations/index.js';
import { createPermissionGroups } from './permission-groups.js';
import { createStore } from './store.js';
import { createLocalKeyService } from './testing.js';
import { createTokenIssuer } from './tokens.js';

const url = process.env.DATAHUB_TEST_DATABASE_URL;
if (!url && process.env.CI) {
  throw new Error('DATAHUB_TEST_DATABASE_URL must be set in CI');
}

/** A service account, as Google would vouch for it. */
const only = (name: string): ServiceCallerVerifier => ({
  async verify(token) {
    if (token !== name) throw new TokenError('Service token rejected: not a service account that may call');
    return `datahub-${name}@project.iam.gserviceaccount.com`;
  },
});

describe.skipIf(!url)('Excel keys (FR-PL-01 to FR-PL-03, TR-PF-07)', () => {
  const schema = `identity_keys_${randomBytes(4).toString('hex')}`;
  let database: Database<IdentityDatabase>;
  let app: FastifyInstance;
  let issuer: Awaited<ReturnType<typeof createTestIssuer>>;
  const told: KeyNotice[] = [];
  const active = new Set(['an', 'dirk']);
  let clock = new Date('2026-10-31T09:00:00Z');

  beforeAll(async () => {
    database = createDatabase<IdentityDatabase>({ connectionString: url }, schema);
    await migrate({ db: database.db as Kysely<unknown>, schema, migrations, serviceUser: 'postgres' });
    const store = createStore(database.db);
    await store.saveUser({ sub: 'an', email: 'an@immoscoop.be', name: 'An Claes' });
    await store.saveUser({ sub: 'dirk', email: 'dirk@immoscoop.be', name: 'Dirk Vos' });
    issuer = await createTestIssuer();
    const tokens = createTokenIssuer({ keys: createLocalKeyService(['v1']), signingKey: 'v1', publicKeys: ['v1'], issuer: 'https://identity.test', audience: 'datahub' });
    const workspace = { isActive: async (googleId: string) => active.has(googleId) };
    await sql`insert into groups (id, name, managed_by) values ('g-credit', 'Credit', 'g-credit')`.execute(database.db);
    await sql`insert into group_members (group_id, email) values ('g-credit', 'an@immoscoop.be')`.execute(database.db);
    app = await buildApp({
      verifier: issuer.verifier,
      tokens,
      logger: false,
      signIn: { store, google: async () => Promise.reject(new Error('Not used')), workspace, tokens, issuer: 'https://identity.test', domains: ['immoscoop.be'], mcpRedirectUris: [], groups: createPermissionGroups(database.db) },
      excelKeys: {
        keys: createExcelKeys(database.db, () => clock),
        exchangers: only('query'),
        schedulers: only('scheduler'),
        notices: { tell: async (notice) => void told.push(notice) },
      },
    });
  });

  afterAll(async () => {
    await app?.close();
    await sql`drop schema if exists ${sql.id(schema)} cascade`.execute(database.db);
    await database.close();
  });

  async function as(sub: string, group: StartingGroup = 'businessAnalyst', permissions?: Permissions) {
    const authorization = `Bearer ${await issuer.sign({ sub, name: sub === 'an' ? 'An Claes' : 'Dirk Vos', groups: [], as: group, ...(permissions ? { permissions } : {}) })}`;
    return (method: 'GET' | 'POST' | 'DELETE', path: string, payload?: object) => app.inject({ method, url: path, headers: { authorization }, ...(payload ? { payload } : {}) });
  }
  /** A key is made for a Lens (DEC-CH-07). */
  const LENS = { lensId: '7f3c2a91-0b4e-4c1d-9a55-2e8f61d0c7ab', lensName: 'Leads per source name' };
  /** query exchanges a key at the address Excel asked: its own, `ref`, or, for a key of before, that of a Lens. */
  const exchange = (key: string, ref?: string | null, token = 'query') =>
    app.inject({ method: 'POST', url: '/internal/excel-keys/exchange', headers: { authorization: `Bearer ${token}` }, payload: { key, ...(ref ? { ref } : {}) } });

  it('shows a key once, keeps only its hash, and exchanges it for an Access Token of its User', async () => {
    const an = await as('an');
    const made = await an('POST', '/me/excel-keys', { name: ' Excel on my laptop ', ...LENS });
    expect(made.statusCode).toBe(201);
    const { key, secret } = made.json();
    expect(secret).toMatch(/^dhx_[\w-]{32}$/);
    expect(key).toMatchObject({ name: 'Excel on my laptop', lastUsedAt: null, revokedAt: null, expiresAt: '2027-10-31T09:00:00.000Z', lens: { id: LENS.lensId, name: 'Leads per source name' } });
    expect(key.ref).toMatch(/^[0-9a-f]{12}$/);
    const stored = await sql<{ keyHash: string }>`select key_hash from ${sql.table('excel_keys')}`.execute(database.db);
    expect(JSON.stringify(stored.rows)).not.toContain(secret);

    const exchanged = await exchange(secret, key.ref);
    expect(exchanged.statusCode).toBe(200);
    expect(decodeJwt(exchanged.json().accessToken)).toMatchObject({ sub: 'an', email: 'an@immoscoop.be', groups: ['g-credit'] });
    expect(exchanged.json()).toMatchObject({ keyId: key.id, lensId: LENS.lensId, ref: key.ref });
    expect((await an('GET', '/me/excel-keys')).json().keys[0].lastUsedAt).toBe('2026-10-31T09:00:00.000Z');

    // Only query exchanges a key, and a key that is not known is refused.
    expect((await exchange(secret, key.ref, 'catalogue')).statusCode).toBe(401);
    expect((await exchange('dhx_not-a-key')).json().error).toBe('invalid_key');
    expect((await an('POST', '/me/excel-keys', { name: '', ...LENS })).statusCode).toBe(400);
    // A key is made for a Lens only.
    expect((await an('POST', '/me/excel-keys', { name: 'No Lens' })).statusCode).toBe(400);
  });

  it('opens a key only at its own address, and a key of before only at the address of a Lens (DEC-CH-07, DEC-CH-06)', async () => {
    const an = await as('an');
    const own = (await an('POST', '/me/excel-keys', { name: 'Q4 review.xlsx', ...LENS })).json();
    const other = (await an('POST', '/me/excel-keys', { name: 'Sales.xlsx', ...LENS })).json();
    expect(own.key.ref).not.toBe(other.key.ref);
    expect((await exchange(own.secret, own.key.ref)).statusCode).toBe(200);
    // At the address of another key, or without one, it opens nothing.
    expect((await exchange(own.secret, other.key.ref)).statusCode).toBe(401);
    expect((await exchange(own.secret)).statusCode).toBe(401);
    // A key of before, for every Lens, at the address of a Lens only.
    await sql`insert into excel_keys (google_id, name, key_hash, expires_at) values ('an', 'Old laptop', ${createHash('sha256').update('dhx_older-key-of-before').digest('base64url')}, ${new Date('2027-09-01T00:00:00Z')})`.execute(database.db);
    const older = await exchange('dhx_older-key-of-before');
    expect(older.statusCode).toBe(200);
    expect(older.json()).toMatchObject({ lensId: null, ref: null });
    expect((await exchange('dhx_older-key-of-before', own.key.ref)).statusCode).toBe(401);
  });

  it('stops every key of a User with Stop all, and the keys of a Lens that was deleted (DEC-CH-07)', async () => {
    const dirk = await as('dirk');
    const one = (await dirk('POST', '/me/excel-keys', { name: 'One.xlsx', ...LENS })).json();
    const two = (await dirk('POST', '/me/excel-keys', { name: 'Two.xlsx', lensId: 'a1b2c3d4-0000-4000-8000-000000000001', lensName: 'From request to KBC' })).json();
    expect((await dirk('POST', '/me/excel-keys/stop-all')).json().stopped).toBeGreaterThanOrEqual(2);
    expect((await exchange(one.secret, one.key.ref)).statusCode).toBe(401);
    expect((await exchange(two.secret, two.key.ref)).statusCode).toBe(401);
    expect((await dirk('GET', '/me/excel-keys')).json().keys.find((key: { id: string }) => key.id === one.key.id)).toMatchObject({ revokedBy: 'Dirk Vos' });

    const an = await as('an');
    const ofLens = (await an('POST', '/me/excel-keys', { name: 'Deleted.xlsx', lensId: 'a1b2c3d4-0000-4000-8000-000000000002', lensName: 'Gone soon' })).json();
    const deleted = (token = 'query') => app.inject({ method: 'POST', url: '/internal/excel-keys/lens-deleted', headers: { authorization: `Bearer ${token}` }, payload: { lensId: 'a1b2c3d4-0000-4000-8000-000000000002' } });
    expect((await deleted('catalogue')).statusCode).toBe(401);
    expect((await deleted()).json()).toEqual({ stopped: 1 });
    expect((await exchange(ofLens.secret, ofLens.key.ref)).statusCode).toBe(401);
    expect((await an('GET', '/me/excel-keys')).json().keys.find((key: { id: string }) => key.id === ofLens.key.id)).toMatchObject({ revokedBy: 'Data Hub' });
  });

  it('stops a key once revoked, expired, or when its User can no longer sign in (FR-PL-02, FR-PL-03)', async () => {
    const an = await as('an');
    const dirk = await as('dirk', 'admin');
    const first = (await an('POST', '/me/excel-keys', { name: 'Sales dashboard', ...LENS })).json();
    // Nobody revokes the key of someone else on My page.
    expect((await dirk('DELETE', `/me/excel-keys/${first.key.id}`)).statusCode).toBe(404);
    expect((await an('DELETE', `/me/excel-keys/${first.key.id}`)).statusCode).toBe(204);
    expect((await exchange(first.secret, first.key.ref)).statusCode).toBe(401);
    expect((await an('GET', '/me/excel-keys')).json().keys.find((key: { id: string }) => key.id === first.key.id)).toMatchObject({ revokedBy: 'An Claes', revokedById: 'an' });

    const second = (await an('POST', '/me/excel-keys', { name: 'Monthly KBC report', ...LENS })).json();
    active.delete('an');
    expect((await exchange(second.secret, second.key.ref)).statusCode).toBe(401);
    active.add('an');
    expect((await exchange(second.secret, second.key.ref)).statusCode).toBe(200);
    clock = new Date('2027-11-01T09:00:00Z');
    expect((await exchange(second.secret, second.key.ref)).statusCode).toBe(401);
    clock = new Date('2026-10-31T09:00:00Z');
  });

  it('lets the Data Team list and revoke any key, and tells its User (FR-PL-03, MSG-KEY-02)', async () => {
    const an = await as('an');
    const dirk = await as('dirk', 'admin');
    const made = (await an('POST', '/me/excel-keys', { name: 'Old laptop', ...LENS })).json();
    expect((await an('GET', '/excel-keys')).statusCode).toBe(403);
    expect((await an('DELETE', `/excel-keys/${made.key.id}`)).statusCode).toBe(403);
    const all = (await dirk('GET', '/excel-keys')).json().keys;
    expect(all.find((key: { id: string }) => key.id === made.key.id)).toMatchObject({ name: 'Old laptop', user: { id: 'an', name: 'An Claes', email: 'an@immoscoop.be' } });
    expect((await dirk('DELETE', `/excel-keys/${made.key.id}`)).statusCode).toBe(204);
    expect(told).toContainEqual({ type: 'MSG-KEY-02', keyId: made.key.id, userId: 'an', name: 'Old laptop', actor: 'Dirk Vos' });
    expect((await exchange(made.secret, made.key.ref)).statusCode).toBe(401);
    // Revoked twice tells nobody twice.
    expect((await dirk('DELETE', `/excel-keys/${made.key.id}`)).statusCode).toBe(204);
    expect(told.filter((notice) => notice.type === 'MSG-KEY-02' && notice.keyId === made.key.id)).toHaveLength(1);
  });

  it('tells a User once a month, in its first days, of every key that ends before the end of the next month (DEC-CH-07, MSG-KEY-03)', async () => {
    const an = await as('an');
    const made = (await an('POST', '/me/excel-keys', { name: 'Expiring.xlsx', ...LENS })).json();
    const ask = (token = 'scheduler') => app.inject({ method: 'POST', url: '/internal/excel-keys/expiring', headers: { authorization: `Bearer ${token}` } });
    expect((await ask('query')).statusCode).toBe(401);
    expect((await ask()).json()).toEqual({ expiring: 0, told: 0 });
    // Later in the month, nobody: the next month tells.
    clock = new Date('2027-09-10T09:00:00Z');
    expect((await ask()).json()).toEqual({ expiring: 0, told: 0 });
    // On the first of September: the keys that end before November, in one Message for each User.
    clock = new Date('2027-09-01T06:00:00Z');
    const first = (await ask()).json();
    expect(first.told).toBeGreaterThan(0);
    const notice = told.find((one) => one.type === 'MSG-KEY-03' && one.userId === 'an');
    expect(notice).toMatchObject({ type: 'MSG-KEY-03', userId: 'an', userName: 'An Claes' });
    expect(notice?.type === 'MSG-KEY-03' ? notice.keys : []).toContainEqual({ name: 'Expiring.xlsx', lens: 'Leads per source name', ends: '2027-10-31' });
    expect(made.key.expiresAt).toBe('2027-10-31T09:00:00.000Z');
    // Once: the next day tells nothing more.
    clock = new Date('2027-09-02T06:00:00Z');
    expect((await ask()).json()).toEqual({ expiring: 0, told: 0 });
    clock = new Date('2026-10-31T09:00:00Z');
  });

  it('makes keys only with excel.keys, below its number, for the life it gives (EC-PL-04)', async () => {
    const without = startingPermissions('businessAnalyst');
    without['excel.keys'] = { on: false, values: without['excel.keys'].values };
    expect((await (await as('an', 'businessAnalyst', without))('POST', '/me/excel-keys', { name: 'Not allowed', ...LENS })).statusCode).toBe(403);

    const one = startingPermissions('businessAnalyst');
    one['excel.keys'] = { on: true, values: { most: 1, lifetimeDays: 30 } };
    const before = (await (await as('dirk', 'businessAnalyst', one))('GET', '/me/excel-keys')).json().keys.filter((key: { revokedAt: string | null }) => !key.revokedAt).length;
    const dirk = await as('dirk', 'businessAnalyst', one);
    if (before === 0) {
      const made = await dirk('POST', '/me/excel-keys', { name: 'Thirty days', ...LENS });
      expect(made.statusCode).toBe(201);
      const days = (new Date(made.json().key.expiresAt).getTime() - new Date(made.json().key.createdAt).getTime()) / 86_400_000;
      expect(Math.round(days)).toBe(30);
    }
    expect((await dirk('POST', '/me/excel-keys', { name: 'One too many', ...LENS })).json().error).toBe('too_many');
  });

  it('gives Excel nothing for a User whose Permission group does not use Excel keys (EC-PL-04)', async () => {
    const made = (await (await as('an'))('POST', '/me/excel-keys', { name: 'Stopped by the group', ...LENS })).json();
    expect((await exchange(made.secret, made.key.ref)).statusCode).toBe(200);
    await sql`update permission_groups set permissions = jsonb_set(permissions, '{excel.keys,on}', 'false') where is_default`.execute(database.db);
    expect((await exchange(made.secret, made.key.ref)).statusCode).toBe(401);
    await sql`update permission_groups set permissions = jsonb_set(permissions, '{excel.keys,on}', 'true') where is_default`.execute(database.db);
  });

  it('carries the Permissions of the Permission group of its User in the Access Token of a key (TR-PL-05)', async () => {
    const made = (await (await as('an'))('POST', '/me/excel-keys', { name: 'With Permissions', ...LENS })).json();
    const claims = decodeJwt((await exchange(made.secret, made.key.ref)).json().accessToken);
    expect(claims).toMatchObject({ permissionGroup: { name: 'Lens user' } });
    expect((claims.permissions as Permissions)['queries.make'].on).toBe(false);
  });
});
