import {
  type DigAnswer,
  type DigResult,
  type EdaListItem,
  type EdaOrigin,
  type EdaView,
  type OpenInQueryAnswer,
  type OwnerReading,
  PROBE_KEYS,
  PROBES,
  type ProbeKey,
  type ProbeRunAnswer,
  type RelationshipListsAnswer,
  type RelationshipsResult,
  type RunAnswer,
  type RunView,
  ruleKindOf,
  type Selection,
  isSegmentSubject,
  segmentsOf,
  segmentSubject,
  type ValuesAnswer,
  WHOLE_TABLE,
} from '@datahub/contracts/eda';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { explores, forbidden, whoOf } from './access.js';
import { type Catalogue, CatalogueUnavailable, type EdaSource, type SeenResource } from './catalogue.js';
import { digResult, digSql } from './dig.js';
import type { Eda, Edas } from './edas.js';
import { openName, openQuestion, parseOpen, readableSql } from './open.js';
import { AnswerMismatch, checkSelection, disguisedOf, isWholeTable, type ListSource, type Outcome, parseSelection, type RelationField, RUNNERS, settingOf } from './probes/index.js';
import { segmentParamsOf } from './probes/distribution.js';
import { valuesResult, valuesSql } from './probes/impossible.js';
import { entitiesOf, fieldLists, listFor, RelationUnfit, relationshipParamsOf } from './probes/relationships.js';
import { ResultRefused, TIME_ZONE, UnsafeValue } from './probes/sql.js';
import { type Query, QueryRefused, QueryUnavailable } from './query.js';
import { coversOf, explorable, NEEDED, type NeededOf, runView, viewOf } from './view.js';

export interface ApiOptions {
  edas: Edas;
  catalogue: Catalogue;
  query: Query;
  /** How many needed EDA-Probes are complete: by default those Data Hub cannot run yet count too (OP-ED-09). */
  needed?: NeededOf;
  /** The clock, which says what today is; tests set it. */
  now?: () => Date;
}

/** A Resource ready for an EDA, in the panel of the section EDA (FR-ED-03): at 3 · Confirmed or above, without one. */
export interface ReadyItem {
  resource: EdaListItem['resource'];
  level: number;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NO_RESOURCE = { error: 'not_found', message: 'There is no such Resource, or you may not see it.' };
const NO_EDA = { error: 'not_found', message: 'This Resource has no EDA yet.' };
const NO_PROBE = { error: 'not_found', message: 'There is no such EDA-Probe.' };
const READINGS: readonly OwnerReading[] = ['expected', 'known', 'problem'];
/** An EDA starts from 3 · Confirmed (FR-ED-02). */
const CONFIRMED = 3;

/**
 * The fields and parameters of a run, the fields of those it runs on now (DEC-ED-77), the selection of rows it runs on
 * (OP-ED-12), and whether the User approves what it reads; a string says what does not fit.
 */
export function parseRun(body: unknown): { fields?: string[]; runOn?: string[]; params?: Record<string, unknown>; selection?: Selection; approve: boolean } | string {
  if (body === undefined || body === null) return { approve: false };
  if (typeof body !== 'object' || Array.isArray(body)) return 'Send a JSON object.';
  const { fields, runOn, params, selection, approve = false, ...rest } = body as Record<string, unknown>;
  const unknown = Object.keys(rest)[0];
  if (unknown !== undefined) return `A run has no field ${unknown}.`;
  if (fields !== undefined && (!Array.isArray(fields) || !fields.every((field) => typeof field === 'string') || fields.length > 1000)) {
    return 'fields is a list of the names of fields.';
  }
  if (runOn !== undefined && (!Array.isArray(runOn) || runOn.length === 0 || !runOn.every((field) => typeof field === 'string') || runOn.length > 1000)) {
    return 'runOn is a list of the names of the fields to run on, at least one.';
  }
  if (params !== undefined && (typeof params !== 'object' || params === null || Array.isArray(params))) return 'params is a JSON object.';
  if (typeof approve !== 'boolean') return 'approve is true or false.';
  const rows = selection === undefined ? undefined : parseSelection(selection);
  if (typeof rows === 'string') return rows;
  return {
    ...(fields === undefined ? {} : { fields: fields as string[] }),
    ...(runOn === undefined ? {} : { runOn: runOn as string[] }),
    ...(params === undefined ? {} : { params: params as Record<string, unknown> }),
    ...(rows === undefined ? {} : { selection: rows }),
    approve,
  };
}

/**
 * A dig into a selection against the rest (TR-ED-12): its selection, of at least one condition, as a run takes one
 * (TR-ED-11), and whether the User approves what it reads; a string says what does not fit.
 */
export function parseDig(body: unknown): { selection: Selection; approve: boolean } | string {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return 'Send a JSON object.';
  const { selection, approve = false, ...rest } = body as Record<string, unknown>;
  const unknown = Object.keys(rest)[0];
  if (unknown !== undefined) return `A dig has no field ${unknown}.`;
  if (typeof approve !== 'boolean') return 'approve is true or false.';
  if (selection === undefined) return 'A dig takes a selection of at least one condition.';
  const rows = parseSelection(selection);
  if (typeof rows === 'string') return rows;
  // The whole table has no rest to set it against.
  if (isWholeTable(rows)) return 'A dig takes a selection of at least one condition.';
  return { selection: rows, approve };
}

/**
 * A look at the values of a text for the rule only these values (TR-ED-15): its field, and whether the User approves
 * what it reads; a string says what does not fit.
 */
export function parseValues(body: unknown): { field: string; approve: boolean } | string {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return 'Send a JSON object.';
  const { field, approve = false, ...rest } = body as Record<string, unknown>;
  const unknown = Object.keys(rest)[0];
  if (unknown !== undefined) return `A look at the values has no field ${unknown}.`;
  if (typeof field !== 'string' || field === '') return 'field is the name of a field.';
  if (typeof approve !== 'boolean') return 'approve is true or false.';
  return { field, approve };
}

/** The reading of a result: its subject, '' for the table as a whole or a field, and the reading (FR-ED-11). */
export function parseReading(body: unknown): { subject: string; reading: OwnerReading } | string {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return 'Send a JSON object.';
  const { subject, reading, ...rest } = body as Record<string, unknown>;
  const unknown = Object.keys(rest)[0];
  if (unknown !== undefined) return `A reading has no field ${unknown}.`;
  if (typeof subject !== 'string') return "subject is '' for the table as a whole, or the name of a field.";
  if (typeof reading !== 'string' || !(READINGS as readonly string[]).includes(reading)) return 'reading is expected, known or problem.';
  return { subject, reading: reading as OwnerReading };
}

/** Today, `YYYY-MM-DD`, in the time zone of Immoscoop. */
export function todayAt(now: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

const isProbe = (key: string): key is ProbeKey => (PROBE_KEYS as readonly string[]).includes(key);

/**
 * The routes of eda (TR-ED-01): the EDAs of the Resources the User sees, starting one, the EDA with everything its tab
 * Steps shows, running an EDA-Probe through query, digging into a selection against the rest (TR-ED-12), opening an
 * EDA-Probe in Query (TR-ED-13), the readings of its results and taking a field out of an EDA-Probe (TR-ED-14). Every
 * route needs the Access Token of a User whose Permission group holds `eda.use` (TR-ED-06); a Resource is what
 * catalogue answers with that token.
 */
export async function apiRoutes(app: FastifyInstance, options: ApiOptions): Promise<void> {
  const { edas, catalogue, query, needed = NEEDED, now = () => new Date() } = options;

  // Every route of eda, and nothing else: the health check stays public (TR-ED-06, TR-PL-06).
  app.addHook('onRequest', async (request, reply) => {
    if (!explores(request)) return forbidden(reply, 'Only who may explore Resources works on an EDA.');
  });

  const authorization = (request: FastifyRequest) => request.headers.authorization ?? '';

  /** catalogue or query not answering is answered as 503, never guessed. */
  function unavailable(error: unknown, reply: FastifyReply, request: FastifyRequest): FastifyReply {
    if (error instanceof CatalogueUnavailable || error instanceof QueryUnavailable) {
      request.log.error({ err: error }, 'A service eda depends on did not answer');
      return reply.code(503).send({ error: 'unavailable', message: 'Data Hub cannot reach the EDA right now; try again in a moment.' });
    }
    throw error;
  }

  /** The Resource as the User sees it now; null when they may not, or for an ID that is none. */
  async function sourceOf(request: FastifyRequest<{ Params: { id: string } }>): Promise<EdaSource | null> {
    return UUID.test(request.params.id) ? catalogue.resource(request.params.id, authorization(request)) : null;
  }

  /** The Collection of a Resource, by its name as the User sees it. */
  async function collectionOf(request: FastifyRequest, source: EdaSource): Promise<{ id: string; name: string } | null> {
    if (!source.collectionId) return null;
    const name = await catalogue.collectionName(source.collectionId, authorization(request));
    return name === null ? null : { id: source.collectionId, name };
  }

  /** The Resources the User sees, by their IDs, each asked once: lists of Relationships hold (TR-ED-16). */
  function listSources(request: FastifyRequest) {
    const seen = new Map<string, Promise<EdaSource | null>>();
    return (id: string): Promise<EdaSource | null> => {
      if (!seen.has(id)) seen.set(id, catalogue.resource(id, authorization(request)));
      return seen.get(id)!;
    };
  }

  /**
   * What Relationships hold matches each field against in a run (DEC-ED-50, DEC-ED-60, TR-ED-16): the list the EDA keeps
   * for it while the User sees it, else, when none is kept, the one Data Hub proposes; for a many to many whose Grain has
   * one other field, also a list of that one. A field without a list is left out of the run, and the parameters keep
   * the list each field ran against.
   */
  async function relationsForRun(request: FastifyRequest, source: EdaSource, fields: string[], params: Record<string, unknown>) {
    const related = (await catalogue.related(source.resource.id, authorization(request))) ?? [];
    const kept = relationshipParamsOf(params);
    const listed = listSources(request);
    const lists = { ...kept.lists };
    const relations: Record<string, RelationField> = {};
    const missing: string[] = [];
    /** The list of a field, as the User sees it; null without one. */
    const listOf = async (field: string) => {
      const mapping = related.find((one) => one.field === field);
      if (!mapping) return null;
      const options = fieldLists(source, mapping, kept.lists[field] ?? null);
      const list = listFor(options, kept.lists[field] ?? null);
      const listSource = list ? await listed(list.id) : null;
      return list && listSource ? { mapping, options, list: { source: listSource, field: list.field } satisfies ListSource } : null;
    };
    for (const field of fields) {
      const found = await listOf(field);
      if (!found) {
        missing.push(field);
        continue;
      }
      lists[field] = found.list.source.resource.id;
      const entities = found.options.kind === 'manyToMany' ? entitiesOf(source, field) : [];
      const other = entities.length === 1 ? ((await listOf(entities[0]!))?.list ?? null) : null;
      relations[field] = { field, identity: found.mapping.identity, kind: found.options.kind, relationType: found.mapping.relationType, list: found.list, entities, other };
    }
    return { relations, covered: fields.filter((field) => !missing.includes(field)), missing, params: { lists, bounds: kept.bounds } };
  }

  /**
   * What Relationships hold matched each field against in its last run, as its results say, for Open in Query
   * (TR-ED-16); null when a list is no longer there for the User, which is refused as for a field not run.
   */
  async function relationsOfRun(request: FastifyRequest, fields: string[], results: { subject: string; data: unknown }[]): Promise<Record<string, RelationField> | null> {
    const listed = listSources(request);
    const relations: Record<string, RelationField> = {};
    for (const field of fields) {
      const data = results.find((result) => result.subject === field)?.data as RelationshipsResult | undefined;
      const listSource = data ? await listed(data.list.id) : null;
      if (!data || !listSource) return null;
      const otherList = data.many?.unpaired?.list;
      const otherSource = otherList ? await listed(otherList.id) : null;
      relations[field] = {
        field,
        identity: data.identity,
        kind: data.kind,
        relationType: data.relationType,
        list: { source: listSource, field: data.list.field },
        entities: data.many?.entities ?? [],
        other: otherList && otherSource ? { source: otherSource, field: otherList.field } : null,
      };
    }
    return relations;
  }

  /** The IDs of the lists a run or a query of Relationships hold reads, each once (TR-ED-16). */
  const listIdsOf = (relations: Record<string, RelationField>) => [
    ...new Set(Object.values(relations).flatMap((rel) => [rel.list.source.resource.id, ...(rel.other ? [rel.other.source.resource.id] : [])])),
  ];

  /**
   * The EDA as it is now (FR-ED-04): computed from the Resource and what the EDA holds. When every needed EDA-Probe is
   * complete, an EDA in progress becomes Explored and catalogue is told, until it heard it (FR-ED-12, TR-ED-05).
   */
  async function settle(request: FastifyRequest, source: EdaSource, eda: Eda): Promise<EdaView> {
    const [state, collection] = await Promise.all([edas.state(eda.id), collectionOf(request, source)]);
    const counted = needed(source.resource, coversOf(state));
    let current = eda;
    if (explorable(current, counted)) {
      current = await edas.explore(eda.id);
      request.log.info({ eda: eda.id, resource: source.resource.id }, 'The EDA-Setup is complete: the EDA is Explored');
    }
    if (counted.total !== current.needed.total || counted.complete !== current.needed.complete) {
      await edas.count(eda.id, counted);
    }
    // Told until it heard it, and again whenever catalogue does not keep it.
    if (current.status === 'explored' && (current.toldAt === null || source.explored === false)) {
      try {
        await catalogue.explored(source.resource.id);
        await edas.told(eda.id);
      } catch (error) {
        // catalogue is told again the next time the EDA is read or run.
        if (!(error instanceof CatalogueUnavailable)) throw error;
        request.log.warn({ err: error, eda: eda.id }, 'catalogue did not hear that the EDA is Explored; it is told again later');
      }
    }
    return viewOf(source, collection, current, state, needed);
  }

  // The EDAs of the Resources the User sees, and those ready for one, for the panel of the section EDA (FR-ED-03).
  app.get('/edas', async (request, reply) => {
    let seen: SeenResource[];
    try {
      seen = await catalogue.seen(authorization(request));
    } catch (error) {
      return unavailable(error, reply, request);
    }
    const started = new Map((await edas.ofResources(seen.map((resource) => resource.id))).map((eda) => [eda.resourceId, eda]));
    const itemOf = (resource: SeenResource): EdaListItem['resource'] => ({ id: resource.id, displayName: resource.displayName, collection: resource.collection });
    const list: EdaListItem[] = seen.flatMap((resource) => {
      const eda = started.get(resource.id);
      return eda ? [{ resource: itemOf(resource), status: eda.status, needed: eda.needed }] : [];
    });
    const ready: ReadyItem[] = seen.filter((resource) => !started.has(resource.id) && resource.level >= CONFIRMED).map((resource) => ({ resource: itemOf(resource), level: resource.level }));
    return { edas: list, ready };
  });

  // Starts the EDA of a Resource the User sees at 3 · Confirmed or above, In progress (FR-ED-02, DEC-ED-20).
  app.post<{ Params: { id: string } }>('/resources/:id/eda', async (request, reply) => {
    try {
      const source = await sourceOf(request);
      if (!source) return reply.code(404).send(NO_RESOURCE);
      if (source.resource.level < CONFIRMED) {
        return reply.code(422).send({ error: 'not_confirmed', message: 'An EDA starts once its Resource is 3 · Confirmed.' });
      }
      const eda = await edas.start(source.resource.id, whoOf(request));
      if (eda === 'exists') return reply.code(409).send({ error: 'conflict', message: 'This Resource has an EDA already.' });
      return reply.code(201).send(await settle(request, source, eda));
    } catch (error) {
      return unavailable(error, reply, request);
    }
  });

  // The EDA with everything the tab Steps and the ladder show (FR-ED-04).
  app.get<{ Params: { id: string } }>('/resources/:id/eda', async (request, reply) => {
    try {
      const source = await sourceOf(request);
      if (!source) return reply.code(404).send(NO_RESOURCE);
      const eda = await edas.ofResource(source.resource.id);
      if (!eda) return reply.code(404).send(NO_EDA);
      return await settle(request, source, eda);
    } catch (error) {
      return unavailable(error, reply, request);
    }
  });

  // Adds an EDA-Probe if it is not yet, with its fields and parameters, and runs it through query as the User
  // (FR-ED-06, TR-ED-03, TR-ED-04): the EDA as it is after, or what the Pre-flight asks. With runOn, it is set on its
  // fields and runs on those of them only, and on any it was not set on yet; the others keep the result of their own
  // last run (DEC-ED-77). On a selection of rows it runs on those rows only, and changes nothing of the EDA-Probe: it
  // answers with the run itself (OP-ED-12).
  app.post<{ Params: { id: string; probe: string }; Body: unknown }>('/resources/:id/eda/probes/:probe/runs', async (request, reply) => {
    const probe = request.params.probe;
    if (!isProbe(probe)) return reply.code(404).send(NO_PROBE);
    const asked = parseRun(request.body);
    if (typeof asked === 'string') return reply.code(400).send({ error: 'invalid_request', message: asked });
    try {
      const source = await sourceOf(request);
      if (!source) return reply.code(404).send(NO_RESOURCE);
      const eda = await edas.ofResource(source.resource.id);
      if (!eda) return reply.code(404).send(NO_EDA);
      // Its conditions name fields of this Resource, with values of their kind (OP-ED-12).
      const selection = asked.selection ?? WHOLE_TABLE;
      const unfit = checkSelection(selection, source);
      if (unfit !== null) return reply.code(400).send({ error: 'invalid_request', message: unfit });
      // Without fields, an EDA-Probe added before runs again on its own fields, not those it would start from, so that a
      // field taken out of it does not come back by itself (FR-ED-06, DEC-ED-40); without parameters too, on its own
      // parameters. A field says nothing by the lists of the Disguised nulls of this EDA, once added with them (DEC-ED-35).
      // An EDA-Probe that keeps what a request leaves out of its parameters, such as the rules of a field of Impossible
      // values, takes it from the EDA (FR-ED-25).
      const runner = RUNNERS[probe];
      const again = asked.fields === undefined;
      const added =
        again || runner?.mergesKept || asked.runOn !== undefined || selection.where.some((condition) => condition.kind === 'saysNothing') ? (await edas.state(eda.id)).probes : [];
      let given: { fields?: string[]; params?: Record<string, unknown> } = asked;
      const own = added.find((one) => one.probe === probe);
      const kept = again ? own : undefined;
      if (kept) given = { fields: kept.fields, params: asked.params ?? kept.params };
      const disguised = disguisedOf(added.find((one) => one.probe === 'disguisedNulls')?.params);
      const setting = settingOf(probe, source, given, runner?.mergesKept ? own?.params : undefined);
      if ('problem' in setting) {
        return reply.code(setting.problem === 'invalid' ? 400 : 422).send({ error: setting.problem === 'invalid' ? 'invalid_request' : 'cannot_run', message: setting.message });
      }
      if (!runner) return reply.code(422).send({ error: 'cannot_run', message: 'Data Hub does not run this EDA-Probe yet.' });
      // The fields it runs on now (DEC-ED-77): those asked, of the fields it is set on, and those it was not set on yet,
      // which have no result of their own; all of them without runOn, and the whole grain for The grain holds.
      const stranger = asked.runOn?.find((field) => !setting.fields.includes(field));
      if (stranger !== undefined) {
        return reply.code(400).send({ error: 'invalid_request', message: `runOn names ${stranger}, which this run of ${PROBES[probe].name} is not set on.` });
      }
      const before = own?.fields ?? [];
      const runOn =
        asked.runOn === undefined || PROBES[probe].target === 'grain'
          ? setting.fields
          : setting.fields.filter((field) => asked.runOn?.includes(field) || (isWholeTable(selection) && !before.includes(field)));
      const part = { fields: runOn, params: setting.params };
      // A field it runs on without a rule is not covered: the run waits for one (DEC-ED-30).
      const waiting = runner.waitsFor?.(part) ?? [];
      if (waiting.length > 0) {
        return reply.code(409).send({
          error: 'needs_rule',
          message: `${PROBES[probe].name} waits for a rule on ${waiting.join(', ')} (DEC-ED-30).`,
          fields: waiting,
        });
      }
      // Relationships hold matches each field against a list over the whole history of both: a field without a list is
      // left out of the run, and stays set (DEC-ED-60, DEC-ED-61, TR-ED-16).
      let run = part;
      let relations: Record<string, RelationField> | undefined;
      if (probe === 'relationshipsHold') {
        if (!isWholeTable(selection)) {
          return reply.code(400).send({ error: 'invalid_request', message: `${PROBES[probe].name} runs on the whole history of the Resource and its lists (DEC-ED-61).` });
        }
        const prepared = await relationsForRun(request, source, part.fields, setting.params);
        if (prepared.covered.length === 0) {
          return reply.code(409).send({
            error: 'no_list',
            message: `${PROBES[probe].name} has no list of its Entity to match ${prepared.missing.join(', ')} against: ask the Data Team for one (DEC-ED-60).`,
            fields: prepared.missing,
          });
        }
        run = { fields: prepared.covered, params: { ...prepared.params } };
        relations = prepared.relations;
      }
      const context = { source, ...run, selection, disguised, today: todayAt(now()), ...(relations ? { relations } : {}) };
      let sql: string;
      try {
        sql = runner.sql(context);
      } catch (error) {
        // checkSelection lets no such value through; should one get past it, it is refused, never run.
        if (!(error instanceof UnsafeValue)) throw error;
        request.log.error({ err: error, probe }, 'A condition of a selection could not be written as SQL');
        return reply.code(400).send({ error: 'invalid_request', message: 'A condition of the selection does not fit this Resource.' });
      }

      let answer: ProbeRunAnswer;
      try {
        answer = await query.run(source.resource.id, { probe, sql, approve: asked.approve, ...(relations ? { resources: listIdsOf(relations) } : {}) }, authorization(request));
      } catch (error) {
        if (error instanceof QueryRefused) return reply.code(error.status).send({ error: error.status === 404 ? 'not_found' : 'forbidden', message: error.message });
        throw error;
      }
      // What the Pre-flight asks is passed on: to approve, or that it cannot run (FR-ED-06).
      if (answer.state !== 'ran') return answer satisfies RunAnswer;

      let results: Outcome[];
      try {
        results = runner.results(answer.rows, context);
      } catch (error) {
        if (error instanceof ResultRefused) return reply.code(422).send({ error: 'cannot_read', message: error.message });
        if (!(error instanceof AnswerMismatch)) throw error;
        request.log.error({ err: error, probe, runId: answer.runId }, 'The answer of query does not have the shape of the SQL of the EDA-Probe');
        return reply.code(502).send({ error: 'bad_answer', message: 'The answer of this EDA-Probe could not be read; it is in the Query Log.' });
      }
      const ran = await edas.keepRun(eda.id, {
        probe,
        fields: run.fields,
        params: run.params,
        // Set on every field it was set on, also those left out of this run (DEC-ED-60, DEC-ED-77).
        setOn: setting.fields,
        selection,
        ranBy: whoOf(request),
        bytes: answer.bytes,
        queryRunId: answer.runId,
        results,
      });
      const view = await settle(request, source, eda);
      if (isWholeTable(selection)) return { state: 'ran', eda: view } satisfies RunAnswer;
      // Not the last run of its EDA-Probe, nor counted for its completeness: it comes back as itself (OP-ED-12).
      return { state: 'ran', eda: view, run: runView(ran, []) } satisfies RunAnswer;
    } catch (error) {
      return unavailable(error, reply, request);
    }
  });

  // Digs into a selection against the rest of the table, through query as the User (TR-ED-12, FR-ED-20): what it found,
  // or what the Pre-flight asks. It is not kept and changes nothing of the EDA; the page runs it again when it opens.
  app.post<{ Params: { id: string }; Body: unknown }>('/resources/:id/eda/dig', async (request, reply) => {
    const asked = parseDig(request.body);
    if (typeof asked === 'string') return reply.code(400).send({ error: 'invalid_request', message: asked });
    try {
      const source = await sourceOf(request);
      if (!source) return reply.code(404).send(NO_RESOURCE);
      const eda = await edas.ofResource(source.resource.id);
      if (!eda) return reply.code(404).send(NO_EDA);
      // Its conditions name fields of this Resource, with values of their kind (TR-ED-11).
      const unfit = checkSelection(asked.selection, source);
      if (unfit !== null) return reply.code(400).send({ error: 'invalid_request', message: unfit });
      // A field says nothing by the lists of the Disguised nulls of this EDA, once added with them (DEC-ED-35).
      const added = asked.selection.where.some((condition) => condition.kind === 'saysNothing') ? (await edas.state(eda.id)).probes : [];
      const disguised = disguisedOf(added.find((one) => one.probe === 'disguisedNulls')?.params);
      const context = { source, selection: asked.selection, disguised };
      let sql: string;
      try {
        sql = digSql(context);
      } catch (error) {
        // checkSelection lets no such value through; should one get past it, it is refused, never run.
        if (!(error instanceof UnsafeValue)) throw error;
        request.log.error({ err: error, probe: 'digInto' }, 'A condition of a selection could not be written as SQL');
        return reply.code(400).send({ error: 'invalid_request', message: 'A condition of the selection does not fit this Resource.' });
      }

      let answer: ProbeRunAnswer;
      try {
        answer = await query.run(source.resource.id, { probe: 'digInto', sql, approve: asked.approve }, authorization(request));
      } catch (error) {
        if (error instanceof QueryRefused) return reply.code(error.status).send({ error: error.status === 404 ? 'not_found' : 'forbidden', message: error.message });
        throw error;
      }
      // What the Pre-flight asks is passed on: to approve, or that it cannot run, as for a run (FR-ED-06).
      if (answer.state !== 'ran') return answer satisfies DigAnswer;

      let result: DigResult;
      try {
        result = digResult(answer.rows, context);
      } catch (error) {
        if (!(error instanceof AnswerMismatch)) throw error;
        request.log.error({ err: error, probe: 'digInto', runId: answer.runId }, 'The answer of query does not have the shape of the SQL of the dig');
        return reply.code(502).send({ error: 'bad_answer', message: 'The answer of this dig could not be read; it is in the Query Log.' });
      }
      // Not kept in eda: the Query Log of query holds the run.
      request.log.info({ resource: source.resource.id, runId: answer.runId, bytes: answer.bytes }, 'A dig into a selection ran; it is not kept');
      return { state: 'ran', selection: asked.selection, result, ranAt: now().toISOString(), bytes: answer.bytes } satisfies DigAnswer;
    } catch (error) {
      return unavailable(error, reply, request);
    }
  });

  // The values of a text with their rows, the 50 on the most rows, through query as the User with the Pre-flight of a
  // run (TR-ED-15): what the window of the rule only these values offers. It changes nothing of the EDA.
  app.post<{ Params: { id: string }; Body: unknown }>('/resources/:id/eda/probes/impossibleValues/values', async (request, reply) => {
    const asked = parseValues(request.body);
    if (typeof asked === 'string') return reply.code(400).send({ error: 'invalid_request', message: asked });
    try {
      const source = await sourceOf(request);
      if (!source) return reply.code(404).send(NO_RESOURCE);
      const eda = await edas.ofResource(source.resource.id);
      if (!eda) return reply.code(404).send(NO_EDA);
      const field = source.resource.fields.find((candidate) => candidate.name === asked.field);
      if (!field) return reply.code(400).send({ error: 'invalid_request', message: `${asked.field} is no field of this Resource.` });
      if (ruleKindOf(field) !== 'text') {
        return reply.code(400).send({ error: 'invalid_request', message: `${asked.field} is not a text: only a text has the rule only these values.` });
      }
      const sql = valuesSql(source, field.name);

      let answer: ProbeRunAnswer;
      try {
        answer = await query.run(source.resource.id, { probe: 'impossibleValues', sql, approve: asked.approve }, authorization(request));
      } catch (error) {
        if (error instanceof QueryRefused) return reply.code(error.status).send({ error: error.status === 404 ? 'not_found' : 'forbidden', message: error.message });
        throw error;
      }
      // What the Pre-flight asks is passed on: to approve, or that it cannot run, as for a run (FR-ED-06).
      if (answer.state !== 'ran') return answer satisfies ValuesAnswer;

      let found: ReturnType<typeof valuesResult>;
      try {
        found = valuesResult(answer.rows);
      } catch (error) {
        if (!(error instanceof AnswerMismatch)) throw error;
        request.log.error({ err: error, probe: 'impossibleValues', runId: answer.runId }, 'The answer of query does not have the shape of the SQL of the values');
        return reply.code(502).send({ error: 'bad_answer', message: 'The values could not be read; the run is in the Query Log.' });
      }
      // Not kept in eda: the Query Log of query holds the run.
      request.log.info({ resource: source.resource.id, runId: answer.runId, bytes: answer.bytes }, 'The values of a text were read; they are not kept');
      return { state: 'ran', field: field.name, ...found, bytes: answer.bytes } satisfies ValuesAnswer;
    } catch (error) {
      return unavailable(error, reply, request);
    }
  });

  // The lists of each mapped field, for the dropdown Matched against of Relationships hold (DEC-ED-50, TR-ED-16): those
  // the User sees, in the order Data Hub proposes them, with the one the EDA keeps. A field without one has none, and
  // nothing says whether another exists. It reads no data and changes nothing of the EDA.
  app.get<{ Params: { id: string } }>('/resources/:id/eda/probes/relationshipsHold/lists', async (request, reply) => {
    try {
      const source = await sourceOf(request);
      if (!source) return reply.code(404).send(NO_RESOURCE);
      const eda = await edas.ofResource(source.resource.id);
      if (!eda) return reply.code(404).send(NO_EDA);
      const [related, state] = await Promise.all([catalogue.related(source.resource.id, authorization(request)), edas.state(eda.id)]);
      const kept = relationshipParamsOf(state.probes.find((one) => one.probe === 'relationshipsHold')?.params);
      const fields = source.resource.fields
        .filter((field) => field.mapped)
        .flatMap((field) => {
          const mapping = related?.find((one) => one.field === field.name);
          return mapping ? [fieldLists(source, mapping, kept.lists[field.name] ?? null)] : [];
        });
      return { fields } satisfies RelationshipListsAnswer;
    } catch (error) {
      return unavailable(error, reply, request);
    }
  });

  // Opens the SQL of an EDA-Probe in Query, as the User's own query in the Project of the EDA (DEC-ED-43 to DEC-ED-47,
  // TR-ED-13): for one field, or all the fields of its last run, or narrowed to a finding. The SQL is what a run of it
  // with the settings of its last run writes, readable and commented; query keeps it, made once per EDA-Probe, field and
  // finding, and takes it anew with again. It runs nothing and changes nothing of the EDA.
  app.post<{ Params: { id: string; probe: string }; Body: unknown }>('/resources/:id/eda/probes/:probe/query', async (request, reply) => {
    const probe = request.params.probe;
    if (!isProbe(probe)) return reply.code(404).send(NO_PROBE);
    const asked = parseOpen(request.body);
    if (typeof asked === 'string') return reply.code(400).send({ error: 'invalid_request', message: asked });
    const name = PROBES[probe].name;
    try {
      const source = await sourceOf(request);
      if (!source) return reply.code(404).send(NO_RESOURCE);
      const eda = await edas.ofResource(source.resource.id);
      if (!eda) return reply.code(404).send(NO_EDA);
      // A field of this Resource, or a segment of Distribution of numbers, by its subject (DEC-ED-73).
      const segmentAsked = asked.field !== null && isSegmentSubject(asked.field);
      if (asked.field !== null && !segmentAsked && !source.resource.fields.some((field) => field.name === asked.field)) {
        return reply.code(400).send({ error: 'invalid_request', message: `${asked.field} is no field of this Resource.` });
      }
      // The grain holds reads the fields of the grain together: one of them alone is no grain (FR-ED-07).
      if (asked.field !== null && PROBES[probe].target === 'grain') {
        return reply.code(400).send({ error: 'invalid_request', message: `${name} reads the fields of the grain together: open it for all its fields.` });
      }
      // Its conditions name fields of this Resource, with values of their kind (TR-ED-11).
      const unfit = asked.finding ? checkSelection(asked.finding.selection, source) : null;
      if (unfit !== null) return reply.code(400).send({ error: 'invalid_request', message: unfit });
      // A finding of Relationships hold names a part of a relationship; that of another EDA-Probe narrows its rows.
      if (asked.finding && (probe === 'relationshipsHold') !== (asked.finding.relation !== undefined)) {
        return reply.code(400).send({
          error: 'invalid_request',
          message: probe === 'relationshipsHold' ? `A finding of ${name} names a part of the relationship.` : `Only a finding of Relationships hold names a part of a relationship.`,
        });
      }

      // What opens is what it ran: an EDA-Probe added and run, on that field (DEC-ED-44).
      const state = await edas.state(eda.id);
      const runner = RUNNERS[probe];
      if (!runner || !state.probes.some((one) => one.probe === probe)) {
        return reply.code(409).send({ error: 'not_added', message: `${name} is not added to this EDA: add it and run it first.` });
      }
      const last = state.lastRuns.find((run) => run.probe === probe);
      if (!last) return reply.code(409).send({ error: 'not_run', message: `${name} has not run yet: run it first.` });
      const segment = segmentAsked ? segmentsOf(last.params).find((one) => segmentSubject(one) === asked.field && last.fields.includes(one.field)) : undefined;
      if (asked.field !== null && (segmentAsked ? !segment : !last.fields.includes(asked.field))) {
        return reply.code(409).send({ error: 'not_run', message: `${name} did not run on ${asked.field} last time: run it on that field first.` });
      }

      // As a run of it writes it: the fields and parameters of its last run, the field asked alone, on the rows of the
      // finding, a field saying nothing by the lists of the Disguised nulls of this EDA (DEC-ED-35). A field opens as the
      // last run on it ran it, with its parameters then (DEC-ED-77). A segment opens as the query of its field narrowed
      // to its filter, on the bins its field had on all rows (DEC-ED-71, DEC-ED-73).
      const fields = segment ? [segment.field] : asked.field === null ? last.fields : [asked.field];
      const own = asked.field === null ? undefined : last.results.find((result) => result.subject === asked.field)?.ran;
      const ranAt = own?.at ?? last.ranAt;
      const disguised = disguisedOf(state.probes.find((one) => one.probe === 'disguisedNulls')?.params);
      const rows = asked.finding?.selection ?? last.selection ?? WHOLE_TABLE;
      const selection = segment ? { ...rows, where: [...rows.where, segment.filter] } : rows;
      const params = segment ? segmentParamsOf(last.results.find((result) => result.subject === segment.field)?.data) : (own?.params ?? last.params);
      // Relationships hold reads the lists its last run matched each field against, as far as the User still sees them
      // (TR-ED-16).
      let relations: Record<string, RelationField> | undefined;
      if (probe === 'relationshipsHold') {
        const found = await relationsOfRun(request, fields, last.results);
        if (!found) return reply.code(409).send({ error: 'not_run', message: `${name} cannot open what it matched against: run it again first.` });
        relations = found;
      }
      const context = {
        source,
        fields,
        params,
        selection,
        disguised,
        today: todayAt(now()),
        ...(relations ? { relations } : {}),
        ...(asked.finding?.relation ? { relation: asked.finding.relation } : {}),
      };
      let sql: string;
      try {
        sql = readableSql({ probe, runner, context, field: asked.field, finding: asked.finding, ranAt, ...(segment ? { segment } : {}) });
      } catch (error) {
        if (error instanceof RelationUnfit) return reply.code(400).send({ error: 'invalid_request', message: error.message });
        // checkSelection lets no such value through; should one get past it, it is refused, never kept.
        if (!(error instanceof UnsafeValue)) throw error;
        request.log.error({ err: error, probe }, 'A condition of a finding could not be written as SQL');
        return reply.code(400).send({ error: 'invalid_request', message: 'A condition of the finding does not fit this Resource.' });
      }

      const origin: EdaOrigin = { resource: source.resource.id, probe, field: asked.field, finding: asked.finding, ranAt: ranAt.toISOString() };
      let answer: OpenInQueryAnswer;
      try {
        answer = await query.open(
          source.resource.id,
          {
            origin,
            name: openName(probe, asked.field, asked.finding),
            question: openQuestion(probe, fields, asked.finding),
            sql,
            again: asked.again,
            ...(relations ? { resources: listIdsOf(relations) } : {}),
          },
          authorization(request),
        );
      } catch (error) {
        if (error instanceof QueryRefused) return reply.code(error.status).send({ error: error.status === 404 ? 'not_found' : 'forbidden', message: error.message });
        throw error;
      }
      request.log.info({ resource: source.resource.id, probe, queryId: answer.queryId, created: answer.created }, 'An EDA-Probe was opened in Query');
      return reply.code(answer.created ? 201 : 200).send(answer);
    } catch (error) {
      return unavailable(error, reply, request);
    }
  });

  // The reading of a result by who works on the EDA, which can be changed (FR-ED-11); the EDA as it is after. Read as
  // Expected, catalogue drops what was recorded from it (DEC-ED-40); read as Known or A problem, catalogue marks it as
  // an issue or no longer (DEC-UX-397).
  app.put<{ Params: { id: string; probe: string }; Body: unknown }>('/resources/:id/eda/probes/:probe/readings', async (request, reply) => {
    const probe = request.params.probe;
    if (!isProbe(probe)) return reply.code(404).send(NO_PROBE);
    const asked = parseReading(request.body);
    if (typeof asked === 'string') return reply.code(400).send({ error: 'invalid_request', message: asked });
    try {
      const source = await sourceOf(request);
      if (!source) return reply.code(404).send(NO_RESOURCE);
      const eda = await edas.ofResource(source.resource.id);
      if (!eda) return reply.code(404).send(NO_EDA);
      const last = (await edas.state(eda.id)).lastRuns.find((run) => run.probe === probe);
      if (!last?.results.some((result) => result.subject === asked.subject)) {
        return reply.code(404).send({ error: 'not_found', message: `This EDA-Probe has no result for ${asked.subject === '' ? 'the table as a whole' : asked.subject} to read.` });
      }
      const by = whoOf(request);
      await edas.read(eda.id, { probe, subject: asked.subject, reading: asked.reading, by });
      const field = asked.subject === '' ? null : asked.subject;
      // Read as Expected, what was recorded from it drops from the Resource Card, issues too (DEC-ED-40). The reading
      // stays kept when catalogue does not take it: the next Expected asks again.
      if (asked.reading === 'expected') {
        try {
          const dropped = await catalogue.drop(source.resource.id, { probe, field }, by);
          if (dropped.gaps + dropped.pitfalls > 0) request.log.info({ resource: source.resource.id, probe, field, ...dropped }, 'What was recorded from a result read as Expected was dropped');
        } catch (error) {
          request.log.error({ err: error, resource: source.resource.id, probe, field }, 'catalogue did not drop what was recorded from a result read as Expected; the next Expected asks again');
        }
      } else {
        // Read as A problem, what was recorded from it is an issue; read as Known, no longer, at once (DEC-UX-397). The
        // reading stays kept when catalogue does not take it: the next Known or A problem asks again.
        const issue = asked.reading === 'problem';
        try {
          const changed = await catalogue.issue(source.resource.id, { probe, field, issue }, by);
          if (changed.gaps + changed.pitfalls > 0) request.log.info({ resource: source.resource.id, probe, field, issue, ...changed }, 'What was recorded from a result was marked as an issue, or no longer');
        } catch (error) {
          request.log.error({ err: error, resource: source.resource.id, probe, field, issue }, 'catalogue did not mark what was recorded from a result as an issue, or no longer; the next reading asks again');
        }
      }
      return await settle(request, source, eda);
    } catch (error) {
      return unavailable(error, reply, request);
    }
  });

  // Takes a field out of an EDA-Probe added to the EDA (DEC-ED-40, DEC-UX-386): it is no longer set on it, its result
  // no longer shows or counts, and its run stays kept; what was recorded from that result drops from the Resource Card,
  // issues too, first, so that nothing changes when catalogue does not take it. The Grain holds keeps the fields of the
  // grain, the Resource's own (DEC-UX-397). An EDA-Probe left with no field stays added. The EDA as it is after.
  app.delete<{ Params: { id: string; probe: string; field: string } }>('/resources/:id/eda/probes/:probe/fields/:field', async (request, reply) => {
    const probe = request.params.probe;
    if (!isProbe(probe)) return reply.code(404).send(NO_PROBE);
    const field = request.params.field;
    const name = PROBES[probe].name;
    try {
      const source = await sourceOf(request);
      if (!source) return reply.code(404).send(NO_RESOURCE);
      const eda = await edas.ofResource(source.resource.id);
      if (!eda) return reply.code(404).send(NO_EDA);
      if (PROBES[probe].target === 'grain') {
        return reply.code(409).send({ error: 'grain', message: `${name} is set on the fields of the grain, the Resource's own: none of them is taken out.` });
      }
      const added = (await edas.state(eda.id)).probes.find((one) => one.probe === probe);
      if (!added) return reply.code(409).send({ error: 'not_added', message: `${name} is not added to this EDA.` });
      // A field it is set on, or a segment of one, by its subject (FR-ED-27).
      const segments = segmentsOf(added.params).map(segmentSubject);
      if (!added.fields.includes(field) && !segments.includes(field)) return reply.code(404).send({ error: 'not_found', message: `${name} is not set on ${field}.` });

      // What was recorded from its result drops first, and from those of the segments that go with a field
      // (DEC-ED-71): when catalogue does not take it, the field stays and the User tries again (503).
      const by = whoOf(request);
      const runner = RUNNERS[probe];
      const left = new Set(segmentsOf(runner?.paramsWithout?.(added.params, field) ?? added.params).map(segmentSubject));
      const going = [field, ...segments.filter((subject) => subject !== field && !left.has(subject))];
      const dropped = { gaps: 0, pitfalls: 0 };
      for (const subject of going) {
        const one = await catalogue.drop(source.resource.id, { probe, field: subject, reason: 'removed' }, by);
        dropped.gaps += one.gaps;
        dropped.pitfalls += one.pitfalls;
      }
      const removed = await edas.removeField(eda.id, probe, field, (params) => runner?.paramsWithout?.(params, field) ?? params);
      if (removed === 'not_added') return reply.code(409).send({ error: 'not_added', message: `${name} is not added to this EDA.` });
      if (removed === 'not_set') return reply.code(404).send({ error: 'not_found', message: `${name} is not set on ${field}.` });
      request.log.info({ resource: source.resource.id, probe, field, ...dropped }, 'A field was taken out of an EDA-Probe, and what was recorded from its result dropped');
      return await settle(request, source, eda);
    } catch (error) {
      return unavailable(error, reply, request);
    }
  });
}
