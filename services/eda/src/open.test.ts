import { DISGUISED_DEFAULTS, type Finding, type Segment, WHOLE_TABLE } from '@datahub/contracts/eda';
import { describe, expect, it } from 'vitest';
import { cut, dayIn, inComment, openName, openQuestion, parseOpen, readableSql } from './open.js';
import { RUNNERS } from './probes/index.js';
import type { ProbeContext } from './probes/probe.js';
import { LEADS, WEEKLY } from './testing.js';

/** When the last run of each EDA-Probe ran: 2 Dec 2026 in Brussels. */
const RAN_AT = new Date('2026-12-02T09:30:00Z');
const weekly = (fields: string[], params: Record<string, unknown> = {}, rows: Partial<ProbeContext> = {}): ProbeContext => ({
  source: WEEKLY,
  fields,
  params,
  selection: WHOLE_TABLE,
  disguised: DISGUISED_DEFAULTS,
  today: '2026-12-02',
  ...rows,
});

/** The week of 1 Apr 2024, without rows, as the chart of Volume over time names it (DEC-ED-45). */
const GAP: Finding = { label: 'the week of 1 Apr 2024', selection: { where: [{ kind: 'range', field: 'week_start', from: '2024-04-01', before: '2024-04-08' }] } };

describe('what a User opens in Query from the EDA (DEC-ED-45)', () => {
  it('is a field or all the fields, a finding, and again, each optional', () => {
    expect(parseOpen(undefined)).toEqual({ field: null, finding: null, again: false });
    expect(parseOpen({})).toEqual({ field: null, finding: null, again: false });
    expect(parseOpen({ field: 'lead_source', again: true })).toEqual({ field: 'lead_source', finding: null, again: true });
    expect(parseOpen({ field: null, finding: { label: ' the week of 1 Apr 2024 ', selection: GAP.selection } })).toEqual({ field: null, finding: GAP, again: false });
    expect(parseOpen({ field: 3 })).toBe('field is the name of a field, or null for all its fields.');
    expect(parseOpen({ again: 'yes' })).toBe('again is true or false.');
    expect(parseOpen({ sql: 'select 1' })).toBe('Opening in Query has no field sql.');
    expect(parseOpen([])).toBe('Send a JSON object.');
  });

  it('takes selected periods of Volume over time counted per group, on one field (DEC-ED-123 (5))', () => {
    expect(parseOpen({ field: 'week_start', finding: { ...GAP, perGroup: true } })).toEqual({ field: 'week_start', finding: { ...GAP, perGroup: true }, again: false });
    expect(parseOpen({ field: 'week_start', finding: GAP })).toEqual({ field: 'week_start', finding: GAP, again: false });
    expect(parseOpen({ field: 'week_start', finding: { ...GAP, perGroup: false } })).toBe('perGroup is true, or left out.');
    expect(parseOpen({ field: null, finding: { ...GAP, perGroup: true } })).toBe('A finding counted per group is about one field.');
    expect(parseOpen({ field: 'lead_source', finding: { label: 'Without a row', relation: { kind: 'none' }, perGroup: true } })).toBe('A finding of a relation is not counted per group.');
  });

  it('takes a finding with a label of 1 to 200 characters and a selection of at least one condition', () => {
    expect(parseOpen({ finding: { label: '', selection: GAP.selection } })).toBe('The label of a finding has 1 to 200 characters.');
    expect(parseOpen({ finding: { label: 'x'.repeat(201), selection: GAP.selection } })).toBe('The label of a finding has 1 to 200 characters.');
    expect(parseOpen({ finding: { label: 'the whole table', selection: { where: [] } } })).toBe('A finding takes a selection of at least one condition.');
    expect(parseOpen({ finding: { label: 'a gap' } })).toBe('A finding takes a selection of at least one condition.');
    expect(parseOpen({ finding: { label: 'a gap', selection: { where: [{ kind: 'sql', field: 'week_start' }] } } })).toBe('Condition 1 is empty, saysNothing, equals, range, oneOf, notOneOf or hasValue, as its kind.');
    expect(parseOpen({ finding: { ...GAP, rows: 3 } })).toBe('A finding has no rows.');
  });
});

describe('a finding of Relationships hold opened in Query (TR-ED-16)', () => {
  it('names a part of the relationship of one field, and no rows', () => {
    const none = { label: 'Without a lead source', relation: { kind: 'none' } };
    expect(parseOpen({ field: 'lead_source', finding: none })).toEqual({
      field: 'lead_source',
      finding: { label: 'Without a lead source', selection: { where: [] }, relation: { kind: 'none' } },
      again: false,
    });
    // The whole table as its selection says the same.
    expect(parseOpen({ field: 'lead_source', finding: { ...none, selection: { where: [] } } })).toMatchObject({ finding: { relation: { kind: 'none' } } });
    expect(parseOpen({ finding: none })).toBe('A finding of a relation is about one field.');
    expect(parseOpen({ field: 'lead_source', finding: { ...none, selection: GAP.selection } })).toBe('A finding of a relation takes no selection of rows.');
    expect(parseOpen({ field: 'lead_source', finding: { label: 'Some', relation: { kind: 'some' } } })).toBe('The kind of a relation is value, tail, none, twice, never, unpaired, group or band.');
  });

  it('says what it lists and what it was matched against', () => {
    const list = {
      source: { ...LEADS, resource: { ...LEADS.resource, displayName: 'Lead sources' }, fullName: 'immoscoop-dataplatform.dbt_prod_stacks.lead_sources' },
      field: 'lead_id',
    };
    const relations = { lead_source: { field: 'lead_source', identity: 'leadSource.code', kind: 'manyToOne' as const, relationType: 'references', list, entities: [], other: null } };
    const finding: Finding = { label: 'Without a lead source', selection: { where: [] }, relation: { kind: 'none' } };
    const sql = readableSql({
      probe: 'relationshipsHold',
      runner: RUNNERS.relationshipsHold!,
      context: { ...weekly(['lead_source']), relations, relation: finding.relation },
      field: 'lead_source',
      finding,
      ranAt: RAN_AT,
    });
    expect(sql.split('\n').slice(0, 3)).toEqual([
      '-- From the EDA: Relationships hold · lead_source, Without a lead source, as it ran on 2 Dec 2026',
      '-- The finding: Without a lead source. It lists what the finding is about, with its rows here and in the list.',
      '-- Its settings then: lead_source matched against Lead sources on lead_id.',
    ]);
    expect(sql).toContain('from `immoscoop-dataplatform.dbt_prod_stacks.lead_sources`');
    expect(sql).toMatch(/where w > 0 and o = 0\norder by w desc, v$/);
  });
});

describe('the SQL of an EDA-Probe as it opens in Query, readable and commented (DEC-ED-44, TR-ED-13)', () => {
  it('Nulls per Key Field for one field: where it came from, its columns, and the SQL it ran without the line for the Query Log', () => {
    const context = weekly(['lead_source']);
    const sql = readableSql({ probe: 'nullsPerKeyField', runner: RUNNERS.nullsPerKeyField!, context, field: 'lead_source', finding: null, ranAt: RAN_AT });
    const lines = sql.split('\n');
    expect(lines.slice(0, 4)).toEqual([
      '-- From the EDA: Nulls per Key Field · lead_source, as it ran on 2 Dec 2026',
      '-- Its columns:',
      '--   field_index: the field, 0 for lead_source',
      '--   key_index: the Key Field its empty rows are grouped by, 0 for week_start, 1 for lead_count, 2 for lead_channel; -1 for all its rows',
    ]);
    expect(lines[6]).toBe('with eda_groups as (');
    expect(sql.endsWith(`\n${RUNNERS.nullsPerKeyField!.sql(context).replace(/^-- EDA-Probe [^\n]*\n/, '')}`)).toBe(true);
    // No settings to say: every Key Field groups its empty rows (DEC-ED-101).
    expect(sql).not.toContain('Its settings then');
    expect(sql).not.toContain('-- EDA-Probe');
  });

  it('Nulls per Key Field narrowed to a finding: the rows of the finding, with its Grain and the Key Fields it groups by (DEC-ED-98)', () => {
    const finding: Finding = { label: 'lead_channel is partner', selection: { where: [{ kind: 'empty', field: 'lead_source' }, { kind: 'equals', field: 'lead_channel', value: 'partner' }] } };
    const context = weekly(['lead_source'], { leftOut: { lead_source: ['lead_count'] } }, { selection: finding.selection });
    const sql = readableSql({ probe: 'nullsPerKeyField', runner: RUNNERS.nullsPerKeyField!, context, field: 'lead_source', finding, ranAt: RAN_AT });
    expect(sql).toBe(`-- From the EDA: Nulls per Key Field · lead_source, lead_channel is partner, as it ran on 2 Dec 2026
-- The finding: lead_channel is partner. It lists the rows where lead_source is empty, and lead_channel is 'partner'.
-- Its settings then: its empty rows grouped by week_start and lead_channel.
-- Its columns:
--   One row per row of the finding: its Grain, lead_source and the Key Fields its empty rows are grouped by
select
  \`week_start\`,
  \`lead_source\`,
  \`lead_channel\`
from \`immoscoop-dataplatform.dbt_prod_stacks.Weekly_Lead_Volume\`
where (\`week_start\` is null or \`week_start\` >= date '0001-01-01')
  and \`lead_source\` is null
  and \`lead_channel\` = 'partner'
order by \`week_start\``);
  });

  it('Volume over time for all its fields: no settings, and what each column holds', () => {
    const sql = readableSql({ probe: 'volumeOverTime', runner: RUNNERS.volumeOverTime!, context: weekly(['week_start', 'loaded_at']), field: null, finding: null, ranAt: RAN_AT });
    expect(sql.split('\n').slice(0, 5)).toEqual([
      '-- From the EDA: Volume over time, with empty periods · all its fields, as it ran on 2 Dec 2026',
      '-- Its columns:',
      '--   date_index: the date, 0 for week_start, 1 for loaded_at; -1 for all the rows it reads',
      '--   day: a day with rows, a moment on its day in Brussels; a day without rows has no row',
      '--   row_count: the rows on that day; for -1, all the rows it reads, with a value of the date or without',
    ]);
    expect(sql.split('\n')[5]).toBe('with eda_days as (');
    // Never the sum of a field: only the rows of the days, into all the rows it reads (DEC-UX-426).
    expect(sql.match(/sum\([^)]*\)/g)).toEqual(['sum(row_count)']);
    expect(sql).not.toContain('-- EDA-Probe volumeOverTime');
  });

  it('Volume over time narrowed to a finding: the finding and its rows in words, and the SQL on those rows only (DEC-ED-45, DEC-ED-86)', () => {
    const context = weekly(['week_start'], {}, { selection: GAP.selection });
    const sql = readableSql({ probe: 'volumeOverTime', runner: RUNNERS.volumeOverTime!, context, field: 'week_start', finding: GAP, ranAt: RAN_AT });
    expect(sql.split('\n').slice(0, 3)).toEqual([
      '-- From the EDA: Volume over time, with empty periods · week_start, the week of 1 Apr 2024, as it ran on 2 Dec 2026',
      '-- The finding: the week of 1 Apr 2024. It reads only the rows where week_start is from 2024-04-01 to before 2024-04-08.',
      '-- Its columns:',
    ]);
    expect(sql).toContain("  where (`week_start` is null or `week_start` >= date '0001-01-01')\n    and (`week_start` >= date '2024-04-01' and `week_start` < date '2024-04-08')\n  group by 1, 2");
    expect(sql).toContain('where eda_days.day is not null');
  });

  it('Volume over time on a date counted per week: its rows per week from the first with rows to the last, a week without rows included (DEC-ED-120)', () => {
    const per = { step: 'week', weekday: 1, groups: [] } as const;
    const sql = readableSql({ probe: 'volumeOverTime', runner: RUNNERS.volumeOverTime!, context: weekly(['week_start']), field: 'week_start', finding: null, ranAt: RAN_AT, per });
    expect(sql).toBe(`-- From the EDA: Volume over time, with empty periods · week_start, as it ran on 2 Dec 2026
-- It counts the rows per week: its result counts week_start per week, as its rows come once a week.
-- Its columns:
--   week_start: the week, from its Monday; a week without rows included
--   row_count: the rows in that week; 0 for a week without rows
with counted as (
  select
    date_trunc(\`week_start\`, week(monday)) as \`week_start\`,
    count(*) as row_count
  from \`immoscoop-dataplatform.dbt_prod_stacks.Weekly_Lead_Volume\`
  where (\`week_start\` is null or \`week_start\` >= date '0001-01-01')
  group by 1
),
weeks as (
  select \`week_start\`
  from unnest(generate_date_array((select min(\`week_start\`) from counted), (select max(\`week_start\`) from counted), interval 1 week)) as \`week_start\`
)
select
  \`week_start\`,
  coalesce(counted.row_count, 0) as row_count
from weeks
left join counted using (\`week_start\`)
order by \`week_start\``);
    // Narrowed to what the chart shows, its weeks run from the first it reads to the last.
    const view = { label: '13 Jan – 6 Apr 2025', selection: { where: [{ kind: 'range', field: 'week_start', from: '2025-01-13', before: '2025-04-07' }] } } satisfies Finding;
    const shown = readableSql({ probe: 'volumeOverTime', runner: RUNNERS.volumeOverTime!, context: weekly(['week_start'], {}, { selection: view.selection }), field: 'week_start', finding: view, ranAt: RAN_AT, per });
    expect(shown).toContain("from unnest(generate_date_array(date '2025-01-13', date '2025-03-31', interval 1 week)) as `week_start`");
    // A date counted per day opens as it ran: per day.
    expect(readableSql({ probe: 'volumeOverTime', runner: RUNNERS.volumeOverTime!, context: weekly(['week_start']), field: 'week_start', finding: null, ranAt: RAN_AT })).toContain('with eda_days as (');
  });

  it('Volume over time on selected weeks: per week and per lead source, a week without rows kept without one (DEC-ED-123 (5))', () => {
    const weeks: Finding = { label: 'the weeks of 21 and 28 Jul 2025', selection: { where: [{ kind: 'range', field: 'week_start', from: '2025-07-21', before: '2025-07-29' }] }, perGroup: true };
    const context = weekly(['week_start'], {}, { selection: weeks.selection });
    const sql = readableSql({ probe: 'volumeOverTime', runner: RUNNERS.volumeOverTime!, context, field: 'week_start', finding: weeks, ranAt: RAN_AT, per: { step: 'week', weekday: 1, groups: ['lead_source'] } });
    expect(sql).toBe(`-- From the EDA: Volume over time, with empty periods · week_start, the weeks of 21 and 28 Jul 2025, as it ran on 2 Dec 2026
-- It counts the rows per week and per lead_source: its result counts week_start per week, as its rows come once a week.
-- The finding: the weeks of 21 and 28 Jul 2025. It reads only the rows where week_start is from 2025-07-21 to before 2025-07-29.
-- Its columns:
--   week_start: the week, from its Monday; a week without rows included
--   lead_source: a value of it with rows in that week, a row per value; none for a week without rows
--   row_count: the rows in that week with that value; 0 for a week without rows
with counted as (
  select
    date_trunc(\`week_start\`, week(monday)) as \`week_start\`,
    \`lead_source\`,
    count(*) as row_count
  from \`immoscoop-dataplatform.dbt_prod_stacks.Weekly_Lead_Volume\`
  where (\`week_start\` is null or \`week_start\` >= date '0001-01-01')
    and (\`week_start\` >= date '2025-07-21' and \`week_start\` < date '2025-07-29')
  group by 1, 2
),
weeks as (
  select \`week_start\`
  from unnest(generate_date_array(date '2025-07-21', date '2025-07-28', interval 1 week)) as \`week_start\`
)
select
  \`week_start\`,
  \`lead_source\`,
  coalesce(counted.row_count, 0) as row_count
from weeks
left join counted using (\`week_start\`)
order by \`week_start\`, \`lead_source\``);
  });

  it('Volume over time on a moment counted per month, or per week from another weekday: the period under a name of its own', () => {
    const march: Finding = { label: 'Mar 2026', selection: { where: [{ kind: 'equals', field: 'loaded_at', value: '2026-03-01' }] } };
    const context = weekly(['loaded_at'], {}, { selection: march.selection });
    const sql = readableSql({ probe: 'volumeOverTime', runner: RUNNERS.volumeOverTime!, context, field: 'loaded_at', finding: march, ranAt: RAN_AT, per: { step: 'month', weekday: 1, groups: [] } });
    expect(sql.split('\n').slice(3, 6)).toEqual([
      '-- Its columns:',
      '--   loaded_on: the month, from its 1st, that of loaded_at on its day in Brussels; a month without rows included',
      '--   row_count: the rows in that month; 0 for a month without rows',
    ]);
    expect(sql).toContain("date_trunc(date(`loaded_at`, 'Europe/Brussels'), month) as `loaded_on`,");
    expect(sql).toContain("from unnest(generate_date_array(date '2026-03-01', date '2026-03-01', interval 1 month)) as `loaded_on`");
    expect(sql).toContain('months as (');
    const thursdays = readableSql({ probe: 'volumeOverTime', runner: RUNNERS.volumeOverTime!, context: weekly(['loaded_at']), field: 'loaded_at', finding: null, ranAt: RAN_AT, per: { step: 'week', weekday: 4, groups: [] } });
    expect(thursdays).toContain("date_trunc(date(`loaded_at`, 'Europe/Brussels'), week(thursday)) as `loaded_on`,");
    expect(thursdays).toContain('--   loaded_on: the week, from its Thursday, that of loaded_at on its day in Brussels; a week without rows included');
  });

  it('Disguised nulls: the lists of values that say nothing as they were, and per field each value apart', () => {
    const lists = { text: ['leeg', "n'a"], date: [], number: [-1, -2], ninesOnly: false };
    const sql = readableSql({ probe: 'disguisedNulls', runner: RUNNERS.disguisedNulls!, context: weekly(['lead_channel', 'lead_count'], { lists }), field: null, finding: null, ranAt: RAN_AT });
    expect(sql.split('\n').slice(0, 10)).toEqual([
      '-- From the EDA: Disguised nulls · all its fields, as it ran on 2 Dec 2026',
      "-- Its settings then: the values that say nothing: a field says nothing without a value; a text, trimmed and in lower case, that is empty or one of 'leeg', 'n\\'a'; the numbers -1 and -2.",
      '-- Its columns:',
      '--   row_count: the rows it reads',
      '--   says_0: the rows where lead_channel says nothing',
      '--   null_0: the rows where lead_channel has no value',
      "--   found_0_0 to found_0_2: the rows where lead_channel is '', 'leeg', 'n\\'a', each apart, in that order",
      '--   says_1: the rows where lead_count says nothing',
      '--   null_1: the rows where lead_count has no value',
      '--   found_1_0 and found_1_1: the rows where lead_count is -1, -2, each apart, in that order',
    ]);
    expect(sql).toContain("countif(lower(trim(`lead_channel`)) = 'n\\'a') as found_0_2");
    // A date of a Resource with the proposal of Data Hub, its days among the lists.
    const leads = readableSql({ probe: 'disguisedNulls', runner: RUNNERS.disguisedNulls!, context: { ...weekly(['created_at']), source: LEADS }, field: 'created_at', finding: null, ranAt: RAN_AT });
    expect(leads.split('\n')[1]).toBe('-- Its settings then: the values that say nothing: a field says nothing without a value; a date on 1900-01-01, 1970-01-01, 0001-01-01 and 9999-12-31.');
  });

  it('gives every EDA-Probe Data Hub runs a legend of its columns', () => {
    const fieldsOf = { grainHolds: ['week_start', 'lead_source'], dateRange: ['week_start'], distributionOfNumbers: ['lead_count'], distributionOfCategories: ['lead_source'] } as const;
    for (const [probe, fields] of Object.entries(fieldsOf) as [keyof typeof fieldsOf, readonly string[]][]) {
      const sql = readableSql({ probe, runner: RUNNERS[probe]!, context: weekly([...fields]), field: null, finding: null, ranAt: RAN_AT });
      expect(sql, probe).toContain('-- Its columns:\n--   ');
    }
    expect(readableSql({ probe: 'distributionOfCategories', runner: RUNNERS.distributionOfCategories!, context: weekly(['lead_source'], { weighedBy: null }), field: 'lead_source', finding: null, ranAt: RAN_AT })).toContain(
      '-- Its settings then: each value weighed by its rows.',
    );
    expect(readableSql({ probe: 'distributionOfNumbers', runner: RUNNERS.distributionOfNumbers!, context: weekly(['lead_count'], { width: 5 }), field: 'lead_count', finding: null, ranAt: RAN_AT })).toContain(
      '-- Its settings then: bins 5 wide; the tail from P95, in one open bin.',
    );
  });

  it('Distribution of numbers with segments: a segment narrowed to its filter, and the line of the run as one query with a column per row (DEC-ED-73)', () => {
    const segment: Segment = { field: 'lead_count', filter: { kind: 'oneOf', field: 'lead_channel', values: ['partner'] } };
    const narrowed = weekly(['lead_count'], { width: 10, tailFrom: 120 }, { selection: { where: [segment.filter] } });
    const one = readableSql({ probe: 'distributionOfNumbers', runner: RUNNERS.distributionOfNumbers!, context: narrowed, field: 'lead_count · lead_channel is partner', finding: null, ranAt: RAN_AT, segment });
    expect(one.split('\n').slice(0, 3)).toEqual([
      '-- From the EDA: Distribution of numbers · lead_count · lead_channel is partner, as it ran on 2 Dec 2026',
      "-- A segment of lead_count: it reads only the rows where lead_channel is 'partner', on the bins of lead_count on all rows.",
      '-- Its settings then: bins 10 wide; the tail from 120.',
    ]);
    expect(one).toContain("`lead_channel` in ('partner')");
    const all = readableSql({ probe: 'distributionOfNumbers', runner: RUNNERS.distributionOfNumbers!, context: weekly(['lead_count'], { segments: [segment] }), field: null, finding: null, ranAt: RAN_AT });
    expect(all).toContain('--   segment_1: the rows of lead_count where lead_channel is partner, on the bins of lead_count');
    expect(all).toContain('as segment_1');
    expect(all).not.toContain('-- EDA-Probe ');
  });

  it('keeps each comment on one line, whatever a label or a name holds, so that nothing of it becomes SQL', () => {
    const finding: Finding = { label: 'a gap\nselect 1;\r\n-- and\u2028more', selection: { where: [{ kind: 'equals', field: 'lead_source', value: "web'\nor true" }] } };
    const sql = readableSql({
      probe: 'nullsPerKeyField',
      runner: RUNNERS.nullsPerKeyField!,
      context: { ...weekly(['lead_source'], {}, { selection: finding.selection }), source: { ...WEEKLY, resource: { ...WEEKLY.resource, displayName: 'Weekly\nlead volume' } } },
      field: 'lead_source',
      finding,
      ranAt: RAN_AT,
    });
    const lines = sql.split('\n');
    const first = lines.indexOf('select');
    expect(lines.slice(0, first).every((line) => line.startsWith('-- '))).toBe(true);
    expect(lines[1]).toBe("-- The finding: a gap select 1; -- and more. It lists the rows where lead_source is 'web\\' or true'.");
    expect(inComment('a\r\nb\u0085c\u2029d')).toBe('a b c d');
  });

  it('says the day it ran in Brussels', () => {
    expect(dayIn(new Date('2026-12-01T23:30:00Z'))).toBe('2 Dec 2026');
    expect(dayIn(new Date('2024-09-05T10:00:00Z'))).toBe('5 Sep 2024');
  });
});

describe('the name and the question of a query opened from the EDA (DEC-ED-43)', () => {
  it('names the EDA-Probe, the field and the finding, cut to 120 characters', () => {
    expect(openName('disguisedNulls', 'lead_source', null)).toBe('Disguised nulls · lead_source');
    expect(openName('nullsPerKeyField', null, null)).toBe('Nulls per Key Field');
    expect(openName('volumeOverTime', 'week_start', GAP)).toBe('Volume over time, with empty periods · week_start · the week of 1 Apr 2024');
    const long = openName('volumeOverTime', 'week_start', { ...GAP, label: 'x'.repeat(200) });
    expect(long).toHaveLength(120);
    expect(long.endsWith('…')).toBe(true);
    expect(cut('ab😀', 3)).toBe('ab…');
  });

  it('asks in one sentence what the EDA-Probe asks of its fields, with the finding, at most 500 characters', () => {
    expect(openQuestion('nullsPerKeyField', ['lead_source'], null)).toBe('How many rows leave lead_source empty?');
    expect(openQuestion('nullsPerKeyField', ['week_start', 'lead_source', 'lead_channel'], null)).toBe('How many rows leave each of week_start, lead_source and lead_channel empty?');
    expect(openQuestion('grainHolds', ['week_start', 'lead_source'], null)).toBe('Does the grain hold: is each combination of week_start and lead_source on one row only, and never empty?');
    expect(openQuestion('volumeOverTime', ['week_start'], GAP)).toBe('How many rows come in per period of week_start, and which periods have none? The finding: the week of 1 Apr 2024.');
    const many = Array.from({ length: 60 }, (_, index) => `field_number_${index}`);
    expect(openQuestion('nullsPerKeyField', many, null)).toBe('How many rows leave each of its 60 fields empty?');
    expect(openQuestion('nullsPerKeyField', ['lead_source'], { ...GAP, label: 'x'.repeat(200) }).length).toBeLessThanOrEqual(500);
  });
});
