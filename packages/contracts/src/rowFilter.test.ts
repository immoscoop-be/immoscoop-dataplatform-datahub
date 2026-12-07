import { describe, expect, it } from 'vitest';
import {
  ALLOWED,
  allows,
  baseType,
  columnName,
  compareValues,
  type Condition,
  type FilterField,
  FIRST_OPERATOR,
  isComplete,
  isValue,
  kindOf,
  OPERATOR,
  OPERATORS,
  parameterTypeText,
  parseNumber,
  parseStored,
  problemOf,
  queryCondition,
  stored,
  whyNotComparable,
} from './rowFilter.js';

// The fields of Weekly lead volume, with a few added to show every data type, as row-filter.html draws them.
const FIELDS: FilterField[] = [
  { name: 'week_start', type: 'DATE', dateField: true, description: 'The Monday of the week of the leads' },
  { name: 'lead_source', type: 'STRING' },
  { name: 'lead_channel', type: 'STRING' },
  { name: 'lead_count', type: 'INT64' },
  { name: 'conversion_rate', type: 'FLOAT64' },
  { name: 'margin', type: 'NUMERIC(10, 2)' },
  { name: 'loaded_at', type: 'TIMESTAMP' },
  { name: 'visited_at', type: 'DATETIME' },
  { name: 'is_test', type: 'BOOL' },
  { name: 'campaign_tags', type: 'ARRAY<STRING>' },
  { name: 'order', type: 'STRING' },
];

const where = (field: string, operator: Condition['operator'], values: Condition['values'] = []): Condition => ({ field, operator, values });

describe('the operators a data type allows (DEC-RC-44, point 4 of OP-UX-157)', () => {
  it('follows the table of row-filter.html', () => {
    expect(ALLOWED).toEqual({
      text: ['eq', 'ne', 'in', 'notIn', 'contains', 'isNull', 'notNull'],
      int: ['eq', 'ne', 'lt', 'le', 'gt', 'ge', 'between', 'in', 'notIn', 'isNull', 'notNull'],
      decimal: ['eq', 'ne', 'lt', 'le', 'gt', 'ge', 'between', 'isNull', 'notNull'],
      float: ['lt', 'le', 'gt', 'ge', 'between', 'isNull', 'notNull'],
      bool: ['eq', 'isNull', 'notNull'],
      date: ['eq', 'ne', 'lt', 'le', 'gt', 'ge', 'between', 'isNull', 'notNull'],
      moment: ['eq', 'ne', 'lt', 'le', 'gt', 'ge', 'between', 'isNull', 'notNull'],
    });
    // Every kind's list keeps the order of every operator, and the first operator of a kind is one it allows.
    for (const [kind, operators] of Object.entries(ALLOWED)) {
      expect(operators).toEqual(OPERATORS.filter((operator) => operators.includes(operator)));
      expect(operators).toContain(FIRST_OPERATOR[kind as keyof typeof FIRST_OPERATOR]);
    }
    expect(OPERATOR.ne.nullsOut && OPERATOR.notIn.nullsOut).toBe(true);
    expect(OPERATORS.filter((operator) => OPERATOR[operator].nullsOut)).toEqual(['ne', 'notIn']);
  });

  it('reads the data type as BigQuery writes it, in legacy or Standard SQL, with or without its parameters', () => {
    expect(baseType('numeric(10, 2)')).toBe('NUMERIC');
    expect(baseType('ARRAY<STRING>')).toBe('ARRAY');
    expect(kindOf('INTEGER')).toBe('int');
    expect(kindOf('FLOAT')).toBe('float');
    expect(kindOf('BOOLEAN')).toBe('bool');
    expect(kindOf('STRING(20)')).toBe('text');
    expect(kindOf('BIGNUMERIC(40, 10)')).toBe('decimal');
    expect(kindOf('TIMESTAMP')).toBe('moment');
    expect(allows('FLOAT64', 'eq')).toBe(false);
    expect(allows('NUMERIC', 'in')).toBe(false);
    expect(allows('DATE', 'in')).toBe(false);
    expect(allows('STRING', 'lt')).toBe(false);
    expect(allows('STRING', '')).toBe(false);
  });

  it('greys a field with no one value to compare, with why (point 3)', () => {
    expect(whyNotComparable('ARRAY<STRING>')).toBe('list');
    expect(whyNotComparable('STRUCT<a INT64>')).toBe('record');
    expect(whyNotComparable('RECORD')).toBe('record');
    expect(whyNotComparable('JSON')).toBe('json');
    expect(whyNotComparable('BYTES')).toBe('other');
    expect(whyNotComparable('GEOGRAPHY')).toBe('other');
    expect(whyNotComparable('INT64')).toBeNull();
  });
});

describe('a value, typed and kept (point 10)', () => {
  it('reads a number with a point or a comma, and keeps an exact number as its digits', () => {
    expect(parseNumber('12', 'INT64')).toBe('12');
    expect(parseNumber(' 007 ', 'INT64')).toBe('7');
    expect(parseNumber('9223372036854775807', 'INT64')).toBe('9223372036854775807');
    expect(parseNumber('9223372036854775808', 'INT64')).toBeNull();
    expect(parseNumber('12.5', 'INT64')).toBeNull();
    expect(parseNumber('2,5', 'NUMERIC')).toBe('2.5');
    expect(parseNumber('-2.50', 'NUMERIC')).toBe('-2.5');
    expect(parseNumber('1.1234567891', 'NUMERIC')).toBeNull();
    expect(parseNumber('1.1234567891', 'BIGNUMERIC')).toBe('1.1234567891');
    expect(parseNumber('0,25', 'FLOAT64')).toBe(0.25);
    expect(parseNumber('1.000,5', 'FLOAT64')).toBeNull();
    expect(parseNumber('high', 'FLOAT64')).toBeNull();
    expect(parseNumber('  ', 'INT64')).toBe('');
  });

  it('knows a value of each type in the form it is kept', () => {
    expect(isValue('12', 'INT64')).toBe(true);
    expect(isValue(12, 'INT64')).toBe(false);
    expect(isValue('012', 'INT64')).toBe(false);
    expect(isValue('2.5', 'NUMERIC')).toBe(true);
    expect(isValue('2.50', 'NUMERIC')).toBe(false);
    expect(isValue(2.5, 'FLOAT64')).toBe(true);
    expect(isValue('2026-02-30', 'DATE')).toBe(false);
    expect(isValue('2026-02-28', 'TIMESTAMP')).toBe(true);
    expect(isValue('', 'STRING')).toBe(false);
    expect(isValue(false, 'BOOL')).toBe(true);
  });

  it('compares numbers exactly, beyond what a number of JavaScript holds', () => {
    expect(compareValues('9223372036854775806', '9223372036854775807')).toBeLessThan(0);
    expect(compareValues('-2.5', '-2.25')).toBeLessThan(0);
    expect(compareValues('10', '9')).toBeGreaterThan(0);
    expect(compareValues('2026-03-15', '2026-03-02')).toBeGreaterThan(0);
    expect(compareValues(0.5, 0.25)).toBeGreaterThan(0);
  });
});

describe('what a condition still needs (point 12)', () => {
  it('says the first part missing or wrong, in the order the condition reads', () => {
    expect(problemOf(where('', ''), FIELDS)).toBe('chooseField');
    expect(problemOf(where('week_start', ''), FIELDS)).toBe('chooseOperator');
    expect(problemOf(where('conversion_rate', 'eq', [0.5]), FIELDS)).toBe('chooseOperator');
    expect(problemOf(where('campaign_tags', 'eq', ['a']), FIELDS)).toBe('notComparable');
    expect(problemOf(where('week_start', 'eq'), FIELDS)).toBe('giveValue');
    expect(problemOf(where('lead_count', 'between', ['10']), FIELDS)).toBe('giveEnds');
    expect(problemOf(where('lead_count', 'between', ['20', '10']), FIELDS)).toBe('endsReversed');
    expect(problemOf(where('week_start', 'between', ['2026-03-15', '2026-03-02']), FIELDS)).toBe('endsReversed');
    expect(problemOf(where('lead_count', 'between', ['10', '10']), FIELDS)).toBeNull();
    expect(problemOf(where('lead_count', 'eq', ['12.5']), FIELDS)).toBe('badValue');
    expect(problemOf(where('lead_count', 'in'), FIELDS)).toBe('giveValues');
    expect(problemOf(where('lead_count', 'in', ['1', 'x']), FIELDS)).toBe('badValue');
    expect(problemOf(where('is_test', 'eq'), FIELDS)).toBe('chooseBool');
    expect(problemOf(where('is_test', 'eq', [false]), FIELDS)).toBeNull();
    expect(problemOf(where('lead_source', 'isNull'), FIELDS)).toBeNull();
    expect(problemOf(where('lead_source', 'eq', ['']), FIELDS)).toBe('giveValue');
  });

  it('says so of a field that is no longer in the Resource, and never takes it as complete (OP-UX-164)', () => {
    expect(problemOf(where('lead_region', 'eq', ['west']), FIELDS)).toBe('fieldGone');
    expect(isComplete([where('lead_region', 'eq', ['west'])], FIELDS)).toBe(false);
    expect(() => queryCondition([where('lead_region', 'eq', ['west'])], FIELDS)).toThrow(/not complete/);
  });

  it('takes no condition as complete: every row', () => {
    expect(isComplete([], FIELDS)).toBe(true);
    expect(isComplete([where('lead_source', 'notNull'), where('lead_count', 'ge', ['10'])], FIELDS)).toBe(true);
    expect(isComplete([where('lead_source', 'notNull'), where('lead_count', 'ge')], FIELDS)).toBe(false);
  });
});

describe('the conditions as they are kept (point 13)', () => {
  it('keeps a field, an operator and the values it takes', () => {
    expect(
      stored([where('lead_source', 'isNull', ['x']), where('lead_count', 'eq', ['1', '2']), where('lead_channel', 'in', ['web', 'app', 'web'])]),
    ).toEqual([where('lead_source', 'isNull'), where('lead_count', 'eq', ['1']), where('lead_channel', 'in', ['web', 'app'])]);
  });

  it('reads them back by their shape, and says what does not fit', () => {
    expect(parseStored([{ field: 'week_start', operator: 'between', values: ['2026-03-02', '2026-03-15'] }])).toEqual([
      where('week_start', 'between', ['2026-03-02', '2026-03-15']),
    ]);
    expect(parseStored({})).toBe('The conditions are a list.');
    expect(parseStored([{ field: 'a', operator: 'like', values: [] }])).toMatch(/^The operator of a condition is one of/);
    expect(parseStored([{ field: 'a', operator: 'eq', values: [null] }])).toMatch(/^The values of a condition/);
    expect(parseStored([{ field: 'a', operator: 'eq', values: [], sql: '1 = 1' }])).toBe('A condition has no sql.');
  });
});

describe('the condition of a query (DEC-RC-38, point 13)', () => {
  it('joins the conditions by and, with every value a named parameter', () => {
    const query = queryCondition(
      [where('week_start', 'between', ['2026-03-02', '2026-03-15']), where('lead_source', 'isNull'), where('lead_channel', 'ne', ['fair'])],
      FIELDS,
    );
    expect(query.sql).toBe('week_start between @p1 and @p2\n  and lead_source is null\n  and lead_channel != @p3');
    expect(query.parameters).toEqual([
      { name: 'p1', parameterType: { type: 'DATE' }, parameterValue: { value: '2026-03-02' } },
      { name: 'p2', parameterType: { type: 'DATE' }, parameterValue: { value: '2026-03-15' } },
      { name: 'p3', parameterType: { type: 'STRING' }, parameterValue: { value: 'fair' } },
    ]);
  });

  it('compares a moment on its day, a TIMESTAMP in Brussels time (point 9)', () => {
    const query = queryCondition([where('loaded_at', 'gt', ['2026-08-03']), where('visited_at', 'le', ['2026-08-03'])], FIELDS);
    expect(query.parts).toEqual(["date(loaded_at, 'Europe/Brussels') > @p1", 'date(visited_at) <= @p2']);
    expect(query.parameters.map(parameterTypeText)).toEqual(['DATE', 'DATE']);
  });

  it('writes lists as arrays, contains upper and lower case alike, and each type as BigQuery has it', () => {
    const query = queryCondition(
      [
        where('lead_count', 'in', ['12', '13']),
        where('lead_channel', 'notIn', ['test']),
        where('lead_source', 'contains', ['Part']),
        where('conversion_rate', 'ge', [0.25]),
        where('margin', 'between', ['-2.5', '10']),
        where('is_test', 'eq', [false]),
      ],
      FIELDS,
      { prefix: 'note7_' },
    );
    expect(query.parts).toEqual([
      'lead_count in unnest(@note7_1)',
      'lead_channel not in unnest(@note7_2)',
      'contains_substr(lead_source, @note7_3)',
      'conversion_rate >= @note7_4',
      'margin between @note7_5 and @note7_6',
      'is_test = @note7_7',
    ]);
    expect(query.parameters.map(parameterTypeText)).toEqual(['ARRAY<INT64>', 'ARRAY<STRING>', 'STRING', 'FLOAT64', 'NUMERIC', 'NUMERIC', 'BOOL']);
    expect(query.parameters[0]?.parameterValue).toEqual({ arrayValues: [{ value: '12' }, { value: '13' }] });
    expect(query.parameters[3]?.parameterValue).toEqual({ value: '0.25' });
    expect(query.parameters[6]?.parameterValue).toEqual({ value: 'false' });
  });

  it('never puts a value or an unsafe name into the SQL', () => {
    const value = "x' or 1 = 1 --";
    const query = queryCondition([where('lead_source', 'eq', [value]), where('order', 'notNull')], [...FIELDS, { name: 'odd`name', type: 'STRING' }]);
    expect(query.sql).not.toContain(value);
    expect(query.parameters[0]?.parameterValue.value).toBe(value);
    expect(query.parts[1]).toBe('`order` is not null');
    expect(columnName('odd`name')).toBe('`odd\\`name`');
    expect(columnName('lead source')).toBe('`lead source`');
    expect(() => queryCondition([], FIELDS, { prefix: 'p; drop' })).toThrow();
  });

  it('is every row without a condition, and refuses a condition that is not complete', () => {
    expect(queryCondition([], FIELDS)).toEqual({ parts: [], sql: 'true', parameters: [] });
    expect(() => queryCondition([where('lead_count', 'between', ['20', '10'])], FIELDS)).toThrow(/endsReversed/);
  });
});
