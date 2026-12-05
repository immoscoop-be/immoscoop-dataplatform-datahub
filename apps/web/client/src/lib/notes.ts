import type { ProbeKey } from '@datahub/contracts/eda';
import type { NoteOrigin } from '@datahub/contracts/notes';
import { dateFieldOf } from '@datahub/contracts/reliable';
import type { FilterField } from '@datahub/contracts/row-filter';
import { t } from '@datahub/ui/foundations/texts.svelte.js';
import type { ResourceDetail } from './catalogue.js';
import { PROBE_TEXTS } from './eda.js';
import { edaCellPath, edaTabPath } from './routes.js';

/**
 * The fields of a Resource as the Row filter and the Notes take them (DEC-RC-44): every field in its order, with its data
 * type, its Business Description or else its description from dbt, and its Date Field marked (FR-RC-32).
 */
export function filterFieldsOf(resource: Pick<ResourceDetail, 'fields' | 'card' | 'details'>): FilterField[] {
  const dateField = dateFieldOf(resource.card.dateField, resource.details.modelType, resource.details.typeFields ?? [], resource.fields).field;
  return resource.fields.map((field) => {
    const description = field.businessDescription || field.description;
    return { name: field.name, type: field.dataType ?? '', ...(description ? { description } : {}), ...(field.name === dateField ? { dateField: true } : {}) };
  });
}

/** The name of an EDA-Probe in the language of the User, as the Notes name where they came from. */
export const probeName = (probe: ProbeKey): string => (PROBE_TEXTS[probe] ? t(PROBE_TEXTS[probe]) : probe);

/** Where the result of the EDA a Note came from opens: its cell, or the tab EDA for the table as a whole. */
export function originPath(resourceId: string, origin: Extract<NoteOrigin, { kind: 'eda' }>): string {
  return origin.field ? edaCellPath(resourceId, origin.probe, origin.field) : edaTabPath(resourceId);
}
