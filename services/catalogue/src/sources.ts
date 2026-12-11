import { COMMON, type FieldSight, type Sight } from '@datahub/contracts/clearance';
import type { ClassificationLook } from '@datahub/contracts/source-cte';
import type { Kysely } from 'kysely';
import type { CatalogueDatabase } from './database.js';

/**
 * What query needs to write the Source CTE of a Resource for one runner (TR-SR-56): kept apart from the pages of
 * Clearance, which keep their own module.
 */
export interface Sources {
  /**
   * How each Classification of a Collection masks and hashes (DEC-PL-19), and whether it is personal data, which the
   * line of a Resource in a query asks a form of (FR-SR-80); empty for a Collection without any yet.
   */
  looks(collectionId: string): Promise<(ClassificationLook & { personal: boolean })[]>;
}

export function createSources(db: Kysely<CatalogueDatabase>): Sources {
  return {
    async looks(collectionId) {
      const rows = await db.selectFrom('classifications').select(['name', 'mask', 'hash', 'personal']).where('collectionId', '=', collectionId).orderBy('name').execute();
      return rows.map(({ name, mask, hash, personal }) => ({ name, mask, hash, personal }));
    },
  };
}

/** Who a rule of the Sight before Clearance comes from: no Clearance, what a colleague sees today (DEC-SR-56). */
export const BEFORE_CLEARANCE = 'before-clearance';

/**
 * The Sight of a Resource whose Collection has no Clearance yet (DEC-SR-56): every field it offers as it is, on every
 * row. Every field is `common` then (DEC-PL-32). The fields left out are Not Offered, as a Hidden Field is to whoever is
 * outside its Owner Unit and the Data Team.
 */
export function sightBefore(resource: string, fields: readonly string[]): Sight {
  return {
    resource,
    fields: fields.map((field): FieldSight => ({ field, classification: COMMON, rules: [{ kind: 'grant', rows: [], form: 'view', by: BEFORE_CLEARANCE }] })),
    totals: [],
  };
}

/** The Sight without the fields Not Offered to its runner: the names of those never leave catalogue (DEC-PL-20). */
export const offered = (sight: Sight): Sight => ({ ...sight, fields: sight.fields.filter((field) => field.rules.length > 0) });
