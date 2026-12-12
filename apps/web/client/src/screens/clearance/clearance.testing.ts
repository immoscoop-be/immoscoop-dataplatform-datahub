import { NotFound } from '../../lib/api.js';
import type { ClearanceState, ClearanceView, FieldLabel, TestResult, TestRunner } from '../../lib/clearance.js';

/**
 * Credit leads as Who sees a Collection reads it, for the tests of the Clearance pages: placeholder names only. Two
 * Resources, the first confirmed with one new field Not Offered yet, the second still to confirm.
 */
export function clearanceOf(overrides: Partial<ClearanceView>): ClearanceView {
  return {
    id: 'cl-x',
    name: 'x',
    fullName: 'credit-leads.x',
    automatic: null,
    forApplications: false,
    description: '',
    holders: [],
    lines: [],
    createdAt: '2026-10-02T10:00:00Z',
    updatedAt: '2026-12-02T10:00:00Z',
    updatedByName: 'Sam Example',
    problems: [],
    ...overrides,
  };
}

const label = (field: string, more: Partial<FieldLabel> = {}): FieldLabel => ({ field, classification: null, labelled: false, suggestion: null, locked: [], ...more });

export function creditLeads(): ClearanceState {
  const every = { kind: 'grant' as const, resources: { every: true as const }, rows: [], fields: { every: true as const }, form: 'view' as const };
  return {
    collection: { id: 'c-credit', name: 'Credit leads', ownerUnitId: 'g-credit', visibility: 'private', startedAt: null },
    classifications: [
      { name: 'common', fullName: 'credit-leads.common', description: '', personal: false, mask: 'everything', hash: 'own', fixed: true, fields: 2, namedIn: ['credit-leads.company'] },
      { name: 'personal-data', fullName: 'credit-leads.personal-data', description: '', personal: true, mask: 'everything', hash: 'own', fixed: true, fields: 0, namedIn: [] },
      { name: 'customer-email', fullName: 'credit-leads.customer-email', description: 'The email a lead gives', personal: true, mask: 'firstLetterAndDomain', hash: 'linkable', fixed: false, fields: 1, namedIn: ['credit-leads.crm-sync'] },
    ],
    clearances: [
      clearanceOf({ id: 'cl-owner', name: 'owner', fullName: 'credit-leads.owner', automatic: 'owner', holders: [{ group: 'g-credit' }], lines: [every] }),
      clearanceOf({ id: 'cl-datateam', name: 'datateam', fullName: 'credit-leads.datateam', automatic: 'datateam', holders: [{ group: '.datateam' }], lines: [every] }),
      clearanceOf({
        id: 'cl-company',
        name: 'company',
        fullName: 'credit-leads.company',
        description: 'What every colleague sees of Credit leads',
        holders: [{ allUsers: true }],
        lines: [{ kind: 'grant', resources: { every: true }, rows: [], fields: { only: [{ classification: 'common' }] }, form: 'view' }],
      }),
      clearanceOf({
        id: 'cl-crm',
        name: 'crm-sync',
        fullName: 'credit-leads.crm-sync',
        forApplications: true,
        description: 'Matches the leads with the CRM',
        holders: [{ application: 'crm-sync' }],
        lines: [{ kind: 'grant', resources: { every: true }, rows: [], fields: { only: [{ classification: 'customer-email' }] }, form: 'hashed' }],
      }),
    ],
    resources: [
      {
        id: 'r-funnel',
        displayName: 'Credit lead funnel',
        published: true,
        awaitingConfirmation: false,
        confirmed: { byName: 'Sam Example', at: '2026-10-02T10:00:00Z' },
        fields: [
          label('lead_id', { classification: 'common', labelled: true, locked: [{ reason: 'grain' }] }),
          label('region', { classification: 'common', labelled: true }),
          label('customer_email', { classification: 'customer-email', labelled: true }),
          label('notes'),
        ],
      },
      {
        id: 'r-sources',
        displayName: 'Lead sources',
        published: false,
        awaitingConfirmation: false,
        confirmed: null,
        fields: [label('source', { suggestion: { classification: 'common', why: null } }), label('contact_email', { suggestion: { classification: 'personal-data', why: 'email' } })],
      },
    ],
  };
}

/**
 * What catalogue answers to Test, as a holder sees Credit lead funnel: everything for the Data Team, common for the rest.
 * One User by their ID is Sam Example, in Credit team, who holds `.owner` and company; anyone else is unknown.
 */
export function testAnswer(runner: TestRunner): TestResult {
  if ('user' in runner && !('groups' in runner)) {
    if (runner.user !== 'u-sam') throw new NotFound('/collections/c-credit/clearance/test');
    return { ...testAnswer({ groups: ['g-credit'] }), held: ['credit-leads.owner', 'credit-leads.company'], through: ['g-credit'], user: { id: 'u-sam', name: 'Sam Example', active: true } };
  }
  const datateam = 'groups' in runner && runner.groups.includes('.datateam');
  const application = 'application' in runner;
  const form = (classification: string | null) => {
    if (datateam) return { form: 'view' as const, by: 'credit-leads.datateam' };
    if (application) return classification === 'customer-email' ? { form: 'hashed' as const, by: 'credit-leads.crm-sync' } : { form: 'none' as const, by: null };
    return classification === 'common' ? { form: 'view' as const, by: 'credit-leads.company' } : { form: 'none' as const, by: null };
  };
  const fields = [
    ['lead_id', 'common'],
    ['region', 'common'],
    ['customer_email', 'customer-email'],
    ['notes', null],
  ] as const;
  return {
    resources: [{ id: 'r-funnel', displayName: 'Credit lead funnel', fields: fields.map(([field, classification]) => ({ field, classification, ...form(classification) })), totals: [] }],
  };
}
