import { describe, expect, it } from 'vitest';
import { type BigQuery, BigQueryRefused, type DryRun, type QueryParameter } from './bigquery.js';
import type { QueryResource } from './catalogue.js';
import type { Parameter } from './parameters.js';
import { billedAtMost, createBeneath, preflight, rangeOf, type ResourceOfQuery, sound } from './preflight.js';

const PROJECT = 'immoscoop-dataplatform';
const thresholds = { approve: 100_000_000, request: 1_000_000_000 };

const resource = (name: string, extra: Partial<QueryResource> = {}): QueryResource => ({
  id: `00000000-0000-4000-8000-00000000000${name.length}`,
  key: `${PROJECT}.dbt_prod_stacks.${name}`,
  fullName: `${PROJECT}.dbt_prod_stacks.${name}`,
  displayName: name,
  collectionId: 'c1',
  level: 3,
  deprecated: false,
  published: true,
  partition: null,
  clusterBy: [],
  partitionFilter: 'none',
  fields: [],
  keyFields: [],
  leftOut: [],
  hasHiddenFields: false,
  canHideFields: false,
  through: null,
  ...extra,
});

const weekly = resource('weekly_lead_volume', { partition: { field: 'week_start', unit: 'day' } });
const sources = resource('lead_sources');
const of = (...resources: QueryResource[]): ResourceOfQuery[] => resources.map((entry) => ({ named: { id: entry.id, key: entry.key, displayName: entry.displayName }, resource: entry }));

/** A BigQuery that answers dry runs from a table of answers, by the SQL, and remembers what it was asked. */
function fakeBigQuery(answer: (sql: string) => DryRun | Error): BigQuery & { asked: string[]; values: QueryParameter[][] } {
  const asked: string[] = [];
  const values: QueryParameter[][] = [];
  return {
    asked,
    values,
    async dryRun(sql, parameters = []) {
      asked.push(sql);
      values.push(parameters);
      const result = answer(sql);
      if (result instanceof Error) throw result;
      return result;
    },
    run: () => Promise.reject(new Error('not in this test')),
    page: () => Promise.reject(new Error('not in this test')),
    table: () => Promise.reject(new Error('not in this test')),
    describe: () => Promise.reject(new Error('not in this test')),
    partitions: () => Promise.reject(new Error('not in this test')),
    firstPartition: () => Promise.reject(new Error('not in this test')),
    lowestDay: () => Promise.reject(new Error('not in this test')),
  };
}

const dry = (bytes: number, referencedTables: string[], statementType = 'SELECT'): DryRun => ({ bytes, referencedTables, statementType, partitions: null });

async function check(sql: string, resources: ResourceOfQuery[], bigquery: BigQuery, parameters: Parameter[] = []) {
  return preflight(sql, resources, { bigquery, beneath: createBeneath(bigquery), project: PROJECT, thresholds }, parameters);
}

describe('the range of a query (DEC-SR-29)', () => {
  it('runs freely up to the first threshold, is approved up to the second, and goes to the Data Team above', () => {
    expect(rangeOf(100_000_000, thresholds)).toBe('free');
    expect(rangeOf(100_000_001, thresholds)).toBe('approve');
    expect(rangeOf(1_000_000_000, thresholds)).toBe('approve');
    expect(rangeOf(1_000_000_001, thresholds)).toBe('request');
  });

  it('is approved above the second too, for a User who approves any run themselves; billed a little above the Pre-flight (DEC-PL-12)', () => {
    const own = { ...thresholds, above: 'approve' as const };
    expect(rangeOf(1_000_000_001, own)).toBe('approve');
    expect(rangeOf(100_000_000, own)).toBe('free');
    expect(billedAtMost(4_800_000_000, own, true)).toBe(5_280_000_000);
    expect(billedAtMost(4_800_000_000, own, false)).toBe(own.request);
    expect(billedAtMost(500_000_000, own, true)).toBe(own.request);
  });

  it('above the second, cannot run for a User whose Permission group sends nothing to the Data Team, though its SQL is sound (runs.ranges)', async () => {
    const sql = `select * from \`${weekly.key}\` where week_start >= '2026-10-01'`;
    const bigquery = fakeBigQuery(() => dry(4_800_000_000, [weekly.key]));
    const refuse = await preflight(sql, of(weekly), { bigquery, beneath: createBeneath(bigquery), project: PROJECT, thresholds: { ...thresholds, above: 'refuse' } });
    expect(refuse).toMatchObject({ runnable: false, range: 'request', thresholds: { above: 'refuse' }, problems: [{ kind: 'tooLarge', bytes: 4_800_000_000, limit: 1_000_000_000 }] });
    expect(sound(refuse)).toBe(true);
    const request = await check(sql, of(weekly), bigquery);
    expect(request).toMatchObject({ runnable: true, range: 'request', thresholds: { above: 'request' }, problems: [] });
  });
});

describe('the Pre-flight of a query', () => {
  it('reads its own Resources: what it reads, its range, and no problem', async () => {
    const bigquery = fakeBigQuery(() => dry(80_000_000, [weekly.key, sources.key]));
    const result = await check(
      `select * from \`${weekly.key}\` join dbt_prod_stacks.lead_sources using (lead_source) where week_start >= '2026-10-01'`,
      of(weekly, sources),
      bigquery,
    );
    expect(result).toMatchObject({ runnable: true, bytes: 80_000_000, range: 'free', problems: [], warnings: [] });
  });

  it('knows a Resource written in its own case, as BigQuery names it, and asks BigQuery for that name', async () => {
    const state = resource('mrt_immoscoop__leadsource__state', { fullName: `${PROJECT}.dbt_prod_stacks.mrt_immoscoop__leadSource__state` });
    const bigquery = fakeBigQuery(() => dry(1_000, [state.fullName]));
    const result = await check(`select * from \`${state.fullName}\``, of(state), bigquery);
    expect(result).toMatchObject({ runnable: true, problems: [] });
    expect(bigquery.asked).toContain(`select * from \`${state.fullName}\``);
  });

  it('asks BigQuery for a Resource written in lower case by its own name, as BigQuery names are case-sensitive (DEC-SR-44)', async () => {
    const state = resource('mrt_immoscoop__leadsource__state', { fullName: `${PROJECT}.dbt_prod_stacks.mrt_immoscoop__leadSource__state` });
    const bigquery = fakeBigQuery(() => dry(1_000, [state.fullName]));
    const result = await check(`select * from \`${state.key}\` limit 10`, of(state), bigquery);
    expect(result).toMatchObject({ runnable: true, problems: [] });
    expect(bigquery.asked).toContain(`select * from \`${state.fullName}\` limit 10`);
    expect(bigquery.asked.some((sql) => sql.includes(state.key))).toBe(false);
  });

  it('refuses a table that is not one of its Resources, where it stands, without asking BigQuery (DEC-UX-73)', async () => {
    const bigquery = fakeBigQuery(() => dry(1, []));
    const sql = `select * from \`${weekly.key}\` where week_start > '2026-01-01' and lead_source in (select x from \`${PROJECT}.dbt_prod_stacks.partner_contracts\`)`;
    const result = await check(sql, of(weekly), bigquery);
    expect(result.runnable).toBe(false);
    expect(result.problems).toEqual([{ kind: 'outside', name: `${PROJECT}.dbt_prod_stacks.partner_contracts`, start: sql.indexOf('`immoscoop-dataplatform.dbt_prod_stacks.partner'), end: sql.length - 1 }]);
    expect(bigquery.asked).toEqual([]);
  });

  it('refuses a table function and a table of another project written without one', async () => {
    const bigquery = fakeBigQuery(() => dry(1, []));
    const result = await check("select * from external_query('connection', 'select 1')", of(weekly), bigquery);
    expect(result.problems).toMatchObject([{ kind: 'outside', name: 'external_query' }]);
    const other = resource('leads', { key: 'other-project.dbt_prod_stacks.leads' });
    expect((await check('select * from dbt_prod_stacks.leads', of(other), bigquery)).problems).toMatchObject([{ kind: 'outside', name: 'dbt_prod_stacks.leads' }]);
  });

  it('refuses what BigQuery reads beyond its Resources and the tables beneath them, though the SQL names none', async () => {
    const view = resource('weekly_view');
    const bigquery = fakeBigQuery((sql) =>
      sql === `select * from \`${view.key}\`` ? dry(0, [`${PROJECT}.dbt_prod.leads`]) : dry(10, [`${PROJECT}.dbt_prod.leads`, `${PROJECT}.secret.board_minutes`]),
    );
    const result = await check(`select * from \`${view.key}\` as v`, of(view), bigquery);
    expect(result.problems).toEqual([{ kind: 'outside', name: `${PROJECT}.secret.board_minutes`, start: null, end: null }]);
    // A view reads the tables beneath it: they are allowed.
    const allowed = fakeBigQuery(() => dry(10, [`${PROJECT}.dbt_prod.leads`]));
    expect((await check(`select * from \`${view.key}\``, of(view), allowed)).runnable).toBe(true);
  });

  it('only reads: a change or a script is refused (TR-SR-15)', async () => {
    const bigquery = fakeBigQuery(() => dry(0, [], 'SCRIPT'));
    expect((await check(`select * from \`${sources.key}\`; select 1`, of(sources), bigquery)).problems).toEqual([{ kind: 'notSelect', statementType: 'SCRIPT' }]);
  });

  it('says what BigQuery refused, in its words', async () => {
    const bigquery = fakeBigQuery(() => new BigQueryRefused('Unrecognized name: lead_sorce at [1:8]'));
    expect((await check(`select lead_sorce from \`${sources.key}\``, of(sources), bigquery)).problems).toEqual([{ kind: 'invalid', message: 'Unrecognized name: lead_sorce at [1:8]' }]);
  });

  it('warns without a filter on the partition column, and refuses where the Resource requires one (FR-SR-40, DEC-SR-35)', async () => {
    const bigquery = fakeBigQuery(() => dry(500_000_000, [weekly.key]));
    const warned = await check(`select * from \`${weekly.key}\``, of(weekly), bigquery);
    expect(warned).toMatchObject({ runnable: true, range: 'approve', warnings: [{ kind: 'noPartitionFilter', column: 'week_start', resource: { displayName: 'weekly_lead_volume' } }] });
    // With the SQL that adds it, on its recent partitions, and what that reads.
    expect(warned.warnings[0]?.fix).toBe(`select * from \`${weekly.key}\`\nwhere week_start >= date_sub(current_date(), interval 28 day)`);
    expect(warned.warnings[0]?.bytesWithFilter).toBe(500_000_000);

    const required = { ...weekly, partitionFilter: 'dataHub' as const };
    const refused = await check(`select * from \`${weekly.key}\``, of(required), bigquery);
    expect(refused).toMatchObject({ runnable: false, problems: [{ kind: 'filterRequired', column: 'week_start' }], warnings: [] });
    // The numbers still show, next to why it cannot run.
    expect(refused.bytes).toBe(500_000_000);
  });

  it('turns the refusal of BigQuery for a missing partition filter into the same problem', async () => {
    const bigquery = fakeBigQuery(
      () => new BigQueryRefused(`Cannot query over table '${PROJECT}.dbt_prod_stacks.weekly_lead_volume' without a filter over column(s) 'week_start' that can be used for partition elimination`),
    );
    const result = await check(`select * from \`${weekly.key}\``, of({ ...weekly, partitionFilter: 'bigQuery' }), bigquery);
    expect(result.problems).toMatchObject([{ kind: 'filterRequired', column: 'week_start', resource: { id: weekly.id } }]);
  });

  it('cannot run with a Resource the User may no longer see, nor with nothing written', async () => {
    const bigquery = fakeBigQuery(() => dry(1, [sources.key]));
    const hidden: ResourceOfQuery[] = [{ named: { id: weekly.id, key: weekly.key, displayName: 'Weekly' }, resource: null }, ...of(sources)];
    const result = await check(`select * from \`${sources.key}\``, hidden, bigquery);
    expect(result.problems).toEqual([{ kind: 'notVisible', resource: { id: weekly.id, displayName: 'Weekly' } }]);
    expect((await check('  ', of(sources), bigquery)).problems).toEqual([{ kind: 'empty' }]);
  });
});

describe('the Pre-flight of a query with Parameters (DEC-UX-71, DEC-UX-118)', () => {
  const typed = resource('weekly_lead_volume', {
    partition: { field: 'week_start', unit: 'day' },
    fields: [
      { name: 'week_start', dataType: 'DATE', description: '', businessDescription: '' },
      { name: 'lead_channel', dataType: 'STRING', description: '', businessDescription: '' },
    ],
  });
  const dateFrom: Parameter = { name: 'dateFrom', kind: 'date', value: 'DATE_TRUNC(CURRENT_DATE(), YEAR)' };
  const channel: Parameter = { name: 'leadChannel', kind: 'choice', value: 'Form', list: ['Form', 'Phone'] };

  it('checks the SQL with its functions in it, and sends its values apart', async () => {
    const bigquery = fakeBigQuery(() => dry(84_000_000, [typed.key]));
    const result = await check(`select * from \`${typed.key}\` where week_start >= @dateFrom and lead_channel = @leadChannel`, of(typed), bigquery, [dateFrom, channel, { name: 'spare', kind: 'number', value: '3' }]);
    expect(result).toMatchObject({ runnable: true, range: 'free', problems: [], unused: ['spare'] });
    const asked = bigquery.asked.indexOf(`select * from \`${typed.key}\` where week_start >= (DATE_TRUNC(CURRENT_DATE(), YEAR)) and lead_channel = @leadChannel`);
    expect(asked).toBeGreaterThanOrEqual(0);
    expect(bigquery.values[asked]).toEqual([{ name: 'leadChannel', parameterType: { type: 'STRING' }, parameterValue: { value: 'Form' } }]);
  });

  it('cannot run with an @name that is not a Parameter, and suggests its kind from the column it is compared with', async () => {
    const bigquery = fakeBigQuery(() => dry(1, [typed.key]));
    const sql = `select * from \`${typed.key}\` where week_start >= @dateFrom and lead_channel = @leadChannel and x = @other`;
    const result = await check(sql, of(typed), bigquery, [dateFrom]);
    expect(result.runnable).toBe(false);
    expect(result.problems).toEqual([
      { kind: 'undefinedParameter', name: 'leadChannel', start: sql.indexOf('@leadChannel'), end: sql.indexOf('@leadChannel') + 12, suggestedKind: 'choice' },
      { kind: 'undefinedParameter', name: 'other', start: sql.indexOf('@other'), end: sql.length, suggestedKind: null },
    ]);
    expect(bigquery.asked).toEqual([]);
  });

  it('refuses a table in a function of a Parameter, where its @name stands', async () => {
    const bigquery = fakeBigQuery(() => dry(1, []));
    const sneaky: Parameter = { name: 'dateFrom', kind: 'date', value: `(select max(day) from \`${PROJECT}.secret.board_minutes\`)` };
    const sql = `select * from \`${typed.key}\` where week_start >= @dateFrom`;
    const result = await check(sql, of(typed), bigquery, [sneaky]);
    expect(result.problems).toEqual([{ kind: 'outside', name: `${PROJECT}.secret.board_minutes`, start: sql.indexOf('@dateFrom'), end: sql.length }]);
  });

  it('keeps the @names in the SQL that adds a partition filter', async () => {
    const bigquery = fakeBigQuery(() => dry(500_000_000, [typed.key]));
    const result = await check(`select * from \`${typed.key}\` where lead_channel = @leadChannel`, of(typed), bigquery, [channel]);
    expect(result.warnings[0]?.fix).toBe(`select * from \`${typed.key}\` where week_start >= date_sub(current_date(), interval 28 day) and lead_channel = @leadChannel`);
  });
});

describe('the tables beneath a Resource', () => {
  it('are asked of BigQuery once in a while, and with a filter where the table requires one', async () => {
    let now = 0;
    const bigquery = fakeBigQuery((sql) =>
      sql.endsWith('`') ? new BigQueryRefused("Cannot query over table 't' without a filter over column(s) 'week_start'") : dry(0, [`${PROJECT}.dbt_prod.base`]),
    );
    const beneath = createBeneath(bigquery, 1000, () => now);
    expect(await beneath(weekly)).toEqual([weekly.key, `${PROJECT}.dbt_prod.base`]);
    expect(bigquery.asked).toEqual([`select * from \`${weekly.key}\``, `select * from \`${weekly.key}\` where week_start is null`]);
    await beneath(weekly);
    expect(bigquery.asked).toHaveLength(2);
    now = 2000;
    await beneath(weekly);
    expect(bigquery.asked).toHaveLength(4);
  });

  it('filter on the columns BigQuery names, when a view reads tables that require a filter it does not have itself (EC-SR-05)', async () => {
    const view = resource('listing_lead_events');
    const refused = (column: string) => new BigQueryRefused(`Cannot query over table 'p.atomic.t_${column}' without a filter over column(s) '${column}' that can be used for partition elimination`);
    const bigquery = fakeBigQuery((sql) =>
      sql.endsWith('`') ? refused('collectorDatetime') : sql.endsWith('collectorDatetime is null') ? refused('loadDate') : dry(0, [`${PROJECT}.atomic.initiate`, `${PROJECT}.atomic.create`]),
    );
    expect(await createBeneath(bigquery)(view)).toEqual([view.fullName, `${PROJECT}.atomic.initiate`, `${PROJECT}.atomic.create`]);
    expect(bigquery.asked).toEqual([
      `select * from \`${view.key}\``,
      `select * from \`${view.key}\` where collectorDatetime is null`,
      `select * from \`${view.key}\` where collectorDatetime is null and loadDate is null`,
    ]);
  });

  it('keep a query from running when BigQuery will not tell, as a problem of its Pre-flight and never an error (EC-SR-05)', async () => {
    const view = resource('listing_lead_events');
    const sql = `select * from \`${view.key}\` where date(collectorDatetime) > '2024-10-01'`;
    const bigquery = fakeBigQuery((asked) =>
      asked === sql ? dry(5_000_000, [`${PROJECT}.atomic.initiate`]) : new BigQueryRefused('Unrecognized name: collectorDatetime at [1:80]'),
    );
    const result = await check(sql, of(view), bigquery);
    expect(result.runnable).toBe(false);
    expect(result.problems).toEqual([{ kind: 'invalid', message: expect.stringContaining('Data Hub cannot tell which tables this query reads') }]);
  });
});

describe('the Pre-flight through the visible fields of a Resource (TR-SR-53)', () => {
  const fields = [
    { name: 'week_start', dataType: 'DATE', description: '', businessDescription: '' },
    { name: 'lead_source', dataType: 'STRING', description: '', businessDescription: '' },
    { name: 'phone', dataType: 'STRING', description: '', businessDescription: '', hidden: true },
  ];
  const partition = { field: 'week_start', unit: 'day' };
  /** Its Owner Unit reads the table itself; anyone else through its visible fields, and the columns left out of it. */
  const owned = resource('leads_with_phone', { partition, fields, leftOut: ['tags'], hasHiddenFields: true, canHideFields: true });
  const colleague = resource('leads_with_phone', { partition, fields: fields.slice(0, 2), leftOut: ['tags'], hasHiddenFields: true, through: ['week_start', 'lead_source', 'tags'] });
  const through = `(select week_start, lead_source, tags from \`${owned.fullName}\`)`;
  /** BigQuery, which does not find a column outside the subquery of the visible fields. */
  const bigquery = () => fakeBigQuery((sql) => (sql.includes(through) && /\bphone\b/.test(sql) ? new BigQueryRefused('Unrecognized name: phone at [1:8]') : dry(1_000, [owned.key])));

  it('dry-runs the query of a colleague through the visible fields, and looks beneath the Resource the same way', async () => {
    const asked = bigquery();
    const sql = `select week_start, lead_source from \`${owned.key}\` where week_start > '2026-01-01'`;
    const result = await check(sql, of(colleague), asked);
    expect(result).toMatchObject({ runnable: true, lensable: true, hiddenFields: [] });
    expect(asked.asked).toEqual([`select week_start, lead_source from ${through} leads_with_phone where week_start > '2026-01-01'`, `select * from ${through}`]);
    // A Hidden Field is not there for them: BigQuery does not find it.
    expect((await check(`select phone from \`${owned.key}\` where week_start > '2026-01-01'`, of(colleague), bigquery())).runnable).toBe(false);
  });

  it('runs the query of its Owner Unit on the table, and says which Hidden Fields keep it from being a Lens', async () => {
    const asked = bigquery();
    const sql = `select l.phone, lead_source from \`${owned.key}\` l -- not tags\nwhere week_start > '2026-01-01'`;
    const result = await check(sql, of(owned), asked);
    expect(result).toMatchObject({ runnable: true, lensable: false, hiddenFields: ['phone'] });
    expect(asked.asked[0]).toBe(sql);
    expect(asked.asked.at(-1)).toBe(`select l.phone, lead_source from ${through} l -- not tags\nwhere week_start > '2026-01-01'`);

    const fine = await check(`select lead_source from \`${owned.key}\` where week_start > '2026-01-01'`, of(owned), bigquery());
    expect(fine).toMatchObject({ runnable: true, lensable: true, hiddenFields: [] });
  });

  it('makes no dry run more for a Resource without Hidden Fields', async () => {
    const asked = bigquery();
    await check(`select week_start from \`${weekly.key}\` where week_start > '2026-01-01'`, of(weekly), asked);
    expect(asked.asked).toEqual([`select week_start from \`${weekly.key}\` where week_start > '2026-01-01'`, `select * from \`${weekly.key}\``]);
  });
});
