import { appliesTo, bestNext, coverage, type DateRangeV2, isComplete, isNeeded, levelOf, neededOf, PROBES, probesFor, type EdaResource, type EdaView, type ProbeKey, type ProbeResult, type ResultView, type RunAnswer, type RunView } from '@datahub/contracts/eda';
import { TOKENS_CSS } from '@datahub/ui/foundations/testing.js';
import { addTexts, setLanguage } from '@datahub/ui/foundations/texts.svelte.js';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { EdaClient } from '../lib/eda.js';
import type { EdaCell, EdaSheetHow } from '../lib/routes.js';
import { TEXTS } from '../texts/index.js';
import EdaV2Tab from './EdaV2Tab.svelte';

// The charts of edaV2 draw with ECharts, stood in for here as jsdom lays out nothing (EdaV2Results.svelte.test.ts).
vi.mock('@datahub/ui/primitives/echarts.js', () => {
  const chart = { setOption() {}, setTheme() {}, on() {}, getZr: () => ({ on() {} }), dispatchAction() {}, getOption: () => ({ dataZoom: [{}] }), resize() {}, dispose() {} };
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
  return { id: `run-${fields.join('-')}`, ranAt: '2026-11-21T10:42:00Z', ranBy: AN, bytes: 300_000, fields, params: {}, results: results.map(([subject, data, reading]) => ({ subject, data, reading, yours: null })) };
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

function show(view: EdaView | null, cell?: EdaCell, answers: RunAnswer[] = [], onquery?: (probe: ProbeKey, ask: object, how?: EdaSheetHow) => Promise<void>) {
  let now = view;
  const client = {
    get: vi.fn(async () => structuredClone(now)),
    run: vi.fn(async () => structuredClone(answers.shift() ?? { state: 'refused', bytes: null, reason: 'nothing more' })),
    lists: vi.fn(async () => ({ fields: [] })),
    values: vi.fn(),
    read: vi.fn(async (_id: string, probe: ProbeKey, subject: string, reading: 'expected' | 'known' | 'problem') => {
      if (!now) throw new Error('no EDA');
      now = {
        ...now,
        probes: now.probes.map((one) =>
          one.key === probe && one.lastRun ? { ...one, lastRun: { ...one.lastRun, results: one.lastRun.results.map((result) => (result.subject === subject ? { ...result, yours: { reading, by: AN, at: '2026-11-21T11:00:00Z' } } : result)) } } : one,
        ),
      };
      return structuredClone(now);
    }),
    removeField: vi.fn(),
  };
  const onview = vi.fn();
  const onstart = vi.fn(async () => true);
  render(EdaV2Tab, { id: 'r2', view, ...(cell ? { cell } : {}), ...(onquery ? { onquery } : {}), client: client as unknown as EdaClient, onview, onstart });
  return { client, onview, onstart };
}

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

  it('keeps a reading from the page of a cell', async () => {
    const { client, onview } = show(viewOf({ grainHolds: GRAIN, nullsPerKeyField: NULLS }), { probe: 'nullsPerKeyField', field: 'lead_source' });
    expect(screen.getByRole('heading', { level: 2 }).textContent).toContain('Nulls per Key Field');
    expect(screen.getByRole('link', { name: 'Back to the overview of the fields' }).getAttribute('href')).toBe('/resources/r2/eda?field=lead_source');
    await fireEvent.click(within(screen.getByRole('group', { name: 'Read the result' })).getByRole('button', { name: /^Expected/ }));
    expect(client.read).toHaveBeenCalledWith('r2', 'nullsPerKeyField', 'lead_source', 'expected');
    await waitFor(() => expect(onview).toHaveBeenCalledOnce());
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
    expect(screen.getByText(/Dirk Vos/)).toBeTruthy();
    expect(screen.queryByText(/An Claes/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Run again' }).className).toContain('primary');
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
    // One way to its query: the next steps no longer go to Query.
    expect(within(screen.getByRole('region', { name: 'Next steps' })).queryByRole('button', { name: /Query/ })).toBeNull();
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
    // Its one setting, at the head of its chart; the pane says where it is.
    expect(document.querySelector('.sum li')?.textContent).toBe('Behind when older thantwo weeks');
    await waitFor(() =>
      expect(onquery).toHaveBeenCalledWith(
        'dateRange',
        { field: 'week_start', finding: { label: expect.stringMatching(/^the period 26 Oct 2020.+5 Dec 2026$/), selection: { where: [{ kind: 'range', field: 'week_start', from: '2020-10-26', before: '2026-12-06' }] } } },
        { part: { kind: 'period', from: '2020-10-26', to: '2026-12-05' }, run: false },
      ),
    );
    await fireEvent.change(within(screen.getByRole('region', { name: 'The last 8 weeks' })).getByRole('combobox'), { target: { value: 'twoMonths' } });
    expect(screen.getByText('Up to date · expected')).toBeTruthy();
    expect(document.querySelector('.sum li')?.textContent).toBe('Behind when older thantwo months');
    const again = screen.getByRole('button', { name: 'Run again' });
    expect(again.className).toContain('primary');
    await fireEvent.click(again);
    expect(client.run).toHaveBeenCalledWith('r2', 'dateRange', expect.objectContaining({ runOn: ['week_start'], params: { behind: { week_start: 'twoMonths' } } }));
  });

  it('says of a result of Volume over time made before edaV2 that a run draws it anew', () => {
    const volume = ran(['week_start'], [['week_start', { unit: 'week', periods: [{ start: '2026-11-02', rows: 32 }], empty: [], current: null, units: [] }, 'expected']]);
    show(viewOf({ grainHolds: GRAIN, volumeOverTime: volume }), { probe: 'volumeOverTime', field: 'week_start' });
    expect(screen.getByRole('status', { name: '' }).textContent).toContain('This result was made before Data Hub drew it this way: run it again to see it.');
  });

  it('says of an EDA-Probe Data Hub does not run yet that it is coming', () => {
    show(viewOf(), { probe: 'settling', field: 'week_start' });
    expect(screen.getAllByText('Not run by Data Hub yet').length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: /run/i })).toBeNull();
  });
});
