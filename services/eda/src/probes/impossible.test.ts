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
const WHERE = "from `immoscoop-dataplatform.dbt_prod_stacks.Weekly_Lead_Volume`\nwhere (`week_start` is null or `week_start` >= date '0001-01-01')";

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
    expect(impossibleParams({ rules: { lead_channel: [{ by: 'owner', kind: 'notZero' }] } }, WEEKLY, FIELDS)).toBe('lead_channel: lead_channel is a text: its rules are onlyValues.');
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
    expect(rule({ by: 'owner', kind: 'notZero', why: 'x' })).toBe('lead_count: A rule has no why.');
    expect(rule('notZero')).toBe('lead_count: A rule is { kind, by, … }.');
    expect(impossibleParams({ rules: { lead_count: new Array(21).fill({ by: 'owner', kind: 'notZero' }) } }, WEEKLY, FIELDS)).toBe('The rules of lead_count are a list of at most 20 rules.');
  });

  it('refuses rules of a field it is not set on, a field mapped to an Entity, a field no rule fits, and a parameter of its own', () => {
    expect(impossibleParams({ rules: { loaded_at: [] } }, WEEKLY, FIELDS)).toBe('loaded_at is not a field Impossible values is set on: set it on the field first.');
    expect(impossibleParams({}, WEEKLY, ['lead_source'])).toBe('lead_source is mapped to an Entity: Relationships hold checks its values (DEC-ED-31).');
    expect(impossibleParams({}, withFlag, ['tags'])).toBe('tags is neither a date, a number nor a text: no rule of Impossible values fits it.');
    expect(impossibleParams({ sql: 'select 1' }, WEEKLY, FIELDS)).toBe('Impossible values has no parameter sql.');
    expect(impossibleParams({ rules: [] }, WEEKLY, FIELDS)).toBe('rules is { <field>: [rule, …] }.');
  });

  it('keeps a Key Field no rule fits, with no rule, so that the run waits for it (OP-ED-31, DEC-ED-30)', () => {
    expect(impossibleParams({}, withFlag, ['is_test'])).toEqual({ rules: { is_test: [] } });
    expect(impossibleParams({ rules: { is_test: [{ by: 'owner', kind: 'notZero' }] } }, withFlag, ['is_test'])).toBe(
      'is_test is neither a date, a number nor a text: no rule of Impossible values fits it.',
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
    expect(sql.startsWith('-- EDA-Probe impossibleValues on Weekly lead volume: aggregates only (TR-ED-03)\nselect\n  count(*) as row_count,')).toBe(true);
    expect(sql).toContain('countif(`week_start` is not null) as filled_0');
    expect(sql).toContain("countif((`week_start` is not null and (`week_start` > date '2026-11-21'))) as rule_0_0");
    expect(sql).toContain('countif((`week_start` is not null and (extract(dayofweek from `week_start`) != 2))) as rule_0_1');
    expect(sql).toContain(
      "countif((`week_start` is not null and (`week_start` > date '2026-11-21')) or (`week_start` is not null and (extract(dayofweek from `week_start`) != 2))) as broken_0",
    );
    expect(sql).toContain('countif((`lead_count` is not null and (`lead_count` < 0))) as rule_1_0');
    expect(sql).toContain("countif((`lead_count` is not null and (`lead_count` > 500) and not coalesce(`lead_source` = 'partner', false))) as rule_1_1");
    expect(sql).toContain("countif((`lead_channel` is not null and (`lead_channel` not in ('web', 'mobile')))) as rule_2_0");
    expect(sql.endsWith(WHERE)).toBe(true);
    // Aggregates only: counts, a range, and values with their rows, never rows of the table.
    expect(sql).not.toMatch(/select\s+\*/);
  });

  it('names the values that break a rule most, and by its kind the range of a field or the values it holds', () => {
    const sql = impossibleSql(weekly);
    expect(sql).toContain(
      "to_json_string(approx_top_count(if((`lead_channel` is not null and (`lead_channel` not in ('web', 'mobile'))), cast(`lead_channel` as string), null), 6)) as breaking_2",
    );
    expect(sql).toContain('cast(min(`week_start`) as string) as first_0');
    expect(sql).toContain('cast(max(`week_start`) as string) as last_0');
    expect(sql).toContain('min(`lead_count`) as lowest_1');
    expect(sql).toContain('approx_quantiles(`lead_count`, 2)[safe_offset(1)] as median_1');
    expect(sql).toContain('max(`lead_count`) as highest_1');
    expect(sql).toContain('count(distinct `lead_channel`) as values_2');
    expect(sql).toContain('to_json_string(approx_top_count(`lead_channel`, 21)) as top_2');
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
      filled_1: '312',
      broken_1: '0',
      rule_1_0: '0',
      rule_1_1: '0',
      breaking_1: '[{"value":null,"count":312}]',
      lowest_1: '0',
      median_1: '20',
      highest_1: '400',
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
          dates: { first: '2021-01-04', last: '2026-11-16' },
          numbers: null,
          texts: null,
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
          numbers: { lowest: 0, median: 20, highest: 400 },
          texts: null,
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
    expect(() => impossibleResults([], weekly)).toThrow('the answer has no row');
    expect(() => impossibleResults([{ ...rows[0], top_2: '{"value":"web"}' }], weekly)).toThrow('the values of Impossible values are no list');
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
      'filled_1: the rows where lead_count has a value; broken_1: those that break any of its rules',
      'rule_1_0: the rows that break the rule of lead_count: not negative',
      'rule_1_1: the rows that break the rule of lead_count: not above 500, unless lead_source is "partner"',
      'breaking_1: the values of lead_count that break a rule on the most rows, as JSON',
      'lowest_1, median_1, highest_1: the lowest, the median and the highest of lead_count',
      'filled_2: the rows where lead_channel has a value; broken_2: those that break any of its rules',
      'rule_2_0: the rows that break the rule of lead_channel: only "web" and "mobile"',
      'breaking_2: the values of lead_channel that break a rule on the most rows, as JSON',
      'values_2: how many values lead_channel holds; top_2: those on the most rows, as JSON',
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
