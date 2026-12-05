/**
 * The Row filter (DEC-RC-44, built as drawn in DEC-UX-422): which rows, as conditions joined by and, without grouping.
 * Each condition has three parts, filled in the order it reads: a field, chosen from every field of the Resource; an
 * operator, of those its data type allows; and the values to match on, which the checks on null do without. It is
 * kept as `{ field, operator, values }` and always becomes the condition of a query with its values as named
 * parameters, never as free SQL and never pasted into the SQL (DEC-RC-38). The web app, the services and the MCP read
 * it with this module; how it is written in words belongs to each of them.
 *
 * How a value is kept: a text as it is; a whole number (`INT64`) and an exact decimal (`NUMERIC`, `BIGNUMERIC`) as
 * their digits in a string, such as "12" or "-2.5", since a number of JavaScript cannot hold every value of them; a
 * float (`FLOAT64`) as a number; true or false as a boolean; a day as `YYYY-MM-DD`, also for a `DATETIME` or a
 * `TIMESTAMP`, which are compared on their day.
 */

import { isDay } from './dates.js';

/** The operators, in the order their list shows them. */
export const OPERATORS = ['eq', 'ne', 'lt', 'le', 'gt', 'ge', 'between', 'in', 'notIn', 'contains', 'isNull', 'notNull'] as const;
export type Operator = (typeof OPERATORS)[number];

/** What a field allows, by its data type: a text, a whole number, an exact decimal, a float, true or false, a day, a moment. */
export type ValueKind = 'text' | 'int' | 'decimal' | 'float' | 'bool' | 'date' | 'moment';

/** The kinds that read alike: a text; a number, whole or not; true or false; a day, which a moment is compared on. */
export type ValueFamily = 'text' | 'number' | 'bool' | 'day';

export type ConditionValue = string | number | boolean;

/** A condition as it is kept: a field, an operator and its values. The field or the operator is '' until chosen. */
export interface Condition {
  field: string;
  operator: Operator | '';
  values: ConditionValue[];
}

/** A field of the Resource the conditions pick rows of. */
export interface FilterField {
  name: string;
  /** Its data type in BigQuery, such as `STRING`, `NUMERIC(10, 2)` or `ARRAY<STRING>`. */
  type: string;
  /** Its Business Description, or its description from dbt, which the list of fields shows and searches. */
  description?: string;
  /** Whether it is the Date Field of the Resource, which the list of fields marks. */
  dateField?: boolean;
}

export interface OperatorSpec {
  /** As its list and the short chips write it, as a query does: `≠`, `≤` and `≥` as in maths. */
  symbol: string;
  /** How many values it takes: none, one, two ends, or a list. */
  arity: 0 | 1 | 2 | 'list';
  /** What typing in its list picks it by, such as `!=`, `<=`, `between` or `null`. */
  typed: readonly string[];
  /** Whether it leaves out the rows without a value, as a query does (point 8 of OP-UX-157). */
  nullsOut: boolean;
}

export const OPERATOR: Readonly<Record<Operator, OperatorSpec>> = {
  eq: { symbol: '=', arity: 1, typed: ['='], nullsOut: false },
  ne: { symbol: '≠', arity: 1, typed: ['!=', '<>'], nullsOut: true },
  lt: { symbol: '<', arity: 1, typed: ['<'], nullsOut: false },
  le: { symbol: '≤', arity: 1, typed: ['<='], nullsOut: false },
  gt: { symbol: '>', arity: 1, typed: ['>'], nullsOut: false },
  ge: { symbol: '≥', arity: 1, typed: ['>='], nullsOut: false },
  between: { symbol: 'between', arity: 2, typed: ['between'], nullsOut: false },
  in: { symbol: 'in', arity: 'list', typed: ['in'], nullsOut: false },
  notIn: { symbol: 'not in', arity: 'list', typed: ['not in'], nullsOut: true },
  contains: { symbol: 'contains', arity: 1, typed: ['contains', 'like'], nullsOut: false },
  isNull: { symbol: 'is null', arity: 0, typed: ['is null', 'null'], nullsOut: false },
  notNull: { symbol: 'is not null', arity: 0, typed: ['is not null', 'not null'], nullsOut: false },
};

const DAY_OPERATORS: readonly Operator[] = ['eq', 'ne', 'lt', 'le', 'gt', 'ge', 'between', 'isNull', 'notNull'];

/**
 * The operators each kind allows, as in the table of the screen (point 4 of OP-UX-157): a text has no less or more; a
 * `NUMERIC` and a day no lists; a `FLOAT64` no is, is not or lists, as its last digits are not to be trusted.
 */
export const ALLOWED: Readonly<Record<ValueKind, readonly Operator[]>> = {
  text: ['eq', 'ne', 'in', 'notIn', 'contains', 'isNull', 'notNull'],
  int: ['eq', 'ne', 'lt', 'le', 'gt', 'ge', 'between', 'in', 'notIn', 'isNull', 'notNull'],
  decimal: ['eq', 'ne', 'lt', 'le', 'gt', 'ge', 'between', 'isNull', 'notNull'],
  float: ['lt', 'le', 'gt', 'ge', 'between', 'isNull', 'notNull'],
  bool: ['eq', 'isNull', 'notNull'],
  date: DAY_OPERATORS,
  moment: DAY_OPERATORS,
};

/** The operator a field takes when the one it had does not fit it (point 11): is, between for a day, is at least for a float. */
export const FIRST_OPERATOR: Readonly<Record<ValueKind, Operator>> = {
  text: 'eq',
  int: 'eq',
  decimal: 'eq',
  float: 'ge',
  bool: 'eq',
  date: 'between',
  moment: 'between',
};

/** The time zone a `TIMESTAMP` falls on a day in: that of Immoscoop (point 9). */
export const TIME_ZONE = 'Europe/Brussels';

/** The names of the legacy SQL of BigQuery, as its schemas still give them, to those of Standard SQL. */
const STANDARD: Readonly<Record<string, string>> = {
  INTEGER: 'INT64',
  INT: 'INT64',
  SMALLINT: 'INT64',
  BIGINT: 'INT64',
  TINYINT: 'INT64',
  BYTEINT: 'INT64',
  FLOAT: 'FLOAT64',
  BOOLEAN: 'BOOL',
  DECIMAL: 'NUMERIC',
  BIGDECIMAL: 'BIGNUMERIC',
  RECORD: 'STRUCT',
};

/** The base type of a field in Standard SQL: `NUMERIC` for `NUMERIC(10, 2)`, `INT64` for `INTEGER`, `ARRAY` for `ARRAY<STRING>`. */
export function baseType(type: string): string {
  const base = type.trim().toUpperCase().replace(/[(<].*$/s, '').trim();
  return STANDARD[base] ?? base;
}

const KINDS: Readonly<Record<string, ValueKind>> = {
  STRING: 'text',
  INT64: 'int',
  NUMERIC: 'decimal',
  BIGNUMERIC: 'decimal',
  FLOAT64: 'float',
  BOOL: 'bool',
  DATE: 'date',
  DATETIME: 'moment',
  TIMESTAMP: 'moment',
};

/** What a field of this type allows; null for a type with no one value to compare, which cannot be chosen. */
export function kindOf(type: string): ValueKind | null {
  return KINDS[baseType(type)] ?? null;
}

export function familyOf(kind: ValueKind): ValueFamily {
  if (kind === 'text' || kind === 'bool') return kind;
  return kind === 'date' || kind === 'moment' ? 'day' : 'number';
}

/** Why a field cannot be chosen: a list, a record, JSON or another type without one value to compare; null when it can. */
export type NotComparable = 'list' | 'record' | 'json' | 'other';

export function whyNotComparable(type: string): NotComparable | null {
  if (kindOf(type)) return null;
  const base = baseType(type);
  return base === 'ARRAY' ? 'list' : base === 'STRUCT' ? 'record' : base === 'JSON' ? 'json' : 'other';
}

/** Whether a field of this type takes the operator. */
export function allows(type: string, operator: Operator | ''): boolean {
  const kind = kindOf(type);
  return Boolean(kind && operator && ALLOWED[kind].includes(operator));
}

/** The field of a condition among the fields of the Resource; undefined when it is not one of them (OP-UX-164, DEC-UX-425). */
export function fieldOf(fields: readonly FilterField[], name: string): FilterField | undefined {
  return fields.find((field) => field.name === name);
}

// ----------------------------------------------------------------------------------------------------------------
// Values

const INT64 = { min: -(2n ** 63n), max: 2n ** 63n - 1n };
/** How many digits an exact decimal holds before and after its point, as BigQuery takes them in a parameter. */
const DIGITS: Readonly<Record<string, { whole: number; fraction: number }>> = {
  NUMERIC: { whole: 29, fraction: 9 },
  BIGNUMERIC: { whole: 38, fraction: 38 },
};

/** A number written with its digits, its sign and at most one point, without leading zeros or trailing zeros after it. */
function canonical(sign: string, whole: string, fraction: string): string {
  const digits = whole.replace(/^0+(?=\d)/, '');
  const rest = fraction.replace(/0+$/, '');
  const text = rest ? `${digits}.${rest}` : digits;
  return text === '0' ? '0' : `${sign}${text}`;
}

const isWhole = (value: unknown): value is string => typeof value === 'string' && /^-?(0|[1-9]\d*)$/.test(value) && value !== '-0';

/** Whether a value is one a field of this type can be compared with, in the form it is kept in. */
export function isValue(value: unknown, type: string): boolean {
  const kind = kindOf(type);
  switch (kind) {
    case 'text':
      return typeof value === 'string' && value !== '';
    case 'int':
      return isWhole(value) && BigInt(value) >= INT64.min && BigInt(value) <= INT64.max;
    case 'decimal': {
      if (typeof value !== 'string') return false;
      const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(value);
      if (!match) return false;
      const [, sign = '', whole = '', fraction = ''] = match;
      const limit = DIGITS[baseType(type)] ?? { whole: 29, fraction: 9 };
      return canonical(sign, whole, fraction) === value && whole.replace(/^0+(?=\d)/, '').length <= limit.whole && fraction.length <= limit.fraction;
    }
    case 'float':
      return typeof value === 'number' && Number.isFinite(value);
    case 'bool':
      return typeof value === 'boolean';
    case 'date':
    case 'moment':
      return typeof value === 'string' && isDay(value);
    default:
      return false;
  }
}

/**
 * A number typed where it stands, as it is kept (point 10 of OP-UX-157): a point or a comma as its decimal sign, without
 * a separator of thousands. Answers '' for nothing typed, and null for what is not a number of the type.
 */
export function parseNumber(text: string, type: string): string | number | null {
  let typed = text.trim();
  if (typed === '') return '';
  if (!typed.includes('.') && (typed.match(/,/g) ?? []).length === 1) typed = typed.replace(',', '.');
  const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(typed);
  if (!match) return null;
  const [, sign = '', whole = '', fraction = ''] = match;
  const kind = kindOf(type);
  if (kind === 'float') {
    const number = Number(typed);
    return Number.isFinite(number) ? (Object.is(number, -0) ? 0 : number) : null;
  }
  if (kind === 'int' && fraction !== '') return null;
  const value = canonical(sign, whole, fraction);
  return isValue(value, type) ? value : null;
}

/** A value as it is typed or shown again: its digits, its text, `true` or its day. */
export const valueText = (value: ConditionValue): string => String(value);

/** Compares two values of one type: below zero when the first is smaller. */
export function compareValues(a: ConditionValue, b: ConditionValue): number {
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  if (typeof a === 'string' && typeof b === 'string' && /^-?\d+(\.\d+)?$/.test(a) && /^-?\d+(\.\d+)?$/.test(b)) {
    const scaled = (text: string, scale: number) => {
      const [whole = '', fraction = ''] = text.replace('-', '').split('.');
      const digits = BigInt(`${whole}${fraction.padEnd(scale, '0')}`);
      return text.startsWith('-') ? -digits : digits;
    };
    const scale = Math.max(a.split('.')[1]?.length ?? 0, b.split('.')[1]?.length ?? 0);
    const difference = scaled(a, scale) - scaled(b, scale);
    return difference === 0n ? 0 : difference < 0n ? -1 : 1;
  }
  return String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0;
}

// ----------------------------------------------------------------------------------------------------------------
// What a condition still needs

/**
 * What a condition still needs or has wrong, the first in the order it reads (point 12 of OP-UX-157); null when it is
 * complete. `fieldGone` is a condition on a field that is no longer in the Resource: a Note in force that holds it is
 * removed by Data Hub at the next sync (DEC-UX-425).
 */
export type Problem =
  | 'chooseField'
  | 'fieldGone'
  | 'notComparable'
  | 'chooseOperator'
  | 'chooseBool'
  | 'giveValues'
  | 'giveValue'
  | 'giveEnds'
  | 'badValue'
  | 'endsReversed';

export function problemOf(condition: Condition, fields: readonly FilterField[]): Problem | null {
  if (!condition.field) return 'chooseField';
  const field = fieldOf(fields, condition.field);
  if (!field) return 'fieldGone';
  const kind = kindOf(field.type);
  if (!kind) return 'notComparable';
  if (!condition.operator || !ALLOWED[kind].includes(condition.operator)) return 'chooseOperator';
  const { arity } = OPERATOR[condition.operator];
  const values = condition.values;
  if (arity === 0) return null;
  if (kind === 'bool') return typeof values[0] === 'boolean' ? null : 'chooseBool';
  if (arity === 'list') {
    if (values.length === 0) return 'giveValues';
    return values.every((value) => isValue(value, field.type)) ? null : 'badValue';
  }
  const ends = Array.from({ length: arity }, (_, index) => values[index]);
  if (ends.some((value) => value === undefined || value === '')) return arity === 2 ? 'giveEnds' : 'giveValue';
  if (!ends.every((value) => isValue(value, field.type))) return 'badValue';
  const [from, to] = ends as [ConditionValue, ConditionValue];
  return arity === 2 && compareValues(from, to) > 0 ? 'endsReversed' : null;
}

/** Whether every condition is complete, so that what holds them can be saved: without a condition, every row. */
export const isComplete = (conditions: readonly Condition[], fields: readonly FilterField[]): boolean =>
  conditions.every((condition) => problemOf(condition, fields) === null);

// ----------------------------------------------------------------------------------------------------------------
// As it is kept

/** The conditions as they are kept: each its field, its operator and the values it takes, a list without doubles. */
export function stored(conditions: readonly Condition[]): Condition[] {
  return conditions.map(({ field, operator, values }) => {
    const arity = operator ? OPERATOR[operator].arity : 'list';
    const kept = arity === 0 ? [] : arity === 'list' ? [...new Set(values)] : values.slice(0, arity);
    return { field, operator, values: kept };
  });
}

/**
 * Reads conditions as they were kept or sent, by their shape alone: a list of objects with a field, an operator and a
 * list of values, each a text, a number or true or false. What they say is checked against the Resource with
 * `problemOf`. A string says what does not fit.
 */
export function parseStored(input: unknown): Condition[] | string {
  if (!Array.isArray(input)) return 'The conditions are a list.';
  const conditions: Condition[] = [];
  for (const raw of input) {
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return 'Each condition is an object.';
    const { field, operator, values, ...rest } = raw as Record<string, unknown>;
    const extra = Object.keys(rest)[0];
    if (extra) return `A condition has no ${extra}.`;
    if (typeof field !== 'string' || field === '') return 'The field of a condition is the name of a field.';
    if (typeof operator !== 'string' || !(OPERATORS as readonly string[]).includes(operator)) return `The operator of a condition is one of ${OPERATORS.join(', ')}.`;
    if (!Array.isArray(values) || !values.every((value) => ['string', 'number', 'boolean'].includes(typeof value))) {
      return 'The values of a condition are a list of texts, numbers or true or false.';
    }
    conditions.push({ field, operator: operator as Operator, values: values as ConditionValue[] });
  }
  return stored(conditions);
}

// ----------------------------------------------------------------------------------------------------------------
// The condition of a query

/** A value BigQuery fills in for an @name, sent apart from the SQL, as its REST API takes it. */
export interface QueryParameter {
  name: string;
  parameterType: { type: string; arrayType?: { type: string } };
  parameterValue: { value?: string; arrayValues?: { value: string }[] };
}

export interface QueryCondition {
  /** Each condition as SQL, its values as @names. */
  parts: string[];
  /** The conditions joined by and, each on a line of its own; `true` without a condition: every row. */
  sql: string;
  parameters: QueryParameter[];
}

/** The reserved keywords of GoogleSQL, which a name is quoted for. */
const RESERVED = new Set(
  `ALL AND ANY ARRAY AS ASC ASSERT_ROWS_MODIFIED AT BETWEEN BY CASE CAST COLLATE CONTAINS CREATE CROSS CUBE CURRENT DEFAULT
  DEFINE DESC DISTINCT ELSE END ENUM ESCAPE EXCEPT EXCLUDE EXISTS EXTRACT FALSE FETCH FOLLOWING FOR FROM FULL GROUP GROUPING
  GROUPS HASH HAVING IF IGNORE IN INNER INTERSECT INTERVAL INTO IS JOIN LATERAL LEFT LIKE LIMIT LOOKUP MERGE NATURAL NEW NO
  NOT NULL NULLS OF ON OR ORDER OUTER OVER PARTITION PRECEDING PROTO QUALIFY RANGE RECURSIVE RESPECT RIGHT ROLLUP ROWS
  SELECT SET SOME STRUCT TABLESAMPLE THEN TO TREAT TRUE UNBOUNDED UNION UNNEST USING WHEN WHERE WINDOW WITH WITHIN`.split(/\s+/),
);

/** A field as a query names it: as it is when it is a plain name, else quoted, so that no name can break the SQL. */
export function columnName(name: string): string {
  if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(name) && !RESERVED.has(name.toUpperCase())) return name;
  return `\`${name.replaceAll('\\', '\\\\').replaceAll('`', '\\`')}\``;
}

/** The comparisons as a query writes them. */
const SQL: Readonly<Record<'eq' | 'ne' | 'lt' | 'le' | 'gt' | 'ge', string>> = { eq: '=', ne: '!=', lt: '<', le: '<=', gt: '>', ge: '>=' };

/** The type of a parameter as a query writes it: `DATE`, or `ARRAY<STRING>` for a list. */
export const parameterTypeText = (parameter: QueryParameter): string =>
  parameter.parameterType.arrayType ? `ARRAY<${parameter.parameterType.arrayType.type}>` : parameter.parameterType.type;

/**
 * The conditions as the condition of a query for BigQuery, joined by and, with every value a named parameter (DEC-RC-38):
 * never a value in the SQL itself. A `DATETIME` or `TIMESTAMP` is compared on its day, a `TIMESTAMP` in Brussels time;
 * contains is upper and lower case alike; between includes both ends; is not and is none of leave out the rows without
 * a value, as SQL does. The parameters are named `@p1`, `@p2` and so on, or after another prefix, so that the condition
 * can stand next to others in one query. It takes complete conditions only: a condition that is not complete would
 * pick other rows than meant, so it throws.
 */
export function queryCondition(conditions: readonly Condition[], fields: readonly FilterField[], { prefix = 'p' }: { prefix?: string } = {}): QueryCondition {
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(prefix)) throw new Error(`A prefix of parameters is a name: ${prefix}`);
  const parameters: QueryParameter[] = [];
  const parameter = (type: string, value: ConditionValue): string => {
    const name = `${prefix}${parameters.length + 1}`;
    parameters.push({ name, parameterType: { type }, parameterValue: { value: valueText(value) } });
    return `@${name}`;
  };
  const list = (type: string, values: readonly ConditionValue[]): string => {
    const name = `${prefix}${parameters.length + 1}`;
    parameters.push({ name, parameterType: { type: 'ARRAY', arrayType: { type } }, parameterValue: { arrayValues: values.map((value) => ({ value: valueText(value) })) } });
    return `@${name}`;
  };
  const parts = conditions.map((condition) => {
    const problem = problemOf(condition, fields);
    if (problem) throw new Error(`The condition on ${condition.field || 'no field'} is not complete: ${problem}`);
    const field = fieldOf(fields, condition.field) as FilterField;
    const type = baseType(field.type);
    const kind = kindOf(field.type) as ValueKind;
    const operator = condition.operator as Operator;
    const column = columnName(field.name);
    const compared = type === 'TIMESTAMP' ? `date(${column}, '${TIME_ZONE}')` : type === 'DATETIME' ? `date(${column})` : column;
    const parameterType = familyOf(kind) === 'day' ? 'DATE' : type;
    const [first, second] = condition.values as [ConditionValue, ConditionValue];
    switch (operator) {
      case 'isNull':
        return `${column} is null`;
      case 'notNull':
        return `${column} is not null`;
      case 'between':
        return `${compared} between ${parameter(parameterType, first)} and ${parameter(parameterType, second)}`;
      case 'in':
        return `${compared} in unnest(${list(parameterType, [...new Set(condition.values)])})`;
      case 'notIn':
        return `${compared} not in unnest(${list(parameterType, [...new Set(condition.values)])})`;
      case 'contains':
        return `contains_substr(${column}, ${parameter('STRING', first)})`;
      default:
        return `${compared} ${SQL[operator]} ${parameter(parameterType, first)}`;
    }
  });
  return { parts, sql: parts.length ? parts.join('\n  and ') : 'true', parameters };
}
