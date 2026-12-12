import { type Clearance, type Line, sightOf } from '@datahub/contracts/clearance';
import type { Note } from '@datahub/contracts/notes';
import { describe, expect, it } from 'vitest';
import { forCleared, formsOf } from './cleared.js';
import type { ResourceDetail } from './resources.js';

// Credit lead funnel, with placeholder fields only: two personal, one Not Offered.
const FIELDS = [
  { name: 'lead_id', classification: 'common' },
  { name: 'created_at', classification: 'common' },
  { name: 'region', classification: 'common' },
  { name: 'customer_email', classification: 'personal-data' },
  { name: 'customer_phone', classification: 'contact-details' },
  { name: 'kbc_batch_id', classification: null },
];
const LOOKS = [
  { name: 'common', mask: 'everything', hash: 'own', personal: false },
  { name: 'contact-details', mask: 'lastTwo', hash: 'linkable', personal: true },
  { name: 'personal-data', mask: 'firstLetterAndDomain', hash: 'own', personal: true },
] as const;
const CLASSIFICATIONS = LOOKS.map(({ name, personal }) => ({ name, personal }));
const RESOURCE = { id: 'r-funnel', published: true, fields: FIELDS };

const grant = (form: 'view' | 'masked' | 'hashed', only?: string): Line => ({ kind: 'grant', resources: { every: true }, rows: [], fields: only ? { only: [{ classification: only }] } : { every: true }, form });
const clearance = (lines: Line[]): Clearance => ({ name: 'credit-leads.externals', automatic: null, holders: [{ group: 'g-externals' }], lines });
const sight = (...lines: Line[]) => sightOf({ resource: RESOURCE, classifications: CLASSIFICATIONS, clearances: [clearance(lines)], runner: { user: 'u-kim', groups: ['g-externals'] } });

describe('the form a colleague gets each field in, once Clearance started (FR-PL-33)', () => {
  it('gives each field they get its form, a masked one with how its Classification masks, and leaves out the rest', () => {
    const forms = formsOf(sight(grant('view', 'common'), grant('masked', 'personal-data')), LOOKS);
    expect([...forms]).toEqual([
      ['lead_id', { form: 'view', personal: false, mask: null }],
      ['created_at', { form: 'view', personal: false, mask: null }],
      ['region', { form: 'view', personal: false, mask: null }],
      ['customer_email', { form: 'masked', personal: true, mask: 'firstLetterAndDomain' }],
    ]);
  });

  it('caps a grant by a block, and never gives a field Not Offered (DEC-PL-20, DEC-PL-22)', () => {
    const block: Line = { kind: 'block', resources: { every: true }, rows: [], fields: { only: [{ personal: true }] }, ceiling: 'hashed' };
    const forms = formsOf(sight(grant('view'), block), LOOKS);
    expect(forms.get('customer_email')).toEqual({ form: 'hashed', personal: true, mask: null });
    expect(forms.get('customer_phone')).toEqual({ form: 'hashed', personal: true, mask: null });
    expect(forms.has('kbc_batch_id')).toBe(false);
  });

  it('says a field differs per row where its form does, with which rows give which form (DEC-UX-465)', () => {
    const flanders = [{ field: 'region', operator: 'eq' as const, values: ['Flanders'] }];
    const rowsOnly: Line = { kind: 'grant', resources: { resource: 'r-funnel' }, rows: flanders, fields: { only: [{ classification: 'personal-data' }] }, form: 'view' };
    // As is in Flanders, masked elsewhere.
    const both = formsOf(sight(grant('view', 'common'), grant('masked', 'personal-data'), rowsOnly), LOOKS);
    expect(both.get('customer_email')).toEqual({
      form: 'rows',
      personal: true,
      mask: 'firstLetterAndDomain',
      rows: [
        { on: flanders, form: 'view', by: 'credit-leads.externals' },
        { on: 'other', form: 'masked', by: 'credit-leads.externals' },
      ],
    });
    // As is in Flanders only, nothing elsewhere.
    expect(formsOf(sight(grant('view', 'common'), rowsOnly), LOOKS).get('customer_email')).toEqual({
      form: 'rows',
      personal: true,
      mask: null,
      rows: [
        { on: flanders, form: 'view', by: 'credit-leads.externals' },
        { on: 'other', form: 'none', by: null },
      ],
    });
  });

  it('names no field the colleague does not get in which rows give which form (DEC-PL-20)', () => {
    const flanders = [{ field: 'region', operator: 'eq' as const, values: ['Flanders'] }];
    const rowsOnly: Line = { kind: 'grant', resources: { resource: 'r-funnel' }, rows: flanders, fields: { only: [{ classification: 'personal-data' }] }, form: 'masked' };
    const forms = formsOf(sight(grant('view', 'personal-data'), { ...rowsOnly, form: 'view', fields: { only: [{ classification: 'contact-details' }] } }), LOOKS);
    // region is not given: its rows are some rows.
    expect(forms.has('region')).toBe(false);
    expect(forms.get('customer_phone')?.rows?.map((one) => one.on)).toEqual(['some', 'other']);
  });

  it('gives only the rows they see, and no other row where every row they see is named', () => {
    const flanders = [{ field: 'region', operator: 'eq' as const, values: ['Flanders'] }];
    const line = (form: 'view' | 'masked', classification: string): Line => ({ kind: 'grant', resources: { resource: 'r-funnel' }, rows: flanders, fields: { only: [{ classification }] }, form });
    // Kim sees the leads in Flanders only: the email as is there is as is on every row they see.
    const forms = formsOf(sight(line('view', 'common'), line('view', 'personal-data')), LOOKS);
    expect(forms.get('customer_email')).toEqual({ form: 'view', personal: true, mask: null });
    expect(forms.get('region')).toEqual({ form: 'view', personal: false, mask: null });
  });

  it('says a field comes in totals where only a line in totals lists it, with its smallest group, and leaves out the rest', () => {
    const totals: Line = { kind: 'totals', resource: 'r-funnel', rows: [], k: 5, groupBy: ['region'], measures: [{ field: 'lead_id', measure: 'count' }], filterOn: [] };
    const forms = formsOf(sight(totals), LOOKS);
    expect([...forms.keys()]).toEqual(['lead_id', 'region']);
    expect(forms.get('region')).toEqual({ form: 'totals', personal: false, mask: null, rows: [{ on: [], form: 'totals', by: 'credit-leads.externals', k: 5 }] });
    // A grant capped by a line in totals comes in totals too, as Test says.
    expect(formsOf(sight(grant('view', 'common'), totals), LOOKS).get('region')).toMatchObject({ form: 'totals' });
    expect(formsOf(sight(grant('view', 'common'), totals), LOOKS).has('created_at')).toBe(false);
  });

  it('takes `personal-data` for personal and masks everything when the looks of the Classifications are not known', () => {
    expect(formsOf(sight(grant('masked')), []).get('customer_email')).toEqual({ form: 'masked', personal: true, mask: 'everything' });
    expect(formsOf(sight(grant('masked')), []).get('customer_phone')).toEqual({ form: 'masked', personal: false, mask: 'everything' });
  });
});

/** Credit lead funnel as catalogue reads it for a colleague before Clearance, every field naming somewhere. */
function funnel(): ResourceDetail {
  const field = (name: string) => ({ name, position: null, dataType: 'STRING', description: '', businessDescription: '', hidden: null, locked: [] });
  const note = (title: string, about: string[]) => ({ title, about, conditions: [] }) as unknown as Note;
  const step = { fieldsMissing: ['lead_id', 'customer_email'] };
  return {
    id: 'r-funnel',
    collectionId: 'c-credit',
    fields: FIELDS.map((one) => field(one.name)),
    visibleFields: 6,
    details: {
      partition: { field: 'customer_email', unit: 'DAY' },
      clusterBy: ['region', 'customer_phone'],
      grain: ['lead_id', 'customer_email'],
      typeFields: [
        { field: 'created_at', role: 'happenedAt', origin: 'here' },
        { field: 'customer_email', role: 'about', origin: 'here' },
      ],
      mappings: [
        { field: 'lead_id', kind: 'is', relationType: null, identity: 'lead.leadId', subject: null, origin: 'here', inDomainModel: true },
        { field: 'region', kind: 'relation', relationType: 'in', identity: 'region.regionId', subject: 'customer_email', origin: 'here', inDomainModel: true },
        { field: 'customer_phone', kind: 'relation', relationType: 'of', identity: 'person.phone', subject: 'lead_id', origin: 'here', inDomainModel: true },
      ],
    },
    typeState: { missing: [{ kind: 'unmarked', field: 'kbc_batch_id' }, { kind: 'unmarked', field: 'region' }, { kind: 'sentence' }], gone: [] },
    card: { dateField: 'customer_email', keyFields: ['lead_id', 'customer_email'], notes: [note('On leads.', ['lead_id']), note('On emails.', ['customer_email']), note('On all.', [])] },
    changes: [{ field: 'kbc_batch_id', change: 'added' }, { field: 'region', change: 'retyped' }],
    descriptionChanges: [{ field: 'customer_phone' }, { field: null }, { field: 'lead_id' }],
    reports: [{ field: 'customer_phone' }, { field: null }],
    journey: { steps: [step], next: 'fields', ready: false, open: [] },
  } as unknown as ResourceDetail;
}

describe('a Resource as a colleague reads it once Clearance started (FR-PL-33, TR-PL-22)', () => {
  it('keeps only the fields they get, each with its form, and drops every other name', () => {
    const cleared = forCleared(funnel(), sight(grant('view', 'common')), LOOKS);
    expect(cleared.cleared).toBe(true);
    expect(cleared.fields.map((field) => [field.name, field.gets?.form])).toEqual([
      ['lead_id', 'view'],
      ['created_at', 'view'],
      ['region', 'view'],
    ]);
    expect(cleared.visibleFields).toBe(3);
    expect(cleared.details).toMatchObject({ partition: null, clusterBy: ['region'], grain: ['lead_id'] });
    expect(cleared.details.typeFields.map((one) => one.field)).toEqual(['created_at']);
    expect(cleared.details.mappings.map((one) => [one.field, one.subject])).toEqual([
      ['lead_id', null],
      ['region', null],
    ]);
    expect(cleared.typeState.missing).toEqual([{ kind: 'unmarked', field: 'region' }, { kind: 'sentence' }]);
    expect(cleared.card).toMatchObject({ dateField: null, keyFields: ['lead_id'] });
    expect(cleared.card.notes.map((one) => one.title)).toEqual(['On leads.', 'On all.']);
    expect(cleared.changes.map((one) => one.field)).toEqual(['region']);
    expect(cleared.descriptionChanges.map((one) => one.field)).toEqual([null, 'lead_id']);
    expect(cleared.reports.map((one) => one.field)).toEqual([null]);
    expect(cleared.journey.steps[0]?.fieldsMissing).toEqual(['lead_id']);
    expect(JSON.stringify(cleared)).not.toMatch(/customer_email|customer_phone|kbc_batch_id/);
  });

  it('keeps what names a field they get masked, with how it looks', () => {
    const cleared = forCleared(funnel(), sight(grant('view', 'common'), grant('masked', 'personal-data')), LOOKS);
    expect(cleared.fields.find((field) => field.name === 'customer_email')?.gets).toEqual({ form: 'masked', personal: true, mask: 'firstLetterAndDomain' });
    expect(cleared.details.partition).toEqual({ field: 'customer_email', unit: 'DAY' });
    expect(cleared.card.dateField).toBe('customer_email');
    expect(cleared.details.mappings.find((one) => one.field === 'region')?.subject).toBe('customer_email');
  });

  it('keeps a field that differs per row or comes in totals, with what names it', () => {
    const totals: Line = { kind: 'totals', resource: 'r-funnel', rows: [], k: 5, groupBy: ['region', 'customer_email'], measures: [], filterOn: [] };
    const cleared = forCleared(funnel(), sight(totals), LOOKS);
    expect(cleared.fields.map((field) => [field.name, field.gets?.form])).toEqual([
      ['region', 'totals'],
      ['customer_email', 'totals'],
    ]);
    expect(cleared.details.partition).toEqual({ field: 'customer_email', unit: 'DAY' });
    expect(cleared.details.clusterBy).toEqual(['region']);
  });

  it('keeps a partitioning on the time its rows were loaded, which names no field (DEC-SR-59 (3))', () => {
    const loaded = funnel();
    loaded.details.partition = { field: '_PARTITIONTIME', unit: 'day' };
    expect(forCleared(loaded, sight(grant('view', 'common')), LOOKS).details.partition).toEqual({ field: '_PARTITIONTIME', unit: 'day' });
  });
});
