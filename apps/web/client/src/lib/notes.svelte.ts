import type { Note, NoteOrigin, NoteType } from '@datahub/contracts/notes';
import type { Condition } from '@datahub/contracts/row-filter';
import { markOf, type NoteMark } from '@datahub/ui/components/notes.js';
import type { ResourceDetail } from './catalogue.js';

/**
 * What a new Note starts with, such as the field and the EDA-Probe of an EDA cell; its kind and title where Data Hub
 * proposes the Note, such as the Issue Nulls proposes (DEC-ED-104).
 */
export interface NoteStart {
  type?: NoteType;
  title?: string;
  conditions?: Condition[];
  about?: string[];
  origin?: NoteOrigin;
}

/** What the Note sheet is asked to show: a Note by its code, or a new Note on a Resource. */
export type NoteAsked =
  | { code: string; resource?: ResourceDetail | undefined; editing?: boolean }
  | { resource: ResourceDetail; canWrite: boolean; start: NoteStart };

/**
 * The Note sheet of the web app, over whatever page is open (DEC-UX-423): any page opens a Note by its code, from a row
 * of the Notes table or a chip in a text, or a new Note on its Resource; the shell shows it. It keeps the Notes it has
 * read by their code, so that a code in a text shows as its chip; and says which Resource a Note was written on, so that
 * the pages that list its Notes read them again.
 */
class NoteDesk {
  /** What the sheet shows; null while it is closed. */
  asked = $state<NoteAsked | null>(null);
  /** The last Note written, by its Resource and a count that goes up with each write. */
  written = $state<{ resourceId: string; count: number } | null>(null);
  /** The Notes by their code: a chip once known, null for a code that is not there for the User. */
  #known = $state<Record<string, NoteMark | null>>({});
  #asking = new Set<string>();

  /** Opens a Note by its code; with its Resource when the page has it, which saves reading it again. */
  open(code: string, resource?: ResourceDetail, editing = false): void {
    this.asked = { code, resource, editing };
  }

  /** Opens the sheet on a new Note of a Resource, for who may write its Notes. */
  add(resource: ResourceDetail, canWrite: boolean, start: NoteStart = {}): void {
    this.asked = { resource, canWrite, start };
  }

  close(): void {
    this.asked = null;
  }

  /** A Note was written on this Resource: its pages read its Notes again. */
  wrote(resourceId: string): void {
    this.written = { resourceId, count: (this.written?.count ?? 0) + 1 };
  }

  /** Keeps the Notes a page read, for the chips of their codes. */
  learn(notes: readonly Pick<Note, 'code' | 'type' | 'status' | 'title' | 'inForce' | 'removed'>[]): void {
    for (const note of notes) this.#known[note.code] = markOf(note);
  }

  find(code: string): NoteMark | undefined {
    return this.#known[code] ?? undefined;
  }

  /** Reads the Notes of codes not known yet, once each: null for one that is not there for the User. */
  want(codes: readonly string[], read: (code: string) => Promise<NoteMark | null>): void {
    for (const code of codes) {
      if (code in this.#known || this.#asking.has(code)) continue;
      this.#asking.add(code);
      read(code).then(
        (mark) => (this.#known[code] = mark),
        (error: unknown) => console.error(`The Note ${code} could not be read`, error),
      ).finally(() => this.#asking.delete(code));
    }
  }
}

export const noteDesk = new NoteDesk();
