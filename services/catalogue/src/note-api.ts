import { PROBE_KEYS, type ProbeKey } from '@datahub/contracts/eda';
import {
  NOTE_ABOUT_MAX,
  NOTE_BODY_MAX,
  NOTE_SHOWS,
  NOTE_STEPS,
  NOTE_TYPES,
  type NoteFilter,
  type NoteFrom,
  type NoteOrigin,
  type NoteShow,
  type NoteStep,
  type NoteType,
  titleProblem,
} from '@datahub/contracts/notes';
import { parseStored } from '@datahub/contracts/row-filter';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { Collection, Viewer } from './collections.js';
import { markNote } from './hidden.js';
import type { HiddenView, NoteChange, NoteInput, NoteOutcome, Notes } from './notes.js';
import type { Resource } from './resources.js';
import { type Attribute, describes, type forbidden } from './viewer.js';

/** A Resource the User sees, with its Collection as they see it. */
interface Seen {
  resource: Resource;
  collection: Collection | undefined;
}

type Refusal = ReturnType<typeof forbidden>;

export interface NoteRouteOptions {
  notes: Notes;
  viewer: (request: FastifyRequest) => Viewer;
  /** The Resource, if the User sees it (FR-SR-31). */
  seenResource: (request: FastifyRequest, id: string) => Promise<Seen | undefined>;
  /** The Resource, if the User may change it as the refusal checks; else the answer is sent. */
  changeable: (request: FastifyRequest, reply: FastifyReply, refusal: (who: Viewer, ownerUnit: string) => Refusal | null) => Promise<(Seen & { collection: Collection }) | undefined>;
  /** The check that the User may describe an attribute of the Resource (DEC-PL-03). */
  describing: (attribute: Attribute) => (who: Viewer, ownerUnit: string) => Refusal | null;
  /** The Hidden Fields of the Resource, and whether the User sees them (EC-RC-03). */
  hidden: (request: FastifyRequest, found: Seen) => Promise<HiddenView>;
}

/** Who may write the Notes of a Resource: who may describe its attribute `gaps`, its Owner Unit and the Data Team (DEC-RC-41). */
const WRITES: Attribute = 'gaps';

const NAME = (value: unknown, max = 1024): value is string => typeof value === 'string' && value.length > 0 && value.length <= max;
const NO_NOTE = { error: 'not_found', message: 'No such Note.' };

/**
 * The routes of Notes (DEC-RC-37 to DEC-RC-45, TR-SR-46): whoever sees a Resource lists its Notes and opens one by its
 * Note Code; its Owner Unit and the Data Team, and Claude for them, write them (DEC-RC-41). Every write goes into the
 * Log of the Resource.
 */
export async function noteRoutes(app: FastifyInstance, options: NoteRouteOptions): Promise<void> {
  const { notes, viewer, seenResource, changeable, describing, hidden } = options;

  /** What writing a Note came to, as an answer. */
  function answer(reply: FastifyReply, outcome: NoteOutcome, created = false) {
    switch (outcome.outcome) {
      case 'done':
        return reply.code(created ? 201 : 200).send({ note: outcome.note });
      case 'not_found':
        return reply.code(404).send({ error: 'not_found', message: 'No such Note on this Resource.' });
      case 'invalid':
        return reply.code(400).send({ error: 'invalid_request', message: outcome.message });
      case 'removed':
        return reply.code(409).send({ error: 'removed', message: 'This Note was removed: it stays in the history as it was.' });
      case 'step':
        return reply.code(409).send({ error: 'step', message: outcome.message });
    }
  }

  // The Notes of a Resource that pass the filters of the Notes table, with how many of each kind (DEC-UX-423).
  app.get<{ Params: { id: string }; Querystring: Record<string, string | undefined> }>('/resources/:id/notes', async (request, reply) => {
    const filter = parseNoteFilter(request.query);
    if (typeof filter === 'string') {
      return reply.code(400).send({ error: 'invalid_request', message: filter });
    }
    const found = await seenResource(request, request.params.id);
    if (!found) {
      return reply.code(404).send({ error: 'not_found', message: 'No such Resource.' });
    }
    return notes.list(found.resource.id, filter, await hidden(request, found));
  });

  // A Note by its code, in any case and with any prefix, as it is now (DEC-RC-39), for whoever sees its Resource; with
  // the condition of a query of its rows, its history, and whether the User may write it.
  app.get<{ Params: { code: string } }>('/notes/:code', async (request, reply) => {
    const note = await notes.detail(request.params.code);
    const found = note ? await seenResource(request, note.resourceId) : undefined;
    if (!note || !found) {
      return reply.code(404).send(NO_NOTE);
    }
    // A Note that names a Hidden Field is not there for who does not see the field (EC-RC-03).
    const view = await hidden(request, found);
    const marked = markNote(note, view.fields);
    if (marked.hiddenField && !view.seesHidden) {
      return reply.code(404).send(NO_NOTE);
    }
    const ownerUnit = found.collection?.ownerUnit.id;
    return {
      note: marked,
      resource: { id: found.resource.id, displayName: found.resource.displayName },
      canWrite: ownerUnit !== undefined && describes(viewer(request), ownerUnit, WRITES),
    };
  });

  app.post<{ Params: { id: string }; Body: unknown }>('/resources/:id/notes', async (request, reply) => {
    const input = parseNote(request.body);
    if (typeof input === 'string') {
      return reply.code(400).send({ error: 'invalid_request', message: input });
    }
    const found = await changeable(request, reply, describing(WRITES));
    if (!found) {
      return reply;
    }
    return answer(reply, await notes.add(found.resource.id, input, viewer(request)), true);
  });

  // Its title, body and scope change; its type, and so its code, never (DEC-UX-423).
  app.patch<{ Params: { id: string; code: string }; Body: unknown }>('/resources/:id/notes/:code', async (request, reply) => {
    const change = parseNoteChange(request.body);
    if (typeof change === 'string') {
      return reply.code(400).send({ error: 'invalid_request', message: change });
    }
    const found = await changeable(request, reply, describing(WRITES));
    if (!found) {
      return reply;
    }
    return answer(reply, await notes.change(found.resource.id, request.params.code, change, viewer(request)));
  });

  // A step of its status: Mark fixed, Won't fix, Close it or Open again (DEC-RC-40).
  app.post<{ Params: { id: string; code: string }; Body: unknown }>('/resources/:id/notes/:code/status', async (request, reply) => {
    const step = (request.body as { step?: unknown } | null)?.step;
    if (typeof step !== 'string' || !(NOTE_STEPS as readonly string[]).includes(step)) {
      return reply.code(400).send({ error: 'invalid_request', message: `The step is one of ${NOTE_STEPS.join(', ')}.` });
    }
    const found = await changeable(request, reply, describing(WRITES));
    if (!found) {
      return reply;
    }
    return answer(reply, await notes.step(found.resource.id, request.params.code, step as NoteStep, viewer(request)));
  });

  // Removed, a Note stays in the history, its code taken for good (DEC-UX-423).
  app.delete<{ Params: { id: string; code: string } }>('/resources/:id/notes/:code', async (request, reply) => {
    const found = await changeable(request, reply, describing(WRITES));
    if (!found) {
      return reply;
    }
    return answer(reply, await notes.remove(found.resource.id, request.params.code, viewer(request)));
  });
}

/** Checks the filters of the Notes table, as a query string: words, kinds separated by commas, show, a field and from. */
export function parseNoteFilter(query: Record<string, string | undefined>): NoteFilter | string {
  const { q, types, show, field, from, ...rest } = query;
  const unknown = Object.keys(rest)[0];
  if (unknown !== undefined) return `The Notes are filtered on q, types, show, field and from, not on ${unknown}.`;
  const filter: NoteFilter = {};
  if (q !== undefined) {
    if (q.length > 200) return 'A search has at most 200 characters.';
    filter.q = q;
  }
  if (types !== undefined && types !== '') {
    const list = types.split(',');
    if (!list.every((type) => (NOTE_TYPES as readonly string[]).includes(type))) return `The types are some of ${NOTE_TYPES.join(', ')}, separated by commas.`;
    filter.types = list as NoteType[];
  }
  if (show !== undefined) {
    if (!(NOTE_SHOWS as readonly string[]).includes(show)) return `show is one of ${NOTE_SHOWS.join(', ')}.`;
    filter.show = show as NoteShow;
  }
  if (field !== undefined && field !== '') {
    if (!NAME(field)) return 'The field is the name of a field.';
    filter.field = field;
  }
  if (from !== undefined && from !== '') {
    const probe = from.startsWith('probe:') ? from.slice('probe:'.length) : null;
    if (!(['web', 'claude', 'eda'].includes(from) || (probe !== null && (PROBE_KEYS as readonly string[]).includes(probe)))) {
      return 'from is web, claude, eda, or probe: and an EDA-Probe.';
    }
    filter.from = from as NoteFrom;
  }
  return filter;
}

/** Checks where a Note came from: web or claude, or the EDA with its EDA-Probe, its field or null, and its run. */
function parseOrigin(value: unknown): NoteOrigin | string {
  if (value === undefined || value === 'web' || value === 'claude') return { kind: (value ?? 'web') as 'web' | 'claude' };
  const shape = 'origin is web, claude, or { kind: "eda", probe, field, run }: an EDA-Probe, a field or null for the table, and its run { id, at } or null.';
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return shape;
  const { kind, probe, field, run = null, ...rest } = value as Record<string, unknown>;
  if (kind === 'web' || kind === 'claude') return Object.keys(value).length === 1 ? { kind } : shape;
  if (kind !== 'eda' || Object.keys(rest).length > 0) return shape;
  if (typeof probe !== 'string' || !(PROBE_KEYS as readonly string[]).includes(probe) || !(field === null || NAME(field))) return shape;
  if (run !== null) {
    const { id, at, ...more } = (typeof run === 'object' && !Array.isArray(run) ? run : { more: true }) as Record<string, unknown>;
    if (Object.keys(more).length > 0 || !NAME(id, 100) || typeof at !== 'string' || Number.isNaN(Date.parse(at))) return shape;
    return { kind: 'eda', probe: probe as ProbeKey, field: field as string | null, run: { id, at: new Date(at).toISOString() } };
  }
  return { kind: 'eda', probe: probe as ProbeKey, field: field as string | null, run: null };
}

/** Checks the fields a Note is about: a list of names, each once, at most NOTE_ABOUT_MAX. */
function parseAbout(value: unknown): string[] | string {
  if (!Array.isArray(value) || value.length > NOTE_ABOUT_MAX || !value.every((name) => NAME(name))) {
    return `about is a list of at most ${NOTE_ABOUT_MAX} fields.`;
  }
  return value as string[];
}

/** Checks a body: Markdown of at most NOTE_BODY_MAX characters, trimmed; empty when left out. */
function parseBody(value: unknown): string | { problem: string } {
  if (typeof value !== 'string' || value.trim().length > NOTE_BODY_MAX) return { problem: `The body of a Note is Markdown of at most ${NOTE_BODY_MAX} characters.` };
  return value.trim();
}

/**
 * Checks a Note to add (DEC-RC-37, DEC-RC-41): its type, a title of one line, a body in Markdown that may be left out,
 * the conditions of the Row filter and the fields it is about, none of either for every row and the rows as a whole,
 * where it came from, the web app when left out, and the Signal it answers. Whether the fields are fields of the
 * Resource is checked with the Resource. Returns the problem as a sentence when there is one.
 */
export function parseNote(body: unknown): NoteInput | string {
  if (body === null || typeof body !== 'object' || Array.isArray(body)) return 'Send the Note as a JSON object.';
  const { type, title, body: text = '', conditions = [], about = [], origin, signal = null, ...rest } = body as Record<string, unknown>;
  const unknown = Object.keys(rest)[0];
  if (unknown !== undefined) return `A Note has no ${unknown}.`;
  if (typeof type !== 'string' || !(NOTE_TYPES as readonly string[]).includes(type)) return `The type of a Note is one of ${NOTE_TYPES.join(', ')}.`;
  if (typeof title !== 'string') return 'A Note has a title of one line.';
  const titled = titleProblem(title);
  if (titled) return titled;
  const written = parseBody(text);
  if (typeof written !== 'string') return written.problem;
  const kept = parseStored(conditions);
  if (typeof kept === 'string') return kept;
  const fields = parseAbout(about);
  if (typeof fields === 'string') return fields;
  const from = parseOrigin(origin);
  if (typeof from === 'string') return from;
  if (signal !== null && !NAME(signal, 100)) return 'signal is the Message ID of a Signal on the Resource, or null.';
  return { type: type as NoteType, title: title.trim(), body: written, conditions: kept, about: fields, origin: from, signal: signal as string | null };
}

/** Checks a change of a Note: its title, body, conditions or fields; its type and where it came from stay (DEC-UX-423). */
export function parseNoteChange(body: unknown): NoteChange | string {
  if (body === null || typeof body !== 'object' || Array.isArray(body)) return 'Send what changes as a JSON object.';
  const { title, body: text, conditions, about, ...rest } = body as Record<string, unknown>;
  const unknown = Object.keys(rest)[0];
  if (unknown === 'type') return 'A Note keeps the kind it was written with: close or remove it, and add a Note of the right kind.';
  if (unknown !== undefined) return unknown === 'origin' || unknown === 'signal' ? `The ${unknown} of a Note stays as it was written.` : `A Note has no ${unknown} to change.`;
  const change: NoteChange = {};
  if (title !== undefined) {
    if (typeof title !== 'string') return 'A Note has a title of one line.';
    const titled = titleProblem(title);
    if (titled) return titled;
    change.title = title.trim();
  }
  if (text !== undefined) {
    const written = parseBody(text);
    if (typeof written !== 'string') return written.problem;
    change.body = written;
  }
  if (conditions !== undefined) {
    const kept = parseStored(conditions);
    if (typeof kept === 'string') return kept;
    change.conditions = kept;
  }
  if (about !== undefined) {
    const fields = parseAbout(about);
    if (typeof fields === 'string') return fields;
    change.about = fields;
  }
  if (Object.keys(change).length === 0) return 'Send at least one thing to change.';
  return change;
}
