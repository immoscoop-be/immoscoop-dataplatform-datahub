import { randomBytes } from 'node:crypto';
import { TokenError } from '@datahub/auth';
import { createTestIssuer, type TestIssuer } from '@datahub/auth/testing';
import { type Permissions, type StartingGroup, startingPermissions } from '@datahub/contracts';
import type { Sight } from '@datahub/contracts/clearance';
import { pseudoColumnsOf } from '@datahub/contracts/source-cte';
import { createDatabase, migrate, type Database } from '@datahub/db';
import type { FastifyInstance } from 'fastify';
import { sql } from 'kysely';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { label, parseQuery, parseRun } from './api.js';
import { lensFields, parseLens, valuesFor } from './lens-api.js';
import { createLenses } from './lenses.js';
import { buildApp } from './app.js';
import { type BigQuery, BigQueryRefused, BigQueryUnavailable, type DryRun, type RunOptions, ResultExpired } from './bigquery.js';
import { type BrokenMessage, type Catalogue, CatalogueUnavailable, type GroupRunnersOf, type QueryRequest, type QueryResource, type SeenCollection, visibleColumns } from './catalogue.js';
import type { KnownTable } from './registry.js';
import type { QueryDatabase } from './database.js';
import { migrations } from './migrations/index.js';
import { createBeneath } from './preflight.js';
import { createStorage } from './preview.js';
import { createProjects } from './projects.js';
import { createQueries, queryRefOf } from './queries.js';

const url = process.env.DATAHUB_TEST_DATABASE_URL;
if (!url && process.env.CI) {
  throw new Error('DATAHUB_TEST_DATABASE_URL must be set in CI');
}

const PROJECT = 'immoscoop-dataplatform';
/** Credit leads, a public Collection of Mia's unit, and a private one of An's; each Owner Unit by the Google ID of its group. */
const CREDIT = '5d0c1b2a-3e4f-4a5b-8c6d-7e8f9a0b1c2d';
const AN_WORK = 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d';
const CREDIT_UNIT = '03credit0000001';
const AN_UNIT = '03anwork0000001';
const WEEKLY: QueryResource = {
  id: '6f1c2b4e-8a1d-4c3e-9f20-1b2c3d4e5f60',
  key: `${PROJECT}.dbt_prod_stacks.weekly_lead_volume`,
  fullName: `${PROJECT}.dbt_prod_stacks.weekly_lead_volume`,
  displayName: 'Weekly lead volume',
  collectionId: CREDIT,
  level: 3,
  deprecated: false,
  published: true,
  partition: { field: 'week_start', unit: 'day' },
  clusterBy: ['lead_source'],
  partitionFilter: 'none',
  fields: [
    { name: 'week_start', dataType: 'DATE', description: 'The Monday of the week.', businessDescription: '' },
    { name: 'lead_source', dataType: 'STRING', description: 'Source system code.', businessDescription: 'Where the lead came in.' },
  ],
  keyFields: ['lead_source'],
  leftOut: [],
  hasHiddenFields: false,
  canHideFields: false,
  through: null,
};
const SOURCES: QueryResource = { ...WEEKLY, id: '7a2d3c5f-9b2e-4d4f-8a31-2c3d4e5f6a71', key: `${PROJECT}.dbt_prod_stacks.lead_sources`, fullName: `${PROJECT}.dbt_prod_stacks.lead_sources`, displayName: 'Lead sources', partition: null, clusterBy: [] };
const SECRET: QueryResource = { ...SOURCES, id: '8b3e4d6a-0c3f-4e5a-9b42-3d4e5f6a7b82', key: `${PROJECT}.dbt_prod_stacks.board_minutes`, fullName: `${PROJECT}.dbt_prod_stacks.board_minutes`, displayName: 'Board minutes' };
/** A Resource of An's unit that is not published yet: a query may read it, but no Lens is made of it (DEC-LE-22). */
const DRAFT: QueryResource = { ...SOURCES, id: '9c4f5e7b-1d4a-4f6b-8c53-4e5f6a7b8c93', key: `${PROJECT}.dbt_prod_stacks.draft_leads`, fullName: `${PROJECT}.dbt_prod_stacks.draft_leads`, displayName: 'Draft leads', collectionId: AN_WORK, published: false };
/** A Resource of Credit leads with a Hidden Field, as its Owner Unit sees it (DEC-RC-46); see hidingFor. */
const HIDING: QueryResource = { ...WEEKLY, id: 'ad5e6f8c-2e5b-4a7c-9d64-5f6a7b8c9da4', key: `${PROJECT}.dbt_prod_stacks.leads_with_phone`, fullName: `${PROJECT}.dbt_prod_stacks.leads_with_phone`, displayName: 'Leads with phone', keyFields: [] };
/** Lead events, of Credit leads, partitioned by the time its rows were loaded: it has `_PARTITIONTIME` (DEC-SR-59 (3)). */
const EVENTS: QueryResource = { ...SOURCES, id: 'be6f7a9d-3f6c-4b8d-8e75-6a7b8c9daeb5', key: `${PROJECT}.dbt_prod_stacks.lead_events`, fullName: `${PROJECT}.dbt_prod_stacks.lead_events`, displayName: 'Lead events', partition: { field: '_PARTITIONTIME', unit: 'day' } };
/** Tables Data Hub knows from its dbt projects, as registry answers a power user (FR-SR-56): a staging model, no Resource; and one an exposure makes a Resource. */
const STG: KnownTable = { key: `${PROJECT}.dbt_prod_staging.stg_oltp__leads`, fullName: `${PROJECT}.dbt_prod_staging.STG_OLTP__Leads`, name: 'stg_oltp__leads', resourceType: 'model', layer: 'staging', projectId: '9367', projectName: 'dbt-prod', resource: false, partition: { field: 'created_date', unit: 'day' },
  columns: [{ name: 'lead_id', dataType: 'STRING', description: '' }, { name: 'created_date', dataType: 'DATE', description: '' }] };
/** A table only BigQuery knows, built by a job other than the Source Job, its name in mixed case (DEC-SR-50). */
const TOUCH = `${PROJECT}.colleciones_dbt.intm_touch__touchDate`;
const PARTNERS: KnownTable = { ...STG, key: `${PROJECT}.dbt_prod_stacks.partner_contracts`, fullName: `${PROJECT}.dbt_prod_stacks.partner_contracts`, name: 'partner_contracts', layer: 'mart', resource: true };

describe('the fields of a Lens, in a request', () => {
  const fields = { queryId: '2b1f3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d', collectionId: CREDIT, name: ' Leads per source ' };

  it('need its query, a Collection and a name; the rest its author tells (FR-LE-06, DEC-LE-16)', () => {
    expect(parseLens({ ...fields, steps: [' Takes the weeks. ', '', 'Adds the sources.'], tags: ['#Leads', 'source', 'leads'], labels: { dateFrom: ' From ' } })).toEqual({
      ...fields,
      name: 'Leads per source',
      question: '',
      shows: '',
      steps: ['Takes the weeks.', 'Adds the sources.'],
      tags: ['leads', 'source'],
      labels: { dateFrom: 'From' },
      approve: false,
      text: '',
      fields: [],
    });
    expect(parseLens({ ...fields, name: '' })).toBe('The name has 1 to 120 characters.');
    expect(parseLens({ ...fields, collectionId: 'c-credit' })).toBe('A Lens goes into a Collection, named by its ID.');
    expect(parseLens({ ...fields, tags: ['two words'] })).toMatch(/each a word/);
    expect(parseLens({ ...fields, labels: { dateFrom: '' } })).toMatch(/name Users see/);
    expect(parseLens({ ...fields, sql: 'select 1' })).toBe('A Lens has no field sql.');
  });

  it('with the description of each field, from a field of one of its Resources or written by its author (FR-LE-19)', () => {
    const from = { resourceId: WEEKLY.id.toUpperCase(), field: 'lead_count' };
    expect((parseLens({ ...fields, fields: [{ name: ' leads ', description: ' How many leads. ', from }, { name: 'share', description: '', from: null }] }) as { fields: unknown }).fields).toEqual([
      { name: 'leads', description: 'How many leads.', from: { resourceId: WEEKLY.id, field: 'lead_count' } },
      { name: 'share', description: '', from: null },
    ]);
    expect(parseLens({ ...fields, fields: [{ name: 'leads', description: 'x' }, { name: 'leads', description: 'y' }] })).toBe('The field leads is named twice.');
    expect(parseLens({ ...fields, fields: [{ name: 'leads', description: 'x'.repeat(1001) }] })).toMatch(/at most 1000 characters/);
    expect(parseLens({ ...fields, fields: [{ name: 'leads', description: 'x', from: { resourceId: 'weekly', field: 'leads' } }] })).toMatch(/Its fields are/);
    expect(parseLens({ ...fields, fields: [{ name: 'leads', description: 'x', type: 'INT64' }] })).toMatch(/Its fields are/);
  });

  it('as its result has them: in its order, with its type, a description only from a Resource it reads (FR-LE-19)', () => {
    const given = [
      { name: 'leads', description: 'How many leads.', from: { resourceId: WEEKLY.id, field: 'lead_count' } },
      { name: 'share', description: 'The share of the week.', from: null },
      { name: 'secret', description: 'From elsewhere.', from: { resourceId: SECRET.id, field: 'secret' } },
      { name: 'gone', description: 'No longer in the result.', from: null },
    ];
    const columns = [{ name: 'week_start', type: 'DATE' }, { name: 'leads', type: 'INT64' }, { name: 'share', type: 'FLOAT64' }, { name: 'secret', type: 'STRING' }];
    expect(lensFields(given, columns, [WEEKLY, SOURCES])).toEqual([
      { name: 'week_start', type: 'DATE', description: '', from: null },
      { name: 'leads', type: 'INT64', description: 'How many leads.', from: { resourceId: WEEKLY.id, field: 'lead_count' } },
      { name: 'share', type: 'FLOAT64', description: 'The share of the week.', from: null },
      { name: 'secret', type: 'STRING', description: '', from: null },
    ]);
    // Without the columns of a dry run, what its author sent.
    expect(lensFields(given.slice(0, 1), [], [WEEKLY])).toEqual([{ name: 'leads', type: '', description: 'How many leads.', from: { resourceId: WEEKLY.id, field: 'lead_count' } }]);
  });

  it('to run, change only the values of its Parameters, never their kind or list (DEC-LE-01)', () => {
    const lens = {
      parameters: [
        { name: 'dateFrom', kind: 'date' as const, value: 'DATE_TRUNC(CURRENT_DATE(), YEAR)', label: 'From' },
        { name: 'leadChannel', kind: 'choice' as const, value: 'Form', list: ['Form', 'Phone'], label: 'Lead channel' },
      ],
    };
    expect(valuesFor(lens, undefined)).toEqual([
      { name: 'dateFrom', kind: 'date', value: 'DATE_TRUNC(CURRENT_DATE(), YEAR)' },
      { name: 'leadChannel', kind: 'choice', value: 'Form', list: ['Form', 'Phone'] },
    ]);
    expect(valuesFor(lens, { leadChannel: 'Phone', dateFrom: '2026-01-01' })).toEqual([
      { name: 'dateFrom', kind: 'date', value: '2026-01-01' },
      { name: 'leadChannel', kind: 'choice', value: 'Phone', list: ['Form', 'Phone'] },
    ]);
    expect(valuesFor(lens, { leadChannel: 'Mail' })).toBe('The value of @leadChannel is one of its list.');
    expect(valuesFor(lens, { region: 'Gent' })).toBe('This Lens has no Parameter region.');
  });
});

describe('the fields of a query, in a request', () => {
  it('need a name and its Resources to make one (FR-SR-45)', () => {
    expect(parseQuery({ name: ' Leads per source ', question: ' Which? ', resources: [WEEKLY.id] }, true)).toEqual({ name: 'Leads per source', question: 'Which?', resources: [WEEKLY.id] });
    expect(parseQuery({ resources: [WEEKLY.id] }, true)).toBe('The name has 1 to 120 characters.');
    // None passes here: only a power user may make one without Resources, which the route decides (FR-SR-56).
    expect(parseQuery({ name: 'x', resources: [] }, true)).toEqual({ name: 'x', resources: [] });
    expect(parseQuery({ name: 'x', resources: Array.from({ length: 11 }, (_, i) => `${i}`) }, true)).toMatch(/1 to 10 Resources/);
    expect(parseQuery({ name: 'x', resources: [WEEKLY.id, WEEKLY.id] }, true)).toMatch(/each named once/);
    expect(parseQuery({ name: 'x', resources: [WEEKLY.id], owner: '101' }, true)).toBe('A query has no field owner here.');
  });

  it('started from another, take its SQL and Parameters along (DEC-UX-73)', () => {
    const from = '2b1f3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d';
    const parameters = [{ name: 'dateFrom', kind: 'date', value: '2026-01-01' }];
    expect(parseQuery({ name: 'x', resources: [WEEKLY.id], sql: 'select 1', parameters, startedFrom: from }, true)).toEqual({ name: 'x', resources: [WEEKLY.id], sql: 'select 1', parameters, startedFrom: from });
    expect(parseQuery({ name: 'x', resources: [WEEKLY.id], startedFrom: 'leads' }, true)).toBe('A query is started from another by its ID.');
    expect(parseQuery({ parameters: [{ name: 'x', kind: 'date' }] }, false)).toMatch(/@x has a value/);
  });

  it('started from "New Lens" on a Collection, remember it (DEC-UX-123)', () => {
    expect(parseQuery({ name: 'x', resources: [WEEKLY.id], forCollection: CREDIT.toUpperCase() }, true)).toEqual({ name: 'x', resources: [WEEKLY.id], forCollection: CREDIT });
    expect(parseQuery({ name: 'x', resources: [WEEKLY.id], forCollection: 'credit' }, true)).toBe('A query is started for a Collection by its ID.');
    expect(parseQuery({ forCollection: CREDIT }, false)).toBe('A query has no field forCollection here.');
  });

  it('change at least one of its name, question, SQL and Resources, which change in it (DEC-SR-48)', () => {
    expect(parseQuery({ sql: 'select 1' }, false)).toEqual({ sql: 'select 1' });
    expect(parseQuery({}, false)).toBe('Send at least one field to change.');
    expect(parseQuery({ resources: [SOURCES.id] }, false)).toEqual({ resources: [SOURCES.id] });
    expect(parseQuery({ resources: 'all' }, false)).toBe('A query reads 1 to 10 Resources, each named once by its ID.');
    expect(parseQuery({ project: SOURCES.id }, false)).toBe('A query has no field project here.');
    expect(parseQuery({ name: ' ' }, false)).toBe('The name has 1 to 120 characters.');
  });

  it('to run, are its SQL and whether its author approves it', () => {
    expect(parseRun({ sql: 'select 1' })).toEqual({ sql: 'select 1', parameters: [], approve: false, text: '' });
    expect(parseRun({ sql: 'select 1', approve: 'yes' })).toBe('approve is true or false.');
    expect(parseRun({})).toMatch(/SQL/);
    expect(parseRun({ sql: 'select 1', parameters: 'dateFrom' })).toMatch(/a list/);
    expect(parseRun({ sql: 'select 1', text: 'x'.repeat(501) })).toMatch(/at most 500/);
  });

  it('give BigQuery a label it accepts, and a Query ID of the day', () => {
    expect(label('Karel.Leys@Immoscoop.be')).toBe('karel_leys_immoscoop_be');
    expect(queryRefOf(new Date('2026-10-29T08:12:00Z'), () => '4c2e1a')).toBe('q-20261029-4c2e1a');
  });
});

/** A BigQuery that reads what the SQL says it reads: a comment `-- reads <bytes>` sets the bytes. */
function fakeBigQuery() {
  const runs: { sql: string; options: RunOptions }[] = [];
  const pages: { jobId: string; startIndex: number }[] = [];
  let refuseNext: string | null = null;
  let expired = false;
  /** What every dry run reads instead, as data grows; and what BigQuery no longer finds, in its words. */
  let size: number | null = null;
  let gone: { text: string; message: string } | null = null;
  /** BigQuery does not describe a table now (FR-SR-62). */
  let silent = false;
  /** The column SQL names that a subquery of visible fields does not have, which BigQuery then does not find (TR-SR-53). */
  let unseen: ((text: string) => string | null) | null = null;
  const bigquery: BigQuery = {
    async dryRun(text): Promise<DryRun> {
      if (gone && text.includes(gone.text)) throw new BigQueryRefused(gone.message);
      const name = unseen?.(text);
      if (name) throw new BigQueryRefused(`Unrecognized name: ${name} at [1:8]`);
      const bytes = size ?? Number(/-- reads (\d+)/.exec(text)?.[1] ?? 80_000_000);
      const referencedTables = [WEEKLY, SOURCES, SECRET].filter((resource) => text.includes(resource.key)).map((resource) => resource.key);
      return { statementType: 'SELECT', bytes, referencedTables, partitions: 42, columns: [{ name: 'week_start', type: 'DATE' }, { name: 'lead_source', type: 'STRING' }, { name: 'leads', type: 'INT64' }] };
    },
    async run(text, options) {
      runs.push({ sql: text, options });
      // The values of the choices of a Preview: one row, a list per column.
      if (text.includes('array_agg')) {
        return { jobId: `job_${runs.length}`, location: 'europe-west1', columns: [{ name: 'lead_source', type: 'ARRAY<STRING>' }], totalRows: 1, rows: [['["app","website"]']], processedBytes: 1_000_000, billedBytes: 10_000_000, partitions: 4 };
      }
      if (refuseNext) {
        const message = refuseNext;
        refuseNext = null;
        throw new BigQueryRefused(message);
      }
      // An EDA-Probe: aggregates only, a list and a list of records among them, as rowsOf keeps them (TR-ED-03).
      if (text.includes('approx_quantiles')) {
        return {
          jobId: `job_${runs.length}`,
          location: 'europe-west1',
          columns: [{ name: 'rows', type: 'INT64' }, { name: 'quantiles', type: 'ARRAY<INT64>' }, { name: 'top', type: 'ARRAY<STRUCT>' }, { name: 'empty', type: 'INT64' }],
          totalRows: 1,
          rows: [['1560', '["0","3","7","12","88"]', '[{"value":"app","rows":"4"}]', null]],
          processedBytes: 4_000_000,
          billedBytes: 10_000_000,
          partitions: 312,
        };
      }
      return {
        jobId: `job_${runs.length}`,
        location: 'europe-west1',
        columns: [{ name: 'week_start', type: 'DATE' }, { name: 'leads', type: 'INT64' }],
        totalRows: 210,
        rows: [['2026-10-19', '413'], ['2026-10-19', null]],
        processedBytes: 79_000_000,
        billedBytes: 80_000_000,
        partitions: 42,
      };
    },
    async page(job, startIndex) {
      pages.push({ jobId: job.jobId, startIndex });
      if (expired) throw new ResultExpired('gone');
      return { columns: [{ name: 'week_start', type: 'DATE' }], totalRows: 210, rows: [['2026-10-12']] };
    },
    // Weekly lead volume is partitioned on week_start, a partition each Monday; Lead sources is not partitioned.
    async table(key) {
      return key === WEEKLY.key
        ? { type: 'TABLE', bytes: 4_200_000_000, rows: 1_560, partitions: 312, partitionField: 'week_start', modifiedAt: '2026-10-28T06:00:00.000Z' }
        : { type: 'TABLE', bytes: 2_000_000, rows: 5, partitions: null, partitionField: null, modifiedAt: null };
    },
    async partitions(_key, limit) {
      return ['20261019', '20261012', '20261005', '20260928', '20260921'].slice(0, limit);
    },
    async firstPartition() {
      return '20240108';
    },
    async lowestDay(_key, field) {
      return field === 'created_at' ? '2023-05-02' : null;
    },
    // The staging table of the leads, as BigQuery keeps it: by its full name in its own case (FR-SR-62).
    async describe(key) {
      if (silent) throw new BigQueryUnavailable('BigQuery did not answer');
      // A table registry does not know, by its full name in its own case: BigQuery names are case-sensitive (DEC-SR-50).
      if (key === TOUCH) {
        return {
          type: 'TABLE', bytes: 412_000_000, rows: 2_300_000, partitions: 38, partitionField: 'touch_date', modifiedAt: '2026-11-28T13:04:34.000Z',
          description: '',
          partition: { field: 'touch_date', unit: 'day', required: false },
          clusterBy: ['lead_id'],
          columns: [
            { name: 'lead_id', type: 'STRING', description: 'Id of the lead.' },
            { name: 'touch_date', type: 'DATE', description: '' },
          ],
        };
      }
      if (key !== STG.fullName) throw new BigQueryRefused(`Not found: Table ${key}`);
      return {
        type: 'TABLE', bytes: 3_100_000_000, rows: 4_800_000, partitions: 1412, partitionField: 'created_date', modifiedAt: '2026-11-14T06:14:00.000Z',
        description: 'One row per lead, from BigQuery.',
        partition: { field: 'created_date', unit: 'day', required: true },
        clusterBy: ['lead_source'],
        columns: [
          { name: 'lead_id', type: 'STRING', description: '' },
          { name: 'lead_source', type: 'STRING', description: 'Source system code.' },
          { name: 'created_date', type: 'DATE', description: '' },
        ],
      };
    },
  };
  return {
    bigquery,
    runs,
    pages,
    quiet: (on = true) => {
      silent = on;
    },
    refuse: (message: string) => {
      refuseNext = message;
    },
    expire: (gone = true) => {
      expired = gone;
    },
    resize: (bytes: number | null) => {
      size = bytes;
    },
    lose: (missing: { text: string; message: string } | null) => {
      gone = missing;
    },
    hide: (rule: ((text: string) => string | null) | null) => {
      unseen = rule;
    },
  };
}

describe.skipIf(!url)('the routes of query (TR-SR-15, TR-SR-16)', () => {
  const schema = `query_api_${randomBytes(4).toString('hex')}`;
  let admin: Database<unknown>;
  let database: Database<QueryDatabase>;
  let issuer: TestIssuer;
  let app: FastifyInstance;
  const fake = fakeBigQuery();
  /** Which Resources each token may see, as catalogue would answer; null: catalogue does not answer. */
  const visible = new Map<string, string[] | null>();
  /** The Google ID of each token, the tokens of who decides on Requests, and the Requests catalogue keeps, newest first. */
  const writers = new Map<string, string>();
  const deciders = new Set<string>();
  const requests: QueryRequest[] = [];
  /** What query told catalogue about each Lens, and the decisions it recorded (DEC-PF-30). */
  const told = new Map<string, { state: string; name: string }>();
  const decisions: { requestId: string; outcome: string; text: string; decider: { id: string; name: string } }[] = [];
  /** The Lenses that grew into large, as query told catalogue (MSG-LEN-02). */
  const large: { lensId: string; reads: number; threshold: number }[] = [];
  /** What query told catalogue became Broken, and works again (MSG-QRY-02, MSG-LEN-05). */
  const brokenTold: { subject: { kind: string; id: string; name?: string; ownerId?: string }; fields: BrokenMessage }[] = [];
  const worksTold: { kind: string; id: string }[] = [];
  /** What query asked registry about the tables outside Data Hub, and for whom (FR-SR-56). */
  const knownAsked: { keys: string[]; authorization: string }[] = [];
  /** The Lenses query told catalogue were deleted (FR-LE-18); while catalogueDown, catalogue does not answer. */
  const deletedTold: { lensId: string; name: string; actor: { id: string; name: string }; reason: string; users: string[] }[] = [];
  let catalogueDown = false;
  /**
   * Leads with phone, of Credit leads, with Hidden Fields (DEC-RC-46): its Owner Unit, Mia, and the Data Team get them
   * marked; anyone else neither them nor a cluster column among them, and reads it through its visible fields.
   */
  const hiding = { hidden: ['phone'], published: true, by: 'Mia Peeters', at: '2026-12-01T09:00:00.000Z' };
  const HIDING_FIELDS = ['week_start', 'lead_source', 'phone'];
  const hidingFor = (authorization: string): QueryResource => {
    const sees = authorization === mia || authorization === dataTeam;
    const fields = HIDING_FIELDS.map((name) => ({ name, dataType: name === 'week_start' ? 'DATE' : 'STRING', description: '', businessDescription: '', hidden: hiding.hidden.includes(name) }));
    const shown = sees ? fields : fields.filter((field) => !field.hidden);
    const hasHiddenFields = hiding.hidden.length > 0;
    return {
      ...HIDING,
      published: hiding.published,
      clusterBy: ['lead_source'].filter((field) => sees || !hiding.hidden.includes(field)),
      fields: shown,
      hasHiddenFields,
      canHideFields: sees,
      through: hasHiddenFields && !sees ? visibleColumns({ fields: shown, leftOut: [], partition: 'week_start' }) : null,
    };
  };
  /**
   * The Sight of a token on a Resource where Clearance started, by `resource token` (TR-SR-56); without one, what a
   * colleague sees before Clearance: every field they see, as it is, on every row (DEC-SR-56).
   */
  const sights = new Map<string, Sight>();
  /** The key of the hashes of this environment, from Secret Manager; null while it has none (DEC-PL-34). */
  let hashKey: string | null = 'a-test-key-of-hashes';
  /** Saturday 12 December 2026, half past ten in Brussels. */
  let clock = new Date('2026-12-12T09:30:00Z');
  /** What catalogue tells query of the members of a Group, for Runnable by (TR-SR-65); undefined for no such Group. */
  let runnersOf: (group: string, resources: readonly string[]) => GroupRunnersOf | undefined = () => undefined;
  /** Who manages a Group without being in it, by `group token`, as identity tells it (DEC-UX-462); other Groups do not exist. */
  const managers = new Set<string>();
  const knownGroups = new Set([AN_UNIT, CREDIT_UNIT]);
  const catalogue: Catalogue = {
    async runners(group, resources) {
      return runnersOf(group, resources);
    },
    async source(id, authorization) {
      const resource = await catalogue.resource(id, authorization);
      if (!resource) return null;
      const cleared = sights.get(`${id} ${authorization}`);
      const sight: Sight = cleared ?? {
        resource: id,
        fields: resource.fields.map((field) => ({ field: field.name, classification: 'common', rules: [{ kind: 'grant', rows: [], form: 'view', by: 'before-clearance' }] })),
        totals: [],
      };
      const offered = sight.fields.filter((field) => field.rules.length > 0);
      return {
        resource: id,
        key: resource.key,
        fullName: resource.fullName,
        collectionId: resource.collectionId,
        started: cleared !== undefined,
        fields: resource.fields.filter((field) => offered.some((one) => one.field === field.name)).map((field) => ({ name: field.name, type: field.dataType ?? '' })),
        sight: { ...sight, fields: offered },
        hidden: cleared ? [] : resource.fields.filter((field) => field.hidden && offered.some((one) => one.field === field.name)).map((field) => field.name),
        pseudo: pseudoColumnsOf(resource.partition),
        classifications: [{ name: 'personal-data', mask: 'firstLetterAndDomain', hash: 'own' }],
      };
    },
    async hiddenFields(id) {
      if (id !== HIDING.id) return null;
      return { key: HIDING.key, fullName: HIDING.fullName, partition: 'week_start', fields: HIDING_FIELDS, leftOut: [], hidden: hiding.hidden.map((field) => ({ field, by: hiding.by, at: hiding.at })) };
    },
    async lensDeleted(lensId, fields) {
      if (catalogueDown) throw new CatalogueUnavailable('down');
      deletedTold.push({ lensId, ...fields });
    },
    async broken(subject, fields) {
      brokenTold.push({ subject, fields });
    },
    async worksAgain(subject) {
      worksTold.push(subject);
    },
    async resource(id, authorization) {
      const ids = visible.get(authorization);
      if (ids === null) throw new CatalogueUnavailable('down');
      if (id === HIDING.id) return ids?.includes(id) ? hidingFor(authorization) : null;
      return ids?.includes(id) ? ([WEEKLY, SOURCES, SECRET, DRAFT, EVENTS].find((resource) => resource.id === id) ?? null) : null;
    },
    async requests(queryId, authorization, subjectKind = 'query') {
      if (visible.get(authorization) === null) throw new CatalogueUnavailable('down');
      // Who decides on Requests sees everyone's Requests on one Lens, Data Hub's own among them.
      const everyone = deciders.has(authorization) && queryId !== null && subjectKind === 'lens';
      return requests.filter((sent) => (everyone || sent.writerId === writers.get(authorization)) && (queryId === null || sent.subjectId === queryId));
    },
    async keepLens(lens) {
      told.set(lens.id, { state: lens.state, name: lens.name });
    },
    async lensGrew({ lensId, reads }) {
      const waiting = requests.find((sent) => sent.subjectId === lensId && sent.type === 'MSG-LEN-03' && sent.state === 'waiting');
      if (waiting) return { id: waiting.id };
      const sent: QueryRequest = { id: `m-${requests.length + 1}`, type: 'MSG-LEN-03', subjectId: lensId, writerId: '', reads, text: '', state: 'waiting', decision: null, createdAt: new Date().toISOString() };
      requests.unshift(sent);
      return { id: sent.id };
    },
    async lensGrewLarge(fields) {
      large.push(fields);
    },
    async decideLensRequest(requestId, decision) {
      decisions.push({ requestId, ...decision });
      const sent = requests.find((one) => one.id === requestId);
      if (sent) {
        sent.state = decision.outcome;
        sent.decision = { outcome: decision.outcome, text: decision.text, writerName: decision.decider.name, at: new Date().toISOString() };
      }
    },
    async ownerUnit(collectionId, authorization) {
      // Credit leads is public; An's private Collection only An and the Data Team see.
      const who = writers.get(authorization);
      if (collectionId === CREDIT) return CREDIT_UNIT;
      return collectionId === AN_WORK && (who === '101' || who === '103') ? AN_UNIT : null;
    },
    async collections(authorization) {
      const ids = visible.get(authorization);
      if (ids === null) throw new CatalogueUnavailable('down');
      const who = writers.get(authorization);
      const resources = [WEEKLY, SOURCES, HIDING].filter((resource) => ids?.includes(resource.id)).map(({ id, displayName, level }) => ({ id, displayName, level }));
      const seen: SeenCollection[] = [{ id: CREDIT, name: 'Credit leads', ownerUnitId: CREDIT_UNIT, visibility: 'public', resources }];
      if (who === '101' || who === '103') seen.push({ id: AN_WORK, name: 'An’s lenses', ownerUnitId: AN_UNIT, visibility: 'private', resources: [] });
      return seen;
    },
    async sendLensRequest({ lensId, reads, text }, authorization) {
      const sent: QueryRequest = {
        id: `m-${requests.length + 1}`,
        type: 'MSG-LEN-01',
        subjectId: lensId,
        writerId: writers.get(authorization) ?? '',
        reads,
        text,
        state: 'waiting',
        decision: null,
        createdAt: new Date().toISOString(),
      };
      requests.unshift(sent);
      return sent;
    },
    async sendRequest({ queryId, reads, text }, authorization) {
      const writerId = writers.get(authorization) ?? '';
      const waiting = requests.find((sent) => sent.subjectId === queryId && sent.writerId === writerId && sent.state === 'waiting');
      if (waiting) return waiting;
      const sent: QueryRequest = { id: `m-${requests.length + 1}`, type: 'MSG-QRY-01', subjectId: queryId, writerId, reads, text, state: 'waiting', decision: null, createdAt: new Date().toISOString() };
      requests.unshift(sent);
      return sent;
    },
  };
  let an: string;
  /** The Lens of An's key for one Lens, and the Lenses whose keys identity was told to stop (DEC-CH-07). */
  let keyLens: string | undefined;
  const keysStopped: string[] = [];
  let karel: string;
  let dataTeam: string;
  let mia: string;

  beforeAll(async () => {
    admin = createDatabase<unknown>({ connectionString: url }, schema);
    await migrate({ db: admin.db, schema, migrations, serviceUser: 'postgres' });
    database = createDatabase<QueryDatabase>({ connectionString: url }, schema);
    issuer = await createTestIssuer();
    // Business analysts, An and Mia each in an Owner Unit; Dirk of the Data Team in Admin (DEC-PL-07).
    an = `Bearer ${await issuer.sign({ sub: '101', name: 'An Claes', groups: [AN_UNIT] })}`;
    karel = `Bearer ${await issuer.sign({ sub: '102', name: 'Karel Leys' })}`;
    dataTeam = `Bearer ${await issuer.sign({ sub: '103', name: 'Dirk Vos', as: 'admin' })}`;
    mia = `Bearer ${await issuer.sign({ sub: '104', name: 'Mia Peeters', groups: [CREDIT_UNIT] })}`;
    writers.set(an, '101');
    writers.set(karel, '102');
    writers.set(dataTeam, '103');
    writers.set(mia, '104');
    deciders.add(dataTeam);
    visible.set(mia, [WEEKLY.id, SOURCES.id]);
    visible.set(an, [WEEKLY.id, SOURCES.id, DRAFT.id]);
    visible.set(karel, [WEEKLY.id]);
    visible.set(dataTeam, [WEEKLY.id, SOURCES.id, SECRET.id]);
    app = await buildApp({
      verifier: issuer.verifier,
      logger: false,
      api: {
        queries: createQueries(database.db),
        projects: createProjects(database.db),
        lenses: createLenses(database.db),
        catalogue,
        bigquery: fake.bigquery,
        beneath: createBeneath(fake.bigquery),
        project: PROJECT,
        // registry, which answers only who may query tables outside Data Hub, as the registry route itself does.
        registry: {
          async knownTables(keys, authorization) {
            knownAsked.push({ keys: [...keys], authorization });
            return [STG, PARTNERS].filter((table) => keys.includes(table.key));
          },
        },
        thresholds: { approve: 100_000_000, request: 1_000_000_000 },
        hashKey: async () => hashKey,
        groupOf: async (group, authorization) => (knownGroups.has(group) ? { id: group, name: group, isMember: false, manages: managers.has(`${group} ${authorization}`) } : undefined),
        // The clock of query: a day counted from today in a Filter counts from this day in Brussels (DEC-SR-62).
        now: () => clock,
        storage: createStorage(fake.bigquery, createBeneath(fake.bigquery)),
        // The scheduler, by its Google ID token for query's own address (DEC-LE-20).
        checkers: {
          async verify(token) {
            // catalogue, after a new Current Version (FR-SR-52).
            if (token === 'catalogue-id-token') return 'datahub-catalogue@project.iam.gserviceaccount.com';
            if (token !== 'scheduler-id-token') throw new TokenError('Service token rejected: ERR_JWS_INVALID');
            return 'datahub-scheduler@project.iam.gserviceaccount.com';
          },
        },
        // identity, as it would exchange the Excel key of An and of Mia (TR-PF-07).
        excel: {
          exchanger: {
            accessToken: async (key) => ({ dhx_an: an, dhx_mia: mia })[key]?.slice('Bearer '.length),
            // An's key for one Lens, at its own address (DEC-CH-07).
            exchange: async (key, ref) => (key === 'dhx_an_lens' && ref === '9b2e41d7c35a' && keyLens ? { accessToken: an.slice('Bearer '.length), lensId: keyLens } : undefined),
            lensDeleted: async (lensId) => void keysStopped.push(lensId),
          },
          verifier: issuer.verifier,
        },
      },
    });
  });

  afterAll(async () => {
    await app?.close();
    await database?.close();
    await sql`drop schema if exists ${sql.id(schema)} cascade`.execute(admin.db);
    await admin?.close();
  });

  const call = (authorization: string, method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE', path: string, payload?: unknown) =>
    app.inject({ method, url: path, headers: { authorization }, ...(payload === undefined ? {} : { payload: payload as object }) });

  let id: string;

  it('makes a query on Resources the User sees, filtering on the partition column in the Filter of its line (FR-SR-45, FR-SR-46, DEC-SR-62)', async () => {
    const made = await call(an, 'POST', '/queries', { name: 'Leads per source name', question: 'Which sources bring our leads?', resources: [WEEKLY.id, SOURCES.id] });
    expect(made.statusCode).toBe(201);
    const { query } = made.json();
    id = query.id;
    expect(query.forCollection).toBeNull();
    expect(query).toMatchObject({ name: 'Leads per source name', question: 'Which sources bring our leads?', mine: true, ownerName: 'An Claes', lastRun: null });
    expect(query.resources.map((resource: { displayName: string; visible: boolean }) => [resource.displayName, resource.visible])).toEqual([
      ['Weekly lead volume', true],
      ['Lead sources', true],
    ]);
    // Its recent partitions in the Filter of the line of its first Resource, no longer in its SQL (DEC-SR-62).
    expect(query.sql).toBe('select *\nfrom weekly_lead_volume\n');
    expect(query.sources.map((source: { rows: unknown[] }) => source.rows)).toEqual([[{ field: 'week_start', operator: 'ge', values: [{ daysAgo: 90 }] }], []]);

    // A Resource the User does not see cannot be one of its Resources.
    expect((await call(karel, 'POST', '/queries', { name: 'Mine', resources: [WEEKLY.id, SOURCES.id] })).statusCode).toBe(400);
    expect((await call(an, 'POST', '/queries', { name: '', resources: [WEEKLY.id] })).statusCode).toBe(400);
  });

  it('lists the queries of the User, and everyone’s only for who sees every query (DEC-LN-01, queries.seeOthers)', async () => {
    await call(karel, 'POST', '/queries', { name: 'Weekly only', resources: [WEEKLY.id] });
    const mine = (await call(an, 'GET', '/queries')).json().queries;
    expect(mine.map((query: { name: string }) => query.name)).toEqual(['Leads per source name']);
    expect(mine[0]).toMatchObject({ runs: 0, lastRunAt: null, resources: [{ id: WEEKLY.id, displayName: 'Weekly lead volume' }, { id: SOURCES.id, displayName: 'Lead sources' }] });
    const refused = await call(an, 'GET', '/queries?all=true');
    expect(refused.statusCode).toBe(403);
    expect(refused.json()).toMatchObject({ error: 'forbidden', permission: 'queries.seeOthers' });
    const all = (await call(dataTeam, 'GET', '/queries?all=true')).json().queries;
    expect(all.map((query: { ownerName: string }) => query.ownerName).sort()).toEqual(['An Claes', 'Karel Leys']);
  });

  it('shows a query to who made it and to who sees every query; only who made it writes it', async () => {
    expect((await call(an, 'GET', `/queries/${id}`)).json().query).toMatchObject({ mine: true });
    expect((await call(dataTeam, 'GET', `/queries/${id}`)).json().query).toMatchObject({ mine: false, sql: expect.stringContaining('select') });
    expect((await call(karel, 'GET', `/queries/${id}`)).statusCode).toBe(404);
    expect((await call(karel, 'GET', '/queries/not-a-uuid')).statusCode).toBe(404);

    expect((await call(dataTeam, 'PATCH', `/queries/${id}`, { name: 'Taken' })).statusCode).toBe(403);
    expect((await call(karel, 'PATCH', `/queries/${id}`, { name: 'Taken' })).statusCode).toBe(404);
    const renamed = await call(an, 'PATCH', `/queries/${id}`, { name: 'Leads per source', question: 'Which sources, week by week?' });
    expect(renamed.json().query).toMatchObject({ name: 'Leads per source', question: 'Which sources, week by week?' });
  });

  const weekly = `select week_start, count(*) as leads from weekly_lead_volume where week_start >= '2026-09-01' group by week_start`;

  it('gives the Pre-flight of what is written, and keeps it (FR-SR-36)', async () => {
    const checked = await call(an, 'POST', `/queries/${id}/preflight`, { sql: weekly });
    expect(checked.json().preflight).toMatchObject({ runnable: true, bytes: 80_000_000, range: 'free', partitions: 42, problems: [], warnings: [], thresholds: { approve: 100_000_000, request: 1_000_000_000 } });
    expect((await call(an, 'GET', `/queries/${id}`)).json().query.sql).toBe(weekly);

    const outside = await call(an, 'POST', `/queries/${id}/preflight`, { sql: `select * from \`${SECRET.key}\`` });
    expect(outside.json().preflight).toMatchObject({ runnable: false, problems: [{ kind: 'outside', name: SECRET.key }] });
    expect((await call(dataTeam, 'POST', `/queries/${id}/preflight`, { sql: weekly })).statusCode).toBe(403);
  });

  it('runs it with a byte limit and labels, as run 1 with its Query ID and first page (FR-SR-27, FR-LN-05)', async () => {
    const ran = await call(an, 'POST', `/queries/${id}/runs`, { sql: weekly });
    expect(ran.statusCode).toBe(201);
    const { run, page } = ran.json();
    expect(run).toMatchObject({ number: 1, state: 'done', userName: 'An Claes', estimatedBytes: 80_000_000, processedBytes: 79_000_000, billedBytes: 80_000_000, partitions: 42, rowCount: 210, approved: false });
    expect(run.ref).toMatch(/^q-\d{8}-[0-9a-f]{6}$/);
    expect(page).toEqual({ number: 1, size: 100, totalRows: 210, columns: [{ name: 'week_start', type: 'DATE' }, { name: 'leads', type: 'INT64' }], rows: [['2026-10-19', '413'], ['2026-10-19', null]] });
    expect(fake.runs.at(-1)?.options).toMatchObject({ maximumBytesBilled: 1_000_000_000, labels: { 'datahub-user': '101', 'datahub-query': run.ref }, pageSize: 100 });
    // Its Source CTE first, as Data Hub writes it for who runs, then the SQL as it is written (FR-SR-79, DEC-SR-56).
    expect(fake.runs.at(-1)?.sql).toBe(
      `-- Written by Data Hub from the Source CTEs of the query, read only\nwith weekly_lead_volume as (\n  select\n    week_start\n  from \`${WEEKLY.fullName}\`\n  where week_start >= @_dh1_f1\n)\n-- Your SQL\n${weekly}`,
    );
    // 90 days before Saturday 12 December 2026, as a query parameter (DEC-SR-62).
    expect(fake.runs.at(-1)?.options.parameters).toEqual([{ name: '_dh1_f1', parameterType: { type: 'DATE' }, parameterValue: { value: '2026-09-13' } }]);

    const listed = (await call(an, 'GET', '/queries')).json().queries[0];
    expect(listed).toMatchObject({ runs: 1, lastRunAt: expect.any(String) });
    expect((await call(an, 'GET', `/queries/${id}`)).json().query.lastRun).toMatchObject({ ref: run.ref, number: 1 });
  });

  it('asks its author to approve between the thresholds, and sends it to the Data Team above (DEC-SR-29)', async () => {
    const large = `${weekly} -- reads 840000000`;
    const unapproved = await call(an, 'POST', `/queries/${id}/runs`, { sql: large });
    expect(unapproved.statusCode).toBe(409);
    expect(unapproved.json()).toMatchObject({ error: 'approval_needed', preflight: { range: 'approve', bytes: 840_000_000 } });
    const approved = await call(an, 'POST', `/queries/${id}/runs`, { sql: large, approve: true });
    expect(approved.json().run).toMatchObject({ number: 2, approved: true });

    const huge = await call(an, 'POST', `/queries/${id}/runs`, { sql: `${weekly} -- reads 4800000000`, approve: true });
    expect(huge.json()).toMatchObject({ error: 'request_needed', preflight: { range: 'request' } });
  });

  it('does not run what the Pre-flight refuses, and keeps a run BigQuery refuses as failed', async () => {
    const outside = await call(an, 'POST', `/queries/${id}/runs`, { sql: `select * from \`${SECRET.key}\`` });
    expect(outside.json()).toMatchObject({ error: 'not_runnable', preflight: { problems: [{ kind: 'outside' }] } });

    fake.refuse('Division by zero: 1 / 0');
    const failed = await call(an, 'POST', `/queries/${id}/runs`, { sql: weekly });
    expect(failed.statusCode).toBe(422);
    expect(failed.json()).toMatchObject({ error: 'failed', message: 'Division by zero: 1 / 0', run: { number: 3, state: 'failed', error: 'Division by zero: 1 / 0' } });
    expect((await call(dataTeam, 'POST', `/queries/${id}/runs`, { sql: weekly })).statusCode).toBe(403);
  });

  it('reads the next pages from the same run, for who ran it only, until BigQuery no longer keeps them (DEC-SR-30, DEC-UX-99)', async () => {
    const first = await call(an, 'POST', `/queries/${id}/runs`, { sql: weekly });
    const { ref } = first.json().run;
    const job = `job_${fake.runs.length}`;
    const second = await call(an, 'GET', `/runs/${ref}/rows?page=2`);
    expect(second.json().page).toEqual({ number: 2, size: 100, totalRows: 210, columns: [{ name: 'week_start', type: 'DATE' }], rows: [['2026-10-12']] });
    expect(fake.pages.at(-1)).toEqual({ jobId: job, startIndex: 100 });
    expect((await call(an, 'GET', `/runs/${ref}/rows?page=4`)).statusCode).toBe(400);
    expect((await call(dataTeam, 'GET', `/runs/${ref}/rows?page=2`)).statusCode).toBe(404);
    fake.expire();
    expect((await call(an, 'GET', `/runs/${ref}/rows?page=3`)).json()).toMatchObject({ error: 'expired' });
  });

  it('keeps every run in the Query Log, with its SQL, who ran it, what it read and its job (DEC-LN-01)', async () => {
    const runs = await database.db.selectFrom('runs').selectAll().where('queryId', '=', id).orderBy('number').execute();
    expect(runs.map((run) => [run.number, run.state, run.userName, run.approved])).toEqual([
      [1, 'done', 'An Claes', false],
      [2, 'done', 'An Claes', true],
      [3, 'failed', 'An Claes', false],
      [4, 'done', 'An Claes', false],
    ]);
    expect(runs[0]).toMatchObject({ sql: weekly, jobId: 'job_1', jobLocation: 'europe-west1', processedBytes: '79000000', resources: [{ id: WEEKLY.id }, { id: SOURCES.id }] });
  });

  const channel = { name: 'leadChannel', kind: 'choice', value: 'Form', list: ['Form', 'Phone'] };
  const dateFrom = { name: 'dateFrom', kind: 'date', value: 'DATE_TRUNC(CURRENT_DATE(), YEAR)' };
  const withParameters = `select week_start, count(*) as leads from weekly_lead_volume where week_start >= @dateFrom and lead_source = @leadChannel group by week_start`;

  it('keeps the Parameters with the SQL, and names an @name that is not one (DEC-UX-71)', async () => {
    const missing = await call(an, 'POST', `/queries/${id}/preflight`, { sql: withParameters, parameters: [dateFrom] });
    expect(missing.json().preflight).toMatchObject({
      runnable: false,
      problems: [{ kind: 'undefinedParameter', name: 'leadChannel', start: withParameters.indexOf('@leadChannel'), suggestedKind: 'choice' }],
    });
    const spare = { name: 'spare', kind: 'number', value: '3' };
    const checked = await call(an, 'POST', `/queries/${id}/preflight`, { sql: withParameters, parameters: [dateFrom, channel, spare] });
    expect(checked.json().preflight).toMatchObject({ runnable: true, problems: [], unused: ['spare'] });
    expect((await call(an, 'GET', `/queries/${id}`)).json().query.parameters).toEqual([dateFrom, channel, spare]);
    expect((await call(an, 'POST', `/queries/${id}/preflight`, { sql: weekly, parameters: [{ name: 'x', kind: 'week' }] })).statusCode).toBe(400);
  });

  it('runs with its values apart and its functions in the SQL, and keeps them with the run (DEC-UX-118)', async () => {
    const ran = await call(an, 'POST', `/queries/${id}/runs`, { sql: withParameters, parameters: [dateFrom, channel] });
    expect(ran.statusCode).toBe(201);
    expect(ran.json().run).toMatchObject({ number: 5, sql: withParameters, parameters: [dateFrom, channel] });
    expect(fake.runs.at(-1)?.sql).toContain('where week_start >= (DATE_TRUNC(CURRENT_DATE(), YEAR)) and lead_source = @leadChannel');
    expect(fake.runs.at(-1)?.options.parameters).toEqual([
      { name: 'leadChannel', parameterType: { type: 'STRING' }, parameterValue: { value: 'Form' } },
      { name: '_dh1_f1', parameterType: { type: 'DATE' }, parameterValue: { value: '2026-09-13' } },
    ]);
  });

  it('gives its history, newest first, a page at a time, with the SQL and values of each run (DEC-UX-74)', async () => {
    const history = (await call(an, 'GET', `/queries/${id}/runs?limit=2`)).json().runs;
    expect(history.map((run: { number: number }) => run.number)).toEqual([5, 4]);
    expect(history[0]).toMatchObject({ sql: withParameters, parameters: [dateFrom, channel] });
    expect((await call(an, 'GET', `/queries/${id}/runs?before=4`)).json().runs.map((run: { number: number }) => run.number)).toEqual([3, 2, 1]);
    expect((await call(dataTeam, 'GET', `/queries/${id}/runs?limit=1`)).json().runs).toHaveLength(1);
    expect((await call(karel, 'GET', `/queries/${id}/runs`)).statusCode).toBe(404);
    expect((await call(an, 'GET', `/queries/${id}/runs?limit=500`)).statusCode).toBe(400);
    expect((await call(an, 'GET', `/queries/${id}`)).json().query.runs).toBe(5);
  });

  it('sends a query above 1 GB to the Data Team, and runs it once they accept (MSG-QRY-01, DEC-SR-36)', async () => {
    const huge = `${weekly} -- reads 4800000000`;
    const small = await call(an, 'POST', `/queries/${id}/requests`, { sql: weekly, text: 'Please' });
    expect(small.json()).toMatchObject({ error: 'not_needed' });
    expect((await call(dataTeam, 'POST', `/queries/${id}/requests`, { sql: huge })).statusCode).toBe(403);

    const sent = await call(an, 'POST', `/queries/${id}/requests`, { sql: huge, text: ' For the five-year review. ' });
    expect(sent.statusCode).toBe(201);
    expect(sent.json().request).toMatchObject({ state: 'waiting', reads: 4_800_000_000, text: 'For the five-year review.', sentAt: expect.any(String) });
    expect((await call(an, 'GET', `/queries/${id}`)).json().query).toMatchObject({ sql: huge, request: { state: 'waiting' } });
    expect((await call(an, 'GET', '/queries')).json().queries[0]).toMatchObject({ id, request: { state: 'waiting' } });
    // The Data Team sees whose Request it is on the query, not on its own list.
    expect((await call(dataTeam, 'GET', `/queries/${id}`)).json().query.request).toBeNull();

    expect((await call(an, 'POST', `/queries/${id}/runs`, { sql: huge, approve: true })).json()).toMatchObject({ error: 'request_needed' });
    (requests[0] as QueryRequest).state = 'accepted';
    expect((await call(an, 'POST', `/queries/${id}/runs`, { sql: huge })).json()).toMatchObject({ error: 'approval_needed' });
    const ran = await call(an, 'POST', `/queries/${id}/runs`, { sql: huge, approve: true });
    expect(ran.statusCode).toBe(201);
    expect(fake.runs.at(-1)?.options.maximumBytesBilled).toBe(5_280_000_000);
  });

  it('lets a Data Admin approve a run above 1 GB themselves, without a Request, billed a little above its Pre-flight (DEC-PL-12)', async () => {
    const made = await call(dataTeam, 'POST', '/queries', { name: 'Five years of weekly leads', resources: [WEEKLY.id] });
    const big = made.json().query.id as string;
    const huge = `${weekly} -- reads 4800000000`;
    const checked = await call(dataTeam, 'POST', `/queries/${big}/preflight`, { sql: huge });
    expect(checked.json().preflight).toMatchObject({ runnable: true, range: 'approve', bytes: 4_800_000_000, thresholds: { request: 1_000_000_000, above: 'approve' } });
    // Still an approval: the warning comes first.
    expect((await call(dataTeam, 'POST', `/queries/${big}/runs`, { sql: huge })).json()).toMatchObject({ error: 'approval_needed', preflight: { range: 'approve' } });
    const ran = await call(dataTeam, 'POST', `/queries/${big}/runs`, { sql: huge, approve: true });
    expect(ran.statusCode).toBe(201);
    expect(ran.json().run).toMatchObject({ approved: true });
    expect(fake.runs.at(-1)?.options.maximumBytesBilled).toBe(5_280_000_000);
    // Nothing goes to the Data Team.
    expect((await call(dataTeam, 'POST', `/queries/${big}/requests`, { sql: huge, text: 'Please' })).json()).toMatchObject({ error: 'not_needed' });
    // Gone again, so that the tests after count as before.
    await sql`delete from runs where query_id = ${big}`.execute(database.db);
    await sql`delete from queries where id = ${big}`.execute(database.db);
  });

  it('starts a new query from another, with its SQL and Parameters, after its last run (DEC-UX-73)', async () => {
    const made = await call(an, 'POST', '/queries', { name: 'Leads per source, weekly only', resources: [WEEKLY.id], sql: withParameters, parameters: [dateFrom, channel], startedFrom: id });
    expect(made.statusCode).toBe(201);
    expect(made.json().query).toMatchObject({ sql: withParameters, parameters: [dateFrom, channel], startedFrom: { id, name: 'Leads per source', afterRun: 6 }, runs: 0, lastRun: null });
    expect((await call(karel, 'POST', '/queries', { name: 'Taken', resources: [WEEKLY.id], startedFrom: id })).statusCode).toBe(400);
  });

  it('tells the size and partitions of a Resource from BigQuery, without reading it (FR-SR-39)', async () => {
    const storage = (await call(an, 'GET', `/resources/${WEEKLY.id}/storage`)).json().storage;
    expect(storage).toEqual({ key: WEEKLY.key, bytes: 4_200_000_000, rows: 1_560, partitions: 312, modifiedAt: '2026-10-28T06:00:00.000Z', beneath: false });
    expect((await call(an, 'GET', `/resources/${SECRET.id}/storage`)).statusCode).toBe(404);
    // The first row on its Date Field, for the line under Reliable Since: from its oldest partition (DEC-RC-33).
    expect((await call(an, 'GET', `/resources/${WEEKLY.id}/first-row?field=week_start`)).json().firstRow).toEqual({ day: '2024-01-08', from: 'partitions' });
    expect((await call(an, 'GET', `/resources/${WEEKLY.id}/first-row?field=lead_source`)).statusCode).toBe(400);
    expect((await call(an, 'GET', `/resources/${SECRET.id}/first-row?field=week_start`)).statusCode).toBe(404);
  });

  it('offers the choices of a Preview, their values read once and kept out of its history (DEC-SR-37, DEC-SR-39, DEC-SR-40)', async () => {
    const answer = (await call(an, 'POST', `/resources/${WEEKLY.id}/preview/choices`, { window: 4 })).json();
    expect(answer.window).toEqual({ field: 'week_start', unit: 'day', from: '2026-09-28', window: 4 });
    expect(answer.choices).toEqual([{ field: 'lead_source', dataType: 'STRING', role: 'cluster', kind: 'choice', values: ['app', 'website'] }]);
    expect(fake.runs.at(-1)?.sql).toContain("where `week_start` >= DATE '2026-09-28'");
    const previews = await database.db.selectFrom('queries').selectAll().where('kind', '=', 'preview').execute();
    expect(previews).toMatchObject([{ name: 'Preview · Weekly lead volume', ownerName: 'An Claes', previewOf: WEEKLY.id }]);
    const values = await database.db.selectFrom('runs').selectAll().where('queryId', '=', (previews[0] as { id: string }).id).execute();
    expect(values.map((run) => [run.purpose, run.number])).toEqual([['values', 1]]);
    expect((await call(an, 'POST', `/resources/${WEEKLY.id}/preview/choices`, { window: 5 })).statusCode).toBe(400);
  });

  it('runs a Preview as a run of the previews of the Resource, one item in the panel (FR-SR-38)', async () => {
    const checked = await call(an, 'POST', `/resources/${WEEKLY.id}/preview/preflight`, { window: 1, values: { lead_source: 'app' } });
    expect(checked.json()).toMatchObject({ preflight: { runnable: true, range: 'free' }, queryId: expect.any(String), request: null });
    const ran = await call(an, 'POST', `/resources/${WEEKLY.id}/preview/runs`, { window: 1, values: { lead_source: 'app' } });
    expect(ran.statusCode).toBe(201);
    expect(ran.json().run).toMatchObject({ number: 1, parameters: [{ name: 'lead_source', kind: 'choice', value: 'app' }] });
    // An is outside its Owner Unit and the Data Team: their Preview reads its Source CTE, written from their Sight, before
    // Clearance every field they see as it is (DEC-SR-60).
    expect(fake.runs.at(-1)?.sql).toBe(
      [
        '-- Written by Data Hub from the Source CTEs of the query, read only',
        'with weekly_lead_volume as (',
        '  select',
        '    week_start,',
        '    lead_source',
        `  from \`${WEEKLY.key}\``,
        ')',
        '-- Your SQL',
        `select \`week_start\`, \`lead_source\`\nfrom weekly_lead_volume\nwhere \`week_start\` >= DATE '2026-10-19'\n  and \`lead_source\` = @lead_source\norder by \`week_start\` desc\nlimit 1000`,
      ].join('\n'),
    );
    expect(fake.runs.at(-1)?.options.parameters).toEqual([{ name: 'lead_source', parameterType: { type: 'STRING' }, parameterValue: { value: 'app' } }]);
    expect((await call(an, 'POST', `/resources/${WEEKLY.id}/preview/runs`, { window: 4 })).json().run.number).toBe(2);
    const listed = (await call(an, 'GET', '/queries')).json().queries.find((item: { kind: string }) => item.kind === 'preview');
    expect(listed).toMatchObject({ name: 'Preview · Weekly lead volume', runs: 2 });
    // A value is a value of its column, never SQL.
    expect((await call(an, 'POST', `/resources/${WEEKLY.id}/preview/runs`, { window: 4, values: { week_start: '2026-10-19' } })).statusCode).toBe(400);
    expect((await call(karel, 'POST', `/resources/${SOURCES.id}/preview/runs`, { window: 4 })).statusCode).toBe(404);
  });

  it('lists the queries on a Resource to who sees the queries of others on it, its Owner Unit and Admin, who read them (DEC-SR-41, FR-SR-44)', async () => {
    const history = (await call(mia, 'GET', `/resources/${WEEKLY.id}/queries`)).json();
    // Only queries that ran: a query started from another and not run yet did not use it.
    expect(history.summary).toEqual({ queries: 2, lenses: 0, colleagues: 1 });
    expect(history.queries.map((query: { name: string; kind: string; mine: boolean }) => [query.name, query.kind, query.mine])).toEqual([
      ['Preview · Weekly lead volume', 'preview', false],
      ['Leads per source', 'query', false],
    ]);
    expect(history.queries[1]).toMatchObject({ runs: 6, lastRead: 79_000_000 });
    expect((await call(dataTeam, 'GET', `/resources/${WEEKLY.id}/queries`)).statusCode).toBe(200);
    expect((await call(an, 'GET', `/resources/${WEEKLY.id}/queries`)).json()).toMatchObject({ error: 'forbidden', permission: 'queries.seeOthers' });
    // The Owner Unit reads a query on what it owns, with its SQL, and does not run it (DEC-SR-31).
    expect((await call(mia, 'GET', `/queries/${id}`)).json().query).toMatchObject({ mine: false, sql: expect.stringContaining('select') });
    expect((await call(mia, 'GET', `/queries/${id}/runs?limit=1`)).statusCode).toBe(200);
    expect((await call(mia, 'POST', `/queries/${id}/runs`, { sql: weekly })).statusCode).toBe(403);
  });

  let lensId: string;
  let lensQuery: string;
  let largeLens: string;
  let hugeLens: string;
  let hugeQuery: string;

  it('makes no Lens of a query that reads a Resource not published yet, and says which (DEC-LE-22)', async () => {
    const made = await call(an, 'POST', '/queries', { name: 'Leads per source, draft', resources: [WEEKLY.id, DRAFT.id], sql: withParameters, parameters: [dateFrom, channel] });
    const draftQuery = made.json().query;
    // The query passes on whether each of its Resources is published, so that the web app greys "Make it a lens" (DEC-UX-218).
    expect(draftQuery.resources.map((resource: { displayName: string; published: boolean }) => [resource.displayName, resource.published])).toEqual([
      ['Weekly lead volume', true],
      ['Draft leads', false],
    ]);
    const refused = await call(an, 'POST', '/lenses', { queryId: draftQuery.id, collectionId: AN_WORK, name: 'Leads per source, draft' });
    expect(refused.statusCode).toBe(409);
    expect(refused.json()).toEqual({
      error: 'not_published',
      message: 'A Lens is made only on published Resources: Draft leads is not published yet.',
      resources: [{ id: DRAFT.id, displayName: 'Draft leads' }],
    });
    expect((await call(an, 'GET', `/queries/${draftQuery.id}`)).json().query.lens).toBeNull();
  });

  it('makes a Lens of a query of its author, into a Collection they own, measured now (FR-LE-07, FR-LE-08, DEC-CO-20)', async () => {
    const made = await call(an, 'POST', '/queries', { name: 'Leads per source, week by week', resources: [WEEKLY.id, SOURCES.id], sql: withParameters, parameters: [dateFrom, channel], forCollection: AN_WORK });
    lensQuery = made.json().query.id;
    // Started from "New Lens" on An's Collection, which making it a Lens offers first (DEC-UX-123).
    expect(made.json().query.forCollection).toBe(AN_WORK);
    const fields = {
      queryId: lensQuery,
      collectionId: AN_WORK,
      name: 'Leads per source, week by week',
      question: 'Which sources bring our leads?',
      shows: 'How many leads each source brings, week by week.',
      steps: ['Takes the weekly lead volume from From.', 'Keeps one lead channel.'],
      tags: ['#leads', 'source'],
      labels: { dateFrom: 'From', leadChannel: 'Lead channel' },
      // A field named as one of its Resources takes that description; another, one its author takes or writes (FR-LE-19).
      fields: [
        { name: 'week_start', description: 'The Monday of the week.', from: { resourceId: WEEKLY.id, field: 'week_start' } },
        { name: 'leads', description: 'How many leads came in.', from: null },
      ],
    };
    expect((await call(an, 'POST', '/lenses', { ...fields, collectionId: CREDIT })).json()).toMatchObject({ error: 'invalid_request', message: 'A Lens goes into a Collection you own.' });
    expect((await call(karel, 'POST', '/lenses', fields)).statusCode).toBe(404);
    expect((await call(dataTeam, 'POST', '/lenses', fields)).statusCode).toBe(403);

    const lens = await call(an, 'POST', '/lenses', fields);
    expect(lens.statusCode).toBe(201);
    const body = lens.json().lens;
    lensId = body.id;
    expect(body).toMatchObject({
      name: 'Leads per source, week by week',
      state: 'published',
      range: 'free',
      reads: 80_000_000,
      level: 3,
      tags: ['leads', 'source'],
      steps: fields.steps,
      canManage: true,
      mine: true,
      fromQuery: { id: lensQuery, name: 'Leads per source, week by week' },
      parameters: [
        { ...dateFrom, label: 'From' },
        { ...channel, label: 'Lead channel' },
      ],
      // Each field of its result, in its order and with its type, as the Pre-flight says them (DEC-UX-230).
      fields: [
        { name: 'week_start', type: 'DATE', description: 'The Monday of the week.', from: { resourceId: WEEKLY.id, field: 'week_start' } },
        { name: 'lead_source', type: 'STRING', description: '', from: null },
        { name: 'leads', type: 'INT64', description: 'How many leads came in.', from: null },
      ],
    });
    // No page shows the SQL of a Lens (FR-LE-14).
    expect(body.sql).toBeUndefined();
    expect((await call(an, 'POST', '/lenses', fields)).json()).toMatchObject({ error: 'already_a_lens', lens: { id: lensId } });
    // The query stays a query, and says it is used as the Lens (DEC-LE-03).
    expect((await call(an, 'GET', `/queries/${lensQuery}`)).json().query.lens).toMatchObject({ id: lensId, name: 'Leads per source, week by week', state: 'published' });
  });

  it('shows a Lens to who sees its Collection and may use every Resource beneath it (DEC-LE-09, DEC-CO-16)', async () => {
    const names = async (who: string) => (await call(who, 'GET', '/lenses')).json().lenses.map((lens: { name: string }) => lens.name);
    expect(await names(an)).toEqual(['Leads per source, week by week']);
    expect(await names(dataTeam)).toEqual(['Leads per source, week by week']);
    // Its Collection is private to An's unit.
    expect(await names(mia)).toEqual([]);
    expect((await call(mia, 'GET', `/lenses/${lensId}`)).statusCode).toBe(404);
    expect((await call(an, 'GET', '/lenses/nope')).statusCode).toBe(404);
  });

  it('runs a Lens only when a User runs it, with the values they chose, as a query in the Query Log (FR-LE-12, DEC-LE-12)', async () => {
    const checked = await call(an, 'POST', `/lenses/${lensId}/preflight`, { values: { leadChannel: 'Phone' } });
    expect(checked.json().preflight).toMatchObject({ runnable: true, range: 'free' });
    const ran = await call(an, 'POST', `/lenses/${lensId}/runs`, { values: { leadChannel: 'Phone' } });
    expect(ran.statusCode).toBe(201);
    expect(ran.json().run).toMatchObject({ number: 1 });
    expect(fake.runs.at(-1)?.options.parameters).toEqual([{ name: 'leadChannel', parameterType: { type: 'STRING' }, parameterValue: { value: 'Phone' } }]);
    expect((await call(an, 'POST', `/lenses/${lensId}/runs`, { values: { leadChannel: 'Mail' } })).statusCode).toBe(400);
    // Its runs are a query of the User, of the kind lens, whose SQL only the Data Team reads (FR-LE-14).
    const item = (await call(an, 'GET', '/queries')).json().queries.find((query: { kind: string }) => query.kind === 'lens');
    expect(item).toMatchObject({ name: 'Leads per source, week by week', lensOf: lensId, runs: 1 });
    expect((await call(an, 'GET', `/queries/${item.id}`)).statusCode).toBe(404);
    expect((await call(dataTeam, 'GET', `/queries/${item.id}`)).statusCode).toBe(200);
    expect((await call(dataTeam, 'POST', `/queries/${item.id}/runs`, { sql: weekly })).statusCode).toBe(403);
  });

  it('publishes a large Lens only when its author says so, and holds a very large one for the Data Team (FR-LE-08, FR-LE-09)', async () => {
    const make = async (sql: string, name: string) => (await call(mia, 'POST', '/queries', { name, resources: [WEEKLY.id], sql })).json().query.id as string;
    const large = await make(`${weekly} -- reads 840000000`, 'All weeks per source');
    const fields = { queryId: large, collectionId: CREDIT, name: 'All weeks per source' };
    expect((await call(mia, 'POST', '/lenses', fields)).json()).toMatchObject({ error: 'approval_needed', preflight: { range: 'approve' } });
    const published = (await call(mia, 'POST', '/lenses', { ...fields, approve: true })).json().lens;
    expect(published).toMatchObject({ state: 'published', range: 'approve', reads: 840_000_000 });
    largeLens = published.id;
    // Built on Weekly lead volume alone, in a public Collection: Karel sees it, not An's private one.
    expect((await call(karel, 'GET', '/lenses')).json().lenses.map((lens: { name: string }) => lens.name)).toEqual(['All weeks per source']);

    const huge = await make(`${weekly} -- reads 6200000000`, 'Every lead since 2019');
    hugeQuery = huge;
    const waiting = await call(mia, 'POST', '/lenses', { queryId: huge, collectionId: CREDIT, name: 'Every lead since 2019', text: 'For the yearly review.' });
    expect(waiting.json().lens).toMatchObject({ state: 'waiting', range: 'request', request: { state: 'waiting', text: 'For the yearly review.' } });
    const id = waiting.json().lens.id;
    hugeLens = id;
    // catalogue heard of it, to show its Messages to who sees it (DEC-PF-30).
    expect(told.get(id)).toEqual({ state: 'waiting', name: 'Every lead since 2019' });
    // Until the Data Team decides, only its author and the Data Team see it, and it does not run (DEC-LE-05).
    expect((await call(karel, 'GET', `/lenses/${id}`)).statusCode).toBe(404);
    expect((await call(dataTeam, 'GET', `/lenses/${id}`)).statusCode).toBe(200);
    expect((await call(mia, 'POST', `/lenses/${id}/runs`, {})).json()).toMatchObject({ error: 'waiting' });
    expect((await call(mia, 'POST', `/lenses/${id}/requests`, { text: 'Again.' })).statusCode).toBe(201);
    expect((await call(an, 'POST', `/lenses/${lensId}/requests`, {})).json()).toMatchObject({ error: 'not_needed' });
  });

  it('gives Excel the result of a Lens as CSV with an Excel key: its defaults, at most 10,000 rows, as a run of the User (DEC-CH-06, TR-PF-07)', async () => {
    const basic = (key: string) => `Basic ${Buffer.from(`an.claes@immoscoop.be:${key}`).toString('base64')}`;
    const excel = (authorization?: string, id = lensId) => app.inject({ method: 'GET', url: `/excel/lenses/${id}`, headers: authorization ? { authorization } : {} });
    const asked = await excel();
    expect(asked.statusCode).toBe(401);
    expect(asked.headers['www-authenticate']).toMatch(/^Basic realm="Data Hub"/);
    expect((await excel(basic('dhx_unknown'))).statusCode).toBe(401);
    expect((await excel(`Bearer ${an.slice(7)}`)).statusCode).toBe(401);

    // A result read on from its job, as the earlier test left the pages expired.
    fake.expire(false);
    const got = await excel(basic('dhx_an'));
    expect(got.statusCode).toBe(200);
    expect(got.headers['content-type']).toMatch(/^text\/csv/);
    expect(got.headers['x-datahub-query-id']).toMatch(/^q-\d{8}-[0-9a-f]{6}$/);
    const lines = got.body.replace(/^\ufeff/, '').trimEnd().split('\r\n');
    expect(lines.slice(0, 3)).toEqual(['week_start,leads', '2026-10-19,413', '2026-10-19,']);
    expect(lines).toHaveLength(211);
    // Its defaults, as many rows as Excel takes at once, and a run in the Query Log of the User.
    expect(fake.runs.at(-1)?.options.pageSize).toBe(10_000);
    expect(fake.runs.at(-1)?.options.parameters?.find((parameter) => parameter.name === 'leadChannel')?.parameterValue).toEqual({ value: 'Form' });
    const item = (await call(an, 'GET', '/queries')).json().queries.find((query: { lensOf?: string }) => query.lensOf === lensId);
    expect(item.runs).toBeGreaterThan(1);

    // A Lens that waits for the Data Team runs for nobody, in Excel neither; one the User does not see is not found.
    expect((await excel(basic('dhx_mia'), hugeLens)).json()).toMatchObject({ error: 'waiting' });
    expect((await excel(basic('dhx_mia'), lensId)).statusCode).toBe(404);
  });

  it('lists a Lens on a Resource as one row, made by its author, for its tab History (FR-SR-44)', async () => {
    const history = (await call(mia, 'GET', `/resources/${WEEKLY.id}/queries`)).json();
    // Two runs: one on its page, one from Excel.
    expect(history.queries[0]).toMatchObject({ id: lensId, kind: 'lens', name: 'Leads per source, week by week', ownerName: 'An Claes', runs: 2 });
    expect(history.summary.lenses).toBe(1);
  });

  it('gives Excel a Lens as an OData feed at the address of a key for it alone, which Excel for Mac opens too (DEC-CH-07, TR-LE-11)', async () => {
    const basic = (key: string) => `Basic ${Buffer.from(`an.claes@immoscoop.be:${key}`).toString('base64')}`;
    const odata = (path: string, authorization?: string) => app.inject({ method: 'GET', url: `/odata/k/${path}`, headers: { host: 'query.test', 'x-forwarded-proto': 'https', ...(authorization ? { authorization } : {}) } });
    keyLens = lensId;
    const key = basic('dhx_an_lens');
    // Without a key, Excel is asked for one; the key of another address, or a key of before, opens nothing here.
    const asked = await odata('9b2e41d7c35a/Rows');
    expect(asked.statusCode).toBe(401);
    expect(asked.headers['www-authenticate']).toMatch(/^Basic realm="Data Hub"/);
    expect((await odata('aaaaaaaaaaaa/Rows', key)).statusCode).toBe(401);
    expect((await odata('9b2e41d7c35a/Rows', basic('dhx_an'))).statusCode).toBe(401);
    // And a key for one Lens does not open the address of a Lens, as CSV.
    expect((await app.inject({ method: 'GET', url: `/excel/lenses/${lensId}`, headers: { authorization: key } })).statusCode).toBe(401);

    const service = await odata('9b2e41d7c35a', key);
    expect(service.statusCode).toBe(200);
    expect(service.headers['odata-version']).toBe('4.0');
    expect(service.json()).toEqual({ '@odata.context': 'https://query.test/odata/k/9b2e41d7c35a/$metadata', value: [{ name: 'Rows', kind: 'EntitySet', url: 'Rows' }] });
    const metadata = await odata('9b2e41d7c35a/$metadata', key);
    expect(metadata.headers['content-type']).toMatch(/^application\/xml/);
    expect(metadata.body).toContain('<Property Name="week_start" Type="Edm.Date"/>');
    expect(metadata.body).toContain('<PropertyValue Property="Filterable" Bool="false"/>');

    const before = fake.runs.length;
    const rows = await odata('9b2e41d7c35a/Rows?$top=2', key);
    expect(rows.statusCode).toBe(200);
    expect(rows.headers['x-datahub-query-id']).toMatch(/^q-\d{8}-[0-9a-f]{6}$/);
    const body = rows.json();
    expect(body['@odata.context']).toBe('https://query.test/odata/k/9b2e41d7c35a/$metadata#Rows');
    expect(body.value).toHaveLength(2);
    expect(body.value[0]).toMatchObject({ dataHub_meta_Row: 1, week_start: '2026-10-19' });
    // When Data Hub ran the Lens for this refresh, the same on every row (DEC-CH-08).
    expect(Date.parse(body.value[0].dataHub_meta_loadDateTime)).toBeGreaterThan(Date.now() - 60_000);
    expect(body.value[1].dataHub_meta_loadDateTime).toBe(body.value[0].dataHub_meta_loadDateTime);
    // What Excel asks right after, such as the count, runs nothing again: one run, with its defaults.
    expect((await odata('9b2e41d7c35a/Rows/$count', key)).body).toBe('210');
    expect(fake.runs.length).toBe(before + 1);
    expect(fake.runs.at(-1)?.options.parameters?.find((parameter) => parameter.name === 'leadChannel')?.parameterValue).toEqual({ value: 'Form' });
    // Excel filters itself: asked to filter, Data Hub says so, rather than give rows Excel thinks it filtered.
    const filtered = await odata('9b2e41d7c35a/Rows?$filter=leads%20gt%201', key);
    expect(filtered.statusCode).toBe(501);
    expect(filtered.json().error.message).toMatch(/Excel filters/);
    keyLens = undefined;
  });

  it('lets its Owner Unit change what a Lens tells, never its SQL (FR-LE-06, DEC-LE-16)', async () => {
    const changed = await call(an, 'PATCH', `/lenses/${lensId}`, { shows: 'Leads per source, a row a week.', labels: { leadChannel: 'Channel' } });
    expect(changed.statusCode).toBe(200);
    expect(changed.json().lens).toMatchObject({ shows: 'Leads per source, a row a week.', parameters: [{ label: 'From' }, { label: 'Channel' }] });
    expect((await call(an, 'PATCH', `/lenses/${lensId}`, { sql: weekly })).statusCode).toBe(400);
    expect((await call(an, 'PATCH', `/lenses/${lensId}`, {})).statusCode).toBe(400);
    // Karel sees Mia's Lens in Credit leads, but is not of its Owner Unit.
    expect((await call(karel, 'PATCH', `/lenses/${largeLens}`, { name: 'Mine now' })).json()).toMatchObject({ error: 'forbidden', permission: 'lenses.manage' });
    expect((await call(karel, 'PATCH', `/lenses/${lensId}`, { name: 'Mine now' })).statusCode).toBe(404);
  });

  it('lets its Owner Unit change the descriptions of its fields, also of a Lens made before it had them (DEC-UX-231)', async () => {
    // A Lens made before its fields had descriptions: its columns come from a dry run of its SQL.
    await database.db.updateTable('lenses').set({ fields: '[]' }).where('id', '=', largeLens).execute();
    const described = await call(mia, 'PATCH', `/lenses/${largeLens}`, {
      fields: [
        { name: 'leads', description: 'How many leads came in.', from: { resourceId: WEEKLY.id, field: 'lead_count' } },
        { name: 'lead_source', description: 'Its source code.', from: { resourceId: SOURCES.id, field: 'lead_source' } },
        { name: 'gone', description: 'No longer in its result.', from: null },
      ],
    });
    expect(described.statusCode).toBe(200);
    // In the order of its result, with its type; a description from a Resource it does not read, or of a field it no longer has, is not kept.
    expect(described.json().lens.fields).toEqual([
      { name: 'week_start', type: 'DATE', description: '', from: null },
      { name: 'lead_source', type: 'STRING', description: '', from: null },
      { name: 'leads', type: 'INT64', description: 'How many leads came in.', from: { resourceId: WEEKLY.id, field: 'lead_count' } },
    ]);
    // Once it has them, a change keeps their types without a dry run.
    const again = await call(mia, 'PATCH', `/lenses/${largeLens}`, { fields: [{ name: 'week_start', description: 'The Monday of the week.', from: null }] });
    expect(again.json().lens.fields.map((field: { name: string; type: string; description: string }) => [field.name, field.type, field.description])).toEqual([
      ['week_start', 'DATE', 'The Monday of the week.'],
      ['lead_source', 'STRING', ''],
      ['leads', 'INT64', ''],
    ]);
    expect((await call(mia, 'PATCH', `/lenses/${largeLens}`, { fields: [{ name: 'x', description: 'y', type: 'INT64' }] })).statusCode).toBe(400);
  });

  it('updates a Lens from a query used as it, measured again, as its next version (FR-LE-16)', async () => {
    expect((await call(an, 'PATCH', `/queries/${lensQuery}`, { sql: `${withParameters} -- reads 90000000` })).statusCode).toBe(200);
    // Another query of An is not used as the Lens.
    expect((await call(an, 'PUT', `/lenses/${lensId}/version`, { queryId: id })).json()).toMatchObject({ error: 'invalid_request' });
    const updated = await call(an, 'PUT', `/lenses/${lensId}/version`, { queryId: lensQuery });
    expect(updated.statusCode).toBe(200);
    expect(updated.json().lens).toMatchObject({
      version: 2,
      state: 'published',
      range: 'free',
      reads: 90_000_000,
      // A Parameter keeps the name Users see.
      parameters: [{ name: 'dateFrom', label: 'From' }, { name: 'leadChannel', label: 'Channel' }],
      versions: [
        { version: 2, madeByName: 'An Claes', fromQuery: 'Leads per source, week by week' },
        { version: 1, madeByName: 'An Claes', fromQuery: 'Leads per source, week by week' },
      ],
    });
    expect((await call(an, 'GET', `/queries/${lensQuery}`)).json().query.lens).toMatchObject({ id: lensId, version: 2, range: 'free', reads: 90_000_000 });
  });

  it('opens a Lens in Query: its own query for its author, a query of their own for anyone else of its Owner Unit (DEC-LE-18)', async () => {
    expect((await call(an, 'POST', `/lenses/${lensId}/query`)).json()).toEqual({ queryId: lensQuery });
    const opened = await call(dataTeam, 'POST', `/lenses/${lensId}/query`);
    expect(opened.statusCode).toBe(201);
    const own = opened.json().queryId as string;
    expect(own).not.toBe(lensQuery);
    // Opened again, it is the same query.
    const again = await call(dataTeam, 'POST', `/lenses/${lensId}/query`);
    expect(again.statusCode).toBe(200);
    expect(again.json()).toEqual({ queryId: own });
    const query = (await call(dataTeam, 'GET', `/queries/${own}`)).json().query;
    expect(query).toMatchObject({ name: 'Leads per source, week by week', mine: true, lens: { id: lensId }, sql: `${withParameters} -- reads 90000000` });
    // It is used as the Lens: it updates it, and makes no other Lens.
    expect((await call(dataTeam, 'POST', '/lenses', { queryId: own, collectionId: AN_WORK, name: 'Another' })).json()).toMatchObject({ error: 'already_a_lens', lens: { id: lensId } });
    expect((await call(dataTeam, 'PATCH', `/queries/${own}`, { sql: withParameters })).statusCode).toBe(200);
    const updated = (await call(dataTeam, 'PUT', `/lenses/${lensId}/version`, { queryId: own })).json().lens;
    expect(updated).toMatchObject({ version: 3, reads: 80_000_000, versions: [{ version: 3, madeByName: 'Dirk Vos', fromQuery: 'Leads per source, week by week' }, { version: 2 }, { version: 1 }] });
    // An updates it from their own query only, not from that of the Data Team.
    expect((await call(an, 'PUT', `/lenses/${lensId}/version`, { queryId: own })).statusCode).toBe(400);
    expect((await call(karel, 'POST', `/lenses/${largeLens}/query`)).statusCode).toBe(403);
  });

  it('measures a Lens for growth only by a run with its defaults, and stops it past 1 GB (DEC-LE-11, DEC-LE-19)', async () => {
    fake.resize(400_000_000);
    // Other values are that run alone.
    expect((await call(an, 'POST', `/lenses/${lensId}/preflight`, { values: { leadChannel: 'Phone' } })).json().preflight).toMatchObject({ range: 'approve' });
    expect((await call(an, 'GET', `/lenses/${lensId}`)).json().lens).toMatchObject({ range: 'free', state: 'published' });
    // With its defaults, it grows into large and keeps running; Data Hub tells its author (MSG-LEN-02).
    expect((await call(an, 'POST', `/lenses/${lensId}/preflight`, {})).json().preflight).toMatchObject({ range: 'approve' });
    expect((await call(an, 'GET', `/lenses/${lensId}`)).json().lens).toMatchObject({ range: 'approve', state: 'published' });
    expect(large.splice(0)).toEqual([{ lensId, reads: 400_000_000, threshold: 100_000_000 }]);

    fake.resize(1_500_000_000);
    expect((await call(an, 'POST', `/lenses/${lensId}/preflight`, { values: { leadChannel: 'Phone' } })).json().preflight).toMatchObject({ range: 'request' });
    const stopped = await call(an, 'POST', `/lenses/${lensId}/preflight`, {});
    expect(stopped.statusCode).toBe(409);
    expect(stopped.json()).toMatchObject({ error: 'stopped', stoppedReads: 1_500_000_000 });
    expect((await call(an, 'GET', `/lenses/${lensId}`)).json().lens).toMatchObject({ state: 'stopped', range: 'request', stoppedReads: 1_500_000_000 });
    expect((await call(an, 'POST', `/lenses/${lensId}/runs`, {})).json()).toMatchObject({ error: 'stopped' });
    // Who sees it still sees it, stopped.
    expect((await call(an, 'GET', '/lenses')).json().lenses.find((lens: { id: string }) => lens.id === lensId)).toMatchObject({ state: 'stopped' });

    // A new version that reads less brings it back.
    fake.resize(null);
    const back = (await call(an, 'PUT', `/lenses/${lensId}/version`, { queryId: lensQuery })).json().lens;
    expect(back).toMatchObject({ version: 4, state: 'published', range: 'free', stoppedAt: null, stoppedReads: null });
  });

  it('calls a Lens Broken when what it reads is not found, once, in its Log (FR-LE-17, FR-SR-52)', async () => {
    fake.lose({ text: 'lead_source', message: 'Unrecognized name: lead_source at [1:93]' });
    const broken = await call(an, 'POST', `/lenses/${lensId}/preflight`, {});
    expect(broken.statusCode).toBe(409);
    expect(broken.json()).toMatchObject({ error: 'broken', broken: { kind: 'column', name: 'lead_source' } });
    expect((await call(an, 'POST', `/lenses/${lensId}/runs`, { values: { leadChannel: 'Phone' } })).json()).toMatchObject({ error: 'broken' });
    expect((await call(an, 'GET', '/lenses')).json().lenses.find((lens: { id: string }) => lens.id === lensId).broken).toMatchObject({ kind: 'column', name: 'lead_source' });
    expect((await call(an, 'GET', `/lenses/${lensId}`)).json().lens.log).toMatchObject([{ logId: 'BRK-001', params: { missing: 'lead_source', run: '' } }]);

    fake.lose(null);
    expect((await call(an, 'POST', `/lenses/${lensId}/preflight`, {})).statusCode).toBe(200);
    const lens = (await call(an, 'GET', `/lenses/${lensId}`)).json().lens;
    expect(lens.broken).toBeNull();
    expect(lens.log).toMatchObject([{ logId: 'BRK-002', params: { restored: 'lead_source' } }, { logId: 'BRK-001' }]);
  });

  it('checks every Lens once a day with its defaults, and every query with what it kept, for the scheduler only (DEC-LE-20, FR-SR-52)', async () => {
    const check = (authorization?: string) => app.inject({ method: 'POST', url: '/internal/lenses/check', headers: authorization ? { authorization } : {} });
    expect((await check()).statusCode).toBe(401);
    expect((await check(an)).statusCode).toBe(401);

    fake.lose({ text: 'weekly_lead_volume', message: `Not found: Table ${PROJECT}:dbt_prod_stacks.weekly_lead_volume was not found in location europe-west1` });
    // The waiting Lens of Mia is not checked: it does not run until the Data Team decides.
    brokenTold.splice(0);
    // Of the queries, only An's first ran a Pre-flight that passed, so only it kept SQL to check without An.
    expect((await check('Bearer scheduler-id-token')).json()).toEqual({ checked: 2, broken: 2, works: 0, grown: 0, stopped: 0, queries: { checked: 1, broken: 1, works: 0 } });
    expect((await call(mia, 'GET', `/lenses/${largeLens}`)).json().lens.broken).toMatchObject({ kind: 'table', name: `${PROJECT}.dbt_prod_stacks.weekly_lead_volume` });
    expect((await call(an, 'GET', `/queries/${id}`)).json().query.broken).toMatchObject({ kind: 'table', name: `${PROJECT}.dbt_prod_stacks.weekly_lead_volume` });
    // Each is told once: the Owner Unit of each Lens (MSG-LEN-05), and An of the query, with the Resource by its name (MSG-QRY-02).
    const today = new Date().toISOString().slice(0, 10);
    expect(brokenTold.map(({ subject }) => subject.kind).sort()).toEqual(['lens', 'lens', 'query']);
    expect(brokenTold.find(({ subject }) => subject.kind === 'query')).toEqual({
      subject: { kind: 'query', id, name: 'Leads per source', ownerId: '101' },
      fields: { since: today, missing: [{ kind: 'resource', resource: 'Weekly lead volume' }] },
    });
    expect((await check('Bearer scheduler-id-token')).json()).toMatchObject({ broken: 0, queries: { checked: 1, broken: 0, works: 0 } });
    expect(brokenTold).toHaveLength(3);

    fake.lose(null);
    fake.resize(400_000_000);
    // An's Lens grows into large; Mia's was large already.
    worksTold.splice(0);
    expect((await check('Bearer scheduler-id-token')).json()).toEqual({ checked: 2, broken: 0, works: 2, grown: 1, stopped: 0, queries: { checked: 1, broken: 0, works: 1 } });
    expect((await call(an, 'GET', `/lenses/${lensId}`)).json().lens).toMatchObject({ range: 'approve', broken: null });
    expect((await call(an, 'GET', `/queries/${id}`)).json().query.broken).toBeNull();
    expect(worksTold.map((subject) => subject.kind).sort()).toEqual(['lens', 'lens', 'query']);
    expect(large.splice(0).map((grew) => grew.lensId)).toEqual([lensId]);
    fake.resize(null);
  });

  let brokenQuery: string;
  const reading = `select week_start, lead_source from weekly_lead_volume where week_start >= '2026-09-01'`;

  it('calls a query Broken when what it ran before reads what no longer exists, and tells who made it once; a typo is not (FR-SR-53, FR-SR-52)', async () => {
    brokenQuery = (await call(an, 'POST', '/queries', { name: 'Sources by week', resources: [WEEKLY.id, SOURCES.id] })).json().query.id;
    expect((await call(an, 'POST', `/queries/${brokenQuery}/preflight`, { sql: reading })).json()).toMatchObject({ preflight: { runnable: true }, broken: null });
    expect((await call(an, 'POST', `/queries/${brokenQuery}/runs`, { sql: reading })).statusCode).toBe(201);
    // What the web app gets never holds the SQL Data Hub keeps for its own checks.
    expect((await call(an, 'GET', `/queries/${brokenQuery}`)).json().query).not.toHaveProperty('checkSql');

    // A typo is not Broken: what the query ran before still works.
    brokenTold.splice(0);
    fake.lose({ text: 'week_strt', message: 'Unrecognized name: week_strt at [1:8]' });
    const typo = await call(an, 'POST', `/queries/${brokenQuery}/preflight`, { sql: reading.replace('week_start,', 'week_strt,') });
    expect(typo.json()).toMatchObject({ preflight: { runnable: false, problems: [{ kind: 'invalid' }] }, broken: null });

    // The column it ran with is gone: it is Broken, in its Log, and An is told once (MSG-QRY-02).
    fake.lose({ text: 'lead_source', message: 'Unrecognized name: lead_source at [1:20]' });
    const broken = await call(an, 'POST', `/queries/${brokenQuery}/preflight`, { sql: reading });
    expect(broken.json()).toMatchObject({ preflight: { runnable: false }, broken: { kind: 'column', name: 'lead_source', since: expect.any(String) } });
    expect((await call(an, 'POST', `/queries/${brokenQuery}/runs`, { sql: reading })).json()).toMatchObject({ error: 'not_runnable', broken: { kind: 'column', name: 'lead_source' } });
    // BigQuery does not say of which Resource the column was: the Message names those the query reads.
    expect(brokenTold).toEqual([
      {
        subject: { kind: 'query', id: brokenQuery, name: 'Sources by week', ownerId: '101' },
        fields: { since: new Date().toISOString().slice(0, 10), missing: [{ kind: 'column', column: 'lead_source', resource: 'Weekly lead volume / Lead sources' }] },
      },
    ]);
    expect(await database.db.selectFrom('queryLog').select(['logId', 'params']).where('queryId', '=', brokenQuery).execute()).toEqual([{ logId: 'BRK-001', params: { missing: 'lead_source', run: '' } }]);
    // The red dot: in the panel of Query, and in the queries on a Resource for its Owner Unit (FR-SR-43, FR-SR-44).
    expect((await call(an, 'GET', '/queries')).json().queries.find((query: { id: string }) => query.id === brokenQuery).broken).toMatchObject({ kind: 'column', name: 'lead_source' });
    expect((await call(mia, 'GET', `/resources/${WEEKLY.id}/queries`)).json().queries.find((query: { id: string }) => query.id === brokenQuery).broken).toMatchObject({ kind: 'column' });
    expect((await call(an, 'GET', `/queries/${brokenQuery}`)).json().query.broken).toMatchObject({ kind: 'column', name: 'lead_source' });
  });

  it('works again by a change that runs, and by the return of what it reads (FR-SR-53)', async () => {
    worksTold.splice(0);
    // A change that no longer reads the column runs, and makes it work again.
    const without = `select week_start from weekly_lead_volume where week_start >= '2026-09-01'`;
    expect((await call(an, 'POST', `/queries/${brokenQuery}/preflight`, { sql: without })).json()).toMatchObject({ preflight: { runnable: true }, broken: null });
    expect(worksTold).toEqual([{ kind: 'query', id: brokenQuery }]);
    expect((await database.db.selectFrom('queryLog').select('logId').where('queryId', '=', brokenQuery).orderBy('id').execute()).map((row) => row.logId)).toEqual(['BRK-001', 'BRK-002']);
    fake.lose(null);

    // A run that does not find the table of one of its Resources has Data Hub check what reads it (FR-SR-52, the third moment).
    brokenTold.splice(0);
    fake.lose({ text: 'weekly_lead_volume', message: `Not found: Table ${PROJECT}:dbt_prod_stacks.weekly_lead_volume was not found in location europe-west1` });
    expect((await call(an, 'POST', `/queries/${brokenQuery}/runs`, { sql: without })).json()).toMatchObject({ error: 'not_runnable', broken: { kind: 'table' } });
    // Mia's Lens reads it too, without anyone running it.
    expect((await call(mia, 'GET', `/lenses/${largeLens}`)).json().lens.broken).toMatchObject({ kind: 'table' });
    expect(brokenTold.map(({ subject }) => `${subject.kind} ${subject.id}`).sort()).toEqual([`lens ${largeLens}`, `lens ${lensId}`, `query ${brokenQuery}`, `query ${id}`].sort());

    // It comes back: the daily check finds it, and each is told it works again.
    fake.lose(null);
    worksTold.splice(0);
    await app.inject({ method: 'POST', url: '/internal/lenses/check', headers: { authorization: 'Bearer scheduler-id-token' } });
    expect((await call(an, 'GET', `/queries/${brokenQuery}`)).json().query.broken).toBeNull();
    expect(worksTold.map((subject) => `${subject.kind} ${subject.id}`).sort()).toEqual([`lens ${largeLens}`, `lens ${lensId}`, `query ${brokenQuery}`, `query ${id}`].sort());
  });

  it('checks what reads the Resources that changed after a new Current Version, for catalogue and the scheduler only (FR-SR-52)', async () => {
    const checks = (authorization: string | undefined, resources: unknown) =>
      app.inject({ method: 'POST', url: '/internal/checks', headers: authorization ? { authorization } : {}, payload: { resources } });
    expect((await checks(undefined, [WEEKLY.id])).statusCode).toBe(401);
    expect((await checks(an, [WEEKLY.id])).statusCode).toBe(401);
    expect((await checks('Bearer catalogue-id-token', ['weekly'])).statusCode).toBe(400);
    // Nothing reads Board minutes.
    expect((await checks('Bearer catalogue-id-token', [SECRET.id])).json()).toEqual({ queries: { checked: 0, broken: 0, works: 0 }, lenses: { checked: 0, broken: 0, works: 0 } });

    fake.lose({ text: 'weekly_lead_volume', message: `Not found: Table ${PROJECT}:dbt_prod_stacks.weekly_lead_volume was not found in location europe-west1` });
    expect((await checks('Bearer catalogue-id-token', [WEEKLY.id.toUpperCase()])).json()).toEqual({ queries: { checked: 2, broken: 2, works: 0 }, lenses: { checked: 2, broken: 2, works: 0 } });
    fake.lose(null);
    expect((await checks('Bearer catalogue-id-token', [WEEKLY.id])).json()).toEqual({ queries: { checked: 2, broken: 0, works: 2 }, lenses: { checked: 2, broken: 0, works: 2 } });
  });

  it('offers a new query the Lenses on its Resources, exactly these first, by the words of its question (FR-SR-47, FR-SR-48, DEC-SR-42)', async () => {
    const offered = async (who: string, question: string, resources = [WEEKLY.id]) =>
      (await call(who, 'GET', `/lenses/suggestions?resources=${resources.join(',')}&question=${encodeURIComponent(question)}`)).json();
    const found = await offered(an, 'Which sources bring the most leads?');
    // Mia's Lens reads Weekly lead volume alone; An's reads it and Lead sources. The waiting one is not offered.
    expect(found.exact.map((lens: { name: string }) => lens.name)).toEqual(['All weeks per source']);
    expect(found.more.map((lens: { name: string }) => lens.name)).toEqual(['Leads per source, week by week']);
    expect(found.exact[0]).toMatchObject({ shared: 1, marked: { name: [{ text: 'All weeks per ', shared: false }, { text: 'source', shared: true }] }, sharedTags: [] });
    // Its name, its question and its tags share "sources", "bring" and "leads", by their stem; "the" does not count.
    expect(found.more[0]).toMatchObject({ shared: 3, sharedTags: ['leads', 'source'] });
    // Claude gets what each field of a Lens holds with it (DEC-UX-230).
    expect(found.more[0].fields).toEqual([
      { name: 'week_start', type: 'DATE', description: 'The Monday of the week.' },
      { name: 'lead_source', type: 'STRING', description: '' },
      { name: 'leads', type: 'INT64', description: 'How many leads came in.' },
    ]);
    expect(found.more[0].marked.question).toEqual([
      { text: 'Which ', shared: false },
      { text: 'sources', shared: true },
      { text: ' ', shared: false },
      { text: 'bring', shared: true },
      { text: ' our ', shared: false },
      { text: 'leads', shared: true },
      { text: '?', shared: false },
    ]);
    // Accents do not count, and a question without words shares none.
    expect((await offered(an, 'sóurces')).exact[0]).toMatchObject({ shared: 1 });
    expect((await offered(an, '')).exact[0]).toMatchObject({ shared: 0, marked: { name: [{ text: 'All weeks per source', shared: false }] } });
    // On both Resources, An's Lens is on exactly these.
    expect((await offered(an, '', [WEEKLY.id, SOURCES.id])).exact.map((lens: { name: string }) => lens.name)).toEqual(['Leads per source, week by week']);
    // Karel does not see An's private Collection.
    expect((await offered(karel, 'leads')).more).toEqual([]);
    // A Lens that does not run now is not offered (DEC-SR-43).
    const store = createLenses(database.db);
    await store.breaks(largeLens, { kind: 'column', name: 'lead_source' });
    expect((await offered(an, 'leads')).exact).toEqual([]);
    await store.works(largeLens);
    expect((await call(an, 'GET', '/lenses/suggestions?resources=nope')).statusCode).toBe(400);
  });

  it('finds the Lenses the User sees by the words of a question, for the start screen of Collections (DEC-UX-127)', async () => {
    const searched = async (who: string, question: string) => (await call(who, 'GET', `/lenses/search?question=${encodeURIComponent(question)}`)).json().lenses;
    const forAn = await searched(an, 'Which sources bring the leads?');
    expect(forAn.map((lens: { name: string }) => lens.name)).toEqual(['Leads per source, week by week', 'All weeks per source']);
    expect(forAn[0]).toMatchObject({ shared: 3, sharedTags: ['leads', 'source'] });
    // Mia sees her own waiting Lens, not An's private Collection.
    expect((await searched(mia, 'leads')).map((lens: { name: string }) => lens.name)).toEqual(['Every lead since 2019']);
    expect(await searched(an, 'the brokers of agencies')).toEqual([]);
    // While typing, the last word counts as the start of a word (DEC-UX-267).
    expect((await searched(an, 'sour')).map((lens: { name: string }) => lens.name).sort()).toEqual(['All weeks per source', 'Leads per source, week by week']);
  });

  it('tells when the User last ran each Lens, for the start screen of Collections (FR-CO-37)', async () => {
    const listed = (await call(an, 'GET', '/lenses')).json().lenses;
    expect(listed.find((lens: { id: string }) => lens.id === lensId).lastRunAt).toEqual(expect.any(String));
    expect(listed.find((lens: { id: string }) => lens.id === largeLens).lastRunAt).toBeNull();
  });

  it('answers 503 when catalogue does not, rather than guess what the User may see', async () => {
    const down = `Bearer ${await issuer.sign({ sub: '101', name: 'An Claes' })}`;
    visible.set(down, null);
    expect((await call(down, 'POST', `/queries/${id}/preflight`, { sql: weekly })).statusCode).toBe(503);
    expect((await call(down, 'POST', `/queries/${id}/runs`, { sql: weekly })).statusCode).toBe(503);
    // The list still shows, without the labels of Requests.
    expect((await call(down, 'GET', '/queries')).json().queries[0]).toMatchObject({ request: null });
  });

  it('lets who decides on Requests accept or refuse a Lens that waits, or one that stopped (FR-LE-09, DEC-UX-128)', async () => {
    expect((await call(karel, 'POST', `/lenses/${hugeLens}/decision`, { outcome: 'accepted' })).json()).toMatchObject({ error: 'forbidden', permission: 'requests.decide' });
    expect((await call(dataTeam, 'POST', `/lenses/${hugeLens}/decision`, { outcome: 'refused' })).json()).toMatchObject({ message: 'A refusal needs a reason.' });
    expect((await call(dataTeam, 'POST', `/lenses/${hugeLens}/decision`, { outcome: 'maybe' })).statusCode).toBe(400);
    expect((await call(dataTeam, 'POST', `/lenses/${largeLens}/decision`, { outcome: 'accepted' })).json()).toMatchObject({ error: 'not_waiting' });

    // Refused: catalogue records the decision, the Lens stays unpublished and is no longer frozen.
    const refused = await call(dataTeam, 'POST', `/lenses/${hugeLens}/decision`, { outcome: 'refused', text: 'Give From a default.' });
    expect(refused.statusCode).toBe(200);
    expect(refused.json().lens).toMatchObject({ state: 'refused', request: { state: 'refused', decision: { outcome: 'refused', text: 'Give From a default.', writerName: 'Dirk Vos' } } });
    expect(decisions.at(-1)).toMatchObject({ outcome: 'refused', text: 'Give From a default.', decider: { id: '103', name: 'Dirk Vos' } });
    expect(told.get(hugeLens)?.state).toBe('refused');
    expect((await call(dataTeam, 'POST', `/lenses/${hugeLens}/decision`, { outcome: 'accepted' })).json()).toMatchObject({ error: 'not_waiting' });
    expect((await call(karel, 'GET', `/lenses/${hugeLens}`)).statusCode).toBe(404);
    const seen = (await call(mia, 'GET', `/lenses/${hugeLens}`)).json().lens;
    expect(seen).toMatchObject({ state: 'refused', log: [{ logId: 'LEN-002', params: { actor: 'Dirk Vos', reason: 'Give From a default.' } }] });
    expect((await call(mia, 'POST', `/lenses/${hugeLens}/runs`, {})).json()).toMatchObject({ error: 'refused' });
    expect((await call(mia, 'PATCH', `/lenses/${hugeLens}`, { question: 'Which leads came in since 2019?' })).statusCode).toBe(200);
    // Updated from its query to read less, it is published.
    expect((await call(mia, 'PATCH', `/queries/${hugeQuery}`, { sql: `${weekly} -- reads 80000000` })).statusCode).toBe(200);
    expect((await call(mia, 'PUT', `/lenses/${hugeLens}/version`, { queryId: hugeQuery })).json().lens).toMatchObject({ state: 'published', range: 'free' });

    // Stopped past 1 GB, Data Hub asks the Data Team (MSG-LEN-03); accepted, it runs again at that size.
    fake.resize(1_500_000_000);
    expect((await call(an, 'POST', `/lenses/${lensId}/preflight`, {})).json()).toMatchObject({ error: 'stopped' });
    expect(requests[0]).toMatchObject({ type: 'MSG-LEN-03', subjectId: lensId, writerId: '', state: 'waiting' });
    const accepted = await call(dataTeam, 'POST', `/lenses/${lensId}/decision`, { outcome: 'accepted', text: 'Once a quarter.' });
    expect(accepted.json().lens).toMatchObject({ state: 'published', range: 'request', stoppedAt: null });
    expect(accepted.json().lens.log[0]).toMatchObject({ logId: 'LEN-001', params: { actor: 'Dirk Vos' } });
    expect(decisions.at(-1)).toMatchObject({ requestId: requests[0]!.id, outcome: 'accepted' });
    expect((await call(an, 'POST', `/lenses/${lensId}/preflight`, {})).json().preflight).toMatchObject({ range: 'request' });
    fake.resize(null);
  });

  it('lists the queries of a period, leaves out previews, Lenses and hidden ones until asked, and counts them per day (DEC-UX-137, DEC-UX-138, DEC-UX-139)', async () => {
    const ruth = `Bearer ${await issuer.sign({ sub: '105', name: 'Ruth Aerts' })}`;
    visible.set(ruth, [WEEKLY.id]);
    const made = async (name: string) => (await call(ruth, 'POST', '/queries', { name, resources: [WEEKLY.id], sql: weekly })).json().query.id as string;
    const kept = await made('Leads per week');
    const hidden = await made('Leads per day');
    // A preview and the query of a Lens, as query makes them.
    const [preview, lens] = await Promise.all(
      (['preview', 'lens'] as const).map(async (kind) =>
        (await database.db.insertInto('queries').values({ ownerId: '105', ownerName: 'Ruth Aerts', name: `A ${kind}`, question: '', resources: JSON.stringify([WEEKLY]), sql: '', kind }).returning('id').executeTakeFirstOrThrow()).id,
      ),
    );
    // Hidden for Ruth alone: the Data Team still sees it as it was.
    expect((await call(ruth, 'PUT', `/queries/${hidden}/hidden`)).json()).toEqual({ hidden: true });
    expect((await call(ruth, 'GET', `/queries/${hidden}`)).json().query.hidden).toBe(true);
    expect((await call(karel, 'PUT', `/queries/${hidden}/hidden`)).statusCode).toBe(404);

    const names = async (path: string) => (await call(ruth, 'GET', path)).json().queries.map((item: { name: string }) => item.name).toSorted();
    expect(await names('/queries?show=')).toEqual(['Leads per week']);
    expect(await names('/queries?show=previews,lenses')).toEqual(['A lens', 'A preview', 'Leads per week']);
    expect(await names('/queries?show=hidden')).toEqual(['Leads per day', 'Leads per week']);
    expect(await names('/queries')).toEqual(['A lens', 'A preview', 'Leads per day', 'Leads per week']);
    // A period, and words that search them all.
    const now = Date.now();
    expect(await names(`/queries?show=&from=${new Date(now - 3_600_000).toISOString()}&to=${new Date(now + 3_600_000).toISOString()}`)).toEqual(['Leads per week']);
    expect(await names(`/queries?show=&to=${new Date(now - 3_600_000).toISOString()}`)).toEqual([]);
    expect(await names('/queries?show=hidden&q=PER%20DAY')).toEqual(['Leads per day']);
    expect((await call(ruth, 'GET', '/queries?show=everything')).statusCode).toBe(400);
    expect((await call(ruth, 'GET', '/queries?from=yesterday')).statusCode).toBe(400);

    // The counts per day in the time zone of the User, by what the panel shows them as.
    const days = (await call(ruth, 'GET', '/queries/days?tz=Europe/Brussels')).json().days;
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Brussels' }).format(new Date());
    expect(days).toEqual([{ day: today, queries: 1, previews: 1, lenses: 1, hidden: 1 }]);
    expect((await call(ruth, 'GET', '/queries/days?tz=Mars/Olympus')).statusCode).toBe(400);
    expect((await call(ruth, 'GET', '/queries/days?all=true')).statusCode).toBe(403);

    // Shown again, it is a plain query once more.
    expect((await call(ruth, 'DELETE', `/queries/${hidden}/hidden`)).json()).toEqual({ hidden: false });
    expect(await names('/queries?show=')).toEqual(['Leads per day', 'Leads per week']);
    expect(kept && preview && lens).toBeTruthy();
  });

  it('asks BigQuery for a Resource by its full name in its own case, in its Source CTE, and turns its Key in the SQL, in any case, into it (DEC-SR-44, FR-SR-79)', async () => {
    const shouted = `select week_start from \`${WEEKLY.key.toUpperCase()}\` where week_start >= '2026-09-01'`;
    const made = (await call(an, 'POST', '/queries', { name: 'Leads per week, shouted', resources: [WEEKLY.id], sql: weekly })).json().query.id as string;
    // A query reads its Resources through their Source CTEs only: its Key is refused, with the SQL that reads the Source CTE.
    const refused = (await call(an, 'POST', `/queries/${made}/preflight`, { sql: shouted })).json().preflight;
    expect(refused).toMatchObject({ runnable: false, problems: [{ kind: 'key', name: WEEKLY.key.toUpperCase(), source: 'weekly_lead_volume', fix: `select week_start from weekly_lead_volume where week_start >= '2026-09-01'` }] });
    expect((await call(an, 'POST', `/queries/${made}/runs`, { sql: shouted })).statusCode).toBe(409);
    const ran = await call(an, 'POST', `/queries/${made}/runs`, { sql: weekly });
    expect(ran.statusCode).toBe(201);
    expect(fake.runs.at(-1)?.sql).toContain(`  from \`${WEEKLY.fullName}\`\n)\n-- Your SQL\n${weekly}`);
    // A Lens keeps the SQL of its author and its Source CTEs; its daily check asks catalogue for the full names.
    const lens = await call(an, 'POST', '/lenses', { queryId: made, collectionId: AN_WORK, name: 'Leads per week, shouted' });
    expect(lens.statusCode).toBe(201);
    const kept = await database.db.selectFrom('lenses').select(['sql', 'sources']).where('id', '=', lens.json().lens.id).executeTakeFirstOrThrow();
    expect(kept).toEqual({ sql: weekly, sources: [{ name: 'weekly_lead_volume', resource: WEEKLY.id, rows: [], fields: [{ field: 'week_start', form: 'view' }] }] });
  });

  it('marks a query made through Claude, which it keeps, and each run by how it ran (DEC-CL-11, FR-CL-22)', async () => {
    // An, as Claude signs her in: catalogue sees the same User behind it.
    const claude = `Bearer ${await issuer.sign({ sub: '101', name: 'An Claes', client: 'claude' })}`;
    writers.set(claude, '101');
    visible.set(claude, [WEEKLY.id, SOURCES.id]);
    const made = (await call(claude, 'POST', '/queries', { name: 'Leads per week, through Claude', resources: [WEEKLY.id], sql: weekly })).json().query;
    expect(made.through).toBe('claude');
    const ran = (await call(claude, 'POST', `/queries/${made.id}/runs`, { sql: weekly })).json().run;
    expect(ran.through).toBe('claude');
    // Its User goes on in Query: the query keeps the mark, the run says it ran in the web app.
    const again = (await call(an, 'POST', `/queries/${made.id}/runs`, { sql: weekly })).json().run;
    expect(again.through).toBeNull();
    expect((await call(an, 'GET', `/queries/${made.id}`)).json().query).toMatchObject({ through: 'claude', lastRun: { through: null } });
    const listed = (await call(an, 'GET', '/queries')).json().queries;
    expect(listed.find((item: { id: string }) => item.id === made.id)).toMatchObject({ through: 'claude' });
    expect(listed.find((item: { id: string }) => item.id !== made.id)).toMatchObject({ through: null });
    const history = (await call(an, 'GET', `/queries/${made.id}/runs`)).json().runs;
    expect(history.map((run: { through: string | null }) => run.through)).toEqual([null, 'claude']);
    // The History of the Resource it reads says so too.
    const onWeekly = (await call(dataTeam, 'GET', `/resources/${WEEKLY.id}/queries`)).json().queries;
    expect(onWeekly.find((item: { id: string }) => item.id === made.id)).toMatchObject({ through: 'claude' });
  });

  it('lets who manages it delete a Lens, keeping its record and telling who used it lately (FR-LE-18, DEC-LE-21)', async () => {
    const made = (await call(mia, 'POST', '/queries', { name: 'Weekly leads to delete', resources: [WEEKLY.id], sql: weekly })).json().query.id as string;
    const lens = (await call(mia, 'POST', '/lenses', { queryId: made, collectionId: CREDIT, name: 'Weekly leads to delete' })).json().lens.id as string;
    // Karel and the Data Team ran it; Mia, who deletes it, ran it too, and is never told.
    for (const who of [karel, dataTeam, mia]) expect((await call(who, 'POST', `/lenses/${lens}/runs`, {})).statusCode).toBe(201);
    expect((await call(mia, 'GET', `/lenses/${lens}`)).json().lens.usedBy).toBe(3);
    expect((await call(karel, 'GET', `/lenses/${lens}`)).json().lens.usedBy).toBeUndefined();

    expect((await call(karel, 'DELETE', `/lenses/${lens}`, {})).statusCode).toBe(403);
    expect((await call(mia, 'DELETE', `/lenses/${lens}`, { reason: 'x'.repeat(501) })).statusCode).toBe(400);
    // When catalogue does not answer, nothing is deleted.
    catalogueDown = true;
    expect((await call(mia, 'DELETE', `/lenses/${lens}`, { reason: 'Replaced.' })).statusCode).toBe(503);
    catalogueDown = false;
    expect((await call(karel, 'GET', `/lenses/${lens}`)).statusCode).toBe(200);

    const deleted = await call(mia, 'DELETE', `/lenses/${lens}`, { reason: ' Replaced by the weekly report. ' });
    expect(deleted.statusCode).toBe(200);
    expect(deleted.json()).toEqual({ lens: { id: lens, name: 'Weekly leads to delete', collectionId: CREDIT }, told: 2 });
    expect(deletedTold.at(-1)).toEqual({ lensId: lens, name: 'Weekly leads to delete', actor: { id: '104', name: 'Mia Peeters' }, reason: 'Replaced by the weekly report.', users: expect.arrayContaining(['102', '103']) });
    expect(deletedTold.at(-1)?.users).toHaveLength(2);
    // Its Excel keys stop at once (DEC-CH-07).
    expect(keysStopped).toContain(lens);

    // Its address says so to whoever saw it; it is listed nowhere, runs for nobody, and changes no more.
    expect((await call(karel, 'GET', `/lenses/${lens}`)).json()).toMatchObject({
      error: 'deleted',
      lens: { id: lens, name: 'Weekly leads to delete', collectionId: CREDIT, deleted: { byName: 'Mia Peeters', reason: 'Replaced by the weekly report.' } },
    });
    expect((await call(karel, 'GET', `/lenses/${lens}`)).statusCode).toBe(410);
    expect((await call(an, 'GET', '/lenses')).json().lenses.map((one: { id: string }) => one.id)).not.toContain(lens);
    expect((await call(karel, 'POST', `/lenses/${lens}/preflight`, {})).statusCode).toBe(404);
    expect((await call(karel, 'POST', `/lenses/${lens}/runs`, {})).statusCode).toBe(404);
    expect((await call(mia, 'PATCH', `/lenses/${lens}`, { name: 'Back' })).statusCode).toBe(404);
    expect((await call(mia, 'DELETE', `/lenses/${lens}`, {})).statusCode).toBe(404);
    // Its record is kept: its runs, and its Log says who deleted it and why.
    const log = await database.db.selectFrom('lensLog').select(['logId', 'params']).where('lensId', '=', lens).execute();
    expect(log).toContainEqual({ logId: 'LEN-003', params: { actor: 'Mia Peeters', reason: 'Replaced by the weekly report.' } });
    expect((await database.db.selectFrom('queries').select('id').where('lensOf', '=', lens).execute()).length).toBe(3);
    // Its query is a query again, and may become a new Lens.
    expect((await call(mia, 'POST', '/lenses', { queryId: made, collectionId: CREDIT, name: 'Weekly leads, again' })).statusCode).toBe(201);
  });

  /**
   * A token of a User in a starting Permission group, changed so (TR-PL-06); catalogue answers it as the User
   * of that Google ID, with these Resources to see.
   */
  async function userOf(sub: string, name: string, group: StartingGroup, change: (permissions: Permissions) => void = () => {}, groups: string[] = [], resources = [WEEKLY.id]) {
    const permissions = startingPermissions(group);
    change(permissions);
    const token = `Bearer ${await issuer.sign({ sub, name, groups, permissions })}`;
    writers.set(token, sub);
    visible.set(token, resources);
    if (permissions['requests.decide'].on) deciders.add(token);
    return token;
  }

  it('lets a Lens user find and run Lenses, and make no query, Preview or Lens (DEC-PL-07, FR-PL-14)', async () => {
    const lena = await userOf('107', 'Lena Maes', 'lensUser', undefined, [CREDIT_UNIT], [WEEKLY.id, SOURCES.id]);
    const refused = async (method: 'POST' | 'PATCH', path: string, payload: unknown, permission: string) => {
      const answer = await call(lena, method, path, payload);
      expect(answer.statusCode).toBe(403);
      expect(answer.json()).toMatchObject({ error: 'forbidden', permission });
    };
    await refused('POST', '/queries', { name: 'Mine', resources: [WEEKLY.id] }, 'queries.make');
    await refused('POST', `/resources/${WEEKLY.id}/preview/choices`, { window: 4 }, 'resources.preview');
    await refused('POST', `/resources/${WEEKLY.id}/preview/preflight`, { window: 4 }, 'resources.preview');
    await refused('POST', `/resources/${WEEKLY.id}/preview/runs`, { window: 4 }, 'resources.preview');
    await refused('POST', `/resources/${WEEKLY.id}/preview/requests`, { window: 4 }, 'resources.preview');
    await refused('POST', '/lenses', { queryId: id, collectionId: CREDIT, name: 'Mine' }, 'lenses.make');
    // A query of another stays theirs; even in the Owner Unit of its Resource, a Lens user does not see it.
    expect((await call(lena, 'GET', `/queries/${id}`)).statusCode).toBe(404);
    expect((await call(lena, 'GET', `/resources/${WEEKLY.id}/queries`)).json()).toMatchObject({ permission: 'queries.seeOthers' });
    // Of its Owner Unit, still no Lens to change, and none to open in Query.
    await refused('PATCH', `/lenses/${largeLens}`, { name: 'Mine now' }, 'lenses.manage');
    await refused('POST', `/lenses/${largeLens}/query`, undefined, 'queries.make');

    // Who sees a Lens runs it: that needs no Permission.
    expect((await call(lena, 'GET', '/lenses')).json().lenses.map((lens: { id: string }) => lens.id)).toContain(largeLens);
    const lens = (await call(lena, 'GET', `/lenses/${largeLens}`)).json().lens;
    expect(lens).toMatchObject({ id: largeLens, canManage: false });
    const ran = await call(lena, 'POST', `/lenses/${largeLens}/runs`, { approve: true });
    expect(ran.statusCode).toBe(201);
    // Its own runs of a Lens are in its list, as the Lens; their SQL it does not read.
    const item = (await call(lena, 'GET', '/queries')).json().queries.find((query: { lensOf: string }) => query.lensOf === largeLens);
    expect(item).toMatchObject({ kind: 'lens', runs: 1 });
    expect((await call(lena, 'GET', `/queries/${item.id}`)).statusCode).toBe(404);
  });

  it('measures a query and a Preview by the ranges of their User, and keeps those of Data Hub for a Lens (DEC-SR-29, runs.ranges)', async () => {
    // Free up to 10 MB: 50 MB is for their approval.
    const lies = await userOf('108', 'Lies Wouters', 'businessAnalyst', (permissions) => {
      permissions['runs.ranges'].values = { freeMb: 10, approveGb: 1, above: 'request' };
    });
    const made = (await call(lies, 'POST', '/queries', { name: 'Leads per week, 50 MB', resources: [WEEKLY.id] })).json().query.id as string;
    const medium = `${weekly} -- reads 50000000`;
    const checked = (await call(lies, 'POST', `/queries/${made}/preflight`, { sql: medium })).json().preflight;
    expect(checked).toMatchObject({ runnable: true, range: 'approve', thresholds: { approve: 10_000_000, request: 1_000_000_000, above: 'request' } });
    expect((await call(lies, 'POST', `/queries/${made}/runs`, { sql: medium })).json()).toMatchObject({ error: 'approval_needed' });
    expect((await call(lies, 'POST', `/queries/${made}/runs`, { sql: medium, approve: true })).json().run).toMatchObject({ approved: true });
    // The same for An is free, within the ranges of Business analyst.
    expect((await call(an, 'POST', `/queries/${id}/preflight`, { sql: medium })).json().preflight).toMatchObject({ range: 'free', thresholds: { approve: 100_000_000 } });
    // A Preview too: what its choices read is free only within 10 MB, so it offers none.
    expect((await call(lies, 'POST', `/resources/${WEEKLY.id}/preview/preflight`, { window: 4 })).json().preflight.thresholds).toMatchObject({ approve: 10_000_000 });
    const before = fake.runs.length;
    expect((await call(lies, 'POST', `/resources/${WEEKLY.id}/preview/choices`, { window: 4 })).json().choices[0]).toMatchObject({ values: null });
    expect(fake.runs).toHaveLength(before);
    // A Lens is measured by the ranges of Data Hub, whoever runs it.
    expect((await call(lies, 'POST', `/lenses/${largeLens}/preflight`, {})).json().preflight).toMatchObject({ range: 'approve', thresholds: { approve: 100_000_000, request: 1_000_000_000 } });
  });

  it('runs nothing above the ranges of a User whose Permission group sends nothing to the Data Team (runs.ranges, above: refuse)', async () => {
    const jef = await userOf('109', 'Jef Peeters', 'businessAnalyst', (permissions) => {
      permissions['runs.ranges'].values = { freeMb: 100, approveGb: 1, above: 'refuse' };
    });
    const made = (await call(jef, 'POST', '/queries', { name: 'Every lead, ever', resources: [WEEKLY.id] })).json().query.id as string;
    const huge = `${weekly} -- reads 4800000000`;
    // The Pre-flight says it cannot run, and why.
    const checked = (await call(jef, 'POST', `/queries/${made}/preflight`, { sql: huge })).json().preflight;
    expect(checked).toMatchObject({ runnable: false, range: 'request', thresholds: { above: 'refuse' }, problems: [{ kind: 'tooLarge', bytes: 4_800_000_000, limit: 1_000_000_000 }] });
    expect((await call(jef, 'POST', `/queries/${made}/runs`, { sql: huge, approve: true })).json()).toMatchObject({ error: 'not_runnable', preflight: { problems: [{ kind: 'tooLarge' }] } });
    // No Request can be sent, for a query or a Preview.
    const sent = await call(jef, 'POST', `/queries/${made}/requests`, { sql: huge, text: 'Please' });
    expect(sent.statusCode).toBe(403);
    expect(sent.json()).toMatchObject({ error: 'forbidden', permission: 'runs.ranges' });
    expect((await call(jef, 'POST', `/resources/${WEEKLY.id}/preview/requests`, { window: 4 })).json()).toMatchObject({ permission: 'runs.ranges' });
    expect(requests.some((request) => request.subjectId === made)).toBe(false);
    // Within its ranges it runs as for anyone, and the SQL that was too large is kept, as SQL that runs.
    expect((await call(jef, 'POST', `/queries/${made}/runs`, { sql: weekly })).statusCode).toBe(201);
    expect((await call(jef, 'POST', `/queries/${made}/preflight`, { sql: huge })).json().broken).toBeNull();
    expect((await database.db.selectFrom('queries').select('checkSql').where('id', '=', made).executeTakeFirstOrThrow()).checkSql).toMatch(new RegExp(`^-- Written by Data Hub[^]*\\n-- Your SQL\\n${huge.replace(/[()*]/g, '\\$&')}$`));
  });

  it('shows the queries of others by the reach of queries.seeOthers: on the Resources of their Owner Units, or every query', async () => {
    // Mia's group without it: not even the queries on her own Resources.
    const miaAlone = await userOf('104', 'Mia Peeters', 'businessAnalyst', (permissions) => (permissions['queries.seeOthers'].on = false), [CREDIT_UNIT]);
    expect((await call(miaAlone, 'GET', `/queries/${id}`)).statusCode).toBe(404);
    expect((await call(miaAlone, 'GET', `/resources/${WEEKLY.id}/queries`)).json()).toMatchObject({ error: 'forbidden', permission: 'queries.seeOthers' });
    expect((await call(miaAlone, 'POST', '/queries', { name: 'From An', resources: [WEEKLY.id], startedFrom: id })).statusCode).toBe(400);
    // With their Owner Units: on what Mia owns, she reads it and starts from it; Karel owns nothing.
    expect((await call(mia, 'GET', `/queries/${id}`)).statusCode).toBe(200);
    expect((await call(mia, 'POST', '/queries', { name: 'From An', resources: [WEEKLY.id], startedFrom: id })).statusCode).toBe(201);
    expect((await call(karel, 'GET', `/queries/${id}`)).statusCode).toBe(404);
    expect((await call(mia, 'GET', '/queries?all=true')).statusCode).toBe(403);
    // Every query: Karel's group reaching every query reads any, lists everyone's and the History of every Resource.
    const karelAll = await userOf('102', 'Karel Leys', 'businessAnalyst', (permissions) => (permissions['queries.seeOthers'].values.reach = 'every'));
    expect((await call(karelAll, 'GET', `/queries/${id}`)).json().query).toMatchObject({ mine: false });
    expect((await call(karelAll, 'GET', '/queries?all=true')).json().queries.map((query: { ownerName: string }) => query.ownerName)).toContain('An Claes');
    expect((await call(karelAll, 'GET', '/queries/days?all=true')).statusCode).toBe(200);
    expect((await call(karelAll, 'GET', `/resources/${WEEKLY.id}/queries`)).statusCode).toBe(200);
    // Reading is not writing: only who made a query writes and runs it.
    expect((await call(karelAll, 'PATCH', `/queries/${id}`, { name: 'Taken' })).statusCode).toBe(403);
  });

  it('lets change a Lens by the reach of lenses.manage: in the Collections of their Owner Units, or every Lens', async () => {
    // Mia's group without it: not the Lens in her own Collection.
    const miaAlone = await userOf('104', 'Mia Peeters', 'businessAnalyst', (permissions) => (permissions['lenses.manage'].on = false), [CREDIT_UNIT]);
    expect((await call(miaAlone, 'GET', `/lenses/${largeLens}`)).json().lens).toMatchObject({ canManage: false });
    expect((await call(miaAlone, 'PATCH', `/lenses/${largeLens}`, { question: 'Which?' })).json()).toMatchObject({ error: 'forbidden', permission: 'lenses.manage' });
    expect((await call(miaAlone, 'DELETE', `/lenses/${largeLens}`, {})).json()).toMatchObject({ permission: 'lenses.manage' });
    // With their Owner Units: Mia in Credit leads, not Karel.
    expect((await call(mia, 'GET', `/lenses/${largeLens}`)).json().lens).toMatchObject({ canManage: true });
    expect((await call(karel, 'GET', `/lenses/${largeLens}`)).json().lens).toMatchObject({ canManage: false });
    // Every Lens: Karel changes Mia's, and makes his own query a Lens in a Collection of another Owner Unit.
    const karelAll = await userOf('102', 'Karel Leys', 'businessAnalyst', (permissions) => (permissions['lenses.manage'].values.reach = 'every'));
    expect((await call(karelAll, 'GET', `/lenses/${largeLens}`)).json().lens).toMatchObject({ canManage: true });
    expect((await call(karelAll, 'PATCH', `/lenses/${largeLens}`, { question: 'Which sources bring leads, week by week?' })).statusCode).toBe(200);
    const made = (await call(karelAll, 'POST', '/queries', { name: 'Karel’s weekly leads', resources: [WEEKLY.id], sql: weekly })).json().query.id as string;
    expect((await call(karel, 'POST', '/lenses', { queryId: made, collectionId: CREDIT, name: 'Karel’s weekly leads' })).json()).toMatchObject({ error: 'invalid_request' });
    expect((await call(karelAll, 'POST', '/lenses', { queryId: made, collectionId: CREDIT, name: 'Karel’s weekly leads' })).statusCode).toBe(201);
  });

  it('lets who decides on Requests see a Lens that waits and decide on it; anyone else neither (requests.decide)', async () => {
    const made = (await call(mia, 'POST', '/queries', { name: 'All leads since 2015', resources: [WEEKLY.id], sql: `${weekly} -- reads 7300000000` })).json().query.id as string;
    const waiting = (await call(mia, 'POST', '/lenses', { queryId: made, collectionId: CREDIT, name: 'All leads since 2015' })).json().lens;
    expect(waiting).toMatchObject({ state: 'waiting' });
    // Karel, a Business analyst, neither sees it nor decides on it.
    expect((await call(karel, 'GET', `/lenses/${waiting.id}`)).statusCode).toBe(404);
    expect((await call(karel, 'POST', `/lenses/${waiting.id}/decision`, { outcome: 'accepted' })).json()).toMatchObject({ error: 'forbidden', permission: 'requests.decide' });
    // His group with requests.decide: he sees it, and accepts it.
    const karelDecides = await userOf('102', 'Karel Leys', 'businessAnalyst', (permissions) => (permissions['requests.decide'].on = true));
    expect((await call(karelDecides, 'GET', `/lenses/${waiting.id}`)).json().lens).toMatchObject({ state: 'waiting', request: { state: 'waiting' } });
    const accepted = await call(karelDecides, 'POST', `/lenses/${waiting.id}/decision`, { outcome: 'accepted', text: 'For the yearly review.' });
    expect(accepted.statusCode).toBe(200);
    expect(accepted.json().lens).toMatchObject({ state: 'published', log: [{ logId: 'LEN-001', params: { actor: 'Karel Leys' } }] });
    expect(decisions.at(-1)).toMatchObject({ outcome: 'accepted', decider: { id: '102', name: 'Karel Leys' } });
    // Its author without lenses.make sends no Request on a Lens again.
    const miaNoLenses = await userOf('104', 'Mia Peeters', 'businessAnalyst', (permissions) => (permissions['lenses.make'].on = false), [CREDIT_UNIT]);
    expect((await call(miaNoLenses, 'POST', `/lenses/${waiting.id}/requests`, {})).json()).toMatchObject({ error: 'forbidden', permission: 'lenses.make' });
  });

  describe('the EDA-Probes, run as the User who explores (TR-ED-04, FR-ED-06)', () => {
    const grain = `select count(*) as rows, approx_quantiles(leads, 4) as quantiles from \`${WEEKLY.key}\``;
    const probe = (sql: string, approve?: boolean) => ({ probe: 'grainHolds', sql, ...(approve === undefined ? {} : { approve }) });
    /** A Data Admin, free up to 10 MB and approving up to 1 GB, who sees Weekly lead volume only. */
    const explorer = () =>
      userOf('110', 'Els Janssens', 'admin', (permissions) => {
        permissions['runs.ranges'].values = { freeMb: 10, approveGb: 1, above: 'request' };
      });
    const runs = (authorization: string, id: string, payload: unknown) => call(authorization, 'POST', `/resources/${id}/eda/runs`, payload);

    it('are run only by who holds eda.use, on a Resource they see, with an EDA-Probe and its SQL (DEC-ED-25)', async () => {
      // A Business analyst does not explore, even a Resource they see.
      const refused = await runs(an, WEEKLY.id, probe(grain));
      expect(refused.statusCode).toBe(403);
      expect(refused.json()).toMatchObject({ error: 'forbidden', permission: 'eda.use' });
      const els = await explorer();
      expect((await runs(els, SOURCES.id, probe(`select count(*) from \`${SOURCES.key}\``))).statusCode).toBe(404);
      expect((await runs(els, 'weekly', probe(grain))).statusCode).toBe(404);
      for (const wrong of [{ probe: 'everything', sql: grain }, { probe: 'grainHolds' }, { probe: 'grainHolds', sql: ' ' }, { probe: 'grainHolds', sql: grain, approve: 'yes' }]) {
        expect((await runs(els, WEEKLY.id, wrong)).statusCode).toBe(400);
      }
      expect(fake.runs.some((run) => run.options.labels['datahub-purpose'] === 'eda')).toBe(false);
    });

    it('are run and read only by its Owner Unit and the Data Team, of who holds eda.use (DEC-SR-60, DEC-PL-10)', async () => {
      const exploring = (permissions: Permissions) => {
        permissions['eda.use'].on = true;
      };
      // Sam, a Business analyst given eda.use, sees Weekly lead volume but is neither in Credit leads nor in the Data Team.
      const sam = await userOf('120', 'Sam Peeters', 'businessAnalyst', exploring, [AN_UNIT], [WEEKLY.id, SOURCES.id]);
      const before = fake.runs.length;
      const refused = await runs(sam, WEEKLY.id, probe(`${grain} -- reads 5000000`));
      expect(refused.statusCode).toBe(403);
      // No Permission to renew the token for: no Permission makes them run it (EC-PL-01).
      expect(refused.json()).toEqual({ error: 'forbidden', message: 'Only its Owner Unit and the Data Team run the EDA-Probes of a Resource, and read its lists in them.' });
      const origin = { resource: WEEKLY.id, probe: 'grainHolds', field: null, finding: null, ranAt: '2026-12-02T09:30:00.000Z' };
      const opened = await call(sam, 'POST', `/resources/${WEEKLY.id}/eda/query`, { origin, name: 'Grain holds', question: '', sql: grain });
      expect(opened.statusCode).toBe(403);
      expect(fake.runs).toHaveLength(before);

      // In the Owner Unit, the same Sam runs it; out of it again, they no longer read its rows.
      const inUnit = await userOf('120', 'Sam Peeters', 'businessAnalyst', exploring, [CREDIT_UNIT], [WEEKLY.id, SOURCES.id, DRAFT.id]);
      const ran = await runs(inUnit, WEEKLY.id, probe(`${grain} -- reads 5000000`));
      expect(ran.statusCode).toBe(201);
      expect((await call(inUnit, 'GET', `/runs/${ran.json().runId}/rows`)).statusCode).toBe(200);
      expect((await call(sam, 'GET', `/runs/${ran.json().runId}/rows`)).statusCode).toBe(403);
      // A list of Relationships hold too: Lead sources, of Credit leads, they read; Draft leads, of another Owner Unit, not.
      const matched = (list: QueryResource) => ({ probe: 'relationshipsHold', sql: `select count(*) as rows from \`${WEEKLY.key}\` full join \`${list.key}\` using (lead_source) -- reads 5000000`, resources: [list.id] });
      expect((await runs(inUnit, WEEKLY.id, matched(SOURCES))).statusCode).toBe(201);
      expect((await runs(inUnit, WEEKLY.id, matched(DRAFT))).statusCode).toBe(403);
    });

    it('read only the table of their Resource: another Resource or a table outside Data Hub is refused, also for a power user', async () => {
      const els = await explorer();
      const before = fake.runs.length;
      const joined = await runs(els, WEEKLY.id, probe(`select count(*) as rows from \`${WEEKLY.key}\` join \`${SOURCES.key}\` using (lead_source)`));
      expect(joined.statusCode).toBe(200);
      expect(joined.json()).toEqual({ state: 'refused', bytes: null, reason: expect.stringContaining(SOURCES.key) });
      // A Data Admin may query tables outside Data Hub, but an EDA-Probe reads none, and registry is not asked.
      const asked = knownAsked.length;
      const outside = (await runs(els, WEEKLY.id, probe(`select count(*) as rows from \`${STG.key}\``))).json();
      expect(outside).toMatchObject({ state: 'refused', bytes: null });
      expect(knownAsked).toHaveLength(asked);
      expect(fake.runs).toHaveLength(before);
    });

    it('run within the ranges of the User: freely, once approved, and above them not at all (runs.ranges)', async () => {
      const els = await explorer();
      const ran = await runs(els, WEEKLY.id, probe(`${grain} -- reads 5000000`));
      expect(ran.statusCode).toBe(201);
      expect(ran.json()).toMatchObject({ state: 'ran', bytes: 4_000_000, runId: expect.stringMatching(/^q-\d{8}-[0-9a-f]{6}$/) });
      // As a job billed at most the second range of the User, labelled with the User, the run and the EDA-Probe.
      expect(fake.runs.at(-1)?.options).toMatchObject({
        maximumBytesBilled: 1_000_000_000,
        labels: { 'datahub-user': '110', 'datahub-query': ran.json().runId, 'datahub-purpose': 'eda', 'datahub-eda-probe': 'grainholds' },
      });

      const medium = probe(`${grain} -- reads 50000000`);
      expect((await runs(els, WEEKLY.id, medium)).json()).toEqual({ state: 'approve', bytes: 50_000_000 });
      const approved = await runs(els, WEEKLY.id, { ...medium, approve: true });
      expect(approved.statusCode).toBe(201);
      expect((await database.db.selectFrom('runs').select('approved').where('queryRef', '=', approved.json().runId).executeTakeFirstOrThrow()).approved).toBe(true);

      // Above them it does not run, approved or not: a Request for an EDA-Probe comes later (OP-ED-05).
      const before = fake.runs.length;
      for (const approve of [false, true]) {
        const huge = await runs(els, WEEKLY.id, probe(`${grain} -- reads 4800000000`, approve));
        expect(huge.statusCode).toBe(200);
        expect(huge.json()).toEqual({ state: 'refused', bytes: 4_800_000_000, reason: expect.stringContaining('4.8 GB') });
      }
      expect(fake.runs).toHaveLength(before);
    });

    it('answer their rows with lists and records as JSON values, and keep each run in the Query Log, apart from the panel (DEC-ED-26)', async () => {
      const els = await explorer();
      const small = `${grain} -- reads 5000000`;
      const ran = (await runs(els, WEEKLY.id, probe(small))).json();
      expect(ran.rows).toEqual([{ rows: '1560', quantiles: ['0', '3', '7', '12', '88'], top: [{ value: 'app', rows: '4' }], empty: null }]);

      // One query of the kind eda per User and Resource holds the runs, each with its own Query ID.
      const kept = await database.db.selectFrom('queries').selectAll().where('kind', '=', 'eda').where('ownerId', '=', '110').execute();
      expect(kept).toMatchObject([{ name: 'EDA · Weekly lead volume', edaOf: WEEKLY.id, ownerName: 'Els Janssens' }]);
      const logged = await database.db.selectFrom('runs').select(['queryRef', 'state', 'userId', 'sql']).where('queryId', '=', kept[0]!.id).orderBy('number').execute();
      expect(logged.length).toBe(3);
      expect(logged.at(-1)).toEqual({ queryRef: ran.runId, state: 'done', userId: '110', sql: small });

      // Not in the panel of Query, nor counted per day, nor among the queries on the Resource; it runs only from its EDA.
      expect((await call(els, 'GET', '/queries')).json().queries).toEqual([]);
      expect((await call(els, 'GET', '/queries?all=true')).json().queries.map((query: { kind: string }) => query.kind)).not.toContain('eda');
      expect((await call(els, 'GET', '/queries/days?tz=UTC')).json().days).toEqual([]);
      expect((await call(els, 'GET', `/resources/${WEEKLY.id}/queries`)).json().queries.map((query: { id: string }) => query.id)).not.toContain(kept[0]!.id);
      expect((await call(els, 'POST', `/queries/${kept[0]!.id}/runs`, { sql: small })).statusCode).toBe(403);
      // Its User reads its rows again from the same job, as for every run.
      expect((await call(els, 'GET', `/runs/${ran.runId}/rows`)).statusCode).toBe(200);
    });

    it('run a dig into a selection as one of them: checked alike, labelled as a dig, in the same query of the kind eda (TR-ED-12)', async () => {
      const els = await explorer();
      const dig = (sql: string, approve?: boolean) => ({ probe: 'digInto', sql, ...(approve === undefined ? {} : { approve }) });
      const ran = await runs(els, WEEKLY.id, dig(`${grain} -- reads 5000000`));
      expect(ran.statusCode).toBe(201);
      expect(ran.json()).toMatchObject({ state: 'ran', bytes: 4_000_000, runId: expect.stringMatching(/^q-\d{8}-[0-9a-f]{6}$/) });
      expect(fake.runs.at(-1)?.options).toMatchObject({
        maximumBytesBilled: 1_000_000_000,
        labels: { 'datahub-user': '110', 'datahub-query': ran.json().runId, 'datahub-purpose': 'eda', 'datahub-eda-probe': 'diginto' },
      });
      // Kept with the runs of the EDA-Probes of this User and Resource, in the one query of the kind eda.
      const kept = await database.db.selectFrom('queries').select('id').where('kind', '=', 'eda').where('ownerId', '=', '110').execute();
      expect(kept).toHaveLength(1);
      const logged = await database.db.selectFrom('runs').select('queryId').where('queryRef', '=', ran.json().runId).executeTakeFirstOrThrow();
      expect(logged.queryId).toBe(kept[0]!.id);

      // The same Pre-flight: approved within the ranges, refused above them or on another table.
      expect((await runs(els, WEEKLY.id, dig(`${grain} -- reads 50000000`))).json()).toEqual({ state: 'approve', bytes: 50_000_000 });
      expect((await runs(els, WEEKLY.id, dig(`${grain} -- reads 50000000`, true))).statusCode).toBe(201);
      expect((await runs(els, WEEKLY.id, dig(`${grain} -- reads 4800000000`, true))).json()).toMatchObject({ state: 'refused', bytes: 4_800_000_000 });
      expect((await runs(els, WEEKLY.id, dig(`select count(*) as rows from \`${SOURCES.key}\``))).json()).toMatchObject({ state: 'refused', bytes: null });
      // Only who explores, and only these kinds.
      expect((await runs(an, WEEKLY.id, dig(grain))).statusCode).toBe(403);
      expect((await runs(els, WEEKLY.id, { probe: 'dig', sql: grain })).statusCode).toBe(400);
    });

    it('read the lists of Relationships hold beside their Resource, each one the User sees, in one Pre-flight (TR-ED-16)', async () => {
      const relationships = (sql: string, resources: string[]) => ({ probe: 'relationshipsHold', sql, resources });
      const joined = `select count(*) as rows from \`${WEEKLY.key}\` full join \`${SOURCES.key}\` using (lead_source)`;
      const matched = `${joined} -- reads 5000000`;
      // Els sees Weekly lead volume, not Lead sources: the list is not found, as the Resource would not be.
      const els = await explorer();
      const before = fake.runs.length;
      const hidden = await runs(els, WEEKLY.id, relationships(matched, [SOURCES.id]));
      expect(hidden.statusCode).toBe(404);
      expect(hidden.json()).toEqual({ error: 'not_found', message: 'There is no such Resource, or you may not see it.' });
      expect(fake.runs).toHaveLength(before);
      // Only Relationships hold names other Resources, and only by their IDs.
      expect((await runs(els, WEEKLY.id, { ...relationships(matched, [SOURCES.id]), probe: 'grainHolds' })).json()).toEqual({ error: 'invalid_request', message: 'Only Relationships hold reads other Resources.' });
      expect((await runs(els, WEEKLY.id, relationships(matched, ['lead_sources']))).statusCode).toBe(400);

      // Wout sees both: it runs, reading the two together.
      const wout = await userOf('113', 'Wout Claes', 'admin', (permissions) => {
        permissions['runs.ranges'].values = { freeMb: 10, approveGb: 1, above: 'request' };
      }, [], [WEEKLY.id, SOURCES.id]);
      const ran = await runs(wout, WEEKLY.id, relationships(matched, [SOURCES.id.toUpperCase()]));
      expect(ran.statusCode).toBe(201);
      expect(ran.json()).toMatchObject({ state: 'ran', runId: expect.stringMatching(/^q-\d{8}-[0-9a-f]{6}$/) });
      expect(fake.runs.at(-1)?.options.labels).toMatchObject({ 'datahub-user': '113', 'datahub-purpose': 'eda', 'datahub-eda-probe': 'relationshipshold' });
      // Without naming it, the list is a table outside the Resource; a table that is no list is refused all the same.
      expect((await runs(wout, WEEKLY.id, relationships(matched, []))).json()).toMatchObject({ state: 'refused', reason: expect.stringContaining('not the table of this Resource') });
      const third = await runs(wout, WEEKLY.id, relationships(`${joined} join \`${STG.key}\` using (lead_id) -- reads 5000000`, [SOURCES.id]));
      expect(third.json()).toMatchObject({ state: 'refused', reason: expect.stringContaining('nor of a list it is matched against') });
    });

    it('keep a run BigQuery refused in the Query Log as failed, and say why', async () => {
      const els = await explorer();
      fake.refuse('Query exceeded limit for bytes billed: 1000000000.');
      const refused = await runs(els, WEEKLY.id, probe(`select count(*) as rows from \`${WEEKLY.key}\``, true));
      expect(refused.statusCode).toBe(200);
      expect(refused.json()).toEqual({ state: 'refused', bytes: 80_000_000, reason: 'BigQuery refused it: Query exceeded limit for bytes billed: 1000000000.' });
      const last = await database.db.selectFrom('runs').select(['state', 'error']).where('userId', '=', '110').orderBy('id', 'desc').limit(1).executeTakeFirstOrThrow();
      expect(last).toEqual({ state: 'failed', error: 'Query exceeded limit for bytes billed: 1000000000.' });
    });
  });

  describe('a power user, with tables outside Data Hub (FR-SR-56, DEC-SR-46)', () => {
    const raw = `select lead_id, created_date from \`${STG.key}\``;

    it('starts a query from SQL alone, and reads a table Data Hub knows that is no Resource, in its own case', async () => {
      // Without Resources only for a power user: Dirk, in Admin, has queries.outside; An does not.
      expect((await call(an, 'POST', '/queries', { name: 'Raw leads', resources: [] })).statusCode).toBe(400);
      const made = await call(dataTeam, 'POST', '/queries', { name: 'Raw leads', resources: [] });
      expect(made.statusCode).toBe(201);
      const raws = made.json().query.id as string;
      expect(made.json().query.resources).toEqual([]);

      const checked = (await call(dataTeam, 'POST', `/queries/${raws}/preflight`, { sql: raw })).json().preflight;
      expect(checked).toMatchObject({ runnable: true, problems: [], tables: [{ key: STG.key, fullName: STG.fullName, name: 'stg_oltp__leads', layer: 'staging' }] });
      expect(knownAsked.at(-1)).toEqual({ keys: [STG.key], authorization: dataTeam });
      // BigQuery gets it by its full name in its own case, as it would a Resource (DEC-SR-44).
      const ran = await call(dataTeam, 'POST', `/queries/${raws}/runs`, { sql: raw });
      expect(ran.statusCode).toBe(201);
      expect(fake.runs.at(-1)?.sql).toContain(`\`${STG.fullName}\``);
    });

    it('keeps a Resource a Resource, and a table BigQuery does not have, or of another project, an error (DEC-SR-50)', async () => {
      const raws = (await call(dataTeam, 'POST', '/queries', { name: 'Raw leads, again', resources: [] })).json().query.id as string;
      const resource = (await call(dataTeam, 'POST', `/queries/${raws}/preflight`, { sql: `select * from \`${PARTNERS.key}\`` })).json().preflight;
      expect(resource).toMatchObject({ runnable: false, tables: [], problems: [{ kind: 'outside', name: PARTNERS.key }] });
      const unknown = (await call(dataTeam, 'POST', `/queries/${raws}/preflight`, { sql: 'select * from `other-project.somewhere.something`' })).json().preflight;
      expect(unknown).toMatchObject({ runnable: false, problems: [{ kind: 'unknown', name: 'other-project.somewhere.something' }] });
      const missing = (await call(dataTeam, 'POST', `/queries/${raws}/preflight`, { sql: `select * from \`${PROJECT}.nowhere.nothing\`` })).json().preflight;
      expect(missing).toMatchObject({ runnable: false, tables: [], problems: [{ kind: 'unknown', name: `${PROJECT}.nowhere.nothing` }] });
      // The table it may read still shows next to the Resources while another one keeps it from running.
      const both = (await call(dataTeam, 'POST', `/queries/${raws}/preflight`, { sql: `${raw} join \`other-project.somewhere.something\` using (lead_id)` })).json().preflight;
      expect(both).toMatchObject({ runnable: false, tables: [{ key: STG.key }], problems: [{ kind: 'unknown' }] });
    });

    it('reads a table only BigQuery knows in the project of Data Hub, by its name as written, with its columns from BigQuery (DEC-SR-50, FR-SR-75)', async () => {
      const raws = (await call(dataTeam, 'POST', '/queries', { name: 'Touches today', resources: [] })).json().query.id as string;
      // Written without its project, as BigQuery takes it: Data Hub adds its own project.
      const sql = "select * from `colleciones_dbt.intm_touch__touchDate` where touch_date = '2026-11-28'";
      const checked = (await call(dataTeam, 'POST', `/queries/${raws}/preflight`, { sql })).json().preflight;
      expect(checked).toMatchObject({
        runnable: true,
        problems: [],
        tables: [{ key: TOUCH.toLowerCase(), fullName: TOUCH, name: 'intm_touch__touchDate', layer: null, partition: { field: 'touch_date', unit: 'day' }, columns: [{ name: 'lead_id', dataType: 'STRING', description: 'Id of the lead.' }, { name: 'touch_date', dataType: 'DATE', description: '' }] }],
      });
      // registry was asked first, by the Key in lower case.
      expect(knownAsked.at(-1)).toEqual({ keys: [TOUCH.toLowerCase()], authorization: dataTeam });
      const ran = await call(dataTeam, 'POST', `/queries/${raws}/runs`, { sql });
      expect(ran.statusCode).toBe(201);
      expect(fake.runs.at(-1)?.sql).toContain(`\`${TOUCH}\``);
      // Still no Lens of it (DEC-LE-22).
      expect((await call(dataTeam, 'POST', '/lenses', { queryId: raws, collectionId: CREDIT, name: 'Touches' })).json()).toMatchObject({ error: 'no_resources' });

      // Its window, by its full name in its own case: only what BigQuery knows (DEC-UX-368).
      const path = `/outside-table?key=${encodeURIComponent(TOUCH.toLowerCase())}&name=${encodeURIComponent(TOUCH)}`;
      expect((await call(an, 'GET', path)).statusCode).toBe(403);
      const window = await call(dataTeam, 'GET', path);
      expect(window.statusCode).toBe(200);
      expect(window.json().table).toEqual({
        key: TOUCH.toLowerCase(),
        fullName: TOUCH,
        name: 'intm_touch__touchDate',
        layer: null,
        resourceType: null,
        projectName: null,
        materialized: null,
        description: '',
        bigquery: { type: 'TABLE', bytes: 412_000_000, rows: 2_300_000, partitions: 38, modifiedAt: '2026-11-28T13:04:34.000Z' },
        partition: { field: 'touch_date', unit: 'day', required: false },
        clusterBy: ['lead_id'],
        columns: [
          { name: 'touch_date', type: 'DATE', description: '', from: null, partition: true, cluster: null },
          { name: 'lead_id', type: 'STRING', description: 'Id of the lead.', from: 'bigquery', partition: false, cluster: 1 },
        ],
      });
      // Without BigQuery, nothing is known of it: the window cannot be read now.
      fake.quiet();
      expect((await call(dataTeam, 'GET', path)).statusCode).toBe(503);
      fake.quiet(false);
    });

    it('never reads one for a colleague without the Permission, and asks registry nothing for them', async () => {
      const theirs = (await call(an, 'POST', '/queries', { name: 'Weekly and raw', resources: [WEEKLY.id] })).json().query.id as string;
      const asked = knownAsked.length;
      const checked = (await call(an, 'POST', `/queries/${theirs}/preflight`, { sql: raw })).json().preflight;
      expect(checked).toMatchObject({ runnable: false, tables: [], problems: [{ kind: 'outside', name: STG.key }] });
      expect(knownAsked).toHaveLength(asked);
    });

    it('makes no Lens of a query that reads one, nor of a query without Resources (DEC-LE-22)', async () => {
      const mixed = (
        await call(dataTeam, 'POST', '/queries', { name: 'Weekly and raw', resources: [WEEKLY.id], sql: `select * from \`${WEEKLY.key}\` join \`${STG.key}\` using (lead_id) where week_start > '2026-01-01'` })
      ).json().query.id as string;
      const refused = await call(dataTeam, 'POST', '/lenses', { queryId: mixed, collectionId: CREDIT, name: 'Weekly and raw' });
      expect(refused.statusCode).toBe(409);
      expect(refused.json()).toMatchObject({ error: 'reads_outside', message: 'A Lens is made only on published Resources: this query reads a table outside Data Hub, stg_oltp__leads.', tables: [{ name: 'stg_oltp__leads' }] });
      const alone = (await call(dataTeam, 'POST', '/queries', { name: 'Only SQL', resources: [], sql: 'select 1 as one' })).json().query.id as string;
      expect((await call(dataTeam, 'POST', '/lenses', { queryId: alone, collectionId: CREDIT, name: 'Only SQL' })).json()).toMatchObject({ error: 'no_resources' });
    });
  });

  describe('what is added to a query comes in as CTEs at its start (FR-SR-59, DEC-UX-225)', () => {
    const sql = '-- leads\nwith weekly as (select * from `' + WEEKLY.key + '`)\nselect * from weekly';

    it('adds a CTE for each Resource, after the with that is there, named after its table', async () => {
      const added = await call(an, 'POST', '/queries/ctes', { sql, resources: [SOURCES.id] });
      expect(added.statusCode).toBe(200);
      // A Resource comes in as a Source CTE, which the SQL reads by its name and Data Hub writes; its SQL stays as it is (FR-SR-79).
      expect(added.json().ctes).toEqual([`lead_sources as (\n  select\n    ${SOURCES.fields.map((field) => field.name).join(',\n    ')}\n  from \`${SOURCES.fullName}\`\n)`]);
      expect(added.json().sources).toEqual([{ resource: SOURCES.id, name: 'lead_sources' }]);
      expect(added.json().sql).toBe(sql);
      // Only Resources the User sees, and at least one thing to add.
      expect((await call(an, 'POST', '/queries/ctes', { sql, resources: [SECRET.id] })).statusCode).toBe(400);
      expect((await call(an, 'POST', '/queries/ctes', { sql })).statusCode).toBe(400);
    });

    it('adds a table outside Data Hub only for a power user, from its columns, filtered on its recent partitions', async () => {
      expect((await call(an, 'POST', '/queries/ctes', { sql, tables: [STG.key] })).statusCode).toBe(403);
      const added = await call(dataTeam, 'POST', '/queries/ctes', { sql: '', tables: [STG.key] });
      expect(added.statusCode).toBe(200);
      expect(added.json().sql).toContain(`stg_oltp__leads as (\n    select\n        lead_id,\n        created_date\n    from\n        \`${STG.fullName}\`\n    where\n        created_date >= date_sub(current_date(), interval 28 day)\n)`);
      expect(added.json().sql).toMatch(/select\n    \*\nfrom\n    stg_oltp__leads\n$/);
      // A table that is a Resource is added as a Resource, not as a table.
      expect((await call(dataTeam, 'POST', '/queries/ctes', { sql, tables: [PARTNERS.key] })).statusCode).toBe(400);
    });

    it('tells a power user what dbt and BigQuery know of a table outside Data Hub (FR-SR-62, DEC-UX-247)', async () => {
      const path = `/outside-table?key=${encodeURIComponent(STG.key.toUpperCase())}`;
      expect((await call(an, 'GET', path)).statusCode).toBe(403);
      const found = await call(dataTeam, 'GET', path);
      expect(found.statusCode).toBe(200);
      expect(found.json().table).toEqual({
        key: STG.key,
        fullName: STG.fullName,
        name: 'stg_oltp__leads',
        layer: 'staging',
        resourceType: 'model',
        projectName: 'dbt-prod',
        materialized: null,
        // Its description from dbt, or from BigQuery where dbt has none.
        description: 'One row per lead, from BigQuery.',
        bigquery: { type: 'TABLE', bytes: 3_100_000_000, rows: 4_800_000, partitions: 1412, modifiedAt: '2026-11-14T06:14:00.000Z' },
        partition: { field: 'created_date', unit: 'day', required: true },
        clusterBy: ['lead_source'],
        // The partition column first, then the cluster columns; the types from BigQuery.
        columns: [
          { name: 'created_date', type: 'DATE', description: '', from: null, partition: true, cluster: null },
          { name: 'lead_source', type: 'STRING', description: 'Source system code.', from: 'bigquery', partition: false, cluster: 1 },
          { name: 'lead_id', type: 'STRING', description: '', from: null, partition: false, cluster: null },
        ],
      });
      // registry is asked with the token of the User, by the Key in lower case.
      expect(knownAsked.at(-1)).toMatchObject({ keys: [STG.key] });

      // Without BigQuery, what dbt knew at its last run.
      fake.quiet();
      const dbt = await call(dataTeam, 'GET', path);
      fake.quiet(false);
      expect(dbt.json().table).toMatchObject({
        bigquery: null,
        partition: { field: 'created_date', unit: 'day', required: false },
        columns: [
          { name: 'created_date', type: 'DATE', partition: true },
          { name: 'lead_id', type: 'STRING', partition: false },
        ],
      });

      // A Resource, a table neither registry nor BigQuery knows, one of another project and a name that is no Key are not read here.
      expect((await call(dataTeam, 'GET', `/outside-table?key=${encodeURIComponent(PARTNERS.key)}`)).statusCode).toBe(404);
      expect((await call(dataTeam, 'GET', `/outside-table?key=${PROJECT}.nowhere.nothing`)).statusCode).toBe(404);
      expect((await call(dataTeam, 'GET', '/outside-table?key=other-project.somewhere.something')).statusCode).toBe(404);
      expect((await call(dataTeam, 'GET', '/outside-table?key=dbt_prod_staging.stg_oltp__leads')).statusCode).toBe(400);
    });
  });

  describe('Projects: queries worked on together (FR-SR-63 to FR-SR-68, DEC-SR-47, DEC-SR-48)', () => {
    let projectId: string;
    let both: string;
    let onlyWeekly: string;

    it('makes a Project with queries of its maker, and lists it with how many queries and who is in it (FR-SR-63)', async () => {
      both = (await call(an, 'POST', '/queries', { name: 'Leads per source, Q4', resources: [WEEKLY.id, SOURCES.id] })).json().query.id;
      onlyWeekly = (await call(an, 'POST', '/queries', { name: 'Weekly leads, Q4', resources: [WEEKLY.id] })).json().query.id;
      const made = await call(an, 'POST', '/projects', { name: ' Credit leads Q4 ', description: 'The quarterly review.', queries: [both, onlyWeekly] });
      expect(made.statusCode).toBe(201);
      projectId = made.json().project.id;
      expect(made.json().project).toMatchObject({ name: 'Credit leads Q4', description: 'The quarterly review.', madeBy: { id: '101', name: 'An Claes' }, members: [{ id: '101', name: 'An Claes', queriesMade: 2 }] });
      expect(made.json().project.queries.map((query: { name: string; locked: boolean }) => [query.name, query.locked])).toEqual([
        ['Leads per source, Q4', false],
        ['Weekly leads, Q4', false],
      ]);
      expect((await call(an, 'GET', '/projects')).json().projects).toMatchObject([{ id: projectId, name: 'Credit leads Q4', queries: 2, members: [{ id: '101', name: 'An Claes' }] }]);
      // Only queries its maker writes; a name is required.
      const karels = (await call(karel, 'POST', '/queries', { name: 'Karel alone', resources: [WEEKLY.id] })).json().query.id;
      expect((await call(an, 'POST', '/projects', { name: 'Not mine', queries: [karels] })).statusCode).toBe(400);
      expect((await call(an, 'POST', '/projects', { name: ' ' })).statusCode).toBe(400);
      // The history names the Project of a query (OP-UX-103).
      expect((await call(an, 'GET', '/queries')).json().queries.find((query: { id: string }) => query.id === both).project).toEqual({ id: projectId, name: 'Credit leads Q4' });
    });

    it('is shared: who is in it reads, changes and runs its queries, locked where they may not see a Resource (FR-SR-65, OP-UX-97)', async () => {
      expect((await call(karel, 'GET', `/projects/${projectId}`)).statusCode).toBe(404);
      expect((await call(an, 'PUT', `/projects/${projectId}/members/102`, { name: 'Karel Leys' })).statusCode).toBe(201);
      const seenByKarel = (await call(karel, 'GET', `/projects/${projectId}`)).json().project;
      // Karel does not see Lead sources: that query is locked to him, its name and what he may not see only.
      expect(seenByKarel.queries[0]).toEqual({ id: both, name: 'Leads per source, Q4', owner: { id: '101', name: 'An Claes' }, lastRun: null, position: 0, locked: true, notSeen: ['Lead sources'] });
      expect(seenByKarel.queries[1]).toMatchObject({ id: onlyWeekly, locked: false, resources: [{ id: WEEKLY.id, displayName: 'Weekly lead volume' }] });
      expect((await call(karel, 'GET', `/queries/${both}`)).statusCode).toBe(404);
      const opened = (await call(karel, 'GET', `/queries/${onlyWeekly}`)).json().query;
      expect(opened).toMatchObject({ mine: false, editable: true, project: { id: projectId, name: 'Credit leads Q4' } });
      // He changes and runs it, with his own rights; the run says who ran it.
      expect((await call(karel, 'PATCH', `/queries/${onlyWeekly}`, { name: 'Weekly leads, Q4, by source' })).statusCode).toBe(200);
      const ran = await call(karel, 'POST', `/queries/${onlyWeekly}/runs`, { sql: weekly });
      expect(ran.statusCode).toBe(201);
      expect(ran.json().run.userName).toBe('Karel Leys');
      expect(fake.runs.at(-1)?.options).toMatchObject({ labels: { 'datahub-user': '102' } });
      // A query he ran is in his history, with its Project (OP-UX-103).
      expect((await call(karel, 'GET', '/queries')).json().queries.find((query: { id: string }) => query.id === onlyWeekly)).toMatchObject({ ownerName: 'An Claes', project: { name: 'Credit leads Q4' } });
      expect((await call(karel, 'PATCH', `/queries/${both}`, { name: 'Mine now' })).statusCode).toBe(404);
    });

    it('changes the Resources of a query in it, each run keeping those it read (FR-SR-67, DEC-SR-48)', async () => {
      const changed = await call(an, 'PATCH', `/queries/${onlyWeekly}`, { resources: [WEEKLY.id, SOURCES.id] });
      expect(changed.statusCode).toBe(200);
      expect(changed.json().query.resources.map((resource: { displayName: string }) => resource.displayName)).toEqual(['Weekly lead volume', 'Lead sources']);
      const runs = (await call(an, 'GET', `/queries/${onlyWeekly}/runs`)).json().runs;
      expect(runs[0].number).toBe(1);
      // Only Resources the User sees; Karel no longer reads it now that it reads Lead sources.
      expect((await call(karel, 'PATCH', `/queries/${onlyWeekly}`, { resources: [WEEKLY.id, SECRET.id] })).statusCode).toBe(404);
      expect((await call(an, 'PATCH', `/queries/${onlyWeekly}`, { resources: [WEEKLY.id, SECRET.id] })).statusCode).toBe(400);
      await call(an, 'PATCH', `/queries/${onlyWeekly}`, { resources: [WEEKLY.id] });
    });

    it('says who else is in a query, and who changed its SQL last (OP-UX-99)', async () => {
      expect((await call(an, 'PUT', `/queries/${onlyWeekly}/presence`)).json()).toMatchObject({ others: [] });
      const present = (await call(karel, 'PUT', `/queries/${onlyWeekly}/presence`)).json();
      expect(present.others).toEqual([{ id: '101', name: 'An Claes' }]);
      await call(karel, 'POST', `/queries/${onlyWeekly}/preflight`, { sql: `${weekly}\n-- by Karel` });
      const seenByAn = (await call(an, 'PUT', `/queries/${onlyWeekly}/presence`)).json();
      expect(seenByAn).toMatchObject({ others: [{ id: '102', name: 'Karel Leys' }], sqlChanged: { by: { id: '102', name: 'Karel Leys' } } });
      expect((await call(an, 'GET', `/queries/${onlyWeekly}`)).json().query.sqlChanged).toMatchObject({ by: { name: 'Karel Leys' } });
      // Who only reads it, as the Data Team may, sees them without being seen.
      expect((await call(mia, 'PUT', `/queries/${onlyWeekly}/presence`)).json().others).toHaveLength(2);
      expect((await call(an, 'PUT', `/queries/${onlyWeekly}/presence`)).json().others).toEqual([{ id: '102', name: 'Karel Leys' }]);
    });

    it('makes an empty query in it, at the end of its row (FR-SR-68)', async () => {
      const empty = await call(karel, 'POST', '/queries', { name: 'New query, 19 Nov', resources: [], sql: '', project: projectId });
      expect(empty.statusCode).toBe(201);
      expect(empty.json().query).toMatchObject({ resources: [], project: { id: projectId }, editable: true });
      const { queries } = (await call(an, 'GET', `/projects/${projectId}`)).json().project;
      expect(queries.at(-1)).toMatchObject({ name: 'New query, 19 Nov', owner: { name: 'Karel Leys' } });
      // Not without a Project, and not in one the User is not in.
      expect((await call(karel, 'POST', '/queries', { name: 'Empty', resources: [] })).statusCode).toBe(400);
      expect((await call(mia, 'POST', '/queries', { name: 'Empty', resources: [], project: projectId })).statusCode).toBe(404);
    });

    it('keeps one order for everyone, and removes a query without asking (OP-UX-95, FR-SR-66)', async () => {
      const ids = (await call(an, 'GET', `/projects/${projectId}`)).json().project.queries.map((query: { id: string }) => query.id);
      const ordered = await call(karel, 'PUT', `/projects/${projectId}/order`, { queries: [...ids].reverse() });
      expect(ordered.json().queries).toEqual([...ids].reverse());
      expect((await call(an, 'DELETE', `/projects/${projectId}/queries/${onlyWeekly}`)).json()).toEqual({ removed: true });
      // It stays with An, who made it; Karel no longer reads it.
      expect((await call(an, 'GET', `/queries/${onlyWeekly}`)).json().query.project).toBeNull();
      expect((await call(karel, 'GET', `/queries/${onlyWeekly}`)).statusCode).toBe(404);
      // Put back in, at the end.
      expect((await call(an, 'PUT', `/projects/${projectId}/queries/${onlyWeekly}`)).json()).toEqual({ added: true });
      expect((await call(an, 'GET', `/projects/${projectId}`)).json().project.queries.at(-1).id).toBe(onlyWeekly);
    });

    it('holds any number of queries, more than 50 too, in one order (DEC-SR-49)', async () => {
      const queries = createQueries(database.db);
      const week = (n: number) => queries.create({ owner: { id: '102', name: 'Karel Leys' }, name: `Week ${n}`, question: '', resources: [], sql: '' });
      const many = await Promise.all(Array.from({ length: 51 }, (_, n) => week(n + 1)));
      const made = await call(karel, 'POST', '/projects', { name: 'Every week of the year', queries: many.map((query) => query.id) });
      expect(made.statusCode).toBe(201);
      const big = made.json().project.id as string;
      expect(made.json().project.queries).toHaveLength(51);
      // One more put in it, and one more made in it, each at the end of its row.
      const extra = await week(52);
      expect((await call(karel, 'PUT', `/projects/${big}/queries/${extra.id}`)).json()).toEqual({ added: true });
      const empty = await call(karel, 'POST', '/queries', { name: 'Week 53', resources: [], sql: '', project: big });
      expect(empty.statusCode).toBe(201);
      const ids: string[] = (await call(karel, 'GET', `/projects/${big}`)).json().project.queries.map((query: { id: string }) => query.id);
      expect(ids).toHaveLength(53);
      expect(ids.slice(-2)).toEqual([extra.id, empty.json().query.id]);
      // Its order names them all.
      expect((await call(karel, 'PUT', `/projects/${big}/order`, { queries: [...ids].reverse() })).json().queries).toEqual([...ids].reverse());
      expect((await call(karel, 'GET', '/projects')).json().projects.find((one: { id: string }) => one.id === big)).toMatchObject({ queries: 53 });
      expect((await call(karel, 'DELETE', `/projects/${big}`)).statusCode).toBe(204);
    });

    it('lets a colleague who cannot run queries in, to read, rename and share, not to change its queries (OP-UX-98)', async () => {
      const lotte = await userOf('108', 'Lotte Dewulf', 'lensUser', undefined, [], [WEEKLY.id]);
      await call(an, 'PUT', `/projects/${projectId}/members/108`, { name: 'Lotte Dewulf' });
      expect((await call(lotte, 'GET', `/projects/${projectId}`)).statusCode).toBe(200);
      expect((await call(lotte, 'PATCH', `/projects/${projectId}`, { name: 'Credit leads, Q4' })).json().project).toMatchObject({ name: 'Credit leads, Q4' });
      expect((await call(lotte, 'DELETE', `/projects/${projectId}/queries/${onlyWeekly}`)).json()).toMatchObject({ permission: 'queries.make' });
      expect((await call(lotte, 'PATCH', `/queries/${onlyWeekly}`, { name: 'x' })).json()).toMatchObject({ permission: 'queries.make' });
      expect((await call(lotte, 'DELETE', `/projects/${projectId}/members/108`)).json()).toEqual({ left: 2, deleted: false });
    });

    it('is left and deleted: its queries stay with whoever made them, and it says who deleted it (FR-SR-66, OP-UX-100)', async () => {
      expect((await call(karel, 'DELETE', `/projects/${projectId}`, { reason: 'The quarter is closed.' })).statusCode).toBe(204);
      expect((await call(an, 'GET', '/projects')).json().projects).toEqual([]);
      expect((await call(an, 'GET', `/projects/${projectId}`)).json().project).toMatchObject({ name: 'Credit leads, Q4', deleted: { by: 'Karel Leys', reason: 'The quarter is closed.' } });
      expect((await call(an, 'GET', `/queries/${both}`)).json().query).toMatchObject({ mine: true, project: null });
      expect((await call(mia, 'GET', `/projects/${projectId}`)).statusCode).toBe(404);
      // The last one out of a Project deletes it.
      const alone = (await call(mia, 'POST', '/projects', { name: 'Alone' })).json().project.id;
      expect((await call(mia, 'DELETE', `/projects/${alone}/members/104`)).json()).toEqual({ left: 0, deleted: true });
      expect((await call(mia, 'GET', '/projects')).json().projects).toEqual([]);
    });
  });
  describe('the queries behind an EDA, opened from it (DEC-ED-43 to DEC-ED-47, TR-ED-13)', () => {
    /** Data Admins, who explore and make queries, and see Weekly lead volume. */
    const sienOf = () => userOf('111', 'Sien Wouters', 'admin', undefined, [], [WEEKLY.id]);
    const jonasOf = () => userOf('112', 'Jonas Peeters', 'admin', undefined, [], [WEEKLY.id]);
    const open = (authorization: string, payload: unknown, id = WEEKLY.id) => call(authorization, 'POST', `/resources/${id}/eda/query`, payload);
    const origin = (field: string | null, finding: unknown = null, ranAt = '2026-12-02T09:30:00.000Z') => ({ resource: WEEKLY.id, probe: 'disguisedNulls', field, finding, ranAt });
    const sqlOf = (field: string, day = '2 Dec 2026') => `-- From the EDA: Disguised nulls · ${field}, as it ran on ${day}\nselect count(*) as row_count from \`${WEEKLY.key}\``;
    /** The same SQL once read in Query: converted to read the Source CTE of its Resource (DEC-SR-55). */
    const readOf = (field: string, day?: string) => sqlOf(field, day).replace(`\`${WEEKLY.key}\``, 'weekly_lead_volume');
    const asked = (field: string, extra: Record<string, unknown> = {}) => ({
      origin: origin(field),
      name: `Disguised nulls · ${field}`,
      question: `How many rows of ${field} say nothing?`,
      sql: sqlOf(field),
      ...extra,
    });
    let first: { queryId: string; projectId: string; created: boolean };

    it('makes the Project of the EDA the first time, and in it the query of the User, saying where it came from', async () => {
      const sien = await sienOf();
      const made = await open(sien, asked('lead_source'));
      expect(made.statusCode).toBe(201);
      first = made.json();
      expect(first).toEqual({ queryId: expect.any(String), projectId: expect.any(String), created: true });

      const project = (await call(sien, 'GET', `/projects/${first.projectId}`)).json().project;
      expect(project).toMatchObject({
        name: 'EDA · Weekly lead volume',
        description: 'The queries behind the EDA-Probes of Weekly lead volume',
        madeBy: { id: '111', name: 'Sien Wouters' },
        edaOf: WEEKLY.id,
        members: [{ id: '111', name: 'Sien Wouters', addedBy: null, queriesMade: 1 }],
      });
      expect(project.queries).toMatchObject([{ id: first.queryId, name: 'Disguised nulls · lead_source', position: 0, locked: false }]);
      expect((await call(sien, 'GET', '/projects')).json().projects).toMatchObject([{ id: first.projectId, edaOf: WEEKLY.id, queries: 1 }]);

      // Her own query of the kind query, reading that Resource, with where it came from under its question.
      const query = (await call(sien, 'GET', `/queries/${first.queryId}`)).json().query;
      expect(query).toMatchObject({
        kind: 'query',
        mine: true,
        editable: true,
        ownerName: 'Sien Wouters',
        name: 'Disguised nulls · lead_source',
        question: 'How many rows of lead_source say nothing?',
        sql: readOf('lead_source'),
        fromEda: origin('lead_source'),
        project: { id: first.projectId, name: 'EDA · Weekly lead volume' },
        resources: [{ id: WEEKLY.id, displayName: 'Weekly lead volume', visible: true }],
      });
      expect(query).not.toHaveProperty('edaKey');
      // In her panel, as any query of hers; a query made in the web app otherwise is not from the EDA.
      expect((await call(sien, 'GET', '/queries')).json().queries.map((one: { id: string }) => one.id)).toContain(first.queryId);
      const plain = (await call(sien, 'POST', '/queries', { name: 'Plain', resources: [WEEKLY.id] })).json().query;
      expect(plain.fromEda).toBeNull();
      expect((await call(sien, 'GET', '/projects')).json().projects).toHaveLength(1);
    });

    it('makes a second User who opens the same a member, without telling, and answers the same query', async () => {
      const jonas = await jonasOf();
      expect((await call(jonas, 'GET', `/projects/${first.projectId}`)).statusCode).toBe(404);
      const same = await open(jonas, asked('lead_source', { sql: 'select 2', name: 'Another name' }));
      expect(same.statusCode).toBe(200);
      expect(same.json()).toEqual({ ...first, created: false });
      // Without again, the query stays as it is.
      const query = (await call(jonas, 'GET', `/queries/${first.queryId}`)).json().query;
      expect(query).toMatchObject({ mine: false, editable: true, name: 'Disguised nulls · lead_source', sql: readOf('lead_source'), sqlChanged: null });
      const members = (await call(jonas, 'GET', `/projects/${first.projectId}`)).json().project.members;
      expect(members.map((one: { id: string; addedBy: string | null }) => [one.id, one.addedBy])).toEqual([
        ['111', null],
        ['112', null],
      ]);
      expect((await call(jonas, 'GET', '/projects')).json().projects).toMatchObject([{ id: first.projectId, edaOf: WEEKLY.id }]);
    });

    it('makes another field, and a finding, a query of their own in the same Project, at its end', async () => {
      const jonas = await jonasOf();
      const other = await open(jonas, asked('lead_channel'));
      expect(other.statusCode).toBe(201);
      expect(other.json()).toMatchObject({ projectId: first.projectId, created: true });
      const gap = { label: 'the rows from the app', selection: { where: [{ kind: 'equals', field: 'lead_source', value: 'app' }, { kind: 'range', field: 'week_start', from: '2026-11-02', before: '2026-11-09' }] } };
      const found = await open(jonas, { ...asked('lead_source'), origin: origin('lead_source', gap), name: 'Disguised nulls · lead_source · the rows from the app' });
      expect(found.statusCode).toBe(201);
      // The same finding, its keys in another order, is the same query.
      const reordered = { label: 'the rows from the app', selection: { where: [{ field: 'lead_source', value: 'app', kind: 'equals' }, { before: '2026-11-09', kind: 'range', from: '2026-11-02', field: 'week_start' }] } };
      expect((await open(jonas, { ...asked('lead_source'), origin: origin('lead_source', reordered) })).json()).toEqual({ ...found.json(), created: false });
      const queries = (await call(jonas, 'GET', `/projects/${first.projectId}`)).json().project.queries;
      expect(queries.map((one: { id: string; position: number }) => [one.id, one.position])).toEqual([
        [first.queryId, 0],
        [other.json().queryId, 1],
        [found.json().queryId, 2],
      ]);
      expect((await call(jonas, 'GET', `/queries/${found.json().queryId}`)).json().query).toMatchObject({ mine: true, fromEda: { field: 'lead_source', finding: gap } });
    });

    it('takes the SQL of the EDA-Probe as it is now into the query with again, as a change by who asked', async () => {
      const jonas = await jonasOf();
      const again = await open(jonas, { ...asked('lead_source'), origin: origin('lead_source', null, '2026-12-09T08:00:00.000Z'), sql: sqlOf('lead_source', '9 Dec 2026'), again: true });
      expect(again.statusCode).toBe(200);
      expect(again.json()).toEqual({ ...first, created: false });
      const query = (await call(jonas, 'GET', `/queries/${first.queryId}`)).json().query;
      expect(query).toMatchObject({
        ownerName: 'Sien Wouters',
        sql: readOf('lead_source', '9 Dec 2026'),
        fromEda: { ranAt: '2026-12-09T08:00:00.000Z' },
        sqlChanged: { by: { id: '112', name: 'Jonas Peeters' } },
      });
    });

    it('answers a query someone moved to another Project there, and puts one out of any Project back at the end of the EDA', async () => {
      const sien = await sienOf();
      const jonas = await jonasOf();
      // Sien moves her query to a Project of her own, which Jonas is not in.
      const own = (await call(sien, 'POST', '/projects', { name: 'Sources, by Sien' })).json().project.id;
      expect((await call(sien, 'PUT', `/projects/${own}/queries/${first.queryId}`)).json()).toEqual({ added: true });
      const moved = await open(jonas, { ...asked('lead_source'), sql: 'select 3', again: true });
      expect(moved.json()).toEqual({ ...first, created: false });
      // Not his to write any more: again changes nothing there.
      expect((await call(sien, 'GET', `/queries/${first.queryId}`)).json().query).toMatchObject({ sql: readOf('lead_source', '9 Dec 2026'), project: { id: own } });

      // Out of any Project, it goes back to the end of the Project of the EDA.
      expect((await call(sien, 'DELETE', `/projects/${own}/queries/${first.queryId}`)).json()).toEqual({ removed: true });
      await open(jonas, asked('lead_source'));
      expect((await call(jonas, 'GET', `/projects/${first.projectId}`)).json().project.queries.at(-1)).toMatchObject({ id: first.queryId, position: 3 });

      // A deleted Project of the EDA leaves room for a new one, its queries taken in it as they are opened.
      expect((await call(jonas, 'DELETE', `/projects/${first.projectId}`)).statusCode).toBe(204);
      const anew = await open(jonas, asked('lead_channel'));
      expect(anew.json()).toMatchObject({ created: false });
      expect(anew.json().projectId).not.toBe(first.projectId);
      expect((await call(jonas, 'GET', `/projects/${anew.json().projectId}`)).json().project).toMatchObject({ edaOf: WEEKLY.id, madeBy: { id: '112' }, queries: [{ name: 'Disguised nulls · lead_channel' }] });
    });

    it('is only for who explores and makes queries, on a Resource they see, as it was asked', async () => {
      const sien = await sienOf();
      const noEda = await open(an, asked('lead_source'));
      expect(noEda.statusCode).toBe(403);
      expect(noEda.json()).toMatchObject({ error: 'forbidden', permission: 'eda.use' });
      const noQueries = await userOf('113', 'Ruben Claes', 'admin', (permissions) => (permissions['queries.make'].on = false), [], [WEEKLY.id]);
      expect((await open(noQueries, asked('lead_source'))).json()).toMatchObject({ error: 'forbidden', permission: 'queries.make' });
      const elsewhere = await userOf('114', 'Lise Maes', 'admin', undefined, [], [SOURCES.id]);
      expect((await open(elsewhere, asked('lead_source'))).statusCode).toBe(404);
      expect((await open(sien, { ...asked('lead_source'), origin: { ...origin('lead_source'), resource: SOURCES.id } }, SOURCES.id)).statusCode).toBe(404);

      for (const wrong of [
        { ...asked('lead_source'), origin: { ...origin('lead_source'), resource: SOURCES.id } },
        { ...asked('lead_source'), origin: { ...origin('lead_source'), probe: 'everything' } },
        { ...asked('lead_source'), origin: { ...origin('lead_source'), ranAt: 'yesterday' } },
        { ...asked('lead_source'), origin: { ...origin('lead_source'), extra: 1 } },
        { ...asked('lead_source'), origin: origin('lead_source', { label: 'a gap', selection: { where: [] } }) },
        { ...asked('lead_source'), origin: origin('lead_source', { label: '', selection: { where: [{ kind: 'empty', field: 'lead_source' }] } }) },
        { ...asked('lead_source'), name: 'x'.repeat(121) },
        { ...asked('lead_source'), question: 'x'.repeat(501) },
        { ...asked('lead_source'), sql: ' ' },
        { ...asked('lead_source'), again: 'yes' },
        { ...asked('lead_source'), kind: 'eda' },
      ]) {
        expect((await open(sien, wrong)).statusCode, JSON.stringify(wrong).slice(0, 120)).toBe(400);
      }
    });

    it('reads the lists of Relationships hold too: a finding names a part of the relationship, and a list the User does not see is not found (TR-ED-16)', async () => {
      const lotte = await userOf('114', 'Lotte Wouters', 'admin', undefined, [], [WEEKLY.id, SOURCES.id]);
      const none = { label: 'Without a lead source', selection: { where: [] }, relation: { kind: 'none' } };
      const relation = (finding: unknown, more: Record<string, unknown> = {}) => ({
        origin: { ...origin('lead_source', finding), probe: 'relationshipsHold' },
        name: 'Relationships hold · lead_source · Without a lead source',
        question: 'Does every value of lead_source find exactly one row in the list it is matched against?',
        sql: `select v from \`${WEEKLY.key}\` join \`${SOURCES.key}\` using (lead_source)`,
        resources: [SOURCES.id],
        ...more,
      });
      const made = await open(lotte, relation(none));
      expect(made.statusCode).toBe(201);
      const query = (await call(lotte, 'GET', `/queries/${made.json().queryId}`)).json().query;
      expect(query).toMatchObject({
        fromEda: { probe: 'relationshipsHold', field: 'lead_source', finding: none },
        resources: [
          { id: WEEKLY.id, displayName: 'Weekly lead volume', visible: true },
          { id: SOURCES.id, displayName: 'Lead sources', visible: true },
        ],
      });
      // The same part is the same query; another part, another query.
      expect((await open(lotte, relation({ ...none, label: 'None' }))).json()).toEqual({ ...made.json(), created: false });
      expect((await open(lotte, relation({ ...none, relation: { kind: 'twice' } }))).statusCode).toBe(201);
      // Sien does not see Lead sources: not found, and nothing is made.
      expect((await open(await sienOf(), relation({ ...none, relation: { kind: 'never' } }))).statusCode).toBe(404);
      expect((await open(lotte, relation({ ...none, relation: { kind: 'never' } }, { resources: [] }))).statusCode).toBe(201);
      // A finding of a relation names no rows; only Relationships hold reads other Resources.
      expect((await open(lotte, relation({ ...none, selection: { where: [{ kind: 'empty', field: 'lead_source' }] } }))).json()).toEqual({
        error: 'invalid_request',
        message: 'The selection of a finding of a relation is the whole table, { where: [] }.',
      });
      expect((await open(lotte, { ...asked('lead_source'), resources: [SOURCES.id] })).json()).toEqual({ error: 'invalid_request', message: 'Only Relationships hold reads other Resources.' });
    });

    it('migrates down and up again (0016-eda-queries)', async () => {
      const migration = migrations['0016-eda-queries'];
      const other = `query_eda_${randomBytes(4).toString('hex')}`;
      const db = createDatabase<unknown>({ connectionString: url }, other);
      try {
        await migrate({ db: db.db, schema: other, migrations, serviceUser: 'postgres' });
        await migration!.down!(db.db);
        const columns = async () =>
          (
            await sql<{ tableName: string; columnName: string }>`select table_name, column_name from information_schema.columns where table_schema = ${other} and column_name in ('eda_of', 'from_eda', 'eda_key') order by table_name, column_name`.execute(db.db)
          ).rows.map((row) => `${row.tableName}.${row.columnName}`);
        // The kind eda of 0014 keeps its own eda_of on queries.
        expect(await columns()).toEqual(['queries.eda_of']);
        await migration!.up(db.db);
        expect(await columns()).toEqual(['projects.eda_of', 'queries.eda_key', 'queries.eda_of', 'queries.from_eda']);
      } finally {
        await sql`drop schema if exists ${sql.id(other)} cascade`.execute(db.db);
        await db.close();
      }
    });
  });

  describe('Hidden Fields: query reads a Resource through its visible fields (TR-SR-53)', () => {
    const sources = `select h.week_start, lead_source from leads_with_phone h where week_start >= '2026-09-01'`;
    /** The Source CTE of Leads with phone as Data Hub writes it with these fields (FR-SR-79). */
    const sourceCte = (...fields: string[]) => `leads_with_phone as (\n  select\n    ${fields.join(',\n    ')}\n  from \`${HIDING.fullName}\`\n)`;
    let karelQuery: string;
    let hidingLens: string;

    beforeAll(() => {
      for (const who of [mia, karel, dataTeam]) visible.get(who)?.push(HIDING.id);
      const named = (field: string, text: string) => new RegExp(`\\b${field}\\b`).test(text);
      fake.hide((text) => {
        // BigQuery does not find a Hidden Field that SQL names through the subquery of the visible fields.
        if (text.includes(`from \`${HIDING.fullName}\`)`)) return hiding.hidden.find((field) => named(field, text)) ?? null;
        // Nor a field its Source CTE does not select.
        const [ctes = '', own] = text.split('-- Your SQL\n');
        if (own === undefined || !ctes.includes(`from \`${HIDING.fullName}\``)) return null;
        return HIDING_FIELDS.find((field) => named(field, own) && !named(field, ctes)) ?? null;
      });
    });

    afterAll(() => {
      fake.hide(null);
      hiding.hidden = ['phone'];
    });

    it('start a new query with its visible fields; every field for its Owner Unit while it is not published', async () => {
      const mine = (await call(mia, 'POST', '/queries', { name: 'Phones', resources: [HIDING.id] })).json().query;
      expect(mine.sql).toContain('select week_start,\n       lead_source\nfrom');
      // Its Owner Unit sees the Hidden Field, marked, in the tables the SQL editor knows.
      expect(mine.resources[0].fields.map((field: { name: string; hidden: boolean }) => [field.name, field.hidden])).toEqual([
        ['week_start', false],
        ['lead_source', false],
        ['phone', true],
      ]);
      expect(mine.resources[0]).not.toHaveProperty('through');
      hiding.published = false;
      expect((await call(mia, 'POST', '/queries', { name: 'Draft phones', resources: [HIDING.id] })).json().query.sql).toMatch(/\bphone\b/);
      hiding.published = true;

      const theirs = (await call(karel, 'POST', '/queries', { name: 'Sources with phone', resources: [HIDING.id] })).json().query;
      karelQuery = theirs.id;
      expect(theirs.sql).not.toMatch(/\bphone\b/);
      expect(theirs.resources[0].fields.map((field: { name: string }) => field.name)).toEqual(['week_start', 'lead_source']);
      // A CTE added in the SQL editor selects the visible fields too.
      expect((await call(mia, 'POST', '/queries/ctes', { sql: '', resources: [HIDING.id] })).json().ctes[0]).toBe(sourceCte('week_start', 'lead_source'));
    });

    it('runs the query of a colleague through the visible fields, and keeps its SQL as they wrote it', async () => {
      const ran = await call(karel, 'POST', `/queries/${karelQuery}/runs`, { sql: sources });
      expect(ran.statusCode).toBe(201);
      expect(ran.json().run.sql).toBe(sources);
      // Their query started with its recent partitions in its Filter (DEC-SR-62).
      expect(fake.runs.at(-1)?.sql).toContain(`with ${sourceCte('week_start', 'lead_source').replace('\n)', '\n  where week_start >= @_dh1_f1\n)')}\n-- Your SQL\n${sources}`);
      // A Hidden Field is not there for them: their Source CTE does not read it, and a query that never ran with it is not Broken.
      const refused = (await call(karel, 'POST', `/queries/${karelQuery}/preflight`, { sql: sources.replace('lead_source', 'phone') })).json();
      expect(refused).toMatchObject({ preflight: { runnable: false, lensable: true, problems: [{ kind: 'invalid', message: expect.stringContaining('phone') }] }, broken: null });
    });

    it('tells its Owner Unit which Hidden Fields keep a query from being a Lens, and makes none of it (DEC-RC-50)', async () => {
      const phones = `select week_start, phone from leads_with_phone where week_start >= '2026-09-01'`;
      const query = (await call(mia, 'POST', '/queries', { name: 'Phones per week', resources: [HIDING.id], sql: phones })).json().query.id;
      expect((await call(mia, 'POST', `/queries/${query}/preflight`, { sql: phones })).json().preflight).toMatchObject({ runnable: true, lensable: false, hiddenFields: ['phone'] });
      const refused = await call(mia, 'POST', '/lenses', { queryId: query, collectionId: CREDIT, name: 'Phones per week' });
      expect(refused.statusCode).toBe(409);
      expect(refused.json()).toMatchObject({ error: 'hidden_fields', fields: ['phone'] });
      // Its own run reads the Hidden Field, which its Owner Unit sees.
      expect((await call(mia, 'POST', `/queries/${query}/runs`, { sql: phones })).statusCode).toBe(201);
      expect(fake.runs.at(-1)?.sql).toContain(`with ${sourceCte('week_start', 'phone')}\n-- Your SQL\n${phones}`);
    });

    it('makes a Lens of what reads the visible fields, and runs it through them whoever runs it', async () => {
      const query = (await call(mia, 'POST', '/queries', { name: 'Sources of leads with phone', resources: [HIDING.id], sql: sources })).json().query.id;
      expect((await call(mia, 'POST', `/queries/${query}/preflight`, { sql: sources })).json().preflight).toMatchObject({ lensable: true, hiddenFields: [] });
      const made = await call(mia, 'POST', '/lenses', { queryId: query, collectionId: CREDIT, name: 'Sources of leads with phone' });
      expect(made.statusCode).toBe(201);
      hidingLens = made.json().lens.id;
      // Kept as its author wrote it, reading its Source CTE.
      expect((await database.db.selectFrom('lenses').select('sql').where('id', '=', hidingLens).executeTakeFirstOrThrow()).sql).toBe(sources);
      expect((await call(mia, 'POST', `/lenses/${hidingLens}/runs`, {})).statusCode).toBe(201);
      expect(fake.runs.at(-1)?.sql).toContain(`with ${sourceCte('week_start', 'lead_source')}\n-- Your SQL\n${sources}`);
    });

    it('previews the visible fields for a colleague, and every field, each marked, for its Owner Unit', async () => {
      // Before Clearance a colleague's Preview reads its Source CTE, without its Hidden Fields (DEC-SR-60).
      expect((await call(karel, 'POST', `/resources/${HIDING.id}/preview/runs`, { window: 4 })).statusCode).toBe(201);
      expect(fake.runs.at(-1)?.sql).toContain(`with ${sourceCte('week_start', 'lead_source')}\n-- Your SQL\nselect \`week_start\`, \`lead_source\`\nfrom leads_with_phone\n`);
      expect(fake.runs.at(-1)?.sql).not.toMatch(/\bphone\b/);
      const mine = await call(mia, 'POST', `/resources/${HIDING.id}/preview/runs`, { window: 4 });
      expect(mine.statusCode).toBe(201);
      expect(fake.runs.at(-1)?.sql).toMatch(/\bphone\b/);
      expect(mine.json().page.columns).toEqual([
        { name: 'week_start', type: 'DATE', hidden: false },
        { name: 'leads', type: 'INT64', hidden: false },
      ]);
    });

    it('tells its Owner Unit and the Data Team who reads fields before they hide them: Lenses, and queries of others (FR-RC-60)', async () => {
      expect((await call(karel, 'GET', `/resources/${HIDING.id}/readers?fields=lead_source`)).statusCode).toBe(403);
      expect((await call(mia, 'GET', `/resources/${HIDING.id}/readers`)).statusCode).toBe(400);
      // Karel's query ran with lead_source; Mia's own runs and the runs of her Lens are not the queries of others.
      expect((await call(mia, 'GET', `/resources/${HIDING.id}/readers?fields=lead_source,phone`)).json()).toEqual({
        lenses: [{ id: hidingLens, name: 'Sources of leads with phone', page: `/lenses/${hidingLens}`, fields: ['lead_source'] }],
        queries: 1,
      });
      // For the Data Team, Mia's query that ran with phone is one of others.
      expect((await call(dataTeam, 'GET', `/resources/${HIDING.id}/readers?fields=phone`)).json()).toEqual({ lenses: [], queries: 1 });
    });

    it('calls what ran before Broken when a field it reads is hidden, saying who hid it and when (BRK-001)', async () => {
      hiding.hidden = ['phone', 'lead_source'];
      const broken = (await call(karel, 'POST', `/queries/${karelQuery}/preflight`, { sql: sources })).json();
      expect(broken).toMatchObject({ preflight: { runnable: false }, broken: { kind: 'column', name: 'lead_source', hidden: { by: 'Mia Peeters', at: hiding.at } } });
      expect(await database.db.selectFrom('queryLog').select(['logId', 'params']).where('queryId', '=', karelQuery).where('logId', '=', 'BRK-001').execute()).toEqual([
        { logId: 'BRK-001', params: { missing: 'lead_source', run: '', hidden: 'yes', hiddenBy: 'Mia Peeters', hiddenAt: '2026-12-01' } },
      ]);
      // The Lens reads it through the visible fields too, even for its Owner Unit.
      expect((await call(mia, 'POST', `/lenses/${hidingLens}/runs`, {})).json()).toMatchObject({ error: 'broken', broken: { kind: 'column', name: 'lead_source', hidden: { by: 'Mia Peeters' } } });
      expect(await database.db.selectFrom('lensLog').select(['params']).where('lensId', '=', hidingLens).where('logId', '=', 'BRK-001').execute()).toEqual([
        { params: { missing: 'lead_source', run: '', hidden: 'yes', hiddenBy: 'Mia Peeters', hiddenAt: '2026-12-01' } },
      ]);
    });

    it('migrates down and up again (0017-check-through)', async () => {
      const migration = migrations['0017-check-through'];
      const other = `query_through_${randomBytes(4).toString('hex')}`;
      const db = createDatabase<unknown>({ connectionString: url }, other);
      try {
        await migrate({ db: db.db, schema: other, migrations, serviceUser: 'postgres' });
        const columns = async () =>
          (await sql<{ columnName: string }>`select column_name from information_schema.columns where table_schema = ${other} and table_name = 'queries' and column_name = 'check_through'`.execute(db.db)).rows.length;
        expect(await columns()).toBe(1);
        await migration!.down!(db.db);
        expect(await columns()).toBe(0);
        await migration!.up(db.db);
        expect(await columns()).toBe(1);
      } finally {
        await sql`drop schema if exists ${sql.id(other)} cascade`.execute(db.db);
        await db.close();
      }
    });
  });

  describe('Source CTEs: what a query reads of its Resources, written for who runs it (FR-SR-79 to FR-SR-87)', () => {
    const reading = `select week_start, lead_source from weekly_lead_volume where week_start >= '2026-09-01'`;
    /** The Sight of An on Weekly lead volume once Clearance started: week_start as it is, lead_source as the line gives it. */
    const cleared = (form: 'view' | 'masked' | 'hashed' | null): Sight => ({
      resource: WEEKLY.id,
      fields: [
        { field: 'week_start', classification: 'common', rules: [{ kind: 'grant', rows: [], form: 'view', by: 'Everyone in Credit leads' }] },
        { field: 'lead_source', classification: 'personal-data', rules: form ? [{ kind: 'grant', rows: [], form, by: 'Sources for the Owner Unit' }] : [] },
      ],
      totals: [],
    });
    const make = async (name: string, sql = reading) => (await call(an, 'POST', '/queries', { name, resources: [WEEKLY.id], sql })).json().query as { id: string; sql: string; sources: unknown[] };

    afterEach(() => {
      sights.clear();
      hashKey = 'a-test-key-of-hashes';
      runnersOf = () => undefined;
    });

    it('starts a query with a Source CTE for each Resource, which its SQL reads by name, each field as it is', async () => {
      const started = (await call(an, 'POST', '/queries', { name: 'Started', resources: [WEEKLY.id, SOURCES.id] })).json().query;
      expect(started.sources).toEqual([
        // Its recent partitions in its Filter, 90 days back (DEC-SR-62); Lead sources has no partitions.
        { name: 'weekly_lead_volume', resource: WEEKLY.id, rows: [{ field: 'week_start', operator: 'ge', values: [{ daysAgo: 90 }] }], fields: [{ field: 'week_start', form: 'view' }, { field: 'lead_source', form: 'view' }] },
        { name: 'lead_sources', resource: SOURCES.id, rows: [], fields: [{ field: 'week_start', form: 'view' }, { field: 'lead_source', form: 'view' }] },
      ]);
      expect(started.sql).toContain('from weekly_lead_volume');
      expect(started.sql).not.toContain(WEEKLY.key);
    });

    it('converts a query of before them as it is first read, its Keys turned into their names (DEC-SR-55)', async () => {
      const query = await make('Of before');
      const before = `select week_start from \`${WEEKLY.key}\` where week_start >= '2026-09-01'`;
      await database.db.updateTable('queries').set({ sql: before, sources: null }).where('id', '=', query.id).execute();
      const read = (await call(an, 'GET', `/queries/${query.id}`)).json().query;
      expect(read).toMatchObject({ sql: `select week_start from weekly_lead_volume where week_start >= '2026-09-01'`, sqlChanged: null });
      expect(read.sources).toEqual([{ name: 'weekly_lead_volume', resource: WEEKLY.id, rows: [], fields: [{ field: 'week_start', form: 'view' }] }]);
      // Not while a Resource of it is not seen by who reads it: no field it read is lost.
      const draft = (await call(an, 'POST', '/queries', { name: 'Draft of before', resources: [DRAFT.id] })).json().query.id as string;
      const old = `select * from \`${DRAFT.key}\``;
      await database.db.updateTable('queries').set({ sql: old, sources: null }).where('id', '=', draft).execute();
      expect((await call(dataTeam, 'GET', `/queries/${draft}`)).json().query).toMatchObject({ sql: old, sources: null });
    });

    it('checks each Source CTE for who runs before anything runs, and names the field and the form they get now, for them alone (FR-SR-83, DEC-SR-52)', async () => {
      const query = await make('Sources, cleared');
      expect((await call(an, 'POST', `/queries/${query.id}/runs`, { sql: reading })).statusCode).toBe(201);
      sights.set(`${WEEKLY.id} ${an}`, cleared('masked'));
      const told = brokenTold.length;
      const ran = fake.runs.length;
      const checked = (await call(an, 'POST', `/queries/${query.id}/preflight`, { sql: reading })).json();
      // With its Source CTEs as they follow the SQL now, for the lines of its Resources in the editor (FR-SR-79).
      expect(checked.sources).toEqual([{ name: 'weekly_lead_volume', resource: WEEKLY.id, rows: [], fields: [{ field: 'week_start', form: 'view' }, { field: 'lead_source', form: 'view' }] }]);
      expect(checked.preflight).toMatchObject({
        runnable: false,
        problems: [{ kind: 'clearance', resource: { id: WEEKLY.id, displayName: 'Weekly lead volume' }, source: 'weekly_lead_volume', reason: 'field', field: 'lead_source', asked: 'view', gets: 'masked', started: true }],
      });
      // Broken for them, with the field and the form they get; never which Clearance.
      expect(checked.broken).toMatchObject({ kind: 'column', name: 'lead_source', clearance: { source: 'weekly_lead_volume', asked: 'view', gets: 'masked' } });
      expect(JSON.stringify(checked)).not.toContain('Sources for the Owner Unit');
      const refused = await call(an, 'POST', `/queries/${query.id}/runs`, { sql: reading });
      expect(refused.statusCode).toBe(409);
      expect(refused.json()).toMatchObject({ error: 'not_runnable', broken: { name: 'lead_source', clearance: { gets: 'masked' } } });
      expect(fake.runs).toHaveLength(ran);
      // It is theirs alone: nothing kept, no Message, and the query is not Broken for anyone else.
      expect((await database.db.selectFrom('queries').select('broken').where('id', '=', query.id).executeTakeFirstOrThrow()).broken).toBeNull();
      expect(brokenTold).toHaveLength(told);

      // Asked masked, it runs, the field masked as its Classification looks.
      const masked = await call(an, 'PATCH', `/queries/${query.id}`, { sources: [{ name: 'weekly_lead_volume', resource: WEEKLY.id, rows: [], fields: [{ field: 'week_start', form: 'view' }, { field: 'lead_source', form: 'masked' }] }] });
      expect(masked.statusCode).toBe(200);
      expect((await call(an, 'POST', `/queries/${query.id}/runs`, { sql: reading })).statusCode).toBe(201);
      expect(fake.runs.at(-1)?.sql).toMatch(/\n {4}.*lead_source.* as lead_source\n/);
    });

    it('hashes a field with the key of its environment, sent apart, and runs nothing without it (DEC-PL-34)', async () => {
      const query = await make('Sources, hashed');
      sights.set(`${WEEKLY.id} ${an}`, cleared('hashed'));
      const hashed = [{ name: 'weekly_lead_volume', resource: WEEKLY.id, rows: [], fields: [{ field: 'week_start', form: 'view' }, { field: 'lead_source', form: 'hashed' }] }];
      expect((await call(an, 'PATCH', `/queries/${query.id}`, { sources: hashed })).statusCode).toBe(200);
      hashKey = null;
      expect((await call(an, 'POST', `/queries/${query.id}/preflight`, { sql: reading })).json().preflight).toMatchObject({ runnable: false, problems: [{ kind: 'invalid', message: expect.stringContaining('no key for its hashes') }] });
      hashKey = 'a-test-key-of-hashes';
      expect((await call(an, 'POST', `/queries/${query.id}/runs`, { sql: reading })).statusCode).toBe(201);
      const sent = fake.runs.at(-1);
      expect(sent?.sql).toContain('@clearance_hash_key');
      expect(sent?.sql).not.toContain('a-test-key-of-hashes');
      expect(sent?.options.parameters).toContainEqual({ name: 'clearance_hash_key', parameterType: { type: 'STRING' }, parameterValue: { value: 'a-test-key-of-hashes' } });
      // The run keeps what it asked, never the key.
      const run = await database.db.selectFrom('runs').select(['sources', 'parameters']).where('queryId', '=', query.id).executeTakeFirstOrThrow();
      expect(run.sources).toEqual(hashed);
      expect(JSON.stringify(run)).not.toContain('a-test-key-of-hashes');
    });

    it('reads the pseudo-columns of the partitioning of its table through its Source CTE, as they are, whatever the Clearance (DEC-SR-59 (3))', async () => {
      const before = visible.get(an);
      visible.set(an, [...(before ?? []), EVENTS.id]);
      try {
        const loaded = `select lead_source, _PARTITIONTIME as loaded_at\nfrom lead_events\nwhere _PARTITIONTIME >= timestamp('2026-09-01')`;
        const query = (await call(an, 'POST', '/queries', { name: 'Loaded since September', resources: [EVENTS.id], sql: loaded })).json().query as { id: string };
        sights.set(`${EVENTS.id} ${an}`, { ...cleared('masked'), resource: EVENTS.id });
        const masked = [{ name: 'lead_events', resource: EVENTS.id, rows: [], fields: [{ field: 'lead_source', form: 'masked' }] }];
        expect((await call(an, 'PATCH', `/queries/${query.id}`, { sources: masked })).statusCode).toBe(200);
        expect((await call(an, 'POST', `/queries/${query.id}/preflight`, { sql: loaded })).json().preflight).toMatchObject({ runnable: true, problems: [] });
        expect((await call(an, 'POST', `/queries/${query.id}/runs`, { sql: loaded })).statusCode).toBe(201);
        const sent = fake.runs.at(-1)?.sql ?? '';
        expect(sent).toMatch(/\n {4}.*lead_source.* as lead_source,\n {4}_PARTITIONTIME\n {2}from `immoscoop-dataplatform\.dbt_prod_stacks\.lead_events`\n/);
        // Show SQL writes it the same, and no field left out comes in with it.
        const shown = (await call(an, 'GET', `/queries/${query.id}/sql`)).json();
        expect(shown.sql).toBe(sent);
        expect(shown.sql).not.toMatch(/\bweek_start\b/);
      } finally {
        visible.set(an, before ?? []);
      }
    });

    it('refuses a Key in its SQL, and a CTE of its own named as a Source CTE (FR-SR-79)', async () => {
      const query = await make('Named twice');
      const keyed = `select week_start from \`${WEEKLY.key}\` w where week_start >= '2026-09-01'`;
      expect((await call(an, 'POST', `/queries/${query.id}/preflight`, { sql: keyed })).json().preflight.problems).toEqual([
        { kind: 'key', name: WEEKLY.key, source: 'weekly_lead_volume', start: 23, end: 23 + WEEKLY.key.length + 2, fix: `select week_start from weekly_lead_volume w where week_start >= '2026-09-01'` },
      ]);
      const twice = `with weekly_lead_volume as (select 1 as one) select * from weekly_lead_volume`;
      expect((await call(an, 'POST', `/queries/${query.id}/preflight`, { sql: twice })).json().preflight.problems).toContainEqual({ kind: 'sourceName', name: 'weekly_lead_volume' });
    });

    it('puts its own with after the Source CTEs, and says where BigQuery refused it in the lines of its SQL (FR-SR-86)', async () => {
      const own = `-- recent weeks\nwith recent as (\n  select week_start from weekly_lead_volume where week_start >= '2026-09-01'\n)\nselect * from recent`;
      const query = await make('With its own', own);
      expect((await call(an, 'POST', `/queries/${query.id}/runs`, { sql: own })).statusCode).toBe(201);
      const sent = fake.runs.at(-1)?.sql ?? '';
      expect(sent.match(/\bwith\b/gi)).toHaveLength(1);
      expect(sent).toContain(`\n),\n-- Your SQL\n-- recent weeks\n     recent as (`);
      // BigQuery counts the lines of what it got; the User reads those of their SQL.
      const shown = (await call(an, 'GET', `/queries/${query.id}/sql`)).json();
      expect(shown).toMatchObject({ sql: sent, ctes: [{ name: 'weekly_lead_volume' }] });
      const line = shown.offset + 3;
      fake.refuse(`Unrecognized name: week_end at [${line}:10]`);
      const refused = (await call(an, 'POST', `/queries/${query.id}/runs`, { sql: own })).json();
      expect(refused.run).toMatchObject({ state: 'failed', error: 'Unrecognized name: week_end at [3:10]' });
    });

    it('keeps the fields its User chose, and offers a field its SQL reads that its line does not choose (FR-SR-80, FR-SR-86, DEC-SR-57)', async () => {
      const query = await make('Chosen fields');
      // Its User ticks week_start alone: from then on the choice is theirs, kept as it is.
      const chosen = [{ name: 'weekly_lead_volume', resource: WEEKLY.id, rows: [], fields: [{ field: 'week_start', form: 'view' }], chosen: true }];
      expect((await call(an, 'PATCH', `/queries/${query.id}`, { sources: chosen })).json().query.sources).toEqual(chosen);
      const more = `select week_start,\n       w.lead_source\nfrom weekly_lead_volume w\nwhere week_start >= '2026-09-01'`;
      expect((await call(an, 'POST', `/queries/${query.id}/preflight`, { sql: more })).json().sources).toEqual(chosen);
      expect((await database.db.selectFrom('queries').select('sources').where('id', '=', query.id).executeTakeFirstOrThrow()).sources).toEqual(chosen);

      // BigQuery does not find lead_source in the Source CTE: the Pre-flight names the line that would read it, on the line of the User.
      const { offset } = (await call(an, 'GET', `/queries/${query.id}/sql`)).json();
      fake.lose({ text: 'w.lead_source', message: `Name lead_source not found inside w at [${offset + 2}:10]` });
      const checked = (await call(an, 'POST', `/queries/${query.id}/preflight`, { sql: more })).json();
      expect(checked.preflight).toMatchObject({ runnable: false, problems: [{ kind: 'notChosen', resource: { id: WEEKLY.id, displayName: 'Weekly lead volume' }, source: 'weekly_lead_volume', field: 'lead_source', line: 2, start: more.indexOf('lead_source'), end: more.indexOf('lead_source') + 11, message: 'Name lead_source not found inside w' }] });
      // A field not chosen is no reason to call it Broken.
      expect(checked.broken).toBeNull();
      expect((await database.db.selectFrom('queries').select('broken').where('id', '=', query.id).executeTakeFirstOrThrow()).broken).toBeNull();
      fake.lose(null);

      // Add it to its line: the query runs with it, the choice still theirs.
      const added = [{ ...chosen[0], fields: [{ field: 'week_start', form: 'view' }, { field: 'lead_source', form: 'view' }] }];
      expect((await call(an, 'PATCH', `/queries/${query.id}`, { sources: added })).statusCode).toBe(200);
      expect((await call(an, 'POST', `/queries/${query.id}/preflight`, { sql: more })).json()).toMatchObject({ preflight: { runnable: true }, sources: added });
    });

    it('shows the SQL BigQuery gets for who asks, its Source CTEs read only, with both line numbers (FR-SR-85)', async () => {
      const query = await make('Shown');
      const shown = await call(an, 'GET', `/queries/${query.id}/sql`);
      expect(shown.statusCode).toBe(200);
      const answer = shown.json();
      expect(answer.sql).toBe(
        `-- Written by Data Hub from the Source CTEs of the query, read only\nwith weekly_lead_volume as (\n  select\n    week_start,\n    lead_source\n  from \`${WEEKLY.fullName}\`\n)\n-- Your SQL\n${reading}`,
      );
      expect(answer).toMatchObject({ offset: 8, ctes: [{ name: 'weekly_lead_volume', from: 2, to: 7 }], parameters: [] });
      expect(answer.lines.at(-1)).toMatchObject({ bigQuery: 9, yours: 1 });
      // For who does not get what it asks, nothing is written: what keeps it from running instead.
      sights.set(`${WEEKLY.id} ${an}`, cleared(null));
      expect((await call(an, 'GET', `/queries/${query.id}/sql`)).json()).toMatchObject({ error: 'not_runnable', problems: [{ kind: 'clearance', field: 'lead_source', gets: 'none' }] });
      expect((await call(karel, 'GET', `/queries/${query.id}/sql`)).statusCode).toBe(404);
    });

    it('says who of a Group of theirs can run it, who cannot with the field and the form each gets, and the lowering that lets them all (FR-SR-84, TR-SR-66)', async () => {
      const query = await make('Runnable by');
      const weekly = { id: WEEKLY.id, displayName: 'Weekly lead volume' };
      const asked: string[][] = [];
      let sofie = false;
      runnersOf = (group, resources) => {
        asked.push([...resources]);
        if (group !== AN_UNIT) return undefined;
        return {
          group: { id: AN_UNIT, name: 'Sales BE' },
          members: [
            { id: 'p-1', name: 'Piet', sources: [{ started: true, sight: cleared('view') }] },
            { id: 'p-2', name: 'Kim', sources: [{ started: true, sight: cleared('masked') }] },
            { id: null, name: 'person.one@example.com', sources: [{ started: true, sight: cleared('hashed') }] },
            ...(sofie ? [{ id: 'p-3', name: 'Sofie', sources: [null] }] : []),
          ],
        };
      };
      const runnable = await call(an, 'GET', `/queries/${query.id}/runnable?group=${AN_UNIT}`);
      expect(runnable.statusCode).toBe(200);
      const short = (gets: string) => ({ source: 'weekly_lead_volume', resource: weekly, reason: 'field', field: 'lead_source', asked: 'view', gets });
      expect(runnable.json()).toEqual({
        group: { id: AN_UNIT, name: 'Sales BE' },
        members: 3,
        can: ['Piet'],
        cannot: [
          { name: 'Kim', shortfalls: [short('masked')] },
          { name: 'person.one@example.com', shortfalls: [short('hashed')] },
        ],
        // The most closed form any of them gets, as that lets every one of them run it.
        lowering: [{ source: 'weekly_lead_volume', resource: weekly, field: 'lead_source', form: 'hashed' }],
      });
      expect(asked).toEqual([[WEEKLY.id]]);
      // Never the Clearance that holds them back, their Sight, or a row: it runs nothing.
      expect(JSON.stringify(runnable.json())).not.toMatch(/Sources for the Owner Unit|Everyone in Credit leads|rules/);
      const ran = fake.runs.length;

      // Lowered as it offers, every member runs it.
      const lowered = [{ name: 'weekly_lead_volume', resource: WEEKLY.id, rows: [], fields: [{ field: 'week_start', form: 'view' }, { field: 'lead_source', form: 'hashed' }] }];
      expect((await call(an, 'PATCH', `/queries/${query.id}`, { sources: lowered })).statusCode).toBe(200);
      expect((await call(an, 'GET', `/queries/${query.id}/runnable?group=${AN_UNIT}`)).json()).toMatchObject({ members: 3, can: ['Piet', 'Kim', 'person.one@example.com'], cannot: [], lowering: null });

      // Who does not see the Resource cannot run it, whatever its fields: no lowering then.
      sofie = true;
      expect((await call(an, 'GET', `/queries/${query.id}/runnable?group=${AN_UNIT}`)).json()).toMatchObject({
        members: 4,
        cannot: [{ name: 'Sofie', shortfalls: [{ source: 'weekly_lead_volume', resource: weekly, reason: 'notVisible', field: null }] }],
        lowering: null,
      });
      expect(fake.runs).toHaveLength(ran);

      // Only a Group of one's own, a Group that exists, a query one sees, a Resource one still sees.
      expect((await call(an, 'GET', `/queries/${query.id}/runnable`)).statusCode).toBe(400);
      const refused = await call(an, 'GET', `/queries/${query.id}/runnable?group=${CREDIT_UNIT}`);
      expect(refused.statusCode).toBe(403);
      // No Permission makes it theirs, so the web app does not renew their Access Token for it.
      expect(refused.json()).toEqual({ error: 'forbidden', message: 'Runnable by works out a Group you are in or manage.' });
      expect((await call(an, 'GET', `/queries/${query.id}/runnable?group=nowhere`)).statusCode).toBe(404);
      expect((await call(karel, 'GET', `/queries/${query.id}/runnable?group=${AN_UNIT}`)).statusCode).toBe(404);
      runnersOf = () => undefined;
      expect((await call(an, 'GET', `/queries/${query.id}/runnable?group=${AN_UNIT}`)).statusCode).toBe(404);
    });

    it('works out a Group its User manages without being in it, and every Group for the Data Team (DEC-UX-462)', async () => {
      const query = await make('Runnable by a manager');
      runnersOf = (group) => (group === CREDIT_UNIT ? { group: { id: CREDIT_UNIT, name: 'Credit leads team' }, members: [{ id: 'p-1', name: 'Piet', sources: [{ started: true, sight: cleared('view') }] }] } : undefined);
      const of = (who: string) => call(who, 'GET', `/queries/${query.id}/runnable?group=${CREDIT_UNIT}`);
      expect((await of(an)).statusCode).toBe(403);
      // An is in the Group that manages it, as identity tells from their own Access Token.
      managers.add(`${CREDIT_UNIT} ${an}`);
      expect((await of(an)).json()).toMatchObject({ group: { id: CREDIT_UNIT }, members: 1, can: ['Piet'], cannot: [], lowering: null });
      managers.delete(`${CREDIT_UNIT} ${an}`);
      // The Data Team works out every Group, whether they are in it or not, as `.datateam` reaches.
      expect((await of(dataTeam)).json()).toMatchObject({ group: { id: CREDIT_UNIT }, can: ['Piet'] });
      runnersOf = () => undefined;
    });

    it('shows the rows of a run of before only to who gets now what it asked (FR-SR-87, DEC-SR-54)', async () => {
      const query = await make('Rows of before');
      const ran = (await call(an, 'POST', `/queries/${query.id}/runs`, { sql: reading })).json().run;
      expect((await call(an, 'GET', `/runs/${ran.ref}/rows?page=1`)).statusCode).toBe(200);
      sights.set(`${WEEKLY.id} ${an}`, cleared('hashed'));
      const refused = await call(an, 'GET', `/runs/${ran.ref}/rows?page=1`);
      expect(refused.statusCode).toBe(403);
      expect(refused.json()).toMatchObject({ error: 'not_cleared', problems: [{ kind: 'clearance', field: 'lead_source', asked: 'view', gets: 'hashed' }] });
      // The list of runs says it too, for every run of theirs, with the same why (FR-SR-87, TR-SR-67).
      const masked = [{ name: 'weekly_lead_volume', resource: WEEKLY.id, rows: [], fields: [{ field: 'week_start', form: 'view' }, { field: 'lead_source', form: 'hashed' }] }];
      expect((await call(an, 'PATCH', `/queries/${query.id}`, { sources: masked })).statusCode).toBe(200);
      expect((await call(an, 'POST', `/queries/${query.id}/runs`, { sql: reading })).statusCode).toBe(201);
      const listed = (await call(an, 'GET', `/queries/${query.id}/runs`)).json().runs as { number: number; notCleared: { field: string; asked: string; gets: string }[] | null }[];
      expect(listed.map((run) => [run.number, run.notCleared && run.notCleared.map((one) => `${one.field} ${one.asked} ${one.gets}`)])).toEqual([
        [2, null],
        [1, ['lead_source view hashed']],
      ]);
      // Once their Clearances give it again, its rows show, and the list says nothing.
      sights.delete(`${WEEKLY.id} ${an}`);
      expect((await call(an, 'GET', `/queries/${query.id}/runs`)).json().runs.map((run: { notCleared: unknown }) => run.notCleared)).toEqual([null, null]);
    });

    it('reads a Parameter and a day counted from today in a Filter as their values of each run, for the check and the run alike (DEC-SR-62)', async () => {
      const query = await make('Leads of one channel');
      const channel = (value: string) => ({ name: 'channel', kind: 'choice', value, list: ['Form', 'Phone'] });
      // lead_source is the Parameter @channel; week_start on or after 28 days ago.
      const filtered = [
        {
          name: 'weekly_lead_volume',
          resource: WEEKLY.id,
          rows: [
            { field: 'lead_source', operator: 'eq', values: [{ parameter: 'channel' }] },
            { field: 'week_start', operator: 'ge', values: [{ daysAgo: 28 }] },
          ],
          fields: [{ field: 'week_start', form: 'view' }, { field: 'lead_source', form: 'view' }],
        },
      ];
      expect((await call(an, 'PATCH', `/queries/${query.id}`, { sources: filtered })).json().query.sources).toEqual(filtered);
      // An's Clearances give lead_source as it is on the leads of the channel Form only, masked on the others.
      sights.set(`${WEEKLY.id} ${an}`, {
        resource: WEEKLY.id,
        fields: [
          { field: 'week_start', classification: 'common', rules: [{ kind: 'grant', rows: [], form: 'view', by: 'Everyone in Credit leads' }] },
          {
            field: 'lead_source',
            classification: 'personal-data',
            rules: [
              { kind: 'grant', rows: [{ field: 'lead_source', operator: 'eq', values: ['Form'] }], form: 'view', by: 'Forms for the Owner Unit' },
              { kind: 'grant', rows: [], form: 'masked', by: 'Sources for the Owner Unit' },
            ],
          },
        ],
        totals: [],
      });

      // With Form the check reads lead_source = 'Form', which An sees as it is: it runs. Not in the SQL, @channel is used all the same.
      const checked = (await call(an, 'POST', `/queries/${query.id}/preflight`, { sql: reading, parameters: [channel('Form')] })).json();
      expect(checked.preflight).toMatchObject({ runnable: true, problems: [], unused: [] });
      expect((await call(an, 'POST', `/queries/${query.id}/runs`, { sql: reading, parameters: [channel('Form')] })).statusCode).toBe(201);
      const sent = fake.runs.at(-1);
      expect(sent?.sql).toContain('  where lead_source = @_dh1_f1\n  and week_start >= @_dh1_f2\n)');
      // Every value a query parameter, the day 28 days before Saturday 12 December 2026 in Brussels.
      expect(sent?.options.parameters).toEqual([
        { name: '_dh1_f1', parameterType: { type: 'STRING' }, parameterValue: { value: 'Form' } },
        { name: '_dh1_f2', parameterType: { type: 'DATE' }, parameterValue: { value: '2026-11-14' } },
      ]);
      // The run keeps the plain values it ran with.
      const kept = await database.db.selectFrom('runs').select(['sources']).where('queryId', '=', query.id).executeTakeFirstOrThrow();
      expect(kept.sources).toEqual([{ ...filtered[0], rows: [{ field: 'lead_source', operator: 'eq', values: ['Form'] }, { field: 'week_start', operator: 'ge', values: ['2026-11-14'] }] }]);

      // With Phone the same check reads lead_source = 'Phone', which An gets masked: it does not run.
      const phone = (await call(an, 'POST', `/queries/${query.id}/preflight`, { sql: reading, parameters: [channel('Phone')] })).json();
      expect(phone.preflight).toMatchObject({ runnable: false, problems: [{ kind: 'clearance', field: 'lead_source', asked: 'view', gets: 'masked' }] });

      // Show SQL and Runnable by use the values the query has now: Phone, and today a day later.
      clock = new Date('2026-12-13T09:30:00Z');
      try {
        expect((await call(an, 'GET', `/queries/${query.id}/sql`)).json()).toMatchObject({ error: 'not_runnable', problems: [{ kind: 'clearance', field: 'lead_source', gets: 'masked' }] });
        expect((await call(an, 'POST', `/queries/${query.id}/preflight`, { sql: reading, parameters: [channel('Form')] })).json().preflight.runnable).toBe(true);
        expect((await call(an, 'GET', `/queries/${query.id}/sql`)).json().parameters).toEqual([
          { name: '_dh1_f1', parameterType: { type: 'STRING' }, parameterValue: { value: 'Form' } },
          { name: '_dh1_f2', parameterType: { type: 'DATE' }, parameterValue: { value: '2026-11-15' } },
        ]);
        const sight = sights.get(`${WEEKLY.id} ${an}`) as Sight;
        runnersOf = (group) => (group === AN_UNIT ? { group: { id: AN_UNIT, name: 'Sales BE' }, members: [{ id: 'p-1', name: 'A colleague', sources: [{ started: true, sight }] }] } : undefined);
        expect((await call(an, 'GET', `/queries/${query.id}/runnable?group=${AN_UNIT}`)).json()).toMatchObject({ can: ['A colleague'], cannot: [] });
        await call(an, 'POST', `/queries/${query.id}/preflight`, { sql: reading, parameters: [channel('Phone')] });
        expect((await call(an, 'GET', `/queries/${query.id}/runnable?group=${AN_UNIT}`)).json()).toMatchObject({ can: [], cannot: [{ name: 'A colleague', shortfalls: [{ field: 'lead_source', asked: 'view', gets: 'masked' }] }] });
      } finally {
        clock = new Date('2026-12-12T09:30:00Z');
      }
    });

    it('does not run while a condition of a Filter names a Parameter the query no longer has, and says which (DEC-SR-62)', async () => {
      const query = await make('Leads of a channel gone');
      const filtered = [{ name: 'weekly_lead_volume', resource: WEEKLY.id, rows: [{ field: 'lead_source', operator: 'eq', values: [{ parameter: 'channel' }] }], fields: [{ field: 'week_start', form: 'view' }, { field: 'lead_source', form: 'view' }] }];
      expect((await call(an, 'PATCH', `/queries/${query.id}`, { sources: filtered })).statusCode).toBe(200);
      const gone = { kind: 'filter', resource: { id: WEEKLY.id, displayName: 'Weekly lead volume' }, source: 'weekly_lead_volume', field: 'lead_source', reason: 'parameterGone', parameter: 'channel' };
      expect((await call(an, 'POST', `/queries/${query.id}/preflight`, { sql: reading, parameters: [] })).json().preflight).toMatchObject({ runnable: false, problems: [gone] });
      const ran = fake.runs.length;
      expect((await call(an, 'POST', `/queries/${query.id}/runs`, { sql: reading, parameters: [] })).statusCode).toBe(409);
      expect(fake.runs).toHaveLength(ran);
      expect((await call(an, 'GET', `/queries/${query.id}/sql`)).json()).toMatchObject({ error: 'not_runnable', problems: [gone] });
      // A Parameter that holds a function is no value for a Filter.
      const fn = { name: 'channel', kind: 'text', value: "CONCAT('Fo', 'rm')" };
      expect((await call(an, 'POST', `/queries/${query.id}/preflight`, { sql: reading, parameters: [fn] })).json().preflight.problems).toEqual([{ ...gone, reason: 'parameterFunction' }]);
      // Nor is a condition the Filter cannot read: refused as it is sent.
      const bad = [{ ...filtered[0], rows: [{ field: 'lead_source', operator: 'eq', values: [{ parameter: '@channel' }] }] }];
      expect((await call(an, 'PATCH', `/queries/${query.id}`, { sources: bad })).statusCode).toBe(400);
    });

    it('runs a Lens through the Source CTEs it keeps, written for whoever runs it (FR-SR-79, DEC-SR-56)', async () => {
      const query = await make('Weeks and sources');
      const made = await call(an, 'POST', '/lenses', { queryId: query.id, collectionId: AN_WORK, name: 'Weeks and sources' });
      expect(made.statusCode).toBe(201);
      const lens = made.json().lens.id as string;
      expect((await call(an, 'POST', `/lenses/${lens}/runs`, {})).statusCode).toBe(201);
      expect(fake.runs.at(-1)?.sql).toContain(`with weekly_lead_volume as (\n  select\n    week_start,\n    lead_source\n  from \`${WEEKLY.fullName}\`\n)\n-- Your SQL\n${reading}`);
      // Who gets less than it asks does not run it, and it is not Broken for anyone else.
      sights.set(`${WEEKLY.id} ${an}`, cleared('masked'));
      const refused = await call(an, 'POST', `/lenses/${lens}/runs`, {});
      expect(refused.statusCode).toBe(409);
      expect(refused.json()).toMatchObject({ preflight: { runnable: false, problems: [{ kind: 'clearance', field: 'lead_source', gets: 'masked' }] } });
      expect((await database.db.selectFrom('lenses').select('broken').where('id', '=', lens).executeTakeFirstOrThrow()).broken).toBeNull();
    });

    it('migrates down and up again (0018-source-ctes)', async () => {
      const migration = migrations['0018-source-ctes'];
      const other = `query_sources_${randomBytes(4).toString('hex')}`;
      const db = createDatabase<unknown>({ connectionString: url }, other);
      try {
        await migrate({ db: db.db, schema: other, migrations, serviceUser: 'postgres' });
        const columns = async () =>
          (await sql<{ tableName: string }>`select table_name from information_schema.columns where table_schema = ${other} and column_name = 'sources' order by table_name`.execute(db.db)).rows.map((row) => row.tableName);
        expect(await columns()).toEqual(['lens_versions', 'lenses', 'queries', 'runs']);
        await migration!.down!(db.db);
        expect(await columns()).toEqual([]);
        await migration!.up(db.db);
        expect(await columns()).toEqual(['lens_versions', 'lenses', 'queries', 'runs']);
      } finally {
        await sql`drop schema if exists ${sql.id(other)} cascade`.execute(db.db);
        await db.close();
      }
    });
  });

  describe('the Preview once Clearance started: the whole table for its Owner Unit and the Data Team, its Source CTE for a colleague (DEC-SR-60)', () => {
    type Granted = 'view' | 'masked' | 'hashed';
    const grant = (field: string, form: Granted) => ({ field, classification: form === 'view' ? 'common' : 'personal-data', rules: [{ kind: 'grant' as const, rows: [], form, by: 'Sources for sales' }] });
    const sightOf = (week: Granted, source: Granted | null): Sight => ({
      resource: WEEKLY.id,
      fields: [grant('week_start', week), source ? grant('lead_source', source) : { field: 'lead_source', classification: 'personal-data', rules: [] }],
      totals: [],
    });
    const wholeTable = `select \`week_start\`, \`lead_source\`\nfrom \`${WEEKLY.key}\`\nwhere \`week_start\` >= DATE '2026-10-19'\n  and \`lead_source\` = @lead_source\norder by \`week_start\` desc\nlimit 1000`;

    afterEach(() => {
      sights.clear();
    });

    it('shows a colleague a masked field masked, and its Owner Unit and the Data Team every field as it is', async () => {
      sights.set(`${WEEKLY.id} ${karel}`, sightOf('view', 'masked'));
      // Its window on week_start, which Karel gets as it is; no choice by lead_source, which they get masked.
      // The head of lead_source names its form (DEC-UX-466).
      expect((await call(karel, 'POST', `/resources/${WEEKLY.id}/preview/choices`, { window: 1 })).json()).toEqual({
        window: { field: 'week_start', unit: 'day', from: '2026-10-19', window: 1 },
        choices: [],
        forms: { lead_source: 'masked' },
        noWindow: null,
        nothing: null,
      });
      expect((await call(karel, 'POST', `/resources/${WEEKLY.id}/preview/runs`, { window: 1, values: { lead_source: 'app' } })).statusCode).toBe(400);
      const ran = await call(karel, 'POST', `/resources/${WEEKLY.id}/preview/runs`, { window: 1 });
      expect(ran.statusCode).toBe(201);
      const sent = fake.runs.at(-1)?.sql ?? '';
      expect(sent).toContain('with weekly_lead_volume as (\n  select\n    week_start,\n    if(lead_source is null, null, if(regexp_extract(cast(lead_source as string)');
      expect(sent).toMatch(/ as lead_source\n {2}from `immoscoop-dataplatform\.dbt_prod_stacks\.weekly_lead_volume`\n\)\n-- Your SQL\nselect `week_start`, `lead_source`\nfrom weekly_lead_volume\nwhere `week_start` >= DATE '2026-10-19'\norder by `week_start` desc\nlimit 1000$/);
      // Its run keeps what it asked, so that its rows show only while Karel gets that (FR-SR-87).
      const ref = ran.json().run.ref as string;
      expect((await database.db.selectFrom('runs').select('sources').where('queryRef', '=', ref).executeTakeFirstOrThrow()).sources).toEqual([
        { name: 'weekly_lead_volume', resource: WEEKLY.id, rows: [], fields: [{ field: 'week_start', form: 'view' }, { field: 'lead_source', form: 'masked' }] },
      ]);
      expect((await call(karel, 'GET', `/runs/${ref}/rows?page=1`)).statusCode).toBe(200);
      sights.set(`${WEEKLY.id} ${karel}`, sightOf('view', null));
      expect((await call(karel, 'GET', `/runs/${ref}/rows?page=1`)).json()).toMatchObject({ error: 'not_cleared', problems: [{ kind: 'clearance', field: 'lead_source', asked: 'masked', gets: 'none' }] });

      // Its Owner Unit, Mia, and the Data Team read the whole table, every field as it is, whatever their own Sight.
      for (const who of [mia, dataTeam]) {
        sights.set(`${WEEKLY.id} ${who}`, sightOf('view', 'masked'));
        expect((await call(who, 'POST', `/resources/${WEEKLY.id}/preview/runs`, { window: 1, values: { lead_source: 'app' } })).statusCode).toBe(201);
        expect(fake.runs.at(-1)?.sql).toBe(wholeTable);
      }
    });

    it('reads without a window where a colleague does not get its partition column as it is, and lets them choose by a field they get so', async () => {
      sights.set(`${WEEKLY.id} ${karel}`, sightOf('hashed', 'view'));
      // One line says why it has no window: Karel gets week_start hashed (DEC-SR-64, DEC-UX-466).
      expect((await call(karel, 'POST', `/resources/${WEEKLY.id}/preview/choices`, { window: 4 })).json()).toEqual({
        window: null,
        choices: [{ field: 'lead_source', dataType: 'STRING', role: 'cluster', kind: 'choice', values: ['app', 'website'] }],
        forms: { week_start: 'hashed' },
        noWindow: { field: 'week_start', form: 'hashed' },
        nothing: null,
      });
      // The values of the choice come from its Source CTE too: from the rows Karel sees.
      expect(fake.runs.at(-1)?.sql).toMatch(/-- Your SQL\nselect array_agg\(distinct `lead_source`.*\nfrom weekly_lead_volume$/);
      expect((await call(karel, 'POST', `/resources/${WEEKLY.id}/preview/runs`, { window: 4, values: { lead_source: 'app' } })).statusCode).toBe(201);
      expect(fake.runs.at(-1)?.sql).toMatch(/@clearance_hash_key/);
      expect(fake.runs.at(-1)?.sql).toMatch(/-- Your SQL\nselect `week_start`, `lead_source`\nfrom weekly_lead_volume\nwhere `lead_source` = @lead_source\nlimit 1000$/);
    });

    it('filters a colleague\'s Preview on a pseudo-column of the partitioning, which comes as it is (DEC-SR-59 (3))', async () => {
      const before = visible.get(karel);
      visible.set(karel, [...(before ?? []), EVENTS.id]);
      try {
        // A TIMESTAMP, counted back from today where BigQuery does not tell its partitions.
        sights.set(`${EVENTS.id} ${karel}`, { ...sightOf('view', 'masked'), resource: EVENTS.id });
        expect((await call(karel, 'POST', `/resources/${EVENTS.id}/preview/runs`, { window: 1 })).statusCode).toBe(201);
        expect(fake.runs.at(-1)?.sql).toMatch(
          /\n {4}_PARTITIONTIME\n {2}from `immoscoop-dataplatform\.dbt_prod_stacks\.lead_events`\n\)\n-- Your SQL\nselect `week_start`, `lead_source`\nfrom lead_events\nwhere `_PARTITIONTIME` >= timestamp\(date_sub\(current_date\(\), interval 1 DAY\)\)\norder by `_PARTITIONTIME` desc\nlimit 1000$/,
        );
      } finally {
        visible.set(karel, before ?? []);
      }
    });

    it('has nothing to show a colleague who sees a Resource in totals only, and says so before anything runs', async () => {
      const totals = (field: string) => ({ field, classification: 'common', rules: [{ kind: 'ceiling' as const, rows: [], form: 'totals' as const, by: 'Counts for marketing' }] });
      sights.set(`${WEEKLY.id} ${karel}`, {
        resource: WEEKLY.id,
        fields: [totals('week_start'), totals('lead_source')],
        totals: [{ rows: [], k: 5, groupBy: ['lead_source'], measures: [{ field: 'week_start', measure: 'count' }], filterOn: [], by: 'Counts for marketing' }],
      });
      const ran = fake.runs.length;
      // It says so: in totals only, with the smallest group and the Clearance of each line (DEC-UX-466).
      expect((await call(karel, 'POST', `/resources/${WEEKLY.id}/preview/choices`, { window: 4 })).json()).toEqual({
        window: null,
        choices: [],
        forms: {},
        noWindow: null,
        nothing: { reason: 'totals', totals: [{ k: 5, by: 'Counts for marketing' }] },
      });
      const checked = (await call(karel, 'POST', `/resources/${WEEKLY.id}/preview/preflight`, { window: 4 })).json();
      expect(checked.preflight).toMatchObject({
        runnable: false,
        bytes: null,
        problems: [{ kind: 'clearance', resource: { id: WEEKLY.id, displayName: 'Weekly lead volume' }, source: 'weekly_lead_volume', reason: 'totals', field: null, asked: null, gets: 'totals', started: true }],
      });
      expect(JSON.stringify(checked.preflight)).not.toMatch(/lead_source|week_start/);
      expect((await call(karel, 'POST', `/resources/${WEEKLY.id}/preview/runs`, { window: 4 })).json()).toMatchObject({ error: 'not_runnable', preflight: { runnable: false } });
      expect((await call(karel, 'POST', `/resources/${WEEKLY.id}/preview/requests`, { window: 4, text: 'Please' })).statusCode).toBe(409);
      expect(fake.runs).toHaveLength(ran);
    });

    it('says to a colleague who gets no field of a Resource that there is none, and nothing to its Owner Unit (OP-UX-196)', async () => {
      sights.set(`${WEEKLY.id} ${karel}`, { resource: WEEKLY.id, fields: [{ field: 'week_start', classification: 'common', rules: [] }, { field: 'lead_source', classification: 'personal-data', rules: [] }], totals: [] });
      expect((await call(karel, 'POST', `/resources/${WEEKLY.id}/preview/choices`, { window: 4 })).json()).toEqual({ window: null, choices: [], forms: {}, noWindow: null, nothing: { reason: 'none' } });
      sights.set(`${WEEKLY.id} ${mia}`, sightOf('hashed', 'masked'));
      expect((await call(mia, 'POST', `/resources/${WEEKLY.id}/preview/choices`, { window: 4 })).json()).toMatchObject({ window: { field: 'week_start' }, forms: {}, noWindow: null, nothing: null });
    });
  });
});
