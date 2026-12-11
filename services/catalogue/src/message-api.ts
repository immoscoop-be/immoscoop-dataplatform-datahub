import type { ServiceCallerVerifier } from '@datahub/auth';
import { canWith } from '@datahub/contracts';
import { MESSAGE_MARKS, type MessageMark } from '@datahub/contracts/messages';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { Collections, Viewer } from './collections.js';
import {
  type BrokenFields,
  FILTER_KINDS,
  FILTER_ON,
  type FilterKind,
  type FilterOn,
  type LensFacts,
  type Messages,
  type ProjectNotice,
  type Sight,
  type UserNotice,
  VIEWS,
  type View,
  WRITTEN_ON,
  type WrittenKind,
  type WrittenOn,
} from './messages.js';
import { forbidden, may } from './viewer.js';

const isMark = (value: string): value is MessageMark => (MESSAGE_MARKS as readonly string[]).includes(value);

export interface MessageRouteOptions {
  collections: Collections;
  messages: Messages;
  /** query, which tells about its Lenses and decides on a Request on one (DEC-PF-30). */
  lensCallers: ServiceCallerVerifier;
  /**
   * identity, which tells about an Excel key: it expires within a month, or the Data Team revoked it (FR-PL-03); and
   * about a User: moved to another Permission group, or given Admin back (FR-PL-12, EC-PL-03).
   */
  keyCallers?: ServiceCallerVerifier;
  viewer: (request: FastifyRequest) => Viewer;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NO_MESSAGE = { error: 'not_found', message: 'No such Message, or not on an object you see.' };
const TEXT = 4000;
const REASON = 1000;

/** The words of a Message: 1 to 4000 characters. */
export function parseText(body: unknown, key = 'text'): string | null {
  const value = (body as Record<string, unknown> | null)?.[key];
  if (typeof value !== 'string') return null;
  const text = value.trim();
  return text.length >= 1 && text.length <= TEXT ? text : null;
}

/** A decision on a Request: accepted, or refused with a reason (FR-CV-08). */
export function parseDecision(body: unknown): { outcome: 'accepted' | 'refused'; text: string } | string {
  const input = (body ?? {}) as Record<string, unknown>;
  if (input.outcome !== 'accepted' && input.outcome !== 'refused') return 'The decision is accepted or refused.';
  const text = typeof input.text === 'string' ? input.text.trim() : input.text === undefined ? '' : null;
  if (text === null || text.length > REASON) return `The reason is a text of at most ${REASON} characters.`;
  if (input.outcome === 'refused' && text.length === 0) return 'A refusal needs a reason.';
  return { outcome: input.outcome, text };
}

/** What a query or a Lens misses, as query tells it (MSG-QRY-02, MSG-LEN-05). */
export function parseBroken(body: unknown): BrokenFields | string {
  const input = (body ?? {}) as Record<string, unknown>;
  const text = (value: unknown, max: number) => typeof value === 'string' && value.length > 0 && value.length <= max;
  const missing = Array.isArray(input.missing) ? (input.missing as Record<string, unknown>[]) : null;
  const fits = (item: Record<string, unknown>) =>
    item !== null && typeof item === 'object' && (item.kind === 'resource' || item.kind === 'column') && text(item.resource, 1024) && (item.kind === 'resource' || text(item.column, 1024));
  if (typeof input.since !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(input.since) || !missing || missing.length === 0 || missing.length > 50 || !missing.every(fits)) {
    return 'What is missing: the day it was found, and each Resource or column, with its Resource.';
  }
  return { since: input.since, missing: missing.map((item) => ({ kind: item.kind as 'resource' | 'column', resource: item.resource as string, ...(item.kind === 'column' ? { column: item.column as string } : {}) })) };
}

/** What query tells about a Lens. */
export function parseLensFacts(body: unknown): LensFacts | string {
  const input = (body ?? {}) as Record<string, unknown>;
  const text = (value: unknown, max: number) => typeof value === 'string' && value.length > 0 && value.length <= max;
  if (!text(input.name, 200) || !text(input.authorId, 128) || !text(input.authorName, 200)) return 'A Lens has a name and an author, by ID and name.';
  if (typeof input.collectionId !== 'string' || !UUID.test(input.collectionId)) return 'A Lens is in a Collection, named by its ID.';
  if (!Array.isArray(input.resourceIds) || input.resourceIds.length > 100 || !input.resourceIds.every((id) => typeof id === 'string' && UUID.test(id))) {
    return 'A Lens reads Resources, named by their IDs.';
  }
  if (!['published', 'waiting', 'stopped', 'refused'].includes(input.state as string)) return 'A Lens is published, waiting, stopped or refused.';
  return {
    name: input.name as string,
    collectionId: input.collectionId.toLowerCase(),
    resourceIds: (input.resourceIds as string[]).map((id) => id.toLowerCase()),
    state: input.state as LensFacts['state'],
    authorId: input.authorId as string,
    authorName: input.authorName as string,
  };
}

/** What identity tells about a User (MSG-USR-01, MSG-USR-02, MSG-USR-03), checked; the problem as a sentence when there is one. */
export function parseUserNotice(body: unknown): UserNotice | string {
  const input = (body ?? {}) as Record<string, unknown>;
  const text = (value: unknown, max: number) => typeof value === 'string' && value.trim().length > 0 && value.length <= max;
  const lines = (value: unknown) => Array.isArray(value) && value.length <= 100 && value.every((line) => text(line, 500));
  if ((input.type !== 'MSG-USR-01' && input.type !== 'MSG-USR-02' && input.type !== 'MSG-USR-03') || !text(input.userId, 200)) {
    return 'A notice about a User names its type, MSG-USR-01, MSG-USR-02 or MSG-USR-03, and the User.';
  }
  if (input.type === 'MSG-USR-02') {
    if (!text(input.name, 200)) return 'A User who got Admin back comes with their name.';
    return { type: 'MSG-USR-02', userId: input.userId as string, name: (input.name as string).trim() };
  }
  if (input.type === 'MSG-USR-03') {
    if (!text(input.name, 200) || !text(input.email, 320) || !text(input.group, 200)) {
      return 'A new User comes with their name, their address and the Permission group they got.';
    }
    return { type: 'MSG-USR-03', userId: input.userId as string, name: (input.name as string).trim(), email: (input.email as string).trim(), group: (input.group as string).trim() };
  }
  if (!text(input.actor, 200) || !text(input.from, 200) || !text(input.to, 200) || typeof input.deleted !== 'boolean') {
    return 'A User moved to another Permission group comes with who moved them, from which group to which, and whether their group was deleted.';
  }
  if (!lines(input.gains) || !lines(input.losses)) {
    return 'What the User gains and loses are lists of at most 100 lines, of at most 500 characters each.';
  }
  if (input.name !== undefined && !text(input.name, 200)) {
    return 'The name of the User, when given, is a text of at most 200 characters.';
  }
  return {
    type: 'MSG-USR-01',
    userId: input.userId as string,
    actor: (input.actor as string).trim(),
    from: (input.from as string).trim(),
    to: (input.to as string).trim(),
    gains: (input.gains as string[]).map((line) => line.trim()),
    losses: (input.losses as string[]).map((line) => line.trim()),
    deleted: input.deleted,
    ...(input.name === undefined ? {} : { name: (input.name as string).trim() }),
  };
}

/** What query tells about a Project (MSG-QRY-03 to MSG-QRY-05), checked; the problem as a sentence when there is one. */
export function parseProjectNotice(body: unknown): ProjectNotice | string {
  const input = (body ?? {}) as Record<string, unknown>;
  const text = (value: unknown, max: number) => typeof value === 'string' && value.trim().length > 0 && value.length <= max;
  const count = (value: unknown) => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
  const recipient = (input.recipient ?? {}) as Record<string, unknown>;
  if (input.type !== 'MSG-QRY-03' && input.type !== 'MSG-QRY-04' && input.type !== 'MSG-QRY-05') return 'A notice about a Project names its type, MSG-QRY-03, MSG-QRY-04 or MSG-QRY-05.';
  if (!text(recipient.id, 128) || !text(recipient.name, 200)) return 'A notice about a Project is for a colleague, by their ID and name.';
  if (typeof input.projectId !== 'string' || !UUID.test(input.projectId) || !text(input.project, 80) || !text(input.actor, 200)) {
    return 'A notice about a Project names the Project, by its ID and name, and who did it.';
  }
  const notice: ProjectNotice = {
    type: input.type,
    recipient: { id: recipient.id as string, name: (recipient.name as string).trim() },
    projectId: input.projectId.toLowerCase(),
    project: (input.project as string).trim(),
    actor: (input.actor as string).trim(),
  };
  if (input.type === 'MSG-QRY-03') {
    if (!count(input.queries) || typeof input.canRun !== 'boolean') return 'A colleague added to a Project is told how many queries it holds, and whether they may run them.';
    return { ...notice, queries: input.queries as number, canRun: input.canRun };
  }
  if (input.type === 'MSG-QRY-05') {
    if (!count(input.mine)) return 'A colleague whose Project was deleted is told how many of its queries they made.';
    if (input.reason !== undefined && !(typeof input.reason === 'string' && input.reason.length <= 500)) return 'Why it was deleted is a text of at most 500 characters.';
    const reason = typeof input.reason === 'string' ? input.reason.trim() : '';
    return { ...notice, mine: input.mine as number, ...(reason ? { reason } : {}) };
  }
  return notice;
}

/**
 * The routes of Messages (TR-CV-01): the Message Centre and its counts, the Messages on an object, one
 * conversation, writing, replying, reading, and the decision on a Request on a query. What a User may write,
 * and whether they reply to and close the Messages of others, follows their Permissions (DEC-PL-04). query
 * tells about its Lenses, sends the Request of Data Hub on a Lens that grew, and records the decision on a
 * Request on a Lens, with its Google ID token: the Lens itself changes in query.
 */
export async function messageRoutes(app: FastifyInstance, options: MessageRouteOptions): Promise<void> {
  const { collections, messages, lensCallers, keyCallers, viewer } = options;

  async function sightOf(request: FastifyRequest): Promise<Sight> {
    const who = viewer(request);
    return messages.sight(who, await collections.list(who));
  }

  /**
   * The sight of the User as they read their Messages: their Requests for a list that a Resource they see now answers
   * are closed first, so that Data Hub's reply is among them (DEC-ED-60, MSG-RES-13).
   */
  async function readingSightOf(request: FastifyRequest): Promise<Sight> {
    const sight = await sightOf(request);
    await messages.closeListed(sight);
    return sight;
  }

  /** The ID of an object as catalogue keeps it: a UUID in lower case, or the number of a Learning Card as it is. */
  const objectId = (kind: string, id: string): string | null => (kind === 'learningCard' ? (/^[0-9A-Za-z.]{2,12}$/.test(id) ? id : null) : UUID.test(id) ? id.toLowerCase() : null);

  /** Only query, with its Google ID token, calls the internal routes of Lenses. */
  async function onlyQuery(request: FastifyRequest, reply: FastifyReply) {
    const token = /^Bearer (\S+)$/.exec(request.headers.authorization ?? '')?.[1] ?? '';
    try {
      await lensCallers.verify(token);
    } catch (error) {
      request.log.warn({ err: error, url: request.url }, 'an internal call about Lenses was refused');
      return reply.code(401).send({ error: 'unauthorized', message: 'Only query tells about its Lenses.' });
    }
  }

  // The Message Centre (FR-CV-06): the conversations of a view, or of one mark of the User (FR-CV-19), filtered on kind,
  // kind of object and words.
  app.get<{ Querystring: { view?: string; mark?: string; kind?: string; on?: string; search?: string } }>('/messages', async (request, reply) => {
    const { view = 'forYou', mark, kind, on, search = '' } = request.query;
    if (!(VIEWS as readonly string[]).includes(view)) return reply.code(400).send({ error: 'invalid_request', message: `The view is one of ${VIEWS.join(', ')}.` });
    if (mark !== undefined && !isMark(mark)) return reply.code(400).send({ error: 'invalid_request', message: `The mark is one of ${MESSAGE_MARKS.join(', ')}.` });
    if (kind !== undefined && !(FILTER_KINDS as readonly string[]).includes(kind)) return reply.code(400).send({ error: 'invalid_request', message: `The kind is one of ${FILTER_KINDS.join(', ')}.` });
    if (on !== undefined && !(FILTER_ON as readonly string[]).includes(on)) return reply.code(400).send({ error: 'invalid_request', message: `The object is one of ${FILTER_ON.join(', ')}.` });
    if (search.length > 200) return reply.code(400).send({ error: 'invalid_request', message: 'A search has at most 200 characters.' });
    return messages.list(await readingSightOf(request), { view: view as View, mark, kind: kind as FilterKind | undefined, on: on as FilterOn | undefined, search: search.trim() || undefined });
  });

  // The number on Messages in the rail (FR-CV-06).
  app.get('/messages/unread', async (request) => ({ unread: await messages.unread(await readingSightOf(request)) }));

  /** The kinds of Message the User may write (`messages.write`, DEC-PL-04). */
  const writes = (who: Viewer, kind: string) => canWith(who.permissions, 'messages.write', 'kinds', kind);

  // The Messages on a Collection, a Resource, a Lens or a Learning Card, for its slide-in and its number (FR-CV-04, FR-CV-07),
  // with the kinds of Message the object takes that the User may write (DEC-PL-04).
  app.get<{ Params: { kind: string; id: string } }>('/messages/on/:kind/:id', async (request, reply) => {
    const { kind } = request.params;
    const id = objectId(kind, request.params.id);
    if (!(kind in WRITTEN_ON) || !id) return reply.code(404).send(NO_MESSAGE);
    const sight = await readingSightOf(request);
    if (!messages.sees(sight, kind as WrittenOn, id)) return reply.code(404).send({ error: 'not_found', message: 'No such object, or not one you see.' });
    const kinds = WRITTEN_ON[kind as WrittenOn].filter((written) => writes(sight.viewer, written));
    return { messages: await messages.on(kind as WrittenOn, id, sight), kinds };
  });

  // One conversation, opened in the Message Centre or in context (FR-CV-09).
  app.get<{ Params: { id: string } }>('/messages/:id', async (request, reply) => {
    const conversation = await messages.conversation(request.params.id, await sightOf(request));
    return conversation ? { message: conversation } : reply.code(404).send(NO_MESSAGE);
  });

  // A Question, Remark or Signal on an object the User sees; its Subject is that object (DEC-CV-01).
  app.post<{ Body: unknown }>('/messages', async (request, reply) => {
    const body = (request.body ?? {}) as Record<string, unknown>;
    const on = body.subjectKind as string;
    const id = typeof body.subjectId === 'string' ? objectId(on, body.subjectId) : null;
    if (!(on in WRITTEN_ON) || !id) {
      return reply.code(400).send({ error: 'invalid_request', message: 'A Message is on a Collection, a Resource or a Lens, named by its ID, or on a Learning Card, named by its number.' });
    }
    const kinds: readonly string[] = WRITTEN_ON[on as WrittenOn];
    if (!kinds.includes(body.kind as string)) return reply.code(400).send({ error: 'invalid_request', message: `A Message on a ${on} is a ${kinds.join(', a ')}.` });
    const text = parseText(body);
    if (text === null) return reply.code(400).send({ error: 'invalid_request', message: `A Message has 1 to ${TEXT} characters.` });
    if (!writes(viewer(request), body.kind as string)) {
      return reply.code(403).send(forbidden('messages.write', `You may not write a ${body.kind as string}.`));
    }
    const sight = await sightOf(request);
    const subject = { kind: on as WrittenOn, id };
    if (!messages.sees(sight, subject.kind, subject.id)) return reply.code(404).send({ error: 'not_found', message: 'No such object, or not one you see.' });
    return reply.code(201).send({ message: await messages.write(sight, subject, body.kind as WrittenKind, text) });
  });

  // A reply in a conversation of a Question, Remark or Signal (MSG-CNV-04): in their own always, in those of others with
  // `messages.reply` on its object (DEC-PL-04).
  app.post<{ Params: { id: string }; Body: unknown }>('/messages/:id/replies', async (request, reply) => {
    const text = parseText(request.body);
    if (text === null) return reply.code(400).send({ error: 'invalid_request', message: `A reply has 1 to ${TEXT} characters.` });
    const outcome = await messages.reply(request.params.id, await sightOf(request), text);
    if (outcome === 'not_found') return reply.code(404).send(NO_MESSAGE);
    if (outcome === 'no_replies') return reply.code(409).send({ error: 'no_replies', message: 'A Request is answered by its decision, and what Data Hub writes takes no reply.' });
    if (outcome === 'not_allowed') return reply.code(403).send(forbidden('messages.reply', 'You may not reply to the Messages of others on this object.'));
    return reply.code(201).send({ message: outcome });
  });

  // Closing an open Question or Signal, with an optional line why, and reopening it (FR-CV-16, MSG-CNV-07): their own
  // always, those of others with `messages.close` on its object (DEC-PL-04).
  const CLOSE_REFUSALS = {
    not_found: [404, NO_MESSAGE],
    not_closable: [409, { error: 'not_closable', message: 'Only a Question or a Signal is closed: a Remark asks nothing, and a Request ends with its decision.' }],
    not_allowed: [403, forbidden('messages.close', 'You may not close or reopen the Questions and Signals of others on this object.')],
    not_open: [409, { error: 'not_open', message: 'It is not open: answered or closed already.' }],
    not_closed: [409, { error: 'not_closed', message: 'It is not closed.' }],
  } as const;
  app.post<{ Params: { id: string }; Body: unknown }>('/messages/:id/close', async (request, reply) => {
    const raw = ((request.body ?? {}) as { text?: unknown }).text;
    if (raw !== undefined && raw !== null && typeof raw !== 'string') return reply.code(400).send({ error: 'invalid_request', message: 'Why it closes is text.' });
    const text = (raw ?? '').trim();
    if (text.length > TEXT) return reply.code(400).send({ error: 'invalid_request', message: `Why it closes has at most ${TEXT} characters.` });
    const outcome = await messages.close(request.params.id, await sightOf(request), text);
    if (typeof outcome === 'string') return reply.code(CLOSE_REFUSALS[outcome][0]).send(CLOSE_REFUSALS[outcome][1]);
    return { message: outcome };
  });
  app.post<{ Params: { id: string } }>('/messages/:id/reopen', async (request, reply) => {
    const outcome = await messages.reopen(request.params.id, await sightOf(request));
    if (typeof outcome === 'string') return reply.code(CLOSE_REFUSALS[outcome][0]).send(CLOSE_REFUSALS[outcome][1]);
    return { message: outcome };
  });

  // Deleting a Message for everyone (FR-CV-18): a first Message with its conversation, a reply alone; by its writer, the
  // Owner Unit of its object or the Data Team (DEC-CV-15, DEC-CV-16). What Data Hub wrote and a decided Request stay.
  app.delete<{ Params: { id: string } }>('/messages/:id', async (request, reply) => {
    const outcome = await messages.remove(request.params.id, await sightOf(request));
    if (outcome === 'not_found') return reply.code(404).send(NO_MESSAGE);
    if (outcome === 'stays') return reply.code(409).send({ error: 'stays', message: 'What Data Hub wrote, a closing, a decision and a decided Request stay.' });
    if (outcome === 'not_allowed') return reply.code(403).send({ error: 'forbidden', message: 'Only its writer, the Owner Unit of its object and the Data Team delete a Message.' });
    return outcome;
  });

  // A description from dbt reported as wrong (FR-CV-17, MSG-RES-10): a Request to the Data Team on the Resource, from
  // whoever may write Messages on it; while one waits on the same description, it is joined instead.
  const reports = (who: Viewer) => WRITTEN_ON.resource.some((kind) => writes(who, kind));
  app.post<{ Params: { id: string }; Body: unknown }>('/resources/:id/description-reports', async (request, reply) => {
    const id = objectId('resource', request.params.id);
    if (!id) return reply.code(404).send({ error: 'not_found', message: 'No such Resource, or not one you see.' });
    const body = (request.body ?? {}) as Record<string, unknown>;
    const field = body.field === undefined || body.field === null ? null : typeof body.field === 'string' && body.field.length > 0 && body.field.length <= 1024 ? body.field : undefined;
    if (field === undefined) return reply.code(400).send({ error: 'invalid_request', message: 'The field is the name of a field of the Resource, or null for the description of the table.' });
    const text = parseText(body);
    if (text === null) return reply.code(400).send({ error: 'invalid_request', message: `What is wrong has 1 to ${TEXT} characters.` });
    const should = typeof body.should === 'string' ? body.should.trim() : body.should === undefined || body.should === null ? '' : null;
    if (should === null || should.length > TEXT) return reply.code(400).send({ error: 'invalid_request', message: `What it should say is text of at most ${TEXT} characters.` });
    if (!reports(viewer(request))) return reply.code(403).send(forbidden('messages.write', 'You may not write Messages on a Resource.'));
    const outcome = await messages.report(await sightOf(request), id, { field, text, should });
    if (outcome.outcome === 'not_found') return reply.code(404).send({ error: 'not_found', message: 'No such Resource or field, or not one you see.' });
    if (outcome.outcome === 'no_description') return reply.code(409).send({ error: 'no_description', message: 'dbt has no description here to report.' });
    return reply.code(outcome.outcome === 'sent' ? 201 : 200).send({ outcome: outcome.outcome, message: outcome.conversation });
  });

  // A list of an Entity asked for on Relationships hold (DEC-ED-60, MSG-RES-12): a Request to the Data Team on the
  // Resource, the Owner told, from whoever may write Messages on it; while one is open for the same field's identity,
  // that one is given back.
  app.post<{ Params: { id: string }; Body: unknown }>('/resources/:id/list-requests', async (request, reply) => {
    const id = objectId('resource', request.params.id);
    if (!id) return reply.code(404).send({ error: 'not_found', message: 'No such Resource, or not one you see.' });
    const body = (request.body ?? {}) as Record<string, unknown>;
    const field = typeof body.field === 'string' && body.field.length > 0 && body.field.length <= 1024 ? body.field : null;
    if (!field) return reply.code(400).send({ error: 'invalid_request', message: 'The field is the name of a field of the Resource.' });
    const identity = typeof body.identity === 'string' && /^[A-Za-z][A-Za-z0-9_]{0,99}\.[A-Za-z][A-Za-z0-9_]{0,99}$/.test(body.identity) ? body.identity : null;
    if (!identity) return reply.code(400).send({ error: 'invalid_request', message: 'The identity is what the field is mapped to, as entity.identifier.' });
    const text = body.text === undefined || body.text === null || body.text === '' ? '' : parseText(body);
    if (text === null) return reply.code(400).send({ error: 'invalid_request', message: `The words of the Request have at most ${TEXT} characters.` });
    if (!reports(viewer(request))) return reply.code(403).send(forbidden('messages.write', 'You may not write Messages on a Resource.'));
    const outcome = await messages.askList(await sightOf(request), id, { field, identity, text });
    if (outcome.outcome === 'not_found') return reply.code(404).send({ error: 'not_found', message: 'No such Resource or field, or not one you see.' });
    if (outcome.outcome === 'not_mapped') return reply.code(409).send({ error: 'not_mapped', message: `${field} is not mapped to ${identity}.` });
    if (outcome.outcome === 'listed') return reply.code(409).send({ error: 'listed', message: `${outcome.list} lists it already, and you see it: run the EDA-Probe again.`, list: outcome.list });
    return reply.code(outcome.outcome === 'sent' ? 201 : 200).send({ outcome: outcome.outcome, message: outcome.conversation });
  });

  // "Join it" on a waiting Request about a description from dbt (FR-CV-17): its decision and its correction reach the
  // viewer too.
  app.post<{ Params: { id: string } }>('/messages/:id/join', async (request, reply) => {
    if (!reports(viewer(request))) return reply.code(403).send(forbidden('messages.write', 'You may not write Messages on a Resource.'));
    const outcome = await messages.join(request.params.id, await sightOf(request));
    if (outcome.outcome === 'not_found') return reply.code(404).send(NO_MESSAGE);
    if (outcome.outcome === 'not_a_report') return reply.code(409).send({ error: 'not_a_report', message: 'Only a Request about a description from dbt is joined.' });
    if (outcome.outcome === 'not_waiting') return reply.code(409).send({ error: 'not_waiting', message: 'This Request was decided already.' });
    if (outcome.outcome === 'no_description') return reply.code(409).send({ error: 'no_description', message: 'dbt has no description here to report.' });
    return { outcome: outcome.outcome, message: outcome.conversation };
  });

  // A mark of the User on a conversation they see, set or taken off: theirs alone, nobody is told (FR-CV-19, DEC-UX-365).
  for (const method of ['put', 'delete'] as const) {
    app[method]<{ Params: { id: string; mark: string } }>('/messages/:id/marks/:mark', async (request, reply) => {
      const { id, mark } = request.params;
      if (!isMark(mark)) return reply.code(404).send({ error: 'not_found', message: `No such mark: a mark is one of ${MESSAGE_MARKS.join(', ')}.` });
      const marks = await messages.mark(id, await sightOf(request), mark, method === 'put');
      return marks === 'not_found' ? reply.code(404).send(NO_MESSAGE) : { marks };
    });
  }

  // The User read a conversation: unread again once someone else moves it.
  app.post<{ Params: { id: string } }>('/messages/:id/read', async (request, reply) =>
    (await messages.read(request.params.id, await sightOf(request))) ? reply.code(204).send() : reply.code(404).send(NO_MESSAGE),
  );

  // Who has `requests.decide` decides on a Request to run a query above 1 GB (FR-CV-08, DEC-SR-36, FR-PL-15). A Request
  // on a Lens is decided on the Lens, in query, which publishes it (FR-LE-09).
  app.post<{ Params: { id: string }; Body: unknown }>('/messages/:id/decision', async (request, reply) => {
    const who = viewer(request);
    if (!may(who, 'requests.decide')) return reply.code(403).send(forbidden('requests.decide', 'You may not decide on a Request.'));
    const decision = parseDecision(request.body);
    if (typeof decision === 'string') return reply.code(400).send({ error: 'invalid_request', message: decision });
    const sight = await sightOf(request);
    const conversation = await messages.conversation(request.params.id, sight);
    if (!conversation) return reply.code(404).send(NO_MESSAGE);
    if (conversation.subject.kind === 'lens') return reply.code(409).send({ error: 'decided_on_the_lens', message: 'A Request on a Lens is decided on the Lens.' });
    return decided(reply, await messages.decide(conversation.id, decision.outcome, decision.text, { id: who.id, name: who.name }, sight));
  });

  function decided(reply: FastifyReply, outcome: Awaited<ReturnType<Messages['decide']>>) {
    switch (outcome.outcome) {
      case 'decided':
        return { message: outcome.conversation };
      case 'not_found':
        return reply.code(404).send(NO_MESSAGE);
      case 'not_a_request':
        return reply.code(409).send({ error: 'not_a_request', message: 'Only a Request takes a decision.' });
      case 'not_waiting':
        return reply.code(409).send({ error: 'not_waiting', message: 'This Request was decided already.' });
    }
  }

  // identity tells about the Excel key of a User (MSG-KEY-01, MSG-KEY-02); the Message is for that User alone.
  if (keyCallers) {
    /** Only identity, with its Google ID token for catalogue's address, tells about Excel keys and Users. */
    const onlyIdentity = (about: string) => async (request: FastifyRequest, reply: FastifyReply) => {
      const token = /^Bearer (\S+)$/.exec(request.headers.authorization ?? '')?.[1] ?? '';
      try {
        await keyCallers.verify(token);
      } catch (error) {
        request.log.warn({ err: error }, `a notice about ${about} was refused`);
        return reply.code(401).send({ error: 'unauthorized', message: `Only identity tells about ${about}.` });
      }
    };

    app.post<{ Body: unknown }>(
      '/internal/excel-keys/notices',
      { config: { public: true }, onRequest: onlyIdentity('Excel keys') },
      async (request, reply) => {
        const body = (request.body ?? {}) as Record<string, unknown>;
        const text = (value: unknown, max: number) => typeof value === 'string' && value.length > 0 && value.length <= max;
        const type = body.type;
        // Once a month, the keys of a User that end soon, in one Message (MSG-KEY-03, DEC-CH-07).
        if (type === 'MSG-KEY-03') {
          const keys = Array.isArray(body.keys) ? (body.keys as Record<string, unknown>[]) : [];
          const valid = keys.every((key) => key && text(key.name, 80) && (key.lens === null || text(key.lens, 200)) && typeof key.ends === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(key.ends));
          if (!text(body.userId, 200) || typeof body.userName !== 'string' || body.userName.length > 200 || keys.length < 1 || keys.length > 200 || !valid) {
            return reply.code(400).send({ error: 'invalid_request', message: 'A notice of keys that end names their User and lists each key: its workbook, its Lens or null, and its last day.' });
          }
          const made = await messages.keyNotice({
            type,
            userId: body.userId as string,
            userName: body.userName,
            keys: keys.map((key) => ({ name: key.name as string, lens: (key.lens as string | null) ?? null, ends: key.ends as string })),
          });
          return reply.code(201).send(made);
        }
        if ((type !== 'MSG-KEY-01' && type !== 'MSG-KEY-02') || typeof body.keyId !== 'string' || !UUID.test(body.keyId) || !text(body.userId, 200) || !text(body.name, 80)) {
          return reply.code(400).send({ error: 'invalid_request', message: 'A notice names its type, the key, its User and its name.' });
        }
        if (type === 'MSG-KEY-01' && !(typeof body.expires === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.expires))) {
          return reply.code(400).send({ error: 'invalid_request', message: 'A key that expires says on which day, as YYYY-MM-DD.' });
        }
        if (type === 'MSG-KEY-02' && !text(body.actor, 200)) {
          return reply.code(400).send({ error: 'invalid_request', message: 'A revoked key says who of the Data Team revoked it.' });
        }
        const made = await messages.keyNotice({
          type,
          keyId: body.keyId.toLowerCase(),
          userId: body.userId as string,
          name: body.name as string,
          ...(type === 'MSG-KEY-01' ? { expires: body.expires as string } : { actor: body.actor as string }),
        });
        return reply.code(201).send(made);
      },
    );

    // identity tells about a User (FR-PL-12, EC-PL-03, FR-PL-16): moved to another Permission group, or their group
    // deleted, a Message only they see (MSG-USR-01); given Admin back as no User of Admin could still sign in, a
    // Message for the Data Team (MSG-USR-02); or new, signed in for the first time, for the Data Team (MSG-USR-03).
    app.post<{ Body: unknown }>('/internal/users/notices', { config: { public: true }, onRequest: onlyIdentity('Users') }, async (request, reply) => {
      const notice = parseUserNotice(request.body);
      if (typeof notice === 'string') return reply.code(400).send({ error: 'invalid_request', message: notice });
      return reply.code(201).send(await messages.userNotice(notice));
    });
  }

  // query tells about a Project of Query (FR-SR-65, FR-SR-66): a colleague added to it, taken out of it, or losing it as
  // it was deleted, each a Message only they see (MSG-QRY-03 to MSG-QRY-05).
  app.post<{ Body: unknown }>('/internal/projects/notices', { config: { public: true }, onRequest: onlyQuery }, async (request, reply) => {
    const notice = parseProjectNotice(request.body);
    if (typeof notice === 'string') return reply.code(400).send({ error: 'invalid_request', message: notice });
    return reply.code(201).send({ message: await messages.projectNotice(notice) });
  });

  // query tells what it keeps about a Lens whenever it changes, and all of them once a day (DEC-PF-30).
  app.put<{ Params: { id: string }; Body: unknown }>('/internal/lenses/:id', { config: { public: true }, onRequest: onlyQuery }, async (request, reply) => {
    if (!UUID.test(request.params.id)) return reply.code(400).send({ error: 'invalid_request', message: 'A Lens is named by its ID.' });
    const facts = parseLensFacts(request.body);
    if (typeof facts === 'string') return reply.code(400).send({ error: 'invalid_request', message: facts });
    await messages.keepLens(request.params.id.toLowerCase(), facts);
    return reply.code(204).send();
  });

  // query deleted a Lens (FR-LE-18): who deleted it, why, and who ran it lately, to tell them (MSG-LEN-06).
  app.post<{ Params: { id: string }; Body: unknown }>('/internal/lenses/:id/deleted', { config: { public: true }, onRequest: onlyQuery }, async (request, reply) => {
    const input = (request.body ?? {}) as { name?: unknown; actor?: { id?: unknown; name?: unknown }; reason?: unknown; users?: unknown };
    const text = (value: unknown, max: number) => typeof value === 'string' && value.length > 0 && value.length <= max;
    if (!UUID.test(request.params.id) || !text(input.name, 200) || !text(input.actor?.id, 128) || !text(input.actor?.name, 200)) {
      return reply.code(400).send({ error: 'invalid_request', message: 'A deleted Lens by its ID, with its name and who deleted it, by ID and name.' });
    }
    if (typeof input.reason !== 'string' || input.reason.length > 500) return reply.code(400).send({ error: 'invalid_request', message: 'Why it was deleted is a text of at most 500 characters.' });
    if (!Array.isArray(input.users) || input.users.length > 5000 || !input.users.every((id) => text(id, 128) && !String(id).includes(','))) {
      return reply.code(400).send({ error: 'invalid_request', message: 'Who ran it lately are Users, by their IDs.' });
    }
    const told = await messages.lensDeleted(request.params.id.toLowerCase(), {
      name: input.name as string,
      actor: { id: input.actor?.id as string, name: input.actor?.name as string },
      reason: input.reason,
      users: [...new Set(input.users as string[])],
    });
    return reply.code(201).send({ message: told });
  });

  // The Request Data Hub sends when a Lens grew into very large and stopped (MSG-LEN-03, DEC-LE-11).
  app.post<{ Params: { id: string }; Body: unknown }>('/internal/lenses/:id/requests', { config: { public: true }, onRequest: onlyQuery }, async (request, reply) => {
    const input = (request.body ?? {}) as Record<string, unknown>;
    const size = (value: unknown) => typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
    if (!UUID.test(request.params.id) || !size(input.reads) || !size(input.threshold)) {
      return reply.code(400).send({ error: 'invalid_request', message: 'A Lens by its ID, with what one run reads and the threshold, in bytes.' });
    }
    if (input.partitions !== undefined && !(typeof input.partitions === 'number' && Number.isSafeInteger(input.partitions) && input.partitions >= 0)) {
      return reply.code(400).send({ error: 'invalid_request', message: 'The partitions one run reads are a count.' });
    }
    const sent = await messages.grew(request.params.id.toLowerCase(), {
      reads: input.reads as number,
      threshold: input.threshold as number,
      ...(input.partitions === undefined ? {} : { partitions: input.partitions as number }),
    });
    return reply.code(sent.sent ? 201 : 200).send({ request: { id: sent.id } });
  });

  // What Data Hub tells the author of a Lens that grew into large and keeps running (MSG-LEN-02, FR-LE-10).
  app.post<{ Params: { id: string }; Body: unknown }>('/internal/lenses/:id/growth', { config: { public: true }, onRequest: onlyQuery }, async (request, reply) => {
    const input = (request.body ?? {}) as Record<string, unknown>;
    const size = (value: unknown) => typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
    if (!UUID.test(request.params.id) || !size(input.reads) || !size(input.threshold)) {
      return reply.code(400).send({ error: 'invalid_request', message: 'A Lens by its ID, with what one run reads and the threshold, in bytes.' });
    }
    const told = await messages.grewLarge(request.params.id.toLowerCase(), { reads: input.reads as number, threshold: input.threshold as number });
    return reply.code(201).send({ message: told });
  });

  // What Data Hub tells when a query or a Lens became Broken (MSG-QRY-02, MSG-LEN-05, FR-SR-52): query finds it.
  app.post<{ Params: { kind: string; id: string }; Body: unknown }>('/internal/:kind/:id/broken', { config: { public: true }, onRequest: onlyQuery }, async (request, reply) => {
    const { kind, id } = request.params;
    const fields = parseBroken(request.body);
    if ((kind !== 'queries' && kind !== 'lenses') || !UUID.test(id) || typeof fields === 'string') {
      return reply.code(400).send({ error: 'invalid_request', message: typeof fields === 'string' ? fields : 'A query or a Lens, by its ID.' });
    }
    const input = (request.body ?? {}) as Record<string, unknown>;
    if (kind === 'queries' && (typeof input.name !== 'string' || !input.name || input.name.length > 200 || typeof input.ownerId !== 'string' || !input.ownerId || input.ownerId.length > 128)) {
      return reply.code(400).send({ error: 'invalid_request', message: 'A Broken query comes with its name and who made it.' });
    }
    const subject = kind === 'queries' ? { kind: 'query' as const, id: id.toLowerCase(), name: input.name as string, ownerId: input.ownerId as string } : { kind: 'lens' as const, id: id.toLowerCase() };
    return reply.code(201).send({ message: await messages.broken(subject, fields) });
  });

  // It works again: its Message says so, and is unread again for whom it is for (MSG-QRY-02, MSG-LEN-05).
  app.post<{ Params: { kind: string; id: string } }>('/internal/:kind/:id/works', { config: { public: true }, onRequest: onlyQuery }, async (request, reply) => {
    const { kind, id } = request.params;
    if ((kind !== 'queries' && kind !== 'lenses') || !UUID.test(id)) return reply.code(400).send({ error: 'invalid_request', message: 'A query or a Lens, by its ID.' });
    return { message: await messages.worksAgain({ kind: kind === 'queries' ? 'query' : 'lens', id: id.toLowerCase() }) };
  });

  // The decision on a Request on a Lens, recorded for query, which changes the Lens with it (FR-LE-09).
  app.post<{ Params: { id: string }; Body: unknown }>('/internal/messages/:id/decision', { config: { public: true }, onRequest: onlyQuery }, async (request, reply) => {
    const decision = parseDecision(request.body);
    if (typeof decision === 'string') return reply.code(400).send({ error: 'invalid_request', message: decision });
    const decider = (request.body as { decider?: { id?: unknown; name?: unknown } }).decider;
    if (typeof decider?.id !== 'string' || typeof decider.name !== 'string' || !decider.id || !decider.name) {
      return reply.code(400).send({ error: 'invalid_request', message: 'Name the member of the Data Team who decided, by ID and name.' });
    }
    return decided(reply, await messages.decide(request.params.id, decision.outcome, decision.text, { id: decider.id, name: decider.name }));
  });
}
