import { describe, expect, it } from 'vitest';
import { LEADS, WEEKLY } from '../testing.js';
import { distributionOfNumbers, distributionResults, distributionSql, distributionWhole, segmentParamsOf } from './distribution.js';
import type { ProbeContext } from './probe.js';
import { ResultRefused } from './sql.js';

const weekly: ProbeContext = { source: WEEKLY, fields: ['lead_count'], params: {}, today: '2026-11-21' };

describe('Distribution of numbers (FR-ED-10, DEC-ED-24, TR-ED-03)', () => {
  it('reads the quantiles by APPROX_QUANTILES, then the bins, with a round width that gives about twelve up to P95', () => {
    const sql = distributionSql(weekly);
    expect(sql).toContain('struct(0 as field_index, cast(`lead_count` as float64) as v)');
    expect(sql).toContain("  where (`week_start` is null or `week_start` >= date '0001-01-01')");
    expect(sql).toContain('approx_quantiles(v, 100) as q');
    // In the same pass, the rows it reads, with a value or without, which it answers per field (DEC-UX-426).
    expect(sql).toContain('select field_index, count(*) as row_count, count(v) as value_count,');
    expect(sql).toContain('  field_index, row_count, value_count, low, p25, median, p75, p95, high, mean, width, tail_from, start, per_field.bins\nfrom bounded');
    expect(sql).toContain('q[safe_offset(25)] as p25, q[safe_offset(50)] as median, q[safe_offset(75)] as p75, q[safe_offset(95)] as p95');
    expect(sql).toContain('from unnest([1.0, 2.0, 2.5, 5.0, 10.0]) as step');
    expect(sql).toContain('order by abs(ceil(span / candidate) - 12), candidate desc');
    expect(sql).toContain('if(low < 0, floor(low / width) * width, 0) as start');
    expect(sql).toContain('if(v >= f.tail_from, -1, cast(floor((v - f.start) / f.width + 1e-9) as int64)) as bin');
    // Each row finds the bounds of its field in one row of all fields, never by a join on field_index, which BigQuery
    // would hash under one key per field: minutes of compute on a table of a million rows.
    expect(sql).toContain('(select as struct x.* from unnest(bounds.b) as x where x.field_index = eda_row.field_index) as f');
    expect(sql).toContain('cross join bounds');
    expect(sql).not.toMatch(/join bounded using \(field_index\)/);
    expect(sql).toContain('struct(0 as field_index, 0 as parent_index, cast(null as float64) as width, cast(null as float64) as tail_from)');
    // The table once: the second pass reads the first, never the table again by another name.
    expect(sql.match(/from `immoscoop/g)).toHaveLength(1);
  });

  it('takes the width and the tail the User gave, for every field or per field', () => {
    const sql = distributionSql({ source: LEADS, fields: ['price'], params: { width: { price: 50000 }, tailFrom: 1000000 }, today: '2026-11-21' });
    expect(sql).toContain('struct(0 as field_index, 0 as parent_index, cast(50000 as float64) as width, cast(1000000 as float64) as tail_from)');
    // Leads requires no partition filter.
    expect(sql).not.toContain('`created_at`');
  });

  it('checks the parameters: a width above 0, a number or one per field it is set on', () => {
    const params = (given: Record<string, unknown>) => distributionOfNumbers.params(given, WEEKLY, ['lead_count']);
    expect(params({ width: 5, tailFrom: { lead_count: 100 } })).toEqual({ width: 5, tailFrom: { lead_count: 100 } });
    expect(params({ width: 0 })).toBe('The width of a bin is above 0.');
    expect(params({ width: 'wide' })).toMatch(/is a number/);
    expect(params({ tailFrom: { price: 5 } })).toMatch(/not set on/);
    expect(params({ bins: 12 })).toBe('Distribution of numbers has no parameter bins.');
  });

  it('takes a field out of its parameters, once it is taken out of the EDA-Probe: what is per field loses it, one number stays (DEC-ED-40)', () => {
    const without = (params: Record<string, unknown>, field: string) => distributionOfNumbers.paramsWithout?.(params, field);
    expect(without({ width: { lead_count: 5, unique_applicants: 2 }, tailFrom: 100 }, 'unique_applicants')).toEqual({ width: { lead_count: 5 }, tailFrom: 100 });
    // A parameter given for that field alone goes.
    expect(without({ width: 5, tailFrom: { unique_applicants: 40 } }, 'unique_applicants')).toEqual({ width: 5 });
    expect(without({}, 'lead_count')).toEqual({});
  });

  it('gives per field the numbers, the rows per bin and the tail, read as for you to judge', () => {
    const rows = [
      {
        field_index: '0',
        row_count: '312',
        value_count: '310',
        low: '0',
        p25: '12',
        median: '20',
        p75: '41',
        p95: '108.5',
        high: '400',
        mean: '35.25',
        width: '10',
        tail_from: '110',
        start: '0',
        bins: '[{"bin":"0","bin_rows":"30"},{"bin":"3","bin_rows":"20"},{"bin":"10","bin_rows":"4"},{"bin":"-1","bin_rows":"6"}]',
      },
    ];
    expect(distributionResults(rows, weekly)).toEqual([
      {
        subject: 'lead_count',
        reading: 'judge',
        data: { rows: 310, low: 0, p25: 12, median: 20, p75: 41, p95: 108.5, high: 400, mean: 35.25, width: 10, tailFrom: 110, start: 0, bins: [30, 0, 0, 20, 0, 0, 0, 0, 0, 0, 4], tail: 6 },
      },
    ]);
    // The rows it read, with a value or without, beside those with a value of the field (DEC-UX-426).
    expect(distributionOfNumbers.rowsRead(rows, weekly)).toBe(312);
    expect(distributionOfNumbers.rowsRead([], weekly)).toBe(0);
  });

  it('starts below 0 at a round number, and gives a field without values as empty', () => {
    const rows = [{ field_index: '1', value_count: '3', low: '-12', p25: '-5', median: '0', p75: '4', p95: '9', high: '9', mean: '-1', width: '5', tail_from: '10', start: '-15', bins: JSON.stringify([{ bin: 0, bin_rows: 1 }, { bin: 4, bin_rows: 2 }]) }];
    const [empty, below] = distributionResults(rows, { ...weekly, fields: ['lead_count', 'unique_applicants'] });
    expect(empty?.data).toMatchObject({ rows: 0, bins: [], tail: 0 });
    expect(below?.data).toMatchObject({ start: -15, bins: [1, 0, 0, 0, 2], tail: 0 });
  });

  it('refuses bins so narrow that there are more than a thousand', () => {
    const rows = [{ field_index: '0', value_count: '1', low: '0', p25: '0', median: '0', p75: '0', p95: '1000', high: '1000', mean: '1', width: '0.5', tail_from: '1000', start: '0', bins: '[]' }];
    expect(() => distributionResults(rows, weekly)).toThrow(ResultRefused);
  });
});

describe('segments of Distribution of numbers (FR-ED-27, DEC-ED-68 to DEC-ED-73, TR-ED-17)', () => {
  const partner = { field: 'lead_count', filter: { kind: 'oneOf', field: 'lead_channel', values: ['partner'] } } as const;
  const web = { field: 'lead_count', filter: { kind: 'notOneOf', field: 'lead_channel', values: ['partner', 'web'] } } as const;
  const segmented: ProbeContext = { ...weekly, params: { segments: [partner, web] } };
  const params = (given: Record<string, unknown>, fields = ['lead_count']) => distributionOfNumbers.params(given, WEEKLY, fields);

  it('takes segments of a field it is set on, with one condition on another field, by the kind of that field', () => {
    expect(params({ segments: [partner] })).toEqual({ segments: [partner] });
    expect(params({ segments: [{ field: 'lead_count', filter: { kind: 'range', field: 'week_start', from: '2026-01-05', before: '2026-02-02' } }] })).toMatchObject({ segments: [{ field: 'lead_count' }] });
    expect(params({ segments: [{ field: 'lead_count', filter: { kind: 'hasValue', field: 'lead_origin' } }] })).toMatchObject({ segments: [{ field: 'lead_count' }] });
    expect(params({ segments: [] })).toEqual({});
    expect(params({ segments: 'partner' })).toMatch(/segments is a list/);
    expect(params({ segments: [{ ...partner, field: 'unique_applicants' }] })).toBe('A segment is of a field it is set on; it is not set on unique_applicants.');
    expect(params({ segments: [{ field: 'lead_count', filter: { kind: 'oneOf', field: 'lead_count', values: ['3'] } }] })).toMatch(/is on another field/);
    expect(params({ segments: [{ field: 'lead_count', filter: { kind: 'equals', field: 'lead_channel', value: 'web' } }] })).toMatch(/oneOf, notOneOf, range, empty or hasValue/);
    expect(params({ segments: [{ field: 'lead_count', filter: { kind: 'oneOf', field: 'unique_applicants', values: [3] } }] })).toMatch(/Only a text is one of/);
    expect(params({ segments: [{ field: 'lead_count', filter: { kind: 'oneOf', field: 'nothing', values: ['a'] } }] })).toMatch(/nothing/);
    expect(params({ segments: [{ field: 'lead_count', filter: { kind: 'oneOf', field: 'lead_channel', values: Array.from({ length: 51 }, (_, i) => `v${i}`) } }] })).toMatch(/at most 50 values/);
    expect(params({ segments: [partner, partner] })).toBe('The segment lead_count · lead_channel is partner is set twice.');
    expect(params({ segments: Array.from({ length: 21 }, () => partner) })).toBe('Distribution of numbers takes at most 20 segments.');
    expect(params({ segments: [{ ...partner, extra: 1 }] })).toMatch(/segments is a list/);
  });

  it('reads the table once, a segment as a value where its filter holds, binned on the bounds of its field on all rows', () => {
    const sql = distributionSql(segmented);
    expect(sql).toContain("struct(1 as field_index, if(`lead_channel` in ('partner'), cast(`lead_count` as float64), null) as v)");
    // Not one of keeps the rows where the field is empty (DEC-ED-69).
    expect(sql).toContain("struct(2 as field_index, if((`lead_channel` is null or `lead_channel` not in ('partner', 'web')), cast(`lead_count` as float64), null) as v)");
    expect(sql).toContain('struct(1 as field_index, 0 as parent_index, cast(null as float64) as width, cast(null as float64) as tail_from)');
    expect(sql).toContain('join own_bounds as parent on parent.field_index = own.parent_index');
    expect(sql.match(/from `immoscoop/g)).toHaveLength(1);
    expect(sql).not.toMatch(/join bounded using \(field_index\)/);
  });

  it('gives each segment a result of its own, named by its field and filter, after the fields', () => {
    const row = (index: number) => ({ field_index: String(index), value_count: '10', low: '0', p25: '1', median: '2', p75: '3', p95: '9', high: '30', mean: '4', width: '5', tail_from: '10', start: '0', bins: '[{"bin":"0","bin_rows":"8"},{"bin":"-1","bin_rows":"2"}]' });
    const results = distributionResults([row(0), row(1), row(2)], segmented);
    expect(results.map((result) => result.subject)).toEqual(['lead_count', 'lead_count · lead_channel is partner', 'lead_count · lead_channel is none of partner, web']);
    expect(results[1]?.data).toMatchObject({ rows: 10, bins: [8, 0], tail: 2, segment: partner });
    expect(results[0]?.data).not.toHaveProperty('segment');
  });

  it('takes a segment out alone, or with its field (DEC-ED-71)', () => {
    const without = (field: string) => distributionOfNumbers.paramsWithout?.({ width: 5, segments: [partner, web] }, field);
    expect(without('lead_count · lead_channel is partner')).toEqual({ width: 5, segments: [web] });
    expect(without('lead_count')).toEqual({ width: 5 });
  });

  it('says its segments in its settings, and opens every row of the page as one query, a column per segment (DEC-ED-73)', () => {
    expect(distributionOfNumbers.settings?.(segmented)).toContain('segments, each on the bins of its field on all rows: lead_count where lead_channel is partner and lead_count where lead_channel is none of partner, web');
    const whole = distributionWhole(segmented);
    expect(whole?.sql).toContain('as all_rows');
    expect(whole?.sql).toContain('if(grid.field_index = 0, coalesce(sum(if(counted.field_index = 1, counted.bin_rows, null)), 0), null) as segment_1');
    expect(whole?.sql).toContain('if(grid.field_index = 0, coalesce(sum(if(counted.field_index = 2, counted.bin_rows, null)), 0), null) as segment_2');
    expect(whole?.legend).toContain('segment_1: the rows of lead_count where lead_channel is partner, on the bins of lead_count');
    expect(whole?.sql.match(/from `immoscoop/g)).toHaveLength(1);
    expect(distributionWhole(weekly)).toBeNull();
  });

  it('opens a segment on the bins of its field on all rows', () => {
    expect(segmentParamsOf({ width: 10, tailFrom: 120, start: 0 })).toEqual({ width: 10, tailFrom: 120 });
    expect(segmentParamsOf(undefined)).toEqual({});
  });
});
