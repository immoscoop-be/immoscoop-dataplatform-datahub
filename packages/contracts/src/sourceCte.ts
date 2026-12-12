import {
  type Form,
  type FieldSight,
  type GrantForm,
  type HashKind,
  type MaskPattern,
  type MeasureKind,
  type Rule,
  type Seen,
  type Sight,
  type TotalsSight,
  FORMS,
} from './clearance.js';
import { isDay } from './dates.js';
import {
  baseType,
  columnName,
  compareValues,
  type Condition,
  type ConditionValue,
  familyOf,
  fieldOf,
  type FilterField,
  kindOf,
  OPERATOR,
  OPERATORS,
  type Operator,
  parseNumber,
  type QueryParameter,
  queryCondition,
  TIME_ZONE,
} from './rowFilter.js';

/**
 * Source CTEs (FR-SR-79 to FR-SR-85, TR-SR-55): what a query asks of each of its Resources, whether whoever runs it may
 * have that, read from the conditions and never by counting rows (DEC-SR-52), and the SQL Data Hub writes for it before
 * the SQL of the query. Pure: the query service gives the Sight of the runner and the fields of the Resource.
 */

/**
 * The periods a Source CTE in totals groups a date field per, from the finest to the coarsest (DEC-SR-58). A line in
 * totals of a Clearance names none: a date field it lists is grouped as it is, or per any of these (DEC-UX-457).
 */
export const PERIODS = ['day', 'week', 'month'] as const;
export type Period = (typeof PERIODS)[number];

/** One field a Source CTE reads, in the form it asks: as is, masked or hashed (FR-SR-80). */
export interface FieldAsk {
  field: string;
  form: GrantForm;
}

/**
 * One measure of a Source CTE in totals, named for the SQL (FR-SR-82): of a field, or count rows, which needs no field
 * and no grant of one, as the smallest group is counted in rows anyway (DEC-SR-58).
 */
export type MeasureAsk = { field: string; measure: MeasureKind; as: string } | { measure: typeof COUNT_ROWS; as: string };

/** The measure that counts the rows of each group. */
export const COUNT_ROWS = 'countRows';

/**
 * One field a Source CTE in totals groups by (FR-SR-82, DEC-SR-58): as it is, or in a form as a field of rows is read
 * (FR-SR-80), or a date field per day, week or month, named for the SQL with `as`.
 */
export interface GroupAsk {
  field: string;
  /** The form it is grouped in; as it is when absent. A date field per a period is grouped as it is. */
  form?: GrantForm;
  /** A date field grouped per day, per week from a Monday, or per month (DEC-SR-58). */
  per?: Period;
  /** Its name in the SQL; the name of the field when absent. */
  as?: string;
}

/** What a query asks of one Resource. */
export interface SourceAsk {
  /** The name the SQL of the query reads it by. */
  name: string;
  resource: string;
  /**
   * Its Filter: the conditions joined by and; none is every row (FR-SR-81). A value may be a Parameter of the query or a
   * day counted from today, which query turns into the plain value of each run before it checks or writes anything
   * (DEC-SR-62, `resolveAsk`).
   */
  rows: readonly FilterCondition[];
  /** Rows: the fields it reads, each in its form. */
  fields: readonly FieldAsk[];
  /**
   * Whether its User chose its fields (DEC-SR-57): from the first time they tick a field or leave one out on the line of
   * its Resource, `fields` is their choice and is kept as it is. Until then, absent: `fields` follows the SQL.
   */
  chosen?: true;
  /**
   * Totals instead of rows: the fields it groups by and its measures (FR-SR-82). Its `fields` stay as they were, so that
   * going back to rows brings them back (DEC-UX-453).
   */
  totals?: { groupBy: readonly GroupAsk[]; measures: readonly MeasureAsk[] };
}

// ----------------------------------------------------------------------------------------------------------------
// The Filter of a Source CTE, with Parameters and days counted from today (FR-SR-81, DEC-SR-62)

/**
 * A value of a condition of the Filter that is no value yet (DEC-UX-445, DEC-SR-62): a Parameter of the query, named by
 * the @name its SQL gives it (`since_from` for the start of the period `@since`), or a day counted back from today, 90
 * days ago. Only the Filter of a Source CTE takes them: the Row filter of a Clearance, a Note or a scope never does.
 */
export type FilterRef = { parameter: string } | { daysAgo: number };

/** A value of a condition of the Filter: a plain value, as the Row filter keeps it, or a Parameter or a day counted from today. */
export type FilterValue = ConditionValue | FilterRef;

/** A condition of the Filter of a Source CTE: as a condition of the Row filter, its values perhaps Parameters or days counted from today. */
export interface FilterCondition {
  field: string;
  operator: Operator | '';
  values: FilterValue[];
}

/** A Source CTE with the plain values of one run in its Filter (DEC-SR-62): what the check and the SQL of a Source CTE read. */
export interface PlainAsk extends Omit<SourceAsk, 'rows'> {
  rows: readonly Condition[];
}

/** Whether a value of a condition is a Parameter or a day counted from today, rather than a plain value. */
export const isRef = (value: unknown): value is FilterRef => typeof value === 'object' && value !== null && !Array.isArray(value);

/** Whether a condition compares with a Parameter or a day counted from today. */
export const hasRef = (condition: Pick<FilterCondition, 'values'>): boolean => condition.values.some(isRef);

/** A value as one key, to tell two values of a list apart: a plain value as it is, `@name` and `90d` for the others. */
export const valueKey = (value: FilterValue): string =>
  isRef(value) ? ('parameter' in value ? `@${value.parameter}` : `${value.daysAgo}d`) : `${typeof value}:${String(value)}`;

/** The @names of the query that a Filter compares with, each once, in the order they stand. */
export function parametersIn(rows: readonly FilterCondition[]): string[] {
  return [...new Set(rows.flatMap((condition) => condition.values.flatMap((value) => (isRef(value) && 'parameter' in value ? [value.parameter] : []))))];
}

/** How many days back a day counted from today may be: a hundred years. */
export const MAX_DAYS_AGO = 36_500;
const PARAMETER_NAME = /^[A-Za-z_][A-Za-z0-9_]{0,63}$/;

/** The conditions of a Filter as they are kept: each its field, its operator and the values it takes, a list without doubles. */
export function storedFilter(conditions: readonly FilterCondition[]): FilterCondition[] {
  return conditions.map(({ field, operator, values }) => {
    const arity = operator ? OPERATOR[operator].arity : 'list';
    if (arity === 0) return { field, operator, values: [] };
    if (arity !== 'list') return { field, operator, values: values.slice(0, arity) };
    return { field, operator, values: [...new Map(values.map((value) => [valueKey(value), value])).values()] };
  });
}

/**
 * Reads the Filter of a Source CTE as it was kept or sent, by its shape alone, as `parseStored` reads the Row filter: a
 * list of conditions, each a field, an operator and a list of values, each a text, a number, true or false, a Parameter
 * `{ parameter }` by an @name or a day counted from today `{ daysAgo }`, a whole number of days. A Filter kept before
 * these two kinds of value reads as it was. Whether a Parameter is there, and what its value is, is told at each run
 * (`resolveAsk`). A string says what does not fit.
 */
export function parseFilter(input: unknown): FilterCondition[] | string {
  if (!Array.isArray(input)) return 'The conditions are a list.';
  const conditions: FilterCondition[] = [];
  for (const raw of input) {
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return 'Each condition is an object.';
    const { field, operator, values, ...rest } = raw as Record<string, unknown>;
    const extra = Object.keys(rest)[0];
    if (extra) return `A condition has no ${extra}.`;
    if (typeof field !== 'string' || field === '') return 'The field of a condition is the name of a field.';
    if (typeof operator !== 'string' || !(OPERATORS as readonly string[]).includes(operator)) return `The operator of a condition is one of ${OPERATORS.join(', ')}.`;
    if (!Array.isArray(values)) return 'The values of a condition are a list.';
    const kept: FilterValue[] = [];
    for (const value of values as unknown[]) {
      if (['string', 'number', 'boolean'].includes(typeof value)) {
        kept.push(value as ConditionValue);
        continue;
      }
      if (!isRef(value)) return 'Each value of a condition is a text, a number, true or false, { parameter } or { daysAgo }.';
      const keys = Object.keys(value);
      if (keys.length === 1 && 'parameter' in value) {
        if (typeof value.parameter !== 'string' || !PARAMETER_NAME.test(value.parameter)) return 'A Parameter in a condition is named by its @name, without the @.';
        kept.push({ parameter: value.parameter });
      } else if (keys.length === 1 && 'daysAgo' in value) {
        if (!Number.isInteger(value.daysAgo) || value.daysAgo < 0 || value.daysAgo > MAX_DAYS_AGO) return `A day counted from today is 0 to ${MAX_DAYS_AGO} days ago, a whole number.`;
        kept.push({ daysAgo: value.daysAgo });
      } else {
        return 'Each value of a condition is a text, a number, true or false, { parameter } or { daysAgo }.';
      }
    }
    conditions.push({ field, operator: operator as Operator, values: kept });
  }
  return storedFilter(conditions);
}

/** A Parameter of a query as query and the web app keep it (DEC-UX-71): what a Filter reads of it. */
export interface FilterParameter {
  name: string;
  kind: string;
  /** Its value, or for a period its start; a list for several values; true or false for yes or no. */
  value: string | boolean | readonly string[];
  /** The end of a period. */
  to?: string;
}

/** What one @name of a query holds for a run: a value, several values, or a function, which a Filter never takes (DEC-SR-62). */
export type ParameterHolds = { value: string | boolean } | { values: readonly string[] } | { function: string };

/**
 * Whether the value of a Parameter of this kind is an SQL function rather than a value of its kind, as query tells them
 * apart (DEC-LE-14): for a date or a period, anything that is not a day; for a number, anything that is not one; for a
 * text, a call such as `CONCAT('a', 'b')`.
 */
function isFunctionOf(kind: string, value: string): boolean {
  switch (kind) {
    case 'date':
    case 'period':
      return !isDay(value);
    case 'number':
      return !/^-?\d{1,19}$/.test(value);
    case 'decimal':
      return !/^-?\d{1,29}(?:\.\d{1,9})?$/.test(value);
    case 'text':
      return /^[A-Za-z_][A-Za-z0-9_.]*\(.*\)$/s.test(value);
    default:
      return false;
  }
}

/** What each @name of the Parameters of a query holds: a period gives `_from` and `_to`, as in the SQL. */
export function parameterHolds(parameters: readonly FilterParameter[]): Map<string, ParameterHolds> {
  const holds = new Map<string, ParameterHolds>();
  const one = (kind: string, value: string): ParameterHolds => (isFunctionOf(kind, value) ? { function: value } : { value });
  for (const parameter of parameters) {
    const { name, kind, value } = parameter;
    if (kind === 'period') {
      holds.set(`${name}_from`, one(kind, String(value)));
      holds.set(`${name}_to`, one(kind, parameter.to ?? ''));
    } else if (Array.isArray(value)) holds.set(name, { values: [...(value as readonly string[])] });
    else if (typeof value === 'boolean') holds.set(name, { value });
    else holds.set(name, one(kind, String(value)));
  }
  return holds;
}

/** The day a moment falls on in a time zone, as `YYYY-MM-DD`: today in Europe/Brussels, unless another zone is given. */
export function dayIn(moment: Date, timeZone: string = TIME_ZONE): string {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(moment);
  const part = (type: string) => parts.find((one) => one.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

/** The day so many days of the calendar before a day, `YYYY-MM-DD`: counted in days, never in hours, so a change of the clock counts for nothing. */
export function daysBefore(day: string, days: number): string {
  const [year, month, date] = day.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(year, month - 1, date - days)).toISOString().slice(0, 10);
}

/** What one run fills in for a Parameter and a day counted from today: its moment, and the Parameters of the query as they are for it. */
export interface FilterNow {
  /** When the run is: its day in Europe/Brussels is today. */
  now: Date;
  parameters: readonly FilterParameter[];
}

/**
 * Why a condition of the Filter cannot become a plain value for a run (DEC-SR-62): the query has no Parameter of that
 * @name (any more); its Parameter holds a function, which a Filter never takes; its value is not one the field compares
 * with, such as a text for a number; it holds several values where the condition takes one; or a day counted from today
 * is compared with a field that is no date.
 */
export type FilterProblem =
  | { problem: 'parameterGone'; field: string; parameter: string }
  | { problem: 'parameterFunction'; field: string; parameter: string }
  | { problem: 'parameterValue'; field: string; parameter: string }
  | { problem: 'parameterList'; field: string; parameter: string }
  | { problem: 'notADay'; field: string };

/**
 * The Filter with the plain values of one run (DEC-SR-62, FR-SR-81), so that the check of Clearance and the SQL Data
 * Hub writes stay as they are: a Parameter becomes its value now, in the form the field keeps a value in, and in is one
 * of or is none of its values when it holds several; a day counted from today becomes today in Europe/Brussels less its
 * days. A `DATETIME` and a `TIMESTAMP` are compared on their day, a `TIMESTAMP` in Brussels time, so that day counts from
 * its start in Europe/Brussels. A condition that cannot become plain is left out of `rows` and said in `problems`: a run
 * never goes on without it, only a view of what the line gives may.
 */
export function resolveFilter(rows: readonly FilterCondition[], fields: readonly FilterField[], { now, parameters }: FilterNow): { rows: Condition[]; problems: FilterProblem[] } {
  const holds = parameterHolds(parameters);
  const today = dayIn(now);
  const problems: FilterProblem[] = [];
  const resolved: Condition[] = [];
  for (const condition of rows) {
    if (!hasRef(condition)) {
      resolved.push({ field: condition.field, operator: condition.operator, values: condition.values as ConditionValue[] });
      continue;
    }
    const field = fieldOf(fields, condition.field);
    const kind = field ? kindOf(field.type) : null;
    const family = kind ? familyOf(kind) : null;
    const list = condition.operator !== '' && OPERATOR[condition.operator].arity === 'list';
    /** A value of a Parameter in the form the field keeps a value in; null when it is none of its type. */
    const asKept = (value: string | boolean): ConditionValue | null => {
      if (!field || !kind) return value;
      if (family === 'bool') return typeof value === 'boolean' ? value : null;
      if (typeof value === 'boolean') return null;
      if (family === 'number') {
        const number = parseNumber(value, field.type);
        return number === '' ? null : number;
      }
      if (family === 'day') return isDay(value) ? value : null;
      return value === '' ? null : value;
    };
    const values: ConditionValue[] = [];
    const before = problems.length;
    for (const value of condition.values) {
      if (!isRef(value)) {
        values.push(value);
        continue;
      }
      if ('daysAgo' in value) {
        if (field && family !== 'day') problems.push({ problem: 'notADay', field: condition.field });
        else values.push(daysBefore(today, value.daysAgo));
        continue;
      }
      const held = holds.get(value.parameter);
      const at = { field: condition.field, parameter: value.parameter };
      if (!held) problems.push({ problem: 'parameterGone', ...at });
      else if ('function' in held) problems.push({ problem: 'parameterFunction', ...at });
      else if ('values' in held && !list) problems.push({ problem: 'parameterList', ...at });
      else {
        const each = 'values' in held ? held.values.map(asKept) : [asKept(held.value)];
        if (each.some((one) => one === null)) problems.push({ problem: 'parameterValue', ...at });
        else values.push(...(each as ConditionValue[]));
      }
    }
    if (problems.length === before) resolved.push({ field: condition.field, operator: condition.operator, values: list ? [...new Map(values.map((one) => [valueKey(one), one])).values()] : values });
  }
  return { rows: resolved, problems };
}

/** A Source CTE with the plain values of one run in its Filter, and what keeps a condition of it from one (DEC-SR-62). */
export function resolveAsk(ask: SourceAsk, fields: readonly FilterField[], now: FilterNow): { ask: PlainAsk; problems: FilterProblem[] } {
  const { rows, problems } = resolveFilter(ask.rows, fields, now);
  return { ask: { ...ask, rows }, problems };
}

/** The name a group of a Source CTE in totals has in the SQL: its `as`, else the name of its field. */
export const groupName = (group: GroupAsk): string => group.as ?? group.field;

/** The form a group is asked in: as it is per a period, else its form, as it is by default. */
export const groupForm = (group: GroupAsk): GrantForm => (group.per ? 'view' : (group.form ?? 'view'));

/** Whether a measure is of a field, rather than count rows. */
export const ofField = (measure: MeasureAsk): measure is Extract<MeasureAsk, { field: string }> => measure.measure !== COUNT_ROWS;

/** The fields a Source CTE in totals reads: those it groups by and those it measures, each once; count rows reads none. */
export function totalsFields(totals: NonNullable<SourceAsk['totals']>): string[] {
  return [...new Set([...totals.groupBy.map((group) => group.field), ...totals.measures.filter(ofField).map((measure) => measure.field)])];
}

/** The fields a Source CTE reads: its fields for rows, else those of its totals. */
export const fieldsAsked = (ask: SourceAsk): string[] => (ask.totals ? totalsFields(ask.totals) : ask.fields.map((one) => one.field));

/** The form a Source CTE asks a field in: of its fields for rows, of its Group by in totals; null where it asks none. */
export function askedForm(ask: SourceAsk, field: string): GrantForm | null {
  if (!ask.totals) return ask.fields.find((one) => one.field === field)?.form ?? null;
  const group = ask.totals.groupBy.find((one) => one.field === field);
  return group ? groupForm(group) : null;
}

/** The Source CTE with a field asked in another form, as lowering it does (DEC-SR-53): a field of rows, or of Group by in totals. */
export function withFieldForm<Ask extends Pick<SourceAsk, 'fields' | 'totals'>>(ask: Ask, field: string, form: GrantForm): Ask {
  if (!ask.totals) return { ...ask, fields: ask.fields.map((one) => (one.field === field ? { ...one, form } : one)) };
  const groupBy = ask.totals.groupBy.map((one) => (one.field !== field || one.per ? one : form === 'view' ? withoutForm(one) : { ...one, form }));
  return { ...ask, totals: { ...ask.totals, groupBy } };
}

function withoutForm({ form: _form, ...group }: GroupAsk): GroupAsk {
  return group;
}

/**
 * Whether a line in totals allows the totals of a Source CTE as a whole (DEC-PL-23): each group on a field it lists, in
 * any form, a date as it is or per day, week or month, as a line names no period (DEC-SR-58, DEC-UX-457); each measure
 * of a field as it lists it, count rows always; and each field of its Filter among those it filters or groups on.
 */
export function lineAllows(line: TotalsSight, ask: Pick<SourceAsk, 'rows' | 'totals'>): boolean {
  if (!ask.totals) return false;
  return (
    ask.totals.groupBy.every((group) => line.groupBy.includes(group.field)) &&
    ask.totals.measures.every((measure) => !ofField(measure) || line.measures.some((allowed) => allowed.field === measure.field && allowed.measure === measure.measure)) &&
    ask.rows.every((condition) => line.filterOn.includes(condition.field) || line.groupBy.includes(condition.field))
  );
}

/** Why a Source CTE asks more than whoever runs it may have. */
export type AskProblem =
  /** A field it reads in a form more open than the runner gets on some row it reads; `gets` is the most closed of those. */
  | { problem: 'field'; field: string; asked: GrantForm; gets: Form }
  /** A field the runner does not have at all here: Not Offered, or not of this Resource. */
  | { problem: 'unknownField'; field: string }
  /** Totals that no line in totals of the runner allows, and whose fields they do not see as they are. */
  | { problem: 'totals' }
  /** A name that is not a plain name of SQL. */
  | { problem: 'name'; name: string };

/** Whether a query may read the Source CTE for this runner, and what Data Hub adds to it when it may. */
export interface AskCheck {
  runs: boolean;
  problems: AskProblem[];
  /**
   * The rows the runner sees at all, as alternatives each of conditions joined by and; empty when they see every row.
   * The Source CTE reads only these (DEC-SR-52): a fixed condition, from the Clearance.
   */
  seen: Condition[][];
  /** The smallest group of totals, from the line in totals that allows them; null for rows, or totals of fields seen as they are. */
  k: number | null;
}

const rank = (form: Form): number => FORMS.indexOf(form);
const PLAIN = /^[A-Za-z_][A-Za-z0-9_]*$/;

/** Whether a name is an SQL name, as a Source CTE, a group and a measure are named: a letter or _, then letters, digits or _. */
export const isSqlName = (name: string): boolean => PLAIN.test(name);

/**
 * The name a Source CTE gets in the SQL of a query, as a CTE Data Hub writes for a table: the last part of the Key of
 * its Resource, each character no SQL name has as `_`, and `t_` before one that does not start as one.
 */
export const cteName = (key: string): string => {
  const name = (key.split('.').at(-1) ?? 'resource').replace(/[^A-Za-z0-9_]/g, '_');
  return /^[A-Za-z_]/.test(name) ? name : `t_${name}`;
};

// ----------------------------------------------------------------------------------------------------------------
// Reading conditions: whether rows that meet some conditions surely, never or maybe meet others

export type Truth = 'always' | 'never' | 'maybe';

const same = (a: ConditionValue, b: ConditionValue): boolean => compareValues(a, b) === 0;
const within = (value: ConditionValue, list: readonly ConditionValue[]): boolean => list.some((one) => same(one, value));

/** The values a condition lets through when it names them one by one; null when it is a range or a test. */
function listed(condition: Condition): readonly ConditionValue[] | null {
  if (condition.operator === 'eq') return condition.values.slice(0, 1);
  if (condition.operator === 'in') return condition.values;
  return null;
}

/** Whether a value meets a condition, where that can be told from the condition alone; null when it cannot. */
function meets(value: ConditionValue, condition: Condition): boolean | null {
  const [first, second] = condition.values as [ConditionValue, ConditionValue];
  switch (condition.operator) {
    case 'eq':
      return same(value, first);
    case 'ne':
      return !same(value, first);
    case 'in':
      return within(value, condition.values);
    case 'notIn':
      return !within(value, condition.values);
    case 'lt':
      return compareValues(value, first) < 0;
    case 'le':
      return compareValues(value, first) <= 0;
    case 'gt':
      return compareValues(value, first) > 0;
    case 'ge':
      return compareValues(value, first) >= 0;
    case 'between':
      return compareValues(value, first) >= 0 && compareValues(value, second) <= 0;
    case 'notNull':
      return true;
    case 'isNull':
      return false;
    default:
      return null;
  }
}

/** How a condition `wanted` stands on every row that meets `given`, a condition on the same field. */
function oneOnOne(given: Condition, wanted: Condition): Truth {
  if (given.operator === wanted.operator && JSON.stringify(given.values) === JSON.stringify(wanted.values)) return 'always';
  if (given.operator === 'isNull') return wanted.operator === 'isNull' ? 'always' : 'never';
  if (wanted.operator === 'isNull') return given.operator === 'notNull' || listed(given) !== null || given.operator === 'between' ? 'never' : 'maybe';
  const values = listed(given);
  if (values !== null && values.length > 0) {
    const each = values.map((value) => meets(value, wanted));
    if (each.every((one) => one === true)) return 'always';
    if (each.every((one) => one === false)) return 'never';
    return 'maybe';
  }
  if (given.operator === 'between' && wanted.operator === 'between') {
    const [from, to] = given.values as [ConditionValue, ConditionValue];
    const [low, high] = wanted.values as [ConditionValue, ConditionValue];
    if (compareValues(from, low) >= 0 && compareValues(to, high) <= 0) return 'always';
    if (compareValues(to, low) < 0 || compareValues(from, high) > 0) return 'never';
  }
  // Every comparison but is none leaves out the rows without a value, as SQL does.
  if (wanted.operator === 'notNull') return 'always';
  return 'maybe';
}

/**
 * How the conditions `wanted`, joined by and, stand on every row that meets `given`: always when each is sure, never when
 * one cannot hold, else maybe. It reads only what the conditions say, so that it never claims more than they do.
 */
export function standsOn(given: readonly Condition[], wanted: readonly Condition[]): Truth {
  let result: Truth = 'always';
  for (const condition of wanted) {
    let here: Truth = 'maybe';
    for (const known of given) {
      if (known.field !== condition.field) continue;
      const truth = oneOnOne(known, condition);
      if (truth === 'never') return 'never';
      if (truth === 'always') here = 'always';
    }
    if (here === 'maybe') result = 'maybe';
  }
  return result;
}

// ----------------------------------------------------------------------------------------------------------------
// The check before a run

/**
 * The most closed form a field may have on a row that meets `given`: the most open grant sure to hold there, capped by
 * the most closed ceiling that may hold there. Without a grant sure to hold, a row may get nothing.
 */
export function worstForm(field: FieldSight, given: readonly Condition[]): Seen {
  let grant: Rule | undefined;
  let ceiling: Rule | undefined;
  for (const rule of field.rules) {
    const truth = standsOn(given, rule.rows);
    if (rule.kind === 'grant') {
      if (truth === 'always' && (!grant || rank(rule.form) < rank(grant.form))) grant = rule;
    } else if (truth !== 'never' && (!ceiling || rank(rule.form) > rank(ceiling.form))) {
      ceiling = rule;
    }
  }
  if (!grant) return { form: 'none', by: null };
  if (ceiling && rank(ceiling.form) > rank(grant.form)) return { form: ceiling.form, by: ceiling.by };
  return { form: grant.form, by: grant.by };
}

/** The rows the runner sees at all: every set of conditions a grant gives on; none when a grant gives on every row. */
export function seenRows(sight: Sight): Condition[][] {
  const alternatives = new Map<string, Condition[]>();
  for (const field of sight.fields) {
    for (const rule of field.rules) {
      if (rule.kind !== 'grant') continue;
      if (rule.rows.length === 0) return [];
      alternatives.set(JSON.stringify(rule.rows), [...rule.rows]);
    }
  }
  return [...alternatives.values()];
}

/**
 * The form a field has on every row a Source CTE with this Filter reads, for whoever the Sight is of, and the Clearance
 * that decides it (FR-SR-80): the most open form it may ask of that field. Each set of rows they see, with the Filter,
 * counts: a field holds its form on all of them when it holds it on each.
 */
export function formOnEveryRow(field: FieldSight, filter: readonly Condition[], sight: Sight): Seen {
  const seen = seenRows(sight);
  const parts = seen.length === 0 ? [filter] : seen.map((rows) => [...filter, ...rows]).filter((rows) => standsOn(filter, rows) !== 'never');
  const each = parts.map((rows) => worstForm(field, rows));
  return each.reduce<Seen>((acc, here) => (rank(here.form) > rank(acc.form) ? here : acc), each[0] ?? { form: 'none', by: null });
}

/**
 * Whether a Source CTE may run for whoever the Sight is of (FR-SR-83, DEC-SR-52): every field it reads in at least its
 * form, on every row it reads that they see at all; for totals, the fields they group by in at least their form and
 * those they measure as they are, as rows they may read, or else a line in totals that allows them as a whole (DEC-PL-23,
 * DEC-SR-58). A row they do not see at all is left out by a fixed condition, never by counting.
 */
export function checkAsk(ask: PlainAsk, sight: Sight): AskCheck {
  const problems: AskProblem[] = [];
  if (!PLAIN.test(ask.name)) problems.push({ problem: 'name', name: ask.name });
  const seen = seenRows(sight);
  const byName = new Map(sight.fields.map((field) => [field.field, field]));
  const worst = (field: FieldSight): Seen => formOnEveryRow(field, ask.rows, sight);
  const fieldSeen = (name: string): FieldSight | undefined => {
    const field = byName.get(name);
    if (!field || field.rules.length === 0) problems.push({ problem: 'unknownField', field: name });
    return field && field.rules.length > 0 ? field : undefined;
  };

  // The Filter reads its fields too: a condition on a field one does not have would tell its values.
  for (const condition of ask.rows) if (!byName.get(condition.field)?.rules.length) problems.push({ problem: 'unknownField', field: condition.field });

  if (!ask.totals) {
    for (const asked of ask.fields) {
      const field = fieldSeen(asked.field);
      if (!field) continue;
      const gets = worst(field);
      if (rank(gets.form) > rank(asked.form)) problems.push({ problem: 'field', field: asked.field, asked: asked.form, gets: gets.form });
    }
    return { runs: problems.length === 0, problems: unique(problems), seen, k: null };
  }

  const { groupBy, measures } = ask.totals;
  for (const group of groupBy) if (!PLAIN.test(groupName(group))) problems.push({ problem: 'name', name: groupName(group) });
  for (const measure of measures) if (!PLAIN.test(measure.as)) problems.push({ problem: 'name', name: measure.as });

  // Read as rows: each field it groups by in at least its form, each field it measures as it is, on every row it reads.
  // Totals of rows the runner may read tell nothing more than those rows would, so no smallest group holds.
  const asRows: AskProblem[] = [];
  const atLeast = (name: string, asked: GrantForm) => {
    const field = byName.get(name);
    if (!field || field.rules.length === 0) {
      asRows.push({ problem: 'unknownField', field: name });
      return;
    }
    const gets = worst(field);
    if (rank(gets.form) > rank(asked)) asRows.push({ problem: 'field', field: name, asked, gets: gets.form });
  };
  for (const group of groupBy) atLeast(group.field, groupForm(group));
  for (const measure of measures) if (ofField(measure)) atLeast(measure.field, 'view');
  // Counting rows alone reads no field: then some field must show on every row it reads, so that those rows are seen.
  const rowsSeen = totalsFields(ask.totals).length > 0 || sight.fields.some((field) => field.rules.length > 0 && rank(worst(field).form) <= rank('hashed'));
  if (asRows.length === 0 && rowsSeen) return { runs: problems.length === 0, problems: unique(problems), seen, k: null };

  // Else a line in totals of the runner that allows them as a whole, with its smallest group.
  const line = sight.totals.find((one) => lineAllows(one, ask));
  if (!line) {
    // Who holds a line in totals hears that none allows them; who reads rows, which field asks more than they get.
    if (sight.totals.length > 0 || asRows.length === 0) problems.push({ problem: 'totals' });
    else problems.push(...asRows);
    return { runs: false, problems: unique(problems), seen, k: null };
  }
  // The rows of the line in totals are the rows it counts: a fixed condition, as the rows seen are for rows.
  return { runs: problems.length === 0, problems: unique(problems), seen: line.rows.length > 0 ? [[...line.rows]] : [], k: line.k };
}

function unique(problems: AskProblem[]): AskProblem[] {
  const seen = new Set<string>();
  return problems.filter((problem) => {
    const key = JSON.stringify(problem);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

// ----------------------------------------------------------------------------------------------------------------
// The SQL of a Source CTE

/** How the fields of a Classification look masked or hashed (FR-PL-31). */
export interface ClassificationLook {
  name: string;
  mask: MaskPattern;
  hash: HashKind;
}

/**
 * The pseudo-columns of the partitioning of a table (DEC-SR-59 (3)): a table partitioned by the time its rows were
 * loaded has `_PARTITIONTIME`, and per day `_PARTITIONDATE` too. They tell when a row was loaded, never what it holds.
 */
export const PSEUDO_COLUMNS = { _PARTITIONTIME: 'TIMESTAMP', _PARTITIONDATE: 'DATE' } as const;
export type PseudoColumn = keyof typeof PSEUDO_COLUMNS;

const isPseudo = (name: string): name is PseudoColumn => Object.hasOwn(PSEUDO_COLUMNS, name.toUpperCase());

/** Whether a name is a pseudo-column of the partitioning of a table, in any case. */
export const isPseudoColumn = (name: string): boolean => isPseudo(name);

/**
 * The pseudo-columns a table has, from its partitioning as Data Hub knows it, `{ field, unit }`: a table partitioned on
 * `_PARTITIONTIME` or `_PARTITIONDATE` was partitioned by the time its rows were loaded; `_PARTITIONDATE` only per day,
 * the unit when none is said. Any other partitioning has none.
 */
export function pseudoColumnsOf(partition: { field: string; unit: string | null } | null | undefined): PseudoColumn[] {
  if (!partition || !isPseudo(partition.field)) return [];
  const unit = partition.unit?.toLowerCase() ?? 'day';
  return unit === 'day' ? ['_PARTITIONTIME', '_PARTITIONDATE'] : ['_PARTITIONTIME'];
}

export interface WriteInput {
  /** With the plain values of its run in its Filter (DEC-SR-62). */
  ask: PlainAsk;
  sight: Sight;
  /** The table it reads in BigQuery, as `project.dataset.table`. */
  key: string;
  /**
   * The pseudo-columns of its table it reads besides its fields, each as it is, whatever the Clearance, as they tell
   * when a row was loaded (DEC-SR-59 (3)); only for rows. Never a column left out of its fields.
   */
  pseudo?: readonly string[];
  /** The fields of the Resource with their types, for the conditions. */
  fields: readonly FilterField[];
  classifications: readonly ClassificationLook[];
  /** The Collection of the Resource: an own hash matches only within it (DEC-PL-19). */
  collection: string;
  /** Names the parameters of this Source CTE apart from those of the others in one query. */
  prefix: string;
}

export interface WrittenCte {
  /** `name AS (...)`, for after `WITH`. */
  sql: string;
  parameters: QueryParameter[];
  /** Whether it hashes, and so needs the key of the hashes as `@clearance_hash_key`. */
  hashes: boolean;
}

/** The parameter that carries the key of the hashes; never a value in the SQL itself. */
export const HASH_KEY_PARAMETER = 'clearance_hash_key';

const DOTS = (count: number): string => `'${'•'.repeat(count)}'`;

/** A field masked as its Classification says, a fixed number of dots so that its length does not show (FR-PL-31). */
export function maskSql(column: string, mask: MaskPattern): string {
  const text = `cast(${column} as string)`;
  const domain = `regexp_extract(${text}, r'(@[^@]*)$')`;
  switch (mask) {
    case 'everything':
      return `if(${column} is null, null, ${DOTS(4)})`;
    case 'firstLetter':
      return `if(${column} is null, null, concat(left(${text}, 1), ${DOTS(3)}))`;
    case 'lastTwo':
      return `if(${column} is null, null, if(length(${text}) <= 2, ${DOTS(4)}, concat(${DOTS(2)}, right(${text}, 2))))`;
    case 'firstLetterAndDomain':
      return `if(${column} is null, null, if(${domain} is null, ${DOTS(4)}, concat(left(${text}, 1), ${DOTS(2)}, ${domain})))`;
    case 'domainOnly':
      return `if(${column} is null, null, if(${domain} is null, ${DOTS(4)}, concat(${DOTS(3)}, ${domain})))`;
  }
}

/**
 * A field hashed as its Classification says (DEC-PL-19): with the key of the hashes, which never shows, so that a value
 * cannot be found back by hashing guesses; an own hash also with its Collection, so that it matches only within it.
 */
export function hashSql(column: string, hash: HashKind, collectionParameter: string): string {
  const text = `cast(${column} as string)`;
  const salted = hash === 'own' ? `concat(@${HASH_KEY_PARAMETER}, ':', @${collectionParameter}, ':', ${text})` : `concat(@${HASH_KEY_PARAMETER}, ':', ${text})`;
  return `if(${column} is null, null, to_hex(sha256(${salted})))`;
}

const MEASURE_SQL: Readonly<Record<MeasureKind, (column: string) => string>> = {
  count: (column) => `count(${column})`,
  countDistinct: (column) => `count(distinct ${column})`,
  sum: (column) => `sum(${column})`,
  average: (column) => `avg(${column})`,
};

/** A measure as SQL, without its name: count rows counts the rows of the group. */
export const measureSql = (measure: MeasureAsk): string => (ofField(measure) ? MEASURE_SQL[measure.measure](columnName(measure.field)) : 'count(*)');

/**
 * A date field per a period, as SQL (DEC-SR-58): the day it falls on, a moment in Brussels as the Row filter reads it,
 * then the Monday of its week or the first day of its month, as BigQuery's `date_trunc`; a `DATE` comes out. Throws for
 * a field that is no date.
 */
export function periodSql(column: string, type: string, per: Period): string {
  const base = baseType(type);
  const day = base === 'TIMESTAMP' ? `date(${column}, '${TIME_ZONE}')` : base === 'DATETIME' ? `date(${column})` : base === 'DATE' ? column : null;
  if (day === null) throw new Error(`Only a date is grouped per ${per}: ${column} is ${type}`);
  if (per === 'day') return day;
  return per === 'week' ? `date_trunc(${day}, week(monday))` : `date_trunc(${day}, month)`;
}

/** Whether a field of this type is a date, which a Source CTE in totals may group per day, week or month. */
export const isDate = (type: string | null | undefined): boolean => ['DATE', 'DATETIME', 'TIMESTAMP'].includes(baseType(type ?? ''));

/** The table it reads, quoted for BigQuery; only a Key of plain names. */
function tableSql(key: string): string {
  if (!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_]+\.[A-Za-z0-9_$-]+$/.test(key)) throw new Error(`Not the Key of a table: ${key}`);
  return `\`${key}\``;
}

/**
 * The SQL of a Source CTE for whoever the Sight is of (FR-SR-79, FR-SR-85): its fields, each in the form it asks, or its
 * totals with groups under the smallest group left out; its Filter; and the rows they do not see at all left out. It
 * writes only a Source CTE that `checkAsk` lets run, so that what runs is always the whole answer; otherwise it throws.
 * Every value is a parameter.
 */
export function writeSourceCte({ ask, sight, key, pseudo = [], fields, classifications, collection, prefix }: WriteInput): WrittenCte {
  const check = checkAsk(ask, sight);
  if (!check.runs) throw new Error(`The Source CTE ${ask.name} asks more than its runner sees: ${JSON.stringify(check.problems)}`);
  if (!PLAIN.test(prefix)) throw new Error(`A prefix of parameters is a name: ${prefix}`);
  // Only a pseudo-column of the partitioning of a table: never a column left out of the fields (DEC-SR-59 (3)).
  const unknown = pseudo.find((name) => !isPseudo(name));
  if (unknown !== undefined) throw new Error(`Not a pseudo-column of the partitioning of a table: ${unknown}`);
  const parameters: QueryParameter[] = [];
  const filter = queryCondition(ask.rows, fields, { prefix: `${prefix}_f` });
  parameters.push(...filter.parameters);
  const where = ask.rows.length > 0 ? [filter.sql] : [];
  if (check.seen.length > 0) {
    const alternatives = check.seen.map((rows, index) => {
      const condition = queryCondition(rows, fields, { prefix: `${prefix}_s${index + 1}_` });
      parameters.push(...condition.parameters);
      return `(${condition.parts.join(' and ')})`;
    });
    where.push(alternatives.length === 1 ? (alternatives[0] as string) : `(${alternatives.join(' or ')})`);
  }
  const looks = new Map(classifications.map((one) => [one.name, one]));
  const classificationOf = new Map(sight.fields.map((field) => [field.field, field.classification]));
  const collectionParameter = `${prefix}_collection`;
  let hashes = false;
  /** A field in the form it is asked: as it is, masked as its Classification says, or hashed with the key of the hashes. */
  const inForm = (field: string, form: GrantForm, name: string): string => {
    const column = columnName(field);
    if (form === 'view') return column === name ? column : `${column} as ${name}`;
    const look = looks.get(classificationOf.get(field) ?? '') ?? { mask: 'everything' as const, hash: 'own' as const };
    if (form === 'masked') return `${maskSql(column, look.mask)} as ${name}`;
    hashes = true;
    return `${hashSql(column, look.hash, collectionParameter)} as ${name}`;
  };
  let select: string[];
  let tail = '';
  if (!ask.totals) {
    // The pseudo-columns it reads come as they are, after its fields, each once, under their own names (DEC-SR-59 (3)).
    const loaded = [...new Set(pseudo.map((name) => name.toUpperCase()))].filter((name) => !ask.fields.some((asked) => asked.field.toUpperCase() === name));
    select = [...ask.fields.map((asked) => inForm(asked.field, asked.form, columnName(asked.field))), ...loaded];
  } else {
    const types = new Map(fields.map((field) => [field.name, field.type]));
    const groups = ask.totals.groupBy.map((group) => {
      const name = columnName(groupName(group));
      if (!group.per) return inForm(group.field, groupForm(group), name);
      return `${periodSql(columnName(group.field), types.get(group.field) ?? '', group.per)} as ${name}`;
    });
    select = [...groups, ...ask.totals.measures.map((one) => `${measureSql(one)} as ${columnName(one.as)}`)];
    // By their place: a group is a field, a form of it or its period, which its name in the SQL may not tell.
    tail = `${groups.length > 0 ? `\n  group by ${groups.map((_, index) => index + 1).join(', ')}` : ''}${check.k !== null ? `\n  having count(*) >= ${check.k}` : ''}`;
  }
  if (select.length === 0) throw new Error(`The Source CTE ${ask.name} reads nothing`);
  if (hashes) parameters.push({ name: collectionParameter, parameterType: { type: 'STRING' }, parameterValue: { value: collection } });
  const body = `select\n    ${select.join(',\n    ')}\n  from ${tableSql(key)}${where.length > 0 ? `\n  where ${where.join('\n    and ')}` : ''}${tail}`;
  return { sql: `${ask.name} as (\n  ${body}\n)`, parameters, hashes };
}
