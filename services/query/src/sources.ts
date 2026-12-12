import { type Form, type GrantForm, type MeasureKind, type Sight } from '@datahub/contracts/clearance';
import { columnName, type FilterField, type QueryParameter } from '@datahub/contracts/row-filter';
import {
  type AskProblem,
  checkAsk,
  type ClassificationLook,
  COUNT_ROWS,
  type FieldAsk,
  type FilterCondition,
  type FilterParameter,
  type FilterProblem,
  type GroupAsk,
  groupForm,
  groupName,
  isDate,
  isPseudoColumn,
  type MeasureAsk,
  measureSql,
  parseFilter,
  type Period,
  PERIODS,
  type PlainAsk,
  resolveAsk,
  type SourceAsk,
  writeSourceCte,
} from '@datahub/contracts/source-cte';
import { missingOf } from './broken.js';
import { aliasAfter, aliased, cteName, ctesIn, names, namesIn, recent, selectsAll, tablesOf, tokenize } from './sql.js';

export type { PlainAsk, SourceAsk } from '@datahub/contracts/source-cte';

/**
 * Source CTEs in query (FR-SR-79, FR-SR-83, FR-SR-85, FR-SR-86, DEC-SR-55, TR-SR-56): what a query asks of each of its
 * Resources is kept with it; before every Pre-flight and run Data Hub checks it for whoever runs, writes the Source
 * CTEs from their Sight, and sends them to BigQuery before the SQL of the query, whose line 1 stays the User's line 1.
 */

/** A Resource as catalogue gives it to write its Source CTE for one runner (TR-SR-56). */
export interface ResourceSource {
  resource: string;
  key: string;
  /** The full name of its table in its own case. */
  fullName: string;
  collectionId: string | null;
  /** Whether Clearance started for its Collection; before, the Sight is what a colleague sees today (DEC-SR-56). */
  started: boolean;
  /** The fields offered to the runner, with their types in BigQuery; a field Not Offered is not there. */
  fields: FilterField[];
  sight: Sight;
  /** Before Clearance, the Hidden Fields in its Sight, for its Owner Unit and the Data Team; a Lens reads none (DEC-RC-50). */
  hidden: string[];
  /**
   * The pseudo-columns of the partitioning of its table, such as `_PARTITIONTIME`: its Source CTE reads one the SQL
   * names, as it is, whatever the Clearance (DEC-SR-59 (3)). None where catalogue did not say.
   */
  pseudo?: string[];
  classifications: ClassificationLook[];
}

/** The prefix of the parameters Data Hub writes into Source CTEs; a Parameter of a query never starts with it. */
export const SOURCE_PARAMETER_PREFIX = '_dh';

const PLAIN = /^[A-Za-z_][A-Za-z0-9_]{0,299}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const GRANT_FORMS: readonly GrantForm[] = ['view', 'masked', 'hashed'];
const MEASURE_KINDS: readonly MeasureKind[] = ['count', 'countDistinct', 'sum', 'average'];

/** A name not taken yet, lowercase in `taken`: the name itself, else with `_2`, `_3` and so on; it is taken then. */
function freeName(base: string, taken: Set<string>): string {
  let name = base;
  for (let n = 2; taken.has(name.toLowerCase()); n += 1) name = `${base}_${n}`;
  taken.add(name.toLowerCase());
  return name;
}

/** A Resource as a Source CTE is made for it: its fields as the User sees them, and its partition column. */
export interface SourceResource {
  id: string;
  key: string;
  fields: readonly string[];
  partition: string | null;
  /** The condition on its recent partitions a new Source CTE of it starts its Filter with (DEC-SR-62); none when absent. */
  recent?: FilterCondition | null;
}

/** How many days back the recent partitions of a new Source CTE go, as its Filter says them (DEC-SR-62). */
export const RECENT_DAYS = 90;

/**
 * The condition on its recent partitions that a new Source CTE of a Resource starts its Filter with (DEC-SR-62,
 * FR-SR-59): its partition column on or after 90 days ago. Only on a partition column that is a field of the Resource
 * the User sees, and a date: a pseudo-column of the partitioning is no field, so a new query keeps that filter in its
 * SQL as before.
 */
export function recentFilter(partition: { field: string } | null, fields: readonly { name: string; dataType: string | null }[]): FilterCondition | null {
  if (!partition || isPseudoColumn(partition.field)) return null;
  const field = fields.find((one) => one.name === partition.field);
  if (!field || !isDate(field.dataType)) return null;
  return { field: field.name, operator: 'ge', values: [{ daysAgo: RECENT_DAYS }] };
}

/**
 * The fields the SQL reads of a Resource: each it names, or all of them where it selects `*` (DEC-SR-55). Never none,
 * as a Source CTE reads at least one: its partition column, else its first field.
 */
function fieldsRead(sql: string, resource: Pick<SourceResource, 'fields' | 'partition'>, all: boolean): string[] {
  const read = all ? [...resource.fields] : namesIn(sql, resource.fields);
  if (read.length > 0) return read;
  const fallback = resource.partition && resource.fields.includes(resource.partition) ? resource.partition : resource.fields[0];
  return fallback ? [fallback] : [];
}

/**
 * A new Source CTE for a Resource of a query, with the fields its SQL reads, each as it is, and its recent partitions in
 * its Filter where Data Hub knows them (DEC-SR-62).
 */
export function newSource(sql: string, resource: SourceResource, taken: Set<string>): SourceAsk {
  return {
    name: freeName(cteName(resource.key), taken),
    resource: resource.id,
    rows: resource.recent ? [resource.recent] : [],
    fields: fieldsRead(sql, resource, selectsAll(sql)).map((field) => ({ field, form: 'view' })),
  };
}

/** The names already taken in a query: its own CTEs and its Source CTEs, lowercase. */
export const takenNames = (sql: string, sources: readonly SourceAsk[]): Set<string> => new Set([...ctesIn(sql), ...sources.map((source) => source.name.toLowerCase())]);

/**
 * A query of before Source CTEs, turned into one that reads them (DEC-SR-55): every table that names one of its
 * Resources reads its Source CTE instead, named after the table, with the alias the table had or, without one, the last
 * part of its name, so that `table.column` reads as before. Each Source CTE reads the fields the SQL reads of it, each as
 * it is, on every row: a filter of before stays in the SQL, as SQL, as the Row filter cannot say a day counted from today
 * nor a Parameter yet (FR-SR-81). A CTE Data Hub wrote for a Resource stays in the SQL, reading the Source CTE.
 */
export function convert(sql: string, resources: readonly SourceResource[], project: string): { sql: string; sources: SourceAsk[] } {
  const taken = ctesIn(sql);
  const named = resources.map((resource) => ({ resource, name: freeName(cteName(resource.key), taken) }));
  const converted = readingSources(sql, named.map(({ resource, name }) => ({ key: resource.key, name })), project);
  const all = selectsAll(converted);
  return {
    sql: converted,
    sources: named.map(({ resource, name }) => ({ name, resource: resource.id, rows: [], fields: fieldsRead(converted, resource, all).map((field) => ({ field, form: 'view' as const })) })),
  };
}

/**
 * The SQL with every table that names one of these Keys reading its Source CTE instead: with the alias the table had or,
 * without one, the last part of its name, so that `table.column` reads as before.
 */
export function readingSources(sql: string, sources: readonly { key: string; name: string }[], project: string): string {
  return tablesOf(sql)
    .tables.flatMap((table) => {
      const found = sources.find((source) => names(table.name, source.key, project));
      if (!found) return [];
      const last = table.name.split('.').at(-1) as string;
      const alias = aliased(sql, table.end) || last.toLowerCase() === found.name.toLowerCase() ? '' : ` ${columnName(last)}`;
      return [{ table, text: `${found.name}${alias}` }];
    })
    .toSorted((a, b) => b.table.start - a.table.start)
    .reduce((text, { table, text: written }) => `${text.slice(0, table.start)}${written}${text.slice(table.end)}`, sql);
}

/**
 * The SQL a new query starts with (FR-SR-46, FR-SR-79): the fields of its first Resource from its Source CTE, with a
 * filter on its recent partitions given as `partition` only where its Filter does not hold them (DEC-SR-62), such as a
 * table partitioned on a pseudo-column.
 */
export function sourceTemplate(first: { name: string; fields: readonly { name: string; dataType: string | null }[]; partition: { field: string; unit: string | null } | null } | undefined, more: boolean): string {
  if (!first) return '';
  const fields = more || first.fields.length === 0 ? ['*'] : first.fields.map((field) => field.name);
  const partitionType = first.partition ? (first.fields.find((field) => field.name === first.partition?.field)?.dataType ?? null) : null;
  const filter = first.partition ? recent(first.partition.field, partitionType, first.partition.unit) : null;
  return [`select ${fields.join(',\n       ')}`, `from ${first.name}`, ...(filter ? [`where ${filter}`] : [])].join('\n') + '\n';
}

/**
 * The Source CTEs again after the SQL changed (DEC-SR-57): one whose fields its User has not chosen reads the fields the
 * SQL reads of it now, a field it already read in the form it asked, a new one as it is. One whose fields its User chose
 * keeps their choice, as does one in totals and one of a Resource the User no longer sees.
 */
export function derive(sql: string, sources: readonly SourceAsk[], resourceOf: (id: string) => Pick<SourceResource, 'fields' | 'partition'> | undefined): SourceAsk[] {
  const all = selectsAll(sql);
  return sources.map((source) => {
    const resource = resourceOf(source.resource);
    if (!resource || source.totals || source.chosen) return source;
    const forms = new Map(source.fields.map((field) => [field.field, field.form]));
    return { ...source, fields: fieldsRead(sql, resource, all).map((field) => ({ field, form: forms.get(field) ?? 'view' })) };
  });
}

/** A field the SQL reads that the line of its Resource does not choose, and where it stands in the SQL of the User. */
export interface NotChosen {
  source: SourceAsk;
  /** The field as its Resource names it. */
  field: string;
  /** The line of the User BigQuery names, and the word there; null where it cannot be told. */
  line: number | null;
  start: number | null;
  end: number | null;
}

/**
 * A field the SQL reads that the line of its Resource does not choose (FR-SR-86, DEC-SR-57): BigQuery found no such
 * name, and a Source CTE the SQL reads, whose fields its User chose, would have it, as its Resource offers it to the User
 * who runs. Where BigQuery names the alias it looked in, only the Source CTE read by that alias. `message` is BigQuery's,
 * on the lines of the User; null for any other refusal, or a field no line can add.
 */
export function notChosen(message: string, sql: string, asked: readonly SourceAsk[], factsOf: (resource: string) => ResourceSource | null | undefined): NotChosen | null {
  const missing = missingOf(message);
  if (missing?.kind !== 'column') return null;
  const wanted = missing.name.toLowerCase();
  const inside = /Name \w+ not found inside (\w+)/i.exec(message)?.[1]?.toLowerCase();
  const readAs = (source: SourceAsk): Set<string> =>
    new Set(
      tablesOf(sql)
        .tables.filter((table) => table.name.toLowerCase() === source.name.toLowerCase())
        .map((table) => (aliasAfter(sql, table.end) ?? table.name).toLowerCase()),
    );
  for (const source of asked) {
    if (!source.chosen || source.totals || source.fields.some((one) => one.field.toLowerCase() === wanted)) continue;
    if (inside && !readAs(source).has(inside)) continue;
    const field = factsOf(source.resource)?.fields.find((one) => one.name.toLowerCase() === wanted)?.name;
    if (!field) continue;
    const at = /\[(\d+):\d+\]/.exec(message);
    const line = at ? Number(at[1]) : null;
    const words = tokenize(sql).filter((token) => (token.kind === 'word' || token.kind === 'quoted') && token.text.toLowerCase().split('.').at(-1) === wanted);
    const lineOf = (offset: number) => sql.slice(0, offset).split('\n').length;
    const word = words.find((token) => line !== null && lineOf(token.start) === line) ?? words[0];
    return { source, field, line: line ?? (word ? lineOf(word.start) : null), start: word?.start ?? null, end: word?.end ?? null };
  }
  return null;
}

/** The Source CTEs the SQL reads: those it names in the place of a table. One it does not read is not written. */
export function sourcesRead(sql: string, sources: readonly SourceAsk[]): SourceAsk[] {
  const read = new Set(
    tablesOf(sql)
      .tables.filter((table) => !table.name.includes('.'))
      .map((table) => table.name.toLowerCase()),
  );
  return sources.filter((source) => read.has(source.name.toLowerCase()));
}

/** A CTE of the SQL itself named as one of its Source CTEs: BigQuery would refuse the two. */
export function clashes(sql: string, sources: readonly SourceAsk[]): string[] {
  const own = ctesIn(sql);
  return sources.filter((source) => own.has(source.name.toLowerCase())).map((source) => source.name);
}

/**
 * Why a Source CTE cannot be written for whoever runs: what it asks beyond their Sight, a condition of its Filter that
 * has no plain value for the run (DEC-SR-62), or what Data Hub cannot write.
 */
export type SourceProblem = AskProblem | FilterProblem | { problem: 'unwritable'; message: string };

/** The Source CTEs with the plain values of one run in their Filters (DEC-SR-62), and per Source CTE what keeps one from them. */
export interface ResolvedSources {
  asks: PlainAsk[];
  problems: { source: SourceAsk; problems: FilterProblem[] }[];
}

/**
 * The Source CTEs with the plain values of one run in their Filters (DEC-SR-62, FR-SR-81): each Parameter its value for
 * the run, each day counted from today the day it is in Europe/Brussels, so that the check of Clearance and the SQL
 * Data Hub writes stay as they are. The fields of each Resource are those whoever runs is offered. A Source CTE with a
 * condition that has no plain value says so in `problems`, and is not among `asks`: it does not run.
 */
export function resolveSources(asks: readonly SourceAsk[], factsOf: (resource: string) => ResourceSource | null | undefined, now: Date, parameters: readonly FilterParameter[]): ResolvedSources {
  const resolved: ResolvedSources = { asks: [], problems: [] };
  for (const ask of asks) {
    const plain = resolveAsk(ask, factsOf(ask.resource)?.fields ?? [], { now, parameters });
    if (plain.problems.length > 0) resolved.problems.push({ source: ask, problems: plain.problems });
    else resolved.asks.push(plain.ask);
  }
  return resolved;
}

export interface WrittenSources {
  ctes: { name: string; sql: string }[];
  parameters: QueryParameter[];
  /** Whether one hashes, and so needs the key of the hashes. */
  hashes: boolean;
  /** Per Source CTE that cannot run for whoever runs: what it asks beyond what they get. */
  problems: { source: SourceAsk; problems: SourceProblem[] }[];
}

/**
 * The Source CTEs for whoever runs (FR-SR-79, FR-SR-83): each checked on their Sight first; one that asks more than they
 * get is not written, and says why. A Resource they do not see is left to the Pre-flight, which says so. Each also reads
 * the pseudo-columns of the partitioning of its table that `sql`, the SQL that reads them, names (DEC-SR-59 (3)): only
 * those, as BigQuery refuses a column of a result named so, which `select *` would then give.
 */
export function writeSources(asks: readonly PlainAsk[], factsOf: (resource: string) => ResourceSource | null | undefined, sql = ''): WrittenSources {
  const written: WrittenSources = { ctes: [], parameters: [], hashes: false, problems: [] };
  asks.forEach((ask, index) => {
    const facts = factsOf(ask.resource);
    if (!facts) return;
    const check = checkAsk(ask, facts.sight);
    if (!check.runs) {
      written.problems.push({ source: ask, problems: check.problems });
      return;
    }
    try {
      const cte = writeSourceCte({
        ask,
        sight: facts.sight,
        key: facts.fullName,
        pseudo: namesIn(sql, facts.pseudo ?? []),
        fields: facts.fields,
        classifications: facts.classifications,
        collection: facts.collectionId ?? '',
        prefix: `${SOURCE_PARAMETER_PREFIX}${index + 1}`,
      });
      written.ctes.push({ name: ask.name, sql: cte.sql });
      written.parameters.push(...cte.parameters);
      written.hashes ||= cte.hashes;
    } catch (error) {
      written.problems.push({ source: ask, problems: [{ problem: 'unwritable', message: error instanceof Error ? error.message : String(error) }] });
    }
  });
  return written;
}

/**
 * A Source CTE as a check without a runner writes it (FR-SR-52): its fields from its table, in the type its form gives
 * them, every row, and the pseudo-columns of its table it reads (DEC-SR-59 (3)). It tells whether the tables and fields
 * it reads are still there, never what anyone may read.
 */
export function shapeCte(ask: SourceAsk, fullName: string, pseudo: readonly string[] = []): { name: string; sql: string } {
  const inForm = (field: string, form: GrantForm, name: string): string => {
    const column = columnName(field);
    if (form !== 'view') return `cast(${column} as string) as ${name}`;
    return column === name ? column : `${column} as ${name}`;
  };
  // A date per a period is a DATE, whatever its field: its type is what the SQL that reads it sees (DEC-SR-58).
  const grouped = (one: GroupAsk): string =>
    one.per
      ? `date_trunc(cast(${columnName(one.field)} as date), ${one.per === 'week' ? 'week(monday)' : one.per}) as ${columnName(groupName(one))}`
      : inForm(one.field, groupForm(one), columnName(groupName(one)));
  const select = ask.totals
    ? [...ask.totals.groupBy.map(grouped), ...ask.totals.measures.map((one) => `${measureSql(one)} as ${columnName(one.as)}`)]
    : [
        ...ask.fields.map((one) => inForm(one.field, one.form, columnName(one.field))),
        ...[...new Set(pseudo.map((name) => name.toUpperCase()))].filter((name) => isPseudoColumn(name) && !ask.fields.some((one) => one.field.toUpperCase() === name)),
      ];
  const group = ask.totals && ask.totals.groupBy.length > 0 ? `\n  group by ${ask.totals.groupBy.map((_, index) => index + 1).join(', ')}` : '';
  return { name: ask.name, sql: `${ask.name} as (\n  select\n    ${select.join(',\n    ')}\n  from \`${fullName.replace(/[`\\]/g, '')}\`${group}\n)` };
}

/** The first line of what Data Hub sends before the SQL of the query (FR-SR-85). */
export const WRITTEN_BY_DATA_HUB = '-- Written by Data Hub from the Source CTEs of the query, read only';
/** The line before the SQL of the query. */
export const YOUR_SQL = '-- Your SQL';

/** The SQL BigQuery gets: the Source CTEs, then the SQL of the query, and where each is. */
export interface Assembled {
  sql: string;
  /** How many lines come before line 1 of the User: BigQuery's line less this is theirs (FR-SR-86). */
  offset: number;
  /** The lines of each Source CTE, as BigQuery counts them. */
  ctes: { name: string; from: number; to: number }[];
}

/**
 * The Source CTEs before the SQL of the query (FR-SR-79, FR-SR-85): one `with`, then the SQL as its User wrote it, on
 * lines of its own. SQL that starts with its own `with` goes on in the same one: its `with` (and `recursive`) becomes
 * spaces, so that every line and column of the User stays where it was, and `recursive` moves to the top.
 */
export function assemble(sql: string, ctes: readonly { name: string; sql: string }[]): Assembled {
  if (ctes.length === 0) return { sql, offset: 0, ctes: [] };
  const tokens = tokenize(sql);
  const first = tokens[0];
  let rest = sql;
  let recursive = false;
  let joiner = '\n';
  if (first?.kind === 'word' && first.text.toLowerCase() === 'with') {
    const second = tokens[1];
    recursive = second?.kind === 'word' && second.text.toLowerCase() === 'recursive';
    const end = recursive ? (second?.end ?? first.end) : first.end;
    rest = `${sql.slice(0, first.start)}${sql.slice(first.start, end).replace(/[^\n]/g, ' ')}${sql.slice(end)}`;
    joiner = ',\n';
  }
  const spans: Assembled['ctes'] = [];
  let line = 2;
  const parts = ctes.map((cte, index) => {
    const text = `${index === 0 ? `with ${recursive ? 'recursive ' : ''}` : ''}${cte.sql}`;
    const lines = text.split('\n').length;
    spans.push({ name: cte.name, from: line, to: line + lines - 1 });
    line += lines;
    return text;
  });
  const head = `${WRITTEN_BY_DATA_HUB}\n${parts.join(',\n')}${joiner}${YOUR_SQL}\n`;
  return { sql: `${head}${rest}`, offset: head.split('\n').length - 1, ctes: spans };
}

/**
 * A message of BigQuery with its places on the lines of the User (FR-SR-86): `[line:column]` less the lines Data Hub
 * wrote before; a place in a Source CTE names it instead.
 */
export function inUserLines(message: string, assembled: Pick<Assembled, 'offset' | 'ctes'>): string {
  if (assembled.offset === 0) return message;
  return message.replace(/( at )?\[(\d+):(\d+)\]/g, (_whole, at: string | undefined, line: string, column: string) => {
    const number = Number(line);
    if (number > assembled.offset) return `${at ?? ''}[${number - assembled.offset}:${column}]`;
    const cte = assembled.ctes.find((span) => number >= span.from && number <= span.to);
    return cte ? ` in the Source CTE ${cte.name}` : ' in what Data Hub writes before the SQL';
  });
}

/** Each line BigQuery gets, with its number there and, for the SQL of the User, theirs (FR-SR-85). */
export function numbered(assembled: Pick<Assembled, 'sql' | 'offset'>): { bigQuery: number; yours: number | null; text: string }[] {
  return assembled.sql.split('\n').map((text, index) => ({ bigQuery: index + 1, yours: index + 1 > assembled.offset ? index + 1 - assembled.offset : null, text }));
}

type Input = Record<string, unknown>;
const isObject = (value: unknown): value is Input => typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * The totals of a Source CTE as a request sends them (FR-SR-82, DEC-SR-58): its Group by, each field once, as it is, in a
 * form, or a date per day, week or month as it is; its measures, of a field or count rows once; each named with a plain
 * name, every name once. At least one group or measure; none yet is no measure, as just after the switch to totals.
 */
function parseTotals(input: unknown): NonNullable<SourceAsk['totals']> | string {
  if (!isObject(input) || !Array.isArray(input.groupBy) || !Array.isArray(input.measures) || Object.keys(input).some((key) => key !== 'groupBy' && key !== 'measures')) {
    return 'totals are { groupBy, measures }.';
  }
  if (input.groupBy.length > 1000 || input.measures.length > 1000) return 'totals have at most 1000 groups and measures.';
  const groupBy: GroupAsk[] = [];
  for (const raw of input.groupBy as unknown[]) {
    const shape = `each group is { field }, with a form of ${GRANT_FORMS.join(', ')}, or per ${PERIODS.join(', ')} with as.`;
    if (!isObject(raw) || typeof raw.field !== 'string' || raw.field.length === 0 || raw.field.length > 300) return shape;
    if (Object.keys(raw).some((key) => !['field', 'form', 'per', 'as'].includes(key))) return shape;
    if (raw.form !== undefined && !GRANT_FORMS.includes(raw.form as GrantForm)) return shape;
    if (raw.per !== undefined && !PERIODS.includes(raw.per as Period)) return shape;
    if (raw.as !== undefined && (typeof raw.as !== 'string' || !PLAIN.test(raw.as))) return 'the name of a group is an SQL name.';
    if (raw.per !== undefined && raw.form !== undefined && raw.form !== 'view') return `${raw.field} per ${String(raw.per)} is grouped as it is.`;
    if (groupBy.some((one) => one.field === raw.field)) return `the field ${raw.field} is grouped by twice.`;
    groupBy.push({
      field: raw.field,
      ...(raw.form !== undefined && raw.form !== 'view' ? { form: raw.form as GrantForm } : {}),
      ...(raw.per !== undefined ? { per: raw.per as Period } : {}),
      ...(raw.as !== undefined && raw.as !== raw.field ? { as: raw.as } : {}),
    });
  }
  const measures: MeasureAsk[] = [];
  for (const raw of input.measures as unknown[]) {
    const shape = `each measure is { field, measure, as }, its measure one of ${MEASURE_KINDS.join(', ')}, or { measure: ${COUNT_ROWS}, as }.`;
    if (!isObject(raw) || typeof raw.as !== 'string' || !PLAIN.test(raw.as)) return shape;
    if (raw.measure === COUNT_ROWS) {
      if (raw.field !== undefined || Object.keys(raw).length !== 2) return shape;
      if (measures.some((one) => one.measure === COUNT_ROWS)) return 'totals count rows once.';
      measures.push({ measure: COUNT_ROWS, as: raw.as });
      continue;
    }
    if (typeof raw.field !== 'string' || raw.field.length === 0 || raw.field.length > 300 || !MEASURE_KINDS.includes(raw.measure as MeasureKind) || Object.keys(raw).length !== 3) return shape;
    measures.push({ field: raw.field, measure: raw.measure as MeasureKind, as: raw.as });
  }
  if (groupBy.length + measures.length === 0) return 'totals group by a field or measure one.';
  const names = [...groupBy.map(groupName), ...measures.map((one) => one.as)].map((name) => name.toLowerCase());
  const twice = names.find((name, index) => names.indexOf(name) !== index);
  if (twice !== undefined) return `the name ${twice} is there twice.`;
  return { groupBy, measures };
}

/** The Source CTEs of a query as a request sends them; a string says what does not fit. */
export function parseSources(input: unknown): SourceAsk[] | string {
  if (!Array.isArray(input) || input.length > 10) return 'A query has at most 10 Source CTEs, as a list.';
  const names = new Set<string>();
  const sources: SourceAsk[] = [];
  for (const [index, entry] of input.entries()) {
    const at = `Source CTE ${index + 1}`;
    if (!isObject(entry)) return `${at} is an object.`;
    const extra = Object.keys(entry).find((key) => !['name', 'resource', 'rows', 'fields', 'chosen', 'totals'].includes(key));
    if (extra) return `${at} has no field ${extra}.`;
    if (typeof entry.name !== 'string' || !PLAIN.test(entry.name)) return `${at}: its name is an SQL name, a letter or _, then letters, digits or _.`;
    if (names.has(entry.name.toLowerCase())) return `${at}: the name ${entry.name} is taken.`;
    names.add(entry.name.toLowerCase());
    if (typeof entry.resource !== 'string' || !UUID.test(entry.resource)) return `${at}: name its Resource by its ID.`;
    // Its Filter, a value perhaps a Parameter of the query or a day counted from today (DEC-SR-62).
    const rows = parseFilter(entry.rows ?? []);
    if (typeof rows === 'string') return `${at}: ${rows}`;
    if (!Array.isArray(entry.fields) || entry.fields.length > 1000) return `${at}: its fields are a list.`;
    const fields: FieldAsk[] = [];
    for (const field of entry.fields as unknown[]) {
      if (!isObject(field) || typeof field.field !== 'string' || field.field.length === 0 || field.field.length > 300 || !GRANT_FORMS.includes(field.form as GrantForm)) {
        return `${at}: each field is { field, form }, its form one of ${GRANT_FORMS.join(', ')}.`;
      }
      if (fields.some((one) => one.field === field.field)) return `${at}: the field ${field.field} is there twice.`;
      fields.push({ field: field.field, form: field.form as GrantForm });
    }
    if (entry.chosen !== undefined && typeof entry.chosen !== 'boolean') return `${at}: chosen is true or false.`;
    // Its fields as its User chose them, kept as they are; without it, they follow the SQL (DEC-SR-57).
    const source: SourceAsk = { name: entry.name, resource: entry.resource.toLowerCase(), rows, fields, ...(entry.chosen ? { chosen: true as const } : {}) };
    if (entry.totals !== undefined) {
      const totals = parseTotals(entry.totals);
      if (typeof totals === 'string') return `${at}: ${totals}`;
      source.totals = totals;
    } else if (fields.length === 0) {
      return `${at} reads at least one field.`;
    }
    sources.push(source);
  }
  return sources;
}

/** A field of a Source CTE in a form more open than the runner gets, as a Broken query says it (FR-SR-83). */
export interface ClearanceShort {
  field: string;
  asked: GrantForm;
  gets: Form;
}

/** The Source of a Resource without its Hidden Fields, as a Lens reads it whoever runs it (DEC-RC-50). */
export function withoutHidden(source: ResourceSource): ResourceSource {
  if (source.hidden.length === 0) return source;
  const hidden = new Set(source.hidden);
  return {
    ...source,
    fields: source.fields.filter((field) => !hidden.has(field.name)),
    sight: { ...source.sight, fields: source.sight.fields.filter((field) => !hidden.has(field.field)) },
    hidden: [],
  };
}
