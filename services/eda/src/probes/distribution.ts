import { type DistributionResult, filterWords, type RowCondition, SEGMENT_LIMITS, type Segment, type SegmentFilter, segmentsOf, segmentSubject } from '@datahub/contracts/eda';
import type { EdaSource } from '../catalogue.js';
import { indexed, listed, type Outcome, type ProbeContext, type RunnableProbe } from './probe.js';
import { checkSelection, parseSelection } from './selection.js';
import { AnswerMismatch, conditionKind, conditionOf, countOf, heading, jsonOf, numberOf, quote, ResultRefused, textLiteral, whereOf } from './sql.js';

/**
 * Distribution of numbers (FR-ED-10, DEC-ED-24, TR-ED-03): set on the numbers among the Key Fields and any other
 * number, each with its own result. Per field the rows with a value, the lowest, P25, the median, P75, P95, the
 * highest and the mean, by `APPROX_QUANTILES`; bins of a round width, about twelve of them up to P95, and everything
 * from there in one open bin, the tail.
 *
 * Its parameters: `width` and `tailFrom`, the width of a bin and where the tail starts, which the User may give
 * instead of Data Hub's: one number for every field, or one per field, `{ [field]: number }`; and `segments`, a field
 * it is set on again with a filter (FR-ED-27, TR-ED-17): `[{ field, filter }]`, each with a result of its own on the
 * bins of its field on all rows (DEC-ED-71).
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

/** The kinds of condition a filter of a segment takes (DEC-ED-69): says nothing and equals are not among them. */
const FILTER_KINDS: readonly string[] = ['oneOf', 'notOneOf', 'range', 'empty', 'hasValue'];

/**
 * The segments of a request against the Resource (DEC-ED-68 to DEC-ED-70, TR-ED-17): at most 20, each a field it is set
 * on, with one condition on another field of the Resource, by the kind of that field: a text is one of or none of at
 * most 50 values, a number or a date lies in a range, any field is empty or has a value; never the same segment twice.
 * A string says what does not fit.
 */
function segmentsIn(value: unknown, source: EdaSource, fields: readonly string[]): Segment[] | string {
  const shape = 'segments is a list of { field, filter }: a field it is set on, and one condition on another field.';
  if (!Array.isArray(value)) return shape;
  if (value.length > SEGMENT_LIMITS.segments) return `Distribution of numbers takes at most ${SEGMENT_LIMITS.segments} segments.`;
  const segments: Segment[] = [];
  for (const one of value) {
    if (typeof one !== 'object' || one === null || Array.isArray(one)) return shape;
    const { field, filter, ...rest } = one as Record<string, unknown>;
    if (Object.keys(rest).length > 0 || typeof field !== 'string') return shape;
    if (!fields.includes(field)) return `A segment is of a field it is set on; it is not set on ${field}.`;
    const parsed = parseSelection({ where: [filter] });
    if (typeof parsed === 'string') return `The filter of a segment of ${field}: ${parsed}`;
    const [condition] = parsed.where as [RowCondition];
    if (!FILTER_KINDS.includes(condition.kind)) return `The filter of a segment is oneOf, notOneOf, range, empty or hasValue (DEC-ED-69).`;
    if (condition.field === field) return `The filter of a segment of ${field} is on another field.`;
    const unfit = checkSelection(parsed, source);
    if (unfit !== null) return unfit;
    if (condition.kind === 'oneOf' || condition.kind === 'notOneOf') {
      const on = source.resource.fields.find((candidate) => candidate.name === condition.field);
      if (conditionKind(on?.dataType ?? null) !== 'text') return `Only a text is one of or none of some values; ${condition.field} is not a text.`;
      if (condition.values.length > SEGMENT_LIMITS.values) return `The filter of a segment holds at most ${SEGMENT_LIMITS.values} values.`;
    }
    const segment: Segment = { field, filter: condition as SegmentFilter };
    const subject = segmentSubject(segment);
    if (subject.length > SEGMENT_LIMITS.subject) return `The filter of a segment of ${field} is too long to name: choose fewer values.`;
    if (segments.some((other) => segmentSubject(other) === subject)) return `The segment ${subject} is set twice.`;
    segments.push(segment);
  }
  return segments;
}

function distributionParams(params: Record<string, unknown>, source: EdaSource, fields: string[]): Record<string, unknown> | string {
  const kept: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(params)) {
    if (name === 'segments') {
      const segments = segmentsIn(value, source, fields);
      if (typeof segments === 'string') return segments;
      if (segments.length > 0) kept.segments = segments;
      continue;
    }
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
 * goes when no field is left; one number for every field stays. The segments of that field go with it, as a segment
 * takes the bins of its field on all rows (DEC-ED-71). Given the subject of a segment, only that segment goes.
 */
export function distributionWithout(params: Record<string, unknown>, field: string): Record<string, unknown> {
  const kept: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(params)) {
    if (name === 'segments') {
      const left = segmentsOf(params).filter((segment) => segment.field !== field && segmentSubject(segment) !== field);
      if (left.length > 0) kept.segments = left;
      continue;
    }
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
 * the rows, with a value or without, and the quantiles, from which the width of a bin and the start of the tail follow,
 * unless given; then the rows per bin
 * and in the tail, in `binned`, beside `bounded`, which holds per field its quantiles, width, start and tail. The bins
 * start at 0, or at a round number at or below the lowest when it is below 0. Impossible values bins its numbers so too.
 * A segment has quantiles of its own, and the width, start and tail of the field it is a segment of, its `parent_index`,
 * so that their shapes compare (DEC-ED-71); `bounded` finds those among the few rows of `own_bounds`, one per field.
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
  select field_index, count(*) as row_count, count(v) as value_count, min(v) as low, max(v) as high, avg(v) as mean, approx_quantiles(v, 100) as q
  from ${base}
  group by field_index
),
reach as (
  select
    field_index, chosen.parent_index, row_count, value_count, low, high, mean,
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
own_bounds as (
  select
    *,
    coalesce(chosen_tail, start + greatest(1, ceil((p95 - start) / width - 1e-9)) * width) as tail_from
  from (select *, if(low < 0, floor(low / width) * width, 0) as start from sized) as placed
),
bounded as (
  select own.* except (width, start, tail_from), parent.width, parent.start, parent.tail_from
  from own_bounds as own
  join own_bounds as parent on parent.field_index = own.parent_index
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

/**
 * The choice of the width of a bin and the start of its tail for a field, unless given: null, Data Hub's; and the field
 * whose bounds it takes, itself, or for a segment the field it is a segment of (DEC-ED-71).
 */
export const choiceOf = (index: number, width: number | null, tailFrom: number | null, parent = index): string =>
  `struct(${index} as field_index, ${parent} as parent_index, ${float(width)} as width, ${float(tailFrom)} as tail_from)`;

/** Its segments, as its parameters hold them, of the fields it runs on. */
const segmentsRun = (context: ProbeContext): Segment[] => segmentsOf(context.params).filter((segment) => context.fields.includes(segment.field));

/**
 * The table once, a value per field and per segment of each row: the number, or for a segment the number where its
 * filter holds, else nothing (DEC-ED-70); then the passes that bin them, with a choice per field and per segment.
 */
function baseSql(context: ProbeContext): { base: string; binned: string } {
  const { source, fields, params } = context;
  const segments = segmentsRun(context);
  const values = [
    ...fields.map((field, index) => `struct(${index} as field_index, cast(${quote(field)} as float64) as v)`),
    ...segments.map((segment, place) => `struct(${fields.length + place} as field_index, if(${conditionOf(segment.filter, source)}, cast(${quote(segment.field)} as float64), null) as v)`),
  ];
  const choices = [
    ...fields.map((field, index) => choiceOf(index, given(params.width as Given | undefined, field), given(params.tailFrom as Given | undefined, field))),
    ...segments.map((segment, place) => choiceOf(fields.length + place, null, null, fields.indexOf(segment.field))),
  ];
  const base = `base as (
  select eda_value.field_index, eda_value.v
  from ${quote(source.fullName)}
  cross join unnest([
    ${values.join(',\n    ')}
  ]) as eda_value${whereOf(context, [], '  ')}
)`;
  return { base, binned: binnedSql('base', choices) };
}

/**
 * The parameters a segment opens with in Query (DEC-ED-73): the width of a bin and the start of the tail of its field on
 * all rows, from the result of its field, so that its query counts on the bins it was drawn on (DEC-ED-71). Nothing
 * when the result of its field holds none: Data Hub chooses them.
 */
export function segmentParamsOf(data: unknown): Record<string, unknown> {
  if (typeof data !== 'object' || data === null) return {};
  const { width, tailFrom } = data as Partial<DistributionResult>;
  return {
    ...(typeof width === 'number' && width > 0 ? { width } : {}),
    ...(typeof tailFrom === 'number' ? { tailFrom } : {}),
  };
}

/**
 * Two passes over its fields and segments, beside each other: the first gives the quantiles, from which the width of a
 * bin and the start of the tail follow, unless given; the second counts the rows per bin and in the tail. A segment
 * counts its rows on the bins of its field (DEC-ED-71).
 */
export function distributionSql(context: ProbeContext): string {
  const { base, binned } = baseSql(context);
  return `${heading('distributionOfNumbers', context.source)}
with ${base},
${binned}
select
  field_index, row_count, value_count, low, p25, median, p75, p95, high, mean, width, tail_from, start, per_field.bins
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

/**
 * Its answer, a row per field and per segment, as a result for each: always for you to judge, as a shape is neither
 * right nor wrong. A segment is its subject, its field and its filter, and says which (TR-ED-17).
 */
export function distributionResults(rows: readonly Record<string, unknown>[], context: ProbeContext): Outcome[] {
  const { fields } = context;
  const byIndex = new Map(rows.map((row) => [countOf(row.field_index), row]));
  const subjects: { subject: string; field: string; segment?: Segment }[] = [
    ...fields.map((field) => ({ subject: field, field })),
    ...segmentsRun(context).map((segment) => ({ subject: segmentSubject(segment), field: segment.field, segment })),
  ];
  return subjects.map(({ subject, field, segment }, index) => {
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
      ...(segment ? { segment } : {}),
    };
    return { subject, data, reading: 'judge' };
  });
}

/**
 * The rows it read (DEC-UX-426): those of its first field, with a value or without, the same for every field and segment,
 * as one scan reads them all; none when it read no row.
 */
export function distributionRowsRead(rows: readonly Record<string, unknown>[]): number {
  const first = rows.find((row) => countOf(row.field_index) === 0);
  return first ? countOf(first.row_count) : 0;
}

/** A width or tail the User gave, in words: one for every field, or one per field. */
function givenInWords(value: Given | undefined, words: (number: number) => string): string | null {
  if (value === undefined) return null;
  if (typeof value === 'number') return words(value);
  return listed(Object.entries(value).map(([field, number]) => `${words(number)} for ${field}`));
}

/**
 * Its settings in words (DEC-ED-24, DEC-ED-44): the width of a bin and where the tail starts, given or chosen; and its
 * segments, each on the bins of its field on all rows (DEC-ED-71).
 */
export function distributionSettings(context: ProbeContext): string {
  const { params } = context;
  const width = givenInWords(params.width as Given | undefined, (number) => `bins ${number} wide`);
  const tail = givenInWords(params.tailFrom as Given | undefined, (number) => `the tail from ${number}`);
  const segments = segmentsRun(context);
  return [
    width ?? `bins of a round width, about ${BINS} of them up to P95`,
    tail ?? `the tail from ${width ? 'P95' : 'there'}, in one open bin`,
    ...(segments.length > 0 ? [`segments, each on the bins of its field on all rows: ${listed(segments.map((segment) => `${segment.field} where ${filterWords(segment.filter)}`))}`] : []),
  ].join('; ');
}

/** What each column of its answer holds: a row per field and per segment (DEC-ED-44). */
export function distributionLegend(context: ProbeContext): string[] {
  const { fields } = context;
  const segments = segmentsRun(context);
  return [
    `field_index: the field, ${indexed([...fields, ...segments.map((segment) => `${segment.field} where ${filterWords(segment.filter)}`)])}`,
    'row_count, value_count: the rows it reads, and those with a value',
    'low, high: the lowest and the highest value',
    'p25, median, p75, p95: the quantiles, by approx_quantiles',
    'mean: the mean',
    'width, start: the width of a bin, and where the first bin starts',
    'tail_from: where the tail starts, one open bin',
    'bins: the rows per bin, as JSON; bin -1 is the tail',
  ];
}

/**
 * Opened in Query over every row of the page with segments (DEC-ED-73): a row per field and bin, the tail last, and a
 * column per row of the page, the rows of the field on all rows in `all_rows` and those of each segment in a column of
 * its own, empty on the bins of another field. Bins without rows are there too. Null without segments: the run itself.
 */
export function distributionWhole(context: ProbeContext): { sql: string; legend: string[] } | null {
  const { fields } = context;
  const segments = segmentsRun(context);
  if (segments.length === 0) return null;
  const { base, binned } = baseSql(context);
  const names = fields.map((field, index) => `when ${index} then ${textLiteral(field)}`).join(' ');
  const columns = segments.map((segment, place) => {
    const index = fields.length + place;
    return `if(grid.field_index = ${fields.indexOf(segment.field)}, coalesce(sum(if(counted.field_index = ${index}, counted.bin_rows, null)), 0), null) as segment_${place + 1}`;
  });
  const sql = `${heading('distributionOfNumbers', context.source)}
with ${base},
${binned},
grid as (
  select field_index, bin
  from bounded
  cross join unnest(array_concat(generate_array(0, least(${MAX_BINS}, cast(ceil((tail_from - start) / width - 1e-9) as int64)) - 1), [-1])) as bin
  where field_index = parent_index
),
counted as (
  select binned.field_index, bounded.parent_index, binned.bin, binned.bin_rows
  from binned
  join bounded using (field_index)
)
select
  grid.field_index,
  case grid.field_index ${names} end as field,
  grid.bin,
  if(grid.bin = -1, f.tail_from, f.start + grid.bin * f.width) as bin_from,
  if(grid.bin = -1, cast(null as float64), least(f.start + (grid.bin + 1) * f.width, f.tail_from)) as bin_before,
  coalesce(sum(if(counted.field_index = grid.field_index, counted.bin_rows, null)), 0) as all_rows,
  ${columns.join(',\n  ')}
from grid
join bounded as f using (field_index)
left join counted on counted.parent_index = grid.field_index and counted.bin = grid.bin
group by 1, 2, 3, 4, 5
order by grid.field_index, if(grid.bin = -1, 1, 0), grid.bin`;
  const legend = [
    `field_index, field: the field, ${indexed(fields)}`,
    'bin: the bin, from 0; -1 is the tail, one open bin',
    'bin_from, bin_before: where the bin starts, counted in, and where the next starts, not',
    'all_rows: the rows of the field on all rows in the bin',
    ...segments.map((segment, place) => `segment_${place + 1}: the rows of ${segment.field} where ${filterWords(segment.filter)}, on the bins of ${segment.field}`),
  ];
  return { sql, legend };
}

export const distributionOfNumbers: RunnableProbe = {
  key: 'distributionOfNumbers',
  params: distributionParams,
  paramsWithout: distributionWithout,
  sql: distributionSql,
  results: distributionResults,
  rowsRead: distributionRowsRead,
  settings: distributionSettings,
  legend: distributionLegend,
  whole: distributionWhole,
};
