import { isNullsV2, type NullsResult, type NullsTile } from '@datahub/contracts/eda';
import { describe, expect, it } from 'vitest';
import { LEADS, WEEKLY } from '../testing.js';
import { boxOf, cutsOf, impurityOf, LEAST_GAIN, LEAST_SHARE, type NullsPart, nullsParams, nullsParamsWithout, nullsPerKeyField, nullsResults, nullsRows, nullsSettings, nullsSql } from './nulls.js';
import type { ProbeContext } from './probe.js';
import { AnswerMismatch } from './sql.js';

const TODAY = '2026-12-05';
/** Leads: lead_id its Grain, created_at when it happened, price and channel; price is the field. */
const leads: ProbeContext = { source: LEADS, fields: ['price'], params: {}, today: TODAY };
const weekly: ProbeContext = { source: WEEKLY, fields: ['week_start', 'lead_source', 'lead_count', 'lead_channel'], params: {}, today: TODAY };

/** A part of the answer for a field and a Key Field, as the SQL writes it into its JSON. */
const part = (kind: NullsPart['part'], value: string | null, rows: number, empty: number, more: { values?: number; first?: string; last?: string } = {}) => ({
  part: kind,
  value,
  value_count: more.values ?? 1,
  row_count: rows,
  empty_count: empty,
  first_day: more.first ?? null,
  last_day: more.last ?? null,
});
/** A row of the answer: the rows of a field and a Key Field, every value as text and its parts as JSON. */
const answer = (field: number, key: number, parts: ReturnType<typeof part>[]) => ({
  field_index: String(field),
  key_index: String(key),
  row_count: String(parts.reduce((sum, one) => sum + one.row_count, 0)),
  empty_count: String(parts.reduce((sum, one) => sum + one.empty_count, 0)),
  eda_values: JSON.stringify(parts),
});
/** A month of a date, `YYYY-MM`, its rows and empty rows, from its 1st to its last day. */
const month = (value: string, rows: number, empty: number) => {
  const last = new Date(Date.UTC(Number(value.slice(0, 4)), Number(value.slice(5, 7)), 0)).getUTCDate();
  return part('value', value, rows, empty, { first: `${value}-01`, last: `${value}-${String(last).padStart(2, '0')}` });
};

/** The tiles of a box without their shares, to read them at a glance. */
const shapes = (tiles: readonly NullsTile[]) => tiles.map(({ emptyShare: _e, filledShare: _f, shade: _s, ...rest }) => rest);

describe('Nulls per Key Field (FR-ED-08, DEC-ED-95 to DEC-ED-112, TR-ED-24)', () => {
  it('reads the table once: every grouping of every field together, its few empty rows beside them (DEC-ED-111)', () => {
    expect(nullsSql(leads)).toBe(`-- EDA-Probe nullsPerKeyField on Leads: aggregates only (TR-ED-03)
with eda_groups as (
  select
    eda_key.key_index,
    eda_key.key_value,
    count(*) as row_count,
    min(eda_key.key_day) as first_day,
    max(eda_key.key_day) as last_day,
    countif(\`price\` is null) as empty_0,
    array_agg(if(eda_key.key_index < 0 and \`price\` is null, to_json_string([\`lead_id\`, cast(\`price\` as string), format_timestamp('%F %R', \`created_at\`, 'Europe/Brussels'), \`channel\`]), null) ignore nulls order by \`created_at\`, \`lead_id\` limit 29) as rows_0
  from \`immoscoop-dataplatform.dbt_prod_stacks.leads\`
  cross join unnest([
    struct(-1 as key_index, cast(null as string) as key_value, cast(null as date) as key_day),
    struct(0, \`lead_id\`, cast(null as date)),
    struct(1, format_date('%Y-%m', date(\`created_at\`, 'Europe/Brussels')), date(\`created_at\`, 'Europe/Brussels')),
    struct(2, \`channel\`, cast(null as date))
  ]) as eda_key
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
    struct(0 as field_index, eda_groups.empty_0 as empty_count)
  ]) as eda_field
  where eda_groups.key_index >= 0
    and eda_field.field_index * 10000 + eda_groups.key_index in (0, 1, 2)
),
eda_tiles as (
  select
    field_index,
    key_index,
    case when key_value is null then 'empty' when key_index in (0, 2) and place > 10 then 'rest' else 'value' end as part,
    if(key_index in (0, 2) and place > 10, null, key_value) as key_value,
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
  struct(0 as field_index, eda_groups.empty_0 as empty_count, eda_groups.rows_0 as eda_rows)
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
order by 1, 2`);
  });

  it('groups each field by its own Key Fields, a number in bins from a round lower bound, every partition kept, on a selection (OP-ED-12)', () => {
    const sql = nullsSql({ ...weekly, fields: ['lead_channel', 'lead_count'], params: { leftOut: { lead_count: ['lead_source'] } }, selection: { where: [{ kind: 'equals', field: 'lead_source', value: 'web' }] } });
    // lead_channel by week_start, lead_source and lead_count; lead_count by week_start and lead_channel, lead_source left out.
    expect(sql).toContain('and eda_field.field_index * 10000 + eda_groups.key_index in (0, 1, 2, 10000, 10003)');
    expect(sql).toContain("struct(0, format_date('%Y-%m', `week_start`), `week_start`),");
    expect(sql).toContain(
      'struct(2, cast(if(cast(`lead_count` as float64) = 0, 0, if(cast(`lead_count` as float64) > 0, floor(round(cast(`lead_count` as float64) / pow(10, floor(log10(abs(cast(`lead_count` as float64))))), 9)), -ceil(round(-cast(`lead_count` as float64) / pow(10, floor(log10(abs(cast(`lead_count` as float64))))), 9))) * pow(10, floor(log10(abs(cast(`lead_count` as float64)))))) as string), cast(null as date)),',
    );
    expect(sql).toContain("  where (`week_start` is null or `week_start` >= date '0001-01-01')\n    and `lead_source` = 'web'\n  group by 1, 2");
    // Its few rows: the Grain, the field and the Key Fields it groups by, the oldest first.
    expect(sql).toContain('to_json_string([cast(`week_start` as string), `lead_source`, cast(`lead_count` as string), `lead_channel`]), null) ignore nulls order by `week_start`, `lead_source` limit 29) as rows_1');
    expect(sql).toContain("when key_index in (1, 3) and place > 10 then 'rest'");
  });

  it('groups by nothing when no Key Field is ticked, and still counts', () => {
    const sql = nullsSql({ ...leads, params: { leftOut: { price: ['lead_id', 'created_at', 'channel'] } } });
    expect(sql).toContain('    struct(-1 as key_index, cast(null as string) as key_value, cast(null as date) as key_day)\n  ]) as eda_key');
    expect(sql).toContain('and false\n),');
    expect(sql).toContain("when false and place > 10 then 'rest'");
  });

  it('keeps Group the empty rows by per field, over what is kept, and lets go of a field that is no longer a Key Field (DEC-ED-112)', () => {
    expect(nullsParams({}, WEEKLY, ['lead_channel'])).toEqual({});
    expect(nullsParams({ leftOut: { lead_channel: ['lead_count', 'lead_count'] } }, WEEKLY, ['lead_channel'], { leftOut: { lead_source: ['week_start'] } })).toEqual({
      leftOut: { lead_source: ['week_start'], lead_channel: ['lead_count'] },
    });
    // An empty list or null ticks every Key Field again.
    expect(nullsParams({ leftOut: { lead_source: [] } }, WEEKLY, ['lead_source'], { leftOut: { lead_source: ['week_start'] } })).toEqual({});
    expect(nullsParams({ leftOut: { lead_source: null } }, WEEKLY, ['lead_source'], { leftOut: { lead_source: ['week_start'] } })).toEqual({});
    // lead_origin is no Key Field any more: kept, it is let go, so that it is ticked once it is marked again.
    expect(nullsParams({}, WEEKLY, ['lead_count'], { leftOut: { lead_count: ['lead_origin'] } })).toEqual({});
  });

  it('refuses what does not fit', () => {
    expect(nullsParams({ measure: 'rows' }, WEEKLY, ['lead_channel'])).toBe('Nulls per Key Field has no parameter measure.');
    expect(nullsParams({ leftOut: ['lead_count'] }, WEEKLY, ['lead_channel'])).toBe('leftOut holds per field the Key Fields its empty rows are not grouped by.');
    expect(nullsParams({ leftOut: { nope: [] } }, WEEKLY, ['lead_channel'])).toBe('nope is no field of this Resource.');
    expect(nullsParams({ leftOut: { lead_channel: 'lead_count' } }, WEEKLY, ['lead_channel'])).toBe('leftOut holds per field a list of Key Fields, or null.');
    expect(nullsParams({ leftOut: { lead_channel: ['lead_origin'] } }, WEEKLY, ['lead_channel'])).toBe('lead_origin is no Key Field the empty rows of lead_channel can be grouped by.');
    expect(nullsParams({ leftOut: { lead_channel: ['lead_channel'] } }, WEEKLY, ['lead_channel'])).toBe('lead_channel is no Key Field the empty rows of lead_channel can be grouped by.');
  });

  it('lets go of the setting of a field taken out of it (DEC-ED-40)', () => {
    const params = { leftOut: { lead_channel: ['lead_count'], lead_source: ['week_start'] } };
    expect(nullsParamsWithout(params, 'lead_channel')).toEqual({ leftOut: { lead_source: ['week_start'] } });
    expect(nullsParamsWithout({ leftOut: { lead_channel: ['lead_count'] } }, 'lead_channel')).toEqual({});
    expect(nullsPerKeyField.mergesKept).toBe(true);
  });

  it('says its settings where a Key Field is left out, and what each column holds (DEC-ED-44)', () => {
    expect(nullsSettings(leads)).toBeNull();
    expect(nullsSettings({ ...leads, params: { leftOut: { price: ['lead_id'] } } })).toBe('its empty rows grouped by created_at and channel');
    expect(nullsSettings({ ...weekly, params: { leftOut: { lead_count: ['week_start', 'lead_source', 'lead_channel'] } } })).toBe('lead_count: its empty rows grouped by no Key Field');
    expect(nullsPerKeyField.legend?.(leads)).toEqual([
      'field_index: the field, 0 for price',
      'key_index: the Key Field its empty rows are grouped by, 0 for lead_id, 1 for created_at, 2 for channel; -1 for all its rows',
      'row_count, empty_count: the rows, and those where the field is empty',
      'eda_values: for -1, up to 29 of the rows where it is empty, the oldest first, with its Grain and the Key Fields it groups by; otherwise per value of the Key Field its rows and empty rows, a date per month and a number per bin from a round lower bound, of a text the 10 values with the most empty rows and the rest together',
    ]);
  });

  it('opens a finding as its rows: where the field is empty and what was selected holds, the oldest first (DEC-ED-98)', () => {
    const rows = nullsRows({ ...leads, selection: { where: [{ kind: 'empty', field: 'price' }, { kind: 'equals', field: 'channel', value: 'app' }] } });
    expect(rows.sql).toBe(`-- EDA-Probe nullsPerKeyField on Leads: the rows of a finding
select
  \`lead_id\`,
  \`price\`,
  \`created_at\`,
  \`channel\`
from \`immoscoop-dataplatform.dbt_prod_stacks.leads\`
where \`price\` is null
  and \`channel\` = 'app'
order by \`created_at\`, \`lead_id\``);
  });
});

describe('forks and bins, cut as a decision tree (DEC-ED-109)', () => {
  it('weighs the Gini impurity of a part by its rows', () => {
    expect(impurityOf({ empty: 0, filled: 10 })).toBe(0);
    expect(impurityOf({ empty: 50, filled: 50 })).toBe(50);
    expect(impurityOf({ empty: 0, filled: 0 })).toBe(0);
  });

  it('cuts where the share empty changes, and not where it stays the same', () => {
    const items = [
      { empty: 45, filled: 155 },
      { empty: 45, filled: 155 },
      { empty: 3, filled: 147 },
      { empty: 3, filled: 147 },
      { empty: 2, filled: 148 },
      { empty: 2, filled: 148 },
    ];
    // After the first cut, a cut between 3 and 2 empty rows of 150 lowers the impurity by far less than 0.5% of it.
    expect(cutsOf(items, { most: 10, least: 50 })).toEqual([2]);
    expect(cutsOf(items, { most: 1, least: 50 })).toEqual([]);
  });

  it('counts a cut that lowers the impurity by at least 0.5% of it: the bins of loan_amount in the drawing (DEC-ED-115)', () => {
    expect(LEAST_GAIN).toBe(0.005);
    const rows = [5210, 11480, 13920, 7630, 3626];
    const empty = [380, 352, 371, 198, 111];
    const items = rows.map((all, index) => ({ empty: empty[index] ?? 0, filled: all - (empty[index] ?? 0) }));
    const least = LEAST_SHARE * rows.reduce((sum, one) => sum + one, 0);
    // The cut after the first bin gains 0.67% of the impurity, the next one only 0.01%: one cut, where 1% gave none.
    expect(cutsOf(items, { most: 10, least })).toEqual([1]);
  });

  it('cuts several times, the best cut first, as long as it helps, at most as many parts as asked', () => {
    const items = [
      { empty: 90, filled: 10 },
      { empty: 0, filled: 100 },
      { empty: 50, filled: 50 },
      { empty: 0, filled: 100 },
    ];
    expect(cutsOf(items, { most: 10, least: 0 })).toEqual([1, 2, 3]);
    expect(cutsOf(items, { most: 2, least: 0 })).toEqual([1]);
  });

  it('keeps each part at least the rows asked, and only the parts it fits', () => {
    const items = [
      { empty: 10, filled: 0 },
      { empty: 0, filled: 200 },
      { empty: 0, filled: 200 },
    ];
    // The first item holds less than 5% of 410 rows: it cannot stand alone, so it goes with the second.
    expect(cutsOf(items, { most: 10, least: 0.05 * 410 })).toEqual([2]);
    expect(cutsOf(items, { most: 10, least: 0 })).toEqual([1]);
    expect(cutsOf(items, { most: 10, least: 0, fits: (from, to) => to - from > 1 })).toEqual([]);
  });

  it('makes no cut where every row is empty, or none is', () => {
    expect(cutsOf([{ empty: 0, filled: 10 }, { empty: 0, filled: 20 }], { most: 10, least: 0 })).toEqual([]);
    expect(cutsOf([], { most: 10, least: 0 })).toEqual([]);
  });

  /** The parts of a Key Field as read from the answer. */
  const parts = (...list: [NullsPart['part'], string | null, number, number, string?, string?][]): NullsPart[] =>
    list.map(([kind, value, rows, empty, firstDay, lastDay]) => ({ part: kind, value, values: 1, rows, empty, firstDay: firstDay ?? null, lastDay: lastDay ?? null }));

  it('cuts a date into forks of whole months, in the order of time, its empty value last (DEC-ED-99 (2))', () => {
    const box = boxOf(
      'created_at',
      'forks',
      parts(
        ['value', '2026-02', 200, 45, '2026-02-01', '2026-02-28'],
        ['value', '2026-01', 200, 45, '2026-01-01', '2026-01-31'],
        ['value', '2026-03', 150, 3, '2026-03-01', '2026-03-31'],
        ['value', '2026-05', 150, 2, '2026-05-01', '2026-05-31'],
        ['empty', null, 40, 2],
        ['value', '2026-06', 110, 1, '2026-06-01', '2026-06-30'],
      ),
      { empty: 98, filled: 752 },
    );
    expect(box && shapes(box.tiles)).toEqual([
      { kind: 'fork', from: '2026-01-01', before: '2026-03-01', empty: 90, filled: 310 },
      // April holds no row: it lies in the fork around it.
      { kind: 'fork', from: '2026-03-01', before: '2026-07-01', empty: 6, filled: 404 },
      { kind: 'empty', empty: 2, filled: 38 },
    ]);
    expect(box?.lean).toBe(0);
  });

  it('never leaves a first or last month its rows do not fill as a fork alone: it joins its neighbour', () => {
    const months = (last: string) =>
      parts(['value', '2026-10', 300, 0, '2026-10-01', '2026-10-31'], ['value', '2026-11', 300, 0, '2026-11-01', '2026-11-30'], ['value', '2026-12', 300, 300, '2026-12-01', last]);
    expect(boxOf('created_at', 'forks', months('2026-12-31'), { empty: 300, filled: 600 })?.tiles.map((tile) => tile.kind === 'fork' && tile.from)).toEqual(['2026-10-01', '2026-12-01']);
    // December runs to today, the 5th: not a whole month.
    expect(boxOf('created_at', 'forks', months('2026-12-05'), { empty: 300, filled: 600 })?.tiles.map((tile) => tile.kind === 'fork' && tile.from)).toEqual(['2026-10-01', '2026-11-01']);
  });

  it('cuts a number into bins with round bounds, open below and above (DEC-ED-99 (3))', () => {
    const box = boxOf(
      'loan_amount',
      'bins',
      parts(['value', '200000', 300, 3], ['value', '20000', 100, 40], ['value', '100000', 300, 3], ['value', '50000', 100, 40], ['value', '-2000', 50, 20], ['value', '0', 50, 20]),
      { empty: 126, filled: 774 },
    );
    expect(box && shapes(box.tiles)).toEqual([
      { kind: 'bin', from: null, before: 100000, empty: 120, filled: 180 },
      { kind: 'bin', from: 100000, before: null, empty: 6, filled: 594 },
    ]);
  });

  it('keeps 9 values and the rest of a text with many, 8 beside its empty value, the most empty rows first (DEC-ED-99 (4))', () => {
    const many = Array.from({ length: 10 }, (_, index): [NullsPart['part'], string, number, number] => ['value', `s${index}`, 100, 10 - index]);
    const rest: NullsPart = { part: 'rest', value: null, values: 22, rows: 500, empty: 5, firstDay: null, lastDay: null };
    const box = boxOf('lead_source', 'values', [...parts(...many), rest], { empty: 60, filled: 1440 });
    expect(box?.tiles.map((tile) => (tile.kind === 'rest' ? `rest of ${tile.values}: ${tile.empty}` : tile.kind === 'value' ? tile.value : tile.kind))).toEqual([
      's0',
      's1',
      's2',
      's3',
      // The rest is a tile as any value: by its empty rows, then by its filled ones.
      'rest of 23: 6',
      's4',
      's5',
      's6',
      's7',
      's8',
    ]);
    const withEmpty = boxOf('lead_source', 'values', [...parts(...many, ['empty', null, 50, 30]), rest], { empty: 90, filled: 1460 });
    expect(withEmpty?.tiles.map((tile) => (tile.kind === 'value' ? tile.value : tile.kind))).toEqual(['empty', 's0', 's1', 'rest', 's2', 's3', 's4', 's5', 's6', 's7']);
    expect(withEmpty?.tiles.find((tile) => tile.kind === 'rest')).toMatchObject({ values: 24, shown: ['s0', 's1', 's2', 's3', 's4', 's5', 's6', 's7'], empty: 8 });
    // Every value fits: no rest. True or false as such.
    expect(boxOf('is_first_home', 'values', parts(['value', 'true', 10, 9], ['value', 'false', 90, 1]), { empty: 10, filled: 90 }, { boolean: true })?.tiles.map((tile) => tile.kind === 'value' && tile.value)).toEqual([true, false]);
  });

  it('gives each tile its shares and its shade, full from +30 points, and its box how much its empty rows differ (DEC-ED-96, DEC-ED-97)', () => {
    const box = boxOf('channel', 'values', parts(['value', 'web', 600, 20], ['value', 'app', 300, 75], ['empty', null, 100, 5]), { empty: 100, filled: 900 });
    expect(box?.tiles.map((tile) => [tile.kind === 'value' ? tile.value : tile.kind, tile.emptyShare, Number(tile.filledShare.toFixed(4)), Number(tile.shade.toFixed(4))])).toEqual([
      ['app', 0.75, 0.25, 1],
      ['web', 0.2, 0.6444, 0],
      ['empty', 0.05, 0.1056, 0],
    ]);
    expect(box?.differ).toBeCloseTo(0.5);
    expect(box?.lean).toBe(0);
    // 11 points more: little more than a third of the colour.
    expect(boxOf('channel', 'values', parts(['value', 'web', 500, 60], ['value', 'app', 500, 40]), { empty: 100, filled: 900 })?.tiles[0]?.shade).toBeCloseTo((0.6 - 440 / 900) / 0.3);
  });
});

describe('the result of Nulls (DEC-ED-22, DEC-ED-95 to DEC-ED-104)', () => {
  const lead = (index: number) => part('value', `lead-${index}`, 1, 1);
  const totals = (field: number, rows: number, empty: number, values: unknown = null) => ({ field_index: String(field), key_index: '-1', row_count: String(rows), empty_count: String(empty), eda_values: values });

  it('makes a box per Key Field, the one whose empty rows differ most first, and proposes no Issue for a field without a role', () => {
    const rows = [
      totals(0, 1000, 100),
      answer(0, 0, [...Array.from({ length: 10 }, (_, index) => lead(index)), part('rest', null, 990, 90, { values: 990 })]),
      answer(0, 1, [month('2026-01', 200, 45), month('2026-02', 200, 45), month('2026-03', 150, 3), month('2026-04', 150, 3), month('2026-05', 150, 2), month('2026-06', 150, 2)]),
      answer(0, 2, [part('empty', null, 100, 5), part('value', 'app', 300, 75), part('value', 'web', 600, 20)]),
    ];
    const [outcome] = nullsResults(rows, leads);
    const data = outcome?.data as NullsResult;
    expect(outcome?.reading).toBe('judge');
    // The rows it read: those of a field for all its rows, -1 (DEC-UX-426); none when it read no row.
    expect(nullsPerKeyField.rowsRead(rows, leads)).toBe(1000);
    expect(nullsPerKeyField.rowsRead([], leads)).toBe(0);
    expect(isNullsV2(data)).toBe(true);
    expect(data).toMatchObject({ rows: 1000, empty: 100, role: null, by: ['lead_id', 'created_at', 'channel'], few: null, issue: false });
    expect(data.boxes?.map((box) => [box.field, box.cut, Number(box.differ.toFixed(4)), box.tiles.length, box.lean])).toEqual([
      ['created_at', 'forks', 0.5556, 2, 0],
      ['channel', 'values', 0.5, 3, 0],
      // Its rest holds most of the empty rows, yet less than its share of the filled ones: the box leans to a value of one row.
      ['lead_id', 'values', 0.09, 10, 1],
    ]);
    expect(data.boxes?.[2]?.tiles[0]).toMatchObject({ kind: 'rest', values: 991, empty: 91, filled: 900 });
  });

  it('shows the rows themselves under 30 empty rows, no treemap; without empty rows only that it is never empty (DEC-ED-102)', () => {
    const few = [
      ['lead-7', null, '2025-03-04 09:12', 'app'],
      ['lead-9', null, '2025-03-05 10:40', null],
    ];
    const rows = [totals(0, 1000, 2, JSON.stringify(few.map((row) => JSON.stringify(row)))), answer(0, 2, [part('value', 'app', 300, 1), part('empty', null, 700, 1)])];
    expect(nullsResults(rows, leads)[0]?.data).toEqual({
      rows: 1000,
      empty: 2,
      role: null,
      by: ['lead_id', 'created_at', 'channel'],
      boxes: [],
      few: { fields: ['lead_id', 'price', 'created_at', 'channel'], rows: few },
      issue: false,
    });
    expect(nullsResults([totals(0, 1000, 0, '[]')], leads)[0]).toEqual({
      subject: 'price',
      data: { rows: 1000, empty: 0, role: null, by: ['lead_id', 'created_at', 'channel'], boxes: [], few: null, issue: false },
      reading: 'expected',
    });
    // On no row at all.
    expect(nullsResults([], leads)[0]?.data).toMatchObject({ rows: 0, empty: 0, boxes: [], few: null });
  });

  it('proposes an Issue on a field that holds a role of its model type and is empty (DEC-ED-104), as before reading look at this', () => {
    const rows = [totals(0, 9840, 40)];
    const [outcome] = nullsResults(rows, { ...weekly, fields: ['week_start'], params: { leftOut: { week_start: ['lead_source', 'lead_count', 'lead_channel'] } } });
    expect(outcome).toMatchObject({ subject: 'week_start', reading: 'look', data: { role: 'period', issue: true, by: [], boxes: [] } });
  });

  it('refuses an answer that does not fit what it ran on', () => {
    expect(() => nullsResults([totals(3, 10, 1)], leads)).toThrow(AnswerMismatch);
    expect(() => nullsResults([answer(0, 7, [part('value', 'x', 1, 1)])], leads)).toThrow(AnswerMismatch);
    expect(() => nullsResults([{ ...answer(0, 2, []), eda_values: JSON.stringify([{ part: 'other' }]) }], leads)).toThrow(AnswerMismatch);
    expect(() => nullsResults([totals(0, 10, 1, JSON.stringify([JSON.stringify(['lead-1'])]))], leads)).toThrow(AnswerMismatch);
  });

  it('reads a field without empty values as expected, with some as for you to judge, and look at this where it holds a role', () => {
    const rows = [totals(0, 1000, 0, '[]'), totals(1, 1000, 12, '[]'), totals(2, 1000, 0, '[]'), totals(3, 1000, 7, '[]')];
    expect(nullsResults(rows, weekly).map((one) => [one.subject, one.reading, (one.data as NullsResult).issue])).toEqual([
      ['week_start', 'expected', false],
      ['lead_source', 'look', true],
      ['lead_count', 'expected', false],
      ['lead_channel', 'judge', false],
    ]);
  });
});
