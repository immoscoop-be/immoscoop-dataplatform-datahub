import { randomUUID } from 'node:crypto';
import type { ExcelKeyExchanger, ServiceCallerVerifier, TokenVerifier } from '@datahub/auth';
import { can, explores, ownerUnitOrDataTeam, rangesOf, reach } from '@datahub/contracts';
import { kindOf } from '@datahub/contracts/model-types';
import type { Form, GrantForm } from '@datahub/contracts/clearance';
import { formOnEveryRow, isPseudoColumn, PSEUDO_COLUMNS, type PseudoColumn, pseudoColumnsOf, type SourceAsk } from '@datahub/contracts/source-cte';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { forbidden, memberOf, ownerUnitsOf, permissionsOf } from './access.js';
import { type BigQuery, BigQueryRefused, BigQueryUnavailable, type Finished, type Page, ResultExpired } from './bigquery.js';
import { missingIn, missingOf } from './broken.js';
import { asLens, type Catalogue, CatalogueUnavailable, type QueryRequest, type QueryResource } from './catalogue.js';
import type { Missing, NamedResource, QueryKind } from './database.js';
import { edaRoutes, NOT_EXPLORER } from './eda-api.js';
import { type GroupOf, IdentityUnavailable } from './identity.js';
import { type ExcelRun, lensRoutes } from './lens-api.js';
import { bigQueryTable, outsideTable } from './outside.js';
import type { Lens, Lenses } from './lenses.js';
import { bind, type Parameter, parseParameters } from './parameters.js';
import { billedAtMost, notRunnable, type Preflight, preflight, type Problem, problemsOfSources, type ResourceOfQuery, sentOf, sentParameters, type Sourced, sound, type Thresholds } from './preflight.js';
import { projectRoutes } from './project-api.js';
import { runnableBy } from './runnable.js';
import type { Projects } from './projects.js';
import { type Choice, choicesOf, chosenParameters, type PreviewThrough, previewSql, type StorageReader, valuesSql, type Window, WINDOWS, windowFilter } from './preview.js';
import { type ListOptions, type Queries, type Query, type QueryOnResource, type Run, SHOWN, type Shown, type Viewer } from './queries.js';
import { type KnownTable, type Registry, RegistryUnavailable } from './registry.js';
import {
  assemble,
  convert,
  derive,
  inUserLines,
  newSource,
  numbered,
  parseSources,
  recentFilter,
  resolveSources,
  type ResourceSource,
  type SourceResource,
  shapeCte,
  sourcesRead,
  sourceTemplate,
  takenNames,
  withoutHidden,
  writeSources,
} from './sources.js';
import { cteName, ctesIn, forBigQuery, inOwnCase, namesIn, withCtes } from './sql.js';
import { createUpkeep, type Lost } from './upkeep.js';

export interface ApiOptions {
  queries: Queries;
  /** The Projects of Query, whose members share their queries (FR-SR-63, DEC-SR-47). */
  projects: Projects;
  /** Who may start a check of Lenses and queries: the scheduler once a day (DEC-LE-20), catalogue after a new Current Version (FR-SR-52). */
  checkers: ServiceCallerVerifier;
  /** The Lenses, made from queries and run on their pages (DEC-PF-30). */
  lenses: Lenses;
  catalogue: Catalogue;
  bigquery: BigQuery;
  /** The tables beneath a Resource, or a table outside Data Hub, as BigQuery reads them (see createBeneath). */
  beneath: (resource: Pick<QueryResource, 'key' | 'fullName' | 'partition'> & { through?: readonly string[] | null }) => Promise<string[]>;
  /** Which tables Data Hub knows besides its Resources, for a power user's query (FR-SR-56); without it, none. */
  registry?: Registry;
  /** The project the jobs run in: a Key in it may be written without its project. */
  project: string;
  /**
   * The ranges of one run of a Lens, for its size check, its growth and its daily check (DEC-SR-29, DEC-LE-11): about
   * the Lens, not one User. A query and a Preview run within the ranges of their User (`runs.ranges`).
   */
  thresholds: Thresholds;
  /** The size and partitions of a Resource, and its newest partitions (FR-SR-39, DEC-SR-39). */
  storage: StorageReader;
  /** Excel, which signs in with an Excel key, exchanged at identity for an Access Token (TR-PF-07, DEC-CH-06). */
  excel?: { exchanger: ExcelKeyExchanger; verifier: TokenVerifier };
  /**
   * The key of the hashes of Clearance, one per environment (DEC-PL-34, TR-SR-59): read when a Source CTE hashes, never
   * shown nor kept. Without it, or when it gives null, a Source CTE that hashes does not run.
   */
  hashKey?: () => Promise<string | null>;
  /**
   * How the User stands to a Group, from identity with their own Access Token: for Runnable by on a Group they manage
   * without being in it (DEC-UX-462). Without it, Runnable by works out the Groups they are in, and every Group for the
   * Data Team.
   */
  groupOf?: GroupOf;
  /** The clock: a day counted from today in a Filter is counted from today in Europe/Brussels (DEC-SR-62). The time now when absent. */
  now?: () => Date;
}

/** A page of a result has 100 rows (FR-SR-51). */
export const PAGE_SIZE = 100;
/** How many runs of its history a page holds at most (DEC-UX-74). */
const HISTORY_LIMIT = 50;
const NO_QUERY = { error: 'not_found', message: 'There is no such query, or it is not yours.' };
const NO_RESOURCE = { error: 'not_found', message: 'There is no such Resource, or you may not see it.' };

/**
 * What the Preview of a Resource reads for its User (DEC-SR-60): its whole table, for its Owner Unit and the Data Team;
 * otherwise the Source CTE of a colleague, with whether Clearance started and what they get of it where it has no field.
 */
type PreviewReads = { whole: true } | { whole: false; ask: SourceAsk; started: boolean; gets: Form; totals: { k: number; by: string }[] };

/**
 * What a colleague's Preview says beside its rows (DEC-UX-466): the form of each column they get masked or hashed, the
 * partition column they get masked or hashed where that leaves it without a window (DEC-SR-64), and why it has nothing
 * to show: the Resource in totals only, with the smallest group and the Clearance of each line in totals, or no field.
 */
interface PreviewSays {
  forms: Record<string, Exclude<GrantForm, 'view'>>;
  noWindow: { field: string; form: Exclude<GrantForm, 'view'> } | null;
  nothing: { reason: 'totals'; totals: { k: number; by: string }[] } | { reason: 'none' } | null;
}
/** The numbers on top of the tab History count the last 30 days (FR-SR-44). */
const MONTH = 30 * 86_400_000;
/** How far back Columns looks for queries of others that read a field before it is hidden (FR-RC-60). */
const READERS_SINCE = 90 * 86_400_000;

/**
 * A Resource as a new query, or a CTE added to one, selects it (TR-SR-53): its visible fields, and every field for its
 * Owner Unit and the Data Team while it is not published yet.
 */
const asStarted = (resource: QueryResource): QueryResource => (resource.published ? { ...resource, fields: resource.fields.filter((field) => !field.hidden) } : resource);

/** A Resource as the web app gets it with a query: without the columns query reads it through, which are its own. */
const withoutThrough = ({ through: _through, ...resource }: QueryResource) => resource;
const NOT_YOURS = { error: 'forbidden', message: 'Only who made a query, or who is in its Project, writes and runs it.' };
const ALL_QUERIES = 'Only who sees every query lists the queries of everyone.';

/**
 * A query as the web app gets it: without the SQL Data Hub keeps for its own checks (DEC-SR-44), nor the key of a query
 * opened from the EDA; with where such a query came from, `fromEda`, said under its question (DEC-ED-47).
 */
const shown = ({ checkSql: _checkSql, checkParameters: _checkParameters, checkThrough: _checkThrough, edaKey: _edaKey, ...query }: Query) => query;

/**
 * A run as the web app shows it: its SQL and values, what it read, its result's columns and how many rows.
 * Only who may read the query sees it (DEC-SR-31, `queries.seeOthers`).
 */
/** What a list that checks many runs read from catalogue already, so that it asks once per Resource (FR-SR-87). */
interface ReadInRequest {
  query: Query;
  sources: Map<string, Promise<ResourceSource | null>>;
  resources: Map<string, Promise<QueryResource | null>>;
}

function runView(run: Run) {
  return {
    ref: run.queryRef,
    number: run.number,
    sql: run.sql,
    parameters: run.parameters,
    state: run.state,
    error: run.error,
    userName: run.userName,
    // Run through Claude, or in the web app (DEC-CL-11).
    through: run.through,
    estimatedBytes: run.estimatedBytes,
    approved: run.approved,
    processedBytes: run.processedBytes,
    billedBytes: run.billedBytes,
    partitions: run.partitions,
    rowCount: run.rowCount,
    columns: run.columns,
    startedAt: run.startedAt,
    finishedAt: run.finishedAt,
  };
}

/**
 * A Source CTE that asks more than the User who runs gets now, as the callout of a Broken query shows it to them alone
 * (FR-SR-83): the field, what it asks and what they get. Per runner, so it is never kept and no Message goes.
 */
function shortOf(checked: Preflight): Missing | null {
  const problem = checked.problems.find((one) => one.kind === 'clearance' && one.started);
  if (problem?.kind !== 'clearance') return null;
  return {
    kind: 'column',
    name: problem.field ?? problem.source,
    since: new Date().toISOString(),
    clearance: { resource: problem.resource, source: problem.source, asked: problem.asked, gets: problem.gets },
  };
}

/** A Request as the bar of the Pre-flight and the panel show it (DEC-UX-116). */
const requestView = (request: QueryRequest | undefined) => (request ? { state: request.state, sentAt: request.createdAt, reads: request.reads, text: request.text } : null);

export interface QueryFields {
  name?: string;
  question?: string;
  resources?: string[];
  sql?: string;
  parameters?: Parameter[];
  /** The query a new one is started from, with another set of Resources (DEC-UX-73). */
  startedFrom?: string;
  /** What it asks of each of its Resources, as Source CTEs (FR-SR-79); without it, what its SQL reads, each field as it is. */
  sources?: SourceAsk[];
  /** The Project a new query is made in, at the end of its row (FR-SR-68). */
  project?: string;
  /** The Collection whose page started it with "New Lens", offered first when it becomes a Lens (DEC-UX-123). */
  forCollection?: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The fields of a new query, or of a change to one; a string says what does not fit. */
export function parseQuery(body: unknown, creating: boolean): QueryFields | string {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return 'Send a JSON object.';
  const fields = body as Record<string, unknown>;
  // Its Resources change in it too (FR-SR-67, DEC-SR-48).
  const known = new Set(creating ? ['name', 'question', 'resources', 'sql', 'parameters', 'sources', 'startedFrom', 'forCollection', 'project'] : ['name', 'question', 'resources', 'sql', 'parameters', 'sources']);
  const unknown = Object.keys(fields).find((key) => !known.has(key));
  if (unknown) return `A query has no field ${unknown} here.`;
  const result: QueryFields = {};
  if (fields.name !== undefined || creating) {
    // A query without a name cannot be run, so it has one from the start (FR-SR-45).
    if (typeof fields.name !== 'string' || fields.name.trim().length < 1 || fields.name.trim().length > 120) return 'The name has 1 to 120 characters.';
    result.name = fields.name.trim();
  }
  if (fields.question !== undefined) {
    if (typeof fields.question !== 'string' || fields.question.trim().length > 500) return 'The question has at most 500 characters.';
    result.question = fields.question.trim();
  }
  if (creating || fields.resources !== undefined) {
    const ids = fields.resources;
    // None only for a power user, who starts from SQL (FR-SR-56), or an empty query in a Project (FR-SR-68): the route checks that.
    if (!Array.isArray(ids) || ids.length > 10 || !ids.every((id) => typeof id === 'string' && /^[0-9a-f-]{36}$/i.test(id)) || new Set(ids).size !== ids.length) {
      return 'A query reads 1 to 10 Resources, each named once by its ID.';
    }
    result.resources = ids as string[];
  }
  if (fields.sql !== undefined) {
    if (typeof fields.sql !== 'string' || fields.sql.length > 100_000) return 'The SQL has at most 100,000 characters.';
    result.sql = fields.sql;
  }
  if (fields.parameters !== undefined) {
    const parameters = parseParameters(fields.parameters);
    if (typeof parameters === 'string') return parameters;
    result.parameters = parameters;
  }
  if (fields.sources !== undefined) {
    const sources = parseSources(fields.sources);
    if (typeof sources === 'string') return sources;
    result.sources = sources;
  }
  if (fields.startedFrom !== undefined) {
    if (typeof fields.startedFrom !== 'string' || !UUID.test(fields.startedFrom)) return 'A query is started from another by its ID.';
    result.startedFrom = fields.startedFrom.toLowerCase();
  }
  if (fields.forCollection !== undefined) {
    if (typeof fields.forCollection !== 'string' || !UUID.test(fields.forCollection)) return 'A query is started for a Collection by its ID.';
    result.forCollection = fields.forCollection.toLowerCase();
  }
  if (fields.project !== undefined) {
    if (typeof fields.project !== 'string' || !UUID.test(fields.project)) return 'A query is made in a Project by its ID.';
    result.project = fields.project.toLowerCase();
  }
  if (!creating && Object.keys(result).length === 0) return 'Send at least one field to change.';
  return result;
}

/** The SQL and Parameters to check or run, whether its author approves what it reads (DEC-SR-29), and a word for the Data Team. */
export function parseRun(body: unknown): { sql: string; parameters: Parameter[]; approve: boolean; text: string } | string {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return 'Send a JSON object.';
  const { sql, parameters = [], approve = false, text = '' } = body as Record<string, unknown>;
  if (typeof sql !== 'string' || sql.length > 100_000) return 'The SQL has at most 100,000 characters.';
  const parsed = parseParameters(parameters);
  if (typeof parsed === 'string') return parsed;
  if (typeof approve !== 'boolean') return 'approve is true or false.';
  if (typeof text !== 'string' || text.trim().length > 500) return 'A word for the Data Team has at most 500 characters.';
  return { sql, parameters: parsed, approve, text: text.trim() };
}

/** Whether two lists of Parameters are the same, to keep only what changed. */
const same = (a: readonly Parameter[], b: readonly Parameter[]) => JSON.stringify(a) === JSON.stringify(b);

/**
 * The routes of query (TR-SR-15, TR-SR-16): queries, their Pre-flight, their runs and the pages of a result.
 * Every route has the Access Token of the User, and refuses what their Permissions do not allow (TR-PL-06): a
 * query is written and run only by who made it, with `queries.make`, and seen by them and by who sees the queries
 * of others (DEC-LN-01, `queries.seeOthers`).
 */
export async function apiRoutes(app: FastifyInstance, options: ApiOptions): Promise<void> {
  const { queries, projects, lenses, catalogue, bigquery, beneath, project, thresholds, storage, checkers, excel, registry, groupOf } = options;
  /** What keeps queries and Lenses Broken while what they read is missing, and working again (FR-SR-52). */
  const upkeep = createUpkeep({ queries, lenses, catalogue, bigquery, project });
  const hashKey = options.hashKey ?? (async () => null);
  const clock = options.now ?? (() => new Date());

  function viewer(request: FastifyRequest): Viewer {
    const user = request.user;
    return { id: user?.sub ?? '', name: user?.name || user?.email || '', through: user?.client ?? null };
  }

  const authorization = (request: FastifyRequest) => request.headers.authorization ?? '';

  /** Whether a Resource is of an Owner Unit of the User: the Owner Unit of its Collection is one of their groups (FR-PL-05). */
  async function owns(request: FastifyRequest, resource: QueryResource): Promise<boolean> {
    if (resource.collectionId === null) return false;
    const ownerUnit = await catalogue.ownerUnit(resource.collectionId, authorization(request));
    return ownerUnit !== null && ownerUnitsOf(request).includes(ownerUnit);
  }

  /**
   * Whether the User may read the query (DEC-SR-31, DEC-SR-41): their own; with `queries.seeOthers`, every query, or
   * those on the Resources of their Owner Units, as the History of a Resource shows them. The runs of a Lens carry
   * its SQL, which only who sees every query reads here; a User runs it on its page (FR-LE-14).
   */
  async function readable(request: FastifyRequest, query: Query): Promise<boolean> {
    const others = reach(permissionsOf(request), 'queries.seeOthers');
    if (others === 'every') return true;
    if (query.kind === 'lens') return false;
    if (query.ownerId === viewer(request).id) return true;
    // In a Project, everyone in it reads its queries, unless one reads a Resource they may not see: then it is locked
    // to them, its name only on the page of the Project (DEC-SR-47, OP-UX-97).
    if (query.kind === 'query' && (await projects.ofQuery(query.id, viewer(request).id))?.member) {
      const seenNow = await Promise.all(query.resources.map((named) => catalogue.resource(named.id, authorization(request))));
      if (seenNow.every((resource) => resource !== null)) return true;
    }
    if (others !== 'theirs') return false;
    for (const named of query.resources) {
      const resource = await catalogue.resource(named.id, authorization(request));
      if (resource && (await owns(request, resource))) return true;
    }
    return false;
  }

  /** The query, if the User may read it; otherwise answered as not found. */
  async function seen(request: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply): Promise<Query | undefined> {
    const query = await queries.get(request.params.id);
    try {
      if (!query || !(await readable(request, query))) {
        void reply.code(404).send(NO_QUERY);
        return undefined;
      }
      return await current(request, query);
    } catch (error) {
      unavailable(error, reply, request);
      return undefined;
    }
  }

  /** Whether the User writes and runs this query: they made it, or they are in its Project (DEC-SR-47). */
  async function writable(request: FastifyRequest, query: Query): Promise<boolean> {
    if (query.ownerId === viewer(request).id) return true;
    return query.kind === 'query' && (await projects.ofQuery(query.id, viewer(request).id))?.member === true;
  }

  /**
   * The query, if the User writes and runs it, theirs or one of a Project they are in, and they may make queries
   * (`queries.make`, OP-UX-98).
   */
  async function own(request: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply): Promise<Query | undefined> {
    if (!can(permissionsOf(request), 'queries.make')) {
      void forbidden(reply, 'queries.make', 'Only who may make queries writes and runs one.');
      return undefined;
    }
    const query = await seen(request, reply);
    if (query && !(await writable(request, query))) {
      void reply.code(403).send(NOT_YOURS);
      return undefined;
    }
    if (query?.kind === 'lens') {
      void reply.code(403).send({ error: 'forbidden', message: 'A Lens runs on its own page.' });
      return undefined;
    }
    // The runs of the EDA-Probes of a Resource are kept by query, but run only from its EDA (TR-ED-04).
    if (query?.kind === 'eda') {
      void reply.code(403).send({ error: 'forbidden', message: 'An EDA-Probe runs from the EDA of its Resource.' });
      return undefined;
    }
    return query;
  }

  /**
   * Its Resources as catalogue gives them to this User now; for a Lens, and the runs of one, read through their visible
   * fields whoever runs it (TR-SR-53).
   */
  async function resourcesOf(
    request: FastifyRequest,
    query: { resources: NamedResource[]; kind?: QueryKind },
    lens = query.kind === 'lens',
    /** What catalogue answered in this request already, by Resource, for a list that checks many runs. */
    kept?: Map<string, Promise<QueryResource | null>>,
  ): Promise<ResourceOfQuery[]> {
    const read = (id: string) => catalogue.resource(id, authorization(request));
    return Promise.all(
      query.resources.map(async (named) => {
        if (kept && !kept.has(named.id)) kept.set(named.id, read(named.id));
        const resource = await (kept?.get(named.id) ?? read(named.id));
        return { named, resource: resource && lens ? asLens(resource) : resource };
      }),
    );
  }

  /**
   * A Resource as a Source CTE is made for it: its fields as the User sees them, its partition column, and the condition
   * on its recent partitions a new Source CTE of it starts its Filter with (DEC-SR-62).
   */
  const sourceResource = (resource: QueryResource): SourceResource => ({
    id: resource.id,
    key: resource.key,
    fields: resource.fields.map((field) => field.name),
    partition: resource.partition?.field ?? null,
    recent: recentFilter(resource.partition, resource.fields),
  });

  /**
   * What each Resource of these Source CTEs gives the User who runs, now (TR-SR-56). A Lens reads no Hidden Field, whoever
   * runs it (DEC-RC-50): before Clearance, they are Not Offered to its runs.
   */
  async function sourcedFor(
    request: FastifyRequest,
    asks: readonly SourceAsk[],
    lens = false,
    /** What catalogue answered in this request already, by Resource, for a list that checks many runs. */
    kept?: Map<string, Promise<ResourceSource | null>>,
  ): Promise<Sourced> {
    const ids = [...new Set(asks.map((ask) => ask.resource))];
    const read = (id: string) => catalogue.source(id, authorization(request));
    const facts = new Map<string, ResourceSource | null>(
      await Promise.all(
        ids.map(async (id) => {
          if (kept && !kept.has(id)) kept.set(id, read(id));
          const source = await (kept?.get(id) ?? read(id));
          return [id, source && lens ? withoutHidden(source) : source] as const;
        }),
      ),
    );
    return { asks, facts, hashKey };
  }

  /**
   * A query of before Source CTEs, turned into one that reads them as it is first read again (DEC-SR-55), with the fields
   * its reader sees: only once each of its Resources is seen, so that none loses a field it read.
   */
  async function current(request: FastifyRequest, query: Query): Promise<Query> {
    if (query.kind !== 'query' || query.sources !== null) return query;
    const resources = await resourcesOf(request, query);
    if (resources.some((entry) => entry.resource === null)) return query;
    const { sql, sources } = convert(query.sql, resources.map(({ resource }) => sourceResource(resource as QueryResource)), project);
    return (await queries.convert(query.id, sql, sources)) ?? query;
  }

  /**
   * A Lens of before Source CTEs, turned into one that reads them as it is first read again (DEC-SR-55): through the
   * visible fields of its Resources, as every Lens reads whoever runs it (DEC-RC-50), as catalogue gives them to query
   * itself. Only once each of its Resources is found.
   */
  async function currentLens(lens: Lens): Promise<Lens> {
    if (lens.sources !== null || !catalogue.hiddenFields) return lens;
    const found = await Promise.all(lens.resources.map((named) => catalogue.hiddenFields?.(named.id) ?? Promise.resolve(null)));
    const resources: SourceResource[] = [];
    for (const [index, named] of lens.resources.entries()) {
      const entry = found[index];
      if (!entry) return lens;
      const hidden = new Set(entry.hidden.map((field) => field.field));
      resources.push({ id: named.id, key: named.key, fields: entry.fields.filter((field) => !hidden.has(field)), partition: entry.partition });
    }
    const { sql, sources } = convert(lens.sql, resources, project);
    return (await lenses.convert(lens.id, sql, sources)) ?? lens;
  }

  /** The fields a Source CTE of one of these Resources can read: those the User sees of it. */
  const fieldsIn = (resources: ResourceOfQuery[]) => (id: string) => {
    const resource = resources.find((entry) => entry.named.id === id)?.resource;
    return resource ? sourceResource(resource) : undefined;
  };

  /**
   * The SQL and Parameters of the User kept, when they changed, with its Source CTEs following what the SQL reads now
   * (FR-SR-80): until the User chooses their fields one by one, each field the SQL names, a new one as it is.
   */
  async function saved(request: FastifyRequest, query: Query, body: { sql: string; parameters: Parameter[] }, resources: ResourceOfQuery[]): Promise<Query> {
    if (body.sql === query.sql && same(body.parameters, query.parameters)) return query;
    const sources = query.sources ? derive(body.sql, query.sources, fieldsIn(resources)) : undefined;
    return (await queries.update(query.id, { sql: body.sql, parameters: body.parameters, ...(sources ? { sources } : {}) }, viewer(request))) ?? query;
  }

  /**
   * The Pre-flight of SQL on these Resources. Given the request of a power user, who has `queries.outside`, it also
   * reads the tables Data Hub knows that are no Resource, as registry answers them for that User (FR-SR-56). With Source
   * CTEs, it reads them as the User who runs gets them now, and checks them first (FR-SR-79, FR-SR-83).
   */
  const check = async (
    sql: string,
    parameters: Parameter[],
    resources: ResourceOfQuery[],
    ranges: Thresholds,
    request?: FastifyRequest,
    sources?: { asks: readonly SourceAsk[] | null; for: FastifyRequest; lens?: boolean },
  ): Promise<Preflight> => {
    const outside = request && registry && can(permissionsOf(request), 'queries.outside');
    const known = outside ? (keys: string[]) => registry.knownTables(keys, authorization(request)) : undefined;
    const sourced = sources?.asks ? await sourcedFor(sources.for, sources.asks, sources.lens) : undefined;
    return preflight(sql, resources, { bigquery, beneath, project, thresholds: ranges, known, sources: sourced, now: clock() }, parameters);
  };

  /**
   * The ranges of one run (DEC-SR-29): those of the User for a query and a Preview (`runs.ranges`); for a run of a
   * Lens those of Data Hub, which measured the Lens itself (FR-LE-08).
   */
  const rangesFor = (request: FastifyRequest, kind: QueryKind): Required<Thresholds> =>
    kind === 'lens' ? { approve: thresholds.approve, request: thresholds.request, above: 'request' } : rangesOf(permissionsOf(request));

  /**
   * The SQL as BigQuery gets it: each Resource the User sees, and each table outside Data Hub a power user reads,
   * by its full name in its own case (DEC-SR-44, FR-SR-56).
   */
  const ownCase = (sql: string, resources: ResourceOfQuery[], outside: Preflight['tables'] = []): string =>
    inOwnCase(sql, [...resources.flatMap((entry) => (entry.resource ? [entry.resource] : [])), ...outside], project);

  /** The SQL as BigQuery runs it: in its own case, and through the visible fields where this User or a Lens reads so (TR-SR-53). */
  const toBigQuery = (sql: string, resources: ResourceOfQuery[], outside: Preflight['tables'] = []): string =>
    forBigQuery(sql, [...resources.flatMap((entry) => (entry.resource ? [entry.resource] : [])), ...outside], project);

  /**
   * The Requests on the query of who runs it, newest first (DEC-SR-36): a query runs with the rights of whoever runs
   * it, its maker or someone of its Project (FR-SR-65).
   */
  async function requestsOf(request: FastifyRequest, query: Query): Promise<QueryRequest[]> {
    return (await catalogue.requests(query.id, authorization(request))).filter((sent) => sent.writerId === viewer(request).id);
  }

  /** Where a query started: the query, by its name now, and after which of its runs (DEC-UX-73). */
  async function startedFromOf(query: Query) {
    if (!query.startedFrom) return null;
    const from = await queries.get(query.startedFrom);
    return from ? { id: from.id, name: from.name, afterRun: query.startedAfterRun } : null;
  }

  /** A query as its page shows it: its Resources as the User may see them now, its last run, its Request and where it started. */
  async function queryView(request: FastifyRequest, query: Query) {
    const resources = (await resourcesOf(request, query)).map(({ named, resource }) =>
      resource ? { visible: true, ...withoutThrough(resource) } : { visible: false, id: named.id, displayName: named.displayName },
    );
    const [last, runs, requests, startedFrom, lens, hidden, inProject, mayWrite] = await Promise.all([
      queries.lastRun(query.id),
      queries.runCount(query.id),
      requestsOf(request, query),
      startedFromOf(query),
      // The Lens it is used as: made from it, or opened as it in Query (DEC-LE-03, DEC-LE-18).
      lenses.ofQuery(query.id).then((made) => made ?? (query.forLens ? lenses.get(query.forLens) : undefined)),
      queries.hidden(query.id, viewer(request).id),
      projects.ofQuery(query.id, viewer(request).id),
      writable(request, query),
    ]);
    return {
      ...shown(query),
      mine: query.ownerId === viewer(request).id,
      // The Project it is in, and whether the User writes and runs it: theirs, or of a Project they are in (DEC-SR-47).
      project: inProject ? { id: inProject.id, name: inProject.name } : null,
      // Who changed its SQL last, and when, so that two in it at once see each other's changes (OP-UX-99).
      sqlChanged: query.sqlChangedAt ? { at: query.sqlChangedAt, by: { id: query.sqlChangedById, name: query.sqlChangedByName } } : null,
      editable: mayWrite && can(permissionsOf(request), 'queries.make'),
      // Whether the User hid it from their panel (DEC-UX-138).
      hidden,
      resources,
      lastRun: last ? runView(last) : null,
      runs,
      request: requestView(requests[0]),
      startedFrom,
      // The Lens it is used as, with a link to it (DEC-LE-03).
      lens: lens
        ? { id: lens.id, name: lens.name, collectionId: lens.collectionId, state: lens.state, createdAt: lens.createdAt, version: lens.version, range: lens.range, reads: lens.reads }
        : null,
    };
  }

  /** catalogue or BigQuery not answering is answered as 503, never guessed. */
  function unavailable(error: unknown, reply: FastifyReply, request: FastifyRequest): FastifyReply | undefined {
    if (error instanceof CatalogueUnavailable || error instanceof BigQueryUnavailable || error instanceof RegistryUnavailable || error instanceof IdentityUnavailable) {
      request.log.error({ err: error }, 'A service query depends on did not answer');
      return reply.code(503).send({ error: 'unavailable', message: 'Data Hub cannot check this query right now; try again in a moment.' });
    }
    throw error;
  }

  app.get<{ Querystring: { all?: string; from?: string; to?: string; show?: string; q?: string; limit?: string } }>('/queries', async (request, reply) => {
    const who = viewer(request);
    const all = request.query.all === 'true';
    if (all && reach(permissionsOf(request), 'queries.seeOthers') !== 'every') return forbidden(reply, 'queries.seeOthers', ALL_QUERIES);
    const options = listOptions(request.query);
    if (typeof options === 'string') return reply.code(400).send({ error: 'invalid_request', message: options });
    const list = await queries.list(who, all, options);
    // The label of a query that went to the Data Team (DEC-UX-116); the list shows without it rather than not at all.
    const latest = new Map<string, QueryRequest>();
    try {
      for (const sent of await catalogue.requests(null, authorization(request))) if (!latest.has(sent.subjectId)) latest.set(sent.subjectId, sent);
    } catch (error) {
      if (!(error instanceof CatalogueUnavailable)) throw error;
      request.log.warn({ err: error }, 'catalogue did not tell the Requests; the queries are listed without them');
    }
    return { queries: list.map((item) => ({ ...item, request: requestView(latest.get(item.id)) })) };
  });

  // How many queries each day holds, in the time zone of the User, for the periods and chips of the panel (DEC-UX-137, DEC-UX-139).

  // Who else has a query of a Project open, while the User has it open too; and who changed its SQL last (OP-UX-99).
  app.put<{ Params: { id: string } }>('/queries/:id/presence', async (request, reply) => {
    const query = await seen(request, reply);
    if (!query) return reply;
    // Only who writes it is in it; who only reads it, as the Data Team may, sees them without being seen.
    const others = (await queries.present(query.id, viewer(request), await writable(request, query))).filter((one) => one.id !== viewer(request).id);
    const now = await queries.get(query.id);
    return {
      others,
      sqlChanged: now?.sqlChangedAt ? { at: now.sqlChangedAt, by: { id: now.sqlChangedById, name: now.sqlChangedByName } } : null,
    };
  });
  app.get<{ Querystring: { all?: string; tz?: string } }>('/queries/days', async (request, reply) => {
    const who = viewer(request);
    const all = request.query.all === 'true';
    if (all && reach(permissionsOf(request), 'queries.seeOthers') !== 'every') return forbidden(reply, 'queries.seeOthers', ALL_QUERIES);
    const timeZone = request.query.tz ?? 'UTC';
    if (!isTimeZone(timeZone)) return reply.code(400).send({ error: 'invalid_request', message: 'tz is a time zone, such as Europe/Brussels.' });
    return { days: await queries.days(who, all, timeZone) };
  });

  // Hides a query from the panel of the User, or shows it again; for them alone (DEC-UX-138).
  for (const [method, hidden] of [['PUT', true], ['DELETE', false]] as const) {
    app.route<{ Params: { id: string } }>({
      method,
      url: '/queries/:id/hidden',
      handler: async (request, reply) => {
        const query = await seen(request, reply);
        if (!query) return reply;
        await queries.hide(query.id, viewer(request).id, hidden);
        return { hidden };
      },
    });
  }

  /**
   * The SQL and Source CTEs a new query starts with (FR-SR-46, FR-SR-79): as sent; the SQL sent, with the Source CTEs of
   * the query it is started from for the Resources they share and a new one for each other (DEC-UX-73); SQL that names
   * the Keys of its Resources, turned to read their Source CTEs (DEC-SR-55); or else the fields of its first Resource.
   */
  function startedWith(fields: QueryFields, resources: QueryResource[], from: SourceAsk[] | null): { sql: string; sources: SourceAsk[] } {
    if (fields.sources) return { sql: fields.sql ?? '', sources: fields.sources };
    if (fields.sql !== undefined && from) {
      const kept = from.filter((ask) => resources.some((resource) => resource.id === ask.resource));
      const taken = takenNames(fields.sql, kept);
      const added = resources.filter((resource) => !kept.some((ask) => ask.resource === resource.id)).map((resource) => newSource(fields.sql as string, sourceResource(resource), taken));
      return { sql: fields.sql, sources: derive(fields.sql, [...kept, ...added], (id) => sourceOf(resources, id)) };
    }
    if (fields.sql !== undefined) return convert(fields.sql, resources.map(sourceResource), project);
    const taken = new Set<string>();
    const shown = resources.map(asStarted);
    const sources = shown.map((resource) => newSource('select *', sourceResource(resource), taken));
    const first = shown[0];
    // Its recent partitions in the Filter of its line, where that can say them; else in its SQL, as before (DEC-SR-62).
    const inFilter = (sources[0]?.rows.length ?? 0) > 0;
    return { sql: sourceTemplate(first && { name: (sources[0] as SourceAsk).name, fields: first.fields, partition: inFilter ? null : first.partition }, shown.length > 1), sources };
  }
  const sourceOf = (resources: QueryResource[], id: string) => {
    const resource = resources.find((one) => one.id === id);
    return resource ? sourceResource(resource) : undefined;
  };

  app.post<{ Body: unknown }>('/queries', async (request, reply) => {
    if (!can(permissionsOf(request), 'queries.make')) return forbidden(reply, 'queries.make', 'Only who may make queries makes one.');
    const fields = parseQuery(request.body, true);
    if (typeof fields === 'string') return reply.code(400).send({ error: 'invalid_request', message: fields });
    // Without Resources only for a power user, who starts from SQL and reads tables outside Data Hub (FR-SR-56), and
    // as an empty query in a Project, which gets its Resources in it (FR-SR-68).
    if (fields.resources?.length === 0 && !fields.project && !can(permissionsOf(request), 'queries.outside')) {
      return reply.code(400).send({ error: 'invalid_request', message: 'A query reads 1 to 10 Resources, each named once by its ID.' });
    }
    const who = viewer(request);
    if (fields.project && !(await projects.isMember(fields.project, who.id))) return reply.code(404).send({ error: 'not_found', message: 'There is no such Project, or you are not in it.' });
    try {
      // Another set of Resources is a new query, started from one the User may read, after its last run (DEC-UX-73).
      let startedFrom: { id: string; afterRun: number | null } | undefined;
      let from: Query | undefined;
      if (fields.startedFrom) {
        from = await queries.get(fields.startedFrom);
        if (!from || !(await readable(request, from))) return reply.code(400).send({ error: 'invalid_request', message: 'A query is started from one you may see.' });
        startedFrom = { id: from.id, afterRun: (await queries.lastRun(from.id))?.number ?? null };
      }
      const found = await Promise.all((fields.resources ?? []).map((id) => catalogue.resource(id, authorization(request))));
      const resources = found.filter((resource): resource is QueryResource => resource !== null);
      if (resources.length !== found.length) return reply.code(400).send({ error: 'invalid_request', message: 'A query reads only Resources you may see.' });
      const named: NamedResource[] = resources.map(({ id, key, displayName }) => ({ id, key, displayName }));
      if (fields.sources?.some((source) => !named.some((resource) => resource.id === source.resource))) {
        return reply.code(400).send({ error: 'invalid_request', message: 'A Source CTE reads one of the Resources of its query.' });
      }
      const started = startedWith(fields, resources, from?.sources ?? null);
      const query = await queries.create({
        owner: who,
        name: fields.name as string,
        question: fields.question ?? '',
        resources: named,
        sql: started.sql,
        sources: started.sources,
        parameters: fields.parameters ?? [],
        startedFrom,
        forCollection: fields.forCollection,
      });
      // At the end of the row of its Project (FR-SR-68), which holds any number of queries (DEC-SR-49).
      if (fields.project) await projects.addQuery(fields.project, query.id, who);
      return reply.code(201).send({ query: await queryView(request, query) });
    } catch (error) {
      return unavailable(error, reply, request);
    }
  });

  /**
   * The SQL with a CTE for each Resource and table added, at its start (FR-SR-59, DEC-UX-225), for the sheet to show
   * before they are added: Resources the User sees, and for a power user tables Data Hub knows outside them (FR-SR-58).
   */
  app.post<{ Body: { sql?: unknown; resources?: unknown; tables?: unknown } }>('/queries/ctes', async (request, reply) => {
    const { sql, resources = [], tables = [] } = request.body ?? {};
    const list = (value: unknown) => Array.isArray(value) && value.length <= 10 && value.every((entry) => typeof entry === 'string' && entry.length <= 1024);
    if (typeof sql !== 'string' || sql.length > 100_000 || !list(resources) || !list(tables) || (resources as string[]).length + (tables as string[]).length === 0) {
      return reply.code(400).send({ error: 'invalid_request', message: 'Name the SQL, and 1 to 10 Resources by their ID or tables by their Key.' });
    }
    if ((tables as string[]).length > 0 && !(registry && can(permissionsOf(request), 'queries.outside'))) {
      return reply.code(403).send({ error: 'forbidden', message: 'Only who may query tables outside Data Hub adds one.', permission: 'queries.outside' });
    }
    try {
      const found = await Promise.all((resources as string[]).map((id) => catalogue.resource(id, authorization(request))));
      if (found.some((resource) => resource === null)) return reply.code(400).send({ error: 'invalid_request', message: 'A query reads only Resources you may see.' });
      const keys = (tables as string[]).map((key) => key.toLowerCase());
      const known = keys.length > 0 && registry ? await registry.knownTables(keys, authorization(request)) : [];
      const outside = keys.map((key) => known.find((table) => table.key === key && !table.resource));
      if (outside.some((table) => table === undefined)) return reply.code(400).send({ error: 'invalid_request', message: 'Add only tables Data Hub knows that are no Resource.' });
      // A table outside Data Hub comes in as a CTE in the SQL; a Resource as a Source CTE, which its SQL reads by name and
      // the sheet shows as Data Hub writes it (FR-SR-79).
      const added = withCtes(
        sql,
        (outside as KnownTable[]).map((table) => ({ key: table.key, fullName: table.fullName, fields: (table.columns ?? []).map(({ name, dataType }) => ({ name, dataType })), partition: table.partition })),
      );
      const taken = ctesIn(added.sql);
      const sources = (found as QueryResource[]).map(asStarted).map((resource) => ({ resource, ask: newSource('select *', sourceResource(resource), taken) }));
      return { sql: added.sql, ctes: [...sources.map(({ resource, ask }) => shapeCte(ask, resource.fullName).sql), ...added.ctes], sources: sources.map(({ ask }) => ({ resource: ask.resource, name: ask.name })) };
    } catch (error) {
      return unavailable(error, reply, request);
    }
  });

  /**
   * What Data Hub knows of a table outside it, for a power user who double-clicks its name in the SQL (FR-SR-62,
   * DEC-UX-247): from dbt as registry answers it for this User, and from BigQuery now, its metadata only, which BigQuery
   * does not bill. A table registry knows that is no Resource, without BigQuery what dbt knew; or a table only BigQuery
   * knows in the project of Data Hub, by its full name in its own case when given as `name` (DEC-SR-50, DEC-UX-368).
   */
  app.get<{ Querystring: { key?: string; name?: string } }>('/outside-table', async (request, reply) => {
    if (!(registry && can(permissionsOf(request), 'queries.outside'))) {
      return reply.code(403).send({ error: 'forbidden', message: 'Only who may query tables outside Data Hub reads what Data Hub knows of one.', permission: 'queries.outside' });
    }
    const key = (request.query.key ?? '').trim().toLowerCase();
    if (key.length > 1024 || !/^[^\s.,`]+\.[^\s.,`]+\.[^\s.,`]+$/.test(key)) {
      return reply.code(400).send({ error: 'invalid_request', message: 'Name the table by its Key, project.dataset.table.' });
    }
    const named = (request.query.name ?? '').trim().replace(/`/g, '');
    try {
      const answered = await registry.knownTables([key], authorization(request));
      const table = answered.find((known) => known.key === key && !known.resource);
      if (!table) {
        // A Resource stays one; a table registry does not know, BigQuery may have in the project of Data Hub.
        const fullName = named.toLowerCase() === key ? named : key;
        if (answered.some((known) => known.key === key) || key.split('.')[0] !== project.toLowerCase()) {
          return reply.code(404).send({ error: 'not_found', message: 'Data Hub knows no such table outside its Resources.' });
        }
        const live = await bigquery.describe(fullName).catch((error: unknown) => {
          if (error instanceof BigQueryRefused) return null;
          throw error;
        });
        if (!live) return reply.code(404).send({ error: 'not_found', message: 'BigQuery has no such table in the project of Data Hub.' });
        return { table: outsideTable(bigQueryTable(fullName, live), live) };
      }
      const live = await bigquery.describe(table.fullName).catch((error: unknown) => {
        request.log.warn({ err: error, table: table.fullName }, 'BigQuery did not describe a table outside Data Hub; what dbt knew stands instead');
        return null;
      });
      return { table: outsideTable(table, live) };
    } catch (error) {
      return unavailable(error, reply, request);
    }
  });

  app.get<{ Params: { id: string } }>('/queries/:id', async (request, reply) => {
    const query = await seen(request, reply);
    if (!query) return reply;
    try {
      return { query: await queryView(request, query) };
    } catch (error) {
      return unavailable(error, reply, request);
    }
  });

  // Its history: every run a variation of its SQL and values, newest first, a page at a time (DEC-UX-74).
  app.get<{ Params: { id: string }; Querystring: { before?: string; limit?: string } }>('/queries/:id/runs', async (request, reply) => {
    const before = request.query.before === undefined ? undefined : Number(request.query.before);
    const limit = Number(request.query.limit ?? '20');
    if ((before !== undefined && (!Number.isInteger(before) || before < 1)) || !Number.isInteger(limit) || limit < 1 || limit > HISTORY_LIMIT) {
      return reply.code(400).send({ error: 'invalid_request', message: `before is a run number, and limit a number from 1 to ${HISTORY_LIMIT}.` });
    }
    const query = await seen(request, reply);
    if (!query) return reply;
    const runs = await queries.runs(query.id, { before, limit });
    // Whether the User may see the rows of each run of theirs now, and if not why: the check that opening its rows makes
    // (FR-SR-87, DEC-SR-54), asked once per Resource for the whole list. Without catalogue the list comes without it; the
    // rows themselves are checked when they are asked.
    const kept: ReadInRequest = { query, sources: new Map(), resources: new Map() };
    const me = viewer(request).id;
    let checks: (Problem[] | null)[] = runs.map(() => null);
    try {
      checks = await Promise.all(
        runs.map(async (run) => {
          if (run.userId !== me || run.state !== 'done') return null;
          const short = await notCleared(request, run, kept);
          return short.length > 0 ? short : null;
        }),
      );
    } catch (error) {
      if (!(error instanceof CatalogueUnavailable)) throw error;
      request.log.warn({ err: error }, 'The runs are listed without whether their rows show: catalogue did not answer');
    }
    return { runs: runs.map((run, index) => ({ ...runView(run), notCleared: checks[index] ?? null })) };
  });

  app.patch<{ Params: { id: string }; Body: unknown }>('/queries/:id', async (request, reply) => {
    const fields = parseQuery(request.body, false);
    if (typeof fields === 'string') return reply.code(400).send({ error: 'invalid_request', message: fields });
    const before = await own(request, reply);
    if (!before) return reply;
    const { resources: ids, sources: given, ...rest } = fields;
    // Its Resources change in it, each one the User may see (FR-SR-67, DEC-SR-48); each run keeps those it read.
    let resources: NamedResource[] | undefined;
    let sources: SourceAsk[] | undefined;
    try {
      let seenNow: QueryResource[] | undefined;
      if (ids) {
        const found = await Promise.all(ids.map((id) => catalogue.resource(id, authorization(request))));
        if (found.some((resource) => resource === null)) return reply.code(400).send({ error: 'invalid_request', message: 'A query reads only Resources you may see.' });
        seenNow = found as QueryResource[];
        resources = seenNow.map(({ id, key, displayName }) => ({ id, key, displayName }));
      }
      const set = resources ?? before.resources;
      if (given) {
        if (given.some((source) => !set.some((resource) => resource.id === source.resource))) {
          return reply.code(400).send({ error: 'invalid_request', message: 'A Source CTE reads one of the Resources of its query.' });
        }
        sources = given;
      } else if (before.sources && (ids || rest.sql !== undefined)) {
        // A Resource added comes in as a Source CTE, one taken out takes its Source CTE with it (FR-SR-79).
        const sql = rest.sql ?? before.sql;
        const visible = seenNow ?? (await resourcesOf(request, before)).flatMap((entry) => (entry.resource ? [entry.resource] : []));
        const kept = before.sources.filter((source) => set.some((resource) => resource.id === source.resource));
        const taken = takenNames(sql, kept);
        const added = visible.filter((resource) => !kept.some((source) => source.resource === resource.id)).map((resource) => newSource(sql, sourceResource(resource), taken));
        sources = derive(sql, [...kept, ...added], (id) => sourceOf(visible, id));
      }
    } catch (error) {
      return unavailable(error, reply, request);
    }
    const query = await queries.update(before.id, { ...rest, ...(resources ? { resources } : {}), ...(sources ? { sources } : {}) }, viewer(request));
    return { query: query && shown(query) };
  });

  /**
   * What a Pre-flight or a run tells about a query of the User (FR-SR-52, FR-SR-53). SQL that can run is kept,
   * as BigQuery reads it, for the checks without them, and makes a Broken query work again. A table or a
   * column not found has Data Hub check what reads a Resource whose table is gone, and dry-run what the query
   * itself read before: only if that misses something too is it Broken, as a typo is not.
   */
  async function kept(request: FastifyRequest, query: Query, run: { sql: string; parameters: Parameter[] }, resources: ResourceOfQuery[], checked: Preflight): Promise<Query> {
    if (query.kind === 'lens') return query;
    // SQL that reads more than one run of this User may is still SQL that runs: it is kept, and works (runs.ranges).
    if (sound(checked)) {
      if (query.kind !== 'query') return query;
      // The check reads through the visible fields where its User does, as catalogue gives them when it runs (TR-SR-53).
      const through = resources.flatMap((entry) => (entry.resource?.through ? [entry.resource.key] : []));
      const sent = sentOf.get(checked);
      if (sent) {
        // The check without its User reads the shape of its Source CTEs: the tables and fields they read (FR-SR-52).
        const shapes = sent.asked.flatMap((ask) => {
          const resource = resources.find((entry) => entry.named.id === ask.resource)?.resource;
          return resource ? [shapeCte(ask, resource.fullName, namesIn(run.sql, pseudoColumnsOf(resource.partition)))] : [];
        });
        await queries.keepCheck(query.id, assemble(ownCase(run.sql, resources, checked.tables), shapes).sql, run.parameters, through);
        return query.broken ? upkeep.query(query, null, request.log) : query;
      }
      await queries.keepCheck(query.id, ownCase(run.sql, resources, checked.tables), run.parameters, through);
      return query.broken ? upkeep.query(query, null, request.log) : query;
    }
    const missing = missingIn(checked);
    return missing ? lost(request, query, missing) : query;
  }

  /** A run, a Pre-flight or a Preview did not find a table or a column (FR-SR-52, the third moment). */
  async function lost(request: FastifyRequest, query: Query, missing: Lost): Promise<Query> {
    // A Preview reads one Resource, made afresh from its fields: what it misses is of that Resource.
    const gone = query.resources.filter((resource) => query.kind === 'preview' || (missing.kind === 'table' && resource.key === missing.name.toLowerCase()));
    await upkeep.lost(
      gone.map((resource) => resource.id),
      request.log,
    );
    if (query.kind !== 'query' || !query.checkSql) return (await queries.get(query.id)) ?? query;
    const again = await upkeep.checkOf(query);
    if (!again.works && again.missing) return upkeep.query(query, again.missing, request.log);
    return (await queries.get(query.id)) ?? query;
  }

  // The Pre-flight while the SQL is written (FR-SR-36); it keeps what is written, so nothing is lost.
  app.post<{ Params: { id: string }; Body: unknown }>('/queries/:id/preflight', async (request, reply) => {
    const body = parseRun(request.body);
    if (typeof body === 'string') return reply.code(400).send({ error: 'invalid_request', message: body });
    const query = await own(request, reply);
    if (!query) return reply;
    try {
      const resources = await resourcesOf(request, query);
      const now = await saved(request, query, body, resources);
      const checked = await check(body.sql, body.parameters, resources, rangesFor(request, now.kind), request, { asks: now.sources, for: request });
      // Whether it is Broken now, for the callout on top of it and Run (FR-SR-53, DEC-UX-160); for its User alone when a
      // Source CTE asks more than they get now (FR-SR-83).
      const after = await kept(request, now, body, resources, checked);
      // Its Source CTEs as they follow the SQL now, for the lines of its Resources at the top of the editor (FR-SR-79).
      return { preflight: checked, broken: after.broken ?? shortOf(checked), sources: now.sources };
    } catch (error) {
      return unavailable(error, reply, request);
    }
  });

  // A run (FR-SR-41): the same checks again, then BigQuery with a byte limit and a label with the User (FR-SR-27).
  app.post<{ Params: { id: string }; Body: unknown }>('/queries/:id/runs', async (request, reply) => {
    const body = parseRun(request.body);
    if (typeof body === 'string') return reply.code(400).send({ error: 'invalid_request', message: body });
    const query = await own(request, reply);
    if (!query) return reply;
    // SQL run without a Pre-flight of it is kept first, with its Source CTEs following it (FR-SR-80).
    let now = query;
    if (query.sources && body.sql !== query.sql) {
      try {
        now = await saved(request, query, body, await resourcesOf(request, query));
      } catch (error) {
        return unavailable(error, reply, request);
      }
    }
    return execute(request, reply, now, body);
  });

  /**
   * Runs a query of the User: checked again, then a job of BigQuery, the run kept in the Query Log. For Excel,
   * its first rows, at most `excel.rows`, instead of the first page: as CSV (DEC-CH-06), or as `excel.send` sends them, as
   * OData (DEC-CH-07).
   */
  async function execute(
    request: FastifyRequest,
    reply: FastifyReply,
    query: Query,
    body: { sql: string; parameters: Parameter[]; approve: boolean; sources?: readonly SourceAsk[] | null },
    excel?: ExcelRun,
  ) {
    let checked: Preflight;
    let resources: ResourceOfQuery[];
    let accepted = false;
    let now: Query;
    const ranges = rangesFor(request, query.kind);
    try {
      resources = await resourcesOf(request, query);
      // A Lens runs with its own Source CTEs; a query with those it keeps (FR-SR-79).
      checked = await check(body.sql, body.parameters, resources, ranges, request, { asks: body.sources !== undefined ? body.sources : query.sources, for: request });
      now = await kept(request, query, body, resources, checked);
      // Above its ranges it runs once the Data Team accepted a Request of its author: every run after, also with other SQL (DEC-SR-36).
      if (checked.runnable && checked.range === 'request') accepted = (await requestsOf(request, query)).some((sent) => sent.state === 'accepted');
    } catch (error) {
      return unavailable(error, reply, request);
    }
    if (!checked.runnable) return reply.code(409).send({ error: 'not_runnable', message: 'This query cannot run as it is.', preflight: checked, broken: now.broken ?? shortOf(checked) });
    if (checked.range === 'request' && !accepted) {
      return reply.code(409).send({ error: 'request_needed', message: 'This query reads more than one run may without the Data Team: they accept it first.', preflight: checked });
    }
    if (checked.range !== 'free' && !body.approve) {
      return reply.code(409).send({ error: 'approval_needed', message: 'This query reads enough to need your approval.', preflight: checked });
    }

    const who = viewer(request);
    const bound = bind(body.sql, body.parameters);
    const estimated = checked.bytes ?? 0;
    // With Source CTEs, BigQuery gets them first, as written for the User who runs (FR-SR-79), and the run keeps what it
    // asked, so that its result shows only to whoever could run it again (FR-SR-87).
    const sent = sentOf.get(checked);
    const run = await queries.startRun({ query, user: who, sql: body.sql, parameters: body.parameters, estimatedBytes: estimated, approved: checked.range !== 'free', sources: sent?.asked ?? null });
    try {
      const finished = await bigquery.run(sent ? sent.sql : toBigQuery(bound.sql, resources, checked.tables), {
        // Never more than the second threshold without an accepted Request (DEC-SR-29); with one, or for a User who
        // approves any run themselves (DEC-PL-12), a little above the Pre-flight.
        maximumBytesBilled: billedAtMost(estimated, ranges, accepted || (ranges.above === 'approve' && estimated > ranges.request)),
        labels: { 'datahub-user': label(who.id), 'datahub-query': run.queryRef },
        requestId: randomUUID(),
        pageSize: excel ? excel.rows : PAGE_SIZE,
        parameters: sent ? sentParameters(sent) : bound.parameters,
      });
      const done = await queries.finishRun(run.id, {
        jobId: finished.jobId,
        jobLocation: finished.location,
        processedBytes: finished.processedBytes,
        billedBytes: finished.billedBytes,
        partitions: finished.partitions,
        rowCount: finished.totalRows,
        columns: finished.columns,
      });
      if (excel) {
        const rows = await firstRows(finished, excel.rows);
        if (excel.send) return excel.send(reply, { columns: finished.columns, rows, total: finished.totalRows, queryRef: done.queryRef });
        return sendCsv(reply, finished, rows, done.queryRef);
      }
      // A Preview gives each column with whether it is a Hidden Field, which only its Owner Unit and the Data Team read (TR-SR-53).
      if (query.kind === 'preview') {
        const hidden = new Set(resources.flatMap((entry) => (entry.resource?.fields ?? []).filter((field) => field.hidden).map((field) => field.name.toLowerCase())));
        const page = pageView(finished, 1);
        return reply.code(201).send({ run: runView(done), page: { ...page, columns: page.columns.map((column) => ({ ...column, hidden: hidden.has(column.name.toLowerCase()) })) } });
      }
      return reply.code(201).send({ run: runView(done), page: pageView(finished, 1) });
    } catch (error) {
      // Its places on the lines of the User (FR-SR-86).
      const message = error instanceof Error ? (sent ? inUserLines(error.message, sent) : error.message) : String(error);
      const failed = await queries.failRun(run.id, message);
      if (error instanceof BigQueryRefused) {
        // What the run did not find, as its Pre-flight might have (FR-SR-52, the third moment).
        const missing = missingOf(error.message);
        const after = missing ? await lost(request, now, missing) : now;
        return reply.code(422).send({ error: 'failed', message, run: runView(failed), broken: after.broken });
      }
      return unavailable(error, reply, request);
    }
  }

  /** The first rows of a result for Excel, read on from the same job where BigQuery gave fewer, at most `limit` (DEC-CH-06). */
  async function firstRows(finished: Finished, limit: number): Promise<(string | null)[][]> {
    const rows = finished.rows.slice(0, limit);
    while (rows.length < Math.min(limit, finished.totalRows)) {
      const page = await bigquery.page(finished, rows.length, limit - rows.length);
      if (page.rows.length === 0) break;
      rows.push(...page.rows.slice(0, limit - rows.length));
    }
    return rows;
  }

  /**
   * The result for Excel as CSV with a header of its column names (DEC-CH-06). Its Query ID is in a header, so that the
   * run can be traced back (FR-LN-06).
   */
  async function sendCsv(reply: FastifyReply, finished: Finished, rows: (string | null)[][], queryRef: string) {
    const cell = (value: string | null) => (value === null ? '' : /[",\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value);
    const lines = [finished.columns.map((column) => cell(column.name)).join(','), ...rows.map((row) => row.map(cell).join(','))];
    return reply
      .code(200)
      .header('content-type', 'text/csv; charset=utf-8')
      .header('cache-control', 'no-store')
      .header('x-datahub-query-id', queryRef)
      .header('x-datahub-rows', `${rows.length} of ${finished.totalRows}`)
      .send(`\ufeff${lines.join('\r\n')}\r\n`);
  }

  // A Request to the Data Team to run it above its ranges (MSG-QRY-01, DEC-UX-116): sent for its author, with the
  // Pre-flight of Data Hub rather than any number of the web app, and kept by catalogue until answered.
  app.post<{ Params: { id: string }; Body: unknown }>('/queries/:id/requests', async (request, reply) => {
    const body = parseRun(request.body);
    if (typeof body === 'string') return reply.code(400).send({ error: 'invalid_request', message: body });
    const query = await own(request, reply);
    if (!query) return reply;
    return sendRequest(request, reply, query, body);
  });

  /** Sends a query of the User to the Data Team, above their ranges only, unless their Permission group sends none (`runs.ranges`). */
  async function sendRequest(request: FastifyRequest, reply: FastifyReply, query: Query, body: { sql: string; parameters: Parameter[]; text: string; sources?: readonly SourceAsk[] | null }) {
    const ranges = rangesFor(request, query.kind);
    if (ranges.above === 'refuse') return forbidden(reply, 'runs.ranges', 'Your Permission group sends no query to the Data Team: above its ranges, a query does not run.');
    try {
      // A colleague's Preview with the Source CTE it reads (DEC-SR-60); a query with those it keeps.
      const checked = await check(body.sql, body.parameters, await resourcesOf(request, query), ranges, request, { asks: body.sources !== undefined ? body.sources : query.sources, for: request });
      if (!checked.runnable) return reply.code(409).send({ error: 'not_runnable', message: 'This query cannot run as it is.', preflight: checked });
      if (checked.range !== 'request') return reply.code(409).send({ error: 'not_needed', message: 'This query runs without the Data Team.', preflight: checked });
      if (body.sql !== query.sql || !same(body.parameters, query.parameters)) await queries.update(query.id, { sql: body.sql, parameters: body.parameters }, viewer(request));
      const sent = await catalogue.sendRequest({ queryId: query.id, name: query.name, reads: checked.bytes ?? 0, threshold: ranges.request, text: body.text }, authorization(request));
      return reply.code(201).send({ request: requestView(sent), preflight: checked, queryId: query.id });
    } catch (error) {
      return unavailable(error, reply, request);
    }
  }

  /** The Resource, if the User may see it, as catalogue answers with their token. */
  async function resourceOf(request: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply): Promise<QueryResource | undefined> {
    try {
      const resource = UUID.test(request.params.id) ? await catalogue.resource(request.params.id, authorization(request)) : null;
      if (!resource) void reply.code(404).send(NO_RESOURCE);
      return resource ?? undefined;
    } catch (error) {
      unavailable(error, reply, request);
      return undefined;
    }
  }

  // Its size and partitions, from BigQuery without reading it (FR-SR-39); for a view, of the table beneath.
  app.get<{ Params: { id: string } }>('/resources/:id/storage', async (request, reply) => {
    const resource = await resourceOf(request, reply);
    if (!resource) return reply;
    try {
      const found = await storage.of(resource);
      return {
        storage: found && { key: found.key, bytes: found.bytes, rows: found.rows, partitions: found.partitions, modifiedAt: found.modifiedAt, beneath: found.key.toLowerCase() !== resource.key },
      };
    } catch (error) {
      if (error instanceof BigQueryRefused) return { storage: null };
      return unavailable(error, reply, request);
    }
  });

  // The first row of a Resource on one of its date fields, for the line under Reliable Since (FR-RC-31, DEC-RC-33).
  app.get<{ Params: { id: string }; Querystring: { field?: string } }>('/resources/:id/first-row', async (request, reply) => {
    const resource = await resourceOf(request, reply);
    if (!resource) return reply;
    const field = resource.fields.find((one) => one.name === request.query.field);
    if (!field || kindOf(field.dataType) !== 'date' || !/^[A-Za-z_][A-Za-z0-9_]{0,299}$/.test(field.name)) {
      return reply.code(400).send({ error: 'invalid_request', message: 'The field is one of its fields of type DATE, DATETIME or TIMESTAMP.' });
    }
    try {
      return { firstRow: await storage.firstRow(resource, field.name) };
    } catch (error) {
      return unavailable(error, reply, request);
    }
  });

  /**
   * What the Preview of a Resource reads for the User (DEC-SR-60): its Owner Unit and the Data Team read the whole table,
   * every field as it is; a colleague reads its Source CTE, written from their Sight as for a query of theirs, each field
   * they get on every row they see in the form their Clearances give it, a field they do not get left out and the rows
   * they do not see left out. Before Clearance that is every field but its Hidden Fields, each as it is, as before. A
   * colleague who gets no field on its rows, only totals, gets a Source CTE without fields: a Preview has nothing to show
   * them. Null where catalogue does not give them the Resource.
   */
  async function previewReads(request: FastifyRequest, resource: QueryResource): Promise<PreviewReads | null> {
    const ownerUnit = resource.collectionId ? await catalogue.ownerUnit(resource.collectionId, authorization(request)) : null;
    if (ownerUnitOrDataTeam(memberOf(request), ownerUnit)) return { whole: true };
    const source = await catalogue.source(resource.id, authorization(request));
    if (!source) return null;
    const fields = source.fields.flatMap((field) => {
      const sight = source.sight.fields.find((one) => one.field === field.name);
      const form = sight ? formOnEveryRow(sight, [], source.sight).form : 'none';
      return form === 'view' || form === 'masked' || form === 'hashed' ? [{ field: field.name, form }] : [];
    });
    const gets: Form = source.sight.totals.length > 0 ? 'totals' : 'none';
    const totals = source.sight.totals.map(({ k, by }) => ({ k, by }));
    return { whole: false, ask: { name: cteName(resource.key), resource: resource.id, rows: [], fields }, started: source.started, gets, totals };
  }

  /** What the Preview says to a colleague beside its rows (DEC-UX-466); nothing for its Owner Unit and the Data Team. */
  function previewSays(resource: QueryResource, reads: PreviewReads): PreviewSays {
    if (reads.whole) return { forms: {}, noWindow: null, nothing: null };
    const forms: PreviewSays['forms'] = {};
    for (const { field, form } of reads.ask.fields) if (form !== 'view') forms[field] = form;
    const partition = resource.partition && !isPseudoColumn(resource.partition.field) ? resource.partition.field : null;
    const form = partition === null ? undefined : forms[partition];
    return {
      forms,
      noWindow: partition !== null && form !== undefined ? { field: partition, form } : null,
      nothing: reads.ask.fields.length > 0 ? null : reads.gets === 'totals' ? { reason: 'totals', totals: reads.totals } : { reason: 'none' },
    };
  }

  /** Why the Preview of a colleague has nothing to show them: they get no field of its rows, only totals or nothing (DEC-SR-60). */
  const nothingToShow = (resource: QueryResource, reads: PreviewReads): Problem | null =>
    reads.whole || reads.ask.fields.length > 0
      ? null
      : { kind: 'clearance', resource: { id: resource.id, displayName: resource.displayName }, source: reads.ask.name, reason: 'totals', field: null, asked: null, gets: reads.gets, started: reads.started };

  /**
   * What a Preview of this Resource is, for its window and choices: its filter, its choices and its SQL (FR-SR-38). A
   * colleague's filters and sorts on its partition column only where they get it as it is, or where it is a pseudo-column
   * of the partitioning, which comes as it is (DEC-SR-59 (3)); otherwise it reads without a window. They choose by a
   * field they get as it is only (DEC-SR-60).
   */
  async function previewOf(resource: QueryResource, window: Window, reads: PreviewReads) {
    const partition = resource.partition;
    const pseudo = partition !== null && isPseudoColumn(partition.field);
    const asItIs = (field: string) => reads.whole || reads.ask.fields.some((one) => one.field === field && one.form === 'view');
    const windowed = partition && (pseudo || asItIs(partition.field)) ? partition : null;
    const from = windowed ? await storage.newest(resource, window) : null;
    const dataType = windowed
      ? pseudo
        ? PSEUDO_COLUMNS[windowed.field.toUpperCase() as PseudoColumn]
        : (resource.fields.find((field) => field.name === windowed.field)?.dataType ?? null)
      : null;
    const filter = windowed ? windowFilter(windowed.field, dataType, windowed.unit, from, window) : null;
    const through: PreviewThrough | undefined = reads.whole ? undefined : { name: reads.ask.name, fields: reads.ask.fields.map((one) => one.field), ordered: windowed !== null };
    return { from, filter, windowed, through, choices: choicesOf(resource).filter((choice) => asItIs(choice.field)) };
  }

  const windowOf = (value: unknown): Window | null => (WINDOWS.includes(value as Window) ? (value as Window) : null);
  const named = (resource: QueryResource): NamedResource => ({ id: resource.id, key: resource.key, displayName: resource.displayName });
  const previewName = (resource: QueryResource) => `Preview · ${resource.displayName}`;

  // The choices of a Preview, for its window: at most 100 values each, read in one small query that passes
  // the Pre-flight and is kept in the Query Log, not in the history of the previews (DEC-SR-37, DEC-SR-40).
  app.post<{ Params: { id: string }; Body: unknown }>('/resources/:id/preview/choices', async (request, reply) => {
    if (!previews(request, reply)) return reply;
    const window = windowOf((request.body as { window?: unknown } | undefined)?.window ?? 4);
    if (!window) return reply.code(400).send({ error: 'invalid_request', message: `The window is ${WINDOWS.join(', ')} partitions.` });
    const resource = await resourceOf(request, reply);
    if (!resource) return reply;
    try {
      const reads = await previewReads(request, resource);
      if (!reads) return reply.code(404).send(NO_RESOURCE);
      const says = previewSays(resource, reads);
      if (nothingToShow(resource, reads)) return { window: null, choices: [], ...says };
      const { from, filter, windowed, through, choices } = await previewOf(resource, window, reads);
      const values = choices.length > 0 ? await valuesOf(request, resource, filter, choices, reads.whole ? undefined : { through: through as PreviewThrough, ask: reads.ask }) : new Map<string, string[]>();
      return {
        window: windowed ? { field: windowed.field, unit: windowed.unit, from, window } : null,
        choices: choices.map(({ field, dataType, role, kind }) => ({ field, dataType, role, kind, values: values.get(field) ?? null })),
        ...says,
      };
    } catch (error) {
      return unavailable(error, reply, request);
    }
  });

  /**
   * The values of the choices, when reading them passes the Pre-flight and costs nothing to approve. A colleague's come
   * from the Source CTE of the Resource, from the rows they see only (DEC-SR-60).
   */
  async function valuesOf(request: FastifyRequest, resource: QueryResource, filter: string | null, choices: Choice[], colleague?: { through: PreviewThrough; ask: SourceAsk }): Promise<Map<string, string[]>> {
    const sql = valuesSql(resource, filter, choices, colleague?.through.name);
    const ranges = rangesFor(request, 'preview');
    const checked = await check(sql, [], [{ named: named(resource), resource }], ranges, undefined, colleague ? { asks: [colleague.ask], for: request } : undefined);
    if (!checked.runnable || checked.range !== 'free') return new Map();
    const sent = sentOf.get(checked);
    const who = viewer(request);
    const query = await queries.previewFor(who, named(resource), previewName(resource));
    const run = await queries.startRun({ query, user: who, sql, parameters: [], estimatedBytes: checked.bytes ?? 0, approved: false, purpose: 'values', sources: sent?.asked ?? null });
    try {
      const finished = await bigquery.run(sent ? sent.sql : forBigQuery(sql, [resource], project), {
        maximumBytesBilled: ranges.approve,
        labels: { 'datahub-user': label(who.id), 'datahub-query': run.queryRef },
        requestId: randomUUID(),
        pageSize: 1,
        ...(sent ? { parameters: sentParameters(sent) } : {}),
      });
      await queries.finishRun(run.id, {
        jobId: finished.jobId,
        jobLocation: finished.location,
        processedBytes: finished.processedBytes,
        billedBytes: finished.billedBytes,
        partitions: finished.partitions,
        rowCount: finished.totalRows,
        columns: finished.columns,
      });
      const row = finished.rows[0] ?? [];
      return new Map(finished.columns.map((column, index) => [column.name, row[index] ? (JSON.parse(row[index] as string) as unknown[]).map(String) : []]));
    } catch (error) {
      await queries.failRun(run.id, error instanceof Error ? error.message : String(error));
      if (error instanceof BigQueryRefused) return new Map();
      throw error;
    }
  }

  /** Whether the User may Preview a Resource (`resources.preview`); otherwise answered. */
  function previews(request: FastifyRequest, reply: FastifyReply): boolean {
    if (can(permissionsOf(request), 'resources.preview')) return true;
    void forbidden(reply, 'resources.preview', 'Only who may Preview a Resource does.');
    return false;
  }

  /** The SQL and Parameters of a Preview, from what the User chose, if they may Preview it; otherwise answered. */
  async function previewRun(request: FastifyRequest<{ Params: { id: string }; Body: unknown }>, reply: FastifyReply) {
    if (!previews(request, reply)) return undefined;
    const body = (request.body ?? {}) as { window?: unknown; values?: unknown; approve?: unknown; text?: unknown };
    const window = windowOf(body.window ?? 4);
    if (!window) return void reply.code(400).send({ error: 'invalid_request', message: `The window is ${WINDOWS.join(', ')} partitions.` });
    if (body.approve !== undefined && typeof body.approve !== 'boolean') return void reply.code(400).send({ error: 'invalid_request', message: 'approve is true or false.' });
    if (body.text !== undefined && (typeof body.text !== 'string' || body.text.trim().length > 500)) {
      return void reply.code(400).send({ error: 'invalid_request', message: 'A word for the Data Team has at most 500 characters.' });
    }
    const resource = await resourceOf(request, reply);
    if (!resource) return undefined;
    const reads = await previewReads(request, resource);
    if (!reads) return void reply.code(404).send(NO_RESOURCE);
    const { filter, choices, through } = await previewOf(resource, window, reads);
    const parameters = chosenParameters(choices, body.values);
    if (typeof parameters === 'string') return void reply.code(400).send({ error: 'invalid_request', message: parameters });
    const sql = previewSql(resource, filter, parameters.map((parameter) => parameter.name), through);
    return {
      resource,
      sql,
      parameters,
      approve: body.approve === true,
      text: typeof body.text === 'string' ? body.text.trim() : '',
      // A colleague's reads its Source CTE, which its run keeps, as a run of a query does (FR-SR-87); the Owner Unit's
      // and the Data Team's read the table, as before.
      sources: reads.whole ? undefined : [reads.ask],
      nothing: nothingToShow(resource, reads),
    };
  }

  // The Pre-flight of a Preview: what it scans and how many partitions, before it runs (FR-SR-36).
  app.post<{ Params: { id: string }; Body: unknown }>('/resources/:id/preview/preflight', async (request, reply) => {
    try {
      const preview = await previewRun(request, reply);
      if (!preview) return reply;
      const known = await queries.previewOf(viewer(request), preview.resource.id);
      const ranges = rangesFor(request, 'preview');
      const [checked, requests] = await Promise.all([
        preview.nothing
          ? notRunnable([preview.nothing], ranges)
          : check(preview.sql, preview.parameters, [{ named: named(preview.resource), resource: preview.resource }], ranges, undefined, preview.sources ? { asks: preview.sources, for: request } : undefined),
        known ? requestsOf(request, known) : Promise.resolve([]),
      ]);
      // A Preview that does not find its table or a column has Data Hub check what reads the Resource (FR-SR-52).
      if (missingIn(checked)) await upkeep.lost([preview.resource.id], request.log);
      // Above its ranges its bar says whether a Request of the User waits, or was accepted (DEC-UX-116).
      return { preflight: checked, queryId: known?.id ?? null, request: requestView(requests[0]) };
    } catch (error) {
      return unavailable(error, reply, request);
    }
  });

  // A Preview runs as a run of the previews of the Resource by the User, one item in the panel of Query (FR-SR-38).
  app.post<{ Params: { id: string }; Body: unknown }>('/resources/:id/preview/runs', async (request, reply) => {
    try {
      const preview = await previewRun(request, reply);
      if (!preview) return reply;
      if (preview.nothing) return nothingShown(request, reply, preview.nothing);
      const query = await queries.previewFor(viewer(request), named(preview.resource), previewName(preview.resource));
      return execute(request, reply, query, preview);
    } catch (error) {
      return unavailable(error, reply, request);
    }
  });

  /** A Preview that has nothing to show its User does not run, nor go to the Data Team (DEC-SR-60). */
  const nothingShown = (request: FastifyRequest, reply: FastifyReply, problem: Problem) =>
    reply.code(409).send({ error: 'not_runnable', message: 'This Preview has nothing to show you: your Clearances give no field of its rows.', preflight: notRunnable([problem], rangesFor(request, 'preview')) });

  // Above its ranges a Preview goes to the Data Team too (DEC-SR-29, MSG-QRY-01).
  app.post<{ Params: { id: string }; Body: unknown }>('/resources/:id/preview/requests', async (request, reply) => {
    try {
      const preview = await previewRun(request, reply);
      if (!preview) return reply;
      if (preview.nothing) return nothingShown(request, reply, preview.nothing);
      const query = await queries.previewFor(viewer(request), named(preview.resource), previewName(preview.resource));
      return sendRequest(request, reply, query, preview);
    } catch (error) {
      return unavailable(error, reply, request);
    }
  });

  // Who reads these fields of a Resource, for its Owner Unit and the Data Team before they hide them (FR-RC-60): the
  // Lenses whose SQL names one as a word, and how many queries of other Users, no Previews, ran in the last 90 days
  // with SQL that names one (TR-SR-53).
  app.get<{ Params: { id: string }; Querystring: { fields?: string } }>('/resources/:id/readers', async (request, reply) => {
    const fields = [...new Set((request.query.fields ?? '').split(',').map((field) => field.trim()).filter((field) => field.length > 0))];
    if (fields.length === 0 || fields.length > 1000 || fields.some((field) => field.length > 300)) {
      return reply.code(400).send({ error: 'invalid_request', message: 'Name 1 to 1000 fields, separated by commas.' });
    }
    const resource = await resourceOf(request, reply);
    if (!resource) return reply;
    if (!resource.canHideFields) return reply.code(403).send({ error: 'forbidden', message: 'Only its Owner Unit and the Data Team see who reads the fields of a Resource.' });
    try {
      const [all, ran] = await Promise.all([lenses.list(), queries.ranOn(resource.id, new Date(Date.now() - READERS_SINCE), viewer(request).id)]);
      const reading = all.filter((lens) => lens.resources.some((named) => named.id === resource.id) && namesIn(lens.sql, fields).length > 0);
      const naming = new Set(ran.filter((run) => namesIn(run.sql, fields).length > 0).map((run) => run.queryId));
      return {
        lenses: reading.map((lens) => ({ id: lens.id, name: lens.name, page: `/lenses/${encodeURIComponent(lens.id)}`, fields: namesIn(lens.sql, fields) })),
        queries: naming.size,
      };
    } catch (error) {
      return unavailable(error, reply, request);
    }
  });

  // The queries on a Resource, for its tab History: for who sees every query, and on the Resources of their Owner Units
  // for who sees those (DEC-SR-41, FR-SR-44, `queries.seeOthers`).
  app.get<{ Params: { id: string } }>('/resources/:id/queries', async (request, reply) => {
    const resource = await resourceOf(request, reply);
    if (!resource) return reply;
    const others = reach(permissionsOf(request), 'queries.seeOthers');
    try {
      if (others !== 'every' && !(others === 'theirs' && (await owns(request, resource)))) {
        return forbidden(reply, 'queries.seeOthers', 'Only who sees the queries of others on this Resource sees the queries on it.');
      }
    } catch (error) {
      return unavailable(error, reply, request);
    }
    const who = viewer(request);
    const found = await queries.on(resource.id);
    // The runs of a Lens by every User are one row, the Lens, made by its author (DEC-UX-90).
    const rows: (Omit<QueryOnResource, 'lensOf'> & { lensOf: string | null })[] = [];
    const byLens = new Map<string, (typeof rows)[number]>();
    for (const query of found) {
      if (query.kind !== 'lens' || !query.lensOf) {
        rows.push(query);
        continue;
      }
      const row = byLens.get(query.lensOf);
      if (row) {
        // The newest run comes first, so it stays the last run of the Lens.
        row.runs += query.runs;
        continue;
      }
      const lens = await lenses.get(query.lensOf);
      if (!lens) continue;
      // A Lens row carries the red dot of the Lens itself (DEC-UX-81).
      const first = { ...query, id: lens.id, name: lens.name, ownerId: lens.authorId, ownerName: lens.authorName, broken: lens.broken };
      byLens.set(query.lensOf, first);
      rows.push(first);
    }
    const recent = rows.filter((query) => query.lastRunAt !== null && query.lastRunAt.getTime() > Date.now() - MONTH);
    return {
      summary: {
        queries: recent.length,
        lenses: recent.filter((query) => query.kind === 'lens').length,
        colleagues: new Set(found.filter((query) => query.lastRunAt !== null && query.lastRunAt.getTime() > Date.now() - MONTH).map((query) => query.ownerId)).size,
      },
      queries: rows.map(({ ownerId, ...query }) => ({ ...query, mine: ownerId === who.id })),
    };
  });

  // A page of a result, read from the same run (FR-SR-51, DEC-SR-30); only who ran it reads it.
  app.get<{ Params: { ref: string }; Querystring: { page?: string } }>('/runs/:ref/rows', async (request, reply) => {
    const run = await queries.run(request.params.ref);
    if (!run || run.userId !== viewer(request).id) return reply.code(404).send({ error: 'not_found', message: 'There is no such run, or it is not yours.' });
    const page = Number(request.query.page ?? '1');
    const pages = Math.max(1, Math.ceil((run.rowCount ?? 0) / PAGE_SIZE));
    if (!Number.isInteger(page) || page < 1 || page > pages) return reply.code(400).send({ error: 'invalid_request', message: `The page is a number from 1 to ${pages}.` });
    if (run.state !== 'done' || !run.jobId || !run.jobLocation) return reply.code(409).send({ error: 'not_done', message: 'This run has no result.' });
    try {
      // The rows of an EDA-Probe only to who explores its Resource now: its Owner Unit and the Data Team (DEC-SR-60).
      if (!(await exploresRun(request, run))) return reply.code(403).send(NOT_EXPLORER);
      // Its rows show only to whoever could run that run now: the check of a run, on what it asked (FR-SR-87, DEC-SR-54).
      const short = await notCleared(request, run);
      if (short.length > 0) {
        return reply.code(403).send({ error: 'not_cleared', message: 'Your Clearances do not give everything this run asked, now: its rows are not shown.', problems: short });
      }
      return { page: pageView(await bigquery.page({ jobId: run.jobId, location: run.jobLocation }, (page - 1) * PAGE_SIZE, PAGE_SIZE), page) };
    } catch (error) {
      if (error instanceof ResultExpired) return reply.code(410).send({ error: 'expired', message: 'BigQuery no longer keeps the result of this run.' });
      return unavailable(error, reply, request);
    }
  });

  /** Whether the User explores every Resource a run of an EDA-Probe read, now (DEC-SR-60); true for a run of any other kind. */
  async function exploresRun(request: FastifyRequest, run: Run): Promise<boolean> {
    const query = await queries.get(run.queryId);
    if (query?.kind !== 'eda') return true;
    for (const { resource } of await resourcesOf(request, run)) {
      const ownerUnit = resource?.collectionId ? await catalogue.ownerUnit(resource.collectionId, authorization(request)) : null;
      if (!resource || !explores(memberOf(request), ownerUnit)) return false;
    }
    return true;
  }

  /**
   * What keeps a run of before from showing its rows to whoever opens it now (FR-SR-87): what it asked of each Resource
   * that their Clearances do not give now, or a Resource they no longer see. A run of before Source CTEs asked what its
   * SQL reads, every field it names, Hidden Fields included (DEC-SR-55). A Preview shows its rows to its Owner Unit and
   * the Data Team, who read the whole table; to anyone else as a run of a query (DEC-SR-60). An EDA-Probe is checked by
   * the EDA it was run from.
   */
  async function notCleared(request: FastifyRequest, run: Run, kept?: ReadInRequest): Promise<Problem[]> {
    const query = kept?.query ?? (await queries.get(run.queryId));
    if (!query || (query.kind !== 'query' && query.kind !== 'lens' && query.kind !== 'preview')) return [];
    if (query.kind === 'preview') {
      const [entry] = await resourcesOf(request, run, false, kept?.resources);
      const ownerUnit = entry?.resource?.collectionId ? await catalogue.ownerUnit(entry.resource.collectionId, authorization(request)) : null;
      if (entry?.resource && ownerUnitOrDataTeam(memberOf(request), ownerUnit)) return [];
    }
    let asks = run.sources;
    if (!asks) {
      const all = await Promise.all(run.resources.map(async (named) => ({ named, found: catalogue.hiddenFields ? await catalogue.hiddenFields(named.id) : null })));
      const seen = await resourcesOf(request, run, false, kept?.resources);
      const resources = all.map(({ named, found }, index) => ({
        id: named.id,
        key: named.key,
        fields: found?.fields ?? seen[index]?.resource?.fields.map((field) => field.name) ?? [],
        partition: found?.partition ?? seen[index]?.resource?.partition?.field ?? null,
      }));
      const converted = convert(run.sql, resources, project);
      asks = sourcesRead(converted.sql, converted.sources);
    }
    if (asks.length === 0) return [];
    // A run of a Lens read no Hidden Field, whoever ran it (DEC-RC-50).
    const sourced = await sourcedFor(request, asks, query.kind === 'lens', kept?.sources);
    const gone: Problem[] = run.resources.flatMap((named) =>
      asks.some((ask) => ask.resource === named.id) && !sourced.facts.get(named.id) ? [{ kind: 'notVisible' as const, resource: { id: named.id, displayName: named.displayName } }] : [],
    );
    // A run keeps its Filters with the plain values it ran with (DEC-SR-62); these are its own again, should one not be.
    const plain = resolveSources(asks, (id) => sourced.facts.get(id), run.startedAt, run.parameters);
    const written = writeSources(plain.asks, (id) => sourced.facts.get(id));
    return [
      ...gone,
      ...problemsOfSources(
        [...plain.problems, ...written.problems],
        (id) => run.resources.find((named) => named.id === id),
        (id) => sourced.facts.get(id)?.started ?? true,
      ),
    ];
  }

  // Show SQL (FR-SR-85): what Data Hub sends to BigQuery for the User who asks, read only, the Source CTEs written from
  // their Sight before the SQL of the query, with BigQuery's line numbers and theirs. The key of the hashes shows only as
  // its name, `@clearance_hash_key`; the values of the conditions Data Hub writes come with it, a Parameter in a Filter
  // with the value the query has now and a day counted from today as today's (DEC-SR-62).
  app.get<{ Params: { id: string } }>('/queries/:id/sql', async (request, reply) => {
    const query = await seen(request, reply);
    if (!query) return reply;
    if (!query.sources) {
      const plain = { sql: query.sql, offset: 0 };
      return { sql: plain.sql, offset: 0, lines: numbered(plain), ctes: [], parameters: [] };
    }
    try {
      const bound = bind(query.sql, query.parameters).sql;
      const asked = sourcesRead(bound, query.sources);
      const sourced = await sourcedFor(request, asked);
      const plain = resolveSources(asked, (id) => sourced.facts.get(id), clock(), query.parameters);
      const written = writeSources(plain.asks, (id) => sourced.facts.get(id), bound);
      const problems = [
        ...query.resources.flatMap((named) =>
          asked.some((ask) => ask.resource === named.id) && !sourced.facts.get(named.id) ? [{ kind: 'notVisible' as const, resource: { id: named.id, displayName: named.displayName } }] : [],
        ),
        ...problemsOfSources(
          [...plain.problems, ...written.problems],
          (id) => query.resources.find((named) => named.id === id),
          (id) => sourced.facts.get(id)?.started ?? true,
        ),
      ];
      if (problems.length > 0) return reply.code(409).send({ error: 'not_runnable', message: 'Data Hub writes no Source CTE for you that asks more than you get now.', problems });
      const assembled = assemble(query.sql, written.ctes);
      return { sql: assembled.sql, offset: assembled.offset, lines: numbered(assembled), ctes: assembled.ctes, parameters: written.parameters };
    } catch (error) {
      return unavailable(error, reply, request);
    }
  });

  /**
   * Whether the User may work out Runnable by for a Group (DEC-UX-462): one they are in, as their Access Token carries
   * it, or any Group for the Data Team (`resources.assign`, as `ownerUnitOrDataTeam` checks it); else one they manage,
   * as identity tells it from their own Access Token, as its manager already sees what its members get (DEC-UX-456).
   * Undefined when there is no such Group.
   */
  async function mayWorkOut(request: FastifyRequest, group: string): Promise<boolean | undefined> {
    if (ownerUnitOrDataTeam(memberOf(request), group)) return true;
    if (!groupOf) return false;
    const standing = await groupOf(group, authorization(request));
    return standing ? standing.isMember || standing.manages : undefined;
  }

  /**
   * Runnable by (FR-SR-84, TR-SR-66): who of a Group the User is in or manages can run the query as it stands, who cannot
   * and what each of them gets of the field that stops them, and the lowering that lets them all run (DEC-UX-462). The
   * same check as a run (checkAsk, DEC-SR-52), on the Sight catalogue works out for each member now; it runs nothing, and
   * never names the Clearance that holds a member back (DEC-SR-53), nor gives anyone's Sight, nor reads a row.
   */
  app.get<{ Params: { id: string }; Querystring: { group?: string } }>('/queries/:id/runnable', async (request, reply) => {
    const group = request.query.group;
    if (typeof group !== 'string' || group.length === 0 || group.length > 200) return reply.code(400).send({ error: 'invalid_request', message: 'Name the Group: ?group=<its ID>.' });
    const query = await seen(request, reply);
    if (!query) return reply;
    // Only a Group of one's own, or one they manage: Runnable by is no way to look into the Clearances of any other.
    let may: boolean | undefined;
    try {
      may = await mayWorkOut(request, group);
    } catch (error) {
      return unavailable(error, reply, request);
    }
    if (may === undefined) return reply.code(404).send({ error: 'not_found', message: 'There is no such Group.' });
    if (!may) return reply.code(403).send({ error: 'forbidden', message: 'Runnable by works out a Group you are in or manage.' });
    if (!query.sources) return reply.code(409).send({ error: 'no_sources', message: 'This query reads no Source CTEs yet.' });
    if (!catalogue.runners) return reply.code(404).send({ error: 'not_found', message: 'Runnable by is not there.' });
    try {
      const asked = sourcesRead(bind(query.sql, query.parameters).sql, query.sources);
      const resources = [...new Set(asked.map((ask) => ask.resource))];
      // Only for who sees each Resource it reads: no look at what colleagues get of a Resource one no longer sees.
      const sourced = await sourcedFor(request, asked);
      const notVisible = query.resources.filter((named) => resources.includes(named.id) && !sourced.facts.get(named.id));
      if (notVisible.length > 0) {
        const problems = notVisible.map((named) => ({ kind: 'notVisible' as const, resource: { id: named.id, displayName: named.displayName } }));
        return reply.code(409).send({ error: 'not_runnable', message: 'You no longer see a Resource this query reads.', problems });
      }
      // With the values its Filters hold now: a Parameter its value, a day counted from today today's (DEC-SR-62).
      const plain = resolveSources(asked, (id) => sourced.facts.get(id), clock(), query.parameters);
      if (plain.problems.length > 0) {
        const problems = problemsOfSources(plain.problems, (id) => query.resources.find((named) => named.id === id));
        return reply.code(409).send({ error: 'not_runnable', message: 'A condition of a Filter has no value now.', problems });
      }
      const found = await catalogue.runners(group, resources);
      if (!found) return reply.code(404).send({ error: 'not_found', message: 'There is no such Group.' });
      const named = (id: string) => query.resources.find((one) => one.id === id)?.displayName ?? id;
      return { group: found.group, members: found.members.length, ...runnableBy(plain.asks, resources, found.members, named) };
    } catch (error) {
      return unavailable(error, reply, request);
    }
  });

  // The EDA-Probes of a Resource, which eda has query run as the User (TR-ED-04).
  await edaRoutes(app, {
    queries,
    bigquery,
    viewer,
    resourceOf,
    check,
    toBigQuery,
    unavailable,
    label,
    ownerUnitOf: (request, resource) => (resource.collectionId ? catalogue.ownerUnit(resource.collectionId, authorization(request)) : Promise.resolve(null)),
  });

  // Lenses: made from a query, run on their own page (DEC-PF-30).
  await lensRoutes(app, { lenses, queries, catalogue, thresholds, bigquery, checkers, upkeep, viewer, authorization, readable, resourcesOf, check, currentLens, ownCase, unavailable, execute, excel });
  await projectRoutes(app, { projects, queries, catalogue, viewer, authorization, writable, unavailable });
}

function pageView(page: Page, number: number) {
  return { number, size: PAGE_SIZE, totalRows: page.totalRows, columns: page.columns, rows: page.rows };
}

/** A value of a label in BigQuery: lowercase letters, digits, dashes and underscores, at most 63. */
export function label(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9_-]/g, '_').slice(0, 63);
}

/** Whether the time zone is one Node and Postgres both know, such as Europe/Brussels. */
export function isTimeZone(name: string): boolean {
  if (!/^[A-Za-z_]+(?:\/[A-Za-z0-9_+-]+)*$/.test(name) && name !== 'UTC') return false;
  try {
    new Intl.DateTimeFormat('en', { timeZone: name });
    return true;
  } catch {
    return false;
  }
}

/** Which queries the panel asks for: a period, the chips that are on, words to search, at most how many (DEC-UX-137, DEC-UX-139). */
export function listOptions(query: { from?: string; to?: string; show?: string; q?: string; limit?: string }): ListOptions | string {
  const when = (value: string | undefined) => (value === undefined ? undefined : new Date(value));
  const from = when(query.from);
  const to = when(query.to);
  if ((from && Number.isNaN(from.getTime())) || (to && Number.isNaN(to.getTime()))) return 'from and to are moments, such as 2026-10-30T00:00:00Z.';
  const show = query.show === undefined ? undefined : query.show.split(',').filter(Boolean);
  if (show?.some((item) => !(SHOWN as readonly string[]).includes(item))) return `show lists what to add: ${SHOWN.join(', ')}.`;
  const limit = query.limit === undefined ? undefined : Number(query.limit);
  if (limit !== undefined && (!Number.isInteger(limit) || limit < 1 || limit > 200)) return 'limit is a number from 1 to 200.';
  if (query.q !== undefined && query.q.length > 200) return 'q has at most 200 characters.';
  return {
    ...(from ? { from } : {}),
    ...(to ? { to } : {}),
    ...(show ? { show: show as Shown[] } : {}),
    ...(query.q?.trim() ? { search: query.q } : {}),
    ...(limit ? { limit } : {}),
  };
}
