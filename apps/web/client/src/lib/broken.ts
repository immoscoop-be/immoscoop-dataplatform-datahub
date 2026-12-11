import { t } from '@datahub/ui/foundations/texts.svelte.js';
import { formWord } from './clearance.js';
import type { Missing } from './query.js';

/**
 * A query Broken for whoever runs it alone: a Source CTE asks a field in a form their Clearances do not give now, said
 * with the form they get, never which Clearance (FR-SR-83); null for anything else.
 */
export function clearanceShort(missing: Missing | null): string | null {
  if (!missing?.clearance) return null;
  const { resource, asked, gets } = missing.clearance;
  return t('query.broken.clearance', { field: missing.name, name: resource.displayName, asked: formWord(asked ?? 'view'), gets: formWord(gets ?? 'none') });
}

/**
 * What a Broken query misses, as its callout names it (FR-SR-53, DEC-UX-160): a table by the Resource it is the
 * table of, when the query reads it; a column as BigQuery names it, which does not say of which Resource.
 */
export function missingOfQuery(missing: Missing | null, resources: readonly { key?: string; displayName: string }[]): string | null {
  if (!missing) return null;
  const resource = missing.kind === 'table' ? resources.find((one) => one.key !== undefined && one.key === missing.name.toLowerCase()) : undefined;
  return resource ? t('query.broken.resource', { name: resource.displayName }) : missingText(missing);
}

/** What a Broken Lens misses, as people read it in its callout: the table or the column (FR-LE-17). */
export function missingText(missing: Missing | null): string | null {
  if (!missing) return null;
  return t(missing.kind === 'table' ? 'lens.broken.table' : 'lens.broken.column', { name: missing.name });
}

/**
 * A Broken Lens or query that reads a Hidden Field: the field, who hid it, Data Hub for a field that arrived hidden,
 * and the day, so that its callout says it was hidden rather than gone (TR-SR-54); null for anything else.
 */
export function hiddenMissing(missing: Missing | null): { name: string; by: string; at: string } | null {
  if (!missing?.hidden) return null;
  return { name: missing.name, by: missing.hidden.by ?? 'Data Hub', at: missing.hidden.at.slice(0, 10) };
}

/** What the red dot of a Broken Lens or query says on hover, wherever it is listed (DEC-UX-81). */
export function brokenText(missing: Missing | null): string | null {
  const hidden = hiddenMissing(missing);
  if (hidden) return t('lens.broken.hover.hidden', { name: hidden.name });
  const what = missingText(missing);
  return what === null ? null : t('lens.broken.hover', { missing: what });
}
