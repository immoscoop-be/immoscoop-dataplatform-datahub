import type { GrantForm } from '@datahub/contracts/clearance';
import type { Field, FieldGets } from './catalogue.js';
import { MASK_EXAMPLES } from './clearance.js';

/**
 * The tab Columns of a Resource for a colleague, once Clearance started for its Collection (FR-PL-33, DEC-UX-451): the
 * fields they get, each in its form, and the line above the table that counts them by form.
 */

const FORMS: readonly GrantForm[] = ['view', 'masked', 'hashed'];

/** How many of the fields come in each form, in the order as is, masked, hashed; a form none comes in is left out. */
export function formCounts(fields: readonly Field[]): { form: GrantForm; count: number }[] {
  return FORMS.map((form) => ({ form, count: fields.filter((field) => field.gets?.form === form).length })).filter((one) => one.count > 0);
}

/** How a masked value of the field looks, as its Classification masks it (FR-PL-31); null for a field not masked. */
export const maskExample = (gets: FieldGets): string | null => (gets.form === 'masked' ? MASK_EXAMPLES[gets.mask ?? 'everything'] : null);
