import {
  ALLOWED,
  baseType,
  type Condition,
  type ConditionValue,
  familyOf,
  fieldOf,
  type FilterField,
  kindOf,
  type NotComparable,
  OPERATOR,
  type Operator,
  type Problem,
  parameterTypeText,
  problemOf,
  queryCondition,
  type ValueFamily,
} from '@datahub/contracts/row-filter';
import { type FilterCondition, type FilterRef, type FilterValue, isRef } from '@datahub/contracts/source-cte';
import { currentLanguage, t } from '../foundations/texts.svelte.js';
import { fullDay } from '../foundations/when.js';

/**
 * The Row filter in words (DEC-UX-422, point 13 of OP-UX-157): a condition read back as a sentence, as a short chip and
 * as the condition of a query. The words come from the translation files, a template per operator and per kind of
 * value, so that each language puts the field, the operator and the value in its own order; the names and values go
 * in as they are, never translated.
 */

/** A piece of what is read back: words, a name or a value as a name, the "and" between conditions, or a symbol. */
export type ReadPart = { readonly text: string } | { readonly name: string } | { readonly strong: string } | { readonly symbol: string };

const LOCALES = { nl: 'nl-BE', en: 'en-GB' } as const;

/**
 * The keys of a text per kind of value, `any` for every kind without its own: is, but is on for a day. The keys stand
 * here in full, never built, so that each is found where it is used.
 */
type ByFamily = Partial<Record<ValueFamily | 'any', string>>;

/** The key for a kind of value: its own, or the one of every kind. A key the table lacks reads as the symbol. */
const keyFor = (keys: ByFamily, family: ValueFamily): string | undefined => keys[family] ?? keys.any;

/** How each operator reads in the line. Less and more have no words for a text or a true or false, which never has them. */
const WORDS: Readonly<Record<Operator, ByFamily>> = {
  eq: { any: 'rowFilter.op.eq', day: 'rowFilter.op.eq.day' },
  ne: { any: 'rowFilter.op.ne', day: 'rowFilter.op.ne.day' },
  lt: { number: 'rowFilter.op.lt.number', day: 'rowFilter.op.lt.day' },
  le: { number: 'rowFilter.op.le.number', day: 'rowFilter.op.le.day' },
  gt: { number: 'rowFilter.op.gt.number', day: 'rowFilter.op.gt.day' },
  ge: { number: 'rowFilter.op.ge.number', day: 'rowFilter.op.ge.day' },
  between: { number: 'rowFilter.op.between.number', day: 'rowFilter.op.between.day' },
  in: { any: 'rowFilter.op.in' },
  notIn: { any: 'rowFilter.op.notIn' },
  contains: { any: 'rowFilter.op.contains' },
  isNull: { any: 'rowFilter.op.isNull' },
  notNull: { any: 'rowFilter.op.notNull' },
};

/** The word between the two ends of between. */
const JOIN: ByFamily = { number: 'rowFilter.op.between.number.join', day: 'rowFilter.op.between.day.join' };

/** Each condition read back as a sentence, a template per operator and kind of value. */
const READ: Readonly<Record<Operator, ByFamily>> = {
  eq: { any: 'rowFilter.read.eq', day: 'rowFilter.read.eq.day' },
  ne: { any: 'rowFilter.read.ne', day: 'rowFilter.read.ne.day' },
  lt: { number: 'rowFilter.read.lt.number', day: 'rowFilter.read.lt.day' },
  le: { number: 'rowFilter.read.le.number', day: 'rowFilter.read.le.day' },
  gt: { number: 'rowFilter.read.gt.number', day: 'rowFilter.read.gt.day' },
  ge: { number: 'rowFilter.read.ge.number', day: 'rowFilter.read.ge.day' },
  between: { number: 'rowFilter.read.between.number', day: 'rowFilter.read.between.day' },
  in: { any: 'rowFilter.read.in' },
  notIn: { any: 'rowFilter.read.notIn' },
  contains: { any: 'rowFilter.read.contains' },
  isNull: { any: 'rowFilter.read.isNull' },
  notNull: { any: 'rowFilter.read.notNull' },
};

/** What there is to know of an operator besides leaving out the rows without a value. */
const HINT: Readonly<Partial<Record<Operator, string>>> = {
  between: 'rowFilter.hint.between',
  contains: 'rowFilter.hint.contains',
  isNull: 'rowFilter.hint.isNull',
  notNull: 'rowFilter.hint.notNull',
};

/** Why a field cannot be chosen, in its list. */
const WHY: Readonly<Record<NotComparable, string>> = {
  list: 'rowFilter.why.list',
  record: 'rowFilter.why.record',
  json: 'rowFilter.why.json',
  other: 'rowFilter.why.other',
};

/** Why a field cannot be chosen: a list, a record or JSON has no one value to compare. */
export const whyText = (why: NotComparable): string => t(WHY[why]);

/** How an operator reads in the line, in the words of its kind of value: is before, is at least, is from. */
export function operatorWords(operator: Operator, family: ValueFamily): string {
  const key = keyFor(WORDS[operator], family);
  return key ? t(key) : OPERATOR[operator].symbol;
}

/** The word between the two ends of between: and, or until for a day. */
export function joinWord(family: ValueFamily): string {
  const key = keyFor(JOIN, family);
  return key ? t(key) : '–';
}

/** How an operator reads in its list: its words, and for between both ends, "is from … until …". */
export function operatorPhrase(operator: Operator, family: ValueFamily): string {
  return OPERATOR[operator].arity === 2 ? t('rowFilter.op.ends', { head: operatorWords(operator, family), join: joinWord(family) }) : operatorWords(operator, family);
}

/** What there is to know of an operator, under it in its list. */
export function operatorHint(operator: Operator): string | null {
  if (OPERATOR[operator].nullsOut) return t('rowFilter.hint.nullsOut');
  const key = HINT[operator];
  return key ? t(key) : null;
}

/** What the ⓘ of a condition says: that is not and is none of leave the rows without a value out, or that a moment is compared on its day. */
export function infoOf(operator: Operator, field: FilterField): string {
  if (OPERATOR[operator].nullsOut) return t('rowFilter.info.nullsOut', { field: field.name });
  if (kindOf(field.type) === 'moment' && OPERATOR[operator].arity !== 0) {
    return t(baseType(field.type) === 'TIMESTAMP' ? 'rowFilter.info.dayBrussels' : 'rowFilter.info.day', { field: field.name });
  }
  return '';
}

/** A value as it is shown: a day as Data Hub writes it, 2 Mar 2026; anything else as it is. */
export const shownValue = (value: ConditionValue, family: ValueFamily): string => (family === 'day' ? fullDay(String(value), currentLanguage()) : String(value));

/**
 * A value of the Filter of a Source CTE that is no value yet, as it reads (DEC-UX-445, DEC-SR-62): a Parameter by its
 * @name, a day counted from today as "90 days ago".
 */
export const refText = (ref: FilterRef): string => ('parameter' in ref ? `@${ref.parameter}` : t('rowFilter.daysAgo', { count: ref.daysAgo }));

/** What a Parameter or a day counted from today is, for a screen reader and on a hover. */
export const refLabel = (ref: FilterRef): string =>
  'parameter' in ref ? t('rowFilter.parameter.label', { name: ref.parameter }) : t('rowFilter.daysAgo.label', { days: refText(ref) });

/** The sentence of a key in pieces, each value of `named` coming back as the pieces given for it. */
function pieces(key: string, named: Readonly<Record<string, readonly ReadPart[]>>): ReadPart[] {
  const entries = Object.entries(named);
  const marked = Object.fromEntries(entries.map(([name], index) => [name, `\u0001${index}\u0002`]));
  return t(key, marked)
    .split(/\u0001(\d+)\u0002/)
    .flatMap((piece, index): ReadPart[] => (index % 2 === 1 ? [...(entries[Number(piece)]?.[1] ?? [])] : piece === '' ? [] : [{ text: piece }]));
}

const joined = (groups: readonly (readonly ReadPart[])[], between: readonly ReadPart[]): ReadPart[] =>
  groups.flatMap((group, index) => (index === 0 ? [...group] : [...between, ...group]));

/** A condition that cannot be read yet: its field, or none, and the rest still to come. */
const unread = (condition: Pick<Condition, 'field'>): ReadPart[] => [{ name: condition.field || '…' }, { text: ' …' }];

/**
 * One condition in words: "`week_start` is from 2 Mar 2026 until 15 Mar 2026", the day of a moment named so; a Parameter
 * by its @name and a day counted from today as "90 days ago" (DEC-SR-62).
 */
export function conditionParts(condition: Condition | FilterCondition, fields: readonly FilterField[]): ReadPart[] {
  const field = fieldOf(fields, condition.field);
  const kind = field ? kindOf(field.type) : null;
  const operator = condition.operator;
  if (!field || !kind || !operator || !ALLOWED[kind].includes(operator)) return unread(condition);
  const family = familyOf(kind);
  const value = (one: FilterValue | undefined): ReadPart[] =>
    one === undefined || one === ''
      ? [{ text: '…' }]
      : isRef(one)
        ? 'parameter' in one
          ? [{ name: refText(one) }]
          : [{ text: refText(one) }]
        : family === 'day'
          ? [{ text: shownValue(one, family) }]
          : [{ name: String(one) }];
  const name: ReadPart[] = kind === 'moment' ? pieces('rowFilter.read.dayOf', { field: [{ name: field.name }] }) : [{ name: field.name }];
  const key = keyFor(READ[operator], family);
  if (!key) return unread(condition);
  const [first, second] = condition.values;
  switch (OPERATOR[operator].arity) {
    case 0:
      return pieces(key, { field: name });
    case 2:
      return pieces(key, { field: name, from: value(first), to: value(second) });
    case 'list':
      return pieces(key, { field: name, values: condition.values.length ? joined(condition.values.map(value), [{ text: ', ' }]) : [{ text: '…' }] });
    default:
      return pieces(key, { field: name, value: value(first) });
  }
}

/** The conditions in words: "the rows where … and …", or "every row" without a condition. */
export function sentenceParts(conditions: readonly (Condition | FilterCondition)[], fields: readonly FilterField[]): ReadPart[] {
  if (conditions.length === 0) return [{ text: t('rowFilter.read.every') }];
  const and: ReadPart[] = [{ text: ' ' }, { strong: t('rowFilter.read.and') }, { text: ' ' }];
  return pieces('rowFilter.read.rows', { conditions: joined(conditions.map((condition) => conditionParts(condition, fields)), and) });
}

/** What is read back, as plain text, for a title or a screen reader. */
export const plainText = (parts: readonly ReadPart[]): string =>
  parts.map((part) => ('text' in part ? part.text : 'name' in part ? part.name : 'strong' in part ? part.strong : part.symbol)).join('');

/** A short chip of a condition, for a row of a table: its field, with the calendar for a day, and the rest with its symbol. */
export interface ChipView {
  readonly day: boolean;
  readonly field: string;
  readonly rest: readonly ReadPart[];
  /** The condition in words, on hover. */
  readonly title: string;
}

/** Two days as a period, as short as the language writes it: 2–15 Mar 2026. */
function dayRange(from: ConditionValue | undefined, to: ConditionValue | undefined): string {
  const language = currentLanguage();
  if (typeof from !== 'string' || typeof to !== 'string' || !from || !to) {
    return `${from ? shownValue(from, 'day') : '…'} – ${to ? shownValue(to, 'day') : '…'}`;
  }
  const format = new Intl.DateTimeFormat(LOCALES[language], { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  return format.formatRange(Date.parse(`${from}T00:00:00Z`), Date.parse(`${to}T00:00:00Z`));
}

export function chipOf(condition: Condition, fields: readonly FilterField[]): ChipView {
  const title = plainText(conditionParts(condition, fields));
  const field = fieldOf(fields, condition.field);
  const kind = field ? kindOf(field.type) : null;
  const operator = condition.operator;
  if (!field || !kind || !operator || !ALLOWED[kind].includes(operator)) return { day: false, field: condition.field || '…', rest: [], title };
  const family = familyOf(kind);
  const value = (one: ConditionValue | undefined): ReadPart =>
    one === undefined || one === '' ? { text: '…' } : family === 'day' ? { text: shownValue(one, family) } : { name: String(one) };
  const { symbol, arity } = OPERATOR[operator];
  const [first, second] = condition.values;
  let rest: ReadPart[];
  if (arity === 0) rest = [{ symbol }];
  else if (arity === 2) rest = family === 'day' ? [{ text: dayRange(first, second) }] : [value(first), { text: '–' }, value(second)];
  else if (arity === 'list') {
    const shown = condition.values.slice(0, 3).map(value);
    const more = condition.values.length - shown.length;
    rest = [{ symbol }, { text: ' ' }, ...(shown.length ? joined(shown.map((one) => [one]), [{ text: ', ' }]) : [{ text: '…' }]), ...(more > 0 ? [{ text: ` +${more}` }] : [])];
  } else rest = [{ symbol }, { text: ' ' }, value(first)];
  return { day: family === 'day', field: field.name, rest, title };
}

/** A line of the condition of a query as it is shown: the SQL, or a comment with a parameter and its value. */
export interface QueryLine {
  readonly text: string;
  readonly comment: boolean;
}

/**
 * The complete conditions as the condition of a query, for whoever wants to see it: `where` and the conditions, then a
 * comment line per parameter with its type and value. A condition still to complete has no SQL yet.
 */
export function queryLines(conditions: readonly Condition[], fields: readonly FilterField[]): QueryLine[] {
  const query = queryCondition(
    conditions.filter((condition) => problemOf(condition, fields) === null),
    fields,
  );
  const shown = (type: string, value: string) => (type === 'STRING' ? JSON.stringify(value) : value);
  return [
    ...`where ${query.sql}`.split('\n').map((text) => ({ text, comment: false })),
    ...query.parameters.map((parameter) => {
      const { parameterType, parameterValue } = parameter;
      const value = parameterType.arrayType
        ? `[${(parameterValue.arrayValues ?? []).map((one) => shown(parameterType.arrayType?.type ?? '', one.value)).join(', ')}]`
        : (parameterValue.value ?? '');
      return { text: `-- @${parameter.name} ${parameterTypeText(parameter)} = ${value}`, comment: true };
    }),
  ];
}

/** The problems of the Row filter, besides those of a kept condition: a value typed in a list but not added yet. */
export type DraftProblem = Problem | 'pending';

/** What a condition still needs, in one line under it (point 12 of OP-UX-157). */
export function problemText(problem: DraftProblem, condition: Pick<Condition, 'field'>, fields: readonly FilterField[], pending = ''): string {
  const field = fieldOf(fields, condition.field);
  const kind = field ? kindOf(field.type) : null;
  const family = kind ? familyOf(kind) : null;
  switch (problem) {
    case 'fieldGone':
      return t('rowFilter.problem.fieldGone', { field: condition.field });
    case 'giveEnds':
      return t(family === 'day' ? 'rowFilter.problem.giveDays' : 'rowFilter.problem.giveEnds');
    case 'endsReversed':
      return t(family === 'day' ? 'rowFilter.problem.daysReversed' : 'rowFilter.problem.endsReversed');
    case 'badValue':
      return t(kind === 'int' ? 'rowFilter.problem.badInt' : family === 'number' ? 'rowFilter.problem.badNumber' : family === 'day' ? 'rowFilter.problem.badDay' : 'rowFilter.problem.giveValue');
    case 'pending':
      return t('rowFilter.problem.pending', { value: pending });
    case 'chooseField':
      return t('rowFilter.problem.chooseField');
    case 'notComparable':
      return t('rowFilter.problem.notComparable');
    case 'chooseOperator':
      return t('rowFilter.problem.chooseOperator');
    case 'chooseBool':
      return t('rowFilter.problem.chooseBool');
    case 'giveValues':
      return t('rowFilter.problem.giveValues');
    case 'giveValue':
      return t('rowFilter.problem.giveValue');
  }
}
