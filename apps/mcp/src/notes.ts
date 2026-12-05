import { PROBE_KEYS, PROBES } from '@datahub/contracts/eda';
import { NOTE_BODY_MAX, NOTE_SHOWS, NOTE_STEPS, NOTE_TITLE_MAX, NOTE_TYPES, type Note, type NoteStatus, type NoteStep, type NoteType, stepsOf } from '@datahub/contracts/notes';
import { type Condition, OPERATOR, OPERATORS } from '@datahub/contracts/row-filter';
import { z } from 'zod';
import { answer, attempt, refusal } from './answers.js';
import { type Context, READ, WRITE } from './context.js';
import { pages } from './datahub.js';

/**
 * Notes through the MCP (DEC-RC-41, FR-RC-47): what is known about specific rows or fields of a Resource, one at a time,
 * listed and read by whoever sees the Resource, and written by Claude for the Owner Unit and the Data Team, as Claude.
 * Every write is shown to the User first, and passes what was shown as before, so that a change by a colleague
 * meanwhile is not overwritten unseen (FR-CL-10).
 */

export const TYPE_NAMES: Readonly<Record<NoteType, string>> = { issue: 'Issue', gap: 'Gap', observation: 'Observation' };
export const STATUS_NAMES: Readonly<Record<NoteStatus, string>> = { open: 'open', fixed: 'fixed', wontfix: "won't fix", closed: 'closed' };
const STEP_NAMES: Readonly<Record<NoteStep, string>> = { fix: 'Mark fixed', wontFix: "Won't fix", close: 'Close it', reopen: 'Open again' };

/** A condition of the Row filter in words, as its chip writes it: `week_start between 2025-01-01 and 2025-01-31`. */
export function conditionText(condition: Condition): string {
  const { field, operator, values } = condition;
  if (operator === '') return field;
  const spec = OPERATOR[operator];
  const shown = values.map((value) => (typeof value === 'string' ? value : String(value)));
  if (spec.arity === 0) return `${field} ${spec.symbol}`;
  if (spec.arity === 2) return `${field} between ${shown[0] ?? ''} and ${shown[1] ?? ''}`;
  if (spec.arity === 'list') return `${field} ${spec.symbol} (${shown.join(', ')})`;
  return `${field} ${spec.symbol} ${shown[0] ?? ''}`;
}

/** Where a Note holds, in words: the fields it is about, and the rows its conditions pick; '' on every row and field. */
export function scopeText(note: Pick<Note, 'about' | 'conditions'>): string {
  const parts = [
    note.about.length > 0 ? `about ${note.about.join(', ')}` : '',
    note.conditions.length > 0 ? `on the rows where ${note.conditions.map(conditionText).join(' and ')}` : '',
  ].filter(Boolean);
  return parts.join('; ');
}

/** Where a Note came from, in words: the EDA with its EDA-Probe and field, the web app or Claude (DEC-RC-37). */
export function originText(origin: Note['origin']): string {
  if (origin.kind === 'web') return 'written in Data Hub';
  if (origin.kind === 'claude') return 'written through Claude';
  return `from the EDA: ${PROBES[origin.probe]?.name ?? origin.probe}${origin.field ? ` · ${origin.field}` : ''}`;
}

/** How a Note was removed, in words: by a person, or by Data Hub as fields of its conditions left the Resource (DEC-UX-425). */
export function removedText(removed: NonNullable<Note['removed']>): string {
  return removed.goneFields && removed.goneFields.length > 0 ? `removed by Data Hub, as ${removed.goneFields.join(', ')} left the Resource` : 'removed';
}

/**
 * A Note in one line, as Claude reads it in a list and in the Summary: its code, its type and status, its title, where
 * it holds and where it came from: `ISS-12 · Issue, open: Two rows for one week (about lead_source; from the EDA: …)`.
 */
export function noteLine(note: Pick<Note, 'code' | 'type' | 'status' | 'title' | 'about' | 'conditions' | 'origin' | 'removed'>): string {
  const status = note.removed ? removedText(note.removed) : note.status ? STATUS_NAMES[note.status] : '';
  const where = [scopeText(note), note.origin.kind === 'eda' ? originText(note.origin) : ''].filter(Boolean).join('; ');
  return `${note.code} · ${TYPE_NAMES[note.type]}${status ? `, ${status}` : ''}: ${note.title}${where ? ` (${where})` : ''}`;
}

/** A Note as a list gives it to Claude: what it is, without its body and who changed it last. */
function shortOf(note: Note) {
  return {
    code: note.code,
    type: note.type,
    status: note.status,
    title: note.title,
    line: noteLine(note),
    about: note.about,
    conditions: note.conditions,
    origin: note.origin,
    inForce: note.inForce,
    ...(note.removed ? { removed: note.removed } : {}),
    hasBody: note.body !== '',
  };
}

const value = z.union([z.string(), z.number(), z.boolean()]);
const conditions = z
  .array(z.object({ field: z.string().min(1), operator: z.enum(OPERATORS), values: z.array(value).max(100) }))
  .max(20)
  .describe(
    `The rows it holds on, as conditions joined by and, none for every row: each a field of the Resource, an operator its data type allows (${OPERATORS.map((operator) => `${operator} ${OPERATOR[operator].symbol}`).join(', ')}), and its values: one, two for between, a list for in and notIn, none for isNull and notNull. A day as YYYY-MM-DD, a moment as YYYY-MM-DDTHH:MM in Brussels time, a number as a number, yes/no as true or false.`,
  );
const about = z.array(z.string().min(1)).max(50).describe('The fields it is about, each once; none when it is about its rows as a whole.');
const code = z.string().min(1).describe('The Note Code, such as GAP-142, from list_notes or get_note; upper or lower case.');

/** What a Note shows the User before a change, the same that is compared with what Data Hub keeps now. */
const shown = (note: Pick<Note, 'title' | 'body' | 'conditions' | 'about'>) => JSON.stringify({ title: note.title, body: note.body, conditions: note.conditions, about: note.about });

interface Detail extends Note {
  query: { sql: string; parameters: unknown[]; left: Condition[] };
  history: { logId: string; text?: string; at: string }[];
}

export function noteTools(context: Context): void {
  const { server, hub, permits } = context;
  const enc = encodeURIComponent;
  const notesPage = (resourceId: string) => hub.page(pages.resource(resourceId, 'gaps'));
  const read = (which: string) => hub.get<{ note: Detail; resource: { id: string; displayName: string }; canWrite: boolean }>('catalogue', `/notes/${enc(which)}`);

  server.registerTool(
    'list_notes',
    {
      title: 'The Notes of a Resource',
      description:
        'The Notes of a Resource the User sees, one line each, with how many there are of each type: what is known about specific rows or fields of its data. An Issue says the data is wrong and needs fixing, a Gap that data is missing or incomplete, an Observation how the data is. By default the Notes in force: every Observation, every open Gap, every Issue open or won\'t fix. Narrow it with words, types, a field, or where they came from; show history for those fixed, closed or removed. Read a Note in full with get_note.',
      inputSchema: {
        id: z.string().min(1).describe('The ID of the Resource, from list_resources or search.'),
        q: z.string().max(200).optional().describe('Words or a Note Code to find in its code, title or body.'),
        types: z.array(z.enum(NOTE_TYPES)).optional().describe('Only these types; every type when left out.'),
        show: z.enum(NOTE_SHOWS).optional().describe('inForce (the default), history, or all.'),
        field: z.string().optional().describe('Only the Notes on this field: about it, or a condition names it.'),
        from: z
          .union([z.enum(['eda', 'web', 'claude']), z.enum(PROBE_KEYS.map((key) => `probe:${key}`) as [string, ...string[]])])
          .optional()
          .describe('Only those from the EDA, one EDA-Probe of it (probe:<key>), the web app, or Claude.'),
      },
      annotations: READ,
    },
    ({ id: resourceId, q, types, show, field, from }) =>
      attempt(async () => {
        const query = new URLSearchParams();
        if (q) query.set('q', q);
        if (types && types.length > 0) query.set('types', types.join(','));
        if (show) query.set('show', show);
        if (field) query.set('field', field);
        if (from) query.set('from', from);
        const listed = await hub.get<{ notes: Note[]; counts: Record<NoteType, number> }>('catalogue', `/resources/${enc(resourceId)}/notes${query.toString() ? `?${query.toString()}` : ''}`);
        return answer({ notes: listed.notes.map(shortOf), counts: listed.counts, page: notesPage(resourceId) }, listed.notes.length === 0 ? 'No Note passes these filters.' : undefined);
      }),
  );

  server.registerTool(
    'get_note',
    {
      title: 'Read a Note',
      description:
        'One Note by its Note Code, for whoever sees its Resource: its type and status, its title and body in Markdown, where it holds, where it came from, who wrote and changed it, the condition of a query on the rows it holds on, and its history. Says whether the User may write it, and which status steps it can take.',
      inputSchema: { code },
      annotations: READ,
    },
    ({ code: which }) =>
      attempt(async () => {
        const { note, resource, canWrite } = await read(which);
        const says = [
          note.query.left.length > 0 ? `Some of its conditions name a field that is no longer of the Resource; the query leaves them out: ${note.query.left.map(conditionText).join(', ')}.` : '',
          // Removed by Data Hub (DEC-UX-425): never opened again, so a Note that still holds is written anew.
          note.removed?.goneFields?.length ? `Data Hub removed it, as ${note.removed.goneFields.join(', ')} left the Resource; it is never opened again, so a Note that still holds is added anew.` : '',
        ].filter(Boolean);
        return answer(
          { note: { ...note, line: noteLine(note), steps: stepsOf(note) }, resource, canWrite: canWrite && permits.notes, page: notesPage(resource.id) },
          says.length > 0 ? says.join(' ') : undefined,
        );
      }),
  );

  // Written for the Owner Unit and the Data Team (DEC-RC-41), as the attribute gaps of resources.describe lets Claude.
  if (!permits.notes) return;

  const TYPES =
    'An Issue says the data is wrong and needs fixing; a Gap that data is missing or holds only in part, and would be there if the data were repaired; an Observation how the data is, true even when every row is right. How the data is misread in general is a pitfall of the Resource Card, written with update_resource_card.';
  const title = z.string().min(1).max(NOTE_TITLE_MAX).describe('One line: what it is, in English.');
  const body = z.string().max(NOTE_BODY_MAX).describe('What more there is to say, in Markdown and in English: why, since when, what to do instead. May be left out.');

  server.registerTool(
    'add_note',
    {
      title: 'Add a Note',
      description: `Adds one Note to a Resource the User may describe, written by Claude, in English whatever language the User speaks (FR-CL-43). ${TYPES} Its type stays as it is written. Scope it to the rows and fields it holds on, from what you found in the data. One Note per call. Show the User its type, title, body and scope first, and call this only once they agree.`,
      inputSchema: {
        id: z.string().min(1).describe('The ID of the Resource, from list_resources or search.'),
        type: z.enum(NOTE_TYPES).describe('issue, gap or observation.'),
        title,
        body: body.optional(),
        conditions: conditions.optional(),
        about: about.optional(),
        signal: z.string().min(1).optional().describe('The Message ID of a Signal on the Resource it answers, from get_messages; it is linked to the Note.'),
      },
      annotations: WRITE,
    },
    ({ id: resourceId, type, title: written, body: text, conditions: where, about: fields, signal }) =>
      attempt(async () => {
        const { note } = await hub.send<{ note: Note }>('catalogue', 'POST', `/resources/${enc(resourceId)}/notes`, {
          type,
          title: written,
          body: text ?? '',
          conditions: where ?? [],
          about: fields ?? [],
          origin: 'claude',
          ...(signal ? { signal } : {}),
        });
        return answer({ added: { ...shortOf(note), body: note.body }, page: notesPage(resourceId) }, `Added as ${note.code}, with your name, written through Claude.`);
      }),
  );

  server.registerTool(
    'change_note',
    {
      title: 'Change a Note',
      description:
        'Changes the title, body, conditions or fields of one Note of a Resource the User may describe, by its Note Code, in English (FR-CL-43). Its type, where it came from and who wrote it stay: a Note of the wrong type is closed or removed, and one of the right type added. Leave out what stays. Read it with get_note first, show the User the change, and call this only once they agree. Pass in before the Note as you showed it.',
      inputSchema: {
        code,
        title: title.optional(),
        body: body.optional(),
        conditions: conditions.optional(),
        about: about.optional(),
        before: z
          .object({ title: z.string(), body: z.string(), conditions: z.array(z.unknown()), about: z.array(z.string()) })
          .describe('The title, body, conditions and fields of the Note as you showed them to the User, before the change.'),
      },
      annotations: WRITE,
    },
    ({ code: which, before, ...changes }) =>
      attempt(async () => {
        const given = Object.fromEntries(Object.entries(changes).filter(([, change]) => change !== undefined));
        if (Object.keys(given).length === 0) return refusal('Name at least one thing to change: its title, body, conditions or fields.');
        const { note } = await read(which);
        if (note.removed) return refusal(`${note.code} was removed: it stays in the history as it was, and changes no more.`);
        if (shown(note) !== shown(before as Pick<Note, 'title' | 'body' | 'conditions' | 'about'>)) {
          return refusal(`Changed since you showed it, by someone else: it is now ${shown(note)}. Show the User the Note as it is, and ask again before you write.`);
        }
        const changed = await hub.send<{ note: Note }>('catalogue', 'PATCH', `/resources/${enc(note.resourceId)}/notes/${enc(note.code)}`, given);
        return answer({ changed: { ...shortOf(changed.note), body: changed.note.body }, page: notesPage(note.resourceId) }, 'Changed; its type, where it came from and who wrote it stay.');
      }),
  );

  server.registerTool(
    'set_note_status',
    {
      title: 'Change the status of a Note',
      description: `Takes one step of the status of a Note of a Resource the User may describe, by its Note Code: ${NOTE_STEPS.map((step) => `${step} (${STEP_NAMES[step]})`).join(', ')}. An open Issue is marked fixed or won't fix; an open Gap is closed, such as once the data was filled in again; a fixed, won't fix or closed one is opened again; an Observation has no status. A fixed Issue and a closed Gap stay in the history. Ask the User first, and pass in before the status you showed.`,
      inputSchema: {
        code,
        step: z.enum(NOTE_STEPS),
        before: z.enum(['open', 'fixed', 'wontfix', 'closed']).describe('Its status as you showed it to the User.'),
      },
      annotations: WRITE,
    },
    ({ code: which, step, before }) =>
      attempt(async () => {
        const { note } = await read(which);
        if (note.status !== before) {
          return refusal(`Changed since you showed it, by someone else: ${note.code} is now ${note.removed ? 'removed' : note.status ? STATUS_NAMES[note.status] : 'without a status'}. Show the User the Note as it is, and ask again.`);
        }
        const changed = await hub.send<{ note: Note }>('catalogue', 'POST', `/resources/${enc(note.resourceId)}/notes/${enc(note.code)}/status`, { step });
        return answer({ changed: shortOf(changed.note), page: notesPage(note.resourceId) }, `${changed.note.code} is ${changed.note.status ? STATUS_NAMES[changed.note.status] : 'without a status'} now.`);
      }),
  );

  server.registerTool(
    'remove_note',
    {
      title: 'Remove a Note',
      description:
        "Removes one Note of a Resource the User may describe, by its Note Code: written by mistake, or no longer worth keeping. It stays in the history, and its code is never given again. A Note that no longer holds is rather marked fixed or closed with set_note_status. Ask the User first, and pass in before its title as you showed it.",
      inputSchema: { code, before: z.string().describe('The title of the Note as you showed it to the User.') },
      annotations: WRITE,
    },
    ({ code: which, before }) =>
      attempt(async () => {
        const { note } = await read(which);
        if (note.removed) return refusal(`${note.code} was removed already.`);
        if (note.title !== before) return refusal(`Changed since you showed it, by someone else: its title is now ${JSON.stringify(note.title)}. Show the User the Note as it is, and ask again.`);
        await hub.send('catalogue', 'DELETE', `/resources/${enc(note.resourceId)}/notes/${enc(note.code)}`);
        return answer({ removed: note.code, page: notesPage(note.resourceId) }, `Removed; ${note.code} stays in the history.`);
      }),
  );
}
