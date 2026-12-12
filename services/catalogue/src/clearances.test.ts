import { randomBytes } from 'node:crypto';
import { startingPermissions } from '@datahub/contracts';
import type { Line, Runner } from '@datahub/contracts/clearance';
import { createDatabase, migrate, type Database } from '@datahub/db';
import { type Kysely, sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type Clearances, createClearances, DATA_TEAM_GROUP, runnerOf } from './clearances.js';
import { type Collections, createCollections, type Viewer } from './collections.js';
import type { CatalogueDatabase } from './database.js';
import { migrations } from './migrations/index.js';
import { createResources, type ExposedTable, type Resources } from './resources.js';

const url = process.env.DATAHUB_TEST_DATABASE_URL;
if (!url && process.env.CI) {
  throw new Error('DATAHUB_TEST_DATABASE_URL must be set in CI');
}

// Placeholder people and groups only.
const dirk: Viewer = { id: 'u-dt', name: 'Dirk', groups: [], permissions: startingPermissions('admin') };
const owner: Viewer = { id: 'u-owner', name: 'Olivia', groups: ['g-credit'], permissions: startingPermissions('businessAnalyst') };
const CREDIT = { id: 'g-credit', email: 'credit@example.com', name: 'Credit team' };

function table(name: string, columns: string[]): ExposedTable {
  return {
    key: `immoscoop-dataplatform.dbt_marts.${name}`,
    nodeId: `model.immoscoop_dataplatform_sql.${name}`,
    name,
    resourceType: 'model',
    description: `About ${name}.`,
    exposures: [`datahub_${name}`],
    label: null,
    checksum: `sum-${name}-${columns.join('-')}`,
    columns: columns.map((column, index) => ({ name: column, position: index + 1, dataType: 'STRING', description: '' })),
  };
}

const VIEW_EVERYTHING: Line = { kind: 'grant', resources: { every: true }, rows: [], fields: { every: true }, form: 'view' };

describe.skipIf(!url)('Clearance in Postgres (TR-PL-14)', () => {
  const schema = `catalogue_clearances_${randomBytes(4).toString('hex')}`;
  let database: Database<CatalogueDatabase>;
  let resources: Resources;
  let collections: Collections;
  let clearances: Clearances;
  let run = 0;

  beforeAll(async () => {
    database = createDatabase<CatalogueDatabase>({ connectionString: url }, schema);
    await migrate({ db: database.db as Kysely<unknown>, schema, migrations, serviceUser: 'postgres' });
    resources = createResources(database.db);
    collections = createCollections(database.db);
    clearances = createClearances(database.db, (id) => resources.lockedFields(id));
  });

  afterAll(async () => {
    await sql`drop schema if exists ${sql.id(schema)} cascade`.execute(database.db);
    await database.close();
  });

  /** A Collection with one Resource per table, its fields shown to colleagues, the first field its grain. */
  async function collectionWith(visibility: 'private' | 'public', ...tables: { name: string; columns: string[] }[]) {
    run += 1;
    const suffix = `${run}_${randomBytes(2).toString('hex')}`;
    const collection = await collections.create({ name: `Credit leads ${suffix}`, description: 'Leads.', icon: 'coins', ownerUnit: CREDIT, visibility }, dirk);
    const named = tables.map((one) => ({ ...one, name: `${one.name}_${suffix}` }));
    await resources.apply({ projectId: String(9000 + run), projectName: `project_${run}`, runId: '1', generatedAt: null, tables: named.map((one) => table(one.name, one.columns)) });
    const byName = Object.fromEntries((await resources.withoutCollection()).map((resource) => [resource.name, resource]));
    const ids: string[] = [];
    for (const one of named) {
      const resource = byName[one.name];
      if (!resource) throw new Error(`no Resource ${one.name}`);
      ids.push(resource.id);
      const [grain] = one.columns;
      const added = await resources.add([{ id: resource.id, details: { partition: null, clusterBy: [], partitionFilter: 'none', grain: grain ? [grain] : [], grainSentence: 'lead', modelType: 'other', typeFields: [], origins: {}, release: null, mappings: [] } }], collection, dirk);
      if (added.outcome !== 'added') throw new Error(`not added: ${JSON.stringify(added)}`);
      await resources.setHidden(resource.id, { hide: [], show: one.columns.slice(1) }, dirk);
    }
    return { collection, ids };
  }

  const log = async (collectionId: string) =>
    (await database.db.selectFrom('collectionLog').select(['logId', 'params']).where('collectionId', '=', collectionId).orderBy('at').orderBy('id').execute()).map((entry) => entry.logId);

  it('makes the fixed pair of Classifications and .owner and .datateam with the first read, once (DEC-PL-17, DEC-PL-19)', async () => {
    const { collection, ids } = await collectionWith('private', { name: 'leads', columns: ['lead_id', 'email', 'region'] });
    const state = await clearances.state(collection.id);
    expect(state?.classifications.map((one) => [one.name, one.personal, one.fixed])).toEqual([
      ['common', false, true],
      ['personal-data', true, true],
    ]);
    expect(state?.clearances.map((one) => [one.name, one.automatic, one.holders])).toEqual([
      ['owner', 'owner', [{ group: 'g-credit' }]],
      ['datateam', 'datateam', [{ group: DATA_TEAM_GROUP }]],
    ]);
    expect(state?.collection.startedAt).toBeNull();
    // Nobody labelled a field yet: Data Hub suggests, the grain is locked.
    expect(state?.resources[0]?.fields).toEqual([
      { field: 'lead_id', classification: null, labelled: false, suggestion: { classification: 'common', why: null }, locked: [{ reason: 'grain' }] },
      { field: 'email', classification: null, labelled: false, suggestion: { classification: 'personal-data', why: 'email' }, locked: [] },
      { field: 'region', classification: null, labelled: false, suggestion: { classification: 'common', why: null }, locked: [] },
    ]);
    await clearances.state(collection.id);
    expect((await clearances.state(collection.id))?.clearances).toHaveLength(2);
    expect(await clearances.collectionOfResource(ids[0] ?? '')).toBe(collection.id);
    expect(await clearances.collectionOfResource('not-a-uuid')).toBeUndefined();
    expect(await clearances.state('00000000-0000-4000-8000-000000000000')).toBeUndefined();
  });

  it('saves a Clearance only when its name and lines are right, and logs it (FR-PL-26, TR-PL-12)', async () => {
    const { collection, ids } = await collectionWith('private', { name: 'leads', columns: ['lead_id', 'email', 'region'] });
    const base = { forApplications: false, description: 'Sales in Belgium.', holders: [{ group: 'g-sales' }], lines: [VIEW_EVERYTHING] };
    expect(await clearances.create(collection.id, { ...base, name: 'Sales BE' }, owner)).toMatchObject({ outcome: 'invalid' });
    expect(await clearances.create(collection.id, { ...base, name: 'owner' }, owner)).toEqual({ outcome: 'name_taken' });
    expect(await clearances.create(collection.id, { ...base, name: 'crm', holders: [{ application: 'crm' }] }, owner)).toMatchObject({ outcome: 'invalid' });
    const rowsOnEvery: Line = { kind: 'grant', resources: { every: true }, rows: [{ field: 'region', operator: 'eq', values: ['BE'] }], fields: { every: true }, form: 'view' };
    expect(await clearances.create(collection.id, { ...base, name: 'sales-be', lines: [rowsOnEvery] }, owner)).toEqual({ outcome: 'problems', problems: [{ problem: 'rowsNeedOneResource', line: 0 }] });

    const onLeads: Line = { ...rowsOnEvery, resources: { resource: ids[0] ?? '' } };
    const made = await clearances.create(collection.id, { ...base, name: 'sales-be', lines: [onLeads] }, owner);
    expect(made).toMatchObject({ outcome: 'done', clearance: { name: 'sales-be', fullName: expect.stringMatching(/^credit-leads-.*\.sales-be$/), problems: [] } });
    expect(await clearances.create(collection.id, { ...base, name: 'sales-be' }, owner)).toEqual({ outcome: 'name_taken' });
    if (made.outcome !== 'done') throw new Error('not made');

    const renamed = await clearances.change(collection.id, made.clearance.id, { name: 'sales-belgium', description: 'Sales, Belgium.' }, owner);
    expect(renamed).toMatchObject({ outcome: 'done', clearance: { name: 'sales-belgium', description: 'Sales, Belgium.', updatedByName: 'Olivia' } });
    expect(await clearances.remove(collection.id, made.clearance.id, owner)).toMatchObject({ outcome: 'done' });
    expect((await clearances.state(collection.id))?.clearances.map((one) => one.name)).toEqual(['owner', 'datateam']);
    // A deleted name is free again.
    expect(await clearances.create(collection.id, { ...base, name: 'sales-be' }, owner)).toMatchObject({ outcome: 'done' });
    expect(await log(collection.id)).toEqual(expect.arrayContaining(['COL-016', 'COL-019', 'COL-020', 'COL-021']));
  });

  it('reads a line in totals kept with a period before as a line without one, and saves it so (DEC-UX-457)', async () => {
    const { collection, ids } = await collectionWith('private', { name: 'leads', columns: ['lead_id', 'region', 'created_at'] });
    const totals: Line = { kind: 'totals', resource: ids[0] ?? '', rows: [], k: 5, groupBy: ['region', 'created_at'], measures: [], filterOn: [] };
    const made = await clearances.create(collection.id, { name: 'marketing', forApplications: false, description: '', holders: [{ group: 'g-marketing' }], lines: [totals] }, owner);
    if (made.outcome !== 'done') throw new Error('not made');
    // As the API could keep it on 2026-12-12, before a line named no period of a date field.
    const kept = [{ ...totals, periods: [{ field: 'created_at', per: 'week' }] }];
    await database.db.updateTable('clearances').set({ lines: JSON.stringify(kept) }).where('id', '=', made.clearance.id).execute();
    const read = (await clearances.state(collection.id))?.clearances.find((one) => one.id === made.clearance.id);
    expect(read?.lines).toEqual([totals]);
    // The page sends the lines again as it read them: they save, and the period is gone from the row.
    expect(await clearances.change(collection.id, made.clearance.id, { lines: read?.lines ?? [] }, owner)).toMatchObject({ outcome: 'done', clearance: { lines: [totals] } });
    const stored = await database.db.selectFrom('clearances').select('lines').where('id', '=', made.clearance.id).executeTakeFirstOrThrow();
    expect(stored.lines).toEqual([totals]);
  });

  it('keeps .datateam fixed and .owner held by the Owner Unit (DEC-PL-17)', async () => {
    const { collection } = await collectionWith('private', { name: 'leads', columns: ['lead_id', 'email'] });
    const state = await clearances.state(collection.id);
    const ownerId = state?.clearances.find((one) => one.automatic === 'owner')?.id ?? '';
    const dataTeamId = state?.clearances.find((one) => one.automatic === 'datateam')?.id ?? '';
    expect(await clearances.change(collection.id, dataTeamId, { lines: [] }, owner)).toMatchObject({ outcome: 'locked' });
    expect(await clearances.remove(collection.id, dataTeamId, owner)).toMatchObject({ outcome: 'locked' });
    expect(await clearances.remove(collection.id, ownerId, owner)).toMatchObject({ outcome: 'locked' });
    expect(await clearances.change(collection.id, ownerId, { name: 'mine' }, owner)).toMatchObject({ outcome: 'locked' });
    const narrowed: Line = { kind: 'grant', resources: { every: true }, rows: [], fields: { every: true, except: [{ personal: true }] }, form: 'view' };
    expect(await clearances.change(collection.id, ownerId, { lines: [narrowed] }, owner)).toMatchObject({ outcome: 'done', clearance: { lines: [narrowed], holders: [{ group: 'g-credit' }] } });
  });

  it('renames a Classification in its labels and lines, and deletes it only when empty (DEC-PL-26, EC-PL-08)', async () => {
    const { collection, ids } = await collectionWith('private', { name: 'leads', columns: ['lead_id', 'phone', 'region'] });
    const leads = ids[0] ?? '';
    expect(await clearances.createClassification(collection.id, { name: 'contact-details', description: 'How to reach a lead.', personal: true, mask: 'lastTwo', hash: 'own' }, owner)).toMatchObject({
      outcome: 'done',
      classification: { name: 'contact-details', personal: true, mask: 'lastTwo', fixed: false, fields: 0 },
    });
    expect(await clearances.createClassification(collection.id, { name: 'common', description: '', personal: false, mask: 'everything', hash: 'own' }, owner)).toEqual({ outcome: 'name_taken' });
    expect(await clearances.label(leads, [{ field: 'phone', classification: 'contact-details' }], owner)).toMatchObject({ outcome: 'done' });
    const contact: Line = { kind: 'grant', resources: { every: true }, rows: [], fields: { only: [{ classification: 'contact-details' }, { field: 'region' }] }, form: 'masked' };
    // A field by its name needs one Resource: the line names leads.
    const line: Line = { ...contact, resources: { resource: leads } };
    const made = await clearances.create(collection.id, { name: 'callers', forApplications: false, description: '', holders: [{ group: 'g-calls' }], lines: [line] }, owner);
    if (made.outcome !== 'done') throw new Error(`not made: ${JSON.stringify(made)}`);

    expect(await clearances.changeClassification(collection.id, 'common', { name: 'shared' }, owner)).toMatchObject({ outcome: 'locked' });
    expect(await clearances.changeClassification(collection.id, 'personal-data', { personal: false }, owner)).toMatchObject({ outcome: 'locked' });
    expect(await clearances.changeClassification(collection.id, 'contact-details', { name: 'reach' }, owner)).toMatchObject({ outcome: 'done', classification: { name: 'reach', fields: 1 } });
    let state = await clearances.state(collection.id);
    expect(state?.resources[0]?.fields.find((one) => one.field === 'phone')?.classification).toBe('reach');
    expect(state?.clearances.find((one) => one.name === 'callers')?.lines).toEqual([{ ...line, fields: { only: [{ classification: 'reach' }, { field: 'region' }] } }]);
    expect(state?.classifications.find((one) => one.name === 'reach')?.namedIn).toEqual([expect.stringMatching(/\.callers$/)]);

    expect(await clearances.removeClassification(collection.id, 'reach', owner)).toEqual({ outcome: 'not_empty', fields: 1 });
    expect(await clearances.removeClassification(collection.id, 'personal-data', owner)).toMatchObject({ outcome: 'locked' });
    await clearances.label(leads, [{ field: 'phone', classification: 'personal-data' }], owner);
    expect(await clearances.removeClassification(collection.id, 'reach', owner)).toMatchObject({ outcome: 'done' });
    state = await clearances.state(collection.id);
    // The line keeps what is left of it.
    expect(state?.clearances.find((one) => one.name === 'callers')?.lines).toEqual([{ ...line, fields: { only: [{ field: 'region' }] } }]);
    expect(await log(collection.id)).toEqual(expect.arrayContaining(['COL-022', 'COL-024', 'COL-017', 'COL-025']));
  });

  it('gives the History of one Clearance and one Classification under every name they had (DEC-PL-35)', async () => {
    const { collection, ids } = await collectionWith('private', { name: 'leads', columns: ['lead_id', 'phone'] });
    const base = { forApplications: false, description: '', holders: [{ group: 'g-sales' }], lines: [VIEW_EVERYTHING] };
    // An earlier sales-be, deleted: not part of the History of the one made later by that name.
    const earlier = await clearances.create(collection.id, { ...base, name: 'sales-be' }, owner);
    if (earlier.outcome !== 'done') throw new Error('not made');
    await clearances.remove(collection.id, earlier.clearance.id, owner);
    const made = await clearances.create(collection.id, { ...base, name: 'sales' }, owner);
    if (made.outcome !== 'done') throw new Error('not made');
    await clearances.change(collection.id, made.clearance.id, { name: 'sales-be', holders: [{ group: 'g-sales-be' }] }, owner);
    await clearances.change(collection.id, made.clearance.id, { description: 'Sales, Belgium.' }, owner);
    await clearances.createClassification(collection.id, { name: 'contact', description: '', personal: true, mask: 'lastTwo', hash: 'own' }, owner);
    await clearances.changeClassification(collection.id, 'contact', { name: 'contact-details', mask: 'everything' }, owner);
    await clearances.label(ids[0] ?? '', [{ field: 'lead_id', classification: 'common' }, { field: 'phone', classification: 'contact-details' }], owner);
    await clearances.confirm(ids[0] ?? '', owner);

    const history = await clearances.history(collection.id, { clearance: made.clearance.id });
    const prefix = made.clearance.fullName.slice(0, made.clearance.fullName.lastIndexOf('.') + 1);
    expect(history?.map((entry) => [entry.logId, entry.params.clearance ?? null, entry.params.to ?? null, entry.params.actor])).toEqual([
      ['COL-026', null, null, 'Olivia'],
      ['COL-020', `${prefix}sales-be`, null, 'Olivia'],
      ['COL-019', `${prefix}sales`, `${prefix}sales-be`, 'Olivia'],
      ['COL-018', `${prefix}sales`, null, 'Olivia'],
      ['COL-016', `${prefix}sales`, null, 'Olivia'],
    ]);
    expect((await clearances.history(collection.id, { classification: 'contact-details' }))?.map((entry) => [entry.logId, entry.params.classification])).toEqual([
      ['COL-026', undefined],
      ['COL-023', `${prefix}contact-details`],
      ['COL-024', `${prefix}contact`],
      ['COL-022', `${prefix}contact`],
    ]);
    // .owner was made by Data Hub without an entry; the fixed pair the same.
    const ownerId = (await clearances.state(collection.id))?.clearances.find((one) => one.automatic === 'owner')?.id ?? '';
    expect((await clearances.history(collection.id, { clearance: ownerId }))?.map((entry) => entry.logId)).toEqual(['COL-026']);
    expect((await clearances.history(collection.id, { classification: 'common' }))?.map((entry) => entry.logId)).toEqual(['COL-026']);
    // What is deleted or does not exist has no History.
    expect(await clearances.history(collection.id, { clearance: earlier.clearance.id })).toBeUndefined();
    expect(await clearances.history(collection.id, { classification: 'contact' })).toBeUndefined();
    expect(await clearances.history(collection.id, { clearance: 'not-a-uuid' })).toBeUndefined();
    expect(await clearances.history('not-a-uuid', { classification: 'common' })).toBeUndefined();
  });

  it('keeps the lines and holders of a Clearance as it was made, and before and after each change, for its History alone (DEC-PL-42)', async () => {
    const { collection, ids } = await collectionWith('private', { name: 'leads', columns: ['lead_id', 'phone', 'region'] }, { name: 'calls', columns: ['call_id', 'region'] });
    const [leads = '', calls = ''] = ids;
    const onLeads: Line = { kind: 'grant', resources: { resource: leads }, rows: [{ field: 'region', operator: 'eq', values: ['Flanders'] }], fields: { only: [{ classification: 'common' }] }, form: 'view' };
    const made = await clearances.create(collection.id, { name: 'sales-be', forApplications: false, description: '', holders: [{ group: 'g-sales' }], lines: [onLeads] }, owner);
    if (made.outcome !== 'done') throw new Error('not made');
    const onCalls: Line = { ...onLeads, resources: { resource: calls } };
    await clearances.change(collection.id, made.clearance.id, { lines: [onLeads, onCalls], holders: [{ group: 'g-sales' }, { group: 'g-sales-be' }] }, owner);
    await clearances.createClassification(collection.id, { name: 'contact', description: '', personal: true, mask: 'lastTwo', hash: 'own' }, owner);
    const contact: Line = { kind: 'grant', resources: { every: true, except: [calls] }, rows: [], fields: { only: [{ classification: 'contact' }] }, form: 'masked' };
    await clearances.change(collection.id, made.clearance.id, { lines: [onLeads, onCalls, contact] }, owner);
    // Deleting an empty Classification takes it out of every line: that changes the lines too (EC-PL-08).
    await clearances.removeClassification(collection.id, 'contact', owner);

    const history = (await clearances.history(collection.id, { clearance: made.clearance.id })) ?? [];
    const parsed = (value: string | undefined) => (value === undefined ? undefined : JSON.parse(value));
    expect(history.map((entry) => [entry.logId, parsed(entry.params.before), parsed(entry.params.after)])).toEqual([
      ['COL-017', [onLeads, onCalls, contact], [onLeads, onCalls]],
      ['COL-017', [onLeads, onCalls], [onLeads, onCalls, contact]],
      ['COL-018', [{ group: 'g-sales' }], [{ group: 'g-sales' }, { group: 'g-sales-be' }]],
      ['COL-017', [onLeads], [onLeads, onCalls]],
      ['COL-016', undefined, undefined],
    ]);
    const first = history.at(-1)?.params ?? {};
    expect([parsed(first.holders), parsed(first.lines)]).toEqual([[{ group: 'g-sales' }], [onLeads]]);
    // The Display Name of every Resource the lines name, as it was then: also of one left out of every Resource.
    const named = Object.fromEntries((await clearances.state(collection.id))?.resources.map((one) => [one.id, one.displayName]) ?? []);
    expect(parsed(first.resources)).toEqual({ [leads]: named[leads] });
    expect(parsed(history[1]?.params.resources)).toEqual({ [leads]: named[leads], [calls]: named[calls] });

    // The Log of the Collection, which everyone who sees it reads, says only that the Clearance changed.
    const entries = await collections.log({ id: collection.id, ownerUnit: CREDIT }, owner, 50);
    for (const entry of entries.filter((one) => ['COL-016', 'COL-017', 'COL-018'].includes(one.logId))) {
      expect(Object.keys(entry.params).sort()).toEqual(['actor', 'clearance']);
    }
    expect(entries.map((entry) => entry.text)).toContain(`Lines of Clearance ${made.clearance.fullName} changed by Olivia`);
  });

  it('says which Groups hold its Clearances, and which of them open personal data beyond All Users (FR-PL-30)', async () => {
    const { collection, ids } = await collectionWith('private', { name: 'leads', columns: ['lead_id', 'email', 'region'] });
    const leads = ids[0] ?? '';
    await clearances.label(leads, [{ field: 'lead_id', classification: 'common' }, { field: 'email', classification: 'personal-data' }, { field: 'region', classification: 'common' }], owner);
    await database.db.updateTable('resources').set({ publishedAt: new Date() }).where('id', '=', leads).execute();
    const common: Line = { kind: 'grant', resources: { every: true }, rows: [], fields: { only: [{ classification: 'common' }] }, form: 'view' };
    const company = await clearances.create(collection.id, { name: 'company', forApplications: false, description: '', holders: [{ allUsers: true }], lines: [common] }, owner);
    const sales = await clearances.create(collection.id, { name: 'sales', forApplications: false, description: '', holders: [{ group: 'g-sales' }, { user: 'u-kim' }], lines: [VIEW_EVERYTHING] }, owner);
    const calls = await clearances.create(collection.id, { name: 'calls', forApplications: false, description: '', holders: [{ group: 'g-calls' }], lines: [common] }, owner);
    if (company.outcome !== 'done' || sales.outcome !== 'done' || calls.outcome !== 'done') throw new Error('not made');
    const owners = (await clearances.state(collection.id))?.clearances.find((one) => one.automatic === 'owner');

    const holdings = await clearances.holdings(collection.id);
    expect(holdings).toEqual({
      groups: {
        'g-credit': { clearances: [{ id: owners?.id, fullName: owners?.fullName }], personal: true },
        'g-sales': { clearances: [{ id: sales.clearance.id, fullName: sales.clearance.fullName }], personal: true },
        'g-calls': { clearances: [{ id: calls.clearance.id, fullName: calls.clearance.fullName }], personal: false },
      },
      allUsers: { clearances: [{ id: company.clearance.id, fullName: company.clearance.fullName }], personal: false },
    });
    expect(await clearances.holdings('00000000-0000-4000-8000-000000000000')).toBeUndefined();
  });

  it('lists the Collections where a Group holds a Clearance, once Clearance started there (FR-PL-34, TR-PL-25)', async () => {
    const { collection, ids } = await collectionWith('private', { name: 'leads', columns: ['lead_id', 'email'] });
    const leads = ids[0] ?? '';
    await clearances.label(leads, [{ field: 'lead_id', classification: 'common' }, { field: 'email', classification: 'personal-data' }], owner);
    const group = `g-held-${randomBytes(2).toString('hex')}`;
    const made = await clearances.create(collection.id, { name: 'held', forApplications: false, description: '', holders: [{ group }], lines: [VIEW_EVERYTHING] }, owner);
    if (made.outcome !== 'done') throw new Error('not made');
    // Until Clearance starts for the Collection, its Clearances decide nothing, and are not listed.
    expect(await clearances.heldBy(group)).toEqual([]);
    await clearances.confirm(leads, owner);

    const held = await clearances.heldBy(group);
    expect(held.map((one) => one.collection)).toEqual([{ id: collection.id, name: collection.name, ownerUnit: { id: 'g-credit', name: 'Credit team' } }]);
    expect(held[0]?.classifications).toEqual([
      { name: 'common', personal: false },
      { name: 'personal-data', personal: true },
    ]);
    expect(held[0]?.resources).toEqual([
      { id: leads, displayName: expect.any(String), published: false, fields: [{ name: 'lead_id', classification: 'common' }, { name: 'email', classification: 'personal-data' }] },
    ]);
    // Every Clearance of the Collection comes with it, `.owner` held through the Owner Unit.
    expect(held[0]?.clearances.map((one) => [one.name, one.clearance.holders]).sort()).toEqual([
      ['datateam', [{ group: DATA_TEAM_GROUP }]],
      ['held', [{ group }]],
      ['owner', [{ group: 'g-credit' }]],
    ]);
    expect((await clearances.heldBy('g-credit')).map((one) => one.collection.id)).toContain(collection.id);
    // Deleted, it holds nothing any more.
    await clearances.remove(collection.id, made.clearance.id, owner);
    expect(await clearances.heldBy(group)).toEqual([]);
    expect(await clearances.heldBy('')).toEqual([]);
  });

  it('tells the Data Team when a save opens personal data, in the name of who saved it (DEC-PL-15, FR-PL-27, MSG-COL-02)', async () => {
    const { collection, ids } = await collectionWith('private', { name: 'leads', columns: ['lead_id', 'email', 'region'] });
    await clearances.label(ids[0] ?? '', [{ field: 'lead_id', classification: 'common' }, { field: 'email', classification: 'personal-data' }, { field: 'region', classification: 'common' }], owner);
    const told = async () =>
      (await database.db.selectFrom('messages').select(['subjectKind', 'writerId', 'params']).where('type', '=', 'MSG-COL-02').where('subjectId', '=', collection.id).orderBy('createdAt').orderBy('id').execute()).map(
        (message): Record<string, string | null> => ({ kind: message.subjectKind, writer: message.writerId, ...(message.params as Record<string, string>) }),
      );
    const common: Line = { kind: 'grant', resources: { every: true }, rows: [], fields: { only: [{ classification: 'common' }] }, form: 'view' };
    const personal: Line = { kind: 'grant', resources: { every: true }, rows: [], fields: { only: [{ personal: true }] }, form: 'masked' };

    // Common to a Group opens nothing personal.
    const sales = await clearances.create(collection.id, { name: 'sales', forApplications: false, description: '', holders: [{ group: 'g-sales' }], lines: [common] }, owner);
    if (sales.outcome !== 'done') throw new Error('not made');
    expect(await told()).toEqual([]);

    // A personal Classification its grants did not give before opens to its holders; saving it again opens nothing more.
    await clearances.change(collection.id, sales.clearance.id, { lines: [common, personal] }, owner);
    await clearances.change(collection.id, sales.clearance.id, { lines: [common, personal], description: 'Sales, with the e-mail masked.' }, owner);
    const fullSales = sales.clearance.fullName;
    expect(await told()).toEqual([
      { kind: 'collection', writer: null, subject: collection.name, clearance: fullSales, classifications: 'personal-data', reach: 'holders', applications: '', actor: 'Olivia', actorId: 'u-owner' },
    ]);

    // All Users coming to hold it opens what it gives to them; an application likewise, a new Clearance giving none before.
    await clearances.change(collection.id, sales.clearance.id, { holders: [{ group: 'g-sales' }, { allUsers: true }] }, owner);
    const crm = await clearances.create(collection.id, { name: 'crm', forApplications: true, description: '', holders: [{ application: 'crm-sync' }], lines: [personal] }, dirk);
    if (crm.outcome !== 'done') throw new Error('not made');
    expect((await told()).slice(1).map(({ clearance, classifications, reach, applications, actorId }) => ({ clearance, classifications, reach, applications, actorId }))).toEqual([
      { clearance: fullSales, classifications: 'personal-data', reach: 'allUsers', applications: '', actorId: 'u-owner' },
      { clearance: crm.clearance.fullName, classifications: 'personal-data', reach: 'applications', applications: 'crm-sync', actorId: 'u-dt' },
    ]);

    // .owner holds the data of the Owner Unit itself: narrowing it and widening it again tells nobody.
    const owners = (await clearances.state(collection.id))?.clearances.find((one) => one.automatic === 'owner');
    await clearances.change(collection.id, owners?.id ?? '', { lines: [common] }, owner);
    await clearances.change(collection.id, owners?.id ?? '', { lines: [VIEW_EVERYTHING] }, owner);
    expect(await told()).toHaveLength(3);
  });

  it('labels fields, but never makes a field the Resource stands on Not Offered (FR-PL-32, DEC-RC-47)', async () => {
    const { ids } = await collectionWith('private', { name: 'leads', columns: ['lead_id', 'email', 'notes'] });
    const leads = ids[0] ?? '';
    expect(await clearances.label(leads, [{ field: 'lead_id', classification: null }], owner)).toEqual({ outcome: 'locked', fields: [{ field: 'lead_id', locked: [{ reason: 'grain' }] }] });
    expect(await clearances.label(leads, [{ field: 'nope', classification: 'common' }], owner)).toEqual({ outcome: 'invalid', message: 'This Resource has no field nope.' });
    expect(await clearances.label(leads, [{ field: 'email', classification: 'secret' }], owner)).toEqual({ outcome: 'invalid', message: 'Its Collection has no Classification secret.' });
    const done = await clearances.label(leads, [{ field: 'notes', classification: null }, { field: 'email', classification: 'personal-data' }], owner);
    expect(done).toMatchObject({ outcome: 'done', started: false });
    if (done.outcome !== 'done') throw new Error('not labelled');
    expect(done.resource.fields.map((one) => [one.field, one.classification, one.labelled])).toEqual([
      ['lead_id', null, false],
      ['email', 'personal-data', true],
      ['notes', null, true],
    ]);
    const entries = await database.db.selectFrom('resourceLog').select('logId').where('resourceId', '=', leads).execute();
    expect(entries.map((entry) => entry.logId)).toEqual(expect.arrayContaining(['RES-027', 'RES-028']));
  });

  it('starts Clearance once every Resource is confirmed, and keeps what colleagues saw of a public Collection (DEC-PL-25, OP-PL-04)', async () => {
    const { collection, ids } = await collectionWith('public', { name: 'leads', columns: ['lead_id', 'email'] }, { name: 'calls', columns: ['call_id', 'region'] });
    const [leads = '', calls = ''] = ids;
    expect(await clearances.sight(leads, runnerOf(owner))).toBeUndefined();
    const first = await clearances.confirm(leads, owner);
    expect(first).toMatchObject({ outcome: 'done', started: false, resource: { confirmed: { byName: 'Olivia' } } });
    if (first.outcome !== 'done') throw new Error('not confirmed');
    // Confirming says yes to the suggestions.
    expect(first.resource.fields.map((one) => [one.field, one.classification, one.labelled, one.suggestion])).toEqual([
      ['lead_id', 'common', true, null],
      ['email', 'personal-data', true, null],
    ]);
    expect((await clearances.state(collection.id))?.collection.startedAt).toBeNull();

    expect(await clearances.confirm(calls, owner)).toMatchObject({ outcome: 'done', started: true });
    const state = await clearances.state(collection.id);
    expect(state?.collection.startedAt).toBeInstanceOf(Date);
    expect(state?.clearances.map((one) => [one.name, one.holders])).toEqual([
      ['owner', [{ group: 'g-credit' }]],
      ['datateam', [{ group: DATA_TEAM_GROUP }]],
      ['company', [{ allUsers: true }]],
    ]);
    expect(await log(collection.id)).toEqual(expect.arrayContaining(['COL-026', 'COL-016']));

    // From now on, what someone sees comes from the Clearances: the Owner Unit and All Users see everything here.
    const sight = await clearances.sight(leads, runnerOf(owner));
    expect(sight?.fields.map((one) => one.field)).toEqual(['lead_id', 'email']);
    // Confirming again starts nothing again.
    expect(await clearances.confirm(calls, owner)).toMatchObject({ outcome: 'done', started: false });
  });

  it('makes no company Clearance for a private Collection, nor when its Owner made one (OP-PL-04)', async () => {
    const closed = await collectionWith('private', { name: 'leads', columns: ['lead_id'] });
    await clearances.confirm(closed.ids[0] ?? '', owner);
    expect((await clearances.state(closed.collection.id))?.clearances.map((one) => one.name)).toEqual(['owner', 'datateam']);

    const open = await collectionWith('public', { name: 'leads', columns: ['lead_id'] });
    await clearances.create(open.collection.id, { name: 'sales', forApplications: false, description: '', holders: [{ group: 'g-sales' }], lines: [VIEW_EVERYTHING] }, owner);
    await clearances.confirm(open.ids[0] ?? '', owner);
    expect((await clearances.state(open.collection.id))?.clearances.map((one) => one.name)).toEqual(['owner', 'datateam', 'sales']);
  });

  it('keeps private and public in step with the Clearances once Clearance started, and logs it (DEC-PL-14)', async () => {
    const { collection, ids } = await collectionWith('private', { name: 'leads', columns: ['lead_id'] });
    const visibility = async () => (await database.db.selectFrom('collections').select('visibility').where('id', '=', collection.id).executeTakeFirstOrThrow()).visibility;
    const changes = async () =>
      (await database.db.selectFrom('collectionLog').select(['params', 'actorId']).where('collectionId', '=', collection.id).where('logId', '=', 'COL-004').orderBy('id').execute()).map((entry) => [
        entry.params.visibility,
        entry.params.actor,
      ]);
    // Before the start, a Clearance held by All Users changes nothing yet: the Collection works as before.
    const everyone = await clearances.create(collection.id, { name: 'everyone', forApplications: false, description: '', holders: [{ allUsers: true }], lines: [VIEW_EVERYTHING] }, owner);
    if (everyone.outcome !== 'done') throw new Error('not made');
    expect(await visibility()).toBe('private');
    // The start: All Users hold a Clearance, so it is public, by Data Hub.
    expect(await clearances.confirm(ids[0] ?? '', owner)).toMatchObject({ started: true });
    expect(await visibility()).toBe('public');
    // Its holders a Group instead: private; All Users again: public; deleted: private, each in the name of who did it.
    await clearances.change(collection.id, everyone.clearance.id, { holders: [{ group: 'g-sales' }] }, owner);
    expect(await visibility()).toBe('private');
    await clearances.change(collection.id, everyone.clearance.id, { description: 'Everyone.' }, owner);
    await clearances.change(collection.id, everyone.clearance.id, { holders: [{ group: 'g-sales' }, { allUsers: true }] }, owner);
    expect(await visibility()).toBe('public');
    await clearances.remove(collection.id, everyone.clearance.id, owner);
    expect(await visibility()).toBe('private');
    // A Clearance for applications never makes it public.
    await clearances.create(collection.id, { name: 'crm', forApplications: true, description: '', holders: [{ application: 'crm' }], lines: [VIEW_EVERYTHING] }, owner);
    expect(await visibility()).toBe('private');
    expect(await changes()).toEqual([
      ['public', 'Data Hub'],
      ['private', 'Olivia'],
      ['public', 'Olivia'],
      ['private', 'Olivia'],
    ]);

    // A public Collection whose Owner made a Clearance of their own for a Group before the start is private from then on.
    const shared = await collectionWith('public', { name: 'leads', columns: ['lead_id'] });
    await clearances.create(shared.collection.id, { name: 'sales', forApplications: false, description: '', holders: [{ group: 'g-sales' }], lines: [VIEW_EVERYTHING] }, owner);
    await clearances.confirm(shared.ids[0] ?? '', owner);
    expect((await database.db.selectFrom('collections').select('visibility').where('id', '=', shared.collection.id).executeTakeFirstOrThrow()).visibility).toBe('private');
  });

  it('tests what someone sees, also with a change not saved yet (FR-PL-29, DEC-PL-29)', async () => {
    const { collection, ids } = await collectionWith('private', { name: 'leads', columns: ['lead_id', 'email'] });
    await clearances.confirm(ids[0] ?? '', owner);
    const made = await clearances.create(collection.id, { name: 'sales', forApplications: false, description: '', holders: [{ group: 'g-sales' }], lines: [VIEW_EVERYTHING] }, owner);
    if (made.outcome !== 'done') throw new Error('not made');
    const seller = { user: 'u-seller', groups: ['g-sales'] };
    // Not published yet: only .owner and .datateam reach it (DEC-PL-18).
    expect((await clearances.test(collection.id, seller))?.resources[0]?.fields.map((one) => one.form)).toEqual(['none', 'none']);
    await database.db.updateTable('resources').set({ publishedAt: new Date() }).where('id', '=', ids[0] ?? '').execute();
    const seen = await clearances.test(collection.id, seller);
    expect(seen?.resources[0]?.fields.map((one) => [one.field, one.form, one.by])).toEqual([
      ['lead_id', 'view', expect.stringMatching(/\.sales$/)],
      ['email', 'view', expect.stringMatching(/\.sales$/)],
    ]);
    const masked: Line = { kind: 'grant', resources: { every: true }, rows: [], fields: { every: true }, form: 'masked' };
    const changed = await clearances.test(collection.id, seller, { id: made.clearance.id, lines: [masked] });
    expect(changed?.resources[0]?.fields.map((one) => one.form)).toEqual(['masked', 'masked']);
    // The Data Team sees everything, whatever the Owner changes.
    const dataTeam = runnerOf(dirk);
    expect('groups' in dataTeam && dataTeam.groups).toContain(DATA_TEAM_GROUP);
    expect((await clearances.test(collection.id, dataTeam))?.resources[0]?.fields.map((one) => one.form)).toEqual(['view', 'view']);
    expect(runnerOf(owner)).toEqual({ user: 'u-owner', groups: ['g-credit'] });
  });

  describe('a Resource that moves to another Collection (DEC-PL-36, EC-PL-06)', () => {
    const seller = { user: 'u-seller', groups: ['g-sales'] };
    const anyone = { user: 'u-anyone', groups: [] };
    /** The fields a runner gets of a Resource in some form, as the Sight gives them. */
    const reached = async (id: string, runner: Runner) =>
      ((await clearances.sight(id, runner))?.fields ?? []).filter((field) => field.rules.some((rule) => rule.kind === 'grant')).map((field) => field.field);
    const level = async (id: string) => (await resources.detail(id))?.level;
    /** Published by its Owner, as Publication does it: the first Confirmation, 3 · Confirmed. */
    async function publish(id: string) {
      await database.db
        .insertInto('resourceConfirmations')
        .values({ resourceId: id, ownerId: 'u-owner', ownerName: 'Olivia', structure: 's', types: 't', descriptions: 'd', code: null, fields: '[]', declaration: null })
        .execute();
      await database.db.updateTable('resources').set({ publishedAt: new Date(), publishedBy: 'Olivia', level: 3 }).where('id', '=', id).execute();
    }
    /** A Collection where Clearance started, public, with a Clearance for Sales that grants everything. */
    async function startedWith(...tables: { name: string; columns: string[] }[]) {
      const made = await collectionWith('public', ...tables);
      for (const id of made.ids) await clearances.confirm(id, owner);
      await clearances.create(made.collection.id, { name: 'sales', forApplications: false, description: '', holders: [{ group: 'g-sales' }], lines: [VIEW_EVERYTHING] }, owner);
      return made;
    }
    /** Takes a Resource out of its Collection and puts it in another, as the Data Team does (FR-CO-08). */
    async function move(id: string, to: Awaited<ReturnType<typeof startedWith>>['collection']) {
      expect(await resources.remove(id, dirk)).toBe(true);
      expect(await resources.add([{ id }], to, dirk)).toEqual({ outcome: 'added', added: 1 });
    }

    it('keeps a published one out of reach of the other Clearances of its new Collection until its new Owner confirms it there', async () => {
      const from = await startedWith({ name: 'leads', columns: ['lead_id', 'region'] });
      const to = await startedWith({ name: 'calls', columns: ['call_id'] });
      const [leads = ''] = from.ids;
      await publish(leads);
      expect(await reached(leads, seller)).toEqual(['lead_id', 'region']);

      await move(leads, to.collection);
      expect(await level(leads)).toBe(2);
      expect(await resources.get(leads)).toMatchObject({ published: true, awaitingConfirmation: true });
      // Only .owner and .datateam reach it: a Group that holds a Clearance of its new Collection, and All Users, do not.
      expect(await reached(leads, seller)).toEqual([]);
      expect(await reached(leads, anyone)).toEqual([]);
      expect(await reached(leads, runnerOf(owner))).toEqual(['lead_id', 'region']);
      expect(await reached(leads, runnerOf(dirk))).toEqual(['lead_id', 'region']);
      const tested = (await clearances.test(to.collection.id, seller))?.resources.find((one) => one.id === leads);
      expect(tested?.fields.map((one) => one.form)).toEqual(['none', 'none']);
      const waiting = (await clearances.state(to.collection.id))?.resources.find((one) => one.id === leads);
      expect(waiting).toMatchObject({ published: true, awaitingConfirmation: true, confirmed: null });

      // Its new Owner confirms it there: the other Clearances reach it, and its Level is back.
      expect(await clearances.confirm(leads, owner)).toMatchObject({ outcome: 'done', resource: { awaitingConfirmation: false, confirmed: { byName: 'Olivia' } } });
      expect(await reached(leads, seller)).toEqual(['lead_id', 'region']);
      expect(await reached(leads, anyone)).toEqual(['lead_id', 'region']);
      expect(await level(leads)).toBe(3);
      expect(await resources.get(leads)).toMatchObject({ published: true, awaitingConfirmation: false });
      const confirmations = await database.db.selectFrom('resourceConfirmations').select(['ownerName', 'lapsedAt']).where('resourceId', '=', leads).orderBy('id').execute();
      expect(confirmations).toEqual([
        { ownerName: 'Olivia', lapsedAt: expect.any(Date) },
        { ownerName: 'Olivia', lapsedAt: null },
      ]);
      expect((await resources.log(leads, 3)).map((entry) => [entry.logId, entry.params])).toEqual([
        ['RES-002', { level: '3', reason: 'confirmed' }],
        ['MAT-020', { owner: 'Olivia', fingerprint: expect.any(String) }],
        ['RES-029', { actor: 'Olivia' }],
      ]);
      // Confirming again brings nothing more: it holds a Confirmation in this Collection now.
      await clearances.confirm(leads, owner);
      expect(await database.db.selectFrom('resourceConfirmations').select('id').where('resourceId', '=', leads).execute()).toHaveLength(2);
      expect(await level(leads)).toBe(3);
    });

    it('brings its Level back no higher than its maturity allows: explored, to 4; without a description from dbt, not at all', async () => {
      const from = await startedWith({ name: 'leads', columns: ['lead_id'] }, { name: 'visits', columns: ['visit_id'] });
      const to = await startedWith({ name: 'calls', columns: ['call_id'] });
      const [leads = '', visits = ''] = from.ids;
      await publish(leads);
      await publish(visits);
      await database.db.updateTable('resources').set({ explored: true, level: 4 }).where('id', '=', leads).execute();
      await move(leads, to.collection);
      await move(visits, to.collection);
      expect(await level(leads)).toBe(2);
      // dbt no longer describes it: 1 · Available, which a Confirmation does not lift.
      await database.db.updateTable('resources').set({ level: 1 }).where('id', '=', visits).execute();

      await clearances.confirm(leads, owner);
      expect(await level(leads)).toBe(4);
      expect((await resources.log(leads, 1))[0]).toMatchObject({ logId: 'RES-002', params: { level: '4', reason: 'confirmed' } });
      await clearances.confirm(visits, owner);
      expect(await level(visits)).toBe(1);
      // It is confirmed there all the same: the other Clearances reach it.
      expect(await reached(visits, seller)).toEqual(['visit_id']);
    });

    it('leaves one never published as it was: its Publication is still what opens it', async () => {
      const from = await startedWith({ name: 'leads', columns: ['lead_id', 'region'] });
      const to = await startedWith({ name: 'calls', columns: ['call_id'] });
      const [draft = ''] = from.ids;
      const before = await level(draft);
      await move(draft, to.collection);
      expect(await resources.get(draft)).toMatchObject({ published: false, awaitingConfirmation: false });
      expect(await reached(draft, seller)).toEqual([]);
      expect(await reached(draft, runnerOf(owner))).toEqual(['lead_id', 'region']);
      // Confirming its Classifications there keeps no Confirmation of it and lifts nothing.
      await clearances.confirm(draft, owner);
      expect(await database.db.selectFrom('resourceConfirmations').select('id').where('resourceId', '=', draft).execute()).toEqual([]);
      expect(await level(draft)).toBe(before);
      expect(await reached(draft, seller)).toEqual([]);
      // Published in its new Collection, it is open at once, as before.
      await publish(draft);
      expect(await resources.get(draft)).toMatchObject({ published: true, awaitingConfirmation: false });
      expect(await reached(draft, seller)).toEqual(['lead_id', 'region']);
    });
  });
});
