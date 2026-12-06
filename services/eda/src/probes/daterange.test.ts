import { addDays, type DateRangeV2, dateRangeVerdict, isDateRangeV2 } from '@datahub/contracts/eda';
import { describe, expect, it } from 'vitest';
import { LEADS, WEEKLY } from '../testing.js';
import { dateRange, dateRangeParams, dateRangeParamsWithout, dateRangeResults, dateRangeRowsRead, dateRangeSettings, dateRangeSql, rangeOf, recentFromOf, stepOf } from './daterange.js';
import type { ProbeContext } from './probe.js';
import { AnswerMismatch } from './sql.js';

/** Saturday 5 December 2026, the day the prototype of edaV2 draws: the week of Monday 30 November is current. */
const TODAY = '2026-12-05';
const leads: ProbeContext = { source: { ...LEADS, reliableSince: '2025-02-01' }, fields: ['created_at'], params: {}, today: TODAY };
const weekly: ProbeContext = { source: { ...WEEKLY, reliableSince: '2020-03-01' }, fields: ['week_start'], params: {}, today: TODAY };

/** A day with values: its rows, and those with a time other than midnight. */
interface Valued {
  day: string;
  rows: number;
  timed?: number;
}

/**
 * The answer of query for one date, as its SQL gives it from these days: a model of that SQL, to read the answer the
 * way BigQuery writes it, every value as text and the arrays as JSON.
 */
function answer(index: number, days: readonly Valued[], options: { firstAt: string; lastAt: string | null; reliableSince?: string | null; today?: string }): Record<string, unknown> {
  const today = options.today ?? TODAY;
  const sorted = [...days].sort((a, b) => a.day.localeCompare(b.day));
  const weekdayOf = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay() + 1; // BigQuery: Sunday 1
  const perWeekday = [2, 3, 4, 5, 6, 7, 1].map((weekday) => sorted.filter((one) => weekdayOf(one.day) === weekday).length);
  const counts = new Map<number, number>();
  for (const one of sorted) counts.set(weekdayOf(one.day), (counts.get(weekdayOf(one.day)) ?? 0) + 1);
  const weekday = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0] ?? null;
  const top = (off: (one: Valued) => boolean) =>
    JSON.stringify(
      sorted
        .filter(off)
        .sort((a, b) => b.rows - a.rows || a.day.localeCompare(b.day))
        .slice(0, 5)
        .map((one) => ({ day: one.day, row_count: one.rows })),
    );
  const sum = (list: readonly Valued[]) => String(list.reduce((total, one) => total + one.rows, 0));
  const offWeek = (one: Valued) => weekdayOf(one.day) !== weekday;
  const offMonth = (one: Valued) => one.day.slice(8) !== '01';
  return {
    date_index: String(index),
    first_at: options.firstAt,
    last_at: options.lastAt,
    last_day: sorted.at(-1)?.day ?? null,
    row_count: sum(sorted),
    timed_count: String(sorted.reduce((total, one) => total + (one.timed ?? 0), 0)),
    value_count: String(sorted.length),
    weekday_values: JSON.stringify(perWeekday),
    weekday: weekday === null ? null : String(weekday),
    first_of_month: String(sorted.filter((one) => one.day.slice(8) === '01').length),
    after_count: sum(sorted.filter((one) => one.day > today)),
    before_count: options.reliableSince ? sum(sorted.filter((one) => one.day < (options.reliableSince ?? ''))) : null,
    recent: JSON.stringify(sorted.filter((one) => one.day >= recentFromOf(today) && one.day <= today).map((one) => ({ day: one.day, row_count: one.rows }))),
    off_week_rows: sum(sorted.filter(offWeek)),
    off_week: top(offWeek),
    off_month_rows: sum(sorted.filter(offMonth)),
    off_month: top(offMonth),
  };
}

/**
 * The placeholder data of the prototype (docs/design/screens/edav2-daterange.js): created_at of Credit leads, its rows
 * per day those of Volume over time, from Monday 4 Dec 2023 08:12 to today 10:42, a time on 99.8% of its rows.
 */
function leadsDays(): Valued[] {
  let seed = 7;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  const out: Valued[] = [];
  for (let day = '2023-12-04'; day <= TODAY; day = addDays(day, 1)) {
    const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
    out.push({ day, rows: Math.max(1, Math.round((weekday === 0 || weekday === 6 ? 36 : 38.5) + (random() - 0.5) * 12)) });
  }
  const set = (day: string, rows: number) => {
    const found = out.find((one) => one.day === day);
    if (found) found.rows = rows;
  };
  for (const [day, rows] of [
    ['2025-06-18', 104],
    ['2026-01-21', 37],
    ['2026-01-22', 9],
    ['2026-01-23', 39],
    ['2026-03-09', 37],
    ['2026-03-10', 81],
    ['2026-03-11', 35],
    ['2026-06-05', 33],
    ['2026-06-06', 0],
    ['2026-06-07', 31],
    ['2026-09-14', 131],
  ] as const) {
    set(day, rows);
  }
  for (const one of out) if (one.day >= '2026-10-26' && one.day <= '2026-10-30') one.rows = 74 + Math.round(random() * 10);
  const last = out.at(-1);
  if (last) last.rows = 14;
  // A day without rows has no value; one row at midnight on the 1st and the 11th of a month.
  return out.filter((one) => one.rows > 0).map((one) => ({ ...one, timed: one.rows - (/-[01]1$/.test(one.day) ? 1 : 0) }));
}

/** week_start of Weekly lead volume in the prototype: a row per lead source and week, on its Monday, loaded until w45. */
function weeklyDays(almost = false): Valued[] {
  const out: Valued[] = [];
  for (let day = '2020-10-26'; day <= '2026-11-02'; day = addDays(day, 7)) {
    let rows = day < '2025-03-03' ? 31 : 32;
    if (day === '2026-10-26') rows -= 9;
    if (day === '2025-12-22') rows -= 4;
    out.push({ day, rows });
  }
  // &case=almost: the 3 rows of the week after Easter Monday 2024 fall on the Tuesday, 2 Apr.
  if (almost) out.push({ day: '2024-04-02', rows: 3 });
  return out;
}

describe('Date range (FR-ED-18, DEC-ED-87 to DEC-ED-94, DEC-ED-106, TR-ED-03)', () => {
  it('reads each date in one scan: its rows per day, then per date what Date range needs, a moment in Brussels, and all the rows it reads (DEC-UX-426)', () => {
    expect(dateRangeSql(leads)).toBe(`-- EDA-Probe dateRange on Leads: aggregates only (TR-ED-03)
with eda_all as (
  select
    eda_dated.date_index,
    eda_dated.eda_day,
    count(*) as row_count,
    countif(eda_dated.eda_timed) as timed_count,
    min(eda_dated.eda_moment) as first_at,
    max(eda_dated.eda_moment) as last_at
  from \`immoscoop-dataplatform.dbt_prod_stacks.leads\`
  cross join unnest([
    struct(0 as date_index, date(\`created_at\`, 'Europe/Brussels') as eda_day, datetime(\`created_at\`, 'Europe/Brussels') as eda_moment, time(\`created_at\`, 'Europe/Brussels') != time '00:00:00' and time(\`created_at\`) != time '00:00:00' as eda_timed)
  ]) as eda_dated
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
  format_datetime('%FT%R', max(if(eda_days.eda_day <= date '2026-12-05', eda_days.last_at, null))) as last_at,
  format_date('%F', max(eda_days.eda_day)) as last_day,
  sum(eda_days.row_count) as row_count,
  sum(eda_days.timed_count) as timed_count,
  count(*) as value_count,
  to_json_string([countif(extract(dayofweek from eda_days.eda_day) = 2), countif(extract(dayofweek from eda_days.eda_day) = 3), countif(extract(dayofweek from eda_days.eda_day) = 4), countif(extract(dayofweek from eda_days.eda_day) = 5), countif(extract(dayofweek from eda_days.eda_day) = 6), countif(extract(dayofweek from eda_days.eda_day) = 7), countif(extract(dayofweek from eda_days.eda_day) = 1)]) as weekday_values,
  any_value(eda_weekdays.eda_weekday) as weekday,
  countif(extract(day from eda_days.eda_day) = 1) as first_of_month,
  sum(if(eda_days.eda_day > date '2026-12-05', eda_days.row_count, 0)) as after_count,
  sum(if(eda_days.eda_day < date '2025-02-01', eda_days.row_count, 0)) as before_count,
  to_json_string(array_agg(if(eda_days.eda_day between date '2026-10-01' and date '2026-12-05', struct(format_date('%F', eda_days.eda_day) as day, eda_days.row_count), null) ignore nulls order by eda_days.eda_day)) as recent,
  sum(if(extract(dayofweek from eda_days.eda_day) != eda_weekdays.eda_weekday, eda_days.row_count, 0)) as off_week_rows,
  to_json_string(array_agg(if(extract(dayofweek from eda_days.eda_day) != eda_weekdays.eda_weekday, struct(format_date('%F', eda_days.eda_day) as day, eda_days.row_count), null) ignore nulls order by eda_days.row_count desc, eda_days.eda_day limit 5)) as off_week,
  sum(if(extract(day from eda_days.eda_day) != 1, eda_days.row_count, 0)) as off_month_rows,
  to_json_string(array_agg(if(extract(day from eda_days.eda_day) != 1, struct(format_date('%F', eda_days.eda_day) as day, eda_days.row_count), null) ignore nulls order by eda_days.row_count desc, eda_days.eda_day limit 5)) as off_month
from eda_days
join eda_weekdays using (date_index)
group by 1
union all
select -1, null, null, null, coalesce(sum(row_count), 0), null, null, null, null, null, null, null, null, null, null, null, null
from eda_all
where date_index = 0
order by 1`);
    // A date, at midnight; the filter on every partition inside the scan; no Reliable Since, no rows before it.
    const sql = dateRangeSql({ ...weekly, source: { ...WEEKLY, reliableSince: null }, fields: ['week_start', 'loaded_at'] });
    // A date never carries a time; a moment carries one only when it is midnight neither in Brussels nor in UTC (DEC-ED-106).
    expect(sql).toContain("struct(0 as date_index, `week_start` as eda_day, datetime(`week_start`) as eda_moment, false as eda_timed),\n    struct(1 as date_index, date(`loaded_at`, 'Europe/Brussels') as eda_day, datetime(`loaded_at`, 'Europe/Brussels') as eda_moment, time(`loaded_at`, 'Europe/Brussels') != time '00:00:00' and time(`loaded_at`) != time '00:00:00' as eda_timed)");
    // The filter on every partition in the scan; the rows without a day left out after it, so that it counts them too.
    expect(sql).toContain("  ]) as eda_dated\n  where (`week_start` is null or `week_start` >= date '0001-01-01')\n  group by 1, 2\n),");
    expect(sql).toContain('cast(null as int64) as before_count');
    expect(recentFromOf('2026-12-05')).toBe('2026-10-01');
    expect(recentFromOf('2026-03-01')).toBe('2026-01-01');
  });

  it('reads created_at of the prototype: a day with a time, up to date, its rows before Reliable Since', () => {
    const days = leadsDays();
    const [result] = dateRangeResults([answer(0, days, { firstAt: '2023-12-04T08:12', lastAt: '2026-12-05T10:42', reliableSince: '2025-02-01' })], leads);
    expect(result?.reading).toBe('expected');
    const data = result!.data as DateRangeV2;
    expect(isDateRangeV2(data)).toBe(true);
    expect(data).toMatchObject({
      unit: 'day',
      first: '2023-12-04',
      last: TODAY,
      today: TODAY,
      step: 'day',
      timed: true,
      firstAt: '2023-12-04T08:12',
      lastAt: '2026-12-05T10:42',
      values: 1097,
      weekdays: 7,
      onStep: 1097,
      off: null,
      after: 0,
      reliableSince: '2025-02-01',
      limit: 'twoDays',
    });
    // "14 months · 16,142 rows before Reliable Since · 39%" and "22 months · 25,724 rows from Reliable Since · 61%".
    expect(data.rows).toBe(41_866);
    expect(data.beforeRows).toBe(16_142);
    expect(data.rows - (data.beforeRows ?? 0)).toBe(25_724);
    expect(Math.round(((data.beforeRows ?? 0) / data.rows) * 100)).toBe(39);
    // "a time on 99.8% of its values".
    expect(((data.timedRows / data.rows) * 100).toFixed(1)).toBe('99.8');
    // Today, 14 rows so far; the last 8 weeks from the 1st of October.
    expect(data.recent.at(-1)).toEqual({ day: TODAY, rows: 14 });
    expect(data.recent[0]?.day).toBe('2026-10-01');
    expect(dateRangeVerdict(data, data.limit)).toEqual({ behind: false, missing: 0, limitDay: '2026-12-03' });
  });

  it('reads week_start of the prototype: a week on Mondays, 3 weeks behind under two weeks, all of it from Reliable Since', () => {
    const [result] = dateRangeResults([answer(0, weeklyDays(), { firstAt: '2020-10-26T00:00', lastAt: '2026-11-02T00:00', reliableSince: '2020-03-01' })], weekly);
    expect(result?.reading).toBe('look');
    const data = result!.data as DateRangeV2;
    expect(data).toMatchObject({ unit: 'week', step: 'week', timed: false, timedRows: 0, rows: 9840, values: 315, weekdays: 1, weekday: 1, onStep: 315, off: { values: 0, rows: 0, top: [] }, beforeRows: 0, limit: 'twoWeeks' });
    expect(dateRangeVerdict(data, 'twoWeeks')).toEqual({ behind: true, missing: 3, limitDay: '2026-11-21' });
    // The setting changes the verdict, not the steps missing; two months is up to date.
    expect(dateRangeVerdict(data, 'aMonth')).toMatchObject({ behind: true, missing: 3 });
    expect(dateRangeVerdict(data, 'twoMonths')).toMatchObject({ behind: false, missing: 3 });
    const [kept] = dateRangeResults([answer(0, weeklyDays(), { firstAt: '2020-10-26T00:00', lastAt: '2026-11-02T00:00', reliableSince: '2020-03-01' })], { ...weekly, params: { behind: { week_start: 'twoMonths' } } });
    expect(kept).toMatchObject({ reading: 'expected', data: { limit: 'twoMonths' } });
    // Almost a week: 315 of its 316 days on a Monday, the Tuesday off it with its 3 rows.
    const [almost] = dateRangeResults([answer(0, weeklyDays(true), { firstAt: '2020-10-26T00:00', lastAt: '2026-11-02T00:00', reliableSince: '2020-03-01' })], weekly);
    expect(almost?.data).toMatchObject({ step: 'week', values: 316, onStep: 315, off: { values: 1, rows: 3, top: [{ day: '2024-04-02', rows: 3 }] } });
  });

  it('finds the step: a month on its 1st, a week on one weekday, from 99% of its days; a time from 95% of its rows', () => {
    const counts = (weekdayValues: number[], firstOfMonth = 0) => stepOf({ values: weekdayValues.reduce((a, b) => a + b, 0), weekdayValues, firstOfMonth });
    expect(counts([100, 0, 0, 0, 0, 0, 0])).toBe('week');
    expect(counts([99, 1, 0, 0, 0, 0, 0])).toBe('week');
    expect(counts([98, 2, 0, 0, 0, 0, 0])).toBe('day');
    expect(counts([0, 0, 0, 0, 0, 0, 0])).toBe('day');
    expect(counts([10, 10, 10, 10, 10, 10, 10], 70)).toBe('month');
    expect(counts([10, 10, 10, 10, 10, 10, 10], 69)).toBe('day');
    const months: Valued[] = [];
    for (let month = 1; month <= 12; month += 1) months.push({ day: `2026-${String(month).padStart(2, '0')}-01`, rows: 5, timed: month <= 11 ? 5 : 0 });
    const [monthly] = dateRangeResults([answer(0, months, { firstAt: '2026-01-01T00:00', lastAt: '2026-12-01T00:00' })], { ...leads, source: LEADS });
    // 55 of 60 rows with a time: 91.7%, read as a date.
    expect(monthly?.data).toMatchObject({ step: 'month', timed: false, onStep: 12, off: { values: 0 }, limit: 'twoMonths', beforeRows: null });
    expect(monthly?.reading).toBe('expected');
  });

  it('names the values after today apart, the last value up to today, and a date without any value as look at this', () => {
    const days: Valued[] = [
      { day: '2026-12-01', rows: 4, timed: 4 },
      { day: '2026-12-02', rows: 2, timed: 2 },
      { day: '2027-03-01', rows: 3, timed: 3 },
    ];
    const [future] = dateRangeResults([answer(0, days, { firstAt: '2026-12-01T09:00', lastAt: '2026-12-02T17:30' })], leads);
    expect(future).toMatchObject({ reading: 'look', data: { lastAt: '2026-12-02T17:30', last: '2027-03-01', after: 3, behind: 0 } });
    // Without a row for it, a date holds no value.
    const [none] = dateRangeResults([], leads);
    expect(none).toMatchObject({ subject: 'created_at', reading: 'look', data: { first: null, last: null, firstAt: null, lastAt: null, rows: 0, step: 'day', off: null, recent: [] } });
    expect(dateRangeVerdict(none!.data as DateRangeV2, 'twoDays')).toEqual({ behind: true, missing: null, limitDay: '2026-12-03' });
  });

  it('keeps the counts of the current EDA: the periods, how far behind, those before Reliable Since', () => {
    expect(rangeOf('2026-11-02', '2026-12-07', { unit: 'week', today: '2026-11-21', reliableSince: null })).toMatchObject({ periods: 6, behind: 0 });
    expect(rangeOf('2026-01-05', '2026-02-02', { unit: 'week', today: '2026-11-21', reliableSince: '2026-06-01' })).toMatchObject({ periods: 5, beforeReliable: 5 });
    expect(rangeOf('2026-01-05', '2026-02-02', { unit: 'week', today: '2026-11-21', reliableSince: '2025-06-01' })).toMatchObject({ beforeReliable: 0 });
    expect(rangeOf('2026-01-05', '2026-01-09', { unit: 'day', today: '2026-11-21', reliableSince: '2026-01-07' })).toMatchObject({ periods: 5, beforeReliable: 2 });
    expect(rangeOf(null, null, { unit: 'day', today: '2026-11-21', reliableSince: null })).toEqual({ unit: 'day', first: null, last: null, periods: 0, current: '2026-11-21', behind: 0, reliableSince: null, beforeReliable: null });
  });

  it('takes Behind when older than per field, keeping those of the other fields (DEC-ED-90)', () => {
    expect(dateRangeParams({}, WEEKLY, ['week_start'])).toEqual({});
    expect(dateRangeParams({ behind: { week_start: 'aMonth' } }, WEEKLY, ['week_start'], { behind: { loaded_at: 'aDay' } })).toEqual({ behind: { loaded_at: 'aDay', week_start: 'aMonth' } });
    expect(dateRangeParams({ behind: { loaded_at: null } }, WEEKLY, ['week_start'], { behind: { loaded_at: 'aDay' } })).toEqual({});
    expect(dateRangeParams({ behind: { week_start: 'a fortnight' } }, WEEKLY, ['week_start'])).toBe('Behind when older than is one of aDay, twoDays, aWeek, twoWeeks, aMonth, twoMonths.');
    expect(dateRangeParams({ behind: { nothing: 'aDay' } }, WEEKLY, ['week_start'])).toBe('nothing is no field of this Resource.');
    expect(dateRangeParams({ behind: 'aDay' }, WEEKLY, ['week_start'])).toMatch(/^behind holds per field/);
    expect(dateRangeParams({ unit: 'month' }, WEEKLY, ['week_start'])).toBe('Date range has no parameter unit.');
    expect(dateRange.mergesKept).toBe(true);
    expect(dateRangeParamsWithout({ behind: { week_start: 'aMonth', loaded_at: 'aDay' } }, 'week_start')).toEqual({ behind: { loaded_at: 'aDay' } });
    expect(dateRangeParamsWithout({ behind: { week_start: 'aMonth' } }, 'week_start')).toEqual({});
    expect(dateRangeSettings({ ...weekly, params: {} })).toBeNull();
    expect(dateRangeSettings({ ...weekly, fields: ['week_start', 'loaded_at'], params: { behind: { week_start: 'aMonth' } } })).toBe('week_start: behind when older than a month');
  });

  it('gives the rows it read, those of its first date with a day or without, apart from the dates (DEC-UX-426)', () => {
    const good = answer(0, weeklyDays(), { firstAt: '2020-10-26T00:00', lastAt: '2026-11-02T00:00' });
    const all = { date_index: '-1', first_at: null, last_at: null, last_day: null, row_count: '9840', timed_count: null, value_count: null, weekday_values: null };
    expect(dateRangeRowsRead([good, all])).toBe(9840);
    expect(dateRange.rowsRead([all, good], weekly)).toBe(9840);
    // The row of all the rows is no date: the result is the same as without it.
    expect(dateRangeResults([all, good], weekly)).toEqual(dateRangeResults([good], weekly));
    // No date with a value: no row but that of all the rows it read.
    expect(dateRangeResults([all], weekly)[0]?.data).toMatchObject({ first: null, last: null, rows: 0 });
    // An answer that does not count them does not tell them.
    expect(dateRangeRowsRead([good])).toBeNull();
  });

  it('refuses an answer that is not as its SQL gives it', () => {
    const good = answer(0, weeklyDays(), { firstAt: '2020-10-26T00:00', lastAt: '2026-11-02T00:00' });
    expect(() => dateRangeResults([{ ...good, date_index: '3' }], weekly)).toThrow(AnswerMismatch);
    expect(() => dateRangeResults([{ ...good, first_at: 'yesterday' }], weekly)).toThrow(AnswerMismatch);
    expect(() => dateRangeResults([{ ...good, weekday_values: '[1, 2]' }], weekly)).toThrow(AnswerMismatch);
    expect(() => dateRangeResults([{ ...good, recent: '[{"day": "soon", "row_count": 1}]' }], weekly)).toThrow(AnswerMismatch);
  });
});
