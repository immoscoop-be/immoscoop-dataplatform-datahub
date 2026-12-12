import type { Condition } from '@datahub/contracts/row-filter';
import type { PlainAsk, SourceAsk } from '@datahub/contracts/source-cte';
import { describe, expect, it } from 'vitest';
import {
  fieldChoices,
  fieldLines,
  formChoices,
  freeName,
  groupChoices,
  groupsAreFields,
  isPersonalField,
  listLine,
  loweringOf,
  measureChoices,
  measureName,
  nameProblem,
  onlyTotals,
  type ResourceSource,
  seenNow,
  summaryOf,
  toRows,
  toTotals,
  totalsLine,
  withFields,
  withForm,
  withGroup,
  withMeasure,
  withoutMeasure,
  withPeriod,
  withRows,
  withTicked,
} from './sources.js';

/** A line as it reads now, with no condition on a Parameter or a day counted from today. */
const asSeen = (ask: PlainAsk) => ({ ask, problems: [] });

// Credit lead funnel, as a seller in Flanders sees it. Placeholder names only.
const FLANDERS: Condition = { field: 'region', operator: 'eq', values: ['Flanders'] };
const funnel: ResourceSource = {
  resource: 'r-funnel',
  key: 'project.dbt_prod_credit.credit_lead_funnel',
  fullName: 'project.dbt_prod_credit.credit_lead_funnel',
  collectionId: 'c-credit',
  started: true,
  fields: [
    { name: 'lead_id', type: 'STRING' },
    { name: 'region', type: 'STRING' },
    { name: 'customer_email', type: 'STRING' },
  ],
  sight: {
    resource: 'r-funnel',
    fields: [
      { field: 'lead_id', classification: 'common', rules: [{ kind: 'grant', rows: [], form: 'view', by: 'credit-leads.company' }] },
      { field: 'region', classification: 'common', rules: [{ kind: 'grant', rows: [], form: 'view', by: 'credit-leads.company' }] },
      {
        field: 'customer_email',
        classification: 'customer-email',
        rules: [
          { kind: 'grant', rows: [], form: 'masked', by: 'credit-leads.company' },
          { kind: 'grant', rows: [FLANDERS], form: 'view', by: 'credit-leads.sales-be' },
        ],
      },
    ],
    totals: [],
  },
  hidden: [],
  classifications: [{ name: 'customer-email', mask: 'firstLetterAndDomain', hash: 'own', personal: true }],
};

const ask = (form: PlainAsk['fields'][number]['form'], rows: Condition[] = []): PlainAsk => ({
  name: 'credit_lead_funnel',
  resource: 'r-funnel',
  rows,
  fields: [
    { field: 'lead_id', form: 'view' },
    { field: 'customer_email', form },
  ],
});

describe('the line of a Resource in a query (FR-SR-79, FR-SR-80)', () => {
  it('knows a personal field by its Classification', () => {
    expect(isPersonalField(funnel, 'customer_email')).toBe(true);
    expect(isPersonalField(funnel, 'lead_id')).toBe(false);
    expect(isPersonalField({ ...funnel, sight: { ...funnel.sight, fields: [{ field: 'x', classification: 'personal-data', rules: [] }] } }, 'x')).toBe(true);
  });

  it('gives each field the form the User gets on every row its Filter reads, and whether it asks more', () => {
    const [, email] = fieldLines(ask('view'), funnel);
    expect(email).toMatchObject({ field: 'customer_email', personal: true, asked: 'view', gets: { form: 'masked', by: 'credit-leads.company' }, short: true });
    // Filtered on Flanders, as is reaches the User there.
    expect(fieldLines(ask('view', [FLANDERS]), funnel)[1]).toMatchObject({ gets: { form: 'view', by: 'credit-leads.sales-be' }, short: false });
  });

  it('works out the line on its Filter as it reads now: a Parameter its value in the query, a day counted from today today\'s (DEC-SR-62)', () => {
    const byRegion: SourceAsk = { ...ask('view'), rows: [{ field: 'region', operator: 'eq', values: [{ parameter: 'region' }] }] };
    const region = (value: string) => [{ name: 'region', kind: 'choice', value, list: ['Flanders', 'Wallonia'] }];
    // With Flanders the User gets customer_email as it is, as the line itself filtered on Flanders would.
    const flanders = seenNow(byRegion, funnel, region('Flanders'));
    expect(flanders).toEqual({ ask: { ...byRegion, rows: [FLANDERS] }, problems: [] });
    expect(summaryOf(flanders, funnel, byRegion.rows.length)).toMatchObject({ filtered: 1, runs: true, errors: [] });
    // With Wallonia only masked: the line asks more than they get.
    expect(summaryOf(seenNow(byRegion, funnel, region('Wallonia')), funnel)).toMatchObject({ runs: false, personal: [{ field: 'customer_email', short: true }] });
    // Without the Parameter it does not run, and says which condition and Parameter.
    const gone = seenNow(byRegion, funnel, []);
    expect(summaryOf(gone, funnel, byRegion.rows.length)).toMatchObject({ filtered: 1, runs: false, errors: [{ problem: 'parameterGone', field: 'region', parameter: 'region' }] });
    // A day counted from today on a field that holds no day.
    expect(seenNow({ ...ask('masked'), rows: [{ field: 'region', operator: 'ge', values: [{ daysAgo: 90 }] }] }, funnel, []).problems).toEqual([{ problem: 'notADay', field: 'region' }]);
  });

  it('offers the forms from the most open the User may see, each with how it looks', () => {
    const [, email] = fieldLines(ask('masked'), funnel);
    expect(formChoices(email!, funnel)).toEqual([
      { form: 'view', allowed: false, example: null },
      { form: 'masked', allowed: true, example: 'j••@example.com' },
      { form: 'hashed', allowed: true, example: '5f2c…e81a' },
    ]);
  });

  it('sums the line up in quiet words, with what keeps it from running', () => {
    expect(summaryOf(asSeen(ask('masked', [FLANDERS])), funnel)).toMatchObject({ kind: 'rows', fields: 2, of: 3, filtered: 1, runs: true, errors: [] });
    expect(summaryOf(asSeen(ask('view')), funnel)).toMatchObject({ runs: false, errors: [], personal: [{ field: 'customer_email', short: true }] });
    const gone = { ...ask('masked'), rows: [{ field: 'notes', operator: 'notNull' as const, values: [] }] };
    expect(summaryOf(asSeen(gone), funnel).errors).toEqual([{ problem: 'unknownField', field: 'notes' }]);
  });

  it('lowers one field of one Source CTE, and changes one Filter, leaving the rest', () => {
    const other: PlainAsk = { name: 'lead_response_time', resource: 'r-time', rows: [], fields: [{ field: 'customer_email', form: 'view' }] };
    const lowered = withForm([ask('view'), other], 'credit_lead_funnel', 'customer_email', 'masked');
    expect(lowered[0]?.fields).toEqual([{ field: 'lead_id', form: 'view' }, { field: 'customer_email', form: 'masked' }]);
    expect(lowered[1]).toBe(other);
    expect(withRows([ask('view'), other], 'credit_lead_funnel', [FLANDERS])[0]?.rows).toEqual([FLANDERS]);
  });

  it('offers a lowering only where it makes the query run (FR-SR-83)', () => {
    expect(loweringOf({ source: 'credit_lead_funnel', asked: 'view', gets: 'masked' }, 'customer_email')).toEqual({ source: 'credit_lead_funnel', field: 'customer_email', form: 'masked' });
    expect(loweringOf({ source: 'credit_lead_funnel', asked: 'view', gets: 'none' }, 'customer_email')).toBeNull();
    expect(loweringOf({ source: 'credit_lead_funnel', asked: 'view', gets: 'totals' }, 'customer_email')).toBeNull();
    expect(loweringOf(undefined, 'customer_email')).toBeNull();
  });

  it('knows a User who sees a Resource only in totals (FR-SR-82)', () => {
    expect(onlyTotals(funnel.sight)).toBe(false);
    const counting = {
      resource: 'r-funnel',
      fields: [{ field: 'region', classification: 'common', rules: [{ kind: 'ceiling' as const, rows: [], form: 'totals' as const, by: 'credit-leads.marketing' }] }],
      totals: [{ rows: [], k: 5, groupBy: ['region'], measures: [{ field: 'lead_id', measure: 'count' as const }], filterOn: [], by: 'credit-leads.marketing' }],
    };
    expect(onlyTotals(counting)).toBe(true);
  });
});

describe('the fields of a line, as its User chooses them (FR-SR-80, DEC-SR-57)', () => {
  // A seller in Flanders: region blocked by a ceiling, opted_in given on the leads in Flanders only, notes given by none.
  const more: ResourceSource = {
    ...funnel,
    fields: [...funnel.fields, { name: 'opted_in', type: 'BOOL' }, { name: 'notes', type: 'STRING' }],
    sight: {
      ...funnel.sight,
      fields: [
        ...funnel.sight.fields.map((field) =>
          field.field === 'region' ? { ...field, rules: [...field.rules, { kind: 'ceiling' as const, rows: [], form: 'none' as const, by: 'credit-leads.externals' }] } : field,
        ),
        { field: 'opted_in', classification: 'common', rules: [{ kind: 'grant', rows: [FLANDERS], form: 'view', by: 'credit-leads.sales-be' }] },
        { field: 'notes', classification: 'common', rules: [] },
      ],
    },
  };

  it('offers every field of the Resource, a field not cleared greyed with why', () => {
    expect(fieldChoices(ask('masked'), more)).toEqual([
      { field: 'lead_id', personal: false, ticked: true, form: 'view', notCleared: null },
      { field: 'region', personal: false, ticked: false, form: null, notCleared: { why: 'blocked', by: 'credit-leads.externals' } },
      { field: 'customer_email', personal: true, ticked: true, form: 'masked', notCleared: null },
      { field: 'opted_in', personal: false, ticked: false, form: null, notCleared: { why: 'someRows' } },
      { field: 'notes', personal: false, ticked: false, form: null, notCleared: { why: 'none' } },
    ]);
    // Filtered on Flanders, opted_in is cleared on every row the line reads.
    expect(fieldChoices(ask('masked', [FLANDERS]), more)[3]).toMatchObject({ field: 'opted_in', form: 'view', notCleared: null });
  });

  it('ticks a field in the most open form, in the order of the Resource, and keeps the last one', () => {
    const one: PlainAsk = { ...ask('masked'), fields: [{ field: 'customer_email', form: 'masked' }] };
    expect(withTicked(one, more, 'lead_id', true)).toEqual([
      { field: 'lead_id', form: 'view' },
      { field: 'customer_email', form: 'masked' },
    ]);
    expect(withTicked(one, more, 'notes', true)).toBeNull();
    expect(withTicked(one, more, 'customer_email', false)).toBeNull();
    expect(withTicked(ask('masked'), more, 'lead_id', false)).toEqual([{ field: 'customer_email', form: 'masked' }]);
  });

  it('keeps the fields of one line as chosen from then on, leaving the rest', () => {
    const other: PlainAsk = { name: 'other', resource: 'r-other', rows: [], fields: [{ field: 'x', form: 'view' }] };
    expect(withFields([ask('masked'), other], 'credit_lead_funnel', [{ field: 'lead_id', form: 'view' }])).toEqual([
      { ...ask('masked'), fields: [{ field: 'lead_id', form: 'view' }], chosen: true },
      other,
    ]);
  });
});

describe('the Aggregate of a line, changed where it stands (DEC-UX-453, DEC-SR-58)', () => {
  // Credit lead funnel with a date and an amount: Piet reads its rows, Sofie sees it only in totals through Marketing.
  const fields = [...funnel.fields, { name: 'channel', type: 'STRING' }, { name: 'created_at', type: 'TIMESTAMP' }, { name: 'requested_amount', type: 'NUMERIC' }];
  const asIs = (field: string) => ({ field, classification: 'common', rules: [{ kind: 'grant' as const, rows: [], form: 'view' as const, by: 'credit-leads.sales-be' }] });
  const piet: ResourceSource = {
    ...funnel,
    fields,
    sight: { ...funnel.sight, fields: [...funnel.sight.fields, asIs('channel'), asIs('created_at'), asIs('requested_amount')] },
  };
  const marketing = {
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
  const ceiling = (field: string) => ({ field, classification: field === 'customer_email' ? 'customer-email' : 'common', rules: [{ kind: 'ceiling' as const, rows: [], form: 'totals' as const, by: 'credit-leads.marketing' }] });
  const sofie: ResourceSource = { ...funnel, fields, sight: { resource: 'r-funnel', fields: fields.map((field) => ceiling(field.name)), totals: [marketing] } };
  const rows: PlainAsk = { name: 'credit_lead_funnel', resource: 'r-funnel', rows: [], fields: [{ field: 'lead_id', form: 'view' }, { field: 'customer_email', form: 'masked' }] };

  it('turns the fields into its Group by and back, the SQL reading them as before', () => {
    const totals = toTotals(rows);
    expect(totals.totals).toEqual({ groupBy: [{ field: 'lead_id' }, { field: 'customer_email', form: 'masked' }], measures: [] });
    expect(groupsAreFields(totals)).toBe(true);
    expect(toRows(totals)).toEqual(rows);
    // It runs for Piet as the rows he reads: no smallest group.
    expect(summaryOf(asSeen(totals), piet)).toMatchObject({ kind: 'totals', groups: 2, measures: 0, k: null, runs: true, personal: [{ field: 'customer_email', asked: 'masked' }] });
    const changed = withGroup(totals, groupChoices(totals, piet).find((choice) => choice.field === 'region')!, true)!;
    expect(groupsAreFields(changed)).toBe(false);
  });

  it('offers Sofie only what her line in totals allows, a date it lists as it is or per day, week or month (DEC-UX-457)', () => {
    const start: PlainAsk = { ...rows, fields: [{ field: 'region', form: 'view' }], totals: { groupBy: [{ field: 'region' }], measures: [{ measure: 'countRows', as: 'leads' }] } };
    expect(listLine(start, sofie)).toBe(marketing);
    expect(listLine(start, piet)).toBeUndefined();
    const choices = groupChoices(start, sofie);
    expect(choices.map((choice) => choice.field)).toEqual(['region', 'channel', 'created_at']);
    expect(choices[2]).toMatchObject({ field: 'created_at', off: null, periods: ['day', 'week', 'month'] });
    expect(choices[0]?.periods).toBeNull();
    // Ticked, a date goes in as it is; its line names no period.
    const asIs = withGroup(start, choices[2]!, true)!;
    expect(asIs.totals?.groupBy).toEqual([{ field: 'region' }, { field: 'created_at' }]);
    expect(totalsLine(asIs, sofie.sight)).toBe(marketing);
    // Per day, week or month, each allowed, and back as it is: never greyed for being finer than the line.
    const created = groupChoices(asIs, sofie)[2]!;
    const daily = withPeriod(asIs, created, 'day')!;
    expect(daily.totals?.groupBy[1]).toEqual({ field: 'created_at', per: 'day', as: 'day' });
    expect(summaryOf(asSeen(daily), sofie)).toMatchObject({ k: 5, runs: true, personal: [] });
    expect(withPeriod(asIs, created, 'month')?.totals?.groupBy[1]).toEqual({ field: 'created_at', per: 'month', as: 'month' });
    expect(withPeriod(daily, groupChoices(daily, sofie)[2]!, null)?.totals?.groupBy[1]).toEqual({ field: 'created_at' });
    // A field that is no date has no period.
    expect(withPeriod(asIs, groupChoices(asIs, sofie)[0]!, 'week')).toBeNull();
    // A field her line does not list is not there to tick; one in use anyway is, to untick.
    expect(withGroup(start, { ...choices[0]!, field: 'lead_id', group: null, off: { why: 'notInLine' } }, true)).toBeNull();
    const stray: PlainAsk = { ...start, totals: { groupBy: [{ field: 'lead_id' }, { field: 'region' }], measures: [] } };
    expect(groupChoices(stray, sofie).at(-1)).toMatchObject({ field: 'lead_id', off: { why: 'notInLine' }, group: { field: 'lead_id' } });
  });

  it('lets a reader of rows group a date as it is or per any period, and keeps a name of their own', () => {
    const totals = toTotals({ ...rows, fields: [{ field: 'created_at', form: 'view' }] });
    const created = groupChoices(totals, piet).find((choice) => choice.field === 'created_at')!;
    expect(created).toMatchObject({ periods: ['day', 'week', 'month'] });
    const daily = withPeriod(totals, created, 'day')!;
    expect(daily.totals?.groupBy).toEqual([{ field: 'created_at', per: 'day', as: 'day' }]);
    const back = withPeriod(daily, groupChoices(daily, piet).find((choice) => choice.field === 'created_at')!, null)!;
    expect(back.totals?.groupBy).toEqual([{ field: 'created_at' }]);
    const own: PlainAsk = { ...totals, totals: { groupBy: [{ field: 'created_at', per: 'day', as: 'signed_on' }], measures: [] } };
    expect(withPeriod(own, groupChoices(own, piet).find((choice) => choice.field === 'created_at')!, 'week')?.totals?.groupBy).toEqual([{ field: 'created_at', per: 'week', as: 'signed_on' }]);
    // The last group of totals without a measure stays.
    expect(withGroup(totals, created, false)).toBeNull();
  });

  it('offers count rows always, and the measures of a field as far as the line allows', () => {
    const start: PlainAsk = { ...rows, totals: { groupBy: [{ field: 'region' }], measures: [{ measure: 'countRows', as: 'leads' }, { field: 'customer_email', measure: 'countDistinct', as: 'people' }] } };
    const choices = measureChoices(start, sofie);
    expect(choices.map((choice) => choice.field)).toEqual([null, 'customer_email', 'requested_amount']);
    expect(choices[0]?.kinds).toEqual([{ measure: 'countRows', off: null, as: 'leads' }]);
    expect(choices[1]?.kinds.map((kind) => [kind.measure, kind.off, kind.as])).toEqual([
      ['count', 'notInLine', null],
      ['countDistinct', null, 'people'],
      ['sum', 'notNumber', null],
      ['average', 'notNumber', null],
    ]);
    expect(choices[2]?.kinds.filter((kind) => kind.off === null).map((kind) => kind.measure)).toEqual(['sum', 'average']);
    // For a reader of rows, a field they do not get as is on every row is greyed with why.
    const pietChoices = measureChoices(start, piet);
    expect(pietChoices.find((choice) => choice.field === 'customer_email')?.off).toEqual({ why: 'notAsIs', form: 'masked' });
    expect(pietChoices.find((choice) => choice.field === 'requested_amount')?.off).toBeNull();
  });

  it('names a new measure after the measure and its field, free in its totals, and adds or takes it off', () => {
    const start: PlainAsk = { ...rows, totals: { groupBy: [{ field: 'region' }], measures: [{ measure: 'countRows', as: 'count_rows' }] } };
    expect(measureName(start, 'average', 'requested_amount')).toBe('average_requested_amount');
    expect(measureName(start, 'countRows', null)).toBe('count_rows_2');
    expect(freeName(start, 'REGION')).toBe('REGION_2');
    expect(nameProblem(start, '1x')).toBe('sql');
    expect(nameProblem(start, 'Count_Rows')).toBe('taken');
    expect(nameProblem(start, 'amount')).toBeNull();
    const added = withMeasure(start, { field: 'requested_amount', measure: 'average', as: 'average_requested_amount' })!;
    expect(added.totals?.measures).toHaveLength(2);
    expect(summaryOf(asSeen(added), sofie)).toMatchObject({ groups: 1, measures: 2, k: 5, runs: true });
    expect(withMeasure(added, { field: 'requested_amount', measure: 'average', as: 'again' })).toBeNull();
    expect(withMeasure(added, { measure: 'countRows', as: 'leads' })).toBeNull();
    expect(withoutMeasure(added, 'count_rows')?.totals?.measures).toEqual([{ field: 'requested_amount', measure: 'average', as: 'average_requested_amount' }]);
    const alone: PlainAsk = { ...rows, totals: { groupBy: [], measures: [{ measure: 'countRows', as: 'leads' }] } };
    expect(withoutMeasure(alone, 'leads')).toBeNull();
  });

  it('lowers a personal field it groups by, as a field of rows', () => {
    const totals = toTotals({ ...rows, fields: [{ field: 'customer_email', form: 'view' }] });
    expect(summaryOf(asSeen(totals), piet)).toMatchObject({ runs: false, personal: [{ field: 'customer_email', asked: 'view', short: true }] });
    const lowered = withForm([totals], totals.name, 'customer_email', 'masked')[0]!;
    expect(lowered.totals?.groupBy).toEqual([{ field: 'customer_email', form: 'masked' }]);
    expect(summaryOf(asSeen(lowered), piet).runs).toBe(true);
  });
});
