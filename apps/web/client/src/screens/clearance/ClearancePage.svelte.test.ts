import type { Line } from '@datahub/contracts/clearance';
import { addTexts, setLanguage } from '@datahub/ui/foundations/texts.svelte.js';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { Catalogue } from '../../lib/catalogue.js';
import type { ClearanceChange, NewClearance, Unsaved } from '../../lib/clearance.js';
import { TEXTS } from '../../texts/index.js';
import ClearancePage from './ClearancePage.svelte';
import { clearanceOf, creditLeads } from './clearance.testing.js';

beforeAll(() => {
  addTexts(TEXTS);
  setLanguage('en');
});

const COMMON_EVERYWHERE: Line = { kind: 'grant', resources: { every: true }, rows: [], fields: { only: [{ classification: 'common' }] }, form: 'view' };
const EMAIL_IN_FLANDERS: Line = { kind: 'grant', resources: { resource: 'r-funnel' }, rows: [{ field: 'region', operator: 'eq', values: ['Flanders'] }], fields: { only: [{ field: 'customer_email' }] }, form: 'view' };

/** The History of company: two entries from before the Log kept what changed, then three that keep it (DEC-PL-42). */
const HISTORY = [
  {
    logId: 'COL-017',
    params: {
      clearance: 'credit-leads.company',
      actor: 'Sam Example',
      before: JSON.stringify([COMMON_EVERYWHERE]),
      after: JSON.stringify([COMMON_EVERYWHERE, EMAIL_IN_FLANDERS, { ...EMAIL_IN_FLANDERS, resources: { resource: 'r-gone' } }]),
      resources: JSON.stringify({ 'r-funnel': 'Credit lead funnel', 'r-gone': 'Old leads' }),
    },
    at: '2026-12-02T10:00:00Z',
  },
  { logId: 'COL-018', params: { clearance: 'credit-leads.company', actor: 'Sam Example', before: '[]', after: JSON.stringify([{ group: 'g-sales' }]) }, at: '2026-11-20T10:00:00Z' },
  { logId: 'COL-020', params: { clearance: 'credit-leads.company', actor: 'Sam Example' }, at: '2026-10-14T10:00:00Z' },
  { logId: 'COL-017', params: { clearance: 'credit-leads.company', actor: 'Sam Example' }, at: '2026-10-03T10:00:00Z' },
  { logId: 'COL-016', params: { clearance: 'credit-leads.company', actor: 'Sam Example' }, at: '2026-10-02T10:00:00Z' },
];

function setup(clearanceId: string | undefined, unsaved?: Unsaved, knowHolders?: (holders: unknown[]) => void) {
  const sees = creditLeads();
  const catalogue = {
    createClearance: vi.fn(async (_id: string, input: NewClearance) => clearanceOf({ id: 'cl-new', name: input.name, fullName: `credit-leads.${input.name}` })),
    changeClearance: vi.fn(async (_id: string, clearanceId: string, change: ClearanceChange) => ({ ...sees.clearances.find((one) => one.id === clearanceId)!, ...change })),
    removeClearance: vi.fn(async () => undefined),
    resource: vi.fn(async () => {
      throw new Error('not here');
    }),
    clearanceHistory: vi.fn(async () => HISTORY),
  };
  const go = vi.fn();
  const onunsaved = vi.fn();
  const onsaved = vi.fn(async () => undefined);
  render(ClearancePage, {
    props: {
      sees,
      clearanceId,
      catalogue: catalogue as unknown as Catalogue,
      names: { [JSON.stringify({ group: 'g-credit' })]: { name: 'Credit team', members: 6, managedBy: null } },
      ownerUnitName: 'Credit team',
      groups: [{ id: 'g-sales', name: 'Sales BE' }],
      findPeople: async () => [],
      unsaved,
      knowHolders,
      go,
      onunsaved,
      onsaved,
    },
  });
  return { sees, catalogue, go, onunsaved, onsaved };
}

describe('one Clearance (FR-PL-26, FR-PL-27, DEC-UX-441)', () => {
  it('shows its lines as cards with what they give, and no edit bar at rest', () => {
    setup('cl-company');
    expect(screen.getByRole('heading', { name: /credit-leads\.company/ })).toBeTruthy();
    expect(screen.getByText('What every colleague sees of Credit leads')).toBeTruthy();
    expect(screen.getByText('Every common field')).toBeTruthy();
    expect(screen.getByText('a row filter needs one Resource')).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Change not saved yet' })).toBeNull();
  });

  it('shows its History from the Log, newest first, saying which line or holder changed (DEC-PL-35, DEC-PL-42)', async () => {
    const knowHolders = vi.fn();
    const { catalogue } = setup('cl-company', undefined, knowHolders);
    const history = screen.getByRole('heading', { name: 'History' }).closest('section') as HTMLElement;
    const rows = await within(history).findAllByRole('listitem');
    // One row per change, who made it first; a Resource that left the Collection by the name the Log kept.
    expect(rows.map((row) => row.textContent)).toEqual([
      expect.stringMatching(/^2 Dec.*Sam Example added the line on Credit lead funnel$/),
      expect.stringMatching(/^2 Dec.*Sam Example added the line on Old leads$/),
      expect.stringMatching(/^20 Nov.*Sam Example added Sales BE as its holder$/),
      expect.stringMatching(/^14 Oct.*Sam Example wrote its description$/),
      // Written before the Log kept what changed: its text, as it was.
      expect.stringMatching(/^3 Oct.*Lines of Clearance credit-leads\.company changed by Sam Example$/),
      expect.stringMatching(/^2 Oct.*Clearance credit-leads\.company made by Sam Example$/),
    ]);
    expect(within(rows[0] as HTMLElement).getByText('Sam Example').tagName).toBe('B');
    expect(catalogue.clearanceHistory).toHaveBeenCalledWith('c-credit', { clearance: 'cl-company' });
    expect(knowHolders).toHaveBeenCalledWith([{ group: 'g-sales' }]);
    expect(screen.getByRole('link', { name: /^History/ }).textContent).toMatch(/6$/);
  });

  it('marks a change in the governed edit bar, and asks before personal data opens to All Users', async () => {
    const { catalogue, onsaved } = setup('cl-company');
    await fireEvent.click(screen.getByTitle('Fields'));
    await fireEvent.click(screen.getByRole('menuitemcheckbox', { name: /customer-email/ }));
    const bar = screen.getByRole('region', { name: 'Change not saved yet' });
    expect(within(bar).getByText('1 change, not saved yet: its lines.')).toBeTruthy();
    expect(within(bar).getByText(/All Users also see the personal data of customer-email/)).toBeTruthy();
    expect(within(bar).getByText('Save puts it in the Log, with your name')).toBeTruthy();
    expect(screen.getByText('changed')).toBeTruthy();
    await fireEvent.click(within(bar).getByRole('button', { name: 'Save' }));
    expect(screen.getByRole('alertdialog', { name: 'Open the personal data of Credit leads to All Users?' })).toBeTruthy();
    expect(catalogue.changeClearance).not.toHaveBeenCalled();
    await fireEvent.click(screen.getByRole('button', { name: 'Open to All Users' }));
    await waitFor(() =>
      expect(catalogue.changeClearance).toHaveBeenCalledWith('c-credit', 'cl-company', {
        lines: [{ kind: 'grant', resources: { every: true }, rows: [], fields: { only: [{ classification: 'common' }, { classification: 'customer-email' }] }, form: 'view' }],
      }),
    );
    expect(onsaved).toHaveBeenCalled();
  });

  it('discards a change, and hands it to Test before it is saved (DEC-PL-29)', async () => {
    const { go, onunsaved } = setup('cl-company');
    await fireEvent.click(screen.getByRole('button', { name: 'Block' }));
    expect(screen.getByText('Every personal Classification')).toBeTruthy();
    const bar = screen.getByRole('region', { name: 'Change not saved yet' });
    await fireEvent.click(within(bar).getByRole('button', { name: 'Test' }));
    expect(onunsaved).toHaveBeenCalledWith(expect.objectContaining({ id: 'cl-company', fullName: 'credit-leads.company', lines: expect.arrayContaining([expect.objectContaining({ kind: 'block', ceiling: 'masked' })]) }));
    expect(go).toHaveBeenCalledWith('/collections/c-credit/clearance/test');
    await fireEvent.click(within(bar).getByRole('button', { name: 'Discard' }));
    expect(screen.queryByRole('region', { name: 'Change not saved yet' })).toBeNull();
    expect(screen.queryByText('Every personal Classification')).toBeNull();
  });

  it('starts from a change not saved yet, back from Test', () => {
    const lines: Line[] = [{ kind: 'totals', resource: 'r-funnel', rows: [], k: 10, groupBy: ['region'], measures: [], filterOn: [] }];
    setup('cl-company', { id: 'cl-company', fullName: 'credit-leads.company', lines });
    expect(screen.getByRole('region', { name: 'Change not saved yet' })).toBeTruthy();
    expect((screen.getByRole('spinbutton', { name: 'Smallest group' }) as HTMLInputElement).value).toBe('10');
    expect(screen.getByText('Credit lead funnel only in totals')).toBeTruthy();
  });

  it('adds a Group as a holder and takes All Users off', async () => {
    const { catalogue } = setup('cl-company');
    await fireEvent.click(screen.getByTitle('Add a holder'));
    await fireEvent.click(screen.getByRole('menuitemradio', { name: 'Sales BE' }));
    await fireEvent.click(screen.getByRole('button', { name: 'Take All Users off' }));
    expect(screen.getByText('1 change, not saved yet: its holders.')).toBeTruthy();
    await fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(catalogue.changeClearance).toHaveBeenCalledWith('c-credit', 'cl-company', { holders: [{ group: 'g-sales' }] }));
  });

  it('keeps the holders of .owner and has no Danger zone for it', () => {
    setup('cl-owner');
    expect(screen.getByText('automatic')).toBeTruthy();
    expect(screen.getByText('Credit team')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Take .* off$/ })).toBeNull();
    expect(screen.queryByTitle('Add a holder')).toBeNull();
    expect(screen.queryByText('Danger zone')).toBeNull();
    expect(screen.getByText(/its holders follow the Owner Unit/)).toBeTruthy();
  });

  it('shows .datateam read-only', () => {
    setup('cl-datateam');
    expect(screen.getByText('fixed')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Rename or describe' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Grant' })).toBeNull();
    expect(screen.queryByTitle('Fields')).toBeNull();
    expect(screen.getByText(/Fixed: nobody changes it/)).toBeTruthy();
  });

  it('deletes one its Owner made, after asking', async () => {
    const { catalogue, go } = setup('cl-company');
    await fireEvent.click(screen.getByRole('button', { name: 'Delete credit-leads.company' }));
    await fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(catalogue.removeClearance).toHaveBeenCalledWith('c-credit', 'cl-company'));
    expect(go).toHaveBeenCalledWith('/collections/c-credit/clearance');
  });
});

describe('a new Clearance (FR-PL-28)', () => {
  it('starts from one Group, what is common', async () => {
    const { catalogue, go } = setup(undefined);
    expect(screen.getByRole('heading', { name: 'New Clearance' })).toBeTruthy();
    await fireEvent.input(screen.getByLabelText('Name, after credit-leads.'), { target: { value: 'sales-be' } });
    await fireEvent.click(screen.getByRole('radio', { name: /One Group, what is common/ }));
    await fireEvent.change(screen.getByRole('combobox', { name: 'Choose a Group' }), { target: { value: 'g-sales' } });
    await fireEvent.click(screen.getByRole('button', { name: 'Make it' }));
    await waitFor(() =>
      expect(catalogue.createClearance).toHaveBeenCalledWith('c-credit', {
        name: 'sales-be',
        forApplications: false,
        description: '',
        holders: [{ group: 'g-sales' }],
        lines: [{ kind: 'grant', resources: { every: true }, rows: [], fields: { only: [{ classification: 'common' }] }, form: 'view' }],
      }),
    );
    expect(go).toHaveBeenCalledWith('/collections/c-credit/clearance/clearances/cl-new');
  });

  it('picks no template at first: All Users is chosen on purpose, never by default (DEC-PL-16, DEC-PL-31)', async () => {
    const { catalogue } = setup(undefined);
    for (const name of [/The whole company, what is common/, /One Group, what is common/, /^Empty/]) {
      expect((screen.getByRole('radio', { name }) as HTMLInputElement).checked).toBe(false);
    }
    await fireEvent.input(screen.getByLabelText('Name, after credit-leads.'), { target: { value: 'company' } });
    await fireEvent.click(screen.getByRole('button', { name: 'Make it' }));
    expect(await screen.findByText('Choose what it starts from.')).toBeTruthy();
    expect(catalogue.createClearance).not.toHaveBeenCalled();
    await fireEvent.click(screen.getByRole('radio', { name: /The whole company, what is common/ }));
    await fireEvent.click(screen.getByRole('button', { name: 'Make it' }));
    await waitFor(() => expect(catalogue.createClearance).toHaveBeenCalledWith('c-credit', expect.objectContaining({ name: 'company', holders: [{ allUsers: true }] })));
  });

  it('refuses a name that is not one, or that of .owner', async () => {
    const { catalogue } = setup(undefined);
    await fireEvent.input(screen.getByLabelText('Name, after credit-leads.'), { target: { value: 'owner' } });
    await fireEvent.click(screen.getByRole('button', { name: 'Make it' }));
    expect(await screen.findByText('This Collection has a Clearance by that name.')).toBeTruthy();
    expect(catalogue.createClearance).not.toHaveBeenCalled();
  });
});
