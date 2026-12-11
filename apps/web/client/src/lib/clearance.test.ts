import type { Line } from '@datahub/contracts/clearance';
import { completePermissions, NO_PERMISSIONS } from '@datahub/contracts/permissions';
import { addTexts, setLanguage } from '@datahub/ui/foundations/texts.svelte.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { TEXTS } from '../texts/index.js';
import {
  type ClearanceState,
  type ClearanceView,
  confirmProgress,
  type FieldLabel,
  givesOf,
  groupedForms,
  labelOf,
  labelTally,
  lineTally,
  lineWords,
  linesNaming,
  mayManageClearances,
  notOfferedYet,
  opensPersonalWide,
  saveSentence,
  templateHolders,
  templateLines,
  testColumns,
} from './clearance.js';

beforeAll(() => {
  addTexts(TEXTS);
  setLanguage('en');
});

const COMMON_GRANT: Line = { kind: 'grant', resources: { every: true }, rows: [], fields: { only: [{ classification: 'common' }] }, form: 'view' };
const EVERYTHING: Line = { kind: 'grant', resources: { every: true }, rows: [], fields: { every: true }, form: 'view' };
const CLASSIFICATIONS = [
  { name: 'common', personal: false },
  { name: 'personal-data', personal: true },
  { name: 'customer-email', personal: true },
];

function clearance(overrides: Partial<ClearanceView>): ClearanceView {
  return {
    id: 'cl-1',
    name: 'company',
    fullName: 'credit-leads.company',
    automatic: null,
    forApplications: false,
    description: '',
    holders: [],
    lines: [],
    createdAt: '2026-12-01T10:00:00Z',
    updatedAt: '2026-12-01T10:00:00Z',
    updatedByName: 'Sam Example',
    problems: [],
    ...overrides,
  };
}

const field = (overrides: Partial<FieldLabel>): FieldLabel => ({ field: 'lead_id', classification: null, labelled: false, suggestion: null, locked: [], ...overrides });

function state(overrides: Partial<ClearanceState> = {}): ClearanceState {
  return {
    collection: { id: 'c-1', name: 'Credit leads', ownerUnitId: 'g-owner', visibility: 'private', startedAt: null },
    classifications: CLASSIFICATIONS.map((one) => ({ ...one, fullName: `credit-leads.${one.name}`, description: '', mask: 'everything', hash: 'own', fixed: one.name !== 'customer-email', fields: 0, namedIn: [] })),
    clearances: [],
    resources: [],
    ...overrides,
  };
}

describe('who may manage the Clearances of a Collection (DEC-PL-27)', () => {
  it('follows the reach of clearances.manage: every Collection, or those of their Owner Units', () => {
    const every = completePermissions({ 'clearances.manage': { on: true, values: { reach: 'every' } } });
    const theirs = completePermissions({ 'clearances.manage': { on: true, values: { reach: 'theirs' } } });
    expect(mayManageClearances(every, 'g-owner', [])).toBe(true);
    expect(mayManageClearances(theirs, 'g-owner', ['g-owner'])).toBe(true);
    expect(mayManageClearances(theirs, 'g-owner', ['g-other'])).toBe(false);
    expect(mayManageClearances(NO_PERMISSIONS, 'g-owner', ['g-owner'])).toBe(false);
  });
});

describe('the list of Clearances (FR-PL-25)', () => {
  it('counts the lines of a Clearance per kind', () => {
    const totals: Line = { kind: 'totals', resource: 'r-1', rows: [], k: 5, groupBy: ['region'], measures: [], filterOn: [] };
    expect(lineTally([COMMON_GRANT, totals])).toBe('1 grant · 1 aggregate line');
    expect(lineTally([COMMON_GRANT, COMMON_GRANT])).toBe('2 grants');
    expect(lineTally([])).toBe('no lines yet');
  });

  it('writes what a Clearance gives from its lines (DEC-PL-28)', () => {
    const nameOf = (id: string) => (id === 'r-1' ? 'Credit lead funnel' : id);
    expect(givesOf(clearance({ automatic: 'owner', lines: [EVERYTHING] }), nameOf)).toBe('View on everything');
    expect(givesOf(clearance({ automatic: 'datateam', lines: [EVERYTHING] }), nameOf)).toBe('View on everything, never capped');
    expect(givesOf(clearance({ lines: [] }), nameOf)).toBe('Nothing yet');
    expect(givesOf(clearance({ lines: [COMMON_GRANT] }), nameOf)).toBe('Every common field');
    const flanders: Line = { kind: 'grant', resources: { resource: 'r-1' }, rows: [{ field: 'region', operator: 'eq', values: ['Flanders'] }], fields: { only: [{ classification: 'customer-email' }] }, form: 'view' };
    expect(givesOf(clearance({ lines: [flanders] }), nameOf)).toBe('Every customer-email field, on some rows, in Credit lead funnel');
    const capped: Line = { kind: 'block', resources: { every: true }, rows: [], fields: { only: [{ personal: true }] }, ceiling: 'masked' };
    const hashed: Line = { kind: 'grant', resources: { every: true }, rows: [], fields: { only: [{ classification: 'customer-email' }] }, form: 'hashed' };
    const totals: Line = { kind: 'totals', resource: 'r-1', rows: [], k: 5, groupBy: [], measures: [], filterOn: [] };
    expect(givesOf(clearance({ lines: [capped] }), nameOf)).toBe('Every personal Classification at most masked');
    expect(givesOf(clearance({ lines: [hashed, totals] }), nameOf)).toBe('Every customer-email field hashed; Credit lead funnel only in totals');
  });
});

describe('the Classification of fields (FR-PL-32, DEC-PL-25)', () => {
  const fields = [
    field({ field: 'lead_id', suggestion: { classification: 'common', why: null } }),
    field({ field: 'customer_email', suggestion: { classification: 'personal-data', why: 'email' } }),
    field({ field: '_loaded_at', suggestion: { classification: null, why: 'hidden' } }),
    field({ field: 'region', classification: 'customer-email', labelled: true }),
  ];

  it('takes what Data Hub suggests until someone labels a field', () => {
    expect(fields.map(labelOf)).toEqual(['common', 'personal-data', null, 'customer-email']);
    expect(labelTally(fields, CLASSIFICATIONS)).toEqual({ common: 1, personal: 2, notOffered: 1, other: 0 });
  });

  it('lists the new fields of confirmed Resources as Not Offered yet, and how many Resources are confirmed', () => {
    const read = state({
      resources: [
        { id: 'r-1', displayName: 'Credit lead funnel', published: true, confirmed: { byName: 'Sam Example', at: '2026-12-02T10:00:00Z' }, fields: [field({ field: 'lead_id', classification: 'common', labelled: true }), field({ field: 'notes' })] },
        { id: 'r-2', displayName: 'Lead sources', published: true, confirmed: null, fields: [field({ field: 'source', suggestion: { classification: 'common', why: null } })] },
      ],
    });
    expect(notOfferedYet(read).map((one) => `${one.resource.id}:${one.field.field}`)).toEqual(['r-1:notes']);
    expect(confirmProgress(read)).toEqual({ confirmed: 1, total: 2 });
  });
});

describe('saving a Clearance (FR-PL-27)', () => {
  const personal: Line = { kind: 'grant', resources: { every: true }, rows: [], fields: { only: [{ classification: 'common' }, { personal: true }] }, form: 'view' };

  it('asks first only when personal data opens to All Users or to an application', () => {
    const read = state();
    const company = { holders: [{ allUsers: true as const }], lines: [COMMON_GRANT] };
    expect(opensPersonalWide(company, { ...company, lines: [personal] }, read)).toEqual(['personal-data', 'customer-email']);
    expect(opensPersonalWide(company, { ...company, lines: [COMMON_GRANT] }, read)).toEqual([]);
    // A Group is not wide: nothing to ask.
    expect(opensPersonalWide({ holders: [{ group: 'g-1' }], lines: [] }, { holders: [{ group: 'g-1' }], lines: [personal] }, read)).toEqual([]);
    // What was already open to them is not asked again; opening it to All Users is.
    expect(opensPersonalWide({ holders: [{ allUsers: true }], lines: [personal] }, { holders: [{ allUsers: true }], lines: [personal] }, read)).toEqual([]);
    expect(opensPersonalWide({ holders: [{ group: 'g-1' }], lines: [personal] }, { holders: [{ allUsers: true }], lines: [personal] }, read)).toEqual(['personal-data', 'customer-email']);
  });

  it('asks too for a personal field named on a line of one Resource', () => {
    const read = state({ resources: [{ id: 'r-1', displayName: 'Credit lead funnel', published: true, confirmed: null, fields: [field({ field: 'customer_email', classification: 'customer-email', labelled: true })] }] });
    const line: Line = { kind: 'grant', resources: { resource: 'r-1' }, rows: [], fields: { only: [{ field: 'customer_email' }] }, form: 'view' };
    expect(opensPersonalWide({ holders: [{ application: 'crm-sync' }], lines: [] }, { holders: [{ application: 'crm-sync' }], lines: [line] }, read)).toEqual(['customer-email']);
  });

  it('says what saving changes in one sentence', () => {
    const before = clearance({ lines: [COMMON_GRANT], holders: [{ group: 'g-1' }] });
    expect(saveSentence(before, { ...before, lines: [EVERYTHING] })).toBe('1 change, not saved yet: its lines.');
    expect(saveSentence(before, { ...before, holders: [{ group: 'g-2' }], description: 'For sales' })).toBe('2 changes, not saved yet: its holders, its description.');
    expect(saveSentence(before, before)).toBe('Nothing changed.');
  });

  it('starts a new Clearance from a template: common on every Resource to All Users or a Group, or empty (FR-PL-28)', () => {
    expect(templateLines('company')).toEqual([COMMON_GRANT]);
    expect(templateHolders('company')).toEqual([{ allUsers: true }]);
    expect(templateHolders('group', 'g-1')).toEqual([{ group: 'g-1' }]);
    expect(templateLines('empty')).toEqual([]);
    expect(templateHolders('empty')).toEqual([]);
  });
});

describe('Test (FR-PL-29)', () => {
  it('has a column per holder, once: the Data Team, the Owner Unit, All Users, Groups, Users, applications', () => {
    const read = state({
      clearances: [
        clearance({ id: 'o', automatic: 'owner', holders: [{ group: 'g-owner' }] }),
        clearance({ id: 'd', automatic: 'datateam', holders: [{ group: '.datateam' }] }),
        clearance({ id: 'a', holders: [{ application: 'crm-sync' }], forApplications: true }),
        clearance({ id: 'b', holders: [{ group: 'g-sales' }, { allUsers: true }] }),
        clearance({ id: 'c', holders: [{ group: 'g-sales' }, { user: 'u-1' }, { group: 'g-owner' }] }),
      ],
    });
    const columns = testColumns(read);
    expect(columns.map((column) => column.key)).toEqual(['datateam', 'group:g-owner', 'allUsers', 'group:g-sales', 'user:u-1', 'application:crm-sync']);
    expect(columns.find((column) => column.kind === 'allUsers')?.runner).toEqual({ groups: [] });
    expect(columns.find((column) => column.kind === 'application')?.runner).toEqual({ application: 'crm-sync' });
  });

  it('groups the fields of a Resource by what they get and through which Clearance', () => {
    const groups = groupedForms([
      { field: 'lead_id', classification: 'common', form: 'view', by: 'credit-leads.company' },
      { field: 'customer_email', classification: 'customer-email', form: 'hashed', by: 'credit-leads.crm-sync' },
      { field: 'region', classification: 'common', form: 'view', by: 'credit-leads.company' },
      { field: 'notes', classification: null, form: 'none', by: null },
    ]);
    expect(groups).toEqual([
      { fields: ['lead_id', 'region'], form: 'view', by: 'credit-leads.company' },
      { fields: ['customer_email'], form: 'hashed', by: 'credit-leads.crm-sync' },
      { fields: ['notes'], form: 'none', by: null },
    ]);
  });
});

describe('one Classification (FR-PL-31)', () => {
  it('lists the lines that name it, by its name or as every personal Classification, in a few words', () => {
    const block: Line = { kind: 'block', resources: { every: true }, rows: [], fields: { only: [{ personal: true }] }, ceiling: 'masked' };
    const email: Line = { kind: 'grant', resources: { resource: 'r-1' }, rows: [{ field: 'region', operator: 'eq', values: ['Flanders'] }], fields: { only: [{ classification: 'customer-email' }] }, form: 'view' };
    const clearances = [clearance({ id: 'a', lines: [COMMON_GRANT] }), clearance({ id: 'b', lines: [email, block] })];
    const named = linesNaming(clearances, { name: 'customer-email', personal: true });
    expect(named.map((one) => [one.clearance.id, one.personal])).toEqual([
      ['b', false],
      ['b', true],
    ]);
    expect(linesNaming(clearances, { name: 'common', personal: false }).map((one) => one.clearance.id)).toEqual(['a']);
    const nameOf = (id: string) => (id === 'r-1' ? 'Credit lead funnel' : id);
    expect(lineWords(email, nameOf)).toBe('Grant view · Credit lead funnel · on some rows');
    expect(lineWords(block, nameOf)).toBe('Block at most masked · Every Resource');
  });
});
