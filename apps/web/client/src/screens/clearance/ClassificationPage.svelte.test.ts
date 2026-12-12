import { addTexts, setLanguage } from '@datahub/ui/foundations/texts.svelte.js';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { Catalogue } from '../../lib/catalogue.js';
import { TEXTS } from '../../texts/index.js';
import ClassificationPage from './ClassificationPage.svelte';
import { creditLeads } from './clearance.testing.js';

beforeAll(() => {
  addTexts(TEXTS);
  setLanguage('en');
});

function setup(name: string | undefined) {
  const sees = creditLeads();
  const catalogue = {
    createClassification: vi.fn(async (_id: string, input: { name: string }) => ({ ...sees.classifications[2]!, name: input.name })),
    changeClassification: vi.fn(async () => sees.classifications[2]!),
    removeClassification: vi.fn(async () => undefined),
    labelFields: vi.fn(async () => ({ resource: sees.resources[0]!, started: false })),
    clearanceHistory: vi.fn(async () => (name === 'common' ? [] : [{ logId: 'COL-022', params: { classification: 'credit-leads.customer-email', actor: 'Sam Example' }, at: '2026-10-02T10:00:00Z' }])),
  };
  const go = vi.fn();
  const onsaved = vi.fn(async () => undefined);
  render(ClassificationPage, { props: { sees, name, catalogue: catalogue as unknown as Catalogue, go, onsaved } });
  return { catalogue, go, onsaved };
}

describe('one Classification (FR-PL-31)', () => {
  it('starts a new one empty, with its name after the Collection', async () => {
    const { catalogue, go } = setup(undefined);
    expect(screen.getByText('credit-leads.')).toBeTruthy();
    await fireEvent.input(screen.getByLabelText(/^Name/), { target: { value: 'customer-phone' } });
    await fireEvent.click(screen.getByRole('radio', { name: 'yes' }));
    await fireEvent.click(screen.getByRole('button', { name: 'Make it' }));
    await waitFor(() =>
      expect(catalogue.createClassification).toHaveBeenCalledWith('c-credit', { name: 'customer-phone', description: '', personal: true, mask: 'everything', hash: 'own' }),
    );
    expect(go).toHaveBeenCalledWith('/collections/c-credit/clearance/classifications/customer-phone');
  });

  it('shows its History from the Log, and says so when the Log holds nothing on it yet (DEC-PL-35)', async () => {
    const { catalogue } = setup('customer-email');
    const history = screen.getByRole('heading', { name: 'History' }).closest('section') as HTMLElement;
    expect((await within(history).findByRole('listitem')).textContent).toMatch(/^2 Oct.*Classification credit-leads\.customer-email made by Sam Example$/);
    expect(catalogue.clearanceHistory).toHaveBeenCalledWith('c-credit', { classification: 'customer-email' });
  });

  it('says a fixed Classification has no change in the Log yet', async () => {
    setup('common');
    expect(await screen.findByText('Data Hub made it with the Collection; the Log holds no change to it yet.')).toBeTruthy();
  });

  it('refuses a name that is not one before sending it', async () => {
    const { catalogue } = setup(undefined);
    await fireEvent.input(screen.getByLabelText(/^Name/), { target: { value: 'Customer Phone' } });
    await fireEvent.click(screen.getByRole('button', { name: 'Make it' }));
    expect(await screen.findByText('A name has 1 to 60 small letters and digits, with a hyphen between words.')).toBeTruthy();
    expect(catalogue.createClassification).not.toHaveBeenCalled();
  });

  it('shows its fields, its mask and hash, the lines that name it, and deletes it only once empty', async () => {
    const { catalogue } = setup('customer-email');
    expect(screen.getByRole('heading', { name: /credit-leads\.customer-email/ })).toBeTruthy();
    const fields = screen.getByRole('table', { name: 'Fields' });
    expect(within(fields).getByText('customer_email')).toBeTruthy();
    const named = screen.getByRole('table', { name: 'Named in' });
    expect(within(named).getByText('credit-leads.crm-sync')).toBeTruthy();
    expect(within(named).getByText('Grant hashed · Every Resource')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Delete credit-leads.customer-email' }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getAllByText('Move its 1 field first.').length).toBeGreaterThan(0);
    await fireEvent.click(screen.getByRole('radio', { name: /^own/ }));
    await waitFor(() => expect(catalogue.changeClassification).toHaveBeenCalledWith('c-credit', 'customer-email', { hash: 'own' }));
  });

  it('asks first before it stops being personal data', async () => {
    const { catalogue } = setup('customer-email');
    await fireEvent.click(screen.getByRole('radio', { name: 'no' }));
    expect(catalogue.changeClassification).not.toHaveBeenCalled();
    await fireEvent.click(await screen.findByRole('button', { name: 'Make it not personal' }));
    await waitFor(() => expect(catalogue.changeClassification).toHaveBeenCalledWith('c-credit', 'customer-email', { personal: false }));
  });

  it('keeps common fixed: never personal, no Danger zone', () => {
    setup('common');
    expect(screen.getByText('no, never')).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Danger zone' })).toBeNull();
  });
});
