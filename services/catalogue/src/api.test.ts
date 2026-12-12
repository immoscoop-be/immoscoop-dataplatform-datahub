import { randomBytes } from 'node:crypto';
import { TokenError } from '@datahub/auth';
import { createTestIssuer, type TestIssuer } from '@datahub/auth/testing';
import { type Permissions, type StartingGroup, startingPermissions } from '@datahub/contracts';
import { createDatabase, migrate, type Database } from '@datahub/db';
import type { FastifyInstance } from 'fastify';
import { type Kysely, sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { parse, parseAdd, parseCard, parseFieldDescriptions, parseRequest, parseUpdate } from './api.js';
import { parseNote, parseNoteChange, parseNoteFilter } from './note-api.js';
import { buildApp } from './app.js';
import { createCollections } from './collections.js';
import type { CatalogueDatabase } from './database.js';
import { type Group, IdentityUnavailable } from './identity.js';
import { migrations } from './migrations/index.js';
import { QueryUnavailable } from './query.js';
import { RegistryUnavailable } from './registry.js';
import { createLearning } from './learning.js';
import { createMessages } from './messages.js';
import { createRequests } from './requests.js';
import { createClearances } from './clearances.js';
import { createSources } from './sources.js';
import { createNotes } from './notes.js';
import { createResources } from './resources.js';

const url = process.env.DATAHUB_TEST_DATABASE_URL;
if (!url && process.env.CI) {
  throw new Error('DATAHUB_TEST_DATABASE_URL must be set in CI');
}

const DIGIKOM: Group = { id: 'g-digikom', email: 'digikom@thenextimmoscoop.be', name: 'DigiKom' };
const SALES: Group = { id: 'g-sales', email: 'sales@thenextimmoscoop.be', name: 'Sales' };
const SALES_BE: Group = { id: 'g-sales-be', email: null, name: 'Sales BE' };

describe('the fields of a Collection in a request', () => {
  const complete = { name: ' Leads ', description: 'Leads of the agencies.', icon: 'coins', ownerUnit: 'g-digikom' };

  it('needs all of them to create one, and is private unless said otherwise', () => {
    expect(parse(complete, true)).toEqual({ ...complete, name: 'Leads' });
    expect(parse({ ...complete, visibility: 'public' }, true)).toMatchObject({ visibility: 'public' });
    expect(parse({ ...complete, ownerUnit: undefined }, true)).toBe('A new Collection needs an Owner Unit.');
    expect(parse({ ...complete, icon: undefined }, true)).toBe('A new Collection needs an icon.');
  });

  it('needs at least one to change one', () => {
    expect(parse({ visibility: 'public' }, false)).toEqual({ visibility: 'public' });
    expect(parse({}, false)).toBe('Send at least one field to change.');
  });

  it('refuses what does not fit', () => {
    expect(parse([], true)).toMatch(/JSON object/);
    expect(parse({ ...complete, name: '  ' }, true)).toBe('The name has 1 to 80 characters.');
    expect(parse({ ...complete, description: 'x'.repeat(501) }, true)).toBe('The description has 1 to 500 characters.');
    expect(parse({ ...complete, colour: 'rose' }, true)).toBe('A Collection has no field colour.');
    expect(parse({ ...complete, visibility: 'secret' }, true)).toBe('The visibility is private or public.');
    expect(parse({ ...complete, ownerUnit: 'sales@thenextimmoscoop.be' }, true)).toBe('The Owner Unit is named by the ID of a group.');
    expect(parse({ ...complete, owner: 'me' }, true)).toBe('A Collection has no field owner.');
    expect(parse({ intro: 42 }, false)).toBe('The intro is Markdown of at most 10000 characters.');
    const refused = 'The icon is the name of an icon of Phosphor that is not the logo of a brand.';
    expect(parse({ ...complete, icon: 'unicorn' }, true)).toBe(refused);
    expect(parse({ ...complete, icon: 'google-logo' }, true)).toBe(refused);
    expect(parse({ ...complete, icon: 'house-line' }, true)).toMatchObject({ icon: 'house-line' });
    // The icon is required: it cannot be taken away (DEC-CO-25).
    expect(parse({ icon: null }, false)).toBe(refused);
  });
});

describe('the Resources to add, in a request (FR-CO-31, FR-CO-33, FR-CO-34)', () => {
  const details = {
    partition: { field: 'created_at', unit: 'day' },
    clusterBy: ['listing_id'],
    partitionFilter: 'dataHub',
    grain: ['event_id'],
    grainSentence: ' generated simulation ',
    modelType: 'event',
    typeFields: [{ field: 'created_at', role: 'happenedAt', origin: 'dbt' }],
    origins: { partition: 'dbt', grain: 'domainModel', grainSentence: 'here' },
    release: '0.0.70',
    mappings: [{ field: 'listing_id', kind: 'relation', relationType: 'basedOn', identity: 'listing.listingId', subject: 'event_id', origin: 'domainModel', inDomainModel: true }],
  };

  it('are IDs, or objects with what the Data Admin recorded', () => {
    expect(parseAdd({ resources: ['r1'] })).toEqual([{ id: 'r1' }]);
    expect(parseAdd({ resources: [{ id: 'r2', ...details }] })).toEqual([{ id: 'r2', details: { ...details, grainSentence: 'generated simulation' } }]);
    // The release of the Domain Model is optional: missing or empty, it is none, and the Resource is added (DEC-AR-05).
    for (const release of ['', '  ', null, undefined]) {
      expect(parseAdd({ resources: [{ id: 'r3', ...details, release }] })).toEqual([{ id: 'r3', details: { ...details, grainSentence: 'generated simulation', release: null } }]);
    }
    expect(parseAdd({ resources: [{ id: 'r4', ...details, release: 42 }] })).toBe('The release of the Domain Model is a version, or none.');
    // A client that does not send the fields of the model type yet sends none (FR-CO-44); `other` is a model type (DEC-RC-21).
    expect(parseAdd({ resources: [{ id: 'r5', ...details, typeFields: undefined, modelType: 'other' }] })).toEqual([
      { id: 'r5', details: { ...details, grainSentence: 'generated simulation', modelType: 'other', typeFields: [] } },
    ]);
  });

  it('refuses what does not fit', () => {
    expect(parseAdd({ resources: [] })).toMatch(/list of 1 to 200/);
    expect(parseAdd({ resources: [{ ...details }] })).toBe('Each Resource to add has its ID.');
    expect(parseAdd({ resources: [{ id: 'r', ...details, partition: null }] })).toMatch(/needs a partition/);
    expect(parseAdd({ resources: [{ id: 'r', ...details, clusterBy: ['a', 'b', 'c', 'd', 'e'] }] })).toMatch(/at most four/);
    expect(parseAdd({ resources: [{ id: 'r', ...details, modelType: 'cube' }] })).toMatch(/model type/);
    expect(parseAdd({ resources: [{ id: 'r', ...details, origins: { grain: 'guessed' } }] })).toMatch(/origins/);
    for (const wrong of [{ role: 'when' }, { role: undefined }, { origin: 'name' }, { field: '' }]) {
      expect(parseAdd({ resources: [{ id: 'r', ...details, typeFields: [{ ...details.typeFields[0], ...wrong }] }] })).toMatch(/^Each field of the model type has its field, a role \(happenedAt, about/);
    }
    expect(parseAdd({ resources: [{ id: 'r', ...details, typeFields: [null] }] })).toMatch(/Each field of the model type/);
    expect(parseAdd({ resources: [{ id: 'r', ...details, typeFields: 'created_at' }] })).toBe('The fields of the model type come as a list of at most 1000.');
    expect(parseAdd({ resources: [{ id: 'r', ...details, typeFields: Array.from({ length: 1001 }, (_, index) => ({ field: `f${index}`, role: 'measure', origin: 'here' })) }] })).toMatch(
      /at most 1000/,
    );
    const mapping = details.mappings[0]!;
    for (const wrong of [{ identity: 'listing' }, { kind: 'relation', relationType: null }, { kind: 'is', relationType: 'basedOn' }, { origin: 'dbt' }, { inDomainModel: 'yes' }]) {
      expect(parseAdd({ resources: [{ id: 'r', ...details, mappings: [{ ...mapping, ...wrong }] }] })).toMatch(/Each mapping/);
    }
  });
});

describe('a Note, in a request (FR-RC-40, FR-RC-41)', () => {
  const condition = { field: 'created_at', operator: 'between', values: ['2024-01-01', '2024-03-31'] };

  it('takes its type, a title of one line, a body, the conditions of the Row filter, the fields it is about and where it came from', () => {
    expect(parseNote({ type: 'gap', title: ' No partner leads before March. ' })).toEqual({
      type: 'gap',
      title: 'No partner leads before March.',
      body: '',
      conditions: [],
      about: [],
      origin: { kind: 'web' },
      signal: null,
    });
    const run = { id: '42', at: '2026-12-05T10:00:00Z' };
    expect(
      parseNote({ type: 'issue', title: 'Counted twice.', body: ' **Partner** leads count twice. ', conditions: [condition], about: ['lead_source'], origin: { kind: 'eda', probe: 'distributionOfCategories', field: 'lead_source', run }, signal: '0d4b1f0e-2a8e-4d5e-9b62-9a1e0c3f7b21' }),
    ).toEqual({
      type: 'issue',
      title: 'Counted twice.',
      body: '**Partner** leads count twice.',
      conditions: [condition],
      about: ['lead_source'],
      origin: { kind: 'eda', probe: 'distributionOfCategories', field: 'lead_source', run: { id: '42', at: '2026-12-05T10:00:00.000Z' } },
      signal: '0d4b1f0e-2a8e-4d5e-9b62-9a1e0c3f7b21',
    });
    expect(parseNote({ type: 'observation', title: 'Weekly.', origin: 'claude' })).toMatchObject({ origin: { kind: 'claude' } });
    expect(parseNote({ type: 'observation', title: 'Weekly.', origin: { kind: 'eda', probe: 'grainHolds', field: null } })).toMatchObject({ origin: { kind: 'eda', probe: 'grainHolds', field: null, run: null } });
  });

  it('refuses a Note that does not fit: no kind, a title of two lines or too long, a scope that is no Row filter, an origin that is none', () => {
    expect(parseNote({ title: 'No kind.' })).toMatch(/type of a Note/);
    expect(parseNote({ type: 'remark', title: 'No kind.' })).toMatch(/type of a Note/);
    expect(parseNote({ type: 'gap', title: ' ' })).toMatch(/one line of 1 to 200/);
    expect(parseNote({ type: 'gap', title: 'x'.repeat(201) })).toMatch(/one line of 1 to 200/);
    expect(parseNote({ type: 'gap', title: 'Two\nlines.' })).toMatch(/its explanation goes in its body/);
    expect(parseNote({ type: 'gap', title: 'Long.', body: 'x'.repeat(10_001) })).toMatch(/at most 10000/);
    expect(parseNote({ type: 'gap', title: 'Rows.', conditions: 'where created_at > 1' })).toMatch(/conditions are a list/);
    expect(parseNote({ type: 'gap', title: 'Rows.', conditions: [{ ...condition, operator: 'like' }] })).toMatch(/operator of a condition/);
    expect(parseNote({ type: 'gap', title: 'Fields.', about: 'lead_source' })).toMatch(/about is a list/);
    expect(parseNote({ type: 'gap', title: 'From.', origin: 'slack' })).toMatch(/origin is web, claude/);
    expect(parseNote({ type: 'gap', title: 'From.', origin: { kind: 'eda', probe: 'guesswork', field: null } })).toMatch(/origin is web, claude/);
    expect(parseNote({ type: 'gap', title: 'From.', origin: { kind: 'eda', probe: 'grainHolds', field: null, run: { id: '1' } } })).toMatch(/origin is web, claude/);
    expect(parseNote({ type: 'gap', title: 'Status.', status: 'closed' })).toBe('A Note has no status.');
    expect(parseNote([])).toMatch(/JSON object/);
  });

  it('changes its title, body and scope, never its kind nor where it came from (DEC-UX-423)', () => {
    expect(parseNoteChange({ title: ' Partner leads from March. ', conditions: [] })).toEqual({ title: 'Partner leads from March.', conditions: [] });
    expect(parseNoteChange({ type: 'issue' })).toMatch(/keeps the kind it was written with/);
    expect(parseNoteChange({ origin: 'web' })).toMatch(/stays as it was written/);
    expect(parseNoteChange({})).toBe('Send at least one thing to change.');
  });

  it('takes the filters of the Notes table (DEC-UX-423)', () => {
    expect(parseNoteFilter({ q: 'GAP-1', types: 'issue,gap', show: 'all', field: 'lead_source', from: 'probe:volumeOverTime' })).toEqual({
      q: 'GAP-1',
      types: ['issue', 'gap'],
      show: 'all',
      field: 'lead_source',
      from: 'probe:volumeOverTime',
    });
    expect(parseNoteFilter({})).toEqual({});
    expect(parseNoteFilter({ types: 'remark' })).toMatch(/types are some of/);
    expect(parseNoteFilter({ show: 'open' })).toMatch(/show is one of/);
    expect(parseNoteFilter({ from: 'probe:guesswork' })).toMatch(/from is web/);
    expect(parseNoteFilter({ status: 'open' })).toMatch(/not on status/);
  });
});

describe('what changes about a Resource, in a request (FR-RC-15, FR-RC-16)', () => {
  it('takes texts, the pitfalls as one text, Reliable since, the Date Field and lists of fields, trimmed (FR-RC-23, FR-RC-31, FR-RC-32)', () => {
    expect(
      parseCard({ businessDescription: ' Leads per week. ', pitfalls: ' - **Weeks overlap.** ', reliableSince: { from: 'day', day: '2025-01-01', why: ' 2024 was a test. ' }, dateField: 'week_start', keyFields: ['week_start'] }),
    ).toEqual({
      businessDescription: 'Leads per week.',
      pitfalls: '- **Weeks overlap.**',
      reliableSince: { from: 'day', day: '2025-01-01', why: '2024 was a test.' },
      dateField: 'week_start',
      keyFields: ['week_start'],
    });
    expect(parseCard({ reliableSince: { from: 'firstRow' }, dateField: null })).toEqual({ reliableSince: { from: 'firstRow', day: null, why: '' }, dateField: null });
    expect(parseCard({ reliableSince: null, intendedUse: '' })).toEqual({ reliableSince: null, intendedUse: '' });
  });

  it('refuses what does not fit', () => {
    expect(parseCard({})).toBe('Send at least one thing to change.');
    expect(parseCard({ stability: 'D-3' })).toBe('A Resource has no stability to change.');
    expect(parseCard({ intendedUse: 'x'.repeat(2001) })).toMatch(/at most 2000/);
    expect(parseCard({ reliableSince: { from: 'day', day: '2025-02-30', why: 'Why.' } })).toMatch(/YYYY-MM-DD/);
    // A later day without why, or a bare day as before, is refused: why not earlier is required (FR-RC-31).
    expect(parseCard({ reliableSince: { from: 'day', day: '2025-01-01', why: ' ' } })).toMatch(/Why not earlier is required/);
    expect(parseCard({ reliableSince: '2025-01-01' })).toMatch(/Reliable since is/);
    expect(parseCard({ dateField: 3 })).toMatch(/Date Field/);
    expect(parseCard({ keyFields: ['a', 'a'] })).toMatch(/different fields/);
    expect(parseCard({ pitfalls: 'x'.repeat(4001) })).toMatch(/at most 4000/);
    // The Known Gaps are Notes now, written one at a time through their own routes (DEC-RC-42).
    expect(parseCard({ knownGaps: ['none'] })).toBe('A Resource has no knownGaps to change.');
  });

  it('takes the Business Descriptions of fields, each once; an empty one removes it', () => {
    expect(parseFieldDescriptions({ fields: [{ name: 'a', businessDescription: ' The a. ' }, { name: 'b', businessDescription: '' }] })).toEqual([
      { field: 'a', text: 'The a.' },
      { field: 'b', text: '' },
    ]);
    expect(parseFieldDescriptions({ fields: [] })).toMatch(/list of 1 to 1000/);
    expect(parseFieldDescriptions({ fields: [{ name: 'a', businessDescription: 'x' }, { name: 'a', businessDescription: 'y' }] })).toBe('Name each field once.');
    expect(parseFieldDescriptions({ fields: [{ name: 'a' }] })).toMatch(/Each field/);
  });
});

describe('a Request to the Data Team, in a request (FR-CV-08, MSG-QRY-01)', () => {
  const fields = { type: 'MSG-QRY-01', subjectId: '7C0B5A52-3F4A-4BF0-9A49-2F3F5C1D9A10', subject: ' Partner leads ', reads: 4_800_000_000, threshold: 1_000_000_000, text: ' Once. ' };

  it('takes a query that reads more than the threshold, with an optional word', () => {
    expect(parseRequest(fields)).toEqual({ ...fields, subjectId: '7c0b5a52-3f4a-4bf0-9a49-2f3f5c1d9a10', subject: 'Partner leads', text: 'Once.' });
    expect(parseRequest({ ...fields, text: undefined })).toMatchObject({ text: '' });
  });

  it('refuses what does not fit', () => {
    expect(parseRequest([])).toMatch(/JSON object/);
    expect(parseRequest({ ...fields, type: 'MSG-LEN-03' })).toBe('The type of a Request is one of MSG-QRY-01, MSG-LEN-01.');
    expect(parseRequest({ ...fields, type: 'MSG-LEN-01', partitions: 312 })).toMatchObject({ type: 'MSG-LEN-01', partitions: 312 });
    expect(parseRequest({ ...fields, subjectId: 'q-20261029-4c2e1a' })).toBe('A query or a Lens is named by its ID.');
    expect(parseRequest({ ...fields, subject: ' ' })).toMatch(/1 to 120/);
    expect(parseRequest({ ...fields, reads: '4.8 GB' })).toMatch(/numbers of bytes/);
    expect(parseRequest({ ...fields, reads: 900_000_000 })).toBe('A query or a Lens that reads no more than the threshold needs no Request.');
    expect(parseRequest({ ...fields, text: 'x'.repeat(501) })).toMatch(/at most 500/);
    expect(parseRequest({ ...fields, state: 'accepted' })).toBe('A Request has no field state.');
  });
});

describe.skipIf(!url)('the routes of Collections', () => {
  const schema = `catalogue_api_${randomBytes(4).toString('hex')}`;
  let database: Database<CatalogueDatabase>;
  let issuer: TestIssuer;
  let app: FastifyInstance;
  /** The groups identity tells, per token: each test User is in the groups their token names. */
  const groupsOf = new Map<string, Group[]>();
  let identityDown = false;
  let registryDown = false;
  /** The column types BigQuery gives through registry, by table, and which tables were asked (DEC-AR-13). */
  let schemaTypes: Record<string, { name: string; dataType: string }[]> = {};
  let schemasAsked: string[] = [];
  /** While set, registry answers only once it settles, as one that has to start first does. */
  let schemasSlow: Promise<void> | undefined;
  /** What catalogue had query check after a new Current Version (FR-SR-52). */
  const checkedByQuery: string[][] = [];
  let queryDown = false;

  beforeAll(async () => {
    database = createDatabase<CatalogueDatabase>({ connectionString: url }, schema);
    await migrate({ db: database.db as Kysely<unknown>, schema, migrations, serviceUser: 'postgres' });
    issuer = await createTestIssuer();
    app = await buildApp({
      verifier: issuer.verifier,
      logger: false,
      api: {
        collections: createCollections(database.db),
        identity: {
          async groups(authorization) {
            if (identityDown) {
              throw new IdentityUnavailable('identity answered 503');
            }
            return groupsOf.get(authorization) ?? [];
          },
          async domainGroups() {
            if (identityDown) {
              throw new IdentityUnavailable('identity answered 503');
            }
            return [DIGIKOM, SALES];
          },
        },
        resources: createResources(database.db),
        notes: createNotes(database.db),
        clearances: createClearances(database.db, async () => new Map()),
        // identity, as it tells who a User of Test is: Bo is in Sales and one more Group, Dirk is a Data Admin (DEC-PL-35).
        async testUsers(userId) {
          if (identityDown) throw new IdentityUnavailable('identity answered 503');
          if (userId === 'u-Bo') return { id: 'u-Bo', name: 'Bo', active: true, groups: ['g-elsewhere', SALES.id], permissions: ['collections.see'] };
          if (userId === 'u-Dirk') return { id: 'u-Dirk', name: 'Dirk', active: true, groups: [], permissions: ['resources.assign'] };
          return undefined;
        },
        // identity, as it tells who joined or left the Groups asked (FR-PL-30).
        async movements(asked) {
          if (identityDown) throw new IdentityUnavailable('identity answered 503');
          return {
            movements: asked.groups.includes(SALES.id)
              ? [
                  { group: SALES.id, at: '2026-12-09T10:00:00.000Z', kind: 'joined', person: { id: 'u-Bo', name: 'Bo' }, by: 'Sam Example' },
                  { group: 'g-gone', at: '2026-12-08T10:00:00.000Z', kind: 'left', person: { id: null, name: 'kim@example.com' }, by: 'Sam Example' },
                ]
              : [],
            newUsers: asked.allUsers ? [{ day: '2026-12-10', count: 3 }] : [],
          };
        },
        // identity, as it tells the members of a Group for Runnable by (FR-SR-84): in Sales, Kim also in DigiKom, and
        // someone who did not sign in yet, by their address.
        async groupRunners(groupId) {
          if (identityDown) throw new IdentityUnavailable('identity answered 503');
          if (groupId !== SALES.id) return undefined;
          return {
            id: SALES.id,
            name: SALES.name,
            members: [
              { id: 'u-Kim', name: 'Kim', groups: [DIGIKOM.id, SALES.id], permissions: startingPermissions('businessAnalyst') },
              { id: null, name: 'person.one@example.com', groups: [SALES.id], permissions: startingPermissions('businessAnalyst') },
            ],
          };
        },
        // identity, as it tells how the User stands to a Group (FR-PL-34): Sales BE, managed by Sales; Bo is in it.
        async groupOf(groupId, authorization) {
          if (identityDown) throw new IdentityUnavailable('identity answered 503');
          if (groupId !== SALES_BE.id) return undefined;
          const groups = (groupsOf.get(authorization) ?? []).map((group) => group.id);
          return { id: SALES_BE.id, name: SALES_BE.name, isMember: groups.includes(SALES_BE.id), mayChange: groups.includes(SALES.id), managedBy: { id: SALES.id, name: SALES.name }, manages: [] };
        },
        // identity, as it tells colleagues by their address: Kim, in DigiKom; Bo, in Sales BE; someone who has not signed
        // in yet; someone who left; and Dee, a Data Admin.
        async peopleRunners(emails) {
          if (identityDown) throw new IdentityUnavailable('identity answered 503');
          const permissions = startingPermissions('businessAnalyst');
          return emails.map((email) => {
            if (email === 'kim@example.com') return { email, id: 'u-Kim', name: 'Kim', signedIn: true, active: true, groups: [DIGIKOM.id], permissions };
            if (email === 'bo@example.com') return { email, id: 'u-Bo', name: 'Bo', signedIn: true, active: true, groups: [SALES_BE.id], permissions };
            if (email === 'gone@example.com') return { email, id: 'u-Gone', name: 'Gone', signedIn: true, active: false, groups: [], permissions };
            if (email === 'dee@example.com') return { email, id: 'u-Dee', name: 'Dee', signedIn: true, active: true, groups: [], permissions: startingPermissions('admin') };
            return { email, id: null, name: email, signedIn: false, active: true, groups: [], permissions };
          });
        },
        sources: createSources(database.db),
        serviceCallers: {
          async verify(token) {
            if (token !== 'registry-id-token') {
              throw new TokenError('Service token rejected: ERR_JWS_INVALID');
            }
            return 'datahub-registry@project.iam.gserviceaccount.com';
          },
        },
        // The lineage around `cards`: `decks` and a staging model upstream, a mart downstream.
        registry: {
          async lineage(nodeId, direction) {
            if (registryDown) {
              throw new RegistryUnavailable('registry answered 503');
            }
            if (!nodeId.endsWith('.cards')) {
              return undefined;
            }
            const node = (name: string, layer: string, distance: number) => ({
              uniqueId: `model.immoscoop_dataplatform_sql.${name}`,
              name,
              resourceType: 'model',
              layer,
              projectId: '9367',
              projectName: 'dbt-prod',
              distance,
            });
            const near = direction === 'upstream' ? [node('decks', 'marts', 1), node('stg_cards', 'staging', 2)] : [node('card_share', 'marts', 1)];
            return { direction, nodes: [node('cards', 'marts', 0), ...near], edges: [], truncated: false };
          },
          async columns({ project, dataset, table }) {
            schemasAsked.push(`${project}.${dataset}.${table}`);
            if (registryDown) {
              throw new RegistryUnavailable('registry answered 503');
            }
            await schemasSlow;
            return schemaTypes[`${project}.${dataset}.${table}`];
          },
        },
        requests: createRequests(database.db),
        learning: createLearning(database.db),
        messages: createMessages(database.db),
        query: {
          async check(resourceIds) {
            if (queryDown) throw new QueryUnavailable('query answered 503');
            checkedByQuery.push([...resourceIds]);
          },
        },
        // A read waits only a moment for the types here, so that a slow registry shows within a test.
        typesWait: 100,
        // query tells about its Lenses with its own Google ID token (DEC-PF-30).
        lensCallers: {
          async verify(token) {
            if (token !== 'query-token') {
              throw new TokenError('Service token rejected: ERR_JWS_INVALID');
            }
            return 'datahub-query@project.iam.gserviceaccount.com';
          },
        },
        // identity tells about the Excel key of a User (FR-PL-03).
        keyCallers: {
          async verify(token) {
            if (token !== 'identity-token') {
              throw new TokenError('Service token rejected: ERR_JWS_INVALID');
            }
            return 'datahub-identity@project.iam.gserviceaccount.com';
          },
        },
        // eda says whether the EDA-Setup of a Resource is complete (TR-ED-05).
        edaCallers: {
          async verify(token) {
            if (token !== 'eda-token') {
              throw new TokenError('Service token rejected: ERR_JWS_INVALID');
            }
            return 'datahub-eda@project.iam.gserviceaccount.com';
          },
        },
      },
    });
  });

  afterAll(async () => {
    await app.close();
    await sql`drop schema if exists ${sql.id(schema)} cascade`.execute(database.db);
    await database.close();
  });

  /**
   * A User in the given groups, in a Permission group to start with (Business analyst unless said otherwise), with the
   * Permissions changed as given.
   */
  async function user(name: string, groups: Group[], as: StartingGroup = 'businessAnalyst', changed: Partial<Permissions> = {}) {
    const permissions = { ...startingPermissions(as), ...changed };
    const authorization = `Bearer ${await issuer.sign({ sub: `u-${name}`, name, groups: groups.map((group) => group.id), as, permissions })}`;
    groupsOf.set(authorization, groups);
    return (method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', path: string, payload?: object) =>
      app.inject({ method, url: path, headers: { authorization }, ...(payload ? { payload } : {}) });
  }

  /** Every step required to publish, done by who may describe it, so that its Owner may publish it (DEC-MR-15, DEC-MR-16). */
  async function makeReady(as: Awaited<ReturnType<typeof user>>, id: string | undefined, keyField: string) {
    expect(
      (await as('PATCH', `/resources/${id}`, { businessDescription: 'What it is.', keyFields: [keyField], intendedUse: 'What it is for.', pitfalls: 'Where it trips people up.', reliableSince: { from: 'firstRow' } }))
        .statusCode,
    ).toBe(200);
    expect((await as('PUT', `/resources/${id}/fields`, { fields: [{ name: keyField, businessDescription: 'What the field is.' }] })).statusCode).toBe(200);
    // No Known Gap needed: they are advised, and "nothing" is no answer to them any more (DEC-MR-22).
    expect((await as('POST', `/resources/${id}/journey/gaps`, { answer: 'nothing' })).statusCode).toBe(400);
  }

  it('lets anyone create a Collection with one of their own groups, and only those (FR-CO-12, FR-CO-15)', async () => {
    const an = await user('An', [DIGIKOM]);
    const created = await an('POST', '/collections', { name: 'Leads', description: 'Leads of the agencies.', icon: 'coins', ownerUnit: DIGIKOM.id });
    expect(created.statusCode).toBe(201);
    expect(created.json()).toMatchObject({ name: 'Leads', ownerUnit: DIGIKOM, visibility: 'private', canManage: true });

    const notHers = await an('POST', '/collections', { name: 'Sales', description: 'Sales.', icon: 'storefront', ownerUnit: SALES.id });
    expect(notHers.statusCode).toBe(400);
    expect(notHers.json().error).toBe('not_your_group');

    const again = await an('POST', '/collections', { name: 'LEADS', description: 'Again.', icon: 'coins', ownerUnit: DIGIKOM.id });
    expect(again.statusCode).toBe(409);
    expect(again.json().error).toBe('name_taken');

    expect((await an('POST', '/collections', { name: 'Leads' })).statusCode).toBe(400);
    expect((await app.inject({ method: 'POST', url: '/collections', payload: {} })).statusCode).toBe(401);
  });


  it('tells what a Group owns: to identity how many Collections, to a User the ones they see (TR-UM-05)', async () => {
    const an = await user('An', [DIGIKOM]);
    const asIdentity = (token: string) => app.inject({ method: 'GET', url: `/internal/owner-units/${DIGIKOM.id}`, headers: { authorization: `Bearer ${token}` } });
    const owned = (await asIdentity('identity-token')).json();
    expect(owned.count).toBeGreaterThan(0);
    expect(owned.names).toContain('Leads');
    expect((await asIdentity('someone')).statusCode).toBe(401);
    // A private Collection shows only to its Owner Unit (FR-CO-17).
    expect((await an('GET', `/owner-units/${DIGIKOM.id}/collections`)).json().collections.map((collection: { name: string }) => collection.name)).toContain('Leads');
    const karel = await user('Karel', [SALES]);
    expect((await karel('GET', `/owner-units/${DIGIKOM.id}/collections`)).json().collections).toEqual([]);
  });
  it('hides a private Collection from everyone but its Owner Unit and the Data Team (FR-CO-17, DEC-CO-11)', async () => {
    const an = await user('An', [DIGIKOM]);
    const bert = await user('Bert', [SALES]);
    const dirk = await user('Dirk', [], 'admin');
    const id = (await an('POST', '/collections', { name: 'Agencies', description: 'The agencies.', icon: 'handshake', ownerUnit: DIGIKOM.id })).json().id;

    expect((await bert('GET', `/collections/${id}`)).statusCode).toBe(404);
    expect((await bert('GET', `/collections/${id}/log`)).statusCode).toBe(404);
    expect((await bert('PATCH', `/collections/${id}`, { name: 'Mine' })).statusCode).toBe(404);
    expect((await bert('GET', '/collections')).json().collections.map((collection: { name: string }) => collection.name)).not.toContain('Agencies');
    expect((await dirk('GET', `/collections/${id}`)).json()).toMatchObject({ name: 'Agencies', canManage: true });
    expect((await an('GET', '/collections/not-a-uuid')).statusCode).toBe(404);
  });

  it('lets the Owner Unit and the Data Team manage a public Collection, and no one else (FR-CO-13)', async () => {
    const an = await user('An', [DIGIKOM]);
    const bert = await user('Bert', [SALES]);
    const dirk = await user('Dirk', [], 'admin');
    const id = (
      await an('POST', '/collections', { name: 'Web visits', description: 'Visits.', icon: 'globe', ownerUnit: DIGIKOM.id, visibility: 'public' })
    ).json().id;

    expect((await bert('GET', `/collections/${id}`)).json()).toMatchObject({ name: 'Web visits', canManage: false });
    expect((await bert('PATCH', `/collections/${id}`, { description: 'Mine now.' })).statusCode).toBe(403);
    expect((await bert('DELETE', `/collections/${id}`)).statusCode).toBe(403);

    expect((await dirk('PATCH', `/collections/${id}`, { description: 'Every visit to the website.' })).json().description).toBe('Every visit to the website.');
    // The Data Team chooses any group of the domain (FR-CO-35), but no group the domain does not have.
    expect((await dirk('PATCH', `/collections/${id}`, { ownerUnit: 'g-gone' })).json().error).toBe('not_your_group');

    // An hands it to Sales once she is in it; then it is Bert's to manage, and no longer hers.
    const anInBoth = await user('An', [DIGIKOM, SALES]);
    expect((await anInBoth('PATCH', `/collections/${id}`, { ownerUnit: SALES.id, visibility: 'private' })).json()).toMatchObject({
      ownerUnit: SALES,
      visibility: 'private',
    });
    expect((await an('GET', `/collections/${id}`)).statusCode).toBe(404);
    expect((await bert('GET', `/collections/${id}`)).json().canManage).toBe(true);

    const log = (await bert('GET', `/collections/${id}/log`)).json().entries.map((entry: { text: string }) => entry.text);
    expect(log).toEqual([
      'Made private by An',
      'Owner Unit changed from DigiKom to Sales by An',
      'Description changed by Dirk',
      'Collection created by An',
    ]);

    expect((await bert('DELETE', `/collections/${id}`)).statusCode).toBe(204);
    expect((await bert('GET', `/collections/${id}`)).statusCode).toBe(404);
  });

  it('lets the Data Team hand a Collection to any group of the domain, also one it is not in (FR-CO-35)', async () => {
    const dirk = await user('Dirk', [], 'admin');
    const created = await dirk('POST', '/collections', { name: 'Sales leads', description: 'Leads of sales.', icon: 'storefront', ownerUnit: SALES.id });
    expect(created.json()).toMatchObject({ ownerUnit: SALES, createdBy: 'Dirk', canManage: true });
    const handed = await dirk('PATCH', `/collections/${created.json().id}`, { ownerUnit: DIGIKOM.id });
    expect(handed.json()).toMatchObject({ ownerUnit: DIGIKOM });
  });

  it('lets the Owner Unit and the Data Team keep folders, and shows them to everyone who sees the Collection (FR-CO-38 to FR-CO-40)', async () => {
    const an = await user('An', [DIGIKOM]);
    const bert = await user('Bert', [SALES]);
    const dirk = await user('Dirk', [], 'admin');
    const id = (await an('POST', '/collections', { name: 'Folders', description: 'Kept in folders.', icon: 'folder', ownerUnit: DIGIKOM.id, visibility: 'public' })).json().id;

    const made = await an('POST', `/collections/${id}/folders`, { name: ' By source ' });
    expect(made.statusCode).toBe(201);
    expect(made.json()).toMatchObject({ name: 'By source', parentId: null });
    const folder = made.json().id;
    const inner = (await dirk('POST', `/collections/${id}/folders`, { name: 'Paid', parentId: folder })).json();
    expect(inner).toMatchObject({ name: 'Paid', parentId: folder });

    expect((await bert('POST', `/collections/${id}/folders`, { name: 'Mine' })).statusCode).toBe(403);
    expect((await bert('PUT', `/collections/${id}/places/folder/${inner.id}`, { folderId: null })).statusCode).toBe(403);
    expect((await an('POST', `/collections/${id}/folders`, { name: '' })).statusCode).toBe(400);
    expect((await an('POST', `/collections/${id}/folders`, { name: 'x'.repeat(81) })).json().message).toBe('The name of a folder has 1 to 80 characters.');
    expect((await an('POST', `/collections/${id}/folders`, { name: 'Lost', parentId: '00000000-0000-4000-8000-000000000000' })).statusCode).toBe(404);
    expect((await an('PUT', `/collections/${id}/places/folder/${folder}`, { folderId: inner.id })).json().error).toBe('into_itself');
    expect((await an('PUT', `/collections/${id}/places/table/${folder}`, { folderId: null })).statusCode).toBe(400);

    expect((await bert('GET', `/collections/${id}`)).json().folders).toMatchObject([
      { id: folder, name: 'By source', parentId: null, createdBy: 'An' },
      { id: inner.id, name: 'Paid', parentId: folder, createdBy: 'Dirk' },
    ]);
    // Only an empty folder is deleted (FR-CO-39).
    const refused = await an('DELETE', `/collections/${id}/folders/${folder}`);
    expect(refused.statusCode).toBe(409);
    expect(refused.json()).toMatchObject({ error: 'not_empty', holds: 1 });
    expect((await an('PATCH', `/collections/${id}/folders/${inner.id}`, { name: 'Paid ads' })).json()).toMatchObject({ name: 'Paid ads' });
    // Its description alone, plain text of at most 500 characters (FR-CO-42).
    expect((await an('PATCH', `/collections/${id}/folders/${inner.id}`, { description: ' Leads from paid ads. ' })).json()).toMatchObject({ name: 'Paid ads', description: 'Leads from paid ads.' });
    expect((await an('PATCH', `/collections/${id}/folders/${inner.id}`, { description: 'x'.repeat(501) })).statusCode).toBe(400);
    expect((await an('PATCH', `/collections/${id}/folders/${inner.id}`, {})).statusCode).toBe(400);
    expect((await an('PATCH', `/collections/${id}/folders/${inner.id}`, { parentId: null })).statusCode).toBe(400);
    expect((await an('PUT', `/collections/${id}/places/folder/${inner.id}`, { folderId: null })).statusCode).toBe(204);
    expect((await an('DELETE', `/collections/${id}/folders/${folder}`)).statusCode).toBe(204);

    expect((await bert('GET', `/collections/${id}/log`)).json().entries.map((entry: { text: string }) => entry.text)).toEqual([
      'Folder By source deleted by An',
      'Folder Paid ads moved to Folders by An',
      'Description of folder Paid ads changed by An',
      'Folder Paid renamed to Paid ads by An',
      'Folder Paid made in By source by Dirk',
      'Folder By source made in Folders by An',
      'Collection created by An',
    ]);
  });

  it('keeps the intro of a Collection in Markdown (FR-CO-41)', async () => {
    const an = await user('An', [DIGIKOM]);
    const id = (await an('POST', '/collections', { name: 'Introduced', description: 'With an intro.', icon: 'book-open', ownerUnit: DIGIKOM.id })).json().id;
    expect((await an('GET', `/collections/${id}`)).json().intro).toBe('');
    const changed = await an('PATCH', `/collections/${id}`, { intro: '### Start here\n\n- **Weekly** figures\n' });
    expect(changed.json().intro).toBe('### Start here\n\n- **Weekly** figures');
    expect((await an('PATCH', `/collections/${id}`, { intro: 'x'.repeat(10_001) })).statusCode).toBe(400);
  });

  describe('Resources', () => {
    const update = (runId: string, names: string[]) => ({
      projectId: '9367',
      projectName: 'immoscoop_dataplatform_sql',
      runId,
      generatedAt: '2026-10-26T06:12:00Z',
      tables: names.map((name) => ({
        key: `immoscoop-dataplatform.dbt_marts.${name}`,
        nodeId: `model.immoscoop_dataplatform_sql.${name}`,
        name,
        resourceType: 'model',
        description: '',
        exposures: [`datahub_${name}`],
        label: null,
        checksum: `sum-${name}`,
        columns: [
          { name: `${name}_id`, position: 1, dataType: 'STRING', description: '' },
          { name: 'tags', position: 2, dataType: 'ARRAY<STRING>', description: '' },
        ],
      })),
    });
    const fromRegistry = (payload: object, token = 'registry-id-token') =>
      app.inject({ method: 'POST', url: '/internal/resources', headers: { authorization: `Bearer ${token}` }, payload });

    it('takes the exposed tables from registry only, without an Access Token (TR-SR-01)', async () => {
      expect((await fromRegistry(update('1', ['visits']), 'someone-else')).statusCode).toBe(401);
      // Refused before the body is read: a body that is not even JSON gets 401, not 400.
      const unread = await app.inject({ method: 'POST', url: '/internal/resources', headers: { authorization: 'Bearer forged', 'content-type': 'application/json' }, payload: '{not json' });
      expect(unread.statusCode).toBe(401);
      const an = await user('An', [DIGIKOM]);
      expect((await an('POST', '/internal/resources', update('1', ['visits']))).statusCode).toBe(401);
      expect((await fromRegistry({ projectId: 'prod', runId: '1', tables: [] })).statusCode).toBe(400);

      const answer = await fromRegistry(update('1', ['visits', 'leads']));
      expect(answer.statusCode).toBe(200);
      expect(answer.json()).toEqual({ applied: true, registered: 2, renamed: 0, withdrawn: 0, back: 0, changed: [] });
      expect(checkedByQuery).toEqual([]);
    });

    it('has query check what reads a Resource a new Current Version withdrew or brought back, and answers registry when query does not (FR-SR-52)', async () => {
      const withdrawn = (await fromRegistry(update('2', ['visits']))).json();
      expect(withdrawn).toMatchObject({ withdrawn: 1, changed: [expect.any(String)] });
      expect(checkedByQuery.splice(0)).toEqual([withdrawn.changed]);
      queryDown = true;
      try {
        const back = await fromRegistry(update('2', ['visits', 'leads']));
        expect(back.statusCode).toBe(200);
        expect(back.json()).toMatchObject({ back: 1, changed: withdrawn.changed });
        expect(checkedByQuery).toEqual([]);
      } finally {
        queryDown = false;
      }
    });

    it('lets only the Data Team see the Resources without Collection and add them to one (TR-SR-04)', async () => {
      const an = await user('An', [DIGIKOM]);
      const bert = await user('Bert', [SALES]);
      const dirk = await user('Dirk', [], 'admin');
      await fromRegistry(update('2', ['visits', 'leads', 'agencies']));
      const waiting = (await dirk('GET', '/resources?collection=none')).json().resources as { id: string; name: string }[];
      expect(waiting.map((resource) => resource.name)).toEqual(['agencies', 'leads', 'visits']);
      expect((await an('GET', '/resources?collection=none')).statusCode).toBe(403);
      expect((await dirk('GET', '/resources')).statusCode).toBe(400);

      const collection = (
        await an('POST', '/collections', { name: 'Visits', description: 'Visits.', icon: 'binoculars', ownerUnit: DIGIKOM.id, visibility: 'public' })
      ).json();
      const visits = waiting.find((resource) => resource.name === 'visits')!;
      const leads = waiting.find((resource) => resource.name === 'leads')!;
      expect((await an('PUT', `/resources/${visits.id}/collection`, { collectionId: collection.id })).statusCode).toBe(403);
      const added = await dirk('PUT', `/resources/${visits.id}/collection`, { collectionId: collection.id });
      expect(added.json()).toMatchObject({ name: 'visits', collectionId: collection.id });
      expect((await dirk('PUT', `/resources/${visits.id}/collection`, { collectionId: '00000000-0000-4000-8000-000000000000' })).statusCode).toBe(404);

      // Several at once from the page of the Collection (FR-CO-31): all or none.
      expect((await an('POST', `/collections/${collection.id}/resources`, { resources: [leads.id] })).statusCode).toBe(403);
      expect((await dirk('POST', `/collections/${collection.id}/resources`, { resources: [] })).statusCode).toBe(400);
      expect((await dirk('POST', `/collections/${collection.id}/resources`, { resources: [leads.id, 7] })).statusCode).toBe(400);
      const other = (await dirk('POST', '/collections', { name: 'Other', description: 'Other.', icon: 'globe', ownerUnit: SALES.id })).json();
      const elsewhere = await dirk('POST', `/collections/${other.id}/resources`, { resources: [leads.id, visits.id] });
      expect(elsewhere.statusCode).toBe(409);
      expect(elsewhere.json()).toMatchObject({ error: 'in_another_collection', resources: [visits.id] });
      const both = await dirk('POST', `/collections/${collection.id}/resources`, { resources: [leads.id, visits.id] });
      expect(both.json().resources.map((resource: { name: string; lastChange: { text: string } }) => [resource.name, resource.lastChange.text])).toEqual([
        ['leads', 'Added to the Collection Visits by Dirk'],
        ['visits', 'Added to the Collection Visits by Dirk'],
      ]);
      // In a folder, it leaves the folder with the Collection, and comes back at its top (FR-CO-38).
      const kept = (await an('POST', `/collections/${collection.id}/folders`, { name: 'Kept' })).json();
      expect((await an('PUT', `/collections/${collection.id}/places/resource/${leads.id}`, { folderId: kept.id })).statusCode).toBe(204);
      expect((await an('DELETE', `/collections/${collection.id}/folders/${kept.id}`)).statusCode).toBe(409);
      expect((await dirk('DELETE', `/resources/${leads.id}/collection`)).statusCode).toBe(204);
      expect((await an('DELETE', `/collections/${collection.id}/folders/${kept.id}`)).statusCode).toBe(204);
      // With what the Data Admin recorded at step 2: a field the Resource lacks is refused (FR-CO-33).
      const recorded = { partition: null, clusterBy: [], partitionFilter: 'none', grain: ['leads_id'], grainSentence: 'lead', modelType: 'other', origins: { grain: 'here' }, release: null, mappings: [] };
      const lacking = await dirk('POST', `/collections/${collection.id}/resources`, { resources: [{ id: leads.id, ...recorded, grain: ['nope'] }] });
      expect(lacking.statusCode).toBe(400);
      expect(lacking.json().message).toBe('leads: it has no field nope.');
      // Recorded, its model type has every field it asks for, or it is not added (FR-CO-44).
      const incomplete = await dirk('POST', `/collections/${collection.id}/resources`, { resources: [{ id: leads.id, ...recorded, modelType: 'dimension' }] });
      expect(incomplete.json()).toEqual({ error: 'invalid_request', message: 'leads: its model type dimension still asks for a field as describes.', resources: [leads.id] });
      const untyped = await dirk('POST', `/collections/${collection.id}/resources`, { resources: [{ id: leads.id, ...recorded, modelType: null }] });
      expect(untyped.json().message).toBe('leads: it has no model type yet.');
      expect((await dirk('POST', `/collections/${collection.id}/resources`, { resources: [{ id: leads.id, ...recorded }] })).statusCode).toBe(200);
      expect((await dirk('GET', `/resources/${leads.id}`)).json().resource.details).toMatchObject({ grain: ['leads_id'], grainSentence: 'lead', modelType: 'other', typeFields: [] });
      expect((await dirk('DELETE', `/resources/${leads.id}/collection`)).statusCode).toBe(204);
      expect((await an('GET', `/collections/${collection.id}`)).json().resources.map((resource: { displayName: string }) => resource.displayName)).toEqual(['visits']);

      // The Owner Unit sees it; someone else who sees the public Collection does not, until it is published.
      expect((await an('GET', `/collections/${collection.id}/resources`)).json().resources.map((resource: { name: string }) => resource.name)).toEqual(['visits']);
      expect((await bert('GET', `/collections/${collection.id}/resources`)).json().resources).toEqual([]);
      expect((await an('GET', `/resources/${visits.id}/log`)).json().entries.map((entry: { text: string }) => entry.text)).toEqual([
        'Added to the Collection Visits by Dirk',
        'Maturity assessed at Level 1',
        'Hidden for colleagues by Data Hub: visits_id',
        'Registered through exposure datahub_visits',
      ]);
      expect((await bert('GET', `/resources/${visits.id}/log`)).statusCode).toBe(404);

      // Only an empty Collection is dissolved (FR-CO-10).
      const refused = await an('DELETE', `/collections/${collection.id}`);
      expect(refused.statusCode).toBe(409);
      expect(refused.json().error).toBe('not_empty');
      expect((await dirk('DELETE', `/resources/${visits.id}/collection`)).statusCode).toBe(204);
      expect((await dirk('DELETE', `/resources/${visits.id}/collection`)).json().error).toBe('not_in_a_collection');
      expect((await an('DELETE', `/collections/${collection.id}`)).statusCode).toBe(204);
    });

    it('lets its Owner Unit take a Resource out of the Collection while it is not published, the Data Team always (DEC-PL-08, FR-CO-43)', async () => {
      const an = await user('An', [DIGIKOM]);
      const bert = await user('Bert', [SALES]);
      const lens = await user('Lea', [DIGIKOM], 'lensUser');
      const dirk = await user('Dirk', [], 'admin');
      await fromRegistry(update('3', ['visits', 'leads', 'agencies', 'offices']));
      const waiting = (await dirk('GET', '/resources?collection=none')).json().resources as { id: string; name: string }[];
      const offices = waiting.find((resource) => resource.name === 'offices')!;
      const collection = (await an('POST', '/collections', { name: 'Offices', description: 'Offices.', icon: 'globe', ownerUnit: DIGIKOM.id, visibility: 'public' })).json();
      const into = () => dirk('PUT', `/resources/${offices.id}/collection`, { collectionId: collection.id });
      expect((await into()).statusCode).toBe(200);

      // Not published: An of its Owner Unit takes it out, and the Resource says so beforehand; nobody else of theirs.
      expect((await an('GET', `/resources/${offices.id}`)).json().resource).toMatchObject({ canRemove: true, canAssign: false });
      expect((await bert('DELETE', `/resources/${offices.id}/collection`)).json()).toMatchObject({ error: 'forbidden', permission: 'resources.remove' });
      expect((await lens('DELETE', `/resources/${offices.id}/collection`)).statusCode).toBe(403);
      expect((await an('DELETE', `/resources/${offices.id}/collection`)).statusCode).toBe(204);

      // Published: colleagues may rely on it, so only the Data Team takes it out now.
      expect((await into()).statusCode).toBe(200);
      await database.db.updateTable('resources').set({ publishedAt: new Date(), publishedBy: 'u-An' }).where('id', '=', offices.id).execute();
      expect((await an('GET', `/resources/${offices.id}`)).json().resource.canRemove).toBe(false);
      const refused = await an('DELETE', `/resources/${offices.id}/collection`);
      expect(refused.statusCode).toBe(403);
      expect(refused.json().message).toMatch(/^It is published: colleagues may rely on it, so only the Data Team takes it out/);
      expect((await dirk('GET', `/resources/${offices.id}`)).json().resource.canRemove).toBe(true);
      expect((await dirk('DELETE', `/resources/${offices.id}/collection`)).statusCode).toBe(204);
    });

    it('tells the Owner Unit that a Resource arrived, never who added it, also when they are in it (MSG-RES-08)', async () => {
      const an = await user('An', [DIGIKOM]);
      const max = await user('Max', [DIGIKOM], 'admin');
      await fromRegistry(update('3', ['arrivals']));
      const arrival = ((await max('GET', '/resources?collection=none')).json().resources as { id: string; name: string }[]).find((resource) => resource.name === 'arrivals')!;
      const collection = (await an('POST', '/collections', { name: 'Arrivals', description: 'What arrived.', icon: 'binoculars', ownerUnit: DIGIKOM.id, visibility: 'public' })).json();
      expect((await max('PUT', `/resources/${arrival.id}/collection`, { collectionId: collection.id })).statusCode).toBe(200);
      const arrived = async (who: typeof an) =>
        (await who('GET', '/messages?view=forYou')).json().messages.filter((message: { type: string }) => message.type === 'MSG-RES-08');
      expect(await arrived(an)).toHaveLength(1);
      expect(await arrived(max)).toEqual([]);
      const unread = (await max('GET', '/messages?view=unread')).json().messages.filter((message: { type: string }) => message.type === 'MSG-RES-08');
      expect(unread).toEqual([]);
    });

    it('shows a Resource with its fields to whoever sees it, and the columns left out of it (FR-SR-06, DEC-SR-33)', async () => {
      const an = await user('An', [DIGIKOM]);
      const dirk = await user('Dirk', [], 'admin');
      await fromRegistry(update('4', ['searches']));
      const waiting = (await dirk('GET', '/resources?collection=none')).json().resources as { id: string; name: string; level: number }[];
      const searches = waiting.find((resource) => resource.name === 'searches')!;
      expect(searches.level).toBe(1);
      const shown = await dirk('GET', `/resources/${searches.id}`);
      expect(shown.statusCode).toBe(200);
      expect(shown.json().resource).toMatchObject({
        name: 'searches',
        level: 1,
        collectionId: null,
        fields: [{ name: 'searches_id', position: 1, dataType: 'STRING', description: '' }],
        leftOut: [{ name: 'tags', dataType: 'ARRAY<STRING>', reason: 'array' }],
      });
      // Without a Collection, only the Data Team sees it (FR-SR-31).
      expect((await an('GET', `/resources/${searches.id}`)).statusCode).toBe(404);
      expect((await dirk('GET', '/resources/not-an-id')).statusCode).toBe(404);
    });

    it('fills the types its fields lack from BigQuery as a Resource is read, and keeps a type it knows (DEC-AR-13, TR-AR-16)', async () => {
      const dirk = await user('Dirk', [], 'admin');
      const untyped = update('5', ['inleads']);
      untyped.tables[0]!.columns = [
        { name: 'leadId', position: 1, dataType: null as unknown as string, description: 'Id of the intake lead.' },
        { name: 'createDate', position: 2, dataType: null as unknown as string, description: '' },
        { name: 'status', position: 3, dataType: 'STRING', description: '' },
      ];
      await fromRegistry(untyped);
      const id = ((await dirk('GET', '/resources?collection=none')).json().resources as { id: string; name: string }[]).find((one) => one.name === 'inleads')!.id;
      schemaTypes = { 'immoscoop-dataplatform.dbt_marts.inleads': [{ name: 'leadid', dataType: 'STRING' }, { name: 'createDate', dataType: 'DATE' }, { name: 'status', dataType: 'INT64' }] };
      schemasAsked = [];
      const shown = await dirk('GET', `/resources/${id}`);
      expect(shown.json().resource.fields).toEqual([
        expect.objectContaining({ name: 'leadId', dataType: 'STRING' }),
        expect.objectContaining({ name: 'createDate', dataType: 'DATE' }),
        // A type it knows stays, also when BigQuery says another.
        expect.objectContaining({ name: 'status', dataType: 'STRING' }),
      ]);
      expect(schemasAsked).toEqual(['immoscoop-dataplatform.dbt_marts.inleads']);
      // Kept: the next read asks BigQuery nothing.
      await dirk('GET', `/resources/${id}`);
      expect(schemasAsked).toHaveLength(1);

      // Without registry, it is shown as it is, and asked again soon, never at every read.
      const other = update('6', ['outleads']);
      other.tables[0]!.columns = [{ name: 'leadId', position: 1, dataType: null as unknown as string, description: '' }];
      await fromRegistry(other);
      const outleads = ((await dirk('GET', '/resources?collection=none')).json().resources as { id: string; name: string }[]).find((one) => one.name === 'outleads')!.id;
      registryDown = true;
      schemasAsked = [];
      const down = await dirk('GET', `/resources/${outleads}`);
      expect(down.statusCode).toBe(200);
      expect(down.json().resource.fields).toEqual([expect.objectContaining({ name: 'leadId', dataType: null })]);
      await dirk('GET', `/resources/${outleads}`);
      expect(schemasAsked).toHaveLength(1);
      registryDown = false;

      // A slow registry, such as one that has to start first: the read shows the Resource as it is, and the types are
      // kept once they come, for the next read, without asking BigQuery again.
      // A dbt project of its own, so that its run withdraws nothing of the others.
      const slow = { ...update('1', ['slowleads']), projectId: '8888', projectName: 'slow' };
      slow.tables[0]!.columns = [{ name: 'leadId', position: 1, dataType: null as unknown as string, description: '' }];
      await fromRegistry(slow);
      const slowleads = ((await dirk('GET', '/resources?collection=none')).json().resources as { id: string; name: string }[]).find((one) => one.name === 'slowleads')!.id;
      schemaTypes = { 'immoscoop-dataplatform.dbt_marts.slowleads': [{ name: 'leadId', dataType: 'STRING' }] };
      let settle!: () => void;
      schemasSlow = new Promise((resolve) => {
        settle = resolve;
      });
      schemasAsked = [];
      expect((await dirk('GET', `/resources/${slowleads}`)).json().resource.fields).toEqual([expect.objectContaining({ name: 'leadId', dataType: null })]);
      // A read while the first is still on its way asks nothing more.
      expect((await dirk('GET', `/resources/${slowleads}`)).json().resource.fields).toEqual([expect.objectContaining({ name: 'leadId', dataType: null })]);
      settle();
      schemasSlow = undefined;
      await vi.waitFor(async () => {
        expect((await dirk('GET', `/resources/${slowleads}`)).json().resource.fields).toEqual([expect.objectContaining({ name: 'leadId', dataType: 'STRING' })]);
      });
      expect(schemasAsked).toEqual(['immoscoop-dataplatform.dbt_marts.slowleads']);
    });

    it('lists the Resources to complete for the Data Team, and shows everyone who sees one what its model type misses (FR-CO-45, FR-RC-29, MSG-RES-09)', async () => {
      const an = await user('An', [DIGIKOM]);
      const dirk = await user('Dirk', [], 'admin');
      // A dbt project of its own, so that its runs withdraw nothing of the others.
      const typed = (runId: string, dated: string) =>
        fromRegistry({
          projectId: '7777',
          projectName: 'typed',
          runId,
          generatedAt: '2026-11-16T06:00:00Z',
          tables: ['sends', 'drops'].map((name) => ({
            key: `immoscoop-dataplatform.typed.${name}`,
            nodeId: `model.typed.${name}`,
            name,
            resourceType: 'model',
            description: `About ${name}.`,
            exposures: [`datahub_${name}`],
            label: null,
            checksum: null,
            columns: [
              { name: `${name}_id`, position: 1, dataType: 'STRING', description: 'The ID.' },
              { name: dated, position: 2, dataType: 'TIMESTAMP', description: '' },
            ],
          })),
        });
      expect((await typed('1', 'sent_at')).statusCode).toBe(200);
      const waiting = (await dirk('GET', '/resources?collection=none')).json().resources as { id: string; name: string }[];
      const [sends, drops] = ['sends', 'drops'].map((name) => waiting.find((resource) => resource.name === name)!.id);
      const collection = (await an('POST', '/collections', { name: 'Sends', description: 'Sends.', icon: 'coins', ownerUnit: DIGIKOM.id })).json();
      const event = { partition: null, clusterBy: [], partitionFilter: 'none', grain: [], grainSentence: '', modelType: 'event', typeFields: [{ field: 'sent_at', role: 'happenedAt', origin: 'here' }], origins: {}, release: null, mappings: [] };
      expect((await dirk('POST', `/collections/${collection.id}/resources`, { resources: [{ id: sends, ...event }, drops] })).statusCode).toBe(200);

      // Only for who adds Resources to Collections; the path is no Resource ID.
      expect((await an('GET', '/resources/to-complete')).json()).toEqual({
        error: 'forbidden',
        message: 'Only a Data Admin sees the Resources to complete.',
        permission: 'resources.assign',
      });
      const listed = async () => ((await dirk('GET', '/resources/to-complete')).json().resources as { id: string }[]).filter((resource) => [sends, drops].includes(resource.id));
      expect(await listed()).toEqual([{ id: drops, displayName: 'drops', collection: { id: collection.id, name: 'Sends' }, level: 2, missing: [{ kind: 'modelType' }], gone: [] }]);
      expect((await an('GET', `/resources/${sends}`)).json().resource).toMatchObject({
        details: { modelType: 'event', typeFields: [{ field: 'sent_at', role: 'happenedAt', origin: 'here' }] },
        typeState: { missing: [], gone: [] },
      });

      // sent_at is renamed in dbt: everyone who sees it sees which role is gone, and the Data Team is told, once.
      expect((await typed('2', 'sent_on')).statusCode).toBe(200);
      expect((await an('GET', `/resources/${sends}`)).json().resource.typeState).toEqual({ missing: [{ kind: 'role', role: 'happenedAt' }], gone: [{ field: 'sent_at', role: 'happenedAt' }] });
      expect((await listed()).map((resource) => resource.id)).toEqual([drops, sends]);
      const told = async (who: typeof an) =>
        (await who('GET', '/messages?view=forYou')).json().messages.filter((message: { type: string; subject: { id: string } }) => message.type === 'MSG-RES-09' && message.subject.id === sends);
      expect(await told(dirk)).toEqual([expect.objectContaining({ params: { run: '2026-11-16', modelType: 'event', level: '2', count: '1', gone: '[{"field":"sent_at","role":"happenedAt"}]' } })]);
      expect(await told(an)).toEqual([]);
      expect((await typed('3', 'sent_on')).statusCode).toBe(200);
      expect(await told(dirk)).toHaveLength(1);

      // Another field takes the role, with Edit relations: the warning goes.
      const fixed = await dirk('PUT', `/resources/${sends}/details`, { ...event, typeFields: [{ field: 'sent_on', role: 'happenedAt', origin: 'here' }] });
      expect(fixed.json().resource.typeState).toEqual({ missing: [], gone: [] });
      expect((await listed()).map((resource) => resource.id)).toEqual([drops]);
    });

    it('lets the Owner Unit and the Data Team keep the Resource Card, and shows what it relates to (FR-RC-15, FR-RC-09, FR-SR-54)', async () => {
      const an = await user('An', [DIGIKOM]);
      const bert = await user('Bert', [SALES]);
      const dirk = await user('Dirk', [], 'admin');
      const described = (name: string, description: string) => ({
        ...update('6', [name]).tables[0]!,
        description,
        columns: [
          { name: `${name}_id`, position: 1, dataType: 'STRING', description: description && 'The ID.' },
          { name: 'listing_id', position: 2, dataType: 'STRING', description: '' },
          { name: 'week', position: 3, dataType: 'DATE', description: '' },
        ],
      });
      await fromRegistry({ ...update('6', []), tables: [described('cards', 'Cards per week.'), described('decks', 'Decks.'), described('drafts', '')] });
      const waiting = (await dirk('GET', '/resources?collection=none')).json().resources as { id: string; name: string }[];
      const [cards, decks, drafts] = ['cards', 'decks', 'drafts'].map((name) => waiting.find((resource) => resource.name === name)!.id);
      // Without a Collection it has no Owner yet: the rest follows once it has one.
      expect((await dirk('PATCH', `/resources/${cards}`, { intendedUse: 'Trends.' })).json().error).toBe('no_collection');

      const collection = (await an('POST', '/collections', { name: 'Cards', description: 'Cards.', icon: 'cards', ownerUnit: DIGIKOM.id })).json();
      const mapped = (field: string) => ({
        partition: null,
        clusterBy: [],
        partitionFilter: 'none',
        grain: [],
        grainSentence: '',
        modelType: 'event',
        typeFields: [{ field: 'week', role: 'happenedAt', origin: 'here' }],
        origins: {},
        release: '0.0.70',
        mappings: [{ field, kind: 'relation', relationType: 'basedOn', identity: 'listing.listingId', subject: null, origin: 'name', inDomainModel: true }],
      });
      const added = await dirk('POST', `/collections/${collection.id}/resources`, {
        resources: [{ id: cards, ...mapped('listing_id') }, { id: decks, ...mapped('listing_id') }, drafts],
      });
      expect(added.statusCode).toBe(200);

      // Its Owner Unit edits in place; every change goes into the Log, by name (FR-SR-28).
      expect((await an('PATCH', `/resources/${cards}`, { keyFields: ['nope'] })).json().message).toBe('cards has no field nope.');
      const edited = await an('PATCH', `/resources/${cards}`, {
        businessDescription: 'The cards we send each week.',
        intendedUse: 'Trends.',
        pitfalls: 'Weeks overlap.',
        reliableSince: { from: 'day', day: '2025-01-01', why: 'The cards of 2024 were loaded once, incomplete.' },
        keyFields: ['cards_id'],
      });
      expect(edited.statusCode).toBe(200);
      expect(edited.json().resource.card).toEqual({
        businessDescription: 'The cards we send each week.',
        intendedUse: 'Trends.',
        pitfalls: 'Weeks overlap.',
        notes: [],
        reliableSince: { from: 'day', day: '2025-01-01', why: 'The cards of 2024 were loaded once, incomplete.', setBy: 'An', setAt: expect.any(String) },
        dateField: null,
        keyFields: ['cards_id'],
      });
      // Only what changed goes into the Log.
      expect((await dirk('PATCH', `/resources/${cards}`, { intendedUse: 'Trends.', pitfalls: 'Weeks overlap.' })).statusCode).toBe(200);
      expect((await an('GET', `/resources/${cards}/log`)).json().entries.slice(0, 6).map((entry: { text: string }) => entry.text)).toEqual([
        // A Key Field is shown to colleagues again (FR-RC-58).
        'Visible to colleagues again, by An: cards_id',
        'Key fields updated by An',
        'Reliable since updated by An',
        'Pitfalls updated by An',
        'Intended use updated by An',
        'Business Description updated by An',
      ]);

      // The Date Field is one of its date fields; From its first row needs no day nor why (FR-RC-31, FR-RC-32).
      expect((await an('PATCH', `/resources/${cards}`, { dateField: 'listing_id' })).json().message).toMatch(/listing_id holds no date/);
      expect((await an('PATCH', `/resources/${cards}`, { dateField: 'nope' })).json().message).toBe('cards has no field nope.');
      const first = await an('PATCH', `/resources/${cards}`, { reliableSince: { from: 'firstRow' } });
      expect(first.json().resource.card.reliableSince).toEqual({ from: 'firstRow', day: null, why: '', setBy: 'An', setAt: expect.any(String) });
      expect((await an('PATCH', `/resources/${cards}`, { reliableSince: null })).json().resource.card.reliableSince).toBeNull();
      // Set again for the publication below.
      expect((await an('PATCH', `/resources/${cards}`, { reliableSince: { from: 'day', day: '2025-01-01', why: 'The cards of 2024 were loaded once, incomplete.' } })).statusCode).toBe(200);

      expect((await bert('PATCH', `/resources/${cards}`, { intendedUse: 'Mine.' })).statusCode).toBe(404);
      // A Business Description from 2 · Described on (DEC-MR-10); the rest of the card before that.
      expect((await an('PATCH', `/resources/${drafts}`, { businessDescription: 'Drafts.' })).json().error).toBe('not_described');
      expect((await an('PATCH', `/resources/${drafts}`, { intendedUse: 'Not yet.' })).statusCode).toBe(200);

      // The Business Descriptions of the fields, next to those from dbt (FR-RC-16).
      const fields = await an('PUT', `/resources/${cards}/fields`, { fields: [{ name: 'cards_id', businessDescription: 'One card.' }] });
      // Each with whether colleagues see it: what the card stands on is locked, and so visible (DEC-RC-47, TR-SR-52).
      expect(fields.json().resource.fields).toEqual([
        { name: 'cards_id', position: 1, dataType: 'STRING', description: 'The ID.', businessDescription: 'One card.', hidden: null, locked: [{ reason: 'keyField' }] },
        { name: 'listing_id', position: 2, dataType: 'STRING', description: '', businessDescription: '', hidden: null, locked: [{ reason: 'mapped', identity: 'listing.listingId' }] },
        { name: 'week', position: 3, dataType: 'DATE', description: '', businessDescription: '', hidden: null, locked: [{ reason: 'dateField' }, { reason: 'role', role: 'happenedAt' }] },
      ]);
      expect((await an('PUT', `/resources/${cards}/fields`, { fields: [{ name: 'cards_id', businessDescription: '' }] })).json().resource.fields[0].businessDescription).toBe('');
      expect((await an('PUT', `/resources/${drafts}/fields`, { fields: [{ name: 'drafts_id', businessDescription: 'A draft.' }] })).json().error).toBe('not_described');
      expect((await an('GET', `/resources/${cards}/log`)).json().entries.slice(0, 2).map((entry: { text: string }) => entry.text)).toEqual([
        'Business Description of the field cards_id updated by An',
        'Business Description of the field cards_id updated by An',
      ]);

      // Edit relations, for a Data Admin only (DEC-UX-107).
      expect((await an('PUT', `/resources/${cards}/details`, mapped('listing_id'))).statusCode).toBe(403);
      expect((await dirk('PUT', `/resources/${cards}/details`, { ...mapped('listing_id'), grain: ['nope'] })).json().message).toBe('cards: it has no field nope.');
      const related = await dirk('PUT', `/resources/${cards}/details`, { ...mapped('listing_id'), grain: ['cards_id'], grainSentence: 'one card' });
      expect(related.json().resource.details).toMatchObject({ grain: ['cards_id'], grainSentence: 'one card' });

      // What it relates to: the Resources that carry the same identity, as far as the User sees them.
      expect((await an('GET', `/resources/${cards}/related`)).json().related).toEqual([
        {
          field: 'listing_id',
          kind: 'relation',
          relationType: 'basedOn',
          identity: 'listing.listingId',
          inDomainModel: true,
          cardinality: null,
          resources: [{ id: decks, displayName: 'decks', level: 2, field: 'listing_id', kind: 'relation', modelType: 'event', grain: [] }],
        },
      ]);

      // The lineage around it, with the Resources on it that the User sees (DEC-AR-06).
      const lineage = (await an('GET', `/resources/${cards}/lineage`)).json();
      expect(lineage.nodeId).toBe('model.immoscoop_dataplatform_sql.cards');
      expect(lineage.upstream.nodes.map((node: { name: string; layer: string }) => `${node.name} · ${node.layer}`)).toEqual(['cards · marts', 'decks · marts', 'stg_cards · staging']);
      expect(lineage.downstream.nodes.map((node: { name: string }) => node.name)).toEqual(['cards', 'card_share']);
      expect(lineage.resources.map((resource: { displayName: string }) => resource.displayName).sort()).toEqual(['cards', 'decks']);
      expect((await bert('GET', `/resources/${cards}/lineage`)).statusCode).toBe(404);
      expect((await an('GET', `/resources/${drafts}/lineage`)).json()).toMatchObject({ upstream: null, downstream: null });
      registryDown = true;
      expect((await an('GET', `/resources/${cards}/lineage`)).statusCode).toBe(503);
      registryDown = false;
    });

    it('publishes a Resource as its first Confirmation, warns of what changes after, and deprecates it (FR-SR-49, FR-MR-12, FR-SR-50)', async () => {
      const an = await user('An', [DIGIKOM]);
      const bert = await user('Bert', [SALES]);
      const dirk = await user('Dirk', [], 'admin');
      // The Collection of the previous test, public, with cards, decks and drafts in it.
      const run = (runId: string, cards: { description?: string; columns?: { name: string; dataType: string; description: string }[] } = {}) =>
        fromRegistry({
          ...update(runId, []),
          tables: ['cards', 'decks', 'drafts'].map((name) => ({
            ...update(runId, [name]).tables[0]!,
            description: name === 'cards' ? (cards.description ?? 'Cards per week.') : name === 'decks' ? 'Decks.' : '',
            columns:
              name === 'cards' && cards.columns
                ? cards.columns.map((column, index) => ({ ...column, position: index + 1 }))
                : [
                    { name: `${name}_id`, position: 1, dataType: 'STRING', description: name === 'drafts' ? '' : 'The ID.' },
                    { name: 'listing_id', position: 2, dataType: 'STRING', description: '' },
                  ],
          })),
        });
      expect((await run('7')).statusCode).toBe(200);
      const collection = (await an('GET', '/collections')).json().collections.find((one: { name: string }) => one.name === 'Cards');
      await an('PATCH', `/collections/${collection.id}`, { visibility: 'public' });
      const ids = Object.fromEntries(collection.resources.map((resource: { id: string; displayName: string }) => [resource.displayName, resource.id]));
      const [cards, decks, drafts] = [ids.cards, ids.decks, ids.drafts];

      // Not published, someone else who sees the Collection does not see it (FR-SR-31).
      expect((await bert('GET', `/resources/${cards}`)).statusCode).toBe(404);
      // Only the Owner publishes, from Described (FR-SR-16, FR-SR-17).
      expect((await dirk('POST', `/resources/${cards}/publication`)).statusCode).toBe(403);
      expect((await an('POST', `/resources/${drafts}/publication`)).json().error).toBe('not_described');
      // Not before every step required to publish is done, in Data Hub as in Claude (DEC-MR-15, DEC-MR-16).
      const early = await an('POST', `/resources/${cards}/publication`);
      expect(early.statusCode).toBe(409);
      expect(early.json().error).toBe('not_ready');
      // The card of the earlier test holds the rest; its Key Fields have no Business Description yet.
      expect(early.json().open).toEqual(['fields']);
      const journey = (await an('GET', `/resources/${cards}/journey`)).json().journey;
      expect(journey).toMatchObject({ ready: false, next: 'data' });
      expect((await an('GET', `/resources/${cards}`)).json().resource.journey.open).toEqual(journey.open);
      // "Nothing to add" where none is an answer, with who and when; not where it is no answer (DEC-MR-16).
      expect((await an('POST', `/resources/${cards}/journey/intendedUse`, { answer: 'nothing' })).statusCode).toBe(400);
      expect((await an('POST', `/resources/${cards}/journey/pitfalls`, { answer: 'maybe' })).statusCode).toBe(400);
      expect((await bert('POST', `/resources/${cards}/journey/pitfalls`, { answer: 'nothing' })).statusCode).toBe(404);
      const nothing = await an('POST', `/resources/${cards}/journey/pitfalls`, { answer: 'nothing' });
      expect(nothing.statusCode).toBe(200);
      expect(nothing.json().journey.steps.find((step: { id: string }) => step.id === 'pitfalls')).toMatchObject({ status: 'done', records: [{ answer: 'nothing', by: 'An' }] });
      expect((await an('GET', `/resources/${cards}/log`)).json().entries[0].text).toBe('Pitfalls: nothing to add, according to An');
      await makeReady(an, cards, 'cards_id');
      const published = await an('POST', `/resources/${cards}/publication`, { declaration: 'For Digikom, I have read this card and confirm it.' });
      expect(published.statusCode).toBe(200);
      expect(published.json().resource).toMatchObject({ level: 3, published: true, publication: { publishedBy: 'An', confirmedBy: 'An' } });
      expect(published.json().resource.journey).toMatchObject({ ready: false, next: 'after' });
      // The declaration is kept with the Confirmation (DEC-MR-17).
      expect((await database.db.selectFrom('resourceConfirmations').select('declaration').where('resourceId', '=', cards).execute())).toEqual([{ declaration: 'For Digikom, I have read this card and confirm it.' }]);
      expect((await an('POST', `/resources/${cards}/publication`)).json().error).toBe('already_published');
      expect((await an('GET', `/resources/${cards}/log`)).json().entries.slice(0, 2).map((entry: { text: string }) => entry.text)).toEqual([
        'Confirmed by An',
        'Published by An',
      ]);

      // Published, everyone who sees its Collection sees it, and does not change it.
      expect((await bert('GET', `/resources/${cards}`)).statusCode).toBe(200);
      expect((await bert('GET', `/collections/${collection.id}`)).json().resources.map((resource: { displayName: string; published: boolean }) => [resource.displayName, resource.published])).toEqual([
        ['cards', true],
      ]);
      expect((await bert('GET', `/collections/${collection.id}/resources`)).json().resources.map((resource: { name: string }) => resource.name)).toEqual(['cards']);
      expect((await bert('PATCH', `/resources/${cards}`, { intendedUse: 'Mine.' })).statusCode).toBe(403);

      // A field added, removed and retyped, and a description changed, after the Confirmation (FR-MR-12, FR-RC-17). A
      // field new to it arrives hidden, unless it holds a role, as week does (DEC-RC-48, FR-RC-57).
      await run('8', {
        description: 'Cards sent per week.',
        columns: [
          { name: 'cards_id', dataType: 'INT64', description: 'The number of the card.' },
          { name: 'week', dataType: 'DATE', description: '' },
          { name: 'channel', dataType: 'STRING', description: '' },
        ],
      });
      expect((await an('GET', `/resources/${cards}`)).json().resource.fields.map((field: { name: string; hidden: unknown }) => [field.name, field.hidden !== null])).toEqual([
        ['cards_id', false],
        ['week', false],
        ['channel', true],
      ]);
      const changed = (await bert('GET', `/resources/${cards}`)).json().resource;
      expect(changed.level).toBe(3);
      expect(changed.changes.map((change: { field: string; change: string }) => `${change.field} ${change.change}`)).toEqual(['week added', 'listing_id removed', 'cards_id retyped']);
      expect(changed.descriptionChanges.map((change: { field: string | null; before: string }) => [change.field, change.before])).toEqual([
        [null, 'Cards per week.'],
        ['cards_id', 'The ID.'],
      ]);
      expect((await an('GET', `/resources/${cards}/log`)).json().entries.slice(0, 6).map((entry: { text: string }) => entry.text)).toEqual([
        'Description changed in cards',
        'Type of cards_id changed from STRING to INT64',
        'Structural change: field listing_id removed',
        'Structural change: field channel added',
        'Structural change: field week added',
        'Hidden for colleagues by Data Hub: channel',
      ]);
      // A colleague reads none of what names it.
      expect((await bert('GET', `/resources/${cards}/log`)).json().entries.slice(0, 4).map((entry: { text: string }) => entry.text)).toEqual([
        'Description changed in cards',
        'Type of cards_id changed from STRING to INT64',
        'Structural change: field listing_id removed',
        'Structural change: field week added',
      ]);
      const told = await database.db.selectFrom('messages').select(['type', 'params']).where('subjectId', '=', cards).where('type', 'in', ['MSG-RES-02', 'MSG-RES-03']).orderBy('type').execute();
      expect(told.map((message) => [message.type, message.params.count])).toEqual([
        ['MSG-RES-02', '2'],
        ['MSG-RES-03', '4'],
      ]);
      expect(JSON.parse(told[1]!.params.changes!)).toContainEqual({ field: 'cards_id', change: 'retyped', old: 'STRING', new: 'INT64' });
      expect(JSON.parse(told[1]!.params.changes!)).toContainEqual({ field: 'channel', change: 'addedHidden', new: 'STRING' });

      // Seen by the Owner Unit or the Data Team, the warning goes; the changes stay in the Log.
      expect((await bert('POST', `/resources/${cards}/changes/seen`)).statusCode).toBe(403);
      expect((await an('POST', `/resources/${cards}/changes/seen`)).json().resource.changes).toEqual([]);
      expect((await an('GET', `/resources/${cards}/log`)).json().entries[0].text).toBe('Changes since the last Confirmation marked seen by An');

      // Without a description in dbt it drops to Available and its Owner is told; it stays published,
      // and the Confirmation holds when the description is back (DEC-MR-08, FR-SR-19).
      await run('9', { description: '', columns: [{ name: 'cards_id', dataType: 'INT64', description: 'The number of the card.' }] });
      expect((await an('GET', `/resources/${cards}`)).json().resource).toMatchObject({ level: 1, published: true });
      const dropped = await database.db.selectFrom('messages').select('params').where('subjectId', '=', cards).where('type', '=', 'MSG-RES-05').executeTakeFirstOrThrow();
      expect(dropped.params).toEqual({ from: '3', to: '1', cause: 'description', published: 'yes' });
      await run('10', { columns: [{ name: 'cards_id', dataType: 'INT64', description: 'The number of the card.' }] });
      expect((await an('GET', `/resources/${cards}`)).json().resource.level).toBe(3);

      // Deprecated, with why and what to use instead, and taken away again (FR-SR-50).
      expect((await an('PUT', `/resources/${drafts}/deprecation`, { reason: 'Old.' })).json().error).toBe('not_published');
      expect((await an('PUT', `/resources/${cards}/deprecation`, { reason: ' ' })).statusCode).toBe(400);
      expect((await bert('PUT', `/resources/${cards}/deprecation`, { reason: 'Mine.' })).statusCode).toBe(403);
      const deprecated = await dirk('PUT', `/resources/${cards}/deprecation`, { reason: 'Use the decks.', insteadOf: decks });
      expect(deprecated.json().resource).toMatchObject({ deprecated: true, deprecation: { by: 'Dirk', reason: 'Use the decks.', insteadOf: { id: decks, displayName: 'decks' } } });
      expect((await bert('GET', `/collections/${collection.id}`)).json().resources[0].deprecated).toBe(true);
      expect((await an('DELETE', `/resources/${cards}/deprecation`)).json().resource.deprecation).toBeNull();
      expect((await an('DELETE', `/resources/${cards}/deprecation`)).json().error).toBe('not_deprecated');
      expect((await an('GET', `/resources/${cards}/log`)).json().entries.slice(0, 2).map((entry: { text: string }) => entry.text)).toEqual([
        'Deprecation taken away by An',
        'Marked deprecated by Dirk',
      ]);
    });

    it('hears from eda alone whether a Resource is explored: 3 · Confirmed becomes 4 · Explored, and back when its EDA goes (TR-ED-05, FR-ED-12)', async () => {
      const dirk = await user('Dirk', [], 'admin');
      const fromEda = (id: string, payload: unknown, token = 'eda-token') =>
        app.inject({ method: 'POST', url: `/internal/resources/${id}/eda`, headers: { authorization: `Bearer ${token}` }, payload: payload as object });
      await fromRegistry({ ...update('1', ['explored_visits']), projectId: '8181', tables: [{ ...update('1', ['explored_visits']).tables[0]!, description: 'Visits.' }] });
      const { id } = (await dirk('GET', '/resources?collection=none')).json().resources.find((resource: { name: string }) => resource.name === 'explored_visits');
      // As its Publication leaves it: Confirmed.
      await database.db.updateTable('resources').set({ level: 3, publishedAt: new Date(), publishedBy: 'An' }).where('id', '=', id).execute();

      // Only eda, with its Google ID token: not a User, not another service. Refused before the body is read.
      expect((await fromEda(id, { explored: true }, 'registry-id-token')).statusCode).toBe(401);
      expect((await dirk('POST', `/internal/resources/${id}/eda`, { explored: true })).statusCode).toBe(401);
      expect((await fromEda(id, { explored: 'yes' })).statusCode).toBe(400);
      expect((await fromEda(id, [])).statusCode).toBe(400);
      expect((await fromEda('00000000-0000-4000-8000-000000000000', { explored: true })).statusCode).toBe(404);

      const explored = await fromEda(id, { explored: true });
      expect(explored.statusCode).toBe(200);
      expect(explored.json()).toEqual({ explored: true, level: 4 });
      expect((await dirk('GET', `/resources/${id}`)).json().resource).toMatchObject({ level: 4, explored: true });
      expect((await dirk('GET', `/resources/${id}/log`)).json().entries[0]).toMatchObject({ logId: 'RES-002', text: 'Maturity assessed at Level 4', params: { level: '4', reason: 'eda' } });
      // Said again, as after an EDA-Rerun, it lowers nothing (FR-MR-22).
      expect((await fromEda(id, { explored: true })).json()).toEqual({ explored: true, level: 4 });

      // Its EDA gone: back to 3 · Confirmed (FR-MR-07).
      expect((await fromEda(id, { explored: false })).json()).toEqual({ explored: false, level: 3 });
      expect((await dirk('GET', `/resources/${id}`)).json().resource).toMatchObject({ level: 3, explored: false });
      expect((await dirk('GET', `/resources/${id}/log`)).json().entries[0]).toMatchObject({ logId: 'MAT-021', params: { level: '3', reason: 'eda' } });
    });

    it('keeps the pitfalls as one text in Markdown, and the Owner Journey reads it (FR-RC-23, DEC-RC-43, DEC-MR-16)', async () => {
      const an = await user('An', [DIGIKOM]);
      const bert = await user('Bert', [SALES]);
      const dirk = await user('Dirk', [], 'admin');
      const tables = update('1', ['lead_weeks']);
      const columns = [
        { name: 'week_start', position: 1, dataType: 'DATE', description: '' },
        { name: 'lead_source', position: 2, dataType: 'STRING', description: '' },
        { name: 'lead_count', position: 3, dataType: 'INT64', description: '' },
      ];
      await fromRegistry({ ...tables, projectId: '8383', tables: [{ ...tables.tables[0]!, description: 'Leads per week.', columns }] });
      const { id } = (await dirk('GET', '/resources?collection=none')).json().resources.find((resource: { name: string }) => resource.name === 'lead_weeks');
      const collection = (await an('POST', '/collections', { name: 'Lead weeks', description: 'Leads per week.', icon: 'cards', ownerUnit: DIGIKOM.id })).json();
      expect((await dirk('POST', `/collections/${collection.id}/resources`, { resources: [id] })).statusCode).toBe(200);
      const step = async (name: string) => (await an('GET', `/resources/${id}/journey`)).json().journey.steps.find((one: { id: string }) => one.id === name);
      expect((await step('pitfalls')).missing).toEqual(['pitfalls']);
      expect((await step('gaps')).missing).toEqual(['notes']);

      const text = '- **A week runs Monday to Sunday.** Not as the calendar month.\n- **The current week is not complete yet.**';
      const edited = await an('PATCH', `/resources/${id}`, { pitfalls: `  ${text}  ` });
      expect(edited.statusCode).toBe(200);
      expect(edited.json().resource.card.pitfalls).toBe(text);
      expect((await step('pitfalls')).missing).toEqual([]);
      expect((await an('GET', `/resources/${id}/log`)).json().entries[0].text).toBe('Pitfalls updated by An');
      expect((await an('PATCH', `/resources/${id}`, { pitfalls: 'x'.repeat(4001) })).statusCode).toBe(400);
      expect((await bert('PATCH', `/resources/${id}`, { pitfalls: 'Mine.' })).statusCode).toBe(404);
      // The routes of the items of before are gone.
      expect((await an('POST', `/resources/${id}/pitfalls`, { text: 'An item.' })).statusCode).toBe(404);
      expect((await an('POST', `/resources/${id}/gaps`, { text: 'A gap.' })).statusCode).toBe(404);
    });

    it('keeps the Notes of a Resource one at a time: whoever sees it reads them, its Owner Unit and the Data Team write them (FR-RC-40 to FR-RC-46, DEC-RC-41)', async () => {
      const an = await user('An', [DIGIKOM]);
      const bert = await user('Bert', [SALES]);
      const dirk = await user('Dirk', [], 'admin');
      // Who sees every Resource but may describe none of them.
      const cas = await user('Cas', [SALES], 'lensUser', { 'catalogue.see': { on: true, values: { see: 'all' } } });
      // The Resource of the test before, in its Collection.
      const { id } = await database.db.selectFrom('resources').select('id').where('name', '=', 'lead_weeks').executeTakeFirstOrThrow();
      const notes = `/resources/${id}/notes`;

      // A Gap, written by hand: open, its code the prefix of its type and a number counted across Data Hub.
      const partner = [{ field: 'lead_source', operator: 'eq', values: ['partner'] }];
      const gap = await an('POST', notes, { type: 'gap', title: ' No partner leads before March. ', conditions: [{ field: 'week_start', operator: 'lt', values: ['2025-03-01'] }, ...partner], about: ['lead_count'] });
      expect(gap.statusCode).toBe(201);
      expect(gap.json().note).toEqual({
        code: expect.stringMatching(/^GAP-\d+$/),
        number: expect.any(Number),
        resourceId: id,
        type: 'gap',
        status: 'open',
        title: 'No partner leads before March.',
        body: '',
        conditions: [{ field: 'week_start', operator: 'lt', values: ['2025-03-01'] }, ...partner],
        about: ['lead_count'],
        origin: { kind: 'web' },
        signal: null,
        addedBy: 'An',
        addedAt: expect.any(String),
        changedBy: null,
        changedAt: null,
        removed: null,
        inForce: true,
      });
      const gapCode = gap.json().note.code as string;
      expect((await an('GET', `/resources/${id}/journey`)).json().journey.steps.find((one: { id: string }) => one.id === 'gaps').missing).toEqual([]);

      // An Issue from the EDA, linked to the Signal it answers; an Observation through Claude.
      const signal = await database.db
        .insertInto('messages')
        .values({ type: 'MSG-CNV-03', subjectKind: 'resource', subjectId: id, writerId: 'u-Cas', params: { text: 'Partner leads count twice?' }, state: 'open', parentId: null, lastWriterId: 'u-Cas' })
        .returning('id')
        .executeTakeFirstOrThrow();
      const run = { id: '17', at: '2026-12-05T09:00:00.000Z' };
      const issue = await dirk('POST', notes, {
        type: 'issue',
        title: 'Partner leads count twice.',
        body: 'Each lead to **two agencies** counts twice.',
        conditions: partner,
        origin: { kind: 'eda', probe: 'distributionOfCategories', field: 'lead_source', run },
        signal: signal.id,
      });
      expect(issue.statusCode).toBe(201);
      expect(issue.json().note).toMatchObject({ type: 'issue', status: 'open', origin: { kind: 'eda', probe: 'distributionOfCategories', field: 'lead_source', run }, signal: signal.id });
      const issueCode = issue.json().note.code as string;
      expect(Number(issueCode.slice(4))).toBeGreaterThan(Number(gapCode.slice(4)));
      const observation = (await an('POST', notes, { type: 'observation', title: 'Most leads come on Monday.', about: ['week_start'], origin: 'claude' })).json().note;
      expect(observation).toMatchObject({ code: expect.stringMatching(/^OBS-/), status: null, origin: { kind: 'claude' } });

      // What does not fit the Resource: a condition its type does not take, a field it does not have, a Signal elsewhere.
      expect((await an('POST', notes, { type: 'gap', title: 'X.', conditions: [{ field: 'lead_count', operator: 'contains', values: ['1'] }] })).json().message).toMatch(/condition on lead_count/);
      expect((await an('POST', notes, { type: 'gap', title: 'X.', conditions: [{ field: 'nope', operator: 'isNull', values: [] }] })).json().message).toMatch(/condition on nope is no field/);
      expect((await an('POST', notes, { type: 'gap', title: 'X.', about: ['nope'] })).json().message).toBe('nope is no field of this Resource.');
      expect((await an('POST', notes, { type: 'gap', title: 'X.', origin: { kind: 'eda', probe: 'grainHolds', field: 'nope' } })).json().message).toBe('nope is no field of this Resource.');
      expect((await an('POST', notes, { type: 'gap', title: 'X.', signal: '00000000-0000-4000-8000-000000000000' })).json().message).toMatch(/Signal on the same Resource/);

      // Who may not write Notes: who does not see the Resource is told it does not exist; who sees it may not.
      expect((await bert('POST', notes, { type: 'gap', title: 'Mine.' })).statusCode).toBe(404);
      expect((await bert('GET', notes)).statusCode).toBe(404);
      expect((await bert('GET', `/notes/${gapCode}`)).statusCode).toBe(404);
      const refused = await cas('POST', notes, { type: 'gap', title: 'Mine.' });
      expect(refused.statusCode).toBe(403);
      expect(refused.json()).toMatchObject({ permission: 'resources.describe', attribute: 'gaps', message: 'You may not change the Notes of this Resource.' });
      expect((await cas('GET', `/notes/${gapCode}`)).json()).toMatchObject({ note: { code: gapCode }, canWrite: false });

      // The table with its filters: in force first, Issues before Gaps before Observations; counts per kind.
      const listed = (await cas('GET', notes)).json();
      expect(listed.notes.map((note: { code: string }) => note.code)).toEqual([issueCode, gapCode, observation.code]);
      expect(listed.counts).toEqual({ issue: 1, gap: 1, observation: 1 });
      expect((await cas('GET', `${notes}?types=gap,observation&field=lead_source`)).json()).toEqual({ notes: [expect.objectContaining({ code: gapCode })], counts: { issue: 1, gap: 1, observation: 0 } });
      expect((await cas('GET', `${notes}?from=probe:distributionOfCategories`)).json().notes.map((note: { code: string }) => note.code)).toEqual([issueCode]);
      expect((await cas('GET', `${notes}?q=monday`)).json().notes.map((note: { code: string }) => note.code)).toEqual([observation.code]);
      expect((await cas('GET', `${notes}?show=sometimes`)).statusCode).toBe(400);

      // Opened by its code with any prefix, as it is now, with the condition of a query of its rows.
      const opened = (await cas('GET', `/notes/obs-${gapCode.slice(4)}`)).json();
      expect(opened).toMatchObject({ note: { code: gapCode, title: 'No partner leads before March.' }, resource: { id, displayName: 'lead_weeks' }, canWrite: false });
      expect(opened.note.query).toEqual({
        sql: 'week_start < @p1\n  and lead_source = @p2',
        parameters: [
          { name: 'p1', parameterType: { type: 'DATE' }, parameterValue: { value: '2025-03-01' } },
          { name: 'p2', parameterType: { type: 'STRING' }, parameterValue: { value: 'partner' } },
        ],
        left: [],
      });
      expect((await an('GET', `/notes/${gapCode}`)).json().canWrite).toBe(true);
      expect((await an('GET', '/notes/GAP-999999999')).statusCode).toBe(404);
      expect((await an('GET', '/notes/nothing')).statusCode).toBe(404);

      // Changed: its title, body and scope; never its kind. Who wrote it stays; who changed it last is kept.
      const changed = await dirk('PATCH', `${notes}/${gapCode}`, { title: 'No partner leads before March 2025.', body: 'Loaded from **April** on.' });
      expect(changed.json().note).toMatchObject({ title: 'No partner leads before March 2025.', body: 'Loaded from **April** on.', addedBy: 'An', changedBy: 'Dirk' });
      expect((await dirk('PATCH', `${notes}/${gapCode}`, { type: 'issue' })).json().message).toMatch(/keeps the kind/);
      expect((await dirk('PATCH', `${notes}/${issueCode}`, { title: 'X.' })).statusCode).toBe(200);
      expect((await dirk('PATCH', `/resources/${id}/notes/OBS-999999999`, { title: 'X.' })).statusCode).toBe(404);
      // A condition on a field that left the Resource stays, so that the rest can still change (OP-UX-164); a new one may not.
      await database.db.deleteFrom('resourceFields').where('resourceId', '=', id).where('name', '=', 'lead_source').execute();
      expect((await dirk('PATCH', `${notes}/${gapCode}`, { title: 'No partner leads before March.' })).statusCode).toBe(200);
      expect((await an('GET', `/notes/${gapCode}`)).json().note.query.left).toEqual(partner);
      expect((await dirk('PATCH', `${notes}/${observation.code}`, { conditions: partner })).json().message).toMatch(/condition on lead_source is no field/);
      await database.db.insertInto('resourceFields').values({ resourceId: id, name: 'lead_source', position: 2, dataType: 'STRING', description: '' }).execute();

      // The steps of its status: an Issue fixed or won't fix, a Gap closed, each opened again; an Observation none.
      const status = (code: string, step: string, as = an) => as('POST', `${notes}/${code}/status`, { step });
      expect((await status(issueCode, 'wontFix')).json().note).toMatchObject({ status: 'wontfix', inForce: true });
      expect((await status(issueCode, 'fix')).json()).toMatchObject({ error: 'step' });
      expect((await status(issueCode, 'reopen')).json().note.status).toBe('open');
      expect((await status(issueCode, 'fix')).json().note).toMatchObject({ status: 'fixed', inForce: false });
      expect((await status(gapCode, 'fix')).statusCode).toBe(409);
      expect((await status(gapCode, 'close')).json().note).toMatchObject({ status: 'closed', inForce: false });
      expect((await status(observation.code, 'close')).json().message).toMatch(/An Observation has no status/);
      expect((await status(gapCode, 'later')).statusCode).toBe(400);
      expect((await status(gapCode, 'reopen', cas)).statusCode).toBe(403);
      // Fixed and closed, they are history: the card holds the Notes in force.
      expect((await an('GET', `/resources/${id}`)).json().resource.card.notes.map((note: { code: string }) => note.code)).toEqual([observation.code]);
      expect((await an('GET', `${notes}?show=history`)).json().notes.map((note: { code: string }) => note.code)).toEqual([issueCode, gapCode]);

      // Removed: kept in the history as it was, its code taken for good; it changes no more.
      const removed = await an('DELETE', `${notes}/${observation.code}`);
      expect(removed.json().note).toMatchObject({ removed: { by: 'An', at: expect.any(String) }, inForce: false, changedBy: null });
      expect((await an('DELETE', `${notes}/${observation.code}`)).json()).toMatchObject({ error: 'removed' });
      expect((await an('PATCH', `${notes}/${observation.code}`, { title: 'Again.' })).statusCode).toBe(409);
      expect((await an('GET', `${notes}?show=all`)).json().counts).toEqual({ issue: 1, gap: 1, observation: 1 });
      expect((await an('GET', `/resources/${id}`)).json().resource.card.notes).toEqual([]);
      await expect(database.db.deleteFrom('notes').where('resourceId', '=', id).execute()).rejects.toThrow(/never deleted/);
      await expect(database.db.updateTable('notes').set({ type: 'issue' }).where('resourceId', '=', id).execute()).rejects.toThrow(/stay as it was written/);

      // Each in the Log of the Resource, and on the Note as its history.
      expect((await an('GET', `/resources/${id}/log`)).json().entries.slice(0, 3).map((entry: { text: string }) => entry.text)).toEqual([
        `${observation.code} removed by An: Most leads come on Monday.`,
        `${gapCode} closed by An: No partner leads before March.`,
        `${issueCode} marked fixed by An: X.`,
      ]);
      expect((await an('GET', `/notes/${issueCode}`)).json().note.history.map((entry: { text: string }) => entry.text)).toEqual([
        `${issueCode} marked fixed by An: X.`,
        `${issueCode} opened again by An: X.`,
        `${issueCode} marked won't fix by An: X.`,
        `${issueCode} changed by Dirk: X.`,
        `${issueCode} added by Dirk from the EDA: Partner leads count twice.`,
      ]);
      const added = await database.db.selectFrom('resourceLog').select(['logId', 'params', 'actorId']).where('resourceId', '=', id).where('logId', '=', 'NTE-001').orderBy('id').execute();
      expect(added.map((entry) => [entry.params.origin, entry.actorId])).toEqual([
        ['web', 'u-An'],
        ['eda', 'u-Dirk'],
        ['claude', 'u-An'],
      ]);
      // Removed, they still count as written for the Owner Journey, unless every one was removed.
      expect((await an('GET', `/resources/${id}/journey`)).json().journey.steps.find((one: { id: string }) => one.id === 'gaps').missing).toEqual([]);
    });

    it('finds the Collections and Resources the User sees by the words of a question (FR-CO-37, DEC-UX-127)', async () => {
      const ruth = await user('Ruth', [SALES]);
      const an = await user('An', [DIGIKOM]);
      const dirk = await user('Dirk', [], 'admin');
      const tables = update('20', ['broker_reviews']);
      tables.tables[0]!.description = 'How agencies rate their brokers, per review.';
      await fromRegistry(tables);
      const review = ((await dirk('GET', '/resources?collection=none')).json().resources as { id: string; name: string }[]).find((resource) => resource.name === 'broker_reviews')!;
      const collection = (await ruth('POST', '/collections', { name: 'Broker ratings', description: 'What agencies say about their brokers.', icon: 'handshake', ownerUnit: SALES.id })).json();
      expect((await dirk('POST', `/collections/${collection.id}/resources`, { resources: [review.id] })).statusCode).toBe(200);

      const found = (await ruth('GET', `/search?question=${encodeURIComponent('How do agencies rate their brokers?')}`)).json();
      expect(found.collections).toMatchObject([{ id: collection.id, resources: 1, shared: 3 }]);
      expect(found.collections[0].description).toEqual([
        { text: 'What ', shared: false },
        { text: 'agencies', shared: true },
        { text: ' say about their ', shared: false },
        { text: 'brokers', shared: true },
        { text: '.', shared: false },
      ]);
      expect(found.resources).toMatchObject([{ id: review.id, collectionId: collection.id, collectionName: 'Broker ratings', shared: 3 }]);
      // An does not see Ruth's private Collection; a question of common words finds nothing.
      expect((await an('GET', '/search?question=brokers')).json()).toEqual({ collections: [], resources: [] });
      expect((await ruth('GET', '/search?question=the')).json()).toEqual({ collections: [], resources: [] });
      // While typing, the last word counts as the start of a word, unstemmed: "bro" finds the brokers (DEC-UX-267).
      const typing = (await ruth('GET', '/search?question=bro')).json();
      expect(typing.collections).toMatchObject([{ id: collection.id, shared: 1 }]);
      expect(typing.collections[0].name).toEqual([{ text: 'Broker', shared: true }, { text: ' ratings', shared: false }]);
      expect(typing.resources).toMatchObject([{ id: review.id, shared: 1 }]);
      // Also where the stem of what is typed is longer than the stem of the word: "agenci" finds "agencies".
      expect((await ruth('GET', '/search?question=agenci')).json().collections).toMatchObject([{ id: collection.id }]);
      expect((await ruth('GET', '/search?question=xyz')).json()).toEqual({ collections: [], resources: [] });

      // A Dutch question finds the English texts by the English term of a Dutch word of the business, and its common
      // Dutch words count for nothing: "per" no longer finds every text that says it (FR-CO-46, DEC-CO-28).
      const dutch = (await ruth('GET', `/search?question=${encodeURIComponent('hoeveel makelaars per')}`)).json();
      expect(dutch.collections).toMatchObject([{ id: collection.id, shared: 1 }]);
      expect(dutch.resources).toMatchObject([{ id: review.id, shared: 1 }]);
      expect((await ruth('GET', `/search?question=${encodeURIComponent('hoeveel per')}`)).json()).toEqual({ collections: [], resources: [] });
    });

    it('lets the Owner Unit hide fields from colleagues, and gives every other User the Resource without them (FR-RC-55, FR-RC-56, FR-RC-58, EC-RC-03, TR-SR-52)', async () => {
      const an = await user('An', [DIGIKOM]);
      const bert = await user('Bert', [SALES]);
      const dirk = await user('Dirk', [], 'admin');
      // A dbt project of its own, so that the runs of the other tests stay as they are.
      const payload = { ...update('1', ['offers']), projectId: '8282', projectName: 'offers' };
      payload.tables[0]!.columns = [
        { name: 'offers_id', position: 1, dataType: 'STRING', description: 'The ID.' },
        { name: 'price', position: 2, dataType: 'NUMERIC', description: 'The asking price.' },
        { name: 'seller_phone', position: 3, dataType: 'STRING', description: 'Phone of the seller.' },
      ];
      expect((await fromRegistry(payload)).statusCode).toBe(200);
      const offers = ((await dirk('GET', '/resources?collection=none')).json().resources as { id: string; name: string }[]).find((resource) => resource.name === 'offers')!.id;
      const collection = (await an('POST', '/collections', { name: 'Offers', description: 'Offers.', icon: 'coins', ownerUnit: DIGIKOM.id, visibility: 'public' })).json();
      expect((await dirk('PUT', `/resources/${offers}/collection`, { collectionId: collection.id })).statusCode).toBe(200);
      const hidden = (fields: { name: string; hidden: { by: string | null } | null }[]) => fields.map((field) => [field.name, field.hidden && (field.hidden.by ?? 'Data Hub')]);

      // New to Data Hub, each field arrives hidden, by Data Hub: nothing locks one yet (DEC-RC-48).
      const fresh = (await an('GET', `/resources/${offers}`)).json().resource;
      expect(hidden(fresh.fields)).toEqual([['offers_id', 'Data Hub'], ['price', 'Data Hub'], ['seller_phone', 'Data Hub']]);
      expect(fresh).toMatchObject({ visibleFields: 0, hasHiddenFields: true, canHideFields: true });
      // Chosen as Key Field, a Hidden Field is shown, with why (FR-RC-58).
      expect((await an('PATCH', `/resources/${offers}`, { keyFields: ['offers_id'] })).statusCode).toBe(200);
      const shown = await an('PUT', `/resources/${offers}/hidden-fields`, { show: ['price'] });
      expect(shown.statusCode).toBe(200);
      expect(hidden(shown.json().resource.fields)).toEqual([['offers_id', null], ['price', null], ['seller_phone', 'Data Hub']]);
      expect(shown.json().resource.fields[0].locked).toEqual([{ reason: 'keyField' }]);

      // What cannot change: a name that is no field, nothing at all, a locked field; and only for who describes it.
      expect((await an('PUT', `/resources/${offers}/hidden-fields`, { hide: ['nope'] })).json()).toMatchObject({ error: 'invalid_request', message: 'This Resource has no field nope.' });
      expect((await an('PUT', `/resources/${offers}/hidden-fields`, {})).statusCode).toBe(400);
      const locked = await an('PUT', `/resources/${offers}/hidden-fields`, { hide: ['offers_id', 'price'] });
      expect(locked.statusCode).toBe(409);
      expect(locked.json()).toMatchObject({ error: 'locked', fields: [{ field: 'offers_id', locked: [{ reason: 'keyField' }] }] });
      expect(hidden((await an('GET', `/resources/${offers}`)).json().resource.fields)).toEqual([['offers_id', null], ['price', null], ['seller_phone', 'Data Hub']]);

      // Published: a colleague sees only the visible fields, and nothing that names a Hidden Field.
      await database.db.updateTable('resources').set({ publishedAt: new Date(), publishedBy: 'u-An' }).where('id', '=', offers).execute();
      const note = await an('POST', `/resources/${offers}/notes`, { type: 'gap', title: 'No phone before 2025.', about: ['seller_phone'] });
      expect(note.statusCode).toBe(201);
      const code = note.json().note.code as string;
      const priced = await an('POST', `/resources/${offers}/notes`, { type: 'gap', title: 'No price on rentals.', about: ['price'] });
      expect(priced.statusCode).toBe(201);
      const theirs = (await bert('GET', `/resources/${offers}`)).json().resource;
      expect(theirs.fields.map((field: { name: string; hidden: unknown; locked: unknown[] }) => [field.name, field.hidden, field.locked])).toEqual([
        ['offers_id', null, []],
        ['price', null, []],
      ]);
      expect(theirs).toMatchObject({ visibleFields: 2, hasHiddenFields: true, canHideFields: false });
      expect(theirs.card.notes.map((one: { title: string }) => one.title)).toEqual(['No price on rentals.']);
      expect((await bert('GET', `/resources/${offers}/notes`)).json().notes.map((one: { title: string }) => one.title)).toEqual(['No price on rentals.']);
      expect((await bert('GET', `/notes/${code}`)).statusCode).toBe(404);
      // The Owner Unit sees the Note marked (EC-RC-03).
      expect((await an('GET', `/notes/${code}`)).json().note.hiddenField).toBe(true);
      expect((await an('GET', `/resources/${offers}/notes`)).json().notes.map((one: { title: string; hiddenField?: boolean }) => [one.title, one.hiddenField ?? false])).toEqual(
        expect.arrayContaining([
          ['No phone before 2025.', true],
          ['No price on rentals.', false],
        ]),
      );
      expect((await bert('PUT', `/resources/${offers}/hidden-fields`, { hide: ['price'] })).statusCode).toBe(403);
      // Its Log, and the page of its Collection, leave out what names a Hidden Field.
      const texts = async (who: typeof an) => (await who('GET', `/resources/${offers}/log`)).json().entries.map((entry: { text: string }) => entry.text) as string[];
      expect((await texts(an)).slice(0, 2)).toEqual([`${priced.json().note.code} added by An: No price on rentals.`, `${code} added by An: No phone before 2025.`]);
      const colleague = await texts(bert);
      expect(colleague.filter((text) => text.includes('seller_phone') || text.includes(code))).toEqual([]);
      expect(colleague).toContain('Visible to colleagues again, by An: price');

      // A Key Field is hidden only when it stops being one, in one go (FR-RC-58).
      const dropped = await an('PUT', `/resources/${offers}/hidden-fields`, { hide: ['offers_id'], dropKeyFields: true });
      expect(dropped.statusCode).toBe(200);
      expect(dropped.json().resource.card.keyFields).toEqual([]);
      expect(hidden(dropped.json().resource.fields)).toEqual([['offers_id', 'An'], ['price', null], ['seller_phone', 'Data Hub']]);
      expect((await texts(an)).slice(0, 2)).toEqual(['Hidden for colleagues by An: offers_id', 'Key fields updated by An']);
      expect((await bert('GET', `/resources/${offers}`)).json().resource.fields.map((field: { name: string }) => field.name)).toEqual(['price']);
      const listed = (await bert('GET', `/collections/${collection.id}/resources`)).json().resources;
      expect(listed[0].lastChange.text).toBe('Key fields updated by An');

      // query asks for them as itself, to read a Lens and a check through the visible fields (TR-SR-53).
      const internal = (token: string, id = offers) => app.inject({ method: 'GET', url: `/internal/resources/${id}/hidden-fields`, headers: { authorization: `Bearer ${token}` } });
      expect((await internal('forged')).statusCode).toBe(401);
      expect((await internal('query-token', '00000000-0000-4000-8000-000000000000')).statusCode).toBe(404);
      const forQuery = (await internal('query-token')).json();
      expect(forQuery).toMatchObject({ fields: ['offers_id', 'price', 'seller_phone'], leftOut: [], partition: null });
      expect(forQuery.key).toMatch(/offers$/);
      expect(forQuery.hidden.map((field: { field: string; by: string | null; at: string }) => [field.field, field.by, typeof field.at])).toEqual([
        ['offers_id', 'An', 'string'],
        ['seller_phone', null, 'string'],
      ]);

      // What query writes the Source CTE of the Resource from, for who runs (FR-SR-79, DEC-SR-56, TR-SR-56). Before
      // Clearance, what a colleague sees today: the Owner Unit every field, a colleague none of its Hidden Fields.
      const source = async (who: typeof an) => (await who('GET', `/resources/${offers}/source`)).json().source;
      const ours = await source(an);
      expect(ours).toMatchObject({ resource: offers, collectionId: collection.id, started: false, classifications: [], pseudo: [] });
      expect(ours.fullName).toMatch(/offers$/);
      expect(ours.fields).toEqual([
        { name: 'offers_id', type: 'STRING' },
        { name: 'price', type: 'NUMERIC' },
        { name: 'seller_phone', type: 'STRING' },
      ]);
      const forms = (sight: { fields: { field: string; rules: { form: string; rows: unknown[] }[] }[] }) => sight.fields.map((field) => [field.field, field.rules.map((rule) => `${rule.form} ${rule.rows.length}`)]);
      expect(forms(ours.sight)).toEqual([
        ['offers_id', ['view 0']],
        ['price', ['view 0']],
        ['seller_phone', ['view 0']],
      ]);
      const colleagues = await source(bert);
      expect(colleagues.fields).toEqual([{ name: 'price', type: 'NUMERIC' }]);
      expect(JSON.stringify(colleagues)).not.toMatch(/offers_id|seller_phone/);
      // Which of them are hidden, for who sees them: a Lens reads none of them, whoever runs it (DEC-RC-50).
      expect(ours.hidden).toEqual(['offers_id', 'seller_phone']);
      expect(colleagues.hidden).toEqual([]);
      expect((await an('GET', '/resources/00000000-0000-4000-8000-000000000000/source')).statusCode).toBe(404);

      // What each member of a Group gets, for Runnable by, asked only by query (FR-SR-84, TR-SR-65): Kim is in its
      // Owner Unit and sees every field, who did not sign in yet sees it as a colleague; a Resource unknown to all, null.
      const runners = (token: string, payload: object) =>
        app.inject({ method: 'POST', url: '/internal/sources/runners', headers: { authorization: `Bearer ${token}` }, payload });
      const nothing = '00000000-0000-4000-8000-000000000000';
      expect((await runners('forged', { group: SALES.id, resources: [offers] })).statusCode).toBe(401);
      expect((await runners('query-token', { group: SALES.id })).statusCode).toBe(400);
      expect((await runners('query-token', { group: SALES.id, resources: [offers, offers, offers, offers, offers, offers, offers, offers, offers, offers, offers] })).statusCode).toBe(400);
      expect((await runners('query-token', { group: SALES.id, resources: [] })).json().members.map((member: { name: string; sources: unknown[] }) => [member.name, member.sources])).toEqual([
        ['Kim', []],
        ['person.one@example.com', []],
      ]);
      expect((await runners('query-token', { group: 'g-none', resources: [offers] })).statusCode).toBe(404);
      const before = (await runners('query-token', { group: SALES.id, resources: [offers, nothing] })).json();
      expect(before.group).toEqual({ id: SALES.id, name: 'Sales' });
      expect(before.members.map((member: { id: string | null; name: string; sources: ({ started: boolean; sight: { fields: { field: string }[] } } | null)[] }) => [
        member.id,
        member.name,
        member.sources.map((one) => one && [one.started, one.sight.fields.map((field) => field.field)]),
      ])).toEqual([
        ['u-Kim', 'Kim', [[false, ['offers_id', 'price', 'seller_phone']], null]],
        [null, 'person.one@example.com', [[false, ['price']], null]],
      ]);

      // Once Clearance started for its Collection, the Sight comes from its Clearances (TR-PL-11): the Owner Unit holds
      // `.owner`, a colleague nothing yet, and the names of what they are not offered never leave catalogue.
      expect((await an('GET', `/collections/${collection.id}/clearance`)).statusCode).toBe(200);
      await database.db.updateTable('collections').set({ clearanceStartedAt: new Date() }).where('id', '=', collection.id).execute();
      const started = await source(an);
      expect(started).toMatchObject({ started: true, hidden: [] });
      expect(started.fields.map((field: { name: string }) => field.name)).toEqual(['offers_id', 'price', 'seller_phone']);
      // Whether each Classification is personal data comes along, for the form word of its fields in a query (FR-SR-80).
      expect(started.classifications.map((one: { name: string; mask: string; hash: string; personal: boolean }) => [one.name, one.mask, one.hash, one.personal])).toEqual([
        ['common', 'everything', 'own', false],
        ['personal-data', 'everything', 'own', true],
      ]);
      const none = await source(bert);
      expect(none).toMatchObject({ started: true, fields: [], sight: { fields: [] } });
      // Once started, from the Clearances of each member now: Kim holds `.owner`, the other nothing yet.
      const after = (await runners('query-token', { group: SALES.id, resources: [offers] })).json();
      expect(after.members.map((member: { sources: { started: boolean; sight: { fields: { field: string }[] } }[] }) => member.sources.map((one) => [one.started, one.sight.fields.length]))).toEqual([
        [[true, 3]],
        [[true, 0]],
      ]);
    });

    it('gives a colleague, once Clearance started, only the fields their Clearances give them, each in its form (FR-PL-33, TR-PL-22)', async () => {
      const an = await user('An', [DIGIKOM]);
      const bert = await user('Bert', [SALES]);
      const dirk = await user('Dirk', [], 'admin');
      // A dbt project of its own, with placeholder fields only.
      const payload = { ...update('1', ['funnel']), projectId: '8383', projectName: 'funnel' };
      payload.tables[0]!.columns = [
        { name: 'lead_id', position: 1, dataType: 'STRING', description: 'The ID.' },
        { name: 'region', position: 2, dataType: 'STRING', description: 'The region.' },
        { name: 'customer_email', position: 3, dataType: 'STRING', description: 'Email of the customer.' },
        { name: 'customer_phone', position: 4, dataType: 'STRING', description: 'Phone of the customer.' },
        { name: 'kbc_batch_id', position: 5, dataType: 'STRING', description: 'The export batch.' },
      ];
      expect((await fromRegistry(payload)).statusCode).toBe(200);
      const funnel = ((await dirk('GET', '/resources?collection=none')).json().resources as { id: string; name: string }[]).find((resource) => resource.name === 'funnel')!.id;
      const collection = (await an('POST', '/collections', { name: 'Funnel leads', description: 'Leads.', icon: 'coins', ownerUnit: DIGIKOM.id, visibility: 'public' })).json();
      expect((await dirk('PUT', `/resources/${funnel}/collection`, { collectionId: collection.id })).statusCode).toBe(200);
      const all = ['lead_id', 'region', 'customer_email', 'customer_phone', 'kbc_batch_id'];
      expect((await an('PUT', `/resources/${funnel}/hidden-fields`, { show: all })).statusCode).toBe(200);
      expect((await an('PATCH', `/resources/${funnel}`, { keyFields: ['lead_id', 'customer_phone'] })).statusCode).toBe(200);
      await database.db.updateTable('resources').set({ publishedAt: new Date(), publishedBy: 'u-An' }).where('id', '=', funnel).execute();
      expect((await an('POST', `/resources/${funnel}/notes`, { type: 'gap', title: 'No phone before 2025.', about: ['customer_phone'] })).statusCode).toBe(201);
      expect((await an('POST', `/resources/${funnel}/notes`, { type: 'gap', title: 'No region for partners.', about: ['region'] })).statusCode).toBe(201);
      const read = async (who: typeof an) => (await who('GET', `/resources/${funnel}`)).json().resource;
      const names = (resource: { fields: { name: string }[] }) => resource.fields.map((field) => field.name);

      // Before Clearance started for its Collection, nothing changes for anyone.
      const before = await read(bert);
      expect(names(before)).toEqual(all);
      expect(before.cleared).toBeUndefined();
      expect(before.fields.some((field: { gets?: unknown }) => 'gets' in field)).toBe(false);

      // Labelled and cleared: Sales gets what is common as is and the email masked; the phone is not for them, the
      // batch Not Offered.
      const labels = [
        { field: 'lead_id', classification: 'common' },
        { field: 'region', classification: 'common' },
        { field: 'customer_email', classification: 'personal-data' },
        { field: 'customer_phone', classification: 'personal-data' },
        { field: 'kbc_batch_id', classification: null },
      ];
      expect((await an('PUT', `/resources/${funnel}/classifications`, { labels })).statusCode).toBe(200);
      expect((await an('PATCH', `/collections/${collection.id}/classifications/personal-data`, { mask: 'firstLetterAndDomain' })).statusCode).toBe(200);
      const lines = [
        { kind: 'grant', resources: { every: true }, fields: { every: true, except: [{ personal: true }] }, form: 'view' },
        { kind: 'grant', resources: { resource: funnel }, fields: { only: [{ field: 'customer_email' }] }, form: 'masked' },
      ];
      expect((await an('POST', `/collections/${collection.id}/clearances`, { name: 'sales', description: 'Sales.', holders: [{ group: SALES.id }], lines })).statusCode).toBe(201);
      await database.db.updateTable('collections').set({ clearanceStartedAt: new Date() }).where('id', '=', collection.id).execute();

      const theirs = await read(bert);
      expect(theirs.cleared).toBe(true);
      expect(theirs.fields.map((field: { name: string; gets: unknown }) => [field.name, field.gets])).toEqual([
        ['lead_id', { form: 'view', personal: false, mask: null }],
        ['region', { form: 'view', personal: false, mask: null }],
        ['customer_email', { form: 'masked', personal: true, mask: 'firstLetterAndDomain' }],
      ]);
      expect(theirs).toMatchObject({ visibleFields: 3, card: { keyFields: ['lead_id'] } });
      expect(theirs.card.notes.map((one: { title: string }) => one.title)).toEqual(['No region for partners.']);
      // The names of the fields they do not get, and of one Not Offered, never leave catalogue.
      expect(JSON.stringify(theirs)).not.toMatch(/customer_phone|kbc_batch_id/);

      // The Owner Unit and the Data Team keep what they get today.
      for (const who of [an, dirk]) {
        const ours = await read(who);
        expect(names(ours)).toEqual(all);
        expect(ours.cleared).toBeUndefined();
        expect(ours.card.keyFields).toEqual(['lead_id', 'customer_phone']);
      }

      // Who holds no Clearance of it gets no field of it at all.
      const lu = await user('Lu', [{ id: 'g-elsewhere', email: 'elsewhere@example.com', name: 'Elsewhere' }]);
      const nothing = await read(lu);
      expect(nothing).toMatchObject({ cleared: true, fields: [], visibleFields: 0 });
      expect(JSON.stringify(nothing)).not.toMatch(/lead_id|customer_email|customer_phone|kbc_batch_id|"region"/);
    });

    it('takes back the Publication of a published Resource that moves, and its new Owner publishes it in its new Collection (DEC-PL-44, EC-PL-06)', async () => {
      const desk = { id: 'g-desk', email: 'desk@example.com', name: 'Desk' };
      const an = await user('An', [DIGIKOM]);
      const kim = await user('Kim', [SALES]);
      const lu = await user('Lu', [desk]);
      const dirk = await user('Dirk', [], 'admin');
      // A dbt project of its own, with placeholder fields only, described: 2 · Described.
      const payload = { ...update('1', ['moved_leads']), projectId: '8484', projectName: 'moved' };
      payload.tables[0]!.description = 'One lead, as it moves between Collections.';
      payload.tables[0]!.columns = [
        { name: 'lead_id', position: 1, dataType: 'STRING', description: 'The ID.' },
        { name: 'region', position: 2, dataType: 'STRING', description: 'The region.' },
      ];
      expect((await fromRegistry(payload)).statusCode).toBe(200);
      const moved = ((await dirk('GET', '/resources?collection=none')).json().resources as { id: string; name: string }[]).find((resource) => resource.name === 'moved_leads')!.id;
      // Two public Collections of two Owner Units where Clearance started, each with a Clearance for the Desk that grants everything.
      const started = async (owner: typeof an, ownerUnit: string, name: string): Promise<string> => {
        const collection = (await owner('POST', '/collections', { name, description: 'Leads.', icon: 'coins', ownerUnit, visibility: 'public' })).json();
        const lines = [{ kind: 'grant', resources: { every: true }, fields: { every: true }, form: 'view' }];
        expect((await owner('POST', `/collections/${collection.id}/clearances`, { name: 'desk', description: 'The Desk.', holders: [{ group: desk.id }], lines })).statusCode).toBe(201);
        await database.db.updateTable('collections').set({ clearanceStartedAt: new Date() }).where('id', '=', collection.id).execute();
        return collection.id;
      };
      const from = await started(an, DIGIKOM.id, 'Leads before the move');
      const to = await started(kim, SALES.id, 'Leads after the move');
      expect((await dirk('PUT', `/resources/${moved}/collection`, { collectionId: from })).statusCode).toBe(200);
      expect((await an('PUT', `/resources/${moved}/hidden-fields`, { show: ['lead_id', 'region'] })).statusCode).toBe(200);
      expect((await an('POST', `/resources/${moved}/classifications/confirm`)).statusCode).toBe(200);
      await makeReady(an, moved, 'lead_id');
      expect((await an('POST', `/resources/${moved}/publication`)).json().resource).toMatchObject({ published: true, level: 3, publication: { publishedBy: 'An' } });
      const names = (resource: { fields: { name: string }[] }) => resource.fields.map((field) => field.name);
      const listed = async (who: typeof an, collection: string) => ({
        resources: ((await who('GET', `/collections/${collection}/resources`)).json().resources as { id: string }[]).map((one) => one.id),
        page: ((await who('GET', `/collections/${collection}`)).json().resources as { id: string }[]).map((one) => one.id),
      });
      const found = async (who: typeof an) =>
        ((await who('GET', `/search?question=${encodeURIComponent('moves between Collections')}`)).json().resources as { id: string }[]).map((one) => one.id);
      expect(names((await lu('GET', `/resources/${moved}`)).json().resource)).toEqual(['lead_id', 'region']);

      // The Data Team takes it out: its Publication goes with it, in its Log, and the Publication before stays there.
      expect((await dirk('DELETE', `/resources/${moved}/collection`)).statusCode).toBe(204);
      expect((await dirk('GET', `/resources/${moved}`)).json().resource).toMatchObject({ collectionId: null, published: false, level: 2 });
      const texts = ((await dirk('GET', `/resources/${moved}/log`)).json().entries as { text: string }[]).map((entry) => entry.text);
      expect(texts.slice(0, 3)).toEqual([
        'Removed from the Collection Leads before the move by Dirk',
        'Publication taken back: it left the Collection Leads before the move',
        'Maturity dropped to Level 2; the Owner was alerted',
      ]);
      expect(texts).toContain('Published by An');

      // Added to the other Collection, it is not published there: the Desk reaches nothing of it, nor does its former Owner Unit.
      expect((await dirk('PUT', `/resources/${moved}/collection`, { collectionId: to })).statusCode).toBe(200);
      for (const who of [lu, an]) {
        expect((await who('GET', `/resources/${moved}`)).statusCode).toBe(404);
        expect((await who('GET', `/resources/${moved}/source`)).statusCode).toBe(404);
        expect(await listed(who, to)).toEqual({ resources: [], page: [] });
        expect(await found(who)).toEqual([]);
      }
      // Its new Owner Unit and the Data Team see it, every field of it, at 2 · Described, not published yet.
      for (const who of [kim, dirk]) {
        const ours = (await who('GET', `/resources/${moved}`)).json().resource;
        expect(ours).toMatchObject({ published: false, level: 2 });
        expect(ours.awaitingConfirmation).toBeUndefined();
        expect(names(ours)).toEqual(['lead_id', 'region']);
        expect(await listed(who, to)).toEqual({ resources: [moved], page: [moved] });
      }
      // Only its new Owner publishes it: not its former Owner, not a Data Admin outside its Owner Unit (DEC-PL-06).
      expect((await an('POST', `/resources/${moved}/publication`)).statusCode).toBe(404);
      expect((await dirk('POST', `/resources/${moved}/publication`)).statusCode).toBe(403);
      const published = await kim('POST', `/resources/${moved}/publication`, { declaration: 'For Sales, I have read this card and confirm it.' });
      expect(published.statusCode).toBe(200);
      expect(published.json().resource).toMatchObject({ published: true, level: 3, publication: { publishedBy: 'Kim', confirmedBy: 'Kim' } });

      // From its Publication there, the Desk reaches it through its Clearance of the new Collection.
      const theirs = (await lu('GET', `/resources/${moved}`)).json().resource;
      expect(theirs).toMatchObject({ cleared: true, published: true, level: 3 });
      expect(names(theirs)).toEqual(['lead_id', 'region']);
      expect(((await lu('GET', `/resources/${moved}/source`)).json().source.fields as { name: string }[]).map((field) => field.name)).toEqual(['lead_id', 'region']);
      expect(await listed(lu, to)).toEqual({ resources: [moved], page: [moved] });
      expect(await found(lu)).toEqual([moved]);
    });

    it('checks what registry sends', () => {
      expect(parseUpdate(update('3', ['visits']))).toMatchObject({ projectId: '9367', runId: '3' });
      expect(parseUpdate({ ...update('3', []), tables: 'all' })).toBe('The exposed tables come as a list.');
      expect(parseUpdate({ ...update('3', []), tables: [{ key: 'x' }] })).toMatch(/Every exposed table/);
      expect(parseUpdate({ ...update('3', []), projectName: 5 })).toBe('The name of the dbt project is a text, or null.');
      expect(parseUpdate({ ...update('3', []), generatedAt: 'yesterday' })).toMatch(/ISO 8601/);
      // What changed upstream, followed downstream by registry (FR-AR-12).
      const change = { kind: 'logic', node: 'stg_leads', reaches: [{ nodeId: 'model.p.leads', distance: 2 }] };
      expect(parseUpdate({ ...update('3', []), changes: [change] })).toMatchObject({ changes: [change] });
      expect(parseUpdate({ ...update('3', []), changes: [{ ...change, kind: 'moved' }] })).toMatch(/Every change has a kind/);
      expect(parseUpdate({ ...update('3', []), changes: [{ ...change, reaches: [{ nodeId: 'model.p.leads', distance: -1 }] }] })).toMatch(/Every change/);
      const [visits] = update('3', ['visits']).tables;
      expect(parseUpdate({ ...update('3', []), tables: [{ ...visits, columns: undefined }] })).toMatch(/Every exposed table/);
      expect(parseUpdate({ ...update('3', []), tables: [{ ...visits, columns: [{ name: 'x', position: 1.5, dataType: null, description: '' }] }] })).toMatch(
        /Every exposed table/,
      );
    });

    it('lists every withdrawn Resource for who opens Withdrawn in Admin, the newest first, with the run that withdrew it (FR-SR-55)', async () => {
      const dirk = await user('Dirk', [], 'admin');
      const an = await user('An', [DIGIKOM]);
      // A dbt project of its own, so that its runs follow on from each other alone.
      const own = (runId: string, names: string[]) => ({ ...update(runId, names), projectId: '4242', projectName: 'withdrawn_test' });
      await fromRegistry(own('1', ['w_offices', 'w_agents', 'w_regions']));
      await fromRegistry(own('2', ['w_offices', 'w_agents']));
      await fromRegistry(own('3', ['w_offices']));
      expect((await an('GET', '/withdrawn')).json()).toMatchObject({ error: 'forbidden', permission: 'admin.open' });
      const mine = async () =>
        ((await dirk('GET', '/withdrawn')).json().resources as { displayName: string; key: string; project: string; collection: unknown; run: string | null }[]).filter(
          (resource) => resource.project === 'withdrawn_test',
        );
      const listed = await mine();
      expect(listed.map((resource) => [resource.displayName, resource.run, resource.collection])).toEqual([
        ['w_agents', '3', null],
        ['w_regions', '2', null],
      ]);
      expect(listed[0]).toMatchObject({ key: 'immoscoop-dataplatform.dbt_marts.w_agents' });
      // Back in a run, it leaves the list.
      await fromRegistry(own('4', ['w_offices', 'w_agents', 'w_regions']));
      expect(await mine()).toEqual([]);
    });
  });

  it('keeps a Request to run a very large query, one waiting per query and writer (MSG-QRY-01)', async () => {
    const karel = await user('Karel', [DIGIKOM]);
    const els = await user('Els', [SALES]);
    const team = await user('Toon', [], 'admin');
    const query = '2b1f3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d';
    const body = { type: 'MSG-QRY-01', subjectId: query, subject: 'Partner leads since 2019', reads: 4_800_000_000, threshold: 1_000_000_000, text: 'For the five-year review.' };

    const sent = await karel('POST', '/requests', body);
    expect(sent.statusCode).toBe(201);
    expect(sent.json().request).toMatchObject({ type: 'MSG-QRY-01', subjectKind: 'query', subjectId: query, writerId: 'u-Karel', writerName: 'Karel', reads: 4_800_000_000, text: 'For the five-year review.', state: 'waiting' });
    // While it waits, sending again gives the same Request back, as it was.
    const again = await karel('POST', '/requests', { ...body, text: 'Please.' });
    expect(again.statusCode).toBe(200);
    expect(again.json().request).toMatchObject({ id: sent.json().request.id, text: 'For the five-year review.' });
    expect((await els('POST', '/requests', body)).statusCode).toBe(201);

    // Each sees their own; the Data Team sees everyone's on a query.
    expect((await karel('GET', '/requests?subjectKind=query')).json().requests.map((request: { writerName: string }) => request.writerName)).toEqual(['Karel']);
    expect((await karel('GET', `/requests?subjectKind=query&subjectId=${query}`)).json().requests).toHaveLength(1);
    expect((await team('GET', `/requests?subjectKind=query&subjectId=${query}`)).json().requests).toHaveLength(2);
    expect((await team('GET', '/requests?subjectKind=query')).json().requests).toEqual([]);
    expect((await karel('GET', '/requests')).statusCode).toBe(400);
    expect((await karel('GET', '/requests?subjectKind=query&subjectId=nope')).statusCode).toBe(400);

    // Once answered, a new one can be sent.
    await sql`update messages set state = 'refused' where id = ${sent.json().request.id}`.execute(database.db);
    const after = await karel('POST', '/requests', body);
    expect(after.statusCode).toBe(201);
    expect(after.json().request.id).not.toBe(sent.json().request.id);
    expect((await karel('POST', '/requests', { ...body, reads: 10 })).statusCode).toBe(400);
  });

  it('keeps a Request to accept a very large Lens apart from those on queries (MSG-LEN-01, FR-LE-09)', async () => {
    const mia = await user('Mia', [DIGIKOM]);
    const team = await user('Toon', [], 'admin');
    const lens = '7c1f3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d';
    const body = { type: 'MSG-LEN-01', subjectId: lens, subject: 'Leads per source, all weeks', reads: 6_200_000_000, threshold: 1_000_000_000, text: 'For the yearly review.', partitions: 312 };

    const sent = await mia('POST', '/requests', body);
    expect(sent.statusCode).toBe(201);
    expect(sent.json().request).toMatchObject({ type: 'MSG-LEN-01', subjectKind: 'lens', subjectId: lens, writerName: 'Mia', partitions: 312, state: 'waiting' });
    expect((await mia('GET', '/requests?subjectKind=lens')).json().requests).toHaveLength(1);
    expect((await mia('GET', '/requests?subjectKind=query')).json().requests).toEqual([]);
    expect((await team('GET', `/requests?subjectKind=lens&subjectId=${lens}`)).json().requests).toHaveLength(1);
    expect((await mia('POST', '/requests', { ...body, partitions: 'all' })).statusCode).toBe(400);
  });

  describe('the Learning Centre', () => {
    it('keeps what each User saw and understood, for them alone (FR-LR-32, DEC-LR-13)', async () => {
      const lies = await user('Lies', [SALES]);
      const tom = await user('Tom', [SALES]);
      expect((await lies('GET', '/learning/progress')).json()).toEqual({ progress: [] });

      const opened = await lies('PUT', '/learning/progress/1.2.2', { step: 'why' });
      expect(opened.statusCode).toBe(200);
      const first = opened.json().progress;
      expect(first).toMatchObject({ card: '1.2.2', step: 'why', understoodAt: null });
      // Later at another step: seen stays the first time, where they are moves on.
      const later = (await lies('PUT', '/learning/progress/1.2.2', { step: 'see' })).json().progress;
      expect(later).toMatchObject({ card: '1.2.2', step: 'see', seenAt: first.seenAt });

      // "I understand it", and undoing it (FR-LR-05, FR-LR-28); understanding a card unseen also sees it.
      expect((await lies('PUT', '/learning/progress/1.2.2/understood')).json().progress.understoodAt).not.toBeNull();
      expect((await lies('PUT', '/learning/progress/K3.4/understood')).json().progress).toMatchObject({ card: 'K3.4', step: 'can' });
      expect((await lies('DELETE', '/learning/progress/1.2.2/understood')).json().progress).toMatchObject({ card: '1.2.2', understoodAt: null });

      const mine = (await lies('GET', '/learning/progress')).json().progress;
      expect(mine.map((entry: { card: string }) => entry.card).sort()).toEqual(['1.2.2', 'K3.4']);
      expect((await tom('GET', '/learning/progress')).json()).toEqual({ progress: [] });

      expect((await lies('PUT', '/learning/progress/9.9.9', { step: 'why' })).statusCode).toBe(404);
      expect((await lies('PUT', '/learning/progress/1.2.2', { step: 'congrats' })).statusCode).toBe(400);
      expect((await app.inject({ method: 'GET', url: '/learning/progress' })).statusCode).toBe(401);
    });

    it('takes a Question or a Remark on a Learning Card, which everyone sees and the Data Team gets (FR-LR-06)', async () => {
      const lies = await user('Lies', [SALES]);
      const tom = await user('Tom', [DIGIKOM]);
      const dirk = await user('Dirk', [], 'admin');
      const asked = await lies('POST', '/messages', { subjectKind: 'learningCard', subjectId: 'K3.4', kind: 'question', text: 'Where is the glossary?' });
      expect(asked.statusCode).toBe(201);
      expect(asked.json().message).toMatchObject({ subject: { kind: 'learningCard', id: 'K3.4', name: 'K3.4 Where definitions live', exists: true, collection: null } });
      expect((await lies('POST', '/messages', { subjectKind: 'learningCard', subjectId: 'K3.4', kind: 'signal', text: 'Wrong.' })).statusCode).toBe(400);
      expect((await lies('POST', '/messages', { subjectKind: 'learningCard', subjectId: '9.9.9', kind: 'question', text: 'Which card?' })).statusCode).toBe(404);

      // Every User sees it on the card; it is for the Data Team, which writes the cards.
      expect((await tom('GET', '/messages/on/learningCard/K3.4')).json()).toMatchObject({ messages: [{ id: asked.json().message.id }], kinds: ['question', 'remark'] });
      const forTeam = (await dirk('GET', '/messages?view=forYou')).json().messages.map((message: { id: string }) => message.id);
      expect(forTeam).toContain(asked.json().message.id);
      const forTom = (await tom('GET', '/messages?view=forYou')).json().messages.map((message: { id: string }) => message.id);
      expect(forTom).not.toContain(asked.json().message.id);
    });
  });

  it('puts what identity tells about an Excel key to its User alone (FR-PL-03, MSG-KEY-01, MSG-KEY-02)', async () => {
    const an = await user('An', [DIGIKOM]);
    const bert = await user('Bert', [SALES]);
    const dirk = await user('Dirk', [], 'admin');
    const keyId = '5a6b7c8d-0000-4000-8000-00000000ab01';
    const notice = (payload: object, token = 'identity-token') =>
      app.inject({ method: 'POST', url: '/internal/excel-keys/notices', headers: { authorization: `Bearer ${token}` }, payload });
    expect((await notice({ type: 'MSG-KEY-01', keyId, userId: 'u-An', name: 'Excel on my laptop', expires: '2027-10-31' }, 'query-token')).statusCode).toBe(401);
    expect((await notice({ type: 'MSG-KEY-01', keyId, userId: 'u-An', name: 'Excel on my laptop' })).statusCode).toBe(400);
    expect((await notice({ type: 'MSG-KEY-01', keyId, userId: 'u-An', name: 'Excel on my laptop', expires: '2027-10-31' })).statusCode).toBe(201);
    expect((await notice({ type: 'MSG-KEY-02', keyId, userId: 'u-An', name: 'Excel on my laptop', actor: 'Dirk Vos' })).statusCode).toBe(201);

    const forAn = (await an('GET', '/messages?view=forYou')).json().messages.filter((message: { type: string }) => message.type.startsWith('MSG-KEY'));
    expect(forAn.map((message: { type: string; subject: { kind: string; name: string } }) => [message.type, message.subject.kind, message.subject.name])).toEqual([
      ['MSG-KEY-02', 'excelKey', 'Excel on my laptop'],
      ['MSG-KEY-01', 'excelKey', 'Excel on my laptop'],
    ]);
    for (const other of [bert, dirk]) {
      const everything = (await other('GET', '/messages?view=everything')).json().messages;
      expect(everything.some((message: { type: string }) => message.type.startsWith('MSG-KEY'))).toBe(false);
    }
  });

  it('puts the Excel keys of a User that end soon in one Message, for that User alone (DEC-CH-07, MSG-KEY-03)', async () => {
    const ella = await user('Ella', [DIGIKOM]);
    const bert = await user('Bert', [SALES]);
    const notice = (payload: object) => app.inject({ method: 'POST', url: '/internal/excel-keys/notices', headers: { authorization: 'Bearer identity-token' }, payload });
    expect((await notice({ type: 'MSG-KEY-03', userId: 'u-Ella', userName: 'Ella', keys: [] })).statusCode).toBe(400);
    expect((await notice({ type: 'MSG-KEY-03', userId: 'u-Ella', userName: 'Ella', keys: [{ name: 'Q4 review.xlsx', lens: 'Leads', ends: '31 Oct' }] })).statusCode).toBe(400);
    const keys = [
      { name: 'Q4 review.xlsx', lens: 'Leads per source name', ends: '2027-10-31' },
      { name: 'Old laptop', lens: null, ends: '2027-11-12' },
    ];
    expect((await notice({ type: 'MSG-KEY-03', userId: 'u-Ella', userName: 'Ella', keys })).statusCode).toBe(201);
    const forElla = (await ella('GET', '/messages?view=forYou')).json().messages.filter((message: { type: string }) => message.type === 'MSG-KEY-03');
    expect(forElla).toHaveLength(1);
    expect(forElla[0].subject).toMatchObject({ kind: 'user', name: 'Ella' });
    expect(JSON.stringify(forElla[0])).toContain('Q4 review.xlsx');
    expect((await bert('GET', '/messages?view=everything')).json().messages.some((message: { type: string }) => message.type === 'MSG-KEY-03')).toBe(false);
  });

  describe('Messages', () => {
    // A group of its own, so that what earlier tests told DigiKom does not count here.
    const CREDIT: Group = { id: 'g-credit', email: 'credit@thenextimmoscoop.be', name: 'Credit' };
    const BROKERS: Group = { id: 'g-brokers', email: 'brokers@thenextimmoscoop.be', name: 'Brokers' };
    const AGENTS: Group = { id: 'g-agents', email: 'agents@thenextimmoscoop.be', name: 'Agents' };
    const fromQuery = (method: 'PUT' | 'POST', url: string, payload: object, token = 'query-token') =>
      app.inject({ method, url, headers: { authorization: `Bearer ${token}` }, payload });

    it('places a Question on its object, for everyone who sees it, and tells its Owner Unit (FR-CV-03, FR-CV-05, FR-CV-06)', async () => {
      const an = await user('Ann', [CREDIT]);
      const bert = await user('Bert', [BROKERS]);
      const els = await user('Eva', [AGENTS]);
      const dirk = await user('Dirk', [], 'admin');
      const talk = (await an('POST', '/collections', { name: 'Talk', description: 'To talk about.', icon: 'chat-circle', ownerUnit: CREDIT.id, visibility: 'public' })).json();
      const secret = (await els('POST', '/collections', { name: 'Secret', description: 'Not for all.', icon: 'lock', ownerUnit: AGENTS.id })).json();

      const asked = await bert('POST', '/messages', { subjectKind: 'collection', subjectId: talk.id, kind: 'question', text: ' Will it be published this month? ' });
      expect(asked.statusCode).toBe(201);
      const question = asked.json().message;
      expect(question).toMatchObject({
        type: 'MSG-CNV-01',
        kind: 'question',
        state: 'open',
        subject: { kind: 'collection', id: talk.id, name: 'Talk', exists: true },
        writer: { id: 'u-Bert', name: 'Bert', as: null },
        params: { text: 'Will it be published this month?' },
        unread: false,
        mine: true,
        replies: [],
      });
      // A Collection takes no Signal; a Message has words; nobody writes on what they do not see.
      expect((await bert('POST', '/messages', { subjectKind: 'collection', subjectId: talk.id, kind: 'signal', text: 'Odd.' })).statusCode).toBe(400);
      expect((await bert('POST', '/messages', { subjectKind: 'collection', subjectId: talk.id, kind: 'remark', text: ' ' })).statusCode).toBe(400);
      expect((await an('POST', '/messages', { subjectKind: 'collection', subjectId: secret.id, kind: 'remark', text: 'Hi.' })).statusCode).toBe(404);

      // For its Owner Unit, unread until opened; not for someone else who only sees it.
      expect((await an('GET', '/messages/unread')).json()).toEqual({ unread: 1 });
      expect((await bert('GET', '/messages/unread')).json()).toEqual({ unread: 0 });
      const centre = (await an('GET', '/messages')).json();
      expect(centre.messages.map((message: { id: string; unread: boolean }) => [message.id, message.unread])).toEqual([[question.id, true]]);
      expect(centre.counts).toMatchObject({ forYou: 1, unread: 1, written: 0, kinds: { question: 1, remark: 0 }, on: { collection: 1, lens: 0 } });
      expect((await els('GET', '/messages')).json().messages).toEqual([]);
      expect((await els('GET', '/messages?view=everything')).json().messages.map((message: { id: string }) => message.id)).toContain(question.id);
      expect((await an('GET', '/messages?view=secret')).statusCode).toBe(400);

      // Opened and read, then answered by the Owner: answered, and unread again for whoever asked.
      expect((await an('GET', `/messages/${question.id}`)).json().message).toMatchObject({ id: question.id, unread: true });
      expect((await an('POST', `/messages/${question.id}/read`)).statusCode).toBe(204);
      expect((await an('GET', '/messages/unread')).json()).toEqual({ unread: 0 });
      const answered = await an('POST', `/messages/${question.id}/replies`, { text: 'Yes, next week.' });
      expect(answered.statusCode).toBe(201);
      expect(answered.json().message).toMatchObject({ state: 'answered', replyCount: 1, replies: [{ type: 'MSG-CNV-04', kind: 'reply', writer: { name: 'Ann', as: 'owner' }, params: { text: 'Yes, next week.' } }] });
      expect((await bert('GET', '/messages?view=unread')).json().messages.map((message: { id: string }) => message.id)).toEqual([question.id]);
      expect((await bert('GET', '/messages?view=written')).json().counts).toMatchObject({ written: 1 });
      expect((await bert('GET', `/messages/on/collection/${talk.id}`)).json().messages).toHaveLength(1);
      expect((await an('GET', `/messages/on/collection/${secret.id}`)).statusCode).toBe(404);
      expect((await an('GET', `/messages/${'0'.repeat(8)}-0000-4000-8000-${'0'.repeat(12)}`)).statusCode).toBe(404);

      // Searched by its words, the words of a reply or the name of its object.
      expect((await bert('GET', '/messages?view=everything&search=next%20week')).json().messages.map((message: { id: string }) => message.id)).toEqual([question.id]);
      expect((await bert('GET', '/messages?view=everything&search=Talk')).json().messages.map((message: { id: string }) => message.id)).toContain(question.id);
      expect((await bert('GET', '/messages?view=everything&search=nothing%20like%20it')).json().messages).toEqual([]);

      // A Remark on a private Collection: for its Owner Unit and the Data Team only.
      const remark = (await els('POST', '/messages', { subjectKind: 'collection', subjectId: secret.id, kind: 'remark', text: 'Only for sales.' })).json().message;
      expect(remark.state).toBeNull();
      expect((await an('GET', `/messages/${remark.id}`)).statusCode).toBe(404);
      expect((await an('POST', `/messages/${remark.id}/replies`, { text: 'Me too.' })).statusCode).toBe(404);
      expect((await dirk('GET', `/messages/${remark.id}`)).statusCode).toBe(200);
    });

    it('lets the writer, the Owner Unit and the Data Team close and reopen a Question or a Signal, with an optional line why (FR-CV-16, DEC-CV-13)', async () => {
      const an = await user('Ann', [CREDIT]);
      const bert = await user('Bert', [BROKERS]);
      const els = await user('Eva', [AGENTS]);
      const dirk = await user('Dirk', [], 'admin');
      const talk = (await an('GET', '/collections')).json().collections.find((one: { name: string }) => one.name === 'Talk');
      const asked = (await bert('POST', '/messages', { subjectKind: 'collection', subjectId: talk.id, kind: 'question', text: 'A test for the presentation?' })).json().message;
      expect(asked).toMatchObject({ state: 'open', mayClose: true });
      // Replied to only by its own writer, it stays open.
      expect((await bert('POST', `/messages/${asked.id}/replies`, { text: 'Yes, my own answer.' })).json().message).toMatchObject({ state: 'open' });

      // Someone who only sees it may not close it; its writer may, with a line why.
      expect((await els('GET', `/messages/${asked.id}`)).json().message).toMatchObject({ mayClose: false });
      expect((await els('POST', `/messages/${asked.id}/close`, {})).statusCode).toBe(403);
      expect((await bert('POST', `/messages/${asked.id}/close`, { text: 42 })).statusCode).toBe(400);
      const closed = await bert('POST', `/messages/${asked.id}/close`, { text: ' Only a test. ' });
      expect(closed.statusCode).toBe(200);
      expect(closed.json().message).toMatchObject({ state: 'closed', replies: [{ kind: 'reply' }, { type: 'MSG-CNV-07', kind: 'closing', writer: { name: 'Bert', as: null }, params: { text: 'Only a test.' } }] });
      expect((await bert('POST', `/messages/${asked.id}/close`, {})).json().error).toBe('not_open');
      // A reply leaves it closed; the Owner Unit reopens it, and the Data Team closes it again, without a line.
      expect((await an('POST', `/messages/${asked.id}/replies`, { text: 'Fine by me.' })).json().message).toMatchObject({ state: 'closed' });
      expect((await els('POST', `/messages/${asked.id}/reopen`)).statusCode).toBe(403);
      expect((await an('POST', `/messages/${asked.id}/reopen`)).json().message).toMatchObject({ state: 'open', mayClose: true });
      expect((await an('POST', `/messages/${asked.id}/reopen`)).json().error).toBe('not_closed');
      const again = (await dirk('POST', `/messages/${asked.id}/close`)).json().message;
      expect(again.state).toBe('closed');
      expect(again.replies.at(-1)).toMatchObject({ kind: 'closing', writer: { name: 'Dirk', as: 'dataTeam' }, params: { writer: 'Dirk' } });
      expect(again.replies.at(-1).params.text).toBeUndefined();
      // The Message Centre counts it as moved, for whoever asked.
      expect((await bert('GET', '/messages?view=unread')).json().messages.map((message: { id: string }) => message.id)).toContain(asked.id);

      // A Remark asks nothing, so nothing closes it.
      const remark = (await bert('POST', '/messages', { subjectKind: 'collection', subjectId: talk.id, kind: 'remark', text: 'Nice.' })).json().message;
      expect(remark.mayClose).toBe(false);
      expect((await bert('POST', `/messages/${remark.id}/close`, {})).json().error).toBe('not_closable');
      expect((await bert('POST', `/messages/${'0'.repeat(8)}-0000-4000-8000-${'0'.repeat(12)}/close`, {})).statusCode).toBe(404);
    });

    it('keeps the marks of a User on a conversation for them alone, counts them and lists one (FR-CV-19, DEC-UX-360)', async () => {
      const an = await user('Ann', [CREDIT]);
      const bert = await user('Bert', [BROKERS]);
      const talk = (await an('GET', '/collections')).json().collections.find((one: { name: string }) => one.name === 'Talk');
      const asked = (await bert('POST', '/messages', { subjectKind: 'collection', subjectId: talk.id, kind: 'question', text: 'A test for the presentation?' })).json().message;
      const replied = (await an('POST', `/messages/${asked.id}/replies`, { text: 'Yes.' })).json().message;
      const remark = (await an('POST', '/messages', { subjectKind: 'collection', subjectId: talk.id, kind: 'remark', text: 'Nice.' })).json().message;
      expect(asked.marks).toEqual([]);
      // No marks yet: every mark counts none, so the panel shows none.
      expect((await an('GET', '/messages')).json().counts.marks).toEqual({ followUp: 0, important: 0, starred: 0 });

      // Any marks at once, each on its own, given back in their order; a reply marks its conversation.
      expect((await an('PUT', `/messages/${asked.id}/marks/starred`)).json()).toEqual({ marks: ['starred'] });
      expect((await an('PUT', `/messages/${replied.replies[0].id}/marks/followUp`)).json()).toEqual({ marks: ['followUp', 'starred'] });
      expect((await an('PUT', `/messages/${asked.id}/marks/followUp`)).json()).toEqual({ marks: ['followUp', 'starred'] });
      expect((await an('PUT', `/messages/${remark.id}/marks/followUp`)).json()).toEqual({ marks: ['followUp'] });
      expect((await an('PUT', `/messages/${asked.id}/marks/someday`)).statusCode).toBe(404);
      expect((await an('GET', '/messages?mark=someday')).statusCode).toBe(400);

      // On the conversation wherever it is read, and counted whatever the view, the kind and the words.
      expect((await an('GET', `/messages/${asked.id}`)).json().message.marks).toEqual(['followUp', 'starred']);
      expect((await an('GET', `/messages/on/collection/${talk.id}`)).json().messages.find((one: { id: string }) => one.id === asked.id).marks).toEqual(['followUp', 'starred']);
      const counted = (await an('GET', '/messages?view=written&kind=signal&search=nothing')).json();
      expect(counted.messages).toEqual([]);
      expect(counted.counts.marks).toEqual({ followUp: 2, important: 0, starred: 1 });
      // A mark opened lists what holds it, read or not, the newest first.
      const followUp = (await an('GET', '/messages?mark=followUp')).json();
      expect(followUp.messages.map((one: { id: string }) => one.id)).toEqual([remark.id, asked.id]);
      expect(followUp.messages[1].marks).toEqual(['followUp', 'starred']);
      expect((await an('GET', '/messages?mark=followUp&kind=remark')).json().messages.map((one: { id: string }) => one.id)).toEqual([remark.id]);

      // Theirs alone: the writer of the Question sees none of them, and is not told.
      expect((await bert('GET', `/messages/${asked.id}`)).json().message.marks).toEqual([]);
      expect((await bert('GET', '/messages')).json().counts.marks).toEqual({ followUp: 0, important: 0, starred: 0 });
      expect((await bert('GET', '/messages?mark=followUp')).json().messages).toEqual([]);

      // Taken off, it no longer counts; a conversation deleted takes its marks with it.
      expect((await an('DELETE', `/messages/${asked.id}/marks/followUp`)).json()).toEqual({ marks: ['starred'] });
      expect((await an('DELETE', `/messages/${asked.id}/marks/followUp`)).json()).toEqual({ marks: ['starred'] });
      expect((await an('DELETE', `/messages/${remark.id}`)).statusCode).toBe(200);
      expect((await an('GET', '/messages')).json().counts.marks).toEqual({ followUp: 0, important: 0, starred: 1 });
      expect((await an('PUT', `/messages/${remark.id}/marks/starred`)).statusCode).toBe(404);
    });

    it('knows the Lenses from query, and shows the Messages on one only to who sees it (FR-CV-05, DEC-CO-16)', async () => {
      const an = await user('Ann', [CREDIT]);
      const bert = await user('Bert', [BROKERS]);
      const dirk = await user('Dirk', [], 'admin');
      const talk = (await an('GET', '/collections')).json().collections.find((one: { name: string }) => one.name === 'Talk');
      const lens = '3d1f3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d';
      const facts = { name: 'Leads per source', collectionId: talk.id, resourceIds: [], state: 'published', authorId: 'u-Mia', authorName: 'Mia' };
      expect((await fromQuery('PUT', `/internal/lenses/${lens}`, facts, 'someone-else')).statusCode).toBe(401);
      expect((await an('PUT', `/internal/lenses/${lens}`, facts)).statusCode).toBe(401);
      expect((await fromQuery('PUT', `/internal/lenses/${lens}`, { ...facts, state: 'gone' })).statusCode).toBe(400);
      expect((await fromQuery('PUT', `/internal/lenses/${lens}`, facts)).statusCode).toBe(204);

      const signal = await bert('POST', '/messages', { subjectKind: 'lens', subjectId: lens, kind: 'signal', text: 'Mailing dropped to zero.' });
      expect(signal.statusCode).toBe(201);
      expect(signal.json().message).toMatchObject({ kind: 'signal', state: 'open', subject: { kind: 'lens', name: 'Leads per source', collection: { id: talk.id, name: 'Talk' } } });
      // A Signal tells the Owner Unit and the Data Team (MSG-CNV-03).
      const forAn = (await an('GET', '/messages?kind=signal')).json();
      expect(forAn.messages.map((message: { id: string }) => message.id)).toEqual([signal.json().message.id]);
      expect(forAn.counts.on).toMatchObject({ lens: 1 });
      expect((await dirk('GET', '/messages?kind=signal&on=lens')).json().messages).toHaveLength(1);

      // Renamed in query, it shows by its new name; waiting for the Data Team, only its author and the Data Team see it.
      await fromQuery('PUT', `/internal/lenses/${lens}`, { ...facts, name: 'Leads per source name', state: 'waiting' });
      expect((await bert('GET', `/messages/${signal.json().message.id}`)).statusCode).toBe(404);
      expect((await bert('POST', '/messages', { subjectKind: 'lens', subjectId: lens, kind: 'remark', text: 'Hm.' })).statusCode).toBe(404);
      expect((await dirk('GET', `/messages/on/lens/${lens}`)).json().messages[0].subject.name).toBe('Leads per source name');
    });

    it('keeps a deleted Lens for its Messages, out of its folder, withdraws its Request and tells who used it lately (FR-LE-18, MSG-LEN-06)', async () => {
      const an = await user('Ann', [CREDIT]);
      const bert = await user('Bert', [BROKERS]);
      const cas = await user('Cas', [BROKERS]);
      const dirk = await user('Dirk', [], 'admin');
      const talk = (await an('GET', '/collections')).json().collections.find((one: { name: string }) => one.name === 'Talk');
      const lens = '6c1f3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d';
      await fromQuery('PUT', `/internal/lenses/${lens}`, { name: 'Leads to delete', collectionId: talk.id, resourceIds: [], state: 'published', authorId: 'u-Ann', authorName: 'Ann' });
      const folder = (await an('POST', `/collections/${talk.id}/folders`, { name: 'Old lenses' })).json().id;
      expect((await an('PUT', `/collections/${talk.id}/places/lens/${lens}`, { folderId: folder })).statusCode).toBe(204);
      const signal = (await bert('POST', '/messages', { subjectKind: 'lens', subjectId: lens, kind: 'signal', text: 'Zero since Monday.' })).json().message;
      const request = (await an('POST', '/requests', { type: 'MSG-LEN-01', subjectId: lens, subject: 'Leads to delete', reads: 6_200_000_000, threshold: 1_000_000_000, text: '' })).json().request;

      const body = { name: 'Leads to delete', actor: { id: 'u-Ann', name: 'Ann' }, reason: 'Replaced by the weekly lens.', users: ['u-Bert', 'u-Ann', 'u-Bert'] };
      expect((await an('POST', `/internal/lenses/${lens}/deleted`, body)).statusCode).toBe(401);
      expect((await fromQuery('POST', `/internal/lenses/${lens}/deleted`, { ...body, users: ['a,b'] })).statusCode).toBe(400);
      expect((await fromQuery('POST', `/internal/lenses/${lens}/deleted`, { ...body, reason: 'x'.repeat(501) })).statusCode).toBe(400);
      const deleted = await fromQuery('POST', `/internal/lenses/${lens}/deleted`, body);
      expect(deleted.statusCode).toBe(201);
      const notice = deleted.json().message.id;

      // Bert, who ran it lately, finds Data Hub's Message for him; who deleted it is never among those told.
      const forBert = (await bert('GET', '/messages?view=forYou')).json().messages;
      expect(forBert.find((message: { id: string }) => message.id === notice)).toMatchObject({
        type: 'MSG-LEN-06',
        writer: null,
        params: { actor: 'Ann', reason: 'Replaced by the weekly lens.', users: 'u-Bert' },
        subject: { kind: 'lens', name: 'Leads to delete', exists: false },
      });
      expect((await cas('GET', '/messages?view=forYou')).json().messages.map((message: { id: string }) => message.id)).not.toContain(notice);
      // The Messages on it stay for whoever saw it, the Lens marked as no longer there.
      expect((await cas('GET', `/messages/${signal.id}`)).json().message.subject).toMatchObject({ name: 'Leads to delete', exists: false });
      // Its waiting Request is withdrawn; it is in no folder any more.
      expect((await dirk('GET', `/messages/${request.id}`)).json().message.state).toBe('withdrawn');
      expect((await an('GET', `/collections/${talk.id}`)).json().lensFolders).toEqual({});
    });

    it('lets the Data Team decide on a Request: on a query here, on a Lens through query (FR-CV-08, MSG-CNV-05)', async () => {
      const karel = await user('Karel', [DIGIKOM]);
      const mia = await user('Mia', [DIGIKOM]);
      const an = await user('An', [DIGIKOM]);
      const team = await user('Toon', [], 'admin');
      const query = '4b1f3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d';
      const sent = (await karel('POST', '/requests', { type: 'MSG-QRY-01', subjectId: query, subject: 'Partner leads', reads: 4_800_000_000, threshold: 1_000_000_000, text: '' })).json().request;
      // Sent, it is read by its writer, and waits in the Message Centre of the Data Team.
      expect((await karel('GET', `/messages/${sent.id}`)).json().message).toMatchObject({ kind: 'request', state: 'waiting', unread: false, subject: { kind: 'query', name: 'Partner leads' } });
      expect((await an('GET', `/messages/${sent.id}`)).statusCode).toBe(404);
      expect((await team('GET', '/messages?kind=request')).json().messages.map((message: { id: string }) => message.id)).toContain(sent.id);

      expect((await karel('POST', `/messages/${sent.id}/decision`, { outcome: 'accepted' })).statusCode).toBe(403);
      expect((await team('POST', `/messages/${sent.id}/decision`, { outcome: 'refused' })).json().message).toBe('A refusal needs a reason.');
      expect((await team('POST', `/messages/${sent.id}/replies`, { text: 'Hm.' })).statusCode).toBe(409);
      const decided = await team('POST', `/messages/${sent.id}/decision`, { outcome: 'accepted', text: 'Once, for the review.' });
      expect(decided.statusCode).toBe(200);
      expect(decided.json().message).toMatchObject({ state: 'accepted', replies: [{ type: 'MSG-CNV-05', kind: 'decision', writer: { name: 'Toon', as: 'dataTeam' }, params: { outcome: 'accepted', text: 'Once, for the review.' } }] });
      expect((await team('POST', `/messages/${sent.id}/decision`, { outcome: 'accepted' })).json().error).toBe('not_waiting');
      expect((await karel('GET', '/messages/unread')).json().unread).toBeGreaterThanOrEqual(1);
      expect((await karel('GET', `/requests?subjectKind=query&subjectId=${query}`)).json().requests[0]).toMatchObject({ state: 'accepted', decision: { outcome: 'accepted', writerName: 'Toon' } });

      // A Request on a Lens is decided on the Lens: query records the decision with its own token.
      const lens = '5e1f3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d';
      const onLens = (await mia('POST', '/requests', { type: 'MSG-LEN-01', subjectId: lens, subject: 'All weeks', reads: 6_200_000_000, threshold: 1_000_000_000, text: 'Yearly.' })).json().request;
      expect((await team('POST', `/messages/${onLens.id}/decision`, { outcome: 'accepted' })).json().error).toBe('decided_on_the_lens');
      expect((await fromQuery('POST', `/internal/messages/${onLens.id}/decision`, { outcome: 'refused', text: 'Too big.' })).statusCode).toBe(400);
      const refused = await fromQuery('POST', `/internal/messages/${onLens.id}/decision`, { outcome: 'refused', text: 'Too big.', decider: { id: 'u-Toon', name: 'Toon' } });
      expect(refused.json().message).toMatchObject({ state: 'refused', replies: [{ writer: { id: 'u-Toon', name: 'Toon' }, params: { outcome: 'refused', text: 'Too big.' } }] });
      expect((await team('GET', `/requests?subjectKind=lens&subjectId=${lens}`)).json().requests[0].decision).toMatchObject({ outcome: 'refused', text: 'Too big.' });

      // Data Hub sends its own Request when a Lens grew into very large, one at a time (MSG-LEN-03).
      const grew = await fromQuery('POST', `/internal/lenses/${lens}/requests`, { reads: 1_400_000_000, threshold: 1_000_000_000, partitions: 104 });
      expect(grew.statusCode).toBe(201);
      const again = await fromQuery('POST', `/internal/lenses/${lens}/requests`, { reads: 1_500_000_000, threshold: 1_000_000_000 });
      expect(again.statusCode).toBe(200);
      expect(again.json().request.id).toBe(grew.json().request.id);
      expect((await fromQuery('POST', `/internal/lenses/${lens}/requests`, { reads: 1 }, 'nope')).statusCode).toBe(401);
      expect((await team('GET', `/requests?subjectKind=lens&subjectId=${lens}`)).json().requests[0]).toMatchObject({ type: 'MSG-LEN-03', writerId: '', state: 'waiting' });

      // Into large, it keeps running, and Data Hub tells its author (MSG-LEN-02).
      const large = await fromQuery('POST', `/internal/lenses/${lens}/growth`, { reads: 240_000_000, threshold: 100_000_000 });
      expect(large.statusCode).toBe(201);
      expect((await fromQuery('POST', `/internal/lenses/${lens}/growth`, { reads: 240_000_000 })).statusCode).toBe(400);
      expect((await fromQuery('POST', `/internal/lenses/${lens}/growth`, { reads: 1, threshold: 1 }, 'nope')).statusCode).toBe(401);
      const told = (await team('GET', `/messages/${large.json().message.id}`)).json().message;
      expect(told).toMatchObject({ type: 'MSG-LEN-02', writer: null, params: { reads: '240000000', threshold: '100000000' }, state: null });
    });

    it('tells who made a query, or the Owner Unit of a Lens, that it is Broken, and in the same Message that it works again (MSG-QRY-02, MSG-LEN-05, FR-SR-52)', async () => {
      const karel = await user('Karel', [DIGIKOM]);
      const mia = await user('Mia', [DIGIKOM]);
      const ann = await user('Ann', [CREDIT]);
      const bert = await user('Bert', [BROKERS]);
      const query = '6c1f3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d';
      const missing = [{ kind: 'column', column: 'lead_source', resource: 'Weekly lead volume / Lead sources' }];
      const broken = { name: 'Sources by week', ownerId: 'u-Karel', since: '2026-10-31', missing };
      expect((await fromQuery('POST', `/internal/queries/${query}/broken`, broken, 'nope')).statusCode).toBe(401);
      expect((await karel('POST', `/internal/queries/${query}/broken`, broken)).statusCode).toBe(401);
      expect((await fromQuery('POST', `/internal/queries/${query}/broken`, { since: '2026-10-31', missing })).json().message).toMatch(/name and who made it/);
      expect((await fromQuery('POST', `/internal/queries/${query}/broken`, { ...broken, since: '31 Oct' })).statusCode).toBe(400);
      expect((await fromQuery('POST', `/internal/queries/${query}/broken`, { ...broken, missing: [{ kind: 'column', resource: 'Weekly lead volume' }] })).statusCode).toBe(400);
      expect((await fromQuery('POST', `/internal/reports/${query}/broken`, broken)).statusCode).toBe(400);

      const told = await fromQuery('POST', `/internal/queries/${query}/broken`, broken);
      expect(told.statusCode).toBe(201);
      const id = told.json().message.id as string;
      // Only who made the query sees it, For you; a colleague does not.
      const seen = (await karel('GET', `/messages/${id}`)).json().message;
      expect(seen).toMatchObject({
        type: 'MSG-QRY-02',
        kind: 'dataHub',
        state: 'broken',
        unread: true,
        subject: { kind: 'query', id: query, name: 'Sources by week' },
        params: { since: '2026-10-31', count: '1' },
      });
      // A list goes into the params as JSON, as the Message Catalogue renders it (MSG-QRY-02).
      expect(JSON.parse(seen.params.missing)).toEqual(missing);
      expect((await karel('GET', '/messages?view=forYou')).json().messages.map((message: { id: string }) => message.id)).toContain(id);
      expect((await mia('GET', `/messages/${id}`)).statusCode).toBe(404);
      expect((await mia('GET', '/messages?view=everything')).json().messages.map((message: { id: string }) => message.id)).not.toContain(id);

      // It works again: the same Message says so, and is new again for Karel.
      await karel('POST', `/messages/${id}/read`);
      expect((await karel('GET', `/messages/${id}`)).json().message.unread).toBe(false);
      expect((await fromQuery('POST', `/internal/queries/${query}/works`, {})).json().message).toEqual({ id });
      expect((await karel('GET', `/messages/${id}`)).json().message).toMatchObject({ state: 'worksAgain', unread: true });
      // Nothing waits to work again any more.
      expect((await fromQuery('POST', `/internal/queries/${query}/works`, {})).json().message).toBeNull();

      // A Lens: its Owner Unit hears it, For you; who may not see the Lens does not.
      const talk = (await ann('GET', '/collections')).json().collections.find((one: { name: string }) => one.name === 'Talk');
      const lens = '7d1f3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d';
      await fromQuery('PUT', `/internal/lenses/${lens}`, { name: 'Weekly sources', collectionId: talk.id, resourceIds: [], state: 'published', authorId: 'u-Mia', authorName: 'Mia' });
      const onLens = await fromQuery('POST', `/internal/lenses/${lens}/broken`, { since: '2026-10-31', missing: [{ kind: 'resource', resource: 'Weekly lead volume' }] });
      expect(onLens.statusCode).toBe(201);
      const lensMessage = onLens.json().message.id as string;
      expect((await ann('GET', `/messages/${lensMessage}`)).json().message).toMatchObject({ type: 'MSG-LEN-05', state: 'broken', subject: { kind: 'lens', name: 'Weekly sources' }, params: { count: '1' } });
      expect((await ann('GET', '/messages?view=forYou')).json().messages.map((message: { id: string }) => message.id)).toContain(lensMessage);
      expect((await bert('GET', '/messages?view=forYou')).json().messages.map((message: { id: string }) => message.id)).not.toContain(lensMessage);
      expect((await fromQuery('POST', `/internal/lenses/${lens}/works`, {})).json().message).toEqual({ id: lensMessage });
    });

    it('enters a Signal on a Resource in its Log (CNV-050)', async () => {
      const dirk = await user('Dirk', [], 'admin');
      const cards = (await dirk('GET', '/collections')).json().collections.find((one: { name: string }) => one.name === 'Cards');
      const resource = cards.resources[0].id;
      const signal = (await dirk('POST', '/messages', { subjectKind: 'resource', subjectId: resource, kind: 'signal', text: 'Zero last week.' })).json().message;
      expect(signal.writer.as).toBe('dataTeam');
      const log = (await dirk('GET', `/resources/${resource}/log`)).json().entries;
      expect(log[0]).toMatchObject({ logId: 'CNV-050', text: 'Signal raised by Dirk', params: { conversation: signal.id } });
    });

    it('lets the writer, the Owner Unit and the Data Team delete a Message for everyone, its replies with it (FR-CV-18, DEC-CV-15, DEC-CV-16)', async () => {
      const an = await user('Ann', [CREDIT]);
      const bert = await user('Bert', [BROKERS]);
      const els = await user('Eva', [AGENTS]);
      const dirk = await user('Dirk', [], 'admin');
      const talk = (await an('GET', '/collections')).json().collections.find((one: { name: string }) => one.name === 'Talk');
      const ask = async (text: string) => (await bert('POST', '/messages', { subjectKind: 'collection', subjectId: talk.id, kind: 'question', text })).json().message;

      // Its writer may delete it; who only sees it may not, and sees no Delete.
      const mistake = await ask('Posted by mistake.');
      expect(mistake.mayDelete).toBe(true);
      expect((await els('GET', `/messages/${mistake.id}`)).json().message.mayDelete).toBe(false);
      expect((await els('DELETE', `/messages/${mistake.id}`)).statusCode).toBe(403);
      expect((await bert('DELETE', `/messages/${mistake.id}`)).json()).toEqual({ deleted: 'conversation', conversation: mistake.id });
      expect((await bert('GET', `/messages/${mistake.id}`)).statusCode).toBe(404);
      expect((await bert('GET', '/messages?view=written')).json().messages.map((message: { id: string }) => message.id)).not.toContain(mistake.id);
      expect((await bert('DELETE', `/messages/${mistake.id}`)).statusCode).toBe(404);

      // A reply goes alone, by its writer or the Owner Unit; the last reply gone, the Question is open again.
      const asked = await ask('Will it be published this month?');
      const answered = (await an('POST', `/messages/${asked.id}/replies`, { text: 'Yes, next week.' })).json().message;
      expect(answered.state).toBe('answered');
      const answer = answered.replies[0];
      expect(answer.mayDelete).toBe(true);
      expect((await bert('GET', `/messages/${asked.id}`)).json().message.replies[0].mayDelete).toBe(false);
      expect((await bert('DELETE', `/messages/${answer.id}`)).statusCode).toBe(403);
      expect((await an('DELETE', `/messages/${answer.id}`)).json()).toEqual({ deleted: 'reply', conversation: asked.id });
      expect((await bert('GET', `/messages/${asked.id}`)).json().message).toMatchObject({ state: 'open', replies: [] });

      // The Owner Unit and the Data Team delete what others wrote on it, with its replies.
      await bert('POST', `/messages/${asked.id}/replies`, { text: 'Thanks.' });
      expect((await an('GET', `/messages/${asked.id}`)).json().message.mayDelete).toBe(true);
      expect((await an('DELETE', `/messages/${asked.id}`)).json().deleted).toBe('conversation');
      expect((await bert('GET', `/messages/${asked.id}`)).statusCode).toBe(404);
      const other = await ask('Another one.');
      expect((await dirk('DELETE', `/messages/${other.id}`)).json().deleted).toBe('conversation');

      // What Data Hub wrote stays; on a Resource, the Log keeps who deleted what.
      const cards = (await dirk('GET', '/collections')).json().collections.find((one: { name: string }) => one.name === 'Cards');
      const resource = cards.resources[0].id;
      const signal = (await dirk('POST', '/messages', { subjectKind: 'resource', subjectId: resource, kind: 'signal', text: 'Oops.' })).json().message;
      expect((await dirk('DELETE', `/messages/${signal.id}`)).json().deleted).toBe('conversation');
      const log = (await dirk('GET', `/resources/${resource}/log`)).json().entries;
      expect(log[0]).toMatchObject({ logId: 'CNV-052', text: 'Signal of Dirk deleted by Dirk' });
      const system = (await dirk('GET', `/messages/on/resource/${resource}`)).json().messages.find((message: { writer: unknown }) => message.writer === null);
      if (system) {
        expect(system.mayDelete).toBe(false);
        expect((await dirk('DELETE', `/messages/${system.id}`)).statusCode).toBe(409);
      }
    });
    it('sends a description from dbt reported as wrong to the Data Team, joins a second one to it, and closes it once dbt changes it (FR-CV-17, DEC-CV-14)', async () => {
      const an = await user('An', [DIGIKOM]);
      const kim = await user('Kim', [DIGIKOM]);
      const lies = await user('Lies', [DIGIKOM]);
      const eva = await user('Eva', [AGENTS]);
      const dirk = await user('Dirk', [], 'admin');
      // A dbt project of its own, so that its runs follow on from each other alone.
      const run = (runId: string, table: string, field: string) =>
        app.inject({
          method: 'POST',
          url: '/internal/resources',
          headers: { authorization: 'Bearer registry-id-token' },
          payload: {
            projectId: '5151',
            projectName: 'reports_test',
            runId,
            generatedAt: '2026-11-27T06:12:00Z',
            tables: [
              {
                key: 'immoscoop-dataplatform.dbt_marts.r_cards',
                nodeId: 'model.reports_test.r_cards',
                name: 'r_cards',
                resourceType: 'model',
                description: table,
                exposures: ['datahub_r_cards'],
                label: null,
                checksum: 'sum-r_cards',
                columns: [
                  { name: 'r_cards_id', position: 1, dataType: 'STRING', description: field },
                  { name: 'week', position: 2, dataType: 'DATE', description: '' },
                ],
              },
            ],
          },
        });
      expect((await run('1', 'Cards per week.', 'The number of the card.')).statusCode).toBe(200);
      const waiting = (await dirk('GET', '/resources?collection=none')).json().resources as { id: string; name: string }[];
      const cards = waiting.find((resource) => resource.name === 'r_cards')!.id;
      const reported = (await an('POST', '/collections', { name: 'Reported', description: 'Reported.', icon: 'flag', ownerUnit: DIGIKOM.id })).json();
      expect((await dirk('PUT', `/resources/${cards}/collection`, { collectionId: reported.id })).statusCode).toBe(200);
      const report = (who: typeof an, body: object) => who('POST', `/resources/${cards}/description-reports`, body);

      // From next to the description of a field: the Request quotes it as dbt has it, and names the field.
      expect((await report(kim, { field: 'r_cards_id', text: '' })).statusCode).toBe(400);
      expect((await report(kim, { field: 'nope', text: 'Wrong.' })).statusCode).toBe(404);
      expect((await report(eva, { field: 'r_cards_id', text: 'Wrong.' })).statusCode).toBe(404);
      const sent = await report(kim, { field: 'r_cards_id', text: 'It is not a number, it is a code.', should: 'The code of the card, as printed on it.' });
      expect(sent.statusCode).toBe(201);
      const request = sent.json().message;
      expect(sent.json().outcome).toBe('sent');
      expect(request).toMatchObject({
        type: 'MSG-RES-10',
        kind: 'request',
        state: 'waiting',
        subject: { kind: 'resource', id: cards },
        params: { on: 'field', field: 'r_cards_id', quoted: 'The number of the card.', text: 'It is not a number, it is a code.', should: 'The code of the card, as printed on it.' },
        mine: true,
        mayReply: false,
        mayJoin: false,
      });
      // Every reader sees that it is reported, with the Request.
      expect((await lies('GET', `/resources/${cards}`)).json().resource.reports).toEqual([{ id: request.id, field: 'r_cards_id', state: 'waiting', at: expect.any(String) }]);
      expect((await dirk('GET', '/messages?view=forYou')).json().messages.map((message: { id: string }) => message.id)).toContain(request.id);

      // Its writer again changes nothing; a colleague joins it, with their words, or with "Join it".
      expect((await report(kim, { field: 'r_cards_id', text: 'Still wrong.' })).json()).toMatchObject({ outcome: 'already', message: { id: request.id } });
      expect((await an('GET', `/messages/${request.id}`)).json().message.mayJoin).toBe(true);
      const joined = await report(an, { field: 'r_cards_id', text: 'Agents read it as a count.' });
      expect(joined.statusCode).toBe(200);
      expect(joined.json().outcome).toBe('joined');
      expect(JSON.parse(joined.json().message.params.joins)).toEqual([{ id: 'u-An', name: 'An', text: 'Agents read it as a count.', at: expect.any(String) }]);
      expect((await lies('POST', `/messages/${request.id}/join`)).json().outcome).toBe('joined');
      expect((await lies('POST', `/messages/${request.id}/join`)).json().outcome).toBe('already');
      expect((await lies('GET', '/messages?view=forYou')).json().messages.map((message: { id: string }) => message.id)).toContain(request.id);
      expect(await database.db.selectFrom('messages').select('id').where('type', '=', 'MSG-RES-10').where('subjectId', '=', cards).execute()).toHaveLength(1);

      // The description of the table is a Request of its own; a description dbt does not have is none to report.
      const table = (await report(lies, { text: 'Cards are counted per month.' })).json().message;
      expect(table.params).toMatchObject({ on: 'table', quoted: 'Cards per week.' });
      expect(table.params.field).toBeUndefined();
      expect((await report(kim, { field: 'week', text: 'Empty.' })).json().error).toBe('no_description');
      // Only who may write Messages reports or joins one; a Request takes no reply.
      const silent = await user('Silent', [DIGIKOM], 'businessAnalyst', { 'messages.write': { on: false, values: {} } });
      expect((await silent('POST', `/resources/${cards}/description-reports`, { text: 'Hm.' })).statusCode).toBe(403);
      expect((await silent('POST', `/messages/${table.id}/join`)).statusCode).toBe(403);
      expect((await kim('POST', `/messages/${table.id}/replies`, { text: 'Also.' })).statusCode).toBe(409);

      // The Data Team accepts it: the description is to be corrected in dbt.
      expect((await kim('POST', `/messages/${request.id}/decision`, { outcome: 'accepted' })).statusCode).toBe(403);
      const accepted = (await dirk('POST', `/messages/${request.id}/decision`, { outcome: 'accepted', text: 'We correct it in dbt.' })).json().message;
      expect(accepted).toMatchObject({ state: 'accepted', mayJoin: false, replies: [{ type: 'MSG-CNV-05', params: { outcome: 'accepted' } }] });
      expect((await kim('GET', `/resources/${cards}`)).json().resource.reports.map((one: { field: string | null; state: string }) => [one.field, one.state])).toEqual([
        ['r_cards_id', 'accepted'],
        [null, 'waiting'],
      ]);

      // dbt changes both descriptions: Data Hub closes both Requests itself, accepted or waiting, and the lines go.
      expect((await run('2', 'Cards per month.', 'The code of the card, as printed on it.')).statusCode).toBe(200);
      const corrected = (await kim('GET', `/messages/${request.id}`)).json().message;
      expect(corrected.state).toBe('corrected');
      expect(corrected.replies.map((reply: { type: string; writer: unknown; params: Record<string, string> }) => [reply.type, reply.writer === null, reply.params])).toEqual([
        ['MSG-CNV-05', false, expect.objectContaining({ outcome: 'accepted' })],
        ['MSG-RES-11', true, { on: 'field', field: 'r_cards_id', run: expect.any(String), after: 'The code of the card, as printed on it.' }],
      ]);
      expect((await lies('GET', `/messages/${table.id}`)).json().message).toMatchObject({ state: 'corrected', replies: [{ type: 'MSG-RES-11', params: { on: 'table', after: 'Cards per month.' } }] });
      expect((await kim('GET', `/resources/${cards}`)).json().resource.reports).toEqual([]);
      // A closed Request stays: its decision and its correction belong to the history of the Resource (DEC-CV-16).
      expect((await kim('DELETE', `/messages/${request.id}`)).statusCode).toBe(409);
    });

    it('asks the Data Team a list of an Entity for a field, one open per writer and identity, and closes it once a list is there for its writer (DEC-ED-60, MSG-RES-12)', async () => {
      const kim = await user('Kim', [DIGIKOM]);
      const eva = await user('Eva', [AGENTS]);
      const dirk = await user('Dirk', [], 'admin');
      // A dbt project of its own: the credit leads, which point to an office, and the offices, without a Collection yet.
      const table = (name: string, columns: string[]) => ({
        key: `immoscoop-dataplatform.dbt_lists.${name}`,
        nodeId: `model.lists_test.${name}`,
        name,
        resourceType: 'model',
        description: `About ${name}.`,
        exposures: [`datahub_${name}`],
        label: null,
        checksum: `sum-${name}`,
        columns: columns.map((column, index) => ({ name: column, position: index + 1, dataType: 'STRING', description: `The ${column}.` })),
      });
      const registered = await app.inject({
        method: 'POST',
        url: '/internal/resources',
        headers: { authorization: 'Bearer registry-id-token' },
        payload: {
          projectId: '5252',
          projectName: 'lists_test',
          runId: '1',
          generatedAt: '2026-12-03T06:12:00Z',
          tables: [table('ls_leads', ['ls_leads_id', 'office_id', 'agent_id']), table('ls_offices', ['ls_offices_id']), table('ls_office_counts', ['office_id', 'leads'])],
        },
      });
      expect(registered.statusCode).toBe(200);
      const waiting = (await dirk('GET', '/resources?collection=none')).json().resources as { id: string; name: string }[];
      const idOf = (name: string) => waiting.find((resource) => resource.name === name)!.id;
      const [leads, offices, counts] = [idOf('ls_leads'), idOf('ls_offices'), idOf('ls_office_counts')];
      const collection = (await kim('POST', '/collections', { name: 'Lists', description: 'Lists.', icon: 'list', ownerUnit: DIGIKOM.id })).json();
      expect((await dirk('PUT', `/resources/${leads}/collection`, { collectionId: collection.id })).statusCode).toBe(200);
      const map = (resourceId: string, field: string, kind: 'is' | 'relation', identity: string) =>
        database.db
          .insertInto('resourceMappings')
          .values({ resourceId, field, kind, relationType: kind === 'relation' ? 'references' : null, identity, subject: null, origin: 'here', inDomainModel: true, release: null })
          .execute();
      await map(leads, 'office_id', 'relation', 'office.officeId');
      await map(offices, 'ls_offices_id', 'is', 'office.officeId');
      await database.db.updateTable('resources').set({ grain: ['ls_offices_id'] }).where('id', '=', offices).execute();
      // An aggregate that groups by the office is no list of offices.
      await map(counts, 'office_id', 'is', 'office.officeId');
      await database.db.updateTable('resources').set({ modelType: 'aggregate' }).where('id', '=', counts).execute();
      const ask = (who: typeof kim, body: object) => who('POST', `/resources/${leads}/list-requests`, body);
      const words = 'The EDA of ls_leads needs a list of office to match office_id against. I see none. Can one be added, or opened to me?';

      // Only a field of the Resource, mapped to that identity, on a Resource its writer sees.
      expect((await ask(kim, { field: 'office_id' })).statusCode).toBe(400);
      expect((await ask(kim, { field: 'office_id', identity: 'office' })).statusCode).toBe(400);
      expect((await ask(kim, { field: 'nope', identity: 'office.officeId' })).statusCode).toBe(404);
      expect((await ask(eva, { field: 'office_id', identity: 'office.officeId' })).statusCode).toBe(404);
      expect((await ask(kim, { field: 'agent_id', identity: 'agent.agentId' })).json().error).toBe('not_mapped');
      // Who sees the offices needs no Request: the field runs with Run again.
      expect((await ask(dirk, { field: 'office_id', identity: 'office.officeId' })).json()).toMatchObject({ error: 'listed', list: 'ls_offices' });

      const sent = await ask(kim, { field: 'office_id', identity: 'office.officeId', text: words });
      expect(sent.statusCode).toBe(201);
      const request = sent.json().message;
      expect(request).toMatchObject({
        type: 'MSG-RES-12',
        kind: 'request',
        state: 'waiting',
        subject: { kind: 'resource', id: leads },
        params: { field: 'office_id', identity: 'office.officeId', entity: 'office', text: words },
        mine: true,
        mayReply: false,
        mayJoin: false,
      });
      // Sending again gives the open one back; the Data Team gets it, the Owner Unit is told.
      expect((await ask(kim, { field: 'office_id', identity: 'office.officeId' })).json()).toMatchObject({ outcome: 'already', message: { id: request.id } });
      expect((await dirk('GET', '/messages?view=forYou')).json().messages.map((message: { id: string }) => message.id)).toContain(request.id);
      const onLeads = (await kim('GET', `/messages/on/resource/${leads}`)).json().messages as { id: string; type: string; state: string }[];
      expect(onLeads.filter((message) => message.type === 'MSG-RES-12').map((message) => [message.id, message.state])).toEqual([[request.id, 'waiting']]);

      // The Data Team accepts it: its decision says a list comes.
      const accepted = (await dirk('POST', `/messages/${request.id}/decision`, { outcome: 'accepted', text: 'We add the offices to Lists.' })).json().message;
      expect(accepted).toMatchObject({ state: 'accepted', replies: [{ type: 'MSG-CNV-05', params: { outcome: 'accepted', about: 'list' } }] });
      // Still open once accepted: asking again gives it back.
      expect((await ask(kim, { field: 'office_id', identity: 'office.officeId' })).json()).toMatchObject({ outcome: 'already', message: { id: request.id } });

      // The offices come into a Collection Kim sees: as she reads her Messages, Data Hub closes the Request itself, once.
      expect((await dirk('PUT', `/resources/${offices}/collection`, { collectionId: collection.id })).statusCode).toBe(200);
      expect((await kim('GET', '/messages/unread')).statusCode).toBe(200);
      expect((await kim('GET', '/messages/unread')).statusCode).toBe(200);
      const listed = (await kim('GET', `/messages/${request.id}`)).json().message;
      expect(listed.state).toBe('listed');
      expect(listed.replies.map((reply: { type: string; writer: unknown; params: Record<string, string> }) => [reply.type, reply.writer === null, reply.params])).toEqual([
        ['MSG-CNV-05', false, expect.objectContaining({ outcome: 'accepted', about: 'list' })],
        ['MSG-RES-13', true, { field: 'office_id', identity: 'office.officeId', entity: 'office', list: 'ls_offices', listId: offices }],
      ]);
      expect(listed.unread).toBe(true);
      // Closed, it stays; a new one is no longer needed.
      expect((await kim('DELETE', `/messages/${request.id}`)).statusCode).toBe(409);
      expect((await ask(kim, { field: 'office_id', identity: 'office.officeId' })).json()).toMatchObject({ error: 'listed', list: 'ls_offices' });
    });
  });

  describe('Permission groups (TR-PL-06, DEC-PL-02 to DEC-PL-06)', () => {
    // Groups of their own, so that what earlier tests made does not count here.
    const PLANNING: Group = { id: 'g-pl-planning', email: 'planning@thenextimmoscoop.be', name: 'Planning' };
    const PARTNERS: Group = { id: 'g-pl-partners', email: 'partners@thenextimmoscoop.be', name: 'Partners' };
    const see = (value: 'theirs' | 'public' | 'all'): Partial<Permissions> => ({ 'catalogue.see': { on: true, values: { see: value } } });
    const every = { on: true, values: { reach: 'every' } };
    const theirs = { on: true, values: { reach: 'theirs' } };
    /** The Resources of this block by name, and its Collections: Planning's private one, a public and a private one of Partners. */
    const ids: Record<string, string> = {};
    let plans = '';
    let deals = '';
    let secrets = '';

    beforeAll(async () => {
      // A dbt project of its own, so that the runs of other tests withdraw nothing here; described, so 2 · Described.
      const tables = ['pl_plans', 'pl_drafts', 'pl_deals', 'pl_offers', 'pl_waiting'].map((name) => ({
        key: `immoscoop-dataplatform.dbt_pl.${name}`,
        nodeId: `model.pl.${name}`,
        name,
        resourceType: 'model',
        description: `About ${name}.`,
        exposures: [`datahub_${name}`],
        label: null,
        checksum: `sum-${name}`,
        columns: [
          { name: `${name}_id`, position: 1, dataType: 'STRING', description: `The ${name}.` },
          { name: 'week', position: 2, dataType: 'DATE', description: '' },
        ],
      }));
      const run = await app.inject({
        method: 'POST',
        url: '/internal/resources',
        headers: { authorization: 'Bearer registry-id-token' },
        payload: { projectId: '9500', projectName: 'permissions', runId: '1', generatedAt: '2026-11-06T06:00:00Z', tables },
      });
      expect(run.json()).toMatchObject({ registered: 5 });
      const admin = await user('Ada', [], 'admin');
      for (const resource of (await admin('GET', '/resources?collection=none')).json().resources as { id: string; name: string }[]) ids[resource.name] = resource.id;
      const pia = await user('Pia', [PLANNING]);
      const piet = await user('Piet', [PARTNERS]);
      plans = (await pia('POST', '/collections', { name: 'PL Plans', description: 'Plans.', icon: 'folder', ownerUnit: PLANNING.id })).json().id;
      deals = (await piet('POST', '/collections', { name: 'PL Deals', description: 'Deals of the partners.', icon: 'handshake', ownerUnit: PARTNERS.id, visibility: 'public' })).json().id;
      secrets = (await piet('POST', '/collections', { name: 'PL Secrets', description: 'Secrets.', icon: 'lock', ownerUnit: PARTNERS.id })).json().id;
      expect((await admin('POST', `/collections/${plans}/resources`, { resources: [ids.pl_plans, ids.pl_drafts] })).statusCode).toBe(200);
      expect((await admin('POST', `/collections/${deals}/resources`, { resources: [ids.pl_deals, ids.pl_offers] })).statusCode).toBe(200);
      await makeReady(piet, ids.pl_deals, 'pl_deals_id');
      expect((await piet('POST', `/resources/${ids.pl_deals}/publication`)).statusCode).toBe(200);
    });

    it('shows a User only theirs, every public Collection too, or all of the catalogue (catalogue.see, DEC-PL-02, EC-PL-02)', async () => {
      const tess = await user('Tess', [PLANNING], 'businessAnalyst', see('theirs'));
      const paul = await user('Paul', [PLANNING]);
      const alma = await user('Alma', [], 'businessAnalyst', see('all'));
      const piet = await user('Piet', [PARTNERS]);
      const named = async (as: typeof paul) => ((await as('GET', '/collections')).json().collections as { name: string }[]).map((one) => one.name).filter((name) => name.startsWith('PL '));
      expect(await named(tess)).toEqual(['PL Plans']);
      expect(await named(paul)).toEqual(['PL Deals', 'PL Plans']);
      expect(await named(alma)).toEqual(['PL Deals', 'PL Plans', 'PL Secrets']);
      expect((await tess('GET', `/collections/${deals}`)).statusCode).toBe(404);

      // Published in a public Collection: not for who sees only theirs.
      expect((await tess('GET', `/resources/${ids.pl_deals}`)).statusCode).toBe(404);
      expect((await paul('GET', `/resources/${ids.pl_deals}`)).statusCode).toBe(200);
      // Not published, or without a Collection: for who sees all, which is neither managing nor describing it.
      expect((await paul('GET', `/resources/${ids.pl_offers}`)).statusCode).toBe(404);
      expect((await alma('GET', `/resources/${ids.pl_offers}`)).json().resource).toMatchObject({ name: 'pl_offers', canEdit: false, canPublish: false, canDeprecate: false });
      expect((await alma('GET', `/collections/${deals}/resources`)).json().resources.map((resource: { name: string }) => resource.name)).toEqual(['pl_deals', 'pl_offers']);
      expect((await paul('GET', `/collections/${deals}/resources`)).json().resources.map((resource: { name: string }) => resource.name)).toEqual(['pl_deals']);
      expect((await alma('GET', `/resources/${ids.pl_waiting}`)).statusCode).toBe(200);
      expect((await alma('GET', '/resources?collection=none')).json().resources.map((resource: { name: string }) => resource.name)).toContain('pl_waiting');
      const refused = await paul('GET', '/resources?collection=none');
      expect(refused.statusCode).toBe(403);
      expect(refused.json()).toMatchObject({ error: 'forbidden', permission: 'catalogue.see' });

      // The search of Collections finds only what they see.
      const found = async (as: typeof paul) => ((await as('GET', '/search?question=partners')).json().collections as { id: string }[]).map((one) => one.id);
      expect(await found(tess)).not.toContain(deals);
      expect(await found(paul)).toContain(deals);

      // The Messages on what they do not see are not found, as the object itself (FR-CV-05, EC-PL-02).
      const asked = (await piet('POST', '/messages', { subjectKind: 'collection', subjectId: deals, kind: 'question', text: 'Who uses the deals?' })).json().message;
      expect((await tess('GET', `/messages/${asked.id}`)).statusCode).toBe(404);
      expect((await tess('GET', '/messages?view=everything')).json().messages.map((message: { id: string }) => message.id)).not.toContain(asked.id);
      expect((await paul('GET', `/messages/${asked.id}`)).statusCode).toBe(200);
      const secret = (await piet('POST', '/messages', { subjectKind: 'collection', subjectId: secrets, kind: 'remark', text: 'Only ours.' })).json().message;
      expect((await paul('GET', `/messages/${secret.id}`)).statusCode).toBe(404);
      expect((await alma('GET', `/messages/${secret.id}`)).statusCode).toBe(200);
    });

    it('lets a User make a Collection for their own group or any, and manage theirs or every one (collections.make, collections.manage)', async () => {
      const lena = await user('Lena', [PLANNING], 'lensUser');
      const made = await lena('POST', '/collections', { name: 'PL Lenses', description: 'No.', icon: 'coins', ownerUnit: PLANNING.id });
      expect(made.statusCode).toBe(403);
      expect(made.json()).toMatchObject({ error: 'forbidden', permission: 'collections.make' });
      expect((await lena('GET', `/collections/${plans}`)).json()).toMatchObject({ canManage: false, owned: true });
      expect((await lena('PATCH', `/collections/${plans}`, { description: 'Mine.' })).json()).toMatchObject({ permission: 'collections.manage' });
      expect((await lena('POST', `/collections/${plans}/folders`, { name: 'Mine' })).json()).toMatchObject({ permission: 'collections.manage' });

      const gus = await user('Gus', [PLANNING], 'businessAnalyst', { 'collections.make': { on: true, values: { ownerUnit: 'any' } } });
      const forSales = await gus('POST', '/collections', { name: 'PL For sales', description: 'For sales.', icon: 'storefront', ownerUnit: SALES.id, visibility: 'public' });
      expect(forSales.json()).toMatchObject({ ownerUnit: SALES, canManage: false, owned: false });
      const eve = await user('Eve', [], 'businessAnalyst', { 'collections.manage': every });
      expect((await eve('PATCH', `/collections/${forSales.json().id}`, { description: 'Every lead of sales.' })).json()).toMatchObject({ description: 'Every lead of sales.', canManage: true });
    });

    it('lets a User describe a Resource attribute by attribute, on theirs or on every one (resources.describe, DEC-PL-03)', async () => {
      const pia = await user('Pia', [PLANNING], 'businessAnalyst', { 'resources.describe': { on: true, values: { reach: 'theirs', attributes: ['pitfalls', 'keyFields'] } } });
      expect((await pia('GET', `/resources/${ids.pl_plans}`)).json().resource).toMatchObject({
        canEdit: true,
        canDescribe: { description: false, behaviour: false, pitfalls: true, availableSince: false, gaps: false, keyFields: true, entityMapping: false },
        canPublish: true,
        canDeprecate: true,
        canAssign: false,
      });
      expect((await pia('PATCH', `/resources/${ids.pl_plans}`, { pitfalls: 'Weeks overlap, in March.' })).statusCode).toBe(200);
      const refused = await pia('PATCH', `/resources/${ids.pl_plans}`, { businessDescription: 'Plans per week.' });
      expect(refused.statusCode).toBe(403);
      expect(refused.json()).toMatchObject({ error: 'forbidden', permission: 'resources.describe', attribute: 'description' });
      // Another attribute sent as it is changes nothing and needs nothing; changed, it stops the whole change.
      expect((await pia('PATCH', `/resources/${ids.pl_plans}`, { intendedUse: '', keyFields: ['pl_plans_id'] })).statusCode).toBe(200);
      expect((await pia('PATCH', `/resources/${ids.pl_plans}`, { intendedUse: 'Planning.', keyFields: [] })).json()).toMatchObject({ attribute: 'behaviour' });
      expect((await pia('GET', `/resources/${ids.pl_plans}`)).json().resource.card).toMatchObject({ intendedUse: '', keyFields: ['pl_plans_id'], pitfalls: 'Weeks overlap, in March.' });
      // The Business Descriptions of the fields and marking changes seen are the description; the Notes their own.
      expect((await pia('PUT', `/resources/${ids.pl_plans}/fields`, { fields: [{ name: 'pl_plans_id', businessDescription: 'One plan.' }] })).json()).toMatchObject({ attribute: 'description' });
      expect((await pia('POST', `/resources/${ids.pl_plans}/changes/seen`)).json()).toMatchObject({ attribute: 'description' });
      expect((await pia('POST', `/resources/${ids.pl_plans}/notes`, { type: 'gap', title: 'No plans before 2025.' })).json()).toMatchObject({ attribute: 'gaps' });

      // A Business analyst describes every attribute of theirs but the Entity mapping, and nothing of others.
      const paul = await user('Paul', [PLANNING]);
      expect((await paul('GET', `/resources/${ids.pl_plans}`)).json().resource.canDescribe).toEqual({
        description: true,
        behaviour: true,
        pitfalls: true,
        availableSince: true,
        gaps: true,
        keyFields: true,
        entityMapping: false,
      });
      expect((await paul('PATCH', `/resources/${ids.pl_plans}`, { businessDescription: 'Plans per week.' })).statusCode).toBe(200);
      expect((await paul('PATCH', `/resources/${ids.pl_deals}`, { pitfalls: 'Mine.' })).json()).toMatchObject({ permission: 'resources.describe' });
      expect((await paul('GET', `/resources/${ids.pl_deals}`)).json().resource).toMatchObject({ canEdit: false, canPublish: false, canDeprecate: false });
      // With every Resource in reach, also those of other Owner Units.
      const ines = await user('Ines', [], 'businessAnalyst', { 'resources.describe': { on: true, values: { reach: 'every', attributes: ['gaps'] } } });
      expect((await ines('POST', `/resources/${ids.pl_deals}/notes`, { type: 'gap', title: 'No deals in August.' })).statusCode).toBe(201);
      expect((await ines('PATCH', `/resources/${ids.pl_deals}`, { pitfalls: 'Hers.' })).json()).toMatchObject({ attribute: 'pitfalls' });
    });

    it('splits Edit relations: the grain is the work of a Data Admin, the mappings the Entity mapping (resources.assign, DEC-PL-03)', async () => {
      const admin = await user('Ada', [], 'admin');
      const mona = await user('Mona', [PLANNING], 'businessAnalyst', { 'resources.describe': { on: true, values: { reach: 'theirs', attributes: ['entityMapping'] } } });
      const current = (await admin('GET', `/resources/${ids.pl_plans}`)).json().resource.details;
      const mapping = { field: 'pl_plans_id', kind: 'is', relationType: null, identity: 'plan.planId', subject: null, origin: 'here', inDomainModel: false };
      const mapped = await mona('PUT', `/resources/${ids.pl_plans}/details`, { ...current, mappings: [mapping] });
      expect(mapped.statusCode).toBe(200);
      expect(mapped.json().resource.details.mappings).toEqual([mapping]);
      const regrained = await mona('PUT', `/resources/${ids.pl_plans}/details`, { ...current, mappings: [mapping], grain: ['pl_plans_id'] });
      expect(regrained.statusCode).toBe(403);
      expect(regrained.json()).toMatchObject({ error: 'forbidden', permission: 'resources.assign' });
      // A Business analyst does neither; an Admin both, and adds, moves and removes Resources, which others may not.
      const paul = await user('Paul', [PLANNING]);
      expect((await paul('PUT', `/resources/${ids.pl_plans}/details`, current)).json()).toMatchObject({ permission: 'resources.assign' });
      expect((await paul('PUT', `/resources/${ids.pl_waiting}/collection`, { collectionId: plans })).json()).toMatchObject({ permission: 'resources.assign' });
      // The work of a Data Admin leaves its model type with every field it asks for (FR-CO-44); the mappings alone did not need to.
      const untyped = await admin('PUT', `/resources/${ids.pl_plans}/details`, { ...current, grain: ['pl_plans_id'], grainSentence: 'one plan' });
      expect(untyped.json()).toEqual({ error: 'invalid_request', message: 'pl_plans: it has no model type yet.' });
      const regrouped = await admin('PUT', `/resources/${ids.pl_plans}/details`, { ...current, grain: ['pl_plans_id'], grainSentence: 'one plan', modelType: 'other' });
      expect(regrouped.json().resource.details).toMatchObject({ grain: ['pl_plans_id'], grainSentence: 'one plan', modelType: 'other', mappings: [] });
    });

    it('lets only the Owner publish, with resources.publish, also in Admin; and deprecate as far as it reaches (DEC-PL-06)', async () => {
      const admin = await user('Ada', [], 'admin');
      expect((await admin('GET', `/resources/${ids.pl_drafts}`)).json().resource).toMatchObject({ canPublish: false, canEdit: true, canDeprecate: true, canAssign: true });
      const refused = await admin('POST', `/resources/${ids.pl_drafts}/publication`);
      expect(refused.statusCode).toBe(403);
      expect(refused.json()).toMatchObject({ error: 'forbidden', permission: 'resources.publish' });
      const wim = await user('Wim', [PLANNING], 'businessAnalyst', { 'resources.publish': { on: false, values: {} } });
      expect((await wim('POST', `/resources/${ids.pl_drafts}/publication`)).json()).toMatchObject({ permission: 'resources.publish' });
      // An Admin of the Owner Unit publishes it, in their own name.
      const olaf = await user('Olaf', [PLANNING], 'admin');
      await makeReady(olaf, ids.pl_drafts, 'pl_drafts_id');
      expect((await olaf('POST', `/resources/${ids.pl_drafts}/publication`)).json().resource).toMatchObject({ published: true, publication: { publishedBy: 'Olaf' }, canPublish: true });

      // Deprecating: theirs for a Business analyst, every one with every in reach.
      const paul = await user('Paul', [PLANNING]);
      expect((await paul('PUT', `/resources/${ids.pl_deals}/deprecation`, { reason: 'Old.' })).json()).toMatchObject({ permission: 'resources.deprecate' });
      const dora = await user('Dora', [], 'businessAnalyst', { 'resources.deprecate': every });
      expect((await dora('PUT', `/resources/${ids.pl_deals}/deprecation`, { reason: 'Use the offers.' })).json().resource).toMatchObject({ deprecated: true, canDeprecate: true });
      expect((await dora('DELETE', `/resources/${ids.pl_deals}/deprecation`)).json().resource.deprecated).toBe(false);
    });

    it('lets a User write the kinds their group allows, reply to and close others as far as it reaches, and always handle their own (DEC-PL-04)', async () => {
      const lena = await user('Lena', [PLANNING], 'lensUser');
      const paul = await user('Paul', [PLANNING]);
      const piet = await user('Piet', [PARTNERS]);
      // A Lens user asks and signals, but writes no Remark.
      expect((await lena('GET', `/messages/on/collection/${deals}`)).json().kinds).toEqual(['question']);
      expect((await paul('GET', `/messages/on/collection/${deals}`)).json().kinds).toEqual(['question', 'remark']);
      const remark = await lena('POST', '/messages', { subjectKind: 'collection', subjectId: deals, kind: 'remark', text: 'Nice.' });
      expect(remark.statusCode).toBe(403);
      expect(remark.json()).toMatchObject({ error: 'forbidden', permission: 'messages.write' });
      const own = (await lena('POST', '/messages', { subjectKind: 'collection', subjectId: deals, kind: 'question', text: 'Since when?' })).json().message;
      expect(own).toMatchObject({ state: 'open', mayReply: true, mayClose: true });

      // The Messages of others they neither answer nor close; their own, always.
      const others = (await paul('POST', '/messages', { subjectKind: 'collection', subjectId: deals, kind: 'question', text: 'Who owns this?' })).json().message;
      expect((await lena('GET', `/messages/${others.id}`)).json().message).toMatchObject({ mayReply: false, mayClose: false });
      expect((await lena('POST', `/messages/${others.id}/replies`, { text: 'Me too.' })).json()).toMatchObject({ error: 'forbidden', permission: 'messages.reply' });
      expect((await lena('POST', `/messages/${others.id}/close`, {})).json()).toMatchObject({ error: 'forbidden', permission: 'messages.close' });
      expect((await lena('POST', `/messages/${own.id}/replies`, { text: 'For the plan.' })).statusCode).toBe(201);
      expect((await lena('POST', `/messages/${own.id}/close`, {})).json().message.state).toBe('closed');

      // A Business analyst replies on every asset, and closes only on those in their control: here, Partners'.
      expect((await paul('GET', `/messages/${own.id}`)).json().message).toMatchObject({ mayReply: true, mayClose: false });
      expect((await paul('POST', `/messages/${own.id}/replies`, { text: 'Since March.' })).statusCode).toBe(201);
      expect((await paul('POST', `/messages/${own.id}/reopen`)).json()).toMatchObject({ permission: 'messages.close' });
      expect((await piet('POST', `/messages/${own.id}/reopen`)).json().message.state).toBe('open');
      // Close with every asset in reach; reply only on the assets in their control.
      const cleo = await user('Cleo', [], 'businessAnalyst', { 'messages.close': every });
      expect((await cleo('POST', `/messages/${others.id}/close`, {})).json().message.state).toBe('closed');
      const nora = await user('Nora', [PLANNING], 'businessAnalyst', { 'messages.reply': theirs });
      expect((await nora('POST', `/messages/${others.id}/replies`, { text: 'Not mine.' })).json()).toMatchObject({ permission: 'messages.reply' });
      const onPlans = (await paul('POST', '/messages', { subjectKind: 'collection', subjectId: plans, kind: 'remark', text: 'Plans move weekly.' })).json().message;
      expect((await nora('POST', `/messages/${onPlans.id}/replies`, { text: 'Indeed.' })).statusCode).toBe(201);
    });

    it('lets who has requests.decide decide on a Request and see everyone\'s, and nobody else (FR-PL-15)', async () => {
      const karl = await user('Karl', [PLANNING]);
      const dana = await user('Dana', [PLANNING], 'businessAnalyst', { 'requests.decide': { on: true, values: {} } });
      const abe = await user('Abe', [], 'admin', { 'requests.decide': { on: false, values: {} } });
      const query = '8e1f3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d';
      const sent = (await karl('POST', '/requests', { type: 'MSG-QRY-01', subjectId: query, subject: 'All plans', reads: 4_800_000_000, threshold: 1_000_000_000, text: '' })).json().request;
      expect((await dana('GET', `/requests?subjectKind=query&subjectId=${query}`)).json().requests).toHaveLength(1);
      expect((await abe('GET', `/requests?subjectKind=query&subjectId=${query}`)).json().requests).toEqual([]);
      expect((await karl('GET', `/requests?subjectKind=query&subjectId=${query}`)).json().requests).toHaveLength(1);
      const refused = await abe('POST', `/messages/${sent.id}/decision`, { outcome: 'accepted' });
      expect(refused.statusCode).toBe(403);
      expect(refused.json()).toMatchObject({ error: 'forbidden', permission: 'requests.decide' });
      expect((await karl('POST', `/messages/${sent.id}/decision`, { outcome: 'accepted' })).json()).toMatchObject({ permission: 'requests.decide' });
      const decided = await dana('POST', `/messages/${sent.id}/decision`, { outcome: 'accepted', text: 'Once.' });
      expect(decided.json().message).toMatchObject({ state: 'accepted', replies: [{ kind: 'decision', writer: { name: 'Dana' } }] });
    });

    it('puts what identity tells about a User to that User alone, and to the Data Team (FR-PL-12, EC-PL-03, FR-PL-16, MSG-USR-01, MSG-USR-02, MSG-USR-03)', async () => {
      const notice = (payload: object, token = 'identity-token') =>
        app.inject({ method: 'POST', url: '/internal/users/notices', headers: { authorization: `Bearer ${token}` }, payload });
      const mo = await user('Mo', [PLANNING]);
      const admin = await user('Ada', [], 'admin');
      const moved = { type: 'MSG-USR-01', userId: 'u-Mo', actor: 'Ada', from: 'Lens user', to: 'Business analyst', gains: ['Make and run queries'], losses: [], deleted: false };
      expect((await notice(moved, 'query-token')).statusCode).toBe(401);
      expect((await mo('POST', '/internal/users/notices', moved)).statusCode).toBe(401);
      expect((await notice({ ...moved, gains: 'everything' })).statusCode).toBe(400);
      expect((await notice({ ...moved, deleted: 'no' })).statusCode).toBe(400);
      expect((await notice({ ...moved, to: '' })).statusCode).toBe(400);
      expect((await notice({ type: 'MSG-USR-02', userId: 'u-Mo' })).statusCode).toBe(400);
      expect((await notice({ type: 'MSG-USR-09', userId: 'u-Mo', name: 'Mo' })).statusCode).toBe(400);
      expect((await notice({ type: 'MSG-USR-03', userId: 'u-Mo', name: 'Mo' })).statusCode).toBe(400);
      expect((await notice({ type: 'MSG-USR-03', userId: 'u-Mo', name: 'Mo', email: 'mo@immoscoop.be', group: '' })).statusCode).toBe(400);

      const told = await notice(moved);
      expect(told.statusCode).toBe(201);
      const id = told.json().id as string;
      const forMo = (await mo('GET', '/messages?view=forYou')).json().messages.find((message: { id: string }) => message.id === id);
      expect(forMo).toMatchObject({
        type: 'MSG-USR-01',
        kind: 'dataHub',
        writer: null,
        subject: { kind: 'user', id: 'u-Mo', exists: true },
        params: { actor: 'Ada', from: 'Lens user', to: 'Business analyst', deleted: 'no', gained: '1' },
        mayReply: false,
        mayClose: false,
      });
      expect(JSON.parse(forMo.params.gains)).toEqual([{ line: 'Make and run queries' }]);
      expect(JSON.parse(forMo.params.losses)).toEqual([]);
      // Nobody else sees it, an Admin neither; nobody replies to what Data Hub tells.
      expect((await admin('GET', `/messages/${id}`)).statusCode).toBe(404);
      expect((await admin('GET', '/messages?view=everything')).json().messages.map((message: { id: string }) => message.id)).not.toContain(id);
      expect((await mo('POST', `/messages/${id}/replies`, { text: 'Thanks.' })).statusCode).toBe(409);

      const back = await notice({ type: 'MSG-USR-02', userId: 'u-Mo', name: 'Mo' });
      expect(back.statusCode).toBe(201);
      const forTeam = (await admin('GET', '/messages?view=forYou')).json().messages.find((message: { id: string }) => message.id === back.json().id);
      expect(forTeam).toMatchObject({ type: 'MSG-USR-02', subject: { kind: 'user', id: 'u-Mo', name: 'Mo' } });
      expect((await (await user('Paul', [PLANNING]))('GET', `/messages/${back.json().id}`)).statusCode).toBe(404);
      expect((await mo('GET', `/messages/${back.json().id}`)).statusCode).toBe(200);

      // A new User: for the Data Team, who opens them on Users; the new User does not see it (FR-PL-16).
      const fresh = await notice({ type: 'MSG-USR-03', userId: 'u-Mo', name: 'Mo', email: 'mo@immoscoop.be', group: 'Lens user' });
      expect(fresh.statusCode).toBe(201);
      const forAdmin = (await admin('GET', '/messages?view=forYou')).json().messages.find((message: { id: string }) => message.id === fresh.json().id);
      expect(forAdmin).toMatchObject({
        type: 'MSG-USR-03',
        kind: 'dataHub',
        writer: null,
        subject: { kind: 'user', id: 'u-Mo', name: 'Mo', exists: true },
        params: { email: 'mo@immoscoop.be', group: 'Lens user' },
        mayReply: false,
      });
      expect((await mo('GET', `/messages/${fresh.json().id}`)).statusCode).toBe(404);
      expect((await mo('GET', '/messages?view=everything')).json().messages.map((message: { id: string }) => message.id)).not.toContain(fresh.json().id);
      expect((await (await user('Paul', [PLANNING]))('GET', `/messages/${fresh.json().id}`)).statusCode).toBe(404);
    });

    it('puts what query tells about a Project to the colleague it is about alone (FR-SR-65, FR-SR-66, MSG-QRY-03 to MSG-QRY-05)', async () => {
      const notice = (payload: object, token = 'query-token') =>
        app.inject({ method: 'POST', url: '/internal/projects/notices', headers: { authorization: `Bearer ${token}` }, payload });
      const mo = await user('Mo', [PLANNING]);
      const paul = await user('Paul', [PLANNING]);
      const projectId = '7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d';
      const shared = { type: 'MSG-QRY-03', recipient: { id: 'u-Mo', name: 'Mo' }, projectId, project: 'Credit leads Q4', actor: 'Paul', queries: 3, canRun: false };
      expect((await notice(shared, 'identity-token')).statusCode).toBe(401);
      expect((await paul('POST', '/internal/projects/notices', shared)).statusCode).toBe(401);
      expect((await notice({ ...shared, type: 'MSG-QRY-02' })).statusCode).toBe(400);
      expect((await notice({ ...shared, recipient: { id: 'u-Mo' } })).statusCode).toBe(400);
      expect((await notice({ ...shared, projectId: 'p-1' })).statusCode).toBe(400);
      expect((await notice({ ...shared, canRun: 'no' })).statusCode).toBe(400);
      expect((await notice({ ...shared, queries: -1 })).statusCode).toBe(400);

      const told = await notice(shared);
      expect(told.statusCode).toBe(201);
      const id = told.json().message.id as string;
      const forMo = (await mo('GET', '/messages?view=forYou')).json().messages.find((message: { id: string }) => message.id === id);
      expect(forMo).toMatchObject({
        type: 'MSG-QRY-03',
        kind: 'dataHub',
        writer: null,
        subject: { kind: 'user', id: 'u-Mo', exists: true },
        params: { actor: 'Paul', project: 'Credit leads Q4', projectId, queries: '3', canRun: 'no' },
        mayReply: false,
      });
      // Only Mo sees it, not who shared the Project with him.
      expect((await paul('GET', `/messages/${id}`)).statusCode).toBe(404);

      const out = await notice({ type: 'MSG-QRY-04', recipient: { id: 'u-Mo', name: 'Mo' }, projectId, project: 'Credit leads Q4', actor: 'Paul' });
      expect(out.statusCode).toBe(201);
      expect((await mo('GET', `/messages/${out.json().message.id}`)).statusCode).toBe(200);

      const deleted = { type: 'MSG-QRY-05', recipient: { id: 'u-Mo', name: 'Mo' }, projectId, project: 'Credit leads Q4', actor: 'Paul', mine: 2, reason: 'The quarter is closed.' };
      expect((await notice({ ...deleted, mine: undefined })).statusCode).toBe(400);
      expect((await notice({ ...deleted, reason: 'x'.repeat(501) })).statusCode).toBe(400);
      const gone = await notice(deleted);
      expect(gone.statusCode).toBe(201);
      const lost = (await mo('GET', `/messages/${gone.json().message.id}`)).json();
      expect(JSON.stringify(lost)).toContain('The quarter is closed.');
      expect(JSON.stringify(lost)).toContain('"mine":"2"');
    });
  });

  it('lets who may manage the Clearances of a Collection change who sees it, and nobody else (FR-PL-25, DEC-PL-27)', async () => {
    const an = await user('An', [DIGIKOM]);
    const lu = await user('Lu', [DIGIKOM], 'lensUser');
    const bo = await user('Bo', [SALES]);
    const created = await an('POST', '/collections', { name: 'Who sees', description: 'Clearance.', icon: 'coins', ownerUnit: DIGIKOM.id });
    const id = created.json().id;

    const refused = await lu('GET', `/collections/${id}/clearance`);
    expect(refused.statusCode).toBe(403);
    expect(refused.json()).toMatchObject({ error: 'forbidden', permission: 'clearances.manage' });
    expect((await bo('GET', `/collections/${id}/clearance`)).statusCode).toBe(404);

    const state = await an('GET', `/collections/${id}/clearance`);
    expect(state.statusCode).toBe(200);
    expect(state.json().clearances.map((one: { name: string }) => one.name)).toEqual(['owner', 'datateam']);
    expect(state.json().collection.startedAt).toBeNull();

    const line = { kind: 'grant', resources: { every: true }, fields: { every: true, except: [{ personal: true }] }, form: 'view' };
    expect((await an('POST', `/collections/${id}/clearances`, { name: 'sales', holders: [{ group: SALES.id }], lines: [line], extra: 1 })).json().error).toBe('invalid_request');
    expect((await an('POST', `/collections/${id}/clearances`, { name: 'sales', holders: [{ group: SALES.id }], lines: [{ kind: 'allow' }] })).json().message).toBe('Line 1: A line is a grant, a block or totals.');
    expect((await lu('POST', `/collections/${id}/clearances`, { name: 'sales', holders: [{ group: SALES.id }], lines: [line] })).statusCode).toBe(403);
    const made = await an('POST', `/collections/${id}/clearances`, { name: 'sales', description: 'Sales sees the rest.', holders: [{ group: SALES.id }], lines: [line] });
    expect(made.statusCode).toBe(201);
    expect(made.json().clearance).toMatchObject({ name: 'sales', fullName: 'who-sees.sales', holders: [{ group: SALES.id }] });
    expect((await an('POST', `/collections/${id}/clearances`, { name: 'sales', holders: [], lines: [] })).statusCode).toBe(409);
    const clearanceId = made.json().clearance.id;
    expect((await an('PATCH', `/collections/${id}/clearances/${clearanceId}`, { name: 'sales-be' })).json().clearance.fullName).toBe('who-sees.sales-be');
    expect((await an('PATCH', `/collections/${id}/clearances/${clearanceId}`, {})).statusCode).toBe(400);

    // Its History, from the Log, under every name it had (DEC-PL-35).
    const history = await an('GET', `/collections/${id}/clearances/${clearanceId}/history`);
    expect(history.statusCode).toBe(200);
    expect(history.json().entries.map((entry: { logId: string; text: string }) => [entry.logId, entry.text])).toEqual([
      ['COL-019', 'Clearance who-sees.sales renamed to who-sees.sales-be by An'],
      ['COL-016', 'Clearance who-sees.sales made by An'],
    ]);
    expect((await lu('GET', `/collections/${id}/clearances/${clearanceId}/history`)).statusCode).toBe(403);
    expect((await an('GET', `/collections/${id}/clearances/00000000-0000-4000-8000-000000000000/history`)).statusCode).toBe(404);
    expect((await an('GET', `/collections/${id}/classifications/common/history`)).json()).toEqual({ entries: [] });
    expect((await an('GET', `/collections/${id}/classifications/nothing/history`)).statusCode).toBe(404);

    // Who joined or left the Groups that hold its Clearances (FR-PL-30); a Group that holds none is left out.
    const moved = await an('GET', `/collections/${id}/clearance/movements`);
    expect(moved.statusCode).toBe(200);
    expect(moved.json().movements).toEqual([
      { group: SALES.id, at: '2026-12-09T10:00:00.000Z', kind: 'joined', person: { id: 'u-Bo', name: 'Bo' }, by: 'Sam Example', clearances: [{ id: clearanceId, fullName: 'who-sees.sales-be' }], personal: false },
    ]);
    expect(moved.json().newUsers).toEqual([]);
    expect(Date.parse(moved.json().since)).toBeLessThan(Date.now() - 89 * 86_400_000);
    expect((await lu('GET', `/collections/${id}/clearance/movements`)).statusCode).toBe(403);
    identityDown = true;
    try {
      expect((await an('GET', `/collections/${id}/clearance/movements`)).statusCode).toBe(503);
    } finally {
      identityDown = false;
    }

    const tested = await an('POST', `/collections/${id}/clearance/test`, { runner: { groups: [SALES.id] } });
    expect(tested.statusCode).toBe(200);
    expect(tested.json()).toEqual({ resources: [], held: ['who-sees.sales-be'], through: [SALES.id] });
    expect((await an('POST', `/collections/${id}/clearance/test`, { runner: 'Bo' })).statusCode).toBe(400);
    // From one User, by their ID alone: catalogue asks identity for their Groups, and never shows them (DEC-PL-35).
    const asBo = await an('POST', `/collections/${id}/clearance/test`, { runner: { user: 'u-Bo' } });
    expect(asBo.json()).toEqual({ resources: [], held: ['who-sees.sales-be'], through: [SALES.id], user: { id: 'u-Bo', name: 'Bo', active: true } });
    expect((await an('POST', `/collections/${id}/clearance/test`, { runner: { user: 'u-Dirk' } })).json()).toMatchObject({ held: ['who-sees.datateam'], through: ['.datateam'] });
    expect((await an('POST', `/collections/${id}/clearance/test`, { runner: { user: 'u-nobody' } })).json()).toMatchObject({ error: 'unknown_user' });
    expect((await lu('POST', `/collections/${id}/clearance/test`, { runner: { user: 'u-Bo' } })).statusCode).toBe(403);
    identityDown = true;
    try {
      expect((await an('POST', `/collections/${id}/clearance/test`, { runner: { user: 'u-Bo' } })).statusCode).toBe(503);
    } finally {
      identityDown = false;
    }

    // Opening personal data to its holders tells the Data Team, never who opened it (DEC-PL-15, MSG-COL-02).
    const dirk = await user('Dirk', [], 'admin');
    const personal = { kind: 'grant', resources: { every: true }, fields: { only: [{ personal: true }] }, form: 'masked' };
    expect((await an('PATCH', `/collections/${id}/clearances/${clearanceId}`, { lines: [line, personal] })).statusCode).toBe(200);
    const opened = async (who: typeof an) =>
      (await who('GET', '/messages?view=forYou')).json().messages.filter((message: { type: string; subject: { id: string } }) => message.type === 'MSG-COL-02' && message.subject.id === id);
    expect(await opened(dirk)).toEqual([expect.objectContaining({ params: expect.objectContaining({ clearance: 'who-sees.sales-be', classifications: 'personal-data', reach: 'holders', actor: 'An' }) })]);
    expect(await opened(an)).toEqual([]);
    expect((await an('DELETE', `/collections/${id}/clearances/${clearanceId}`)).statusCode).toBe(200);

    expect((await an('POST', `/collections/${id}/classifications`, { name: 'contact-details' })).json().message).toBe('Say whether a new Classification is personal data.');
    expect((await an('POST', `/collections/${id}/classifications`, { name: 'contact-details', personal: true, mask: 'stars' })).json().message).toMatch(/^The mask is one of/);
    const classification = await an('POST', `/collections/${id}/classifications`, { name: 'contact-details', personal: true, mask: 'lastTwo' });
    expect(classification.statusCode).toBe(201);
    expect(classification.json().classification).toMatchObject({ name: 'contact-details', fullName: 'who-sees.contact-details', personal: true, mask: 'lastTwo', hash: 'own' });
    expect((await an('PATCH', `/collections/${id}/classifications/contact-details`, { hash: 'linkable' })).json().classification.hash).toBe('linkable');
    expect((await an('DELETE', `/collections/${id}/classifications/common`)).statusCode).toBe(409);
    expect((await an('DELETE', `/collections/${id}/classifications/contact-details`)).statusCode).toBe(200);

    // Until Clearance starts, private and public are chosen as before; from then on, its Clearances say which (DEC-PL-14).
    expect((await an('GET', `/collections/${id}`)).json().clearanceStartedAt).toBeNull();
    expect((await an('PATCH', `/collections/${id}`, { visibility: 'public' })).json().visibility).toBe('public');
    await database.db.updateTable('collections').set({ clearanceStartedAt: new Date() }).where('id', '=', id).execute();
    const refusedVisibility = await an('PATCH', `/collections/${id}`, { visibility: 'private' });
    expect(refusedVisibility.statusCode).toBe(409);
    expect(refusedVisibility.json()).toMatchObject({ error: 'clearance_started', message: expect.stringContaining('All Users') });
    // The same value, as a form that sends every field, changes nothing and passes.
    expect((await an('PATCH', `/collections/${id}`, { visibility: 'public', description: 'Clearance, started.' })).json()).toMatchObject({ visibility: 'public', description: 'Clearance, started.' });

    const nowhere = '00000000-0000-4000-8000-000000000000';
    expect((await an('PUT', `/resources/${nowhere}/classifications`, { labels: [{ field: 'email', classification: null }] })).statusCode).toBe(404);
    expect((await an('PUT', `/resources/${nowhere}/classifications`, { labels: [] })).statusCode).toBe(400);
    expect((await an('POST', `/resources/${nowhere}/classifications/confirm`)).statusCode).toBe(404);
  });

  it('tells who is in a Group or manages it what its members get through it, and its manager what it changes for a colleague (FR-PL-34, TR-PL-25)', async () => {
    const an = await user('An', [DIGIKOM]);
    const sam = await user('Sam', [SALES]);
    const bo = await user('Bo', [SALES_BE]);
    const lu = await user('Lu', [DIGIKOM], 'lensUser');
    const dirk = await user('Dirk', [], 'admin');
    // One Resource of placeholder fields, published, in a private Collection of DigiKom.
    const payload = {
      projectId: '8484',
      projectName: 'gets',
      runId: '1',
      generatedAt: '2026-12-12T06:00:00Z',
      tables: [
        {
          key: 'immoscoop-dataplatform.dbt_marts.gets_leads',
          nodeId: 'model.gets.gets_leads',
          name: 'gets_leads',
          resourceType: 'model',
          description: '',
          exposures: ['datahub_gets_leads'],
          label: null,
          checksum: 'sum-gets-leads',
          columns: [
            { name: 'lead_id', position: 1, dataType: 'STRING', description: '' },
            { name: 'customer_email', position: 2, dataType: 'STRING', description: '' },
          ],
        },
      ],
    };
    expect((await app.inject({ method: 'POST', url: '/internal/resources', headers: { authorization: 'Bearer registry-id-token' }, payload })).statusCode).toBe(200);
    const leads = ((await dirk('GET', '/resources?collection=none')).json().resources as { id: string; name: string }[]).find((resource) => resource.name === 'gets_leads')!.id;
    const collection = (await an('POST', '/collections', { name: 'Gets leads', description: 'Leads.', icon: 'coins', ownerUnit: DIGIKOM.id })).json();
    expect((await dirk('PUT', `/resources/${leads}/collection`, { collectionId: collection.id })).statusCode).toBe(200);
    expect((await an('PUT', `/resources/${leads}/hidden-fields`, { show: ['lead_id', 'customer_email'] })).statusCode).toBe(200);
    await database.db.updateTable('resources').set({ publishedAt: new Date(), publishedBy: 'u-An' }).where('id', '=', leads).execute();
    const labels = [
      { field: 'lead_id', classification: 'common' },
      { field: 'customer_email', classification: 'personal-data' },
    ];
    expect((await an('PUT', `/resources/${leads}/classifications`, { labels })).statusCode).toBe(200);
    const lines = [{ kind: 'grant', resources: { every: true }, fields: { every: true }, form: 'view' }];
    const made = await an('POST', `/collections/${collection.id}/clearances`, { name: 'sales-be', description: 'Sales BE.', holders: [{ group: SALES_BE.id }], lines });
    expect(made.statusCode).toBe(201);
    const path = `/groups/${SALES_BE.id}/clearance`;

    // Until Clearance starts for the Collection, the Group holds nothing that counts.
    expect((await sam('GET', path)).json()).toEqual({ group: { id: SALES_BE.id, name: 'Sales BE', mayChange: true }, collections: [] });
    await database.db.updateTable('collections').set({ clearanceStartedAt: new Date() }).where('id', '=', collection.id).execute();

    // Sam manages Sales BE through Sales, and does not see the private Collection of DigiKom: it is named, not linked.
    const gets = await sam('GET', path);
    expect(gets.statusCode).toBe(200);
    expect(gets.json().collections).toEqual([
      {
        id: collection.id,
        name: 'Gets leads',
        ownerUnit: { id: DIGIKOM.id, name: 'DigiKom' },
        sees: false,
        clearances: [{ id: made.json().clearance.id, name: 'sales-be', fullName: 'gets-leads.sales-be', automatic: null, lines: [{ ...lines[0], rows: [] }], resources: 1, ceiling: false, personal: true }],
        resourceNames: {},
        rowFields: {},
      },
    ]);
    // Bo is in it: the same, read only; Lu is neither in it nor manages it.
    expect((await bo('GET', path)).json()).toMatchObject({ group: { mayChange: false }, collections: [{ id: collection.id }] });
    expect((await lu('GET', path)).statusCode).toBe(403);
    expect((await sam('GET', '/groups/g-nothing/clearance')).statusCode).toBe(404);

    // What it changes for colleagues, for its manager only.
    const changes = await sam('POST', `${path}/changes`, { emails: ['kim@example.com', 'new@example.com', 'bo@example.com', 'gone@example.com', 'dee@example.com'] });
    expect(changes.statusCode).toBe(200);
    const gained = { id: collection.id, seesWithout: false, seesWith: true, throughOther: false, dataTeam: false, changes: [
      { field: 'lead_id', personal: false, without: 'none', with: 'view', someRows: false, where: [] },
      { field: 'customer_email', personal: true, without: 'none', with: 'view', someRows: false, where: [] },
    ] };
    expect(changes.json().people).toEqual([
      // Kim is in DigiKom, its Owner Unit, which already gives it all through `.owner`: never named.
      { email: 'kim@example.com', name: 'Kim', signedIn: true, active: true, collections: [{ id: collection.id, seesWithout: true, seesWith: true, throughOther: true, dataTeam: false, changes: [] }] },
      { email: 'new@example.com', name: 'new@example.com', signedIn: false, active: true, collections: [gained] },
      // Bo is in it: taking them out takes the same away.
      { email: 'bo@example.com', name: 'Bo', signedIn: true, active: true, collections: [gained] },
      { email: 'gone@example.com', name: 'Gone', signedIn: true, active: false, collections: [] },
      // Dee is a Data Admin, who gets everything through `.datateam`: said as Data Team (DEC-UX-461).
      { email: 'dee@example.com', name: 'Dee', signedIn: true, active: true, collections: [{ id: collection.id, seesWithout: true, seesWith: true, throughOther: true, dataTeam: true, changes: [] }] },
    ]);
    expect((await bo('POST', `${path}/changes`, { emails: ['kim@example.com'] })).statusCode).toBe(403);
    expect((await sam('POST', `${path}/changes`, { emails: [] })).statusCode).toBe(400);
    expect((await sam('POST', `${path}/changes`, { emails: Array.from({ length: 21 }, (_, index) => `c${index}@example.com`) })).statusCode).toBe(400);
    identityDown = true;
    try {
      expect((await sam('GET', path)).statusCode).toBe(503);
      expect((await sam('POST', `${path}/changes`, { emails: ['kim@example.com'] })).statusCode).toBe(503);
    } finally {
      identityDown = false;
    }
  });

  it('answers 503 rather than guess when identity cannot tell the groups', async () => {
    const an = await user('An', [DIGIKOM]);
    identityDown = true;
    try {
      const response = await an('POST', '/collections', { name: 'Later', description: 'Later.', icon: 'binoculars', ownerUnit: DIGIKOM.id });
      expect(response.statusCode).toBe(503);
      expect(response.json().error).toBe('temporarily_unavailable');
    } finally {
      identityDown = false;
    }
  });
});
