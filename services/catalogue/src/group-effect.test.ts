import type { Clearance, Line } from '@datahub/contracts/clearance';
import { describe, expect, it } from 'vitest';
import type { HeldCollection } from './clearances.js';
import { changesFor, getsOf } from './group-effect.js';

// Placeholder Groups and people only: Sales BE holds a Clearance in Credit leads and a ceiling in Web visits.
const EVERYTHING: Line[] = [{ kind: 'grant', resources: { every: true }, rows: [], fields: { every: true }, form: 'view' }];
const FLANDERS = [{ field: 'region', operator: 'eq' as const, values: ['Flanders'] }];

function clearance(name: string, holders: Clearance['holders'], lines: Line[], automatic: Clearance['automatic'] = null) {
  return { id: `id-${name}`, name, clearance: { name: `credit-leads.${name}`, automatic, holders, lines } };
}

const credit: HeldCollection = {
  collection: { id: 'c-credit', name: 'Credit leads', ownerUnit: { id: 'g-credit', name: 'Credit team' } },
  classifications: [
    { name: 'common', personal: false },
    { name: 'personal-data', personal: true },
    { name: 'customer-email', personal: true },
  ],
  resources: [
    {
      id: 'r-leads',
      displayName: 'Leads',
      published: true,
      fields: [
        { name: 'lead_id', classification: 'common' },
        { name: 'region', classification: 'common' },
        { name: 'customer_email', classification: 'customer-email' },
      ],
    },
    { id: 'r-contacts', displayName: 'Lead contacts', published: true, fields: [{ name: 'customer_email', classification: 'customer-email' }] },
    { id: 'r-draft', displayName: 'Draft leads', published: false, fields: [{ name: 'lead_id', classification: 'common' }] },
  ],
  clearances: [
    clearance('owner', [{ group: 'g-credit' }], EVERYTHING, 'owner'),
    clearance('datateam', [{ group: '.datateam' }], EVERYTHING, 'datateam'),
    clearance('company', [{ allUsers: true }], [{ kind: 'grant', resources: { every: true }, rows: [], fields: { only: [{ classification: 'common' }] }, form: 'view' }]),
    clearance('sales-be', [{ group: 'g-sales-be' }], [
      { kind: 'grant', resources: { resource: 'r-leads' }, rows: FLANDERS, fields: { only: [{ field: 'customer_email' }] }, form: 'view' },
      { kind: 'grant', resources: { resource: 'r-draft' }, rows: [], fields: { every: true }, form: 'view' },
      { kind: 'grant', resources: { every: true, except: ['r-draft', 'r-leads'] }, rows: [], fields: { only: [{ classification: 'customer-email' }] }, form: 'view' },
    ]),
    clearance('brokers', [{ group: 'g-brokers' }], [{ kind: 'grant', resources: { every: true }, rows: [], fields: { only: [{ classification: 'customer-email' }] }, form: 'view' }]),
  ],
};

const visits: HeldCollection = {
  collection: { id: 'c-visits', name: 'Web visits', ownerUnit: { id: 'g-marketing', name: 'Marketing' } },
  classifications: [
    { name: 'common', personal: false },
    { name: 'personal-data', personal: true },
  ],
  resources: [{ id: 'r-visits', displayName: 'Visits', published: true, fields: [{ name: 'visit_id', classification: 'common' }, { name: 'visitor_email', classification: 'personal-data' }] }],
  clearances: [
    clearance('owner', [{ group: 'g-marketing' }], EVERYTHING, 'owner'),
    clearance('web', [{ group: 'g-web' }], EVERYTHING),
    clearance('sales-be', [{ group: 'g-sales-be' }], [{ kind: 'block', resources: { every: true }, rows: [], fields: { only: [{ personal: true }] }, ceiling: 'hashed' }]),
  ],
};

describe('what a Group gives its members (FR-PL-34, TR-PL-25)', () => {
  it('names each Clearance it holds with its lines on published Resources, how many it reaches, and personal data', () => {
    const gets = getsOf('g-sales-be', credit);
    expect(gets).toMatchObject({ id: 'c-credit', name: 'Credit leads', ownerUnit: { id: 'g-credit', name: 'Credit team' } });
    expect(gets.clearances).toHaveLength(1);
    const [salesBe] = gets.clearances;
    expect(salesBe).toMatchObject({ id: 'id-sales-be', name: 'sales-be', fullName: 'credit-leads.sales-be', automatic: null, resources: 2, ceiling: false, personal: true });
    // The line on a Resource not published yet is left out, and so is it from an except (DEC-PL-18).
    expect(salesBe?.lines).toEqual([
      { kind: 'grant', resources: { resource: 'r-leads' }, rows: FLANDERS, fields: { only: [{ field: 'customer_email' }] }, form: 'view' },
      { kind: 'grant', resources: { every: true, except: ['r-leads'] }, rows: [], fields: { only: [{ classification: 'customer-email' }] }, form: 'view' },
    ]);
    expect(gets.resourceNames).toEqual({ 'r-leads': 'Leads' });
  });

  it('gives the Owner Unit `.owner`, on every Resource, published or not', () => {
    const [owner] = getsOf('g-credit', credit).clearances;
    expect(owner).toMatchObject({ name: 'owner', automatic: 'owner', resources: 3, ceiling: false, personal: true, lines: EVERYTHING });
  });

  it('calls a Clearance that gives nothing but caps a ceiling', () => {
    expect(getsOf('g-sales-be', visits).clearances[0]).toMatchObject({ resources: 0, ceiling: true, personal: false });
  });
});

describe('what being in a Group changes for one person (FR-PL-34, DEC-PL-24)', () => {
  it('gives a colleague in no other Group the personal field, on some rows where its Row filter holds', () => {
    const change = changesFor('g-sales-be', { id: null, groups: [], dataAdmin: false }, credit);
    // All Users already gives the common fields; Sales BE adds customer_email, in Leads only in Flanders.
    expect(change).toEqual({
      id: 'c-credit',
      seesWithout: true,
      seesWith: true,
      throughOther: false,
      changes: [{ field: 'customer_email', personal: true, without: 'none', with: 'view', someRows: true }],
    });
  });

  it('changes nothing for who already gets it through another Group, never naming it', () => {
    expect(changesFor('g-sales-be', { id: 'joris', groups: ['g-brokers'], dataAdmin: false }, credit)).toMatchObject({ changes: [], seesWithout: true, throughOther: true });
    // The same, worked out for a member taking them out: with and without the Group, from their Groups now.
    expect(changesFor('g-sales-be', { id: 'joris', groups: ['g-brokers', 'g-sales-be'], dataAdmin: false }, credit).changes).toEqual([]);
  });

  it('lowers what another Group gives through its ceiling (DEC-PL-22)', () => {
    expect(changesFor('g-sales-be', { id: 'joris', groups: ['g-web'], dataAdmin: false }, visits)).toEqual({
      id: 'c-visits',
      seesWithout: true,
      seesWith: true,
      throughOther: true,
      changes: [{ field: 'visitor_email', personal: true, without: 'view', with: 'hashed', someRows: false }],
    });
    // Without another Group, a ceiling caps nothing they get.
    expect(changesFor('g-sales-be', { id: 'elif', groups: [], dataAdmin: false }, visits)).toMatchObject({ changes: [], seesWithout: false, seesWith: false });
  });

  it('changes nothing for a Data Admin, who sees everything through `.datateam`', () => {
    expect(changesFor('g-sales-be', { id: 'dirk', groups: [], dataAdmin: true }, credit)).toMatchObject({ changes: [], throughOther: true });
  });
});
