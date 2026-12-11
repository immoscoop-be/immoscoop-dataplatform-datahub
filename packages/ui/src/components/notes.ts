/**
 * What the components of Notes share (DEC-UX-423, notes-components): the look of each type, the keys of their words,
 * the Notes a text can name by their code, and the history of a Note read from its Log Entries. The Notes themselves,
 * their filters and their order are in `@datahub/contracts/notes`.
 */
import {
  NOTE_STATUSES,
  type Note,
  type NoteOrigin,
  type NoteStatus,
  type NoteStep,
  type NoteType,
} from '@datahub/contracts/notes';
import type { Condition } from '@datahub/contracts/row-filter';
import { getContext, setContext } from 'svelte';
import type { IconName } from '../foundations/icons.js';

/**
 * The look of a type (DEC-UX-423): an Issue red with a filled warning, a Gap slate with a dashed circle, an Observation
 * grey with an eye; once no longer in force, its icon without its fill. `colour` is the token of its colour, for what
 * draws a Note outside CSS, such as a chart, which reads it from the page (DEC-UX-420).
 */
export const NOTE_LOOK: Readonly<Record<NoteType, { icon: IconName; past: IconName; tone: 'iss' | 'gap' | 'obs'; colour: `--${string}` }>> = {
  issue: { icon: 'warning-fill', past: 'warning', tone: 'iss', colour: '--signal-urgent' },
  gap: { icon: 'circle-dashed', past: 'circle-dashed', tone: 'gap', colour: '--col-slate' },
  observation: { icon: 'eye-fill', past: 'eye', tone: 'obs', colour: '--text-secondary' },
};

/** The order in which the kinds are chosen for a new Note: from what simply is, to what needs fixing. */
export const KIND_ORDER: readonly NoteType[] = ['observation', 'gap', 'issue'];

export const TYPE_KEYS = { issue: 'note.type.issue', gap: 'note.type.gap', observation: 'note.type.observation' } as const;
export const TYPES_KEYS = { issue: 'note.types.issue', gap: 'note.types.gap', observation: 'note.types.observation' } as const;
/** What a type says, on its card where a new Note is written. */
export const SAYS_KEYS = { issue: 'note.says.issue', gap: 'note.says.gap', observation: 'note.says.observation' } as const;
/** What a type says, short, in the filter of the Notes table. */
export const SAYS_SHORT_KEYS = { issue: 'note.saysShort.issue', gap: 'note.saysShort.gap', observation: 'note.saysShort.observation' } as const;
export const STATUS_KEYS = { open: 'note.status.open', closed: 'note.status.closed', fixed: 'note.status.fixed', wontfix: 'note.status.wontfix' } as const;
export const STEP_KEYS = { fix: 'note.step.fix', wontFix: 'note.step.wontFix', close: 'note.step.close', reopen: 'note.step.reopen' } as const;

/** What the chip of a Note shows of it. */
export interface NoteMark {
  code: string;
  type: NoteType;
  status: NoteStatus | null;
  title: string;
  inForce: boolean;
  removed: boolean;
  /** It names a Hidden Field, so colleagues do not see it; only the Owner Unit and the Data Team get it (EC-RC-03). */
  hiddenField?: boolean;
}

export const markOf = (note: Pick<Note, 'code' | 'type' | 'status' | 'title' | 'inForce' | 'removed' | 'hiddenField'>): NoteMark => ({
  code: note.code,
  type: note.type,
  status: note.status,
  title: note.title,
  inForce: note.inForce,
  removed: note.removed !== null,
  ...(note.hiddenField ? { hiddenField: true } : {}),
});

/** The key of the status of a Note as it is shown: removed above all, else its status; null for an Observation. */
export function statusKey(note: { status: NoteStatus | null; removed: unknown }): string | null {
  if (note.removed) return 'note.status.removed';
  return note.status ? STATUS_KEYS[note.status] : null;
}

// ----------------------------------------------------------------------------------------------------------------
// A Note Code in a text (DEC-UX-416, DEC-UX-423)

/**
 * The Notes of the app, for a Note Code in a text that is read: a code the User may see shows as its chip and opens
 * the Note; any other stays the text it is, so that it does not tell whether such a Note exists.
 */
export interface NotesContext {
  /** The Note of a code, once it is known; undefined while it is not, or when the User may not see it. */
  find(code: string): NoteMark | undefined;
  /** Asks for the Notes of these codes, so that they can show as their chips. */
  want(codes: readonly string[]): void;
  /** Opens a Note in its sheet. */
  open(code: string): void;
}

/** The key the Notes are given under; a test of a part on its own gives them with it. */
export const NOTES_KEY = Symbol('notes');

/** Gives the Notes to every text under it, from the shell of the app. */
export function provideNotes(notes: NotesContext): void {
  setContext(NOTES_KEY, notes);
}

/** The Notes of the app; undefined where no one gives them, where a code stays its text. */
export function useNotes(): NotesContext | undefined {
  return getContext<NotesContext | undefined>(NOTES_KEY);
}

/** A Note Code as it is written in a text, in capitals, as `GAP-187`. */
const CODE = /\b(?:OBS|GAP|ISS)-[1-9]\d{0,14}\b/g;

/** A text in pieces: words, and the Note Codes in it. */
export function codePieces(text: string): ({ text: string } | { code: string })[] {
  const pieces: ({ text: string } | { code: string })[] = [];
  let at = 0;
  for (const match of text.matchAll(CODE)) {
    if (match.index > at) pieces.push({ text: text.slice(at, match.index) });
    pieces.push({ code: match[0] });
    at = match.index + match[0].length;
  }
  if (at < text.length) pieces.push({ text: text.slice(at) });
  return pieces;
}

/** The Note Codes in a text, each once. */
export const codesIn = (text: string): string[] => [...new Set(text.match(CODE) ?? [])];

// ----------------------------------------------------------------------------------------------------------------
// Writing a Note

/** A Note as it is written in its sheet, new or changed. */
export interface NoteDraft {
  type: NoteType;
  /** The status chosen while it is changed; a new Note starts open, an Observation without one. */
  status: NoteStatus | null;
  title: string;
  body: string;
  conditions: Condition[];
  about: string[];
  origin: NoteOrigin;
}

/**
 * The steps that take a Note from one status to another (DEC-RC-40): Open again first when it is not open, then the
 * step to where it goes. None when it stays.
 */
export function stepsTo(type: NoteType, from: NoteStatus | null, to: NoteStatus | null): NoteStep[] {
  if (from === null || to === null || from === to || !NOTE_STATUSES[type].includes(to)) return [];
  const steps: NoteStep[] = from === 'open' ? [] : ['reopen'];
  if (to === 'fixed') steps.push('fix');
  else if (to === 'wontfix') steps.push('wontFix');
  else if (to === 'closed') steps.push('close');
  return steps;
}

// ----------------------------------------------------------------------------------------------------------------
// The history of a Note, from its Log Entries (FR-RC-46)

/** A Log Entry of a Note, as catalogue gives it. */
export interface NoteLogEntry {
  logId: string;
  params: Readonly<Record<string, string>>;
  at: string;
}

/** A Note as its sheet reads it: with its history, the newest first. */
export interface NoteRead extends Note {
  history: readonly NoteLogEntry[];
}

/**
 * A line of the history: who did what, when, and how, each as the key of its words with its values. The fields a line
 * names, such as those that left the Resource when Data Hub removed the Note, stand for `{fields}` in its words, each
 * shown as a name.
 */
export interface HistoryLine {
  what: { key: string; values: Record<string, string>; fields?: string[] };
  at: string | null;
  how: { key: string; values?: Record<string, string> } | null;
}

const DID: Readonly<Record<string, string>> = {
  'NTE-002': 'note.history.changed',
  'NTE-003': 'note.history.fixed',
  'NTE-004': 'note.history.wontFix',
  'NTE-005': 'note.history.closed',
  'NTE-006': 'note.history.reopened',
  'NTE-007': 'note.history.removed',
};

/**
 * The history of a Note, the oldest first, as drawn: "Added by An Claes · 21 Nov 2026 · from the EDA". A Known Gap or
 * pitfall of before Notes starts with who added it, then that it became a Note with the move to Notes.
 */
export function historyOf(note: Pick<Note, 'type' | 'addedBy' | 'addedAt'>, entries: readonly NoteLogEntry[]): HistoryLine[] {
  const lines: HistoryLine[] = [];
  for (const entry of [...entries].reverse()) {
    const actor = entry.params.actor ?? '';
    if (entry.logId === 'NTE-001') {
      const origin = entry.params.origin;
      lines.push({
        what: { key: 'note.history.added', values: { actor } },
        at: entry.at,
        how: origin === 'eda' ? { key: 'note.history.fromEda' } : origin === 'claude' ? { key: 'note.history.throughClaude' } : null,
      });
    } else if (entry.logId === 'NTE-008') {
      if (note.addedBy) {
        lines.push({
          what: { key: 'note.history.added', values: { actor: note.addedBy } },
          at: note.addedAt,
          how: { key: 'note.history.wasBefore', values: { from: entry.params.from ?? '' } },
        });
      }
      lines.push({ what: { key: 'note.history.became', values: { type: note.type } }, at: entry.at, how: { key: 'note.history.move' } });
    } else if (entry.logId === 'NTE-009') {
      // Removed by Data Hub, as fields of its conditions left the Resource (DEC-UX-425): kept joined by a comma.
      const fields = (entry.params.fields ?? '').split(', ').filter(Boolean);
      lines.push({ what: { key: 'note.history.removedByDataHub', values: {}, fields }, at: entry.at, how: null });
    } else {
      const key = DID[entry.logId];
      if (key) lines.push({ what: { key, values: { actor } }, at: entry.at, how: null });
    }
  }
  return lines;
}

/** A day a Note was written or changed, its year always, as the history and the Notes table write it: "21 Nov 2026". */
export function noteDay(at: string, language: 'nl' | 'en'): string {
  return new Intl.DateTimeFormat(language === 'nl' ? 'nl-BE' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Europe/Brussels' }).format(new Date(at));
}
