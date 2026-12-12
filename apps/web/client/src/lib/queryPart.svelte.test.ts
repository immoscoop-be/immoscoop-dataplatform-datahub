import { addTexts, setLanguage } from '@datahub/ui/foundations/texts.svelte.js';
import { flushSync } from 'svelte';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { TEXTS } from '../texts/index.js';
import type { SourceAsk } from '@datahub/contracts/source-cte';
import type { Page, Preflight, Query, QueryClient, Run, RunOutcome } from './query.js';
import { type Pane, QueryPart, wordAt } from './queryPart.svelte.js';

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
function make(client: object, history = false) {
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

  it('lowers a field of a Source CTE to the form the User gets, keeps it, and checks the query again at once (FR-SR-83)', async () => {
    const sources: SourceAsk[] = [{ name: 'leads', resource: 'r1', rows: [], fields: [{ field: 'lead_source', form: 'view' }, { field: 'customer_email', form: 'view' }] }];
    const client = {
      ...serve([]),
      get: vi.fn(async () => ({ ...structuredClone(QUERY), sources })),
      changeSources: vi.fn(async (_id: string, next: readonly SourceAsk[]) => [...next]),
    };
    const { part } = make(client);
    await part.ready();
    expect(part.sources).toEqual(sources);
    await vi.waitFor(() => expect(client.check).toHaveBeenCalled());
    const checks = client.check.mock.calls.length;
    expect(await part.lower('leads', 'customer_email', 'masked')).toBe(true);
    expect(client.changeSources).toHaveBeenCalledWith('q1', [{ ...sources[0], fields: [{ field: 'lead_source', form: 'view' }, { field: 'customer_email', form: 'masked' }] }]);
    expect(part.sources?.[0]?.fields[1]).toEqual({ field: 'customer_email', form: 'masked' });
    // Its line says what it asked before, while the query is open (DEC-UX-447).
    expect(part.lowered).toEqual({ 'leads.customer_email': 'view' });
    flushSync();
    await vi.waitFor(() => expect(client.check.mock.calls.length).toBeGreaterThan(checks));
  });

  it('lowers fields of several Source CTEs in one change, as Runnable by offers it (DEC-UX-462)', async () => {
    const sources: SourceAsk[] = [
      { name: 'leads', resource: 'r1', rows: [], fields: [{ field: 'customer_email', form: 'view' }, { field: 'customer_phone', form: 'view' }] },
      { name: 'answers', resource: 'r2', rows: [], fields: [{ field: 'customer_email', form: 'masked' }] },
    ];
    const client = {
      ...serve([]),
      get: vi.fn(async () => ({ ...structuredClone(QUERY), sources })),
      changeSources: vi.fn(async (_id: string, next: readonly SourceAsk[]) => [...next]),
    };
    const { part } = make(client);
    await part.ready();
    const lowerings = [
      { source: 'leads', field: 'customer_email', form: 'masked' as const },
      { source: 'leads', field: 'customer_phone', form: 'hashed' as const },
      { source: 'answers', field: 'customer_email', form: 'hashed' as const },
    ];
    expect(await part.lowerAll(lowerings)).toBe(true);
    expect(client.changeSources).toHaveBeenCalledTimes(1);
    expect(client.changeSources).toHaveBeenCalledWith('q1', [
      { ...sources[0], fields: [{ field: 'customer_email', form: 'masked' }, { field: 'customer_phone', form: 'hashed' }] },
      { ...sources[1], fields: [{ field: 'customer_email', form: 'hashed' }] },
    ]);
    expect(part.lowered).toEqual({ 'leads.customer_email': 'view', 'leads.customer_phone': 'view', 'answers.customer_email': 'masked' });
  });

  it('adds a field the SQL reads that the line of its Resource does not choose, in one click, the choice still the User\'s (FR-SR-86, DEC-SR-57)', async () => {
    const sources: SourceAsk[] = [{ name: 'leads', resource: 'r1', rows: [], fields: [{ field: 'lead_source', form: 'view' }], chosen: true }];
    const problem = { kind: 'notChosen' as const, resource: { id: 'r1', displayName: 'Leads' }, source: 'leads', field: 'customer_email', line: 1, start: 20, end: 34, message: 'Unrecognized name: customer_email' };
    const client = {
      ...serve([], { preflight: { ...FREE, runnable: false, range: null, problems: [problem] } }),
      get: vi.fn(async () => ({ ...structuredClone(QUERY), sources })),
      changeSources: vi.fn(async (_id: string, next: readonly SourceAsk[]) => [...next]),
    };
    const { part } = make(client);
    await part.ready();
    await vi.waitFor(() => expect(part.fault).toEqual([problem]));
    // The bar says it with the line of the User, and the editor marks its word (FR-SR-86).
    expect(part.said(problem)).toBe('Line 1: customer_email is not among the fields of Leads.');
    expect(part.marks).toEqual([{ from: 20, to: 34, message: 'Line 1: customer_email is not among the fields of Leads. Unrecognized name: customer_email' }]);
    // Only a field cleared for the User is offered: what they get is read once.
    expect(part.addable('leads', 'customer_email')).toBe(false);
    part.sourceFacts = {
      r1: {
        resource: 'r1', key: 'leads', fullName: 'p.d.leads', collectionId: 'c1', started: true,
        fields: [{ name: 'customer_email', type: 'STRING' }, { name: 'lead_source', type: 'STRING' }],
        sight: { resource: 'r1', fields: ['customer_email', 'lead_source'].map((field) => ({ field, classification: field === 'customer_email' ? 'personal-data' : 'common', rules: [{ kind: 'grant' as const, rows: [], form: field === 'customer_email' ? ('masked' as const) : ('view' as const), by: 'leads.sales' }] })), totals: [] },
        hidden: [],
        classifications: [],
      },
    };
    expect(part.addable('leads', 'customer_email')).toBe(true);
    expect(await part.addToLine('leads', 'customer_email')).toBe(true);
    // In the most open form the User gets, in the order of its Resource, and still their choice.
    expect(client.changeSources).toHaveBeenCalledWith('q1', [{ ...sources[0], fields: [{ field: 'customer_email', form: 'masked' }, { field: 'lead_source', form: 'view' }], chosen: true }]);
  });

  it('marks the word BigQuery refused, at its place on the lines of the User (FR-SR-86)', async () => {
    const sql = 'select week_start, week_end\nfrom weekly';
    // BigQuery places the name it does not find on the lines of the User, as query gives them back (TR-SR-60).
    const placed = (text: string) => {
      const before = text.slice(0, text.indexOf('week_end')).split('\n');
      return `Unrecognized name: week_end at [${before.length}:${(before.at(-1)?.length ?? 0) + 1}]`;
    };
    const client = {
      ...serve([]),
      get: vi.fn(async () => ({ ...structuredClone(QUERY), sql })),
      check: vi.fn(async (_id: string, text: string) => ({ preflight: { ...FREE, runnable: false, range: null, problems: [{ kind: 'invalid' as const, message: placed(text) }] }, broken: null })),
    };
    const { part } = make(client);
    await part.ready();
    await vi.waitFor(() => expect(part.fault).toHaveLength(1));
    const at = part.sql.indexOf('week_end');
    expect(part.marks).toEqual([{ from: at, to: at + 8, message: `BigQuery: ${placed(part.sql)}` }]);
    expect(wordAt(sql, { line: 2, column: 1 })).toEqual({ from: sql.indexOf('from'), to: sql.indexOf('from') + 4 });
    expect(wordAt(sql, { line: 9, column: 1 })).toBeNull();
  });

  it('keeps the Source CTEs as they were when they could not be kept, and says so', async () => {
    const sources: SourceAsk[] = [{ name: 'leads', resource: 'r1', rows: [], fields: [{ field: 'customer_email', form: 'view' }] }];
    const client = { ...serve([]), get: vi.fn(async () => ({ ...structuredClone(QUERY), sources })), changeSources: vi.fn(async () => Promise.reject(new Error('down'))) };
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { part } = make(client);
    await part.ready();
    expect(await part.lower('leads', 'customer_email', 'hashed')).toBe(false);
    expect(part.sources).toEqual(sources);
    expect(part.sourcesFailed).toBe(true);
    expect(part.lowered).toEqual({});
  });

  it('shows no rows of a run its User may not see now, and keeps what it asked more than they see (FR-SR-87)', async () => {
    const problem = { kind: 'clearance' as const, resource: { id: 'r1', displayName: 'Leads' }, source: 'leads', reason: 'field' as const, field: 'customer_email', asked: 'view' as const, gets: 'masked' as const, started: true };
    const client = serve([], { rows: async () => ({ notCleared: [problem] }) as unknown as Page });
    const { part } = make(client);
    await part.ready();
    await vi.waitFor(() => expect(part.notClearedOf(part.run)).toEqual([problem]));
    expect(part.page).toBeNull();
    expect(part.notClearedOf(runOf(2))).toBeNull();
  });

  it('knows from the list of runs whose rows are not shown, before they are asked, until they show again (FR-SR-87)', async () => {
    const problem = { kind: 'clearance' as const, resource: { id: 'r1', displayName: 'Leads' }, source: 'leads', reason: 'field' as const, field: 'customer_email', asked: 'view' as const, gets: 'masked' as const, started: true };
    const client = { ...serve([]), get: vi.fn(async () => ({ ...structuredClone(QUERY), lastRun: runOf(2), runs: 2 })), runs: vi.fn(async () => [runOf(2), { ...runOf(1), notCleared: [problem] }]) };
    const { part } = make(client, true);
    await part.ready();
    await vi.waitFor(() => expect(part.history).toHaveLength(2));
    expect(part.notClearedOf(runOf(2))).toBeNull();
    expect(part.notClearedOf(runOf(1))).toEqual([problem]);
    // Its rows asked again and shown, as the Clearances give it again: it no longer says so.
    expect(await part.rowsOf(runOf(1), 1)).toEqual(pageOf('of run 1'));
    expect(part.notClearedOf(runOf(1))).toBeNull();
  });
});
