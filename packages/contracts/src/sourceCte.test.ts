import { describe, expect, it } from 'vitest';
import type { FieldSight, Form, Rule, Sight } from './clearance.js';
import type { Condition, FilterField } from './rowFilter.js';
import {
  askedForm,
  checkAsk,
  dayIn,
  daysBefore,
  type FilterCondition,
  type FilterParameter,
  formOnEveryRow,
  type GroupAsk,
  hashSql,
  isDate,
  lineAllows,
  maskSql,
  type MeasureAsk,
  parameterHolds,
  parametersIn,
  parseFilter,
  type PlainAsk,
  PERIODS,
  periodSql,
  pseudoColumnsOf,
  resolveAsk,
  resolveFilter,
  seenRows,
  type SourceAsk,
  standsOn,
  totalsFields,
  withFieldForm,
  worstForm,
  writeSourceCte,
} from './sourceCte.js';

// Credit leads, as a seller sees it. Placeholder names only.
const BE: Condition = { field: 'region', operator: 'eq', values: ['BE'] };
const NL: Condition = { field: 'region', operator: 'eq', values: ['NL'] };
const BENELUX: Condition = { field: 'region', operator: 'in', values: ['BE', 'NL', 'LU'] };

const rule = (kind: Rule['kind'], form: Form, rows: Condition[] = [], by = 'credit-leads.sales'): Rule => ({ kind, rows, form, by });
const field = (name: string, classification: string | null, ...rules: Rule[]): FieldSight => ({ field: name, classification, rules });
const sightOf = (...fields: FieldSight[]): Sight => ({ resource: 'r-leads', fields, totals: [] });

/** Sales: every field as it is, personal data masked, the phone of the Netherlands hashed. */
const sales = sightOf(
  field('lead_id', 'common', rule('grant', 'view')),
  field('region', 'common', rule('grant', 'view')),
  field('email', 'personal-data', rule('grant', 'masked')),
  field('phone', 'personal-data', rule('grant', 'view'), rule('ceiling', 'hashed', [NL], 'credit-leads.no-nl-phones')),
  field('notes', null),
);

const rows = (fields: SourceAsk['fields'], filter: Condition[] = []): PlainAsk => ({ name: 'leads', resource: 'r-leads', rows: filter, fields });

describe('reading conditions, never rows (DEC-SR-52)', () => {
  it('knows what holds on every row that meets the Filter', () => {
    expect(standsOn([BE], [])).toBe('always');
    expect(standsOn([BE], [BE])).toBe('always');
    expect(standsOn([BE], [BENELUX])).toBe('always');
    expect(standsOn([{ field: 'region', operator: 'in', values: ['BE', 'NL'] }], [BENELUX])).toBe('always');
    expect(standsOn([BENELUX], [BE])).toBe('maybe');
    expect(standsOn([BE], [NL])).toBe('never');
    expect(standsOn([BE], [{ field: 'region', operator: 'notIn', values: ['BE'] }])).toBe('never');
    expect(standsOn([], [BE])).toBe('maybe');
    expect(standsOn([{ field: 'city', operator: 'eq', values: ['Gent'] }], [BE])).toBe('maybe');
  });

  it('reads ranges and values that are none', () => {
    const year = (from: string, to: string): Condition => ({ field: 'day', operator: 'between', values: [from, to] });
    expect(standsOn([year('2026-03-01', '2026-03-31')], [year('2026-01-01', '2026-12-31')])).toBe('always');
    expect(standsOn([year('2025-01-01', '2025-12-31')], [year('2026-01-01', '2026-12-31')])).toBe('never');
    expect(standsOn([{ field: 'day', operator: 'eq', values: ['2026-05-01'] }], [{ field: 'day', operator: 'ge', values: ['2026-01-01'] }])).toBe('always');
    expect(standsOn([BE], [{ field: 'region', operator: 'notNull', values: [] }])).toBe('always');
    expect(standsOn([BE], [{ field: 'region', operator: 'isNull', values: [] }])).toBe('never');
    expect(standsOn([{ field: 'region', operator: 'isNull', values: [] }], [BE])).toBe('never');
  });

  it('gives the most open form a Source CTE may ask of a field, on every row its Filter reads (FR-SR-80)', () => {
    const phone = sales.fields.find((one) => one.field === 'phone') as FieldSight;
    expect(formOnEveryRow(phone, [], sales)).toEqual({ form: 'hashed', by: 'credit-leads.no-nl-phones' });
    expect(formOnEveryRow(phone, [BE], sales)).toEqual({ form: 'view', by: 'credit-leads.sales' });
    const two = sightOf(field('lead_id', 'common', rule('grant', 'view', [BE]), rule('grant', 'masked', [NL])), field('region', 'common', rule('grant', 'view', [BE]), rule('grant', 'view', [NL])));
    expect(formOnEveryRow(two.fields[0] as FieldSight, [], two).form).toBe('masked');
    expect(formOnEveryRow(two.fields[0] as FieldSight, [BE], two).form).toBe('view');
  });

  it('takes the most closed form a row may have: a grant only where sure, a ceiling wherever it may hold', () => {
    const phone = sales.fields.find((one) => one.field === 'phone') as FieldSight;
    expect(worstForm(phone, [BE])).toEqual({ form: 'view', by: 'credit-leads.sales' });
    expect(worstForm(phone, [])).toEqual({ form: 'hashed', by: 'credit-leads.no-nl-phones' });
    const onlyBelgium = field('lead_id', 'common', rule('grant', 'view', [BE]));
    expect(worstForm(onlyBelgium, [BE])).toEqual({ form: 'view', by: 'credit-leads.sales' });
    expect(worstForm(onlyBelgium, [BENELUX])).toEqual({ form: 'none', by: null });
  });
});

describe('a Source CTE runs whole or not at all (FR-SR-83)', () => {
  it('runs when every field gets at least its form', () => {
    expect(checkAsk(rows([{ field: 'lead_id', form: 'view' }, { field: 'email', form: 'masked' }, { field: 'email', form: 'hashed' }]), sales)).toEqual({ runs: true, problems: [], seen: [], k: null });
  });

  it('names the field that asks more than its runner gets, and what they get', () => {
    expect(checkAsk(rows([{ field: 'email', form: 'view' }]), sales).problems).toEqual([{ problem: 'field', field: 'email', asked: 'view', gets: 'masked' }]);
    expect(checkAsk(rows([{ field: 'phone', form: 'view' }]), sales).problems).toEqual([{ problem: 'field', field: 'phone', asked: 'view', gets: 'hashed' }]);
    // Its Filter keeps the ceiling out: only Belgian rows are read.
    expect(checkAsk(rows([{ field: 'phone', form: 'view' }], [BE]), sales).runs).toBe(true);
    // A condition written in the SQL is only SQL; only the Filter of the Source CTE counts.
  });

  it('refuses a field Not Offered, of another Resource, or a Filter on one', () => {
    expect(checkAsk(rows([{ field: 'notes', form: 'view' }]), sales).problems).toEqual([{ problem: 'unknownField', field: 'notes' }]);
    expect(checkAsk(rows([{ field: 'lead_score', form: 'view' }]), sales).problems).toEqual([{ problem: 'unknownField', field: 'lead_score' }]);
    expect(checkAsk(rows([{ field: 'lead_id', form: 'view' }], [{ field: 'notes', operator: 'notNull', values: [] }]), sales).problems).toEqual([{ problem: 'unknownField', field: 'notes' }]);
    expect(checkAsk({ ...rows([{ field: 'lead_id', form: 'view' }]), name: 'leads; drop' }, sales).problems).toEqual([{ problem: 'name', name: 'leads; drop' }]);
  });

  it('leaves out the rows not seen at all with a fixed condition, from the Clearance', () => {
    const belgium = sightOf(field('lead_id', 'common', rule('grant', 'view', [BE])), field('region', 'common', rule('grant', 'view', [BE])));
    expect(seenRows(belgium)).toEqual([[BE]]);
    expect(checkAsk(rows([{ field: 'lead_id', form: 'view' }]), belgium)).toEqual({ runs: true, problems: [], seen: [[BE]], k: null });
    // Two teams, each its own country: both read whole in their own rows.
    const benelux = sightOf(field('lead_id', 'common', rule('grant', 'view', [BE]), rule('grant', 'view', [NL])), field('region', 'common', rule('grant', 'view')));
    expect(seenRows(benelux)).toEqual([]);
    const two = sightOf(field('lead_id', 'common', rule('grant', 'view', [BE]), rule('grant', 'masked', [NL])), field('region', 'common', rule('grant', 'view', [BE]), rule('grant', 'view', [NL])));
    expect(seenRows(two)).toEqual([[BE], [NL]]);
    expect(checkAsk(rows([{ field: 'lead_id', form: 'masked' }]), two).runs).toBe(true);
    expect(checkAsk(rows([{ field: 'lead_id', form: 'view' }]), two).problems).toEqual([{ problem: 'field', field: 'lead_id', asked: 'view', gets: 'masked' }]);
    expect(checkAsk(rows([{ field: 'lead_id', form: 'view' }], [BE]), two).runs).toBe(true);
  });

  it('runs totals that a line in totals allows, with its smallest group, and never more (FR-SR-82)', () => {
    const counting: Sight = {
      ...sightOf(field('lead_id', 'personal-data', rule('ceiling', 'totals')), field('region', 'common', rule('ceiling', 'totals')), field('email', 'personal-data', rule('ceiling', 'none'))),
      totals: [{ rows: [], k: 10, groupBy: ['region'], measures: [{ field: 'lead_id', measure: 'countDistinct' }], filterOn: ['region'], by: 'credit-leads.marketing' }],
    };
    const totals = (groupBy: string[], filter: Condition[] = []): PlainAsk => ({
      ...rows([], filter),
      totals: { groupBy: groupBy.map((field) => ({ field })), measures: [{ field: 'lead_id', measure: 'countDistinct', as: 'leads' }] },
    });
    expect(checkAsk(totals(['region'], [BE]), counting)).toEqual({ runs: true, problems: [], seen: [], k: 10 });
    expect(checkAsk(totals(['email']), counting).problems).toEqual([{ problem: 'totals' }]);
    expect(checkAsk(rows([{ field: 'lead_id', form: 'hashed' }]), counting).problems).toEqual([{ problem: 'field', field: 'lead_id', asked: 'hashed', gets: 'none' }]);
    // Who sees the rows as they are counts them as they like.
    expect(checkAsk(totals(['region']), sales)).toEqual({ runs: true, problems: [], seen: [], k: null });
  });
});

describe('the SQL of a Source CTE (FR-SR-85)', () => {
  const fields: FilterField[] = [
    { name: 'lead_id', type: 'STRING' },
    { name: 'region', type: 'STRING' },
    { name: 'email', type: 'STRING' },
    { name: 'phone', type: 'STRING' },
  ];
  const input = { sight: sales, key: 'immoscoop-dataplatform.dbt_marts.credit_leads', fields, classifications: [{ name: 'personal-data', mask: 'firstLetterAndDomain' as const, hash: 'own' as const }], collection: 'c-credit', prefix: 'leads' };

  it('writes its fields in their forms, its Filter and the rows seen, every value a parameter', () => {
    const written = writeSourceCte({ ...input, ask: rows([{ field: 'lead_id', form: 'view' }, { field: 'email', form: 'masked' }, { field: 'phone', form: 'hashed' }], [BE]) });
    expect(written.sql).toBe(
      [
        'leads as (',
        '  select',
        '    lead_id,',
        `    ${maskSql('email', 'firstLetterAndDomain')} as email,`,
        `    ${hashSql('phone', 'own', 'leads_collection')} as phone`,
        '  from `immoscoop-dataplatform.dbt_marts.credit_leads`',
        '  where region = @leads_f1',
        ')',
      ].join('\n'),
    );
    expect(written.hashes).toBe(true);
    expect(written.parameters).toEqual([
      { name: 'leads_f1', parameterType: { type: 'STRING' }, parameterValue: { value: 'BE' } },
      { name: 'leads_collection', parameterType: { type: 'STRING' }, parameterValue: { value: 'c-credit' } },
    ]);
    expect(written.sql).not.toContain("'BE'");
  });

  it('adds the rows seen as a fixed condition, and groups under the smallest group are left out', () => {
    const belgium: Sight = {
      ...sightOf(field('lead_id', 'common', rule('grant', 'view', [BE])), field('region', 'common', rule('grant', 'view', [BE]))),
    };
    const fixed = writeSourceCte({ ...input, sight: belgium, ask: rows([{ field: 'lead_id', form: 'view' }]) });
    expect(fixed.sql).toContain('where (region = @leads_s1_1)');
    expect(fixed.hashes).toBe(false);

    const counting: Sight = {
      ...sightOf(field('lead_id', 'personal-data', rule('ceiling', 'totals')), field('region', 'common', rule('ceiling', 'totals'))),
      totals: [{ rows: [], k: 10, groupBy: ['region'], measures: [{ field: 'lead_id', measure: 'countDistinct' }], filterOn: [], by: 'credit-leads.marketing' }],
    };
    const totals = writeSourceCte({ ...input, sight: counting, ask: { ...rows([]), totals: { groupBy: [{ field: 'region' }], measures: [{ field: 'lead_id', measure: 'countDistinct', as: 'leads' }] } } });
    expect(totals.sql).toBe(
      ['leads as (', '  select', '    region,', '    count(distinct lead_id) as leads', '  from `immoscoop-dataplatform.dbt_marts.credit_leads`', '  group by 1', '  having count(*) >= 10', ')'].join('\n'),
    );
  });

  it('writes nothing its runner may not have, and no table but a Key', () => {
    expect(() => writeSourceCte({ ...input, ask: rows([{ field: 'email', form: 'view' }]) })).toThrow(/asks more than its runner sees/);
    expect(() => writeSourceCte({ ...input, key: 'project.dataset.table` where true --', ask: rows([{ field: 'lead_id', form: 'view' }]) })).toThrow(/Not the Key of a table/);
  });

  it('masks with a fixed number of dots, and hashes with the key that never shows (FR-PL-31, DEC-PL-19)', () => {
    expect(maskSql('email', 'everything')).toBe("if(email is null, null, '••••')");
    expect(maskSql('name', 'firstLetter')).toBe("if(name is null, null, concat(left(cast(name as string), 1), '•••'))");
    expect(hashSql('phone', 'linkable', 'x')).toBe("if(phone is null, null, to_hex(sha256(concat(@clearance_hash_key, ':', cast(phone as string)))))");
    expect(hashSql('phone', 'own', 'leads_collection')).toContain('@leads_collection');
  });
});

describe('a Source CTE reads the pseudo-columns of the partitioning of its table as they are (DEC-SR-59 (3))', () => {
  const fields: FilterField[] = [
    { name: 'lead_id', type: 'STRING' },
    { name: 'region', type: 'STRING' },
    { name: 'email', type: 'STRING' },
  ];
  const input = { sight: sales, key: 'immoscoop-dataplatform.raw_credit.lead_events', fields, classifications: [{ name: 'personal-data', mask: 'everything' as const, hash: 'own' as const }], collection: 'c-credit', prefix: 'leads' };

  it('knows the pseudo-columns of a table partitioned by the time its rows were loaded, and none of another', () => {
    expect(pseudoColumnsOf({ field: '_PARTITIONTIME', unit: 'day' })).toEqual(['_PARTITIONTIME', '_PARTITIONDATE']);
    expect(pseudoColumnsOf({ field: '_PARTITIONTIME', unit: null })).toEqual(['_PARTITIONTIME', '_PARTITIONDATE']);
    expect(pseudoColumnsOf({ field: '_partitiondate', unit: 'DAY' })).toEqual(['_PARTITIONTIME', '_PARTITIONDATE']);
    expect(pseudoColumnsOf({ field: '_PARTITIONTIME', unit: 'hour' })).toEqual(['_PARTITIONTIME']);
    expect(pseudoColumnsOf({ field: 'created_at', unit: 'day' })).toEqual([]);
    expect(pseudoColumnsOf(null)).toEqual([]);
  });

  it('passes them on as they are, after its fields, whatever form its fields come in', () => {
    const written = writeSourceCte({ ...input, pseudo: ['_PARTITIONTIME', '_partitiontime'], ask: rows([{ field: 'lead_id', form: 'view' }, { field: 'email', form: 'masked' }]) });
    expect(written.sql).toBe(
      ['leads as (', '  select', '    lead_id,', `    ${maskSql('email', 'everything')} as email,`, '    _PARTITIONTIME', '  from `immoscoop-dataplatform.raw_credit.lead_events`', ')'].join('\n'),
    );
  });

  it('reads no column left out of its fields that way, and none in totals', () => {
    expect(() => writeSourceCte({ ...input, pseudo: ['notes'], ask: rows([{ field: 'lead_id', form: 'view' }]) })).toThrow(/Not a pseudo-column/);
    const counting: Sight = {
      ...sightOf(field('lead_id', 'common', rule('ceiling', 'totals')), field('region', 'common', rule('ceiling', 'totals'))),
      totals: [{ rows: [], k: 10, groupBy: ['region'], measures: [{ field: 'lead_id', measure: 'count' }], filterOn: [], by: 'credit-leads.marketing' }],
    };
    const totals = writeSourceCte({ ...input, sight: counting, pseudo: ['_PARTITIONTIME'], ask: { ...rows([]), totals: { groupBy: [{ field: 'region' }], measures: [{ field: 'lead_id', measure: 'count', as: 'leads' }] } } });
    expect(totals.sql).not.toContain('_PARTITIONTIME');
  });
});

// Credit lead funnel, as Marketing counts it: only in totals, through a line that lists created_at to group by, without a period.
const FUNNEL_LINE = {
  rows: [],
  k: 5,
  groupBy: ['region', 'channel', 'created_at'],
  measures: [
    { field: 'customer_email', measure: 'countDistinct' as const },
    { field: 'requested_amount', measure: 'sum' as const },
    { field: 'requested_amount', measure: 'average' as const },
  ],
  filterOn: ['region', 'channel', 'created_at'],
  by: 'credit-leads.marketing',
};
const marketing: Sight = {
  ...sightOf(
    field('lead_id', 'common', rule('ceiling', 'none', [], 'credit-leads.marketing')),
    field('region', 'common', rule('ceiling', 'totals', [], 'credit-leads.marketing')),
    field('channel', 'common', rule('ceiling', 'totals', [], 'credit-leads.marketing')),
    field('created_at', 'common', rule('ceiling', 'totals', [], 'credit-leads.marketing')),
    field('customer_email', 'personal-data', rule('ceiling', 'totals', [], 'credit-leads.marketing')),
    field('requested_amount', 'common', rule('ceiling', 'totals', [], 'credit-leads.marketing')),
  ),
  totals: [FUNNEL_LINE],
};
const funnel = (groupBy: GroupAsk[], measures: MeasureAsk[], filter: Condition[] = []): PlainAsk => ({
  name: 'credit_lead_funnel',
  resource: 'r-funnel',
  rows: filter,
  fields: [],
  totals: { groupBy, measures },
});
const COUNT_ROWS_AS_LEADS: MeasureAsk = { measure: 'countRows', as: 'leads' };

describe('totals count rows and group a date per day, week or month (DEC-SR-58)', () => {
  it('counts rows under any line in totals, without a grant of a field', () => {
    expect(checkAsk(funnel([{ field: 'region' }], [COUNT_ROWS_AS_LEADS]), marketing)).toEqual({ runs: true, problems: [], seen: [], k: 5 });
    expect(checkAsk(funnel([], [COUNT_ROWS_AS_LEADS]), marketing).k).toBe(5);
    expect(totalsFields({ groupBy: [{ field: 'region' }], measures: [COUNT_ROWS_AS_LEADS] })).toEqual(['region']);
  });

  it('groups a date field the line lists as it is, or per day, week or month, as a line names no period (DEC-UX-457)', () => {
    const per = (period: GroupAsk['per']) => funnel([{ field: 'region' }, { field: 'created_at', per: period, as: 'period' }], [COUNT_ROWS_AS_LEADS]);
    for (const period of PERIODS) expect(checkAsk(per(period), marketing)).toEqual({ runs: true, problems: [], seen: [], k: 5 });
    expect(checkAsk(funnel([{ field: 'created_at' }], [COUNT_ROWS_AS_LEADS]), marketing).runs).toBe(true);
    // A date field the line does not list to group by is grouped per no period, even where it filters on it.
    const noDate: Sight = { ...marketing, totals: [{ ...FUNNEL_LINE, groupBy: ['region', 'channel'] }] };
    expect(checkAsk(per('month'), noDate).problems).toEqual([{ problem: 'totals' }]);
    expect(lineAllows(FUNNEL_LINE, funnel([{ field: 'channel' }], [{ field: 'requested_amount', measure: 'average', as: 'average_requested_amount' }]))).toBe(true);
    expect(lineAllows(FUNNEL_LINE, funnel([{ field: 'channel' }], [{ field: 'requested_amount', measure: 'count', as: 'n' }]))).toBe(false);
  });

  it('measures only what the line lists, and names each group and measure with a plain name', () => {
    expect(checkAsk(funnel([{ field: 'region' }], [{ field: 'lead_id', measure: 'count', as: 'n' }]), marketing).problems).toEqual([{ problem: 'totals' }]);
    expect(checkAsk(funnel([{ field: 'region', as: 'region; drop' }], [COUNT_ROWS_AS_LEADS]), marketing).problems).toEqual([{ problem: 'name', name: 'region; drop' }]);
  });

  it('lets who reads the rows count them as they like: groups in their forms, no smallest group', () => {
    // Sales gets email masked: grouped masked it runs, as is it names the field and the form they get.
    expect(checkAsk({ ...rows([]), totals: { groupBy: [{ field: 'email', form: 'masked' }, { field: 'region' }], measures: [COUNT_ROWS_AS_LEADS] } }, sales)).toEqual({ runs: true, problems: [], seen: [], k: null });
    expect(checkAsk({ ...rows([]), totals: { groupBy: [{ field: 'email' }], measures: [COUNT_ROWS_AS_LEADS] } }, sales).problems).toEqual([{ problem: 'field', field: 'email', asked: 'view', gets: 'masked' }]);
    // A field measured is counted on its real value: it is read as it is.
    expect(checkAsk({ ...rows([]), totals: { groupBy: [{ field: 'region' }], measures: [{ field: 'email', measure: 'countDistinct', as: 'people' }] } }, sales).problems).toEqual([
      { problem: 'field', field: 'email', asked: 'view', gets: 'masked' },
    ]);
    // Counting rows alone needs rows they see: some field on every row read.
    expect(checkAsk({ ...rows([]), totals: { groupBy: [], measures: [COUNT_ROWS_AS_LEADS] } }, sales).runs).toBe(true);
    const nothing = sightOf(field('lead_id', 'common', rule('ceiling', 'none')));
    expect(checkAsk({ ...rows([]), totals: { groupBy: [], measures: [COUNT_ROWS_AS_LEADS] } }, nothing).problems).toEqual([{ problem: 'totals' }]);
  });

  it('lowers a field of Group by as it lowers a field of rows', () => {
    const asked: PlainAsk = { ...rows([{ field: 'email', form: 'view' }]), totals: { groupBy: [{ field: 'email' }, { field: 'region' }], measures: [] } };
    expect(askedForm(asked, 'email')).toBe('view');
    const lowered = withFieldForm(asked, 'email', 'masked');
    expect(lowered.totals?.groupBy).toEqual([{ field: 'email', form: 'masked' }, { field: 'region' }]);
    expect(lowered.fields).toEqual([{ field: 'email', form: 'view' }]);
    expect(withFieldForm(lowered, 'email', 'view').totals?.groupBy[0]).toEqual({ field: 'email' });
    expect(askedForm(rows([{ field: 'email', form: 'hashed' }]), 'email')).toBe('hashed');
  });
});

describe('the SQL of a Source CTE in totals (DEC-SR-58)', () => {
  const fields: FilterField[] = [
    { name: 'region', type: 'STRING' },
    { name: 'channel', type: 'STRING' },
    { name: 'created_at', type: 'TIMESTAMP' },
    { name: 'customer_email', type: 'STRING' },
    { name: 'requested_amount', type: 'NUMERIC' },
  ];
  const input = { sight: marketing, key: 'immoscoop-dataplatform.dbt_marts.credit_lead_funnel', fields, classifications: [], collection: 'c-credit', prefix: 'f' };

  it('writes a date per week from a Monday in Brussels, count rows and the smallest group', () => {
    const written = writeSourceCte({
      ...input,
      ask: funnel(
        [{ field: 'region' }, { field: 'created_at', per: 'week', as: 'week' }],
        [COUNT_ROWS_AS_LEADS, { field: 'customer_email', measure: 'countDistinct', as: 'people' }],
      ),
    });
    expect(written.sql).toBe(
      [
        'credit_lead_funnel as (',
        '  select',
        '    region,',
        "    date_trunc(date(created_at, 'Europe/Brussels'), week(monday)) as week,",
        '    count(*) as leads,',
        '    count(distinct customer_email) as people',
        '  from `immoscoop-dataplatform.dbt_marts.credit_lead_funnel`',
        '  group by 1, 2',
        '  having count(*) >= 5',
        ')',
      ].join('\n'),
    );
  });

  it('writes a date per day or month, a field in its form, and refuses a period of what is no date', () => {
    expect(periodSql('created_at', 'TIMESTAMP', 'day')).toBe("date(created_at, 'Europe/Brussels')");
    expect(periodSql('visited_on', 'DATE', 'month')).toBe('date_trunc(visited_on, month)');
    expect(periodSql('visited_at', 'DATETIME', 'week')).toBe('date_trunc(date(visited_at), week(monday))');
    expect(() => periodSql('region', 'STRING', 'week')).toThrow(/Only a date/);
    expect(isDate('TIMESTAMP')).toBe(true);
    expect(isDate('STRING')).toBe(false);
    const sales: Sight = sightOf(field('region', 'common', rule('grant', 'view')), field('customer_email', 'personal-data', rule('grant', 'masked')));
    const masked = writeSourceCte({
      ...input,
      sight: sales,
      classifications: [{ name: 'personal-data', mask: 'domainOnly', hash: 'own' }],
      ask: funnel([{ field: 'customer_email', form: 'masked' }], [{ measure: 'countRows', as: 'leads' }]),
    });
    expect(masked.sql).toContain(`${maskSql('customer_email', 'domainOnly')} as customer_email,`);
    expect(masked.sql).toContain('group by 1\n)');
    expect(masked.sql).not.toContain('having');
  });
});

describe('a Filter compares with a Parameter or a day counted from today (DEC-SR-62)', () => {
  const fields: FilterField[] = [
    { name: 'lead_id', type: 'STRING' },
    { name: 'region', type: 'STRING' },
    { name: 'score', type: 'INT64' },
    { name: 'won', type: 'BOOL' },
    { name: 'created_at', type: 'TIMESTAMP' },
    { name: 'created_on', type: 'DATE' },
  ];
  const parameters: FilterParameter[] = [
    { name: 'region', kind: 'choice', value: 'BE' },
    { name: 'regions', kind: 'several', value: ['BE', 'NL'] },
    { name: 'since', kind: 'period', value: '2026-11-01', to: '2026-11-30' },
    { name: 'minimum', kind: 'number', value: '12' },
    { name: 'won', kind: 'yesno', value: true },
    { name: 'start', kind: 'date', value: 'CURRENT_DATE()' },
  ];
  // 12 Dec 2026, half past ten in the morning in Brussels.
  const now = new Date('2026-12-12T09:30:00Z');
  const at = (moment: string) => ({ now: new Date(moment), parameters });
  const recent: FilterCondition = { field: 'created_at', operator: 'ge', values: [{ daysAgo: 28 }] };
  const byRegion: FilterCondition = { field: 'region', operator: 'eq', values: [{ parameter: 'region' }] };

  it('reads a Filter kept before as it was, and the two new kinds of value by their shape', () => {
    expect(parseFilter([BE])).toEqual([BE]);
    expect(parseFilter([recent, byRegion, { field: 'region', operator: 'in', values: [{ parameter: 'regions' }, 'LU', { parameter: 'regions' }] }])).toEqual([
      recent,
      byRegion,
      { field: 'region', operator: 'in', values: [{ parameter: 'regions' }, 'LU'] },
    ]);
    expect(parseFilter([{ field: 'region', operator: 'eq', values: [{ parameter: '@region' }] }])).toMatch(/@name, without the @/);
    expect(parseFilter([{ field: 'created_at', operator: 'ge', values: [{ daysAgo: -1 }] }])).toMatch(/0 to 36500 days ago/);
    expect(parseFilter([{ field: 'created_at', operator: 'ge', values: [{ daysAgo: 2.5 }] }])).toMatch(/whole number/);
    expect(parseFilter([{ field: 'created_at', operator: 'ge', values: [{ daysAgo: 1, parameter: 'x' }] }])).toMatch(/\{ parameter \} or \{ daysAgo \}/);
    expect(parseFilter([{ field: 'region', operator: 'eq', values: [{ sql: 'current_date()' }] }])).toMatch(/\{ parameter \} or \{ daysAgo \}/);
    expect(parametersIn([recent, byRegion, { field: 'created_on', operator: 'between', values: [{ parameter: 'since_from' }, { parameter: 'since_to' }] }, byRegion])).toEqual([
      'region',
      'since_from',
      'since_to',
    ]);
  });

  it('turns a Parameter into its value now, in the form the field keeps a value in', () => {
    const { rows: plain, problems } = resolveFilter(
      [
        byRegion,
        { field: 'region', operator: 'in', values: [{ parameter: 'regions' }, 'LU', 'BE'] },
        { field: 'created_on', operator: 'between', values: [{ parameter: 'since_from' }, { parameter: 'since_to' }] },
        { field: 'score', operator: 'ge', values: [{ parameter: 'minimum' }] },
        { field: 'won', operator: 'eq', values: [{ parameter: 'won' }] },
        BE,
      ],
      fields,
      { now, parameters },
    );
    expect(problems).toEqual([]);
    expect(plain).toEqual([
      BE,
      { field: 'region', operator: 'in', values: ['BE', 'NL', 'LU'] },
      { field: 'created_on', operator: 'between', values: ['2026-11-01', '2026-11-30'] },
      { field: 'score', operator: 'ge', values: ['12'] },
      { field: 'won', operator: 'eq', values: [true] },
      BE,
    ]);
    expect(parameterHolds(parameters).get('start')).toEqual({ function: 'CURRENT_DATE()' });
  });

  it('turns a day counted from today into today in Brussels less its days, on a DATE and on a TIMESTAMP', () => {
    const { rows: plain } = resolveFilter([recent, { field: 'created_on', operator: 'between', values: [{ daysAgo: 7 }, { daysAgo: 0 }] }], fields, { now, parameters });
    expect(plain).toEqual([
      { field: 'created_at', operator: 'ge', values: ['2026-11-14'] },
      { field: 'created_on', operator: 'between', values: ['2026-12-05', '2026-12-12'] },
    ]);
  });

  it('counts the day of a TIMESTAMP from its start in Brussels, also on the nights the clock changes', () => {
    // Summer time starts on 29 Mar 2026: that day starts at 23:00 UTC the evening before, the next one at 22:00 UTC.
    expect(dayIn(new Date('2026-03-28T22:59:59Z'))).toBe('2026-03-28');
    expect(dayIn(new Date('2026-03-28T23:00:00Z'))).toBe('2026-03-29');
    expect(dayIn(new Date('2026-03-29T21:59:59Z'))).toBe('2026-03-29');
    expect(dayIn(new Date('2026-03-29T22:00:00Z'))).toBe('2026-03-30');
    // Winter time starts on 25 Oct 2026: that day starts at 22:00 UTC the evening before, the next one at 23:00 UTC.
    expect(dayIn(new Date('2026-10-24T22:00:00Z'))).toBe('2026-10-25');
    expect(dayIn(new Date('2026-10-25T22:59:59Z'))).toBe('2026-10-25');
    expect(dayIn(new Date('2026-10-25T23:00:00Z'))).toBe('2026-10-26');
    // Days are counted in days of the calendar, never in hours: one day before half past midnight on 30 Mar is 29 Mar.
    expect(daysBefore('2026-03-30', 1)).toBe('2026-03-29');
    expect(daysBefore('2026-10-26', 1)).toBe('2026-10-25');
    expect(daysBefore('2026-03-01', 1)).toBe('2026-02-28');
    const yesterday: FilterCondition = { field: 'created_at', operator: 'ge', values: [{ daysAgo: 1 }] };
    expect(resolveFilter([yesterday], fields, at('2026-03-29T22:30:00Z')).rows).toEqual([{ field: 'created_at', operator: 'ge', values: ['2026-03-29'] }]);
    expect(resolveFilter([yesterday], fields, at('2026-03-29T21:30:00Z')).rows).toEqual([{ field: 'created_at', operator: 'ge', values: ['2026-03-28'] }]);
    // The SQL compares a TIMESTAMP on its day in Brussels: from the start of that day there, as the condition always did.
    const sight = sightOf(field('lead_id', 'common', rule('grant', 'view')), field('created_at', 'common', rule('grant', 'view')));
    const ask = resolveAsk({ name: 'leads', resource: 'r-leads', rows: [yesterday], fields: [{ field: 'lead_id', form: 'view' }] }, fields, at('2026-03-29T22:30:00Z')).ask;
    const written = writeSourceCte({ ask, sight, key: 'p.d.leads', fields, classifications: [], collection: 'c', prefix: '_dh1' });
    expect(written.sql).toContain("where date(created_at, 'Europe/Brussels') >= @_dh1_f1");
    expect(written.parameters).toEqual([{ name: '_dh1_f1', parameterType: { type: 'DATE' }, parameterValue: { value: '2026-03-29' } }]);
  });

  it('says which condition and which Parameter keep it from a plain value, and leaves that condition out', () => {
    const { rows: plain, problems } = resolveFilter(
      [
        { field: 'region', operator: 'eq', values: [{ parameter: 'status' }] },
        { field: 'created_on', operator: 'ge', values: [{ parameter: 'start' }] },
        { field: 'score', operator: 'ge', values: [{ parameter: 'region' }] },
        { field: 'region', operator: 'eq', values: [{ parameter: 'regions' }] },
        { field: 'region', operator: 'eq', values: [{ daysAgo: 3 }] },
        BE,
      ],
      fields,
      { now, parameters },
    );
    expect(problems).toEqual([
      { problem: 'parameterGone', field: 'region', parameter: 'status' },
      { problem: 'parameterFunction', field: 'created_on', parameter: 'start' },
      { problem: 'parameterValue', field: 'score', parameter: 'region' },
      { problem: 'parameterList', field: 'region', parameter: 'regions' },
      { problem: 'notADay', field: 'region' },
    ]);
    expect(plain).toEqual([BE]);
  });

  it('checks Clearance on the values of the run: Flanders runs for who sees Flanders, Wallonia does not', () => {
    const flanders: Condition = { field: 'region', operator: 'eq', values: ['Flanders'] };
    const kim = sightOf(field('lead_id', 'common', rule('grant', 'view')), field('region', 'common', rule('grant', 'view')), field('email', 'personal-data', rule('grant', 'view', [flanders]), rule('grant', 'masked')));
    const ask = { name: 'leads', resource: 'r-leads', rows: [byRegion], fields: [{ field: 'email', form: 'view' as const }] };
    const run = (value: string) => checkAsk(resolveAsk(ask, fields, { now, parameters: [{ name: 'region', kind: 'choice', value }] }).ask, kim);
    expect(run('Flanders').runs).toBe(true);
    expect(run('Wallonia').problems).toEqual([{ problem: 'field', field: 'email', asked: 'view', gets: 'masked' }]);
  });
});
