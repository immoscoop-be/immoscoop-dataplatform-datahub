import { DISGUISED_NINES, type DisguisedResult, type DistributionResult, type ImpossibleResult, type ImpossibleRule, type NullsV2, type RelationshipsResult, type ResultView, type VolumeResult } from '@datahub/contracts/eda';
import { describe, expect, it } from 'vitest';
import { compactData, conclusionOf, foundName, listItem, nextWhy, notesText, resultTable, ruleWords, volumeSentence } from './eda-words.js';

const result = (subject: string, data: DisguisedResult, reading: ResultView['reading']): ResultView => ({ subject, data, reading, seen: null });

describe('Disguised nulls in words (DEC-ED-35)', () => {
  const results = [
    result('week_start', { rows: 1000, saysNothing: 0, nulls: 0, found: [], role: 'period' }, 'expected'),
    result('lead_source', { rows: 1000, saysNothing: 40, nulls: 10, found: [{ value: 'n/a', rows: 25 }, { value: '', rows: 5 }], role: 'groupedBy' }, 'look'),
    result('lead_count', { rows: 1000, saysNothing: 30, nulls: 0, found: [{ value: DISGUISED_NINES, rows: 30 }], role: null }, 'judge'),
  ];

  it('names the values found: the empty text, nines only, else in quotes', () => {
    expect(foundName('')).toBe('the empty text');
    expect(foundName(DISGUISED_NINES)).toBe('nines only (999…9)');
    expect(foundName('n/a')).toBe('"n/a"');
  });

  it('says per field how many rows say nothing, and by what', () => {
    expect(conclusionOf('disguisedNulls', results, [])).toBe(
      '`lead_source` says nothing on 40 rows, though its role, grouped by, needs a value on every row: 10 without a value, "n/a" on 25, the empty text on 5. ' +
        '`lead_count` says nothing on 3% of rows: nines only (999…9) on 30. `week_start` never says nothing.',
    );
    expect(conclusionOf('disguisedNulls', [results[0] as ResultView], [])).toBe('No field it is set on says nothing: 1 field, 1,000 rows.');
  });

  it('gives a row per field, and asks no reading where nothing says nothing', () => {
    const table = resultTable('disguisedNulls', results, [], true);
    expect(table.columns).toEqual(['Field', 'Says nothing', 'Values found']);
    expect(table.rows.map((row) => [row.subject, row.cells, row.asks])).toEqual([
      ['week_start', ['0', '–'], false],
      ['lead_source', ['40 · 4%', '"n/a" 25 · the empty text 5'], true],
      ['lead_count', ['30 · 3%', 'nines only (999…9) 30'], true],
    ]);
  });
});

describe('Volume over time in words (FR-ED-09)', () => {
  it('names the periods without rows per date, and the dates without any', () => {
    const of = (subject: string, empty: string[]) => ({ subject, reading: empty.length ? 'look' : 'expected', seen: null, data: { unit: 'day', periods: [], empty, current: null, units: [] } }) as unknown as ResultView;
    expect(conclusionOf('volumeOverTime', [of('createDatetime', []), of('updateDatetime', ['2024-04-08', '2024-04-09']), of('deleteDatetime', ['2024-04-08'])], [])).toBe(
      '3 periods without any row: 2 by `updateDatetime` and 1 by `deleteDatetime`; `createDatetime` has none.',
    );
    expect(conclusionOf('volumeOverTime', [of('createDatetime', []), of('deleteDatetime', [])], [])).toBe('No period without rows, by `createDatetime` and `deleteDatetime`.');
  });

  /** week_start of Weekly lead volume, counted per week as the prototype draws it (DEC-ED-120): 315 weeks, 4 strange cases. */
  const usual = { p25: 32, median: 32, p75: 32 };
  const weekly: VolumeResult = {
    unit: 'week',
    periods: Array.from({ length: 315 }, (_, index) => ({ start: new Date(Date.UTC(2020, 9, 26 + index * 7)).toISOString().slice(0, 10), rows: 32 })),
    empty: ['2025-07-21', '2025-07-28'],
    current: null,
    units: [],
    today: '2026-12-05',
    usual: { p25: 31, p75: 32 },
    numbers: [
      { days: 1, blocks: 315, average: 30.9746, sd: 2.7875, p25: 31, median: 31, p75: 32 },
      { days: 2, blocks: 157, average: 61.9427, sd: 3.8981, p25: 62, median: 62, p75: 63 },
    ],
    strange: [
      { kind: 'none', from: '2025-07-21', until: '2025-07-28', days: 2, rows: 0, usual, score: 32e9 },
      { kind: 'lower', from: '2026-10-26', until: '2026-10-26', days: 1, rows: 23, usual, score: 9e9 },
    ],
    stepFound: { weekday: 1, days: 313, onStep: 313 },
  };
  const view = (data: VolumeResult): ResultView => ({ subject: 'week_start', data, reading: 'look', seen: null });

  it('says a date counted per week in weeks: why, its weeks and those without rows, its usual rows and its most strange case (DEC-ED-120)', () => {
    expect(conclusionOf('volumeOverTime', [view(weekly)], [])).toBe(
      'Counted per week, as all 313 of its days with rows are a Monday. 315 weeks from the week of 26 Oct 2020 to the week of 2 Nov 2026; 2 without rows, the first the week of 21 Jul 2025. ' +
        'A week usually has 31 to 32 rows. 2 strange cases, weeks or runs of weeks outside the weeks around them; the most strange is the 2 weeks from 21 Jul 2025 to 28 Jul 2025, without rows.',
    );
    const table = resultTable('volumeOverTime', [view(weekly)], [], true);
    expect(table.rows.map((row) => row.cells)).toEqual([['26 Oct 2020 – 2 Nov 2026', '2, the first from 21 Jul 2025', '31 per week, in rows']]);
    // Its weeks stay in Data Hub; how it found its step reaches Claude.
    expect(compactData('volumeOverTime', weekly, false)).toMatchObject({ unit: 'week', first: '2020-10-26', last: '2026-11-02', periods: 315, stepFound: { weekday: 1, days: 313, onStep: 313 } });
  });

  it('says a date counted per month in months, from its 1st, and a single strange month by its name (DEC-ED-120)', () => {
    const monthly: VolumeResult = {
      ...weekly,
      unit: 'month',
      periods: [{ start: '2025-01-01', rows: 100 }, { start: '2025-02-01', rows: 40 }, { start: '2025-03-01', rows: 100 }],
      empty: [],
      current: '2025-03-01',
      usual: { p25: 100, p75: 100 },
      numbers: [{ days: 1, blocks: 2, average: 70, sd: 42.4, p25: 55, median: 70, p75: 85 }],
      strange: [{ kind: 'lower', from: '2025-02-01', until: '2025-02-01', days: 1, rows: 40, usual: { p25: 100, median: 100, p75: 100 }, score: 6 }],
      stepFound: { weekday: null, days: 1, onStep: 1 },
    };
    expect(volumeSentence({ ...weekly, stepFound: { weekday: 4, days: 200, onStep: 198 } })).toMatch(/^Counted per week, as 198 of its 200 days with rows are a Thursday\. /);
    expect(conclusionOf('volumeOverTime', [view(monthly)], [])).toBe(
      'Counted per month, as its one day with rows is the 1st of a month. 3 months from Jan 2025 to Mar 2025; none without rows. A month usually has 100 rows. ' +
        '1 strange case, months or runs of months outside the months around them; the most strange is Feb 2025, lower, with 40 rows.',
    );
    expect(resultTable('volumeOverTime', [view(monthly)], [], true).rows[0]?.detail).toContain('The current month, from 1 Mar 2025, is not complete yet.');
  });

  it('keeps the words of a result per week made before DEC-ED-81', () => {
    const old: VolumeResult = { unit: 'week', periods: [{ start: '2025-09-01', rows: 40 }, { start: '2025-09-22', rows: 41 }], empty: ['2025-09-08'], current: null, units: [{ days: 7, average: 40, sd: 1, p25: 40, median: 40, p75: 41, lowest: { value: 40, start: '2025-09-01' }, highest: { value: 41, start: '2025-09-22' } }] };
    expect(conclusionOf('volumeOverTime', [view(old)], [])).toBe('The period from 8 Sept 2025 has no rows at all, between periods of about 40 per week.');
  });

  it('says a date per day as the cell does: its days, its usual rows and its most strange case (DEC-ED-126 (2))', () => {
    const daily: VolumeResult = {
      ...weekly,
      unit: 'day',
      periods: Array.from({ length: 30 }, (_, index) => ({ start: new Date(Date.UTC(2025, 8, 1 + index)).toISOString().slice(0, 10), rows: 40 })),
      empty: ['2025-09-08', '2025-09-09'],
      units: [],
      usual: { p25: 38, p75: 42 },
      strange: [
        { kind: 'none', from: '2025-09-08', until: '2025-09-09', days: 2, rows: 0, usual, score: 12 },
        { kind: 'higher', from: '2025-09-20', until: '2025-09-20', days: 1, rows: 90, usual, score: 4 },
      ],
      stepFound: undefined,
    };
    expect(conclusionOf('volumeOverTime', [view(daily)], [])).toBe(
      '30 days from 1 Sept 2025 to 30 Sept 2025; 2 without rows, the first 8 Sept 2025. A day usually has 38 to 42 rows. ' +
        '2 strange cases, days or runs of days outside the days around them; the most strange is the 2 days from 8 Sept 2025 to 9 Sept 2025, without rows.',
    );
    expect(volumeSentence({ ...daily, strange: [daily.strange![1]!] })).toMatch(/the most strange is 20 Sept 2025, higher, with 90 rows\.$/);
    expect(volumeSentence({ ...daily, strange: [] })).toMatch(/No strange case: no day lies outside the days around it\.$/);
    // A step found per day says nothing of a weekday or a month.
    expect(volumeSentence({ ...daily, stepFound: { weekday: null, days: 1, onStep: 1 } })).toMatch(/^30 days from /);
  });
});

describe('Impossible values in words (FR-ED-25)', () => {
  const MONDAY: ImpossibleRule = { by: 'dataHub', kind: 'monday' };
  const NOT_NEGATIVE: ImpossibleRule = { by: 'dataHub', kind: 'notNegative' };
  const NOT_ABOVE: ImpossibleRule = { by: 'owner', kind: 'notAbove', number: 500, condition: { kind: 'unless', field: 'lead_source', value: 'partner' } };
  const ONLY: ImpossibleRule = { by: 'owner', kind: 'onlyValues', values: ['web', 'mobile'] };
  const base = { rows: 312, filled: 312, breaking: [], dates: null, numbers: null, texts: null, where: null, role: null };
  const impossible = (subject: string, data: ImpossibleResult): ResultView => ({ subject, data, reading: data.broken === 0 ? 'expected' : 'look', seen: null });
  const results = [
    impossible('week_start', {
      ...base,
      kind: 'date',
      broken: 2,
      rules: [
        { rule: { by: 'dataHub', kind: 'notInFuture' }, broken: 0 },
        { rule: MONDAY, broken: 2 },
      ],
      breaking: [{ value: '2026-11-03', rows: 2 }],
      dates: { first: '2021-01-04', last: '2026-11-16', unit: 'week', periods: [{ start: '2021-01-04', rows: 150 }, { start: '2026-11-16', rows: 162 }], after: 0 },
      where: { fields: ['lead_source', 'lead_channel'], date: null, combinations: [{ value: '2026-11-03', keys: ['partner', 'web'], day: null, rows: 2 }], first: null, last: null, shared: [] },
      role: 'period',
    }),
    impossible('lead_count', {
      ...base,
      kind: 'number',
      broken: 0,
      rules: [
        { rule: NOT_NEGATIVE, broken: 0 },
        { rule: NOT_ABOVE, broken: 0 },
      ],
      numbers: { lowest: 0, median: 20, highest: 400, start: 0, width: 50, tailFrom: 450, bins: [100, 80, 60, 40, 20, 8, 3, 1, 0], tail: 0 },
      role: 'addsUp',
    }),
    impossible('lead_channel', {
      ...base,
      kind: 'text',
      filled: 290,
      broken: 4,
      rules: [{ rule: ONLY, broken: 4 }],
      breaking: [{ value: 'tv', rows: 4 }],
      texts: { values: 3, top: [{ value: 'web', rows: 200 }, { value: 'mobile', rows: 86 }, { value: 'tv', rows: 4 }] },
      where: {
        fields: ['lead_source'],
        date: 'week_start',
        combinations: [{ value: 'tv', keys: ['partner'], day: '2026-10-19', rows: 2 }, { value: 'tv', keys: ['partner'], day: '2026-10-05', rows: 1 }, { value: 'tv', keys: ['partner'], day: '2026-10-12', rows: 1 }],
        first: '2026-10-05',
        last: '2026-10-19',
        shared: [{ field: 'lead_source', value: 'partner' }],
      },
    }),
  ];

  it('says a rule as the window of a rule does, its values and the value of its condition only when values may reach Claude (FR-CL-28)', () => {
    expect(ruleWords(NOT_ABOVE, true)).toBe('not above 500, unless `lead_source` is "partner"');
    expect(ruleWords(NOT_ABOVE, false)).toBe('not above 500, unless `lead_source` is the value the Owner gave');
    expect(ruleWords(ONLY, true)).toBe('only "web", "mobile"');
    expect(ruleWords(ONLY, false)).toBe('only 2 values the Owner ticked');
    expect(ruleWords({ by: 'owner', kind: 'notBefore', day: '2021-01-04', condition: { kind: 'onlyWhen', field: 'is_test', value: false } }, true)).toBe('not before 4 Jan 2021, only when `is_test` is false');
    expect(nextWhy('impossibleValues', ['week_start', 'lead_count'])).toBe(
      'It finds the values that cannot be, such as a date in the future or a negative count, by the rules of `week_start` and `lead_count`: such a value is wrong for certain.',
    );
  });

  it('says per field on how many rows a rule is broken, and which, without the values of the data', () => {
    expect(conclusionOf('impossibleValues', results, [])).toBe(
      '`week_start` breaks a rule on 2 rows of 312 with a value: a Monday on 2. ' +
        '`lead_channel` breaks a rule on 4 rows of 290 with a value: only 2 values the Owner ticked on 4. They lie in all the same `lead_source`, `week_start` from 5 Oct 2026 to 19 Oct 2026. ' +
        '`lead_count` breaks none of its rules.',
    );
    expect(conclusionOf('impossibleValues', [results[1] as ResultView], [])).toBe('No field it is set on has an impossible value: 1 field, 312 rows.');
  });

  it('gives a row per field with its rules and range, asks no reading where no rule is broken, and names the values only when they may reach Claude', () => {
    const table = resultTable('impossibleValues', results, [], true);
    expect(table.columns).toEqual(['Field', 'Breaks a rule', 'Its rules', 'Range']);
    expect(table.rows.map((row) => [row.subject, row.cells, row.asks, row.why])).toEqual([
      ['week_start', ['2 · 0.6%', 'not in the future; a Monday', '4 Jan 2021 – 16 Nov 2026'], true, 'a value that breaks a rule is wrong for certain'],
      ['lead_count', ['0', 'not negative; not above 500, unless `lead_source` is "partner"', '0 – 400'], false, null],
      ['lead_channel', ['4 · 1.4%', 'only "web", "mobile"', '3 values'], true, 'a value that breaks a rule is wrong for certain'],
    ]);
    expect(table.rows[2]?.detail).toBe(
      '`lead_channel` breaks a rule on 4 rows of 290 with a value: only "web", "mobile" on 4. They lie in all `lead_source` "partner", `week_start` from 5 Oct 2026 to 19 Oct 2026. The values that break one most: "tv" on 4. Its rules: only "web", "mobile".',
    );
    const hidden = resultTable('impossibleValues', results, [], false);
    expect(hidden.rows[2]?.detail).toBe(
      '`lead_channel` breaks a rule on 4 rows of 290 with a value: only 2 values the Owner ticked on 4. They lie in all the same `lead_source`, `week_start` from 5 Oct 2026 to 19 Oct 2026. Its rules: only 2 values the Owner ticked.',
    );
    expect(JSON.stringify(hidden.rows)).not.toMatch(/"tv"|partner|mobile/);
  });

  it('says of a field that holds Any value can be true that no rule limits it, with the why of the Owner (DEC-ED-57)', () => {
    const FREE: ImpossibleRule = { by: 'owner', kind: 'anyValue', why: 'an identifier from the tracker' };
    const lead = impossible('lead_id', { ...base, kind: 'text', broken: 0, rules: [{ rule: FREE, broken: 0 }] });
    expect(ruleWords(FREE, false)).toBe('any value can be true: "an identifier from the tracker"');
    expect(conclusionOf('impossibleValues', [results[1] as ResultView, lead], [])).toBe(
      'No field it is set on has an impossible value: 2 fields, 312 rows. No rule limits `lead_id`: any value can be true.',
    );
    expect(conclusionOf('impossibleValues', [results[0] as ResultView, results[1] as ResultView, lead], [])).toBe(
      '`week_start` breaks a rule on 2 rows of 312 with a value: a Monday on 2. `lead_count` breaks none of its rules. No rule limits `lead_id`: any value can be true.',
    );
    const table = resultTable('impossibleValues', [lead], [], false);
    expect(table.rows.map((row) => [row.subject, row.cells, row.asks, row.why])).toEqual([['lead_id', ['0', 'any value can be true: "an identifier from the tracker"', '–'], false, null]]);
    expect(table.rows[0]?.detail).toBe(
      'No rule limits `lead_id`: any value can be true, as the Owner says: "an identifier from the tracker". Its rules: any value can be true: "an identifier from the tracker".',
    );
  });

  it('keeps the values of the data out of what Claude reads unless results may reach it (FR-CL-28)', () => {
    const channel = results[2]?.data as ImpossibleResult;
    expect(compactData('impossibleValues', channel, true)).toEqual(channel);
    const kept = compactData('impossibleValues', channel, false);
    expect(kept).toMatchObject({ broken: 4, breaking: [{ rows: 4 }], texts: { values: 3, top: [{ rows: 200 }, { rows: 86 }, { rows: 4 }] } });
    expect(kept.where).toEqual({
      fields: ['lead_source'],
      date: 'week_start',
      combinations: [{ day: '2026-10-19', rows: 2 }, { day: '2026-10-05', rows: 1 }, { day: '2026-10-12', rows: 1 }],
      first: '2026-10-05',
      last: '2026-10-19',
      shared: [{ field: 'lead_source' }],
    });
    expect(kept.rules).toEqual([{ kind: 'onlyValues', by: 'owner', rule: 'only 2 values the Owner ticked', broken: 4 }]);
    expect(JSON.stringify(kept)).not.toMatch(/tv|web|mobile|partner/);
    // The periods of a date and the bins of a number stay in Data Hub: the chart draws them.
    expect(compactData('impossibleValues', results[0]?.data as ImpossibleResult, true).dates).toEqual({ first: '2021-01-04', last: '2026-11-16', unit: 'week', periods: 2, after: 0 });
    expect(compactData('impossibleValues', results[1]?.data as ImpossibleResult, false).numbers).toEqual({ lowest: 0, median: 20, highest: 400 });
  });
});

describe('a Note as an item of a list, its body nested under it', () => {
  it('writes an item of one line after "- "', () => {
    expect(listItem('The current week is **incomplete**.')).toBe('- The current week is **incomplete**.');
    expect(listItem('Every request counts.', 1)).toBe('  - Every request counts.');
  });

  it('nests an item of several lines under its first: a body written as a list stays one item', () => {
    const migrated = '- **Weeks**: they run Monday to Sunday.\n- **Partners**: their leads count twice.\r\n  - from 2024 on';
    expect(listItem(migrated)).toBe('- - **Weeks**: they run Monday to Sunday.\n  - **Partners**: their leads count twice.\n    - from 2024 on');
    // No line of it starts a new item of the outer list.
    expect(listItem(migrated).split('\n').filter((line) => line.startsWith('- '))).toHaveLength(1);
    // A paragraph under it too, an empty line left empty; under a reply, one level deeper.
    expect(listItem('Weeks overlap.\n\nSee the grain.')).toBe('- Weeks overlap.\n\n  See the grain.');
    expect(listItem('First.\nSecond.', 1)).toBe('  - First.\n    Second.');
  });

});

describe('the Notes in force written from a result, in words (DEC-ED-78)', () => {
  it('names how many there are and the strongest, and nothing without one', () => {
    expect(notesText({ strongest: 'issue', inForce: 2 })).toBe('2 Notes in force, the strongest an Issue');
    expect(notesText({ strongest: 'observation', inForce: 1 })).toBe('1 Note in force, an Observation');
    expect(notesText({ strongest: null, inForce: 0 })).toBe('');
    expect(notesText(undefined)).toBe('');
  });

  it('gives each row of a result whether it was seen, and its Notes', () => {
    const seen = { by: { id: '103', name: 'Dirk Vos' }, at: '2026-11-21T09:30:00.000Z' };
    const rows = resultTable(
      'nullsPerKeyField',
      [
        { subject: 'lead_channel', data: { rows: 10, empty: 2, role: null }, reading: 'judge', seen, notes: { strongest: 'gap', inForce: 1 } },
        { subject: 'lead_source', data: { rows: 10, empty: 0, role: 'groupedBy' }, reading: 'expected', seen: null },
      ],
      [],
      true,
    ).rows;
    expect(rows.map(({ subject, seen: mark, notes, notesText: words }) => ({ subject, mark, notes, words }))).toEqual([
      { subject: 'lead_channel', mark: { by: 'Dirk Vos', at: '2026-11-21T09:30:00.000Z' }, notes: { strongest: 'gap', inForce: 1 }, words: '1 Note in force, a Gap' },
      { subject: 'lead_source', mark: null, notes: null, words: '' },
    ]);
  });
});

describe('Relationships hold in words (FR-ED-26)', () => {
  /** lead_source of Weekly lead volume against Lead sources: partner finds no lead source, two lead sources never come up. */
  const SOURCE: RelationshipsResult = {
    kind: 'manyToOne',
    drawn: 'manyToOne',
    relationType: 'references',
    identity: 'leadSource.code',
    list: { id: 'd18b9c1f-5b8e-4daf-8a97-8c9daebfc0d7', displayName: 'Lead sources', field: 'code' },
    left: { rows: 312, values: 3 },
    right: { rows: 4, values: 4 },
    weight: 'left',
    found: 300,
    top: [
      { value: 'website', rows: 200, finds: 1 },
      { value: 'app', rows: 100, finds: 1 },
    ],
    tail: { values: 0, rows: 0, finds: 0, first: [] },
    none: { values: 1, rows: 12, most: [{ value: 'partner', rows: 12 }] },
    twice: { values: 0, rows: 0 },
    never: { values: 2, rows: 2, first: ['fair', 'print'] },
    everyOnce: false,
    many: null,
  };
  /** loan_profile_id, recorded as many to one, in which every value occurs once. */
  const PROFILE: RelationshipsResult = {
    ...SOURCE,
    drawn: 'oneToOne',
    identity: 'loanProfile.id',
    list: { id: 'e29cad20-6c9f-4eb0-9ba8-9daebfc0d1e8', displayName: 'Loan profiles', field: 'loan_profile_id' },
    left: { rows: 280, values: 280 },
    right: { rows: 280, values: 280 },
    found: 280,
    top: [],
    tail: { values: 280, rows: 280, finds: 280, first: [{ value: 'lp-1', rows: 1 }] },
    none: { values: 0, rows: 0, most: [] },
    never: { values: 0, rows: 0, first: [] },
    everyOnce: true,
  };
  const relation = (subject: string, data: RelationshipsResult, reading: ResultView['reading']): ResultView => ({ subject, data, reading, seen: null });
  const results = [relation('lead_source', SOURCE, 'look'), relation('loan_profile_id', PROFILE, 'expected')];

  it('says why it is next, and per field what does not find one row, without the values of the data', () => {
    expect(nextWhy('relationshipsHold', ['lead_source'])).toBe('It checks that every value of `lead_source` finds exactly one row in the list of its Entity: a value without one points at nothing.');
    expect(conclusionOf('relationshipsHold', results, [])).toBe(
      '`lead_source` (many to one, references) against Lead sources on `code`: 3 values on 312 rows; 1 value finds no row, on 12 rows. 2 values of the other side are never pointed at. ' +
        'Every value of `loan_profile_id` finds exactly one row.',
    );
    expect(conclusionOf('relationshipsHold', [results[1] as ResultView], [])).toBe('Every value of `loan_profile_id` finds exactly one row in its list.');
  });

  it('gives a row per field, names the values only when they may reach Claude, and says a many to one is drawn as one to one (DEC-ED-62)', () => {
    const table = resultTable('relationshipsHold', results, [], true);
    expect(table.columns).toEqual(['Field', 'Kind', 'Against', 'Finds one row', 'Finds none', 'Finds two or more', 'Never pointed at']);
    expect(table.rows.map((row) => [row.subject, row.cells, row.why])).toEqual([
      ['lead_source', ['many to one', 'Lead sources', '300 · 96%', '1 value · 12 rows', '0', '2 values'], 'a value that finds no row points at nothing'],
      ['loan_profile_id', ['many to one', 'Loan profiles', '280 · 100%', '0', '0', '0'], null],
    ]);
    expect(table.rows[0]?.detail).toBe(
      '`lead_source` (many to one, references) against Lead sources on `code`: 3 values on 312 rows; 1 value finds no row, on 12 rows ("partner" on 12). 2 values of the other side are never pointed at, such as "fair", "print".',
    );
    expect(table.rows[1]?.detail).toMatch(/every value finds exactly one row\. Recorded as many to one; in the data every value occurs once\.$/);
    const hidden = resultTable('relationshipsHold', results, [], false);
    expect(JSON.stringify(hidden.rows)).not.toMatch(/partner|fair|print/);
    expect(JSON.stringify(compactData('relationshipsHold', SOURCE, false))).not.toMatch(/partner|fair|print|website/);
    expect(compactData('relationshipsHold', SOURCE, false)).toMatchObject({ none: { values: 1, rows: 12, most: [{ rows: 12 }] }, never: { values: 2, rows: 2 } });
    expect(compactData('relationshipsHold', SOURCE, true)).toEqual(SOURCE);
  });

  it('says how both sides of a many to many are grouped, and the rows of the list without a pair (DEC-ED-56, DEC-ED-66)', () => {
    const banks: RelationshipsResult = {
      ...SOURCE,
      kind: 'manyToMany',
      drawn: 'manyToMany',
      relationType: 'relatesTo',
      list: { id: 'f3adbe31-7da0-4fc1-8cb9-aebfc0d1e2f9', displayName: 'Banks', field: 'bank_id' },
      none: { values: 0, rows: 0, most: [] },
      never: { values: 0, rows: 0, first: [] },
      many: {
        entities: ['lead_id'],
        bounds: { left: [1, 2], right: [1, 4], proposed: { left: true, right: true } },
        left: [
          { from: 1, to: 1, members: 4, rows: 4 },
          { from: 2, to: 2, members: 1, rows: 2 },
        ],
        right: [
          { from: 1, to: 1, members: 1, rows: 1 },
          { from: 4, to: 7, members: 1, rows: 4 },
        ],
        links: [{ left: 0, right: 1, rows: 3 }],
        unpaired: { list: { id: '04becf42-8eb1-40d2-9dca-bfc0d1e2f30a', displayName: 'Credit leads', field: 'lead_id' }, values: 2 },
      },
    };
    expect(resultTable('relationshipsHold', [relation('bank_id', banks, 'expected')], [], false).rows[0]?.detail).toBe(
      '`bank_id` (many to many, relatesTo) against Banks on `bank_id`: 3 values on 312 rows; every value finds exactly one row. Grouped by their links: here 1 and 2 links, in Banks 1 and 4–7 links. 2 rows of Credit leads have no pair here.',
    );
  });
});

describe('segments of Distribution of numbers in words (FR-ED-27)', () => {
  const ALL: DistributionResult = { rows: 16224, low: 1, p25: 17, median: 25, p75: 38, p95: 120, high: 412, mean: 38, width: 10, tailFrom: 120, start: 0, bins: [], tail: 773 };
  const PARTNER: DistributionResult = {
    ...ALL,
    rows: 1947,
    p25: 30,
    median: 56,
    p75: 110,
    mean: 98,
    tail: 549,
    segment: { field: 'lead_count', filter: { kind: 'oneOf', field: 'lead_channel', values: ['partner'] } },
  };
  const view = (subject: string, data: DistributionResult): ResultView => ({ subject, data, reading: 'judge', seen: null });
  const results = [view('lead_count', ALL), view('lead_count · lead_channel is partner', PARTNER)];

  it('names in the conclusion the segment that differs from all rows, and counts only the numbers (DEC-ED-73)', () => {
    expect(conclusionOf('distributionOfNumbers', results, [])).toBe(
      'Most rows bring little, a few bring much: the median of `lead_count` is 25, the mean 38. Its segments differ: half of the rows where lead_channel is partner have up to 56, against 25 on all rows; 71% of the tail of `lead_count` lies there.',
    );
  });

  it('says a segment against all rows in its row (DEC-ED-71)', () => {
    expect(resultTable('distributionOfNumbers', results, [], false).rows[1]?.detail).toBe(
      'Half of the rows where lead_channel is partner have up to 56, against 25 on all rows; the mean is 98, 75% higher, as a few rows bring much: 28% of them are 120 or more, up to 412. They are 12% of the rows, and 71% of the tail.',
    );
  });
});

describe('Nulls per Key Field for Claude (DEC-ED-99, DEC-ED-102, FR-CL-28)', () => {
  const shares = { emptyShare: 0.5, filledShare: 0.25, shade: 0.8 };
  const asking: NullsV2 = {
    rows: 1000,
    empty: 100,
    role: null,
    by: ['lead_source', 'created_at'],
    boxes: [
      {
        field: 'lead_source',
        cut: 'values',
        differ: 0.25,
        lean: 0,
        tiles: [
          { kind: 'value', value: 'partner', empty: 50, filled: 225, ...shares },
          { kind: 'rest', values: 12, shown: ['partner'], empty: 40, filled: 600, ...shares },
          { kind: 'empty', empty: 10, filled: 75, ...shares },
        ],
      },
      { field: 'created_at', cut: 'forks', differ: 0.1, lean: 0, tiles: [{ kind: 'fork', from: '2026-01-01', before: '2026-03-01', empty: 100, filled: 900, ...shares }] },
    ],
    few: null,
    issue: false,
  };
  const few: NullsV2 = { ...asking, empty: 2, boxes: [], few: { fields: ['lead_id', 'asking_price'], rows: [['lead-7', null], ['lead-9', null]] } };

  it('keeps the values and the few empty rows only when results reach Claude', () => {
    expect(compactData('nullsPerKeyField', asking, true)).toEqual(asking);
    expect(compactData('nullsPerKeyField', few, true)).toEqual(few);
  });

  it('without them: each tile its rows, shares and shade, a fork its bounds, and how many empty rows there are', () => {
    const hidden = compactData('nullsPerKeyField', asking, false);
    expect(JSON.stringify(hidden)).not.toContain('partner');
    expect(hidden).toMatchObject({ boxes: [{ field: 'lead_source', tiles: [{ kind: 'value', empty: 50 }, { kind: 'rest', values: 12, empty: 40 }, { kind: 'empty' }] }, { tiles: [{ from: '2026-01-01', before: '2026-03-01' }] }] });
    expect(compactData('nullsPerKeyField', few, false)).toMatchObject({ few: { fields: ['lead_id', 'asking_price'], rows: 2 } });
    expect(JSON.stringify(compactData('nullsPerKeyField', few, false))).not.toContain('lead-7');
  });
});
