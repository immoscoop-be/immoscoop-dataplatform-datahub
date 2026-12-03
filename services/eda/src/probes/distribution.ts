import type { DistributionResult } from '@datahub/contracts/eda';
import { indexed, listed, type Outcome, type ProbeContext, type RunnableProbe } from './probe.js';
import { AnswerMismatch, countOf, heading, jsonOf, numberOf, quote, ResultRefused, whereOf } from './sql.js';

/**
 * Distribution of numbers (FR-ED-10, DEC-ED-24, TR-ED-03): set on the numbers among the Key Fields and any other
 * number, each with its own result. Per field the rows with a value, the lowest, P25, the median, P75, P95, the
 * highest and the mean, by `APPROX_QUANTILES`; bins of a round width, about twelve of them up to P95, and everything
 * from there in one open bin, the tail.
 *
 * Its parameters: `width` and `tailFrom`, the width of a bin and where the tail starts, which the User may give
 * instead of Data Hub's: one number for every field, or one per field, `{ [field]: number }`.
 */

/** The round widths of a bin, times a power of ten (TR-ED-03): 1, 2, 5, 10, 20, 25, 50 or 100. */
export const ROUND = [1, 2, 2.5, 5, 10] as const;
/** About this many bins reach P95 (DEC-ED-24). */
export const BINS = 12;
/** More bins than this are no picture of a distribution. */
export const MAX_BINS = 1000;

type Given = number | Record<string, number>;

function given(value: Given | undefined, field: string): number | null {
  if (value === undefined) return null;
  return typeof value === 'number' ? value : (value[field] ?? null);
}

function distributionParams(params: Record<string, unknown>, _source: unknown, fields: string[]): Record<string, unknown> | string {
  const kept: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(params)) {
    if (name !== 'width' && name !== 'tailFrom') return `Distribution of numbers has no parameter ${name}.`;
    const values = typeof value === 'number' ? [value] : typeof value === 'object' && value !== null && !Array.isArray(value) ? Object.values(value) : null;
    if (!values || !values.every((one) => typeof one === 'number' && Number.isFinite(one))) {
      return `${name} is a number, or a number per field: { "field": number }.`;
    }
    if (name === 'width' && values.some((one) => (one as number) <= 0)) return 'The width of a bin is above 0.';
    if (typeof value === 'object') {
      const stranger = Object.keys(value as object).find((field) => !fields.includes(field));
      if (stranger) return `${name} is given for ${stranger}, which this EDA-Probe is not set on.`;
    }
    kept[name] = value;
  }
  return kept;
}

/**
 * Its parameters without what they hold for one field (DEC-ED-40): a width or tail given per field loses that field, and
 * goes when no field is left; one number for every field stays.
 */
export function distributionWithout(params: Record<string, unknown>, field: string): Record<string, unknown> {
  const kept: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(params)) {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
      kept[name] = value;
      continue;
    }
    const others = Object.fromEntries(Object.entries(value).filter(([one]) => one !== field));
    if (Object.keys(others).length > 0) kept[name] = others;
  }
  return kept;
}

/** A number written for BigQuery, as FLOAT64. */
const float = (value: number | null) => (value === null ? 'cast(null as float64)' : `cast(${String(value)} as float64)`);

/**
 * The passes that bin numbers, after a CTE of this name that holds `field_index` and `v`, a number as FLOAT64, per row:
 * the quantiles, from which the width of a bin and the start of the tail follow, unless given; then the rows per bin
 * and in the tail, in `binned`, beside `bounded`, which holds per field its quantiles, width, start and tail. The bins
 * start at 0, or at a round number at or below the lowest when it is below 0. Impossible values bins its numbers so too.
 * Each row finds the bounds of its field in `bounds`, one row with every field, never by a join on `field_index`: all
 * rows of a field share that key, so BigQuery would hash every row under one key and spend minutes of compute on one
 * worker (on 1.3 million prices, 2.5 million slot-ms against 12 thousand this way).
 */
export function binnedSql(base: string, choices: readonly string[]): string {
  return `chosen as (
  select * from unnest([
    ${choices.join(',\n    ')}
  ])
),
stats as (
  select field_index, count(v) as value_count, min(v) as low, max(v) as high, avg(v) as mean, approx_quantiles(v, 100) as q
  from ${base}
  group by field_index
),
reach as (
  select
    field_index, value_count, low, high, mean,
    q[safe_offset(25)] as p25, q[safe_offset(50)] as median, q[safe_offset(75)] as p75, q[safe_offset(95)] as p95,
    chosen.width as chosen_width, chosen.tail_from as chosen_tail,
    coalesce(chosen.tail_from, q[safe_offset(95)]) - least(0, low) as span
  from stats
  join chosen using (field_index)
),
sized as (
  select
    *,
    coalesce(chosen_width, if(span > 0, (
      select candidate
      from unnest([${ROUND.map((step) => step.toFixed(1)).join(', ')}]) as step
      cross join unnest([step * pow(10, floor(log10(span / ${BINS})))]) as candidate
      order by abs(ceil(span / candidate) - ${BINS}), candidate desc
      limit 1
    ), 1)) as width
  from reach
),
bounded as (
  select
    *,
    coalesce(chosen_tail, start + greatest(1, ceil((p95 - start) / width - 1e-9)) * width) as tail_from
  from (select *, if(low < 0, floor(low / width) * width, 0) as start from sized) as placed
),
bounds as (
  select array_agg(struct(field_index, start, width, tail_from)) as b
  from bounded
),
binned as (
  select
    field_index,
    if(v >= f.tail_from, -1, cast(floor((v - f.start) / f.width + 1e-9) as int64)) as bin,
    count(*) as bin_rows
  from (
    select
      eda_row.field_index,
      eda_row.v,
      (select as struct x.* from unnest(bounds.b) as x where x.field_index = eda_row.field_index) as f
    from ${base} as eda_row
    cross join bounds
    where eda_row.v is not null
  ) as placed_rows
  group by 1, 2
),
per_field as (
  select field_index, to_json_string(array_agg(struct(bin, bin_rows) order by bin)) as bins
  from binned
  group by 1
)`;
}

/** The choice of the width of a bin and the start of its tail for a field, unless given: null, Data Hub's. */
export const choiceOf = (index: number, width: number | null, tailFrom: number | null): string =>
  `struct(${index} as field_index, ${float(width)} as width, ${float(tailFrom)} as tail_from)`;

/**
 * Two passes over its fields, beside each other: the first gives the quantiles, from which the width of a bin and
 * the start of the tail follow, unless given; the second counts the rows per bin and in the tail.
 */
export function distributionSql(context: ProbeContext): string {
  const { source, fields, params } = context;
  const values = fields.map((field, index) => `struct(${index} as field_index, cast(${quote(field)} as float64) as v)`);
  const choices = fields.map((field, index) => choiceOf(index, given(params.width as Given | undefined, field), given(params.tailFrom as Given | undefined, field)));
  return `${heading('distributionOfNumbers', source)}
with base as (
  select eda_value.field_index, eda_value.v
  from ${quote(source.fullName)}
  cross join unnest([
    ${values.join(',\n    ')}
  ]) as eda_value${whereOf(context, [], '  ')}
),
${binnedSql('base', choices)}
select
  field_index, value_count, low, p25, median, p75, p95, high, mean, width, tail_from, start, per_field.bins
from bounded
left join per_field using (field_index)
order by field_index`;
}

/**
 * The bins of a field from its answer: the width, start and tail as BigQuery gives them, and the rows per bin as JSON,
 * bin -1 the tail; refused when the width gives more bins than a picture of a distribution can show.
 */
export function binsOf(answer: { width: unknown; start: unknown; tailFrom: unknown; bins: unknown }, field: string): Pick<DistributionResult, 'width' | 'start' | 'tailFrom' | 'bins' | 'tail'> {
  const width = numberOf(answer.width) ?? 1;
  const start = numberOf(answer.start) ?? 0;
  const tailFrom = numberOf(answer.tailFrom) ?? start;
  const count = width > 0 && tailFrom > start ? Math.ceil((tailFrom - start) / width - 1e-9) : 0;
  if (count > MAX_BINS) throw new ResultRefused(`The width of a bin gives ${count} bins for ${field}; choose a wider one, at most ${MAX_BINS} bins.`);
  const bins = new Array<number>(count).fill(0);
  let tail = 0;
  const counted = jsonOf(answer.bins) ?? [];
  if (!Array.isArray(counted)) throw new AnswerMismatch('the bins of a distribution are no list');
  for (const entry of counted as { bin?: unknown; bin_rows?: unknown }[]) {
    const bin = countOf(entry.bin);
    const binRows = countOf(entry.bin_rows);
    if (bin < 0) tail += binRows;
    else if (count > 0) bins[Math.min(bin, count - 1)] = (bins[Math.min(bin, count - 1)] ?? 0) + binRows;
    else tail += binRows;
  }
  return { width, start, tailFrom, bins, tail };
}

/** Its answer, a row per field, as a result per field: always for you to judge, as a shape is neither right nor wrong. */
export function distributionResults(rows: readonly Record<string, unknown>[], { fields }: ProbeContext): Outcome[] {
  const byIndex = new Map(rows.map((row) => [countOf(row.field_index), row]));
  return fields.map((field, index) => {
    const row = byIndex.get(index) ?? {};
    const binned = binsOf({ width: row.width, start: row.start, tailFrom: row.tail_from, bins: row.bins }, field);
    const data: DistributionResult = {
      rows: countOf(row.value_count),
      low: numberOf(row.low) ?? 0,
      p25: numberOf(row.p25) ?? 0,
      median: numberOf(row.median) ?? 0,
      p75: numberOf(row.p75) ?? 0,
      p95: numberOf(row.p95) ?? 0,
      high: numberOf(row.high) ?? 0,
      mean: numberOf(row.mean) ?? 0,
      ...binned,
    };
    return { subject: field, data, reading: 'judge' };
  });
}

/** A width or tail the User gave, in words: one for every field, or one per field. */
function givenInWords(value: Given | undefined, words: (number: number) => string): string | null {
  if (value === undefined) return null;
  if (typeof value === 'number') return words(value);
  return listed(Object.entries(value).map(([field, number]) => `${words(number)} for ${field}`));
}

/** Its settings in words (DEC-ED-24, DEC-ED-44): the width of a bin and where the tail starts, given or chosen. */
export function distributionSettings({ params }: ProbeContext): string {
  const width = givenInWords(params.width as Given | undefined, (number) => `bins ${number} wide`);
  const tail = givenInWords(params.tailFrom as Given | undefined, (number) => `the tail from ${number}`);
  return [
    width ?? `bins of a round width, about ${BINS} of them up to P95`,
    tail ?? `the tail from ${width ? 'P95' : 'there'}, in one open bin`,
  ].join('; ');
}

/** What each column of its answer holds: a row per field (DEC-ED-44). */
export function distributionLegend({ fields }: ProbeContext): string[] {
  return [
    `field_index: the field, ${indexed(fields)}`,
    'value_count: the rows with a value',
    'low, high: the lowest and the highest value',
    'p25, median, p75, p95: the quantiles, by approx_quantiles',
    'mean: the mean',
    'width, start: the width of a bin, and where the first bin starts',
    'tail_from: where the tail starts, one open bin',
    'bins: the rows per bin, as JSON; bin -1 is the tail',
  ];
}

export const distributionOfNumbers: RunnableProbe = {
  key: 'distributionOfNumbers',
  params: distributionParams,
  paramsWithout: distributionWithout,
  sql: distributionSql,
  results: distributionResults,
  settings: distributionSettings,
  legend: distributionLegend,
};
