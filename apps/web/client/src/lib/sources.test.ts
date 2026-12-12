import type { Condition } from '@datahub/contracts/row-filter';
import type { SourceAsk } from '@datahub/contracts/source-cte';
import { describe, expect, it } from 'vitest';
import { fieldChoices, fieldLines, formChoices, isPersonalField, loweringOf, onlyTotals, type ResourceSource, summaryOf, withFields, withForm, withRows, withTicked } from './sources.js';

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

const ask = (form: SourceAsk['fields'][number]['form'], rows: Condition[] = []): SourceAsk => ({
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

  it('offers the forms from the most open the User may see, each with how it looks', () => {
    const [, email] = fieldLines(ask('masked'), funnel);
    expect(formChoices(email!, funnel)).toEqual([
      { form: 'view', allowed: false, example: null },
      { form: 'masked', allowed: true, example: 'j••@example.com' },
      { form: 'hashed', allowed: true, example: '5f2c…e81a' },
    ]);
  });

  it('sums the line up in quiet words, with what keeps it from running', () => {
    expect(summaryOf(ask('masked', [FLANDERS]), funnel)).toMatchObject({ kind: 'rows', fields: 2, of: 3, filtered: 1, runs: true, errors: [] });
    expect(summaryOf(ask('view'), funnel)).toMatchObject({ runs: false, errors: [], personal: [{ field: 'customer_email', short: true }] });
    const gone = { ...ask('masked'), rows: [{ field: 'notes', operator: 'notNull' as const, values: [] }] };
    expect(summaryOf(gone, funnel).errors).toEqual([{ problem: 'unknownField', field: 'notes' }]);
  });

  it('lowers one field of one Source CTE, and changes one Filter, leaving the rest', () => {
    const other: SourceAsk = { name: 'lead_response_time', resource: 'r-time', rows: [], fields: [{ field: 'customer_email', form: 'view' }] };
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
    const one: SourceAsk = { ...ask('masked'), fields: [{ field: 'customer_email', form: 'masked' }] };
    expect(withTicked(one, more, 'lead_id', true)).toEqual([
      { field: 'lead_id', form: 'view' },
      { field: 'customer_email', form: 'masked' },
    ]);
    expect(withTicked(one, more, 'notes', true)).toBeNull();
    expect(withTicked(one, more, 'customer_email', false)).toBeNull();
    expect(withTicked(ask('masked'), more, 'lead_id', false)).toEqual([{ field: 'customer_email', form: 'masked' }]);
  });

  it('keeps the fields of one line as chosen from then on, leaving the rest', () => {
    const other: SourceAsk = { name: 'other', resource: 'r-other', rows: [], fields: [{ field: 'x', form: 'view' }] };
    expect(withFields([ask('masked'), other], 'credit_lead_funnel', [{ field: 'lead_id', form: 'view' }])).toEqual([
      { ...ask('masked'), fields: [{ field: 'lead_id', form: 'view' }], chosen: true },
      other,
    ]);
  });
});
