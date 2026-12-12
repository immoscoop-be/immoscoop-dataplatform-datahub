import type { HiddenBy, LockReason } from '@datahub/contracts/hidden-fields';

/**
 * Hidden Fields through the MCP (TR-SR-54, FR-RC-62): catalogue gives each field with `hidden` and `locked` to the Owner
 * Unit and the Data Team only; every other User reads the visible fields alone, with neither, and Claude says nothing
 * of fields it does not see.
 */

/** Whether colleagues see a field, as catalogue gives it with its Resource. */
export interface Visibility {
  hidden?: HiddenBy | null;
  locked?: LockReason[];
}

/** A Resource as catalogue gives it, as far as Hidden Fields go, and for a colleague the form they get each field in (TR-PL-22). */
export interface WithVisibility {
  fields: (Visibility & { name: string; gets?: { form: string } })[];
  canHideFields?: boolean;
}

/**
 * Whether the User sees the Hidden Fields of a Resource: catalogue marks a field hidden or locked, and lets hide one,
 * only for its Owner Unit and the Data Team (FR-RC-56).
 */
export function seesHidden(resource: WithVisibility): boolean {
  return resource.canHideFields === true || resource.fields.some((field) => !!field.hidden || (field.locked?.length ?? 0) > 0);
}

/** Why a field cannot be hidden, in words, as the lock on Columns says it (DEC-RC-47). */
export function lockWords(lock: LockReason): string {
  switch (lock.reason) {
    case 'partition':
      return 'the partition column';
    case 'grain':
      return 'in the Grain';
    case 'dateField':
      return 'the Date Field';
    case 'role':
      return `holds the role ${lock.role} of its table type`;
    case 'mapped':
      return `mapped to ${lock.identity}`;
    case 'keyField':
      return 'a Key Field';
  }
}

/** The short name of a lock, on the lock itself. */
export function lockLabel(lock: LockReason): string {
  switch (lock.reason) {
    case 'partition':
      return 'Partition';
    case 'grain':
      return 'Grain';
    case 'dateField':
      return 'Date Field';
    case 'role':
      return 'Table type';
    case 'mapped':
      return 'Mapped';
    case 'keyField':
      return 'Key Field';
  }
}

/** Who hid a field, in words: a colleague by name, or Data Hub, for a field that arrived hidden (DEC-RC-48). */
export const hiddenByWords = (hidden: HiddenBy): string => (hidden.by ? `hidden by ${hidden.by}` : 'hidden by Data Hub, as it arrived');

/**
 * A field as Claude reads it, for the Owner Unit and the Data Team: whether colleagues see it, who hid it and when, and
 * why it cannot be hidden. Nothing for every other User, nor for a field that is visible and could be hidden.
 */
export function visibilityOf(field: Visibility, sees: boolean): { hidden?: HiddenBy; locked?: string[] } {
  if (!sees) return {};
  return {
    ...(field.hidden ? { hidden: field.hidden } : {}),
    ...(field.locked && field.locked.length > 0 ? { locked: field.locked.map(lockWords) } : {}),
  };
}

/** How many fields colleagues see, of how many, for the Owner Unit and the Data Team. */
export function visibleCount(resource: WithVisibility): { visibleToColleagues: string } | Record<string, never> {
  if (!seesHidden(resource)) return {};
  const visible = resource.fields.filter((field) => !field.hidden).length;
  return { visibleToColleagues: `${visible} of ${resource.fields.length} fields` };
}

/**
 * A Resource as Claude may read it: never whether it has Hidden Fields, which only query needs (TR-SR-53); and for every
 * other User nothing of hidden and locked, as catalogue already leaves their Hidden Fields out (FR-RC-56). A field a
 * colleague gets in another form per row, or only in totals, is left out, as a query of rows does not read it and query
 * leaves it out too (TR-PL-27); the tab Columns lists it.
 */
export function forClaude<T extends WithVisibility>(resource: T): T {
  const { hasHiddenFields: _hidden, ...rest } = resource as T & { hasHiddenFields?: boolean };
  if (seesHidden(resource)) return rest as unknown as T;
  const { visibleFields: _count, ...others } = rest as typeof rest & { visibleFields?: number };
  const inRows = resource.fields.filter((field) => field.gets?.form !== 'rows' && field.gets?.form !== 'totals');
  return { ...others, fields: inRows.map(({ hidden: _h, locked: _l, ...field }) => field) } as unknown as T;
}
