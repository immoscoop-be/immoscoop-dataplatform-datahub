import { addDays, type VolumeResult } from '@datahub/contracts/eda';
import { describe, expect, it } from 'vitest';
import { LEADS, WEEKLY } from '../testing.js';
import { volumeOverTime } from './volume.js';
import type { ProbeContext } from './probe.js';
import { bandOf, calm, mondayOf, numbersOf, quantile, strangeOf, trimmedMean, unitOf, volumeOf, volumeResults, volumeRowsRead, volumeSql, weekdayFactors } from './volume.js';

/** Saturday 5 December 2026, the day the prototype of edaV2 draws. */
const TODAY = '2026-12-05';
const leads: ProbeContext = { source: LEADS, fields: ['created_at'], params: {}, today: TODAY };

/** A row of the answer of query, every value as text. */
const row = (index: number, day: string, rows: number) => ({ date_index: String(index), day, row_count: String(rows) });

/** Every day from the first to the last, `YYYY-MM-DD`. */
function days(first: string, last: string): string[] {
  const out: string[] = [];
  for (let day = first; day <= last; day = addDays(day, 1)) out.push(day);
  return out;
}

/**
 * The placeholder data of the prototype (docs/design/screens/edav2-volume.js), made the same way: Credit leads,
 * created_at, from Monday 4 Dec 2023 to today, a little quieter at weekends, with a peak, a dip, a day without rows and
 * a stretch of five busy days; today, not complete, 14 rows.
 */
function prototypeDays(): { start: string; rows: number }[] {
  let seed = 7;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  const out = days('2023-12-04', TODAY).map((start) => {
    const weekday = new Date(`${start}T00:00:00Z`).getUTCDay();
    return { start, rows: Math.max(1, Math.round((weekday === 0 || weekday === 6 ? 36 : 38.5) + (random() - 0.5) * 12)) };
  });
  const set = (day: string, rows: number) => {
    const found = out.find((one) => one.start === day);
    if (found) found.rows = rows;
  };
  set('2025-06-18', 104);
  set('2026-01-21', 37);
  set('2026-01-22', 9);
  set('2026-01-23', 39);
  set('2026-03-09', 37);
  set('2026-03-10', 81);
  set('2026-03-11', 35);
  set('2026-06-05', 33);
  set('2026-06-06', 0);
  set('2026-06-07', 31);
  set('2026-09-14', 131);
  for (const one of out) if (one.start >= '2026-10-26' && one.start <= '2026-10-30') one.rows = 74 + Math.round(random() * 10);
  const last = out.at(-1);
  if (last) last.rows = 14;
  return out;
}

/** A number as the prototype writes it, rounded, with a thousands separator. */
const shown = (value: number, digits = 0) => value.toLocaleString('en-GB', { minimumFractionDigits: digits, maximumFractionDigits: digits });

describe('Volume over time, rows per day (FR-ED-09, DEC-ED-81, TR-ED-03)', () => {
  it('counts the rows per day of each date in one scan, never a sum, the period of an aggregate too, and in the same scan all the rows it reads (DEC-UX-426)', () => {
    expect(volumeSql({ source: WEEKLY, fields: ['week_start', 'loaded_at'], params: {}, today: TODAY })).toBe(`-- EDA-Probe volumeOverTime on Weekly lead volume: aggregates only (TR-ED-03)
with eda_days as (
  select
    eda_dated.date_index,
    eda_dated.day,
    count(*) as row_count
  from \`immoscoop-dataplatform.dbt_prod_stacks.Weekly_Lead_Volume\`
  cross join unnest([
    struct(0 as date_index, \`week_start\` as day),
    struct(1 as date_index, date(\`loaded_at\`, 'Europe/Brussels') as day)
  ]) as eda_dated
  where (\`week_start\` is null or \`week_start\` >= date '0001-01-01')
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
order by 1, 2`);
    const sql = volumeSql(leads);
    expect(sql).toContain("struct(0 as date_index, date(`created_at`, 'Europe/Brussels') as day)");
    // Without a partition filter, the scan reads every row: those without a day are left out after it, not in it.
    expect(sql).toContain(']) as eda_dated\n  group by 1, 2');
    expect(sql).toContain('where eda_days.day is not null');
    // The only sum adds up the rows of the days into the rows it read, never a field.
    expect(sql.match(/sum\(/g)).toEqual(['sum(']);
    expect(sql).toContain('coalesce(sum(row_count), 0)');
  });

  it('gives the rows it read, those of its first date with a day or without, apart from the days (DEC-UX-426)', () => {
    const rows = [row(0, '2026-11-20', 4), row(1, '2026-11-20', 3), { date_index: '-1', day: null, row_count: '9' }];
    expect(volumeRowsRead(rows)).toBe(9);
    expect(volumeOverTime.rowsRead(rows, leads)).toBe(9);
    // The row of all the rows is no date: the days stay as they were.
    const both = volumeResults(rows, { source: WEEKLY, fields: ['week_start', 'loaded_at'], params: {}, today: '2026-11-21' });
    expect(both.map((one) => (one.data as VolumeResult).periods)).toEqual([[{ start: '2026-11-20', rows: 4 }], [{ start: '2026-11-20', rows: 3 }]]);
    // It read no row: no day, and the rows it read are 0.
    expect(volumeRowsRead([{ date_index: '-1', day: null, row_count: '0' }])).toBe(0);
    // An answer that does not count them does not tell them.
    expect(volumeRowsRead([row(0, '2026-11-20', 4)])).toBeNull();
  });

  it('has no setting: the measure and the empty weekends an EDA kept from before are dropped, anything else refused', () => {
    expect(volumeOverTime.params({}, WEEKLY, ['week_start'])).toEqual({});
    expect(volumeOverTime.params({ measure: 'lead_count', mayBeEmpty: 'weekends' }, WEEKLY, ['week_start'])).toEqual({});
    expect(volumeOverTime.params({ measure: null }, WEEKLY, ['week_start'])).toEqual({});
    expect(volumeOverTime.params({ unit: 'week' }, WEEKLY, ['week_start'])).toBe('Volume over time has no parameter unit.');
    expect(volumeOverTime.settings).toBeUndefined();
    // Impossible values and Dig into still count the period of an aggregate per week.
    expect(unitOf(WEEKLY, 'week_start')).toBe('week');
    expect(unitOf(WEEKLY, 'loaded_at')).toBe('day');
    expect(mondayOf('2026-11-21')).toBe('2026-11-16');
    expect(mondayOf('2026-11-16')).toBe('2026-11-16');
  });

  it('gives every day from the first to the last, the empty ones and today, and per date a result of its own', () => {
    const rows = days('2026-11-02', '2026-11-21')
      .filter((day) => day !== '2026-11-11')
      .map((day) => row(0, day, day === '2026-11-21' ? 3 : 10));
    const [result] = volumeResults(rows, { ...leads, today: '2026-11-21' });
    const data = result!.data as VolumeResult;
    expect(data).toMatchObject({ unit: 'day', empty: ['2026-11-11'], current: '2026-11-21', today: '2026-11-21', usual: { p25: 10, p75: 10 } });
    expect(data).not.toHaveProperty('measure');
    expect(data.periods).toHaveLength(20);
    expect(data.periods[9]).toEqual({ start: '2026-11-11', rows: 0 });
    expect(result?.reading).toBe('look');
    // How calm, as the current EDA shows it: 18 complete days with rows; one week from a Monday without an empty day.
    expect(data.units.map((unit) => [unit.days, unit.average, unit.sd])).toEqual([
      [1, 10, 0],
      [7, 70, 0],
    ]);
    // The common numbers count a day without rows with 0: 19 complete days; 7 days from Monday 2 and 9 November.
    expect(data.numbers?.map((one) => [one.days, one.blocks, one.average])).toEqual([
      [1, 19, 180 / 19],
      [7, 2, 65],
      [14, 1, 130],
    ]);
    // A day without rows is a strange case of its own.
    expect(data.strange?.map((one) => [one.kind, one.from, one.until, one.rows])).toEqual([['none', '2026-11-11', '2026-11-11', 0]]);

    const both = volumeResults([row(1, '2026-11-20', 4)], { source: WEEKLY, fields: ['week_start', 'loaded_at'], params: {}, today: '2026-11-21' });
    expect(both.map((one) => [one.subject, one.reading])).toEqual([
      ['week_start', 'expected'],
      ['loaded_at', 'expected'],
    ]);
    expect(both[0]?.data).toEqual({ unit: 'day', periods: [], empty: [], current: null, units: [], today: '2026-11-21', usual: null, numbers: [], strange: [] });
    expect(both[1]?.data).toMatchObject({ periods: [{ start: '2026-11-20', rows: 4 }], numbers: [{ days: 1, blocks: 1, average: 4, sd: 0 }], strange: [] });
  });

  it('refuses an answer without a day', () => {
    expect(() => volumeResults([{ date_index: '0', day: null, row_count: '3' }], leads)).toThrow('a day of the volume has no date or no field');
  });

  it('computes how calm a unit is as the current EDA shows it, the standard deviation of a sample', () => {
    expect(calm(7, [])).toBeNull();
    expect(
      calm(7, [
        { value: 2, start: 'a' },
        { value: 4, start: 'b' },
        { value: 6, start: 'c' },
        { value: 8, start: 'd' },
      ]),
    ).toEqual({ days: 7, average: 5, sd: Math.sqrt(20 / 3), p25: 3.5, median: 5, p75: 6.5, lowest: { value: 2, start: 'a' }, highest: { value: 8, start: 'd' } });
  });
});

describe('Volume over time in edaV2: common numbers and strange cases (DEC-ED-83, DEC-ED-84, DEC-ED-93)', () => {
  it('trims the mean of a weekday and of all days, leaving out the days without rows (DEC-ED-93 (1))', () => {
    expect(trimmedMean([], 1)).toBe(0);
    expect(trimmedMean([0, 0], 1)).toBe(0);
    // Three values: too few to trim one from each end.
    expect(trimmedMean([10, 20, 90], 1)).toBe(40);
    // Four: the lowest and the highest go.
    expect(trimmedMean([10, 20, 30, 90], 1)).toBe(25);
    // Without the day without rows eight values: three go from each end.
    expect(trimmedMean([0, 1, 2, 3, 4, 5, 6, 7, 100], 3)).toBe(4.5);
    expect(quantile([], 0.5)).toBe(0);
    expect(quantile([1, 2, 3, 4], 0.25)).toBe(1.75);
  });

  it('gives a weekday its factor against the 13 weeks around it, and data without a rhythm about 1', () => {
    // 400 rows a weekday, 150 a weekend day: the weekly rhythm of the simulation of DEC-ED-93.
    const rhythm = days('2026-01-05', '2026-06-28').map((day) => ([6, 0].includes(new Date(`${day}T00:00:00Z`).getUTCDay()) ? 150 : 400));
    const factors = weekdayFactors(rhythm);
    // A Friday is busier than all days around it together, a Saturday quieter.
    expect(factors[60]).toBeGreaterThan(1.1);
    expect(factors[61]).toBeLessThan(0.7);
    // Taken out, a weekday and a weekend day are alike: nothing is strange.
    expect(strangeOf(rhythm.map((rows, index) => ({ start: addDays('2026-01-05', index), rows })))).toEqual([]);
    // Without a rhythm, the factor of a day is that of the days around it.
    expect(new Set(weekdayFactors(Array(120).fill(40)))).toEqual(new Set([1]));
    // A day without rows takes none away: its weekday is measured on the days with rows.
    expect(weekdayFactors([0, 0, 0])).toEqual([1, 1, 1]);
  });

  it('judges a day against the band of the 13 weeks around it, without the 7 days on either side, 2 × IQR beyond P25 and P75 (DEC-ED-117, DEC-ED-118)', () => {
    // 45 days of 10 rows, 30 on day 45, 45 days of 12: the 7 days next to it on either side do not count.
    const flat = [...Array(45).fill(10), 30, ...Array(45).fill(12)];
    const band = bandOf(flat, 45, 45);
    expect(band).toMatchObject({ p25: 10, median: 11, p75: 12, iqr: 2, mean: 11 });
    // 2 × IQR reaches 6 to 16; 3 × √11 reaches about 1 to 21, which is wider.
    expect(band?.low).toBeCloseTo(11 - 3 * Math.sqrt(11));
    expect(band?.high).toBeCloseTo(11 + 3 * Math.sqrt(11));
    expect(bandOf([], 0, 0)).toBeNull();
    // A day next to it moves nothing: changing day 40 leaves the band of day 45 as it is.
    const next = [...flat];
    next[40] = 1000;
    expect(bandOf(next, 45, 45)).toEqual(band);
    // At the start of the history only the days after it, without the 7 next to it.
    expect(bandOf([5, 1, 1, 1, 1, 1, 1, 1, 2, 3], 0, 0)).toMatchObject({ p25: 2.25, median: 2.5, p75: 2.75 });
  });

  it('keeps the band at least as wide as a count wobbles by chance: 3 × the square root of the usual rows (DEC-ED-119 (1))', () => {
    // 400 rows every day: the IQR is 0, and the band still reaches 400 ± 60.
    const steady = Array(91).fill(400);
    expect(bandOf(steady, 45, 45)).toMatchObject({ iqr: 0, low: 340, high: 460 });
    // Below 1 row a day the root of 1 counts: at 0 rows a day, up to 3.
    expect(bandOf(Array(91).fill(0), 45, 45)).toMatchObject({ low: -3, high: 3 });
  });

  it('finds a plateau of two weeks that lifts no band of its own (DEC-ED-118)', () => {
    // 300 rows a day, and 14 days of 420 in the middle: each of them lies above the days around it.
    const rows = days('2026-01-05', '2026-06-28').map((_, index) => (index >= 80 && index < 94 ? 420 : 300 + ((index * 7) % 11)));
    const strange = strangeOf(rows.map((count, index) => ({ start: addDays('2026-01-05', index), rows: count })));
    expect(strange.map((one) => [one.kind, one.from, one.days])).toEqual([['higher', addDays('2026-01-05', 80), 14]]);
  });

  it('names days without rows only when the days around would usually have given at least 5 rows over them (DEC-ED-119 (2))', () => {
    const at = (rows: number[]) => strangeOf(rows.map((count, index) => ({ start: addDays('2026-01-05', index), rows: count }))).filter((one) => one.kind === 'none');
    // About 2 rows a day: one day without rows is ordinary, 3 in a row are not.
    const two = (index: number) => 1 + (index % 3);
    const oneDay = Array.from({ length: 120 }, (_, index) => (index === 60 ? 0 : two(index)));
    expect(at(oneDay)).toEqual([]);
    const threeDays = Array.from({ length: 120 }, (_, index) => (index >= 60 && index < 63 ? 0 : two(index)));
    expect(at(threeDays).map((one) => [one.from, one.days])).toEqual([[addDays('2026-01-05', 60), 3]]);
    // About 11 rows a day: one day without rows already is.
    const eleven = Array.from({ length: 120 }, (_, index) => (index === 60 ? 0 : 10 + (index % 3)));
    expect(at(eleven).map((one) => one.days)).toEqual([1]);
  });

  it('finds the strange cases of the prototype, in its order, with what it says of them', () => {
    const data = volumeOf(prototypeDays(), TODAY);
    expect(data.periods).toHaveLength(1098);
    expect(data.empty).toEqual(['2026-06-06']);
    expect(data.current).toBe(TODAY);
    // "A day usually has 35 to 41 rows."
    expect([shown(data.usual?.p25 ?? 0), shown(data.usual?.p75 ?? 0)]).toEqual(['35', '41']);
    // The common numbers: "A day 38.2 ± 6.1 · 16% 35 38 41", and per 7, 14, 21 and 28 days.
    expect(data.numbers?.map((one) => [one.days, shown(one.average, 1), `± ${shown(one.sd, 1)} · ${shown((one.sd / one.average) * 100)}%`, shown(one.p25), shown(one.median), shown(one.p75)])).toEqual([
      [1, '38.2', '± 6.1 · 16%', '35', '38', '41'],
      [7, '267.1', '± 22.3 · 8%', '258', '267', '273'],
      [14, '534.1', '± 31.3 · 6%', '521', '534', '541'],
      [21, '801.2', '± 39.9 · 5%', '779', '800', '812'],
      [28, '1,068.2', '± 44.2 · 4%', '1,051', '1,058', '1,081'],
    ]);
    // "All · 6, Higher · 4, Lower · 1, Without rows · 1", the most strange first, with the usual rows and × its median.
    // The 2 × IQR band of the 13 weeks around leaves out the four ordinary days the 1.5 × IQR band of 28 days named (DEC-ED-117).
    const said = data.strange?.map((one) => {
      const perDay = one.rows / one.days;
      return [one.kind, one.from, one.until, shown(perDay), `${shown(one.usual.p25)}–${shown(one.usual.p75)}`, (perDay / one.usual.median).toFixed(1), shown(one.usual.median)];
    });
    expect(said).toEqual([
      ['higher', '2026-09-14', '2026-09-14', '131', '39–46', '3.1', '42'],
      ['higher', '2025-06-18', '2025-06-18', '104', '35–40', '2.8', '37'],
      ['higher', '2026-10-26', '2026-10-30', '80', '36–41', '2.0', '39'],
      ['higher', '2026-03-10', '2026-03-10', '81', '36–42', '2.1', '39'],
      ['none', '2026-06-06', '2026-06-06', '0', '33–38', '0.0', '35'],
      ['lower', '2026-01-22', '2026-01-22', '9', '37–43', '0.2', '40'],
    ]);
    // The five busy days hold 402 rows, as the selection of them says.
    expect(data.strange?.[2]).toMatchObject({ days: 5, rows: 402 });
  });

  it('counts the common numbers on complete blocks from a Monday, a day without rows as 0, today never', () => {
    // From Wednesday 4 Nov: the block of the week of 2 Nov is not complete; that of 9 Nov is.
    const periods = days('2026-11-04', '2026-11-21').map((start) => ({ start, rows: start === '2026-11-10' ? 0 : 10 }));
    const numbers = numbersOf(periods, '2026-11-21');
    expect(numbers.map((one) => [one.days, one.blocks, one.average])).toEqual([
      [1, 17, 160 / 17],
      [7, 1, 60],
    ]);
    expect(numbersOf([], TODAY)).toEqual([]);
  });
});
