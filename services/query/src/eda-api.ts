import { createHash, randomUUID } from 'node:crypto';
import { can, explores, rangesOf } from '@datahub/contracts';
import {
  type EdaOrigin,
  type EdaQueryRequest,
  type Finding,
  type OpenInQueryAnswer,
  PROBE_KEYS,
  type ProbeKey,
  type ProbeRunAnswer,
  parseRelationFinding,
  type RowCondition,
  RUN_KINDS,
  type RunKind,
  SELECTION_LIMITS,
  type Selection,
} from '@datahub/contracts/eda';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { forbidden, memberOf, permissionsOf } from './access.js';
import { type BigQuery, BigQueryRefused, type Page } from './bigquery.js';
import type { QueryResource } from './catalogue.js';
import type { NamedResource } from './database.js';
import type { Parameter } from './parameters.js';
import { billedAtMost, type Preflight, type Problem, type ResourceOfQuery, type Thresholds } from './preflight.js';
import type { Queries, Viewer } from './queries.js';

/** What the route of the EDA-Probes shares with those of queries: who asks, the checks and the Resource (TR-ED-04). */
export interface EdaContext {
  queries: Queries;
  bigquery: BigQuery;
  viewer(request: FastifyRequest): Viewer;
  /** The Resource, if the User may see it, as catalogue answers with their token; otherwise answered as not found. */
  resourceOf(request: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply): Promise<QueryResource | undefined>;
  /** The Pre-flight of SQL on these Resources: without the request of the User, it reads no table outside Data Hub. */
  check(sql: string, parameters: Parameter[], resources: ResourceOfQuery[], ranges: Thresholds): Promise<Preflight>;
  /** The SQL as BigQuery runs it: in its own case, and through the visible fields where this User reads so (TR-SR-53). */
  toBigQuery(sql: string, resources: ResourceOfQuery[], outside?: Preflight['tables']): string;
  unavailable(error: unknown, reply: FastifyReply, request: FastifyRequest): FastifyReply | undefined;
  /** A value of a label in BigQuery. */
  label(value: string): string;
  /** The Owner Unit of the Collection of a Resource, as catalogue answers with the token of the User; null without one. */
  ownerUnitOf(request: FastifyRequest, resource: QueryResource): Promise<string | null>;
}

/**
 * A User who holds `eda.use` but is neither in the Owner Unit of the Resource nor in the Data Team (DEC-SR-60): 403
 * without a Permission, as no Permission they could be given makes them run it.
 */
export const NOT_EXPLORER = { error: 'forbidden', message: 'Only its Owner Unit and the Data Team run the EDA-Probes of a Resource, and read its lists in them.' };

/**
 * What eda asks query to run: an EDA-Probe or a dig into a selection (TR-ED-12), its SQL, and whether the User approves
 * what it reads. Both are runs of the kind `eda` in the Query Log, checked and run alike.
 */
export interface ProbeRun {
  probe: RunKind;
  sql: string;
  approve: boolean;
  /** The other Resources it reads, the lists of Relationships hold, by their IDs: none for any other (TR-ED-16). */
  resources: string[];
}

/** An EDA-Probe answers at most this many rows: its SQL returns aggregates, never the rows of the table (TR-ED-03, TR-ED-04). */
export const PROBE_ROWS = 10_000;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A query reads at most 10 Resources (FR-SR-56): beside the Resource of the EDA, at most 9 lists. */
export const MAX_LISTS = 9;

/** The other Resources a run or a query from the EDA reads, by their IDs, each once; a string says what does not fit. */
function resourcesIn(value: unknown): string[] | string {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > MAX_LISTS || !value.every((id) => typeof id === 'string' && UUID.test(id))) {
    return `resources names at most ${MAX_LISTS} other Resources, each by its ID.`;
  }
  const ids = value.map((id: string) => id.toLowerCase());
  return new Set(ids).size === ids.length ? ids : `resources names at most ${MAX_LISTS} other Resources, each by its ID.`;
}

/** The run of an EDA-Probe, in a request (TR-ED-04); a string says what does not fit. */
export function parseProbeRun(body: unknown): ProbeRun | string {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return 'Send a JSON object.';
  const { probe, sql, approve = false, resources } = body as Record<string, unknown>;
  if (typeof probe !== 'string' || !(RUN_KINDS as readonly string[]).includes(probe)) return 'The probe is one of the EDA-Probes, by its key, or digInto.';
  if (typeof sql !== 'string' || sql.trim() === '' || sql.length > 100_000) return 'The SQL has 1 to 100,000 characters.';
  if (typeof approve !== 'boolean') return 'approve is true or false.';
  const others = resourcesIn(resources);
  if (typeof others === 'string') return others;
  // Only Relationships hold reads other Resources, the lists of its Entities (TR-ED-16).
  if (others.length > 0 && probe !== 'relationshipsHold') return 'Only Relationships hold reads other Resources.';
  return { probe: probe as RunKind, sql, approve, resources: others };
}
const CONDITION_KINDS = ['empty', 'saysNothing', 'equals', 'range', 'oneOf', 'notOneOf', 'hasValue'] as const;

/** One condition of the selection of a finding, by its shape, rebuilt in one order of its keys; a string says what does not fit. */
function conditionIn(value: unknown, place: number): RowCondition | string {
  const which = `Condition ${place + 1} of the finding`;
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return `${which} is a JSON object.`;
  const { kind, field, ...rest } = value as Record<string, unknown>;
  if (typeof kind !== 'string' || !(CONDITION_KINDS as readonly string[]).includes(kind)) return `${which} is empty, saysNothing, equals, range, oneOf, notOneOf or hasValue, as its kind.`;
  if (typeof field !== 'string' || field === '' || field.length > 300) return `${which} names its field.`;
  const allowed = kind === 'equals' ? ['value'] : kind === 'range' ? ['from', 'before'] : kind === 'oneOf' || kind === 'notOneOf' ? ['values'] : [];
  const unknown = Object.keys(rest).find((key) => !allowed.includes(key));
  if (unknown !== undefined) return `${which}, ${kind}, has no ${unknown}.`;
  const fits = (one: unknown) => (typeof one === 'string' && one.length <= SELECTION_LIMITS.text) || (typeof one === 'number' && Number.isFinite(one));
  if (kind === 'empty' || kind === 'saysNothing' || kind === 'hasValue') return { kind, field };
  if (kind === 'oneOf' || kind === 'notOneOf') {
    const { values } = rest;
    if (!Array.isArray(values) || values.length === 0 || values.length > SELECTION_LIMITS.values || !values.every((one) => fits(one) || typeof one === 'boolean')) {
      return `${which}, ${kind}, has 1 to ${SELECTION_LIMITS.values} values: texts, numbers, or true or false.`;
    }
    return { kind, field, values: values as (string | number | boolean)[] };
  }
  if (kind === 'equals') {
    const { value: equal } = rest;
    if (!fits(equal) && typeof equal !== 'boolean') return `${which}, equals, has a value: a text, a number, true or false.`;
    return { kind, field, value: equal as string | number | boolean };
  }
  const { from, before } = rest;
  if ((from !== undefined && !fits(from)) || (before !== undefined && !fits(before)) || (from === undefined && before === undefined)) return `${which}, range, has from, before or both.`;
  return { kind: 'range', field, ...(from === undefined ? {} : { from: from as string | number }), ...(before === undefined ? {} : { before: before as string | number }) };
}

/**
 * The finding of a query opened from the EDA, by its shape: its label, and its selection of 1 to 10 conditions, with
 * `perGroup` for selected periods of Volume over time counted per group (DEC-ED-123 (5)); or, for Relationships hold,
 * the part of the relationship it names, with the whole table as its selection (TR-ED-16).
 */
function findingIn(value: unknown): Finding | null | string {
  if (value === null) return null;
  if (typeof value !== 'object' || Array.isArray(value)) return 'origin.finding is { label, selection }, or null.';
  const { label, selection, relation, perGroup, ...rest } = value as Record<string, unknown>;
  const unknown = Object.keys(rest)[0];
  if (unknown !== undefined) return `A finding has no ${unknown}.`;
  if (typeof label !== 'string' || label.trim() === '' || label.trim().length > 200) return 'The label of a finding has 1 to 200 characters.';
  if (perGroup !== undefined && (perGroup !== true || relation !== undefined)) return 'perGroup is true, on a finding that is no relation, or left out.';
  if (relation !== undefined) {
    const part = parseRelationFinding(relation);
    if (typeof part === 'string') return part;
    const whole = typeof selection === 'object' && selection !== null && !Array.isArray(selection) && Object.keys(selection).length === 1 && Array.isArray((selection as { where?: unknown }).where);
    if (!whole || (selection as { where: unknown[] }).where.length > 0) return 'The selection of a finding of a relation is the whole table, { where: [] }.';
    return { label: label.trim(), selection: { where: [] }, relation: part };
  }
  if (typeof selection !== 'object' || selection === null || Array.isArray(selection)) return 'The selection of a finding is { where: [conditions] }.';
  const { where, ...other } = selection as Record<string, unknown>;
  if (Object.keys(other).length > 0 || !Array.isArray(where) || where.length === 0 || where.length > SELECTION_LIMITS.conditions) {
    return `The selection of a finding is { where: [conditions] }, 1 to ${SELECTION_LIMITS.conditions} of them.`;
  }
  const conditions: RowCondition[] = [];
  for (const [place, one] of where.entries()) {
    const condition = conditionIn(one, place);
    if (typeof condition === 'string') return condition;
    conditions.push(condition);
  }
  return { label: label.trim(), selection: { where: conditions }, ...(perGroup ? { perGroup: true as const } : {}) };
}

/** Where a query opened from the EDA came from, by its shape; a string says what does not fit. */
function originIn(value: unknown): EdaOrigin | string {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return 'origin is { resource, probe, field, finding, ranAt }.';
  const { resource, probe, field, finding, ranAt, ...rest } = value as Record<string, unknown>;
  const unknown = Object.keys(rest)[0];
  if (unknown !== undefined) return `origin has no ${unknown}.`;
  if (typeof resource !== 'string' || !UUID.test(resource)) return 'origin.resource is the ID of the Resource.';
  if (typeof probe !== 'string' || !(PROBE_KEYS as readonly string[]).includes(probe)) return 'origin.probe is one of the EDA-Probes, by its key.';
  if (field !== null && (typeof field !== 'string' || field === '' || field.length > 300)) return 'origin.field is the name of a field, or null for all the fields of the EDA-Probe.';
  const found = findingIn(finding);
  if (typeof found === 'string') return found;
  if (typeof ranAt !== 'string' || ranAt.length > 40 || Number.isNaN(Date.parse(ranAt))) return 'origin.ranAt is when the run ran, such as 2026-12-02T09:30:00.000Z.';
  return { resource: resource.toLowerCase(), probe: probe as ProbeKey, field, finding: found, ranAt: new Date(ranAt).toISOString() };
}

/**
 * What eda asks query to keep, opened from the EDA (TR-ED-13): where it came from, its name of 1 to 120 characters, its
 * question of at most 500, its SQL of 1 to 100,000, and whether again; a string says what does not fit.
 */
export function parseEdaQuery(body: unknown): Required<EdaQueryRequest> | string {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return 'Send a JSON object.';
  const { origin, name, question, sql, again = false, resources, ...rest } = body as Record<string, unknown>;
  const unknown = Object.keys(rest)[0];
  if (unknown !== undefined) return `A query from the EDA has no field ${unknown}.`;
  const from = originIn(origin);
  if (typeof from === 'string') return from;
  if (typeof name !== 'string' || name.trim().length < 1 || name.trim().length > 120) return 'The name has 1 to 120 characters.';
  if (typeof question !== 'string' || question.trim().length > 500) return 'The question has at most 500 characters.';
  if (typeof sql !== 'string' || sql.trim() === '' || sql.length > 100_000) return 'The SQL has 1 to 100,000 characters.';
  if (typeof again !== 'boolean') return 'again is true or false.';
  const others = resourcesIn(resources);
  if (typeof others === 'string') return others;
  if (others.length > 0 && from.probe !== 'relationshipsHold') return 'Only Relationships hold reads other Resources.';
  return { origin: from, name: name.trim(), question: question.trim(), sql, again, resources: others };
}

/**
 * The one query of an EDA-Probe opened from the EDA (DEC-ED-43): per Resource, EDA-Probe, field (none for all its
 * fields) and finding, the finding by a hash of its selection as parsed, its keys in one order; a finding of
 * Relationships hold by its selection and the part of the relationship it names together (TR-ED-16); one counted per
 * group by its selection and that together (DEC-ED-123 (5)), so that it is another query than the same periods counted
 * per period alone, and a key made before it stays as it was.
 */
export function edaKeyOf(origin: Pick<EdaOrigin, 'resource' | 'probe' | 'field' | 'finding'>): string {
  const what = origin.finding?.relation
    ? { selection: origin.finding.selection satisfies Selection, relation: origin.finding.relation }
    : origin.finding?.perGroup
      ? { selection: origin.finding.selection, perGroup: true }
      : origin.finding?.selection;
  const finding = origin.finding ? createHash('sha256').update(JSON.stringify(what)).digest('hex') : '';
  return `${origin.resource}:${origin.probe}:${origin.field ?? ''}:${finding}`;
}

/** A text cut to at most this many characters, with an ellipsis where it was cut, never in the middle of a character. */
export function cut(text: string, most: number): string {
  if (text.length <= most) return text;
  return `${text.slice(0, most - 1).replace(/[\uD800-\uDBFF]$/, '')}…`;
}

/** A nested value, a list or a record, which a page of a result keeps as JSON text (see rowsOf in bigquery.ts). */
const NESTED = /^(?:ARRAY|STRUCT)\b/;

/**
 * The rows of a result as eda reads them: one object per row, by the names of its columns. A value is as BigQuery
 * writes it, as text, and null is null; a list or a record is a JSON value, its own values as text too.
 */
export function recordsOf(page: Pick<Page, 'columns' | 'rows'>): Record<string, unknown>[] {
  return page.rows.map((row) =>
    Object.fromEntries(
      page.columns.map((column, index) => {
        const value = row[index] ?? null;
        return [column.name, value !== null && NESTED.test(column.type) ? (JSON.parse(value) as unknown) : value];
      }),
    ),
  );
}

/** Bytes as a User reads them: in MB below a GB, in GB above. */
function size(bytes: number): string {
  return bytes >= 1_000_000_000 ? `${Number((bytes / 1_000_000_000).toFixed(1))} GB` : `${Number((bytes / 1_000_000).toFixed(1))} MB`;
}

/**
 * Why an EDA-Probe cannot run, from the first problem of its Pre-flight, in a sentence; with lists, those of
 * Relationships hold are read too (TR-ED-16).
 */
export function reasonOf(problem: Problem | undefined, withLists = false): string {
  switch (problem?.kind) {
    case 'tooLarge':
      // Above the ranges of the User it does not run: a Request for an EDA-Probe comes with OP-ED-05.
      return `It reads ${size(problem.bytes)}, more than one run of yours may read (${size(problem.limit)}), so it does not run.`;
    case 'outside':
    case 'unknown':
      return withLists
        ? `It reads ${problem.name}, which is neither the table of this Resource nor of a list it is matched against: Relationships hold reads only those.`
        : `It reads ${problem.name}, which is not the table of this Resource: an EDA-Probe reads only its own Resource.`;
    case 'notVisible':
      return withLists ? 'You may not see this Resource, or a list it is matched against.' : 'You may not see this Resource.';
    case 'notSelect':
      return `An EDA-Probe only reads; this SQL is a ${problem.statementType}.`;
    case 'undefinedParameter':
      return `@${problem.name} has no value: an EDA-Probe runs without Parameters.`;
    case 'filterRequired':
      return `It does not filter on ${problem.column}, the partition column of this Resource, which every query of it must.`;
    case 'invalid':
      return `BigQuery refused it: ${problem.message}`;
    // An EDA-Probe reads its table as it is, not through Source CTEs: these come only with a query that reads them.
    case 'key':
    case 'clearance':
    case 'sourceName':
    case 'notChosen':
    case 'filter':
      return 'It cannot run for you as it is.';
    case 'empty':
    case undefined:
      return 'There is no SQL to run.';
  }
}

/**
 * The routes eda calls with the Access Token of the User who explores: the query of an EDA-Probe opened in Query
 * (TR-ED-13), and the run of an EDA-Probe or a dig into a selection.
 *
 * The run of an EDA-Probe or a dig into a selection (TR-ED-04, TR-ED-12, FR-ED-06, DEC-ED-26): eda asks it with the
 * Access Token of the User who runs it, who holds `eda.use`, sees the Resource and is in its Owner Unit or the Data Team
 * (DEC-SR-60), as for each list of Relationships hold. Its SQL reads only the table of that
 * Resource, only reads, and runs within the ranges of the User: up to the first it runs, up to the second only
 * approved, and above them not at all. It runs as a job with a maximum on the bytes billed and the labels of the User
 * and of an EDA run, kept in the Query Log as a run of the kind `eda`, apart from the queries of the panel of the User,
 * as a Preview is. A dig is such a run like any EDA-Probe, labelled `diginto`.
 */
export async function edaRoutes(app: FastifyInstance, context: EdaContext): Promise<void> {
  const { queries, bigquery, viewer, resourceOf, check, toBigQuery, unavailable, label, ownerUnitOf } = context;
  const named = (resource: QueryResource): NamedResource => ({ id: resource.id, key: resource.key, displayName: resource.displayName });

  /**
   * Whether the User explores each of these Resources (DEC-SR-60, DEC-PL-10): they hold `eda.use` and are in the Owner
   * Unit of its Collection or in the Data Team, who read it whole, every field as it is. The lists of Relationships hold
   * too, which it reads whole as well.
   */
  async function exploresAll(request: FastifyRequest, resources: readonly QueryResource[]): Promise<boolean> {
    const member = memberOf(request);
    for (const resource of resources) {
      if (!explores(member, await ownerUnitOf(request, resource))) return false;
    }
    return true;
  }

  /**
   * The other Resources a run or a query reads, the lists of Relationships hold, each as the User sees it with their
   * token (TR-ED-16): one they do not see is answered as not found, as the Resource itself is; undefined then.
   */
  async function listsOf(request: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply, ids: readonly string[]): Promise<QueryResource[] | undefined> {
    const lists: QueryResource[] = [];
    for (const id of ids.filter((one) => one !== request.params.id.toLowerCase())) {
      // The same request, but about the list: asked with the token of the User, as the Resource is.
      const about = Object.create(request, { params: { value: { id } } }) as FastifyRequest<{ Params: { id: string } }>;
      const list = await resourceOf(about, reply);
      if (!list) return undefined;
      lists.push(list);
    }
    return lists;
  }

  // The query of an EDA-Probe, opened from the EDA by a User who explores and makes queries (DEC-ED-43 to DEC-ED-47,
  // TR-ED-13): their own query of the kind `query`, reading that Resource, in the one Project of the EDA, which Data Hub
  // makes the first time, and in which whoever opens one is put. Each EDA-Probe, field and finding is one query, made
  // once and found by everyone after; with again, its SQL and when it ran are taken anew. It runs nothing.
  app.post<{ Params: { id: string }; Body: unknown }>('/resources/:id/eda/query', async (request, reply) => {
    const permissions = permissionsOf(request);
    if (!can(permissions, 'eda.use')) return forbidden(reply, 'eda.use', 'Only who may explore Resources opens an EDA-Probe in Query.');
    if (!can(permissions, 'queries.make')) return forbidden(reply, 'queries.make', 'Only who may make queries opens an EDA-Probe in Query.');
    const body = parseEdaQuery(request.body);
    if (typeof body === 'string') return reply.code(400).send({ error: 'invalid_request', message: body });
    if (body.origin.resource !== request.params.id.toLowerCase()) {
      return reply.code(400).send({ error: 'invalid_request', message: 'origin.resource is the Resource of the address.' });
    }
    const resource = await resourceOf(request, reply);
    if (!resource) return reply;
    const lists = await listsOf(request, reply, body.resources);
    if (!lists) return reply;
    try {
      if (!(await exploresAll(request, [resource, ...lists]))) return reply.code(403).send(NOT_EXPLORER);
      const { query, projectId, created } = await queries.fromEda({
        owner: viewer(request),
        resource: named(resource),
        project: { name: cut(`EDA · ${resource.displayName}`, 80), description: cut(`The queries behind the EDA-Probes of ${resource.displayName}`, 500) },
        name: body.name,
        question: body.question,
        sql: body.sql,
        origin: body.origin,
        key: edaKeyOf(body.origin),
        again: body.again,
      });
      // The lists of Relationships hold are Resources of the query too, so that it reads them (TR-ED-16): when it is
      // made, and when it is taken anew with its SQL.
      const reads = [named(resource), ...lists.map(named)];
      const taken = created || (body.again && query.sql === body.sql);
      if (lists.length > 0 && taken && reads.map((one) => one.id).join() !== query.resources.map((one) => one.id).join()) {
        await queries.update(query.id, { resources: reads });
      }
      const answer: OpenInQueryAnswer = { queryId: query.id, projectId, created };
      return reply.code(created ? 201 : 200).send(answer);
    } catch (error) {
      return unavailable(error, reply, request);
    }
  });

  app.post<{ Params: { id: string }; Body: unknown }>('/resources/:id/eda/runs', async (request, reply) => {
    const permissions = permissionsOf(request);
    if (!can(permissions, 'eda.use')) return forbidden(reply, 'eda.use', 'Only who may explore Resources runs an EDA-Probe.');
    const body = parseProbeRun(request.body);
    if (typeof body === 'string') return reply.code(400).send({ error: 'invalid_request', message: body });
    const resource = await resourceOf(request, reply);
    if (!resource) return reply;
    // Relationships hold reads the lists it matches against too, each one the User sees, in one Pre-flight (TR-ED-16).
    const lists = await listsOf(request, reply, body.resources);
    if (!lists) return reply;
    try {
      if (!(await exploresAll(request, [resource, ...lists]))) return reply.code(403).send(NOT_EXPLORER);
    } catch (error) {
      return unavailable(error, reply, request);
    }
    const read: ResourceOfQuery[] = [resource, ...lists].map((one) => ({ named: named(one), resource: one }));

    // The ranges of the User (runs.ranges), without a Request above them: an EDA-Probe that reads more does not run, unless
    // the User approves any run themselves (DEC-PL-12).
    const own = rangesOf(permissions);
    const ranges: Required<Thresholds> = { ...own, above: own.above === 'approve' ? 'approve' : 'refuse' };
    let checked: Preflight;
    try {
      checked = await check(body.sql, [], read, ranges);
    } catch (error) {
      return unavailable(error, reply, request);
    }
    if (!checked.runnable) {
      const answer: ProbeRunAnswer = { state: 'refused', bytes: checked.bytes, reason: reasonOf(checked.problems[0], lists.length > 0) };
      return reply.code(200).send(answer);
    }
    if (checked.range !== 'free' && !body.approve) {
      const answer: ProbeRunAnswer = { state: 'approve', bytes: checked.bytes ?? 0 };
      return reply.code(200).send(answer);
    }

    const who = viewer(request);
    const estimated = checked.bytes ?? 0;
    try {
      const query = await queries.edaFor(who, named(resource), `EDA · ${resource.displayName}`);
      const run = await queries.startRun({ query, user: who, sql: body.sql, parameters: [], estimatedBytes: estimated, approved: checked.range !== 'free' });
      try {
        const finished = await bigquery.run(toBigQuery(body.sql, read, checked.tables), {
          // Never more than the second range of the User (runs.ranges), or a little above the Pre-flight when they approve any run.
          maximumBytesBilled: billedAtMost(estimated, ranges, ranges.above === 'approve' && estimated > ranges.request),
          labels: { 'datahub-user': label(who.id), 'datahub-query': run.queryRef, 'datahub-purpose': 'eda', 'datahub-eda-probe': label(body.probe) },
          requestId: randomUUID(),
          pageSize: PROBE_ROWS,
        });
        // Its first rows, read on from the same job where BigQuery gave fewer, at most 10,000.
        const rows = finished.rows.slice(0, PROBE_ROWS);
        while (rows.length < Math.min(PROBE_ROWS, finished.totalRows)) {
          const page = await bigquery.page(finished, rows.length, PROBE_ROWS - rows.length);
          if (page.rows.length === 0) break;
          rows.push(...page.rows.slice(0, PROBE_ROWS - rows.length));
        }
        const done = await queries.finishRun(run.id, {
          jobId: finished.jobId,
          jobLocation: finished.location,
          processedBytes: finished.processedBytes,
          billedBytes: finished.billedBytes,
          partitions: finished.partitions,
          rowCount: finished.totalRows,
          columns: finished.columns,
        });
        const answer: ProbeRunAnswer = { state: 'ran', rows: recordsOf({ columns: finished.columns, rows }), bytes: finished.processedBytes, runId: done.queryRef };
        return reply.code(201).send(answer);
      } catch (error) {
        await queries.failRun(run.id, error instanceof Error ? error.message : String(error));
        if (error instanceof BigQueryRefused) {
          // BigQuery refused the run itself, as its Pre-flight did not: it is in the Query Log as failed.
          const answer: ProbeRunAnswer = { state: 'refused', bytes: checked.bytes, reason: `BigQuery refused it: ${error.message}` };
          return reply.code(200).send(answer);
        }
        throw error;
      }
    } catch (error) {
      return unavailable(error, reply, request);
    }
  });
}
