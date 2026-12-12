import type { Clearance, Line } from '@datahub/contracts/clearance';
import { describe, expect, it } from 'vitest';
import type { HeldCollection } from './clearances.js';
import { changesFor, getsOf } from './group-effect.js';

// Placeholder Groups and people only: Sales BE holds a Clearance in Credit leads and a ceiling in Web visits.
const EVERYTHING: Line[] = [{ kind: 'grant', resources: { every: true }, rows: [], fields: { every: true }, form: 'view' }];
const FLANDERS = [{ field: 'region', operator: 'eq' as const, values: ['Flanders'] }];
const BELGIUM_2026 = [
  { field: 'country', operator: 'eq' as const, values: ['BE'] },
  { field: 'visit_day', operator: 'ge' as const, values: ['2026-01-01'] },
];
const NETHERLANDS = [{ field: 'country', operator: 'eq' as const, values: ['NL'] }];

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
      dataTypes: { lead_id: 'STRING', region: 'STRING', customer_email: 'STRING' },
    },
    { id: 'r-contacts', displayName: 'Lead contacts', published: true, fields: [{ name: 'customer_email', classification: 'customer-email' }], dataTypes: {} },
    { id: 'r-draft', displayName: 'Draft leads', published: false, fields: [{ name: 'lead_id', classification: 'common' }], dataTypes: {} },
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
  resources: [
    {
      id: 'r-visits',
      displayName: 'Visits',
      published: true,
      fields: [
        { name: 'visit_id', classification: 'common' },
        { name: 'country', classification: 'common' },
        { name: 'visit_day', classification: 'common' },
        { name: 'visitor_email', classification: 'personal-data' },
      ],
      dataTypes: { visit_id: 'STRING', country: 'STRING', visit_day: 'DATE', visitor_email: 'STRING' },
    },
  ],
  clearances: [
    clearance('owner', [{ group: 'g-marketing' }], EVERYTHING, 'owner'),
    clearance('web', [{ group: 'g-web' }], EVERYTHING),
    clearance('sales-be', [{ group: 'g-sales-be' }], [{ kind: 'block', resources: { every: true }, rows: [], fields: { only: [{ personal: true }] }, ceiling: 'hashed' }]),
    // Events BE: visitor_email in Belgium, from 2026, with two conditions joined by and.
    clearance('events-be', [{ group: 'g-events-be' }], [{ kind: 'grant', resources: { resource: 'r-visits' }, rows: BELGIUM_2026, fields: { only: [{ field: 'visitor_email' }] }, form: 'view' }]),
    // Partners: visitor_email in the Netherlands, through a Clearance of another Group.
    clearance('partners', [{ group: 'g-partners' }], [{ kind: 'grant', resources: { resource: 'r-visits' }, rows: NETHERLANDS, fields: { only: [{ field: 'visitor_email' }] }, form: 'view' }]),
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
    // The fields its Row filter names, with their data type, to say it by its condition (DEC-UX-461).
    expect(gets.rowFields).toEqual({ 'r-leads': [{ name: 'region', type: 'STRING' }] });
  });

  it('gives the data type of each field its Row filters name, once each (DEC-UX-461)', () => {
    expect(getsOf('g-events-be', visits).rowFields).toEqual({
      'r-visits': [
        { name: 'country', type: 'STRING' },
        { name: 'visit_day', type: 'DATE' },
      ],
    });
    expect(getsOf('g-web', visits).rowFields).toEqual({});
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
    // All Users already gives the common fields; Sales BE adds customer_email, in Leads only in Flanders, and in Lead
    // contacts on every row: together not said by the Row filter, which holds on Leads only.
    expect(change).toEqual({
      id: 'c-credit',
      seesWithout: true,
      seesWith: true,
      throughOther: false,
      changes: [{ field: 'customer_email', personal: true, without: 'none', with: 'view', someRows: true, where: [] }],
      dataTeam: false,
    });
  });

  it('names the Row filter of its own line a change holds under, its conditions joined by and (DEC-UX-461)', () => {
    expect(changesFor('g-events-be', { id: null, groups: [], dataAdmin: false }, visits)).toEqual({
      id: 'c-visits',
      seesWithout: false,
      seesWith: true,
      throughOther: false,
      changes: [{ field: 'visitor_email', personal: true, without: 'none', with: 'view', someRows: true, where: [{ resource: 'r-visits', rows: BELGIUM_2026 }] }],
      dataTeam: false,
    });
    // Taken out, the same, worked out from their Groups now.
    expect(changesFor('g-events-be', { id: 'elif', groups: ['g-events-be'], dataAdmin: false }, visits).changes[0]?.where).toEqual([{ resource: 'r-visits', rows: BELGIUM_2026 }]);
  });

  it('never names the Row filter of another Group, even when its own ceiling changes what it gives', () => {
    // Partners gives visitor_email in the Netherlands; the ceiling of Sales BE hashes it there: said on some rows.
    expect(changesFor('g-sales-be', { id: 'joris', groups: ['g-partners'], dataAdmin: false }, visits).changes).toEqual([
      { field: 'visitor_email', personal: true, without: 'view', with: 'hashed', someRows: true, where: [] },
    ]);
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
      changes: [{ field: 'visitor_email', personal: true, without: 'view', with: 'hashed', someRows: false, where: [] }],
      dataTeam: false,
    });
    // Without another Group, a ceiling caps nothing they get.
    expect(changesFor('g-sales-be', { id: 'elif', groups: [], dataAdmin: false }, visits)).toMatchObject({ changes: [], seesWithout: false, seesWith: false });
  });

  it('changes nothing for a Data Admin, who sees everything through `.datateam`, said as Data Team (DEC-UX-461)', () => {
    expect(changesFor('g-sales-be', { id: 'dirk', groups: [], dataAdmin: true }, credit)).toMatchObject({ changes: [], throughOther: true, dataTeam: true });
    expect(changesFor('g-sales-be', { id: 'dirk', groups: ['g-sales-be'], dataAdmin: true }, visits)).toMatchObject({ changes: [], dataTeam: true });
  });
});
