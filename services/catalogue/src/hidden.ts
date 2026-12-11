import { type HiddenFieldFacts, type LockReason, lockedFields } from '@datahub/contracts/hidden-fields';
import type { FieldOfType, TypeField } from '@datahub/contracts/model-types';
import { fieldsOfNote, type Note } from '@datahub/contracts/notes';
import { dateFieldOf } from '@datahub/contracts/reliable';
import type { ModelType } from './database.js';
import type { ResourceDetail } from './resources.js';

/**
 * Hidden Fields in catalogue (DEC-RC-46, TR-SR-52): which fields of a Resource are locked, and the Resource as every
 * User outside its Owner Unit and the Data Team reads it, without its Hidden Fields.
 */

/** What of a Resource decides its locked fields, as catalogue keeps it. */
export interface LockSource {
  partitionField: string | null;
  grain: readonly string[];
  modelType: ModelType | null;
  /** The Date Field chosen; null takes the one its table type gives (DEC-RC-32). */
  dateField: string | null;
  keyFields: readonly string[];
}

/** The facts of `lockedFields`, from what catalogue keeps of a Resource. */
export function lockFacts(source: LockSource, typeFields: readonly TypeField[], mappings: readonly { field: string; identity: string }[], fields: readonly FieldOfType[]): HiddenFieldFacts {
  return {
    partition: source.partitionField,
    grain: source.grain,
    dateField: dateFieldOf(source.dateField, source.modelType, typeFields, fields).field,
    typeFields,
    mappings,
    keyFields: source.keyFields,
  };
}

/** The locked fields of a Resource, from what catalogue keeps of it. */
export const locksOf = (...args: Parameters<typeof lockFacts>): Map<string, LockReason[]> => lockedFields(lockFacts(...args));

/**
 * The Resource as a User outside its Owner Unit and the Data Team reads it (FR-RC-56): without its Hidden Fields and
 * without whatever names one, its Key Fields, its cluster columns, the warnings of changed fields, the descriptions that
 * changed, the reports and its Notes; the fields it keeps have neither `hidden` nor a lock. `hasHiddenFields` stays, so
 * that query reads the Resource through its visible fields; the web app and Claude show nothing of it.
 */
export function forColleague(detail: ResourceDetail): ResourceDetail {
  const hidden = new Set(detail.fields.filter((field) => field.hidden).map((field) => field.name));
  if (hidden.size === 0) {
    return { ...detail, fields: detail.fields.map((field) => ({ ...field, hidden: null, locked: [] })) };
  }
  const shown = (field: string | null) => field === null || !hidden.has(field);
  return {
    ...detail,
    fields: detail.fields.filter((field) => !field.hidden).map((field) => ({ ...field, hidden: null, locked: [] })),
    visibleFields: detail.fields.length - hidden.size,
    details: { ...detail.details, clusterBy: detail.details.clusterBy.filter(shown) },
    card: {
      ...detail.card,
      keyFields: detail.card.keyFields.filter(shown),
      notes: detail.card.notes.filter((note) => !note.hiddenField),
    },
    changes: detail.changes.filter((change) => shown(change.field)),
    descriptionChanges: detail.descriptionChanges.filter((change) => shown(change.field)),
    reports: detail.reports.filter((report) => shown(report.field)),
  };
}

/** A Note marked when it names one of these Hidden Fields, for the Owner Unit and the Data Team (EC-RC-03). */
export function markNote<T extends Note>(note: T, hidden: ReadonlySet<string>): T {
  return fieldsOfNote(note).some((field) => hidden.has(field)) ? { ...note, hiddenField: true } : note;
}

/**
 * Whether a Log Entry may be shown to a User outside the Owner Unit and the Data Team (TR-SR-52): not when its
 * parameters name a Hidden Field, as `field` or among `fields`, nor when it is about a Note that names one.
 */
export function logShown(params: Readonly<Record<string, string>>, hidden: ReadonlySet<string>, hiddenNotes: ReadonlySet<string>): boolean {
  if (params.field && hidden.has(params.field)) return false;
  if (params.fields && params.fields.split(',').some((field) => hidden.has(field.trim()))) return false;
  if (params.code && hiddenNotes.has(params.code)) return false;
  return true;
}
