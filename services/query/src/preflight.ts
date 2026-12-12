import type { Form, GrantForm } from '@datahub/contracts/clearance';
import type { QueryParameter } from '@datahub/contracts/row-filter';
import { askedForm, fieldsAsked, type FilterProblem, HASH_KEY_PARAMETER, parametersIn } from '@datahub/contracts/source-cte';
import { type BigQuery, BigQueryRefused } from './bigquery.js';
import { asLens, type QueryResource } from './catalogue.js';
import type { NamedResource, ResultColumn } from './database.js';
import { bind, kindFor, namesOf, type Parameter, type ParameterKind } from './parameters.js';
import { bigQueryTable } from './outside.js';
import type { KnownTable } from './registry.js';
import {
  type Assembled,
  assemble,
  clashes,
  inUserLines,
  notChosen,
  type PlainAsk,
  readingSources,
  resolveSources,
  type ResourceSource,
  type SourceAsk,
  sourcesRead,
  type WrittenSources,
  writeSources,
} from './sources.js';
import { comparedWith, filtersOn, forBigQuery, names, namesIn, recent, tablesOf, throughSubquery, withFilter } from './sql.js';

/**
 * The two thresholds, in bytes: above the first the User approves, above the second the Data Team decides
 * (DEC-SR-29); or, for a User whose Permission group says so, it cannot run at all, or they approve it too, without a
 * limit (`runs.ranges`, DEC-PL-12).
 */
export interface Thresholds {
  approve: number;
  request: number;
  /** Above the second: a Request to the Data Team, it cannot run, or the User approves it; a Request when not said, as for a Lens. */
  above?: 'request' | 'refuse' | 'approve';
}

/** Up to the first threshold a query runs; up to the second its author approves it; above, it goes to the Data Team (DEC-SR-29). */
export type Range = 'free' | 'approve' | 'request';

/** What keeps a query from running. */
export type Problem =
  | { kind: 'empty' }
  /** One of its Resources the User may no longer see. */
  | { kind: 'notVisible'; resource: Pick<NamedResource, 'id' | 'displayName'> }
  /** A table that is not one of its Resources, where it stands in the SQL if it is named there (DEC-UX-73). */
  | { kind: 'outside'; name: string; start: number | null; end: number | null }
  /** In a power user's query: a table BigQuery does not have in the project of Data Hub, or one of another project (DEC-SR-50). */
  | { kind: 'unknown'; name: string; start: number | null; end: number | null }
  /** An @name that is not a Parameter, where it stands, with the kind suggested from the column it is compared with (DEC-UX-71). */
  | { kind: 'undefinedParameter'; name: string; start: number; end: number; suggestedKind: ParameterKind | null }
  /** A change or a script: a query only reads. */
  | { kind: 'notSelect'; statementType: string }
  /** No filter on the partition column of a Resource that requires one (DEC-SR-35), with the SQL that adds one where Data Hub can tell where. */
  | { kind: 'filterRequired'; resource: Pick<NamedResource, 'id' | 'displayName'>; column: string; fix: string | null }
  /** BigQuery refused it, in its own words. */
  | { kind: 'invalid'; message: string }
  /** It reads more than one run of this User may, and their Permission group sends nothing to the Data Team (`runs.ranges`). */
  | { kind: 'tooLarge'; bytes: number; limit: number }
  /** A Resource named by its Key, where its SQL reads its Source CTE by name (DEC-SR-51), with the SQL that does. */
  | { kind: 'key'; name: string; source: string; start: number | null; end: number | null; fix: string }
  /**
   * A Source CTE asks more than whoever runs gets now (FR-SR-83, DEC-SR-53): the field, what it asks and what they get,
   * never the Clearance that holds them back. `unknownField` is a field they are not offered at all; `totals` totals no
   * line in totals of theirs allows; `name` a name that is no SQL name.
   */
  | {
      kind: 'clearance';
      resource: Pick<NamedResource, 'id' | 'displayName'>;
      source: string;
      reason: 'field' | 'unknownField' | 'totals' | 'name';
      field: string | null;
      asked: GrantForm | null;
      gets: Form | null;
      /** Whether Clearance started for its Collection; before, a field not there is hidden or gone, as for everyone (DEC-SR-56). */
      started: boolean;
    }
  /** A CTE of its SQL named as one of its Source CTEs, which BigQuery would refuse. */
  | { kind: 'sourceName'; name: string }
  /**
   * A condition of the Filter of a Source CTE that has no plain value for this run (DEC-SR-62), on the field it filters:
   * `parameterGone` a Parameter the query no longer has, `parameterFunction` one that holds a function, `parameterValue`
   * one whose value its field does not take, `parameterList` one of several values in a condition that takes one, and
   * `notADay` a day counted from today on a field that holds no day. The query does not run until the condition changes.
   */
  | {
      kind: 'filter';
      resource: Pick<NamedResource, 'id' | 'displayName'>;
      source: string;
      field: string;
      reason: FilterProblem['problem'];
      /** The Parameter it names, by its @name without the @; null for a day counted from today. */
      parameter: string | null;
    }
  /**
   * A field its SQL reads that the line of its Resource does not choose (FR-SR-86, DEC-SR-57): where it stands in the SQL
   * of the User, and BigQuery's message, on their lines. The line offers to add it.
   */
  | {
      kind: 'notChosen';
      resource: Pick<NamedResource, 'id' | 'displayName'>;
      source: string;
      field: string;
      line: number | null;
      start: number | null;
      end: number | null;
      message: string;
    };

/** No filter on the partition column of a Resource that does not require one: it runs, warned (FR-SR-40). */
export interface Warning {
  kind: 'noPartitionFilter';
  resource: Pick<NamedResource, 'id' | 'displayName'>;
  column: string;
  /** The SQL with a filter on its recent partitions, where Data Hub can tell where it goes. */
  fix: string | null;
  /** What that SQL reads at most, from a dry run of its own (FR-SR-40). */
  bytesWithFilter: number | null;
}

export interface Preflight {
  /** Whether it can run, in its range. */
  runnable: boolean;
  /** What it reads at most, from the dry run; null when there was none. */
  bytes: number | null;
  range: Range | null;
  partitions: number | null;
  problems: Problem[];
  warnings: Warning[];
  thresholds: Required<Thresholds>;
  /** The Parameters that are not in the SQL: they are not sent (DEC-UX-71). */
  unused: string[];
  /** The tables outside Data Hub it reads, for a power user: known from a dbt project Data Hub follows, no Resource (FR-SR-56), or only by BigQuery (DEC-SR-50). */
  tables: OutsideTable[];
  /** The columns of its result, as the dry run says them; none when it did not get that far (FR-LE-19). */
  columns: ResultColumn[];
  /**
   * For the Owner Unit and the Data Team of a Resource with Hidden Fields: the Hidden Fields its SQL names, when it does
   * not run through the visible fields as a Lens would (TR-SR-53); empty otherwise.
   */
  hiddenFields: string[];
  /** Whether it runs as a Lens would, through the visible fields of its Resources: no Lens is made of it otherwise (DEC-RC-50). */
  lensable: boolean;
}

/** A table outside Data Hub a power user's query reads, as the query shows it next to its Resources (DEC-UX-220). */
export type OutsideTable = Pick<KnownTable, 'key' | 'fullName' | 'name' | 'layer' | 'projectName'> & {
  /** Its columns from dbt, each with its type and description: the editor explains them on a double-click (FR-SR-62). */
  columns: { name: string; dataType: string | null; description: string }[];
  partition: KnownTable['partition'];
};

/** A table as written in SQL, in its own case and without quotes: `project.dataset.table`, the project of Data Hub when it names none. */
export function fullNameOf(written: string, project: string): string {
  const name = written.replace(/`/g, '');
  return name.split('.').length === 2 ? `${project}.${name}` : name;
}

/** A table as written in SQL, as a Key: `project.dataset.table` in lowercase, the project of Data Hub when it names none. */
export function keyOf(written: string, project: string): string {
  const name = written.replace(/`/g, '').toLowerCase();
  return name.split('.').length === 2 ? `${project.toLowerCase()}.${name}` : name;
}

/**
 * What the Source CTEs of a query bring to its Pre-flight (FR-SR-79, FR-SR-83): what it asks of each Resource, what the
 * User who runs gets of each, from catalogue, and the key of the hashes.
 */
export interface Sourced {
  asks: readonly SourceAsk[];
  facts: ReadonlyMap<string, ResourceSource | null>;
  /** The key of the hashes (DEC-PL-34); null where Data Hub has none, so that a Source CTE that hashes does not run. */
  hashKey: () => Promise<string | null>;
}

/** The SQL BigQuery gets for a Pre-flight that reads Source CTEs, and what it asks: kept with the Pre-flight, never sent to the web app. */
export interface Sent extends Assembled {
  parameters: QueryParameter[];
  /** The key of the hashes as a parameter, apart from the others, so that it is never shown nor kept. */
  hashKey: QueryParameter | null;
  /** The Source CTEs its SQL reads, as the run keeps them (FR-SR-87): with the plain values of this run in their Filters (DEC-SR-62). */
  asked: PlainAsk[];
  /** Each Source CTE as written, and the parameters of them alone. */
  written: { name: string; sql: string }[];
  sourceParameters: QueryParameter[];
}

/** The SQL each Pre-flight that reads Source CTEs sends to BigQuery: with it, never in it, so that it never reaches a reply. */
export const sentOf = new WeakMap<Preflight, Sent>();

/** The parameters to run what was sent with, the key of the hashes among them. */
export const sentParameters = (sent: Sent): QueryParameter[] => [...sent.parameters, ...(sent.hashKey ? [sent.hashKey] : [])];

/**
 * What keeps Source CTEs from running for whoever runs, as problems of a Pre-flight (FR-SR-83): the field, what it asks
 * and what they get now, never the Clearance that holds them back.
 */
export function problemsOfSources(
  short: WrittenSources['problems'],
  named: (id: string) => Pick<NamedResource, 'id' | 'displayName'> | undefined,
  startedFor: (id: string) => boolean = () => true,
): Problem[] {
  return short.flatMap(({ source, problems }) => {
    const found = named(source.resource);
    const resource = { id: source.resource, displayName: found?.displayName ?? source.name };
    const started = startedFor(source.resource);
    return problems.map((problem): Problem => {
      if (problem.problem === 'unwritable') return { kind: 'invalid', message: `Data Hub cannot write the Source CTE ${source.name}: ${problem.message}` };
      if (problem.problem === 'parameterGone' || problem.problem === 'parameterFunction' || problem.problem === 'parameterValue' || problem.problem === 'parameterList' || problem.problem === 'notADay') {
        return { kind: 'filter', resource, source: source.name, field: problem.field, reason: problem.problem, parameter: 'parameter' in problem ? problem.parameter : null };
      }
      if (problem.problem === 'field') return { kind: 'clearance', resource, source: source.name, reason: 'field', field: problem.field, asked: problem.asked, gets: problem.gets, started };
      if (problem.problem === 'unknownField') {
        return { kind: 'clearance', resource, source: source.name, reason: 'unknownField', field: problem.field, asked: askedForm(source, problem.field), gets: 'none', started };
      }
      if (problem.problem === 'totals') return { kind: 'clearance', resource, source: source.name, reason: 'totals', field: null, asked: null, gets: null, started };
      return { kind: 'clearance', resource, source: source.name, reason: 'name', field: problem.name, asked: null, gets: null, started };
    });
  });
}

/**
 * A Pre-flight that does not run, for these problems, without asking BigQuery: for a Preview Data Hub knows beforehand
 * has nothing to show its User, such as one who sees its Resource in totals only (DEC-SR-60).
 */
export function notRunnable(problems: Problem[], thresholds: Thresholds): Preflight {
  return {
    runnable: false,
    bytes: null,
    range: null,
    partitions: null,
    problems,
    warnings: [],
    thresholds: { approve: thresholds.approve, request: thresholds.request, above: thresholds.above ?? 'request' },
    unused: [],
    tables: [],
    columns: [],
    hiddenFields: [],
    lensable: false,
  };
}

/** A Resource of a query: as catalogue gives it to this User, or null when they may not see it. */
export interface ResourceOfQuery {
  named: NamedResource;
  resource: QueryResource | null;
}

export const rangeOf = (bytes: number, thresholds: Thresholds): Range =>
  // Above the second threshold the Data Team decides, unless the User approves any run themselves (DEC-PL-12).
  bytes > thresholds.request ? (thresholds.above === 'approve' ? 'approve' : 'request') : bytes > thresholds.approve ? 'approve' : 'free';

/** What one run may bill at most: the second threshold, or a little above what it reads when it may read more (DEC-PL-12). */
export const billedAtMost = (estimated: number, thresholds: Pick<Thresholds, 'request'>, beyond: boolean): number =>
  beyond ? Math.max(thresholds.request, Math.ceil(estimated * BEYOND_MARGIN)) : thresholds.request;

/** Above an accepted Request, or for a User who approves any run (DEC-PL-12), BigQuery bills at most this much more than the Pre-flight said (DEC-SR-36). */
export const BEYOND_MARGIN = 1.1;

/** Whether its SQL itself can run: nothing keeps it from running but, for this User, its size (FR-SR-52). */
export const sound = (checked: Preflight): boolean => checked.range !== null && checked.problems.every((problem) => problem.kind === 'tooLarge');

/** BigQuery's own words for a table that requires a filter on its partition column. */
const REQUIRES_FILTER = /without a filter over column\(s\) '([^']+)'/i;
/** A column BigQuery names, as it may stand in SQL without quotes; and how often a look beneath tries again. */
const COLUMN = /^[A-Za-z_][A-Za-z0-9_]*$/;
const LOOKS = 3;

/**
 * The tables beneath each Resource, as BigQuery reads them for `select *` of it: itself for a table, the
 * tables beneath for a view. A table that requires a filter on its partition column gets one that keeps
 * only its partition of null values. A Resource read through its visible fields is looked at through the same
 * subquery (TR-SR-53), which reads the same tables. A dry run costs nothing; the answer is kept a few minutes.
 */
export function createBeneath(bigquery: BigQuery, ttl = 10 * 60_000, now: () => number = Date.now) {
  const cache = new Map<string, { tables: string[]; until: number }>();
  return async (resource: Pick<QueryResource, 'key' | 'fullName' | 'partition'> & { through?: readonly string[] | null }): Promise<string[]> => {
    const cached = cache.get(resource.key);
    if (cached && cached.until > now()) return cached.tables;
    const all = `select * from ${resource.through ? throughSubquery(resource.fullName, resource.through) : `\`${resource.fullName}\``}`;
    // A table beneath may require a filter on its partition column, which a look at the whole refuses: the look
    // then filters on the column BigQuery names, one more each time, or else on the column of the Resource (EC-SR-05).
    let guarded: string[] = [];
    let referenced: string[] | undefined;
    for (let tries = 0; referenced === undefined; tries += 1) {
      const sql = guarded.length > 0 ? `${all} where ${guarded.map((column) => `${column} is null`).join(' and ')}` : all;
      try {
        referenced = (await bigquery.dryRun(sql)).referencedTables;
      } catch (error) {
        if (!(error instanceof BigQueryRefused) || tries >= LOOKS) throw error;
        const named = REQUIRES_FILTER.exec(error.message)?.[1]?.split(',')[0]?.trim();
        const own = resource.partition?.field;
        if (named && COLUMN.test(named) && !guarded.includes(named)) guarded.push(named);
        else if (own && !(guarded.length === 1 && guarded[0] === own)) guarded = [own];
        else throw error;
      }
    }
    const tables = [resource.fullName, ...referenced];
    cache.set(resource.key, { tables, until: now() + ttl });
    return tables;
  };
}

/**
 * The SQL with a filter on the recent partitions of this Resource, where Data Hub can tell where it goes: where it reads
 * its Source CTE, for SQL that reads Source CTEs.
 */
function fixFor(sql: string, resource: QueryResource, project: string, asks?: readonly SourceAsk[]): string | null {
  if (!resource.partition) return null;
  const { field, unit } = resource.partition;
  const filter = recent(field, resource.fields.find((candidate) => candidate.name === field)?.dataType ?? null, unit);
  const source = asks?.find((ask) => ask.resource === resource.id)?.name.toLowerCase();
  return filter ? withFilter(sql, (name) => (source ? name.toLowerCase() === source : names(name, resource.key, project)), filter) : null;
}

/**
 * The Pre-flight of a query (FR-SR-36, FR-SR-37, FR-SR-40, DEC-SR-35, DEC-UX-73): whether it reads only its
 * own Resources and only reads, by the names in its SQL and again by what BigQuery says it reads; what it
 * reads at most, and in which range; and whether it filters on the partition column of each Resource it
 * reads. It checks the SQL as BigQuery gets it, with the functions of its Parameters in it (DEC-UX-118).
 * It runs again, the same, before every run.
 */
export async function preflight(
  sql: string,
  resources: ResourceOfQuery[],
  context: {
    bigquery: BigQuery;
    beneath: (resource: Pick<QueryResource, 'key' | 'fullName' | 'partition'> & { through?: readonly string[] | null }) => Promise<string[]>;
    project: string;
    thresholds: Thresholds;
    /** For a power user, which tables Data Hub knows besides its Resources (FR-SR-56); absent for anyone else. */
    known?: (keys: string[]) => Promise<KnownTable[]>;
    /** Its Source CTEs, for a query that reads them (FR-SR-79); absent for a query of before, a Preview and an EDA-Probe. */
    sources?: Sourced;
    /** When it runs: a day counted from today in a Filter is counted from its day in Europe/Brussels (DEC-SR-62). Now when not given. */
    now?: Date;
  },
  parameters: readonly Parameter[] = [],
): Promise<Preflight> {
  const { bigquery, beneath, project, thresholds, known, sources } = context;
  const bound = bind(sql, parameters);
  // A Parameter that is not in the SQL but in the Filter of a Source CTE it reads is used all the same (DEC-SR-62).
  const inFilters = new Set(sources ? parametersIn(sourcesRead(bound.sql, sources.asks).flatMap((ask) => ask.rows)) : []);
  const unused = bound.unused.filter((name) => {
    const parameter = parameters.find((candidate) => candidate.name === name);
    return !parameter || !namesOf(parameter).some((one) => inFilters.has(one));
  });
  // The tables outside Data Hub it reads, shown next to its Resources also while something else keeps it from running.
  const outside = new Map<string, KnownTable>();
  const done = (fields: Partial<Preflight>, sent?: Sent): Preflight => {
    const problems = fields.problems ?? [];
    const checked: Preflight = {
      bytes: null,
      range: null,
      partitions: null,
      warnings: [],
      tables: [...outside.values()].map(({ key, fullName, name, layer, projectName, columns = [], partition }) => ({ key, fullName, name, layer, projectName, columns, partition })),
      columns: [],
      hiddenFields: [],
      lensable: true,
      ...fields,
      problems,
      thresholds: { approve: thresholds.approve, request: thresholds.request, above: thresholds.above ?? 'request' },
      unused,
      runnable: problems.length === 0 && fields.range !== undefined && fields.range !== null,
    };
    if (sent) sentOf.set(checked, sent);
    return checked;
  };
  if (sql.trim() === '') return done({ problems: [{ kind: 'empty' }] });

  const problems: Problem[] = resources
    .filter((entry) => entry.resource === null)
    .map((entry) => ({ kind: 'notVisible', resource: { id: entry.named.id, displayName: entry.named.displayName } }));
  const visible = resources.flatMap((entry) => (entry.resource ? [entry.resource] : []));

  // Every @name is a Parameter, as BigQuery refuses one without a value.
  for (const missing of bound.missing) {
    const { column, list } = comparedWith(sql, missing.start);
    const field = column ? visible.flatMap((resource) => resource.fields).find((candidate) => candidate.name.toLowerCase() === column.toLowerCase()) : undefined;
    problems.push({ kind: 'undefinedParameter', ...missing, suggestedKind: field ? kindFor(field.dataType, list) : list ? 'several' : null });
  }

  // Every table named in the SQL is one of its Resources; a table function never is. A table in a function
  // of a Parameter stands where its @name is. SQL that reads Source CTEs reads its Resources by their names, never by
  // their Keys (DEC-SR-51).
  const { tables, functions } = tablesOf(bound.sql);
  const sourceNames = new Set((sources?.asks ?? []).map((ask) => ask.name.toLowerCase()));
  const read = new Set<QueryResource>();
  const others: typeof tables = [];
  for (const table of [...tables, ...functions]) {
    if (sources && !functions.includes(table) && sourceNames.has(table.name.toLowerCase())) continue;
    const resource = functions.includes(table) ? undefined : visible.find((candidate) => names(table.name, candidate.key, project));
    const ask = sources && resource ? sources.asks.find((candidate) => candidate.resource === resource.id) : undefined;
    if (sources && resource && ask) {
      problems.push({ kind: 'key', name: table.name, source: ask.name, start: bound.original(table.start, 'start'), end: bound.original(table.end, 'end'), fix: readingSources(sql, [{ key: resource.key, name: ask.name }], project) });
    } else if (resource) read.add(resource);
    else if (known && !functions.includes(table)) others.push(table);
    else problems.push({ kind: 'outside', name: table.name, start: bound.original(table.start, 'start'), end: bound.original(table.end, 'end') });
  }
  // A power user may also read a table Data Hub knows that is no Resource (FR-SR-56). One that is a Resource stays
  // one, to start a new query with (DEC-SR-46). One registry does not know, BigQuery decides on: any table it has in the
  // project of Data Hub is read too, such as a model a job other than the Source Job built; another stays an error (DEC-SR-50).
  if (known && others.length > 0) {
    const byKey = new Map((await known([...new Set(others.map((table) => keyOf(table.name, project)))])).map((table) => [table.key, table]));
    const inBigQuery = new Map<string, Promise<KnownTable | null>>();
    const onlyInBigQuery = (written: string): Promise<KnownTable | null> => {
      const fullName = fullNameOf(written, project);
      const key = fullName.toLowerCase();
      if (key.split('.')[0] !== project.toLowerCase()) return Promise.resolve(null);
      // Its metadata only, which BigQuery does not bill; a table it cannot find is no table.
      const found = inBigQuery.get(key) ?? bigquery.describe(fullName).then(
        (live) => bigQueryTable(fullName, live),
        (error: unknown) => {
          if (error instanceof BigQueryRefused) return null;
          throw error;
        },
      );
      inBigQuery.set(key, found);
      return found;
    };
    for (const table of others) {
      const found = byKey.get(keyOf(table.name, project));
      const where = { name: table.name, start: bound.original(table.start, 'start'), end: bound.original(table.end, 'end') };
      if (found && !found.resource) outside.set(found.key, found);
      else if (found) problems.push({ kind: 'outside', ...where });
      else {
        const bigQueryOnly = await onlyInBigQuery(table.name);
        if (bigQueryOnly) outside.set(bigQueryOnly.key, bigQueryOnly);
        else problems.push({ kind: 'unknown', ...where });
      }
    }
  }

  // The Source CTEs it reads, each checked for whoever runs before anything runs (FR-SR-83, DEC-SR-52): one that asks
  // more than they get now names the field and the form they get, and nothing runs.
  let sent: Sent | undefined;
  if (sources) {
    for (const name of clashes(bound.sql, sources.asks)) problems.push({ kind: 'sourceName', name });
    const asked = sourcesRead(bound.sql, sources.asks);
    for (const ask of asked) {
      const resource = visible.find((candidate) => candidate.id === ask.resource);
      if (resource) read.add(resource);
      if (resource && !sources.facts.get(ask.resource)) problems.push({ kind: 'notVisible', resource: { id: resource.id, displayName: resource.displayName } });
    }
    // Each Filter with the plain values of this run: a Parameter its value, a day counted from today its day (DEC-SR-62).
    const plain = resolveSources(asked, (id) => sources.facts.get(id), context.now ?? new Date(), parameters);
    const written = writeSources(plain.asks, (id) => sources.facts.get(id), bound.sql);
    problems.push(
      ...problemsOfSources(
        [...plain.problems, ...written.problems],
        (id) => resources.find((entry) => entry.named.id === id)?.named,
        (id) => sources.facts.get(id)?.started ?? true,
      ),
    );
    if (problems.length > 0) return done({ problems });
    let hashKey: QueryParameter | null = null;
    if (written.hashes) {
      const key = await sources.hashKey();
      if (!key) return done({ problems: [{ kind: 'invalid', message: 'Data Hub cannot hash a field right now, as it has no key for its hashes: ask the Data Team.' }] });
      hashKey = { name: HASH_KEY_PARAMETER, parameterType: { type: 'STRING' }, parameterValue: { value: key } };
    }
    // The SQL of the User as they wrote it, a table outside Data Hub by its full name in its own case (FR-SR-56).
    const assembled = assemble(forBigQuery(bound.sql, [...outside.values()], project), written.ctes);
    sent = { ...assembled, parameters: [...bound.parameters, ...written.parameters], hashKey, asked: plain.asks, written: written.ctes, sourceParameters: written.parameters };
  }
  if (problems.length > 0) return done({ problems });
  const finish = (fields: Partial<Preflight>) => done(fields, sent);

  // BigQuery gets each Resource, and each table outside Data Hub, by its full name in its own case, however it is written
  // (DEC-SR-44); a Resource this User, or a Lens, reads through its visible fields, as a subquery of them (TR-SR-53).
  // SQL that reads Source CTEs gets them first, and its places in a message of BigQuery are on the lines of the User (FR-SR-86).
  const resolved = [...read, ...outside.values()];
  const dryRunOf = (text: string, values: QueryParameter[]) => (sent ? bigquery.dryRun(text, [...values, ...(sent.hashKey ? [sent.hashKey] : [])]) : bigquery.dryRun(text, values));
  let dry: Awaited<ReturnType<BigQuery['dryRun']>>;
  try {
    dry = sent ? await dryRunOf(sent.sql, sent.parameters) : await bigquery.dryRun(forBigQuery(bound.sql, resolved, project), bound.parameters);
  } catch (error) {
    if (!(error instanceof BigQueryRefused)) throw error;
    const required = REQUIRES_FILTER.exec(error.message);
    const column = required?.[1]?.split(',')[0]?.trim();
    const resource = column ? [...read].find((candidate) => candidate.partition?.field === column) : undefined;
    if (resource && column) {
      return finish({ problems: [{ kind: 'filterRequired', resource: { id: resource.id, displayName: resource.displayName }, column, fix: fixFor(sql, resource, project, sources?.asks) }] });
    }
    const message = sent ? inUserLines(error.message, sent) : error.message;
    // A field the line of its Resource does not choose: the line offers to add it (FR-SR-86, DEC-SR-57).
    const unchosen = sent && sources ? notChosen(message, sql, sent.asked, (id) => sources.facts.get(id)) : null;
    if (unchosen) {
      const named = resources.find((entry) => entry.named.id === unchosen.source.resource)?.named;
      const { source, ...at } = unchosen;
      return finish({
        problems: [{ kind: 'notChosen', resource: { id: source.resource, displayName: named?.displayName ?? source.name }, source: source.name, ...at, message: message.replace(/ at \[\d+:\d+\]$/, '') }],
      });
    }
    return finish({ problems: [{ kind: 'invalid', message }] });
  }
  if (dry.statementType !== 'SELECT') return finish({ problems: [{ kind: 'notSelect', statementType: dry.statementType }] });

  // And again by what BigQuery reads: only its Resources and the tables outside Data Hub it may read, or the tables beneath them.
  // What BigQuery will not tell about a table beneath keeps the query from running, as a problem of the Pre-flight (EC-SR-05).
  let below: string[][];
  try {
    below = await Promise.all([...read, ...outside.values()].map((table) => beneath(table)));
  } catch (error) {
    if (!(error instanceof BigQueryRefused)) throw error;
    return finish({ problems: [{ kind: 'invalid', message: `Data Hub cannot tell which tables this query reads beneath the tables it names: ${error.message}` }] });
  }
  const allowed = new Set(below.flat().map((table) => table.toLowerCase()));
  for (const table of dry.referencedTables) {
    if (!allowed.has(table.toLowerCase())) problems.push({ kind: 'outside', name: table, start: null, end: null });
  }

  // A Source CTE filters on its partition column where its Filter does, or the SQL of the User does on the field it reads.
  const warnings: Warning[] = [];
  for (const resource of read) {
    if (!resource.partition) continue;
    const ask = sent?.asked.find((candidate) => candidate.resource === resource.id);
    if (filtersOn(sql, resource.partition.field) || ask?.rows.some((condition) => condition.field === resource.partition?.field)) continue;
    const named = { id: resource.id, displayName: resource.displayName };
    const fix = fixFor(sql, resource, project, sources?.asks);
    if (resource.partitionFilter === 'none') {
      // What it would read with the filter: one more dry run, which costs nothing.
      const filtered = fix ? bind(fix, parameters) : null;
      const again = filtered && sent ? assemble(forBigQuery(filtered.sql, [...outside.values()], project), sent.written) : null;
      const bytesWithFilter = filtered
        ? await (again && sent ? dryRunOf(again.sql, [...filtered.parameters, ...sent.sourceParameters]) : bigquery.dryRun(forBigQuery(filtered.sql, resolved, project), filtered.parameters)).then(
            (dryRun) => dryRun.bytes,
            () => null,
          )
        : null;
      warnings.push({ kind: 'noPartitionFilter', resource: named, column: resource.partition.field, fix, bytesWithFilter });
    }
    else problems.push({ kind: 'filterRequired', resource: named, column: resource.partition.field, fix });
  }
  const range = rangeOf(dry.bytes, thresholds);
  // Above its ranges it goes to the Data Team, unless the Permission group of the User says it cannot run (runs.ranges).
  if (range === 'request' && thresholds.above === 'refuse') problems.push({ kind: 'tooLarge', bytes: dry.bytes, limit: thresholds.request });

  // The Owner Unit and the Data Team read the table itself; whether it also runs through the visible fields, as a Lens
  // reads it whoever runs it, is one more dry run, which costs nothing (TR-SR-53, DEC-RC-50). With Source CTEs, it is
  // whether one of them asks a Hidden Field.
  let hiddenFields: string[] = [];
  let lensable = true;
  if (sent) {
    hiddenFields = sent.asked.flatMap((ask) => {
      const hidden = new Set(visible.find((candidate) => candidate.id === ask.resource)?.fields.filter((field) => field.hidden).map((field) => field.name) ?? []);
      return fieldsAsked(ask).filter((field) => hidden.has(field));
    });
    hiddenFields = [...new Set(hiddenFields)];
    lensable = hiddenFields.length === 0;
  } else {
    const seen = [...read].filter((resource) => resource.hasHiddenFields && !resource.through);
    if (seen.length > 0) {
      const asLensReads = resolved.map((table) => (seen.includes(table as QueryResource) ? asLens(table as QueryResource) : table));
      try {
        await bigquery.dryRun(forBigQuery(bound.sql, asLensReads, project), bound.parameters);
      } catch (error) {
        if (!(error instanceof BigQueryRefused)) throw error;
        lensable = false;
        hiddenFields = namesIn(sql, seen.flatMap((resource) => resource.fields.filter((field) => field.hidden).map((field) => field.name)));
      }
    }
  }
  return finish({ bytes: dry.bytes, range, partitions: dry.partitions, problems, warnings, columns: dry.columns ?? [], hiddenFields, lensable });
}
