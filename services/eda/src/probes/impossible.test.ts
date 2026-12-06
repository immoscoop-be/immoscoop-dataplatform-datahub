import type { ImpossibleRule } from '@datahub/contracts/eda';
import { describe, expect, it } from 'vitest';
import type { EdaSource } from '../catalogue.js';
import { LEADS, WEEKLY } from '../testing.js';
import {
  breaksSql,
  impossibleLegend,
  impossibleParams,
  impossibleParamsWithout,
  impossibleResults,
  impossibleSettings,
  impossibleSql,
  impossibleValues,
  impossibleWaitsFor,
  ruleInWords,
  valuesResult,
  valuesSql,
} from './impossible.js';
import type { ProbeContext } from './probe.js';
import { fieldOf } from './sql.js';

const FIELDS = ['week_start', 'lead_count', 'lead_channel'];
const RULES: Record<string, ImpossibleRule[]> = {
  week_start: [
    { by: 'dataHub', kind: 'notInFuture' },
    { by: 'dataHub', kind: 'monday' },
  ],
  lead_count: [
    { by: 'dataHub', kind: 'notNegative' },
    { by: 'owner', kind: 'notAbove', number: 500, condition: { kind: 'unless', field: 'lead_source', value: 'partner' } },
  ],
  lead_channel: [{ by: 'owner', kind: 'onlyValues', values: ['web', 'mobile'] }],
};
const weekly: ProbeContext = { source: WEEKLY, fields: FIELDS, params: { rules: RULES }, today: '2026-11-21' };
const WHERE = "  from `immoscoop-dataplatform.dbt_prod_stacks.Weekly_Lead_Volume`\n  where (`week_start` is null or `week_start` >= date '0001-01-01')\n),";

/** Weekly lead volume with a Key Field that is yes or no, and a field that is neither a date, a number nor a text. */
const withFlag: EdaSource = {
  ...WEEKLY,
  resource: {
    ...WEEKLY.resource,
    fields: [
      ...WEEKLY.resource.fields,
      { name: 'is_test', dataType: 'BOOL', keyField: true, role: null, grain: false, mapped: false },
      { name: 'tags', dataType: 'ARRAY<STRING>', keyField: false, role: null, grain: false, mapped: false },
    ],
  },
};

describe('the rules of Impossible values as parameters (FR-ED-25, DEC-ED-28)', () => {
  it('fills in Data Hub’s rules on add: not in the future and a Monday for a period, not negative for what adds up, none for a text', () => {
    expect(impossibleParams({}, WEEKLY, FIELDS)).toEqual({
      rules: {
        week_start: [
          { by: 'dataHub', kind: 'notInFuture' },
          { by: 'dataHub', kind: 'monday' },
        ],
        lead_count: [{ by: 'dataHub', kind: 'notNegative' }],
        lead_channel: [],
      },
    });
    expect(impossibleParams({}, WEEKLY, ['loaded_at', 'unique_applicants'])).toEqual({
      rules: { loaded_at: [{ by: 'dataHub', kind: 'notInFuture' }], unique_applicants: [{ by: 'dataHub', kind: 'notNegative' }] },
    });
  });

  it('keeps the rules the EDA holds for a field the request leaves out, and those of the request for the others', () => {
    const kept = { rules: RULES };
    const given = { rules: { lead_count: [{ by: 'owner', kind: 'wholeNumber' }] } };
    expect(impossibleParams(given, WEEKLY, FIELDS, kept)).toEqual({ rules: { ...RULES, lead_count: [{ by: 'owner', kind: 'wholeNumber' }] } });
    // A field it is newly set on gets Data Hub’s rules; one it is no longer set on is left out.
    expect(impossibleParams({}, WEEKLY, ['week_start', 'unique_applicants'], kept)).toEqual({
      rules: { week_start: RULES.week_start, unique_applicants: [{ by: 'dataHub', kind: 'notNegative' }] },
    });
    expect(impossibleValues.mergesKept).toBe(true);
  });

  it('takes every rule with its value and condition, a list of values without doubles', () => {
    const given = {
      rules: {
        week_start: [{ by: 'owner', kind: 'notBefore', day: '2021-01-04', condition: { kind: 'onlyWhen', field: 'lead_source', value: 'website' } }],
        lead_count: [
          { by: 'owner', kind: 'notBelow', number: -1 },
          { by: 'owner', kind: 'notZero', condition: { kind: 'unless', field: 'unique_applicants', value: 0 } },
        ],
        lead_channel: [{ by: 'owner', kind: 'onlyValues', values: ['web', 'web', 'app'], condition: { kind: 'unless', field: 'loaded_at', value: '2026-11-02' } }],
      },
    };
    expect(impossibleParams(given, WEEKLY, FIELDS)).toEqual({ rules: { ...given.rules, lead_channel: [{ ...given.rules.lead_channel[0], values: ['web', 'app'] }] } });
  });

  it('refuses a rule that does not fit the kind of its field (400)', () => {
    expect(impossibleParams({ rules: { week_start: [{ by: 'owner', kind: 'notNegative' }] } }, WEEKLY, FIELDS)).toBe(
      'week_start: week_start is a date: its rules are notInFuture, monday, notBefore.',
    );
    expect(impossibleParams({ rules: { lead_channel: [{ by: 'owner', kind: 'notZero' }] } }, WEEKLY, FIELDS)).toBe('lead_channel: lead_channel is a text: its rules are onlyValues, anyValue.');
    // No rule of one's own in SQL (DEC-ED-48).
    expect(impossibleParams({ rules: { lead_count: [{ by: 'owner', kind: 'sql' }] } }, WEEKLY, FIELDS)).toMatch(/^lead_count: The kind of a rule is one of notInFuture/);
    expect(impossibleParams({ rules: { lead_count: [{ by: 'owner', kind: 'notZero', sql: 'lead_count > 0' }] } }, WEEKLY, FIELDS)).toBe('lead_count: A rule has no sql.');
  });

  it('refuses a condition on a field the Resource does not have, on the field itself, or with a value of another kind (400)', () => {
    const on = (condition: unknown) => impossibleParams({ rules: { lead_count: [{ by: 'owner', kind: 'notZero', condition }] } }, WEEKLY, FIELDS);
    expect(on({ kind: 'unless', field: 'lead_kind', value: 'x' })).toBe('lead_count: lead_kind is no field of this Resource.');
    expect(on({ kind: 'unless', field: 'lead_count', value: 0 })).toBe('lead_count: A rule of lead_count has its condition on another field.');
    expect(on({ kind: 'unless', field: 'lead_source', value: 3 })).toBe('lead_count: The value of a condition on lead_source is a text.');
    expect(on({ kind: 'unless', field: 'loaded_at', value: '21/11/2026' })).toBe('lead_count: The value of a condition on loaded_at is a day, YYYY-MM-DD.');
    expect(on({ kind: 'except', field: 'lead_source', value: 'x' })).toBe('lead_count: The kind of a condition is unless or onlyWhen.');
    expect(on({ kind: 'unless', field: 'lead_source', value: 'x', sql: '1' })).toBe('lead_count: A condition has no sql.');
    expect(impossibleParams({ rules: { lead_count: [{ by: 'owner', kind: 'notZero', condition: { kind: 'onlyWhen', field: 'tags', value: 'a' } }] } }, withFlag, FIELDS)).toBe(
      'lead_count: tags is neither a text, a number, a date nor true or false: a condition cannot be on it.',
    );
    expect(impossibleParams({ rules: { lead_count: [{ by: 'owner', kind: 'notZero', condition: { kind: 'onlyWhen', field: 'is_test', value: false } }] } }, withFlag, FIELDS)).toMatchObject({
      rules: { lead_count: [{ condition: { field: 'is_test', value: false } }] },
    });
  });

  it('refuses what a rule lacks or does not hold, and a rule given as Data Hub’s that Data Hub does not fill in', () => {
    const rule = (one: unknown, field = 'lead_count') => impossibleParams({ rules: { [field]: [one] } }, WEEKLY, FIELDS);
    expect(rule({ by: 'owner', kind: 'notAbove' })).toBe('lead_count: The rule notAbove has a number.');
    expect(rule({ by: 'owner', kind: 'notAbove', number: 5, day: '2026-01-01' })).toBe('lead_count: The rule notAbove has no day.');
    expect(rule({ by: 'owner', kind: 'notBefore', day: '2026-02-30' }, 'week_start')).toBe('week_start: The rule notBefore has a day, YYYY-MM-DD.');
    expect(rule({ by: 'owner', kind: 'onlyValues', values: [] }, 'lead_channel')).toBe('lead_channel: The rule onlyValues has values, a list of 1 to 1000 texts.');
    expect(rule({ by: 'owner', kind: 'onlyValues', values: [1] }, 'lead_channel')).toBe('lead_channel: The rule onlyValues has values, a list of 1 to 1000 texts.');
    expect(rule({ by: 'someone', kind: 'notZero' })).toBe('lead_count: The by of a rule is dataHub or owner.');
    expect(rule({ by: 'dataHub', kind: 'notZero' })).toBe("lead_count: Data Hub does not give lead_count the rule notZero: it is the Owner's (DEC-ED-28).");
    expect(rule({ by: 'owner', kind: 'notZero', sql: 'x' })).toBe('lead_count: A rule has no sql.');
    expect(rule('notZero')).toBe('lead_count: A rule is { kind, by, … }.');
    expect(impossibleParams({ rules: { lead_count: new Array(21).fill({ by: 'owner', kind: 'notZero' }) } }, WEEKLY, FIELDS)).toBe('The rules of lead_count are a list of at most 20 rules.');
  });

  it('refuses rules of a field it is not set on, a field mapped to an Entity, and a parameter of its own', () => {
    expect(impossibleParams({ rules: { loaded_at: [] } }, WEEKLY, FIELDS)).toBe('loaded_at is not a field Impossible values is set on: set it on the field first.');
    expect(impossibleParams({}, WEEKLY, ['lead_source'])).toBe('lead_source is mapped to an Entity: Relationships hold checks its values (DEC-ED-31).');
    expect(impossibleParams({ sql: 'select 1' }, WEEKLY, FIELDS)).toBe('Impossible values has no parameter sql.');
    expect(impossibleParams({ rules: [] }, WEEKLY, FIELDS)).toBe('rules is { <field>: [rule, …] }.');
  });

  it('sets on a field that is neither a date, a number nor a text without a rule, so that the run waits for Any value can be true (DEC-ED-57, DEC-ED-30)', () => {
    expect(impossibleParams({}, withFlag, ['is_test', 'tags'])).toEqual({ rules: { is_test: [], tags: [] } });
    expect(impossibleWaitsFor({ fields: ['is_test', 'tags'], params: { rules: { is_test: [], tags: [] } } })).toEqual(['is_test', 'tags']);
    expect(impossibleParams({ rules: { is_test: [{ by: 'owner', kind: 'notZero' }] } }, withFlag, ['is_test'])).toBe('is_test: is_test is neither a date, a number nor a text: its rules are anyValue.');
  });

  it('takes Any value can be true of the Owner with its why, on one line, for a text or a field that is neither a date nor a number (DEC-ED-57)', () => {
    const why = '  an identifier\nfrom   the tracker ';
    const params = impossibleParams({ rules: { is_test: [{ by: 'owner', kind: 'anyValue', why }], lead_channel: [{ by: 'owner', kind: 'anyValue', why: 'free text of the form' }] } }, withFlag, ['is_test', 'lead_channel']);
    expect(params).toEqual({
      rules: { is_test: [{ by: 'owner', kind: 'anyValue', why: 'an identifier from the tracker' }], lead_channel: [{ by: 'owner', kind: 'anyValue', why: 'free text of the form' }] },
    });
    expect(impossibleWaitsFor({ fields: ['is_test', 'lead_channel'], params: params as Record<string, unknown> })).toEqual([]);
    expect(ruleInWords({ by: 'owner', kind: 'anyValue', why: 'an identifier from the tracker' })).toBe('any value can be true: "an identifier from the tracker"');
  });

  it('refuses Any value can be true without a why, too long a why, given as Data Hub’s, with a condition, beside another rule, or on a date or a number (DEC-ED-57)', () => {
    const asked = (rule: Record<string, unknown>, field = 'lead_channel') => impossibleParams({ rules: { [field]: [rule] } }, WEEKLY, FIELDS);
    expect(asked({ by: 'owner', kind: 'anyValue' })).toBe('lead_channel: The rule anyValue has a why, a text of 1 to 200 characters.');
    expect(asked({ by: 'owner', kind: 'anyValue', why: '   ' })).toBe('lead_channel: The rule anyValue has a why, a text of 1 to 200 characters.');
    expect(asked({ by: 'owner', kind: 'anyValue', why: 'x'.repeat(201) })).toBe('lead_channel: The rule anyValue has a why, a text of 1 to 200 characters.');
    expect(asked({ by: 'dataHub', kind: 'anyValue', why: 'a code' })).toBe("lead_channel: Data Hub does not give lead_channel the rule anyValue: it is the Owner's (DEC-ED-28).");
    expect(asked({ by: 'owner', kind: 'anyValue', why: 'a code', condition: { kind: 'unless', field: 'lead_source', value: 'partner' } })).toBe('lead_channel: The rule anyValue has no condition: no row breaks it.');
    expect(asked({ by: 'owner', kind: 'anyValue', why: 'a code', values: ['web'] })).toBe('lead_channel: The rule anyValue has no values.');
    expect(asked({ by: 'owner', kind: 'notZero', why: 'a code' }, 'lead_count')).toBe('lead_count: The rule notZero has no why.');
    expect(asked({ by: 'owner', kind: 'anyValue', why: 'a code' }, 'lead_count')).toBe('lead_count: lead_count is a number: its rules are notNegative, notBelow, notAbove, notZero, wholeNumber.');
    expect(asked({ by: 'owner', kind: 'anyValue', why: 'a code' }, 'week_start')).toBe('week_start: week_start is a date: its rules are notInFuture, monday, notBefore.');
    expect(impossibleParams({ rules: { lead_channel: [{ by: 'owner', kind: 'anyValue', why: 'a code' }, { by: 'owner', kind: 'onlyValues', values: ['web'] }] } }, WEEKLY, FIELDS)).toBe(
      'lead_channel: the rule anyValue is the only rule of its field: no other rule limits it beside it.',
    );
  });

  it('waits for a rule on every field it is set on without one (DEC-ED-30)', () => {
    expect(impossibleWaitsFor({ fields: FIELDS, params: { rules: RULES } })).toEqual([]);
    expect(impossibleWaitsFor({ fields: FIELDS, params: { rules: { ...RULES, lead_channel: [] } } })).toEqual(['lead_channel']);
    expect(impossibleWaitsFor({ fields: ['lead_channel', 'lead_origin'], params: {} })).toEqual(['lead_channel', 'lead_origin']);
  });

  it('takes out the rules of a field taken out of it, and nothing else (DEC-ED-40)', () => {
    expect(impossibleParamsWithout({ rules: RULES }, 'lead_count')).toEqual({ rules: { week_start: RULES.week_start, lead_channel: RULES.lead_channel } });
    expect(impossibleParamsWithout({}, 'lead_count')).toEqual({ rules: {} });
  });
});

describe('the SQL of Impossible values (TR-ED-15, TR-ED-03)', () => {
  it('counts in one scan per field the rows with a value, per rule those that break it, and those that break any', () => {
    const sql = impossibleSql(weekly);
    // The rows it runs on carry only the fields it reads, and per field whether a row breaks one of its rules.
    expect(sql.startsWith('-- EDA-Probe impossibleValues on Weekly lead volume: aggregates only (TR-ED-03)\nwith eda_base as (\n  select\n    `week_start`,\n    `lead_source`,\n    `lead_count`,\n    `lead_channel`,\n')).toBe(true);
    expect(sql).toContain(
      "((`week_start` is not null and (`week_start` > date '2026-11-21')) or (`week_start` is not null and (extract(dayofweek from `week_start`) != 2))) as eda_breaks_0,",
    );
    expect(sql).toContain(WHERE);
    expect(sql).toContain('eda_counts as (\n  select\n    count(*) as row_count,');
    expect(sql).toContain('countif(`week_start` is not null) as filled_0');
    expect(sql).toContain("countif((`week_start` is not null and (`week_start` > date '2026-11-21'))) as rule_0_0");
    expect(sql).toContain('countif((`week_start` is not null and (extract(dayofweek from `week_start`) != 2))) as rule_0_1');
    expect(sql).toContain('countif(eda_breaks_0) as broken_0');
    expect(sql).toContain('countif((`lead_count` is not null and (`lead_count` < 0))) as rule_1_0');
    expect(sql).toContain("countif((`lead_count` is not null and (`lead_count` > 500) and not coalesce(`lead_source` = 'partner', false))) as rule_1_1");
    expect(sql).toContain("countif((`lead_channel` is not null and (`lead_channel` not in ('web', 'mobile')))) as rule_2_0");
    // Aggregates only: counts, a range, values with their rows, periods and bins, never rows of the table.
    expect(sql.endsWith('\nfrom eda_counts')).toBe(true);
    expect(sql).not.toMatch(/from `immoscoop[^\n]*\n(?!  where)/);
  });

  it('names the values that break a rule most, and by its kind the range of a field or the values it holds', () => {
    const sql = impossibleSql(weekly);
    expect(sql).toContain(
      'to_json_string(approx_top_count(if(eda_breaks_2, cast(`lead_channel` as string), null), 6)) as breaking_2',
    );
    expect(sql).toContain('cast(min(`week_start`) as string) as first_0');
    expect(sql).toContain('cast(max(`week_start`) as string) as last_0');
    expect(sql).toContain('min(`lead_count`) as lowest_1');
    expect(sql).toContain('approx_quantiles(`lead_count`, 2)[safe_offset(1)] as median_1');
    expect(sql).toContain('max(`lead_count`) as highest_1');
    expect(sql).toContain('count(distinct `lead_channel`) as values_2');
    expect(sql).toContain('to_json_string(approx_top_count(`lead_channel`, 21)) as top_2');
  });

  it('counts a date per period as Volume over time does, a number per bin as Distribution of numbers does, beside the counts', () => {
    const sql = impossibleSql(weekly);
    expect(sql).toContain(
      "select to_json_string(array_agg(struct(format_date('%F', eda_period) as start, eda_rows as count) order by eda_period desc limit 2000))\n    from (select date_trunc(`week_start`, week(monday)) as eda_period, count(*) as eda_rows from eda_base where date_trunc(`week_start`, week(monday)) is not null group by 1)\n  ) as periods_0",
    );
    expect(sql).toContain('eda_numbers as (\n  select eda_value.field_index, eda_value.v\n  from eda_base\n  cross join unnest([\n    struct(1 as field_index, cast(`lead_count` as float64) as v)\n  ]) as eda_value\n),\nchosen as (');
    expect(sql).toContain('struct(1 as field_index, 1 as parent_index, cast(null as float64) as width, cast(null as float64) as tail_from)');
    expect(sql).toContain('(select width from bounded where field_index = 1) as width_1');
    expect(sql).toContain('(select bins from per_field where field_index = 1) as bins_1');
    // A text has neither periods nor bins; without a number there is nothing to bin.
    expect(sql).not.toMatch(/periods_2|width_2|periods_1/);
    expect(impossibleSql({ ...weekly, fields: ['lead_channel'] })).not.toContain('eda_numbers');
  });

  it('says where the rows that break a rule lie: by the other Key Fields that say where, and the date of its time role (TR-ED-15)', () => {
    const sql = impossibleSql(weekly);
    // lead_channel: lead_source, a Key Field; lead_count adds up and tells how much, not where; week_start is its period.
    expect(sql).toContain(
      'select to_json_string(array_agg(struct(eda_value as value, k_0, eda_day as day, eda_rows as count) order by eda_rows desc, eda_value limit 5))\n    from (select cast(`lead_channel` as string) as eda_value, cast(`lead_source` as string) as k_0, cast(`week_start` as string) as eda_day, count(*) as eda_rows from eda_base where eda_breaks_2 group by 1, 2, 3)\n  ) as where_2',
    );
    expect(sql).toContain('cast(min(if(eda_breaks_2, `week_start`, null)) as string) as where_first_2');
    expect(sql).toContain('cast(max(if(eda_breaks_2, `week_start`, null)) as string) as where_last_2');
    expect(sql).toContain(
      'if(countif(eda_breaks_2 and `lead_source` is null) = 0 and min(if(eda_breaks_2, cast(`lead_source` as string), null)) = max(if(eda_breaks_2, cast(`lead_source` as string), null)), min(if(eda_breaks_2, cast(`lead_source` as string), null)), null) as shared_2_0',
    );
    // week_start is the date of its time role itself: its values say when, by the other Key Fields.
    expect(sql).toContain('struct(eda_value as value, k_0, k_1, cast(null as string) as day, eda_rows as count)');
    expect(sql).not.toContain('where_first_0');
    // An event says when by the day in Brussels it happened.
    const leads = impossibleSql({ source: LEADS, fields: ['price'], params: { rules: { price: [{ by: 'owner', kind: 'notZero' }] } }, today: '2026-11-21' });
    expect(leads).toContain(
      "from (select cast(`price` as string) as eda_value, cast(`lead_id` as string) as k_0, cast(`channel` as string) as k_1, cast(date(`created_at`, 'Europe/Brussels') as string) as eda_day, count(*) as eda_rows from eda_base where eda_breaks_0 group by 1, 2, 3, 4)",
    );
  });

  it('takes a moment by its day in Brussels, and a condition only where the other field is the value: never where it is empty', () => {
    const created = fieldOf(LEADS, 'created_at');
    expect(breaksSql({ by: 'dataHub', kind: 'notInFuture' }, created, LEADS, '2026-11-21')).toBe(
      "(`created_at` is not null and (date(`created_at`, 'Europe/Brussels') > date '2026-11-21'))",
    );
    expect(breaksSql({ by: 'owner', kind: 'monday', condition: { kind: 'onlyWhen', field: 'channel', value: 'web' } }, created, LEADS, '2026-11-21')).toBe(
      "(`created_at` is not null and (extract(dayofweek from date(`created_at`, 'Europe/Brussels')) != 2) and coalesce(`channel` = 'web', false))",
    );
    const price = fieldOf(LEADS, 'price');
    expect(breaksSql({ by: 'owner', kind: 'wholeNumber' }, price, LEADS, '2026-11-21')).toBe('(`price` is not null and (`price` != trunc(`price`)))');
    expect(breaksSql({ by: 'owner', kind: 'notBelow', number: 0.5 }, price, LEADS, '2026-11-21')).toBe('(`price` is not null and (`price` < 0.5))');
    expect(breaksSql({ by: 'owner', kind: 'notZero' }, price, LEADS, '2026-11-21')).toBe('(`price` is not null and (`price` = 0))');
    expect(breaksSql({ by: 'owner', kind: 'notBefore', day: '2021-01-04' }, created, LEADS, '2026-11-21')).toBe(
      "(`created_at` is not null and (date(`created_at`, 'Europe/Brussels') < date '2021-01-04'))",
    );
  });

  it('writes every value of a rule as a literal that cannot end itself', () => {
    const sql = impossibleSql({ ...weekly, fields: ['lead_channel'], params: { rules: { lead_channel: [{ by: 'owner', kind: 'onlyValues', values: ["o'neil", 'a\\b'] }] } } });
    expect(sql).toContain("not in ('o\\'neil', 'a\\\\b')");
  });
});

describe('the results of Impossible values (FR-ED-25)', () => {
  const rows = [
    {
      row_count: '312',
      filled_0: '312',
      broken_0: '2',
      rule_0_0: '0',
      rule_0_1: '2',
      breaking_0: '[{"value":null,"count":310},{"value":"2026-11-03","count":2}]',
      first_0: '2021-01-04',
      last_0: '2026-11-16',
      shared_0_0: 'partner',
      shared_0_1: null,
      periods_0: '[{"start":"2026-11-16","count":6},{"start":"2026-11-02","count":2},{"start":"2021-01-04","count":5}]',
      where_0: '[{"value":"2026-11-03","k_0":"partner","k_1":"app","day":null,"count":1},{"value":"2026-11-03","k_0":"partner","k_1":"web","day":null,"count":1}]',
      filled_1: '312',
      broken_1: '0',
      rule_1_0: '0',
      rule_1_1: '0',
      breaking_1: '[{"value":null,"count":312}]',
      lowest_1: '0',
      median_1: '20',
      highest_1: '400',
      width_1: '50.0',
      start_1: '0.0',
      tail_from_1: '150.0',
      bins_1: '[{"bin":0,"bin_rows":200},{"bin":2,"bin_rows":100},{"bin":-1,"bin_rows":12}]',
      where_1: 'null',
      filled_2: '290',
      broken_2: '0',
      rule_2_0: '0',
      breaking_2: '[{"value":null,"count":312}]',
      values_2: '2',
      top_2: '[{"value":"web","count":200},{"value":"mobile","count":90},{"value":null,"count":22}]',
    },
  ];

  it('reads a field where no row breaks a rule as expected, one where some do as look at this, with the values that break one', () => {
    expect(impossibleResults(rows, weekly)).toEqual([
      {
        subject: 'week_start',
        reading: 'look',
        data: {
          kind: 'date',
          rows: 312,
          filled: 312,
          broken: 2,
          rules: [
            { rule: RULES.week_start?.[0], broken: 0 },
            { rule: RULES.week_start?.[1], broken: 2 },
          ],
          breaking: [{ value: '2026-11-03', rows: 2 }],
          dates: {
            first: '2021-01-04',
            last: '2026-11-16',
            unit: 'week',
            periods: [
              { start: '2021-01-04', rows: 5 },
              { start: '2026-11-02', rows: 2 },
              { start: '2026-11-16', rows: 6 },
            ],
            after: 0,
          },
          numbers: null,
          texts: null,
          where: {
            fields: ['lead_source', 'lead_channel'],
            date: null,
            combinations: [
              { value: '2026-11-03', keys: ['partner', 'app'], day: null, rows: 1 },
              { value: '2026-11-03', keys: ['partner', 'web'], day: null, rows: 1 },
            ],
            first: null,
            last: null,
            shared: [{ field: 'lead_source', value: 'partner' }],
          },
          role: 'period',
        },
      },
      {
        subject: 'lead_count',
        reading: 'expected',
        data: {
          kind: 'number',
          rows: 312,
          filled: 312,
          broken: 0,
          rules: [
            { rule: RULES.lead_count?.[0], broken: 0 },
            { rule: RULES.lead_count?.[1], broken: 0 },
          ],
          breaking: [],
          dates: null,
          numbers: { lowest: 0, median: 20, highest: 400, start: 0, width: 50, tailFrom: 150, bins: [200, 0, 100], tail: 12 },
          texts: null,
          where: null,
          role: 'addsUp',
        },
      },
      {
        subject: 'lead_channel',
        reading: 'expected',
        data: {
          kind: 'text',
          rows: 312,
          filled: 290,
          broken: 0,
          rules: [{ rule: RULES.lead_channel?.[0], broken: 0 }],
          breaking: [],
          dates: null,
          numbers: null,
          texts: { values: 2, top: [{ value: 'web', rows: 200 }, { value: 'mobile', rows: 90 }] },
          where: null,
          role: null,
        },
      },
    ]);
  });

  it('keeps at most 5 values that break a rule and 20 values of a text, and refuses an answer of another shape', () => {
    const many = (count: number) => JSON.stringify(Array.from({ length: count }, (_, at) => ({ value: `v${at}`, count: count - at })));
    const [, , channel] = impossibleResults([{ ...rows[0], broken_2: '30', breaking_2: many(6), top_2: many(21) }], weekly);
    expect(channel?.data).toMatchObject({ broken: 30 });
    expect((channel?.data as { breaking: unknown[] }).breaking).toHaveLength(5);
    expect((channel?.data as { texts: { top: unknown[] } }).texts.top).toHaveLength(20);
    // A week that starts after the day it ran has not begun yet.
    const [week] = impossibleResults([{ ...rows[0], periods_0: '[{"start":"2026-11-30","count":3},{"start":"2026-11-16","count":6}]' }], weekly);
    expect(week?.data).toMatchObject({ dates: { periods: [{ start: '2026-11-16', rows: 6 }, { start: '2026-11-30', rows: 3 }], after: 1 } });
    expect(() => impossibleResults([{ ...rows[0], periods_0: '[{"start":"soon","count":3}]' }], weekly)).toThrow('a period of Impossible values has no day');
    expect(() => impossibleResults([], weekly)).toThrow('the answer has no row');
    expect(() => impossibleResults([{ ...rows[0], top_2: '{"value":"web"}' }], weekly)).toThrow('the values of Impossible values are no list');
  });

  it('reads a field that holds Any value can be true only for its rows with a value: no rule limits it, and it is as expected (DEC-ED-57)', () => {
    const free: ProbeContext = {
      source: withFlag,
      fields: ['lead_count', 'is_test', 'lead_channel'],
      params: { rules: { lead_count: RULES.lead_count, is_test: [{ by: 'owner', kind: 'anyValue', why: 'set by the tracker' }], lead_channel: [{ by: 'owner', kind: 'anyValue', why: 'free text of the form' }] } },
      today: '2026-11-21',
    };
    const sql = impossibleSql(free);
    expect(sql).toContain('countif(`is_test` is not null) as filled_1');
    expect(sql).toContain('countif(`lead_channel` is not null) as filled_2');
    expect(sql).not.toMatch(/broken_1|broken_2|top_2|values_2|breaking_2/);
    expect(sql).toContain('as broken_0');
    const answer = [{ row_count: '312', filled_0: '312', broken_0: '0', rule_0_0: '0', rule_0_1: '0', breaking_0: '[]', lowest_0: '0', median_0: '20', highest_0: '400', filled_1: '300', filled_2: '290' }];
    const [count, flag, channel] = impossibleResults(answer, free);
    // The rows it read: its one row counts them, for every field (DEC-UX-426).
    expect(impossibleValues.rowsRead(answer, free)).toBe(312);
    expect(count?.reading).toBe('expected');
    expect(flag).toEqual({
      subject: 'is_test',
      data: { kind: 'other', rows: 312, filled: 300, broken: 0, rules: [{ rule: { by: 'owner', kind: 'anyValue', why: 'set by the tracker' }, broken: 0 }], breaking: [], dates: null, numbers: null, texts: null, where: null, role: null },
      reading: 'expected',
    });
    expect(channel?.data).toMatchObject({ kind: 'text', filled: 290, broken: 0, texts: null });
    expect(impossibleSettings(free)).toContain('is_test: any value can be true: "set by the tracker"');
    expect(impossibleLegend(free)).toContain('filled_1: the rows where is_test has a value; no rule limits it: any value can be true: "set by the tracker"');
  });

  it('says its rules per field in words, and what each column of its answer holds, for Open in Query (DEC-ED-44)', () => {
    expect(impossibleSettings(weekly)).toBe(
      'week_start: not in the future; a Monday · lead_count: not negative; not above 500, unless lead_source is "partner" · lead_channel: only "web" and "mobile"',
    );
    expect(ruleInWords({ by: 'owner', kind: 'notZero', condition: { kind: 'onlyWhen', field: 'is_test', value: false } })).toBe('not zero, only when is_test is false');
    expect(impossibleLegend(weekly)).toEqual([
      'row_count: the rows it reads',
      'per field, 0 for week_start, 1 for lead_count, 2 for lead_channel:',
      'filled_0: the rows where week_start has a value; broken_0: those that break any of its rules',
      'rule_0_0: the rows that break the rule of week_start: not in the future',
      'rule_0_1: the rows that break the rule of week_start: a Monday',
      'breaking_0: the values of week_start that break a rule on the most rows, as JSON',
      'first_0, last_0: the first and the last day of week_start',
      'periods_0: the rows of week_start per week, the latest 2000 with rows, as JSON',
      'where_0: the 5 combinations on the most rows that break a rule of week_start, of its value and lead_source and lead_channel, as JSON',
      'shared_0_0: the value of lead_source on all of them, when they hold one',
      'shared_0_1: the value of lead_channel on all of them, when they hold one',
      'filled_1: the rows where lead_count has a value; broken_1: those that break any of its rules',
      'rule_1_0: the rows that break the rule of lead_count: not negative',
      'rule_1_1: the rows that break the rule of lead_count: not above 500, unless lead_source is "partner"',
      'breaking_1: the values of lead_count that break a rule on the most rows, as JSON',
      'lowest_1, median_1, highest_1: the lowest, the median and the highest of lead_count',
      'width_1, start_1, tail_from_1: the width of a bin of lead_count, where the first bin starts and where the tail starts; bins_1: the rows per bin, as JSON; bin -1 is the tail',
      'where_1: the 5 combinations on the most rows that break a rule of lead_count, of its value and lead_source, lead_channel and week_start, as JSON',
      'where_first_1, where_last_1: the first and the last day of week_start on them',
      'shared_1_0: the value of lead_source on all of them, when they hold one',
      'shared_1_1: the value of lead_channel on all of them, when they hold one',
      'filled_2: the rows where lead_channel has a value; broken_2: those that break any of its rules',
      'rule_2_0: the rows that break the rule of lead_channel: only "web" and "mobile"',
      'breaking_2: the values of lead_channel that break a rule on the most rows, as JSON',
      'values_2: how many values lead_channel holds; top_2: those on the most rows, as JSON',
      'where_2: the 5 combinations on the most rows that break a rule of lead_channel, of its value and lead_source and week_start, as JSON',
      'where_first_2, where_last_2: the first and the last day of week_start on them',
      'shared_2_0: the value of lead_source on all of them, when they hold one',
    ]);
  });
});

describe('the values of a text for the rule only these values (TR-ED-15)', () => {
  it('reads the 50 values on the most rows, how many there are and the rows with a value, over every partition, aggregates only', () => {
    expect(valuesSql(WEEKLY, 'lead_channel')).toBe(`-- EDA-Probe impossibleValues on Weekly lead volume: aggregates only (TR-ED-03)
with counted as (
  select \`lead_channel\` as v, count(*) as n
  from \`immoscoop-dataplatform.dbt_prod_stacks.Weekly_Lead_Volume\`
  where \`lead_channel\` is not null
    and (\`week_start\` is null or \`week_start\` >= date '0001-01-01')
  group by 1
)
select
  to_json_string(array_agg(struct(v as value, n as count) order by n desc, v limit 50)) as top,
  count(*) as value_count,
  coalesce(sum(n), 0) as filled
from counted`);
    // A table that requires no filter on its partitions reads them all without one.
    expect(valuesSql(LEADS, 'channel')).toContain('  where `channel` is not null\n  group by 1');
  });

  it('answers the values with their rows, and how many more there are', () => {
    expect(valuesResult([{ top: '[{"value":"web","count":200},{"value":"mobile","count":90}]', value_count: '57', filled: '310' }])).toEqual({
      values: [
        { value: 'web', rows: 200 },
        { value: 'mobile', rows: 90 },
      ],
      more: 55,
      filled: 310,
    });
    expect(valuesResult([{ top: null, value_count: '0', filled: '0' }])).toEqual({ values: [], more: 0, filled: 0 });
  });
});
