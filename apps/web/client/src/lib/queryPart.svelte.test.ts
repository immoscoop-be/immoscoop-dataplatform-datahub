import { addTexts, setLanguage } from '@datahub/ui/foundations/texts.svelte.js';
import { flushSync } from 'svelte';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { TEXTS } from '../texts/index.js';
import type { Page, Preflight, Query, QueryClient, Run, RunOutcome } from './query.js';
import { type Pane, QueryPart } from './queryPart.svelte.js';

beforeAll(() => {
  addTexts(TEXTS);
  setLanguage('en');
});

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

const QUERY: Query = {
  id: 'q1',
  kind: 'query',
  name: 'Nulls per Key Field · lead_source',
  question: '',
  sql: SQL,
  parameters: [],
  ownerName: 'An Claes',
  mine: true,
  createdAt: '2026-12-01T09:00:00Z',
  lastRunAt: '2026-12-05T10:00:00Z',
  resources: [],
  lastRun: runOf(1),
  runs: 1,
  request: null,
  startedFrom: null,
  lens: null,
  forCollection: null,
  editable: true,
};

/** query, as the part asks it: a query with its last run, its Pre-flight, and the outcomes of its runs in turn. */
function serve(outcomes: RunOutcome[], { preflight = FREE, rows = async () => pageOf('of run 1') }: { preflight?: Preflight; rows?: () => Promise<Page | null> } = {}) {
  return {
    get: vi.fn(async () => structuredClone(QUERY)),
    check: vi.fn(async () => ({ preflight, broken: null })),
    run: vi.fn(async () => outcomes.shift() ?? { kind: 'failed' as const, message: 'nothing more', run: null }),
    rows: vi.fn(rows),
    runs: vi.fn(async () => [runOf(1)]),
  };
}

let stop: (() => void) | undefined;
afterEach(() => stop?.());

/** The part, made as a page or a sheet makes it, its effects run. */
function make(client: ReturnType<typeof serve>, history = false) {
  const onran = vi.fn();
  const reveal = vi.fn<(pane: Pane) => void>();
  let part!: QueryPart;
  stop = $effect.root(() => {
    part = new QueryPart({ id: () => 'q1', client: () => client as unknown as QueryClient, collections: () => [], onran, history, reveal });
  });
  flushSync();
  return { part, onran, reveal };
}

describe('the query and its result, one part of the Query page and the query sheet (DEC-UX-421)', () => {
  it('reads the query with its last run and that run’s first page, and its History only where it is shown', async () => {
    const client = serve([]);
    const { part } = make(client);
    expect(await part.ready()).toMatchObject({ id: 'q1' });
    await vi.waitFor(() => expect(part.page?.rows).toEqual([['of run 1']]));
    expect(part.run?.number).toBe(1);
    expect(client.runs).not.toHaveBeenCalled();
    const page = make(serve([]), true);
    await page.part.ready();
    await vi.waitFor(() => expect(page.part.history?.map((run) => run.number)).toEqual([1]));
  });

  it('runs as it is, without approving it, and shows the result (DEC-ED-80)', async () => {
    const client = serve([{ kind: 'ran', run: runOf(2), page: pageOf('of run 2') }]);
    const { part, onran, reveal } = make(client);
    await part.ready();
    await part.runNow();
    expect(client.run).toHaveBeenCalledWith('q1', part.sql, [], false);
    expect(reveal).toHaveBeenCalledWith('result');
    expect(part.run?.number).toBe(2);
    expect(part.page?.rows).toEqual([['of run 2']]);
    expect(onran).toHaveBeenCalled();
  });

  it('does not run above 100 MB until the User approves it: the result says why, and Approve and run runs it approved (DEC-UX-373)', async () => {
    const client = serve([{ kind: 'refused', preflight: LARGE }, { kind: 'ran', run: runOf(2), page: pageOf('of run 2') }], { preflight: LARGE });
    const { part } = make(client);
    await part.ready();
    await part.runNow();
    expect(client.run).toHaveBeenLastCalledWith('q1', part.sql, [], false);
    expect(part.stopped?.preflight.range).toBe('approve');
    expect(part.whyStopped(part.stopped!).title).toBe('Not run yet: it reads 840 MB, above 100 MB.');
    // The run of before stays a click away.
    expect(part.earlier?.number).toBe(1);
    await part.start();
    expect(client.run).toHaveBeenLastCalledWith('q1', part.sql, [], true);
    expect(part.stopped).toBeNull();
    expect(part.run?.number).toBe(2);
  });

  it('keeps the result of the run it started when the page of the last run comes after it', async () => {
    let first!: (page: Page) => void;
    const client = serve([{ kind: 'ran', run: runOf(2), page: pageOf('of run 2') }], { rows: () => new Promise<Page>((resolve) => (first = resolve)) });
    const { part } = make(client);
    // Ready once the query is read, before the page of its last run.
    await part.ready();
    await part.runNow();
    first(pageOf('of run 1'));
    await Promise.resolve();
    expect(part.run?.number).toBe(2);
    expect(part.page?.rows).toEqual([['of run 2']]);
  });

  it('shows the query to go to the line of an error, and keeps the SQL written in it while it checks it at once', async () => {
    const client = serve([]);
    const { part, reveal } = make(client);
    await part.ready();
    await part.goTo(1, 1);
    expect(reveal).toHaveBeenCalledWith('query');
    part.write('SELECT 1');
    flushSync();
    await vi.waitFor(() => expect(client.check).toHaveBeenLastCalledWith('q1', 'SELECT 1', []));
  });
});
