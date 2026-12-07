import type { HiddenFieldsChange, LockReason } from '@datahub/contracts/hidden-fields';
import { t } from '@datahub/ui/foundations/texts.svelte.js';
import type { Field } from './catalogue.js';
import type { Readers } from './query.js';

/**
 * Hidden Fields as Columns shows them to the Owner Unit and the Data Team (FR-RC-55, DEC-UX-432): an eye per field
 * that hides or shows it, a lock with its reason in a word for a field the Resource stands on, and a Key Field that
 * says so next to its eye. A colleague sees none of it.
 */

/** What Columns needs to hide and show fields: given only to who may (`canHideFields`). */
export interface Visibility {
  /** Hides fields and shows others again; true once saved, false when it was refused or failed. */
  change: (change: HiddenFieldsChange) => Promise<boolean>;
  /** The Lenses and queries of colleagues that read one of these fields; null when that cannot be known. */
  readers: (fields: readonly string[]) => Promise<Readers | null>;
}

/** The reasons that lock a field for good: all but Key Field, which hiding lifts after asking (DEC-RC-47, FR-RC-58). */
export const fixedLocks = (field: Pick<Field, 'locked'>): LockReason[] => (field.locked ?? []).filter((lock) => lock.reason !== 'keyField');

/** Whether a field is a Key Field: it keeps its eye and says so next to it; hiding it asks first. */
export const isKeyField = (field: Pick<Field, 'locked'>): boolean => (field.locked ?? []).some((lock) => lock.reason === 'keyField');

const WORDS = {
  partition: 'resource.role.partition',
  grain: 'hidden.lock.grain',
  dateField: 'hidden.lock.dateField',
  mapped: 'hidden.lock.mapped',
  keyField: 'resource.role.keyField',
} as const;

const REASONS = {
  partition: 'hidden.why.partition',
  grain: 'hidden.why.grain',
  dateField: 'hidden.why.dateField',
  keyField: 'hidden.why.keyField',
} as const;

/** The word on the lock: Partition, Grain, Date Field, the role it holds or Mapped. */
export function lockWord(lock: LockReason): string {
  return lock.reason === 'role' ? t(`role.${lock.role}`) : t(WORDS[lock.reason]);
}

/** Each reason in full, for the hover of the lock: "Always visible: partition column, in the Grain". */
export function lockTitle(locks: readonly LockReason[]): string {
  const reasons = locks.map((lock) => {
    if (lock.reason === 'role') return t('hidden.why.role', { role: t(`role.${lock.role}`) });
    if (lock.reason === 'mapped') return t('hidden.why.mapped', { identity: lock.identity });
    return t(REASONS[lock.reason]);
  });
  return t('hidden.always', { reasons: reasons.join(', ') });
}

/** Whether a Lens or a query of a colleague reads the fields: then hiding asks first (FR-RC-60). */
export const isRead = (readers: Readers | null | undefined): readers is Readers => !!readers && (readers.lenses.length > 0 || readers.queries > 0);

/** A piece of the sentence that names what reads a field: words, or a Lens that links to its page. */
export type ReaderPart = { text: string } | { lens: { id: string; name: string } };

/** "The Lens Leads per week, for KBC and 3 queries of colleagues read it. Hidden, they stop working …" */
export function readersSentence(readers: Readers): ReaderPart[] {
  const parts: ReaderPart[] = [];
  const { lenses, queries } = readers;
  const and = ` ${t('hidden.readers.and')} `;
  if (lenses.length > 0) {
    parts.push({ text: `${t('hidden.readers.lens', { count: lenses.length })} ` });
    lenses.forEach((lens, index) => {
      if (index > 0) parts.push({ text: index === lenses.length - 1 ? and : ', ' });
      parts.push({ lens });
    });
  }
  if (queries > 0) parts.push({ text: `${lenses.length > 0 ? and : ''}${t('hidden.readers.queries', { count: queries })}` });
  const count = lenses.length + queries;
  parts.push({ text: ` ${t('hidden.readers.read', { count })} ${t('hidden.readers.then', { count })}` });
  return parts;
}

/** What the fields show under the filter of Columns: every one, those colleagues see, or the Hidden Fields. */
export type Showing = 'all' | 'visible' | 'hidden';

export function shownUnder<F extends Pick<Field, 'hidden'>>(fields: readonly F[], showing: Showing): F[] {
  if (showing === 'all') return [...fields];
  return fields.filter((field) => Boolean(field.hidden) === (showing === 'hidden'));
}

/** The fields Hide all hides: those colleagues see that nothing locks, a Key Field neither (DEC-UX-432). */
export const hideAllOf = (fields: readonly Pick<Field, 'name' | 'hidden' | 'locked'>[]): string[] =>
  fields.filter((field) => !field.hidden && (field.locked ?? []).length === 0).map((field) => field.name);
