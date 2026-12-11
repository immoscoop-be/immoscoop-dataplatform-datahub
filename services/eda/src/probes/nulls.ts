import {
  type DataHubReading,
  type EdaField,
  NULLS_FEW,
  NULLS_FULL,
  NULLS_TILES,
  type NullsBox,
  type NullsCut,
  type NullsResult,
  type NullsRows,
  type NullsTile,
  nullsCutOf,
  nullsGroupedBy,
  nullsGroupings,
  nullsLeftOut,
} from '@datahub/contracts/eda';
import type { EdaSource } from '../catalogue.js';
import { indexed, listed, type Outcome, type ProbeContext, type RunnableProbe } from './probe.js';
import { AnswerMismatch, baseType, conditionKind, countOf, dayOf, heading, jsonOf, quote, TIME_ZONE, whereOf } from './sql.js';

/**
 * Nulls per Key Field (FR-ED-08, DEC-ED-22, DEC-ED-95 to DEC-ED-105, DEC-ED-109 to DEC-ED-112, TR-ED-03, TR-ED-24): set
 * on every Key Field, each with its own result. Not only how often a field is empty, real NULL only (DEC-ED-105), but
 * what its empty rows have in common: per Key Field it groups them by, its empty and its filled rows per value, a date
 * per month and a number per bin from a round lower bound. One scan of the table gives every grouping of every field it
 * runs on (DEC-ED-111); eda cuts the dates into forks and the numbers into bins from them (DEC-ED-109), keeps 9 values
 * and the rest of a text with many values (DEC-ED-99), and gives each tile its shares and its shade (DEC-ED-96).
 *
 * Its parameter: `leftOut`, per field the Key Fields left out of Group the empty rows by (DEC-ED-101, DEC-ED-112),
 * every other one ticked, so that a Key Field marked later is ticked. It is a setting of each field: a run on one field
 * keeps those of the others.
 */

/** The share of the rows with a value of a Key Field that a fork or a bin holds at least (DEC-ED-109). */
export const LEAST_SHARE = 0.05;
/** A cut counts when it lowers the impurity by at least this share of what it was: 0.5% (DEC-ED-109, DEC-ED-115). */
export const LEAST_GAIN = 0.005;
/** The values of a text the answer gives apart, the most empty rows first: the rest it counts together (DEC-ED-99). */
const KEPT_VALUES = NULLS_TILES;
/** A field and a Key Field as one number of the answer, which holds the pairs it groups by. */
const PAIR = 10_000;

/** A Key Field the empty rows are grouped by: its field, how it is cut and its index in the answer. */
interface Grouping {
  field: EdaField;
  cut: NullsCut;
  index: number;
}

/** What the SQL groups by: every Key Field one of its fields groups by, in the order of the Resource Card, and per field those it groups by. */
interface Plan {
  keys: Grouping[];
  per: Grouping[][];
}

function planOf({ source, fields, params }: Pick<ProbeContext, 'source' | 'fields' | 'params'>): Plan {
  const by = fields.map((field) => new Set(nullsGroupedBy(source.resource, params, field)));
  const keys = source.resource.fields
    .filter((field) => by.some((names) => names.has(field.name)))
    .map((field, index): Grouping => ({ field, cut: nullsCutOf(field), index }));
  return { keys, per: by.map((names) => keys.filter((key) => names.has(key.field.name))) };
}

/** Its parameters without what one field holds: the Key Fields left out of it are let go (DEC-ED-40). */
export function nullsParamsWithout(params: Record<string, unknown>, field: string): Record<string, unknown> {
  const { [field]: _gone, ...leftOut } = nullsLeftOut(params);
  return Object.keys(leftOut).length > 0 ? { leftOut } : {};
}

/**
 * Its parameters from a request, over those kept (DEC-ED-101, DEC-ED-112): per field the Key Fields left out of Group
 * the empty rows by, an empty list or null to tick them all again. What is kept is let go of a field that is no longer
 * a Key Field, so that it is ticked once it is marked again.
 */
export function nullsParams(given: Record<string, unknown>, source: EdaSource, _fields: string[], kept?: Record<string, unknown>): Record<string, unknown> | string {
  const other = Object.keys(given).find((name) => name !== 'leftOut');
  if (other !== undefined) return `Nulls per Key Field has no parameter ${other}.`;
  const keys = new Set(source.resource.fields.filter((field) => field.keyField).map((field) => field.name));
  const leftOut: Record<string, string[]> = {};
  for (const [field, names] of Object.entries(nullsLeftOut(kept))) {
    const still = names.filter((name) => keys.has(name));
    if (still.length > 0) leftOut[field] = still;
  }
  if (given.leftOut !== undefined) {
    if (typeof given.leftOut !== 'object' || given.leftOut === null || Array.isArray(given.leftOut)) return 'leftOut holds per field the Key Fields its empty rows are not grouped by.';
    for (const [field, names] of Object.entries(given.leftOut)) {
      if (!source.resource.fields.some((candidate) => candidate.name === field)) return `${field} is no field of this Resource.`;
      if (names === null) {
        delete leftOut[field];
        continue;
      }
      if (!Array.isArray(names) || names.some((name) => typeof name !== 'string')) return 'leftOut holds per field a list of Key Fields, or null.';
      const groupings = nullsGroupings(source.resource, field);
      const unknown = (names as string[]).find((name) => !groupings.includes(name));
      if (unknown !== undefined) return `${unknown} is no Key Field the empty rows of ${field} can be grouped by.`;
      if (names.length === 0) delete leftOut[field];
      else leftOut[field] = [...new Set(names as string[])];
    }
  }
  return Object.keys(leftOut).length > 0 ? { leftOut } : {};
}

/** A number as the round lower bound of its bin, SQL: its first digit, the others zero, `-150` in `-200`. */
function binSql(column: string): string {
  const value = `cast(${column} as float64)`;
  const power = `pow(10, floor(log10(abs(${value}))))`;
  return `if(${value} = 0, 0, if(${value} > 0, floor(round(${value} / ${power}, 9)), -ceil(round(-${value} / ${power}, 9))) * ${power})`;
}

/** The value of a row in a Key Field, as text, SQL: a date by its month, a number by its bin, a text, true or false and an id as it is. */
function valueSql(key: Grouping): string {
  const column = quote(key.field.name);
  if (key.cut === 'forks') return `format_date('%Y-%m', ${dayOf(key.field.name, key.field.dataType)})`;
  if (key.cut === 'bins') return `cast(${binSql(column)} as string)`;
  return baseType(key.field.dataType) === 'STRING' ? column : `cast(${column} as string)`;
}

/** A value of a row as the few rows show it, SQL: a moment in Brussels to the minute, anything else as text. */
function shownSql(field: EdaField): string {
  const column = quote(field.name);
  const type = baseType(field.dataType);
  if (type === 'TIMESTAMP') return `format_timestamp('%F %R', ${column}, '${TIME_ZONE}')`;
  if (type === 'DATETIME') return `format_datetime('%F %R', ${column})`;
  if (type === 'STRING') return column;
  return conditionKind(field.dataType) === 'other' ? `to_json_string(${column})` : `cast(${column} as string)`;
}

/** The columns of the rows of a field: its Grain, the field and the Key Fields it groups by, in that order. */
function columnsOf(source: EdaSource, field: string, by: readonly Grouping[]): EdaField[] {
  const named = (name: string) => source.resource.fields.find((candidate) => candidate.name === name);
  const names = [...new Set([...source.resource.fields.filter((one) => one.grain).map((one) => one.name), field, ...by.map((key) => key.field.name)])];
  return names.map(named).filter((one): one is EdaField => one !== undefined);
}

/** The order of the rows of a field, SQL: the oldest first, by the first date among its columns, then by its Grain. */
function orderOf(source: EdaSource, field: string, columns: readonly EdaField[]): string {
  const date = columns.find((one) => one.name !== field && conditionKind(one.dataType) === 'date');
  const grain = columns.filter((one) => one.grain && one.name !== field && conditionKind(one.dataType) !== 'other');
  const order = [...(date ? [date] : []), ...grain.filter((one) => one !== date)].map((one) => quote(one.name));
  return order.length > 0 ? order.join(', ') : quote(columns[0]?.name ?? field);
}

/** A list of numbers in SQL, or a list nothing is in. */
const inList = (column: string, numbers: readonly number[]) => (numbers.length > 0 ? `${column} in (${numbers.join(', ')})` : 'false');

/**
 * One scan of the table, every grouping of every field together (DEC-ED-111): per Key Field and value, a date per month
 * and a number per bin, its rows and per field its empty rows, with the first and last day of a month; per field and
 * Key Field it groups by, its values, of a text the 10 with the most empty rows apart and the rest together, and its
 * empty value. And per field its rows, its empty rows and, of those, up to 29, the oldest first, which a result shows
 * when they are fewer than 30 (DEC-ED-102): the only values of rows it answers, as The grain holds answers its examples.
 */
export function nullsSql(context: ProbeContext): string {
  const { source, fields } = context;
  const { keys, per } = planOf(context);
  const structs = [
    'struct(-1 as key_index, cast(null as string) as key_value, cast(null as date) as key_day)',
    ...keys.map((key) => `struct(${key.index}, ${valueSql(key)}, ${key.cut === 'forks' ? dayOf(key.field.name, key.field.dataType) : 'cast(null as date)'})`),
  ];
  const counted = fields.flatMap((field, index) => {
    const columns = columnsOf(source, field, per[index] ?? []);
    const row = `to_json_string([${columns.map(shownSql).join(', ')}])`;
    return [
      `countif(${quote(field)} is null) as empty_${index}`,
      `array_agg(if(eda_key.key_index < 0 and ${quote(field)} is null, ${row}, null) ignore nulls order by ${orderOf(source, field, columns)} limit ${NULLS_FEW - 1}) as rows_${index}`,
    ];
  });
  const pairs = per.flatMap((by, index) => by.map((key) => index * PAIR + key.index));
  const valued = keys.filter((key) => key.cut === 'values').map((key) => key.index);
  const values = inList('key_index', valued);
  return `${heading('nullsPerKeyField', source)}
with eda_groups as (
  select
    eda_key.key_index,
    eda_key.key_value,
    count(*) as row_count,
    min(eda_key.key_day) as first_day,
    max(eda_key.key_day) as last_day,
    ${counted.join(',\n    ')}
  from ${quote(source.fullName)}
  cross join unnest([
    ${structs.join(',\n    ')}
  ]) as eda_key${whereOf(context, [], '  ')}
  group by 1, 2
),
eda_counts as (
  select
    eda_field.field_index,
    eda_groups.key_index,
    eda_groups.key_value,
    eda_groups.row_count,
    eda_field.empty_count,
    eda_groups.first_day,
    eda_groups.last_day,
    row_number() over (
      partition by eda_field.field_index, eda_groups.key_index
      order by eda_groups.key_value is null, eda_field.empty_count desc, eda_groups.row_count - eda_field.empty_count desc, eda_groups.key_value
    ) as place
  from eda_groups
  cross join unnest([
    ${fields.map((_field, index) => (index === 0 ? `struct(0 as field_index, eda_groups.empty_0 as empty_count)` : `struct(${index}, eda_groups.empty_${index})`)).join(',\n    ')}
  ]) as eda_field
  where eda_groups.key_index >= 0
    and ${inList(`eda_field.field_index * ${PAIR} + eda_groups.key_index`, pairs)}
),
eda_tiles as (
  select
    field_index,
    key_index,
    case when key_value is null then 'empty' when ${values} and place > ${KEPT_VALUES} then 'rest' else 'value' end as part,
    if(${values} and place > ${KEPT_VALUES}, null, key_value) as key_value,
    count(*) as value_count,
    sum(row_count) as row_count,
    sum(empty_count) as empty_count,
    min(first_day) as first_day,
    max(last_day) as last_day
  from eda_counts
  group by 1, 2, 3, 4
)
select
  eda_field.field_index,
  -1 as key_index,
  eda_groups.row_count,
  eda_field.empty_count,
  to_json_string(eda_field.eda_rows) as eda_values
from eda_groups
cross join unnest([
  ${fields.map((_field, index) => (index === 0 ? `struct(0 as field_index, eda_groups.empty_0 as empty_count, eda_groups.rows_0 as eda_rows)` : `struct(${index}, eda_groups.empty_${index}, eda_groups.rows_${index})`)).join(',\n  ')}
]) as eda_field
where eda_groups.key_index < 0
union all
select
  field_index,
  key_index,
  sum(row_count),
  sum(empty_count),
  to_json_string(array_agg(struct(part, key_value as value, value_count, row_count, empty_count, format_date('%F', first_day) as first_day, format_date('%F', last_day) as last_day) order by part, key_value))
from eda_tiles
group by 1, 2
order by 1, 2`;
}

// ----------------------------------------------------------------------------------------------------------------
// Forks and bins (DEC-ED-109): cut as a decision tree cuts on empty or filled.

/** What a part of the rows holds: its empty and its filled rows. */
export interface Counted {
  empty: number;
  filled: number;
}

/** The Gini impurity of a part, weighed by its rows: 2·e·f / (e + f), 0 for a part that is all empty or all filled. */
export const impurityOf = ({ empty, filled }: Counted): number => (empty + filled > 0 ? (2 * empty * filled) / (empty + filled) : 0);

/**
 * Where a decision tree cuts an ordered list on empty or filled (DEC-ED-109): each cut the one that lowers the Gini
 * impurity most, weighed by the rows on either side, over every part at once; a cut counts only when it lowers the
 * impurity by at least 0.5% of what it was (DEC-ED-115), the impurity of all parts before it; every part holds at least
 * `least` rows, and is a part `fits` allows; at most `most` parts. The cuts in order, each the index of the first item
 * after it.
 */
export function cutsOf(items: readonly Counted[], options: { most: number; least: number; fits?: (from: number, to: number) => boolean }): number[] {
  const { most, least, fits = () => true } = options;
  const empty = [0];
  const filled = [0];
  for (const item of items) {
    empty.push((empty.at(-1) ?? 0) + item.empty);
    filled.push((filled.at(-1) ?? 0) + item.filled);
  }
  const part = (from: number, to: number): Counted => ({ empty: (empty[to] ?? 0) - (empty[from] ?? 0), filled: (filled[to] ?? 0) - (filled[from] ?? 0) });
  const rows = (from: number, to: number) => {
    const one = part(from, to);
    return one.empty + one.filled;
  };
  const allowed = (from: number, to: number) => rows(from, to) >= least && fits(from, to);
  const cuts: number[] = [];
  while (cuts.length + 1 < most) {
    const bounds = [0, ...cuts, items.length];
    const total = bounds.slice(1).reduce((sum, to, index) => sum + impurityOf(part(bounds[index] ?? 0, to)), 0);
    if (total <= 0) break;
    let best: { at: number; gain: number } | null = null;
    for (let index = 1; index < bounds.length; index += 1) {
      const from = bounds[index - 1] ?? 0;
      const to = bounds[index] ?? 0;
      const whole = impurityOf(part(from, to));
      for (let at = from + 1; at < to; at += 1) {
        if (!allowed(from, at) || !allowed(at, to)) continue;
        const gain = whole - impurityOf(part(from, at)) - impurityOf(part(at, to));
        if (!best || gain > best.gain + 1e-9) best = { at, gain };
      }
    }
    if (!best || best.gain < LEAST_GAIN * total) break;
    cuts.push(best.at);
    cuts.sort((a, b) => a - b);
  }
  return cuts;
}

/** A part of the answer for a field and a Key Field: a value, its empty value or the rest, with its rows. */
export interface NullsPart {
  part: 'value' | 'empty' | 'rest';
  value: string | null;
  values: number;
  rows: number;
  empty: number;
  /** For a month of a date: its first and last day with a value. */
  firstDay: string | null;
  lastDay: string | null;
}

/** Each kind of a union without the same keys. */
type Without<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
/** A tile before its shares: what it stands for, and its empty and filled rows. */
type Unshared = Without<NullsTile, 'emptyShare' | 'filledShare' | 'shade'>;

const counted = (parts: readonly NullsPart[]): Counted => ({ empty: parts.reduce((sum, one) => sum + one.empty, 0), filled: parts.reduce((sum, one) => sum + one.rows - one.empty, 0) });

/** The 1st of the month after a month, `YYYY-MM`. */
function monthAfter(month: string): string {
  const [year = 0, number = 0] = month.split('-').map(Number);
  return number === 12 ? `${year + 1}-01-01` : `${year}-${String(number + 1).padStart(2, '0')}-01`;
}

/** The last day of a month, `YYYY-MM`. */
const lastOf = (month: string) => new Date(Date.parse(`${monthAfter(month)}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);

/**
 * A date in forks of whole months, in the order of time (DEC-ED-99 (2), DEC-ED-109): each fork at least 5% of the rows
 * with a value and at least one whole month, so that a first or last month its rows do not fill alone joins its
 * neighbour; it runs from the 1st of its first month to before the 1st of the month after its last.
 */
function forksOf(months: readonly NullsPart[], most: number): Unshared[] {
  const sorted = [...months].sort((a, b) => (a.value ?? '').localeCompare(b.value ?? ''));
  if (sorted.length === 0) return [];
  const rows = sorted.reduce((sum, one) => sum + one.rows, 0);
  const firstPartial = !(sorted[0]?.firstDay ?? '').endsWith('-01');
  const last = sorted.at(-1);
  const lastPartial = last?.lastDay !== lastOf(last?.value ?? '');
  const fits = (from: number, to: number) => !(to - from === 1 && ((from === 0 && firstPartial) || (to === sorted.length && lastPartial)));
  const cuts = cutsOf(sorted.map((one) => ({ empty: one.empty, filled: one.rows - one.empty })), { most, least: LEAST_SHARE * rows, fits });
  const bounds = [0, ...cuts, sorted.length];
  return bounds.slice(1).map((to, index) => {
    const from = bounds[index] ?? 0;
    const parts = sorted.slice(from, to);
    return { kind: 'fork', from: `${parts[0]?.value ?? ''}-01`, before: monthAfter(parts.at(-1)?.value ?? ''), ...counted(parts) };
  });
}

/**
 * A number in bins by the same rule, in the order of their bounds (DEC-ED-99 (3), DEC-ED-109), each at least 5% of the
 * rows with a value, its bounds round: the lower bound of its first fine bin, and the lower bound of the next bin; the
 * first open below and the last open above.
 */
function binsOf(bins: readonly NullsPart[], most: number): Unshared[] {
  const sorted = [...bins].sort((a, b) => Number(a.value) - Number(b.value));
  if (sorted.length === 0) return [];
  const rows = sorted.reduce((sum, one) => sum + one.rows, 0);
  const cuts = cutsOf(sorted.map((one) => ({ empty: one.empty, filled: one.rows - one.empty })), { most, least: LEAST_SHARE * rows });
  const bounds = [0, ...cuts, sorted.length];
  return bounds.slice(1).map((to, index) => {
    const from = bounds[index] ?? 0;
    return {
      kind: 'bin',
      from: from === 0 ? null : Number(sorted[from]?.value),
      before: to === sorted.length ? null : Number(sorted[to]?.value),
      ...counted(sorted.slice(from, to)),
    };
  });
}

/** The order of values: the most empty rows first, then the most filled, then by the value. */
const byEmpty = (a: NullsPart, b: NullsPart) => b.empty - a.empty || b.rows - b.empty - (a.rows - a.empty) || (a.value ?? '').localeCompare(b.value ?? '');

/**
 * A text, true or false or an id by its values (DEC-ED-99 (4)): every value when they fit in the tiles beside its empty
 * value; otherwise those with the most empty rows, 9 and the rest, 8 and the rest when it has an empty value too.
 */
function valuesOf(parts: readonly NullsPart[], boolean: boolean, room: number): Unshared[] {
  const values = parts.filter((one) => one.part === 'value').sort(byEmpty);
  const rest = parts.find((one) => one.part === 'rest');
  const count = values.length + (rest?.values ?? 0);
  const valueOf = (value: string | null): string | boolean => (boolean ? value === 'true' : (value ?? ''));
  if (count <= room) return values.map((one) => ({ kind: 'value', value: valueOf(one.value), ...counted([one]) }));
  const shown = values.slice(0, room - 1);
  const others = [...values.slice(room - 1), ...(rest ? [rest] : [])];
  return [
    ...shown.map((one): Unshared => ({ kind: 'value', value: valueOf(one.value), ...counted([one]) })),
    { kind: 'rest', values: count - shown.length, shown: shown.map((one) => valueOf(one.value)), ...counted(others) },
  ];
}

/** A tile with its share of the empty rows and of the filled rows of the field, and its shade (DEC-ED-96, DEC-ED-97). */
export function shared(tile: Unshared, empty: number, filled: number): NullsTile {
  const emptyShare = empty > 0 ? tile.empty / empty : 0;
  const filledShare = filled > 0 ? tile.filled / filled : 0;
  return { ...tile, emptyShare, filledShare, shade: Math.min(1, Math.max(0, emptyShare - filledShare) / NULLS_FULL) } as NullsTile;
}

/**
 * The box of a Key Field (DEC-ED-97, DEC-ED-99): its tiles, at most 10, its empty value one of them, hatched; how much
 * its empty rows differ, the sum of the positive differences; and the tile they lean to most.
 */
export function boxOf(field: string, cut: NullsCut, parts: readonly NullsPart[], totals: { empty: number; filled: number }, options: { boolean?: boolean } = {}): NullsBox | null {
  const none = parts.find((one) => one.part === 'empty');
  const room = NULLS_TILES - (none ? 1 : 0);
  const valued = parts.filter((one) => one.part !== 'empty');
  const cutTiles = cut === 'forks' ? forksOf(valued, room) : cut === 'bins' ? binsOf(valued, room) : valuesOf(valued, options.boolean ?? false, room);
  const all: Unshared[] = [...cutTiles, ...(none ? [{ kind: 'empty', ...counted([none]) } as Unshared] : [])];
  if (all.length === 0) return null;
  const tiles = all.map((tile) => shared(tile, totals.empty, totals.filled));
  if (cut === 'values') tiles.sort((a, b) => b.empty - a.empty || b.filled - a.filled);
  const differ = tiles.reduce((sum, tile) => sum + Math.max(0, tile.emptyShare - tile.filledShare), 0);
  const lean = tiles.reduce((best, tile, index) => (tile.emptyShare - tile.filledShare > (tiles[best]?.emptyShare ?? 0) - (tiles[best]?.filledShare ?? 0) + 1e-12 ? index : best), 0);
  return { field, cut, differ, lean, tiles };
}

// ----------------------------------------------------------------------------------------------------------------
// The answer, as results.

/** The parts of a field and Key Field as the answer gives them, read. */
function partsIn(value: unknown): NullsPart[] {
  const list = jsonOf(value);
  if (!Array.isArray(list)) throw new AnswerMismatch('the values of a Key Field are no list');
  return list.map((one: Record<string, unknown>) => {
    const part = one.part;
    if (part !== 'value' && part !== 'empty' && part !== 'rest') throw new AnswerMismatch('a part of a Key Field is a value, its empty value or the rest');
    const text = (key: string) => (typeof one[key] === 'string' ? (one[key] as string) : null);
    return { part, value: text('value'), values: countOf(one.value_count), rows: countOf(one.row_count), empty: countOf(one.empty_count), firstDay: text('first_day'), lastDay: text('last_day') };
  });
}

/** The few rows of a field as the answer gives them: each a JSON list of its values as text. */
function rowsIn(value: unknown, width: number): (string | null)[][] {
  const list = jsonOf(value) ?? [];
  if (!Array.isArray(list)) throw new AnswerMismatch('the rows of a field are no list');
  return list.map((row) => {
    const values = jsonOf(row);
    if (!Array.isArray(values) || values.length !== width) throw new AnswerMismatch('a row of a field does not have its columns');
    return values.map((one) => (one === null || one === undefined ? null : typeof one === 'string' ? one : JSON.stringify(one)));
  });
}

/**
 * Its answer as a result per field (DEC-ED-22, DEC-ED-95 to DEC-ED-104): its rows and empty rows; the Key Fields it
 * grouped by; its boxes, the one that differs most first, from 30 empty rows on; the rows themselves under 30; and an
 * Issue proposed when it holds a role of its model type and is empty. Expected without empty values; for you to judge
 * with some, as Data Hub invents no share that is too much; look at this with some in a field that holds a role.
 */
export function nullsResults(rows: readonly Record<string, unknown>[], context: ProbeContext): Outcome[] {
  const { source, fields } = context;
  const { keys, per } = planOf(context);
  const totals = new Map<number, { rows: number; empty: number; values: unknown }>();
  const parts = new Map<string, NullsPart[]>();
  for (const row of rows) {
    const field = countOf(row.field_index);
    if (field >= fields.length) throw new AnswerMismatch('a field of the answer is no field it ran on');
    const key = Number(row.key_index);
    if (key < 0) totals.set(field, { rows: countOf(row.row_count), empty: countOf(row.empty_count), values: row.eda_values });
    else {
      if (!keys.some((one) => one.index === key)) throw new AnswerMismatch('a Key Field of the answer is none it grouped by');
      parts.set(`${field}:${key}`, partsIn(row.eda_values));
    }
  }
  return fields.map((field, index) => {
    const role = source.resource.fields.find((candidate) => candidate.name === field)?.role ?? null;
    const total = totals.get(index) ?? { rows: 0, empty: 0, values: null };
    const by = per[index] ?? [];
    const filled = total.rows - total.empty;
    const few = total.empty > 0 && total.empty < NULLS_FEW;
    const columns = columnsOf(source, field, by).map((one) => one.name);
    const fewRows: NullsRows | null = few ? { fields: columns, rows: rowsIn(total.values, columns.length) } : null;
    const boxes =
      total.empty >= NULLS_FEW
        ? by
            .map((key) => boxOf(key.field.name, key.cut, parts.get(`${index}:${key.index}`) ?? [], { empty: total.empty, filled }, { boolean: conditionKind(key.field.dataType) === 'boolean' }))
            .filter((box): box is NullsBox => box !== null)
            .map((box, order) => ({ box, order }))
            .sort((a, b) => b.box.differ - a.box.differ || a.order - b.order)
            .map(({ box }) => box)
        : [];
    const data: NullsResult = { rows: total.rows, empty: total.empty, role, by: by.map((key) => key.field.name), boxes, few: fewRows, issue: role !== null && total.empty > 0 };
    const reading: DataHubReading = data.empty === 0 ? 'expected' : role ? 'look' : 'judge';
    return { subject: field, data, reading };
  });
}

/**
 * The rows it read (DEC-UX-426): the rows of a field for all its rows, key_index -1, the same for every field, as one
 * scan reads them all; none when it read no row.
 */
export function nullsRowsRead(rows: readonly Record<string, unknown>[]): number {
  const all = rows.find((row) => Number(row.key_index) < 0);
  return all ? countOf(all.row_count) : 0;
}

/** Its settings in words (DEC-ED-44): Group the empty rows by, per field where a Key Field is left out. */
export function nullsSettings({ source, fields, params }: ProbeContext): string | null {
  const leftOut = nullsLeftOut(params);
  const set = fields.filter((field) => (leftOut[field] ?? []).length > 0);
  if (set.length === 0) return null;
  return set
    .map((field) => {
      const by = nullsGroupedBy(source.resource, params, field);
      return `${fields.length > 1 ? `${field}: ` : ''}its empty rows grouped by ${by.length > 0 ? listed(by) : 'no Key Field'}`;
    })
    .join('; ');
}

/** What each column of its answer holds (DEC-ED-44). */
export function nullsLegend(context: ProbeContext): string[] {
  const { keys } = planOf(context);
  return [
    `field_index: the field, ${indexed(context.fields)}`,
    `key_index: the Key Field its empty rows are grouped by${keys.length > 0 ? `, ${keys.map((key) => `${key.index} for ${key.field.name}`).join(', ')}` : ''}; -1 for all its rows`,
    'row_count, empty_count: the rows, and those where the field is empty',
    `eda_values: for -1, up to ${NULLS_FEW - 1} of the rows where it is empty, the oldest first, with its Grain and the Key Fields it groups by; otherwise per value of the Key Field its rows and empty rows, a date per month and a number per bin from a round lower bound, of a text the ${KEPT_VALUES} values with the most empty rows and the rest together`,
  ];
}

/**
 * The rows of a finding (DEC-ED-98, DEC-ED-102): the rows where the field is empty and what was selected holds, or all
 * its empty rows when they are few, with its Grain, the field and the Key Fields it groups by, the oldest first. A
 * query of the User's own in Query, not a run of the EDA-Probe.
 */
export function nullsRows(context: ProbeContext): { sql: string; legend: string[] } {
  const { source, fields } = context;
  const field = fields[0] ?? '';
  const { per } = planOf({ ...context, fields: [field] });
  const columns = columnsOf(source, field, per[0] ?? []);
  return {
    sql: `-- EDA-Probe nullsPerKeyField on ${source.resource.displayName.replace(/[\r\n]+/g, ' ')}: the rows of a finding
select
  ${columns.map((one) => quote(one.name)).join(',\n  ')}
from ${quote(source.fullName)}${whereOf(context)}
order by ${orderOf(source, field, columns)}`,
    legend: [`One row per row of the finding: its Grain, ${field} and the Key Fields its empty rows are grouped by`],
  };
}

export const nullsPerKeyField: RunnableProbe = {
  key: 'nullsPerKeyField',
  params: nullsParams,
  mergesKept: true,
  paramsWithout: nullsParamsWithout,
  sql: nullsSql,
  results: nullsResults,
  rowsRead: nullsRowsRead,
  settings: nullsSettings,
  legend: nullsLegend,
  rows: nullsRows,
};
