import { addTexts, setLanguage } from '@datahub/ui/foundations/texts.svelte.js';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { NotFound } from '../lib/api.js';
import type { Page, Preflight, Query, QueryClient, Run, RunOutcome } from '../lib/query.js';
import { TEXTS } from '../texts/index.js';
import QuerySheet from './QuerySheet.svelte';

beforeAll(() => {
  addTexts(TEXTS);
  setLanguage('en');
});
afterEach(cleanup);

const SQL = 'SELECT lead_source FROM `dh.leads.leads` WHERE lead_source IS NULL';
const FREE: Preflight = { runnable: true, bytes: 2_000_000, range: 'free', partitions: null, problems: [], warnings: [], thresholds: { approve: 100_000_000, request: 1_000_000_000 }, unused: [] };
const LARGE: Preflight = { ...FREE, bytes: 840_000_000, range: 'approve' };

function runOf(number: number): Run {
  return {
    ref: `q-20261205-00${number}`,
    number,
    sql: SQL,
    parameters: [],
    state: 'done',
    error: null,
    userName: 'An Claes',
    estimatedBytes: 2_000_000,
    approved: false,
    processedBytes: 2_000_000,
    billedBytes: 2_000_000,
    partitions: null,
    rowCount: 1,
    columns: [{ name: 'lead_source', type: 'STRING' }],
    startedAt: '2026-12-05T10:00:00Z',
    finishedAt: '2026-12-05T10:00:02Z',
  };
}
const pageOf = (value: string): Page => ({ number: 1, size: 100, totalRows: 1, columns: [{ name: 'lead_source', type: 'STRING' }], rows: [[value]] });

/** The User's own query of an EDA-Probe on a field, in the Project of the EDA (DEC-ED-43, DEC-ED-44). */
const QUERY: Query = {
  id: 'q1',
  kind: 'query',
  name: 'Nulls per Key Field · lead_source',
  question: 'Where is lead_source empty?',
  sql: SQL,
  parameters: [],
  ownerName: 'An Claes',
  mine: true,
  createdAt: '2026-12-01T09:00:00Z',
  lastRunAt: '2026-12-05T10:00:00Z',
  resources: [
    {
      visible: true,
      id: 'r1',
      key: 'dh.leads.leads',
      displayName: 'Leads',
      collectionId: null,
      level: 3,
      deprecated: false,
      published: true,
      partition: null,
      clusterBy: [],
      partitionFilter: 'none',
      fields: [{ name: 'lead_source', dataType: 'STRING', description: '', businessDescription: '' }],
    },
  ],
  lastRun: runOf(1),
  runs: 1,
  request: null,
  startedFrom: null,
  lens: null,
  forCollection: null,
  editable: true,
  project: { id: 'p1', name: 'EDA · Leads' },
  fromEda: { resource: 'r1', probe: 'nullsPerKeyField', field: 'lead_source', finding: null, ranAt: '2026-12-01T09:00:00Z' },
};

/** query, as the sheet asks it: the query, its Pre-flight, the first page of its last run and the outcomes of its runs in turn. */
function serve(outcomes: RunOutcome[] = [], preflight = FREE, found: () => Promise<Query> = async () => structuredClone(QUERY)) {
  return {
    get: vi.fn(found),
    check: vi.fn(async () => ({ preflight, broken: null })),
    run: vi.fn(async () => outcomes.shift() ?? { kind: 'failed' as const, message: 'nothing more', run: null }),
    rows: vi.fn(async () => pageOf('of run 1')),
    runs: vi.fn(async () => [runOf(1)]),
    outsideTable: vi.fn(),
  };
}

function show(client: ReturnType<typeof serve>, props: { run?: boolean; made?: boolean } = {}) {
  const onrun = vi.fn();
  const onran = vi.fn();
  const onclose = vi.fn();
  render(QuerySheet, { id: 'q1', client: client as unknown as QueryClient, collections: [], nonce: undefined, onrun, onran, onclose, ...props });
  return { onrun, onran, onclose };
}

describe('the query sheet (DEC-UX-421, DEC-ED-80)', () => {
  it('runs its query as it opens from the click that asked for it, and shows the result in Result, open', async () => {
    const client = serve([{ kind: 'ran', run: runOf(2), page: pageOf('of run 2') }]);
    const { onrun, onran } = show(client, { run: true, made: true });
    const sheet = within(await screen.findByRole('dialog', { name: 'Nulls per Key Field · lead_source' }));
    expect(sheet.getByText('Where is lead_source empty?')).toBeTruthy();
    // Where it came from, and the Project of the EDA it was made in just now.
    expect(sheet.getByText(/^From the EDA: Nulls per Key Field · lead_source/)).toBeTruthy();
    expect(sheet.getByText('Made just now in the Project EDA · Leads')).toBeTruthy();
    expect(sheet.getByRole('link', { name: /Open in Query/ }).getAttribute('href')).toBe('/query/q1');
    expect(sheet.getByRole('tab', { name: 'Result' }).getAttribute('aria-selected')).toBe('true');
    expect(await sheet.findByText('Result of run 2')).toBeTruthy();
    expect(sheet.getByText('of run 2')).toBeTruthy();
    expect(client.run).toHaveBeenCalledOnce();
    expect(client.run).toHaveBeenCalledWith('q1', expect.any(String), [], false);
    expect(onrun).toHaveBeenCalledOnce();
    expect(onran).toHaveBeenCalled();
  });

  it('shows its last run without running it, opened again from the address', async () => {
    const client = serve();
    const { onrun } = show(client);
    const sheet = within(await screen.findByRole('dialog', { name: 'Nulls per Key Field · lead_source' }));
    expect(await sheet.findByText('of run 1')).toBeTruthy();
    expect(sheet.getByText('Result of run 1')).toBeTruthy();
    expect(sheet.getByText('In the Project EDA · Leads')).toBeTruthy();
    expect(client.run).not.toHaveBeenCalled();
    expect(onrun).not.toHaveBeenCalled();
  });

  it('runs above 100 MB only once the User approves it, with Approve and run in the result', async () => {
    const client = serve([{ kind: 'refused', preflight: LARGE }, { kind: 'ran', run: runOf(2), page: pageOf('of run 2') }], LARGE);
    show(client, { run: true });
    const sheet = within(await screen.findByRole('dialog', { name: 'Nulls per Key Field · lead_source' }));
    expect(await sheet.findByText('Not run yet: it reads 840 MB, above 100 MB.')).toBeTruthy();
    expect(client.run).toHaveBeenLastCalledWith('q1', expect.any(String), [], false);
    await fireEvent.click(sheet.getByRole('button', { name: /^Approve and run/ }));
    await waitFor(() => expect(client.run).toHaveBeenLastCalledWith('q1', expect.any(String), [], true));
    expect(await sheet.findByText('of run 2')).toBeTruthy();
  });

  it('holds the query as on the Query page in Query, whose Run shows Result', async () => {
    const client = serve([{ kind: 'ran', run: runOf(2), page: pageOf('of run 2') }]);
    show(client);
    const sheet = within(await screen.findByRole('dialog', { name: 'Nulls per Key Field · lead_source' }));
    await fireEvent.click(sheet.getByRole('tab', { name: 'Query' }));
    expect(sheet.getByRole('tab', { name: 'Query' }).getAttribute('aria-selected')).toBe('true');
    expect(sheet.getByRole('textbox', { name: 'The SQL of Nulls per Key Field · lead_source' })).toBeTruthy();
    expect(sheet.getByText('Reads only')).toBeTruthy();
    // What belongs to the query as a thing stays on the Query page: no other set of Resources from here.
    expect(sheet.queryByRole('button', { name: /Resource toevoegen|Add a Resource/ })).toBeNull();
    await waitFor(() => expect(client.check).toHaveBeenCalled());
    await fireEvent.click(sheet.getByRole('button', { name: /^Run/ }));
    await waitFor(() => expect(sheet.getByRole('tab', { name: 'Result' }).getAttribute('aria-selected')).toBe('true'));
    expect(await sheet.findByText('of run 2')).toBeTruthy();
  });

  it('opens the window of a Parameter over the sheet, and Escape in it closes that window alone', async () => {
    const { onclose } = show(serve());
    const sheet = within(await screen.findByRole('dialog', { name: 'Nulls per Key Field · lead_source' }));
    await fireEvent.click(sheet.getByRole('tab', { name: 'Query' }));
    await fireEvent.click(sheet.getByRole('button', { name: 'Add Parameter' }));
    const window = screen.getByRole('dialog', { name: 'New Parameter' });
    expect(window.classList.contains('over')).toBe(true);
    await fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'New Parameter' })).toBeNull();
    expect(screen.getByRole('dialog', { name: 'Nulls per Key Field · lead_source' })).toBeTruthy();
    expect(onclose).not.toHaveBeenCalled();
  });

  it('closes on Close and on Escape', async () => {
    const { onclose } = show(serve());
    const sheet = within(await screen.findByRole('dialog', { name: 'Nulls per Key Field · lead_source' }));
    await fireEvent.click(sheet.getByRole('button', { name: 'Close' }));
    await fireEvent.keyDown(window, { key: 'Escape' });
    expect(onclose).toHaveBeenCalledTimes(2);
  });

  it('says so when the query is not there for the User', async () => {
    show(
      serve([], FREE, async () => {
        throw new NotFound('/queries/q1');
      }),
      { run: true },
    );
    const sheet = within(await screen.findByRole('dialog'));
    expect(await sheet.findByRole('heading', { level: 1 })).toBeTruthy();
  });
});
