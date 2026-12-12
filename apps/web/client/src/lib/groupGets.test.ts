import type { Line } from '@datahub/contracts/clearance';
import { addTexts, setLanguage } from '@datahub/ui/foundations/texts.svelte.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { TEXTS } from '../texts/index.js';
import { cardOf, changeItems, deleteItems, deleteTakes, type GroupGets, type HeldClearance, holdingOf, type PersonChanges } from './groupGets.js';

beforeAll(() => {
  addTexts(TEXTS);
  setLanguage('en');
});

const REGION_FLANDERS = [{ field: 'region', operator: 'eq' as const, values: ['Flanders'] }];
const FLANDERS: Line = { kind: 'grant', resources: { every: true }, rows: REGION_FLANDERS, fields: { only: [{ field: 'customer_email' }] }, form: 'view' };
/** On Leads, in Flanders, from 2026: two conditions, one on a day. */
const FLANDERS_2026: Line = {
  kind: 'grant',
  resources: { resource: 'r-leads' },
  rows: [...REGION_FLANDERS, { field: 'created_on', operator: 'ge', values: ['2026-01-01'] }],
  fields: { only: [{ field: 'customer_email' }] },
  form: 'view',
};
const held = (over: Partial<HeldClearance>): HeldClearance => ({ id: 'cl', name: 'sales-be', fullName: 'x.sales-be', automatic: null, lines: [], resources: 0, ceiling: false, personal: false, ...over });

const LEADS: GroupGets = {
  id: 'c-leads',
  name: 'Credit leads',
  ownerUnit: { id: 'g-credit', name: 'Credit team' },
  clearances: [held({ id: 'cl-leads', fullName: 'credit-leads.sales-be', lines: [FLANDERS], resources: 2, personal: true })],
  resourceNames: {},
  rowFields: {},
  sees: true,
};
const LEADS_2026: GroupGets = {
  ...LEADS,
  clearances: [held({ id: 'cl-leads', fullName: 'credit-leads.sales-be', lines: [FLANDERS_2026], resources: 1, personal: true })],
  resourceNames: { 'r-leads': 'Leads' },
  rowFields: {
    'r-leads': [
      { name: 'region', type: 'STRING' },
      { name: 'created_on', type: 'DATE' },
    ],
  },
};
const VISITS: GroupGets = {
  id: 'c-visits',
  name: 'Web visits',
  ownerUnit: { id: 'g-marketing', name: 'Marketing' },
  clearances: [held({ id: 'cl-visits', fullName: 'web-visits.sales-be', lines: [{ kind: 'block', resources: { every: true }, rows: [], fields: { only: [{ field: 'visitor_email' }] }, ceiling: 'hashed' }], ceiling: true })],
  resourceNames: {},
  rowFields: {},
  sees: true,
};
const INVOICES: GroupGets = {
  id: 'c-invoices',
  name: 'Invoices',
  ownerUnit: { id: 'g-finance', name: 'Finance' },
  clearances: [held({ id: 'cl-invoices', fullName: 'invoices.sales-be', lines: [{ kind: 'grant', resources: { every: true }, rows: [], fields: { only: [{ field: 'invoice_status' }] }, form: 'view' }], resources: 1 })],
  resourceNames: {},
  rowFields: {},
  sees: false,
};
const HELD = [LEADS, VISITS, INVOICES];

const person = (over: Partial<PersonChanges>): PersonChanges => ({ email: 'person.one@example.com', name: 'Person One', signedIn: true, active: true, collections: [], ...over });
const texts = (items: { kind: string; text: string; personal: boolean }[]) => items.map((item) => `${item.kind} ${item.text}${item.personal ? ' [pd]' : ''}`);

describe('What members get (FR-PL-34, DEC-UX-456)', () => {
  it('says on a card what a Clearance gives, in how many Resources, or that it is a ceiling', () => {
    expect(cardOf(LEADS.clearances[0]!, LEADS)).toBe('Customer_email, where region is Flanders, in 2 Resources');
    expect(cardOf(VISITS.clearances[0]!, VISITS)).toBe('Visitor_email at most hashed: a ceiling, which gives nothing and caps what other Groups give its members');
    expect(cardOf(held({ lines: [FLANDERS], resources: 0 }), LEADS)).toBe('Customer_email, where region is Flanders, in no published Resource yet');
    expect(cardOf(held({ automatic: 'owner', lines: [{ kind: 'grant', resources: { every: true }, rows: [], fields: { every: true }, form: 'view' }], resources: 11 }), LEADS)).toBe('View on everything, in 11 Resources');
  });

  it('says a Row filter by its condition, its conditions joined by and, in English and Dutch (DEC-UX-461)', () => {
    expect(cardOf(LEADS_2026.clearances[0]!, LEADS_2026)).toBe('Customer_email, where region is Flanders and created_on is on or after 1 Jan 2026, in Leads, in 1 Resource');
    setLanguage('nl');
    try {
      expect(cardOf(LEADS_2026.clearances[0]!, LEADS_2026)).toBe('Customer_email, waar region Flanders is en created_on op of na 1 jan 2026 valt, in Leads, in 1 Resource');
    } finally {
      setLanguage('en');
    }
  });

  it('says what changes for a colleague on some rows by the Row filters it holds under, the first and how many more, or else on some rows', () => {
    const where = (rows: { resource: string; rows: typeof REGION_FLANDERS }[]) =>
      person({ collections: [{ id: 'c-leads', seesWithout: true, seesWith: true, throughOther: false, dataTeam: false, changes: [{ field: 'customer_email', personal: true, without: 'none', with: 'view', someRows: true, where: rows }] }] });
    const wallonia = [{ field: 'region', operator: 'eq' as const, values: ['Wallonia'] }];
    expect(texts(changeItems(where([{ resource: 'r-leads', rows: REGION_FLANDERS }]), [LEADS_2026], 'add', 'Sales BE'))).toEqual(['gain Credit leads: customer_email, where region is Flanders [pd]']);
    expect(texts(changeItems(where([{ resource: 'r-leads', rows: REGION_FLANDERS }, { resource: 'r-contacts', rows: wallonia }]), [LEADS_2026], 'add', 'Sales BE'))).toEqual([
      'gain Credit leads: customer_email, where region is Flanders, and 1 more row filter [pd]',
    ]);
    expect(texts(changeItems(where([]), [LEADS_2026], 'remove', 'Sales BE'))).toEqual(['loss Credit leads: customer_email no longer seen, on some rows [pd]']);
    // A Collection new to them is said in the words of what the Group gives there, its Row filter by its condition.
    const fresh = person({ collections: [{ id: 'c-leads', seesWithout: false, seesWith: true, throughOther: false, dataTeam: false, changes: [] }] });
    expect(texts(changeItems(fresh, [LEADS_2026], 'add', 'Sales BE'))).toEqual(['gain Credit leads: customer_email, where region is Flanders and created_on is on or after 1 Jan 2026, in Leads [pd]']);
  });

  it('says what adding someone gains them, caps for them, or gives them already through another Group, which it never names', () => {
    const new_ = person({
      signedIn: false,
      collections: [
        { id: 'c-leads', seesWithout: false, seesWith: true, throughOther: false, dataTeam: false, changes: [{ field: 'customer_email', personal: true, without: 'none', with: 'view', someRows: true, where: [{ resource: 'r-leads', rows: REGION_FLANDERS }] }] },
        { id: 'c-visits', seesWithout: false, seesWith: false, throughOther: false, dataTeam: false, changes: [] },
        { id: 'c-invoices', seesWithout: false, seesWith: true, throughOther: false, dataTeam: false, changes: [{ field: 'invoice_status', personal: false, without: 'none', with: 'view', someRows: false, where: [] }] },
      ],
    });
    expect(texts(changeItems(new_, HELD, 'add', 'Sales BE', true))).toEqual(['gain Credit leads, customer_email, where region is Flanders [pd]', 'gain Invoices, invoice_status']);

    const other = person({
      collections: [
        { id: 'c-leads', seesWithout: true, seesWith: true, throughOther: true, dataTeam: false, changes: [] },
        { id: 'c-visits', seesWithout: true, seesWith: true, throughOther: true, dataTeam: false, changes: [{ field: 'visitor_email', personal: true, without: 'view', with: 'hashed', someRows: false, where: [] }] },
        { id: 'c-invoices', seesWithout: true, seesWith: true, throughOther: false, dataTeam: false, changes: [{ field: 'invoice_status', personal: false, without: 'none', with: 'view', someRows: false, where: [] }, { field: 'paid_at', personal: false, without: 'none', with: 'view', someRows: false, where: [] }] },
      ],
    });
    // What they lose first, then what they gain, then what stays as it was.
    expect(texts(changeItems(other, HELD, 'add', 'Sales BE'))).toEqual([
      'loss Web visits: visitor_email hashed, not as is, as Sales BE caps it [pd]',
      'gain Invoices: invoice_status, paid_at',
      'same Credit leads: nothing new, they already get it through another Group',
    ]);
    expect(texts(changeItems(other, HELD, 'add', 'Sales BE', true))).toEqual(['loss Web visits, visitor_email hashed, not as is [pd]', 'gain Invoices, invoice_status, paid_at', 'same Credit leads, nothing new']);
    expect(JSON.stringify(changeItems(other, HELD, 'add', 'Sales BE'))).not.toMatch(/g-|Brokers|Credit team/);
  });

  it('says what taking someone out loses them, what a ceiling no longer caps, and what they still get', () => {
    const member = person({
      collections: [
        { id: 'c-leads', seesWithout: false, seesWith: true, throughOther: false, dataTeam: false, changes: [{ field: 'customer_email', personal: true, without: 'none', with: 'view', someRows: true, where: [{ resource: 'r-leads', rows: REGION_FLANDERS }] }] },
        { id: 'c-visits', seesWithout: true, seesWith: true, throughOther: true, dataTeam: false, changes: [{ field: 'visitor_email', personal: true, without: 'view', with: 'hashed', someRows: false, where: [] }] },
        { id: 'c-invoices', seesWithout: true, seesWith: true, throughOther: false, dataTeam: false, changes: [] },
      ],
    });
    expect(texts(changeItems(member, HELD, 'remove', 'Sales BE'))).toEqual([
      'loss Credit leads: customer_email, where region is Flanders [pd]',
      'gain Web visits: visitor_email as is, not hashed, as Sales BE no longer caps it [pd]',
      'same Invoices: nothing lost, they still get it',
    ]);
  });

  it('says a Data Admin already gets it, as Data Team, not through another Group (DEC-UX-461)', () => {
    const admin = person({
      collections: [
        { id: 'c-leads', seesWithout: true, seesWith: true, throughOther: true, dataTeam: true, changes: [] },
        { id: 'c-invoices', seesWithout: true, seesWith: true, throughOther: true, dataTeam: true, changes: [] },
      ],
    });
    expect(texts(changeItems(admin, HELD, 'add', 'Sales BE'))).toEqual(['same Credit leads: nothing new, they already get it, as Data Team', 'same Invoices: nothing new, they already get it, as Data Team']);
    expect(texts(changeItems(admin, HELD, 'remove', 'Sales BE'))).toEqual(['same Credit leads: nothing lost, they still get it, as Data Team', 'same Invoices: nothing lost, they still get it, as Data Team']);
    expect(texts(changeItems(admin, HELD, 'add', 'Sales BE', true))).toEqual(['same Credit leads, nothing new', 'same Invoices, nothing new']);
    setLanguage('nl');
    try {
      expect(texts(changeItems(admin, [LEADS], 'add', 'Sales BE'))).toEqual(['same Credit leads: niets nieuws, ze krijgen het al, als Data Team']);
      expect(texts(changeItems(admin, [LEADS], 'remove', 'Sales BE'))).toEqual(['same Credit leads: niets kwijt, ze krijgen het nog, als Data Team']);
    } finally {
      setLanguage('en');
    }
  });

  it('names at most three fields, says a form taken away, and nothing for someone who can no longer sign in', () => {
    const fields = ['a', 'b', 'c', 'd', 'e'].map((field) => ({ field, personal: false, without: 'view' as const, with: 'none' as const, someRows: false, where: [] }));
    const many = person({ collections: [{ id: 'c-visits', seesWithout: true, seesWith: true, throughOther: false, dataTeam: false, changes: fields }] });
    expect(texts(changeItems(many, HELD, 'add', 'Sales BE'))).toEqual(['loss Web visits: a, b, c and 2 more no longer seen, as Sales BE caps it']);
    expect(changeItems(person({ active: false, collections: many.collections }), HELD, 'add', 'Sales BE')).toEqual([]);
  });

  it('counts for the list of Groups in how many Collections a Group holds Clearances, and how many (DEC-UX-461)', () => {
    expect(holdingOf({ collections: [LEADS, { ...VISITS, clearances: [...VISITS.clearances, ...INVOICES.clearances] }] })).toEqual({ collections: 2, clearances: 3 });
    expect(holdingOf({ collections: [] })).toEqual({ collections: 0, clearances: 0 });
  });

  it('lists what members lose when the Group is deleted, leaving out ceilings', () => {
    expect(deleteTakes(HELD)).toBe(true);
    expect(texts(deleteItems(HELD))).toEqual(['loss Credit leads: customer_email, where region is Flanders, in 2 Resources [pd]', 'loss Invoices: invoice_status, in 1 Resource']);
    expect(deleteTakes([VISITS])).toBe(false);
  });
});
