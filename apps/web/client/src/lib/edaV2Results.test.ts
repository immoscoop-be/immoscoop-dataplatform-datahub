import { addDays, type DateRangeV2, type VolumeV2 } from '@datahub/contracts/eda';
import type { Note } from '@datahub/contracts/notes';
import type { Condition } from '@datahub/contracts/row-filter';
import { describe, expect, it } from 'vitest';
import {
  caseWindow,
  casesOf,
  conditionsOf,
  datesOf,
  drawnBlocks,
  firstWindow,
  laneOf,
  lengthOf,
  limitOf,
  missingSteps,
  monthSpanWords,
  msOf,
  nextStep,
  lastDayOf,
  noteOn,
  notePeriod,
  pairWords,
  recentSteps,
  selectionOf,
  spanWords,
  stepSelection,
  verdictOf,
  volumeSelection,
  weekOf,
  windowDays,
  wholePeriods,
} from './edaV2Results.js';

// What the charts of Volume over time and Date range in edaV2 are made of (DEC-ED-81 to DEC-ED-94): the points and the
// bars drawn, what a click or a drag selects, and the dates of Date range, from a result as eda gives it.

const TODAY = '2026-12-05';
/** 34 days from Monday 2 Nov 2026 to today, a Saturday: 10 rows a day, none on 10 Nov. */
const DAYS = Array.from({ length: 34 }, (_, index) => addDays('2026-11-02', index)).map((start) => ({ start, rows: start === '2026-11-10' ? 0 : 10 }));
const VOLUME: VolumeV2 = {
  unit: 'day',
  periods: [...DAYS, { start: '2026-12-08', rows: 3 }],
  empty: ['2026-11-10'],
  current: TODAY,
  units: [],
  today: TODAY,
  usual: { p25: 10, p75: 10 },
  numbers: [],
  strange: [
    { kind: 'none', from: '2026-11-10', until: '2026-11-10', days: 1, rows: 0, usual: { p25: 10, median: 10, p75: 10 }, score: 4 },
    { kind: 'higher', from: '2026-11-20', until: '2026-11-21', days: 2, rows: 40, usual: { p25: 10, median: 10, p75: 10 }, score: 2 },
  ],
};

describe('the chart of Volume over time (DEC-ED-82, DEC-ED-85)', () => {
  it('draws a point a day up to today, or a block from a Monday, complete once its last day lies before today', () => {
    const days = drawnBlocks(VOLUME, 1);
    expect(days).toHaveLength(34);
    expect(days.at(-1)).toEqual({ start: TODAY, end: '2026-12-06', rows: 10, complete: false });
    expect(days[0]).toEqual({ start: '2026-11-02', end: '2026-11-03', rows: 10, complete: true });
    expect(drawnBlocks(VOLUME, 7).map((block) => [block.start, block.rows, block.complete])).toEqual([
      ['2026-11-02', 70, true],
      ['2026-11-09', 60, true],
      ['2026-11-16', 70, true],
      ['2026-11-23', 70, true],
      ['2026-11-30', 60, false],
    ]);
    // The first block starts on the Monday on or before the first day.
    expect(drawnBlocks({ ...VOLUME, periods: DAYS.slice(3) }, 14)[0]?.start).toBe('2026-11-02');
  });

  it('opens on its last 365 points and reads a zoom as the whole blocks it shows', () => {
    const days = drawnBlocks(VOLUME, 1);
    expect(firstWindow(days)).toEqual({ from: '2026-11-02', to: TODAY });
    const long = drawnBlocks({ ...VOLUME, periods: Array.from({ length: 400 }, (_, index) => ({ start: addDays('2025-11-01', index), rows: 1 })), today: '2026-12-05' }, 1);
    expect(firstWindow(long)).toEqual({ from: addDays('2026-12-05', -364), to: '2026-12-05' });
    const weeks = drawnBlocks(VOLUME, 7);
    expect(windowDays(weeks, msOf('2026-11-09'), msOf('2026-11-30'), TODAY)).toEqual({ from: '2026-11-09', to: TODAY });
    expect(windowDays(weeks, msOf('2026-11-09'), msOf('2026-11-16'), TODAY)).toEqual({ from: '2026-11-09', to: '2026-11-22' });
  });

  it('selects the whole blocks a click or a drag touches, with their days and rows, never past today', () => {
    const weeks = drawnBlocks(VOLUME, 7);
    expect(volumeSelection(VOLUME, weeks, msOf('2026-11-10'), msOf('2026-11-18'))).toEqual({
      from: '2026-11-09',
      to: '2026-11-22',
      range: [msOf('2026-11-09'), msOf('2026-11-23')],
      unit: 'day',
      count: 14,
      rows: 130,
      current: false,
    });
    const last = volumeSelection(VOLUME, weeks, msOf('2026-12-01'), msOf('2026-12-01') + 1);
    expect(last).toMatchObject({ from: '2026-11-30', to: TODAY, count: 6, rows: 60, current: true });
    const day = volumeSelection(VOLUME, drawnBlocks(VOLUME, 1), msOf('2026-11-10'), msOf('2026-11-10') + 1);
    expect(day).toMatchObject({ from: '2026-11-10', to: '2026-11-10', count: 1, rows: 0 });
  });

  it('reads a selection as the conditions of the Row filter, and as the selection of eda (DEC-ED-79, TR-ED-13)', () => {
    expect(conditionsOf('created_at', { from: '2026-11-10', to: '2026-11-10' })).toEqual([{ field: 'created_at', operator: 'eq', values: ['2026-11-10'] }]);
    expect(conditionsOf('created_at', { from: '2026-11-09', to: '2026-11-22' })).toEqual([{ field: 'created_at', operator: 'between', values: ['2026-11-09', '2026-11-22'] }]);
    expect(selectionOf('created_at', { from: '2026-11-09', to: '2026-11-22' })).toEqual({ where: [{ kind: 'range', field: 'created_at', from: '2026-11-09', before: '2026-11-23' }] });
  });

  it('zooms in on a strange case with a quarter of its length around it, at least 7 days, within its days (DEC-ED-85)', () => {
    const [none, higher] = VOLUME.strange;
    expect(caseWindow(none!, '2026-11-02', TODAY)).toEqual({ from: '2026-11-03', to: '2026-11-17' });
    expect(caseWindow({ ...higher!, from: '2026-11-03', until: '2026-12-01' }, '2026-11-02', TODAY)).toEqual({ from: '2026-11-02', to: TODAY });
    expect(caseWindow({ ...higher!, from: '2025-01-01', until: '2025-02-10' }, '2024-01-01', TODAY)).toEqual({ from: '2024-12-22', to: '2025-02-20' });
    expect(casesOf(VOLUME.strange, 'higher')).toEqual([higher]);
    expect(casesOf(VOLUME.strange, 'all')).toHaveLength(2);
  });
});

/** week_start of a table loaded until w45: a row per source on each Monday, 23 in the week of 26 Oct. */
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
    { day: '2026-10-05', rows: 32 },
    { day: '2026-10-12', rows: 32 },
    { day: '2026-10-19', rows: 32 },
    { day: '2026-10-26', rows: 23 },
    { day: '2026-11-02', rows: 32 },
  ],
  limit: 'twoWeeks',
};

/** Ten weeks counted from their Thursdays, the last holding today: 30 rows a week, none in the week of 29 Oct. */
const THURSDAYS = Array.from({ length: 10 }, (_, index) => addDays('2026-10-01', index * 7)).map((start) => ({ start, rows: start === '2026-10-29' ? 0 : 30 }));
const PER_WEEK: VolumeV2 = {
  ...VOLUME,
  unit: 'week',
  periods: THURSDAYS,
  empty: ['2026-10-29'],
  current: '2026-12-03',
  strange: [{ kind: 'none', from: '2026-10-29', until: '2026-10-29', days: 1, rows: 0, usual: { p25: 30, median: 30, p75: 30 }, score: 4 }],
  stepFound: { weekday: 4, days: 9, onStep: 9 },
};

describe('the chart of Volume over time per week or per month (DEC-ED-120, DEC-ED-123)', () => {
  it('draws blocks of 1 to 4 periods from the first, the last not a whole one or holding today', () => {
    expect(drawnBlocks(PER_WEEK, 1).map((one) => [one.start, one.end, one.rows, one.complete]).slice(-2)).toEqual([
      ['2026-11-26', '2026-12-03', 30, true],
      ['2026-12-03', '2026-12-10', 30, false],
    ]);
    expect(drawnBlocks(PER_WEEK, 4).map((one) => [one.start, one.end, one.rows, one.complete])).toEqual([
      ['2026-10-01', '2026-10-29', 120, true],
      ['2026-10-29', '2026-11-26', 90, true],
      ['2026-11-26', '2026-12-24', 60, false],
    ]);
    // Its last day is that of its last week, today at the most.
    expect(lastDayOf(PER_WEEK)).toBe(TODAY);
    expect(lastDayOf({ ...PER_WEEK, today: '2026-12-31' })).toBe('2026-12-09');
  });

  it('selects whole periods up to the day before the next, and zooms in on a case with at least 7 periods on either side', () => {
    const blocks = drawnBlocks(PER_WEEK, 1);
    const selection = volumeSelection(PER_WEEK, blocks, msOf('2026-10-30'), msOf('2026-11-06'));
    expect(selection).toMatchObject({ from: '2026-10-29', to: '2026-11-11', unit: 'week', count: 2, rows: 30, current: false });
    // Its query counts the rows the chart shows, a row off the step in its last week included (DEC-ED-126 (1)).
    expect(selectionOf('created_at', selection!)).toEqual({ where: [{ kind: 'range', field: 'created_at', from: '2026-10-29', before: '2026-11-12' }] });
    expect(volumeSelection(PER_WEEK, blocks, msOf('2026-12-04'), msOf('2026-12-05'))).toMatchObject({ from: '2026-12-03', to: '2026-12-09', count: 1, current: true });
    // Back from Query, a selection from its first day to the day after its last selects the same periods again.
    expect(volumeSelection(PER_WEEK, blocks, msOf('2026-10-29'), msOf('2026-11-12'))).toMatchObject({ from: '2026-10-29', to: '2026-11-11', count: 2 });
    // Months up to the last day of the last.
    const months: VolumeV2 = { ...PER_WEEK, unit: 'month', periods: [{ start: '2026-10-01', rows: 5 }, { start: '2026-11-01', rows: 7 }, { start: '2026-12-01', rows: 2 }] };
    expect(volumeSelection(months, drawnBlocks(months, 1), msOf('2026-10-02'), msOf('2026-11-02'))).toMatchObject({ from: '2026-10-01', to: '2026-11-30', count: 2, rows: 12, current: false });
    expect(caseWindow(PER_WEEK.strange[0]!, '2026-10-01', '2026-12-03', 'week')).toEqual({ from: '2026-10-01', to: '2026-12-03' });
    expect(caseWindow({ ...PER_WEEK.strange[0]!, from: '2025-07-21', until: '2025-07-28', days: 2 }, '2020-10-26', '2026-11-02', 'week')).toEqual({ from: '2025-06-02', to: '2025-09-15' });
    // A month case and its months.
    expect(caseWindow({ ...PER_WEEK.strange[0]!, from: '2025-03-01', until: '2025-03-01', days: 1 }, '2020-01-01', '2026-12-01', 'month')).toEqual({ from: '2024-08-01', to: '2025-10-01' });
  });

  it('widens days to the whole periods they touch, and names two periods with and', () => {
    expect(wholePeriods(PER_WEEK, { from: '2026-10-30', to: '2026-11-06' })).toEqual({ from: '2026-10-29', to: '2026-11-11' });
    expect(wholePeriods({ ...PER_WEEK, unit: 'month' }, { from: '2026-10-30', to: '2026-11-06' })).toEqual({ from: '2026-10-01', to: '2026-11-30' });
    expect(wholePeriods(VOLUME, { from: '2026-10-30', to: '2026-11-06' })).toEqual({ from: '2026-10-30', to: '2026-11-06' });
    expect(pairWords('2025-07-21', '2025-07-28', 'en', 'and')).toBe('21 and 28 Jul 2025');
  });
});

describe('the lane of Notes over the chart of Volume over time (DEC-UX-420)', () => {
  type Lane = Parameters<typeof laneOf>[0][number] & { code: string; origin: Note['origin'] };
  const note = (code: string, conditions: Condition[], origin: Note['origin'] = { kind: 'web' }): Lane => ({ code, conditions, origin });

  it('reads the days a Note holds on from its conditions on the date, within the days of the result', () => {
    const on = (conditions: Condition[]) => notePeriod(conditions, 'created_at', '2023-12-04', TODAY);
    expect(on([{ field: 'created_at', operator: 'eq', values: ['2026-06-06'] }])).toEqual({ from: '2026-06-06', to: '2026-06-06' });
    expect(on([{ field: 'created_at', operator: 'between', values: ['2026-10-26', '2026-10-30'] }])).toEqual({ from: '2026-10-26', to: '2026-10-30' });
    expect(on([{ field: 'created_at', operator: 'lt', values: ['2024-03-01'] }])).toEqual({ from: '2023-12-04', to: '2024-02-29' });
    expect(on([{ field: 'created_at', operator: 'gt', values: ['2026-12-01'] }])).toEqual({ from: '2026-12-02', to: TODAY });
    // Two conditions on the date hold together; a timestamp counts by its day.
    expect(on([{ field: 'created_at', operator: 'ge', values: ['2026-03-01T10:00:00'] }, { field: 'created_at', operator: 'le', values: ['2026-03-31'] }])).toEqual({ from: '2026-03-01', to: '2026-03-31' });
    // No period: on another field, empty dates, or outside the days of the result.
    expect(on([{ field: 'lead_source', operator: 'eq', values: ['app'] }])).toBeNull();
    expect(on([{ field: 'created_at', operator: 'isNull', values: [] }])).toBeNull();
    expect(on([{ field: 'created_at', operator: 'lt', values: ['2020-01-01'] }])).toBeNull();
  });

  it('lays each Note on the first row where it overlaps no other, three rows at most, and counts those on no period', () => {
    const notes = [
      note('OBS-236', [{ field: 'created_at', operator: 'between', values: ['2026-10-26', '2026-10-30'] }]),
      note('GAP-235', [{ field: 'created_at', operator: 'eq', values: ['2026-06-06'] }]),
      note('GAP-1', [{ field: 'created_at', operator: 'between', values: ['2026-06-01', '2026-06-30'] }]),
      note('GAP-2', [{ field: 'created_at', operator: 'ge', values: ['2026-06-03'] }]),
      note('ISS-3', [{ field: 'created_at', operator: 'eq', values: ['2026-06-04'] }]),
      note('GAP-237', [{ field: 'lead_source', operator: 'eq', values: ['app'] }]),
    ];
    const lane = laneOf(notes, 'created_at', '2023-12-04', TODAY);
    expect(lane.drawn.map((one) => [one.note.code, one.row])).toEqual([
      ['GAP-1', 0],
      ['GAP-2', 1],
      ['ISS-3', 2],
      ['GAP-235', 2],
      ['OBS-236', 0],
    ]);
    expect(lane.rows).toBe(3);
    expect(lane.other).toBe(1);
    expect(laneOf([], 'created_at', '2023-12-04', TODAY)).toEqual({ drawn: [], rows: 1, other: 0 });
  });

  it('finds the Note of Volume over time on this date that holds on a strange case', () => {
    const fromHere: Note['origin'] = { kind: 'eda', probe: 'volumeOverTime', field: 'created_at', run: null };
    const lane = laneOf(
      [
        note('GAP-235', [{ field: 'created_at', operator: 'eq', values: ['2026-06-06'] }], fromHere),
        note('OBS-9', [{ field: 'created_at', operator: 'between', values: ['2026-06-01', '2026-06-30'] }]),
      ],
      'created_at',
      '2023-12-04',
      TODAY,
    ).drawn;
    expect(noteOn(lane, { from: '2026-06-06', to: '2026-06-06' }, 'volumeOverTime', 'created_at')?.code).toBe('GAP-235');
    expect(noteOn(lane, { from: '2026-06-10', to: '2026-06-11' }, 'volumeOverTime', 'created_at')).toBeNull();
    expect(noteOn(lane, { from: '2026-06-06', to: '2026-06-06' }, 'dateRange', 'created_at')).toBeNull();
  });
});

describe('the last 8 weeks of Date range (DEC-ED-89, DEC-ED-90, DEC-ED-92)', () => {
  it('draws a bar a step, up to the current step, its rows counted on its step', () => {
    const { from, to, bars } = recentSteps(WEEKS);
    expect([from, to]).toEqual(['2026-10-12', '2026-12-07']);
    expect(bars.map((bar) => [bar.start, bar.rows, bar.current])).toEqual([
      ['2026-10-12', 32, false],
      ['2026-10-19', 32, false],
      ['2026-10-26', 23, false],
      ['2026-11-02', 32, false],
      ['2026-11-09', 0, false],
      ['2026-11-16', 0, false],
      ['2026-11-23', 0, false],
      ['2026-11-30', 0, true],
    ]);
    const days = recentSteps({ ...WEEKS, step: 'day', recent: [{ day: TODAY, rows: 4 }] });
    expect(days.bars).toHaveLength(56);
    expect(days.bars.at(-1)).toEqual({ start: TODAY, end: '2026-12-06', rows: 4, current: true });
    const months = recentSteps({ ...WEEKS, step: 'month', recent: [{ day: '2026-11-01', rows: 9 }] });
    expect(months.bars.map((bar) => [bar.start, bar.rows])).toEqual([
      ['2026-10-01', 0],
      ['2026-11-01', 9],
      ['2026-12-01', 0],
    ]);
    expect(nextStep('month', '2026-12-01')).toBe('2027-01-01');
  });

  it('is behind by the steps between its last value and the current step, under the setting as it holds now', () => {
    const { bars } = recentSteps(WEEKS);
    expect(missingSteps(WEEKS, bars).map((bar) => bar.start)).toEqual(['2026-11-09', '2026-11-16', '2026-11-23']);
    expect(verdictOf(WEEKS, limitOf(WEEKS, null))).toEqual({ behind: true, missing: 3, limitDay: '2026-11-21' });
    expect(verdictOf(WEEKS, limitOf(WEEKS, 'twoMonths'))).toEqual({ behind: false, missing: 3, limitDay: '2026-10-05' });
    expect(limitOf({ ...WEEKS, limit: undefined as never }, null)).toBe('twoWeeks');
  });

  it('selects whole steps, with their rows and whether the current one is among them', () => {
    const { bars } = recentSteps(WEEKS);
    expect(stepSelection(WEEKS, bars, msOf('2026-10-20'), msOf('2026-11-03'))).toEqual({
      from: '2026-10-19',
      to: '2026-11-02',
      range: [msOf('2026-10-19'), msOf('2026-11-09')],
      unit: 'week',
      count: 3,
      rows: 87,
      current: false,
    });
    expect(stepSelection(WEEKS, bars, msOf('2026-11-25'), msOf('2026-12-01'))).toMatchObject({ from: '2026-11-23', to: '2026-11-30', count: 2, rows: 0, current: true });
    expect(stepSelection(WEEKS, bars, msOf('2026-12-08'), msOf('2026-12-09'))).toBeNull();
  });
});

describe('the dates of Date range (DEC-ED-88)', () => {
  it('stand in the order they come, with the period between two of them, its days, rows and share', () => {
    expect(datesOf(WEEKS)).toEqual({
      tiles: ['first', 'reliable', 'today'],
      links: [
        { kind: 'before', allTrusted: false, from: '2020-10-26', to: '2025-01-31', days: 1559, rows: 6882, share: 6882 / 9840 },
        { kind: 'from', allTrusted: false, from: '2025-02-01', to: TODAY, days: 672, rows: 2958, share: 2958 / 9840 },
      ],
    });
    expect(datesOf({ ...WEEKS, reliableSince: '2020-03-01', beforeRows: 0 })).toEqual({
      tiles: ['reliable', 'first', 'today'],
      links: [
        { kind: 'none', allTrusted: true, from: '2020-03-01', to: '2020-10-26', days: 239, rows: 0, share: 0 },
        { kind: 'from', allTrusted: true, from: '2020-10-26', to: TODAY, days: 2231, rows: 9840, share: 1 },
      ],
    });
    expect(datesOf({ ...WEEKS, reliableSince: null, beforeRows: null, after: 40 }).links).toEqual([{ kind: 'whole', allTrusted: false, from: '2020-10-26', to: TODAY, days: 2231, rows: 9800, share: 9800 / 9840 }]);
    expect(datesOf({ ...WEEKS, reliableSince: '2027-01-01' }).tiles).toEqual(['first', 'today', 'reliable']);
    expect(datesOf({ ...WEEKS, firstAt: null, lastAt: null, rows: 0, reliableSince: null })).toEqual({ tiles: ['today'], links: [] });
  });

  it('say how long a period is in days, weeks, months, or years and months', () => {
    expect(lengthOf(10)).toEqual({ years: 0, months: 0, weeks: 0, days: 10 });
    expect(lengthOf(20)).toEqual({ years: 0, months: 0, weeks: 3, days: 0 });
    expect(lengthOf(100)).toEqual({ years: 0, months: 3, weeks: 0, days: 0 });
    expect(lengthOf(800)).toEqual({ years: 2, months: 2, weeks: 0, days: 0 });
  });

  it('name an ISO week with its year, and a period as short as the language writes it', () => {
    expect(weekOf(TODAY)).toEqual({ week: 49, year: 2026 });
    expect(weekOf('2021-01-01')).toEqual({ week: 53, year: 2020 });
    expect(spanWords('2026-10-26', '2026-10-30', 'en').replace(/\s/g, ' ')).toBe('26 – 30 Oct 2026');
    expect(spanWords('2026-10-26', '2026-10-26', 'nl')).toBe('26 okt 2026');
    // The months of a fork of Nulls (DEC-ED-99).
    expect(monthSpanWords('2024-07-01', '2024-12-31', 'en').replace(/\s/g, ' ')).toBe('Jul – Dec 2024');
    expect(monthSpanWords('2023-12-01', '2024-06-30', 'en').replace(/\s/g, ' ')).toBe('Dec 2023 – Jun 2024');
    expect(monthSpanWords('2025-03-01', '2025-03-31', 'nl')).toBe('mrt 2025');
  });
});
