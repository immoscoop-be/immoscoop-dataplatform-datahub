import { addTexts, setLanguage } from '@datahub/ui/foundations/texts.svelte.js';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { ResourceDetail } from '../lib/catalogue.js';
import type { Preflight, PreviewChoices, Query, QueryClient, Run } from '../lib/query.js';
import { TEXTS } from '../texts/index.js';
import ResourcePreview from './ResourcePreview.svelte';

beforeAll(() => {
  addTexts(TEXTS);
  setLanguage('en');
});

/** Credit lead funnel, with placeholder rows only. */
const FUNNEL = { id: 'r-funnel', key: 'project.dbt_prod_credit.credit_lead_funnel', displayName: 'Credit lead funnel' } as ResourceDetail;
const FREE: Preflight = { runnable: true, bytes: 6_000_000, range: 'free', partitions: 4, problems: [], warnings: [], thresholds: { approve: 100_000_000, request: 1_000_000_000 }, unused: [] };
const APPROVE: Preflight = { ...FREE, bytes: 640_000_000, range: 'approve', partitions: 1460 };
const RUN = { ref: 'q-20261212-4c81e0', processedBytes: 6_000_000 } as Run;
const PAGE = {
  number: 1,
  size: 100,
  totalRows: 1,
  columns: [
    { name: 'lead_id', type: 'STRING' },
    { name: 'customer_email', type: 'STRING' },
  ],
  rows: [['L-48213', 'a••@example.com']],
};

function client(choices: PreviewChoices, preflight: Preflight = FREE): QueryClient & { create: ReturnType<typeof vi.fn> } {
  return {
    previewChoices: vi.fn(async () => choices),
    previewPreflight: vi.fn(async () => ({ preflight, request: null })),
    previewRun: vi.fn(async () => ({ kind: 'ran' as const, run: RUN, page: PAGE })),
    create: vi.fn(async () => ({ id: 'q-new' }) as Query),
  } as unknown as QueryClient & { create: ReturnType<typeof vi.fn> };
}

const preview = (queries: QueryClient, onquery = vi.fn()) =>
  render(ResourcePreview, { resource: FUNNEL, client: queries, storage: null, collectionName: 'Credit leads', onquery });

describe("a colleague's Preview under Clearance (DEC-SR-60, DEC-UX-466)", () => {
  it('names the form of a column they get masked in its head, as the tab Columns does', async () => {
    preview(client({ window: { field: 'created_at', unit: 'day', from: '2026-12-09', window: 4 }, choices: [], forms: { customer_email: 'masked' }, noWindow: null, nothing: null }));
    const head = await screen.findByRole('columnheader', { name: /customer_email/ });
    expect(head.textContent?.replace(/\s+/g, ' ')).toContain('customer_email STRINGmasked');
    expect(screen.getByRole('columnheader', { name: /lead_id/ }).textContent).not.toMatch(/masked|hashed/);
    expect(screen.queryByText(/^No window/)).toBeNull();
  });

  it('says in one line why it has no window, where they get the partition column masked (DEC-SR-64)', async () => {
    preview(client({ window: null, choices: [], forms: { created_at: 'masked' }, noWindow: { field: 'created_at', form: 'masked' }, nothing: null }, APPROVE));
    const line = await screen.findByText(/^No window: you get/);
    expect(line.closest('p')?.textContent?.trim()).toBe('No window: you get created_at masked, so the Preview reads every partition.');
    expect(await screen.findByRole('button', { name: /Approve and run/ })).toBeTruthy();
  });

  it('tells who sees it in totals only so, and opens a new query on it in totals in Query', async () => {
    const queries = client({ window: null, choices: [], forms: {}, noWindow: null, nothing: { reason: 'totals', totals: [{ k: 5, by: 'credit-leads.marketing' }] } });
    const onquery = vi.fn();
    preview(queries, onquery);
    const box = (await screen.findByText('You see Credit lead funnel in totals only')).closest('.box') as HTMLElement;
    expect(box.textContent).toContain('Only in totals of at least 5 rows, through credit-leads.marketing. A Preview shows rows; Query reads its totals for you.');
    expect(screen.queryByText('Filter')).toBeNull();
    expect(screen.queryByText('Your own question?')).toBeNull();
    expect(queries.previewPreflight).not.toHaveBeenCalled();
    await fireEvent.click(within(box).getByRole('button', { name: 'Open in Query' }));
    await waitFor(() => expect(onquery).toHaveBeenCalledWith('q-new'));
    expect(queries.create).toHaveBeenCalledWith(
      expect.objectContaining({
        question: '',
        resources: ['r-funnel'],
        sql: 'select *\nfrom credit_lead_funnel\n',
        sources: [{ name: 'credit_lead_funnel', resource: 'r-funnel', rows: [], fields: [], totals: { groupBy: [], measures: [{ measure: 'countRows', as: 'count_rows' }] } }],
      }),
    );
    expect(queries.create.mock.calls[0]?.[0].name).toMatch(/^Credit lead funnel, /);
  });

  it('says to who gets none of its fields that there is none, in the words of the tab Columns (OP-UX-196)', async () => {
    preview(client({ window: null, choices: [], forms: {}, noWindow: null, nothing: { reason: 'none' } }));
    expect(await screen.findByText('No field for you from your Clearances on Credit leads')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Open in Query' })).toBeNull();
    expect(screen.queryByText('Your own question?')).toBeNull();
  });
});
