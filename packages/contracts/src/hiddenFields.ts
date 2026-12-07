import type { TypeRole } from './modelTypes.js';

/**
 * Hidden Fields (DEC-RC-46, DEC-RC-47, TR-SR-52): one answer, for catalogue, the web app and Claude, to "can this
 * field be hidden". A Hidden Field is kept out of Data Hub for every User outside the Owner Unit and the Data Team of
 * its Resource; a field the Resource stands on is never hidden, nor is a Key Field.
 */

/**
 * Why a field cannot be hidden: its partition column, a field of its Grain, its Date Field, a field that holds a role of
 * its model type, a field mapped to an Entity, or one of its Key Fields. A Key Field is the one reason that can be lifted:
 * hiding it takes it out of the Key Fields, after saying so (DEC-RC-47).
 */
export type LockReason =
  | { reason: 'partition' }
  | { reason: 'grain' }
  | { reason: 'dateField' }
  | { reason: 'role'; role: TypeRole }
  | { reason: 'mapped'; identity: string }
  | { reason: 'keyField' };

/** What decides which fields of a Resource are locked. */
export interface HiddenFieldFacts {
  /** Its partition column, from its storage facts; null without one. */
  partition: string | null;
  grain: readonly string[];
  /** Its Date Field as it stands: the one chosen, else the one its table type gives (`dateFieldOf`); null without one. */
  dateField: string | null;
  /** Each field that holds a role of its model type. */
  typeFields: readonly { field: string; role: TypeRole }[];
  /** Each field mapped to an Entity, with the identity it carries, `entity.identifier`. */
  mappings: readonly { field: string; identity: string }[];
  keyFields: readonly string[];
}

/** Every locked field of a Resource with its reasons, in the order of the reasons above. A field not in it can be hidden. */
export function lockedFields(facts: HiddenFieldFacts): Map<string, LockReason[]> {
  const locks = new Map<string, LockReason[]>();
  const add = (field: string, lock: LockReason) => {
    const held = locks.get(field) ?? [];
    if (!held.some((other) => JSON.stringify(other) === JSON.stringify(lock))) held.push(lock);
    locks.set(field, held);
  };
  if (facts.partition) add(facts.partition, { reason: 'partition' });
  for (const field of facts.grain) add(field, { reason: 'grain' });
  if (facts.dateField) add(facts.dateField, { reason: 'dateField' });
  for (const { field, role } of facts.typeFields) add(field, { reason: 'role', role });
  for (const { field, identity } of facts.mappings) add(field, { reason: 'mapped', identity });
  for (const field of facts.keyFields) add(field, { reason: 'keyField' });
  return locks;
}

/** Whether a field with these locks may be hidden: none, or only that it is a Key Field when the Key Fields may drop it. */
export const hideable = (locks: readonly LockReason[] | undefined, dropKeyFields = false): boolean =>
  !locks || locks.every((lock) => dropKeyFields && lock.reason === 'keyField');

/** Who hid a field and when; `by` is null when Data Hub hid it, as a field new to the Resource (DEC-RC-48). */
export interface HiddenBy {
  by: string | null;
  /** When, as an ISO date and time. */
  at: string;
}

/**
 * A field as the Owner Unit and the Data Team read it: hidden or not, and locked with its reasons. Every other User
 * reads only the visible fields, without either (FR-RC-56).
 */
export interface FieldVisibility {
  hidden: HiddenBy | null;
  locked: LockReason[];
}

/** A change of which fields colleagues see: the fields to hide and the fields to show again, by name. */
export interface HiddenFieldsChange {
  hide: string[];
  show: string[];
  /** Hiding a Key Field takes it out of the Key Fields too; without this, a Key Field in `hide` is refused as locked. */
  dropKeyFields?: boolean;
}

/** Reads a change of Hidden Fields from a request body; a string says what is wrong with it. */
export function parseHiddenFieldsChange(input: unknown): HiddenFieldsChange | string {
  if (input === null || typeof input !== 'object' || Array.isArray(input)) return 'Send { hide, show } as a JSON object.';
  const body = input as Record<string, unknown>;
  const names = (key: 'hide' | 'show'): string[] | string => {
    const value = body[key] ?? [];
    if (!Array.isArray(value) || value.some((name) => typeof name !== 'string' || name.trim() === '')) return `${key} is a list of field names.`;
    return [...new Set(value as string[])];
  };
  const hide = names('hide');
  if (typeof hide === 'string') return hide;
  const show = names('show');
  if (typeof show === 'string') return show;
  if (hide.length === 0 && show.length === 0) return 'Name at least one field to hide or to show.';
  const both = hide.find((name) => show.includes(name));
  if (both) return `${both} cannot be hidden and shown at once.`;
  const unknown = Object.keys(body).find((key) => !['hide', 'show', 'dropKeyFields'].includes(key));
  if (unknown) return `${unknown} is not part of a change of Hidden Fields.`;
  if (body.dropKeyFields !== undefined && typeof body.dropKeyFields !== 'boolean') return 'dropKeyFields is true or false.';
  return { hide, show, ...(body.dropKeyFields === true ? { dropKeyFields: true } : {}) };
}
