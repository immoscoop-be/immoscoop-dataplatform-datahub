import {
  appliesTo,
  bestNext,
  coverage,
  type DateRangeV2,
  isComplete,
  isNeeded,
  levelOf,
  neededOf,
  PROBES,
  probesFor,
  type EdaResource,
  type EdaView,
  type ProbeKey,
  type ProbeResult,
  type RelationshipListsAnswer,
  type ResultView,
  type RunAnswer,
  type RunView,
} from '@datahub/contracts/eda';
import { TOKENS_CSS } from '@datahub/ui/foundations/testing.js';
import { addTexts, setLanguage } from '@datahub/ui/foundations/texts.svelte.js';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Note } from '@datahub/contracts/notes';
import type { EdaClient } from '../lib/eda.js';
import type { CellNotes } from '../lib/edaV2.js';
import type { EdaCell, EdaSheetHow } from '../lib/routes.js';
import { TEXTS } from '../texts/index.js';
import EdaV2Tab from './EdaV2Tab.svelte';

// The charts of edaV2 draw with ECharts, stood in for here as jsdom lays out nothing (EdaV2Results.svelte.test.ts): the
// options they are given are kept, for a test to read.
const { drawnOptions } = vi.hoisted(() => ({ drawnOptions: [] as Record<string, unknown>[] }));
vi.mock('@datahub/ui/primitives/echarts.js', () => {
  const chart = {
    setOption(option: Record<string, unknown>) {
      drawnOptions.push(option);
    },
    setTheme() {},
    on() {},
    getZr: () => ({ on() {} }),
    dispatchAction() {},
    getOption: () => ({ dataZoom: [{}] }),
    resize() {},
    dispose() {},
  };
  return { init: () => chart, localeOf: () => 'EN' };
});

beforeAll(() => {
  addTexts(TEXTS);
  setLanguage('en');
  document.head.appendChild(document.createElement('style')).textContent = TOKENS_CSS;
});
afterEach(cleanup);

/** Weekly lead volume: an aggregate, one row per week and lead source. */
const WEEKLY: EdaResource = {
  id: 'r2',
  displayName: 'Weekly lead volume',
  modelType: 'aggregate',
  level: 3,
  fields: [
    { name: 'week_start', dataType: 'DATE', keyField: true, role: 'period', grain: true, mapped: false },
    { name: 'lead_source', dataType: 'STRING', keyField: true, role: 'groupedBy', grain: true, mapped: true },
    { name: 'lead_count', dataType: 'INT64', keyField: true, role: 'addsUp', grain: false, mapped: false },
    { name: 'lead_channel', dataType: 'STRING', keyField: true, role: null, grain: false, mapped: false },
  ],
};

const AN = { id: '2', name: 'An Claes' };

/** A run of an EDA-Probe, on its fields, with a result per subject and Data Hub's reading of each. */
function ran(fields: string[], results: [string, ProbeResult, ResultView['reading']][]): RunView {
  return { id: `run-${fields.join('-')}`, ranAt: '2026-11-21T10:42:00Z', ranBy: AN, bytes: 300_000, fields, params: {}, results: results.map(([subject, data, reading]) => ({ subject, data, reading, seen: null })) };
}

/** The EDA of a Resource as eda answers it, from the contracts' own rules. */
function viewOf(runs: Partial<Record<ProbeKey, RunView>> = {}, resource: EdaResource = WEEKLY): EdaView {
  const covers = Object.entries(runs).map(([probe, run]) => ({ probe: probe as ProbeKey, fields: run.fields }));
  const needed = neededOf(resource, covers);
  return {
    resource: { ...resource, collection: { id: 'c1', name: 'Credit leads' } },
    status: 'inProgress',
    startedBy: AN,
    startedAt: '2026-11-21T09:00:00Z',
    exploredAt: null,
    needed,
    probes: probesFor(resource.modelType).map((key) => {
      const run = runs[key] ?? null;
      return {
        key,
        level: levelOf(key, resource.modelType) ?? 'could',
        runs: PROBES[key].runs,
        needed: isNeeded(key, resource),
        added: run !== null,
        complete: isNeeded(key, resource) && isComplete(key, resource, covers),
        applies: appliesTo(key, resource),
        fields: run?.fields ?? [],
        params: run?.params ?? {},
        lastRun: run,
      };
    }),
    coverage: coverage(resource, covers),
    next: bestNext(resource, covers),
  };
}

const GRAIN = ran(['week_start', 'lead_source'], [['', { rows: 16224, values: 16224, onMoreThanOne: 0, rowsCovered: 0, emptyGrain: 0, buckets: [16224, 0, 0, 0], examples: [] }, 'expected']]);
const NULLS = ran(['week_start', 'lead_source'], [
  ['week_start', { rows: 16224, empty: 0, role: 'period' }, 'expected'],
  ['lead_source', { rows: 16224, empty: 130, role: 'groupedBy' }, 'look'],
]);

function show(
  view: EdaView | null,
  cell?: EdaCell,
  answers: RunAnswer[] = [],
  onquery?: (probe: ProbeKey, ask: object, how?: EdaSheetHow) => Promise<void>,
  notes?: CellNotes,
  lists: RelationshipListsAnswer = { fields: [] },
) {
  let now = view;
  const client = {
    get: vi.fn(async () => structuredClone(now)),
    run: vi.fn(async () => structuredClone(answers.shift() ?? { state: 'refused', bytes: null, reason: 'nothing more' })),
    lists: vi.fn(async () => structuredClone(lists)),
    values: vi.fn(),
    see: vi.fn(async (_id: string, probe: ProbeKey, subject: string, seen: boolean) => {
      if (!now) throw new Error('no EDA');
      now = {
        ...now,
        probes: now.probes.map((one) =>
          one.key === probe && one.lastRun ? { ...one, lastRun: { ...one.lastRun, results: one.lastRun.results.map((result) => (result.subject === subject ? { ...result, seen: seen ? { by: AN, at: '2026-11-21T11:00:00Z' } : null } : result)) } } : one,
        ),
      };
      return structuredClone(now);
    }),
    removeField: vi.fn(),
  };
  const onview = vi.fn();
  const onstart = vi.fn(async () => true);
  render(EdaV2Tab, { id: 'r2', view, ...(cell ? { cell } : {}), ...(onquery ? { onquery } : {}), ...(notes ? { notes } : {}), client: client as unknown as EdaClient, onview, onstart });
  return { client, onview, onstart };
}

const NOTE: Pick<Note, 'resourceId' | 'body' | 'about' | 'signal' | 'addedBy' | 'addedAt' | 'changedBy' | 'changedAt' | 'removed' | 'status' | 'inForce'> = {
  resourceId: 'r2',
  body: '',
  about: [],
  signal: null,
  addedBy: 'An Claes',
  addedAt: '2026-11-20T10:00:00Z',
  changedBy: null,
  changedAt: null,
  removed: null,
  status: 'open',
  inForce: true,
};
/** The Notes of Weekly lead volume: one of Nulls on lead_source, one of Date range on week_start, one written by hand. */
const NOTES: Note[] = [
  {
    ...NOTE,
    code: 'GAP-1',
    number: 1,
    type: 'gap',
    title: 'lead_source empty for the partner feed.',
    conditions: [{ field: 'lead_source', operator: 'isNull', values: [] }],
    about: ['lead_source'],
    origin: { kind: 'eda', probe: 'nullsPerKeyField', field: 'lead_source', run: null },
  },
  {
    ...NOTE,
    code: 'OBS-2',
    number: 2,
    type: 'observation',
    status: null,
    title: 'Loaded weekly since October 2020.',
    conditions: [{ field: 'week_start', operator: 'ge', values: ['2020-10-26'] }],
    origin: { kind: 'eda', probe: 'dateRange', field: 'week_start', run: null },
  },
  { ...NOTE, code: 'ISS-3', number: 3, type: 'issue', title: 'lead_count counted twice in week 12.', conditions: [], about: ['lead_count'], origin: { kind: 'web' } },
];
/** The Notes of the page of a Resource as the cell takes them, read or not yet, written or only read. */
const notesOf = (list: readonly Note[] | undefined, canWrite = true): CellNotes => ({
  list,
  fields: WEEKLY.fields.map((field) => ({ name: field.name, type: field.dataType ?? 'STRING', ...(field.dataType === 'DATE' ? { dateField: true } : {}) })),
  canWrite,
  open: vi.fn(),
  write: vi.fn(),
});

describe('the tab EDA of a Resource (edaV2)', () => {
  it('starts an EDA where there is none yet', async () => {
    const { onstart } = show(null);
    await fireEvent.click(screen.getByRole('button', { name: 'Start the EDA' }));
    expect(onstart).toHaveBeenCalledOnce();
  });

  it('shows a cell per EDA-Probe and field, each a link to its page, and filters the rows on a state', async () => {
    show(viewOf({ grainHolds: GRAIN, nullsPerKeyField: NULLS }));
    const grid = screen.getByRole('table', { name: 'The EDA, a field per row and an EDA-Probe per column' });
    expect(within(grid).getByRole('link', { name: 'Nulls per Key Field on lead_source: Ran, waits for your reading' }).getAttribute('href')).toBe('/resources/r2/eda/nullsPerKeyField/lead_source');
    // The Grain holds: one result on the fields of the grain, read as nothing found here.
    expect(within(grid).getByRole('link', { name: /^The Grain holds on week_start: .*, one result with lead_source$/i }).getAttribute('href')).toBe('/resources/r2/eda/grainHolds/week_start');
    expect(within(grid).getAllByRole('row')).toHaveLength(2 + WEEKLY.fields.length);
    await fireEvent.click(screen.getByRole('button', { name: /^To read/ }));
    // The Grain holds waits for a reading on both fields of the grain, Nulls per Key Field on lead_source.
    expect(within(grid).getAllByRole('row').flatMap((row) => (row.dataset.field ? [row.dataset.field] : []))).toEqual(['week_start', 'lead_source']);
    await fireEvent.click(screen.getByRole('button', { name: 'Show all' }));
    expect(within(grid).getAllByRole('row').filter((row) => row.dataset.field)).toHaveLength(WEEKLY.fields.length);
  });

  it('marks a result Seen from the page of a cell (FR-ED-32)', async () => {
    const { client, onview } = show(viewOf({ grainHolds: GRAIN, nullsPerKeyField: NULLS }), { probe: 'nullsPerKeyField', field: 'lead_source' });
    expect(screen.getByRole('heading', { level: 2 }).textContent).toContain('Nulls per Key Field');
    expect(screen.getByRole('link', { name: 'Back to the overview of the fields' }).getAttribute('href')).toBe('/resources/r2/eda?field=lead_source');
    // Seen sits in the head of the result: kept at once, with who and when, and an Undo.
    await fireEvent.click(screen.getByRole('button', { name: 'Mark as seen' }));
    expect(client.see).toHaveBeenCalledWith('r2', 'nullsPerKeyField', 'lead_source', true);
    await waitFor(() => expect(onview).toHaveBeenCalledOnce());
    cleanup();
    const seen = { ...NULLS, results: NULLS.results.map((result) => (result.subject === 'lead_source' ? { ...result, seen: { by: AN, at: '2026-11-21T11:00:00Z' } } : result)) };
    const again = show(viewOf({ grainHolds: GRAIN, nullsPerKeyField: seen }), { probe: 'nullsPerKeyField', field: 'lead_source' });
    expect(screen.getByText(/^Seen by An Claes · 21 Nov/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Mark as seen' })).toBeNull();
    await fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(again.client.see).toHaveBeenCalledWith('r2', 'nullsPerKeyField', 'lead_source', false);
  });

  it('runs an EDA-Probe on this field alone, set on the fields it is set on already, whose results stay (DEC-ED-77)', async () => {
    const view = viewOf({ grainHolds: GRAIN, nullsPerKeyField: NULLS });
    const { client, onview } = show(view, { probe: 'nullsPerKeyField', field: 'lead_count' }, [{ state: 'ran', eda: view }]);
    expect(screen.getByText('It reads this field over the whole history of the table', { exact: false })).toBeTruthy();
    await fireEvent.click(screen.getByRole('button', { name: 'Apply and run' }));
    expect(client.run).toHaveBeenCalledWith('r2', 'nullsPerKeyField', expect.objectContaining({ fields: ['week_start', 'lead_source', 'lead_count'], runOn: ['lead_count'] }));
    await waitFor(() => expect(onview).toHaveBeenCalledOnce());
  });

  it('shows of a field its own last run, and asks to run again a result its settings changed since (DEC-ED-77)', async () => {
    const own = { at: '2026-11-20T08:15:00Z', by: { id: '3', name: 'Dirk Vos' }, bytes: 120_000 };
    const outdated = { ...NULLS, results: NULLS.results.map((result) => (result.subject === 'lead_source' ? { ...result, ran: own, outdated: true } : result)) };
    show(viewOf({ grainHolds: GRAIN, nullsPerKeyField: outdated }), { probe: 'nullsPerKeyField', field: 'lead_source' });
    expect(screen.getByRole('heading', { level: 2 }).textContent).toContain('Changed since its run');
    expect(screen.getByText(/^Ran .* by Dirk Vos/)).toBeTruthy();
    expect(screen.queryByText(/An Claes/)).toBeNull();
    // The head of the result says its settings changed since, with Run again, as does the form of the folded block.
    const stale = screen.getByText('Its settings changed since this run');
    expect(within(stale).getByRole('button', { name: 'Run again' }).className).toContain('primary');
    expect(screen.getAllByRole('button', { name: 'Run again' })).toHaveLength(2);
  });

  it('reads in the head of a result the rows its run read, and names that run on a Note written from it (DEC-UX-426)', async () => {
    const own = { id: 'run-earlier', at: '2026-11-20T08:15:00Z', by: { id: '3', name: 'Dirk Vos' }, bytes: 120_000, rows: 41_866 };
    const earlier = { ...NULLS, results: NULLS.results.map((result) => (result.subject === 'lead_source' ? { ...result, ran: own } : result)) };
    const notes = notesOf(NOTES);
    show(viewOf({ grainHolds: GRAIN, nullsPerKeyField: earlier }), { probe: 'nullsPerKeyField', field: 'lead_source' }, [], undefined, notes);
    expect(screen.getByText(/^Ran .* by Dirk Vos · read .* · 41,866 rows$/)).toBeTruthy();
    // A result kept from an earlier run of the field names that run, not the last one.
    await fireEvent.click(await screen.findByRole('button', { name: 'Add a Note' }));
    expect(notes.write).toHaveBeenLastCalledWith({ about: ['lead_source'], origin: { kind: 'eda', probe: 'nullsPerKeyField', field: 'lead_source', run: { id: 'run-earlier', at: '2026-11-20T08:15:00Z' } } });
  });

  it('leaves the rows out of the head of a result whose run did not count them', () => {
    show(viewOf({ grainHolds: GRAIN, nullsPerKeyField: NULLS }), { probe: 'nullsPerKeyField', field: 'lead_source' });
    expect(screen.getByText(/^Ran .* by An Claes · read [^·]+$/)).toBeTruthy();
  });

  it('applies an EDA-Probe to a field for the first time, and asks for approval above what runs freely', async () => {
    const { client } = show(viewOf({ grainHolds: GRAIN }), { probe: 'distributionOfCategories', field: 'lead_channel' }, [{ state: 'approve', bytes: 840_000_000 }]);
    await fireEvent.click(screen.getByRole('button', { name: 'Apply and run' }));
    expect(client.run).toHaveBeenCalledWith('r2', 'distributionOfCategories', expect.objectContaining({ fields: ['lead_channel'] }));
    expect((await screen.findAllByText(/840/)).length).toBeGreaterThan(0);
  });

  it('opens its query from Investigate in Query, in the head of its result, in the query sheet (DEC-UX-424, DEC-ED-80)', async () => {
    const onquery = vi.fn(async () => {});
    show(viewOf({ grainHolds: GRAIN, nullsPerKeyField: NULLS }), { probe: 'nullsPerKeyField', field: 'lead_source' }, [], onquery);
    const investigate = screen.getByRole('button', { name: 'Investigate in Query' });
    expect(investigate.getAttribute('title')).toBe('Its query, with these settings, on lead_source: made in the Project of the EDA, it runs as its sheet opens');
    await fireEvent.click(investigate);
    expect(onquery).toHaveBeenCalledWith('nullsPerKeyField', { field: 'lead_source' });
    // One way to its query.
    expect(screen.getAllByRole('button', { name: /Query/ })).toHaveLength(1);
    cleanup();
    show(viewOf({ grainHolds: GRAIN, nullsPerKeyField: NULLS }), { probe: 'grainHolds', field: 'week_start' }, [], onquery);
    await fireEvent.click(screen.getByRole('button', { name: 'Investigate in Query' }));
    expect(onquery).toHaveBeenLastCalledWith('grainHolds', { field: null });
  });

  it('opens the query on a part of its result from Zoom into this, in the query sheet, never Open in Query (DEC-UX-424)', async () => {
    const onquery = vi.fn(async () => {});
    const impossible = ran(
      ['lead_channel'],
      [
        [
          'lead_channel',
          {
            kind: 'text',
            rows: 16224,
            filled: 14277,
            broken: 4,
            rules: [{ rule: { by: 'owner', kind: 'onlyValues', values: ['web', 'app', 'partner'] }, broken: 4 }],
            breaking: [{ value: 'tv', rows: 4 }],
            dates: null,
            numbers: null,
            texts: { values: 4, top: [{ value: 'web', rows: 9000 }, { value: 'app', rows: 4000 }, { value: 'partner', rows: 1273 }, { value: 'tv', rows: 4 }] },
            where: null,
            role: null,
          },
          'look',
        ],
      ],
    );
    show(viewOf({ grainHolds: GRAIN, impossibleValues: impossible }), { probe: 'impossibleValues', field: 'lead_channel' }, [], onquery);
    await fireEvent.click(screen.getByRole('button', { name: 'tv · 4 rows' }));
    const pop = within(screen.getByRole('dialog', { name: 'tv · 4 rows' }));
    expect(pop.getByText('Zoom into the rows of lead_channel with this value: what they have in common, and since when.')).toBeTruthy();
    const zoom = pop.getByRole('button', { name: 'Zoom into this' });
    expect(zoom.querySelector('svg')).toBeTruthy();
    // Open in Query is only in the head of the query sheet, where it goes to the Query page.
    expect(screen.queryByRole('button', { name: /Open in Query/ })).toBeNull();
    await fireEvent.click(zoom);
    expect(onquery).toHaveBeenCalledWith('impossibleValues', { field: 'lead_channel', finding: { label: 'lead_channel is tv', selection: { where: [{ kind: 'equals', field: 'lead_channel', value: 'tv' }] } } });
  });

  it('draws Date range as edaV2 does, its setting kept with the next run, and opens the part the address names (DEC-ED-86, DEC-ED-90)', async () => {
    const result: DateRangeV2 = {
      unit: 'week',
      first: '2020-10-26',
      last: '2026-11-02',
      periods: 315,
      current: '2026-11-30',
      behind: 4,
      reliableSince: null,
      beforeReliable: null,
      today: '2026-12-05',
      step: 'week',
      timed: false,
      firstAt: '2020-10-26T00:00',
      lastAt: '2026-11-02T00:00',
      rows: 9840,
      timedRows: 0,
      values: 315,
      weekdays: 1,
      weekday: 1,
      onStep: 315,
      off: { values: 0, rows: 0, top: [] },
      after: 0,
      beforeRows: null,
      recentFrom: '2026-10-01',
      recent: [{ day: '2026-11-02', rows: 32 }],
      limit: 'twoWeeks',
    };
    const dates = ran(['week_start'], [['week_start', result, 'look']]);
    const onquery = vi.fn(async () => {});
    const view = viewOf({ grainHolds: GRAIN, dateRange: dates });
    const { client } = show(view, { probe: 'dateRange', field: 'week_start', part: { kind: 'period', from: '2020-10-26', to: '2026-12-05' } }, [{ state: 'ran', eda: view }], onquery);
    expect(screen.getByText(/runs from w44 2020 to w45 2026/)).toBeTruthy();
    // Its one setting, in short on the folded block.
    expect(document.querySelector('.block summary .meta')?.textContent).toBe('Behind when older than: two weeks');
    await waitFor(() =>
      expect(onquery).toHaveBeenCalledWith(
        'dateRange',
        { field: 'week_start', finding: { label: expect.stringMatching(/^the period 26 Oct 2020.+5 Dec 2026$/), selection: { where: [{ kind: 'range', field: 'week_start', from: '2020-10-26', before: '2026-12-06' }] } } },
        { part: { kind: 'period', from: '2020-10-26', to: '2026-12-05' }, run: false },
      ),
    );
    await fireEvent.change(within(screen.getByRole('region', { name: 'The last 8 weeks' })).getByRole('combobox'), { target: { value: 'twoMonths' } });
    expect(screen.getByText('Up to date · expected')).toBeTruthy();
    expect(document.querySelector('.block summary .meta')?.textContent).toBe('Behind when older than: two months');
    const again = within(screen.getByText('Its settings changed since this run')).getByRole('button', { name: 'Run again' });
    expect(again.className).toContain('primary');
    await fireEvent.click(again);
    expect(client.run).toHaveBeenCalledWith('r2', 'dateRange', expect.objectContaining({ runOn: ['week_start'], params: { behind: { week_start: 'twoMonths' } } }));
  });

  it('lists under its result the Notes on this field from this EDA-Probe, opens one, and adds one that says where it came from (DEC-UX-423)', async () => {
    const empty = ran(['week_start', 'lead_source'], [['lead_source', { rows: 16224, empty: 130, role: 'groupedBy', by: ['week_start'], boxes: [], few: null, issue: true }, 'look']]);
    const notes = notesOf(NOTES);
    show(viewOf({ grainHolds: GRAIN, nullsPerKeyField: empty }), { probe: 'nullsPerKeyField', field: 'lead_source' }, [], undefined, notes);
    // The table starts filtered on this field and this EDA-Probe: two filters set, one Note listed.
    const table = (await screen.findByRole('button', { name: /^Filter the Notes/ })).closest('.ntab') as HTMLElement;
    expect(screen.getByRole('button', { name: /^Filter the Notes/ }).getAttribute('aria-label')).toBe('Filter the Notes: 2 set');
    expect(within(table).getAllByRole('row').slice(1).map((row) => within(row).getAllByRole('button')[0]?.textContent)).toEqual(['GAP-1']);
    await fireEvent.click(within(table).getAllByRole('row')[1]!.querySelector('button')!);
    expect(notes.open).toHaveBeenCalledWith('GAP-1');
    // Add a Note: about this field, from this EDA-Probe on this field, with the run of its result.
    await fireEvent.click(screen.getByRole('button', { name: 'Add a Note' }));
    expect(notes.write).toHaveBeenLastCalledWith({ about: ['lead_source'], origin: { kind: 'eda', probe: 'nullsPerKeyField', field: 'lead_source', run: { id: 'run-week_start-lead_source', at: '2026-11-21T10:42:00Z' } } });
    // Write this Issue: an Issue on the empty rows of the field, the sentence proposed as its title (DEC-ED-104).
    await fireEvent.click(screen.getByRole('button', { name: 'Write this Issue' }));
    expect(notes.write).toHaveBeenLastCalledWith({
      type: 'issue',
      title: expect.stringMatching(/^Empty in 130 rows, while it holds the role .+ of its model type and may never be empty\.$/),
      conditions: [{ field: 'lead_source', operator: 'isNull', values: [] }],
      about: ['lead_source'],
      origin: { kind: 'eda', probe: 'nullsPerKeyField', field: 'lead_source', run: { id: 'run-week_start-lead_source', at: '2026-11-21T10:42:00Z' } },
    });
  });

  it('lists the Notes of The Grain holds on any field, and shows Loading while the Notes are read', async () => {
    show(viewOf({ grainHolds: GRAIN }), { probe: 'grainHolds', field: 'week_start' }, [], undefined, notesOf(undefined));
    expect(screen.getByRole('progressbar', { name: 'Loading…' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Filter the Notes/ })).toBeNull();
    cleanup();
    const grain: Note = { ...NOTES[2]!, code: 'OBS-4', number: 4, type: 'observation', status: null, title: 'One row per week and source.', origin: { kind: 'eda', probe: 'grainHolds', field: null, run: null } };
    show(viewOf({ grainHolds: GRAIN }), { probe: 'grainHolds', field: 'week_start' }, [], undefined, notesOf([...NOTES, grain]));
    // On a group of fields, the filter is the EDA-Probe alone.
    expect(screen.getByRole('button', { name: /^Filter the Notes/ }).getAttribute('aria-label')).toBe('Filter the Notes: 1 set');
    expect(within(document.querySelector('.ntab') as HTMLElement).getAllByRole('row').slice(1).map((row) => row.querySelector('button')?.textContent)).toEqual(['OBS-4']);
  });

  it('writes a Note on a selection, its Scope the selection, for whoever may write Notes alone', async () => {
    const result: DateRangeV2 = { unit: 'week', first: '2020-10-26', last: '2026-11-02', periods: 315, current: '2026-11-30', behind: 4, reliableSince: null, beforeReliable: null, today: '2026-12-05', step: 'week', timed: false, firstAt: '2020-10-26T00:00', lastAt: '2026-11-02T00:00', rows: 9840, timedRows: 0, values: 315, weekdays: 1, weekday: 1, onStep: 315, off: { values: 0, rows: 0, top: [] }, after: 0, beforeRows: null, recentFrom: '2026-10-01', recent: [{ day: '2026-11-02', rows: 32 }], limit: 'twoWeeks' };
    const view = viewOf({ grainHolds: GRAIN, dateRange: ran(['week_start'], [['week_start', result, 'look']]) });
    const cell: EdaCell = { probe: 'dateRange', field: 'week_start', part: { kind: 'sel', from: '2026-10-19', to: '2026-10-26' } };
    const notes = notesOf(NOTES);
    show(view, cell, [], vi.fn(async () => {}), notes);
    await fireEvent.click(await screen.findByRole('button', { name: 'Write a Note' }));
    expect(notes.write).toHaveBeenCalledWith({ conditions: [{ field: 'week_start', operator: 'between', values: ['2026-10-19', '2026-10-26'] }], about: [], origin: { kind: 'eda', probe: 'dateRange', field: 'week_start', run: { id: 'run-week_start', at: '2026-11-21T10:42:00Z' } } });
    cleanup();
    // Who only reads Notes sees them, and no way to write one.
    show(view, cell, [], vi.fn(async () => {}), notesOf(NOTES, false));
    await screen.findByRole('button', { name: /^Filter the Notes/ });
    expect(within(document.querySelector('.ntab') as HTMLElement).getAllByRole('row').some((row) => row.querySelector('button')?.textContent === 'OBS-2')).toBe(true);
    expect(screen.queryByRole('button', { name: 'Write a Note' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Add a Note' })).toBeNull();
  });

  it('writes a Note on a tile of Nulls on the value of the tile alone, about the field, and marks the tile with the Notes the table lists (DEC-ED-116)', async () => {
    drawnOptions.length = 0;
    const share = { emptyShare: 100 / 130, filledShare: 2000 / 16094, shade: 1 };
    const result = {
      rows: 16224,
      empty: 130,
      role: 'groupedBy' as const,
      by: ['lead_channel'],
      boxes: [{ field: 'lead_channel', cut: 'values' as const, differ: 0.64, lean: 0, tiles: [{ kind: 'value' as const, value: 'tv', empty: 100, filled: 2000, ...share }, { kind: 'empty' as const, empty: 30, filled: 14094, emptyShare: 30 / 130, filledShare: 14094 / 16094, shade: 0 }] }],
      few: null,
      issue: false,
    };
    const view = viewOf({ grainHolds: GRAIN, nullsPerKeyField: ran(['week_start', 'lead_source'], [['lead_source', result, 'look']]) });
    const tv = { ...NOTE, code: 'GAP-5', number: 5, type: 'gap' as const, title: 'The channel tv leaves the source empty.', conditions: [{ field: 'lead_channel', operator: 'eq' as const, values: ['tv'] }], about: ['lead_source'], origin: { kind: 'eda' as const, probe: 'nullsPerKeyField' as const, field: 'lead_source', run: null } };
    const notes = notesOf([...NOTES, tv]);
    show(view, { probe: 'nullsPerKeyField', field: 'lead_source', part: { kind: 'tile', key: 'lead_channel', tile: 'value:tv' } }, [], undefined, notes);
    // The selection bar keeps the field being empty, as it shows the empty rows themselves.
    expect((await screen.findByText('Selected:')).closest('.selon')?.textContent?.replace(/\s+/g, ' ')).toContain('the rows where lead_source is null and lead_channel is tv');
    await fireEvent.click(screen.getByRole('button', { name: 'Write a Note' }));
    expect(notes.write).toHaveBeenCalledWith({
      conditions: [{ field: 'lead_channel', operator: 'eq', values: ['tv'] }],
      about: ['lead_source'],
      origin: { kind: 'eda', probe: 'nullsPerKeyField', field: 'lead_source', run: { id: 'run-week_start-lead_source', at: '2026-11-21T10:42:00Z' } },
    });
    // The treemap is given the Notes the table lists: GAP-5 on tv, its sign drawn on that tile once the table lists it.
    type Tile = { name: string; label: { show: boolean; formatter: () => string } };
    const tiles = () => (drawnOptions.findLast((option) => (option.series as { type?: string }[] | undefined)?.[0]?.type === 'treemap')?.series as { data: { children: Tile[] }[] }[] | undefined)?.[0]?.data[0]?.children;
    await waitFor(() => expect(tiles()?.[0]?.label.formatter()).toMatch(/^\{gap\|GAP-5\} {2}\{n\|tv\}/));
    expect(tiles()?.[1]?.label.show).toBe(true);
    expect(tiles()?.[1]?.label.formatter()).not.toContain('GAP');
  });

  it('says of a result of Volume over time made before edaV2 that a run draws it anew', () => {
    const volume = ran(['week_start'], [['week_start', { unit: 'week', periods: [{ start: '2026-11-02', rows: 32 }], empty: [], current: null, units: [] }, 'expected']]);
    show(viewOf({ grainHolds: GRAIN, volumeOverTime: volume }), { probe: 'volumeOverTime', field: 'week_start' });
    expect(screen.getByRole('status', { name: '' }).textContent).toContain('This result was made before Data Hub drew it this way: run it again to see it.');
  });

  it('offers in Matched against the lists eda gives, only those the User explores, and adds none (DEC-SR-65)', async () => {
    const list = (id: string, displayName: string, level: number) => ({ id, displayName, level, modelType: 'dimension' as const, grain: ['code'], field: 'code', grainAlone: true });
    // eda leaves Lead source names out for a User who sees it but does not explore it: Lead sources alone.
    const lists: RelationshipListsAnswer = {
      fields: [
        {
          field: 'lead_source',
          identity: 'leadSource.code',
          mapping: 'relation',
          relationType: 'references',
          kind: 'manyToOne',
          lists: [list('a1', 'Lead sources', 3)],
          proposed: 'a1',
          chosen: null,
          grouped: [],
        },
      ],
    };
    const { client } = show(viewOf({ grainHolds: GRAIN }), { probe: 'relationshipsHold', field: 'lead_source' }, [], undefined, undefined, lists);
    const matched = await screen.findByRole('combobox', { name: 'What lead_source is matched against' });
    expect(client.lists).toHaveBeenCalledWith('r2');
    expect(within(matched).getAllByRole('option').map((option) => option.textContent)).toEqual(['Lead sources · proposed']);
    cleanup();
    // None explored: no list, as when the User sees none.
    show(viewOf({ grainHolds: GRAIN }), { probe: 'relationshipsHold', field: 'lead_source' }, [], undefined, undefined, { fields: [{ ...lists.fields[0]!, lists: [], proposed: null }] });
    await waitFor(() => expect(document.body.textContent).toContain('No Resource you may see carries leadSource.code as the identity of its rows.'));
    expect(screen.queryByRole('combobox', { name: 'What lead_source is matched against' })).toBeNull();
  });

  it('shows a Hidden Field in the EDA as any field when eda gives it, once Clearance started, and none before (DEC-SR-65)', () => {
    const hidden = { name: 'loaded_at', dataType: 'TIMESTAMP', keyField: false, role: null, grain: false, mapped: false };
    const rows = () => within(screen.getByRole('table', { name: 'The EDA, a field per row and an EDA-Probe per column' })).getAllByRole('row').flatMap((row) => (row.dataset.field ? [row.dataset.field] : []));
    // Before Clearance started, eda gives the fields colleagues see: no row for loaded_at.
    show(viewOf({ grainHolds: GRAIN }));
    expect(rows()).toEqual(WEEKLY.fields.map((field) => field.name));
    cleanup();
    // Once Clearance started, eda gives its Owner Unit and the Data Team every field: loaded_at has its row.
    show(viewOf({ grainHolds: GRAIN }, { ...WEEKLY, fields: [...WEEKLY.fields, hidden] }));
    expect(rows()).toEqual([...WEEKLY.fields.map((field) => field.name), 'loaded_at']);
  });

  it('says of an EDA-Probe Data Hub does not run yet that it is coming', () => {
    show(viewOf(), { probe: 'settling', field: 'week_start' });
    expect(screen.getAllByText('Not run by Data Hub yet').length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: /run/i })).toBeNull();
  });
});
