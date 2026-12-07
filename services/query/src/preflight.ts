import { type BigQuery, BigQueryRefused } from './bigquery.js';
import { asLens, type QueryResource } from './catalogue.js';
import type { NamedResource, ResultColumn } from './database.js';
import { bind, kindFor, type Parameter, type ParameterKind } from './parameters.js';
import { bigQueryTable } from './outside.js';
import type { KnownTable } from './registry.js';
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
  | { kind: 'tooLarge'; bytes: number; limit: number };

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
export type OutsideTable = Pick<KnownTable, 'key' | 'fullName' | 'name' | 'layer'> & {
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

/** The SQL with a filter on the recent partitions of this Resource, where Data Hub can tell where it goes. */
function fixFor(sql: string, resource: QueryResource, project: string): string | null {
  if (!resource.partition) return null;
  const { field, unit } = resource.partition;
  const filter = recent(field, resource.fields.find((candidate) => candidate.name === field)?.dataType ?? null, unit);
  return filter ? withFilter(sql, (name) => names(name, resource.key, project), filter) : null;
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
  },
  parameters: readonly Parameter[] = [],
): Promise<Preflight> {
  const { bigquery, beneath, project, thresholds, known } = context;
  const bound = bind(sql, parameters);
  // The tables outside Data Hub it reads, shown next to its Resources also while something else keeps it from running.
  const outside = new Map<string, KnownTable>();
  const done = (fields: Partial<Preflight>): Preflight => {
    const problems = fields.problems ?? [];
    return {
      bytes: null,
      range: null,
      partitions: null,
      warnings: [],
      tables: [...outside.values()].map(({ key, fullName, name, layer, columns = [], partition }) => ({ key, fullName, name, layer, columns, partition })),
      columns: [],
      hiddenFields: [],
      lensable: true,
      ...fields,
      problems,
      thresholds: { approve: thresholds.approve, request: thresholds.request, above: thresholds.above ?? 'request' },
      unused: bound.unused,
      runnable: problems.length === 0 && fields.range !== undefined && fields.range !== null,
    };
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
  // of a Parameter stands where its @name is.
  const { tables, functions } = tablesOf(bound.sql);
  const read = new Set<QueryResource>();
  const others: typeof tables = [];
  for (const table of [...tables, ...functions]) {
    const resource = functions.includes(table) ? undefined : visible.find((candidate) => names(table.name, candidate.key, project));
    if (resource) read.add(resource);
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
  if (problems.length > 0) return done({ problems });

  // BigQuery gets each Resource, and each table outside Data Hub, by its full name in its own case, however it is written
  // (DEC-SR-44); a Resource this User, or a Lens, reads through its visible fields, as a subquery of them (TR-SR-53).
  const resolved = [...read, ...outside.values()];
  let dry: Awaited<ReturnType<BigQuery['dryRun']>>;
  try {
    dry = await bigquery.dryRun(forBigQuery(bound.sql, resolved, project), bound.parameters);
  } catch (error) {
    if (!(error instanceof BigQueryRefused)) throw error;
    const required = REQUIRES_FILTER.exec(error.message);
    const column = required?.[1]?.split(',')[0]?.trim();
    const resource = column ? [...read].find((candidate) => candidate.partition?.field === column) : undefined;
    return done({
      problems: [
        resource && column
          ? { kind: 'filterRequired', resource: { id: resource.id, displayName: resource.displayName }, column, fix: fixFor(sql, resource, project) }
          : { kind: 'invalid', message: error.message },
      ],
    });
  }
  if (dry.statementType !== 'SELECT') return done({ problems: [{ kind: 'notSelect', statementType: dry.statementType }] });

  // And again by what BigQuery reads: only its Resources and the tables outside Data Hub it may read, or the tables beneath them.
  // What BigQuery will not tell about a table beneath keeps the query from running, as a problem of the Pre-flight (EC-SR-05).
  let below: string[][];
  try {
    below = await Promise.all([...read, ...outside.values()].map((table) => beneath(table)));
  } catch (error) {
    if (!(error instanceof BigQueryRefused)) throw error;
    return done({ problems: [{ kind: 'invalid', message: `Data Hub cannot tell which tables this query reads beneath the tables it names: ${error.message}` }] });
  }
  const allowed = new Set(below.flat().map((table) => table.toLowerCase()));
  for (const table of dry.referencedTables) {
    if (!allowed.has(table.toLowerCase())) problems.push({ kind: 'outside', name: table, start: null, end: null });
  }

  const warnings: Warning[] = [];
  for (const resource of read) {
    if (!resource.partition || filtersOn(sql, resource.partition.field)) continue;
    const named = { id: resource.id, displayName: resource.displayName };
    const fix = fixFor(sql, resource, project);
    if (resource.partitionFilter === 'none') {
      // What it would read with the filter: one more dry run, which costs nothing.
      const filtered = fix ? bind(fix, parameters) : null;
      const bytesWithFilter = filtered ? await bigquery.dryRun(forBigQuery(filtered.sql, resolved, project), filtered.parameters).then((dryRun) => dryRun.bytes, () => null) : null;
      warnings.push({ kind: 'noPartitionFilter', resource: named, column: resource.partition.field, fix, bytesWithFilter });
    }
    else problems.push({ kind: 'filterRequired', resource: named, column: resource.partition.field, fix });
  }
  const range = rangeOf(dry.bytes, thresholds);
  // Above its ranges it goes to the Data Team, unless the Permission group of the User says it cannot run (runs.ranges).
  if (range === 'request' && thresholds.above === 'refuse') problems.push({ kind: 'tooLarge', bytes: dry.bytes, limit: thresholds.request });

  // The Owner Unit and the Data Team read the table itself; whether it also runs through the visible fields, as a Lens
  // reads it whoever runs it, is one more dry run, which costs nothing (TR-SR-53, DEC-RC-50).
  const seen = [...read].filter((resource) => resource.hasHiddenFields && !resource.through);
  let hiddenFields: string[] = [];
  let lensable = true;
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
  return done({ bytes: dry.bytes, range, partitions: dry.partitions, problems, warnings, columns: dry.columns ?? [], hiddenFields, lensable });
}
