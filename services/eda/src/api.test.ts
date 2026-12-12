import { randomBytes } from 'node:crypto';
import { createTestIssuer, type TestIssuer } from '@datahub/auth/testing';
import {
  type DigAnswer,
  type EdaQueryRequest,
  type EdaView,
  isComplete,
  isNeeded,
  PROBES,
  probesFor,
  type ProbeKey,
  type ProbeRunAnswer,
  type ProbeRunRequest,
  type RunAnswer,
  type RunKind,
  type RunView,
  type VolumeResult,
} from '@datahub/contracts/eda';
import { startingPermissions } from '@datahub/contracts';
import { createDatabase, type Database, migrate } from '@datahub/db';
import type { FastifyInstance } from 'fastify';
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { parseDig, parseRun, parseSeen, parseValues, todayAt } from './api.js';

/** What a run on a selection answers: the EDA, and the run itself (OP-ED-12). */
type RanOnSelection = Extract<RunAnswer, { state: 'ran' }> & { run: RunView };
import { buildApp } from './app.js';
import { type Catalogue, type CatalogueResource, CatalogueUnavailable, type RelatedMapping, sourceOf } from './catalogue.js';
import type { EdaDatabase } from './database.js';
import { createEdas } from './edas.js';
import { migrations } from './migrations/index.js';
import { type Query, QueryRefused, QueryUnavailable } from './query.js';
import { CREDIT, LEADS_ANSWER, WEEKLY_ANSWER } from './testing.js';
import { dayIn } from './open.js';
import type { NeededOf } from './view.js';

const url = process.env.DATAHUB_TEST_DATABASE_URL;
if (!url && process.env.CI) {
  throw new Error('DATAHUB_TEST_DATABASE_URL must be set in CI');
}

describe('the requests of eda', () => {
  it('take the fields, parameters and approval of a run, all optional', () => {
    expect(parseRun(undefined)).toEqual({ approve: false });
    expect(parseRun({ fields: ['a'], params: { width: 5 }, approve: true })).toEqual({ fields: ['a'], params: { width: 5 }, approve: true });
    expect(parseRun({ fields: 'a' })).toBe('fields is a list of the names of fields.');
    // The fields of those it is set on that it runs on now (DEC-ED-77).
    expect(parseRun({ fields: ['a', 'b'], runOn: ['b'] })).toEqual({ fields: ['a', 'b'], runOn: ['b'], approve: false });
    expect(parseRun({ runOn: [] })).toBe('runOn is a list of the names of the fields to run on, at least one.');
    expect(parseRun({ runOn: 'b' })).toBe('runOn is a list of the names of the fields to run on, at least one.');
    expect(parseRun({ params: [1] })).toBe('params is a JSON object.');
    expect(parseRun({ approve: 'yes' })).toBe('approve is true or false.');
    expect(parseRun({ sql: 'select 1' })).toBe('A run has no field sql.');
    expect(parseRun([])).toBe('Send a JSON object.');
  });

  it('take the selection of rows a run runs on, of at most 10 conditions (OP-ED-12)', () => {
    const selection = { where: [{ kind: 'saysNothing', field: 'lead_channel' }] };
    expect(parseRun({ selection })).toEqual({ selection, approve: false });
    expect(parseRun({ selection: { where: [] } })).toEqual({ selection: { where: [] }, approve: false });
    expect(parseRun({ selection: 'lead_channel is null' })).toBe('selection is { where: [conditions] }.');
    expect(parseRun({ selection: { where: new Array(11).fill(selection.where[0]) } })).toBe('A selection holds at most 10 conditions.');
    expect(parseRun({ selection: { where: [{ kind: 'sql', field: 'lead_channel' }] } })).toBe('Condition 1 is empty, saysNothing, equals, range, oneOf, notOneOf or hasValue, as its kind.');
    expect(parseRun({ selection: { where: [{ kind: 'empty', field: 'lead_channel' }] } })).toEqual({ selection: { where: [{ kind: 'empty', field: 'lead_channel' }] }, approve: false });
  });

  it('take the selection of a dig, of at least one condition, and its approval (TR-ED-12)', () => {
    const selection = { where: [{ kind: 'empty', field: 'lead_channel' }] };
    expect(parseDig({ selection })).toEqual({ selection, approve: false });
    expect(parseDig({ selection, approve: true })).toEqual({ selection, approve: true });
    // The whole table has no rest to set it against.
    expect(parseDig({ selection: { where: [] } })).toBe('A dig takes a selection of at least one condition.');
    expect(parseDig({})).toBe('A dig takes a selection of at least one condition.');
    expect(parseDig({ selection, approve: 'yes' })).toBe('approve is true or false.');
    expect(parseDig({ selection, sql: 'select 1' })).toBe('A dig has no field sql.');
    expect(parseDig({ selection: { where: [{ kind: 'where', field: 'lead_channel' }] } })).toBe('Condition 1 is empty, saysNothing, equals, range, oneOf, notOneOf or hasValue, as its kind.');
    expect(parseDig(undefined)).toBe('Send a JSON object.');
    expect(parseDig([])).toBe('Send a JSON object.');
  });

  it('take Seen on a subject, or no longer (FR-ED-32)', () => {
    expect(parseSeen({ subject: '', seen: true })).toEqual({ subject: '', seen: true });
    expect(parseSeen({ subject: 'lead_channel', seen: false })).toEqual({ subject: 'lead_channel', seen: false });
    expect(parseSeen({ subject: 'lead_channel', seen: 'yes' })).toBe('seen is true or false.');
    expect(parseSeen({ subject: 'lead_channel', reading: 'known' })).toBe('Seen has no field reading.');
    expect(parseSeen({ seen: true })).toMatch(/subject is/);
    expect(parseSeen([])).toBe('Send a JSON object.');
  });

  it('take the field of a look at the values of a text, and its approval (TR-ED-15)', () => {
    expect(parseValues({ field: 'lead_channel' })).toEqual({ field: 'lead_channel', approve: false });
    expect(parseValues({ field: 'lead_channel', approve: true })).toEqual({ field: 'lead_channel', approve: true });
    expect(parseValues({})).toBe('field is the name of a field.');
    expect(parseValues({ field: 'lead_channel', approve: 'yes' })).toBe('approve is true or false.');
    expect(parseValues({ field: 'lead_channel', limit: 1000 })).toBe('A look at the values has no field limit.');
    expect(parseValues(undefined)).toBe('Send a JSON object.');
  });

  it('take today in Brussels', () => {
    expect(todayAt(new Date('2026-11-21T22:30:00Z'))).toBe('2026-11-21');
    expect(todayAt(new Date('2026-11-21T23:30:00Z'))).toBe('2026-11-22');
  });
});

/** A Resource at 2 · Described: no EDA yet (FR-ED-02). */
/** The group of the Owner Unit of Credit leads, by its Google ID: who explores its Resources with the Data Team (DEC-SR-60). */
const CREDIT_UNIT = '03credit0000001';
const DRAFT: CatalogueResource = { ...WEEKLY_ANSWER, id: '8b3e4d6a-0c3f-4e5a-9b42-3d4e5f6a7b82', displayName: 'Draft leads', level: 2 };
/** A Resource at 3 · Confirmed whose grain is not recorded. */
const BARE: CatalogueResource = { ...WEEKLY_ANSWER, id: '9c4f5e7b-1d4a-4f6b-8c53-4e5f6a7b8c93', displayName: 'Lead sources', details: { ...WEEKLY_ANSWER.details, grain: [] } };

/**
 * The answer of BigQuery to Nulls per Key Field on the fields of Weekly lead volume, as the totals of each field: 12
 * rows without a lead source and 7 without a lead channel, too few to group, so the rows themselves (DEC-ED-102), with
 * the Grain, the field and the Key Fields. Of the fields a run asks, by their place in it; a run on fewer fields gets the
 * first of them.
 */
const NULLS_TOTALS = [
  { field_index: '0', key_index: '-1', row_count: '1000', empty_count: '0', eda_values: null },
  { field_index: '1', key_index: '-1', row_count: '1000', empty_count: '12', eda_values: '["[\\"2026-11-16\\",null,\\"4\\",\\"web\\"]","[\\"2026-11-16\\",null,\\"2\\",null]"]' },
  { field_index: '2', key_index: '-1', row_count: '1000', empty_count: '0', eda_values: null },
  { field_index: '3', key_index: '-1', row_count: '1000', empty_count: '7', eda_values: '["[\\"2026-11-09\\",\\"website\\",null,\\"6\\"]"]' },
];
const nullsAnswer = (sql: string) => NULLS_TOTALS.filter((row) => sql.includes(` is null) as empty_${row.field_index},`));

/** The answer of BigQuery to each EDA-Probe and to a dig, every value as text, as query passes it on (TR-ED-04). */
const ROWS: Partial<Record<RunKind, Record<string, unknown>[]>> = {
  grainHolds: [{ row_count: '312', empty_grain: '0', grain_values: '312', on_one: '312', on_two: '0', on_three: '0', on_four_or_more: '0', rows_covered: '0', examples: 'null' }],
  disguisedNulls: [{ row_count: '1000', says_0: '0', null_0: '0', says_1: '12', null_1: '12', says_2: '0', null_2: '0', says_3: '19', null_3: '7', found_3_0: '4', found_3_1: '8' }],
  volumeOverTime: [
    { date_index: '0', day: '2026-11-19', row_count: '2' },
    { date_index: '0', day: '2026-11-20', row_count: '2' },
    { date_index: '0', day: '2026-11-21', row_count: '1' },
    // All the rows it reads, a row without a value of the date among them (DEC-UX-426).
    { date_index: '-1', day: null, row_count: '6' },
  ],
  distributionOfNumbers: [
    { field_index: '0', row_count: '312', value_count: '310', low: '0', p25: '12', median: '20', p75: '41', p95: '108', high: '400', mean: '35', width: '10', tail_from: '110', start: '0', bins: '[{"bin":"0","bin_rows":"300"},{"bin":"-1","bin_rows":"10"}]' },
  ],
  dateRange: [
    {
      date_index: '0',
      first_at: '2021-01-04T00:00',
      last_at: '2026-11-16T00:00',
      last_day: '2026-11-16',
      row_count: '9500',
      timed_count: '0',
      value_count: '307',
      weekday_values: '[307,0,0,0,0,0,0]',
      weekday: '2',
      first_of_month: '9',
      after_count: '0',
      before_count: '6200',
      recent: '[{"day":"2026-11-09","row_count":31},{"day":"2026-11-16","row_count":32}]',
      off_week_rows: '0',
      off_week: '[]',
      off_month_rows: '9200',
      off_month: '[{"day":"2026-11-16","row_count":32}]',
    },
    // All the rows it reads, those without a value of the date among them (DEC-UX-426).
    {
      date_index: '-1',
      first_at: null,
      last_at: null,
      last_day: null,
      row_count: '9600',
      timed_count: null,
      value_count: null,
      weekday_values: null,
      weekday: null,
      first_of_month: null,
      after_count: null,
      before_count: null,
      recent: null,
      off_week_rows: null,
      off_week: null,
      off_month_rows: null,
      off_month: null,
    },
  ],
  // One row per part and field: lead_source (0) a text and lead_count (1) a number, against the rows where lead_channel says nothing.
  digInto: [
    { part: 'number', field_index: '1', selected_rows: '40', rest_rows: '272', selected_median: '18', selected_mean: '24', rest_median: '26', rest_mean: '38', entries: 'null' },
    {
      part: 'period',
      field_index: '0',
      selected_rows: '40',
      rest_rows: '272',
      entries: '[{"value":"2026-10-26","selected_rows":10,"rest_rows":2},{"value":"2026-11-02","selected_rows":12,"rest_rows":0},{"value":"2026-11-09","selected_rows":1,"rest_rows":90},{"value":"2026-11-16","selected_rows":0,"rest_rows":80}]',
    },
    { part: 'rows', field_index: '0', selected_rows: '40', rest_rows: '272', entries: 'null' },
    { part: 'text', field_index: '0', selected_rows: '40', rest_rows: '272', entries: '[{"value":"app","selected_rows":30,"rest_rows":20},{"value":"website","selected_rows":10,"rest_rows":252}]' },
  ],
  // Per field, week_start (0), lead_count (1) and lead_channel (2): the rows with a value, per rule those that break it.
  impossibleValues: [
    {
      row_count: '312',
      filled_0: '312',
      broken_0: '2',
      rule_0_0: '0',
      rule_0_1: '2',
      breaking_0: '[{"value":null,"count":310},{"value":"2026-11-03","count":2}]',
      first_0: '2021-01-04',
      last_0: '2026-11-16',
      filled_1: '312',
      broken_1: '0',
      rule_1_0: '0',
      breaking_1: '[{"value":null,"count":312}]',
      lowest_1: '0',
      median_1: '20',
      highest_1: '400',
      filled_2: '290',
      broken_2: '0',
      rule_2_0: '0',
      breaking_2: '[{"value":null,"count":312}]',
      values_2: '2',
      top_2: '[{"value":"web","count":200},{"value":"mobile","count":90},{"value":null,"count":22}]',
    },
  ],
  // lead_source (0) against Lead sources: website and app find their one row, partner none; two sources never come up.
  relationshipsHold: [
    {
      field_index: '0',
      row_count: '312',
      left_rows: '312',
      left_values: '3',
      right_rows: '4',
      right_values: '4',
      found_rows: '300',
      top_values: '[{"value":"website","row_count":200,"finds":1},{"value":"app","row_count":100,"finds":1}]',
      tail_values: '0',
      tail_rows: '0',
      tail_finds: '0',
      tail_first: null,
      none_values: '1',
      none_rows: '12',
      none_most: '[{"value":"partner","row_count":12}]',
      twice_values: '0',
      twice_rows: '0',
      never_values: '2',
      never_rows: '2',
      never_first: '["fair","print"]',
      every_once: 'false',
      left_counts: null,
      right_counts: null,
      pairs: null,
      unpaired: null,
    },
  ],
  distributionOfCategories: [
    { field_index: '0', row_count: '1000', total_weight: '1000', value_count: '3', empty_weight: '0', others_count: '0', others_weight: '0', small_count: '0', top: '[{"value":"website","weight":"600"},{"value":"app","weight":"300"},{"value":"partner","weight":"100"}]' },
    { field_index: '1', row_count: '1000', total_weight: '1000', value_count: '2', empty_weight: '120', others_count: '0', others_weight: '0', small_count: '0', top: '[{"value":"web","weight":"700"},{"value":"mobile","weight":"180"}]' },
  ],
};

/** As the contracts count, but only the EDA-Probes Data Hub runs: a model in which an EDA can become Explored (OP-ED-09). */
const runnableOnly: NeededOf = (resource, runs) => {
  const needed = probesFor(resource.modelType).filter((probe) => PROBES[probe].runs && isNeeded(probe, resource));
  return { total: needed.length, complete: needed.filter((probe) => isComplete(probe, resource, runs)).length };
};

describe.skipIf(!url)('the routes of eda (TR-ED-01)', () => {
  const schema = `eda_api_${randomBytes(4).toString('hex')}`;
  let admin: Database<unknown>;
  let database: Database<EdaDatabase>;
  let issuer: TestIssuer;
  let app: FastifyInstance;
  /** The same eda, but counting only the EDA-Probes Data Hub runs as needed. */
  let explorer: FastifyInstance;

  /** The Resources catalogue keeps, and which each token may see; while down, catalogue does not answer. */
  const answers = new Map([WEEKLY_ANSWER, DRAFT, BARE, LEADS_ANSWER].map((answer) => [answer.id, answer]));
  const visible = new Map<string, string[]>();
  let catalogueDown = false;
  /** The mappings of a Resource with the Resources that carry their identity, before what a token sees (FR-RC-09). */
  const relatedOf = new Map<string, RelatedMapping[]>();
  /** The Resources catalogue was told are Explored; while deaf, it does not take it (TR-ED-05). */
  const told: string[] = [];
  let catalogueDeaf = false;
  /** The Collections catalogue keeps besides Credit leads, with the group of their Owner Units (DEC-SR-60). */
  const collectionsKept = new Map<string, { name: string; ownerUnitId: string | null }>();
  /** The Collections for which Clearance started (DEC-SR-65). */
  const cleared = new Set<string>();
  const catalogue: Catalogue = {
    async resource(id, authorization) {
      if (catalogueDown) throw new CatalogueUnavailable('down');
      const answer = answers.get(id);
      return answer && visible.get(authorization)?.includes(id) ? sourceOf(answer) : null;
    },
    async related(id, authorization) {
      if (catalogueDown) throw new CatalogueUnavailable('down');
      if (!answers.has(id) || !visible.get(authorization)?.includes(id)) return null;
      // The lists as far as this token sees them, as catalogue answers them (FR-RC-09).
      return (relatedOf.get(id) ?? []).map((mapping) => ({ ...mapping, resources: mapping.resources.filter((resource) => visible.get(authorization)?.includes(resource.id)) }));
    },
    async collection(id) {
      const kept = id === CREDIT.id ? { name: CREDIT.name, ownerUnitId: CREDIT_UNIT } : collectionsKept.get(id);
      return kept ? { ...kept, clearanceStarted: cleared.has(id) } : null;
    },
    async explored(resourceId) {
      if (catalogueDeaf) throw new CatalogueUnavailable('down');
      told.push(resourceId);
    },
  };

  /** What eda asked query to run, with whose token; what query answers next, once, instead of a run. */
  const asked: { resourceId: string; run: ProbeRunRequest; authorization: string }[] = [];
  let next: ProbeRunAnswer | 'down' | 'hidden' | null = null;
  /** What eda asked query to keep, opened in Query, with whose token; what query does next, once, instead (TR-ED-13). */
  const opened: { resourceId: string; open: EdaQueryRequest; authorization: string }[] = [];
  let openNext: 'down' | 'hidden' | 'forbidden' | null = null;
  /** The queries query keeps, one per EDA-Probe, field and finding, in the one Project of the EDA. */
  const kept = new Map<string, string>();
  const EDA_PROJECT = '0e1d2c3b-4a59-4687-9a0b-1c2d3e4f5a6b';
  const query: Query = {
    async run(resourceId, run, authorization) {
      asked.push({ resourceId, run, authorization });
      const instead = next;
      next = null;
      if (instead === 'down') throw new QueryUnavailable('down');
      if (instead === 'hidden') throw new QueryRefused(404, 'There is no such Resource, or you may not see it.');
      if (instead) return instead;
      return { state: 'ran', rows: run.probe === 'nullsPerKeyField' ? nullsAnswer(run.sql) : (ROWS[run.probe] ?? []), bytes: 1_200_000, runId: `q-20261121-${asked.length.toString(16).padStart(6, '0')}` };
    },
    async open(resourceId, open, authorization) {
      opened.push({ resourceId, open, authorization });
      const instead = openNext;
      openNext = null;
      if (instead === 'down') throw new QueryUnavailable('down');
      if (instead === 'hidden') throw new QueryRefused(404, 'There is no such Resource, or you may not see it.');
      if (instead === 'forbidden') throw new QueryRefused(403, 'Only who may make queries opens an EDA-Probe in Query.');
      const key = JSON.stringify([open.origin.resource, open.origin.probe, open.origin.field, open.origin.finding?.selection ?? null, open.origin.finding?.relation ?? null, open.origin.finding?.perGroup ?? null]);
      const found = kept.get(key);
      if (found) return { queryId: found, projectId: EDA_PROJECT, created: false };
      const made = `5a4b3c2d-1e0f-4a9b-8c7d-${kept.size.toString(16).padStart(12, '0')}`;
      kept.set(key, made);
      return { queryId: made, projectId: EDA_PROJECT, created: true };
    },
  };

  let dirk: string;
  let mia: string;
  let karel: string;

  beforeAll(async () => {
    admin = createDatabase<unknown>({ connectionString: url }, schema);
    await migrate({ db: admin.db, schema, migrations, serviceUser: 'postgres' });
    database = createDatabase<EdaDatabase>({ connectionString: url }, schema);
    issuer = await createTestIssuer();
    // Dirk and Mia are in Admin, which holds eda.use; Karel is a Business analyst, who does not (DEC-ED-25).
    dirk = `Bearer ${await issuer.sign({ sub: '103', name: 'Dirk Vos', as: 'admin' })}`;
    mia = `Bearer ${await issuer.sign({ sub: '104', name: 'Mia Peeters', as: 'admin' })}`;
    karel = `Bearer ${await issuer.sign({ sub: '102', name: 'Karel Leys' })}`;
    visible.set(dirk, [WEEKLY_ANSWER.id, DRAFT.id, BARE.id, LEADS_ANSWER.id]);
    visible.set(mia, [LEADS_ANSWER.id]);
    visible.set(karel, [WEEKLY_ANSWER.id]);
    const api = { edas: createEdas(database.db), catalogue, query, now: () => new Date('2026-11-21T10:00:00Z') };
    app = await buildApp({ verifier: issuer.verifier, logger: false, api });
    explorer = await buildApp({ verifier: issuer.verifier, logger: false, api: { ...api, needed: runnableOnly } });
  });

  afterAll(async () => {
    await app?.close();
    await explorer?.close();
    await database?.close();
    await sql`drop schema if exists ${sql.id(schema)} cascade`.execute(admin.db);
    await admin?.close();
  });

  const call = (authorization: string, method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, payload?: unknown, on: FastifyInstance = app) =>
    on.inject({ method, url: path, headers: { authorization }, ...(payload === undefined ? {} : { payload: payload as object }) });
  const edaOf = (id: string) => `/resources/${id}/eda`;
  const runOf = (id: string, probe: string) => `/resources/${id}/eda/probes/${probe}/runs`;
  const seenOf = (id: string, probe: string) => `/resources/${id}/eda/probes/${probe}/seen`;
  const digOf = (id: string) => `/resources/${id}/eda/dig`;
  const openOf = (id: string, probe: string) => `/resources/${id}/eda/probes/${probe}/query`;
  const fieldOf = (id: string, probe: string, field: string) => `/resources/${id}/eda/probes/${probe}/fields/${encodeURIComponent(field)}`;

  it('refuses every route to who may not explore Resources, naming eda.use (TR-ED-06)', async () => {
    for (const [method, path, payload] of [
      ['POST', edaOf(WEEKLY_ANSWER.id)],
      ['GET', edaOf(WEEKLY_ANSWER.id)],
      ['POST', runOf(WEEKLY_ANSWER.id, 'grainHolds'), {}],
      ['PUT', seenOf(WEEKLY_ANSWER.id, 'grainHolds'), { subject: '', seen: true }],
      ['POST', digOf(WEEKLY_ANSWER.id), { selection: { where: [{ kind: 'empty', field: 'lead_channel' }] } }],
      ['POST', openOf(WEEKLY_ANSWER.id, 'nullsPerKeyField'), { field: 'lead_source' }],
      ['DELETE', fieldOf(WEEKLY_ANSWER.id, 'nullsPerKeyField', 'lead_source')],
    ] as const) {
      const answer = await call(karel, method, path, payload);
      expect(answer.statusCode, `${method} ${path}`).toBe(403);
      expect(answer.json()).toMatchObject({ error: 'forbidden', permission: 'eda.use' });
    }
    expect((await app.inject({ url: edaOf(WEEKLY_ANSWER.id) })).statusCode).toBe(401);
    // The list of the EDAs is gone with the first EDA (DEC-ED-121 (2)).
    expect((await call(dirk, 'GET', '/edas')).statusCode).toBe(404);
    expect(asked).toHaveLength(0);
  });

  it('refuses every route to who holds eda.use outside the Owner Unit and the Data Team, without a Permission to renew (DEC-SR-60)', async () => {
    // Sam, a Business analyst given eda.use, sees Weekly lead volume and is not in Credit leads; Noor is.
    const exploring = startingPermissions('businessAnalyst');
    exploring['eda.use'].on = true;
    const sam = `Bearer ${await issuer.sign({ sub: '120', name: 'Sam Peeters', groups: ['03anwork0000001'], permissions: exploring })}`;
    const noor = `Bearer ${await issuer.sign({ sub: '121', name: 'Noor Janssens', groups: [CREDIT_UNIT], permissions: exploring })}`;
    visible.set(sam, [WEEKLY_ANSWER.id]);
    visible.set(noor, [WEEKLY_ANSWER.id]);
    const before = asked.length;
    for (const [method, path, payload] of [
      ['POST', edaOf(WEEKLY_ANSWER.id)],
      ['GET', edaOf(WEEKLY_ANSWER.id)],
      ['POST', runOf(WEEKLY_ANSWER.id, 'grainHolds'), {}],
      ['PUT', seenOf(WEEKLY_ANSWER.id, 'grainHolds'), { subject: '', seen: true }],
      ['POST', digOf(WEEKLY_ANSWER.id), { selection: { where: [{ kind: 'empty', field: 'lead_channel' }] } }],
      ['POST', openOf(WEEKLY_ANSWER.id, 'nullsPerKeyField'), { field: 'lead_source' }],
      ['GET', `/resources/${WEEKLY_ANSWER.id}/eda/probes/relationshipsHold/lists`],
      ['DELETE', fieldOf(WEEKLY_ANSWER.id, 'nullsPerKeyField', 'lead_source')],
    ] as const) {
      const answer = await call(sam, method, path, payload);
      expect(answer.statusCode, `${method} ${path}`).toBe(403);
      expect(answer.json()).toEqual({ error: 'forbidden', message: 'Only its Owner Unit and the Data Team explore a Resource and read its EDA.' });
    }
    expect(asked).toHaveLength(before);
    // In its Owner Unit, they get as far as anyone who explores: no EDA started yet.
    expect((await call(noor, 'GET', edaOf(WEEKLY_ANSWER.id))).json()).toEqual({ error: 'not_found', message: 'This Resource has no EDA yet.' });
  });

  it('starts an EDA from 3 · Confirmed, at most one per Resource, only on a Resource the User sees (FR-ED-02)', async () => {
    expect((await call(dirk, 'POST', edaOf('not-an-id'))).statusCode).toBe(404);
    expect((await call(mia, 'POST', edaOf(WEEKLY_ANSWER.id))).statusCode).toBe(404);
    const draft = await call(dirk, 'POST', edaOf(DRAFT.id));
    expect(draft.statusCode).toBe(422);
    expect(draft.json()).toMatchObject({ error: 'not_confirmed' });
    expect((await call(dirk, 'GET', edaOf(WEEKLY_ANSWER.id))).json()).toEqual({ error: 'not_found', message: 'This Resource has no EDA yet.' });

    const started = await call(dirk, 'POST', edaOf(WEEKLY_ANSWER.id));
    expect(started.statusCode).toBe(201);
    const view = started.json<EdaView>();
    expect(view).toMatchObject({
      resource: { id: WEEKLY_ANSWER.id, displayName: 'Weekly lead volume', modelType: 'aggregate', level: 3, collection: CREDIT },
      status: 'inProgress',
      startedBy: { id: '103', name: 'Dirk Vos' },
      exploredAt: null,
      needed: { total: 10, complete: 0 },
      // The grain holds first, while it is open (DEC-ED-37).
      next: 'grainHolds',
    });
    expect(view.resource.fields.map((field) => field.name)).toEqual(WEEKLY_ANSWER.fields.map((field) => field.name));
    expect(view.probes.every((probe) => !probe.added && probe.lastRun === null)).toBe(true);
    expect((await call(dirk, 'POST', edaOf(WEEKLY_ANSWER.id))).statusCode).toBe(409);
    expect((await call(dirk, 'GET', edaOf(WEEKLY_ANSWER.id))).json<EdaView>().startedAt).toBe(view.startedAt);
  });

  it('runs an EDA-Probe through query as the User, adds it, keeps its run and results, and answers the EDA (FR-ED-06, TR-ED-04)', async () => {
    const answer = await call(dirk, 'POST', runOf(WEEKLY_ANSWER.id, 'nullsPerKeyField'));
    expect(answer.statusCode).toBe(200);
    const ran = answer.json<RunAnswer>();
    expect(ran.state).toBe('ran');
    const last = asked.at(-1);
    expect(last).toMatchObject({ resourceId: WEEKLY_ANSWER.id, authorization: dirk, run: { probe: 'nullsPerKeyField', approve: false } });
    // The table by its full name in its own case, its partitions all kept, aggregates only.
    expect(last?.run.sql).toContain('from `immoscoop-dataplatform.dbt_prod_stacks.Weekly_Lead_Volume`');
    expect(last?.run.sql).toContain("where (`week_start` is null or `week_start` >= date '0001-01-01')");
    expect(last?.run.sql).toContain('countif(`lead_channel` is null) as empty_3');

    const eda = (ran as Extract<RunAnswer, { state: 'ran' }>).eda;
    const nulls = eda.probes.find((probe) => probe.key === 'nullsPerKeyField');
    expect(nulls).toMatchObject({ added: true, complete: true, fields: ['week_start', 'lead_source', 'lead_count', 'lead_channel'], params: {} });
    // What it read: its bytes, and its rows, those of the table, counted in the same scan (DEC-UX-426).
    expect(nulls?.lastRun).toMatchObject({ ranBy: { id: '103', name: 'Dirk Vos' }, bytes: 1_200_000, rows: 1000, fields: ['week_start', 'lead_source', 'lead_count', 'lead_channel'] });
    // Not seen yet; the Notes in force written from each result, by the strongest (DEC-ED-78): an Issue and an
    // Observation from the empty values of lead_channel, none from the others.
    const none = { strongest: null, inForce: 0 };
    expect(nulls?.lastRun?.results.map((result) => [result.subject, result.reading, result.seen, result.notes])).toEqual([
      ['week_start', 'expected', null, none],
      ['lead_source', 'look', null, none],
      ['lead_count', 'expected', null, none],
      ['lead_channel', 'judge', null, { strongest: 'issue', inForce: 2 }],
    ]);
    expect(eda.needed).toEqual({ total: 10, complete: 1 });
    // The grain holds is still open, so it stays the best next step (DEC-ED-37).
    expect(eda.next).toBe('grainHolds');
    const kept = await database.db.selectFrom('edaRuns').select(['queryRunId', 'bytes', 'rows']).execute();
    expect(kept).toEqual([{ queryRunId: expect.stringMatching(/^q-20261121-[0-9a-f]{6}$/), bytes: '1200000', rows: '1000' }]);
  });

  it('passes on what the Pre-flight asks, adding nothing, and runs once the User approves (FR-ED-06)', async () => {
    next = { state: 'approve', bytes: 300_000_000 };
    const approve = await call(dirk, 'POST', runOf(WEEKLY_ANSWER.id, 'grainHolds'), {});
    expect(approve.json()).toEqual({ state: 'approve', bytes: 300_000_000 });
    next = { state: 'refused', bytes: 3_000_000_000, reason: 'It reads 3 GB, more than one run of yours may read (1 GB), so it does not run.' };
    expect((await call(dirk, 'POST', runOf(WEEKLY_ANSWER.id, 'grainHolds'), {})).json()).toMatchObject({ state: 'refused', bytes: 3_000_000_000 });
    expect((await call(dirk, 'GET', edaOf(WEEKLY_ANSWER.id))).json<EdaView>().probes.find((probe) => probe.key === 'grainHolds')?.added).toBe(false);

    const ran = (await call(dirk, 'POST', runOf(WEEKLY_ANSWER.id, 'grainHolds'), { approve: true })).json<RunAnswer>();
    expect(asked.at(-1)?.run).toMatchObject({ probe: 'grainHolds', approve: true });
    expect(asked.at(-1)?.run.sql).toContain('group by 1, 2');
    expect(ran.state === 'ran' && ran.eda.probes.find((probe) => probe.key === 'grainHolds')?.lastRun?.results).toEqual([
      {
        subject: '',
        reading: 'expected',
        seen: null,
        notes: { strongest: null, inForce: 0 },
        data: { rows: 312, values: 312, onMoreThanOne: 0, rowsCovered: 0, emptyGrain: 0, buckets: [312, 0, 0, 0], examples: [] },
        // The run it comes from (DEC-ED-77), by its id, with what it read (DEC-UX-426).
        ran: { id: expect.any(String), at: expect.any(String), by: { id: '103', name: 'Dirk Vos' }, bytes: 1_200_000, rows: 312 },
      },
    ]);
    // With The grain holds complete, Disguised nulls is still open on all four Key Fields, the most of what is missing (DEC-ED-16).
    expect(ran.state === 'ran' && ran.eda.next).toBe('disguisedNulls');
  });

  it('runs again with other fields and parameters, which the EDA-Probe is then set on (DEC-ED-17)', async () => {
    // The measure an EDA kept from before is dropped: Volume over time has no setting (DEC-ED-81).
    const first = (await call(dirk, 'POST', runOf(WEEKLY_ANSWER.id, 'volumeOverTime'), { fields: ['loaded_at', 'week_start'], params: { measure: null } })).json<RunAnswer>();
    // Never the sum of a field: only the rows of its days, into all the rows it read (DEC-UX-426).
    expect(asked.at(-1)?.run.sql.match(/sum\([^)]*\)/g)).toEqual(['sum(row_count)']);
    const volume = first.state === 'ran' ? first.eda.probes.find((probe) => probe.key === 'volumeOverTime') : undefined;
    expect(volume).toMatchObject({ fields: ['week_start', 'loaded_at'], params: {}, complete: true });
    expect(volume?.lastRun?.results.map((result) => result.subject)).toEqual(['week_start', 'loaded_at']);

    // Without fields or parameters, it runs again as it is set (FR-ED-06), as Claude asks it (FR-ED-16).
    const same = (await call(dirk, 'POST', runOf(WEEKLY_ANSWER.id, 'volumeOverTime'))).json<RunAnswer>();
    expect(asked.at(-1)?.run.sql).toContain('count(*) as row_count');
    const kept = same.state === 'ran' ? same.eda.probes.find((probe) => probe.key === 'volumeOverTime') : undefined;
    expect(kept).toMatchObject({ fields: ['week_start', 'loaded_at'], params: {} });

    const again = (await call(dirk, 'POST', runOf(WEEKLY_ANSWER.id, 'volumeOverTime'), { fields: ['week_start'], params: {} })).json<RunAnswer>();
    const rerun = again.state === 'ran' ? again.eda.probes.find((probe) => probe.key === 'volumeOverTime') : undefined;
    expect(rerun).toMatchObject({ fields: ['week_start'], params: {} });
    expect(rerun?.lastRun?.results).toEqual([
      expect.objectContaining({ subject: 'week_start', reading: 'expected', data: expect.objectContaining({ unit: 'day', current: '2026-11-21', empty: [], today: '2026-11-21' }) }),
    ]);
    expect(await database.db.selectFrom('edaRuns').select('probe').where('probe', '=', 'volumeOverTime').execute()).toHaveLength(3);
  });

  it('runs on a selection of rows, which changes nothing of the EDA-Probe and comes back as the run itself (OP-ED-12)', async () => {
    const before = (await call(dirk, 'GET', edaOf(WEEKLY_ANSWER.id))).json<EdaView>();
    const probeOf = (view: EdaView, key: ProbeKey) => view.probes.find((probe) => probe.key === key);
    const nullsBefore = probeOf(before, 'nullsPerKeyField');
    // Every run in the view says what it ran on: the last run of an EDA-Probe, the whole table.
    expect(nullsBefore?.lastRun?.selection).toEqual({ where: [] });

    const selection = { where: [{ kind: 'saysNothing', field: 'lead_channel' }] };
    const answer = await call(dirk, 'POST', runOf(WEEKLY_ANSWER.id, 'nullsPerKeyField'), { selection });
    expect(answer.statusCode).toBe(200);
    const ran = answer.json<RanOnSelection>();
    expect(ran.state).toBe('ran');
    // Its rows are those of the selection, as query counted them (DEC-UX-426).
    expect(ran.run).toMatchObject({ ranBy: { id: '103', name: 'Dirk Vos' }, bytes: 1_200_000, rows: 1000, fields: nullsBefore?.fields, params: {}, selection });
    // A run on a selection is shown without what was seen or the Notes of the results on the whole table.
    expect(ran.run.results.map((result) => [result.subject, result.reading, result.seen, result.notes])).toEqual([
      ['week_start', 'expected', null, undefined],
      ['lead_source', 'look', null, undefined],
      ['lead_count', 'expected', null, undefined],
      ['lead_channel', 'judge', null, undefined],
    ]);
    // On those rows only, every partition kept, aggregates only.
    const sqlOf = () => asked.at(-1)?.run.sql ?? '';
    expect(sqlOf()).toContain(
      "  where (`week_start` is null or `week_start` >= date '0001-01-01')\n    and (`lead_channel` is null or lower(trim(`lead_channel`)) in ('', 'n/a', 'na', 'null', 'none', 'unknown', 'onbekend', '-', '?', 'tbd'))",
    );
    expect(sqlOf()).toContain('countif(`lead_channel` is null) as empty_3');
    // Not its last run, nor counted for complete: the EDA is as it was.
    expect(ran.run.id).not.toBe(nullsBefore?.lastRun?.id);
    expect(probeOf(ran.eda, 'nullsPerKeyField')?.lastRun).toEqual(nullsBefore?.lastRun);
    expect(ran.eda.needed).toEqual(before.needed);
    expect(ran.eda.next).toBe(before.next);

    // An EDA-Probe not added yet stays so, and one added keeps its setting, whatever the run on a selection is set on.
    const numbers = (
      await call(dirk, 'POST', runOf(WEEKLY_ANSWER.id, 'distributionOfNumbers'), {
        selection: {
          where: [
            { kind: 'range', field: 'week_start', from: '2026-01-05', before: '2026-02-02' },
            { kind: 'equals', field: 'lead_source', value: "web' or true --" },
          ],
        },
      })
    ).json<RanOnSelection>();
    expect(sqlOf()).toContain("  and (`week_start` >= date '2026-01-05' and `week_start` < date '2026-02-02')\n    and `lead_source` = 'web\\' or true --'\n");
    expect(probeOf(numbers.eda, 'distributionOfNumbers')).toMatchObject({ added: false, complete: false, fields: [], lastRun: null });
    expect(numbers.run).toMatchObject({ fields: ['lead_count'], results: [expect.objectContaining({ subject: 'lead_count', reading: 'judge' })] });
    const volume = (
      await call(dirk, 'POST', runOf(WEEKLY_ANSWER.id, 'volumeOverTime'), {
        fields: ['loaded_at'],
        params: {},
        selection: { where: [{ kind: 'equals', field: 'lead_count', value: 0 }] },
      })
    ).json<RanOnSelection>();
    expect(sqlOf()).toContain('    and `lead_count` = 0\n  group by 1, 2');
    expect(volume.run.rows).toBe(6);
    expect(volume.run).toMatchObject({ fields: ['loaded_at'], params: {}, selection: { where: [{ kind: 'equals', field: 'lead_count', value: 0 }] } });
    expect(probeOf(volume.eda, 'volumeOverTime')).toMatchObject({ fields: ['week_start'], params: {}, lastRun: probeOf(before, 'volumeOverTime')?.lastRun });

    // A selection of the whole table is a run as any other: the last run of its EDA-Probe.
    const whole = (await call(dirk, 'POST', runOf(WEEKLY_ANSWER.id, 'nullsPerKeyField'), { selection: { where: [] } })).json<RunAnswer>();
    expect(whole).not.toHaveProperty('run');
    const last = whole.state === 'ran' ? probeOf(whole.eda, 'nullsPerKeyField')?.lastRun : undefined;
    expect(last?.id).not.toBe(nullsBefore?.lastRun?.id);
    expect(last?.selection).toEqual({ where: [] });
    expect(sqlOf()).not.toContain('lower(trim(');

    // Each run is kept with what it ran on.
    const kept = await database.db.selectFrom('edaRuns').select(['probe', 'selection']).where(sql<boolean>`selection -> 'where' <> '[]'::jsonb`).orderBy('ranAt').execute();
    expect(kept.map((run) => [run.probe, run.selection.where.length])).toEqual([
      ['nullsPerKeyField', 1],
      ['distributionOfNumbers', 2],
      ['volumeOverTime', 1],
    ]);
  });

  it('says nothing by the lists of the Disguised nulls of the EDA, once added with them (OP-ED-12, DEC-ED-35)', async () => {
    const eda = await database.db.selectFrom('edas').select('id').where('resourceId', '=', WEEKLY_ANSWER.id).executeTakeFirstOrThrow();
    // Disguised nulls is added here as a run of it adds it, with the lists of this EDA, and taken out again after.
    await database.db
      .insertInto('edaProbes')
      .values({ edaId: eda.id, probe: 'disguisedNulls', fields: '["lead_channel"]', params: JSON.stringify({ lists: { text: ['Leeg'], ninesOnly: false } }), addedById: '103', addedByName: 'Dirk Vos' })
      .execute();
    try {
      const where = [
        { kind: 'saysNothing', field: 'lead_channel' },
        { kind: 'saysNothing', field: 'lead_count' },
      ];
      expect((await call(dirk, 'POST', runOf(WEEKLY_ANSWER.id, 'grainHolds'), { selection: { where } })).statusCode).toBe(200);
      expect(asked.at(-1)?.run.sql).toContain("and (`lead_channel` is null or lower(trim(`lead_channel`)) in ('', 'leeg'))");
      expect(asked.at(-1)?.run.sql).toContain('and (`lead_count` is null or `lead_count` in (-1))');
    } finally {
      await database.db.deleteFrom('edaProbes').where('edaId', '=', eda.id).where('probe', '=', 'disguisedNulls').execute();
    }
  });

  it('refuses a selection that does not fit the Resource before anything runs, whatever it holds (OP-ED-12)', async () => {
    const count = asked.length;
    const runs = await database.db.selectFrom('edaRuns').select('id').execute();
    for (const where of [
      [{ kind: 'saysNothing', field: 'no_such_field' }],
      [{ kind: 'saysNothing', field: 'lead_channel` is null or true or `lead_channel' }],
      [{ kind: 'empty', field: 'lead_channel` is null or true or `lead_channel' }],
      [{ kind: 'empty', field: 'lead_channel', sql: 'or true' }],
      [{ kind: 'equals', field: 'lead_count', value: '0 or true' }],
      [{ kind: 'equals', field: 'lead_channel', value: 0 }],
      [{ kind: 'equals', field: 'week_start', value: "2026-01-05' or true or date '2026-01-05" }],
      [{ kind: 'range', field: 'lead_count', from: '0) or (true' }],
      [{ kind: 'range', field: 'lead_channel', from: 'a', before: 'b' }],
      [{ kind: 'range', field: 'lead_count', from: 10, before: 10 }],
      [{ kind: 'where', field: 'lead_channel', sql: 'true' }],
      new Array(11).fill({ kind: 'saysNothing', field: 'lead_channel' }),
    ]) {
      const answer = await call(dirk, 'POST', runOf(WEEKLY_ANSWER.id, 'nullsPerKeyField'), { selection: { where } });
      expect(answer.statusCode, JSON.stringify(where)).toBe(400);
      expect(answer.json()).toMatchObject({ error: 'invalid_request', message: expect.any(String) });
    }
    expect(asked).toHaveLength(count);
    expect(await database.db.selectFrom('edaRuns').select('id').execute()).toHaveLength(runs.length);
  });

  it('digs into a selection against the rest through query as the User, and keeps nothing of it (TR-ED-12, FR-ED-20)', async () => {
    const before = (await call(dirk, 'GET', edaOf(WEEKLY_ANSWER.id))).json<EdaView>();
    const runs = await database.db.selectFrom('edaRuns').select('id').execute();
    const selection = { where: [{ kind: 'saysNothing', field: 'lead_channel' }] };
    const answer = await call(dirk, 'POST', digOf(WEEKLY_ANSWER.id), { selection });
    expect(answer.statusCode).toBe(200);

    // Run as a dig, with the token of the User; the selection a flag on every row, never a filter.
    const last = asked.at(-1);
    expect(last).toMatchObject({ resourceId: WEEKLY_ANSWER.id, authorization: dirk, run: { probe: 'digInto', approve: false } });
    expect(last?.run.sql).toContain(
      "coalesce((`lead_channel` is null or lower(trim(`lead_channel`)) in ('', 'n/a', 'na', 'null', 'none', 'unknown', 'onbekend', '-', '?', 'tbd')), false) as eda_selected",
    );
    expect(last?.run.sql).toContain("  from `immoscoop-dataplatform.dbt_prod_stacks.Weekly_Lead_Volume`\n  where (`week_start` is null or `week_start` >= date '0001-01-01')\n),");

    const dug = answer.json<Extract<DigAnswer, { state: 'ran' }>>();
    expect(dug).toMatchObject({ state: 'ran', selection, ranAt: '2026-11-21T10:00:00.000Z', bytes: 1_200_000 });
    expect(dug.result.rows).toEqual({ selected: 40, total: 312 });
    expect(dug.result.overTime).toEqual({
      field: 'week_start',
      unit: 'week',
      periods: [
        { start: '2026-10-26', selected: 10, total: 12 },
        { start: '2026-11-02', selected: 12, total: 12 },
        { start: '2026-11-09', selected: 1, total: 91 },
        { start: '2026-11-16', selected: 0, total: 80 },
      ],
      breakAt: '2026-11-09',
      before: 'more',
    });
    expect(dug.result.fields).toEqual([
      { field: 'lead_source', kind: 'text', values: [expect.objectContaining({ value: 'app', selected: 30, rest: 20, real: true }), expect.objectContaining({ value: 'website', selected: 10, rest: 252, real: true })] },
      { field: 'lead_count', kind: 'number', selected: { median: 18, mean: 24 }, rest: { median: 26, mean: 38 } },
    ]);

    // Not kept, and the EDA is as it was.
    expect(await database.db.selectFrom('edaRuns').select('id').execute()).toHaveLength(runs.length);
    expect((await call(dirk, 'GET', edaOf(WEEKLY_ANSWER.id))).json<EdaView>()).toEqual(before);
  });

  it('digs by the lists of the Disguised nulls of the EDA, and passes on what the Pre-flight asks (TR-ED-12, DEC-ED-35)', async () => {
    const eda = await database.db.selectFrom('edas').select('id').where('resourceId', '=', WEEKLY_ANSWER.id).executeTakeFirstOrThrow();
    const added = await database.db.selectFrom('edaProbes').select('probe').where('edaId', '=', eda.id).where('probe', '=', 'disguisedNulls').execute();
    expect(added).toHaveLength(0);
    await database.db
      .insertInto('edaProbes')
      .values({ edaId: eda.id, probe: 'disguisedNulls', fields: '["lead_channel"]', params: JSON.stringify({ lists: { text: ['Leeg'] } }), addedById: '103', addedByName: 'Dirk Vos' })
      .execute();
    try {
      const selection = { where: [{ kind: 'saysNothing', field: 'lead_channel' }] };
      expect((await call(dirk, 'POST', digOf(WEEKLY_ANSWER.id), { selection })).statusCode).toBe(200);
      expect(asked.at(-1)?.run.sql).toContain("coalesce((`lead_channel` is null or lower(trim(`lead_channel`)) in ('', 'leeg')), false)");

      next = { state: 'approve', bytes: 300_000_000 };
      expect((await call(dirk, 'POST', digOf(WEEKLY_ANSWER.id), { selection })).json()).toEqual({ state: 'approve', bytes: 300_000_000 });
      const refused: ProbeRunAnswer = { state: 'refused', bytes: 3_000_000_000, reason: 'It reads 3 GB, more than one run of yours may read (1 GB), so it does not run.' };
      next = refused;
      expect((await call(dirk, 'POST', digOf(WEEKLY_ANSWER.id), { selection })).json()).toEqual(refused);
      const approved = await call(dirk, 'POST', digOf(WEEKLY_ANSWER.id), { selection, approve: true });
      expect(approved.json<DigAnswer>().state).toBe('ran');
      expect(asked.at(-1)?.run).toMatchObject({ probe: 'digInto', approve: true });
    } finally {
      await database.db.deleteFrom('edaProbes').where('edaId', '=', eda.id).where('probe', '=', 'disguisedNulls').execute();
    }
  });

  it('refuses a dig that does not fit before anything runs, and answers as a run does when it cannot', async () => {
    const count = asked.length;
    for (const body of [
      {},
      { selection: { where: [] } },
      { selection: { where: [{ kind: 'empty', field: 'lead_channel' }] }, approve: 'yes' },
      { selection: { where: [{ kind: 'empty', field: 'lead_channel` is null or true or `lead_channel' }] } },
      { selection: { where: [{ kind: 'equals', field: 'lead_count', value: '0 or true' }] } },
      { selection: { where: [{ kind: 'range', field: 'lead_channel', from: 'a' }] } },
      { selection: { where: new Array(11).fill({ kind: 'empty', field: 'lead_channel' }) } },
      { selection: { where: [{ kind: 'empty', field: 'lead_channel' }] }, sql: 'select 1' },
    ]) {
      const answer = await call(dirk, 'POST', digOf(WEEKLY_ANSWER.id), body);
      expect(answer.statusCode, JSON.stringify(body)).toBe(400);
      expect(answer.json()).toMatchObject({ error: 'invalid_request', message: expect.any(String) });
    }
    expect(asked).toHaveLength(count);

    const selection = { where: [{ kind: 'empty', field: 'lead_channel' }] };
    // Not seen, not an ID, or without an EDA: not found, as for a run.
    expect((await call(mia, 'POST', digOf(WEEKLY_ANSWER.id), { selection })).json()).toEqual({ error: 'not_found', message: 'There is no such Resource, or you may not see it.' });
    expect((await call(dirk, 'POST', digOf('weekly'), { selection })).statusCode).toBe(404);
    expect((await call(dirk, 'POST', digOf(DRAFT.id), { selection })).json()).toEqual({ error: 'not_found', message: 'This Resource has no EDA yet.' });
    expect(asked).toHaveLength(count);

    next = 'hidden';
    expect((await call(dirk, 'POST', digOf(WEEKLY_ANSWER.id), { selection })).statusCode).toBe(404);
    next = 'down';
    expect((await call(dirk, 'POST', digOf(WEEKLY_ANSWER.id), { selection })).statusCode).toBe(503);
    next = { state: 'ran', rows: [{ part: 'everything', field_index: '0' }], bytes: 10, runId: 'q-20261121-eeeeee' };
    const bad = await call(dirk, 'POST', digOf(WEEKLY_ANSWER.id), { selection });
    expect(bad.statusCode).toBe(502);
    expect(bad.json()).toMatchObject({ error: 'bad_answer' });
  });

  it('says what does not fit, and what cannot run here', async () => {
    expect((await call(dirk, 'POST', runOf(WEEKLY_ANSWER.id, 'noSuchProbe'))).statusCode).toBe(404);
    expect((await call(dirk, 'POST', runOf(WEEKLY_ANSWER.id, 'spread'))).json()).toEqual({ error: 'cannot_run', message: 'Data Hub does not run Spread yet (OP-ED-09).' });
    expect((await call(dirk, 'POST', runOf(WEEKLY_ANSWER.id, 'distributionOfNumbers'), { fields: ['lead_channel'] })).statusCode).toBe(400);
    expect((await call(dirk, 'POST', runOf(WEEKLY_ANSWER.id, 'nullsPerKeyField'), { sql: 'select 1' })).statusCode).toBe(400);
    expect((await call(dirk, 'POST', runOf(DRAFT.id, 'nullsPerKeyField'))).json()).toEqual({ error: 'not_found', message: 'This Resource has no EDA yet.' });
    expect((await call(dirk, 'POST', edaOf(BARE.id))).statusCode).toBe(201);
    const noGrain = await call(dirk, 'POST', runOf(BARE.id, 'grainHolds'));
    expect(noGrain.statusCode).toBe(422);
    expect(noGrain.json<{ message: string }>().message).toMatch(/records its grain first/);
  });

  it('answers 503 when query or catalogue does not answer, and passes on what query refuses', async () => {
    const before = await database.db.selectFrom('edaRuns').select('id').execute();
    next = 'down';
    expect((await call(dirk, 'POST', runOf(WEEKLY_ANSWER.id, 'distributionOfNumbers'))).statusCode).toBe(503);
    next = 'hidden';
    expect((await call(dirk, 'POST', runOf(WEEKLY_ANSWER.id, 'distributionOfNumbers'))).statusCode).toBe(404);
    // An answer of another shape than the SQL asks: a field it did not run on.
    next = { state: 'ran', rows: [{ field_index: '9', key_index: '-1', row_count: '10', empty_count: '0', eda_values: null }], bytes: 10, runId: 'q-20261121-ffffff' };
    expect((await call(dirk, 'POST', runOf(WEEKLY_ANSWER.id, 'nullsPerKeyField'))).statusCode).toBe(502);
    expect(await database.db.selectFrom('edaRuns').select('id').execute()).toHaveLength(before.length);
    catalogueDown = true;
    try {
      expect((await call(dirk, 'GET', edaOf(WEEKLY_ANSWER.id))).statusCode).toBe(503);
    } finally {
      catalogueDown = false;
    }
  });

  it('marks a result Seen by who works on the EDA, or no longer, and keeps the Notes as they are (FR-ED-32, DEC-RC-45)', async () => {
    const path = seenOf(WEEKLY_ANSWER.id, 'nullsPerKeyField');
    expect((await call(dirk, 'PUT', path, { subject: 'lead_channel', seen: 'yes' })).statusCode).toBe(400);
    expect((await call(dirk, 'PUT', path, { subject: 'lead_channel', reading: 'known' })).statusCode).toBe(400);
    expect((await call(dirk, 'PUT', path, { subject: 'lead_origin', seen: true })).statusCode).toBe(404);
    expect((await call(dirk, 'PUT', seenOf(WEEKLY_ANSWER.id, 'distributionOfNumbers'), { subject: 'lead_count', seen: true })).statusCode).toBe(404);
    expect((await call(dirk, 'PUT', seenOf(WEEKLY_ANSWER.id, 'nothing'), { subject: '', seen: true })).statusCode).toBe(404);

    const seen = await call(dirk, 'PUT', path, { subject: 'lead_channel', seen: true });
    expect(seen.statusCode).toBe(200);
    const result = (view: EdaView, subject: string) => view.probes.find((probe) => probe.key === 'nullsPerKeyField')?.lastRun?.results.find((one) => one.subject === subject);
    expect(result(seen.json<EdaView>(), 'lead_channel')?.seen).toEqual({ by: { id: '103', name: 'Dirk Vos' }, at: expect.any(String) });
    // Seen changes nothing of the Notes written from it: the cell keeps its colour (DEC-ED-78).
    expect(result(seen.json<EdaView>(), 'lead_channel')?.notes).toEqual({ strongest: 'issue', inForce: 2 });
    expect(result(seen.json<EdaView>(), 'lead_source')?.seen).toBeNull();

    // Seen again: kept once, as last seen.
    expect((await call(dirk, 'PUT', path, { subject: 'lead_channel', seen: true })).statusCode).toBe(200);
    expect(await database.db.selectFrom('edaSeen').selectAll().execute()).toHaveLength(1);

    // No longer seen: the mark goes.
    const unseen = await call(dirk, 'PUT', path, { subject: 'lead_channel', seen: false });
    expect(result(unseen.json<EdaView>(), 'lead_channel')?.seen).toBeNull();
    expect(await database.db.selectFrom('edaSeen').selectAll().execute()).toEqual([]);
    expect((await call(dirk, 'PUT', path, { subject: 'lead_channel', seen: false })).statusCode).toBe(200);

    // On the table as a whole, the subject is empty.
    const grain = await call(dirk, 'PUT', seenOf(WEEKLY_ANSWER.id, 'grainHolds'), { subject: '', seen: true });
    expect(grain.json<EdaView>().probes.find((probe) => probe.key === 'grainHolds')?.lastRun?.results[0]?.seen?.by).toEqual({ id: '103', name: 'Dirk Vos' });
  });

  it('runs Distribution of categories weighed as asked, and Date range against the Reliable Since of the Resource Card (FR-ED-17, FR-ED-18)', async () => {
    const weighed = (await call(dirk, 'POST', runOf(WEEKLY_ANSWER.id, 'distributionOfCategories'), {})).json<RunAnswer>();
    expect(asked.at(-1)?.run).toMatchObject({ probe: 'distributionOfCategories', approve: false });
    // The sum of what adds up, every partition kept, the 10 heaviest values only.
    expect(asked.at(-1)?.run.sql).toContain('coalesce(sum(`lead_count`), 0) as weight');
    expect(asked.at(-1)?.run.sql).toContain("where (`week_start` is null or `week_start` >= date '0001-01-01')");
    expect(asked.at(-1)?.run.sql).toContain('if(place <= 10, struct(v as value, weight), null)');
    const categories = weighed.state === 'ran' ? weighed.eda.probes.find((probe) => probe.key === 'distributionOfCategories') : undefined;
    expect(categories).toMatchObject({ added: true, complete: true, fields: ['lead_source', 'lead_channel'], params: {} });
    expect(categories?.lastRun?.results.map((result) => [result.subject, result.reading])).toEqual([
      ['lead_source', 'judge'],
      ['lead_channel', 'judge'],
    ]);
    expect(categories?.lastRun?.results[1]?.data).toEqual({
      weighedBy: 'lead_count',
      total: 1000,
      values: 2,
      top: [
        { value: 'web', weight: 700, share: 0.7 },
        { value: 'mobile', weight: 180, share: 0.18 },
      ],
      others: { values: 0, weight: 0, share: 0 },
      empty: { weight: 120, share: 0.12 },
      small: 0,
    });

    // By rows, as chosen, which it is then set on; a unique count never adds up.
    expect((await call(dirk, 'POST', runOf(WEEKLY_ANSWER.id, 'distributionOfCategories'), { params: { weighedBy: 'unique_applicants' } })).statusCode).toBe(400);
    const byRows = (await call(dirk, 'POST', runOf(WEEKLY_ANSWER.id, 'distributionOfCategories'), { params: { weighedBy: null } })).json<RunAnswer>();
    expect(asked.at(-1)?.run.sql).toContain('count(*) as weight');
    const rerun = byRows.state === 'ran' ? byRows.eda.probes.find((probe) => probe.key === 'distributionOfCategories') : undefined;
    expect(rerun).toMatchObject({ params: { weighedBy: null } });
    expect(rerun?.lastRun?.results[0]?.data).toMatchObject({ weighedBy: null, values: 3 });

    const range = (await call(dirk, 'POST', runOf(WEEKLY_ANSWER.id, 'dateRange'))).json<RunAnswer>();
    expect(asked.at(-1)?.run.sql).toContain("format_date('%F', max(eda_days.eda_day)) as last_day");
    const dates = range.state === 'ran' ? range.eda.probes.find((probe) => probe.key === 'dateRange') : undefined;
    expect(dates).toMatchObject({ added: true, complete: true, fields: ['week_start'] });
    // Today in Brussels is Saturday 21 November 2026: the week of 16 November is current, and up to date under the
    // default of a week, two weeks (DEC-ED-90).
    expect(dates?.lastRun?.results).toEqual([
      {
        subject: 'week_start',
        reading: 'expected',
        seen: null,
        notes: { strongest: null, inForce: 0 },
        data: {
          unit: 'week',
          first: '2021-01-04',
          last: '2026-11-16',
          periods: 307,
          current: '2026-11-16',
          behind: 0,
          reliableSince: '2025-01-01',
          beforeReliable: 208,
          today: '2026-11-21',
          step: 'week',
          timed: false,
          firstAt: '2021-01-04T00:00',
          lastAt: '2026-11-16T00:00',
          rows: 9500,
          timedRows: 0,
          values: 307,
          weekdays: 1,
          weekday: 1,
          onStep: 307,
          off: { values: 0, rows: 0, top: [] },
          after: 0,
          beforeRows: 6200,
          recentFrom: '2026-09-01',
          recent: [
            { day: '2026-11-09', rows: 31 },
            { day: '2026-11-16', rows: 32 },
          ],
          limit: 'twoWeeks',
        },
        // All the rows it read, those without a value of the date among them (DEC-UX-426).
        ran: { id: expect.any(String), at: expect.any(String), by: { id: '103', name: 'Dirk Vos' }, bytes: 1_200_000, rows: 9600 },
      },
    ]);
    expect((await call(dirk, 'POST', runOf(WEEKLY_ANSWER.id, 'dateRange'), { fields: ['lead_source'] })).statusCode).toBe(400);
    expect(range.state === 'ran' && range.eda.needed).toEqual({ total: 10, complete: 5 });
  });

  it('never becomes Explored while a needed EDA-Probe Data Hub cannot run yet is not complete (OP-ED-09)', async () => {
    for (const probe of ['grainHolds', 'dateRange', 'volumeOverTime', 'nullsPerKeyField', 'disguisedNulls', 'distributionOfNumbers', 'distributionOfCategories']) {
      expect((await call(dirk, 'POST', runOf(WEEKLY_ANSWER.id, probe))).statusCode, probe).toBe(200);
    }
    // Impossible values runs once lead_channel, a text, has a rule of the Owner (DEC-ED-30).
    const rules = { lead_channel: [{ by: 'owner', kind: 'onlyValues', values: ['web', 'mobile'] }] };
    expect((await call(dirk, 'POST', runOf(WEEKLY_ANSWER.id, 'impossibleValues'), { params: { rules } })).statusCode).toBe(200);
    // Every EDA-Probe Data Hub runs is complete but Relationships hold, the next; Spread does not run yet.
    const view = (await call(dirk, 'GET', edaOf(WEEKLY_ANSWER.id))).json<EdaView>();
    expect(view).toMatchObject({ status: 'inProgress', exploredAt: null, needed: { total: 10, complete: 8 }, next: 'relationshipsHold' });
    expect(told).toHaveLength(0);
    // Each last run tells the rows it read, as its EDA-Probe counted them in the same scan (DEC-UX-426): Volume over time
    // and Date range the rows without a value of the date too.
    expect(Object.fromEntries(view.probes.map((probe) => [probe.key, probe.lastRun?.rows]))).toEqual({
      grainHolds: 312,
      dateRange: 9600,
      volumeOverTime: 6,
      nullsPerKeyField: 1000,
      disguisedNulls: 1000,
      distributionOfNumbers: 312,
      distributionOfCategories: 1000,
      impossibleValues: 312,
      relationshipsHold: undefined,
      spread: undefined,
    });
  });

  it('becomes Explored once every needed EDA-Probe is complete, and tells catalogue until it heard it (FR-ED-12, TR-ED-05)', async () => {
    const started = await call(dirk, 'POST', edaOf(LEADS_ANSWER.id), undefined, explorer);
    expect(started.json<EdaView>().needed).toEqual({ total: 8, complete: 0 });
    for (const probe of ['grainHolds', 'dateRange', 'nullsPerKeyField', 'disguisedNulls', 'volumeOverTime', 'distributionOfCategories']) {
      const ran = (await call(dirk, 'POST', runOf(LEADS_ANSWER.id, probe), {}, explorer)).json<RunAnswer>();
      expect(ran.state === 'ran' && ran.eda.status).toBe('inProgress');
    }
    // Impossible values, with a rule of the Owner on each Key Field Data Hub fills in none for: lead_id is an identifier,
    // so any value of it can be true (DEC-ED-57).
    const rules = {
      lead_id: [{ by: 'owner', kind: 'anyValue', why: 'an identifier from the tracker' }],
      price: [{ by: 'owner', kind: 'notNegative' }],
      channel: [{ by: 'owner', kind: 'onlyValues', values: ['web', 'app'] }],
    };
    const impossible = (await call(dirk, 'POST', runOf(LEADS_ANSWER.id, 'impossibleValues'), { params: { rules } }, explorer)).json<RunAnswer>();
    expect(impossible.state === 'ran' && impossible.eda.status).toBe('inProgress');
    // catalogue does not take it the first time: the EDA is Explored all the same, and catalogue is told again.
    catalogueDeaf = true;
    const last = (await call(dirk, 'POST', runOf(LEADS_ANSWER.id, 'distributionOfNumbers'), {}, explorer)).json<RunAnswer>();
    catalogueDeaf = false;
    expect(last.state === 'ran' && last.eda).toMatchObject({ status: 'explored', exploredAt: expect.any(String), needed: { total: 8, complete: 8 } });
    expect(told).toHaveLength(0);
    const row = () => database.db.selectFrom('edas').select(['status', 'exploredAt', 'toldAt']).where('resourceId', '=', LEADS_ANSWER.id).executeTakeFirstOrThrow();
    expect(await row()).toMatchObject({ status: 'explored', toldAt: null });

    await call(dirk, 'GET', edaOf(LEADS_ANSWER.id), undefined, explorer);
    expect(told).toEqual([LEADS_ANSWER.id]);
    expect((await row()).toldAt).toBeInstanceOf(Date);
    answers.set(LEADS_ANSWER.id, { ...LEADS_ANSWER, explored: true });
    await call(dirk, 'GET', edaOf(LEADS_ANSWER.id), undefined, explorer);
    expect(told).toHaveLength(1);
    // A catalogue that does not keep it is told again.
    answers.set(LEADS_ANSWER.id, { ...LEADS_ANSWER, explored: false });
    await call(dirk, 'GET', edaOf(LEADS_ANSWER.id), undefined, explorer);
    expect(told).toHaveLength(2);

    // What counts as needed later, a run or a reading lowers nothing (FR-ED-12): here Impossible values set on one field.
    expect((await call(dirk, 'POST', runOf(LEADS_ANSWER.id, 'impossibleValues'), { fields: ['created_at'] })).statusCode).toBe(200);
    const later = (await call(dirk, 'GET', edaOf(LEADS_ANSWER.id))).json<EdaView>();
    expect(later.status).toBe('explored');
    expect(later.needed.complete).toBeLessThan(later.needed.total);
  });
  describe('opening an EDA-Probe in Query (DEC-ED-43 to DEC-ED-47, TR-ED-13)', () => {
    /** The last run of an EDA-Probe of Weekly lead volume, as the EDA holds it. */
    const lastRunOf = async (probe: ProbeKey) =>
      (await call(dirk, 'GET', edaOf(WEEKLY_ANSWER.id))).json<EdaView>().probes.find((one) => one.key === probe)?.lastRun as RunView;
    const gap = { label: 'the week of 2 Nov 2026', selection: { where: [{ kind: 'range', field: 'week_start', from: '2026-11-02', before: '2026-11-09' }] } };

    it("opens one field: the SQL it ran on it, readable, as the User's own query, made once (DEC-ED-44)", async () => {
      const last = await lastRunOf('nullsPerKeyField');
      const before = await database.db.selectFrom('edaRuns').select('id').execute();
      const answer = await call(dirk, 'POST', openOf(WEEKLY_ANSWER.id, 'nullsPerKeyField'), { field: 'lead_source' });
      expect(answer.statusCode).toBe(201);
      expect(answer.json()).toEqual({ queryId: expect.any(String), projectId: EDA_PROJECT, created: true });
      const sent = opened.at(-1);
      expect(sent).toMatchObject({ resourceId: WEEKLY_ANSWER.id, authorization: dirk });
      expect(sent?.open).toEqual({
        origin: { resource: WEEKLY_ANSWER.id, probe: 'nullsPerKeyField', field: 'lead_source', finding: null, ranAt: last.ranAt },
        name: 'Nulls per Key Field · lead_source',
        question: 'How many rows leave lead_source empty?',
        sql: expect.any(String),
        again: false,
      });
      // Where it came from and what its columns hold, then the SQL it ran, without the line for the Query Log.
      const lines = sent?.open.sql.split('\n') ?? [];
      expect(lines.slice(0, 3)).toEqual([
        `-- From the EDA: Nulls per Key Field · lead_source, as it ran on ${dayIn(new Date(last.ranAt))}`,
        '-- Its columns:',
        '--   field_index: the field, 0 for lead_source',
      ]);
      expect(lines[6]).toBe('with eda_groups as (');
      expect(sent?.open.sql).toContain('    countif(`lead_source` is null) as empty_0,');
      expect(sent?.open.sql).toContain("  where (`week_start` is null or `week_start` >= date '0001-01-01')\n  group by 1, 2");
      expect(sent?.open.sql).not.toContain('-- EDA-Probe');
      // It runs nothing and changes nothing of the EDA.
      expect(await database.db.selectFrom('edaRuns').select('id').execute()).toHaveLength(before.length);

      // Again, by anyone: the same query, its SQL taken anew with again.
      const twice = await call(dirk, 'POST', openOf(WEEKLY_ANSWER.id, 'nullsPerKeyField'), { field: 'lead_source', again: true });
      expect(twice.statusCode).toBe(200);
      expect(twice.json()).toEqual({ ...answer.json(), created: false });
      expect(opened.at(-1)?.open).toMatchObject({ again: true, sql: sent?.open.sql });
    });

    it('opens all the fields of its last run, with its settings then', async () => {
      const last = await lastRunOf('volumeOverTime');
      const answer = await call(dirk, 'POST', openOf(WEEKLY_ANSWER.id, 'volumeOverTime'));
      expect(answer.statusCode).toBe(201);
      const sent = opened.at(-1)?.open;
      expect(sent).toMatchObject({ origin: { probe: 'volumeOverTime', field: null, finding: null }, name: 'Volume over time, with empty periods' });
      expect(sent?.question).toBe(`How many rows come in per period of ${last.fields.length === 1 ? last.fields[0] : `each of ${last.fields.join(', ')}`}, and which periods have none?`);
      expect(sent?.sql.split('\n').slice(0, 2)).toEqual([
        `-- From the EDA: Volume over time, with empty periods · all its fields, as it ran on ${dayIn(new Date(last.ranAt))}`,
        '-- Its columns:',
      ]);
      expect(sent?.sql).toContain('count(*) as row_count');
      expect(sent?.sql.match(/sum\([^)]*\)/g)).toEqual(['sum(row_count)']);
    });

    it('opens a finding: narrowed to its rows, a query of its own (DEC-ED-45)', async () => {
      const answer = await call(dirk, 'POST', openOf(WEEKLY_ANSWER.id, 'volumeOverTime'), { field: 'week_start', finding: gap });
      expect(answer.statusCode).toBe(201);
      const sent = opened.at(-1)?.open;
      expect(sent?.origin).toMatchObject({ field: 'week_start', finding: gap });
      expect(sent?.name).toBe('Volume over time, with empty periods · week_start · the week of 2 Nov 2026');
      expect(sent?.question).toBe('How many rows come in per period of week_start, and which periods have none? The finding: the week of 2 Nov 2026.');
      expect(sent?.sql.split('\n')[1]).toBe('-- The finding: the week of 2 Nov 2026. It reads only the rows where week_start is from 2026-11-02 to before 2026-11-09.');
      expect(sent?.sql).toContain("    and (`week_start` >= date '2026-11-02' and `week_start` < date '2026-11-09')\n  group by 1, 2");
      // The same field without the finding is another query.
      expect((await call(dirk, 'POST', openOf(WEEKLY_ANSWER.id, 'volumeOverTime'), { field: 'week_start' })).json()).toMatchObject({ created: true });
    });

    it('opens a tile of Nulls with a whole number as the text of its digits, every one kept (DEC-ED-115)', async () => {
      // 2^53 + 1, which a number of JavaScript would round to 2^53.
      const tile = { label: 'lead_count 9007199254740993', selection: { where: [{ kind: 'empty', field: 'lead_source' }, { kind: 'equals', field: 'lead_count', value: '9007199254740993' }] } };
      const answer = await call(dirk, 'POST', openOf(WEEKLY_ANSWER.id, 'nullsPerKeyField'), { field: 'lead_source', finding: tile });
      expect(answer.statusCode).toBe(201);
      const sent = opened.at(-1)?.open;
      expect(sent?.origin.finding).toEqual(tile);
      expect(sent?.sql).toContain('  and `lead_count` = 9007199254740993\n');
      // Digits its type does not hold are refused, never written.
      const fraction = { ...tile, selection: { where: [{ kind: 'equals', field: 'lead_count', value: '1.5' }] } };
      expect((await call(dirk, 'POST', openOf(WEEKLY_ANSWER.id, 'nullsPerKeyField'), { field: 'lead_source', finding: fraction })).statusCode).toBe(400);
    });

    it('refuses what was not added, has not run, or did not run on that field, and what does not fit', async () => {
      // Lead sources has an EDA, without any EDA-Probe added.
      const notAdded = await call(dirk, 'POST', openOf(BARE.id, 'nullsPerKeyField'));
      expect(notAdded.statusCode).toBe(409);
      expect(notAdded.json()).toEqual({ error: 'not_added', message: 'Nulls per Key Field is not added to this EDA: add it and run it first.' });
      const eda = await database.db.selectFrom('edas').select('id').where('resourceId', '=', BARE.id).executeTakeFirstOrThrow();
      await database.db.insertInto('edaProbes').values({ edaId: eda.id, probe: 'disguisedNulls', fields: '["lead_channel"]', params: '{}', addedById: '103', addedByName: 'Dirk Vos' }).execute();
      try {
        const notRun = await call(dirk, 'POST', openOf(BARE.id, 'disguisedNulls'));
        expect(notRun.statusCode).toBe(409);
        expect(notRun.json()).toEqual({ error: 'not_run', message: 'Disguised nulls has not run yet: run it first.' });
      } finally {
        await database.db.deleteFrom('edaProbes').where('edaId', '=', eda.id).execute();
      }
      const last = await lastRunOf('volumeOverTime');
      expect(last.fields).not.toContain('loaded_at');
      const otherField = await call(dirk, 'POST', openOf(WEEKLY_ANSWER.id, 'volumeOverTime'), { field: 'loaded_at' });
      expect(otherField.statusCode).toBe(409);
      expect(otherField.json()).toMatchObject({ error: 'not_run', message: expect.stringContaining('did not run on loaded_at') });

      for (const [path, payload] of [
        [openOf(WEEKLY_ANSWER.id, 'nullsPerKeyField'), { field: 'nope' }],
        [openOf(WEEKLY_ANSWER.id, 'grainHolds'), { field: 'week_start' }],
        [openOf(WEEKLY_ANSWER.id, 'volumeOverTime'), { finding: { label: 'a gap', selection: { where: [{ kind: 'range', field: 'lead_source', from: 1 }] } } }],
        [openOf(WEEKLY_ANSWER.id, 'volumeOverTime'), { finding: { label: 'everything', selection: { where: [] } } }],
        [openOf(WEEKLY_ANSWER.id, 'volumeOverTime'), { sql: 'select 1' }],
      ] as const) {
        expect((await call(dirk, 'POST', path, payload)).statusCode, JSON.stringify(payload)).toBe(400);
      }
      expect((await call(dirk, 'POST', openOf(WEEKLY_ANSWER.id, 'everything'))).statusCode).toBe(404);
      expect((await call(dirk, 'POST', openOf(DRAFT.id, 'nullsPerKeyField'))).json()).toEqual({ error: 'not_found', message: 'This Resource has no EDA yet.' });
      expect((await call(mia, 'POST', openOf(WEEKLY_ANSWER.id, 'nullsPerKeyField'))).statusCode).toBe(404);
    });

    it('passes on what query refuses, and answers 503 when it does not answer', async () => {
      openNext = 'forbidden';
      const forbidden = await call(dirk, 'POST', openOf(WEEKLY_ANSWER.id, 'nullsPerKeyField'));
      expect(forbidden.statusCode).toBe(403);
      expect(forbidden.json()).toEqual({ error: 'forbidden', message: 'Only who may make queries opens an EDA-Probe in Query.' });
      openNext = 'hidden';
      expect((await call(dirk, 'POST', openOf(WEEKLY_ANSWER.id, 'nullsPerKeyField'))).statusCode).toBe(404);
      openNext = 'down';
      expect((await call(dirk, 'POST', openOf(WEEKLY_ANSWER.id, 'nullsPerKeyField'))).statusCode).toBe(503);
    });
  });

  describe('Volume over time per week opened in Query (DEC-ED-120, DEC-ED-123 (5))', () => {
    /** A Resource of its own, so that what the tests before hold stays as it is. */
    const PER_WEEK: CatalogueResource = { ...WEEKLY_ANSWER, id: 'd1e2f3a4-5b6c-4d7e-8f9a-0b1c2d3e4f5a', displayName: 'Weekly lead sources' };
    const ALL_DAYS = ROWS.volumeOverTime ?? [];
    const weeks = { label: 'the weeks of 26 Oct and 2 Nov 2026', selection: { where: [{ kind: 'range', field: 'week_start', from: '2026-10-26', before: '2026-11-03' }] } };

    beforeAll(async () => {
      answers.set(PER_WEEK.id, PER_WEEK);
      visible.get(dirk)?.push(PER_WEEK.id);
      expect((await call(dirk, 'POST', edaOf(PER_WEEK.id))).statusCode).toBe(201);
      // BigQuery answers a row per Monday with rows: week_start comes once a week, 32 lead sources a week.
      ROWS.volumeOverTime = [
        ...['2026-10-05', '2026-10-12', '2026-10-19', '2026-10-26', '2026-11-02', '2026-11-09', '2026-11-16'].map((day) => ({ date_index: '0', day, row_count: '32' })),
        { date_index: '-1', day: null, row_count: '224' },
      ];
      expect((await call(dirk, 'POST', runOf(PER_WEEK.id, 'volumeOverTime'), { fields: ['week_start'], params: {} })).statusCode).toBe(200);
    });
    afterAll(() => {
      ROWS.volumeOverTime = ALL_DAYS;
    });

    it('keeps a result per week, with the step it found', async () => {
      const view = (await call(dirk, 'GET', edaOf(PER_WEEK.id))).json<EdaView>();
      const result = view.probes.find((one) => one.key === 'volumeOverTime')?.lastRun?.results.find((one) => one.subject === 'week_start');
      expect(result?.data).toMatchObject({ unit: 'week', stepFound: { weekday: 1, days: 7, onStep: 7 }, current: '2026-11-16', units: [] });
      expect((result?.data as VolumeResult).periods.map((period) => period.start)).toEqual(['2026-10-05', '2026-10-12', '2026-10-19', '2026-10-26', '2026-11-02', '2026-11-09', '2026-11-16']);
    });

    it('opens Investigate in Query per week, and selected weeks per week and per lead source, each a query of its own', async () => {
      const field = await call(dirk, 'POST', openOf(PER_WEEK.id, 'volumeOverTime'), { field: 'week_start' });
      expect(field.statusCode).toBe(201);
      const own = opened.at(-1)?.open;
      expect(own?.sql.split('\n')[1]).toBe('-- It counts the rows per week: its result counts week_start per week, as its rows come once a week.');
      expect(own?.sql).toContain('date_trunc(`week_start`, week(monday)) as `week_start`,');
      expect(own?.sql).not.toContain('eda_days');

      // What the chart shows, counted per week, and the same weeks selected, per week and per lead source.
      const shown = await call(dirk, 'POST', openOf(PER_WEEK.id, 'volumeOverTime'), { field: 'week_start', finding: weeks });
      expect(shown.statusCode).toBe(201);
      expect(opened.at(-1)?.open.sql).not.toContain('`lead_source`');
      const selected = await call(dirk, 'POST', openOf(PER_WEEK.id, 'volumeOverTime'), { field: 'week_start', finding: { ...weeks, perGroup: true } });
      expect(selected.statusCode).toBe(201);
      const sent = opened.at(-1)?.open;
      expect(sent?.origin).toMatchObject({ field: 'week_start', finding: { ...weeks, perGroup: true } });
      expect(sent?.sql).toContain("from unnest(generate_date_array(date '2026-10-26', date '2026-11-02', interval 1 week)) as `week_start`");
      expect(sent?.sql).toContain('order by `week_start`, `lead_source`');

      // Only Volume over time counts selected periods per group.
      const other = await call(dirk, 'POST', openOf(PER_WEEK.id, 'nullsPerKeyField'), { field: 'lead_source', finding: { ...weeks, perGroup: true } });
      expect(other.statusCode).toBe(400);
      expect(other.json()).toEqual({ error: 'invalid_request', message: 'Only Volume over time counts selected periods per group, not Nulls per Key Field.' });
    });
  });

  describe('a run on some of the fields of an EDA-Probe (DEC-ED-77)', () => {
    /** A Resource of its own, so that what the tests before hold stays as it is. */
    const SPLIT: CatalogueResource = { ...WEEKLY_ANSWER, id: 'b7c8d9e0-3f4a-4b5c-8d6e-7f8a9b0c1d2e', displayName: 'Split leads' };
    const KEY_FIELDS = ['week_start', 'lead_source', 'lead_count', 'lead_channel'];
    const probeIn = (view: EdaView, key: ProbeKey) => view.probes.find((one) => one.key === key) as EdaView['probes'][number];
    const viewNow = async () => (await call(dirk, 'GET', edaOf(SPLIT.id))).json<EdaView>();
    const resultIn = (probe: EdaView['probes'][number], subject: string) => probe.lastRun?.results.find((result) => result.subject === subject);
    /** The fields the newest run of an EDA-Probe of Split leads ran on, as eda keeps it. */
    const newestRun = async (probe: ProbeKey) =>
      (
        await database.db
          .selectFrom('edaRuns')
          .innerJoin('edas', 'edas.id', 'edaRuns.edaId')
          .select(['edaRuns.fields'])
          .where('edas.resourceId', '=', SPLIT.id)
          .where('edaRuns.probe', '=', probe)
          .orderBy('edaRuns.ranAt', 'desc')
          .executeTakeFirstOrThrow()
      ).fields;

    beforeAll(async () => {
      answers.set(SPLIT.id, SPLIT);
      visible.get(dirk)?.push(SPLIT.id);
      expect((await call(dirk, 'POST', edaOf(SPLIT.id))).statusCode).toBe(201);
      expect((await call(dirk, 'POST', runOf(SPLIT.id, 'nullsPerKeyField'))).statusCode).toBe(200);
    });

    it('runs only on the fields asked, stays set on all, and the others keep the result of their own last run', async () => {
      const before = probeIn(await viewNow(), 'nullsPerKeyField');
      expect(resultIn(before, 'lead_channel')?.data).toMatchObject({ empty: 7 });
      const answer = await call(dirk, 'POST', runOf(SPLIT.id, 'nullsPerKeyField'), { fields: KEY_FIELDS, runOn: ['lead_channel'] });
      expect(answer.statusCode).toBe(200);
      const sql = asked.at(-1)?.run.sql ?? '';
      expect(sql).toContain('countif(`lead_channel` is null) as empty_0');
      // The other fields are no field it runs on; they are Key Fields its empty rows are grouped by (DEC-ED-101).
      for (const field of ['lead_source', 'lead_count']) expect(sql).not.toContain(`countif(\`${field}\` is null)`);
      expect(await newestRun('nullsPerKeyField')).toEqual(['lead_channel']);

      const nulls = probeIn(answer.json<Extract<RunAnswer, { state: 'ran' }>>().eda, 'nullsPerKeyField');
      expect(nulls).toMatchObject({ added: true, complete: true, fields: KEY_FIELDS });
      expect(nulls.lastRun).toMatchObject({ fields: KEY_FIELDS, ranBy: { id: '103', name: 'Dirk Vos' } });
      expect(nulls.lastRun?.results.map((result) => result.subject)).toEqual(KEY_FIELDS);
      // The field asked has the result of this run; the others keep theirs, of the run before.
      // Each result names the run it comes from by its id (DEC-UX-426): this one, or the one before.
      expect(resultIn(nulls, 'lead_channel')).toMatchObject({ data: { empty: 0 }, ran: { id: nulls.lastRun?.id, at: nulls.lastRun?.ranAt, rows: 1000 } });
      expect(nulls.lastRun?.ranAt).not.toBe(before.lastRun?.ranAt);
      expect(nulls.lastRun?.id).not.toBe(before.lastRun?.id);
      for (const field of ['week_start', 'lead_source', 'lead_count']) {
        expect(resultIn(nulls, field), field).toEqual({
          ...resultIn(before, field),
          ran: { id: before.lastRun?.id, at: before.lastRun?.ranAt, by: { id: '103', name: 'Dirk Vos' }, bytes: 1_200_000, rows: 1000 },
        });
      }
      // A result kept from the run before is marked Seen as any result of the last run.
      expect((await call(dirk, 'PUT', seenOf(SPLIT.id, 'nullsPerKeyField'), { subject: 'lead_source', seen: true })).statusCode).toBe(200);
    });

    it('runs on a field it was not set on yet, asked or not, and refuses to run on a field it is not set on', async () => {
      expect((await call(dirk, 'DELETE', fieldOf(SPLIT.id, 'nullsPerKeyField', 'lead_count'))).statusCode).toBe(200);
      const answer = await call(dirk, 'POST', runOf(SPLIT.id, 'nullsPerKeyField'), { fields: KEY_FIELDS, runOn: ['lead_channel'] });
      expect(answer.statusCode).toBe(200);
      // lead_count runs too, so that its result is not one of before it was taken out (DEC-ED-40).
      expect(await newestRun('nullsPerKeyField')).toEqual(['lead_count', 'lead_channel']);
      const nulls = probeIn(answer.json<Extract<RunAnswer, { state: 'ran' }>>().eda, 'nullsPerKeyField');
      expect(nulls.fields).toEqual(KEY_FIELDS);
      expect(resultIn(nulls, 'lead_count')?.ran?.at).toBe(nulls.lastRun?.ranAt);

      const runs = await database.db.selectFrom('edaRuns').select('id').execute();
      const stranger = await call(dirk, 'POST', runOf(SPLIT.id, 'nullsPerKeyField'), { fields: ['week_start', 'lead_channel'], runOn: ['lead_source'] });
      expect(stranger.statusCode).toBe(400);
      expect(stranger.json()).toEqual({ error: 'invalid_request', message: 'runOn names lead_source, which this run of Nulls per Key Field is not set on.' });
      expect(await database.db.selectFrom('edaRuns').select('id').execute()).toHaveLength(runs.length);
      expect((await call(dirk, 'POST', runOf(SPLIT.id, 'nullsPerKeyField'), { runOn: [] })).statusCode).toBe(400);
    });

    it('runs The grain holds on the whole grain, whatever runOn names', async () => {
      expect((await call(dirk, 'POST', runOf(SPLIT.id, 'grainHolds'), { runOn: ['lead_source'] })).statusCode).toBe(200);
      expect(await newestRun('grainHolds')).toEqual(['week_start', 'lead_source']);
    });

    it('marks the result of another field outdated once a setting for every field changed, and opens each field in Query as it ran', async () => {
      const fields = ['lead_source', 'lead_channel'];
      const first = await call(dirk, 'POST', runOf(SPLIT.id, 'distributionOfCategories'), { fields, params: { weighedBy: null } });
      expect(first.statusCode).toBe(200);
      expect(asked.at(-1)?.run.sql).toContain('count(*) as weight');
      // Weighed by the field that adds up again, run on lead_source alone.
      const weighed = await call(dirk, 'POST', runOf(SPLIT.id, 'distributionOfCategories'), { fields, runOn: ['lead_source'], params: { weighedBy: 'lead_count' } });
      expect(weighed.statusCode).toBe(200);
      expect(asked.at(-1)?.run.sql).toContain('coalesce(sum(`lead_count`), 0) as weight');
      const categories = probeIn(weighed.json<Extract<RunAnswer, { state: 'ran' }>>().eda, 'distributionOfCategories');
      expect(categories).toMatchObject({ params: { weighedBy: 'lead_count' }, fields, complete: true });
      expect(resultIn(categories, 'lead_source')?.outdated).toBeUndefined();
      expect(resultIn(categories, 'lead_channel')?.outdated).toBe(true);

      // Each field opens as its own last run ran it, with what it weighed by then.
      expect((await call(dirk, 'POST', openOf(SPLIT.id, 'distributionOfCategories'), { field: 'lead_channel' })).statusCode).toBe(201);
      expect(opened.at(-1)?.open.sql).toContain('count(*) as weight');
      expect(opened.at(-1)?.open.origin.ranAt).toBe(resultIn(categories, 'lead_channel')?.ran?.at);
      expect((await call(dirk, 'POST', openOf(SPLIT.id, 'distributionOfCategories'), { field: 'lead_source' })).statusCode).toBe(201);
      expect(opened.at(-1)?.open.sql).toContain('coalesce(sum(`lead_count`), 0) as weight');
      expect(opened.at(-1)?.open.origin.ranAt).toBe(categories.lastRun?.ranAt);

      // Run again on that field, it is no longer outdated.
      const again = await call(dirk, 'POST', runOf(SPLIT.id, 'distributionOfCategories'), { fields, runOn: ['lead_channel'], params: { weighedBy: 'lead_count' } });
      const after = probeIn(again.json<Extract<RunAnswer, { state: 'ran' }>>().eda, 'distributionOfCategories');
      expect(after.lastRun?.results.some((result) => result.outdated)).toBe(false);

      // Volume over time has no setting any more (DEC-ED-81): a measure kept from before leaves no result outdated.
      expect((await call(dirk, 'POST', runOf(SPLIT.id, 'volumeOverTime'), { fields: ['week_start', 'loaded_at'], params: { measure: null } })).statusCode).toBe(200);
      const volume = await call(dirk, 'POST', runOf(SPLIT.id, 'volumeOverTime'), { fields: ['week_start', 'loaded_at'], runOn: ['week_start'], params: {} });
      expect(probeIn(volume.json<Extract<RunAnswer, { state: 'ran' }>>().eda, 'volumeOverTime').lastRun?.results.some((result) => result.outdated)).toBe(false);
    });

    it('tells no rows for a run made before eda counted them, beside the rows of a run since (DEC-UX-426)', async () => {
      // The runs of Nulls of Split leads as a run made before the migration keeps them: without rows.
      const runs = await database.db
        .selectFrom('edaRuns')
        .innerJoin('edas', 'edas.id', 'edaRuns.edaId')
        .select('edaRuns.id')
        .where('edas.resourceId', '=', SPLIT.id)
        .where('edaRuns.probe', '=', 'nullsPerKeyField')
        .execute();
      await database.db
        .updateTable('edaRuns')
        .set({ rows: null })
        .where('id', 'in', runs.map((run) => run.id))
        .execute();
      const before = probeIn(await viewNow(), 'nullsPerKeyField');
      expect(before.lastRun).toMatchObject({ bytes: 1_200_000, rows: null });
      for (const result of before.lastRun?.results ?? []) expect(result.ran, result.subject).toMatchObject({ id: expect.any(String), bytes: 1_200_000, rows: null });

      // A run since tells its rows; the results of the runs before it keep none.
      const answer = await call(dirk, 'POST', runOf(SPLIT.id, 'nullsPerKeyField'), { fields: KEY_FIELDS, runOn: ['lead_channel'] });
      const nulls = probeIn(answer.json<Extract<RunAnswer, { state: 'ran' }>>().eda, 'nullsPerKeyField');
      expect(nulls.lastRun?.rows).toBe(1000);
      expect(resultIn(nulls, 'lead_channel')?.ran).toMatchObject({ id: nulls.lastRun?.id, rows: 1000 });
      for (const field of ['week_start', 'lead_source', 'lead_count']) expect(resultIn(nulls, field)?.ran, field).toEqual(resultIn(before, field)?.ran);
    });
  });

  describe('taking a field out of an EDA-Probe (DEC-ED-40, DEC-UX-386, TR-ED-14)', () => {
    /** A Resource of its own, so that what the tests before hold stays as it is. */
    const TRIMMED: CatalogueResource = { ...WEEKLY_ANSWER, id: 'ad5e6f8c-2e5b-4a7c-9d64-5f6a7b8c9da4', displayName: 'Trimmed leads' };
    const probeIn = (view: EdaView, key: ProbeKey) => view.probes.find((one) => one.key === key) as EdaView['probes'][number];
    const viewNow = async () => (await call(dirk, 'GET', edaOf(TRIMMED.id))).json<EdaView>();
    const edaId = async () => (await database.db.selectFrom('edas').select('id').where('resourceId', '=', TRIMMED.id).executeTakeFirstOrThrow()).id;

    beforeAll(async () => {
      answers.set(TRIMMED.id, TRIMMED);
      visible.get(dirk)?.push(TRIMMED.id);
      expect((await call(dirk, 'POST', edaOf(TRIMMED.id))).statusCode).toBe(201);
      for (const probe of ['grainHolds', 'nullsPerKeyField']) expect((await call(dirk, 'POST', runOf(TRIMMED.id, probe))).statusCode, probe).toBe(200);
    });

    it('takes it out: its result no longer shows or counts, what the view derives computed anew, its run kept, and the Notes written from it kept', async () => {
      expect((await call(dirk, 'PUT', seenOf(TRIMMED.id, 'nullsPerKeyField'), { subject: 'lead_channel', seen: true })).statusCode).toBe(200);
      const before = await viewNow();
      expect(probeIn(before, 'nullsPerKeyField')).toMatchObject({ added: true, complete: true, fields: ['week_start', 'lead_source', 'lead_count', 'lead_channel'] });
      expect(before.coverage.fields.find((one) => one.name === 'lead_channel')?.steps.gaps).toBe('covered');
      const id = await edaId();
      const runs = () => database.db.selectFrom('edaRuns').select('id').where('edaId', '=', id).execute();
      const results = () =>
        database.db.selectFrom('edaResults').innerJoin('edaRuns', 'edaRuns.id', 'edaResults.runId').select('edaResults.subject').where('edaRuns.edaId', '=', id).where('edaResults.subject', '=', 'lead_channel').execute();
      const [runsBefore, resultsBefore] = [await runs(), await results()];

      const removed = await call(dirk, 'DELETE', fieldOf(TRIMMED.id, 'nullsPerKeyField', 'lead_channel'));
      expect(removed.statusCode).toBe(200);
      const after = removed.json<EdaView>();
      const nulls = probeIn(after, 'nullsPerKeyField');
      expect(nulls).toMatchObject({ added: true, complete: false, fields: ['week_start', 'lead_source', 'lead_count'] });
      expect(nulls.lastRun?.fields).toEqual(['week_start', 'lead_source', 'lead_count']);
      expect(nulls.lastRun?.results.map((result) => result.subject)).toEqual(['week_start', 'lead_source', 'lead_count']);
      // What the view derives is computed anew from what the EDA-Probe is still set on, and kept for the panel.
      expect(after.needed).toEqual({ total: before.needed.total, complete: before.needed.complete - 1 });
      expect(after.coverage.fields.find((one) => one.name === 'lead_channel')?.steps.gaps).toBe('needed');
      expect(after.coverage.places.keyFields.complete).toBe(before.coverage.places.keyFields.complete);
      expect(after.status).toBe('inProgress');
      expect(await database.db.selectFrom('edas').select(['neededTotal', 'neededComplete']).where('id', '=', id).executeTakeFirstOrThrow()).toEqual({
        neededTotal: after.needed.total,
        neededComplete: after.needed.complete,
      });
      expect(await viewNow()).toEqual(after);
      // Its run stays kept, with the result of that field.
      expect(await runs()).toHaveLength(runsBefore.length);
      expect(await results()).toHaveLength(resultsBefore.length);
      // Its mark of Seen goes with it, and there is no result of it left to mark or open. The Notes written from it stay
      // on the Resource, in catalogue (DEC-RC-45): eda asks catalogue nothing.
      expect(await database.db.selectFrom('edaSeen').select('subject').where('edaId', '=', id).where('subject', '=', 'lead_channel').execute()).toEqual([]);
      expect((await call(dirk, 'PUT', seenOf(TRIMMED.id, 'nullsPerKeyField'), { subject: 'lead_channel', seen: true })).statusCode).toBe(404);
      expect((await call(dirk, 'POST', openOf(TRIMMED.id, 'nullsPerKeyField'), { field: 'lead_channel' })).json()).toMatchObject({ error: 'not_run' });
      // Taken out once, it is no longer there to take out.
      expect((await call(dirk, 'DELETE', fieldOf(TRIMMED.id, 'nullsPerKeyField', 'lead_channel'))).json()).toEqual({ error: 'not_found', message: 'Nulls per Key Field is not set on lead_channel.' });
    });

    it('refuses an unknown EDA-Probe, Resource, EDA or field, an EDA-Probe not added and The Grain holds', async () => {
      expect((await call(dirk, 'DELETE', fieldOf(TRIMMED.id, 'guesswork', 'lead_source'))).json()).toEqual({ error: 'not_found', message: 'There is no such EDA-Probe.' });
      expect((await call(dirk, 'DELETE', fieldOf('not-an-id', 'nullsPerKeyField', 'lead_source'))).statusCode).toBe(404);
      expect((await call(mia, 'DELETE', fieldOf(TRIMMED.id, 'nullsPerKeyField', 'lead_source'))).statusCode).toBe(404);
      expect((await call(dirk, 'DELETE', fieldOf(DRAFT.id, 'nullsPerKeyField', 'lead_source'))).json()).toEqual({ error: 'not_found', message: 'This Resource has no EDA yet.' });
      const stranger = await call(dirk, 'DELETE', fieldOf(TRIMMED.id, 'nullsPerKeyField', 'lead_origin'));
      expect(stranger.statusCode).toBe(404);
      expect(stranger.json()).toEqual({ error: 'not_found', message: 'Nulls per Key Field is not set on lead_origin.' });
      const notAdded = await call(dirk, 'DELETE', fieldOf(TRIMMED.id, 'disguisedNulls', 'lead_source'));
      expect(notAdded.statusCode).toBe(409);
      expect(notAdded.json()).toEqual({ error: 'not_added', message: 'Disguised nulls is not added to this EDA.' });
      // The Grain holds has no Remove: its fields are the grain, the Resource's own (DEC-UX-397).
      const grain = await call(dirk, 'DELETE', fieldOf(TRIMMED.id, 'grainHolds', 'week_start'));
      expect(grain.statusCode).toBe(409);
      expect(grain.json()).toMatchObject({ error: 'grain' });
      expect(probeIn(await viewNow(), 'grainHolds')).toMatchObject({ fields: ['week_start', 'lead_source'], complete: true });
      expect(probeIn(await viewNow(), 'nullsPerKeyField').fields).toContain('lead_count');
    });

    it('runs again on the fields it is still set on, so that a field taken out does not come back by itself; asked by name, it does', async () => {
      const again = (await call(dirk, 'POST', runOf(TRIMMED.id, 'nullsPerKeyField'))).json<RunAnswer>();
      // lead_channel is no field it runs on; as a Key Field, its empty rows are still grouped by it (DEC-ED-101).
      expect(asked.at(-1)?.run.sql).not.toContain('countif(`lead_channel` is null)');
      expect(again.state === 'ran' && probeIn(again.eda, 'nullsPerKeyField')).toMatchObject({ fields: ['week_start', 'lead_source', 'lead_count'], complete: false });
      // With parameters but no fields, on its own fields too.
      expect((await call(dirk, 'POST', runOf(TRIMMED.id, 'nullsPerKeyField'), { params: {} })).statusCode).toBe(200);
      expect(asked.at(-1)?.run.sql).not.toContain('countif(`lead_channel` is null)');
      // Named again, it comes back, with a result of its own, not seen yet.
      const back = (await call(dirk, 'POST', runOf(TRIMMED.id, 'nullsPerKeyField'), { fields: ['lead_source', 'lead_channel'] })).json<RunAnswer>();
      const nulls = back.state === 'ran' ? probeIn(back.eda, 'nullsPerKeyField') : undefined;
      expect(nulls?.fields).toEqual(['lead_source', 'lead_channel']);
      expect(nulls?.lastRun?.results.find((result) => result.subject === 'lead_channel')?.seen).toBeNull();
    });

    it('keeps an EDA-Probe left with no field added, which runs again only on a field chosen', async () => {
      for (const field of ['lead_source', 'lead_channel']) expect((await call(dirk, 'DELETE', fieldOf(TRIMMED.id, 'nullsPerKeyField', field))).statusCode, field).toBe(200);
      expect(probeIn(await viewNow(), 'nullsPerKeyField')).toMatchObject({ added: true, fields: [], lastRun: null, complete: false });
      const none = await call(dirk, 'POST', runOf(TRIMMED.id, 'nullsPerKeyField'));
      expect(none.statusCode).toBe(400);
      expect(none.json()).toEqual({ error: 'invalid_request', message: 'Choose at least one field.' });
    });

    it('takes out what its parameters hold for that field alone, so that it runs again as it is set', async () => {
      const set = await call(dirk, 'POST', runOf(TRIMMED.id, 'distributionOfNumbers'), { fields: ['lead_count', 'unique_applicants'], params: { width: { lead_count: 5, unique_applicants: 2 }, tailFrom: 100 } });
      expect(set.statusCode).toBe(200);
      const out = (await call(dirk, 'DELETE', fieldOf(TRIMMED.id, 'distributionOfNumbers', 'unique_applicants'))).json<EdaView>();
      expect(probeIn(out, 'distributionOfNumbers')).toMatchObject({ fields: ['lead_count'], params: { width: { lead_count: 5 }, tailFrom: 100 } });
      expect((await call(dirk, 'POST', runOf(TRIMMED.id, 'distributionOfNumbers'))).statusCode).toBe(200);
      expect(asked.at(-1)?.run.sql).not.toContain('unique_applicants');
    });
  });

  describe('segments of Distribution of numbers (FR-ED-27, DEC-ED-68 to DEC-ED-73, TR-ED-17)', () => {
    /** A Resource of its own, so that what the tests before hold stays as it is. */
    const SEGMENTED: CatalogueResource = { ...WEEKLY_ANSWER, id: 'c7a8b9d0-4e1f-4c2a-9b3d-8e9f0a1b2c3d', displayName: 'Segmented leads' };
    const probeIn = (view: EdaView) => view.probes.find((one) => one.key === 'distributionOfNumbers') as EdaView['probes'][number];
    const viewNow = async () => (await call(dirk, 'GET', edaOf(SEGMENTED.id))).json<EdaView>();
    const partner = { field: 'lead_count', filter: { kind: 'oneOf', field: 'lead_channel', values: ['partner'] } };
    const subject = 'lead_count · lead_channel is partner';
    const ALL_ROWS = ROWS.distributionOfNumbers ?? [];

    beforeAll(async () => {
      answers.set(SEGMENTED.id, SEGMENTED);
      visible.get(dirk)?.push(SEGMENTED.id);
      expect((await call(dirk, 'POST', edaOf(SEGMENTED.id))).statusCode).toBe(201);
      // BigQuery answers a row for the field and one for its segment.
      ROWS.distributionOfNumbers = [...ALL_ROWS, { ...ALL_ROWS[0], field_index: '1', value_count: '40', median: '56' }];
    });
    afterAll(() => {
      ROWS.distributionOfNumbers = ALL_ROWS;
    });

    it('runs a field with a segment, reading the table once, and gives the segment a result of its own to mark Seen', async () => {
      const ran = await call(dirk, 'POST', runOf(SEGMENTED.id, 'distributionOfNumbers'), { fields: ['lead_count'], params: { segments: [partner] } });
      expect(ran.statusCode).toBe(200);
      expect(asked.at(-1)?.run.sql).toContain("if(`lead_channel` in ('partner'), cast(`lead_count` as float64), null) as v");
      const numbers = probeIn(await viewNow());
      expect(numbers).toMatchObject({ added: true, complete: true, fields: ['lead_count'], params: { segments: [partner] } });
      expect(numbers.lastRun?.results.map((result) => result.subject)).toEqual(['lead_count', subject]);
      expect(numbers.lastRun?.results[1]?.data).toMatchObject({ rows: 40, median: 56, segment: partner });
      expect((await call(dirk, 'PUT', seenOf(SEGMENTED.id, 'distributionOfNumbers'), { subject, seen: true })).statusCode).toBe(200);
      // A segment of a field it is not set on, or with a filter on its own field, does not run.
      expect((await call(dirk, 'POST', runOf(SEGMENTED.id, 'distributionOfNumbers'), { fields: ['unique_applicants'], params: { segments: [partner] } })).statusCode).toBe(400);
    });

    it('opens a segment in Query narrowed to its filter on the bins of its field, and the line of the run as one query with a column per segment (DEC-ED-73)', async () => {
      const one = await call(dirk, 'POST', openOf(SEGMENTED.id, 'distributionOfNumbers'), { field: subject });
      expect(one.statusCode).toBe(201);
      const sent = opened.at(-1)?.open;
      expect(sent?.origin).toMatchObject({ probe: 'distributionOfNumbers', field: subject, finding: null });
      expect(sent?.name).toBe(`Distribution of numbers · ${subject}`);
      expect(sent?.sql.split('\n').slice(1, 3)).toEqual([
        "-- A segment of lead_count: it reads only the rows where lead_channel is 'partner', on the bins of lead_count on all rows.",
        '-- Its settings then: bins 10 wide; the tail from 110.',
      ]);
      expect(sent?.sql).toContain("and `lead_channel` in ('partner')");
      const all = await call(dirk, 'POST', openOf(SEGMENTED.id, 'distributionOfNumbers'));
      expect(all.statusCode).toBe(201);
      expect(opened.at(-1)?.open.sql).toContain('as segment_1');
      const stranger = await call(dirk, 'POST', openOf(SEGMENTED.id, 'distributionOfNumbers'), { field: 'lead_count · lead_channel is web' });
      expect(stranger.json()).toMatchObject({ error: 'not_run' });
    });

    it('takes a segment out alone, its mark of Seen with it; its field with its segments', async () => {
      expect(await database.db.selectFrom('edaSeen').select('subject').where('subject', '=', subject).execute()).toEqual([{ subject }]);
      const out = await call(dirk, 'DELETE', fieldOf(SEGMENTED.id, 'distributionOfNumbers', subject));
      expect(out.statusCode).toBe(200);
      const numbers = probeIn(out.json<EdaView>());
      expect(numbers).toMatchObject({ fields: ['lead_count'], params: {}, complete: true });
      expect(numbers.lastRun?.results.map((result) => result.subject)).toEqual(['lead_count']);
      expect(await database.db.selectFrom('edaSeen').select('subject').where('subject', '=', subject).execute()).toEqual([]);
      expect((await call(dirk, 'DELETE', fieldOf(SEGMENTED.id, 'distributionOfNumbers', subject))).statusCode).toBe(404);

      expect((await call(dirk, 'POST', runOf(SEGMENTED.id, 'distributionOfNumbers'), { fields: ['lead_count'], params: { segments: [partner] } })).statusCode).toBe(200);
      for (const one of ['lead_count', subject]) expect((await call(dirk, 'PUT', seenOf(SEGMENTED.id, 'distributionOfNumbers'), { subject: one, seen: true })).statusCode, one).toBe(200);
      const field = probeIn((await call(dirk, 'DELETE', fieldOf(SEGMENTED.id, 'distributionOfNumbers', 'lead_count'))).json<EdaView>());
      expect(field).toMatchObject({ fields: [], params: {}, lastRun: null });
      expect(await database.db.selectFrom('edaSeen').select('subject').where('probe', '=', 'distributionOfNumbers').where('edaId', '=', (await database.db.selectFrom('edas').select('id').where('resourceId', '=', SEGMENTED.id).executeTakeFirstOrThrow()).id).execute()).toEqual([]);
    });
  });

  describe('Impossible values (FR-ED-25, TR-ED-15)', () => {
    /** A Resource of its own, so that what the tests before hold stays as it is. */
    const RULED: CatalogueResource = { ...WEEKLY_ANSWER, id: 'be6f7a9d-3f6c-4b8d-8e75-6a7b8c9daeb5', displayName: 'Ruled leads' };
    const probeIn = (view: EdaView) => view.probes.find((one) => one.key === 'impossibleValues') as EdaView['probes'][number];
    const viewNow = async () => (await call(dirk, 'GET', edaOf(RULED.id))).json<EdaView>();
    const valuesOf = (id: string) => `/resources/${id}/eda/probes/impossibleValues/values`;
    const CHANNEL = [{ by: 'owner', kind: 'onlyValues', values: ['web', 'mobile'] }];
    const DEFAULTS = {
      week_start: [
        { by: 'dataHub', kind: 'notInFuture' },
        { by: 'dataHub', kind: 'monday' },
      ],
      lead_count: [{ by: 'dataHub', kind: 'notNegative' }],
    };

    beforeAll(async () => {
      answers.set(RULED.id, RULED);
      visible.get(dirk)?.push(RULED.id);
      expect((await call(dirk, 'POST', edaOf(RULED.id))).statusCode).toBe(201);
    });

    it('waits for a rule on every field it is set on without one: 409 needs_rule, naming them, and runs nothing (DEC-ED-30)', async () => {
      const before = asked.length;
      const waiting = await call(dirk, 'POST', runOf(RULED.id, 'impossibleValues'));
      expect(waiting.statusCode).toBe(409);
      expect(waiting.json()).toEqual({ error: 'needs_rule', message: 'Impossible values waits for a rule on lead_channel (DEC-ED-30).', fields: ['lead_channel'] });
      const emptied = await call(dirk, 'POST', runOf(RULED.id, 'impossibleValues'), { params: { rules: { lead_count: [], lead_channel: CHANNEL } } });
      expect(emptied.json()).toMatchObject({ error: 'needs_rule', fields: ['lead_count'] });
      expect(asked).toHaveLength(before);
      expect(probeIn(await viewNow())).toMatchObject({ added: false, lastRun: null });
    });

    it('refuses a rule that does not fit the kind of its field, a condition on a field the Resource lacks, and a mapped field (400)', async () => {
      const unfit = await call(dirk, 'POST', runOf(RULED.id, 'impossibleValues'), { params: { rules: { week_start: [{ by: 'owner', kind: 'notNegative' }], lead_channel: CHANNEL } } });
      expect(unfit.statusCode).toBe(400);
      expect(unfit.json()).toEqual({ error: 'invalid_request', message: 'week_start: week_start is a date: its rules are notInFuture, monday, notBefore.' });
      const condition = { kind: 'unless', field: 'lead_kind', value: 'partner' };
      const stranger = await call(dirk, 'POST', runOf(RULED.id, 'impossibleValues'), { params: { rules: { lead_count: [{ by: 'owner', kind: 'notZero', condition }], lead_channel: CHANNEL } } });
      expect(stranger.json()).toEqual({ error: 'invalid_request', message: 'lead_count: lead_kind is no field of this Resource.' });
      const mapped = await call(dirk, 'POST', runOf(RULED.id, 'impossibleValues'), { fields: ['lead_source'] });
      expect(mapped.json()).toEqual({ error: 'invalid_request', message: 'lead_source is mapped to an Entity: Relationships hold checks its values (DEC-ED-31).' });
    });

    it('runs on the rules Data Hub fills in and those of the Owner, keeps them, and reads a field without a broken rule as expected (FR-ED-25)', async () => {
      const ran = await call(dirk, 'POST', runOf(RULED.id, 'impossibleValues'), { params: { rules: { lead_channel: CHANNEL } } });
      expect(ran.statusCode).toBe(200);
      const run = asked.at(-1)?.run;
      expect(run).toMatchObject({ probe: 'impossibleValues', approve: false });
      // Today in Brussels is 21 November 2026.
      expect(run?.sql).toContain("countif((`week_start` is not null and (`week_start` > date '2026-11-21'))) as rule_0_0");
      expect(run?.sql).toContain("countif((`lead_channel` is not null and (`lead_channel` not in ('web', 'mobile')))) as rule_2_0");
      const probe = probeIn(ran.json<Extract<RunAnswer, { state: 'ran' }>>().eda);
      expect(probe).toMatchObject({ added: true, complete: true, fields: ['week_start', 'lead_count', 'lead_channel'], params: { rules: { ...DEFAULTS, lead_channel: CHANNEL } } });
      expect(probe.lastRun?.results.map((result) => [result.subject, result.reading])).toEqual([
        ['week_start', 'look'],
        ['lead_count', 'expected'],
        ['lead_channel', 'expected'],
      ]);
      expect(probe.lastRun?.results[0]?.data).toMatchObject({ kind: 'date', broken: 2, rules: [{ broken: 0 }, { broken: 2 }], breaking: [{ value: '2026-11-03', rows: 2 }] });
    });

    it('keeps the rules of a field a later request leaves out, and runs again on them all without any', async () => {
      const notAbove = { by: 'owner', kind: 'notAbove', number: 500, condition: { kind: 'unless', field: 'lead_source', value: 'partner' } };
      const changed = (await call(dirk, 'POST', runOf(RULED.id, 'impossibleValues'), { params: { rules: { lead_count: [{ by: 'dataHub', kind: 'notNegative' }, notAbove] } } })).json<RunAnswer>();
      const rules = { ...DEFAULTS, lead_count: [{ by: 'dataHub', kind: 'notNegative' }, notAbove], lead_channel: CHANNEL };
      expect(changed.state === 'ran' && probeIn(changed.eda).params).toEqual({ rules });
      expect(asked.at(-1)?.run.sql).toContain("and not coalesce(`lead_source` = 'partner', false)");
      const again = (await call(dirk, 'POST', runOf(RULED.id, 'impossibleValues'))).json<RunAnswer>();
      expect(again.state === 'ran' && probeIn(again.eda).params).toEqual({ rules });
    });

    it("opens in Query with its rules in words, for one field (DEC-ED-44)", async () => {
      const answer = await call(dirk, 'POST', openOf(RULED.id, 'impossibleValues'), { field: 'week_start' });
      expect(answer.statusCode).toBe(201);
      const sent = opened.at(-1)?.open;
      expect(sent?.question).toBe('How many rows of week_start break a rule, and with which values?');
      expect(sent?.sql).toContain('-- Its settings then: week_start: not in the future; a Monday.');
      expect(sent?.sql).toContain('--   rule_0_1: the rows that break the rule of week_start: a Monday');
      // Only the rules of week_start: lead_channel is read only as a Key Field that says where its breaking rows lie.
      expect(sent?.sql).not.toMatch(/eda_breaks_1|`lead_channel` not in/);
      expect(sent?.sql).toContain('shared_0_1: the value of lead_channel on all of them, when they hold one');
    });

    it('takes the rules of a field out with the field, so that it waits for a rule again once named (DEC-ED-40)', async () => {
      const out = await call(dirk, 'DELETE', fieldOf(RULED.id, 'impossibleValues', 'lead_channel'));
      expect(out.statusCode).toBe(200);
      expect(probeIn(out.json<EdaView>())).toMatchObject({ fields: ['week_start', 'lead_count'], params: { rules: { week_start: DEFAULTS.week_start } } });
      expect(probeIn(out.json<EdaView>()).params.rules).not.toHaveProperty('lead_channel');
      const back = await call(dirk, 'POST', runOf(RULED.id, 'impossibleValues'), { fields: ['week_start', 'lead_count', 'lead_channel'] });
      expect(back.json()).toMatchObject({ error: 'needs_rule', fields: ['lead_channel'] });
    });

    it('runs a text that holds Any value can be true without reading its values: no rule limits it, and it is as expected (DEC-ED-57)', async () => {
      const free = [{ by: 'owner', kind: 'anyValue', why: 'free text of the form' }];
      const given = await call(dirk, 'POST', runOf(RULED.id, 'impossibleValues'), { fields: ['week_start', 'lead_count', 'lead_channel'], params: { rules: { lead_channel: free } } });
      expect(given.statusCode).toBe(200);
      const sql = asked.at(-1)?.run.sql ?? '';
      expect(sql).toContain('countif(`lead_channel` is not null) as filled_2');
      expect(sql).not.toMatch(/rule_2_0|broken_2|top_2/);
      const probe = probeIn(given.json<Extract<RunAnswer, { state: 'ran' }>>().eda);
      expect(probe).toMatchObject({ complete: true, params: { rules: { lead_channel: free } } });
      const channel = probe.lastRun?.results.find((result) => result.subject === 'lead_channel');
      expect(channel).toMatchObject({ reading: 'expected', data: { kind: 'text', filled: 290, broken: 0, rules: [{ rule: free[0], broken: 0 }], breaking: [], texts: null } });
      // Beside another rule, or given as Data Hub's, it is refused (400).
      const beside = await call(dirk, 'POST', runOf(RULED.id, 'impossibleValues'), { params: { rules: { lead_channel: [...free, ...CHANNEL] } } });
      expect(beside.json()).toEqual({ error: 'invalid_request', message: 'lead_channel: the rule anyValue is the only rule of its field: no other rule limits it beside it.' });
      const dataHubs = await call(dirk, 'POST', runOf(RULED.id, 'impossibleValues'), { params: { rules: { lead_channel: [{ ...free[0], by: 'dataHub' }] } } });
      expect(dataHubs.statusCode).toBe(400);
    });

    it('reads the values of a text through query as the User, with the Pre-flight of a run, and keeps nothing (TR-ED-15)', async () => {
      const eda = await database.db.selectFrom('edas').select('id').where('resourceId', '=', RULED.id).executeTakeFirstOrThrow();
      const runs = async () => (await database.db.selectFrom('edaRuns').select('id').where('edaId', '=', eda.id).execute()).length;
      const runsBefore = await runs();

      next = { state: 'ran', rows: [{ top: '[{"value":"web","count":200},{"value":"mobile","count":90}]', value_count: '57', filled: '310' }], bytes: 5_000_000, runId: 'q-20261121-ffffff' };
      const found = await call(dirk, 'POST', valuesOf(RULED.id), { field: 'lead_channel', approve: true });
      expect(found.statusCode).toBe(200);
      expect(found.json()).toEqual({
        state: 'ran',
        field: 'lead_channel',
        values: [
          { value: 'web', rows: 200 },
          { value: 'mobile', rows: 90 },
        ],
        more: 55,
        filled: 310,
        bytes: 5_000_000,
      });
      expect(asked.at(-1)).toMatchObject({ resourceId: RULED.id, authorization: dirk, run: { probe: 'impossibleValues', approve: true } });
      expect(asked.at(-1)?.run.sql).toContain('with counted as (\n  select `lead_channel` as v, count(*) as n');
      expect(await runs()).toBe(runsBefore);

      // What the Pre-flight asks is passed on.
      next = { state: 'approve', bytes: 300_000_000 };
      expect((await call(dirk, 'POST', valuesOf(RULED.id), { field: 'lead_channel' })).json()).toEqual({ state: 'approve', bytes: 300_000_000 });
      next = { state: 'refused', bytes: 2_000_000_000, reason: 'It reads 2 GB.' };
      expect((await call(dirk, 'POST', valuesOf(RULED.id), { field: 'lead_channel' })).json()).toEqual({ state: 'refused', bytes: 2_000_000_000, reason: 'It reads 2 GB.' });
    });

    it('refuses a field that is no text or not of the Resource, a Resource without an EDA, and answers as a run does when it cannot', async () => {
      const before = asked.length;
      expect((await call(dirk, 'POST', valuesOf(RULED.id), { field: 'lead_count' })).json()).toEqual({
        error: 'invalid_request',
        message: 'lead_count is not a text: only a text has the rule only these values.',
      });
      expect((await call(dirk, 'POST', valuesOf(RULED.id), { field: 'lead_kind' })).json()).toEqual({ error: 'invalid_request', message: 'lead_kind is no field of this Resource.' });
      expect((await call(dirk, 'POST', valuesOf(RULED.id), { field: 'lead_channel', sql: 'select 1' })).statusCode).toBe(400);
      expect((await call(dirk, 'POST', valuesOf(DRAFT.id), { field: 'lead_channel' })).json()).toEqual({ error: 'not_found', message: 'This Resource has no EDA yet.' });
      expect((await call(mia, 'POST', valuesOf(RULED.id), { field: 'lead_channel' })).statusCode).toBe(404);
      expect((await call(karel, 'POST', valuesOf(WEEKLY_ANSWER.id), { field: 'lead_channel' })).statusCode).toBe(403);
      expect(asked).toHaveLength(before);

      next = 'down';
      expect((await call(dirk, 'POST', valuesOf(RULED.id), { field: 'lead_channel' })).statusCode).toBe(503);
      next = { state: 'ran', rows: [{ top: '{"value":"web"}', value_count: '1', filled: '1' }], bytes: 10, runId: 'q-20261121-abcdef' };
      const bad = await call(dirk, 'POST', valuesOf(RULED.id), { field: 'lead_channel' });
      expect(bad.statusCode).toBe(502);
      expect(bad.json()).toMatchObject({ error: 'bad_answer' });
    });
  });

  describe('Relationships hold (FR-ED-26, TR-ED-16)', () => {
    /** A Resource of its own, lead_source mapped to the lead source it references, and the list of lead sources. */
    const MATCHED: CatalogueResource = { ...WEEKLY_ANSWER, id: 'c07a8b0e-4a7d-4c9e-9f86-7b8c9daebfc6', displayName: 'Matched leads' };
    const SOURCES: CatalogueResource = {
      id: 'd18b9c1f-5b8e-4daf-8a97-8c9daebfc0d7',
      key: 'immoscoop-dataplatform.dbt_prod_stacks.lead_sources',
      displayName: 'Lead sources',
      collectionId: CREDIT.id,
      level: 3,
      fields: [
        { name: 'code', dataType: 'STRING' },
        { name: 'label', dataType: 'STRING' },
      ],
      details: { partition: null, partitionFilter: 'none', grain: ['code'], modelType: 'dimension', typeFields: [], mappings: [{ field: 'code' }] },
      card: { keyFields: ['code'], reliableSince: null },
    };
    const MAPPING: RelatedMapping = {
      field: 'lead_source',
      kind: 'relation',
      relationType: 'references',
      identity: 'leadSource.code',
      cardinality: 'one',
      resources: [
        // Leads only groups by it: an aggregate, no list (DEC-ED-50).
        { id: LEADS_ANSWER.id, displayName: 'Leads', level: 4, field: 'channel', kind: 'is', modelType: 'aggregate', grain: [] },
        { id: SOURCES.id, displayName: 'Lead sources', level: 3, field: 'code', kind: 'is', modelType: 'dimension', grain: ['code'] },
      ],
    };
    const listsOf = (id: string) => `/resources/${id}/eda/probes/relationshipsHold/lists`;
    const probeIn = (view: EdaView) => view.probes.find((one) => one.key === 'relationshipsHold') as EdaView['probes'][number];

    beforeAll(async () => {
      answers.set(MATCHED.id, MATCHED);
      answers.set(SOURCES.id, SOURCES);
      visible.get(dirk)?.push(MATCHED.id, SOURCES.id);
      visible.get(mia)?.push(MATCHED.id);
      relatedOf.set(MATCHED.id, [MAPPING]);
      expect((await call(dirk, 'POST', edaOf(MATCHED.id))).statusCode).toBe(201);
    });

    it('gives per mapped field its lists in the order Data Hub proposes, and none to a User who sees none (DEC-ED-50, DEC-ED-60)', async () => {
      const lists = await call(dirk, 'GET', listsOf(MATCHED.id));
      expect(lists.statusCode).toBe(200);
      expect(lists.json()).toEqual({
        fields: [
          {
            field: 'lead_source',
            identity: 'leadSource.code',
            mapping: 'relation',
            relationType: 'references',
            // Not the Grain alone, and a reference holds one (DEC-ED-62).
            kind: 'manyToOne',
            lists: [{ id: SOURCES.id, displayName: 'Lead sources', level: 3, modelType: 'dimension', grain: ['code'], field: 'code', grainAlone: true }],
            proposed: SOURCES.id,
            chosen: null,
            grouped: [{ id: LEADS_ANSWER.id, displayName: 'Leads', modelType: 'aggregate' }],
          },
        ],
      });
      // Mia does not see Lead sources: none, without saying one exists.
      expect((await call(mia, 'GET', listsOf(MATCHED.id))).json()).toMatchObject({ fields: [{ field: 'lead_source', lists: [], proposed: null, chosen: null }] });
      expect((await call(dirk, 'GET', listsOf(DRAFT.id))).json()).toEqual({ error: 'not_found', message: 'This Resource has no EDA yet.' });
      expect((await call(mia, 'GET', listsOf(WEEKLY_ANSWER.id))).statusCode).toBe(404);
      expect((await call(karel, 'GET', listsOf(WEEKLY_ANSWER.id))).statusCode).toBe(403);
    });

    it('runs nothing while no field has a list: 409 no_list, naming them (DEC-ED-60)', async () => {
      const before = asked.length;
      const none = await call(mia, 'POST', runOf(MATCHED.id, 'relationshipsHold'));
      expect(none.statusCode).toBe(409);
      expect(none.json()).toEqual({
        error: 'no_list',
        message: 'Relationships hold has no list of its Entity to match lead_source against: ask the Data Team for one (DEC-ED-60).',
        fields: ['lead_source'],
      });
      expect(asked).toHaveLength(before);
    });

    it('reads the whole history: a selection of rows is refused (DEC-ED-61)', async () => {
      const selected = await call(dirk, 'POST', runOf(MATCHED.id, 'relationshipsHold'), { selection: { where: [{ kind: 'empty', field: 'lead_channel' }] } });
      expect(selected.statusCode).toBe(400);
      expect(selected.json()).toEqual({ error: 'invalid_request', message: 'Relationships hold runs on the whole history of the Resource and its lists (DEC-ED-61).' });
    });

    it('runs against the list proposed, read together with it as the User, and keeps the list it matched against (FR-ED-26, TR-ED-16)', async () => {
      const ran = await call(dirk, 'POST', runOf(MATCHED.id, 'relationshipsHold'));
      expect(ran.statusCode).toBe(200);
      const run = asked.at(-1);
      expect(run).toMatchObject({ resourceId: MATCHED.id, authorization: dirk, run: { probe: 'relationshipsHold', approve: false, resources: [SOURCES.id] } });
      expect(run?.run.sql).toContain('from `immoscoop-dataplatform.dbt_prod_stacks.lead_sources`');
      expect(run?.run.sql).toContain('select cast(`code` as string) as v, count(*) as n');
      const probe = probeIn(ran.json<Extract<RunAnswer, { state: 'ran' }>>().eda);
      expect(probe).toMatchObject({ added: true, complete: true, fields: ['lead_source'], params: { lists: { lead_source: SOURCES.id }, bounds: {} } });
      // The rows it read are those of the Resource, not of the list (DEC-UX-426).
      expect(probe.lastRun?.rows).toBe(312);
      const result = probe.lastRun?.results[0];
      // partner finds no lead source: look at this (FR-ED-26).
      expect(result).toMatchObject({ subject: 'lead_source', reading: 'look' });
      expect(result?.data).toEqual({
        kind: 'manyToOne',
        drawn: 'manyToOne',
        relationType: 'references',
        identity: 'leadSource.code',
        list: { id: SOURCES.id, displayName: 'Lead sources', field: 'code' },
        left: { rows: 312, values: 3 },
        right: { rows: 4, values: 4 },
        weight: 'left',
        found: 300,
        top: [
          { value: 'website', rows: 200, finds: 1 },
          { value: 'app', rows: 100, finds: 1 },
        ],
        tail: { values: 0, rows: 0, finds: 0, first: [] },
        none: { values: 1, rows: 12, most: [{ value: 'partner', rows: 12 }] },
        twice: { values: 0, rows: 0 },
        never: { values: 2, rows: 2, first: ['fair', 'print'] },
        everyOnce: false,
        many: null,
      });
      // The list matched against is kept, and chosen from then on.
      expect((await call(dirk, 'GET', listsOf(MATCHED.id))).json()).toMatchObject({ fields: [{ chosen: SOURCES.id }] });
    });

    it('refuses a list that is no Resource ID, and a list the User does not see leaves its field out (DEC-ED-60)', async () => {
      const bad = await call(dirk, 'POST', runOf(MATCHED.id, 'relationshipsHold'), { params: { lists: { lead_source: 'lead_sources' } } });
      expect(bad.json()).toEqual({ error: 'invalid_request', message: 'The list of lead_source is the ID of a Resource.' });
      const before = asked.length;
      const hidden = await call(dirk, 'POST', runOf(MATCHED.id, 'relationshipsHold'), { params: { lists: { lead_source: DRAFT.id } } });
      expect(hidden.json()).toMatchObject({ error: 'no_list', fields: ['lead_source'] });
      expect(asked).toHaveLength(before);
    });

    it('offers only the lists the User explores, and matches against none they do not explore (DEC-SR-65)', async () => {
      // Lead source names, of another Owner Unit and of a higher Level: a list Ilse sees but does not explore.
      const NAMES: CatalogueResource = { ...SOURCES, id: 'e29cad20-6c9f-4eb0-9ba8-9daebfc0d1e8', key: 'immoscoop-dataplatform.dbt_prod_stacks.lead_source_names', displayName: 'Lead source names', collectionId: 'f3a0b1c2-7d0a-4fc1-8cb9-aebfc0d1e2f9', level: 4 };
      const names: RelatedMapping['resources'][number] = { id: NAMES.id, displayName: 'Lead source names', level: 4, field: 'code', kind: 'is', modelType: 'dimension', grain: ['code'] };
      collectionsKept.set(NAMES.collectionId!, { name: 'Lead source names', ownerUnitId: '03names0000001' });
      answers.set(NAMES.id, NAMES);
      relatedOf.set(MATCHED.id, [{ ...MAPPING, resources: [...MAPPING.resources, names] }]);
      // Ilse, a Business analyst given eda.use, in the Owner Unit of Credit leads, which holds Matched leads and Lead sources.
      const exploring = startingPermissions('businessAnalyst');
      exploring['eda.use'].on = true;
      const ilse = `Bearer ${await issuer.sign({ sub: '122', name: 'Ilse Maes', groups: [CREDIT_UNIT], permissions: exploring })}`;
      visible.set(ilse, [MATCHED.id, SOURCES.id, NAMES.id]);
      visible.get(dirk)?.push(NAMES.id);
      try {
        // The Data Team explores both: Lead source names first, by its Level; Lead sources stays chosen, as kept.
        expect((await call(dirk, 'GET', listsOf(MATCHED.id))).json()).toMatchObject({ fields: [{ lists: [{ id: NAMES.id }, { id: SOURCES.id }], proposed: NAMES.id, chosen: SOURCES.id }] });
        // Ilse is offered Lead sources alone, without a word of Lead source names.
        const offered = await call(ilse, 'GET', listsOf(MATCHED.id));
        expect(offered.statusCode).toBe(200);
        expect(offered.json()).toMatchObject({ fields: [{ field: 'lead_source', lists: [{ id: SOURCES.id }], proposed: SOURCES.id, chosen: SOURCES.id }] });
        expect(offered.json().fields[0].lists).toHaveLength(1);
        expect(JSON.stringify(offered.json())).not.toContain(NAMES.id);
        // Matched against Lead source names, as she asks, lead_source has no list for her: nothing runs.
        const before = asked.length;
        const theirs = await call(ilse, 'POST', runOf(MATCHED.id, 'relationshipsHold'), { params: { lists: { lead_source: NAMES.id } } });
        expect(theirs.statusCode).toBe(409);
        expect(theirs.json()).toMatchObject({ error: 'no_list', fields: ['lead_source'] });
        expect(asked).toHaveLength(before);
        // Without Lead sources kept, the one proposed to her is Lead sources, which she explores, and it runs.
        const ran = await call(ilse, 'POST', runOf(MATCHED.id, 'relationshipsHold'), { params: { lists: { lead_source: null } } });
        expect(ran.statusCode).toBe(200);
        expect(asked.at(-1)).toMatchObject({ authorization: ilse, run: { probe: 'relationshipsHold', resources: [SOURCES.id] } });
      } finally {
        relatedOf.set(MATCHED.id, [MAPPING]);
        visible.set(dirk, (visible.get(dirk) ?? []).filter((id) => id !== NAMES.id));
      }
    });

    it('opens a finding in Query with its list among the Resources of the query, and refuses a part of another kind (TR-ED-16)', async () => {
      const finding = { label: 'Without a lead source', relation: { kind: 'none' } };
      const answer = await call(dirk, 'POST', openOf(MATCHED.id, 'relationshipsHold'), { field: 'lead_source', finding });
      expect(answer.statusCode).toBe(201);
      const sent = opened.at(-1)?.open;
      expect(sent).toMatchObject({ resources: [SOURCES.id], origin: { probe: 'relationshipsHold', field: 'lead_source', finding: { label: 'Without a lead source', selection: { where: [] }, relation: { kind: 'none' } } } });
      expect(sent?.sql).toContain('select v as value, here as rows_here, there as rows_in_list\nfrom t0\nwhere w > 0 and o = 0');
      // A group is a part of a many to many; lead_source is a many to one.
      const group = await call(dirk, 'POST', openOf(MATCHED.id, 'relationshipsHold'), { field: 'lead_source', finding: { label: 'One link', relation: { kind: 'group', side: 'left', from: 1, to: 1 } } });
      expect(group.statusCode).toBe(400);
      // A finding names a part of the relationship, not rows.
      const rows = await call(dirk, 'POST', openOf(MATCHED.id, 'relationshipsHold'), { field: 'lead_source', finding: { label: 'Web', selection: { where: [{ kind: 'equals', field: 'lead_source', value: 'website' }] } } });
      expect(rows.json()).toEqual({ error: 'invalid_request', message: 'A finding of Relationships hold names a part of the relationship.' });
    });

    it('refuses to open what it matched against once the User no longer sees the list (TR-ED-16)', async () => {
      const seen = visible.get(dirk) ?? [];
      visible.set(dirk, seen.filter((id) => id !== SOURCES.id));
      try {
        const gone = await call(dirk, 'POST', openOf(MATCHED.id, 'relationshipsHold'), { field: 'lead_source' });
        expect(gone.statusCode).toBe(409);
        expect(gone.json()).toEqual({ error: 'not_run', message: 'Relationships hold cannot open what it matched against: run it again first.' });
      } finally {
        visible.set(dirk, seen);
      }
    });
  });

  describe('Hidden Fields (TR-ED-26, FR-RC-61, DEC-RC-51)', () => {
    /** A Resource of its own, whose lead_origin its Owner Unit hides and shows again. */
    const HIDING: CatalogueResource = { ...WEEKLY_ANSWER, id: 'c8d9e0f1-4a5b-4c6d-9e7f-8a9b0c1d2e3f', displayName: 'Hiding leads' };
    const hidden: CatalogueResource = {
      ...HIDING,
      hasHiddenFields: true,
      fields: HIDING.fields.map((field) => (field.name === 'lead_origin' ? { ...field, hidden: { by: 'Dirk Vos', at: '2026-11-21T09:00:00Z' } } : { ...field, hidden: null })),
    };
    const categoriesIn = async () => (await call(dirk, 'GET', edaOf(HIDING.id))).json<EdaView>().probes.find((one) => one.key === 'distributionOfCategories');
    /** What the EDA-Probe is set on in its tables, whatever eda gives. */
    const setOn = async () =>
      (
        await database.db
          .selectFrom('edaProbes')
          .innerJoin('edas', 'edas.id', 'edaProbes.edaId')
          .select(['edaProbes.fields'])
          .where('edas.resourceId', '=', HIDING.id)
          .where('edaProbes.probe', '=', 'distributionOfCategories')
          .executeTakeFirstOrThrow()
      ).fields;

    beforeAll(async () => {
      answers.set(HIDING.id, HIDING);
      visible.get(dirk)?.push(HIDING.id);
      expect((await call(dirk, 'POST', edaOf(HIDING.id))).statusCode).toBe(201);
      expect((await call(dirk, 'POST', runOf(HIDING.id, 'distributionOfCategories'), { fields: ['lead_channel', 'lead_origin'] })).statusCode).toBe(200);
      expect((await call(dirk, 'PUT', seenOf(HIDING.id, 'distributionOfCategories'), { subject: 'lead_origin', seen: true })).statusCode).toBe(200);
    });

    it('gives nothing of a field hidden later, for everyone, and keeps it in its tables', async () => {
      answers.set(HIDING.id, hidden);
      try {
        const view = (await call(dirk, 'GET', edaOf(HIDING.id))).json<EdaView>();
        const categories = view.probes.find((one) => one.key === 'distributionOfCategories');
        expect(categories).toMatchObject({ fields: ['lead_channel'], lastRun: { fields: ['lead_channel'] } });
        expect(categories?.lastRun?.results.map((result) => result.subject)).toEqual(['lead_channel']);
        expect(view.resource.fields.map((field) => field.name)).not.toContain('lead_origin');
        expect(view.coverage.fields.map((field) => field.name)).not.toContain('lead_origin');
        expect(JSON.stringify(view)).not.toContain('lead_origin');
        expect(await setOn()).toEqual(['lead_channel', 'lead_origin']);
      } finally {
        answers.set(HIDING.id, HIDING);
      }
    });

    it('runs an EDA-Probe again without a Hidden Field, which stays set on it, and offers no Hidden Field to add, select, mark, open or take out', async () => {
      answers.set(HIDING.id, hidden);
      try {
        const again = await call(dirk, 'POST', runOf(HIDING.id, 'distributionOfCategories'));
        expect(again.statusCode).toBe(200);
        expect(asked.at(-1)?.run.sql).toContain('`lead_channel`');
        expect(asked.at(-1)?.run.sql).not.toContain('lead_origin');
        expect(await setOn()).toEqual(['lead_channel', 'lead_origin']);
        expect(JSON.stringify(again.json())).not.toContain('lead_origin');

        const runs = (await database.db.selectFrom('edaRuns').select('id').execute()).length;
        const add = await call(dirk, 'POST', runOf(HIDING.id, 'disguisedNulls'), { fields: ['lead_origin'] });
        expect(add.json()).toEqual({ error: 'invalid_request', message: 'lead_origin is no field of this Resource.' });
        const select = await call(dirk, 'POST', runOf(HIDING.id, 'distributionOfCategories'), { selection: { where: [{ kind: 'empty', field: 'lead_origin' }] } });
        expect(select.statusCode).toBe(400);
        expect((await call(dirk, 'POST', digOf(HIDING.id), { selection: { where: [{ kind: 'empty', field: 'lead_origin' }] } })).statusCode).toBe(400);
        expect(await database.db.selectFrom('edaRuns').select('id').execute()).toHaveLength(runs);
        expect((await call(dirk, 'PUT', seenOf(HIDING.id, 'distributionOfCategories'), { subject: 'lead_origin', seen: false })).statusCode).toBe(404);
        expect((await call(dirk, 'POST', openOf(HIDING.id, 'distributionOfCategories'), { field: 'lead_origin' })).statusCode).toBe(400);
        const all = await call(dirk, 'POST', openOf(HIDING.id, 'distributionOfCategories'), {});
        expect(all.statusCode).toBeLessThan(300);
        expect(opened.at(-1)?.open.sql).not.toContain('lead_origin');
        expect((await call(dirk, 'DELETE', fieldOf(HIDING.id, 'distributionOfCategories', 'lead_origin'))).statusCode).toBe(404);
        expect(await setOn()).toEqual(['lead_channel', 'lead_origin']);
      } finally {
        answers.set(HIDING.id, HIDING);
      }
    });

    it('gives its results again, Seen as it was, once the field is shown', async () => {
      const categories = await categoriesIn();
      expect(categories?.fields).toEqual(['lead_channel', 'lead_origin']);
      const origin = categories?.lastRun?.results.find((result) => result.subject === 'lead_origin');
      expect(origin).toMatchObject({ reading: 'judge', seen: { by: { id: '103', name: 'Dirk Vos' } } });
    });

    it('reads every field for its Owner Unit and the Data Team once Clearance started for its Collection, Hidden Fields included (DEC-SR-65)', async () => {
      // Ilse, a Business analyst given eda.use, in the Owner Unit of Credit leads, which holds Hiding leads.
      const exploring = startingPermissions('businessAnalyst');
      exploring['eda.use'].on = true;
      const ilse = `Bearer ${await issuer.sign({ sub: '123', name: 'Ilse Maes', groups: [CREDIT_UNIT], permissions: exploring })}`;
      visible.set(ilse, [HIDING.id]);
      answers.set(HIDING.id, hidden);
      try {
        // Before Clearance started, as before: nothing of lead_origin.
        const before = await call(ilse, 'GET', edaOf(HIDING.id));
        expect(before.statusCode).toBe(200);
        expect(JSON.stringify(before.json())).not.toContain('lead_origin');

        cleared.add(CREDIT.id);
        for (const who of [ilse, dirk]) {
          const view = (await call(who, 'GET', edaOf(HIDING.id))).json<EdaView>();
          expect(view.resource.fields.map((field) => field.name)).toContain('lead_origin');
          expect(view.coverage.fields.map((field) => field.name)).toContain('lead_origin');
          const categories = view.probes.find((one) => one.key === 'distributionOfCategories');
          expect(categories?.fields).toEqual(['lead_channel', 'lead_origin']);
          // Its result on lead_origin, Seen as it was.
          expect(categories?.lastRun?.results.find((result) => result.subject === 'lead_origin')).toMatchObject({ seen: { by: { id: '103', name: 'Dirk Vos' } } });
        }
        // It runs on the Hidden Field as on any field, a selection on it and an EDA-Probe added to it included.
        const again = await call(ilse, 'POST', runOf(HIDING.id, 'distributionOfCategories'));
        expect(again.statusCode).toBe(200);
        expect(asked.at(-1)).toMatchObject({ authorization: ilse, run: { probe: 'distributionOfCategories' } });
        expect(asked.at(-1)?.run.sql).toContain('`lead_origin`');
        const select = await call(ilse, 'POST', runOf(HIDING.id, 'distributionOfCategories'), { selection: { where: [{ kind: 'empty', field: 'lead_origin' }] } });
        expect(select.statusCode).toBe(200);
        const add = await call(ilse, 'POST', runOf(HIDING.id, 'disguisedNulls'), { fields: ['lead_origin'] });
        expect(add.statusCode).toBe(200);
        expect(asked.at(-1)?.run.sql).toContain('`lead_origin`');
        expect((await call(ilse, 'POST', openOf(HIDING.id, 'distributionOfCategories'), { field: 'lead_origin' })).statusCode).toBeLessThan(300);
        expect(opened.at(-1)?.open.sql).toContain('lead_origin');
      } finally {
        cleared.delete(CREDIT.id);
        answers.set(HIDING.id, HIDING);
      }
    });
  });
});
