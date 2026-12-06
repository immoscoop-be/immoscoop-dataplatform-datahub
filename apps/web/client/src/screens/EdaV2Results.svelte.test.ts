import { addDays, type DateRangeV2, type VolumeV2 } from '@datahub/contracts/eda';
import type { Note } from '@datahub/contracts/notes';
import { TOKENS_CSS } from '@datahub/ui/foundations/testing.js';
import { addTexts, setLanguage } from '@datahub/ui/foundations/texts.svelte.js';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { tick } from 'svelte';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { msOf } from '../lib/edaV2Results.js';
import { TEXTS } from '../texts/index.js';
import EdaDateRangeV2 from './EdaDateRangeV2.svelte';
import EdaVolumeV2 from './EdaVolumeV2.svelte';

// The results of Volume over time and Date range on the page of a cell in edaV2 (DEC-ED-81 to DEC-ED-94), as drawn in
// docs/design/screens/edav2-volume.js and edav2-daterange.js. ECharts is stood in for, as jsdom lays out nothing: the
// tests read the option each chart is given and play its brush, its zoom and a click on it.

type Handler = (event: unknown) => void;
const { charts, init } = vi.hoisted(() => {
  class StandIn {
    readonly options: Record<string, unknown>[] = [];
    readonly actions: Record<string, unknown>[] = [];
    readonly handlers = new Map<string, Handler>();
    readonly zr = new Map<string, Handler>();
    /** Where on the time axis a click lands. */
    at = 0;
    zoom: { startValue?: number; endValue?: number } = {};
    setOption(option: Record<string, unknown>) {
      this.options.push(option);
    }
    setTheme() {}
    on(name: string, handler: Handler) {
      this.handlers.set(name, handler);
    }
    getZr() {
      return { on: (name: string, handler: Handler) => this.zr.set(name, handler) };
    }
    dispatchAction(action: Record<string, unknown>) {
      this.actions.push(action);
      if (action.type === 'dataZoom') this.zoom = { startValue: action.startValue as number, endValue: action.endValue as number };
    }
    getOption() {
      return { dataZoom: [this.zoom] };
    }
    containPixel() {
      return true;
    }
    convertFromPixel() {
      return this.at;
    }
    resize() {}
    dispose() {}
  }
  const charts: StandIn[] = [];
  return { charts, init: () => charts[charts.push(new StandIn()) - 1] };
});
vi.mock('@datahub/ui/primitives/echarts.js', () => ({ init, localeOf: (language: string) => (language === 'nl' ? 'NL' : 'EN') }));

// The theme of a chart is read from the tokens of the page.
let style: HTMLStyleElement;
beforeAll(() => addTexts(TEXTS));
beforeEach(() => {
  charts.length = 0;
  setLanguage('en');
  style = document.head.appendChild(document.createElement('style'));
  style.textContent = TOKENS_CSS;
});
afterEach(() => {
  cleanup();
  style.remove();
  setLanguage('en');
});

/** The chart drawn, once ECharts has loaded and its first option is set. */
async function drawn() {
  await waitFor(() => expect(charts.at(-1)?.options.length).toBeGreaterThan(0));
  return charts.at(-1)!;
}
type Series = { id: string; data: unknown[]; markLine?: { data: { xAxis: number; label: { formatter: string } }[] }; markArea?: { data: { name?: string; xAxis: number }[][] } };
const seriesOf = (option: Record<string, unknown>) => option.series as Series[];
const text = (element: Element | null) => element?.textContent?.replace(/\s+/g, ' ').trim();

const TODAY = '2026-12-05';
const DAYS = Array.from({ length: 34 }, (_, index) => addDays('2026-11-02', index)).map((start) => ({ start, rows: start === '2026-11-10' ? 0 : 10 }));
const VOLUME: VolumeV2 = {
  unit: 'day',
  periods: DAYS,
  empty: ['2026-11-10'],
  current: TODAY,
  units: [],
  today: TODAY,
  usual: { p25: 9.6, p75: 10.4 },
  numbers: [
    { days: 1, blocks: 33, average: 9.7, sd: 1.7, p25: 10, median: 10, p75: 10 },
    { days: 7, blocks: 4, average: 67.5, sd: 5, p25: 67.5, median: 70, p75: 70 },
  ],
  strange: [
    { kind: 'none', from: '2026-11-10', until: '2026-11-10', days: 1, rows: 0, usual: { p25: 10, median: 10, p75: 10 }, score: 4 },
    { kind: 'higher', from: '2026-11-20', until: '2026-11-21', days: 2, rows: 40, usual: { p25: 10, median: 10, p75: 10 }, score: 2 },
  ],
};
const FIELDS = [
  { name: 'created_at', type: 'TIMESTAMP' },
  { name: 'week_start', type: 'DATE' },
];

describe('Volume over time on the page of its cell (DEC-ED-81 to DEC-ED-86)', () => {
  it('says what it found, draws the rows per day with the zoom chart, and lists its common numbers and strange cases', async () => {
    render(EdaVolumeV2, { result: VOLUME, field: 'created_at', fields: FIELDS });
    expect(text(document.querySelector('.says'))).toBe('34 days from 2 Nov 2026 to today, 1 without rows: 2026-11-10. A day usually has 10 to 10 rows. 2 strange cases: days or periods outside the days around them.'.replace('2026-11-10', '10 Nov 2026'));
    const chart = await drawn();
    const option = chart.options[0]!;
    const [rows, tail] = seriesOf(option);
    // Today is not complete: its point is the dashed tail from yesterday.
    expect(rows?.data).toHaveLength(33);
    expect(tail?.data).toEqual([
      [msOf('2026-12-04'), 10],
      [msOf(TODAY), 10],
    ]);
    expect(option.dataZoom).toEqual([expect.objectContaining({ type: 'slider', startValue: msOf('2026-11-02'), endValue: msOf(TODAY), maxValueSpan: 364 * 86_400_000 })]);
    // The tooltip of a point, without inline styles.
    const tip = (option.tooltip as { formatter: (params: unknown) => string }).formatter([{ seriesId: 'tail', value: [msOf(TODAY), 10] }]);
    expect(tip).toBe('<div class="dh-tip"><b class="dh-tip-head">Sat, 5 Dec 2026</b><span class="dh-tip-note"> · not complete</span><span class="dh-tip-line">10 rows</span><span class="dh-tip-hint">A click selects this day</span></div>');
    expect(tip).not.toContain('style=');

    const numbers = within(screen.getByRole('region', { name: 'Common numbers' }));
    expect(numbers.getAllByRole('row').map((row) => [...row.children].map((cell) => text(cell)).join(' '))).toEqual(['Per Average Std dev P25 Median P75', 'A day 9.7 ± 1.7 · 18% 10 10 10', '7 days 67.5 ± 5.0 · 7% 68 70 70']);
    expect(numbers.getAllByRole('row')[1]?.classList.contains('on')).toBe(true);
    const cases = within(screen.getByRole('region', { name: 'Strange cases' }));
    expect(cases.getAllByRole('button', { pressed: false }).map((one) => text(one))).toEqual(['Higher · 1', 'Lower · 0', 'Without rows · 1', 'Zoom in', 'Zoom in']);
    expect(text(cases.getAllByRole('listitem')[0]!)).toBe('Tue, 10 Nov 2026 0 rows Without rows No rows, while a usual Tuesday around then has 10 to 10 Zoom in');
    await fireEvent.click(cases.getByRole('button', { name: 'Lower · 0' }));
    expect(cases.getByText('No strange cases of this kind.')).toBeTruthy();
  });

  it('selects whole blocks on a drag or a click, read as the Row filter, with Zoom into this and Dig into it (DEC-ED-79, DEC-ED-86)', async () => {
    const onzoom = vi.fn();
    render(EdaVolumeV2, { result: VOLUME, field: 'created_at', fields: FIELDS, onzoom, digHref: () => '/dig' });
    const chart = await drawn();
    expect(screen.getByText(/Click a day, or drag over a stretch of days/)).toBeTruthy();
    expect(chart.actions[0]).toEqual({ type: 'takeGlobalCursor', key: 'brush', brushOption: { brushType: 'lineX', brushMode: 'single' } });
    // What the chart shows, in the query sheet.
    await fireEvent.click(screen.getByRole('button', { name: /^Zoom into this · 2 Nov/ }));
    expect(onzoom).toHaveBeenLastCalledWith(
      { label: expect.stringMatching(/^what the chart shows, 2 Nov.+5 Dec 2026$/), selection: { where: [{ kind: 'range', field: 'created_at', from: '2026-11-02', before: '2026-12-06' }] } },
      { kind: 'view', from: '2026-11-02', to: TODAY },
      true,
    );
    // A drag over parts of two days selects both.
    chart.handlers.get('brushend')?.({ type: 'brushend', areas: [{ brushType: 'lineX', coordRange: [msOf('2026-11-09') + 3_600_000, msOf('2026-11-10') + 3_600_000] }] });
    await tick();
    expect(chart.actions.at(-1)).toEqual({ type: 'brush', areas: [{ brushType: 'lineX', xAxisIndex: 0, coordRange: [msOf('2026-11-09'), msOf('2026-11-11')] }] });
    const bar = document.querySelector('.selon');
    // created_at holds a time: the Row filter reads its day.
    expect(text(bar)).toContain('Selected: the rows where the day of created_at is from 9 Nov 2026 until 10 Nov 2026');
    expect(text(bar?.querySelector('.meta') ?? null)).toBe('2 days · 10 rows');
    expect(screen.getByRole('link', { name: 'Dig into it' }).getAttribute('href')).toBe('/dig');
    await fireEvent.click(screen.getByRole('button', { name: 'Zoom into this' }));
    expect(onzoom).toHaveBeenLastCalledWith(expect.objectContaining({ selection: { where: [{ kind: 'range', field: 'created_at', from: '2026-11-09', before: '2026-11-11' }] } }), { kind: 'sel', from: '2026-11-09', to: '2026-11-10' }, true);
    // A click selects the day under it; today is not complete.
    chart.at = msOf(TODAY) + 3_600_000;
    chart.zr.get('click')?.({ offsetX: 10, offsetY: 10 });
    await tick();
    expect(text(document.querySelector('.selon .meta'))).toBe('1 day · 10 rows · with today, not complete');
    await fireEvent.click(screen.getByRole('button', { name: 'Clear the selection' }));
    expect(document.querySelector('.selon')).toBeNull();
  });

  it('draws per a block of days on choice, and zooms in on a strange case per day, the case selected (DEC-ED-82, DEC-ED-85)', async () => {
    render(EdaVolumeV2, { result: VOLUME, field: 'created_at', fields: FIELDS });
    const chart = await drawn();
    await fireEvent.click(screen.getByRole('button', { name: '7 days' }));
    await waitFor(() => expect(chart.options.length).toBe(2));
    const [rows, tail] = seriesOf(chart.options[1]!);
    expect(rows?.data).toEqual([
      [msOf('2026-11-02'), 70],
      [msOf('2026-11-09'), 60],
      [msOf('2026-11-16'), 70],
      [msOf('2026-11-23'), 70],
    ]);
    expect(tail?.data).toEqual([
      [msOf('2026-11-23'), 70],
      [msOf('2026-11-30'), 60],
    ]);
    expect(within(screen.getByRole('region', { name: 'Common numbers' })).getAllByRole('row')[2]?.classList.contains('on')).toBe(true);
    await fireEvent.click(within(screen.getByRole('region', { name: 'Strange cases' })).getAllByRole('button', { name: 'Zoom in' })[0]!);
    await waitFor(() => expect(text(document.querySelector('.selon .meta'))).toBe('1 day · no rows'));
    expect(chart.actions).toContainEqual({ type: 'dataZoom', startValue: msOf('2026-11-03'), endValue: msOf('2026-11-17') });
    expect(screen.getByRole('button', { name: 'Per day' }).getAttribute('aria-pressed')).toBe('true');
    await fireEvent.click(screen.getByRole('button', { name: 'Back to 365 days' }));
    expect(chart.actions.at(-1)).toEqual({ type: 'brush', areas: [] });
  });

  it('draws the Notes the table lists in a lane over the chart, each over its days, and opens one on a click (DEC-UX-420)', async () => {
    const NOTE: Pick<Note, 'resourceId' | 'body' | 'about' | 'signal' | 'addedBy' | 'addedAt' | 'changedBy' | 'changedAt' | 'removed' | 'status' | 'inForce'> = {
      resourceId: 'r1',
      body: '',
      about: [],
      signal: null,
      addedBy: 'An Claes',
      addedAt: '2026-11-22T10:00:00Z',
      changedBy: null,
      changedAt: null,
      removed: null,
      status: 'open',
      inForce: true,
    };
    const notes: Note[] = [
      { ...NOTE, code: 'GAP-7', number: 7, type: 'gap', title: 'The fair of 20 November.', conditions: [{ field: 'created_at', operator: 'between', values: ['2026-11-20', '2026-11-21'] }], origin: { kind: 'eda', probe: 'volumeOverTime', field: 'created_at', run: null } },
      { ...NOTE, code: 'OBS-8', number: 8, type: 'observation', status: null, title: 'A new form since 25 November.', conditions: [{ field: 'created_at', operator: 'ge', values: ['2026-11-25'] }], origin: { kind: 'web' } },
      { ...NOTE, code: 'ISS-9', number: 9, type: 'issue', title: 'Test leads in the app.', conditions: [], origin: { kind: 'web' } },
    ];
    const onopennote = vi.fn();
    const { rerender } = render(EdaVolumeV2, { result: VOLUME, field: 'created_at', fields: FIELDS, notes, onopennote });
    const chart = await drawn();
    const option = chart.options[0] as { title: { id?: string; text: string }[]; grid: unknown[]; series: (Series & { renderItem?: (params: unknown, api: unknown) => { children: { type: string; style: { text?: string } }[] } | null })[] };
    // Its title says what it draws and what it does not; the chart's own title goes under it, on a grid of its own.
    expect(option.title.map((one) => one.text)).toEqual(['Notes on a period of created_at  ·  1 more listed below holds on no period of it', 'Rows a day']);
    expect(option.grid).toHaveLength(2);
    const lane = option.series.find((one) => one.id === 'notes')!;
    expect(lane.data).toEqual([
      [msOf('2026-11-20'), msOf('2026-11-22'), 0],
      [msOf('2026-11-25'), msOf('2026-12-06'), 0],
    ]);
    // Each a bar over its days, its code inside it where it fits.
    const api = { coord: ([time, row]: [number, number]) => [52 + ((time - msOf('2026-11-02')) / 86_400_000) * 30, 10 + row * 12] };
    const bar = lane.renderItem?.({ dataIndex: 0, coordSys: { x: 52, width: 1020, height: 36 } }, api);
    expect(bar?.children.map((one) => one.type)).toEqual(['rect', 'text']);
    expect(bar?.children[1]?.style.text).toBe('GAP-7');
    // A strange case a Note of this EDA-Probe holds on carries its code: someone looked at it already.
    const cases = within(screen.getByRole('region', { name: 'Strange cases' })).getAllByRole('listitem');
    expect(cases.map((one) => one.querySelector('.pill.code')?.textContent ?? null)).toEqual([null, 'GAP-7']);
    // Pointed at, its days light up on the chart; a click opens it.
    chart.handlers.get('mouseover')?.({ seriesId: 'notes', dataIndex: 1 });
    expect((chart.options.at(-1) as { series: { id: string; markArea: { data: unknown[] } }[] }).series[0]).toMatchObject({ id: 'band', markArea: { data: [[{ xAxis: msOf('2026-11-25') }, { xAxis: msOf('2026-12-06') }]] } });
    chart.handlers.get('mouseout')?.({ seriesId: 'notes', dataIndex: 1 });
    expect(chart.options.at(-1)).toEqual({ series: [{ id: 'band', markArea: { data: [] } }] });
    chart.handlers.get('click')?.({ seriesId: 'notes', dataIndex: 0 });
    expect(onopennote).toHaveBeenCalledWith('GAP-7');
    // Other Notes listed: only the lane is drawn again, the zoom of the chart kept.
    await rerender({ notes: [] });
    await waitFor(() => expect(chart.options.at(-1)).toEqual({ title: [{ id: 'lane', text: 'Notes on a period of created_at: none' }], yAxis: [{ id: 'lane', max: 1.5 }], series: [{ id: 'notes', data: [] }] }));
    cleanup();
    charts.length = 0;
    // Without the Notes, no lane.
    render(EdaVolumeV2, { result: VOLUME, field: 'created_at', fields: FIELDS });
    const plain = (await drawn()).options[0] as { title?: unknown; series: Series[] };
    expect(plain.title).toBeUndefined();
    expect(plain.series.some((one) => one.id === 'notes')).toBe(false);
  });

  it('shows again what the address names, its query opened without running it (DEC-ED-86)', async () => {
    const onzoom = vi.fn();
    render(EdaVolumeV2, { result: VOLUME, field: 'created_at', fields: FIELDS, onzoom, part: { kind: 'sel', from: '2026-11-20', to: '2026-11-21' } });
    await drawn();
    await waitFor(() => expect(onzoom).toHaveBeenCalledWith(expect.objectContaining({ label: expect.stringMatching(/^selected, 20.+21 Nov 2026$/) }), { kind: 'sel', from: '2026-11-20', to: '2026-11-21' }, false));
    expect(text(document.querySelector('.selon .meta'))).toBe('2 days · 20 rows');
  });
});

/** week_start of a table loaded until w45: a row per source on each Monday. */
const WEEKS: DateRangeV2 = {
  unit: 'week',
  first: '2020-10-26',
  last: '2026-11-02',
  periods: 315,
  current: '2026-11-30',
  behind: 4,
  reliableSince: '2025-02-01',
  beforeReliable: 222,
  today: TODAY,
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
  beforeRows: 6882,
  recentFrom: '2026-10-01',
  recent: [
    { day: '2026-10-12', rows: 32 },
    { day: '2026-10-19', rows: 32 },
    { day: '2026-10-26', rows: 23 },
    { day: '2026-11-02', rows: 32 },
  ],
  limit: 'twoWeeks',
};

describe('Date range on the page of its cell (DEC-ED-87 to DEC-ED-94)', () => {
  it('answers its three questions in one sentence, the dates and the step, with Zoom into this on a period (DEC-ED-88, DEC-ED-91)', async () => {
    const onzoom = vi.fn();
    render(EdaDateRangeV2, { result: WEEKS, field: 'week_start', fields: FIELDS, limit: 'twoWeeks', onzoom, cardHref: '/card' });
    expect(text(document.querySelector('.says'))).toBe(
      'week_start runs from w44 2020 to w45 2026: 3 weeks behind, look at this. It takes a step of a week, on Mondays. Its first 4 years 3 months, 6,882 rows, lie before Reliable Since, 1 Feb 2025.',
    );
    const dates = screen.getByRole('region', { name: 'The dates' });
    expect([...dates.querySelectorAll('.tile')].map((tile) => text(tile))).toEqual([
      'First value Mon, 26 Oct 2020 w44 2020',
      'Reliable Since 1 Feb 2025 on the Resource Card',
      'Today Sat, 5 Dec 2026, w49 last value Mon 2 Nov, w45',
    ]);
    expect([...dates.querySelectorAll('.link')].map((link) => text(link))).toEqual(['4 years 3 months · 6,882 rows before Reliable Since · 70% Zoom into this', '22 months · 2,958 rows from Reliable Since · 30% Zoom into this']);
    expect(within(dates).getByRole('link', { name: /on the Resource Card/ }).getAttribute('href')).toBe('/card');
    expect(text(dates.querySelector('.step'))).toBe('Step A week, on Mondays all 315 values on a Monday · no time so Behind defaults to two weeks');
    await fireEvent.click(within(dates).getAllByRole('button', { name: 'Zoom into this' })[0]!);
    expect(onzoom).toHaveBeenLastCalledWith(
      { label: expect.stringMatching(/^the period 26 Oct 2020.+31 Jan 2025$/), selection: { where: [{ kind: 'range', field: 'week_start', from: '2020-10-26', before: '2025-02-01' }] } },
      { kind: 'period', from: '2020-10-26', to: '2025-01-31' },
      true,
    );
  });

  it('draws the last 8 weeks with the limit, today and what is missing, and its verdict under the setting chosen (DEC-ED-89, DEC-ED-90)', async () => {
    const onlimit = vi.fn();
    const { rerender } = render(EdaDateRangeV2, { result: WEEKS, field: 'week_start', fields: FIELDS, limit: 'twoWeeks', onlimit });
    const recent = screen.getByRole('region', { name: 'The last 8 weeks' });
    expect(within(recent).getByText('Behind · 3 weeks · look at this')).toBeTruthy();
    const chart = await drawn();
    const [bars] = seriesOf(chart.options[0]!);
    expect(bars?.data).toHaveLength(8);
    expect(bars?.markLine?.data.map((line) => [line.xAxis, line.label.formatter])).toEqual([
      [msOf('2026-11-21'), 'the limit: older than two weeks is behind'],
      [msOf(TODAY), 'today'],
    ]);
    expect(bars?.markArea?.data).toEqual([[{ xAxis: msOf('2026-11-09'), name: 'w46, w47, w48 missing' }, { xAxis: msOf('2026-11-30') }]]);
    const select = within(recent).getByRole('combobox') as HTMLSelectElement;
    expect([...select.options].map((option) => option.textContent)).toEqual(['a day', 'two days', 'a week', 'two weeks', 'a month', 'two months']);
    await fireEvent.change(select, { target: { value: 'twoMonths' } });
    expect(onlimit).toHaveBeenCalledWith('twoMonths');
    await rerender({ limit: 'twoMonths' });
    expect(within(recent).getByText('Up to date · expected')).toBeTruthy();
    expect(text(document.querySelector('.says'))).toContain('up to date.');
  });

  it('selects whole weeks, named by their ISO weeks, without Zoom into this when they hold no rows (DEC-ED-92, DEC-ED-94 (5))', async () => {
    const onzoom = vi.fn();
    render(EdaDateRangeV2, { result: WEEKS, field: 'week_start', fields: FIELDS, limit: 'twoWeeks', onzoom });
    const chart = await drawn();
    chart.handlers.get('brushend')?.({ type: 'brushend', areas: [{ brushType: 'lineX', coordRange: [msOf('2026-11-10'), msOf('2026-11-25')] }] });
    await tick();
    expect(text(document.querySelector('.selon .meta'))).toBe('3 weeks (w46 – w48 2026) · no rows');
    expect(within(document.querySelector('.selon') as HTMLElement).queryByRole('button', { name: 'Zoom into this' })).toBeNull();
    chart.at = msOf('2026-10-27');
    chart.zr.get('click')?.({ offsetX: 1, offsetY: 1 });
    await tick();
    expect(text(document.querySelector('.selon'))).toContain('the rows where week_start is on 26 Oct 2026');
    expect(text(document.querySelector('.selon .meta'))).toBe('1 week (w44 2026) · 23 rows');
    const zoom = within(document.querySelector('.selon') as HTMLElement).getByRole('button', { name: 'Zoom into this' });
    await fireEvent.click(zoom);
    expect(onzoom).toHaveBeenLastCalledWith(expect.objectContaining({ selection: { where: [{ kind: 'range', field: 'week_start', from: '2026-10-26', before: '2026-10-27' }] } }), { kind: 'sel', from: '2026-10-26', to: '2026-10-26' }, true);
  });

  it('names a value off its step as a finding of its own, and opens the part the address names without running it', async () => {
    const onzoom = vi.fn();
    const off: DateRangeV2 = { ...WEEKS, onStep: 315, values: 316, off: { values: 1, rows: 3, top: [{ day: '2024-04-02', rows: 3 }] }, after: 2 };
    render(EdaDateRangeV2, { result: off, field: 'week_start', fields: FIELDS, limit: 'twoWeeks', onzoom, impossibleHref: '/impossible', part: { kind: 'period', from: '2025-02-01', to: TODAY } });
    await drawn();
    await waitFor(() => expect(onzoom).toHaveBeenCalledWith(expect.anything(), { kind: 'period', from: '2025-02-01', to: TODAY }, false));
    expect(text(document.querySelector('.says'))).toContain('3 of its rows are not on a Monday: Tue, 2 Apr 2024.');
    const step = document.querySelector('.step') as HTMLElement;
    expect(text(step)).toContain('315 of its 316 values on a Monday · no time');
    expect(text(step.querySelector('.off'))).toBe('Not on a Monday: Tue, 2 Apr 2024, 3 rows Zoom into this');
    await fireEvent.click(within(step).getByRole('button', { name: 'Zoom into this' }));
    expect(onzoom).toHaveBeenLastCalledWith(expect.objectContaining({ label: 'a value off its step, 2 Apr 2024' }), { kind: 'off', from: '2024-04-02', to: '2024-04-02' }, true);
    expect(text(document.querySelector('.after'))).toBe('2 rows lie after today: see Impossible values');
    expect(screen.getByRole('link', { name: 'see Impossible values' }).getAttribute('href')).toBe('/impossible');
  });
});
