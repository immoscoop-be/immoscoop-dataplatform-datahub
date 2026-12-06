import {
  addDays,
  BEHIND_DEFAULT,
  BEHIND_LIMIT_KEYS,
  type BehindLimit,
  type DateRangeResult,
  type DateStep,
  type DayRows,
  dateRangeVerdict,
  isBehindLimit,
} from '@datahub/contracts/eda';
import type { EdaSource } from '../catalogue.js';
import { indexed, type Outcome, type ProbeContext, type RunnableProbe } from './probe.js';
import { AnswerMismatch, baseType, countOf, dayLiteral, dayOf, heading, jsonOf, quote, TIME_ZONE, whereOf } from './sql.js';
import { mondayOf, unitOf } from './volume.js';

/**
 * Date range (FR-ED-18, DEC-ED-34, DEC-ED-87 to DEC-ED-94, TR-ED-03): set on the date its role names, which it needs,
 * and any other date, each with its own result. It answers three questions on one field: whether it is still loaded,
 * since when it can be trusted and what step it takes. One scan of the table gives per date its rows per day, and from
 * them its first value and its last value up to today, its rows before the Reliable Since of the Resource Card and
 * after today, how many of its rows carry a time, its days per weekday and on the 1st of a month, the days off a week
 * and off a month, and its rows per day over the last 8 weeks. eda finds its step and its verdict from them.
 *
 * Its parameter: `behind`, per field the setting Behind when older than (DEC-ED-90), its default following the step of
 * the date. It is a setting of each field: a run on one field keeps those of the others.
 */

/** A date has a time when at least this share of its rows carries a time other than midnight (DEC-ED-94 (1)). */
export const TIMED_SHARE = 0.95;
/** A date takes a step of a week or a month when at least this share of its days falls on it (DEC-ED-94 (2), (3)). */
export const STEP_SHARE = 0.99;
/** How many days off its step the result names, the most rows first (DEC-ED-91). */
export const OFF_TOP = 5;

/** The settings of Behind when older than as kept, per field; anything else left out. */
export function behindOf(params: Record<string, unknown> | undefined): Record<string, BehindLimit> {
  const behind = params?.behind;
  if (typeof behind !== 'object' || behind === null || Array.isArray(behind)) return {};
  return Object.fromEntries(Object.entries(behind).filter((entry): entry is [string, BehindLimit] => isBehindLimit(entry[1])));
}

/**
 * Its parameters from a request, over those kept (DEC-ED-90): per field the setting Behind when older than, one of
 * `aDay`, `twoDays`, `aWeek`, `twoWeeks`, `aMonth` and `twoMonths`, or null to take its default again.
 */
export function dateRangeParams(given: Record<string, unknown>, source: EdaSource, _fields: string[], kept?: Record<string, unknown>): Record<string, unknown> | string {
  const other = Object.keys(given).find((name) => name !== 'behind');
  if (other !== undefined) return `Date range has no parameter ${other}.`;
  const behind = behindOf(kept);
  if (given.behind !== undefined) {
    if (typeof given.behind !== 'object' || given.behind === null || Array.isArray(given.behind)) return 'behind holds per field when it is behind: one of ' + BEHIND_LIMIT_KEYS.join(', ') + '.';
    for (const [field, limit] of Object.entries(given.behind)) {
      if (!source.resource.fields.some((candidate) => candidate.name === field)) return `${field} is no field of this Resource.`;
      if (limit === null) delete behind[field];
      else if (isBehindLimit(limit)) behind[field] = limit;
      else return `Behind when older than is one of ${BEHIND_LIMIT_KEYS.join(', ')}.`;
    }
  }
  return Object.keys(behind).length > 0 ? { behind } : {};
}

/** Its parameters without the setting of one field (DEC-ED-40). */
export function dateRangeParamsWithout(params: Record<string, unknown>, field: string): Record<string, unknown> {
  const { [field]: _gone, ...behind } = behindOf(params);
  return Object.keys(behind).length > 0 ? { behind } : {};
}

/** A value of a date as a moment, SQL: in Brussels for a `TIMESTAMP`, midnight for a `DATE`. */
function momentSql(field: string, dataType: string | null): string {
  const type = baseType(dataType);
  if (type === 'TIMESTAMP') return `datetime(${quote(field)}, '${TIME_ZONE}')`;
  if (type === 'DATETIME') return quote(field);
  return `datetime(${quote(field)})`;
}

/**
 * Whether a value of a date carries a time, SQL (DEC-ED-106): a time other than midnight; for a `TIMESTAMP`, other than
 * midnight in Brussels and other than midnight in UTC, as a feed often loads a day as midnight in UTC. A `DATE` never.
 */
function timedSql(field: string, dataType: string | null): string {
  const type = baseType(dataType);
  if (type === 'TIMESTAMP') return `time(${quote(field)}, '${TIME_ZONE}') != time '00:00:00' and time(${quote(field)}) != time '00:00:00'`;
  if (type === 'DATETIME') return `time(${quote(field)}) != time '00:00:00'`;
  return 'false';
}

/** The first day of the last 8 weeks its answer gives: the 1st of the month 55 days before today (DEC-ED-89). */
export const recentFromOf = (today: string) => `${addDays(today, -55).slice(0, 8)}01`;

/** A day of a date that is off a week: not on the weekday most of its days fall on. */
const OFF_WEEK = 'extract(dayofweek from eda_days.eda_day) != eda_weekdays.eda_weekday';
/** A day of a date that is off a month: not the 1st. */
const OFF_MONTH = 'extract(day from eda_days.eda_day) != 1';
/** A day and its rows, as an element of an array of the answer. */
const DAY_ROWS = "struct(format_date('%F', eda_days.eda_day) as day, eda_days.row_count)";

/** The columns of its answer after `row_count`, empty in the row of all the rows it reads. */
const AFTER_ROWS = 12;

/**
 * One scan of the table, each date it is set on beside the others: per date and day its rows, those that carry a time
 * (DEC-ED-106), and its first and last moment; the weekday most of its days fall on; and per date one row of
 * what Date range reads from them. Rows without a value for a date are left out of that date; they count only in the
 * rows it read, date -1, the rows of its first date with a value or without (DEC-UX-426).
 */
export function dateRangeSql(context: ProbeContext): string {
  const { source, fields, today } = context;
  const dated = fields.map((field, index) => {
    const type = source.resource.fields.find((candidate) => candidate.name === field)?.dataType ?? null;
    return `struct(${index} as date_index, ${dayOf(field, type)} as eda_day, ${momentSql(field, type)} as eda_moment, ${timedSql(field, type)} as eda_timed)`;
  });
  const todayLiteral = dayLiteral(today);
  const before = source.reliableSince ? `sum(if(eda_days.eda_day < ${dayLiteral(source.reliableSince)}, eda_days.row_count, 0))` : 'cast(null as int64)';
  // Monday first, as ISO counts the weekdays; BigQuery counts from Sunday, 1.
  const weekdays = [2, 3, 4, 5, 6, 7, 1].map((weekday) => `countif(extract(dayofweek from eda_days.eda_day) = ${weekday})`);
  return `${heading('dateRange', source)}
with eda_all as (
  select
    eda_dated.date_index,
    eda_dated.eda_day,
    count(*) as row_count,
    countif(eda_dated.eda_timed) as timed_count,
    min(eda_dated.eda_moment) as first_at,
    max(eda_dated.eda_moment) as last_at
  from ${quote(source.fullName)}
  cross join unnest([
    ${dated.join(',\n    ')}
  ]) as eda_dated${whereOf(context, [], '  ')}
  group by 1, 2
),
eda_days as (
  select *
  from eda_all
  where eda_day is not null
),
eda_weekdays as (
  select
    date_index,
    array_agg(eda_weekday order by eda_count desc, eda_weekday limit 1)[offset(0)] as eda_weekday
  from (
    select date_index, extract(dayofweek from eda_day) as eda_weekday, count(*) as eda_count
    from eda_days
    group by 1, 2
  )
  group by 1
)
select
  date_index,
  format_datetime('%FT%R', min(eda_days.first_at)) as first_at,
  format_datetime('%FT%R', max(if(eda_days.eda_day <= ${todayLiteral}, eda_days.last_at, null))) as last_at,
  format_date('%F', max(eda_days.eda_day)) as last_day,
  sum(eda_days.row_count) as row_count,
  sum(eda_days.timed_count) as timed_count,
  count(*) as value_count,
  to_json_string([${weekdays.join(', ')}]) as weekday_values,
  any_value(eda_weekdays.eda_weekday) as weekday,
  countif(extract(day from eda_days.eda_day) = 1) as first_of_month,
  sum(if(eda_days.eda_day > ${todayLiteral}, eda_days.row_count, 0)) as after_count,
  ${before} as before_count,
  to_json_string(array_agg(if(eda_days.eda_day between ${dayLiteral(recentFromOf(today))} and ${todayLiteral}, ${DAY_ROWS}, null) ignore nulls order by eda_days.eda_day)) as recent,
  sum(if(${OFF_WEEK}, eda_days.row_count, 0)) as off_week_rows,
  to_json_string(array_agg(if(${OFF_WEEK}, ${DAY_ROWS}, null) ignore nulls order by eda_days.row_count desc, eda_days.eda_day limit ${OFF_TOP})) as off_week,
  sum(if(${OFF_MONTH}, eda_days.row_count, 0)) as off_month_rows,
  to_json_string(array_agg(if(${OFF_MONTH}, ${DAY_ROWS}, null) ignore nulls order by eda_days.row_count desc, eda_days.eda_day limit ${OFF_TOP})) as off_month
from eda_days
join eda_weekdays using (date_index)
group by 1
union all
select -1, null, null, null, coalesce(sum(row_count), 0), ${new Array(AFTER_ROWS).fill('null').join(', ')}
from eda_all
where date_index = 0
order by 1`;
}

/** The days from one day to another, both `YYYY-MM-DD`. */
const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

/**
 * The range of one date as the current EDA shows it (DEC-ED-34), today in the time zone of Immoscoop: the periods from
 * the first to the last, both counted; how many periods the last is behind the current one, 0 for the current one or a
 * later one, which is left to Impossible values; and how many periods lie wholly before the day of Reliable Since. A
 * date without any value has no range: no periods, nothing behind and nothing before Reliable Since.
 */
export function rangeOf(first: string | null, last: string | null, options: { unit: DateRangeResult['unit']; today: string; reliableSince: string | null }): DateRangeResult {
  const { unit, today, reliableSince } = options;
  const periodOf = (day: string) => (unit === 'day' ? day : mondayOf(day));
  const between = (from: string, to: string) => Math.round(daysBetween(periodOf(from), periodOf(to)) / (unit === 'day' ? 1 : 7));
  const current = periodOf(today);
  if (first === null || last === null) return { unit, first: null, last: null, periods: 0, current, behind: 0, reliableSince, beforeReliable: reliableSince ? 0 : null };
  const periods = between(first, last) + 1;
  return {
    unit,
    first,
    last,
    periods,
    current,
    behind: Math.max(0, between(last, today)),
    reliableSince,
    beforeReliable: reliableSince ? Math.min(periods, Math.max(0, between(first, reliableSince))) : null,
  };
}

/** What the answer gives of one date, read. */
export interface DateAnswer {
  firstAt: string | null;
  lastAt: string | null;
  /** The last day it holds, after today too. */
  lastDay: string | null;
  rows: number;
  timedRows: number;
  values: number;
  /** Its days per weekday, Monday first. */
  weekdayValues: number[];
  /** The weekday most of its days fall on, ISO, 1 for a Monday; null without values. */
  weekday: number | null;
  firstOfMonth: number;
  after: number;
  before: number | null;
  recent: DayRows[];
  offWeek: { rows: number; top: DayRows[] };
  offMonth: { rows: number; top: DayRows[] };
}

/**
 * The step a date takes (DEC-ED-91, DEC-ED-94): a month when at least 99% of its days are the 1st of a month; else a
 * week when at least 99% fall on one weekday; else a day. Whether it has a time is apart from its step.
 */
export function stepOf(answer: Pick<DateAnswer, 'values' | 'weekdayValues' | 'firstOfMonth'>): DateStep {
  if (answer.values === 0) return 'day';
  if (answer.firstOfMonth / answer.values >= STEP_SHARE) return 'month';
  if (Math.max(...answer.weekdayValues) / answer.values >= STEP_SHARE) return 'week';
  return 'day';
}

/**
 * The result of one date (DEC-ED-87 to DEC-ED-94): what the current EDA shows, from its first value and its last; and
 * for edaV2 its step, whether it has a time, its first value and its last up to today, its days on and off its step,
 * its rows after today and before Reliable Since, its rows per day of the last 8 weeks, and the setting Behind when
 * older than it ran with, the default of its step unless chosen.
 */
export function dateRangeOf(answer: DateAnswer, options: { unit: DateRangeResult['unit']; today: string; reliableSince: string | null; limit?: BehindLimit }): DateRangeResult {
  const { today } = options;
  // The current EDA reads its first and its last day, after today too (DEC-ED-34).
  const range = rangeOf(answer.firstAt?.slice(0, 10) ?? null, answer.lastDay, options);
  const step = stepOf(answer);
  const off = step === 'week' ? { values: answer.values - Math.max(0, ...answer.weekdayValues), ...answer.offWeek } : step === 'month' ? { values: answer.values - answer.firstOfMonth, ...answer.offMonth } : null;
  return {
    ...range,
    today,
    step,
    timed: answer.rows > 0 && answer.timedRows / answer.rows >= TIMED_SHARE,
    firstAt: answer.firstAt,
    lastAt: answer.lastAt,
    rows: answer.rows,
    timedRows: answer.timedRows,
    values: answer.values,
    weekdays: answer.weekdayValues.filter((count) => count > 0).length,
    weekday: answer.weekday,
    onStep: off ? answer.values - off.values : answer.values,
    off,
    after: answer.after,
    beforeRows: options.reliableSince ? (answer.before ?? 0) : null,
    recentFrom: recentFromOf(today),
    recent: answer.recent,
    limit: options.limit ?? BEHIND_DEFAULT[step],
  };
}

/** A moment of the answer, `YYYY-MM-DDTHH:MM`; null for null. */
function momentIn(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const moment = typeof value === 'string' ? value.slice(0, 16) : '';
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(moment)) throw new AnswerMismatch(`${JSON.stringify(value)} is no moment`);
  return moment;
}

/** A day of the answer, `YYYY-MM-DD`; null for null. */
function dayIn(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const day = typeof value === 'string' ? value.slice(0, 10) : '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new AnswerMismatch(`${JSON.stringify(value)} is no day`);
  return day;
}

/** An array of days and their rows of the answer, as JSON; empty for null. */
function dayRowsIn(value: unknown): DayRows[] {
  const parsed = jsonOf(value);
  if (parsed === null || parsed === undefined) return [];
  if (!Array.isArray(parsed)) throw new AnswerMismatch('days with their rows are no array');
  return parsed.map((entry: unknown) => {
    const { day, row_count: rows } = (entry ?? {}) as Record<string, unknown>;
    if (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new AnswerMismatch(`${JSON.stringify(day)} is no day`);
    return { day, rows: countOf(rows) };
  });
}

/** One row of the answer, of one date, read. */
export function answerOf(row: Record<string, unknown>): DateAnswer {
  const weekdays = jsonOf(row.weekday_values);
  if (!Array.isArray(weekdays) || weekdays.length !== 7) throw new AnswerMismatch('the days per weekday are no 7 numbers');
  const weekday = row.weekday === null || row.weekday === undefined ? null : countOf(row.weekday);
  return {
    firstAt: momentIn(row.first_at),
    lastAt: momentIn(row.last_at),
    lastDay: dayIn(row.last_day),
    rows: countOf(row.row_count),
    timedRows: countOf(row.timed_count),
    values: countOf(row.value_count),
    weekdayValues: weekdays.map((count: unknown) => countOf(count)),
    // BigQuery counts the weekdays from Sunday, 1; ISO from Monday.
    weekday: weekday === null ? null : ((weekday + 5) % 7) + 1,
    firstOfMonth: countOf(row.first_of_month),
    after: countOf(row.after_count),
    before: row.before_count === null || row.before_count === undefined ? null : countOf(row.before_count),
    recent: dayRowsIn(row.recent),
    offWeek: { rows: countOf(row.off_week_rows), top: dayRowsIn(row.off_week) },
    offMonth: { rows: countOf(row.off_month_rows), top: dayRowsIn(row.off_month) },
  };
}

/** A date without any value in the rows it ran on. */
const NO_VALUE: DateAnswer = {
  firstAt: null,
  lastAt: null,
  lastDay: null,
  rows: 0,
  timedRows: 0,
  values: 0,
  weekdayValues: [0, 0, 0, 0, 0, 0, 0],
  weekday: null,
  firstOfMonth: 0,
  after: 0,
  before: null,
  recent: [],
  offWeek: { rows: 0, top: [] },
  offMonth: { rows: 0, top: [] },
};

/**
 * Its answer, a row per date with values, as a result per date: expected when it is up to date under the setting
 * Behind when older than of its field; look at this when it is behind, or holds no value up to today (DEC-ED-90).
 */
export function dateRangeResults(rows: readonly Record<string, unknown>[], { source, fields, params, today }: ProbeContext): Outcome[] {
  const answers = new Map<number, DateAnswer>();
  for (const row of rows) {
    const index = countOf(row.date_index);
    // All the rows it read, not a date (DEC-UX-426).
    if (index < 0) continue;
    if (index >= fields.length) throw new AnswerMismatch('a date of the answer is no field it ran on');
    answers.set(index, answerOf(row));
  }
  const behind = behindOf(params);
  return fields.map((field, index) => {
    const data = dateRangeOf(answers.get(index) ?? NO_VALUE, { unit: unitOf(source, field), today, reliableSince: source.reliableSince, ...(behind[field] ? { limit: behind[field] } : {}) });
    const verdict = dateRangeVerdict({ today, step: data.step ?? 'day', lastAt: data.lastAt ?? null }, data.limit ?? 'twoDays');
    return { subject: field, data, reading: verdict.behind ? 'look' : 'expected' };
  });
}

/** The rows it read: those of its first date, with a value or without, date -1; null when its answer does not tell them (DEC-UX-426). */
export function dateRangeRowsRead(rows: readonly Record<string, unknown>[]): number | null {
  const all = rows.find((row) => countOf(row.date_index) < 0);
  return all ? countOf(all.row_count) : null;
}

/** The setting Behind when older than in words. */
const LIMIT_WORDS: Readonly<Record<BehindLimit, string>> = { aDay: 'a day', twoDays: 'two days', aWeek: 'a week', twoWeeks: 'two weeks', aMonth: 'a month', twoMonths: 'two months' };

/** Its settings in words (DEC-ED-44): Behind when older than, per field where chosen. */
export function dateRangeSettings({ fields, params }: ProbeContext): string | null {
  const behind = behindOf(params);
  const chosen = fields.filter((field) => behind[field]);
  if (chosen.length === 0) return null;
  return chosen.map((field) => `${fields.length > 1 ? `${field}: ` : ''}behind when older than ${LIMIT_WORDS[behind[field] ?? 'twoDays']}`).join('; ');
}

/** What each column of its answer holds: a row per date with values, a moment in Brussels (DEC-ED-44). */
export function dateRangeLegend({ fields, today, source }: ProbeContext): string[] {
  return [
    `date_index: the date, ${indexed(fields)}; -1 for all the rows it reads, in row_count alone`,
    'first_at, last_at: its first value, and its last value up to today, in Brussels; last_day: its last day, after today too',
    'row_count, timed_count: its rows, and those with a time other than midnight, in Brussels and in UTC; for -1, all the rows it reads, with a value of the date or without',
    'value_count, weekday_values: its days, and its days per weekday, Monday first',
    'weekday: the weekday most of its days fall on, 1 for a Sunday; first_of_month: its days on the 1st of a month',
    `after_count: its rows after today, ${today}${source.reliableSince ? `; before_count: its rows before Reliable Since, ${source.reliableSince}` : ''}`,
    `recent: its rows per day from ${recentFromOf(today)} to today`,
    'off_week_rows, off_week: the rows on days not on that weekday, and the 5 such days on the most rows; off_month_rows, off_month: the same for days not on the 1st',
  ];
}

export const dateRange: RunnableProbe = {
  key: 'dateRange',
  params: dateRangeParams,
  mergesKept: true,
  paramsWithout: dateRangeParamsWithout,
  sql: dateRangeSql,
  results: dateRangeResults,
  rowsRead: dateRangeRowsRead,
  settings: dateRangeSettings,
  legend: dateRangeLegend,
};
