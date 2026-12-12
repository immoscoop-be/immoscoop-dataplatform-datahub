import type { Form } from '@datahub/contracts/clearance';
import type { FilterField } from '@datahub/contracts/row-filter';
import { type ReadPart, sentenceParts } from '@datahub/ui/components/rowFilter.js';
import { t, tParts } from '@datahub/ui/foundations/texts.svelte.js';
import type { Field, FieldGets, FormOnRows } from './catalogue.js';
import { MASK_EXAMPLES } from './clearance.js';
import { formSaid } from './sources.js';

/**
 * The tab Columns of a Resource for a colleague, once Clearance started for its Collection (FR-PL-33, DEC-UX-451): the
 * fields they get, each in its form, and the line above the table that counts them by form. A field whose form differs
 * per row, or that comes only in totals, says so in the words of Test, and its hover which rows give which form
 * (DEC-UX-465).
 */

type Listed = FieldGets['form'];
const FORMS: readonly Listed[] = ['view', 'masked', 'hashed', 'rows', 'totals'];

/** How many of the fields come in each form, in the order as is, masked, hashed, differs per row, in totals; a form none comes in is left out. */
export function formCounts(fields: readonly Field[]): { form: Listed; count: number }[] {
  return FORMS.map((form) => ({ form, count: fields.filter((field) => field.gets?.form === form).length })).filter((one) => one.count > 0);
}

/** How a masked value of the field looks, as its Classification masks it (FR-PL-31); null for a field not masked. */
export const maskExample = (gets: FieldGets): string | null => (gets.form === 'masked' ? MASK_EXAMPLES[gets.mask ?? 'everything'] : null);

/** A piece of a line of the hover: words, the name of a field, a word in bold, a symbol, or the name of a Clearance. */
export type TipPart = ReadPart | { readonly clearance: string };

/** One line of the hover of a field that differs per row or comes in totals: its form, in words, and how a masked value looks. */
export interface RowsLine {
  form: Form;
  parts: TipPart[];
  example: string | null;
}

const ROWS = '\u0003rows';
const capital = (word: string): string => word.charAt(0).toLocaleUpperCase() + word.slice(1);

/** The rows of a part in words: the rows where its conditions hold, every other row, or some rows. */
function rowsSaid(on: FormOnRows['on'], fields: readonly FilterField[]): ReadPart[] {
  if (on === 'other') return [{ text: t('resource.columns.yours.other') }];
  if (on === 'some') return [{ text: t('resource.columns.yours.some') }];
  return sentenceParts(on, fields);
}

/** A sentence of `tParts`, its rows and its Clearance put in their place. */
function placed(parts: readonly ({ text: string } | { name: string })[], rows: readonly ReadPart[]): TipPart[] {
  return parts.flatMap((part): TipPart[] => ('name' in part ? (part.name === ROWS ? [...rows] : [{ clearance: part.name }]) : [part]));
}

/**
 * Which rows give the field which form, line by line, for its hover (DEC-UX-465): "Masked on the rows where region is
 * Flanders, through credit-leads.externals", "Not on every other row"; for a field in totals, each line in totals as
 * Test says it, "Only in totals of at least 5 rows, through credit-leads.marketing".
 */
export function rowsLines(gets: FieldGets, fields: readonly FilterField[]): RowsLine[] {
  return (gets.rows ?? []).map((part) => {
    const example = part.form === 'masked' ? MASK_EXAMPLES[gets.mask ?? 'everything'] : null;
    if (gets.form === 'totals') {
      return { form: part.form, parts: placed(tParts('clearance.test.totals', { k: part.k ?? 0 }, { clearance: part.by ?? '' }), []), example };
    }
    const rows = rowsSaid(part.on, fields);
    if (part.form === 'none') {
      const key = part.by ? 'resource.columns.yours.notBy' : 'resource.columns.yours.not';
      return { form: part.form, parts: placed(tParts(key, {}, { rows: ROWS, ...(part.by ? { clearance: part.by } : {}) }), rows), example };
    }
    return { form: part.form, parts: placed(tParts('resource.columns.yours.on', { form: capital(formSaid(part.form)) }, { rows: ROWS, clearance: part.by ?? '' }), rows), example };
  });
}
