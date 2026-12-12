import { type Kysely, sql, type Transaction } from 'kysely';
import type { CatalogueDatabase } from './database.js';
import { type Fingerprint, fingerprint } from './fields.js';
import type { Viewer } from './viewer.js';

/**
 * The Confirmation of a Resource in its Collection (FR-MR-08, DEC-PL-33): kept with the Fingerprint of that moment, it
 * lifts the Level to 3 · Confirmed while it holds, and lapses when the Resource leaves the Collection it was made in.
 * Publication is the first one; a published Resource that leaves its Collection loses its Publication too, and its new
 * Owner publishes it again in the Collection it goes to (DEC-PL-44).
 */

type Database = Kysely<CatalogueDatabase> | Transaction<CatalogueDatabase>;

/**
 * Keeps a Confirmation of a Resource by who confirms it, with the Fingerprint of this moment and the fields it has now
 * (FR-MR-08), and the declaration they ticked, if any (DEC-MR-17).
 */
export async function keepConfirmation(trx: Database, resourceId: string, description: string, viewer: Viewer, declaration: string | null): Promise<Fingerprint> {
  const fields = await trx.selectFrom('resourceFields').select(['name', 'position', 'dataType', 'description']).where('resourceId', '=', resourceId).orderBy(sql`position nulls last`).execute();
  const code = (await trx.selectFrom('resourceFingerprints').select('code').where('resourceId', '=', resourceId).orderBy('id', 'desc').limit(1).executeTakeFirst())?.code ?? null;
  const print = fingerprint(description, fields, code);
  await trx
    .insertInto('resourceConfirmations')
    .values({ resourceId, ownerId: viewer.id, ownerName: viewer.name, ...print, fields: JSON.stringify(fields.map(({ name, dataType }) => ({ name, dataType }))), declaration })
    .execute();
  return print;
}
