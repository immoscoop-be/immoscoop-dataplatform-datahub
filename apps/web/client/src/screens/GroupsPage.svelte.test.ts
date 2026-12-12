import { addTexts, setLanguage } from '@datahub/ui/foundations/texts.svelte.js';
import { render, waitFor } from '@testing-library/svelte';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { Refused } from '../lib/api.js';
import type { Collection } from '../lib/catalogue.js';
import type { GroupClearance, GroupGets } from '../lib/groupGets.js';
import type { GroupDetail, GroupSummary } from '../lib/identity.js';
import { TEXTS } from '../texts/index.js';
import GroupsPage from './GroupsPage.svelte';

beforeAll(() => {
  addTexts(TEXTS);
});

afterEach(() => setLanguage('en'));

// Placeholder Groups and people only.
const ME = { sub: 'u-me', email: 'person.me@example.com', name: 'Person Me' };
const MGMT = { id: 'g-sales-mgmt', name: 'Sales management', isMember: true };

const summary = (id: string, name: string, memberCount: number, over: Partial<GroupSummary> = {}): GroupSummary => ({
  id,
  name,
  sentence: '',
  managedBy: MGMT,
  memberCount,
  isMember: false,
  mayChange: true,
  ...over,
});

/**
 * Sales BE holds Clearances in three Collections; Broker team is the Owner Unit of Brokers and holds brokers.owner;
 * Event team holds none; Sales management manages the others; what Solo team holds, catalogue does not say.
 */
const GROUPS: GroupSummary[] = [
  summary('g-brokers', 'Broker team', 4),
  summary('g-events', 'Event team', 2),
  summary('g-sales-be', 'Sales BE', 12),
  summary('g-sales-mgmt', 'Sales management', 3, { isMember: true, managedBy: { ...MGMT } }),
  summary('g-solo', 'Solo team', 1),
];

const gets = (id: string, clearances: number): GroupGets => ({
  id,
  name: id,
  ownerUnit: { id: 'g-owner', name: 'Owner' },
  clearances: Array.from({ length: clearances }, (_, index) => ({ id: `${id}-${index}`, name: `c${index}`, fullName: `${id}.c${index}`, automatic: null, lines: [], resources: 1, ceiling: false, personal: false })),
  resourceNames: {},
  rowFields: {},
  sees: true,
});

const HELD: Record<string, GroupGets[]> = {
  'g-sales-be': [gets('c-leads', 1), gets('c-visits', 1), gets('c-invoices', 1)],
  'g-brokers': [gets('c-brokers', 1)],
  'g-events': [],
  'g-solo': [gets('c-leads', 1)],
};

const BROKERS = { id: 'c-brokers', name: 'Brokers', ownerUnit: { id: 'g-brokers', name: 'Broker team' } } as Collection;

function detail(group: GroupSummary): GroupDetail {
  const manages = group.id === 'g-sales-mgmt' ? GROUPS.filter((one) => one.id !== 'g-sales-mgmt').map(({ id, name }) => ({ id, name })) : [];
  return { ...group, members: [], manages, createdAt: '2026-11-10T09:00:00Z', createdBy: { id: 'u-me', name: 'Person Me' }, log: [] };
}

function setup(language: 'en' | 'nl' = 'en') {
  setLanguage(language);
  const groupClearance = vi.fn(async (id: string): Promise<GroupClearance> => {
    if (id === 'g-solo') throw new Refused('Only who is in a Group, or manages it, sees what its members get.', 403, 'forbidden');
    return { group: { id, name: id, mayChange: true }, collections: HELD[id] ?? [] };
  });
  const identity = {
    groups: vi.fn(async () => GROUPS),
    allGroups: vi.fn(async () => GROUPS),
    group: vi.fn(async (id: string) => detail(GROUPS.find((one) => one.id === id)!)),
    makeGroup: vi.fn(),
    changeGroup: vi.fn(),
    addMember: vi.fn(),
    removeMember: vi.fn(),
    deleteGroup: vi.fn(),
    people: vi.fn(async () => []),
  };
  const catalogue = { ownerUnitCollections: vi.fn(async () => []), groupClearance, groupChanges: vi.fn(async () => []) };
  render(GroupsPage, {
    props: { identity: identity as never, catalogue: catalogue as never, environment: 'uat', me: ME, id: 'g-sales-mgmt', makes: false, every: false, collections: [BROKERS], go: vi.fn(), onmembership: vi.fn() },
  });
  return { groupClearance };
}

const listed = () => [...document.querySelectorAll('.list .item')].map((item) => [item.querySelector('b')?.textContent, item.querySelector('.line')?.textContent]);

describe('the list of Groups (FR-UM-18, DEC-UX-461)', () => {
  it('says what a Group holds when it owns and manages nothing, as groups draws it, and keeps Owner Unit of and Manages', async () => {
    const { groupClearance } = setup();
    await waitFor(() =>
      expect(listed()).toEqual([
        ['Broker team', 'Owner Unit of Brokers · 4 members'],
        ['Event team', 'Owns nothing yet · 2 members'],
        ['Sales BE', 'Holds Clearances in 3 Collections · 12 members'],
        ['Sales management', 'Manages 4 groups · 3 members'],
        // catalogue did not say: it owns nothing, as before.
        ['Solo team', 'Owns nothing yet · 1 member'],
      ]),
    );
    // Asked once for each Group that neither owns nor manages, besides the Group opened, which reads it with What members get.
    expect(groupClearance.mock.calls.map(([id]) => id).sort()).toEqual(['g-events', 'g-sales-be', 'g-sales-mgmt', 'g-solo']);
  });

  it('says it in Dutch, and a Clearance in one Collection in the singular', async () => {
    HELD['g-events'] = [gets('c-events', 1)];
    try {
      setup('nl');
      await waitFor(() => expect(listed().map(([, line]) => line)).toContain('Heeft Clearances in 3 Collections · 12 leden'));
      expect(listed().map(([, line]) => line)).toContain('Heeft een Clearance in 1 Collection · 2 leden');
    } finally {
      HELD['g-events'] = [];
    }
  });
});
