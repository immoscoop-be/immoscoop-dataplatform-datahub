import {
  addDays,
  type DateStep,
  isoWeekday,
  type StrangeCase,
  type StrangeKind,
  stepAfter,
  stepStart,
  volumeBlocksOf,
  type VolumeNumbers,
  type VolumeResult,
  type VolumeStep,
  type VolumeUnit,
} from '@datahub/contracts/eda';
import type { EdaSource } from '../catalogue.js';
import { indexed, type Outcome, type ProbeContext, type RunnableProbe } from './probe.js';
import { AnswerMismatch, baseType, countOf, dayLiteral, dayOf, heading, quote, whereOf } from './sql.js';
import { mostWeekday, stepCountsOf, stepOf } from './step.js';

/**
 * Volume over time (FR-ED-09, DEC-ED-81, TR-ED-03): set on the date its role names and any other date, each with its
 * own result. It counts the rows per day of its date, never the sum of a field, and has no setting (DEC-ED-81). Its
 * result per date: every day from the first to the last; the common numbers per block size (DEC-ED-83); and the strange
 * cases, the days and periods outside the days around them, found with the weekly rhythm taken out (DEC-ED-84,
 * DEC-ED-93). A date whose rows come once a week or once a month is counted per that period instead, the step found from
 * its own days by the rule of Date range (DEC-ED-120): its periods, its common numbers per 1 to 4 of them and its strange
 * periods, without a weekly rhythm. On an aggregate the band has no smallest width (DEC-ED-123 (1)). A setting an EDA
 * kept from before, the measure (DEC-ED-23) or the empty weekends (DEC-ED-59), is dropped.
 */

/** The blocks of days the current EDA judges how calm it is over, from a Monday (DEC-ED-23, DEC-CM-29). */
export const BLOCKS = [7, 14, 21, 28] as const;

/**
 * The unit of a date as the current EDA counted it, and Impossible values and Dig into still count it: the week from a
 * Monday for the period of an aggregate, a day otherwise. Volume over time counts per day, or per the step of its date
 * (DEC-ED-81, DEC-ED-120).
 */
export function unitOf(source: EdaSource, field: string): 'day' | 'week' {
  const role = source.resource.fields.find((candidate) => candidate.name === field)?.role;
  return role === 'period' ? 'week' : 'day';
}

/** The role of the field that adds up, for the model types that have one: what Distribution of categories weighs by. */
export function addingRole(source: EdaSource): 'addsUp' | 'measure' | null {
  const type = source.resource.modelType;
  return type === 'aggregate' ? 'addsUp' : type === 'fact' ? 'measure' : null;
}

/**
 * The field that adds up a Resource starts from (DEC-ED-33): the first Key Field that adds up, else the first field
 * that does; null for a model type without one. A unique count never adds up.
 */
export function addingField(source: EdaSource): string | null {
  const role = addingRole(source);
  if (!role) return null;
  const adding = source.resource.fields.filter((field) => field.role === role);
  return (adding.find((field) => field.keyField) ?? adding[0])?.name ?? null;
}

/** The settings an EDA kept from before, which a run drops: the measure (DEC-ED-81) and the empty weekends (DEC-ED-59). */
const GONE = new Set(['measure', 'mayBeEmpty']);

function volumeParams(given: Record<string, unknown>): Record<string, unknown> | string {
  const other = Object.keys(given).find((name) => !GONE.has(name));
  return other === undefined ? {} : `Volume over time has no parameter ${other}.`;
}

/** The period a value of a date falls in, as SQL: its day, or the week from a Monday for the period of an aggregate. */
export function periodSql(source: EdaSource, field: string): string {
  const type = source.resource.fields.find((candidate) => candidate.name === field)?.dataType ?? null;
  const day = dayOf(field, type);
  return unitOf(source, field) === 'week' ? `date_trunc(${day}, week(monday))` : day;
}

/** The day a value of a date falls on, as SQL: a moment on its day in Brussels. */
function daySql(source: EdaSource, field: string): string {
  return dayOf(field, source.resource.fields.find((candidate) => candidate.name === field)?.dataType ?? null);
}

/**
 * One scan of the table, each date it is set on beside the others: per date and day its rows (DEC-ED-81). Rows without
 * a value for a date are left out of that date; they count only in the rows it read, date -1, the rows of its first
 * date with a value or without (DEC-UX-426).
 */
export function volumeSql(context: ProbeContext): string {
  const { source, fields } = context;
  const days = fields.map((field, index) => `struct(${index} as date_index, ${daySql(source, field)} as day)`);
  return `${heading('volumeOverTime', source)}
with eda_days as (
  select
    eda_dated.date_index,
    eda_dated.day,
    count(*) as row_count
  from ${quote(source.fullName)}
  cross join unnest([
    ${days.join(',\n    ')}
  ]) as eda_dated${whereOf(context, [], '  ')}
  group by 1, 2
)
select
  date_index,
  format_date('%F', day) as day,
  row_count
from eda_days
where eda_days.day is not null
union all
select
  -1,
  cast(null as string),
  coalesce(sum(row_count), 0)
from eda_days
where date_index = 0
order by 1, 2`;
}

// ----------------------------------------------------------------------------------------------------------------
// Days, as `YYYY-MM-DD`

const DAY = 86_400_000;
const timeOf = (day: string) => Date.parse(`${day}T00:00:00Z`);
/** The Monday of the week a day is in. */
export const mondayOf = (day: string) => addDays(day, 1 - isoWeekday(day));

/** A value and the start of the period or block it is of. */
interface Valued {
  value: number;
  start: string;
}

/** A share between 0 and 1 of sorted numbers, between the two nearest where it falls between them; 0 without any. */
export function quantile(sorted: readonly number[], share: number): number {
  const position = (sorted.length - 1) * share;
  const below = Math.floor(position);
  const low = sorted[below] ?? 0;
  const high = sorted[Math.min(below + 1, sorted.length - 1)] ?? low;
  return low + (high - low) * (position - below);
}

const ascending = (values: readonly number[]) => [...values].sort((a, b) => a - b);
const meanOf = (values: readonly number[]) => (values.length > 0 ? values.reduce((sum, value) => sum + value, 0) / values.length : 0);
/** The standard deviation of a sample, over n − 1; 0 for fewer than two values. */
const sdOf = (values: readonly number[]) => {
  if (values.length < 2) return 0;
  const average = meanOf(values);
  return Math.sqrt(values.reduce((sum, value) => sum + (value - average) ** 2, 0) / (values.length - 1));
};

/** How calm the volume is in one unit (DEC-ED-23), as the current EDA shows it: the standard deviation of a sample. */
export function calm(days: VolumeUnit['days'], values: readonly Valued[]): VolumeUnit | null {
  const first = values[0];
  if (!first) return null;
  const numbers = values.map((entry) => entry.value);
  const sorted = ascending(numbers);
  const lowest = values.reduce((low, entry) => (entry.value < low.value ? entry : low), first);
  const highest = values.reduce((high, entry) => (entry.value > high.value ? entry : high), first);
  return {
    days,
    average: meanOf(numbers),
    sd: sdOf(numbers),
    p25: quantile(sorted, 0.25),
    median: quantile(sorted, 0.5),
    p75: quantile(sorted, 0.75),
    lowest: { value: lowest.value, start: lowest.start },
    highest: { value: highest.value, start: highest.start },
  };
}

/** The days of one date as the answer gives them: only those with rows. */
export interface Counted {
  start: string;
  rows: number;
}

/** A period of a result: a day, a week or a month, by its first day, with its rows. */
type Period = VolumeResult['periods'][number];

/**
 * How calm it is per unit as the current EDA shows it (DEC-ED-23): a day, and 7, 14, 21 and 28 days back from the
 * Monday on or after the last complete day, leaving out a block with a day without rows.
 */
function unitsOf(periods: readonly Period[], complete: readonly Period[]): VolumeUnit[] {
  const units: VolumeUnit[] = [];
  const day = calm(1, complete.filter((period) => period.rows > 0).map((period) => ({ value: period.rows, start: period.start })));
  if (day) units.push(day);
  const lastComplete = complete.at(-1);
  const first = periods[0]?.start;
  if (!lastComplete || first === undefined) return units;
  const anchor = mondayOf(addDays(lastComplete.start, 1));
  const indexOf = (start: string) => Math.round((timeOf(start) - timeOf(first)) / DAY);
  for (const days of BLOCKS) {
    const blocks: Valued[] = [];
    for (let back = 1; ; back += 1) {
      const start = addDays(anchor, -back * days);
      if (start < first) break;
      const inside = periods.slice(indexOf(start), indexOf(start) + days);
      if (inside.some((period) => period.rows === 0)) continue;
      blocks.push({ value: inside.reduce((sum, period) => sum + period.rows, 0), start });
    }
    const block = calm(days, blocks.reverse());
    if (block) units.push(block);
  }
  return units;
}

/**
 * The common numbers per block size (DEC-ED-83): per day, blocks of a day, or of 7, 14, 21 or 28 days from the Monday on
 * or before the first day; per week or per month, blocks of 1 to 4 of its periods from its first period (DEC-ED-120). A
 * block counts when all its periods lie between the first and the last and its last period is complete, its last day
 * before today. A period without rows counts with 0.
 */
export function numbersOf(periods: readonly Period[], today: string, step: DateStep = 'day'): VolumeNumbers[] {
  const first = periods[0]?.start;
  const last = periods.at(-1)?.start;
  if (first === undefined || last === undefined) return [];
  const rowsOn = new Map(periods.map((period) => [period.start, period.rows]));
  const numbers: VolumeNumbers[] = [];
  for (const size of volumeBlocksOf(step)) {
    const sums: number[] = [];
    for (let start = step === 'day' && size > 1 ? mondayOf(first) : first; start <= last; start = stepAfter(step, start, size)) {
      const end = stepAfter(step, start, size - 1);
      if (start < first || end > last || stepAfter(step, end) > today) continue;
      let sum = 0;
      for (let period = start; period <= end; period = stepAfter(step, period)) sum += rowsOn.get(period) ?? 0;
      sums.push(sum);
    }
    if (sums.length === 0) continue;
    const sorted = ascending(sums);
    numbers.push({ days: size, blocks: sums.length, average: meanOf(sums), sd: sdOf(sums), p25: quantile(sorted, 0.25), median: quantile(sorted, 0.5), p75: quantile(sorted, 0.75) });
  }
  return numbers;
}

/** The days around a day that its weekly rhythm is measured over: 45 before it and 45 after it, 13 weeks (DEC-ED-93). */
export const RHYTHM_DAYS = 45;
/** The days before and after a day it is judged against: 45 each, the 13 weeks of its weekly rhythm (DEC-ED-118). */
export const AROUND_DAYS = 45;
/** The days next to a day, on either side, left out of the days it is judged against, so that a stretch does not lift its own band (DEC-ED-118). */
export const NEXT_DAYS = 7;
/** The width of the band outside which a day is strange, in IQRs beyond P25 and P75 (DEC-ED-117). */
export const BAND = 2;
/** The smallest reach of the band on either side of the usual, in square roots of the usual rows a day: how much a count wobbles by chance (DEC-ED-119 (1)). */
export const LEAST_REACH = 3;
/** The usual rows that days without rows in a row would have given, from which they are a strange case (DEC-ED-119 (2)). */
export const LEAST_MISSED_ROWS = 5;
/** The periods before and after a week or a month it is judged against: 6 each (DEC-ED-120). */
export const AROUND_PERIODS = 6;
/** The periods next to a week or a month, on either side, left out of the periods it is judged against (DEC-ED-120). */
export const NEXT_PERIODS = 1;

/**
 * How the periods of a result are judged (DEC-ED-118 to DEC-ED-120, DEC-ED-123): against how many periods before and
 * after them, without how many next to them on either side; whether the weekly rhythm is taken out first, for days only;
 * and whether the band reaches at least as far as a count wobbles by chance, never on an aggregate, whose rows are its
 * groups.
 */
export interface Judged {
  around: number;
  next: number;
  rhythm: boolean;
  leastReach: boolean;
}

/** Days, as counted on a Resource that is no aggregate (DEC-ED-93, DEC-ED-118, DEC-ED-119). */
export const DAYS_JUDGED: Judged = { around: AROUND_DAYS, next: NEXT_DAYS, rhythm: true, leastReach: true };

/** How the periods of a step are judged, on an aggregate or not (DEC-ED-120, DEC-ED-123 (1)). */
export function judgedOf(step: DateStep, aggregate: boolean): Judged {
  const per = step === 'day' ? DAYS_JUDGED : { around: AROUND_PERIODS, next: NEXT_PERIODS, rhythm: false, leastReach: true };
  return aggregate ? { ...per, leastReach: false } : per;
}

/**
 * The mean of numbers without the days without rows, and without the `cut` lowest and the `cut` highest when more than
 * 2 × `cut` + 1 remain; 0 without any (DEC-ED-93 (1)).
 */
export function trimmedMean(values: readonly number[], cut: number): number {
  const sorted = ascending(values.filter((value) => value > 0));
  const kept = sorted.length > 2 * cut + 1 ? sorted.slice(cut, sorted.length - cut) : sorted;
  return meanOf(kept);
}

/**
 * How busy the weekday of each day usually is (DEC-ED-93 (1)): over the days 45 before it to 45 after it, the mean of
 * those on its weekday, itself among them, without their lowest and highest, against the mean of all of them, without
 * their three lowest and three highest; the days without rows left out of both. 1 where either is 0.
 */
export function weekdayFactors(rows: readonly number[]): number[] {
  return rows.map((_, index) => {
    const all: number[] = [];
    const same: number[] = [];
    for (let other = Math.max(0, index - RHYTHM_DAYS); other <= Math.min(rows.length - 1, index + RHYTHM_DAYS); other += 1) {
      all.push(rows[other] ?? 0);
      if ((other - index) % 7 === 0) same.push(rows[other] ?? 0);
    }
    const everyDay = trimmedMean(all, 3);
    const weekday = trimmedMean(same, 1);
    return everyDay && weekday ? weekday / everyDay : 1;
  });
}

/** The band of the days around a case: their P25, median, P75 and mean, its IQR, and its edges (DEC-ED-117 to DEC-ED-119). */
export interface Band {
  p25: number;
  median: number;
  p75: number;
  iqr: number;
  mean: number;
  low: number;
  high: number;
}

/**
 * The band of the periods around the periods `from` to `until`, of the numbers given (DEC-ED-118, DEC-ED-120): for days
 * the 45 days before them and the 45 after, without the 7 next to them on either side; for weeks or months the 6 before
 * and the 6 after, without the one on either side; null without any. Its edges lie 2 × IQR beyond P25 and P75
 * (DEC-ED-117), and at least 3 × the square root of their mean, at least 1, on either side of that mean (DEC-ED-119 (1)),
 * except on an aggregate (DEC-ED-123 (1)).
 */
export function bandOf(adjusted: readonly number[], from: number, until: number, judged: Judged = DAYS_JUDGED): Band | null {
  const around: number[] = [];
  for (let other = Math.max(0, from - judged.around); other <= Math.min(adjusted.length - 1, until + judged.around); other += 1) {
    if (other < from - judged.next || other > until + judged.next) around.push(adjusted[other] ?? 0);
  }
  if (around.length === 0) return null;
  const sorted = ascending(around);
  const p25 = quantile(sorted, 0.25);
  const p75 = quantile(sorted, 0.75);
  const iqr = p75 - p25;
  const mean = meanOf(around);
  const [low, high] = [p25 - BAND * iqr, p75 + BAND * iqr];
  if (!judged.leastReach) return { p25, median: quantile(sorted, 0.5), p75, iqr, mean, low, high };
  const reach = LEAST_REACH * Math.sqrt(Math.max(mean, 1));
  return { p25, median: quantile(sorted, 0.5), p75, iqr, mean, low: Math.min(low, mean - reach), high: Math.max(high, mean + reach) };
}

/**
 * The strange cases of complete periods in a row (DEC-ED-84, DEC-ED-93, DEC-ED-120): per day each day divided by how
 * busy its weekday usually is, a week or a month as it is; then strange outside the band of the periods around it
 * (DEC-ED-117, DEC-ED-118), Higher above it, Lower below it. Strange periods of one kind in a row join into one case,
 * judged against the periods around it. Periods without rows in a row are a case Without rows only when the periods
 * around them would usually have given at least 5 rows over them: the mean of their band times the factor of each of
 * their weekdays (DEC-ED-119 (2)). What it says is turned back into rows a period, a day on its weekdays: the band times
 * the mean of their factors. Most strange first: how far it lies outside the middle half of its band, in IQRs.
 */
export function strangeOf(periods: readonly Period[], judged: Judged = DAYS_JUDGED): StrangeCase[] {
  const rows = periods.map((period) => period.rows);
  const factors = judged.rhythm ? weekdayFactors(rows) : rows.map(() => 1);
  const adjusted = rows.map((value, index) => value / (factors[index] ?? 1));
  const kindOf = (index: number): StrangeKind | null => {
    if (rows[index] === 0) return 'none';
    const band = bandOf(adjusted, index, index, judged);
    const value = adjusted[index] ?? 0;
    return band === null ? null : value > band.high ? 'higher' : value < band.low ? 'lower' : null;
  };
  const runs: { kind: StrangeKind; from: number; until: number }[] = [];
  for (let index = 0; index < periods.length; index += 1) {
    const kind = kindOf(index);
    if (!kind) continue;
    const before = runs.at(-1);
    if (before && before.kind === kind && before.until === index - 1) before.until = index;
    else runs.push({ kind, from: index, until: index });
  }
  const banded = runs.map((run) => ({ ...run, band: bandOf(adjusted, run.from, run.until, judged) }));
  const missed = (band: Band | null, from: number, until: number) => (band ? factors.slice(from, until + 1).reduce((sum, factor) => sum + band.mean * factor, 0) : 0);
  const kept = banded.filter(({ kind, band, from, until }) => kind !== 'none' || missed(band, from, until) >= LEAST_MISSED_ROWS);
  const cases = kept.map(({ kind, from, until, band: found }): StrangeCase => {
    const band = found ?? { p25: 0, median: 0, p75: 0, iqr: 0, mean: 0, low: 0, high: 0 };
    const count = until - from + 1;
    const span = (values: readonly number[]) => values.slice(from, until + 1);
    const factor = meanOf(span(factors));
    const level = meanOf(span(adjusted));
    const score = kind === 'higher' ? (level - band.p75) / Math.max(1e-9, band.iqr) : (band.p25 - level) / Math.max(1e-9, band.iqr);
    return {
      kind,
      from: periods[from]?.start ?? '',
      until: periods[until]?.start ?? '',
      days: count,
      rows: span(rows).reduce((sum, value) => sum + value, 0),
      usual: { p25: band.p25 * factor, median: band.median * factor, p75: band.p75 * factor },
      score,
    };
  });
  return cases.sort((a, b) => b.score - a.score);
}

/**
 * What the step of a date is found from (DEC-ED-120): its days with rows, as the rule of Date range counts them.
 * Not decided: the rule names no least number of days, so a date with a single day with rows takes a week, or a month on
 * a 1st, as Date range does with it. Asked of Max.
 */
export function volumeStepOf(counted: readonly Counted[]): { unit: DateStep; found: VolumeStep } {
  const counts = stepCountsOf(counted.filter((day) => day.rows > 0).map((day) => day.start));
  const unit = stepOf(counts);
  const weekday = unit === 'week' ? mostWeekday(counts) : null;
  const onStep = unit === 'month' ? counts.firstOfMonth : unit === 'week' ? Math.max(...counts.weekdayValues) : counts.values;
  return { unit, found: { weekday, days: counts.values, onStep } };
}

/**
 * The volume of one date (DEC-ED-81, DEC-ED-120), counted per the step found from its own days: every period from the
 * first to the last, a day, a week from the weekday most of its days fall on or a month from its 1st, the periods
 * without rows among them; the current period, not complete yet, which never counts as empty; how calm it is per unit as
 * the current EDA shows it, per day only; and for edaV2 the usual rows of a period, the common numbers per block size and
 * the strange cases, of the complete periods, those whose last day lies before today. On an aggregate the band of the
 * strange cases has no smallest width (DEC-ED-123 (1)).
 */
export function volumeOf(counted: readonly Counted[], today: string, options: { aggregate?: boolean } = {}): VolumeResult {
  const sorted = [...counted].sort((a, b) => a.start.localeCompare(b.start));
  const { unit, found } = volumeStepOf(sorted);
  const weekday = found.weekday ?? 1;
  const startOf = (day: string) => stepStart(unit, day, weekday);
  const first = sorted[0]?.start;
  const last = sorted.at(-1)?.start;
  if (first === undefined || last === undefined) return { unit, periods: [], empty: [], current: null, units: [], today, usual: null, numbers: [], strange: [], stepFound: found };

  const byStart = new Map<string, number>();
  for (const day of sorted) byStart.set(startOf(day.start), (byStart.get(startOf(day.start)) ?? 0) + day.rows);
  const periods: Period[] = [];
  for (let start = startOf(first); start <= startOf(last); start = stepAfter(unit, start)) periods.push({ start, rows: byStart.get(start) ?? 0 });

  const now = startOf(today);
  const current = periods[0] && periods[0].start <= now && now <= startOf(last) ? now : null;
  const empty = periods.filter((period) => period.rows === 0 && period.start !== now).map((period) => period.start);
  // Only complete periods count: those whose last day lies before today.
  const complete = periods.filter((period) => stepAfter(unit, period.start) <= today);
  const withRows = ascending(complete.filter((period) => period.rows > 0).map((period) => period.rows));
  return {
    unit,
    periods,
    empty,
    current,
    units: unit === 'day' ? unitsOf(periods, complete) : [],
    today,
    usual: withRows.length > 0 ? { p25: quantile(withRows, 0.25), p75: quantile(withRows, 0.75) } : null,
    numbers: numbersOf(periods, today, unit),
    strange: strangeOf(complete, judgedOf(unit, options.aggregate ?? false)),
    stepFound: found,
  };
}

/**
 * Its answer, a row per date and day with rows, as a result per date, counted per the step of that date: look at this
 * with a period without rows. On an aggregate, whose rows are its groups, the band has no smallest width (DEC-ED-123 (1)).
 */
export function volumeResults(rows: readonly Record<string, unknown>[], { source, fields, today }: ProbeContext): Outcome[] {
  const perDate = fields.map((): Counted[] => []);
  for (const row of rows) {
    const index = countOf(row.date_index);
    // All the rows it read, not a date (DEC-UX-426).
    if (index < 0) continue;
    const start = typeof row.day === 'string' ? row.day.slice(0, 10) : null;
    if (!start || !/^\d{4}-\d{2}-\d{2}$/.test(start) || !perDate[index]) throw new AnswerMismatch('a day of the volume has no date or no field');
    perDate[index].push({ start, rows: countOf(row.row_count) });
  }
  return fields.map((field, index) => {
    const data = volumeOf(perDate[index] ?? [], today, { aggregate: source.resource.modelType === 'aggregate' });
    return { subject: field, data, reading: data.empty.length > 0 ? 'look' : 'expected' };
  });
}

/** The rows it read: those of its first date, with a value or without, date -1; null when its answer does not tell them (DEC-UX-426). */
export function volumeRowsRead(rows: readonly Record<string, unknown>[]): number | null {
  const all = rows.find((row) => countOf(row.date_index) < 0);
  return all ? countOf(all.row_count) : null;
}

// ----------------------------------------------------------------------------------------------------------------
// Opened in Query per week or per month (DEC-ED-120, DEC-ED-123 (5))

/**
 * How a date counted per week or per month opens in Query: its step, the ISO weekday its weeks run from, and the fields
 * its rows are counted per besides, the groups of a selection of periods; none for the date alone.
 */
export interface VolumePer {
  step: 'week' | 'month';
  weekday: number;
  groups: readonly string[];
}

/** The weekdays as BigQuery names them in `week(…)`, Monday first, as ISO counts them. */
const WEEKDAY_NAMES = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'] as const;

/**
 * The fields a selection of periods is counted per (DEC-ED-123 (5)): those the Resource is grouped by, the date left out.
 * Not decided: DEC-ED-123 (5) says "per group" and the drawing groups the aggregate by lead_source, its one field of
 * that role; a Resource without such a field, such as one that is no aggregate, counts per period alone. Asked of Max.
 */
export function groupsOf(source: EdaSource, field: string): string[] {
  return source.resource.fields.filter((one) => one.role === 'groupedBy' && one.name !== field).map((one) => one.name);
}

/**
 * The first and the last period a selection reads of a date, by their first day: from the condition on the date that
 * says a day or a range of days, its first day and the day before its end; null on a side it leaves open.
 */
function boundsOf(context: ProbeContext, field: string, start: (day: string) => string): [string | null, string | null] {
  const isDay = (value: unknown): value is string => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
  for (const condition of context.selection?.where ?? []) {
    if (condition.field !== field) continue;
    if (condition.kind === 'equals' && isDay(condition.value)) return [start(condition.value), start(condition.value)];
    if (condition.kind === 'range' && (isDay(condition.from) || isDay(condition.before))) {
      return [isDay(condition.from) ? start(condition.from) : null, isDay(condition.before) ? start(addDays(condition.before, -1)) : null];
    }
  }
  return [null, null];
}

/**
 * The query of a date counted per week or per month as a User opens it in Query (DEC-ED-120, DEC-ED-123 (5)): its rows
 * per period, a period without rows included, as its chart draws them; a selection of periods per period and per group,
 * so that the User sees which groups make its rows, a period without rows kept without a group. Its periods run from the
 * first the selection reads to its last, or from the first with rows to the last with rows; a period computed from a
 * moment has its own name, `_on` for `_at`. It reads the rows of the selection, as the EDA-Probe does.
 */
export function volumePeriodQuery(context: ProbeContext, per: VolumePer): { sql: string; legend: string[] } {
  const { source } = context;
  const field = context.fields[0] ?? '';
  const dataType = source.resource.fields.find((candidate) => candidate.name === field)?.dataType ?? null;
  const moment = ['TIMESTAMP', 'DATETIME'].includes(baseType(dataType));
  const name = moment ? field.replace(/_at$/, '_on') : field;
  const column = quote(name);
  const groups = per.groups.map(quote);
  const unit = per.step === 'week' ? `week(${WEEKDAY_NAMES[per.weekday - 1] ?? 'monday'})` : 'month';
  const [from, until] = boundsOf(context, field, (day) => stepStart(per.step, day, per.weekday));
  const lower = from ? dayLiteral(from) : `(select min(${column}) from counted)`;
  const upper = until ? dayLiteral(until) : `(select max(${column}) from counted)`;
  const by = ['1', ...groups.map((_, index) => String(index + 2))].join(', ');
  const sql = `${heading('volumeOverTime', source)}
with counted as (
  select
    date_trunc(${dayOf(field, dataType)}, ${unit}) as ${column},${groups.map((group) => `\n    ${group},`).join('')}
    count(*) as row_count
  from ${quote(source.fullName)}${whereOf(context, [], '  ')}
  group by ${by}
),
${per.step}s as (
  select ${column}
  from unnest(generate_date_array(${lower}, ${upper}, interval 1 ${per.step})) as ${column}
)
select
  ${[column, ...groups, 'coalesce(counted.row_count, 0) as row_count'].join(',\n  ')}
from ${per.step}s
left join counted using (${column})
order by ${[column, ...groups].join(', ')}`;
  const weekday = WEEKDAY_NAMES[per.weekday - 1] ?? 'monday';
  const period = per.step === 'week' ? `the week, from its ${weekday.charAt(0).toUpperCase()}${weekday.slice(1)}` : 'the month, from its 1st';
  const legend = [
    `${name}: ${period}${moment ? `, that of ${field} on its day in Brussels` : ''}; a ${per.step} without rows included`,
    ...per.groups.map((group) => `${group}: a value of it with rows in that ${per.step}, a row per value; none for a ${per.step} without rows`),
    `row_count: the rows in that ${per.step}${per.groups.length === 0 ? '' : per.groups.length === 1 ? ' with that value' : ' with those values'}; 0 for a ${per.step} without rows`,
  ];
  return { sql, legend };
}

/** What each column of its answer holds: a row per date and day with rows, and one with all the rows it reads (DEC-ED-44). */
export function volumeLegend({ fields }: ProbeContext): string[] {
  return [
    `date_index: the date, ${indexed(fields)}; -1 for all the rows it reads`,
    'day: a day with rows, a moment on its day in Brussels; a day without rows has no row',
    'row_count: the rows on that day; for -1, all the rows it reads, with a value of the date or without',
  ];
}

export const volumeOverTime: RunnableProbe = {
  key: 'volumeOverTime',
  params: volumeParams,
  sql: volumeSql,
  results: volumeResults,
  rowsRead: volumeRowsRead,
  legend: volumeLegend,
};
