import {
  anyValueOf,
  type DataHubReading,
  type EdaField,
  IMPOSSIBLE_LIMITS,
  type ImpossibleResult,
  type ImpossibleRule,
  type ImpossibleWhere,
  impossibleDefaults,
  RULE_KINDS,
  RULES_BY_KIND,
  type RuleCondition,
  type RuleFieldKind,
  type RuleKind,
  ruleKindOf,
  type ValueRows,
} from '@datahub/contracts/eda';
import type { EdaSource } from '../catalogue.js';
import { binnedSql, binsOf, choiceOf } from './distribution.js';
import { indexed, listed, type Outcome, type ProbeContext, type ProbeSetting, type RunnableProbe } from './probe.js';
import {
  AnswerMismatch,
  comparedOf,
  conditionKind,
  conditionOf,
  countOf,
  dayLiteral,
  everyPartition,
  fieldOf,
  heading,
  isDay,
  isText,
  jsonOf,
  numberLiteral,
  numberOf,
  onlyRow,
  quote,
  textLiteral,
  whereOf,
} from './sql.js';
import { periodSql, unitOf } from './volume.js';

/**
 * Impossible values (FR-ED-25, TR-ED-15): set on every Key Field that is not mapped to an Entity, and any other field
 * added; a mapped field is left to Relationships hold (DEC-ED-31, DEC-ED-53). Each field has its rules: those Data Hub
 * fills in from its type and role (DEC-ED-28) and those the Owner gives, each with an optional condition on another
 * field (DEC-ED-49); no rule of one's own in SQL (DEC-ED-48). A field without a rule is not covered: a run waits for
 * it (DEC-ED-30). One scan of the rows counts, per field and per rule, the rows that break it.
 */

/** A field holds at most this many rules, and the rule only these values at most this many values. */
export const MAX_RULES = 20;
export const MAX_VALUES = 1000;

/** The rules of a field, as kept. */
export function rulesOf(params: Record<string, unknown>, field: string): ImpossibleRule[] {
  const rules = (params.rules as Record<string, ImpossibleRule[]> | undefined)?.[field];
  return Array.isArray(rules) ? rules : [];
}

/** A rule in words, as a sentence and a comment of SQL say it: "not zero, unless lead_source is 'partner'". */
export function ruleInWords(rule: ImpossibleRule): string {
  const what = ((): string => {
    switch (rule.kind) {
      case 'notInFuture':
        return 'not in the future';
      case 'monday':
        return 'a Monday';
      case 'notBefore':
        return `not before ${rule.day}`;
      case 'notNegative':
        return 'not negative';
      case 'notBelow':
        return `not below ${rule.number}`;
      case 'notAbove':
        return `not above ${rule.number}`;
      case 'notZero':
        return 'not zero';
      case 'wholeNumber':
        return 'a whole number';
      case 'onlyValues':
        return `only ${listed(rule.values.map((value) => JSON.stringify(value)))}`;
      case 'anyValue':
        return `any value can be true: ${JSON.stringify(rule.why)}`;
    }
  })();
  if (!rule.condition) return what;
  const value = typeof rule.condition.value === 'string' ? JSON.stringify(rule.condition.value) : String(rule.condition.value);
  return `${what}, ${rule.condition.kind === 'unless' ? 'unless' : 'only when'} ${rule.condition.field} is ${value}`;
}

// ----------------------------------------------------------------------------------------------------------------
// Its parameters: the rules per field

/** Whether a value fits the kind of the field a condition is on: a text, a number, a day, or true or false. */
function fitsKind(kind: ReturnType<typeof conditionKind>, value: unknown): boolean {
  if (kind === 'text') return isText(value);
  if (kind === 'number') return typeof value === 'number' && Number.isFinite(value);
  if (kind === 'date') return isDay(value);
  if (kind === 'boolean') return typeof value === 'boolean';
  return false;
}

/** A condition from a request, or a string that says what does not fit. */
function conditionFrom(given: unknown, source: EdaSource, field: string): RuleCondition | string {
  if (typeof given !== 'object' || given === null || Array.isArray(given)) return 'A condition is { kind, field, value }.';
  const { kind, field: on, value, ...rest } = given as Record<string, unknown>;
  const extra = Object.keys(rest)[0];
  if (extra !== undefined) return `A condition has no ${extra}.`;
  if (kind !== 'unless' && kind !== 'onlyWhen') return 'The kind of a condition is unless or onlyWhen.';
  if (typeof on !== 'string') return 'The field of a condition is the name of a field.';
  const target = source.resource.fields.find((candidate) => candidate.name === on);
  if (!target) return `${on} is no field of this Resource.`;
  if (on === field) return `A rule of ${field} has its condition on another field.`;
  const kindOn = conditionKind(target.dataType);
  if (kindOn === 'other') return `${on} is neither a text, a number, a date nor true or false: a condition cannot be on it.`;
  if (!fitsKind(kindOn, value)) {
    return `The value of a condition on ${on} is ${kindOn === 'text' ? 'a text' : kindOn === 'number' ? 'a number' : kindOn === 'date' ? 'a day, YYYY-MM-DD' : 'true or false'}.`;
  }
  return { kind, field: on, value: value as string | number | boolean };
}

/** A rule from a request, for a field of this kind, or a string that says what does not fit. */
function ruleFrom(given: unknown, source: EdaSource, field: EdaField, kind: RuleFieldKind): ImpossibleRule | string {
  if (typeof given !== 'object' || given === null || Array.isArray(given)) return 'A rule is { kind, by, … }.';
  const { kind: ruleKind, by, condition, day, number, values, why, ...rest } = given as Record<string, unknown>;
  const extra = Object.keys(rest)[0];
  if (extra !== undefined) return `A rule has no ${extra}.`;
  if (typeof ruleKind !== 'string' || !(RULE_KINDS as readonly string[]).includes(ruleKind)) return `The kind of a rule is one of ${RULE_KINDS.join(', ')}.`;
  const rk = ruleKind as RuleKind;
  if (!RULES_BY_KIND[kind].includes(rk)) return `${field.name} is ${kind === 'other' ? 'neither a date, a number nor a text' : `a ${kind}`}: its rules are ${RULES_BY_KIND[kind].join(', ')}.`;
  if (by !== 'dataHub' && by !== 'owner') return 'The by of a rule is dataHub or owner.';
  // Data Hub gives only the rules it fills in for this field (DEC-ED-28): any other is the Owner's.
  if (by === 'dataHub' && !impossibleDefaults(field).some((one) => one.kind === rk)) return `Data Hub does not give ${field.name} the rule ${rk}: it is the Owner's (DEC-ED-28).`;
  const cond = condition === undefined ? undefined : conditionFrom(condition, source, field.name);
  if (typeof cond === 'string') return cond;
  const base = { by, ...(cond ? { condition: cond } : {}) } as const;
  const none = (name: string, value: unknown) => (value === undefined ? null : `The rule ${rk} has no ${name}.`);
  switch (rk) {
    case 'notBefore':
      if (!isDay(day)) return 'The rule notBefore has a day, YYYY-MM-DD.';
      return none('number', number) ?? none('values', values) ?? none('why', why) ?? { ...base, kind: rk, day };
    case 'notBelow':
    case 'notAbove':
      if (typeof number !== 'number' || !Number.isFinite(number)) return `The rule ${rk} has a number.`;
      return none('day', day) ?? none('values', values) ?? none('why', why) ?? { ...base, kind: rk, number };
    case 'onlyValues': {
      if (!Array.isArray(values) || values.length === 0 || values.length > MAX_VALUES || !values.every(isText)) return `The rule onlyValues has values, a list of 1 to ${MAX_VALUES} texts.`;
      return none('day', day) ?? none('number', number) ?? none('why', why) ?? { ...base, kind: rk, values: [...new Set(values as string[])] };
    }
    case 'anyValue': {
      // The Owner's alone, with a why on one line (DEC-ED-57); it breaks nothing, so a condition would limit nothing.
      if (cond) return 'The rule anyValue has no condition: no row breaks it.';
      const said = typeof why === 'string' ? why.replace(/\s+/g, ' ').trim() : '';
      if (said === '' || said.length > IMPOSSIBLE_LIMITS.why) return `The rule anyValue has a why, a text of 1 to ${IMPOSSIBLE_LIMITS.why} characters.`;
      return none('day', day) ?? none('number', number) ?? none('values', values) ?? { by: 'owner', kind: rk, why: said };
    }
    default:
      return none('day', day) ?? none('number', number) ?? none('values', values) ?? none('why', why) ?? { ...base, kind: rk };
  }
}

/**
 * Its parameters (FR-ED-25): `{ rules: { <field>: [rule, …] } }`, for the fields it is set on. A field the request
 * gives no rules for keeps those the EDA holds for it, or gets those Data Hub fills in. A field mapped to an Entity is
 * left to Relationships hold (DEC-ED-31). A field that is neither a date, a number nor a text can hold only Any value
 * can be true, which is the only rule of the field that holds it (DEC-ED-57).
 */
export function impossibleParams(given: Record<string, unknown>, source: EdaSource, fields: string[], kept?: Record<string, unknown>): Record<string, unknown> | string {
  const { rules, ...rest } = given;
  const unknown = Object.keys(rest)[0];
  if (unknown !== undefined) return `Impossible values has no parameter ${unknown}.`;
  if (rules !== undefined && (typeof rules !== 'object' || rules === null || Array.isArray(rules))) return 'rules is { <field>: [rule, …] }.';
  const asked = (rules ?? {}) as Record<string, unknown>;
  const outside = Object.keys(asked).find((name) => !fields.includes(name));
  if (outside !== undefined) return `${outside} is not a field Impossible values is set on: set it on the field first.`;
  const out: Record<string, ImpossibleRule[]> = {};
  for (const name of fields) {
    const field = fieldOf(source, name);
    if (field.mapped) return `${name} is mapped to an Entity: Relationships hold checks its values (DEC-ED-31).`;
    const kind = ruleKindOf(field);
    const list = asked[name];
    if (list === undefined) {
      const held = kept ? rulesOf(kept, name) : [];
      out[name] = held.length > 0 ? held : impossibleDefaults(field);
      continue;
    }
    if (!Array.isArray(list) || list.length > MAX_RULES) return `The rules of ${name} are a list of at most ${MAX_RULES} rules.`;
    const parsed: ImpossibleRule[] = [];
    for (const one of list) {
      const rule = ruleFrom(one, source, field, kind);
      if (typeof rule === 'string') return `${name}: ${rule}`;
      parsed.push(rule);
    }
    if (anyValueOf(parsed) && parsed.length > 1) return `${name}: the rule anyValue is the only rule of its field: no other rule limits it beside it.`;
    out[name] = parsed;
  }
  return { rules: out };
}

/** Its parameters without the rules of a field taken out of it (DEC-ED-40). */
export function impossibleParamsWithout(params: Record<string, unknown>, field: string): Record<string, unknown> {
  const rules = { ...((params.rules as Record<string, ImpossibleRule[]> | undefined) ?? {}) };
  delete rules[field];
  return { ...params, rules };
}

/** The fields it is set on without a rule: a run waits for them (DEC-ED-30). */
export function impossibleWaitsFor({ fields, params }: ProbeSetting): string[] {
  return fields.filter((name) => rulesOf(params, name).length === 0);
}

// ----------------------------------------------------------------------------------------------------------------
// Its SQL: one scan, aggregates only (TR-ED-03)

/** Where a value of a field breaks a rule, its condition aside: a row without a value never breaks one. */
function brokenBy(rule: ImpossibleRule, field: EdaField, today: string): string {
  const kind = conditionKind(field.dataType);
  const value = comparedOf(field, kind === 'date' ? 'date' : kind);
  const column = quote(field.name);
  switch (rule.kind) {
    case 'notInFuture':
      return `${value} > ${dayLiteral(today)}`;
    case 'monday':
      // BigQuery counts the days of the week from Sunday, 1: a Monday is 2.
      return `extract(dayofweek from ${value}) != 2`;
    case 'notBefore':
      return `${value} < ${dayLiteral(rule.day)}`;
    case 'notNegative':
      return `${column} < 0`;
    case 'notBelow':
      return `${column} < ${numberLiteral(rule.number)}`;
    case 'notAbove':
      return `${column} > ${numberLiteral(rule.number)}`;
    case 'notZero':
      return `${column} = 0`;
    case 'wholeNumber':
      return `${column} != trunc(${column})`;
    case 'onlyValues':
      return `${column} not in (${rule.values.map(textLiteral).join(', ')})`;
    case 'anyValue':
      return 'false';
  }
}

/**
 * Where a row breaks a rule (DEC-ED-49): it has a value, the value breaks the rule, and its condition does not leave
 * the row out; `unless` leaves out the rows where the other field is the value, `onlyWhen` all the others.
 */
export function breaksSql(rule: ImpossibleRule, field: EdaField, source: EdaSource, today: string): string {
  const parts = [`${quote(field.name)} is not null`, `(${brokenBy(rule, field, today)})`];
  if (rule.condition) {
    const equals = `coalesce(${conditionOf({ kind: 'equals', field: rule.condition.field, value: rule.condition.value }, source)}, false)`;
    parts.push(rule.condition.kind === 'unless' ? `not ${equals}` : equals);
  }
  return `(${parts.join(' and ')})`;
}

/** A value of a field as text, as a result names it: a date as its day. */
function asText(field: EdaField): string {
  const kind = conditionKind(field.dataType);
  return `cast(${comparedOf(field, kind === 'date' ? 'date' : kind)} as string)`;
}

/** The roles of the date that says when a row is, in this order: where the rows that break a rule lie in time. */
const TIME_ROLES = ['period', 'happenedAt', 'occurredAt', 'asOf'] as const;
/** The roles of a number that tells how much, not where a row lies. */
const COUNTING_ROLES = new Set(['addsUp', 'uniqueCount', 'measure']);

/**
 * What says where the rows that break a rule of a field lie (TR-ED-15): the other Key Fields of the Resource, those that
 * add up or count left out, as they tell how much and not where, and those that cannot be written as text; and the date
 * of its time role, unless that is the field itself, whose values then say it.
 */
export function placesOf(source: EdaSource, name: string): { fields: EdaField[]; date: EdaField | null } {
  const timed = TIME_ROLES.map((role) => source.resource.fields.find((field) => field.role === role && conditionKind(field.dataType) === 'date')).find((field) => field !== undefined) ?? null;
  const date = timed && timed.name !== name ? timed : null;
  const fields = source.resource.fields.filter(
    (field) => field.keyField && field.name !== name && field.name !== timed?.name && !COUNTING_ROLES.has(field.role ?? '') && conditionKind(field.dataType) !== 'other',
  );
  return { fields, date };
}

/** The fields `eda_base` carries on: those it is set on, and what says where their breaking rows lie. */
function readFields(context: ProbeContext): string[] {
  const { source, fields, params } = context;
  const read = new Set<string>(fields);
  for (const name of fields) {
    if (anyValueOf(rulesOf(params, name))) continue;
    const places = placesOf(source, name);
    for (const field of places.fields) read.add(field.name);
    if (places.date) read.add(places.date.name);
  }
  return source.resource.fields.filter((field) => read.has(field.name)).map((field) => field.name);
}

/** Where a row breaks any rule of a field, as SQL on the table. */
function anyBreak(context: ProbeContext, name: string): string {
  const { source, params, today } = context;
  const field = fieldOf(source, name);
  const breaks = rulesOf(params, name).map((rule) => breaksSql(rule, field, source, today));
  return breaks.length > 0 ? breaks.join(' or ') : 'false';
}

/** The column of `eda_base` that says whether a row breaks any rule of the field it is set on at this place. */
const breaksOf = (index: number) => `eda_breaks_${index}`;

/** The counts of one field, in the one row of `eda_counts`. */
function countsOf(context: ProbeContext, name: string, index: number): string[] {
  const { source, params, today } = context;
  const field = fieldOf(source, name);
  const rules = rulesOf(params, name);
  const column = quote(name);
  if (anyValueOf(rules)) return [`countif(${column} is not null) as filled_${index}`];
  const breaks = rules.map((rule) => breaksSql(rule, field, source, today));
  const any = breaksOf(index);
  const kind = ruleKindOf(field);
  const byKind =
    kind === 'date'
      ? [`cast(min(${comparedOf(field, 'date')}) as string) as first_${index}`, `cast(max(${comparedOf(field, 'date')}) as string) as last_${index}`]
      : kind === 'number'
        ? [`min(${column}) as lowest_${index}`, `approx_quantiles(${column}, 2)[safe_offset(1)] as median_${index}`, `max(${column}) as highest_${index}`]
        : kind === 'text'
          ? [`count(distinct ${column}) as values_${index}`, `to_json_string(approx_top_count(${column}, ${IMPOSSIBLE_LIMITS.found + 1})) as top_${index}`]
          : [];
  // Where the rows that break a rule lie: the first and last day of the date of its time role on them, and per other
  // Key Field the value they all hold, when none of them is empty and its lowest is its highest.
  const places = placesOf(source, name);
  const when = places.date ? comparedOf(places.date, 'date') : null;
  const shared = places.fields.map((other, place) => {
    const value = `if(${any}, ${asText(other)}, null)`;
    return `if(countif(${any} and ${quote(other.name)} is null) = 0 and min(${value}) = max(${value}), min(${value}), null) as shared_${index}_${place}`;
  });
  return [
    `countif(${column} is not null) as filled_${index}`,
    `countif(${any}) as broken_${index}`,
    ...breaks.map((sql, place) => `countif(${sql}) as rule_${index}_${place}`),
    `to_json_string(approx_top_count(if(${any}, ${asText(field)}, null), ${IMPOSSIBLE_LIMITS.breaking + 1})) as breaking_${index}`,
    ...byKind,
    ...(when ? [`cast(min(if(${any}, ${when}, null)) as string) as where_first_${index}`, `cast(max(if(${any}, ${when}, null)) as string) as where_last_${index}`] : []),
    ...shared,
  ];
}

/** What one field adds beside the counts: its rows per period or per bin, and the combinations where its breaking rows lie. */
function besidesOf(context: ProbeContext, name: string, index: number): string[] {
  const { source, params } = context;
  if (anyValueOf(rulesOf(params, name))) return [];
  const field = fieldOf(source, name);
  const kind = ruleKindOf(field);
  const out: string[] = [];
  if (kind === 'date') {
    const period = periodSql(source, name);
    out.push(`(
    select to_json_string(array_agg(struct(format_date('%F', eda_period) as start, eda_rows as count) order by eda_period desc limit ${IMPOSSIBLE_LIMITS.periods}))
    from (select ${period} as eda_period, count(*) as eda_rows from eda_base where ${period} is not null group by 1)
  ) as periods_${index}`);
  }
  if (kind === 'number') {
    out.push(
      `(select width from bounded where field_index = ${index}) as width_${index}`,
      `(select start from bounded where field_index = ${index}) as start_${index}`,
      `(select tail_from from bounded where field_index = ${index}) as tail_from_${index}`,
      `(select bins from per_field where field_index = ${index}) as bins_${index}`,
    );
  }
  const places = placesOf(source, name);
  const keys = places.fields.map((other, place) => `${asText(other)} as k_${place}`);
  const day = places.date ? [`cast(${comparedOf(places.date, 'date')} as string) as eda_day`] : [];
  const grouped = [`${asText(field)} as eda_value`, ...keys, ...day];
  const struct = ['eda_value as value', ...places.fields.map((_, place) => `k_${place}`), places.date ? 'eda_day as day' : 'cast(null as string) as day', 'eda_rows as count'];
  out.push(`(
    select to_json_string(array_agg(struct(${struct.join(', ')}) order by eda_rows desc, eda_value limit ${IMPOSSIBLE_LIMITS.where}))
    from (select ${grouped.join(', ')}, count(*) as eda_rows from eda_base where ${breaksOf(index)} group by ${grouped.map((_, place) => place + 1).join(', ')})
  ) as where_${index}`);
  return out;
}

/**
 * One statement of aggregates over the rows it runs on, `eda_base`, the fields it reads of them and per field whether a
 * row breaks one of its rules: in one row the rows,
 * and per field the rows with a value, per rule the rows that break it, the rows that break any, the values that break a
 * rule most, and by its kind its first and last day, its lowest, median and highest, or how many values it holds and
 * the 20 on the most rows; beside them, a date its rows per period and a number its rows per bin, as Volume over time
 * and Distribution of numbers count them, and where the rows that break a rule lie. A field that holds Any value can be
 * true breaks nothing: only its rows with a value are counted (DEC-ED-57). Only aggregates leave BigQuery.
 */
export function impossibleSql(context: ProbeContext): string {
  const { source, fields, params } = context;
  const numbers = fields.flatMap((name, index) => (ruleKindOf(fieldOf(source, name)) === 'number' && !anyValueOf(rulesOf(params, name)) ? [{ name, index }] : []));
  const binned = numbers.length
    ? `,
eda_numbers as (
  select eda_value.field_index, eda_value.v
  from eda_base
  cross join unnest([
    ${numbers.map(({ name, index }) => `struct(${index} as field_index, cast(${quote(name)} as float64) as v)`).join(',\n    ')}
  ]) as eda_value
),
${binnedSql('eda_numbers', numbers.map(({ index }) => choiceOf(index, null, null)))}`
    : '';
  const besides = fields.flatMap((name, index) => besidesOf(context, name, index));
  // Per row whether it breaks a rule of a field, so that every count and where they lie read the same rows.
  const flags = fields.flatMap((name, index) => (anyValueOf(rulesOf(params, name)) ? [] : [`(${anyBreak(context, name)}) as ${breaksOf(index)}`]));
  return `${heading('impossibleValues', source)}
with eda_base as (
  select
    ${[...readFields(context).map(quote), ...flags].join(',\n    ')}
  from ${quote(source.fullName)}${whereOf(context, [], '  ')}
),
eda_counts as (
  select
    count(*) as row_count,
    ${fields.flatMap((name, index) => countsOf(context, name, index)).join(',\n    ')}
  from eda_base
)${binned}
select
  eda_counts.*${besides.map((one) => `,\n  ${one}`).join('')}
from eda_counts`;
}

/** A list of values with their rows as `approx_top_count` gives it, without the one for the rows without a value. */
function valueRowsOf(value: unknown, most: number): ValueRows[] {
  const listed = jsonOf(value) ?? [];
  if (!Array.isArray(listed)) throw new AnswerMismatch('the values of Impossible values are no list');
  return listed
    .filter((entry: { value?: unknown } | null) => entry?.value !== null && entry?.value !== undefined)
    .map((entry: { value?: unknown; count?: unknown }) => {
      if (typeof entry.value !== 'string' && typeof entry.value !== 'number') throw new AnswerMismatch('a value of Impossible values is no text');
      return { value: String(entry.value), rows: countOf(entry.count) };
    })
    .slice(0, most);
}

/** A text of an answer, or null: a day, a value. */
const textOf = (value: unknown): string | null => (value === null || value === undefined ? null : String(value));

/** The periods of a date as its answer gives them, with rows, in order. */
function periodsOf(value: unknown): { start: string; rows: number }[] {
  const listed = jsonOf(value) ?? [];
  if (!Array.isArray(listed)) throw new AnswerMismatch('the periods of Impossible values are no list');
  return (listed as { start?: unknown; count?: unknown }[])
    .map((entry) => {
      const start = textOf(entry.start)?.slice(0, 10) ?? '';
      if (!isDay(start)) throw new AnswerMismatch('a period of Impossible values has no day');
      return { start, rows: countOf(entry.count) };
    })
    .sort((a, b) => a.start.localeCompare(b.start));
}

/** A date as its answer gives it: its first and last day, its periods with rows, and how many start after today. */
function datesFrom(row: Record<string, unknown>, index: number, unit: 'day' | 'week', today: string): NonNullable<ImpossibleResult['dates']> {
  const periods = periodsOf(row[`periods_${index}`]);
  return { first: textOf(row[`first_${index}`]), last: textOf(row[`last_${index}`]), unit, periods, after: periods.filter((period) => period.start > today).length };
}

/** Where the rows that break a rule of a field lie, as its answer gives it (TR-ED-15). */
function whereFrom(row: Record<string, unknown>, source: EdaSource, name: string, index: number): ImpossibleWhere {
  const places = placesOf(source, name);
  const listed = jsonOf(row[`where_${index}`]) ?? [];
  if (!Array.isArray(listed)) throw new AnswerMismatch('where the rows of Impossible values lie is no list');
  const combinations = (listed as Record<string, unknown>[]).slice(0, IMPOSSIBLE_LIMITS.where).map((entry) => ({
    value: textOf(entry.value) ?? '',
    keys: places.fields.map((_, place) => textOf(entry[`k_${place}`])),
    day: textOf(entry.day)?.slice(0, 10) ?? null,
    rows: countOf(entry.count),
  }));
  const day = (value: unknown) => textOf(value)?.slice(0, 10) ?? null;
  return {
    fields: places.fields.map((field) => field.name),
    date: places.date?.name ?? null,
    combinations,
    first: places.date ? day(row[`where_first_${index}`]) : null,
    last: places.date ? day(row[`where_last_${index}`]) : null,
    shared: places.fields.flatMap((field, place) => {
      const value = textOf(row[`shared_${index}_${place}`]);
      return value === null ? [] : [{ field: field.name, value }];
    }),
  };
}

/**
 * Its answer, one row, as a result per field: the rows that break each rule, those that break any, the values that
 * break a rule most and where they lie, and by its kind what it holds and how it spreads. Expected when no row breaks a
 * rule; look at this otherwise, as an impossible value is wrong for certain (FR-ED-25).
 */
export function impossibleResults(rows: readonly Record<string, unknown>[], context: ProbeContext): Outcome[] {
  const { source, fields, params } = context;
  const row = onlyRow(rows);
  return fields.map((name, index) => {
    const field = fieldOf(source, name);
    const kind = ruleKindOf(field);
    const rules = rulesOf(params, name);
    // Any value can be true: no rule limits the field, and its result says only that (DEC-ED-57).
    if (anyValueOf(rules)) {
      const free: ImpossibleResult = {
        kind,
        rows: countOf(row.row_count),
        filled: countOf(row[`filled_${index}`]),
        broken: 0,
        rules: rules.map((rule) => ({ rule, broken: 0 })),
        breaking: [],
        dates: null,
        numbers: null,
        texts: null,
        where: null,
        role: field.role ?? null,
      };
      return { subject: name, data: free, reading: 'expected' };
    }
    const broken = countOf(row[`broken_${index}`]);
    const data: ImpossibleResult = {
      kind,
      rows: countOf(row.row_count),
      filled: countOf(row[`filled_${index}`]),
      broken,
      rules: rules.map((rule, place) => ({ rule, broken: countOf(row[`rule_${index}_${place}`]) })),
      breaking: valueRowsOf(row[`breaking_${index}`], IMPOSSIBLE_LIMITS.breaking),
      dates: kind === 'date' ? datesFrom(row, index, unitOf(source, name), context.today) : null,
      numbers:
        kind === 'number'
          ? {
              lowest: numberOf(row[`lowest_${index}`]),
              median: numberOf(row[`median_${index}`]),
              highest: numberOf(row[`highest_${index}`]),
              ...binsOf({ width: row[`width_${index}`], start: row[`start_${index}`], tailFrom: row[`tail_from_${index}`], bins: row[`bins_${index}`] }, name),
            }
          : null,
      texts: kind === 'text' ? { values: countOf(row[`values_${index}`]), top: valueRowsOf(row[`top_${index}`], IMPOSSIBLE_LIMITS.found) } : null,
      where: broken > 0 ? whereFrom(row, source, name, index) : null,
      role: field.role ?? null,
    };
    const reading: DataHubReading = data.broken === 0 ? 'expected' : 'look';
    return { subject: name, data, reading };
  });
}

/** The rows it read: its one row counts them all, `eda_base` (DEC-UX-426). */
export function impossibleRowsRead(rows: readonly Record<string, unknown>[]): number {
  return countOf(onlyRow(rows).row_count);
}

/** Its settings in words (DEC-ED-44): the rules of each field, as they were when it ran. */
export function impossibleSettings({ fields, params }: ProbeContext): string {
  return fields.map((name) => `${name}: ${rulesOf(params, name).map(ruleInWords).join('; ') || 'no rule'}`).join(' · ');
}

/** What the columns of where the rows that break a rule of a field lie hold (DEC-ED-44). */
function whereLegend(source: EdaSource, name: string, index: number): string[] {
  const places = placesOf(source, name);
  const by = [...places.fields.map((field) => field.name), ...(places.date ? [places.date.name] : [])];
  return [
    `where_${index}: the ${IMPOSSIBLE_LIMITS.where} combinations on the most rows that break a rule of ${name}, of its value${by.length ? ` and ${listed(by)}` : ''}, as JSON`,
    ...(places.date ? [`where_first_${index}, where_last_${index}: the first and the last day of ${places.date.name} on them`] : []),
    ...places.fields.map((field, place) => `shared_${index}_${place}: the value of ${field.name} on all of them, when they hold one`),
  ];
}

/** What each column of its answer holds: one row, per field its counts, per rule the rows that break it (DEC-ED-44). */
export function impossibleLegend({ source, fields, params }: ProbeContext): string[] {
  return [
    'row_count: the rows it reads',
    `per field, ${indexed(fields)}:`,
    ...fields.flatMap((name, index) => {
      const rules = rulesOf(params, name);
      const kind = ruleKindOf(fieldOf(source, name));
      const free = anyValueOf(rules);
      if (free) return [`filled_${index}: the rows where ${name} has a value; no rule limits it: ${ruleInWords(free)}`];
      return [
        `filled_${index}: the rows where ${name} has a value; broken_${index}: those that break any of its rules`,
        ...rules.map((rule, place) => `rule_${index}_${place}: the rows that break the rule of ${name}: ${ruleInWords(rule)}`),
        `breaking_${index}: the values of ${name} that break a rule on the most rows, as JSON`,
        ...(kind === 'date'
          ? [
              `first_${index}, last_${index}: the first and the last day of ${name}`,
              `periods_${index}: the rows of ${name} per ${unitOf(source, name)}, the latest ${IMPOSSIBLE_LIMITS.periods} with rows, as JSON`,
            ]
          : []),
        ...(kind === 'number'
          ? [
              `lowest_${index}, median_${index}, highest_${index}: the lowest, the median and the highest of ${name}`,
              `width_${index}, start_${index}, tail_from_${index}: the width of a bin of ${name}, where the first bin starts and where the tail starts; bins_${index}: the rows per bin, as JSON; bin -1 is the tail`,
            ]
          : []),
        ...(kind === 'text' ? [`values_${index}: how many values ${name} holds; top_${index}: those on the most rows, as JSON`] : []),
        ...whereLegend(source, name, index),
      ];
    }),
  ];
}

/**
 * The values of a text with their rows, the 50 on the most rows, how many more, and the rows with a value (TR-ED-15):
 * what the window of a rule offers for only these values. It reads the whole table, every partition.
 */
export function valuesSql(source: EdaSource, name: string): string {
  const column = quote(fieldOf(source, name).name);
  const partition = everyPartition(source);
  return `${heading('impossibleValues', source)}
with counted as (
  select ${column} as v, count(*) as n
  from ${quote(source.fullName)}
  where ${[`${column} is not null`, ...(partition ? [partition] : [])].join('\n    and ')}
  group by 1
)
select
  to_json_string(array_agg(struct(v as value, n as count) order by n desc, v limit ${IMPOSSIBLE_LIMITS.values})) as top,
  count(*) as value_count,
  coalesce(sum(n), 0) as filled
from counted`;
}

/** Its answer, one row: the values with their rows, how many more, and the rows with a value. */
export function valuesResult(rows: readonly Record<string, unknown>[]): { values: ValueRows[]; more: number; filled: number } {
  const row = onlyRow(rows);
  const values = valueRowsOf(row.top, IMPOSSIBLE_LIMITS.values);
  return { values, more: Math.max(0, countOf(row.value_count) - values.length), filled: countOf(row.filled) };
}

export const impossibleValues: RunnableProbe = {
  key: 'impossibleValues',
  params: impossibleParams,
  mergesKept: true,
  waitsFor: impossibleWaitsFor,
  paramsWithout: impossibleParamsWithout,
  sql: impossibleSql,
  results: impossibleResults,
  rowsRead: impossibleRowsRead,
  settings: impossibleSettings,
  legend: impossibleLegend,
};
