/**
 * Notes (DEC-RC-37 to DEC-RC-45, built as drawn in DEC-UX-423): what is known about specific rows or fields of the data
 * of a Resource, written one at a time. A Note has a type, fixed once it is written: an Observation says how the data
 * is, a Gap that data is missing or incomplete, an Issue that the data is wrong and needs fixing. Its status follows its
 * type. Its scope is the conditions of the Row filter on the rows it holds on, and the fields it is about. Its Note Code
 * is the prefix of its type and a number counted across Data Hub, never reused.
 *
 * The services, the web app and the MCP read Notes with this module, so that a Note is in force, on a field, listed and
 * counted the same everywhere; how it is written in words belongs to each of them.
 */

import type { ProbeKey } from './eda.js';
import { type Condition, type FilterField, problemOf, queryCondition, type QueryCondition } from './rowFilter.js';

/** The types of a Note, the strongest first: what the colour of a cell of the EDA takes (DEC-ED-78). */
export const NOTE_TYPES = ['issue', 'gap', 'observation'] as const;
export type NoteType = (typeof NOTE_TYPES)[number];

/** The prefix of the Note Code of each type (DEC-RC-39). */
export const NOTE_PREFIX: Readonly<Record<NoteType, 'ISS' | 'GAP' | 'OBS'>> = { issue: 'ISS', gap: 'GAP', observation: 'OBS' };

export type NoteStatus = 'open' | 'closed' | 'fixed' | 'wontfix';

/** The statuses of each type (DEC-RC-40): an Issue open, fixed or won't fix; a Gap open or closed; an Observation none. */
export const NOTE_STATUSES: Readonly<Record<NoteType, readonly NoteStatus[]>> = {
  issue: ['open', 'fixed', 'wontfix'],
  gap: ['open', 'closed'],
  observation: [],
};

/** The status a new Note starts with: open, or none for an Observation (DEC-UX-423). */
export const firstStatus = (type: NoteType): NoteStatus | null => (type === 'observation' ? null : 'open');

/** Whether a status is one of the type (DEC-RC-40). */
export const statusFits = (type: NoteType, status: NoteStatus | null): boolean =>
  type === 'observation' ? status === null : status !== null && NOTE_STATUSES[type].includes(status);

/** The steps of the status of a Note (DEC-UX-423): Mark fixed, Won't fix, Close it, Open again. */
export const NOTE_STEPS = ['fix', 'wontFix', 'close', 'reopen'] as const;
export type NoteStep = (typeof NOTE_STEPS)[number];

/** The status each step leads to. */
export const STEP_TO: Readonly<Record<NoteStep, NoteStatus>> = { fix: 'fixed', wontFix: 'wontfix', close: 'closed', reopen: 'open' };

/**
 * The steps a Note can take now (DEC-UX-423): an open Issue, Mark fixed and Won't fix; an open Gap, Close it; a fixed or
 * won't fix Issue and a closed Gap, Open again; an Observation, and a Note that was removed, none.
 */
export function stepsOf(note: { type: NoteType; status: NoteStatus | null; removed?: unknown }): NoteStep[] {
  if (note.removed || note.type === 'observation' || note.status === null) return [];
  if (note.status !== 'open') return ['reopen'];
  return note.type === 'issue' ? ['fix', 'wontFix'] : ['close'];
}

/** Where a Note came from (DEC-RC-37): the EDA, with the EDA-Probe, the field and the run it was written on; the web app; Claude. */
export type NoteOrigin =
  | { kind: 'web' }
  | { kind: 'claude' }
  | {
      kind: 'eda';
      probe: ProbeKey;
      /** The field of the result; null for the table as a whole. */
      field: string | null;
      /** The run of the result it was written on, by its ID in eda and when it ran; null when it is not known. */
      run: { id: string; at: string } | null;
    };

export type NoteOriginKind = NoteOrigin['kind'];

/** A Note as catalogue gives it. */
export interface Note {
  /** Its Note Code, such as `GAP-142` (DEC-RC-39). */
  code: string;
  /** The number of its code, counted across Data Hub and never reused. */
  number: number;
  resourceId: string;
  /** Fixed once it is written (DEC-UX-423). */
  type: NoteType;
  /** Null for an Observation (DEC-RC-40). */
  status: NoteStatus | null;
  /** One line (DEC-RC-41). */
  title: string;
  /** In Markdown; empty when left out (DEC-RC-41). */
  body: string;
  /** The rows it holds on, as the Row filter keeps them, joined by and; none for every row (DEC-RC-38, DEC-RC-44). */
  conditions: Condition[];
  /** The fields it is about; none for its rows as a whole (DEC-RC-38). */
  about: string[];
  origin: NoteOrigin;
  /** The Message ID of the Signal it is linked to, such as the one it was made from; null for none. */
  signal: string | null;
  /** Who wrote it, by name, and when; null for a Known Gap of before that kept neither (DEC-RC-45). */
  addedBy: string | null;
  addedAt: string | null;
  /** Who changed it last, by name, and when, its status included; null while it is as it was written. */
  changedBy: string | null;
  changedAt: string | null;
  /**
   * Removed, by name, and when: kept in the history, its code taken for good (DEC-UX-423); null while it is not. Removed
   * by Data Hub, `by` is Data Hub and `goneFields` the fields of its conditions that had left the Resource (DEC-UX-425).
   */
  removed: { by: string; at: string; goneFields?: string[] } | null;
  /** In force: every Observation, every open Gap and every Issue open or won't be fixed, and not removed (DEC-RC-40). */
  inForce: boolean;
  /**
   * It names a Hidden Field, among the fields it is about or in a condition: only its Owner Unit and the Data Team get
   * it, marked so; every other User does not get it at all (EC-RC-03).
   */
  hiddenField?: boolean;
}

/** The fields a Note names: those it is about and those of its conditions (EC-RC-03). */
export const fieldsOfNote = (note: Pick<Note, 'about' | 'conditions'>): string[] => [...new Set([...note.about, ...note.conditions.map((condition) => condition.field)])].filter(Boolean);

/** The Note Code of a type and number, such as `GAP-142`. */
export const noteCode = (type: NoteType, number: number): string => `${NOTE_PREFIX[type]}-${number}`;

/** A Note Code read from a text, in any case: its type and number; null when it is none. */
export function parseNoteCode(text: string): { type: NoteType; number: number } | null {
  const match = /^(ISS|GAP|OBS)-([1-9]\d{0,14})$/i.exec(text.trim());
  if (!match) return null;
  const prefix = (match[1] ?? '').toUpperCase();
  const type = NOTE_TYPES.find((candidate) => NOTE_PREFIX[candidate] === prefix);
  return type ? { type, number: Number(match[2]) } : null;
}

/** Whether a Note is in force (DEC-RC-40): an Observation, an open Gap, an Issue open or won't fix; never one removed. */
export function isInForce(note: { type: NoteType; status: NoteStatus | null; removed?: unknown }): boolean {
  if (note.removed) return false;
  return note.type === 'observation' || note.status === 'open' || note.status === 'wontfix';
}

/** Whether a Note is on a field (DEC-UX-423): it is about that field, or one of its conditions names it. */
export function onField(note: Pick<Note, 'about' | 'conditions'>, field: string): boolean {
  return note.about.includes(field) || note.conditions.some((condition) => condition.field === field);
}

/** Every field a Note names, once each: those it is about, then those its conditions name. */
export function fieldsNamed(note: Pick<Note, 'about' | 'conditions'>): string[] {
  return [...new Set([...note.about, ...note.conditions.map((condition) => condition.field)])];
}

/**
 * Whether a Note was written on a result of the EDA (DEC-ED-78, DEC-UX-420): from that EDA-Probe, on that field, or on
 * the table as a whole for the subject ''. The cell of that EDA-Probe and field takes its colour from these.
 */
export function writtenOn(note: Pick<Note, 'origin'>, probe: ProbeKey, subject: string): boolean {
  return note.origin.kind === 'eda' && note.origin.probe === probe && (note.origin.field ?? '') === subject;
}

/** The strongest type among the Notes in force (DEC-ED-78): an Issue, then a Gap, then an Observation; null without one. */
export function strongestOf(notes: readonly Pick<Note, 'type' | 'status' | 'removed'>[]): NoteType | null {
  const inForce = notes.filter(isInForce);
  return NOTE_TYPES.find((type) => inForce.some((note) => note.type === type)) ?? null;
}

// ----------------------------------------------------------------------------------------------------------------
// The filters of the Notes table (DEC-UX-423, notes-table.js)

/** Which Notes by their status: those in force, the history (fixed, closed, removed), or all. */
export const NOTE_SHOWS = ['inForce', 'history', 'all'] as const;
export type NoteShow = (typeof NOTE_SHOWS)[number];

/** Where a Note came from, as the table filters on it: the EDA, one EDA-Probe, the web app or Claude. */
export type NoteFrom = NoteOriginKind | `probe:${ProbeKey}`;

/** What the Notes table filters on: words or a code, its kinds, in force or history, a field, and where it came from. */
export interface NoteFilter {
  /** Words of its code, its title or its body, upper and lower case alike. */
  q?: string;
  /** Its kinds; every kind when left out. */
  types?: readonly NoteType[];
  /** In force when left out, which counts as no filter. */
  show?: NoteShow;
  /** On a field: about it, or a condition names it. */
  field?: string;
  from?: NoteFrom;
}

/** Whether a Note passes the filters; the kinds left out with `skipTypes`, to count each kind (DEC-UX-423). */
export function passes(note: Note, filter: NoteFilter, skipTypes = false): boolean {
  if (!skipTypes && filter.types && !filter.types.includes(note.type)) return false;
  const show = filter.show ?? 'inForce';
  if (show === 'inForce' && !note.inForce) return false;
  if (show === 'history' && note.inForce) return false;
  if (filter.field && !onField(note, filter.field)) return false;
  const from = filter.from;
  if (from) {
    if (from.startsWith('probe:')) {
      if (!(note.origin.kind === 'eda' && note.origin.probe === from.slice('probe:'.length))) return false;
    } else if (note.origin.kind !== from) return false;
  }
  const words = filter.q?.trim().toLowerCase();
  if (words && !`${note.code} ${note.title} ${note.body}`.toLowerCase().includes(words)) return false;
  return true;
}

/** The order of the Notes table: in force first, then Issues, Gaps and Observations, the newest first (DEC-UX-423). */
export function compareNotes(a: Note, b: Note): number {
  return (
    Number(b.inForce) - Number(a.inForce) ||
    NOTE_TYPES.indexOf(a.type) - NOTE_TYPES.indexOf(b.type) ||
    (b.addedAt ?? '').localeCompare(a.addedAt ?? '') ||
    b.number - a.number
  );
}

/** The Notes that pass the filters in the order of the table, and how many of each kind pass the other filters. */
export function filterNotes(notes: readonly Note[], filter: NoteFilter): { notes: Note[]; counts: Record<NoteType, number> } {
  const counts = { issue: 0, gap: 0, observation: 0 } as Record<NoteType, number>;
  for (const note of notes) if (passes(note, filter, true)) counts[note.type] += 1;
  return { notes: notes.filter((note) => passes(note, filter)).sort(compareNotes), counts };
}

// ----------------------------------------------------------------------------------------------------------------
// What a Note holds, as it is written

/** At most this many characters in the title of a Note, one line (DEC-RC-41). */
export const NOTE_TITLE_MAX = 200;
/** At most this many characters in its body, in Markdown. */
export const NOTE_BODY_MAX = 10_000;
/** At most this many conditions on its rows, and fields it is about. */
export const NOTE_CONDITIONS_MAX = 20;
export const NOTE_ABOUT_MAX = 50;

/** What is wrong with a title, as a sentence; null when it is one line of 1 to NOTE_TITLE_MAX characters. */
export function titleProblem(title: string): string | null {
  const trimmed = title.trim();
  if (trimmed.length === 0 || trimmed.length > NOTE_TITLE_MAX) return `The title of a Note is one line of 1 to ${NOTE_TITLE_MAX} characters.`;
  return /[\r\n]/.test(trimmed) ? 'The title of a Note is one line: its explanation goes in its body.' : null;
}

/** The words of each problem of a condition, in English, as a service answers it. */
const PROBLEM_WORDS: Readonly<Record<string, string>> = {
  chooseField: 'names no field',
  fieldGone: 'is no field of this Resource',
  notComparable: 'cannot be compared on one value: a list, a record, JSON or a type that is not known yet',
  chooseOperator: 'has an operator its type does not take',
  chooseBool: 'is true or false',
  giveValues: 'needs at least one value',
  giveValue: 'needs a value',
  giveEnds: 'needs two ends',
  badValue: 'has a value its type does not hold',
  endsReversed: 'has a first end larger than the last',
};

const sameCondition = (a: Condition, b: Condition) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Checks the scope of a Note against the fields of its Resource (DEC-RC-38, DEC-RC-44): every condition complete, and
 * every field it is about a field of the Resource. A condition or a field it held before stays allowed when its field
 * has left the Resource since, so that the rest of the Note can still be changed: a field it is about stays as it is,
 * and a Note in force with a condition on such a field is removed by Data Hub at the next sync (DEC-UX-425). Returns the
 * problem as a sentence; null when there is none.
 */
export function scopeProblem(
  conditions: readonly Condition[],
  about: readonly string[],
  fields: readonly FilterField[],
  before: { conditions: readonly Condition[]; about: readonly string[] } | null = null,
): string | null {
  if (conditions.length > NOTE_CONDITIONS_MAX) return `A Note holds at most ${NOTE_CONDITIONS_MAX} conditions on its rows.`;
  if (about.length > NOTE_ABOUT_MAX) return `A Note is about at most ${NOTE_ABOUT_MAX} fields.`;
  for (const condition of conditions) {
    const problem = problemOf(condition, fields);
    if (problem === null) continue;
    if (problem === 'fieldGone' && before?.conditions.some((kept) => sameCondition(kept, condition))) continue;
    return `The condition on ${condition.field || 'no field'} ${PROBLEM_WORDS[problem] ?? problem}.`;
  }
  const names = new Set(fields.map((field) => field.name));
  const stranger = about.find((name) => !names.has(name) && !before?.about.includes(name));
  if (stranger !== undefined) return `${stranger} is no field of this Resource.`;
  if (new Set(about).size !== about.length) return 'A Note is about each field once.';
  return null;
}

/**
 * The condition of a query of the rows a Note holds on, from the Row filter (DEC-RC-38, FR-RC-39): its complete
 * conditions joined by and, with every value a named parameter; a condition that is not complete, such as one on a field
 * that left the Resource, is left out, and named in `left`.
 */
export function noteQuery(conditions: readonly Condition[], fields: readonly FilterField[], prefix = 'p'): QueryCondition & { left: Condition[] } {
  const complete = conditions.filter((condition) => problemOf(condition, fields) === null);
  return { ...queryCondition(complete, fields, { prefix }), left: conditions.filter((condition) => !complete.includes(condition)) };
}
