import { addTexts, setLanguage } from '@datahub/ui/foundations/texts.svelte.js';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { Catalogue, ResourceDetail } from '../../lib/catalogue.js';
import { TEXTS } from '../../texts/index.js';
import { creditLeads } from './clearance.testing.js';
import FieldLabelling from './FieldLabelling.svelte';

beforeAll(() => {
  addTexts(TEXTS);
  setLanguage('en');
});

const field = (name: string, dataType: string) => ({ name, position: null, dataType, description: `${name} from dbt`, businessDescription: '', hidden: null, locked: [] });

function setup(id: 'r-sources' | 'r-funnel') {
  const state = creditLeads();
  const labels = state.resources.find((one) => one.id === id)!;
  const resource = { id, displayName: labels.displayName, fields: labels.fields.map((one) => field(one.field, 'STRING')) } as unknown as ResourceDetail;
  const catalogue = {
    clearanceState: vi.fn(async () => creditLeads()),
    labelFields: vi.fn(async (_id: string, given: readonly { field: string; classification: string | null }[]) => ({
      resource: { ...labels, fields: labels.fields.map((one) => (one.field === given[0]?.field ? { ...one, classification: given[0].classification, labelled: true, suggestion: null } : one)) },
      started: false,
    })),
    confirmFields: vi.fn(async () => ({ resource: labels, started: false })),
  };
  const go = vi.fn();
  render(FieldLabelling, { props: { resource, collection: { id: 'c-credit', name: 'Credit leads' }, catalogue: catalogue as unknown as Catalogue, go } });
  return { catalogue, go };
}

describe('the tab Columns in the mode of its Owner (FR-PL-32, DEC-UX-442)', () => {
  it('shows what Data Hub suggests before the Resource is confirmed, and confirms it in one go', async () => {
    const { catalogue } = setup('r-sources');
    expect(await screen.findByText(/Until every Resource is confirmed, Credit leads works as today; 1 of its 2 are\./)).toBeTruthy();
    expect(screen.getByText(/2 suggestions to confirm: 1 common, 1 personal, 0 Not Offered/)).toBeTruthy();
    const table = screen.getByRole('table', { name: 'Classifications of Lead sources' });
    const email = within(table).getByText('contact_email').closest('tr') as HTMLElement;
    expect(within(email).getByText('suggested')).toBeTruthy();
    expect(within(email).getByText('an email by its name')).toBeTruthy();
    await fireEvent.click(screen.getByRole('button', { name: 'Confirm 2 fields' }));
    await waitFor(() => expect(catalogue.confirmFields).toHaveBeenCalledWith('r-sources'));
  });

  it('gives a field another Classification from its menu, and never offers Not Offered for one the Resource stands on', async () => {
    const { catalogue } = setup('r-funnel');
    const table = await screen.findByRole('table', { name: 'Classifications of Credit lead funnel' });
    const lead = within(table).getByText('lead_id').closest('tr') as HTMLElement;
    expect(within(lead).getByText('Grain')).toBeTruthy();
    await fireEvent.click(within(lead).getByRole('button', { name: /common/ }));
    expect(screen.queryByRole('menuitem', { name: /Not Offered/ })).toBeNull();
    await fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });
    const region = within(table).getByText('region').closest('tr') as HTMLElement;
    await fireEvent.click(within(region).getByRole('button', { name: /common/ }));
    await fireEvent.click(screen.getByRole('menuitem', { name: /Not Offered/ }));
    await waitFor(() => expect(catalogue.labelFields).toHaveBeenCalledWith('r-funnel', [{ field: 'region', classification: null }]));
    // A field dbt added after its Resource was confirmed says so.
    expect(within(within(table).getByText('notes').closest('tr') as HTMLElement).getByText('new from dbt, not offered yet')).toBeTruthy();
  });

  it('says that a Resource published in another Collection opens to colleagues once confirmed here, and reads it again after (DEC-PL-36)', async () => {
    const moved = () => {
      const state = creditLeads();
      return { ...state, resources: state.resources.map((one) => (one.id === 'r-sources' ? { ...one, published: true, awaitingConfirmation: true } : one)) };
    };
    const labels = moved().resources.find((one) => one.id === 'r-sources')!;
    const resource = { id: 'r-sources', displayName: labels.displayName, fields: labels.fields.map((one) => field(one.field, 'STRING')) } as unknown as ResourceDetail;
    const catalogue = {
      clearanceState: vi.fn(async () => moved()),
      labelFields: vi.fn(),
      confirmFields: vi.fn(async () => ({ resource: { ...labels, awaitingConfirmation: false }, started: false })),
    };
    const onconfirmed = vi.fn();
    render(FieldLabelling, { props: { resource, collection: { id: 'c-credit', name: 'Credit leads' }, catalogue: catalogue as unknown as Catalogue, go: vi.fn(), onconfirmed } });
    expect(
      await screen.findByText(
        'Lead sources was published in another Collection before it came into Credit leads. Until it is confirmed here, only the Owner Unit of Credit leads and the Data Team see it. Check the Classification of each field, change what is wrong, and confirm: colleagues who hold a Clearance of Credit leads then see it too, and its Level comes back.',
      ),
    ).toBeTruthy();
    expect(screen.queryByText(/Until every Resource is confirmed/)).toBeNull();
    await fireEvent.click(screen.getByRole('button', { name: 'Confirm 2 fields' }));
    await waitFor(() => expect(onconfirmed).toHaveBeenCalledOnce());
    expect(catalogue.confirmFields).toHaveBeenCalledWith('r-sources');
  });
});
