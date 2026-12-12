import { type Kysely, type RawBuilder, sql, type Transaction } from 'kysely';
import type { CatalogueDatabase } from './database.js';
import { CONFIRMED, type Fingerprint, fingerprint, withEda } from './fields.js';
import type { Viewer } from './viewer.js';

/**
 * The Confirmation of a Resource in its Collection (FR-MR-08, DEC-PL-33, DEC-PL-36): kept with the Fingerprint of that
 * moment, it lifts the Level to 3 · Confirmed while it holds, and lapses when the Resource leaves the Collection it was
 * made in. Publication is the first one; a published Resource that comes into another Collection gets the next one from
 * its new Owner there, with the Confirmation of its Classifications.
 */

type Database = Kysely<CatalogueDatabase> | Transaction<CatalogueDatabase>;

/** 2 · Described: the Level a Resource drops to when it leaves its Collection, and from which a Confirmation lifts it. */
const DESCRIBED = 2;

/**
 * Whether a Resource came into its Collection with its Publication and waits for its Confirmation there (DEC-PL-36): it
 * is published, its Confirmations all lapsed when it left the Collection they were made in (TR-PL-16), and its
 * Classifications are not confirmed in this one. Until they are, only `.owner` and `.datateam` reach it, its Owner Unit
 * and the Data Team, as before a Publication (DEC-PL-18). A Resource never published waits for its Publication instead,
 * as before.
 *
 * `resource` is the name of the `resources` row in the query: `resources`, or its alias, such as `r`.
 */
export function awaitsConfirmation(resource: string): RawBuilder<boolean> {
  const row = sql.raw(resource);
  return sql<boolean>`(${row}.published_at is not null and ${row}.collection_id is not null
    and exists (select 1 from resource_confirmations lapsed where lapsed.resource_id = ${row}.id and lapsed.lapsed_at is not null)
    and not exists (select 1 from resource_confirmations held where held.resource_id = ${row}.id and held.lapsed_at is null)
    and not exists (select 1 from clearance_confirmations here where here.resource_id = ${row}.id))`;
}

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

/**
 * Confirms a Resource in its new Collection when it came in with its Publication (DEC-PL-36), as part of the
 * Confirmation of its Classifications there: a Confirmation kept in the name of who confirms, `MAT-020` in its Log, and
 * its Level back as a Confirmation brings it, from 2 · Described to 3 · Confirmed, or 4 · Explored while its EDA-Setup is
 * complete (DEC-MR-21), with `RES-002` and the reason `confirmed`. A Resource below 2 · Described keeps its Level, as
 * its maturity allows no more; the Confirmation lifts it once dbt describes it again. Nothing for any other Resource:
 * one published in this Collection keeps its own Confirmation, one never published waits for its Publication.
 */
export async function confirmHere(trx: Database, resourceId: string, viewer: Viewer): Promise<void> {
  const row = await trx
    .selectFrom('resources')
    .select(['id', 'description', 'level', 'explored', 'publishedAt'])
    .where('id', '=', resourceId)
    .where(sql<boolean>`exists (select 1 from resource_confirmations lapsed where lapsed.resource_id = resources.id and lapsed.lapsed_at is not null)`)
    .where(sql<boolean>`not exists (select 1 from resource_confirmations held where held.resource_id = resources.id and held.lapsed_at is null)`)
    .forUpdate()
    .executeTakeFirst();
  if (!row || row.publishedAt === null) return;
  const print = await keepConfirmation(trx, resourceId, row.description, viewer, null);
  await trx.insertInto('resourceLog').values({ resourceId, logId: 'MAT-020', params: { owner: viewer.name, fingerprint: print.structure.slice(0, 12) }, actorId: viewer.id }).execute();
  if (row.level !== DESCRIBED) return;
  const level = withEda(CONFIRMED, row.explored);
  await trx.updateTable('resources').set({ level, updatedAt: new Date() }).where('id', '=', resourceId).execute();
  await trx.insertInto('resourceLog').values({ resourceId, logId: 'RES-002', params: { level: String(level), reason: 'confirmed' }, actorId: null }).execute();
}
