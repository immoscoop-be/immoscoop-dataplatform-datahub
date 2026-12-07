import type { LogEntry } from './resources.js';
import {
  firstStatus,
  isInForce,
  type Note,
  noteCode,
  type NoteFilter,
  type NoteOrigin,
  noteQuery,
  type NoteStep,
  type NoteType,
  filterNotes,
  parseNoteCode,
  scopeProblem,
  STEP_TO,
  stepsOf,
  titleProblem,
} from '@datahub/contracts/notes';
import { type Condition, type FilterField, type QueryParameter, stored } from '@datahub/contracts/row-filter';
import { type Kysely, type Selectable, sql, type Transaction } from 'kysely';
import type { Viewer } from './collections.js';
import type { CatalogueDatabase } from './database.js';
import { markNote } from './hidden.js';
import { logText, type ResourceLogId } from './log.js';

/** A Note to write (DEC-RC-37, DEC-RC-41): its type, title, body, scope, where it came from, and the Signal it answers. */
export interface NoteInput {
  type: NoteType;
  title: string;
  body: string;
  conditions: Condition[];
  about: string[];
  origin: NoteOrigin;
  /** The Message ID of a Signal on the same Resource that it is linked to, such as the one it was made from. */
  signal: string | null;
}

/** What changes of a Note: its title, body and scope; its type never (DEC-UX-423). What is left out stays. */
export interface NoteChange {
  title?: string;
  body?: string;
  conditions?: Condition[];
  about?: string[];
}

/** A Note with what its page shows (DEC-UX-423): the condition of a query of its rows, and its history in the Log. */
export interface NoteDetail extends Note {
  /** The condition of a query of the rows it holds on, every value a parameter; what is not complete is left out, in `left`. */
  query: { sql: string; parameters: QueryParameter[]; left: Condition[] };
  /** Its Log Entries, the newest first. */
  history: LogEntry[];
}

/** What writing a Note came to: the Note, or why not. */
export type NoteOutcome =
  | { outcome: 'done'; note: Note }
  | { outcome: 'not_found' }
  | { outcome: 'invalid'; message: string }
  /** It was removed: it stays as it was (DEC-UX-423). */
  | { outcome: 'removed' }
  /** The step is not one its status takes now (DEC-RC-40). */
  | { outcome: 'step'; message: string };

/**
 * The Hidden Fields of a Resource as a User reads its Notes (EC-RC-03): the Owner Unit and the Data Team see a Note that
 * names one marked `hiddenField`; every other User does not see it, nor counts it.
 */
export interface HiddenView {
  fields: ReadonlySet<string>;
  seesHidden: boolean;
}

export interface Notes {
  /** The Notes of a Resource that pass the filters, in the order of the Notes table, and how many of each kind (DEC-UX-423). */
  list(resourceId: string, filter: NoteFilter, hidden?: HiddenView): Promise<{ notes: Note[]; counts: Record<NoteType, number> }>;
  /** The Notes of a Resource in force (DEC-RC-40), in the order of the Notes table, for its Resource Card. */
  inForce(resourceId: string): Promise<Note[]>;
  /** How many Notes a Resource has, those removed left out: what the Owner Journey counts (DEC-MR-16). */
  count(resourceId: string): Promise<number>;
  /** A Note by its code, in any case and with any prefix, as it is now (DEC-RC-39); undefined when there is none. */
  get(code: string): Promise<Note | undefined>;
  /** A Note by its code with the condition of a query of its rows and its history. */
  detail(code: string): Promise<NoteDetail | undefined>;
  /** Adds a Note, open or without a status as its type starts (DEC-UX-423), with `NTE-001` in the Log. */
  add(resourceId: string, input: NoteInput, viewer: Viewer): Promise<NoteOutcome>;
  /** Changes its title, body or scope, with `NTE-002` in the Log; one sent as it is changes nothing. */
  change(resourceId: string, code: string, change: NoteChange, viewer: Viewer): Promise<NoteOutcome>;
  /** Takes a step of its status (DEC-RC-40, DEC-UX-423): Mark fixed, Won't fix, Close it or Open again. */
  step(resourceId: string, code: string, step: NoteStep, viewer: Viewer): Promise<NoteOutcome>;
  /** Removes a Note: kept in the history, its code taken for good (DEC-UX-423), with `NTE-007` in the Log. */
  remove(resourceId: string, code: string, viewer: Viewer): Promise<NoteOutcome>;
}

type Database = Kysely<CatalogueDatabase> | Transaction<CatalogueDatabase>;
type Row = Selectable<CatalogueDatabase['notes']>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The Log ID of each step of the status. */
const STEP_LOG: Readonly<Record<NoteStep, ResourceLogId>> = { fix: 'NTE-003', wontFix: 'NTE-004', close: 'NTE-005', reopen: 'NTE-006' };

/** A Note as catalogue gives it, from its row. */
export function noteOf(row: Row): Note {
  const origin: NoteOrigin =
    row.origin === 'eda'
      ? {
          kind: 'eda',
          probe: row.edaProbe as NonNullable<Row['edaProbe']>,
          field: row.edaField,
          run: row.edaRunId !== null && row.edaRunAt !== null ? { id: row.edaRunId, at: row.edaRunAt.toISOString() } : null,
        }
      : { kind: row.origin };
  const removed = row.removedAt
    ? { by: row.removedByName ?? '', at: row.removedAt.toISOString(), ...(row.goneFields && row.goneFields.length > 0 ? { goneFields: row.goneFields } : {}) }
    : null;
  const note = {
    code: noteCode(row.type, Number(row.number)),
    number: Number(row.number),
    resourceId: row.resourceId,
    type: row.type,
    status: row.status,
    title: row.title,
    body: row.body,
    conditions: row.conditions,
    about: row.about,
    origin,
    signal: row.signalId,
    addedBy: row.addedByName,
    addedAt: row.addedAt?.toISOString() ?? null,
    changedBy: row.changedByName,
    changedAt: row.changedAt?.toISOString() ?? null,
    removed,
  };
  return { ...note, inForce: isInForce(note) };
}

/** The fields of a Resource as the Row filter reads them: a field without a type yet can take no condition. */
async function fieldsOf(from: Database, resourceId: string): Promise<FilterField[]> {
  const rows = await from.selectFrom('resourceFields').select(['name', 'dataType']).where('resourceId', '=', resourceId).orderBy('position').orderBy('name').execute();
  return rows.map((row) => ({ name: row.name, type: row.dataType ?? '' }));
}

/** The number of a code; null for a text that is no code. */
const numberOf = (code: string): string | null => {
  const parsed = parseNoteCode(code);
  return parsed ? String(parsed.number) : null;
};

/** Data Hub as the remover of a Note, by the fixed ID and the name it is kept with (DEC-UX-425). */
const DATA_HUB = { id: 'datahub', name: 'Data Hub' } as const;

/** A Note Data Hub removed, and the fields of its conditions that had left its Resource (DEC-UX-425). */
export interface GoneNote {
  code: string;
  title: string;
  fields: string[];
}

/** The fields the conditions of a Note name that have left its Resource, as `gone` tells, each once in their order. */
export function goneFieldsOf(conditions: readonly Condition[], gone: (field: string) => boolean): string[] {
  return [...new Set(conditions.map((condition) => condition.field).filter(gone))];
}

/**
 * Removes every Note in force of a Resource whose conditions name a field that `gone` tells has left it (DEC-UX-425,
 * FR-RC-54), within the transaction of the sync that reads its fields. It is removed as a person removes one, kept in
 * the history and its code taken for good, but by Data Hub, with the fields that left, and `NTE-009` in the Log. A field
 * a Note is only about stays as it is, and so does a Note no longer in force. Gives the Notes it removed, by number.
 */
export async function removeOnGoneFields(trx: Database, resourceId: string, gone: (field: string) => boolean): Promise<GoneNote[]> {
  const rows = await trx
    .selectFrom('notes')
    .selectAll()
    .where('resourceId', '=', resourceId)
    .where('removedAt', 'is', null)
    .where(sql<boolean>`jsonb_array_length(conditions) > 0`)
    .orderBy('number')
    .forUpdate()
    .execute();
  const removed: GoneNote[] = [];
  for (const row of rows) {
    const note = noteOf(row);
    const fields = note.inForce ? goneFieldsOf(note.conditions, gone) : [];
    if (fields.length === 0) continue;
    // Removing is no change of what it says: who changed it last stays, as when a person removes it.
    await trx.updateTable('notes').set({ removedBy: DATA_HUB.id, removedByName: DATA_HUB.name, removedAt: new Date(), goneFields: fields }).where('number', '=', row.number).execute();
    await trx.insertInto('resourceLog').values({ resourceId, logId: 'NTE-009', params: { code: note.code, fields: fields.join(', '), title: note.title }, actorId: null }).execute();
    removed.push({ code: note.code, title: note.title, fields });
  }
  return removed;
}

/** Notes in Postgres (TR-SR-46). Who may do what is decided by the routes (DEC-RC-41). */
export function createNotes(db: Kysely<CatalogueDatabase>): Notes {
  async function write(trx: Database, resourceId: string, logId: ResourceLogId, params: Record<string, string>, actorId: string) {
    await trx.insertInto('resourceLog').values({ resourceId, logId, params, actorId }).execute();
  }

  async function all(resourceId: string): Promise<Note[]> {
    if (!UUID.test(resourceId)) return [];
    const rows = await db.selectFrom('notes').selectAll().where('resourceId', '=', resourceId).execute();
    return rows.map(noteOf);
  }

  async function byCode(from: Database, code: string, lock = false): Promise<Row | undefined> {
    const number = numberOf(code);
    if (number === null) return undefined;
    const query = from.selectFrom('notes').selectAll().where('number', '=', number);
    return lock ? query.forUpdate().executeTakeFirst() : query.executeTakeFirst();
  }

  /** Checks the Signal a Note is linked to: a Signal on the same Resource that opens a conversation. */
  async function signalProblem(from: Database, resourceId: string, signal: string): Promise<string | null> {
    const found = UUID.test(signal)
      ? await from
          .selectFrom('messages')
          .select('id')
          .where('id', '=', signal)
          .where('type', '=', 'MSG-CNV-03')
          .where('subjectKind', '=', 'resource')
          .where('subjectId', '=', resourceId)
          .where('parentId', 'is', null)
          .executeTakeFirst()
      : undefined;
    return found ? null : 'The Signal of a Note is a Signal on the same Resource.';
  }

  /**
   * A change of a Note that is not removed, within one transaction: its row locked, or why not; the change is written
   * with who changed it and when, and its Log Entry.
   */
  async function changing(
    resourceId: string,
    code: string,
    viewer: Viewer,
    change: (row: Row, trx: Transaction<CatalogueDatabase>) => Promise<{ set: Partial<Record<string, unknown>>; logId: ResourceLogId } | NoteOutcome | null>,
  ): Promise<NoteOutcome> {
    if (!UUID.test(resourceId)) return { outcome: 'not_found' };
    return db.transaction().execute(async (trx): Promise<NoteOutcome> => {
      const row = await byCode(trx, code, true);
      if (!row || row.resourceId !== resourceId) return { outcome: 'not_found' };
      if (row.removedAt) return { outcome: 'removed' };
      const what = await change(row, trx);
      if (what === null) return { outcome: 'done', note: noteOf(row) };
      if ('outcome' in what) return what;
      const changed = await trx
        .updateTable('notes')
        // Removing is no change of what it says: who changed it last stays.
        .set({ ...what.set, ...(what.logId === 'NTE-007' ? {} : { changedBy: viewer.id, changedByName: viewer.name, changedAt: new Date() }) })
        .where('number', '=', row.number)
        .returningAll()
        .executeTakeFirstOrThrow();
      const note = noteOf(changed);
      await write(trx, resourceId, what.logId, { code: note.code, actor: viewer.name, title: note.title }, viewer.id);
      return { outcome: 'done', note };
    });
  }

  return {
    async list(resourceId, filter, hidden) {
      const notes = await all(resourceId);
      if (!hidden || hidden.fields.size === 0) return filterNotes(notes, filter);
      const marked = notes.map((note) => markNote(note, hidden.fields));
      return filterNotes(hidden.seesHidden ? marked : marked.filter((note) => !note.hiddenField), filter);
    },

    async inForce(resourceId) {
      return filterNotes(await all(resourceId), { show: 'inForce' }).notes;
    },

    async count(resourceId) {
      if (!UUID.test(resourceId)) return 0;
      const { count } = await db
        .selectFrom('notes')
        .select((eb) => eb.fn.countAll<string>().as('count'))
        .where('resourceId', '=', resourceId)
        .where('removedAt', 'is', null)
        .executeTakeFirstOrThrow();
      return Number(count);
    },

    async get(code) {
      const row = await byCode(db, code);
      return row ? noteOf(row) : undefined;
    },

    async detail(code) {
      const row = await byCode(db, code);
      if (!row) return undefined;
      const note = noteOf(row);
      const query = noteQuery(note.conditions, await fieldsOf(db, note.resourceId));
      const entries = await db
        .selectFrom('resourceLog')
        .select(['logId', 'params', 'at'])
        .where('resourceId', '=', note.resourceId)
        .where('logId', 'like', 'NTE-%')
        .where(sql<boolean>`params ->> 'code' = ${note.code}`)
        .orderBy('id', 'desc')
        .execute();
      return {
        ...note,
        query: { sql: query.sql, parameters: query.parameters, left: query.left },
        history: entries.map((entry) => ({ logId: entry.logId, text: logText(entry.logId, entry.params), params: entry.params, at: entry.at })),
      };
    },

    async add(resourceId, input, viewer) {
      if (!UUID.test(resourceId)) return { outcome: 'not_found' };
      const titled = titleProblem(input.title);
      if (titled) return { outcome: 'invalid', message: titled };
      return db.transaction().execute(async (trx): Promise<NoteOutcome> => {
        const resource = await trx.selectFrom('resources').select('id').where('id', '=', resourceId).executeTakeFirst();
        if (!resource) return { outcome: 'not_found' };
        const fields = await fieldsOf(trx, resourceId);
        const conditions = stored(input.conditions);
        const problem =
          scopeProblem(conditions, input.about, fields) ??
          (input.origin.kind === 'eda' && input.origin.field !== null && !fields.some((field) => field.name === (input.origin as { field: string }).field)
            ? `${input.origin.field} is no field of this Resource.`
            : null) ??
          (input.signal ? await signalProblem(trx, resourceId, input.signal) : null);
        if (problem) return { outcome: 'invalid', message: problem };
        const origin = input.origin;
        const added = await trx
          .insertInto('notes')
          .values({
            resourceId,
            type: input.type,
            status: firstStatus(input.type),
            title: input.title.trim(),
            body: input.body,
            conditions: JSON.stringify(conditions),
            about: input.about,
            origin: origin.kind,
            edaProbe: origin.kind === 'eda' ? origin.probe : null,
            edaField: origin.kind === 'eda' ? origin.field : null,
            edaRunId: origin.kind === 'eda' ? (origin.run?.id ?? null) : null,
            edaRunAt: origin.kind === 'eda' && origin.run ? new Date(origin.run.at) : null,
            signalId: input.signal,
            addedBy: viewer.id,
            addedByName: viewer.name,
            addedAt: new Date(),
            changedBy: null,
            changedByName: null,
            changedAt: null,
            removedBy: null,
            removedByName: null,
            removedAt: null,
          })
          .returningAll()
          .executeTakeFirstOrThrow();
        const note = noteOf(added);
        await write(trx, resourceId, 'NTE-001', { code: note.code, actor: viewer.name, title: note.title, origin: origin.kind }, viewer.id);
        return { outcome: 'done', note };
      });
    },

    async change(resourceId, code, change, viewer) {
      if (change.title !== undefined) {
        const titled = titleProblem(change.title);
        if (titled) return { outcome: 'invalid', message: titled };
      }
      return changing(resourceId, code, viewer, async (row, trx) => {
        const conditions = change.conditions === undefined ? row.conditions : stored(change.conditions);
        const about = change.about ?? row.about;
        const scope = change.conditions !== undefined || change.about !== undefined;
        if (scope) {
          // A condition or a field it held already stays allowed when that field has left the Resource (OP-UX-164).
          const problem = scopeProblem(conditions, about, await fieldsOf(trx, resourceId), { conditions: row.conditions, about: row.about });
          if (problem) return { outcome: 'invalid', message: problem };
        }
        const after = { title: change.title?.trim() ?? row.title, body: change.body ?? row.body, conditions, about };
        const before = { title: row.title, body: row.body, conditions: row.conditions, about: row.about };
        if (JSON.stringify(after) === JSON.stringify(before)) return null;
        return { set: { ...after, conditions: JSON.stringify(after.conditions) }, logId: 'NTE-002' };
      });
    },

    async step(resourceId, code, step, viewer) {
      return changing(resourceId, code, viewer, async (row) => {
        const steps = stepsOf({ type: row.type, status: row.status });
        if (!steps.includes(step)) {
          const now = row.type === 'observation' ? 'An Observation has no status' : `This ${row.type === 'issue' ? 'Issue' : 'Gap'} is ${row.status}`;
          return { outcome: 'step', message: `${now}: it takes ${steps.length > 0 ? steps.join(' or ') : 'no step'}.` };
        }
        return { set: { status: STEP_TO[step] }, logId: STEP_LOG[step] };
      });
    },

    async remove(resourceId, code, viewer) {
      return changing(resourceId, code, viewer, async () => ({ set: { removedBy: viewer.id, removedByName: viewer.name, removedAt: new Date() }, logId: 'NTE-007' }));
    },
  };
}
