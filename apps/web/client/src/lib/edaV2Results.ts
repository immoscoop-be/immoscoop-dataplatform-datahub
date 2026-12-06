// The results of Volume over time and Date range in edaV2, on the page of a cell (DEC-ED-81 to DEC-ED-94): what their
// charts, their dates and their selections are made of, worked out from the result eda gave, without words. The words are
// the screens' own (EdaVolumeV2.svelte, EdaDateRangeV2.svelte), from the translation files. The figures themselves, the
// common numbers, the strange cases, the step and the verdict, are eda's (services/eda/src/probes/volume.ts and
// daterange.ts, TR-ED-20 to TR-ED-22): this module only draws and selects them, as the prototype does
// (docs/design/screens/edav2-volume.js and edav2-daterange.js).

import {
  addDays,
  BEHIND_DEFAULT,
  dateRangeVerdict,
  isoWeekday,
  stepStart,
  type BehindLimit,
  type DateRangeV2,
  type DateStep,
  type ProbeKey,
  type Selection,
  stepAfter,
  type StrangeCase,
  type VolumeBlock,
  type VolumePeriodBlock,
  type VolumeV2,
} from '@datahub/contracts/eda';
import type { Note } from '@datahub/contracts/notes';
import type { Condition } from '@datahub/contracts/row-filter';

export const DAY_MS = 86_400_000;
/** A day, `YYYY-MM-DD`, as the time of its start in UTC, the time axis of the charts. */
export const msOf = (day: string): number => Date.parse(`${day.slice(0, 10)}T00:00:00Z`);
/** The day a time on the time axis falls on. */
export const dayAt = (time: number): string => new Date(Math.floor(time / DAY_MS) * DAY_MS).toISOString().slice(0, 10);
const earlier = (a: string, b: string): string => (a < b ? a : b);
const later = (a: string, b: string): string => (a > b ? a : b);

/** A stretch of days, both counted, `YYYY-MM-DD`. */
export interface Stretch {
  readonly from: string;
  readonly to: string;
}

/**
 * What is selected on a chart of edaV2 (DEC-ED-79, DEC-ED-92): whole blocks or steps, from the first day of the first to
 * the last day it covers; how many days or steps, their rows, and whether it holds today or the current step, not
 * complete. `range` is what the brush draws, from the start of the first block to the end of the last.
 */
export interface ChartSelection extends Stretch {
  readonly range: readonly [number, number];
  readonly unit: 'day' | DateStep;
  readonly count: number;
  readonly rows: number;
  readonly current: boolean;
}

/** A selection as the conditions of the Row filter (DEC-ED-79): the day, or between its first and its last day. */
export function conditionsOf(field: string, stretch: Stretch): Condition[] {
  return [stretch.from === stretch.to ? { field, operator: 'eq', values: [stretch.from] } : { field, operator: 'between', values: [stretch.from, stretch.to] }];
}

/** The same rows as a selection of eda, for its query and for Dig into (TR-ED-13, FR-ED-20): from the first day, before the day after the last. */
export function selectionOf(field: string, stretch: Stretch): Selection {
  return { where: [{ kind: 'range', field, from: stretch.from, before: addDays(stretch.to, 1) }] };
}

// ----------------------------------------------------------------------------------------------------------------
// Volume over time (DEC-ED-81 to DEC-ED-86), per day, or per week or per month (DEC-ED-120)

/**
 * A point of the chart: a day, or a block of 7 to 28 days from a Monday; per week or per month, 1 to 4 of its periods
 * from the first. With its rows; complete when its last day lies before today and, per period, it holds all its periods.
 */
export interface DrawnBlock {
  readonly start: string;
  /** The day after its last. */
  readonly end: string;
  readonly rows: number;
  readonly complete: boolean;
}

/** The size of a block in the unit of its result: days per day, weeks or months per week or per month. */
export type DrawnSize = VolumeBlock | VolumePeriodBlock;

/** The ISO weekday the weeks of a result run from, 1 for a Monday unless it counts per week from another (DEC-ED-120). */
export const weekdayOf = (result: VolumeV2): number => result.stepFound?.weekday ?? 1;

/** The start of the period of a result a day falls in: the day itself, its week or its month (DEC-ED-120). */
export const periodStartOf = (result: VolumeV2, day: string): string => stepStart(result.unit, day, weekdayOf(result));

/** The days the chart draws: every day of the result up to today, a day without rows with 0; per week or per month, its periods so. */
export function shownDays(result: VolumeV2): readonly { start: string; rows: number }[] {
  return result.periods.filter((period) => period.start <= result.today);
}

/**
 * The last day the chart of a result covers: per day, its last day shown; per week or per month, the last day of its
 * last period, today at the most.
 */
export function lastDayOf(result: VolumeV2): string {
  const last = shownDays(result).at(-1)?.start ?? result.today;
  return result.unit === 'day' ? last : earlier(result.today, addDays(stepAfter(result.unit, last), -1));
}

/**
 * The points of the chart drawn per a block size (DEC-ED-82): a day each, or blocks from the Monday on or before the
 * first day, as the common numbers count them (DEC-ED-83), a day without rows counted with 0. Per week or per month,
 * blocks of 1 to 4 periods from the first (DEC-ED-120); the last block not a whole one when fewer periods are left.
 */
export function drawnBlocks(result: VolumeV2, size: DrawnSize): DrawnBlock[] {
  const days = shownDays(result);
  const first = days[0]?.start;
  const last = days.at(-1)?.start;
  if (first === undefined || last === undefined) return [];
  if (result.unit !== 'day') {
    const unit = result.unit;
    const blocks: DrawnBlock[] = [];
    for (let index = 0; index < days.length; index += size) {
      const part = days.slice(index, index + size);
      const start = part[0]?.start ?? first;
      const end = part.at(-1)?.start ?? start;
      blocks.push({ start, end: stepAfter(unit, start, size), rows: part.reduce((sum, one) => sum + one.rows, 0), complete: part.length === size && stepAfter(unit, end) <= result.today });
    }
    return blocks;
  }
  const rows = new Map(days.map((one) => [one.start, one.rows]));
  const blocks: DrawnBlock[] = [];
  for (let start = size === 1 ? first : addDays(first, 1 - isoWeekday(first)); start <= last; start = addDays(start, size)) {
    const end = addDays(start, size);
    let sum = 0;
    for (let one = start; one < end; one = addDays(one, 1)) sum += rows.get(one) ?? 0;
    const lastDay = addDays(end, -1);
    blocks.push({ start, end, rows: sum, complete: lastDay <= last && lastDay < result.today });
  }
  return blocks;
}

/** What the chart shows when it opens: its last 365 points, the most it shows at a time (DEC-ED-82). */
export function firstWindow(blocks: readonly DrawnBlock[]): Stretch | null {
  const last = blocks.at(-1);
  const first = blocks[Math.max(0, blocks.length - 365)];
  return first && last ? { from: first.start, to: last.start } : null;
}

/** What the chart shows of whole blocks, from the window of its zoom in times, as days: up to its last day shown. */
export function windowDays(blocks: readonly DrawnBlock[], start: number, end: number, lastDay: string): Stretch | null {
  const inside = blocks.filter((block) => msOf(block.start) >= start - 1 && msOf(block.start) <= end + 1);
  const first = inside[0];
  const last = inside.at(-1);
  return first && last ? { from: first.start, to: earlier(lastDay, addDays(last.end, -1)) } : null;
}

/**
 * A click or a drag on the chart of Volume over time, snapped to the whole blocks it touches (DEC-ED-79). Per week or
 * per month, from the first period to the last, each by its first day, as the drawing reads it (DEC-ED-123).
 *
 * Not decided: its condition on the date ends before the day after the first day of its last period, as the drawing's
 * query reads it, so that a row off the step in that last period, such as a Wednesday in a week counted from its Monday,
 * is left out of its rows and of Zoom into this. Asked of Max.
 */
export function volumeSelection(result: VolumeV2, blocks: readonly DrawnBlock[], start: number, end: number): ChartSelection | null {
  const hit = blocks.filter((block) => msOf(block.end) > start && msOf(block.start) < end);
  const first = hit[0];
  const last = hit.at(-1);
  const days = shownDays(result);
  const lastDay = days.at(-1)?.start;
  if (!first || !last || lastDay === undefined) return null;
  if (result.unit !== 'day') {
    const unit = result.unit;
    const to = earlier(lastDay, stepAfter(unit, last.end, -1));
    const inside = days.filter((one) => one.start >= first.start && one.start <= to);
    return {
      from: first.start,
      to,
      range: [msOf(first.start), msOf(last.end)],
      unit,
      count: inside.length,
      rows: inside.reduce((sum, one) => sum + one.rows, 0),
      current: stepAfter(unit, to) > result.today,
    };
  }
  const to = earlier(lastDay, addDays(last.end, -1));
  const inside = days.filter((one) => one.start >= first.start && one.start <= to);
  return {
    from: first.start,
    to,
    range: [msOf(first.start), msOf(last.end)],
    unit: 'day',
    count: inside.length,
    rows: inside.reduce((sum, one) => sum + one.rows, 0),
    current: to >= result.today,
  };
}

/**
 * Zoom in on a strange case (DEC-ED-85): the case and a quarter of its length on either side, rounded up to whole days,
 * at least 7, within the days of the result. Per week or per month the same in its own periods, at least 7 of them
 * (DEC-ED-123 (4)), `lastDay` then the start of its last period.
 */
export function caseWindow(strange: StrangeCase, first: string, lastDay: string, unit: DateStep = 'day'): Stretch {
  const length = unit === 'day' ? Math.round((msOf(strange.until) - msOf(strange.from)) / DAY_MS) : strange.days - 1;
  const margin = Math.max(7, Math.ceil(length * 0.25));
  return { from: later(first, stepAfter(unit, strange.from, -margin)), to: earlier(lastDay, stepAfter(unit, strange.until, margin)) };
}

/**
 * The days of a stretch widened to the whole periods of a result it touches (DEC-ED-123): from the first day of its first
 * period to the last day of its last; a day stays as it is.
 */
export function wholePeriods(result: VolumeV2, stretch: Stretch): Stretch {
  if (result.unit === 'day') return stretch;
  return { from: periodStartOf(result, stretch.from), to: addDays(stepAfter(result.unit, periodStartOf(result, stretch.to)), -1) };
}

/** The strange cases of one kind, or all, in the order eda gives them: the most strange first (DEC-ED-84). */
export type CaseFilter = 'all' | StrangeCase['kind'];
export const casesOf = (cases: readonly StrangeCase[], filter: CaseFilter): StrangeCase[] => cases.filter((one) => filter === 'all' || one.kind === filter);

// ----------------------------------------------------------------------------------------------------------------
// The lane of Notes over the chart of Volume over time (DEC-UX-420, edav2-volume.js)

/**
 * The days of a date a Note holds on: what its conditions on that field leave of the days from `first` to `last`, on a
 * day, between two days, from or up to a day. Null when it names no condition on that field, when one of them holds on
 * no period, such as is empty, or when no day is left.
 */
export function notePeriod(conditions: readonly Condition[], field: string, first: string, last: string): Stretch | null {
  const on = conditions.filter((one) => one.field === field);
  if (on.length === 0) return null;
  let from = first;
  let to = last;
  for (const one of on) {
    const [a, b] = one.values.map((value) => String(value).slice(0, 10));
    if (!a) return null;
    if (one.operator === 'eq') [from, to] = [later(from, a), earlier(to, a)];
    else if (one.operator === 'between' && b) [from, to] = [later(from, a), earlier(to, b)];
    else if (one.operator === 'ge') from = later(from, a);
    else if (one.operator === 'gt') from = later(from, addDays(a, 1));
    else if (one.operator === 'le') to = earlier(to, a);
    else if (one.operator === 'lt') to = earlier(to, addDays(a, -1));
    else return null;
  }
  return from <= to ? { from, to } : null;
}

/** A Note in the lane: its days, and the row of the lane it is drawn on. */
export interface LaneNote<N> extends Stretch {
  readonly note: N;
  readonly row: number;
}

/** At most this many rows in the lane: a Note that overlaps one on each of them goes on the last. */
export const LANE_ROWS = 3;

/**
 * The lane of Notes over a chart of a date (DEC-UX-420): the Notes given, the Notes table's, that hold on a period of
 * that date, in the order of their first day, each on the first row where it overlaps no other; and how many hold on no
 * period of it, which the table lists all the same. `widen` widens the days of each, such as to whole weeks (DEC-ED-123).
 */
export function laneOf<N extends Pick<Note, 'conditions'>>(
  notes: readonly N[],
  field: string,
  first: string,
  last: string,
  widen: (stretch: Stretch) => Stretch = (stretch) => stretch,
): { drawn: LaneNote<N>[]; rows: number; other: number } {
  const placed = notes
    .map((note) => {
      const period = notePeriod(note.conditions, field, first, last);
      return { note, period: period && widen(period) };
    })
    .filter((one): one is { note: N; period: Stretch } => one.period !== null)
    .sort((a, b) => a.period.from.localeCompare(b.period.from));
  const ends: string[] = [];
  const drawn = placed.map(({ note, period }) => {
    let row = ends.findIndex((end) => end < period.from);
    if (row < 0) row = Math.min(ends.length, LANE_ROWS - 1);
    ends[row] = later(ends[row] ?? period.to, period.to);
    return { note, from: period.from, to: period.to, row };
  });
  return { drawn, rows: Math.max(1, ends.length), other: notes.length - drawn.length };
}

/**
 * The Note of this EDA-Probe on this date in the lane that holds on a stretch of days, such as a strange case: someone
 * looked at it already. A Note from elsewhere over a longer period, such as a month, says nothing about the case.
 */
export function noteOn<N extends Pick<Note, 'origin'>>(drawn: readonly LaneNote<N>[], stretch: Stretch, probe: ProbeKey, field: string): N | null {
  const found = drawn.find((one) => one.from <= stretch.to && stretch.from <= one.to && one.note.origin.kind === 'eda' && one.note.origin.probe === probe && one.note.origin.field === field);
  return found?.note ?? null;
}

// ----------------------------------------------------------------------------------------------------------------
// Date range (DEC-ED-87 to DEC-ED-94)

/** The start of the step after a step. */
export const nextStep = (step: DateStep, start: string): string => stepAfter(step, start);

/** A bar of the chart of the last 8 weeks: a step, its rows, and whether it is the current step, not complete. */
export interface StepBar {
  readonly start: string;
  readonly end: string;
  readonly rows: number;
  readonly current: boolean;
}

/**
 * The last 8 weeks, a bar a step (DEC-ED-89): 56 days up to today, 8 weeks up to the current one, or the months from the
 * 1st of the month 55 days before today, the step of the date counting its rows of `recent`.
 */
export function recentSteps(result: DateRangeV2): { from: string; to: string; bars: StepBar[] } {
  const { step, today } = result;
  const current = stepStart(step, today);
  const from = step === 'day' ? addDays(today, -55) : step === 'week' ? addDays(current, -49) : result.recentFrom;
  const rows = new Map<string, number>();
  for (const one of result.recent) rows.set(stepStart(step, one.day), (rows.get(stepStart(step, one.day)) ?? 0) + one.rows);
  const bars: StepBar[] = [];
  for (let start = from; start <= current; start = nextStep(step, start)) bars.push({ start, end: nextStep(step, start), rows: rows.get(start) ?? 0, current: start === current });
  return { from, to: nextStep(step, current), bars };
}

/** A click or a drag on the chart of the last 8 weeks, snapped to whole steps (DEC-ED-92). */
export function stepSelection(result: DateRangeV2, bars: readonly StepBar[], start: number, end: number): ChartSelection | null {
  const hit = bars.filter((bar) => msOf(bar.end) > start && msOf(bar.start) < end);
  const first = hit[0];
  const last = hit.at(-1);
  if (!first || !last) return null;
  return {
    from: first.start,
    to: last.start,
    range: [msOf(first.start), msOf(last.end)],
    unit: result.step,
    count: hit.length,
    rows: hit.reduce((sum, bar) => sum + bar.rows, 0),
    current: last.current,
  };
}

/** The steps between the step of the last value and the current one, none of them counted: what is missing when behind. */
export function missingSteps(result: DateRangeV2, bars: readonly StepBar[]): StepBar[] {
  if (result.lastAt === null) return bars.filter((bar) => !bar.current);
  const lastStep = stepStart(result.step, result.lastAt.slice(0, 10));
  return bars.filter((bar) => bar.start > lastStep && !bar.current);
}

/** The setting Behind when older than as it holds now: as chosen, else as it ran, else the default of its step (DEC-ED-90). */
export const limitOf = (result: DateRangeV2, chosen: BehindLimit | null): BehindLimit => chosen ?? result.limit ?? BEHIND_DEFAULT[result.step];

/** The verdict under a setting (DEC-ED-90). */
export const verdictOf = (result: DateRangeV2, limit: BehindLimit) => dateRangeVerdict(result, limit);

/** A tile of the dates (DEC-ED-88): the first value, the Reliable Since of the Resource Card, or today. */
export type DateTile = 'first' | 'reliable' | 'today';

/**
 * The period between two tiles (DEC-ED-88): before Reliable Since, from it, the whole of it from the first value without
 * a Reliable Since, or nothing, when Reliable Since lies before the first value; its days, its rows, its share of all.
 */
export interface DateLink {
  readonly kind: 'before' | 'from' | 'whole' | 'none';
  /** Whether all of it lies from Reliable Since, which lies before the first value. */
  readonly allTrusted: boolean;
  readonly from: string;
  readonly to: string;
  /** Its length in days, from its first day to the day after its last, today counted as the end of the last. */
  readonly days: number;
  readonly rows: number;
  readonly share: number;
}

/**
 * The dates of Date range in the order they come, with the periods between them (DEC-ED-88): the first value,
 * Reliable Since and today, Reliable Since on or before the first value coming first. A Reliable Since after today
 * stands after it, without a period to it.
 */
export function datesOf(result: DateRangeV2): { tiles: DateTile[]; links: (DateLink | null)[] } {
  const firstDay = result.firstAt?.slice(0, 10) ?? null;
  const reliable = result.reliableSince;
  const total = result.rows;
  const upToToday = result.rows - result.after;
  const before = result.beforeRows ?? 0;
  const days = (from: string, to: string) => Math.round((msOf(to) - msOf(from)) / DAY_MS);
  const share = (rows: number) => (total > 0 ? rows / total : 0);
  if (firstDay === null) return { tiles: reliable && reliable <= result.today ? ['reliable', 'today'] : ['today'], links: reliable && reliable <= result.today ? [null] : [] };
  if (!reliable) return { tiles: ['first', 'today'], links: [{ kind: 'whole', allTrusted: false, from: firstDay, to: result.today, days: days(firstDay, result.today), rows: upToToday, share: share(upToToday) }] };
  if (reliable <= firstDay) {
    return {
      tiles: ['reliable', 'first', 'today'],
      links: [
        { kind: 'none', allTrusted: true, from: reliable, to: firstDay, days: days(reliable, firstDay), rows: 0, share: 0 },
        { kind: 'from', allTrusted: true, from: firstDay, to: result.today, days: days(firstDay, result.today), rows: upToToday, share: share(upToToday) },
      ],
    };
  }
  if (reliable > result.today) {
    return { tiles: ['first', 'today', 'reliable'], links: [{ kind: 'before', allTrusted: false, from: firstDay, to: result.today, days: days(firstDay, result.today), rows: upToToday, share: share(upToToday) }, null] };
  }
  return {
    tiles: ['first', 'reliable', 'today'],
    links: [
      { kind: 'before', allTrusted: false, from: firstDay, to: addDays(reliable, -1), days: days(firstDay, reliable), rows: before, share: share(before) },
      { kind: 'from', allTrusted: false, from: reliable, to: result.today, days: days(reliable, result.today), rows: upToToday - before, share: share(upToToday - before) },
    ],
  };
}

/**
 * How long a period is, as the prototype says it: in days under 14, in weeks under 61 days, in months under two years,
 * else in years and months.
 */
export function lengthOf(days: number): { years: number; months: number; weeks: number; days: number } {
  if (days < 14) return { years: 0, months: 0, weeks: 0, days };
  if (days < 61) return { years: 0, months: 0, weeks: Math.round(days / 7), days: 0 };
  const months = Math.round(days / 30.44);
  if (months < 24) return { years: 0, months, weeks: 0, days: 0 };
  return { years: Math.floor(months / 12), months: months % 12, weeks: 0, days: 0 };
}

/** The rows of today so far, for the Today tile (DEC-ED-88). */
export const rowsToday = (result: DateRangeV2): number => result.recent.find((one) => one.day === result.today)?.rows ?? 0;

/** How many days lie from the first value to today, both counted: the days a step of a day could have a value on. */
export const daysUpToToday = (result: DateRangeV2): number => (result.firstAt ? Math.round((msOf(result.today) - msOf(result.firstAt.slice(0, 10))) / DAY_MS) + 1 : 0);

// ----------------------------------------------------------------------------------------------------------------
// Days as the language of the page writes them

type Language = 'nl' | 'en';
const LOCALE: Readonly<Record<Language, string>> = { nl: 'nl-BE', en: 'en-GB' };
const format = (language: Language, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(LOCALE[language], { ...options, timeZone: 'UTC' });

/** A day: 5 Dec 2026. */
export const dayWords = (day: string, language: Language): string => format(language, { day: 'numeric', month: 'short', year: 'numeric' }).format(msOf(day));
/** A day with its weekday: Sat 5 Dec 2026. */
export const weekdayWords = (day: string, language: Language): string => format(language, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }).format(msOf(day));
/** A day without its year: 2 Nov. */
export const dayMonthWords = (day: string, language: Language): string => format(language, { day: 'numeric', month: 'short' }).format(msOf(day));
/** A day with its weekday, without its year: Mon 2 Nov. */
export const weekdayMonthWords = (day: string, language: Language): string => format(language, { weekday: 'short', day: 'numeric', month: 'short' }).format(msOf(day));
/** A month: Nov 2026. */
export const monthWords = (day: string, language: Language): string => format(language, { month: 'short', year: 'numeric' }).format(msOf(day));
/** Two months as a period, as short as the language writes it: Jul – Dec 2024, Dec 2023 – Jun 2024; one month as that month. */
export const monthSpanWords = (from: string, to: string, language: Language): string =>
  from.slice(0, 7) === to.slice(0, 7) ? monthWords(from, language) : format(language, { month: 'short', year: 'numeric' }).formatRange(msOf(from), msOf(to));
/** The name of the weekday of a day: Monday. */
export const weekdayName = (day: string, language: Language): string => format(language, { weekday: 'long' }).format(msOf(day));
/** Two days as a period, as short as the language writes it: 26–30 Oct 2026; one day as that day. */
export const spanWords = (from: string, to: string, language: Language): string =>
  from === to ? dayWords(from, language) : format(language, { day: 'numeric', month: 'short', year: 'numeric' }).formatRange(msOf(from), msOf(to));
/** Two days as a pair, as short as the language writes them, joined by the word given: 21 and 28 Jul 2025. */
export const pairWords = (from: string, to: string, language: Language, and: string): string => spanWords(from, to, language).replace(/\s*–\s*/, ` ${and} `);

/** The ISO week of a day and its year, such as 45 and 2026. */
export function weekOf(day: string): { week: number; year: number } {
  const monday = msOf(stepStart('week', day));
  const thursday = monday + 3 * DAY_MS;
  const year = new Date(thursday).getUTCFullYear();
  return { week: Math.floor((thursday - Date.UTC(year, 0, 1)) / DAY_MS / 7) + 1, year };
}
