import { type Form, type FieldSight, type GrantForm, type HashKind, type MaskPattern, type MeasureKind, type Rule, type Seen, type Sight, FORMS } from './clearance.js';
import { columnName, compareValues, type Condition, type ConditionValue, type FilterField, type QueryParameter, queryCondition } from './rowFilter.js';

/**
 * Source CTEs (FR-SR-79 to FR-SR-85, TR-SR-55): what a query asks of each of its Resources, whether whoever runs it may
 * have that, read from the conditions and never by counting rows (DEC-SR-52), and the SQL Data Hub writes for it before
 * the SQL of the query. Pure: the query service gives the Sight of the runner and the fields of the Resource.
 */

/** One field a Source CTE reads, in the form it asks: as is, masked or hashed (FR-SR-80). */
export interface FieldAsk {
  field: string;
  form: GrantForm;
}

/** One measure of a Source CTE in totals, named for the SQL (FR-SR-82). */
export interface MeasureAsk {
  field: string;
  measure: MeasureKind;
  as: string;
}

/** What a query asks of one Resource. */
export interface SourceAsk {
  /** The name the SQL of the query reads it by. */
  name: string;
  resource: string;
  /** Its Filter: the conditions joined by and; none is every row (FR-SR-81). */
  rows: readonly Condition[];
  /** Rows: the fields it reads, each in its form. */
  fields: readonly FieldAsk[];
  /**
   * Whether its User chose its fields (DEC-SR-57): from the first time they tick a field or leave one out on the line of
   * its Resource, `fields` is their choice and is kept as it is. Until then, absent: `fields` follows the SQL.
   */
  chosen?: true;
  /** Totals instead of rows: the fields it groups by and its measures (FR-SR-82). */
  totals?: { groupBy: readonly string[]; measures: readonly MeasureAsk[] };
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
 * form, on every row it reads that they see at all; for totals, a line in totals that allows them, or their fields seen
 * as they are. A row they do not see at all is left out by a fixed condition, never by counting.
 */
export function checkAsk(ask: SourceAsk, sight: Sight): AskCheck {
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
  for (const measure of measures) if (!PLAIN.test(measure.as)) problems.push({ problem: 'name', name: measure.as });
  const used = [...new Set([...groupBy, ...measures.map((one) => one.field), ...ask.rows.map((one) => one.field)])];
  // Fields seen as they are on every row read: totals of them tell nothing more than the rows would.
  const asTheyAre = used.every((name) => {
    const field = byName.get(name);
    return field !== undefined && field.rules.length > 0 && worst(field).form === 'view';
  });
  if (asTheyAre) return { runs: problems.length === 0, problems: unique(problems), seen, k: null };
  const filtered = new Set(ask.rows.map((one) => one.field));
  const line = sight.totals.find(
    (one) =>
      groupBy.every((field) => one.groupBy.includes(field)) &&
      measures.every((measure) => one.measures.some((allowed) => allowed.field === measure.field && allowed.measure === measure.measure)) &&
      [...filtered].every((field) => one.filterOn.includes(field) || one.groupBy.includes(field)),
  );
  if (!line) {
    problems.push({ problem: 'totals' });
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

export interface WriteInput {
  ask: SourceAsk;
  sight: Sight;
  /** The table it reads in BigQuery, as `project.dataset.table`. */
  key: string;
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
export function writeSourceCte({ ask, sight, key, fields, classifications, collection, prefix }: WriteInput): WrittenCte {
  const check = checkAsk(ask, sight);
  if (!check.runs) throw new Error(`The Source CTE ${ask.name} asks more than its runner sees: ${JSON.stringify(check.problems)}`);
  if (!PLAIN.test(prefix)) throw new Error(`A prefix of parameters is a name: ${prefix}`);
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
  let select: string[];
  let tail = '';
  if (!ask.totals) {
    select = ask.fields.map((asked) => {
      const column = columnName(asked.field);
      if (asked.form === 'view') return column;
      const look = looks.get(classificationOf.get(asked.field) ?? '') ?? { mask: 'everything' as const, hash: 'own' as const };
      if (asked.form === 'masked') return `${maskSql(column, look.mask)} as ${column}`;
      hashes = true;
      return `${hashSql(column, look.hash, collectionParameter)} as ${column}`;
    });
  } else {
    const groups = ask.totals.groupBy.map(columnName);
    select = [...groups, ...ask.totals.measures.map((one) => `${MEASURE_SQL[one.measure](columnName(one.field))} as ${columnName(one.as)}`)];
    tail = `${groups.length > 0 ? `\n  group by ${groups.join(', ')}` : ''}${check.k !== null ? `\n  having count(*) >= ${check.k}` : ''}`;
  }
  if (hashes) parameters.push({ name: collectionParameter, parameterType: { type: 'STRING' }, parameterValue: { value: collection } });
  const body = `select\n    ${select.join(',\n    ')}\n  from ${tableSql(key)}${where.length > 0 ? `\n  where ${where.join('\n    and ')}` : ''}${tail}`;
  return { sql: `${ask.name} as (\n  ${body}\n)`, parameters, hashes };
}
