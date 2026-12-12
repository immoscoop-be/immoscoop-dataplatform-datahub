import { type FieldSight, type Form, formOn, type GrantForm, type MaskPattern, PERSONAL_DATA, type Sight } from '@datahub/contracts/clearance';
import { fieldsOfNote } from '@datahub/contracts/notes';
import type { Condition } from '@datahub/contracts/row-filter';
import { type ClassificationLook, isPseudoColumn, seenRows, standsOn, worstForm } from '@datahub/contracts/source-cte';
import type { ResourceDetail } from './resources.js';

/**
 * A Resource as a colleague reads it once Clearance started for its Collection (FR-PL-33, TR-PL-22): only the fields
 * their Clearances give them, each with the form they get it in, and nothing that names any other field. The Owner Unit
 * and the Data Team read it as before; before Clearance started, a colleague reads it as `forColleague` gives it.
 */

/**
 * Which rows give a field which form, where its form differs per row or where it comes only in totals (DEC-UX-465): the
 * rows of a Row filter, every other row, or some rows, where the conditions name a field the colleague does not get, so
 * that its name never leaves catalogue (DEC-PL-20).
 */
export interface FormOnRows {
  /** The conditions joined by and; `other`, every row none of the others names; `some`, rows not named. */
  on: readonly Condition[] | 'other' | 'some';
  form: Form;
  /** The Clearance that decides it; null where no line gives the field there. */
  by: string | null;
  /** In totals: the smallest group of the line. */
  k?: number;
}

/**
 * The form a colleague gets a field in, and how it looks (FR-PL-33): as is, masked or hashed on every row they see;
 * `rows` where it differs per row, and `totals` where it comes only in totals, the words of Test (DEC-UX-465).
 */
export interface FieldGets {
  form: GrantForm | 'rows' | 'totals';
  /** Of a personal Classification: the fixed `personal-data`, or one its Owner made personal. */
  personal: boolean;
  /** How a masked value looks, as its Classification masks it; null for a field not masked on any row. */
  mask: MaskPattern | null;
  /** For `rows` and `totals`: which rows give which form, for its hover. */
  rows?: FormOnRows[];
}

const GRANT_FORMS: readonly string[] = ['view', 'masked', 'hashed'];
const isGrantForm = (form: string): form is GrantForm => GRANT_FORMS.includes(form);

/**
 * The form of a field on the rows its runner sees, part by part (DEC-UX-465): on the rows of each Row filter of its
 * rules, the most closed form it may have there, and on every other row the form of its rules without one. A Row filter
 * none of whose rows they see is left out; every other row is left out where each set of rows they see is one of a Row
 * filter of the field. A field whose rules have no Row filter has one form on every row.
 */
function partsOf(field: FieldSight, sight: Sight): FormOnRows[] {
  const sets = new Map<string, readonly Condition[]>();
  for (const rule of field.rules) if (rule.rows.length > 0) sets.set(JSON.stringify(rule.rows), rule.rows);
  if (sets.size === 0) {
    const fixed = formOn(field, () => true);
    return [{ on: [], form: fixed.form, by: fixed.by }];
  }
  const seen = seenRows(sight);
  const parts: FormOnRows[] = [...sets.values()]
    .filter((rows) => seen.length === 0 || seen.some((given) => standsOn(given, rows) !== 'never'))
    .map((rows) => ({ on: rows, ...worstForm(field, rows) }));
  const covered = seen.length > 0 && seen.every((given) => [...sets.values()].some((rows) => standsOn(given, rows) === 'always'));
  if (!covered) parts.push({ on: 'other', ...formOn(field, (rows) => rows.length === 0) });
  return parts;
}

/**
 * The form of each field the Sight gives, as the tab Columns of a colleague lists it (DEC-UX-451, DEC-UX-465): as is,
 * masked or hashed where it has that form on every row they see; `rows` where its form differs per row and some row
 * gives it in a form; `totals` where it comes in no form row by row but a line in totals lists it. A field that comes
 * nowhere is not given, nor is one Not Offered, which has no rule at all. Which rows give which form names only fields
 * given, else says "some rows" (DEC-PL-20).
 */
export function formsOf(sight: Sight, looks: readonly (ClassificationLook & { personal: boolean })[]): Map<string, FieldGets> {
  const looked = new Map(looks.map((look) => [look.name, look]));
  const found = new Map<string, { form: FieldGets['form']; rows?: FormOnRows[] }>();
  for (const field of sight.fields) {
    if (field.rules.length === 0) continue;
    const parts = partsOf(field, sight);
    const forms = new Set(parts.map((part) => part.form));
    const [only] = forms;
    if (forms.size === 1 && only !== undefined && isGrantForm(only)) {
      found.set(field.field, { form: only });
    } else if (parts.some((part) => isGrantForm(part.form))) {
      found.set(field.field, { form: 'rows', rows: parts });
    } else {
      const lines = sight.totals.filter((line) => [...line.groupBy, ...line.measures.map((one) => one.field), ...line.filterOn].includes(field.field));
      if (lines.length > 0) found.set(field.field, { form: 'totals', rows: lines.map((line) => ({ on: line.rows, form: 'totals', by: line.by, k: line.k })) });
    }
  }
  const named = (on: FormOnRows['on']): FormOnRows['on'] => (typeof on === 'string' || on.every((condition) => found.has(condition.field)) ? on : 'some');
  const forms = new Map<string, FieldGets>();
  for (const field of sight.fields) {
    const one = found.get(field.field);
    if (!one) continue;
    const look = field.classification === null ? undefined : looked.get(field.classification);
    const masked = one.form === 'masked' || (one.rows ?? []).some((part) => part.form === 'masked');
    forms.set(field.field, {
      form: one.form,
      personal: look ? look.personal : field.classification === PERSONAL_DATA,
      mask: masked ? (look?.mask ?? 'everything') : null,
      ...(one.rows ? { rows: one.rows.map((part) => ({ ...part, on: named(part.on) })) } : {}),
    });
  }
  return forms;
}

/**
 * The Resource with only the fields its colleague gets, each with its form, and `cleared` set (FR-PL-33): also one that
 * differs per row or comes only in totals, which the tab Columns lists with its form (DEC-UX-465). Whatever names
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
