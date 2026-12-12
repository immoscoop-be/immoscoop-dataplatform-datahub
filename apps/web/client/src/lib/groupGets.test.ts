import type { Line } from '@datahub/contracts/clearance';
import { addTexts, setLanguage } from '@datahub/ui/foundations/texts.svelte.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { TEXTS } from '../texts/index.js';
import { cardOf, changeItems, deleteItems, deleteTakes, type GroupGets, type HeldClearance, type PersonChanges } from './groupGets.js';

beforeAll(() => {
  addTexts(TEXTS);
  setLanguage('en');
});

const FLANDERS: Line = { kind: 'grant', resources: { every: true }, rows: [{ field: 'region', operator: 'eq', values: ['Flanders'] }], fields: { only: [{ field: 'customer_email' }] }, form: 'view' };
const held = (over: Partial<HeldClearance>): HeldClearance => ({ id: 'cl', name: 'sales-be', fullName: 'x.sales-be', automatic: null, lines: [], resources: 0, ceiling: false, personal: false, ...over });

const LEADS: GroupGets = {
  id: 'c-leads',
  name: 'Credit leads',
  ownerUnit: { id: 'g-credit', name: 'Credit team' },
  clearances: [held({ id: 'cl-leads', fullName: 'credit-leads.sales-be', lines: [FLANDERS], resources: 2, personal: true })],
  resourceNames: {},
  sees: true,
};
const VISITS: GroupGets = {
  id: 'c-visits',
  name: 'Web visits',
  ownerUnit: { id: 'g-marketing', name: 'Marketing' },
  clearances: [held({ id: 'cl-visits', fullName: 'web-visits.sales-be', lines: [{ kind: 'block', resources: { every: true }, rows: [], fields: { only: [{ field: 'visitor_email' }] }, ceiling: 'hashed' }], ceiling: true })],
  resourceNames: {},
  sees: true,
};
const INVOICES: GroupGets = {
  id: 'c-invoices',
  name: 'Invoices',
  ownerUnit: { id: 'g-finance', name: 'Finance' },
  clearances: [held({ id: 'cl-invoices', fullName: 'invoices.sales-be', lines: [{ kind: 'grant', resources: { every: true }, rows: [], fields: { only: [{ field: 'invoice_status' }] }, form: 'view' }], resources: 1 })],
  resourceNames: {},
  sees: false,
};
const HELD = [LEADS, VISITS, INVOICES];

const person = (over: Partial<PersonChanges>): PersonChanges => ({ email: 'person.one@example.com', name: 'Person One', signedIn: true, active: true, collections: [], ...over });
const texts = (items: { kind: string; text: string; personal: boolean }[]) => items.map((item) => `${item.kind} ${item.text}${item.personal ? ' [pd]' : ''}`);

describe('What members get (FR-PL-34, DEC-UX-456)', () => {
  it('says on a card what a Clearance gives, in how many Resources, or that it is a ceiling', () => {
    expect(cardOf(LEADS.clearances[0]!, LEADS)).toBe('Customer_email, on some rows, in 2 Resources');
    expect(cardOf(VISITS.clearances[0]!, VISITS)).toBe('Visitor_email at most hashed: a ceiling, which gives nothing and caps what other Groups give its members');
    expect(cardOf(held({ lines: [FLANDERS], resources: 0 }), LEADS)).toBe('Customer_email, on some rows, in no published Resource yet');
    expect(cardOf(held({ automatic: 'owner', lines: [{ kind: 'grant', resources: { every: true }, rows: [], fields: { every: true }, form: 'view' }], resources: 11 }), LEADS)).toBe('View on everything, in 11 Resources');
  });

  it('says what adding someone gains them, caps for them, or gives them already through another Group, which it never names', () => {
    const new_ = person({
      signedIn: false,
      collections: [
        { id: 'c-leads', seesWithout: false, seesWith: true, throughOther: false, changes: [{ field: 'customer_email', personal: true, without: 'none', with: 'view', someRows: true }] },
        { id: 'c-visits', seesWithout: false, seesWith: false, throughOther: false, changes: [] },
        { id: 'c-invoices', seesWithout: false, seesWith: true, throughOther: false, changes: [{ field: 'invoice_status', personal: false, without: 'none', with: 'view', someRows: false }] },
      ],
    });
    expect(texts(changeItems(new_, HELD, 'add', 'Sales BE', true))).toEqual(['gain Credit leads, customer_email, on some rows [pd]', 'gain Invoices, invoice_status']);

    const other = person({
      collections: [
        { id: 'c-leads', seesWithout: true, seesWith: true, throughOther: true, changes: [] },
        { id: 'c-visits', seesWithout: true, seesWith: true, throughOther: true, changes: [{ field: 'visitor_email', personal: true, without: 'view', with: 'hashed', someRows: false }] },
        { id: 'c-invoices', seesWithout: true, seesWith: true, throughOther: false, changes: [{ field: 'invoice_status', personal: false, without: 'none', with: 'view', someRows: false }, { field: 'paid_at', personal: false, without: 'none', with: 'view', someRows: false }] },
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
        { id: 'c-leads', seesWithout: false, seesWith: true, throughOther: false, changes: [{ field: 'customer_email', personal: true, without: 'none', with: 'view', someRows: true }] },
        { id: 'c-visits', seesWithout: true, seesWith: true, throughOther: true, changes: [{ field: 'visitor_email', personal: true, without: 'view', with: 'hashed', someRows: false }] },
        { id: 'c-invoices', seesWithout: true, seesWith: true, throughOther: false, changes: [] },
      ],
    });
    expect(texts(changeItems(member, HELD, 'remove', 'Sales BE'))).toEqual([
      'loss Credit leads: customer_email, on some rows [pd]',
      'gain Web visits: visitor_email as is, not hashed, as Sales BE no longer caps it [pd]',
      'same Invoices: nothing lost, they still get it',
    ]);
  });

  it('names at most three fields, says a form taken away, and nothing for someone who can no longer sign in', () => {
    const fields = ['a', 'b', 'c', 'd', 'e'].map((field) => ({ field, personal: false, without: 'view' as const, with: 'none' as const, someRows: false }));
    const many = person({ collections: [{ id: 'c-visits', seesWithout: true, seesWith: true, throughOther: false, changes: fields }] });
    expect(texts(changeItems(many, HELD, 'add', 'Sales BE'))).toEqual(['loss Web visits: a, b, c and 2 more no longer seen, as Sales BE caps it']);
    expect(changeItems(person({ active: false, collections: many.collections }), HELD, 'add', 'Sales BE')).toEqual([]);
  });

  it('lists what members lose when the Group is deleted, leaving out ceilings', () => {
    expect(deleteTakes(HELD)).toBe(true);
    expect(texts(deleteItems(HELD))).toEqual(['loss Credit leads: customer_email, on some rows, in 2 Resources [pd]', 'loss Invoices: invoice_status, in 1 Resource']);
    expect(deleteTakes([VISITS])).toBe(false);
  });
});
