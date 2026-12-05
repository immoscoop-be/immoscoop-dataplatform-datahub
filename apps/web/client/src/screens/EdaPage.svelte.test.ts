import {
  appliesTo,
  bestNext,
  coverage,
  isComplete,
  isNeeded,
  levelOf,
  neededOf,
  PROBES,
  probesFor,
  type EdaResource,
  type EdaView,
  type ImpossibleResult,
  type ImpossibleRule,
  type OpenInQueryAsk,
  type ProbeKey,
  type ProbeView,
  type ProbeResult,
  type RelationshipListsAnswer,
  type RelationshipsResult,
  type ResultView,
  type RunAnswer,
  type RunView,
  type ValuesAnswer,
} from '@datahub/contracts/eda';
import type { GapScope } from '@datahub/contracts/gaps';
import { writeIn } from '@datahub/ui/components/markdownEditor.testing.js';
import { addTexts, setLanguage } from '@datahub/ui/foundations/texts.svelte.js';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { KnownGap, Pitfall, ResourceDetail } from '../lib/catalogue.js';
import type { EdaClient, EdaRecorder, EdaTable, EdaTalk } from '../lib/eda.js';
import type { MessagesClient } from '../lib/messages.js';
import type { EdaTab } from '../lib/routes.js';
import { TEXTS } from '../texts/index.js';
import EdaPage from './EdaPage.svelte';
import EdaResult from './EdaResult.svelte';

beforeAll(() => {
  addTexts(TEXTS);
  setLanguage('en');
});

/** Weekly lead volume: an aggregate, one row per week and lead source, with four Key Fields (DEC-UX-323). */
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
    { name: 'unique_applicants', dataType: 'INT64', keyField: false, role: 'uniqueCount', grain: false, mapped: false },
    { name: 'loaded_at', dataType: 'TIMESTAMP', keyField: false, role: null, grain: false, mapped: false },
  ],
};

const AN = { id: '2', name: 'An Claes' };

/** A run of an EDA-Probe, on its fields, with a result per subject and Data Hub's reading of each. */
function ran(fields: string[], results: [string, ProbeResult, ResultView['reading']][], more: Partial<RunView> = {}): RunView {
  return {
    id: `run-${fields.join('-')}`,
    ranAt: '2026-11-21T10:42:00Z',
    ranBy: AN,
    bytes: 300_000,
    fields,
    params: {},
    results: results.map(([subject, data, reading]) => ({ subject, data, reading, yours: null })),
    ...more,
  };
}

/** The EDA of a Resource as eda answers it, from the contracts' own rules: what it needs, covers and does next. */
function viewOf(runs: Partial<Record<ProbeKey, RunView>> = {}, resource: EdaResource = WEEKLY): EdaView {
  const covers = Object.entries(runs).map(([probe, run]) => ({ probe: probe as ProbeKey, fields: run.fields }));
  const needed = neededOf(resource, covers);
  return {
    resource: { ...resource, collection: { id: 'c1', name: 'Credit leads' } },
    status: needed.total > 0 && needed.complete === needed.total ? 'explored' : 'inProgress',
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

const GRAIN_HOLDS = ran(['week_start', 'lead_source'], [['', { rows: 16224, values: 16224, onMoreThanOne: 0, rowsCovered: 0, emptyGrain: 0, buckets: [16224, 0, 0, 0], examples: [] }, 'expected']]);
const GRAIN_TWICE = ran(['week_start', 'lead_source'], [
  [
    '',
    {
      rows: 16260,
      values: 16224,
      onMoreThanOne: 34,
      rowsCovered: 70,
      emptyGrain: 0,
      buckets: [16190, 32, 2, 0],
      examples: [
        { values: { week_start: '2026-08-03', lead_source: 'partner' }, rows: 3 },
        { values: { week_start: '2026-08-03', lead_source: 'website' }, rows: 3 },
      ],
    },
    'look',
  ],
]);
const NULLS = ran(['week_start', 'lead_source', 'lead_count', 'lead_channel'], [
  ['week_start', { rows: 16224, empty: 0, role: 'period' }, 'expected'],
  ['lead_source', { rows: 16224, empty: 130, role: 'groupedBy' }, 'look'],
  ['lead_count', { rows: 16224, empty: 0, role: 'addsUp' }, 'expected'],
  ['lead_channel', { rows: 16224, empty: 1947, role: null }, 'judge'],
]);
const UNIT = { average: 2061, sd: 228, p25: 1894, median: 2059, p75: 2236, lowest: { value: 980, start: '2026-06-15' }, highest: { value: 2559, start: '2026-04-06' } };
const VOLUME = ran(['week_start'], [
  [
    'week_start',
    {
      unit: 'week',
      measure: 'lead_count',
      periods: ['2024-03-18', '2024-03-25', '2024-04-01', '2024-04-08', '2024-04-15'].map((start, index) => ({ start, rows: index === 2 ? 0 : 52, sum: index === 2 ? 0 : 2000 + index * 10 })),
      empty: ['2024-04-01'],
      current: '2024-04-15',
      units: [
        { days: 7, ...UNIT },
        { days: 28, ...UNIT, average: 8228, sd: 839 },
      ],
    },
    'look',
  ],
]);
const DISTRIBUTION = ran(['lead_count'], [
  ['lead_count', { rows: 16224, low: 1, p25: 17, median: 25, p75: 38, p95: 120, high: 412, mean: 38, width: 10, tailFrom: 120, start: 0, bins: [1023, 4334, 4474, 2726, 1450, 756, 389, 126, 36, 33, 52, 52], tail: 773 }, 'judge'],
]);

/** The weight of each value of a text, as a share of the 632,700 leads, the sum of lead_count. */
function weighed(shares: [string, number][], more: { values: number; others: [number, number]; empty: number; small: number }): ProbeResult {
  const total = 632_700;
  const of = (share: number) => Math.round(share * total);
  return {
    weighedBy: 'lead_count',
    total,
    values: more.values,
    top: shares.map(([value, share]) => ({ value, weight: of(share), share })),
    others: { values: more.others[0], weight: of(more.others[1]), share: more.others[1] },
    empty: { weight: of(more.empty), share: more.empty },
    small: more.small,
  };
}
const CATEGORIES = ran(['lead_source', 'lead_channel'], [
  [
    'lead_source',
    weighed(
      [
        ['website', 0.41],
        ['app', 0.22],
        ['partner', 0.09],
        ['immoweb', 0.07],
        ['mailing', 0.05],
        ['kbc-app', 0.04],
        ['social', 0.03],
        ['referral', 0.02],
        ['source 9', 0.009],
        ['source 10', 0.006],
      ],
      { values: 54, others: [44, 0.054], empty: 0.001, small: 31 },
    ),
    'judge',
  ],
  [
    'lead_channel',
    weighed(
      [
        ['web', 0.38],
        ['mobile', 0.31],
        ['email', 0.1],
        ['phone', 0.06],
        ['Web', 0.02],
        ['e-mail', 0.01],
        ['fax', 0.0006],
      ],
      { values: 7, others: [0, 0], empty: 0.12, small: 1 },
    ),
    'judge',
  ],
]);
/** Date range on week_start: up to date, from week 1 of 2021 to this week, week 47 of 2026; and 3 weeks behind. */
const RANGE = { unit: 'week', first: '2021-01-04', last: '2026-11-16', periods: 307, current: '2026-11-16', behind: 0, reliableSince: '2025-01-01', beforeReliable: 208 } as const;
const UP_TO_DATE = ran(['week_start'], [['week_start', RANGE, 'expected']]);
const BEHIND = ran(['week_start'], [['week_start', { ...RANGE, last: '2026-10-26', periods: 303, behind: 3 }, 'look']]);
/** Disguised nulls on the four Key Fields: lead_source says "unknown" besides its empty values, lead_channel much more (DEC-ED-35). */
const DISGUISED = ran(['week_start', 'lead_source', 'lead_count', 'lead_channel'], [
  ['week_start', { rows: 16224, saysNothing: 0, nulls: 0, found: [], role: 'period' }, 'expected'],
  ['lead_source', { rows: 16224, saysNothing: 182, nulls: 130, found: [{ value: 'unknown', rows: 52 }], role: 'groupedBy' }, 'look'],
  ['lead_count', { rows: 16224, saysNothing: 0, nulls: 0, found: [], role: 'addsUp' }, 'expected'],
  [
    'lead_channel',
    {
      rows: 16224,
      saysNothing: 2608,
      nulls: 1947,
      found: [
        { value: 'unknown', rows: 412 },
        { value: 'n/a', rows: 211 },
        { value: '', rows: 38 },
      ],
      role: null,
    },
    'judge',
  ],
]);

/**
 * Impossible values on the Key Fields that are not mapped (FR-ED-25), as the prototype draws them: week_start has a week
 * that has not begun yet, on 3 rows of partner; lead_count keeps its rules, among them one of the Owner with a condition;
 * and lead_channel holds tv, not one of its values, on 4 rows of partner in weeks of September 2026.
 */
const IMPOSSIBLE = ran(
  ['week_start', 'lead_count', 'lead_channel'],
  [
    [
      'week_start',
      {
        kind: 'date',
        rows: 16224,
        filled: 16224,
        broken: 3,
        rules: [
          { rule: { by: 'dataHub', kind: 'notInFuture' }, broken: 3 },
          { rule: { by: 'dataHub', kind: 'monday' }, broken: 0 },
        ],
        breaking: [{ value: '2026-12-07', rows: 3 }],
        dates: {
          first: '2021-01-04',
          last: '2026-12-07',
          unit: 'week',
          periods: [
            { start: '2021-01-04', rows: 52 },
            { start: '2021-01-11', rows: 55 },
            { start: '2026-11-23', rows: 61 },
            { start: '2026-11-30', rows: 58 },
            { start: '2026-12-07', rows: 3 },
          ],
          after: 1,
        },
        numbers: null,
        texts: null,
        where: { fields: ['lead_source', 'lead_channel'], date: null, combinations: [{ value: '2026-12-07', keys: ['partner', 'app'], day: null, rows: 3 }], first: null, last: null, shared: [{ field: 'lead_source', value: 'partner' }] },
        role: 'period',
      },
      'look',
    ],
    [
      'lead_count',
      {
        kind: 'number',
        rows: 16224,
        filled: 16224,
        broken: 0,
        rules: [
          { rule: { by: 'dataHub', kind: 'notNegative' }, broken: 0 },
          { rule: { by: 'owner', kind: 'notZero', condition: { kind: 'unless', field: 'lead_source', value: 'partner' } }, broken: 0 },
        ],
        breaking: [],
        dates: null,
        numbers: { lowest: 0, median: 41, highest: 412, start: 0, width: 50, tailFrom: 450, bins: [1200, 5400, 4800, 2600, 1300, 600, 200, 80, 44], tail: 0 },
        texts: null,
        where: null,
        role: 'addsUp',
      },
      'expected',
    ],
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
        texts: {
          values: 4,
          top: [
            { value: 'web', rows: 9000 },
            { value: 'app', rows: 4000 },
            { value: 'partner', rows: 1273 },
            { value: 'tv', rows: 4 },
          ],
        },
        where: {
          fields: ['lead_source'],
          date: 'week_start',
          combinations: [
            { value: 'tv', keys: ['partner'], day: '2026-09-21', rows: 2 },
            { value: 'tv', keys: ['partner'], day: '2026-09-07', rows: 1 },
            { value: 'tv', keys: ['partner'], day: '2026-09-14', rows: 1 },
          ],
          first: '2026-09-07',
          last: '2026-09-21',
          shared: [{ field: 'lead_source', value: 'partner' }],
        },
        role: null,
      },
      'judge',
    ],
  ],
  {
    params: {
      rules: {
        week_start: [
          { by: 'dataHub', kind: 'notInFuture' },
          { by: 'dataHub', kind: 'monday' },
        ],
        lead_count: [
          { by: 'dataHub', kind: 'notNegative' },
          { by: 'owner', kind: 'notZero', condition: { kind: 'unless', field: 'lead_source', value: 'partner' } },
        ],
        lead_channel: [{ by: 'owner', kind: 'onlyValues', values: ['web', 'app', 'partner'] }],
      },
    },
  },
);
/** The values of lead_channel as Data Hub looks them up before a first run (FR-ED-25). */
const CHANNELS: ValuesAnswer = {
  state: 'ran',
  field: 'lead_channel',
  values: [
    { value: 'web', rows: 9000 },
    { value: 'app', rows: 4000 },
    { value: 'partner', rows: 1239 },
    { value: 'tv', rows: 38 },
  ],
  more: 0,
  filled: 14277,
  bytes: 120_000,
};

/** eda as the page meets it: the EDA it holds, and what a run or a reading answers. */
function fakeEda(view: EdaView | null, answers: (RunAnswer | { state: 'needsRule'; fields: string[] })[] = [], values: ValuesAnswer[] = [], lists: RelationshipListsAnswer = { fields: [] }) {
  let now = view;
  const client = {
    get: vi.fn(async () => structuredClone(now)),
    list: vi.fn(),
    start: vi.fn(),
    run: vi.fn(async () => {
      const answer = answers.shift() ?? { state: 'refused', bytes: null, reason: 'nothing more' };
      if (answer.state === 'ran') now = answer.eda;
      return structuredClone(answer);
    }),
    // The lists each field can be matched against, for Relationships hold (DEC-ED-50).
    lists: vi.fn(async (): Promise<RelationshipListsAnswer> => structuredClone(lists)),
    // The values of a text, for only these values of Impossible values (FR-ED-25).
    values: vi.fn(async (): Promise<ValuesAnswer> => structuredClone(values.shift() ?? { state: 'refused', bytes: null, reason: 'nothing more' })),
    read: vi.fn(async (_id: string, probe: ProbeKey, subject: string, reading: 'expected' | 'known' | 'problem') => {
      if (!now) throw new Error('no EDA');
      now = {
        ...now,
        probes: now.probes.map((one) =>
          one.key === probe && one.lastRun
            ? { ...one, lastRun: { ...one.lastRun, results: one.lastRun.results.map((result) => (result.subject === subject ? { ...result, yours: { reading, by: AN, at: '2026-11-21T11:00:00Z' } } : result)) } }
            : one,
        ),
      };
      return structuredClone(now);
    }),
    // Taking a field out of an EDA-Probe: its result goes with it (DEC-ED-40).
    removeField: vi.fn(async (_id: string, probe: ProbeKey, field: string) => {
      if (!now) throw new Error('no EDA');
      now = {
        ...now,
        probes: now.probes.map((one) =>
          one.key === probe
            ? {
                ...one,
                fields: one.fields.filter((name) => name !== field),
                lastRun: one.lastRun ? { ...one.lastRun, fields: one.lastRun.fields.filter((name) => name !== field), results: one.lastRun.results.filter((result) => result.subject !== field) } : null,
              }
            : one,
        ),
      };
      return structuredClone(now);
    }),
  };
  return client;
}

/** The Resource Card and Messages as the detail of an EDA-Probe meets them: what was recorded, kept as catalogue keeps it. */
function fakeRecorder(gaps: KnownGap[] = [], pitfalls: Pitfall[] = []) {
  const card = { knownGaps: gaps, pitfalls, dateField: 'week_start' };
  return {
    card: vi.fn(async () => JSON.parse(JSON.stringify({ id: 'r2', fields: WEEKLY.fields.map((field, position) => ({ name: field.name, position, dataType: field.dataType, description: '', businessDescription: '' })), card })) as ResourceDetail),
    addGap: vi.fn(async (_id: string, text: string, scope: GapScope | null, from?: { eda: KnownGap['eda']; issue: boolean }) => {
      const gap = { id: `gap-${card.knownGaps.length + 1}`, text, scope: scope ? (JSON.parse(JSON.stringify(scope)) as GapScope) : null, addedBy: 'An Claes', addedAt: '2026-12-02T10:00:00Z', eda: from?.eda ?? null, issue: from?.issue ?? false };
      card.knownGaps.push(gap);
      return gap;
    }),
    changeGap: vi.fn(async (_id: string, gapId: string, text: string, scope: GapScope | null) => {
      const gap = card.knownGaps.find((one) => one.id === gapId) as KnownGap;
      Object.assign(gap, { text, scope: scope ? (JSON.parse(JSON.stringify(scope)) as GapScope) : null });
      return gap;
    }),
    removeGap: vi.fn(async () => {}),
    addPitfall: vi.fn(async (_id: string, text: string, from?: { eda: Pitfall['eda']; issue: boolean }) => {
      const pitfall = { id: `pitfall-${card.pitfalls.length + 1}`, text, addedBy: 'An Claes', addedAt: '2026-12-02T10:00:00Z', eda: from?.eda ?? null, issue: from?.issue ?? false };
      card.pitfalls.push(pitfall);
      return pitfall;
    }),
    changePitfall: vi.fn(async (_id: string, pitfallId: string, text: string) => ({ ...(card.pitfalls.find((one) => one.id === pitfallId) as Pitfall), text })),
    removePitfall: vi.fn(async () => {}),
    signal: vi.fn(async () => {}),
  };
}

function show(
  view: EdaView | null,
  options: {
    tab?: EdaTab;
    probe?: ProbeKey | null;
    answers?: (RunAnswer | { state: 'needsRule'; fields: string[] })[];
    values?: ValuesAnswer[];
    lists?: RelationshipListsAnswer;
    talk?: EdaTalk;
    recorder?: ReturnType<typeof fakeRecorder>;
    onquery?: (probe: ProbeKey, ask: OpenInQueryAsk) => Promise<void>;
    table?: (id: string) => Promise<EdaTable>;
    onguide?: () => void;
  } = {},
) {
  const client = fakeEda(view, options.answers, options.values, options.lists);
  const onchanged = vi.fn();
  const go = vi.fn();
  const { rerender } = render(EdaPage, {
    id: 'r2',
    tab: options.tab ?? 'steps',
    probe: options.probe ?? null,
    client: client as unknown as EdaClient,
    onchanged,
    go,
    ...(options.recorder ? { recorder: options.recorder as unknown as EdaRecorder } : {}),
    ...(options.onquery ? { canQuery: true, onquery: options.onquery } : {}),
    ...(options.table ? { table: options.table } : {}),
    ...(options.onguide ? { onguide: options.onguide } : {}),
    ...(options.talk ? { talk: options.talk } : {}),
  });
  return { client, onchanged, go, rerender };
}

const step = (name: string) => within(screen.getByRole('region', { name }));
/** The row of a field, or of the table as a whole, on the detail of an EDA-Probe (DEC-UX-385). */
const row = (name: string) => document.querySelector(`section.row[aria-label="${name}"]`) as HTMLElement;
const rowNames = () => [...document.querySelectorAll('section.row')].map((one) => one.getAttribute('aria-label'));
/** The line of the run (DEC-UX-397). */
const line = () => document.querySelector('.runline') as HTMLElement;


describe('the page of an EDA (FR-ED-04, DEC-UX-321, DEC-UX-322)', () => {
  it('shows its status and Level, and the tabs Overview, Steps and Profile, Profile greyed until it is Explored', async () => {
    show(viewOf({ grainHolds: GRAIN_HOLDS }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Weekly lead volume' })).toBeTruthy();
    expect(screen.getByText('Its EDA, started on 21 Nov by An Claes.', { exact: false })).toBeTruthy();
    expect(screen.getAllByText('In progress').length).toBeGreaterThan(0);
    expect(screen.getByText('3 · Confirmed')).toBeTruthy();
    const tabs = screen.getAllByRole('tab');
    expect(tabs.map((tab) => tab.textContent)).toEqual(['Overview', 'Steps', 'Profile']);
    expect(tabs[1]?.getAttribute('aria-selected')).toBe('true');
    expect(tabs[2]?.classList.contains('muted')).toBe(true);
    expect(tabs[2]?.getAttribute('href')).toBe('/eda/r2/profile');
    expect(screen.getByRole('link', { name: /Open the Resource/ }).getAttribute('href')).toBe('/resources/r2/maturity');
  });

  it('shows the rows of its table beside its Level, from the last run that counted them, and says which counted them and when (DEC-ED-32)', async () => {
    show(viewOf());
    await screen.findByRole('heading', { level: 1, name: 'Weekly lead volume' });
    // Neither The grain holds nor Nulls per Key Field ran: no rows to show.
    expect(screen.queryByTitle(/^Counted by/)).toBeNull();
    cleanup();

    show(viewOf({ grainHolds: GRAIN_HOLDS }));
    const grain = await screen.findByTitle(/^Counted by The Grain holds, 21 Nov/);
    expect(grain.textContent?.trim()).toBe('16,224 rows');
    expect(grain.closest('.facts')).toBeTruthy();
    cleanup();

    // Nulls per Key Field ran after it: its count is the last.
    const later = ran(NULLS.fields, [['week_start', { rows: 16300, empty: 0, role: 'period' }, 'expected']], { ranAt: '2026-11-21T11:30:00Z' });
    show(viewOf({ grainHolds: GRAIN_HOLDS, nullsPerKeyField: later }));
    expect((await screen.findByTitle(/^Counted by Nulls per Key Field, 21 Nov/)).textContent?.trim()).toBe('16,300 rows');
    cleanup();

    setLanguage('nl');
    try {
      show(viewOf({ grainHolds: GRAIN_HOLDS }));
      expect((await screen.findByTitle(/^Geteld door De Grain klopt, 21 nov/)).textContent?.trim()).toBe('16.224 rijen');
    } finally {
      setLanguage('en');
    }
  });

  it('says on Profile what will come there', async () => {
    show(viewOf(), { tab: 'profile' });
    expect(await screen.findByRole('heading', { level: 3, name: 'The Profile comes once the EDA-Setup is complete' })).toBeTruthy();
  });

  it('shows a row per EDA-Step with how many needed EDA-Probes are complete, its cards, and one Add probe while it has EDA-Probes not added', async () => {
    show(viewOf({ grainHolds: GRAIN_HOLDS }));
    await screen.findByRole('heading', { level: 1, name: 'Weekly lead volume' });
    expect(screen.getAllByRole('region').map((region) => region.getAttribute('aria-label')).slice(0, 5)).toEqual(['Basis', 'Gaps', 'Weight', 'Correctness', 'Relations between fields']);
    const basis = step('Basis');
    expect(basis.getByText('1 of 3 needed')).toBeTruthy();
    const card = within(basis.getByRole('article', { name: 'The Grain holds' }));
    expect(card.getByText('As expected')).toBeTruthy();
    expect(card.getByText(/none twice in 16,224 rows/)).toBeTruthy();
    expect(card.getByText('Set on week_start, lead_source')).toBeTruthy();
    // The whole card opens the detail of its EDA-Probe: its title is the link, stretched over the card.
    expect(card.getByRole('link', { name: 'The Grain holds' }).getAttribute('href')).toBe('/eda/r2/probes/grainHolds');
    expect(basis.getByRole('button', { name: /Add probe/ }).textContent).toContain('2 needed still in Basis');
    expect(step('Gaps').getByText('0 of 2 needed')).toBeTruthy();
    // Coming ones count as EDA-Probes left to add, as the list shows them (FR-ED-04, DEC-ED-27).
    expect(step('Correctness').getByRole('button', { name: /Add probe/ })).toBeTruthy();
    expect(step('Relations between fields').getByText('None needed')).toBeTruthy();
    expect(step('Relations between fields').getByRole('button', { name: /Add probe/ }).textContent).toContain('More to add in Relations between fields');
  });

  it('runs Steps over the whole width, a thin line on top with the needed EDA-Probes complete and the way to Overview (DEC-UX-402)', async () => {
    show(viewOf({ grainHolds: GRAIN_HOLDS }));
    await screen.findByRole('heading', { level: 1, name: 'Weekly lead volume' });
    // What its right column held is on Overview (DEC-UX-391).
    expect(screen.queryByRole('complementary')).toBeNull();
    const bar = screen.getByRole('img', { name: '1 of 10 needed EDA-Probes complete' });
    expect(bar.querySelectorAll('span')).toHaveLength(10);
    expect(bar.querySelectorAll('span.on')).toHaveLength(1);
    expect(screen.getByRole('link', { name: 'The whole picture on Overview' }).getAttribute('href')).toBe('/eda/r2/overview');
  });

  it('shows on Overview where the EDA-Setup stands per EDA-Step, the four places, what waits for the User, the best next step, the table as a whole and every field (DEC-UX-391, DEC-UX-401, DEC-UX-403)', async () => {
    const view = structuredClone(viewOf({ grainHolds: GRAIN_HOLDS, nullsPerKeyField: NULLS }));
    // lead_channel was read as A problem: an issue.
    const nulls = view.probes.find((probe) => probe.key === 'nullsPerKeyField') as ProbeView;
    (nulls.lastRun as RunView).results = (nulls.lastRun as RunView).results.map((result) =>
      result.subject === 'lead_channel' ? { ...result, yours: { reading: 'problem', by: AN, at: '2026-11-25T10:00:00Z' } } : result,
    );
    show(view, { tab: 'overview' });
    const setup = within(await screen.findByRole('region', { name: 'EDA-Setup' }));
    expect(setup.getByText('2 of 10')).toBeTruthy();
    // Per EDA-Step a bar of its own, a segment per needed EDA-Probe.
    expect(setup.getByRole('img', { name: 'Basis: 1 of 3 needed' }).querySelectorAll('span.on')).toHaveLength(1);
    expect(setup.getByRole('img', { name: 'Gaps: 1 of 2 needed' })).toBeTruthy();
    expect(setup.getByRole('img', { name: 'Relations between fields: None needed' })).toBeTruthy();
    // Needed EDA-Probes Data Hub does not run yet are coming, and still count (OP-ED-09).
    expect(setup.getByText(/1 needed EDA-Probe is coming/)).toBeTruthy();
    expect(setup.getAllByRole('listitem').map((item) => item.textContent)).toEqual(['The rows1 of 3 needed', 'The Key Fields4 started, 0 complete', 'Two columns togetherNone needed', 'Other Resources0 of 1 needed']);
    expect(setup.getByText(/The last EDA-Probe ran on 21 Nov, by An Claes\./)).toBeTruthy();

    // For you: the results that wait for a reading, and the issues, each a line to its EDA-Probe; the best next step.
    const you = within(screen.getByRole('region', { name: 'For you' }));
    expect(you.getByText('2 results wait for your reading')).toBeTruthy();
    expect(you.getByRole('link', { name: 'Read The Grain holds on The table as a whole' }).getAttribute('href')).toBe('/eda/r2/probes/grainHolds');
    expect(you.getByRole('link', { name: 'Read Nulls per Key Field on lead_source' }).getAttribute('href')).toBe('/eda/r2/probes/nullsPerKeyField');
    expect(you.getByText('1 issue, read as A problem')).toBeTruthy();
    const issue = you.getByRole('link', { name: 'Open Nulls per Key Field on lead_channel' }).closest('li') as HTMLElement;
    expect(issue.textContent).toContain('lead_channel is empty on 12% of rows.');
    expect(issue.textContent).toContain('Read as A problem on 25 Nov by An Claes; it ends once a new run is read as Expected.');
    expect(you.getByText('Disguised nulls')).toBeTruthy();
    expect(you.getByRole('link', { name: /Add this EDA-Probe/ }).getAttribute('href')).toBe('/eda/r2/probes/disguisedNulls');

    // The table as a whole: a line per EDA-Probe on its rows, its result and reading, or how much it is asked for.
    const table = screen.getByRole('region', { name: 'The table as a whole' });
    const lines = [...table.querySelectorAll('li')];
    expect(lines.map((line) => line.querySelector('.name')?.textContent)).toEqual(['The Grain holds', 'Date range', 'Volume over time, with empty periods', 'Settling between EDA-Reruns']);
    expect(lines[0]?.textContent).toContain('One row per week_start, lead_source: none twice in 16,224 rows.');
    expect(within(lines[0] as HTMLElement).getByTitle('The Grain holds: Waits for your reading')).toBeTruthy();
    expect(within(lines[1] as HTMLElement).getByRole('link', { name: 'Add Date range' }).getAttribute('href')).toBe('/eda/r2/probes/dateRange');
    expect(lines[3]?.textContent).toContain('On request · Coming');
    expect(within(lines[3] as HTMLElement).queryByRole('link')).toBeNull();

    // Per field, in the order of the Resource Card: its EDA-Probes per EDA-Step as chips in the colour of their reading,
    // by short name, the full name on a hover (DEC-UX-401); what it holds; a field that is no Key Field not explored.
    const fields = screen.getByRole('region', { name: 'Per field' });
    const rows = [...fields.querySelectorAll('tbody tr')] as HTMLElement[];
    expect(rows.map((row) => row.querySelector('.mono')?.textContent)).toEqual(['week_start', 'lead_source', 'lead_count', 'lead_channel', 'unique_applicants', 'loaded_at']);
    expect(rows[0]?.classList.contains('key')).toBe(true);
    const chipsOf = (row: HTMLElement) => [...row.querySelectorAll('.chip')].map((chip) => `${chip.textContent} ${chip.getAttribute('title')}`);
    expect(chipsOf(rows[1] as HTMLElement)).toEqual([
      'Nulls Nulls per Key Field: Waits for your reading',
      'Disguised Disguised nulls: Needed, not set on it yet',
      'Categories Distribution of categories: Needed, not set on it yet',
      'Relationships Relationships hold: Needed, not set on it yet',
    ]);
    expect(rows[3]?.querySelector('.chip.issue')?.textContent).toBe('Nulls');
    expect(rows[0]?.querySelector('.holds')?.textContent).toBe('week_start is always filled.');
    expect(rows[1]?.querySelector('.holds')?.textContent).toBe('lead_source is empty on 130 rows, though its role, grouped by, needs it on every row.');
    expect(rows[4]?.querySelector('.holds')?.textContent).toBe('Not explored: not a Key Field');
  });

  it('names the columns of a drawing by their kind, never by the fields of the Resource, and keeps the foot of a card on one line (DEC-UX-330)', async () => {
    show(viewOf({ grainHolds: GRAIN_HOLDS, nullsPerKeyField: NULLS }));
    const card = (await screen.findAllByRole('article', { name: 'Nulls per Key Field' }))[0] as HTMLElement;
    expect([...card.querySelectorAll('svg.drawing text.name')].map((name) => name.textContent)).toEqual(['id', 'id', 'count', 'text']);
    expect(card.querySelector('svg.drawing')?.textContent).not.toContain('lead_channel');
    const foot = card.querySelector('footer .set') as HTMLElement;
    expect(foot.getAttribute('title')).toBe(foot.textContent);
    expect(foot.textContent).toContain('lead_channel');
    cleanup();
    setLanguage('nl');
    try {
      show(viewOf({ grainHolds: GRAIN_HOLDS, nullsPerKeyField: NULLS }));
      const kaart = (await screen.findAllByRole('article', { name: 'Lege waarden per Key Field' }))[0] as HTMLElement;
      expect([...kaart.querySelectorAll('svg.drawing text.name')].map((name) => name.textContent)).toEqual(['id', 'id', 'aantal', 'tekst']);
    } finally {
      setLanguage('en');
    }
  });

  it('wraps what a drawing says on lines that fit inside it (DEC-UX-330)', async () => {
    setLanguage('nl');
    try {
      show(viewOf(), { probe: 'distributionOfNumbers' });
      await screen.findByRole('heading', { level: 2 });
      const drawing = document.querySelector('svg.drawing') as SVGSVGElement;
      const lines = [...drawing.querySelectorAll('.pill-text tspan')].map((line) => line.textContent);
      expect(lines).toEqual(['meest klein, één groot: de mediaan en het gemiddelde', 'uit elkaar']);
      expect(drawing.getAttribute('viewBox')).toBe('0 0 252 200');
    } finally {
      setLanguage('en');
    }
  });

  it('shows on a card of Date range and Distribution of categories their result in a sentence and on their drawing (FR-ED-17, FR-ED-18)', async () => {
    show(viewOf({ grainHolds: GRAIN_HOLDS, dateRange: BEHIND, distributionOfCategories: CATEGORIES }));
    await screen.findByRole('heading', { level: 1, name: 'Weekly lead volume' });
    const range = within(step('Basis').getByRole('article', { name: 'Date range' }));
    expect(range.getByText('Look at this')).toBeTruthy();
    expect(range.getByText('The last week is week 44, 26 Oct: 3 weeks behind this one.')).toBeTruthy();
    expect(range.getByText('3 weeks behind')).toBeTruthy();
    expect(range.getByText('w44 2026')).toBeTruthy();
    expect(range.getByRole('link', { name: 'Date range' }).getAttribute('href')).toBe('/eda/r2/probes/dateRange');
    const categories = within(step('Weight').getByRole('article', { name: 'Distribution of categories' }));
    expect(categories.getByText('For you to judge')).toBeTruthy();
    expect(categories.getByRole('paragraph').textContent).toBe('In lead_source, 4 of 54 values bring 79% of lead_count. And 1 more field.');
    expect(categories.getByText('website weighs most, 41%')).toBeTruthy();
    expect(categories.getByText('Set on lead_source, lead_channel')).toBeTruthy();
  });

  it('shows the page for what may not be seen when the Resource has no EDA', async () => {
    show(null);
    expect(await screen.findByRole('heading', { level: 1, name: /Nothing here for you|niets voor jou/ })).toBeTruthy();
  });
});

describe('the start of a new EDA (FR-ED-24, DEC-UX-404, DEC-UX-405)', () => {
  // Led past in a browser session, the start stays away for that EDA: each test starts a new session.
  afterEach(() => sessionStorage.clear());

  /** What BigQuery keeps about Weekly lead volume, its partition as recorded, and what its fields are. */
  const TABLE: EdaTable = {
    storage: { rows: 16224, bytes: 3_800_000, partitions: 275 },
    partition: { field: 'week_start', unit: 'day' },
    descriptions: {
      week_start: 'The Monday of the week the leads came in.',
      lead_source: 'Where the lead came from: the website, the app or a partner.',
      lead_count: 'How many leads came in that week from that source.',
      lead_channel: '',
    },
  };
  const table = () => Promise.resolve(structuredClone(TABLE));
  const next = async () => fireEvent.click(await screen.findByRole('button', { name: /^Next: the table/ }));

  it('opens a new EDA on its start in place of its tabs: what an EDA is and why, a cell per EDA-Step with how many it needs here, and the guide ticked', async () => {
    show(viewOf(), { table, onguide: vi.fn() });
    expect(await screen.findByRole('heading', { level: 2, name: 'What an EDA is, and why' })).toBeTruthy();
    // The head of the page stays: its title, status and Level, and Open the Resource; no tabs, and no Guide me.
    expect(screen.getByRole('heading', { level: 1, name: 'Weekly lead volume' })).toBeTruthy();
    expect(screen.getByText('3 · Confirmed')).toBeTruthy();
    expect(screen.getByRole('link', { name: /Open the Resource/ }).getAttribute('href')).toBe('/resources/r2/maturity');
    expect(screen.queryAllByRole('tab')).toHaveLength(0);
    expect(screen.queryByRole('button', { name: 'Guide me' })).toBeNull();
    expect(screen.getByText('Before you start · 1 of 2')).toBeTruthy();
    const [what, why] = [...document.querySelectorAll('p.lead')] as HTMLElement[];
    expect(what?.textContent).toMatch(/^An EDA, an exploratory data analysis, is a first good look at a table before anyone builds on it\./);
    expect([...(what?.querySelectorAll('b') ?? [])].map((bold) => bold.textContent)).toEqual(['EDA', 'EDA-Probe']);
    expect(why?.textContent).toMatch(/^Why: a table can look fine and still mislead\./);
    expect(why?.textContent).toContain('for everyone who uses Weekly lead volume. Once every needed EDA-Probe is complete, it is 4 · Explored.');
    expect([...(why?.querySelectorAll('b') ?? [])].map((bold) => bold.textContent)).toEqual(['Expected', 'Known', 'A problem', '4 · Explored']);
    // The five EDA-Steps in their order, each with what it asks and how many of its EDA-Probes this table needs.
    const cells = within(screen.getByRole('list', { name: 'The five EDA-Steps' })).getAllByRole('listitem');
    expect(cells.map((cell) => cell.querySelector('b')?.textContent)).toEqual(['Basis', 'Gaps', 'Weight', 'Correctness', 'Relations between fields']);
    expect(cells.map((cell) => cell.querySelector('small')?.textContent)).toEqual(['3 needed here', '2 needed here', '3 needed here', '2 needed here', 'None needed here']);
    expect(cells[0]?.textContent).toContain('The rows: is every row one thing, how many are there, and how do they come in over time?');
    // The guide, ticked by default, with how it stays beside every screen.
    const box = screen.getByRole('checkbox', { name: /Set up the guide/ }) as HTMLInputElement;
    expect(box.checked).toBe(true);
    expect(box.closest('label')?.textContent).toContain('so you can cross over between screens');
    expect(screen.getByText('Nothing runs yet: each EDA-Probe runs when you start it, through Query, as you.')).toBeTruthy();
    cleanup();

    setLanguage('nl');
    try {
      show(viewOf(), { table });
      expect(await screen.findByRole('heading', { level: 2, name: 'Wat een EDA is, en waarom' })).toBeTruthy();
      expect(within(screen.getByRole('list', { name: 'De vijf EDA-Steps' })).getAllByRole('listitem')[4]?.textContent).toContain('Geen nodig hier');
      expect((screen.getByRole('checkbox', { name: /Zet de gids klaar/ }) as HTMLInputElement).checked).toBe(true);
    } finally {
      setLanguage('en');
    }
  });

  it('shows the table in short with Next: its model type, rows and size before any run, fields, Grain and partition, its Key Fields, and the first EDA-Probe to start on', async () => {
    const onguide = vi.fn();
    show(viewOf(), { table, onguide });
    await next();
    // Ticked, Next sets up the guide, as Guide me does.
    expect(onguide).toHaveBeenCalledOnce();
    expect(await screen.findByRole('heading', { level: 2, name: 'Weekly lead volume, in short' })).toBeTruthy();
    expect(screen.getByText('Before you start · 2 of 2')).toBeTruthy();
    const type = document.querySelector('p.lead') as HTMLElement;
    expect(type.textContent).toBe('Its model type is aggregate. One row per group, with its counts or sums already made: add up its sums, never its unique counts. The EDA-Probes it needs follow from it.');
    expect(type.querySelector('b')?.textContent).toBe('aggregate');
    const facts = await vi.waitFor(() => {
      const found = [...document.querySelectorAll('.fact')].map((fact) => fact.textContent?.replace(/\s+/g, ' ').trim());
      expect(found).toHaveLength(4);
      return found;
    });
    expect(facts).toEqual([
      'Rows 16,224 3.8 MB in all, as BigQuery keeps it today.',
      'Fields 6 4 of them Key Fields, which the EDA looks at most.',
      'One row is week_start, lead_source The Grain: every pair once.',
      'Partition week_start, per day 275 partitions: a query that filters on it reads only the partitions it needs.',
    ]);
    // Its Key Fields, each with its type, role and Business Description, else nothing yet; then the other fields.
    const keys = [...document.querySelectorAll('ul.keys li')].map((item) => item.textContent?.replace(/\s+/g, ' ').trim());
    expect(keys).toEqual([
      'week_startperiod · a date The Monday of the week the leads came in.',
      'lead_sourcegrouped by · a text Where the lead came from: the website, the app or a partner.',
      'lead_countcounts and sums · a number How many leads came in that week from that source.',
      'lead_channela text No description yet.',
    ]);
    expect(screen.getByText(/^And 2 more:/).textContent?.replace(/\s+/g, ' ')).toBe('And 2 more: unique_applicants, loaded_at. All its fields');
    expect(screen.getByRole('link', { name: 'All its fields' }).getAttribute('href')).toBe('/resources/r2/columns');
    // The first EDA-Probe: The Grain holds, while it is open, with its drawing, why it comes first and what it reads.
    const first = document.querySelector('.first') as HTMLElement;
    expect(within(first).getByText('Your first EDA-Probe · Basis')).toBeTruthy();
    expect(within(first).getByRole('img', { name: 'The Grain holds' })).toBeTruthy();
    expect(first.querySelector('p')?.textContent?.replace(/\s+/g, ' ').trim()).toBe('Start with what one row is: is there one row per week_start, lead_source? Every other result leans on it. It reads at most 3.8 MB.');
    expect(within(first).getByRole('button', { name: /Start with The Grain holds/ })).toBeTruthy();
    expect(within(first).getByRole('button', { name: 'Or see all EDA-Steps first' })).toBeTruthy();
    // Back to what an EDA is; unticked, Next leaves the guide away.
    await fireEvent.click(screen.getByRole('button', { name: /Back/ }));
    const box = (await screen.findByRole('checkbox', { name: /Set up the guide/ })) as HTMLInputElement;
    expect(box.checked).toBe(true);
    await fireEvent.click(box);
    await next();
    expect(onguide).toHaveBeenCalledOnce();
    expect(await screen.findByRole('heading', { level: 2, name: 'Weekly lead volume, in short' })).toBeTruthy();
  });

  it('leaves out a fact it cannot tell, and says nothing of a partition the table does not have', async () => {
    show(viewOf(), { table: () => Promise.reject(new Error('catalogue is down')) });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await next();
    await vi.waitFor(() => expect(document.querySelectorAll('.fact .meta')).toHaveLength(2));
    expect([...document.querySelectorAll('.fact .meta')].map((label) => label.textContent)).toEqual(['Fields', 'One row is']);
    expect(document.querySelector('.first p')?.textContent).not.toContain('It reads at most');
    expect([...document.querySelectorAll('ul.keys .what')].map((what) => what.textContent)).toEqual(['No description yet.', 'No description yet.', 'No description yet.', 'No description yet.']);
    cleanup();

    show(viewOf(), { table: () => Promise.resolve({ storage: null, partition: null, descriptions: {} }) });
    await next();
    await vi.waitFor(() => expect([...document.querySelectorAll('.fact .meta')].map((label) => label.textContent)).toEqual(['Fields', 'One row is', 'Partition']));
    expect(document.querySelectorAll('.fact')[2]?.textContent?.replace(/\s+/g, ' ')).toContain('Partition None Every query reads the whole table.');
  });

  it('starts on the first EDA-Probe: its detail opens and runs it at once, and once it ran the EDA shows its tabs', async () => {
    const after = viewOf({ grainHolds: GRAIN_HOLDS });
    const { client, go, rerender } = show(viewOf(), { table, answers: [{ state: 'ran', eda: after }] });
    await next();
    await fireEvent.click(await screen.findByRole('button', { name: /Start with The Grain holds/ }));
    expect(go).toHaveBeenCalledWith('/eda/r2/probes/grainHolds');
    expect(client.run).not.toHaveBeenCalled();
    await rerender({ probe: 'grainHolds' });
    await vi.waitFor(() => expect(client.run).toHaveBeenCalledWith('r2', 'grainHolds', { fields: ['week_start', 'lead_source'] }));
    expect(await screen.findByRole('heading', { level: 2, name: 'The Grain holds' })).toBeTruthy();
    expect(await screen.findByRole('article', { name: 'week_start, lead_source' })).toBeTruthy();
    expect(client.run).toHaveBeenCalledOnce();
    // Back on the EDA itself, it has an EDA-Probe added: its tabs, as before.
    await rerender({ probe: null });
    expect(await screen.findByRole('region', { name: 'Basis' })).toBeTruthy();
    expect(screen.queryByRole('heading', { level: 2, name: 'What an EDA is, and why' })).toBeNull();
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual(['Overview', 'Steps', 'Profile']);
    // Opened again later, the detail does not run again by itself.
    await rerender({ probe: 'grainHolds' });
    await screen.findByRole('heading', { level: 2, name: 'The Grain holds' });
    expect(client.run).toHaveBeenCalledOnce();
  });

  it('leads past the start to Steps with "Or see all EDA-Steps first", for this EDA in this browser session', async () => {
    show(viewOf(), { table, onguide: vi.fn() });
    await next();
    await fireEvent.click(await screen.findByRole('button', { name: 'Or see all EDA-Steps first' }));
    expect(await screen.findByRole('region', { name: 'Basis' })).toBeTruthy();
    expect(screen.getAllByRole('tab')[1]?.getAttribute('aria-selected')).toBe('true');
    expect(screen.queryByRole('heading', { level: 2, name: /in short/ })).toBeNull();
    // Past the start, Guide me is offered again.
    expect(screen.getByRole('button', { name: 'Guide me' })).toBeTruthy();
    cleanup();

    show(viewOf(), { table });
    expect(await screen.findByRole('region', { name: 'Basis' })).toBeTruthy();
    expect(screen.queryByRole('heading', { level: 2, name: 'What an EDA is, and why' })).toBeNull();
  });

  it('shows the tabs as before for an EDA with an EDA-Probe added, and on Overview, Profile and the detail of an EDA-Probe', async () => {
    show(viewOf({ grainHolds: GRAIN_HOLDS }), { table });
    expect(await screen.findByRole('region', { name: 'Basis' })).toBeTruthy();
    expect(screen.queryByRole('heading', { level: 2, name: 'What an EDA is, and why' })).toBeNull();
    cleanup();

    show(viewOf(), { tab: 'overview', table });
    expect(await screen.findByRole('region', { name: 'EDA-Setup' })).toBeTruthy();
    expect(screen.queryByRole('heading', { level: 2, name: 'What an EDA is, and why' })).toBeNull();
    cleanup();

    const { client } = show(viewOf(), { probe: 'nullsPerKeyField', table });
    expect(await screen.findByRole('heading', { level: 2, name: 'Nulls per Key Field' })).toBeTruthy();
    // Opened from anywhere but Start, it waits for Run.
    expect(client.run).not.toHaveBeenCalled();
  });
});

describe('the list to add an EDA-Probe (FR-ED-13, DEC-UX-328)', () => {
  async function openList(view: EdaView, at: string) {
    show(view);
    await screen.findByRole('heading', { level: 1, name: 'Weekly lead volume' });
    await fireEvent.click(step(at).getByRole('button', { name: /Add probe/ }));
    return within(await screen.findByRole('dialog', { name: 'Add an EDA-Probe' }));
  }
  const group = (sheet: ReturnType<typeof within>, name: string) => within(sheet.getByRole('region', { name }));
  const rows = (sheet: ReturnType<typeof within>, name: string) => [...sheet.getByRole('region', { name }).querySelectorAll('.row')].map((row) => row.querySelector('b')?.textContent);

  it('opens at the EDA-Step of its tile, every EDA-Step in its order, with the search in focus', async () => {
    const sheet = await openList(viewOf({ grainHolds: GRAIN_HOLDS }), 'Gaps');
    expect(sheet.getAllByRole('region').map((region) => region.getAttribute('aria-label'))).toEqual(['Basis', 'Gaps', 'Weight', 'Correctness', 'Relations between fields']);
    const search = sheet.getByRole('searchbox', { name: /Search the EDA-Probes/ });
    expect(document.activeElement).toBe(search);
    const gaps = group(sheet, 'Gaps');
    expect(gaps.getByText('From its tile')).toBeTruthy();
    expect(gaps.getByText('0 of 2 needed complete')).toBeTruthy();
    expect(group(sheet, 'Basis').queryByText('From its tile')).toBeNull();
    expect(sheet.getByText(/^Weekly lead volume · model type/).textContent).toBe('Weekly lead volume · model type aggregate');
    expect(sheet.getByText(/An EDA-Probe that is not offered for/).textContent).toBe('An EDA-Probe that is not offered for aggregate is not listed.');
  });

  it('shows each EDA-Probe offered with its question for this Resource, how much it is asked for, and its state', async () => {
    const sheet = await openList(viewOf({ grainHolds: GRAIN_HOLDS, nullsPerKeyField: ran(['week_start', 'lead_source', 'lead_count'], NULLS.results.slice(0, 3).map((result) => [result.subject, result.data, result.reading])) }), 'Basis');
    expect(rows(sheet, 'Basis')).toEqual(['The Grain holds', 'Date range', 'Volume over time, with empty periods', 'Settling between EDA-Reruns']);
    // Added, with Data Hub's reading.
    const grain = sheet.getByRole('link', { name: /The Grain holds/ });
    expect(grain.textContent).toContain('Is every row one thing: one row per week_start, lead_source?');
    expect(grain.textContent).toContain('As expected');
    expect(grain.textContent).toContain('Added');
    expect(grain.getAttribute('href')).toBe('/eda/r2/probes/grainHolds');
    // Open, to add it.
    const volume = sheet.getByRole('link', { name: /Volume over time/ });
    expect(volume.textContent).toContain('How much comes in per week, and are there weeks without rows?');
    expect(volume.textContent).toContain('Needed');
    expect(volume.textContent).toContain('Open');
    // Date range runs now: Open, to add it, with its question for this Resource (FR-ED-18).
    const range = sheet.getByRole('link', { name: /Date range/ });
    expect(range.textContent).toContain('From when to when does it run, on week_start?');
    expect(range.textContent).toContain('Open');
    expect(range.getAttribute('href')).toBe('/eda/r2/probes/dateRange');
    // Disguised nulls runs now: Open, to add it, with its question for this Resource (FR-ED-19).
    const disguised = sheet.getByRole('link', { name: /Disguised nulls/ });
    expect(disguised.textContent).toContain('How many rows say nothing, per Key Field: no value, "n/a", "unknown" or 1900-01-01?');
    expect(disguised.textContent).toContain('Needed');
    expect(disguised.textContent).toContain('Open');
    expect(disguised.getAttribute('href')).toBe('/eda/r2/probes/disguisedNulls');
    // Relationships hold runs now: Open, to add it (FR-ED-26).
    const relations = sheet.getByRole('link', { name: /Relationships hold/ });
    expect(relations.textContent).toContain('Needed');
    expect(relations.textContent).toContain('Open');
    expect(relations.getAttribute('href')).toBe('/eda/r2/probes/relationshipsHold');
    // Coming: quieter, still Needed, and it opens nothing.
    const row = sheet.getByText('Spread').closest('.row') as HTMLElement;
    expect(row.tagName).toBe('DIV');
    expect(row.getAttribute('aria-disabled')).toBe('true');
    expect(row.textContent).toContain('Coming');
    expect(row.textContent).toContain('Needed');
    expect(sheet.queryByRole('link', { name: /^Spread/ })).toBeNull();
    expect(sheet.getByText('Settling between EDA-Reruns').closest('.row')?.textContent).toContain('On request');
    // Set on part of what it needs.
    const nulls = sheet.getByRole('link', { name: /Nulls per Key Field/ });
    expect(nulls.textContent).toContain('Added, 3 of 4 Key Fields');
    expect(nulls.getAttribute('href')).toBe('/eda/r2/probes/nullsPerKeyField');
    // Not offered for an aggregate: not listed.
    expect(sheet.queryByText('How often things change')).toBeNull();
    expect(sheet.queryByText('Dates in order')).toBeNull();
  });

  it('filters on the needed ones, those Data Hub runs, or those added, and searches by name and question', async () => {
    const sheet = await openList(viewOf({ grainHolds: GRAIN_HOLDS }), 'Basis');
    await fireEvent.click(sheet.getByRole('radio', { name: 'Data Hub runs it' }));
    expect(sheet.getAllByRole('region').map((region) => region.getAttribute('aria-label'))).toEqual(['Basis', 'Gaps', 'Weight', 'Correctness']);
    expect(rows(sheet, 'Basis')).toEqual(['The Grain holds', 'Date range', 'Volume over time, with empty periods']);
    expect(rows(sheet, 'Gaps')).toEqual(['Nulls per Key Field', 'Disguised nulls']);
    expect(rows(sheet, 'Weight')).toEqual(['Distribution of numbers', 'Distribution of categories']);
    await fireEvent.click(sheet.getByRole('radio', { name: 'Added' }));
    expect(rows(sheet, 'Basis')).toEqual(['The Grain holds']);
    await fireEvent.click(sheet.getByRole('radio', { name: 'Needed' }));
    expect(rows(sheet, 'Weight')).toEqual(['Distribution of numbers', 'Distribution of categories', 'Spread']);
    await fireEvent.click(sheet.getByRole('radio', { name: 'All' }));
    await fireEvent.input(sheet.getByRole('searchbox'), { target: { value: 'empty' } });
    expect(sheet.getAllByRole('region').map((region) => region.getAttribute('aria-label'))).toEqual(['Basis', 'Gaps']);
    expect(rows(sheet, 'Gaps')).toEqual(['Nulls per Key Field', 'Where gaps cluster']);
    await fireEvent.input(sheet.getByRole('searchbox'), { target: { value: 'week_start' } });
    expect(rows(sheet, 'Basis')).toEqual(['The Grain holds', 'Date range']);
    await fireEvent.input(sheet.getByRole('searchbox'), { target: { value: 'nothing like this' } });
    expect(sheet.getByText('No EDA-Probe fits what you look for.')).toBeTruthy();
  });

  it('closes by Close, and in Dutch asks its questions in Dutch, the names as they are', async () => {
    const sheet = await openList(viewOf({ grainHolds: GRAIN_HOLDS }), 'Weight');
    await fireEvent.click(sheet.getAllByRole('button', { name: 'Close' }).at(-1) as HTMLElement);
    expect(screen.queryByRole('dialog', { name: 'Add an EDA-Probe' })).toBeNull();
    setLanguage('nl');
    try {
      const weight = within(await screen.findByRole('region', { name: 'Gewicht' }));
      await fireEvent.click(weight.getByRole('button', { name: /Probe toevoegen/ }));
      const dutch = within(await screen.findByRole('dialog', { name: 'Een EDA-Probe toevoegen' }));
      expect(dutch.getByText('Vanaf zijn tegel')).toBeTruthy();
      expect(dutch.getByRole('link', { name: /De Grain klopt/ }).textContent).toContain('Is elke rij één ding: één rij per week_start, lead_source?');
      expect(dutch.getAllByText('Komt eraan').length).toBeGreaterThan(0);
    } finally {
      setLanguage('en');
    }
  });
});

describe('the detail of an EDA-Probe in rows (FR-ED-06, FR-ED-23, DEC-UX-385, DEC-UX-397)', () => {
  it('shows the introduction box, the line of the run before a first run, and a row per field, each not run yet', async () => {
    show(viewOf({ grainHolds: GRAIN_HOLDS }), { probe: 'nullsPerKeyField' });
    expect(await screen.findByRole('heading', { level: 2, name: 'Nulls per Key Field' })).toBeTruthy();
    expect(screen.getByText('Gaps · one column · needed for 4 · Explored')).toBeTruthy();
    expect(screen.getByRole('link', { name: /All EDA-Steps/ }).getAttribute('href')).toBe('/eda/r2');
    // The introduction box, in four columns: the drawing, Why, What and What you get.
    const intro = within(screen.getByRole('region', { name: 'About this EDA-Probe' }));
    expect(intro.getByRole('img', { name: 'Nulls per Key Field, drawn on a small table' })).toBeTruthy();
    expect(intro.getByRole('button', { name: /Replay/ })).toBeTruthy();
    expect(intro.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent)).toEqual(['Why', 'What', 'What you get']);
    expect(intro.getByText('It counts, per field, the rows where nothing is filled in, and what share of all rows that is.')).toBeTruthy();
    expect(intro.getByText('Per field: how much of it is filled and how much is empty, and what that means for it.')).toBeTruthy();
    // The line of the run before a first run: Not run yet, what it will read, and Run.
    expect(within(line()).getByText('Not run yet')).toBeTruthy();
    expect(line().querySelector('.conclusion')?.textContent?.trim()).toBe('Run it to see what it finds: week_start, lead_source, lead_count, lead_channel.');
    expect(within(line()).getByRole('button', { name: /^Run$/ })).toBeTruthy();
    // A row per field, its title the field and what it is, each card only a text in its middle.
    expect(rowNames()).toEqual(['week_start', 'lead_source', 'lead_count', 'lead_channel']);
    expect(row('lead_source').querySelector('.row-head')?.textContent).toContain('grouped by · mapped to an Entity');
    expect(screen.getAllByText('Not run yet: its result comes here once it runs.')).toHaveLength(4);
    expect(screen.queryByRole('article')).toBeNull();
    // A needed field of Nulls per Key Field can still be taken out: the Owner decides.
    expect(within(row('week_start')).getByRole('button', { name: 'Remove week_start from this EDA-Probe' })).toBeTruthy();
  });

  it('runs, asks to approve what reads more than runs freely, runs again with the approval and shows a card per field', async () => {
    // It ran just now, whatever day the test runs on.
    const after = viewOf({ grainHolds: GRAIN_HOLDS, nullsPerKeyField: { ...NULLS, ranAt: new Date().toISOString() } });
    const { client, onchanged } = show(viewOf({ grainHolds: GRAIN_HOLDS }), { probe: 'nullsPerKeyField', answers: [{ state: 'approve', bytes: 840_000_000 }, { state: 'ran', eda: after }] });
    await fireEvent.click(await screen.findByRole('button', { name: /^Run$/ }));
    expect(client.run).toHaveBeenLastCalledWith('r2', 'nullsPerKeyField', { fields: ['week_start', 'lead_source', 'lead_count', 'lead_channel'] });
    const approve = await screen.findByRole('button', { name: /Approve and run/ });
    expect(screen.getByText(/more than runs at once: approve it, and it runs/)).toBeTruthy();
    await fireEvent.click(approve);
    expect(client.run).toHaveBeenLastCalledWith('r2', 'nullsPerKeyField', { fields: ['week_start', 'lead_source', 'lead_count', 'lead_channel'], approve: true });
    await screen.findAllByRole('article');
    expect(onchanged).toHaveBeenCalled();
    // The line of the run: Data Hub's reading, the conclusion over all fields, what waits, when it ran.
    expect(within(line()).getByText('Look at this')).toBeTruthy();
    expect(line().querySelector('.conclusion')?.textContent).toBe('lead_source is empty on 130 rows, though its role, grouped by, needs it on every row. lead_channel is empty on 12% of rows. week_start, lead_count are always filled.');
    expect(within(line()).getByText('2 results wait for your reading.')).toBeTruthy();
    expect(within(line()).getByText(/Ran today, \d\d:\d\d by An Claes · read/)).toBeTruthy();
    expect(within(line()).getByRole('button', { name: /Run again/ })).toBeTruthy();
    // A card per field, in its row: its chart and numbers, its conclusion, and its foot.
    expect(screen.getAllByRole('article').map((card) => card.getAttribute('aria-label'))).toEqual(['week_start', 'lead_source', 'lead_count', 'lead_channel']);
    const source = within(screen.getByRole('article', { name: 'lead_source' }));
    expect(source.getByRole('img', { name: '0.8% empty' })).toBeTruthy();
    expect(source.getAllByRole('row').map((one) => one.textContent)).toEqual(['Rows16,224', 'Empty130', 'Share empty0.8%']);
    expect(source.getByText(/its role, grouped by, needs it on every row/)).toBeTruthy();
    expect(within(row('lead_channel')).getByText('For you to judge')).toBeTruthy();
    expect(source.getByRole('group', { name: 'Your reading of lead_source' })).toBeTruthy();
    expect(within(screen.getByRole('article', { name: 'week_start' })).getByText('Nothing to read.')).toBeTruthy();
    expect(within(screen.getByRole('article', { name: 'week_start' })).queryByRole('group')).toBeNull();
  });

  it('draws a row that waits for a reading with the dashed edge around it, and a row that is read without it', async () => {
    const view = structuredClone(viewOf({ nullsPerKeyField: NULLS }));
    const nulls = view.probes.find((probe) => probe.key === 'nullsPerKeyField') as ProbeView;
    (nulls.lastRun as RunView).results = (nulls.lastRun as RunView).results.map((result) => (result.subject === 'lead_channel' ? { ...result, yours: { reading: 'expected', by: AN, at: '2026-11-25T10:00:00Z' } } : result));
    show(view, { probe: 'nullsPerKeyField' });
    await screen.findAllByRole('article');
    expect(row('lead_source').classList.contains('open')).toBe(true);
    expect(row('lead_channel').classList.contains('open')).toBe(false);
    expect(row('week_start').classList.contains('open')).toBe(false);
    expect(row('lead_source').querySelector('.foot')?.textContent).toContain('Your readingIs this as it should be?');
    expect(row('lead_channel').querySelector('.foot')?.textContent).toContain('Expected· read by An Claes on 25 Nov');
    expect(within(line()).getByText('1 result waits for your reading.')).toBeTruthy();
  });

  it('says why an EDA-Probe does not run', async () => {
    show(viewOf(), { probe: 'volumeOverTime', answers: [{ state: 'refused', bytes: 4_800_000_000, reason: 'It reads more than you may approve.' }] });
    await fireEvent.click(await screen.findByRole('button', { name: /^Run$/ }));
    expect((await screen.findByRole('alert')).textContent).toContain('It does not run: It reads more than you may approve.');
  });

  it('keeps Run off where the Grain is not recorded, and says who records it', async () => {
    show(viewOf({}, { ...WEEKLY, fields: WEEKLY.fields.map((field) => ({ ...field, grain: false })) }), { probe: 'grainHolds' });
    const run = await screen.findByRole('button', { name: /^Run$/ });
    expect((run as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByRole('status').textContent).toContain('the Data Team records its Grain first');
  });

  it('runs Date range on a date added while no field holds the date of its model type, and says it stays incomplete (DEC-ED-58)', async () => {
    const roleless = { ...WEEKLY, fields: WEEKLY.fields.map((field) => (field.role === 'period' ? { ...field, role: null } : field)) };
    const { client } = show(viewOf({}, roleless), { probe: 'dateRange' });
    const run = await screen.findByRole('button', { name: /^Run$/ });
    expect((run as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByRole('status').textContent).toContain('Add a date to run it on; it stays incomplete until the Data Team records that date');
    await fireEvent.click(screen.getByRole('button', { name: /Add a date/ }));
    expect(rowNames()).toEqual(['week_start']);
    expect((screen.getByRole('button', { name: /^Run$/ }) as HTMLButtonElement).disabled).toBe(false);
    expect(screen.getByRole('status').textContent).toContain('It runs on the dates added, here week_start, but stays incomplete until a field holds the date its model type names.');
    await fireEvent.click(screen.getByRole('button', { name: /^Run$/ }));
    expect(client.run).toHaveBeenLastCalledWith('r2', 'dateRange', { fields: ['week_start'] });
  });

  it('draws The Grain holds in one row for the table, without Remove: the Grain values on more than one row, the numbers and examples (FR-ED-07)', async () => {
    show(viewOf({ grainHolds: GRAIN_TWICE }), { probe: 'grainHolds' });
    const card = within(await screen.findByRole('article', { name: 'week_start, lead_source' }));
    expect(rowNames()).toEqual(['week_start, lead_source']);
    expect(row('week_start, lead_source').querySelector('.row-head')?.textContent?.replace(/\s+/g, ' ')).toContain('week_start+lead_source the Grain');
    // The Grain is the Resource's own: no Remove, and no Add a field.
    expect(screen.queryByRole('button', { name: /^Remove / })).toBeNull();
    expect(screen.queryByRole('button', { name: /Add a field/ })).toBeNull();
    expect(card.getByText('34 Grain values are on more than one row')).toBeTruthy();
    expect(card.getByText(/covering 70 of 16,260 rows/)).toBeTruthy();
    expect(card.getByRole('img', { name: 'How many Grain values of week_start, lead_source are on one row, two rows, three rows or more' })).toBeTruthy();
    expect(card.getByText('wrong: on more than one row')).toBeTruthy();
    expect(card.getByText('Examples, the first 2 of 34')).toBeTruthy();
    expect(card.getAllByRole('row').map((one) => one.textContent)).toEqual([
      'week_startlead_sourceRows',
      '2026-08-03partner3',
      '2026-08-03website3',
      'Rows16,260',
      'Grain values16,224',
      'On more than one row34',
      'Rows they cover70',
      'An empty Grain field0',
    ]);
    expect(card.getByRole('group', { name: 'Your reading of the table as a whole' })).toBeTruthy();
  });

  it('draws Volume over time per date: the volume per block chosen on the chart, its numbers per week, How calm on a click, and the needed date without Remove (FR-ED-09, DEC-UX-387)', async () => {
    show(viewOf({ volumeOverTime: VOLUME }), { probe: 'volumeOverTime' });
    const card = within(await screen.findByRole('article', { name: 'week_start' }));
    expect(card.getByText(/The period from 1 Apr 2024 has no rows at all/)).toBeTruthy();
    expect(card.getByRole('img', { name: 'The volume per 7 days by week_start' })).toBeTruthy();
    expect(card.getByText('The sum of lead_count, per 7 days')).toBeTruthy();
    expect(card.getAllByText('1 Apr 2024 · no rows').length).toBeGreaterThan(0);
    const per = card.getByRole('radiogroup', { name: 'The blocks of days the volume of week_start is drawn in' });
    expect(within(per).getAllByRole('radio').map((radio) => radio.textContent?.trim())).toEqual(['7 days', '28 days']);
    await fireEvent.click(within(per).getByRole('radio', { name: '28 days' }));
    expect(card.getByRole('img', { name: 'The volume per 28 days by week_start' })).toBeTruthy();
    // Its numbers stay per week, whatever the chart is drawn per.
    expect(card.getAllByRole('row').map((one) => one.textContent)).toEqual([
      'Weeks5',
      'Without rows1',
      'Per week, medianthe sum of lead_count2,059',
      'Lowest week15 Jun 2026980',
      'Highest week6 Apr 20262,559',
      'Rows per week, median52',
      'Calm per week± 11%',
    ]);
    // How calm, per unit, closed in one line; it opens on a click.
    const calm = card.getByRole('button', { name: 'How calm, per unit' });
    expect(calm.getAttribute('aria-expanded')).toBe('false');
    expect(card.getByText('± 11% per 7 days to ± 10% per 28 days')).toBeTruthy();
    expect(card.queryByRole('img', { name: 'How far each unit swings around its own average' })).toBeNull();
    await fireEvent.click(calm);
    const chart = card.getByRole('img', { name: 'How far each unit swings around its own average' });
    expect(chart.querySelectorAll('title')[0]?.textContent).toBe('Per 7 days: average 2,061 ± 228 (11%), median 2,059 (P25 1,894, P75 2,236), lowest 980 (15 Jun 2026), highest 2,559 (6 Apr 2026)');
    expect([...chart.querySelectorAll('text.tick')].map((tick) => tick.textContent)).toEqual(['-100%', '-50%', '0%', '+50%', '+100%']);
    // On hover a block of the volume says its first day and its numbers, at a guide line.
    const volume = card.getByRole('img', { name: 'The volume per 28 days by week_start' });
    expect(volume.querySelector('.pointed')).toBeNull();
    await fireEvent.mouseEnter(volume.querySelectorAll('rect.hover')[0] as Element);
    expect(volume.querySelector('.pointed .said')?.textContent).toBe('18 Mar 2024: 6,040 lead_count, 156 rows');
    await fireEvent.mouseLeave(volume.querySelectorAll('rect.hover')[0] as Element);
    expect(volume.querySelector('.pointed')).toBeNull();
    // On the grey: counted per week, its period; the sum of what adds up can be left out.
    expect(within(row('week_start')).getByText(/Per week, its period/)).toBeTruthy();
    expect((screen.getByRole('checkbox', { name: /The sum of lead_count/ }) as HTMLInputElement).checked).toBe(true);
    // The needed date: its role names it, in place of Remove.
    expect(within(row('week_start')).getByText('needed: its role names it')).toBeTruthy();
    expect(within(row('week_start')).queryByRole('button', { name: /^Remove / })).toBeNull();
    expect(screen.getByRole('button', { name: /Add a date/ })).toBeTruthy();
  });

  it('draws Distribution of numbers per field, its bins on the grey of its row, which go with the next run (FR-ED-10)', async () => {
    const { client } = show(viewOf({ distributionOfNumbers: DISTRIBUTION }), { probe: 'distributionOfNumbers', answers: [{ state: 'ran', eda: viewOf({ distributionOfNumbers: DISTRIBUTION }) }] });
    const card = within(await screen.findByRole('article', { name: 'lead_count' }));
    expect(card.getByText('Half of the rows have up to 25')).toBeTruthy();
    expect(card.getByText(/the mean is 38, 52% higher/)).toBeTruthy();
    expect(card.getByText('median 25')).toBeTruthy();
    expect(card.getByText('mean 38')).toBeTruthy();
    expect(card.getByText('the tail pulls the mean up')).toBeTruthy();
    expect(card.getByText('120+')).toBeTruthy();
    expect([...card.getByRole('img', { name: /How the values of lead_count are spread/ }).querySelectorAll('rect.bin')]).toHaveLength(12);
    expect(card.getAllByRole('row').map((one) => one.textContent)).toEqual(['Rows16,224', 'Lowest1', 'P2517', 'Median25', 'P7538', 'Highest412', 'Mean38']);
    // A bin changed by the User goes with the next run, per field (DEC-ED-24).
    const width = within(row('lead_count')).getByRole('spinbutton', { name: 'The width of the bins of lead_count' }) as HTMLInputElement;
    expect(width.value).toBe('10');
    await fireEvent.input(width, { target: { value: '5' } });
    await fireEvent.click(screen.getByRole('button', { name: /Run again/ }));
    expect(client.run).toHaveBeenLastCalledWith('r2', 'distributionOfNumbers', { fields: ['lead_count'], params: { width: { lead_count: 5 } } });
  });

  it('sets Distribution of categories on the texts among the Key Fields, weighed by the number that adds up or by rows (FR-ED-17, DEC-ED-33)', async () => {
    const { client } = show(viewOf({ grainHolds: GRAIN_HOLDS }), { probe: 'distributionOfCategories', answers: [{ state: 'ran', eda: viewOf({ distributionOfCategories: CATEGORIES }) }] });
    expect(await screen.findByRole('heading', { level: 2, name: 'Distribution of categories' })).toBeTruthy();
    expect(screen.getByText('Weight · one column · needed for 4 · Explored')).toBeTruthy();
    expect(screen.getByRole('img', { name: 'Distribution of categories, drawn on a small table' })).toBeTruthy();
    expect(screen.getByText('each value counted, the most first')).toBeTruthy();
    expect(screen.getByText(/^It counts, per text field, how much each value brings/)).toBeTruthy();
    expect(screen.getByText(/Variants of one category/)).toBeTruthy();
    expect(rowNames()).toEqual(['lead_source', 'lead_channel']);
    expect(line().querySelector('.conclusion')?.textContent?.trim()).toBe('Run it to see what it finds: lead_source, lead_channel.');
    // Weighed by the number that adds up, as for an aggregate it starts; a unique count is not offered. One setting,
    // on the grey of each row.
    const weigh = within(row('lead_source')).getByRole('combobox', { name: 'Weighed by' }) as HTMLSelectElement;
    expect([...weigh.options].map((option) => option.textContent)).toEqual(['The sum of lead_count', 'Rows']);
    expect(weigh.value).toBe('lead_count');
    expect(within(row('lead_source')).getByText(/A unique count, such as/).textContent).toContain('unique_applicants, never adds up, so it is not offered.');
    expect(within(row('lead_source')).getByText('The top 10 of each field, the rest together, and the empty values apart.')).toBeTruthy();
    // Rows instead goes with the run, as eda takes it: null.
    await fireEvent.change(weigh, { target: { value: '' } });
    expect((within(row('lead_channel')).getByRole('combobox', { name: 'Weighed by' }) as HTMLSelectElement).value).toBe('');
    await fireEvent.click(screen.getByRole('button', { name: /^Run$/ }));
    expect(client.run).toHaveBeenLastCalledWith('r2', 'distributionOfCategories', { fields: ['lead_source', 'lead_channel'], params: { weighedBy: null } });
  });

  it('draws Distribution of categories per field: the heaviest values with their share, the others, the empty ones apart (FR-ED-17)', async () => {
    show(viewOf({ distributionOfCategories: CATEGORIES }), { probe: 'distributionOfCategories' });
    await screen.findAllByRole('article');
    // Always for you to judge (DEC-ED-33): on the line of the run and on each row.
    expect(screen.getAllByText('For you to judge')).toHaveLength(3);
    expect(line().querySelector('.conclusion')?.textContent).toBe('In lead_source, 4 of 54 values bring 79% of lead_count. In lead_channel, web and mobile bring 69% of lead_count.');
    expect(screen.getAllByRole('article').map((card) => card.getAttribute('aria-label'))).toEqual(['lead_source', 'lead_channel']);
    const source = within(screen.getByRole('article', { name: 'lead_source' }));
    expect(row('lead_source').querySelector('.row-head')?.textContent).toContain('grouped by · mapped to an Entity');
    expect(screen.getByRole('article', { name: 'lead_source' }).querySelector('.conclusion')?.textContent).toBe('4 of 54 values bring 79% of lead_count. 31 values bring less than 0.1% each. 0.1% of lead_count has no value.');
    const bars = source.getByRole('list', { name: 'The values of lead_source, the heaviest first, with their share' });
    const items = within(bars).getAllByRole('listitem');
    const said = (item: HTMLElement | undefined) => item?.textContent?.replace(/\s+/g, ' ').trim();
    expect(items).toHaveLength(12);
    expect(said(items[0])).toBe('website 41%');
    expect(items[0]?.getAttribute('title')).toBe('website: 259,407, 41%');
    expect(said(items[10])).toBe('44 others 5.4%');
    expect(said(items[11])).toBe('empty 0.1%');
    expect(source.getByText('Share of 632,700, the sum of').textContent).toContain('lead_count');
    expect(source.getAllByRole('row').map((one) => one.textContent)).toEqual(['Values54', 'The top 479%', 'Below 0.1% each31', 'Empty0.1%']);
    expect(source.getByRole('group', { name: 'Your reading of lead_source' })).toBeTruthy();
    expect(row('lead_channel').querySelector('.row-head')?.textContent).toContain('no role');
    // The values go in as names, as they are.
    const channel = screen.getByRole('article', { name: 'lead_channel' });
    expect(channel.querySelector('.conclusion')?.textContent).toBe('web and mobile bring 69% of lead_count. 1 value brings less than 0.1% each. 12% of lead_count has no value.');
    expect([...channel.querySelectorAll('.conclusion .mono')].map((name) => name.textContent)).toEqual(['web', 'mobile', 'lead_count', 'lead_count']);
    expect(said(within(within(channel).getByRole('list')).getAllByRole('listitem').at(-1))).toBe('empty 12%');
    cleanup();

    setLanguage('nl');
    try {
      show(viewOf({ distributionOfCategories: CATEGORIES }), { probe: 'distributionOfCategories' });
      const card = within(await screen.findByRole('article', { name: 'lead_source' }));
      expect(card.getByText('Aandeel van 632.700, de som van').textContent).toContain('lead_count');
      expect(card.getByText(/^4 van 54 waarden brengen 79% van/)).toBeTruthy();
    } finally {
      setLanguage('en');
    }
  });

  it('draws Date range per date: from its first value to today, up to date with nothing to read (FR-ED-18, DEC-ED-34)', async () => {
    show(viewOf({ dateRange: UP_TO_DATE }), { probe: 'dateRange' });
    const card = within(await screen.findByRole('article', { name: 'week_start' }));
    expect(screen.getByText('Basis · the rows · needed for 4 · Explored')).toBeTruthy();
    expect(screen.getByText('the first, the last, and today')).toBeTruthy();
    expect(screen.getByText(/Weeks without rows in between: Volume over time\.$/)).toBeTruthy();
    expect(within(line()).getByText('As expected')).toBeTruthy();
    expect(line().querySelector('.conclusion')?.textContent).toBe('From week 1 of 2021 to this week, week 47 of 2026: 307 weeks, up to date. The first 208 weeks lie before its Reliable Since, 1 Jan 2025.');
    expect(row('week_start').querySelector('.row-head')?.textContent).toContain('period · a week from Monday');
    const range = card.getByRole('img', { name: 'week_start from its first value to today' });
    expect(within(range).getByText('Reliable Since 1 Jan 2025')).toBeTruthy();
    expect(within(range).getByText('week 1 of 2021, 4 Jan')).toBeTruthy();
    expect(within(range).getByText('last: week 47, 16 Nov · this week')).toBeTruthy();
    // Each number with what it means under it.
    const numbers = card.getAllByRole('row').map((one) => [one.querySelector('th')?.textContent, one.querySelector('td')?.firstChild?.textContent?.trim(), one.querySelector('td small')?.textContent]);
    expect(numbers).toEqual([
      ['First', 'week 1 of 2021', '4 Jan 2021'],
      ['Last', 'week 47 of 2026', expect.stringMatching(/^16 Nov( 2026)?, this week$/)],
      ['Behind', 'none', 'the last is this week'],
      ['Weeks between', '307', 'with rows or without'],
      ['Before Reliable Since', '208 weeks', '1 Jan 2025, on its Resource Card'],
    ]);
    // Up to date has nothing to read (DEC-UX-326), and the needed date has no Remove.
    expect(card.queryByRole('group', { name: /Your reading/ })).toBeNull();
    expect(card.getByText('Nothing to read.')).toBeTruthy();
    expect(within(row('week_start')).getByText('needed: its role names it')).toBeTruthy();
  });

  it('reads a date behind as look at this, the part behind hatched and named, and asks for a reading (FR-ED-18, DEC-ED-34)', async () => {
    show(viewOf({ dateRange: BEHIND }), { probe: 'dateRange' });
    const card = within(await screen.findByRole('article', { name: 'week_start' }));
    expect(within(line()).getByText('Look at this')).toBeTruthy();
    expect(line().querySelector('.conclusion')?.textContent).toBe(
      'The last week is week 44, 26 Oct: 3 weeks behind this one. From week 1 of 2021, 303 weeks; is it still loaded? The first 208 weeks lie before its Reliable Since, 1 Jan 2025.',
    );
    const range = card.getByRole('img', { name: 'week_start from its first value to today' });
    expect(within(range).getByText('3 weeks behind')).toBeTruthy();
    expect(within(range).getByText('last: week 44, 26 Oct')).toBeTruthy();
    expect(range.querySelector('rect[fill^="url(#eda-range-hatch"]')).toBeTruthy();
    expect(card.getByText('3 weeks').classList.contains('warn')).toBe(true);
    expect(card.getByRole('group', { name: 'Your reading of week_start' })).toBeTruthy();
    expect(row('week_start').classList.contains('open')).toBe(true);
  });

  it('keeps a reading of who works on the EDA, with who gave it, also without the sheet (FR-ED-11)', async () => {
    const { client, onchanged } = show(viewOf({ nullsPerKeyField: NULLS }), { probe: 'nullsPerKeyField' });
    const reading = within(await screen.findByRole('group', { name: 'Your reading of lead_source' }));
    await fireEvent.click(reading.getByRole('button', { name: 'Expected' }));
    expect(client.read).toHaveBeenCalledWith('r2', 'nullsPerKeyField', 'lead_source', 'expected');
    await waitFor(() => expect(reading.getByRole('button', { name: 'Expected' }).getAttribute('aria-pressed')).toBe('true'));
    expect(row('lead_source').querySelector('.foot')?.textContent).toContain('Expected· read by An Claes on 21 Nov');
    expect(row('lead_source').classList.contains('open')).toBe(false);
    expect(onchanged).toHaveBeenCalled();
    // Expected chosen already asks nothing more.
    await fireEvent.click(reading.getByRole('button', { name: 'Expected' }));
    expect(client.read).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('opens the sheet with Known…, the reading set, a Known Gap ticked and filled in from the result, and records it with its EdaLink (DEC-UX-388, DEC-ED-38)', async () => {
    const recorder = fakeRecorder();
    const { client } = show(viewOf({ disguisedNulls: DISGUISED }), { probe: 'disguisedNulls', recorder });
    await screen.findAllByRole('article');
    await waitFor(() => expect(recorder.card).toHaveBeenCalledWith('r2'));
    const reading = within(screen.getByRole('group', { name: 'Your reading of lead_channel' }));
    expect(reading.getAllByRole('button').map((button) => button.textContent)).toEqual(['Expected', 'Known…', 'A problem…']);
    await fireEvent.click(reading.getByRole('button', { name: 'Known…' }));
    expect(client.read).toHaveBeenCalledWith('r2', 'disguisedNulls', 'lead_channel', 'known');
    const sheet = within(await screen.findByRole('dialog', { name: 'Record what is known' }));
    expect(sheet.getByText(/^Known · /).textContent).toBe('Known · lead_channel · Disguised nulls');
    expect(sheet.getByText(/16% of rows say nothing, null the most/)).toBeTruthy();
    // The one that fits Disguised nulls is ticked: a Known Gap, its field filled in from the result; no Issue.
    const gap = sheet.getByRole('checkbox', { name: /Known Gap/ }) as HTMLInputElement;
    expect(gap.checked).toBe(true);
    expect(gap.closest('label')?.textContent).toContain('fits this EDA-Probe');
    expect((sheet.getByRole('checkbox', { name: /Pitfall/ }) as HTMLInputElement).checked).toBe(false);
    expect(sheet.queryByText('Issue')).toBeNull();
    const form = within(sheet.getByRole('form', { name: 'The Known Gap' }));
    expect(form.getByRole('region', { name: 'Fields' }).textContent).toContain('lead_channel');
    // Save waits for the why.
    const save = sheet.getByRole('button', { name: 'Save' }) as HTMLButtonElement;
    expect(save.disabled).toBe(true);
    expect(sheet.getByText('Write why it is so, then Save.')).toBeTruthy();
    await fireEvent.input(form.getByRole('textbox', { name: 'Why, and what you know about it' }), { target: { value: 'The app sends no channel for partner leads.' } });
    expect(save.disabled).toBe(false);
    await fireEvent.click(save);
    await waitFor(() => expect(recorder.addGap).toHaveBeenCalledWith('r2', 'The app sends no channel for partner leads.', { fields: ['lead_channel'] }, { eda: { probe: 'disguisedNulls', field: 'lead_channel' }, issue: false }));
    expect(recorder.addPitfall).not.toHaveBeenCalled();
    expect(recorder.signal).not.toHaveBeenCalled();
    // Saved, the sheet closes and the card shows what was recorded, linked to the Resource Card.
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    const made = within(await screen.findByRole('list', { name: 'Recorded from this result' }));
    expect(made.getByText('Known Gap')).toBeTruthy();
    expect(made.getByText(/The app sends no channel for partner leads\./)).toBeTruthy();
    expect(made.getByRole('link', { name: 'On the Resource Card' }).getAttribute('href')).toBe('/resources/r2/gaps');
    expect(row('lead_channel').classList.contains('open')).toBe(false);
    expect(row('lead_channel').querySelector('.foot')?.textContent).toContain('Known· recorded by An Claes on 21 Nov');
  });

  it('records A problem… as an issue, and sends a Signal to the Data Team with its why (DEC-UX-396, DEC-ED-38)', async () => {
    const recorder = fakeRecorder();
    const { client } = show(viewOf({ disguisedNulls: DISGUISED }), { probe: 'disguisedNulls', recorder });
    await screen.findAllByRole('article');
    await fireEvent.click(within(screen.getByRole('group', { name: 'Your reading of lead_source' })).getByRole('button', { name: 'A problem…' }));
    expect(client.read).toHaveBeenCalledWith('r2', 'disguisedNulls', 'lead_source', 'problem');
    const sheet = within(await screen.findByRole('dialog', { name: 'Record the problem, as an issue' }));
    // Each marked Issue; it asks nothing more than Known… does.
    expect(sheet.getAllByText('Issue')).toHaveLength(2);
    expect(sheet.getByText(/The Data Team gets a Signal\./)).toBeTruthy();
    await fireEvent.click(sheet.getByRole('checkbox', { name: /Pitfall/ }));
    await fireEvent.input(sheet.getByRole('textbox', { name: 'Why, and what you know about it' }), { target: { value: 'The CRM import writes unknown.' } });
    await writeIn(await sheet.findByRole('textbox', { name: /How it is easily misread/ }), 'Count unknown as no source.');
    await fireEvent.click(sheet.getByRole('button', { name: 'Save' }));
    const from = { eda: { probe: 'disguisedNulls', field: 'lead_source' }, issue: true };
    await waitFor(() => expect(recorder.signal).toHaveBeenCalledWith('r2', 'A problem found in the EDA, Disguised nulls · lead_source: The CRM import writes unknown. Count unknown as no source.'));
    expect(recorder.addGap).toHaveBeenCalledWith('r2', 'The CRM import writes unknown.', { fields: ['lead_source'] }, from);
    expect(recorder.addPitfall).toHaveBeenCalledWith('r2', 'Count unknown as no source.', from);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    const made = within(await screen.findByRole('list', { name: 'Recorded from this result' }));
    expect(made.getAllByText('Issue')).toHaveLength(2);
    expect(made.getAllByRole('link', { name: 'On the Resource Card' }).map((link) => link.getAttribute('href'))).toEqual(['/resources/r2/gaps', '/resources/r2/behaviour']);
    expect(within(line()).getByText('1 issue with the Data Team.')).toBeTruthy();
  });

  it('leaves the reading chosen and the row waiting when the sheet closes without Save, and only opens it the next time (DEC-UX-397)', async () => {
    const recorder = fakeRecorder();
    const { client } = show(viewOf({ disguisedNulls: DISGUISED }), { probe: 'disguisedNulls', recorder });
    await screen.findAllByRole('article');
    await waitFor(() => expect(recorder.card).toHaveBeenCalled());
    await fireEvent.click(within(screen.getByRole('group', { name: 'Your reading of lead_channel' })).getByRole('button', { name: 'Known…' }));
    const sheet = within(await screen.findByRole('dialog', { name: 'Record what is known' }));
    await fireEvent.click(sheet.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(row('lead_channel').classList.contains('open')).toBe(true);
    expect(row('lead_channel').querySelector('.foot')?.textContent).toContain('Known· nothing recorded yet: Known… opens it again.');
    expect(within(screen.getByRole('group', { name: 'Your reading of lead_channel' })).getByRole('button', { name: 'Known…' }).getAttribute('aria-pressed')).toBe('true');
    // Chosen already, Known… only opens the sheet.
    await fireEvent.click(within(screen.getByRole('group', { name: 'Your reading of lead_channel' })).getByRole('button', { name: 'Known…' }));
    expect(await screen.findByRole('dialog', { name: 'Record what is known' })).toBeTruthy();
    expect(client.read).toHaveBeenCalledTimes(1);
  });

  it('opens the sheet on what was recorded, and switching to A problem leaves eda to mark it an issue', async () => {
    const recorder = fakeRecorder([{ id: 'gap-1', text: 'Partner leads came without a source.', scope: { fields: ['lead_source'] }, addedBy: 'An Claes', addedAt: '2026-11-25T10:00:00Z', eda: { probe: 'nullsPerKeyField', field: 'lead_source' }, issue: false }]);
    const view = structuredClone(viewOf({ nullsPerKeyField: NULLS }));
    const nulls = view.probes.find((probe) => probe.key === 'nullsPerKeyField') as ProbeView;
    (nulls.lastRun as RunView).results = (nulls.lastRun as RunView).results.map((result) => (result.subject === 'lead_source' ? { ...result, yours: { reading: 'known', by: AN, at: '2026-11-25T10:00:00Z' } } : result));
    const { client } = show(view, { probe: 'nullsPerKeyField', recorder });
    expect(await screen.findByText('Partner leads came without a source.')).toBeTruthy();
    expect(row('lead_source').classList.contains('open')).toBe(false);
    await fireEvent.click(within(screen.getByRole('group', { name: 'Your reading of lead_source' })).getByRole('button', { name: 'A problem…' }));
    expect(client.read).toHaveBeenCalledWith('r2', 'nullsPerKeyField', 'lead_source', 'problem');
    const sheet = within(await screen.findByRole('dialog', { name: 'Record the problem, as an issue' }));
    expect((sheet.getByRole('textbox', { name: 'Why, and what you know about it' }) as HTMLTextAreaElement).value).toBe('Partner leads came without a source.');
    await fireEvent.click(sheet.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(recorder.changeGap).toHaveBeenCalledWith('r2', 'gap-1', 'Partner leads came without a source.', { fields: ['lead_source'] }));
    expect(recorder.addGap).not.toHaveBeenCalled();
    // The reading became A problem with this click: the Data Team gets its Signal.
    expect(recorder.signal).toHaveBeenCalledWith('r2', 'A problem found in the EDA, Nulls per Key Field · lead_source: Partner leads came without a source.');
  });

  it('removes a field through the alert box, naming what goes with it, issues marked, then calls eda (DEC-UX-386, DEC-ED-40)', async () => {
    const recorder = fakeRecorder([{ id: 'gap-1', text: 'The CRM import writes unknown.', scope: { fields: ['lead_source'] }, addedBy: 'An Claes', addedAt: '2026-11-25T10:00:00Z', eda: { probe: 'disguisedNulls', field: 'lead_source' }, issue: true }]);
    const { client } = show(viewOf({ disguisedNulls: DISGUISED }), { probe: 'disguisedNulls', recorder });
    expect(await screen.findByText('The CRM import writes unknown.')).toBeTruthy();
    await fireEvent.click(within(row('lead_source')).getByRole('button', { name: 'Remove lead_source from this EDA-Probe' }));
    const alert = within(screen.getByRole('alertdialog', { name: 'Remove lead_source from Disguised nulls?' }));
    expect(alert.getByText('Its result goes with it, and so does what was recorded from it, on the Resource Card too:')).toBeTruthy();
    expect(alert.getByText('Issue')).toBeTruthy();
    expect(alert.getByText('Known Gap')).toBeTruthy();
    expect(alert.getAllByText('The CRM import writes unknown.')).toHaveLength(1);
    expect(alert.getByText('The issue ends with it. Keep the field if the issue still matters.')).toBeTruthy();
    // Cancel keeps it.
    await fireEvent.click(alert.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(client.removeField).not.toHaveBeenCalled();
    await fireEvent.click(within(row('lead_source')).getByRole('button', { name: 'Remove lead_source from this EDA-Probe' }));
    await fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Remove' }));
    await waitFor(() => expect(client.removeField).toHaveBeenCalledWith('r2', 'disguisedNulls', 'lead_source'));
    await waitFor(() => expect(rowNames()).toEqual(['week_start', 'lead_count', 'lead_channel']));
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('adds a field in a new row, chosen in its title, which waits for Run again, said on the line of the run (DEC-UX-397)', async () => {
    const { client } = show(viewOf({ disguisedNulls: DISGUISED }), { probe: 'disguisedNulls', answers: [{ state: 'ran', eda: viewOf({ disguisedNulls: DISGUISED }) }] });
    await screen.findAllByRole('article');
    await fireEvent.click(screen.getByRole('button', { name: /Add a field/ }));
    expect(rowNames()).toEqual(['week_start', 'lead_source', 'lead_count', 'lead_channel', 'unique_applicants']);
    const pick = within(row('unique_applicants')).getByRole('combobox', { name: 'The field' }) as HTMLSelectElement;
    expect([...pick.options].map((option) => option.value)).toEqual(['unique_applicants', 'loaded_at']);
    expect(within(row('unique_applicants')).getByText('Not run yet: its result comes here once it runs.')).toBeTruthy();
    expect(within(line()).getByText('1 field not run yet: Run again runs it.')).toBeTruthy();
    // Its settings at their defaults: the list for its kind.
    expect(within(row('unique_applicants')).getByText('Looks for, in a number')).toBeTruthy();
    await fireEvent.change(pick, { target: { value: 'loaded_at' } });
    expect(rowNames()).toEqual(['week_start', 'lead_source', 'lead_count', 'lead_channel', 'loaded_at']);
    // A row added here goes at once with its ×, as nothing goes with it.
    await fireEvent.click(screen.getByRole('button', { name: /Add a field/ }));
    await fireEvent.click(within(row('unique_applicants')).getByRole('button', { name: 'Remove unique_applicants from this EDA-Probe' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(rowNames()).toEqual(['week_start', 'lead_source', 'lead_count', 'lead_channel', 'loaded_at']);
    await fireEvent.click(screen.getByRole('button', { name: /Run again/ }));
    expect(client.run).toHaveBeenLastCalledWith('r2', 'disguisedNulls', { fields: ['week_start', 'lead_source', 'lead_count', 'lead_channel', 'loaded_at'] });
  });

  it('opens in Query a field from the title of its row, the whole EDA-Probe from the line of the run, and a period without rows from the chart (DEC-ED-45)', async () => {
    const onquery = vi.fn(async () => {});
    show(viewOf({ volumeOverTime: VOLUME }), { probe: 'volumeOverTime', onquery });
    await screen.findByRole('article', { name: 'week_start' });
    await fireEvent.click(within(row('week_start')).getByRole('button', { name: 'Open week_start in Query' }));
    await waitFor(() => expect(onquery).toHaveBeenLastCalledWith('volumeOverTime', { field: 'week_start' }));
    await fireEvent.click(within(line()).getByRole('button', { name: /Open in Query/ }));
    await waitFor(() => expect(onquery).toHaveBeenLastCalledWith('volumeOverTime', { field: null }));
    // A finding: the week without rows on the chart offers Open in Query, narrowed to the weeks around it.
    await fireEvent.click(screen.getByRole('button', { name: 'The week of 1 Apr 2024 · no rows' }));
    const pop = within(screen.getByRole('dialog', { name: 'The week of 1 Apr 2024 · no rows' }));
    expect(pop.getByText('Open in Query the weeks around it, per day: where it stopped and came back.')).toBeTruthy();
    await fireEvent.click(pop.getByRole('button', { name: /Open in Query/ }));
    await waitFor(() =>
      expect(onquery).toHaveBeenLastCalledWith('volumeOverTime', {
        field: 'week_start',
        finding: { label: 'the week of 1 Apr 2024', selection: { where: [{ kind: 'range', field: 'week_start', from: '2024-03-18', before: '2024-04-22' }] } },
      }),
    );
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('offers no Open in Query to a User who may not make queries', async () => {
    show(viewOf({ volumeOverTime: VOLUME }), { probe: 'volumeOverTime' });
    await screen.findByRole('article', { name: 'week_start' });
    expect(screen.queryByRole('button', { name: /Open in Query|in Query/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /no rows/ })).toBeNull();
  });
});

/** lead_source and lead_channel both mapped to an Entity, for Relationships hold (FR-ED-26). */
const RELATED: EdaResource = { ...WEEKLY, fields: WEEKLY.fields.map((field) => (field.name === 'lead_channel' ? { ...field, mapped: true } : field)) };

/**
 * The lists of its fields (DEC-ED-50): lead_source against two, the one whose Grain it is alone proposed, an aggregate
 * that only groups by it not offered; lead_channel against none the User may see (DEC-ED-60).
 */
const LISTS: RelationshipListsAnswer = {
  fields: [
    {
      field: 'lead_source',
      identity: 'leadSource.code',
      mapping: 'relation',
      relationType: 'comesFrom',
      kind: 'manyToOne',
      lists: [
        { id: 'r8', displayName: 'Lead sources', level: 3, modelType: 'dimension', grain: ['source_code'], field: 'source_code', grainAlone: true },
        { id: 'r9', displayName: 'Lead source history', level: 1, modelType: 'state', grain: ['source_code', 'valid_from'], field: 'source_code', grainAlone: false },
      ],
      proposed: 'r8',
      chosen: null,
      grouped: [{ id: 'r5', displayName: 'Leads per source', modelType: 'aggregate' }],
    },
    { field: 'lead_channel', identity: 'leadChannel.code', mapping: 'is', relationType: null, kind: 'manyToOne', lists: [], proposed: null, chosen: null, grouped: [] },
  ],
};

/** lead_source against Lead sources: two values find no row, eight sources are never pointed at (FR-ED-26). */
const SOURCES: RelationshipsResult = {
  kind: 'manyToOne',
  drawn: 'manyToOne',
  relationType: 'comesFrom',
  identity: 'leadSource.code',
  list: { id: 'r8', displayName: 'Lead sources', field: 'source_code' },
  left: { rows: 16224, values: 14 },
  right: { rows: 20, values: 20 },
  weight: 'left',
  found: 16094,
  top: [
    { value: 'web', rows: 9000, finds: 1 },
    { value: 'app', rows: 4000, finds: 1 },
    { value: 'partner', rows: 1239, finds: 1 },
  ],
  tail: { values: 9, rows: 1855, finds: 9, first: [{ value: 'tv', rows: 400 }] },
  none: { values: 2, rows: 130, most: [{ value: 'unknown', rows: 100 }, { value: 'n/a', rows: 30 }] },
  twice: { values: 0, rows: 0 },
  never: { values: 8, rows: 8, first: ['fax', 'mail', 'phone', 'print', 'shop'] },
  everyOnce: false,
  many: null,
};

/** The Request for a list of leadChannel, as catalogue answers it once sent (MSG-RES-12, DEC-ED-60). */
const ASKED = {
  id: 'm12',
  type: 'MSG-RES-12',
  kind: 'request',
  subject: { kind: 'resource', id: 'r2', name: 'Weekly lead volume', collection: { id: 'c1', name: 'Credit leads' }, exists: true },
  writer: { id: '1', name: 'An Claes', as: null },
  params: { writer: 'An Claes', subject: 'Weekly lead volume', field: 'lead_channel', identity: 'leadChannel.code', entity: 'leadChannel', text: 'We need the channels.' },
  state: 'waiting',
  createdAt: '2026-12-03T10:00:00Z',
  lastAt: '2026-12-03T10:00:00Z',
  replies: [],
  replyCount: 0,
  unread: false,
  mine: true,
  mayClose: true,
};

describe('Relationships hold (FR-ED-26, DEC-ED-50, DEC-ED-60)', () => {
  it('matches each mapped field against a list on the grey of its row, the proposed one first, and runs with only the list changed', async () => {
    const { client } = show(viewOf({}, RELATED), { probe: 'relationshipsHold', lists: LISTS });
    const select = (await screen.findByRole('combobox', { name: 'What lead_source is matched against' })) as HTMLSelectElement;
    expect(client.lists).toHaveBeenCalledWith('r2');
    expect([...select.options].map((option) => option.textContent)).toEqual(['Lead sources · proposed', 'Lead source history']);
    expect(select.value).toBe('r8');
    // The chosen list: its Level, model type and Grain, why Data Hub proposes it, and what is not offered.
    const source = row('lead_source');
    expect(source.textContent).toContain('dimension');
    expect(source.textContent).toContain('Grain source_code');
    expect(source.textContent).toContain('Proposed by Data Hub: source_code alone is its Grain, one row per value.');
    expect(source.textContent).toContain('Leads per source only groups by it, so it is not offered.');
    expect(source.textContent).toContain('An empty value is left to Nulls per Key Field.');
    expect(source.textContent).toContain('Many to one');
    // A field without a list says so, naming only its identity; without Messages it offers no Request.
    const channel = row('lead_channel');
    expect(channel.textContent).toContain('No Resource you may see carries leadChannel.code as the identity of its rows.');
    expect(within(channel).queryByRole('button', { name: /Ask the Data Team/ })).toBeNull();
    // The line of the run: what it reads and matches against, and the field it leaves out.
    expect(line().textContent).toContain('It reads lead_source over the whole history, and Lead sources, which it is matched against');
    expect(line().textContent).toContain('lead_channel has nothing you may see to match against: Run leaves it out, not covered.');
    // Another list chosen: it says so, and the run takes only what changed.
    await fireEvent.change(select, { target: { value: 'r9' } });
    expect(row('lead_source').textContent).toContain('Chosen by you. Proposed by Data Hub: Lead sources.');
    expect(line().textContent).toContain('and Lead source history, which it is matched against');
    await fireEvent.click(within(line()).getByRole('button', { name: /^Run$/ }));
    expect(client.run).toHaveBeenLastCalledWith('r2', 'relationshipsHold', { fields: ['lead_source', 'lead_channel'], params: { lists: { lead_source: 'r9' } } });
  });

  it('asks the Data Team for a list for a field without one, and once sent says on its row and the line of the run that the Request waits', async () => {
    let sent: unknown[] = [];
    const messages = {
      on: vi.fn(async () => ({ messages: structuredClone(sent) })),
      askList: vi.fn(async () => {
        sent = [ASKED];
        return { outcome: 'sent', message: structuredClone(ASKED) };
      }),
    };
    const talk: EdaTalk = { client: messages as unknown as MessagesClient, writes: ['question', 'remark'], decides: false, ownerOf: () => 'Credit' };
    show(viewOf({}, RELATED), { probe: 'relationshipsHold', lists: LISTS, talk });
    await waitFor(() => expect(row('lead_channel').textContent).toContain('No Resource you may see carries leadChannel.code'));
    expect(row('lead_channel').textContent).toContain('Nothing to match against: no Resource you may see lists leadChannel.');
    await fireEvent.click(within(row('lead_channel')).getByRole('button', { name: /Ask the Data Team/ }));
    const form = within(await screen.findByRole('region', { name: 'A list of leadChannel is asked for' }));
    await fireEvent.click(form.getByRole('button', { name: 'Send to the Data Team' }));
    await waitFor(() => expect(messages.askList).toHaveBeenCalledWith('r2', expect.objectContaining({ field: 'lead_channel', identity: 'leadChannel.code' })));
    await waitFor(() => expect(row('lead_channel').textContent).toContain('A list of leadChannel is asked for: sent by you to the Data Team.'));
    expect(within(row('lead_channel')).getByRole('button', { name: /See the Request/ })).toBeTruthy();
    expect(line().textContent).toContain('Your Request for a list waits with the Data Team.');
  });

  it('draws a result: the kind first, the flow, what calls for a look in a sentence, and asks whether every value finds exactly one row', async () => {
    const relations = ran(['lead_source'], [['lead_source', SOURCES, 'look']], { params: { lists: { lead_source: 'r8' } } });
    // Set on both fields, it ran on lead_source alone: lead_channel has no list (DEC-ED-60).
    const view = viewOf({ relationshipsHold: relations }, RELATED);
    (view.probes.find((one) => one.key === 'relationshipsHold') as ProbeView).fields = ['lead_source', 'lead_channel'];
    show(view, { probe: 'relationshipsHold', lists: { fields: [{ ...(LISTS.fields[0] as RelationshipListsAnswer['fields'][number]), chosen: 'r8' }, LISTS.fields[1] as RelationshipListsAnswer['fields'][number]] } });
    const card = await screen.findByRole('article', { name: 'lead_source' });
    expect(card.textContent).toContain('Many to one');
    expect(card.textContent).toContain('Does every value find exactly one row?');
    expect(card.querySelector('svg')).toBeTruthy();
    expect(line().querySelector('.conclusion')?.textContent).toBe(
      '2 values find no row in Lead sources, on 130 rows (0.8%). The other 16,094 rows each find their one row, so a join doubles nothing. 8 of the 20 values in Lead sources are never pointed at.',
    );
    // A field without a list stays out, not covered, and the EDA-Probe incomplete.
    expect(line().textContent).toContain('The EDA-Probe stays incomplete while lead_channel is not covered.');
    expect(row('lead_channel').textContent).toContain('Nothing to match against: no Resource you may see lists leadChannel.');
    expect(within(row('lead_channel')).queryByRole('article')).toBeNull();
  });
});

describe('the card of a result, on its own (DEC-UX-382, OP-ED-12)', () => {
  const resultOf = (run: RunView, subject: string) => run.results.find((result) => result.subject === subject) as ResultView;

  it('draws from a run alone, without the page, its form or its route, and asks no reading without a way to keep one', () => {
    render(EdaResult, { probe: 'nullsPerKeyField', result: resultOf(NULLS, 'lead_channel'), run: NULLS, resource: WEEKLY });
    const card = within(screen.getByRole('article', { name: 'lead_channel' }));
    expect(document.querySelector('.conclusion')?.textContent).toBe('lead_channel is empty on 12% of rows.');
    expect(card.getAllByRole('row').map((one) => one.textContent)).toEqual(['Rows16,224', 'Empty1,947', 'Share empty12%']);
    expect(card.queryByRole('group', { name: /Your reading/ })).toBeNull();
    expect(card.queryByText('Nothing to read.')).toBeNull();
    // The whole table: no line on the rows it ran on.
    expect(screen.queryByText(/On the rows where/)).toBeNull();
    cleanup();

    // Every EDA-Probe that runs draws the same way, here Volume over time with its blocks of days.
    render(EdaResult, { probe: 'volumeOverTime', result: resultOf(VOLUME, 'week_start'), run: VOLUME, resource: WEEKLY });
    expect(within(screen.getByRole('article', { name: 'week_start' })).getByRole('img', { name: 'The volume per 7 days by week_start' })).toBeTruthy();
  });

  it('gives a reading chosen in its foot to whoever shows it', async () => {
    const onchoose = vi.fn();
    render(EdaResult, { probe: 'nullsPerKeyField', result: resultOf(NULLS, 'lead_channel'), run: NULLS, resource: WEEKLY, onchoose });
    await fireEvent.click(within(screen.getByRole('group', { name: 'Your reading of lead_channel' })).getByRole('button', { name: 'A problem…' }));
    expect(onchoose).toHaveBeenCalledWith('problem');
    cleanup();
    render(EdaResult, { probe: 'nullsPerKeyField', result: resultOf(NULLS, 'week_start'), run: NULLS, resource: WEEKLY, onchoose });
    expect(screen.getByText('Nothing to read.')).toBeTruthy();
    expect(screen.queryByRole('group')).toBeNull();
  });

  it('names the rows of a selection above the result, in words, the fields as names', () => {
    const line = () => screen.getByText(/^On the rows where/).closest('p') as HTMLElement;
    const channel = resultOf(DISGUISED, 'lead_channel');
    render(EdaResult, { probe: 'disguisedNulls', result: channel, run: { ...DISGUISED, selection: { where: [{ kind: 'saysNothing', field: 'lead_channel' }] } }, resource: WEEKLY });
    expect(line().textContent?.trim()).toBe('On the rows where lead_channel says nothing');
    expect([...line().querySelectorAll('.mono')].map((name) => name.textContent)).toEqual(['lead_channel']);
    cleanup();

    // A selection given apart from the run says which rows; a value, a range of days and a number from a bound.
    render(EdaResult, {
      probe: 'disguisedNulls',
      result: channel,
      run: DISGUISED,
      resource: WEEKLY,
      selection: {
        where: [
          { kind: 'equals', field: 'lead_source', value: 'app' },
          { kind: 'range', field: 'week_start', from: '2024-01-01', before: '2025-01-06' },
          { kind: 'range', field: 'lead_count', from: 10 },
        ],
      },
    });
    expect(line().textContent?.trim()).toBe('On the rows where lead_source is app and week_start is on or after 1 Jan 2024 and before 6 Jan 2025 and lead_count is at least 10');
    cleanup();

    // No condition is the whole table.
    render(EdaResult, { probe: 'disguisedNulls', result: channel, run: DISGUISED, resource: WEEKLY, selection: { where: [] } });
    expect(screen.queryByText(/On the rows where/)).toBeNull();
    cleanup();

    setLanguage('nl');
    try {
      render(EdaResult, { probe: 'disguisedNulls', result: channel, run: { ...DISGUISED, selection: { where: [{ kind: 'saysNothing', field: 'lead_channel' }, { kind: 'range', field: 'week_start', before: '2025-01-06' }] } }, resource: WEEKLY });
      expect(screen.getByText(/^Op de rijen waar/).closest('p')?.textContent?.trim()).toBe('Op de rijen waar lead_channel niets zegt en week_start vóór 6 jan 2025 valt');
    } finally {
      setLanguage('en');
    }
  });
});

describe('Disguised nulls (DEC-ED-35)', () => {
  /** What it looks for in a field, on the grey of its row: the list of its kind. */
  const lookFor = (field: string) => within(document.querySelector(`section.row[aria-label="${field}"] .settings`) as HTMLElement);
  const chipsOf = (field: string) => [...(document.querySelector(`section.row[aria-label="${field}"] .settings`) as HTMLElement).querySelectorAll('.lk')].map((chip) => chip.textContent?.trim());

  it('says what it does, is set on every Key Field, and shows on the grey of each row what it looks for in its kind', async () => {
    show(viewOf({ grainHolds: GRAIN_HOLDS }), { probe: 'disguisedNulls' });
    expect(await screen.findByRole('heading', { level: 2, name: 'Disguised nulls' })).toBeTruthy();
    expect(screen.getByText('Gaps · one column · needed for 4 · Explored')).toBeTruthy();
    const drawing = screen.getByRole('img', { name: 'Disguised nulls, drawn on a small table' });
    expect(within(drawing).getByText('filled, but with nothing in it')).toBeTruthy();
    expect(within(drawing).getByText('n/a')).toBeTruthy();
    // A date field of the drawing shows a date that says nothing.
    expect(within(drawing).queryAllByText(/^(1900-01-01|9999-12-31|unknown)$/).length).toBeGreaterThan(0);
    expect(screen.getByText(/^It counts, per field, the rows that say nothing/)).toBeTruthy();
    expect([...document.querySelectorAll('section.row')].map((row) => row.getAttribute('aria-label'))).toEqual(['week_start', 'lead_source', 'lead_count', 'lead_channel']);
    expect(screen.getByText('All its Key Fields, as Nulls per Key Field; any other field can be added.')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Add a field/ })).toBeTruthy();
    // What it looks for, Data Hub's list for the kind of each field.
    expect(lookFor('lead_source').getByText('Looks for, in a text')).toBeTruthy();
    expect(chipsOf('lead_source')).toEqual(['empty text', 'only spaces', 'n/a', 'na', 'null', 'none', 'unknown', 'onbekend', '-', '?', 'tbd']);
    expect(lookFor('week_start').getByText('Looks for, in a date')).toBeTruthy();
    expect(chipsOf('week_start')).toEqual(['1900-01-01', '1970-01-01', '0001-01-01', '9999-12-31']);
    expect(lookFor('lead_count').getByText('Looks for, in a number')).toBeTruthy();
    expect(chipsOf('lead_count')).toEqual(['-1', '999…9']);
    expect(lookFor('lead_source').getByRole('button', { name: /Add a value/ })).toBeTruthy();
    expect(lookFor('week_start').getByRole('button', { name: /Add a date/ })).toBeTruthy();
    expect(lookFor('lead_count').getByRole('button', { name: /Add a number/ })).toBeTruthy();
    // The empty text and only spaces always count: they cannot be taken out.
    expect(lookFor('lead_source').queryByRole('button', { name: 'Take out empty text' })).toBeNull();
    expect(lookFor('lead_source').getByText('The same list for every text of this EDA; change it here or on any of them.')).toBeTruthy();
    expect(screen.getByText(/Only the empty values, apart: Nulls per Key Field\. One value written two ways/)).toBeTruthy();
  });

  it('runs with Data Hub\'s lists as they are, and sends the lists with the next run once they change, the same for every field of a kind (DEC-ED-35)', async () => {
    const ran = viewOf({ grainHolds: GRAIN_HOLDS, disguisedNulls: DISGUISED });
    const { client } = show(viewOf({ grainHolds: GRAIN_HOLDS }), { probe: 'disguisedNulls', answers: [{ state: 'ran', eda: ran }, { state: 'ran', eda: ran }] });
    await fireEvent.click(await screen.findByRole('button', { name: /^Run$/ }));
    expect(client.run).toHaveBeenLastCalledWith('r2', 'disguisedNulls', { fields: ['week_start', 'lead_source', 'lead_count', 'lead_channel'] });
    await screen.findAllByRole('article');
    // Take out a value that is real here, add one this table uses; one already there, whatever its capitals, is not added twice.
    await fireEvent.click(lookFor('lead_source').getByRole('button', { name: 'Take out n/a' }));
    await fireEvent.click(lookFor('lead_source').getByRole('button', { name: /Add a value/ }));
    const text = lookFor('lead_source').getByRole('textbox', { name: 'A value that says nothing' });
    await fireEvent.input(text, { target: { value: ' leeg ' } });
    await fireEvent.keyDown(text, { key: 'Enter' });
    await fireEvent.input(text, { target: { value: 'UNKNOWN' } });
    await fireEvent.keyDown(text, { key: 'Enter' });
    await fireEvent.keyDown(text, { key: 'Escape' });
    expect(chipsOf('lead_source')).toEqual(['empty text', 'only spaces', 'na', 'null', 'none', 'unknown', 'onbekend', '-', '?', 'tbd', 'leeg']);
    // The same list on every text of this EDA.
    expect(chipsOf('lead_channel')).toEqual(chipsOf('lead_source'));
    await fireEvent.click(lookFor('week_start').getByRole('button', { name: 'Take out 1970-01-01' }));
    // 0 never says nothing; -99 is added on leaving the field.
    await fireEvent.click(lookFor('lead_count').getByRole('button', { name: /Add a number/ }));
    const typed = lookFor('lead_count').getByRole('spinbutton', { name: 'A number that says nothing' });
    await fireEvent.input(typed, { target: { value: '0' } });
    await fireEvent.keyDown(typed, { key: 'Enter' });
    expect(lookFor('lead_count').getByRole('status').textContent).toBe('0 never says nothing: a zero is a value.');
    await fireEvent.input(typed, { target: { value: '-99' } });
    await fireEvent.blur(typed);
    await fireEvent.click(lookFor('lead_count').getByRole('button', { name: 'Take out 999…9' }));
    expect(chipsOf('lead_count')).toEqual(['-1', '-99', '999…9']);
    expect(lookFor('lead_count').getByRole('button', { name: 'Look for nines only again' })).toBeTruthy();
    await fireEvent.click(screen.getByRole('button', { name: /Run again/ }));
    expect(client.run).toHaveBeenLastCalledWith('r2', 'disguisedNulls', {
      fields: ['week_start', 'lead_source', 'lead_count', 'lead_channel'],
      params: { lists: { text: ['na', 'null', 'none', 'unknown', 'onbekend', '-', '?', 'tbd', 'leeg'], date: ['1900-01-01', '0001-01-01', '9999-12-31'], number: [-1, -99], ninesOnly: false } },
    });
  });

  it('starts from the lists kept with the EDA, and sends them again with every run', async () => {
    const lists = { text: ['n/a'], date: [], number: [-1], ninesOnly: false };
    const view = viewOf({ disguisedNulls: { ...DISGUISED, params: { lists } } });
    const { client } = show(view, { probe: 'disguisedNulls', answers: [{ state: 'ran', eda: view }] });
    await screen.findAllByRole('article');
    expect(chipsOf('lead_source')).toEqual(['empty text', 'only spaces', 'n/a']);
    expect(chipsOf('week_start')).toEqual([]);
    await fireEvent.click(screen.getByRole('button', { name: /Run again/ }));
    expect(client.run).toHaveBeenLastCalledWith('r2', 'disguisedNulls', { fields: DISGUISED.fields, params: { lists } });
  });

  it('shows a card per field: what says nothing with its rows, how many rows say nothing, and its reading', async () => {
    const { client } = show(viewOf({ disguisedNulls: DISGUISED }), { probe: 'disguisedNulls' });
    await screen.findAllByRole('article');
    expect(within(line()).getByText('Look at this')).toBeTruthy();
    expect(line().querySelector('.conclusion')?.textContent).toBe(
      'lead_source says nothing on 182 rows, though its role, grouped by, needs a real value on every row. In lead_channel, 16% of rows say nothing, null the most. week_start, lead_count always say something.',
    );
    const card = (field: string) => screen.getByRole('article', { name: field });
    const values = (field: string) => [...card(field).querySelectorAll('.value')].map((value) => [value.firstElementChild?.textContent, value.querySelector('small')?.textContent]);
    // The values found with their rows, null first, the empty text in words.
    expect(values('lead_channel')).toEqual([
      ['null', '1,947'],
      ['unknown', '412'],
      ['n/a', '211'],
      ['empty text', '38'],
    ]);
    expect(card('lead_channel').querySelector('.value .word')?.textContent).toBe('null');
    expect(within(card('lead_channel')).getAllByRole('row').map((one) => one.textContent)).toEqual(['Rows16,224', 'Says nothing2,608', 'Share16%', 'No value1,947', 'A value that says nothing661']);
    expect(within(card('lead_channel')).getByRole('img', { name: '16% says nothing' })).toBeTruthy();
    expect(within(row('lead_channel')).getByText('For you to judge')).toBeTruthy();
    // A field with a role reads look at this, as Nulls per Key Field does (DEC-ED-22).
    expect(values('lead_source')).toEqual([
      ['null', '130'],
      ['unknown', '52'],
    ]);
    expect(card('lead_source').textContent).toContain('1.1%');
    expect(within(row('lead_source')).getByText('Look at this')).toBeTruthy();
    expect(card('lead_source').querySelector('.conclusion')?.textContent).toContain('its role, grouped by, needs a real value');
    // Every row says something: as expected, and nothing to read.
    expect(values('week_start')).toEqual([]);
    expect(card('week_start').textContent).toContain('none found');
    expect(card('week_start').querySelector('.conclusion')?.textContent).toBe('week_start always says something.');
    expect(card('week_start').textContent).toContain('Nothing to read.');
    expect(within(card('week_start')).queryByRole('group')).toBeNull();
    const reading = within(within(card('lead_channel')).getByRole('group', { name: 'Your reading of lead_channel' }));
    await fireEvent.click(reading.getByRole('button', { name: 'Known…' }));
    expect(client.read).toHaveBeenCalledWith('r2', 'disguisedNulls', 'lead_channel', 'known');
    cleanup();

    setLanguage('nl');
    try {
      show(viewOf({ disguisedNulls: DISGUISED }), { probe: 'disguisedNulls' });
      const channel = await screen.findByRole('article', { name: 'lead_channel' });
      expect([...channel.querySelectorAll('.value')].map((value) => [value.firstElementChild?.textContent, value.querySelector('small')?.textContent])[0]).toEqual(['geen waarde', '1.947']);
      expect(channel.textContent).toContain('2.608');
      expect(line().querySelector('.conclusion')?.textContent).toContain('In lead_channel zegt 16% van de rijen niets, geen waarde het meest.');
    } finally {
      setLanguage('en');
    }
  });

  it('shows on its card how many fields say nothing, the values found written dashed in its drawing', async () => {
    show(viewOf({ grainHolds: GRAIN_HOLDS, disguisedNulls: DISGUISED }));
    await screen.findByRole('heading', { level: 1, name: 'Weekly lead volume' });
    const card = within(step('Gaps').getByRole('article', { name: 'Disguised nulls' }));
    expect(card.getByText('Look at this')).toBeTruthy();
    expect(card.getByRole('paragraph').textContent).toBe('2 fields say nothing on some rows: lead_channel the most, 16% of its rows.');
    const drawing = within(card.getByRole('img', { name: 'Disguised nulls' }));
    expect(drawing.getByText('2 fields with rows that say nothing')).toBeTruthy();
    expect(drawing.getAllByText('unknown').length).toBeGreaterThan(0);
    expect(drawing.getByText('n/a')).toBeTruthy();
    expect(card.getByRole('link', { name: 'Disguised nulls' }).getAttribute('href')).toBe('/eda/r2/probes/disguisedNulls');
    cleanup();

    const clean = ran(DISGUISED.fields, DISGUISED.fields.map((field) => [field, { rows: 16224, saysNothing: 0, nulls: 0, found: [], role: null }, 'expected']));
    show(viewOf({ disguisedNulls: clean }));
    await screen.findByRole('heading', { level: 1, name: 'Weekly lead volume' });
    const quiet = within(step('Gaps').getByRole('article', { name: 'Disguised nulls' }));
    expect(quiet.getByRole('paragraph').textContent).toBe('Every row says something in all 4 fields.');
    expect(quiet.getByText('every value says something')).toBeTruthy();
  });
});

describe('Impossible values (FR-ED-25)', () => {
  /** The rules of a field on the grey of its row. */
  const grey = (field: string) => within(document.querySelector(`section.row[aria-label="${field}"] .settings`) as HTMLElement);
  const runButton = () => screen.getByRole('button', { name: /^Run( again)?$/ }) as HTMLButtonElement;
  const RULES = IMPOSSIBLE.params.rules as Record<string, unknown>;

  it('is set on the Key Fields that are not mapped, with the rules Data Hub fills in, and waits while a text has none (DEC-ED-28, DEC-ED-30)', async () => {
    const { client } = show(viewOf({ grainHolds: GRAIN_HOLDS }), { probe: 'impossibleValues', values: [CHANNELS] });
    expect(await screen.findByRole('heading', { level: 2, name: 'Impossible values' })).toBeTruthy();
    expect(screen.getByText(/^It checks every value against what can be true for its field/)).toBeTruthy();
    expect(rowNames()).toEqual(['week_start', 'lead_count', 'lead_channel']);
    // A date: not in the future and, as the period, a Monday, ticked with their why; not before a date, the Owner's, unticked.
    expect((grey('week_start').getByRole('checkbox', { name: 'Not in the future' }) as HTMLInputElement).checked).toBe(true);
    expect((grey('week_start').getByRole('checkbox', { name: 'A Monday' }) as HTMLInputElement).checked).toBe(true);
    expect(grey('week_start').getByText('Filled in: its period is a week, Monday to Sunday.')).toBeTruthy();
    expect((grey('week_start').getByRole('checkbox', { name: 'Not before' }) as HTMLInputElement).checked).toBe(false);
    expect((grey('lead_count').getByRole('checkbox', { name: 'Not negative' }) as HTMLInputElement).checked).toBe(true);
    expect(grey('lead_count').getByText('Filled in: it adds up, so it counts.')).toBeTruthy();
    expect(grey('lead_count').getByRole('textbox', { name: 'The number of Not above' })).toBeTruthy();
    // A text: the values Data Hub found, the most first, with their share, to tick; Run waits for it.
    expect(client.values).toHaveBeenCalledWith('r2', 'lead_channel', false);
    await waitFor(() => expect(grey('lead_channel').getAllByRole('checkbox').map((box) => box.parentElement?.textContent?.replace(/\s+/g, ' ').trim())).toEqual(['web 63%', 'app 28%', 'partner 8.7%', 'tv 38 rows']));
    expect(document.querySelector('section.row[aria-label="lead_channel"] .needs')?.textContent).toBe('Tick the values lead_channel can have, or add Any value can be true. Run waits for it.');
    expect(runButton().disabled).toBe(true);
    expect(line().textContent).toContain('It waits until every field has a rule: lead_channel.');
  });

  it('asks to approve a look-up of the values of a text above what runs freely', async () => {
    const { client } = show(viewOf({ grainHolds: GRAIN_HOLDS }), { probe: 'impossibleValues', values: [{ state: 'approve', bytes: 300_000_000 }, CHANNELS] });
    await screen.findByRole('heading', { level: 2, name: 'Impossible values' });
    expect(await grey('lead_channel').findByText(/^Looking up its values reads 300 MB/)).toBeTruthy();
    await fireEvent.click(grey('lead_channel').getByRole('button', { name: /Approve/ }));
    expect(client.values).toHaveBeenLastCalledWith('r2', 'lead_channel', true);
    expect(await grey('lead_channel').findByRole('checkbox', { name: /web/ })).toBeTruthy();
  });

  it('runs once the values of a text are ticked, with the rules of every field, and says which fields eda still waits for (DEC-ED-30)', async () => {
    const ran = viewOf({ grainHolds: GRAIN_HOLDS, impossibleValues: IMPOSSIBLE });
    const { client } = show(viewOf({ grainHolds: GRAIN_HOLDS }), { probe: 'impossibleValues', values: [CHANNELS], answers: [{ state: 'needsRule', fields: ['lead_channel'] }, { state: 'ran', eda: ran }] });
    await screen.findByRole('heading', { level: 2, name: 'Impossible values' });
    for (const value of ['web', 'app', 'partner']) await fireEvent.click(await grey('lead_channel').findByRole('checkbox', { name: new RegExp(`^${value}`) }));
    expect(runButton().disabled).toBe(false);
    await fireEvent.click(runButton());
    expect(client.run).toHaveBeenLastCalledWith('r2', 'impossibleValues', {
      fields: ['week_start', 'lead_count', 'lead_channel'],
      params: { rules: { week_start: RULES.week_start, lead_count: [{ by: 'dataHub', kind: 'notNegative' }], lead_channel: RULES.lead_channel } },
    });
    expect((await screen.findByRole('alert')).textContent).toBe('It did not run: it waits for a rule on lead_channel.');
    await fireEvent.click(runButton());
    expect(await screen.findByRole('article', { name: 'week_start' })).toBeTruthy();
  });

  it('adds a rule with a condition in the window of a rule, kept on the row until Run again (DEC-ED-49)', async () => {
    const view = viewOf({ grainHolds: GRAIN_HOLDS, impossibleValues: IMPOSSIBLE });
    const { client } = show(view, { probe: 'impossibleValues', answers: [{ state: 'ran', eda: view }] });
    await screen.findAllByRole('article');
    // The rule of the Owner kept with the EDA, with its condition.
    expect(grey('lead_count').getByText('Not zero')).toBeTruthy();
    expect(grey('lead_count').getByText('unless')).toBeTruthy();
    await fireEvent.click(grey('lead_count').getByRole('button', { name: 'Add a rule' }));
    const window = within(screen.getByRole('dialog', { name: /New rule/ }));
    expect(window.getByText('Rule of lead_count · Impossible values')).toBeTruthy();
    // Those in its list already are marked and cannot be chosen.
    expect((window.getByRole('radio', { name: /Not negative/ }) as HTMLButtonElement).disabled).toBe(true);
    expect((window.getByRole('radio', { name: /Not zero/ }) as HTMLButtonElement).disabled).toBe(true);
    await fireEvent.click(window.getByRole('radio', { name: /Not below/ }));
    await fireEvent.input(window.getByRole('textbox', { name: 'Number' }), { target: { value: '5' } });
    await fireEvent.click(within(window.getByRole('radiogroup', { name: 'Condition' })).getAllByRole('radio')[1] as HTMLElement);
    await fireEvent.change(window.getByRole('combobox', { name: 'Unless or only when' }), { target: { value: 'onlyWhen' } });
    await fireEvent.change(window.getByRole('combobox', { name: 'The field' }), { target: { value: 'lead_source' } });
    await fireEvent.input(window.getByRole('combobox', { name: 'The value' }), { target: { value: 'partner' } });
    expect(document.querySelector('.reads')?.textContent).toBe('Not below 5, only when lead_source is partner.');
    await fireEvent.click(window.getByRole('button', { name: 'Add the rule' }));
    expect(screen.queryByRole('dialog', { name: /New rule/ })).toBeNull();
    expect(grey('lead_count').getByText('Not below 5')).toBeTruthy();
    expect(line().textContent).toContain('The rules changed on lead_count run with Run again.');
    await fireEvent.click(runButton());
    expect(client.run).toHaveBeenLastCalledWith('r2', 'impossibleValues', {
      fields: IMPOSSIBLE.fields,
      params: { rules: { ...RULES, lead_count: [...(RULES.lead_count as unknown[]).slice(0, 1), { by: 'owner', condition: { kind: 'onlyWhen', field: 'lead_source', value: 'partner' }, kind: 'notBelow', number: 5 }, ...(RULES.lead_count as unknown[]).slice(1)] } },
    });
  });

  it('gives a text Any value can be true with the why of the Owner, as its only rule, and runs on it (DEC-ED-57)', async () => {
    const { client } = show(viewOf({ grainHolds: GRAIN_HOLDS }), { probe: 'impossibleValues', values: [CHANNELS] });
    await screen.findByRole('heading', { level: 2, name: 'Impossible values' });
    await grey('lead_channel').findByRole('checkbox', { name: /^web/ });
    await fireEvent.click(grey('lead_channel').getByRole('button', { name: 'Add a rule' }));
    const window = within(screen.getByRole('dialog', { name: /New rule/ }));
    expect(window.getByRole('radio', { name: /Any value can be true/ }).getAttribute('aria-checked')).toBe('true');
    // No condition: it breaks nothing.
    expect(window.queryByRole('radiogroup', { name: 'Condition' })).toBeNull();
    const add = window.getByRole('button', { name: 'Add the rule' }) as HTMLButtonElement;
    expect(add.disabled).toBe(true);
    await fireEvent.input(window.getByRole('textbox', { name: 'Why' }), { target: { value: ' free text of the form ' } });
    expect(document.querySelector('.reads')?.textContent).toBe('Any value can be true.');
    await fireEvent.click(add);
    // On the grey: the rule with its why, its values no longer to tick, and Run no longer waits.
    expect(grey('lead_channel').getByText('Any value can be true')).toBeTruthy();
    expect(grey('lead_channel').getByText('free text of the form')).toBeTruthy();
    expect(grey('lead_channel').queryByRole('checkbox', { name: /^web/ })).toBeNull();
    expect(grey('lead_channel').queryByRole('button', { name: 'Add a rule' })).toBeNull();
    await fireEvent.click(runButton());
    expect(client.run).toHaveBeenLastCalledWith('r2', 'impossibleValues', {
      fields: ['week_start', 'lead_count', 'lead_channel'],
      params: { rules: { week_start: RULES.week_start, lead_count: [{ by: 'dataHub', kind: 'notNegative' }], lead_channel: [{ by: 'owner', kind: 'anyValue', why: 'free text of the form' }] } },
    });
  });

  it('offers Any value can be true only on a text without ticked values', async () => {
    show(viewOf({ grainHolds: GRAIN_HOLDS }), { probe: 'impossibleValues', values: [CHANNELS] });
    await screen.findByRole('heading', { level: 2, name: 'Impossible values' });
    await fireEvent.click(await grey('lead_channel').findByRole('checkbox', { name: /^web/ }));
    await fireEvent.click(grey('lead_channel').getByRole('button', { name: 'Add a rule' }));
    const any = within(screen.getByRole('dialog', { name: /New rule/ })).getByRole('radio', { name: /Any value can be true/ }) as HTMLButtonElement;
    expect(any.disabled).toBe(true);
    expect(any.title).toBe('Only as its only rule: untick its values first.');
  });

  it('shows a card per field as the prototype does: its chart, the rows as an example or where they lie, its numbers, its conclusion and its question (DEC-ED-45)', async () => {
    const onquery = vi.fn(async () => {});
    show(viewOf({ grainHolds: GRAIN_HOLDS, impossibleValues: IMPOSSIBLE }), { probe: 'impossibleValues', onquery });
    await screen.findAllByRole('article');
    expect(line().querySelector('.conclusion')?.textContent).toBe('2 of its 3 fields have impossible values: a week that has not begun yet in week_start, and tv in lead_channel. lead_count is as expected.');
    const card = (field: string) => screen.getByRole('article', { name: field });
    const numbers = (field: string) => within(card(field)).getAllByRole('row').map((one) => one.textContent);
    const text = (field: string, selector: string) => card(field).querySelector(selector)?.textContent?.replace(/\s+/g, ' ').trim();
    // A period date: its weeks, those after today and their rows, the rule kept, the first and the last week; the last without its year in the year it is now.
    expect(numbers('week_start').map((one) => one?.replace(/^Last week7 Dec( 2026)?$/, 'Last week7 Dec'))).toEqual(['Weeks310', 'After today1', 'Rows in it3', 'Not on a Monday0', 'First week4 Jan 2021', 'Last week7 Dec']);
    expect(numbers('lead_count')).toEqual(['Rows16,224', 'Below 00', 'Zerounless lead_source is partner0', 'Lowest0', 'Median41', 'Highest412']);
    expect(numbers('lead_channel')).toEqual(['Values found4', 'It may have3', 'Not one of themtv', 'Rows with tv4', 'Empty1,947 · in Nulls']);
    // The charts: the rows per week against today, the rows per bin with the median, the share of each value.
    expect(within(card('week_start')).getByRole('img', { name: /^week_start from 4 Jan 2021 to 7 Dec( 2026)?, against today$/ }).textContent).toContain('not begun yet');
    const histogram = within(card('lead_count')).getByRole('img', { name: 'lead_count from 0 to 412' });
    expect(histogram.querySelectorAll('.bin')).toHaveLength(9);
    expect(histogram.textContent).toContain('median 41');
    expect(histogram.textContent).toContain('none');
    expect(within(card('lead_channel')).getByRole('img', { name: /^The share of each value of lead_channel/ })).toBeTruthy();
    // Under the chart: the rows as an example where the date is the field itself, else where they lie.
    const under = (field: string) => [text(field, '.ex .meta'), text(field, '.ex')?.replace(text(field, '.ex .meta') ?? '', '').trim()];
    expect(under('week_start')).toEqual(['The rows', '2026-12-07 · partner · app · 3 rows']);
    expect(under('lead_channel')).toEqual(['Where', 'lead_channel tv on 4 rows, all lead_source partner, weeks of September 2026']);
    expect(card('lead_count').querySelector('.ex')).toBeNull();
    // The conclusion of each field, and its question specific to what breaks.
    expect(text('week_start', '.conclusion')).toBe('1 week starts after today: 2026-12-07, on 3 rows, all lead_source partner. Every week starts on a Monday.');
    expect(text('lead_channel', '.conclusion')).toBe('4 rows have tv, which is not one of its values: all lead_source partner, in weeks of September 2026.');
    expect(text('lead_count', '.conclusion')).toBe('No count below 0. Not zero, unless lead_source is partner: no row breaks it. The lowest is 0, the highest 412. Whether 412 can be, only you can say, with Not above.');
    expect(card('week_start').textContent).toContain('A week that has not begun yet. What is it?');
    expect(card('lead_channel').textContent).toContain('tv is not one of its values. What is it?');
    expect(card('lead_count').textContent).toContain('Nothing to read.');
    expect(within(row('week_start')).getByText('Look at this')).toBeTruthy();
    await fireEvent.click(within(card('lead_channel')).getByRole('button', { name: 'tv · 4 rows' }));
    const pop = within(screen.getByRole('dialog', { name: 'tv · 4 rows' }));
    await fireEvent.click(pop.getByRole('button', { name: /Open in Query/ }));
    expect(onquery).toHaveBeenCalledWith('impossibleValues', expect.objectContaining({ finding: { label: 'lead_channel is tv', selection: { where: [{ kind: 'equals', field: 'lead_channel', value: 'tv' }] } } }));
  });

  it('says on the card of a field no rule limits only that, with the why of the Owner (DEC-ED-57)', async () => {
    const free: ImpossibleRule = { by: 'owner', kind: 'anyValue', why: 'free text of the form' };
    const channel: ImpossibleResult = { kind: 'text', rows: 16224, filled: 14277, broken: 0, rules: [{ rule: free, broken: 0 }], breaking: [], dates: null, numbers: null, texts: null, where: null, role: null };
    const run = { ...IMPOSSIBLE, params: { rules: { ...RULES, lead_channel: [free] } }, results: IMPOSSIBLE.results.map((one) => (one.subject === 'lead_channel' ? { ...one, data: channel, reading: 'expected' as const } : one)) };
    show(viewOf({ impossibleValues: run }), { probe: 'impossibleValues' });
    const card = await screen.findByRole('article', { name: 'lead_channel' });
    expect(within(card).getByText('free text of the form')).toBeTruthy();
    expect(within(card).getAllByRole('row').map((one) => one.textContent)).toEqual(['Rows16,224', 'Empty1,947 · in Nulls']);
    expect(card.querySelector('.conclusion')?.textContent).toBe('No rule limits it: any value can be true.');
    expect(line().querySelector('.conclusion')?.textContent).toContain('No rule limits lead_channel: any value can be true.');
  });

  it('shows on its card how many fields have impossible values, the breaking values written in its drawing', async () => {
    show(viewOf({ grainHolds: GRAIN_HOLDS, impossibleValues: IMPOSSIBLE }));
    await screen.findByRole('heading', { level: 1, name: 'Weekly lead volume' });
    const card = within(step('Correctness').getByRole('article', { name: 'Impossible values' }));
    expect(card.getByRole('paragraph').textContent).toBe('2 fields have impossible values: lead_channel the most, on 4 rows.');
    expect(within(card.getByRole('img', { name: 'Impossible values' })).getByText('2 fields with impossible values')).toBeTruthy();
  });
});
