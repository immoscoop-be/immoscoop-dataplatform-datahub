import { type GrantForm, type MaskPattern, PERSONAL_DATA, type Sight } from '@datahub/contracts/clearance';
import { fieldsOfNote } from '@datahub/contracts/notes';
import { type ClassificationLook, formOnEveryRow, isPseudoColumn } from '@datahub/contracts/source-cte';
import type { ResourceDetail } from './resources.js';

/**
 * A Resource as a colleague reads it once Clearance started for its Collection (FR-PL-33, TR-PL-22): only the fields
 * their Clearances give them, each with the form they get it in, and nothing that names any other field. The Owner Unit
 * and the Data Team read it as before; before Clearance started, a colleague reads it as `forColleague` gives it.
 */

/** The form a colleague gets a field in, on every row they see, and how it looks (FR-PL-33). */
export interface FieldGets {
  form: GrantForm;
  /** Of a personal Classification: the fixed `personal-data`, or one its Owner made personal. */
  personal: boolean;
  /** How a masked value looks, as its Classification masks it; null for a field not masked. */
  mask: MaskPattern | null;
}

const GRANT_FORMS: readonly string[] = ['view', 'masked', 'hashed'];
const isGrantForm = (form: string): form is GrantForm => GRANT_FORMS.includes(form);

/**
 * The form of each field the Sight gives on every row its runner sees, as the line of a Resource on the query page tells
 * it for a query without a Filter (DEC-UX-451, FR-SR-80): as is, masked or hashed. A field that comes in none of them on
 * some row they see, or only in totals, is not given (OP-UX-180); nor is one Not Offered, which has no rule at all.
 */
export function formsOf(sight: Sight, looks: readonly (ClassificationLook & { personal: boolean })[]): Map<string, FieldGets> {
  const looked = new Map(looks.map((look) => [look.name, look]));
  const forms = new Map<string, FieldGets>();
  for (const field of sight.fields) {
    if (field.rules.length === 0) continue;
    const { form } = formOnEveryRow(field, [], sight);
    if (!isGrantForm(form)) continue;
    const look = field.classification === null ? undefined : looked.get(field.classification);
    forms.set(field.field, {
      form,
      personal: look ? look.personal : field.classification === PERSONAL_DATA,
      mask: form === 'masked' ? (look?.mask ?? 'everything') : null,
    });
  }
  return forms;
}

/**
 * The Resource with only the fields its colleague gets, each with its form, and `cleared` set (FR-PL-33). Whatever names
 * another field goes, so that its name never leaves catalogue (DEC-PL-20): its partition, cluster columns, Grain,
 * fields of its model type, mappings, Date Field and Key Fields, its Notes on it, the changes and reports about it, and
 * the Key Fields the Owner Journey still asks a description of. A Resource given as `forColleague` gave it keeps its
 * Hidden Fields out as well.
 */
export function forCleared(detail: ResourceDetail, sight: Sight, looks: readonly (ClassificationLook & { personal: boolean })[]): ResourceDetail {
  const forms = formsOf(sight, looks);
  const given = (field: string | null): boolean => field === null || forms.has(field);
  const fields = detail.fields.flatMap((field) => {
    const gets = forms.get(field.name);
    return gets ? [{ ...field, gets }] : [];
  });
  return {
    ...detail,
    cleared: true,
    fields,
    visibleFields: fields.length,
    details: {
      ...detail.details,
      // A pseudo-column of the partitioning names no field, and is passed on as it is whatever the Clearance (DEC-SR-59 (3)).
      partition: detail.details.partition && (given(detail.details.partition.field) || isPseudoColumn(detail.details.partition.field)) ? detail.details.partition : null,
      clusterBy: detail.details.clusterBy.filter(given),
      grain: detail.details.grain.filter(given),
      typeFields: detail.details.typeFields.filter((one) => given(one.field)),
      mappings: detail.details.mappings.filter((one) => given(one.field)).map((one) => (given(one.subject) ? one : { ...one, subject: null })),
    },
    typeState: {
      missing: detail.typeState.missing.filter((one) => one.kind !== 'unmarked' || given(one.field)),
      gone: detail.typeState.gone,
    },
    card: {
      ...detail.card,
      dateField: given(detail.card.dateField) ? detail.card.dateField : null,
      keyFields: detail.card.keyFields.filter(given),
      notes: detail.card.notes.filter((note) => fieldsOfNote(note).every(given)),
    },
    changes: detail.changes.filter((change) => given(change.field)),
    descriptionChanges: detail.descriptionChanges.filter((change) => given(change.field)),
    reports: detail.reports.filter((report) => given(report.field)),
    journey: { ...detail.journey, steps: detail.journey.steps.map((step) => ({ ...step, fieldsMissing: step.fieldsMissing.filter(given) })) },
  };
}
