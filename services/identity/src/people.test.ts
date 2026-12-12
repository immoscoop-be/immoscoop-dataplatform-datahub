import { randomBytes } from 'node:crypto';
import { type ServiceCallerVerifier, TokenError } from '@datahub/auth';
import { createTestIssuer } from '@datahub/auth/testing';
import { createDatabase, migrate, type Database } from '@datahub/db';
import type { FastifyInstance } from 'fastify';
import { type Kysely, sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from './app.js';
import type { IdentityDatabase } from './database.js';
import { migrations } from './migrations/index.js';
import { createPermissionGroups } from './permission-groups.js';
import { createStore } from './store.js';
import { createLocalKeyService } from './testing.js';
import { createTokenIssuer } from './tokens.js';

// A Postgres to run against: CI starts one; locally, set DATAHUB_TEST_DATABASE_URL.
const url = process.env.DATAHUB_TEST_DATABASE_URL;
if (!url && process.env.CI) {
  throw new Error('DATAHUB_TEST_DATABASE_URL must be set in CI');
}

/** catalogue, as Google would vouch for it. */
const catalogue: ServiceCallerVerifier = {
  async verify(token) {
    if (token !== 'catalogue') throw new TokenError('Service token rejected: not a service account that may call');
    return 'datahub-catalogue@project.iam.gserviceaccount.com';
  },
};

describe.skipIf(!url)('who catalogue notifies (DEC-LN-07)', () => {
  const schema = `identity_people_${randomBytes(4).toString('hex')}`;
  let database: Database<IdentityDatabase>;
  let app: FastifyInstance;
  let caller: Awaited<ReturnType<typeof createTestIssuer>>;
  let store: ReturnType<typeof createStore>;

  beforeAll(async () => {
    database = createDatabase<IdentityDatabase>({ connectionString: url }, schema);
    await migrate({ db: database.db as Kysely<unknown>, schema, migrations, serviceUser: 'postgres' });
    store = createStore(database.db);
    await store.saveUser({ sub: 'jan', email: 'jan@thenextimmoscoop.be', name: 'Jan Peeters' });
    await store.saveUser({ sub: 'an', email: 'an@immoscoop.be', name: 'An Claes' });
    await store.saveUser({ sub: 'dirk', email: 'dirk@immoscoop.be', name: 'Dirk Vos' });
    // Credit has Jan, An and Mia, who has not signed in yet; Sales has Jan.
    await sql`insert into groups (id, name, managed_by) values ('g-credit', 'Credit', 'g-credit'), ('g-sales', 'Sales', 'g-sales')`.execute(database.db);
    await sql`insert into group_members (group_id, email) values ('g-credit', 'jan@thenextimmoscoop.be'), ('g-credit', 'an@immoscoop.be'),
      ('g-credit', 'mia@immoscoop.be'), ('g-sales', 'jan@thenextimmoscoop.be')`.execute(database.db);
    // Dirk is of Admin, the others of the default; only Admin has the Messages for the Data Team.
    await sql`update users set permission_group_id = (select id from permission_groups where starting = 'admin') where google_id = 'dirk'`.execute(database.db);
    await store.saveSetting('an', 'language', 'en');
    caller = await createTestIssuer();
    const tokens = createTokenIssuer({ keys: createLocalKeyService(['v1']), signingKey: 'v1', publicKeys: ['v1'], issuer: 'https://identity.test', audience: 'datahub' });
    app = await buildApp({
      verifier: caller.verifier,
      tokens,
      logger: false,
      peopleCallers: catalogue,
      signIn: {
        store,
        google: async () => {
          throw new Error('Not used');
        },
        workspace: { isActive: async () => true },
        tokens,
        issuer: 'https://identity.test',
        domains: ['thenextimmoscoop.be', 'immoscoop.be'],
        mcpRedirectUris: [],
        groups: createPermissionGroups(database.db),
      },
    });
  });

  afterAll(async () => {
    await app?.close();
    await sql`drop schema if exists ${sql.id(schema)} cascade`.execute(database.db);
    await database.close();
  });

  const ask = (payload: unknown, token = 'catalogue') => app.inject({ method: 'POST', url: '/internal/people', headers: { authorization: `Bearer ${token}` }, payload: payload as object });

  it('names the members of a Group it knows, the Users with a Permission and the Users asked, each once, in their language (TR-PL-08)', async () => {
    const response = await ask({ users: ['nobody'], groups: ['g-credit'], permissions: ['messages.dataTeam'] });
    expect(response.statusCode).toBe(200);
    expect(response.json().people).toEqual([
      { id: 'an', email: 'an@immoscoop.be', name: 'An Claes', language: 'en', groups: ['g-credit'], permissions: [] },
      { id: 'dirk', email: 'dirk@immoscoop.be', name: 'Dirk Vos', language: 'nl', groups: [], permissions: ['messages.dataTeam'] },
      { id: 'jan', email: 'jan@thenextimmoscoop.be', name: 'Jan Peeters', language: 'nl', groups: ['g-credit'], permissions: [] },
      { id: null, email: 'mia@immoscoop.be', name: '', language: 'nl', groups: ['g-credit'], permissions: [] },
    ]);
    expect((await ask({})).json()).toEqual({ people: [] });
    expect((await ask({ permissions: ['datateam'] })).statusCode).toBe(400);
  });

  it('does not reach a User whose account is no longer active by a Permission or a Group (FR-UM-10)', async () => {
    await store.markInactive('dirk');
    await store.markInactive('an');
    expect((await ask({ permissions: ['messages.dataTeam'] })).json()).toEqual({ people: [] });
    expect((await ask({ groups: ['g-credit'] })).json().people.map((person: { email: string }) => person.email)).toEqual(['jan@thenextimmoscoop.be', 'mia@immoscoop.be']);
    await sql`update users set active = true`.execute(database.db);
  });

  it('gives one User with their Groups and Permissions now, for Test from one User (DEC-PL-35)', async () => {
    const test = (payload: unknown, token = 'catalogue') => app.inject({ method: 'POST', url: '/internal/users/test', headers: { authorization: `Bearer ${token}` }, payload: payload as object });
    const jan = await test({ user: 'jan' });
    expect(jan.statusCode).toBe(200);
    expect(jan.json().user).toMatchObject({ id: 'jan', name: 'Jan Peeters', active: true, groups: ['g-credit', 'g-sales'] });
    expect(jan.json().user.permissions).not.toContain('resources.assign');
    expect((await test({ user: 'dirk' })).json().user).toMatchObject({ id: 'dirk', groups: [], permissions: expect.arrayContaining(['resources.assign', 'messages.dataTeam']) });
    await store.markInactive('an');
    expect((await test({ user: 'an' })).json().user).toEqual({ id: 'an', name: 'An Claes', active: false, groups: [], permissions: [] });
    await sql`update users set active = true`.execute(database.db);
    expect((await test({ user: 'nobody' })).statusCode).toBe(404);
    expect((await test({ user: 42 })).statusCode).toBe(400);
    expect((await test({ user: 'jan' }, 'someone')).statusCode).toBe(401);
    const user = await caller.sign({ sub: 'jan', as: 'admin' });
    expect((await app.inject({ method: 'POST', url: '/internal/users/test', headers: { authorization: `Bearer ${user}` }, payload: { user: 'jan' } })).statusCode).toBe(401);
  });

  it('gives the members of a Group with their Groups and Permissions, for Runnable by (FR-SR-84, TR-SR-64)', async () => {
    const runners = (payload: unknown, token = 'catalogue') => app.inject({ method: 'POST', url: '/internal/groups/runners', headers: { authorization: `Bearer ${token}` }, payload: payload as object });
    const credit = await runners({ group: 'g-credit' });
    expect(credit.statusCode).toBe(200);
    const { group } = credit.json();
    expect(group).toMatchObject({ id: 'g-credit', name: 'Credit' });
    expect(group.members.map((member: { id: string | null; name: string; groups: string[] }) => [member.id, member.name, member.groups])).toEqual([
      ['an', 'An Claes', ['g-credit']],
      ['jan', 'Jan Peeters', ['g-credit', 'g-sales']],
      // Mia has not signed in yet: by her address, with the Permissions of the default Permission group.
      [null, 'mia@immoscoop.be', ['g-credit']],
    ]);
    expect(group.members[1].permissions['resources.assign'].on).toBe(false);
    expect(group.members[2].permissions).toEqual(group.members[0].permissions);
    // A member whose account is no longer active runs nothing, and is left out.
    await store.markInactive('an');
    expect((await runners({ group: 'g-credit' })).json().group.members.map((member: { name: string }) => member.name)).toEqual(['Jan Peeters', 'mia@immoscoop.be']);
    await sql`update users set active = true`.execute(database.db);
    expect((await runners({ group: 'g-none' })).statusCode).toBe(404);
    expect((await runners({})).statusCode).toBe(400);
    expect((await runners({ group: 'g-credit' }, 'someone')).statusCode).toBe(401);
  });

  it('gives colleagues by their address with their Groups and Permissions, for what a Group changes for them (FR-PL-34, TR-PL-25)', async () => {
    const runners = (payload: unknown, token = 'catalogue') => app.inject({ method: 'POST', url: '/internal/people/runners', headers: { authorization: `Bearer ${token}` }, payload: payload as object });
    const asked = await runners({ emails: ['Jan@TheNextImmoscoop.be', 'mia@immoscoop.be', 'nobody@immoscoop.be', 'dirk@immoscoop.be'] });
    expect(asked.statusCode).toBe(200);
    const { people } = asked.json();
    expect(people.map((one: { email: string; id: string | null; name: string; signedIn: boolean; active: boolean; groups: string[] }) => [one.email, one.id, one.name, one.signedIn, one.active, one.groups])).toEqual([
      ['jan@thenextimmoscoop.be', 'jan', 'Jan Peeters', true, true, ['g-credit', 'g-sales']],
      // Mia has not signed in yet: by her address, in the Groups her address is in, with the default Permission group.
      ['mia@immoscoop.be', null, 'mia@immoscoop.be', false, true, ['g-credit']],
      ['nobody@immoscoop.be', null, 'nobody@immoscoop.be', false, true, []],
      ['dirk@immoscoop.be', 'dirk', 'Dirk Vos', true, true, []],
    ]);
    expect(people[1].permissions).toEqual(people[2].permissions);
    expect(people[0].permissions['resources.assign'].on).toBe(false);
    expect(people[3].permissions['resources.assign'].on).toBe(true);
    // A colleague whose account is no longer active gets nothing through any Group.
    await store.markInactive('jan');
    expect((await runners({ emails: ['jan@thenextimmoscoop.be'] })).json().people[0]).toMatchObject({ id: 'jan', active: false, groups: [] });
    await sql`update users set active = true`.execute(database.db);
    expect((await runners({ emails: [] })).statusCode).toBe(400);
    expect((await runners({ emails: ['not an address'] })).statusCode).toBe(400);
    expect((await runners({ emails: Array.from({ length: 51 }, (_, index) => `c${index}@immoscoop.be`) })).statusCode).toBe(400);
    expect((await runners({ emails: ['jan@thenextimmoscoop.be'] }, 'someone')).statusCode).toBe(401);
  });

  it('tells who joined or left the Groups asked, and counts the new Users of All Users (FR-PL-30)', async () => {
    const move = (payload: unknown, token = 'catalogue') => app.inject({ method: 'POST', url: '/internal/groups/movements', headers: { authorization: `Bearer ${token}` }, payload: payload as object });
    const since = new Date(Date.now() - 60_000).toISOString();
    const manager = { id: 'dirk', email: 'dirk@immoscoop.be', name: 'Dirk Vos', all: true };
    await store.dataHubGroups.add('g-sales', 'an@immoscoop.be', manager);
    await store.dataHubGroups.add('g-sales', 'zoe@immoscoop.be', manager);
    await store.dataHubGroups.remove('g-sales', 'an@immoscoop.be', manager);
    await store.dataHubGroups.add('g-credit', 'dirk@immoscoop.be', manager);

    const told = await move({ groups: ['g-sales'], since, allUsers: true });
    expect(told.statusCode).toBe(200);
    expect(told.json().movements.map((one: { kind: string; person: unknown; by: string; group: string }) => [one.group, one.kind, one.person, one.by])).toEqual([
      ['g-sales', 'left', { id: 'an', name: 'An Claes' }, 'Dirk Vos'],
      ['g-sales', 'joined', { id: null, name: 'zoe@immoscoop.be' }, 'Dirk Vos'],
      ['g-sales', 'joined', { id: 'an', name: 'An Claes' }, 'Dirk Vos'],
    ]);
    // The three Users of this test came in today, at their first sign-in.
    expect(told.json().newUsers).toEqual([{ day: new Date().toISOString().slice(0, 10), count: 3 }]);
    expect((await move({ groups: [], since, allUsers: false })).json()).toEqual({ movements: [], newUsers: [] });
    expect((await move({ groups: ['g-sales'], since: new Date(Date.now() + 60_000).toISOString() })).json().movements).toEqual([]);
    expect((await move({ groups: ['g-sales'], since: 'yesterday' })).statusCode).toBe(400);
    expect((await move({ groups: ['g-sales'], since }, 'someone')).statusCode).toBe(401);
  });

  it('answers catalogue only, never an Access Token, and refuses what is no list of IDs', async () => {
    expect((await ask({ groups: ['g-credit'] }, 'someone')).statusCode).toBe(401);
    const user = await caller.sign({ sub: 'jan', as: 'admin' });
    expect((await app.inject({ method: 'POST', url: '/internal/people', headers: { authorization: `Bearer ${user}` }, payload: { groups: ['g-credit'] } })).statusCode).toBe(401);
    expect((await ask({ groups: 'g-credit' })).statusCode).toBe(400);
    expect((await ask({ users: [''] })).statusCode).toBe(400);
  });
});
