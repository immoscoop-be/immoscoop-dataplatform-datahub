import { addTexts, setLanguage } from '@datahub/ui/foundations/texts.svelte.js';
import { fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { GroupClearance, GroupGets, PersonChanges } from '../lib/groupGets.js';
import type { GroupDetail, GroupMember } from '../lib/identity.js';
import { TEXTS } from '../texts/index.js';
import GroupOpened from './GroupOpened.svelte';

beforeAll(() => {
  addTexts(TEXTS);
  setLanguage('en');
});

// Placeholder people only.
const ME = { sub: 'u-me', email: 'person.me@example.com', name: 'Person Me' };
const member = (email: string, name: string | null, signedIn = true): GroupMember => ({ email, name, signedIn, active: true, addedAt: '2026-11-10T09:00:00Z', addedBy: { id: 'u-me', name: 'Person Me' } });
const ONE = member('person.one@example.com', 'Person One');
const THREE = member('person.three@example.com', 'Person Three');

function salesBe(members: GroupMember[], over: Partial<GroupDetail> = {}): GroupDetail {
  return {
    id: 'g-sales-be',
    name: 'Sales BE',
    sentence: 'The advisors who follow up the leads in Flanders',
    managedBy: { id: 'g-sales-mgmt', name: 'Sales management', isMember: true },
    memberCount: members.length,
    isMember: false,
    mayChange: true,
    members,
    manages: [],
    createdAt: '2026-11-10T09:00:00Z',
    createdBy: { id: 'u-me', name: 'Person Me' },
    log: [],
    ...over,
  };
}

const LEADS: GroupGets = {
  id: 'c-leads',
  name: 'Credit leads',
  ownerUnit: { id: 'g-credit', name: 'Credit team' },
  clearances: [
    {
      id: 'cl-leads',
      name: 'sales-be',
      fullName: 'credit-leads.sales-be',
      automatic: null,
      lines: [{ kind: 'grant', resources: { every: true }, rows: [{ field: 'region', operator: 'eq', values: ['Flanders'] }], fields: { only: [{ field: 'customer_email' }] }, form: 'view' }],
      resources: 2,
      ceiling: false,
      personal: true,
    },
  ],
  resourceNames: {},
  rowFields: {},
  sees: true,
};
const VISITS: GroupGets = {
  id: 'c-visits',
  name: 'Web visits',
  ownerUnit: { id: 'g-marketing', name: 'Marketing' },
  clearances: [
    {
      id: 'cl-visits',
      name: 'sales-be',
      fullName: 'web-visits.sales-be',
      automatic: null,
      lines: [{ kind: 'block', resources: { every: true }, rows: [], fields: { only: [{ field: 'visitor_email' }] }, ceiling: 'hashed' }],
      resources: 0,
      ceiling: true,
      personal: false,
    },
  ],
  resourceNames: {},
  rowFields: {},
  sees: true,
};
const INVOICES: GroupGets = {
  id: 'c-invoices',
  name: 'Invoices',
  ownerUnit: { id: 'g-finance', name: 'Finance' },
  clearances: [
    {
      id: 'cl-invoices',
      name: 'sales-be',
      fullName: 'invoices.sales-be',
      automatic: null,
      lines: [{ kind: 'grant', resources: { every: true }, rows: [], fields: { only: [{ field: 'invoice_status' }] }, form: 'view' }],
      resources: 1,
      ceiling: false,
      personal: false,
    },
  ],
  resourceNames: {},
  rowFields: {},
  sees: false,
};
const GETS: GroupClearance = { group: { id: 'g-sales-be', name: 'Sales BE', mayChange: true }, collections: [LEADS, VISITS, INVOICES] };

/** What Sales BE changes for each placeholder colleague: Person Two is new, Person Four gets Credit leads through another Group. */
function changesOf(email: string): PersonChanges {
  const base = { email, active: true, signedIn: true };
  if (email === 'person.two@example.com') {
    return {
      ...base,
      name: 'Person Two',
      signedIn: false,
      collections: [
        { id: 'c-leads', seesWithout: false, seesWith: true, throughOther: false, dataTeam: false, changes: [{ field: 'customer_email', personal: true, without: 'none', with: 'view', someRows: true, where: [{ resource: 'r-leads', rows: [{ field: 'region', operator: 'eq', values: ['Flanders'] }] }] }] },
        { id: 'c-visits', seesWithout: false, seesWith: false, throughOther: false, dataTeam: false, changes: [] },
        { id: 'c-invoices', seesWithout: false, seesWith: true, throughOther: false, dataTeam: false, changes: [{ field: 'invoice_status', personal: false, without: 'none', with: 'view', someRows: false, where: [] }] },
      ],
    };
  }
  if (email === 'person.four@example.com') {
    return {
      ...base,
      name: 'Person Four',
      collections: [
        { id: 'c-leads', seesWithout: true, seesWith: true, throughOther: true, dataTeam: false, changes: [] },
        { id: 'c-visits', seesWithout: true, seesWith: true, throughOther: true, dataTeam: false, changes: [{ field: 'visitor_email', personal: true, without: 'view', with: 'hashed', someRows: false, where: [] }] },
        { id: 'c-invoices', seesWithout: false, seesWith: true, throughOther: false, dataTeam: false, changes: [{ field: 'invoice_status', personal: false, without: 'none', with: 'view', someRows: false, where: [] }] },
      ],
    };
  }
  if (email === 'person.three@example.com') {
    // A Data Admin, who gets everything through `.datateam`.
    return {
      ...base,
      name: 'Person Three',
      collections: [
        { id: 'c-leads', seesWithout: true, seesWith: true, throughOther: true, dataTeam: true, changes: [] },
        { id: 'c-visits', seesWithout: true, seesWith: true, throughOther: true, dataTeam: true, changes: [] },
        { id: 'c-invoices', seesWithout: true, seesWith: true, throughOther: true, dataTeam: true, changes: [] },
      ],
    };
  }
  return {
    ...base,
    name: 'Person One',
    collections: [
      { id: 'c-leads', seesWithout: false, seesWith: true, throughOther: false, dataTeam: false, changes: [{ field: 'customer_email', personal: true, without: 'none', with: 'view', someRows: true, where: [{ resource: 'r-leads', rows: [{ field: 'region', operator: 'eq', values: ['Flanders'] }] }] }] },
      { id: 'c-visits', seesWithout: false, seesWith: false, throughOther: false, dataTeam: false, changes: [] },
      { id: 'c-invoices', seesWithout: false, seesWith: true, throughOther: false, dataTeam: false, changes: [{ field: 'invoice_status', personal: false, without: 'none', with: 'view', someRows: false, where: [] }] },
    ],
  };
}

const NAMES: Record<string, string> = { 'person.one@example.com': 'Person One', 'person.three@example.com': 'Person Three', 'person.four@example.com': 'Person Four' };

function setup(gets: GroupClearance | null | false | undefined = GETS, group: GroupDetail = salesBe([ONE, THREE])) {
  let current = group;
  const identity = {
    changeGroup: vi.fn(),
    deleteGroup: vi.fn(async () => undefined),
    people: vi.fn(async () => [
      { email: 'person.two@example.com', name: '' },
      { email: 'person.four@example.com', name: 'Person Four' },
    ]),
    addMember: vi.fn(async (_: string, email: string) => (current = salesBe([...current.members, member(email, NAMES[email] ?? null, email in NAMES)].sort((a, b) => (a.name ?? a.email).localeCompare(b.name ?? b.email))))),
    removeMember: vi.fn(async (_: string, email: string) => (current = salesBe(current.members.filter((one) => one.email !== email)))),
  };
  const explain = vi.fn(async (emails: readonly string[]) => emails.map(changesOf));
  const props = { group, me: ME, every: false, mine: [], all: undefined, owned: [], collections: [], askers: undefined, gets, explain, identity: identity as never, onchanged: (saved: GroupDetail) => void view.rerender({ group: saved }), ondeleted: vi.fn() };
  const view = render(GroupOpened, { props });
  return { identity, explain, view };
}

const lines = (selector: string) => [...document.querySelectorAll(selector)].map((one) => one.textContent?.replace(/\s+/g, ' ').trim());

describe('What members get, on a Group opened (FR-PL-34, DEC-UX-456)', () => {
  it('shows per Collection what each Clearance gives and who decides it, without a link to a Collection the User does not see', () => {
    setup();
    expect(screen.getByText('What members get')).toBeTruthy();
    expect(screen.getByText('Through the Clearances Sales BE holds. The Owner of each Collection decides what they give; you decide who is in Sales BE.')).toBeTruthy();
    expect(lines('.get')).toEqual([
      'Credit leads personal data Customer_email, where region is Flanders, in 2 Resources credit-leads.sales-be · decided by Credit team',
      'Web visits Visitor_email at most hashed: a ceiling, which gives nothing and caps what other Groups give its members web-visits.sales-be · decided by Marketing',
      'Invoices Invoice_status, in 1 Resource invoices.sales-be · decided by Finance · you do not see Invoices yourself',
    ]);
    expect(screen.getByRole('link', { name: 'Credit leads' }).getAttribute('href')).toContain('c-leads');
    expect(screen.queryByRole('link', { name: 'Invoices' })).toBeNull();
    expect(screen.getByText('Every member gets this, unless another Group they are in caps it. The Owners see who joins or leaves in Movements.')).toBeTruthy();
  });

  it('says under each colleague suggested what Sales BE changes for them, never naming another Group, and after adding them what changed, with Undo', async () => {
    const { identity, explain } = setup();
    const input = screen.getByRole('textbox', { name: 'Add a colleague, by name or address' });
    await fireEvent.focus(input);
    await fireEvent.input(input, { target: { value: 'pe' } });
    await waitFor(() => expect(document.querySelectorAll('.suggest .what')).toHaveLength(2));
    expect([...document.querySelectorAll('.suggest .what')].map((what) => [...what.children].map((one) => one.textContent?.replace(/\s+/g, ' ').trim()))).toEqual([
      ['Credit leads, customer_email, where region is Flanders personal data', 'Invoices, invoice_status'],
      ['Web visits, visitor_email hashed, not as is personal data', 'Invoices, invoice_status', 'Credit leads, nothing new'],
    ]);
    expect(explain).toHaveBeenCalledWith(['person.two@example.com', 'person.four@example.com']);
    expect(screen.getByText(/Under each colleague, what Sales BE changes for them/)).toBeTruthy();

    await fireEvent.click(screen.getByRole('button', { name: /Person Four/ }));
    expect(identity.addMember).toHaveBeenCalledWith('g-sales-be', 'person.four@example.com');
    await waitFor(() =>
      expect(lines('.member.changed .now li')).toEqual([
        'Web visits: visitor_email hashed, not as is, as Sales BE caps it personal data',
        'Invoices: invoice_status',
        'Credit leads: nothing new, they already get it through another Group',
      ]),
    );
    expect(document.body.textContent).not.toMatch(/Brokers|g-brokers/);

    await fireEvent.click(screen.getByRole('button', { name: 'Undo adding Person Four' }));
    expect(identity.removeMember).toHaveBeenCalledWith('g-sales-be', 'person.four@example.com');
    await waitFor(() => expect(screen.queryByText('Person Four')).toBeNull());
    expect(document.querySelector('.taken')).toBeNull();
  });

  it('says from when a colleague not signed in yet gets it', async () => {
    setup();
    const input = screen.getByRole('textbox', { name: 'Add a colleague, by name or address' });
    await fireEvent.focus(input);
    await fireEvent.input(input, { target: { value: 'pe' } });
    await waitFor(() => expect(document.querySelectorAll('.suggest .what').length).toBe(2));
    await fireEvent.click(screen.getByRole('button', { name: /person\.two@example\.com/ }));
    await waitFor(() => expect(lines('.member.changed .now li')).toEqual(['From their first sign-in:', 'Credit leads: customer_email, where region is Flanders personal data', 'Invoices: invoice_status']));
  });

  it('says on the cross what someone loses, and keeps their row once taken out, with Undo', async () => {
    const { identity } = setup();
    const cross = screen.getByRole('button', { name: 'Take Person One out of Sales BE' });
    await fireEvent.mouseEnter(cross.parentElement!);
    const tip = await screen.findByRole('tooltip');
    await waitFor(() => expect(lines('[role="tooltip"] .now li')).toEqual(['Credit leads: customer_email, where region is Flanders personal data', 'Invoices: invoice_status']));
    expect(tip.textContent).toMatch(/^\s*Take Person One out of Sales BE\.\s+They lose:/);

    await fireEvent.click(cross);
    expect(identity.removeMember).toHaveBeenCalledWith('g-sales-be', 'person.one@example.com');
    await waitFor(() => expect(lines('.taken .who > span')).toEqual(['Person One taken out, by you:']));
    expect(lines('.taken .now li')).toEqual(['Credit leads: customer_email, where region is Flanders personal data', 'Invoices: invoice_status']);

    await fireEvent.click(screen.getByRole('button', { name: 'Undo taking Person One out' }));
    expect(identity.addMember).toHaveBeenCalledWith('g-sales-be', 'person.one@example.com');
    await waitFor(() => expect(document.querySelector('.taken')).toBeNull());
    expect(screen.getByText('Person One')).toBeTruthy();
  });

  it('says of a Data Admin that they still get it, as Data Team, not through another Group (DEC-UX-461)', async () => {
    setup();
    await fireEvent.mouseEnter(screen.getByRole('button', { name: 'Take Person Three out of Sales BE' }).parentElement!);
    await screen.findByRole('tooltip');
    await waitFor(() =>
      expect(lines('[role="tooltip"] .now li')).toEqual(['Credit leads: nothing lost, they still get it, as Data Team', 'Invoices: nothing lost, they still get it, as Data Team']),
    );
    expect(document.body.textContent).not.toMatch(/through another Group/);
  });

  it('asks before deleting it, with what its members lose through its Clearances', async () => {
    setup();
    expect(screen.getByText('Deleting Sales BE asks first, in place, with what its members lose through its Clearances.')).toBeTruthy();
    await fireEvent.click(screen.getByRole('button', { name: /Delete Sales BE/ }));
    expect(screen.getByText(/Through its Clearances, its members lose, unless another Group they are in gives it:/)).toBeTruthy();
    expect(lines('.delete .now li')).toEqual(['Credit leads: customer_email, where region is Flanders, in 2 Resources personal data', 'Invoices: invoice_status, in 1 Resource']);
  });

  it('shows a member who does not manage it the same, read only, and says so when it holds no Clearance', () => {
    const readOnly = salesBe([ONE, THREE], { isMember: true, mayChange: false, managedBy: { id: 'g-sales-mgmt', name: 'Sales management', isMember: false } });
    const { view } = setup({ ...GETS, group: { ...GETS.group, mayChange: false } }, readOnly);
    expect(screen.getByText('Through the Clearances Sales BE holds. The Owner of each Collection decides what they give; Sales management decides who is in Sales BE.')).toBeTruthy();
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.queryByRole('button', { name: /Take .* out/ })).toBeNull();
    view.unmount();

    setup({ group: { id: 'g-sales-mgmt', name: 'Sales management', mayChange: true }, collections: [] }, salesBe([ONE], { id: 'g-sales-mgmt', name: 'Sales management', manages: [{ id: 'g-sales-be', name: 'Sales BE' }, { id: 'g-brokers', name: 'Broker team' }] }));
    expect(screen.getByText('Nothing: Sales management holds no Clearance. Being in it lets someone manage Sales BE and Broker team; what they see comes from All Users and their other Groups.')).toBeTruthy();
    expect(document.querySelectorAll('.get')).toHaveLength(0);
  });

  it('leaves the section out for someone it is not for, and says so when catalogue did not answer', () => {
    const { view } = setup(false);
    expect(screen.queryByText('What members get')).toBeNull();
    view.unmount();
    setup(null);
    expect(screen.getByText('What its members get could not be read just now.')).toBeTruthy();
  });
});
