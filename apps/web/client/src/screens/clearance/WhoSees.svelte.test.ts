import { addTexts, setLanguage } from '@datahub/ui/foundations/texts.svelte.js';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { Refused } from '../../lib/api.js';
import type { Catalogue } from '../../lib/catalogue.js';
import type { ClearanceState, TestRunner } from '../../lib/clearance.js';
import type { WhoSeesTab } from '../../lib/routes.js';
import { TEXTS } from '../../texts/index.js';
import { creditLeads, testAnswer } from './clearance.testing.js';
import WhoSees from './WhoSees.svelte';

beforeAll(() => {
  addTexts(TEXTS);
  setLanguage('en');
});

function setup(tab: WhoSeesTab, read: () => Promise<ClearanceState> = async () => creditLeads()) {
  const catalogue = {
    clearanceState: vi.fn(read),
    labelFields: vi.fn(async () => ({ resource: creditLeads().resources[0], started: false })),
    testClearance: vi.fn(async (_id: string, runner: TestRunner) => testAnswer(runner)),
  };
  const identity = {
    group: vi.fn(async (id: string) => ({ id, name: id === 'g-credit' ? 'Credit team' : id, memberCount: 6, managedBy: { id, name: id, isMember: true } })),
    peopleByIds: vi.fn(async () => []),
    people: vi.fn(async (q: string) =>
      [
        { id: 'u-sam', name: 'Sam Example', email: 'sam@example.com' },
        { id: 'u-kim', name: 'Kim Example', email: 'kim@example.com' },
        { name: '', email: 'pending@example.com' },
      ].filter((person) => person.email.startsWith(q.toLowerCase())),
    ),
  };
  const go = vi.fn();
  render(WhoSees, {
    props: {
      id: 'c-credit',
      tab,
      collection: undefined,
      catalogue: catalogue as unknown as Catalogue,
      identity: identity as never,
      groups: [],
      go,
    },
  });
  return { catalogue, identity, go };
}

describe('Who sees a Collection (FR-PL-25)', () => {
  it('is a governed page with the seal, listing the Clearances for people apart from those for applications', async () => {
    setup('clearances');
    expect(await screen.findByRole('heading', { name: 'Who sees Credit leads' })).toBeTruthy();
    expect(screen.getByText('Governed · every change is in the Log')).toBeTruthy();
    const table = screen.getByRole('table', { name: 'Clearances of Credit leads' });
    const rows = within(table).getAllByRole('link').filter((row) => row.tagName === 'TR');
    expect(rows.map((row) => within(row).getAllByRole('link')[0]?.textContent)).toEqual(['credit-leads.owner', 'credit-leads.datateam', 'credit-leads.company', 'credit-leads.crm-sync']);
    // What it gives, in the words of Data Hub, and the holder of .owner by the name of its Owner Unit.
    expect(within(table).getByText('View on everything, never capped')).toBeTruthy();
    expect(within(table).getByText('Every common field')).toBeTruthy();
    expect(await within(table).findByText('Credit team')).toBeTruthy();
    expect(within(table).getByText('People')).toBeTruthy();
    expect(within(table).getByText('Applications')).toBeTruthy();
  });

  it('says the Collection works as before while Clearance has not started for it, and nothing once it did (DEC-PL-35)', async () => {
    setup('clearances');
    expect(await screen.findByText(/^Clearance has not started for Credit leads yet: it works as before, only Credit team and the Data Team see it, every field as it is\..*1 Resource waits\.$/)).toBeTruthy();
    cleanup();
    setup('clearances', async () => ({ ...creditLeads(), collection: { ...creditLeads().collection, startedAt: '2026-12-11T09:00:00Z' } }));
    expect(await screen.findByRole('heading', { name: 'Who sees Credit leads' })).toBeTruthy();
    expect(screen.queryByText(/Clearance has not started/)).toBeNull();
  });

  it('says so to whoever may not manage its Clearances', async () => {
    setup('clearances', async () => {
      throw new Refused('catalogue answered 403', 403, 'forbidden', undefined, {});
    });
    expect(await screen.findByRole('alert')).toHaveProperty('textContent', 'Only who may manage the Clearances of this Collection sees who sees it.');
  });

  it('marks the tab Classifications while a field is not offered yet, and labels it from its menu (FR-PL-31, FR-PL-32)', async () => {
    const { catalogue } = setup('classifications');
    const tab = await screen.findByRole('tab', { name: /Classifications/ });
    expect(tab.getAttribute('title')).toBe('1 field not offered yet');
    expect(screen.getByRole('table', { name: 'Classifications of Credit leads' })).toBeTruthy();
    const waiting = screen.getByRole('table', { name: 'Fields not offered yet' });
    expect(within(waiting).getByText('notes')).toBeTruthy();
    await fireEvent.click(within(waiting).getByRole('button', { name: /Not Offered/ }));
    await fireEvent.click(screen.getByRole('menuitem', { name: /^common/ }));
    await waitFor(() => expect(catalogue.labelFields).toHaveBeenCalledWith('r-funnel', [{ field: 'notes', classification: 'common' }]));
    await waitFor(() => expect(catalogue.clearanceState).toHaveBeenCalledTimes(2));
  });

  it('tests one User picked by name, through the Groups that hold a Clearance here (DEC-PL-35)', async () => {
    const { catalogue, identity } = setup('test');
    await screen.findByRole('table', { name: /Credit lead funnel/ });
    await fireEvent.click(screen.getByRole('radio', { name: 'User' }));
    expect(screen.getByText('Find a colleague by name to see what they see of Credit leads, from all their Clearances together.')).toBeTruthy();
    await fireEvent.input(screen.getByLabelText('A User, by name'), { target: { value: 'sa' } });
    await fireEvent.click(await screen.findByRole('button', { name: /Sam Example/ }));
    expect(identity.people).toHaveBeenCalledWith('sa');
    await waitFor(() => expect(catalogue.testClearance).toHaveBeenCalledWith('c-credit', { user: 'u-sam' }, undefined));
    expect(await screen.findByText('In Credit team, and so in All Users. Holds here: credit-leads.owner, credit-leads.company.')).toBeTruthy();
    const funnel = screen.getByRole('table', { name: 'Credit lead funnel' });
    expect(within(funnel).getByText('lead_id · region').closest('tr')?.textContent).toMatch(/viewcredit-leads\.company$/);

    // Someone Data Hub does not know yet.
    await fireEvent.input(screen.getByLabelText('A User, by name'), { target: { value: 'ki' } });
    await fireEvent.click(await screen.findByRole('button', { name: /Kim Example/ }));
    expect((await screen.findByRole('alert')).textContent).toBe('Data Hub does not know Kim Example yet: they have never signed in.');
  });

  it('tests every holder on the fields of a Resource, and zooms in on one (FR-PL-29)', async () => {
    const { catalogue } = setup('test');
    const grid = await screen.findByRole('table', { name: /Credit lead funnel/ });
    await waitFor(() => expect(within(grid).getAllByRole('cell').length).toBeGreaterThan(4));
    // The Data Team, the Owner Unit, All Users and the application: one run each.
    expect(catalogue.testClearance).toHaveBeenCalledTimes(4);
    const email = within(grid).getByText('customer_email').closest('tr') as HTMLElement;
    expect(within(email).getAllByRole('cell').map((cell) => cell.textContent?.trim())).toEqual(['customer_emailcustomer-email', 'view', '–', '–', 'hashed']);
    await fireEvent.click(within(grid).getByRole('button', { name: /^crm-sync/ }));
    expect(await screen.findByText('customer_email', { selector: '.field' })).toBeTruthy();
    expect(screen.getByText('credit-leads.crm-sync')).toBeTruthy();
  });
});
