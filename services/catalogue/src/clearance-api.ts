import {
  DESCRIPTION_MAX,
  HASH_KINDS,
  type HashKind,
  type Holder,
  type Line,
  MASK_PATTERNS,
  type MaskPattern,
  parseHolders,
  parseLines,
  type Runner,
} from '@datahub/contracts/clearance';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { type ClassificationChange, type ClassificationOutcome, type ClearanceChange, type ClearanceOutcome, type Clearances, DATA_ADMIN, type HistoryEntry, type Label, type LabelOutcome, type NewClassification, userRunner } from './clearances.js';
import type { Collection, Collections } from './collections.js';
import { IdentityUnavailable, type Movements, type TestUsers } from './identity.js';
import { logText } from './log.js';
import { forbidden, reaches, type Viewer } from './viewer.js';

export interface ClearanceRouteOptions {
  clearances: Clearances;
  collections: Collections;
  viewer: (request: FastifyRequest) => Viewer;
  /** Who a User of Test is, from identity (DEC-PL-35); absent, Test runs only from Groups and applications. */
  testUsers?: TestUsers;
  /** Who joined or left Groups, from identity (FR-PL-30); absent, Movements is not there. */
  movements?: Movements;
}

/** How far back Movements looks, in days. */
export const MOVEMENT_DAYS = 90;

const NOT_FOUND = { error: 'not_found', message: 'No such Collection.' };
const NO_RESOURCE = { error: 'not_found', message: 'No such Resource in a Collection.' };
const MANAGE_ONLY = forbidden('clearances.manage', 'Only who may manage the Clearances of this Collection changes who sees it.');

type Input = Record<string, unknown>;

/** A Log Entry as the routes give it: its Log ID and parameters, with its text in English (FR-SR-12). */
const withText = (entry: HistoryEntry) => ({ logId: entry.logId, text: logText(entry.logId, entry.params), params: entry.params, at: entry.at });
const isObject = (value: unknown): value is Input => typeof value === 'object' && value !== null && !Array.isArray(value);

function extra(input: Input, allowed: readonly string[]): string | null {
  const key = Object.keys(input).find((one) => !allowed.includes(one));
  return key === undefined ? null : `There is no field ${key}.`;
}

function description(value: unknown): string | null | undefined {
  if (value === undefined) return undefined;
  return typeof value === 'string' && value.length <= DESCRIPTION_MAX ? value.trim() : null;
}

/** A new Clearance as a request sends it (FR-PL-26, FR-PL-28). */
export function parseNewClearance(input: unknown): { name: string; forApplications: boolean; description: string; holders: Holder[]; lines: Line[] } | string {
  if (!isObject(input)) return 'Send a JSON object.';
  const wrong = extra(input, ['name', 'forApplications', 'description', 'holders', 'lines']);
  if (wrong) return wrong;
  if (typeof input.name !== 'string') return 'A new Clearance needs its own name, such as sales-be.';
  if (input.forApplications !== undefined && typeof input.forApplications !== 'boolean') return 'forApplications is true or false.';
  const said = description(input.description);
  if (said === null) return `A description has at most ${DESCRIPTION_MAX} characters.`;
  const holders = parseHolders(input.holders ?? []);
  if (typeof holders === 'string') return holders;
  const lines = parseLines(input.lines ?? []);
  if (typeof lines === 'string') return lines;
  return { name: input.name, forApplications: input.forApplications === true, description: said ?? '', holders, lines };
}

/** A change to a Clearance: what is sent changes, the rest stays. */
export function parseClearanceChange(input: unknown): ClearanceChange | string {
  if (!isObject(input)) return 'Send a JSON object.';
  const wrong = extra(input, ['name', 'description', 'holders', 'lines']);
  if (wrong) return wrong;
  const change: ClearanceChange = {};
  if (input.name !== undefined) {
    if (typeof input.name !== 'string') return 'Its own name is a text, such as sales-be.';
    change.name = input.name;
  }
  const said = description(input.description);
  if (said === null) return `A description has at most ${DESCRIPTION_MAX} characters.`;
  if (said !== undefined) change.description = said;
  if (input.holders !== undefined) {
    const holders = parseHolders(input.holders);
    if (typeof holders === 'string') return holders;
    change.holders = holders;
  }
  if (input.lines !== undefined) {
    const lines = parseLines(input.lines);
    if (typeof lines === 'string') return lines;
    change.lines = lines;
  }
  if (Object.keys(change).length === 0) return 'Send at least one field to change.';
  return change;
}

/** A Classification as a request sends it; `complete` for a new one, which needs a name and whether it is personal. */
export function parseClassification(input: unknown, complete: true): NewClassification | string;
export function parseClassification(input: unknown, complete: false): ClassificationChange | string;
export function parseClassification(input: unknown, complete: boolean): NewClassification | ClassificationChange | string {
  if (!isObject(input)) return 'Send a JSON object.';
  const wrong = extra(input, ['name', 'description', 'personal', 'mask', 'hash']);
  if (wrong) return wrong;
  const out: ClassificationChange = {};
  if (input.name !== undefined) {
    if (typeof input.name !== 'string') return 'Its own name is a text, such as contact-details.';
    out.name = input.name;
  }
  const said = description(input.description);
  if (said === null) return `A description has at most ${DESCRIPTION_MAX} characters.`;
  if (said !== undefined) out.description = said;
  if (input.personal !== undefined) {
    if (typeof input.personal !== 'boolean') return 'personal is true or false.';
    out.personal = input.personal;
  }
  if (input.mask !== undefined) {
    if (!MASK_PATTERNS.includes(input.mask as MaskPattern)) return `The mask is one of ${MASK_PATTERNS.join(', ')}.`;
    out.mask = input.mask as MaskPattern;
  }
  if (input.hash !== undefined) {
    if (!HASH_KINDS.includes(input.hash as HashKind)) return `The hash is ${HASH_KINDS.join(' or ')}.`;
    out.hash = input.hash as HashKind;
  }
  if (!complete) return Object.keys(out).length === 0 ? 'Send at least one field to change.' : out;
  if (out.name === undefined) return 'A new Classification needs its own name, such as contact-details.';
  if (out.personal === undefined) return 'Say whether a new Classification is personal data.';
  return { name: out.name, description: out.description ?? '', personal: out.personal, mask: out.mask ?? 'everything', hash: out.hash ?? 'own' };
}

/** The Classification of fields as a request sends it: `{ labels: [{ field, classification }] }`, null for Not Offered. */
export function parseLabels(input: unknown): Label[] | string {
  if (!isObject(input) || !Array.isArray(input.labels) || Object.keys(input).length !== 1) return 'Send { labels: [{ field, classification }] }.';
  if (input.labels.length === 0 || input.labels.length > 1000) return 'Send 1 to 1000 labels.';
  const labels: Label[] = [];
  const seen = new Set<string>();
  for (const raw of input.labels) {
    if (!isObject(raw) || typeof raw.field !== 'string' || raw.field === '' || !(raw.classification === null || typeof raw.classification === 'string')) {
      return 'A label is { field, classification }, its classification the own name of one, or null for Not Offered.';
    }
    if (extra(raw, ['field', 'classification'])) return 'A label is { field, classification }.';
    if (seen.has(raw.field)) return `The field ${raw.field} is labelled twice.`;
    seen.add(raw.field);
    labels.push({ field: raw.field, classification: raw.classification as string | null });
  }
  return labels;
}

/**
 * Who to test, as a request sends it (FR-PL-29): a User with their Groups, a Group, or an application; or one User by
 * their fixed Google ID alone, whose Groups catalogue asks identity (DEC-PL-35).
 */
export function parseTest(input: unknown): { runner: Runner | { person: string }; changed?: { id: string; holders?: Holder[]; lines?: Line[] } } | string {
  if (!isObject(input)) return 'Send a JSON object.';
  const wrong = extra(input, ['runner', 'changed']);
  if (wrong) return wrong;
  const raw = input.runner;
  let runner: Runner | { person: string };
  if (isObject(raw) && typeof raw.application === 'string' && Object.keys(raw).length === 1) {
    runner = { application: raw.application };
  } else if (isObject(raw) && typeof raw.user === 'string' && raw.user.length > 0 && raw.user.length <= 200 && Object.keys(raw).length === 1) {
    runner = { person: raw.user };
  } else if (isObject(raw) && Array.isArray(raw.groups) && raw.groups.every((one) => typeof one === 'string') && (raw.user === undefined || typeof raw.user === 'string')) {
    runner = { user: (raw.user as string | undefined) ?? '', groups: raw.groups as string[] };
  } else {
    return 'The runner is { user }, { user, groups }, { groups } or { application }.';
  }
  if (input.changed === undefined) return { runner };
  const changed = input.changed;
  if (!isObject(changed) || typeof changed.id !== 'string') return 'What changed is { id, holders, lines } of one Clearance.';
  const out: { id: string; holders?: Holder[]; lines?: Line[] } = { id: changed.id };
  if (changed.holders !== undefined) {
    const holders = parseHolders(changed.holders);
    if (typeof holders === 'string') return holders;
    out.holders = holders;
  }
  if (changed.lines !== undefined) {
    const lines = parseLines(changed.lines);
    if (typeof lines === 'string') return lines;
    out.lines = lines;
  }
  return { runner, changed: out };
}

/**
 * The routes of Clearance (FR-PL-25 to FR-PL-32, TR-PL-14, TR-PL-18 to TR-PL-20): who may manage the Clearances of a
 * Collection (`clearances.manage`, DEC-PL-27) reads and changes its Clearances and Classifications, labels the fields of
 * its Resources, confirms them, tests what someone sees, and reads their History and the Movements in their Groups.
 * Every change goes into the Log. Nothing here decides what anyone sees before Clearance starts for a Collection
 * (DEC-PL-25).
 */
export async function clearanceRoutes(app: FastifyInstance, options: ClearanceRouteOptions): Promise<void> {
  const { clearances, collections, viewer, testUsers, movements } = options;

  /** The Collection, if the User sees it and may manage its Clearances; else the answer is sent. */
  async function managed(request: FastifyRequest, reply: FastifyReply, id: string): Promise<Collection | undefined> {
    const who = viewer(request);
    const collection = await collections.get(id, who);
    if (!collection) {
      await reply.code(404).send(NOT_FOUND);
      return undefined;
    }
    if (!reaches(who, 'clearances.manage', collection.ownerUnit.id)) {
      await reply.code(403).send(MANAGE_ONLY);
      return undefined;
    }
    return collection;
  }

  function clearanceAnswer(reply: FastifyReply, outcome: ClearanceOutcome, created = false) {
    switch (outcome.outcome) {
      case 'done':
        return reply.code(created ? 201 : 200).send({ clearance: outcome.clearance });
      case 'not_found':
        return reply.code(404).send({ error: 'not_found', message: 'No such Clearance in this Collection.' });
      case 'invalid':
        return reply.code(400).send({ error: 'invalid_request', message: outcome.message });
      case 'problems':
        return reply.code(400).send({ error: 'problems', message: 'Its lines break the rules of a Clearance.', problems: outcome.problems });
      case 'locked':
        return reply.code(409).send({ error: 'locked', message: outcome.message });
      case 'name_taken':
        return reply.code(409).send({ error: 'name_taken', message: 'This Collection has a Clearance by that name.' });
    }
  }

  function classificationAnswer(reply: FastifyReply, outcome: ClassificationOutcome, created = false) {
    switch (outcome.outcome) {
      case 'done':
        return reply.code(created ? 201 : 200).send({ classification: outcome.classification });
      case 'not_found':
        return reply.code(404).send({ error: 'not_found', message: 'No such Classification in this Collection.' });
      case 'invalid':
        return reply.code(400).send({ error: 'invalid_request', message: outcome.message });
      case 'locked':
        return reply.code(409).send({ error: 'locked', message: outcome.message });
      case 'name_taken':
        return reply.code(409).send({ error: 'name_taken', message: 'This Collection has a Classification by that name.' });
      case 'not_empty':
        return reply.code(409).send({ error: 'not_empty', message: `Move its ${outcome.fields} fields to another Classification first.`, fields: outcome.fields });
    }
  }

  function labelAnswer(reply: FastifyReply, outcome: LabelOutcome) {
    switch (outcome.outcome) {
      case 'done':
        return reply.send({ resource: outcome.resource, started: outcome.started });
      case 'not_found':
        return reply.code(404).send(NO_RESOURCE);
      case 'invalid':
        return reply.code(400).send({ error: 'invalid_request', message: outcome.message });
      case 'locked':
        return reply.code(409).send({
          error: 'locked',
          message: `${outcome.fields.map((one) => one.field).join(', ')} cannot be Not Offered: the Resource stands on it.`,
          fields: outcome.fields,
        });
    }
  }

  // Who sees a Collection: its Clearances, Classifications and the labels of its fields (FR-PL-25).
  app.get<{ Params: { id: string } }>('/collections/:id/clearance', async (request, reply) => {
    if (!(await managed(request, reply, request.params.id))) return reply;
    return (await clearances.state(request.params.id)) ?? reply.code(404).send(NOT_FOUND);
  });

  app.post<{ Params: { id: string }; Body: unknown }>('/collections/:id/clearances', async (request, reply) => {
    const input = parseNewClearance(request.body);
    if (typeof input === 'string') return reply.code(400).send({ error: 'invalid_request', message: input });
    if (!(await managed(request, reply, request.params.id))) return reply;
    return clearanceAnswer(reply, await clearances.create(request.params.id, input, viewer(request)), true);
  });

  app.patch<{ Params: { id: string; clearance: string }; Body: unknown }>('/collections/:id/clearances/:clearance', async (request, reply) => {
    const change = parseClearanceChange(request.body);
    if (typeof change === 'string') return reply.code(400).send({ error: 'invalid_request', message: change });
    if (!(await managed(request, reply, request.params.id))) return reply;
    return clearanceAnswer(reply, await clearances.change(request.params.id, request.params.clearance, change, viewer(request)));
  });

  app.delete<{ Params: { id: string; clearance: string } }>('/collections/:id/clearances/:clearance', async (request, reply) => {
    if (!(await managed(request, reply, request.params.id))) return reply;
    return clearanceAnswer(reply, await clearances.remove(request.params.id, request.params.clearance, viewer(request)));
  });

  app.post<{ Params: { id: string }; Body: unknown }>('/collections/:id/classifications', async (request, reply) => {
    const input = parseClassification(request.body, true);
    if (typeof input === 'string') return reply.code(400).send({ error: 'invalid_request', message: input });
    if (!(await managed(request, reply, request.params.id))) return reply;
    return classificationAnswer(reply, await clearances.createClassification(request.params.id, input, viewer(request)), true);
  });

  app.patch<{ Params: { id: string; name: string }; Body: unknown }>('/collections/:id/classifications/:name', async (request, reply) => {
    const change = parseClassification(request.body, false);
    if (typeof change === 'string') return reply.code(400).send({ error: 'invalid_request', message: change });
    if (!(await managed(request, reply, request.params.id))) return reply;
    return classificationAnswer(reply, await clearances.changeClassification(request.params.id, request.params.name, change, viewer(request)));
  });

  app.delete<{ Params: { id: string; name: string } }>('/collections/:id/classifications/:name', async (request, reply) => {
    if (!(await managed(request, reply, request.params.id))) return reply;
    return classificationAnswer(reply, await clearances.removeClassification(request.params.id, request.params.name, viewer(request)));
  });

  // The History of one Clearance or one Classification, from the Log of the Collection (DEC-PL-35).
  app.get<{ Params: { id: string; clearance: string } }>('/collections/:id/clearances/:clearance/history', async (request, reply) => {
    if (!(await managed(request, reply, request.params.id))) return reply;
    const entries = await clearances.history(request.params.id, { clearance: request.params.clearance });
    return entries ? { entries: entries.map(withText) } : reply.code(404).send({ error: 'not_found', message: 'No such Clearance in this Collection.' });
  });

  app.get<{ Params: { id: string; name: string } }>('/collections/:id/classifications/:name/history', async (request, reply) => {
    if (!(await managed(request, reply, request.params.id))) return reply;
    const entries = await clearances.history(request.params.id, { classification: request.params.name });
    return entries ? { entries: entries.map(withText) } : reply.code(404).send({ error: 'not_found', message: 'No such Classification in this Collection.' });
  });

  // What someone sees of the Collection, also with a change not saved yet (FR-PL-29).
  app.post<{ Params: { id: string }; Body: unknown }>('/collections/:id/clearance/test', async (request, reply) => {
    const input = parseTest(request.body);
    if (typeof input === 'string') return reply.code(400).send({ error: 'invalid_request', message: input });
    if (!(await managed(request, reply, request.params.id))) return reply;
    if (!('person' in input.runner)) return (await clearances.test(request.params.id, input.runner, input.changed)) ?? reply.code(404).send(NOT_FOUND);
    // One User, by name: their Groups now, from identity; the answer names only those that hold a Clearance here.
    if (!testUsers) return reply.code(400).send({ error: 'invalid_request', message: 'Test from one User needs identity; send their Groups instead.' });
    let person: Awaited<ReturnType<TestUsers>>;
    try {
      person = await testUsers(input.runner.person);
    } catch (error) {
      if (!(error instanceof IdentityUnavailable)) throw error;
      request.log.error({ err: error }, 'identity did not say who the User of Test is');
      return reply.code(503).header('retry-after', '30').send({ error: 'temporarily_unavailable', message: 'identity did not say who this User is; try again later.' });
    }
    if (!person) return reply.code(404).send({ error: 'unknown_user', message: 'Data Hub does not know this User.' });
    const runner = userRunner(person.id, person.groups, person.permissions.includes(DATA_ADMIN));
    const result = await clearances.test(request.params.id, runner, input.changed);
    return result ? { ...result, user: { id: person.id, name: person.name, active: person.active } } : reply.code(404).send(NOT_FOUND);
  });

  // Who joined or left the Groups that hold its Clearances, and the new Users of All Users, counted (FR-PL-30, DEC-PL-30).
  app.get<{ Params: { id: string } }>('/collections/:id/clearance/movements', async (request, reply) => {
    if (!(await managed(request, reply, request.params.id))) return reply;
    if (!movements) return reply.code(404).send({ error: 'not_found', message: 'Movements needs identity.' });
    const holdings = await clearances.holdings(request.params.id);
    if (!holdings) return reply.code(404).send(NOT_FOUND);
    const since = new Date(Date.now() - MOVEMENT_DAYS * 86_400_000);
    let told: Awaited<ReturnType<Movements>>;
    try {
      told = await movements({ groups: Object.keys(holdings.groups), since, allUsers: holdings.allUsers !== null });
    } catch (error) {
      if (!(error instanceof IdentityUnavailable)) throw error;
      request.log.error({ err: error }, 'identity did not say who joined or left the Groups');
      return reply.code(503).header('retry-after', '30').send({ error: 'temporarily_unavailable', message: 'identity did not say who joined or left; try again later.' });
    }
    const allUsers = holdings.allUsers;
    return {
      since,
      movements: told.movements.flatMap((one) => {
        const holding = holdings.groups[one.group];
        return holding ? [{ ...one, clearances: holding.clearances, personal: holding.personal }] : [];
      }),
      newUsers: allUsers ? told.newUsers.map((day) => ({ ...day, clearances: allUsers.clearances, personal: allUsers.personal })) : [],
    };
  });

  /** The Collection of a Resource, if the User may manage its Clearances; else the answer is sent. */
  async function managedResource(request: FastifyRequest, reply: FastifyReply, resourceId: string): Promise<Collection | undefined> {
    const collectionId = await clearances.collectionOfResource(resourceId);
    if (!collectionId) {
      await reply.code(404).send(NO_RESOURCE);
      return undefined;
    }
    return managed(request, reply, collectionId);
  }

  // The Classification of fields of a Resource, or Not Offered (FR-PL-32).
  app.put<{ Params: { id: string }; Body: unknown }>('/resources/:id/classifications', async (request, reply) => {
    const labels = parseLabels(request.body);
    if (typeof labels === 'string') return reply.code(400).send({ error: 'invalid_request', message: labels });
    if (!(await managedResource(request, reply, request.params.id))) return reply;
    return labelAnswer(reply, await clearances.label(request.params.id, labels, viewer(request)));
  });

  // Its Owner confirms the Classifications of a Resource, the suggestions of Data Hub among them (FR-PL-32, DEC-PL-25).
  app.post<{ Params: { id: string } }>('/resources/:id/classifications/confirm', async (request, reply) => {
    if (!(await managedResource(request, reply, request.params.id))) return reply;
    return labelAnswer(reply, await clearances.confirm(request.params.id, viewer(request)));
  });
}
