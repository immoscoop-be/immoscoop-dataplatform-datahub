import { fullName } from '@datahub/contracts/clearance';
import { lockedFields } from '@datahub/contracts/hidden-fields';
import type { TypeRole } from '@datahub/contracts/model-types';
import { dateFieldOf } from '@datahub/contracts/reliable';
import { type Kysely, sql } from 'kysely';

/** View on every row and field of every Resource: what `.owner`, `.datateam` and `company` start with. */
const EVERYTHING = JSON.stringify([{ kind: 'grant', resources: { every: true }, rows: [], fields: { every: true }, form: 'view' }]);

/**
 * Clearance starts in every Collection at once, with every field `common` (DEC-PL-32), so that colleagues see what they
 * see today. For every Collection not dissolved, Data Hub:
 *
 * - makes what every Collection has, where it is missing, as the first read of its Clearances does: the fixed pair of
 *   Classifications, `common` and `personal-data`, and `.owner` and `.datateam` (DEC-PL-17, DEC-PL-19);
 * - labels every field of its Resources not withdrawn that nobody labelled yet: `common`, but a field hidden today Not
 *   Offered, as the Hidden Field becomes Not Offered (DEC-PL-20), unless the Resource stands on it (DEC-RC-47);
 * - confirms every such Resource not confirmed yet itself, with `RES-029` in its Log;
 * - starts Clearance, with `COL-026` in its Log, Data Hub its actor;
 * - gives a public Collection without a Clearance of its own `company`, held by All Users and granting view on every
 *   field offered, as the start of one Collection does (DEC-PL-25, OP-PL-04), with `COL-016`;
 * - keeps private and public in step with its Clearances, as every change of them does from now on (DEC-PL-14): public
 *   while a Clearance for people is held by All Users, else private, with `COL-004` when that changes.
 *
 * `clearance_confirmations.confirmed_by` may be null from now on: Data Hub has no Google ID.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`alter table clearance_confirmations alter column confirmed_by drop not null`.execute(db);

  // The rows come back with their names in camelCase (CamelCasePlugin).
  const collections = await sql<{ id: string; name: string; visibility: string; clearanceStartedAt: Date | null }>`
    select id, name, visibility, clearance_started_at from collections where dissolved_at is null order by created_at for update`.execute(db);
  for (const collection of collections.rows) {
    const log = async (logId: string, params: Record<string, string>) =>
      sql`insert into collection_log (collection_id, log_id, params) values (${collection.id}, ${logId}, ${JSON.stringify({ ...params, actor: 'Data Hub' })}::jsonb)`.execute(db);

    await sql`insert into classifications (collection_id, name, personal) values (${collection.id}, 'common', false), (${collection.id}, 'personal-data', true)
      on conflict (collection_id, name) do nothing`.execute(db);
    for (const automatic of ['owner', 'datateam']) {
      await sql`insert into clearances (collection_id, name, automatic, lines)
        select ${collection.id}, ${automatic}, ${automatic}, ${EVERYTHING}::jsonb
        where not exists (select 1 from clearances where collection_id = ${collection.id} and automatic = ${automatic} and deleted_at is null)`.execute(db);
    }

    const resources = await sql<{
      id: string;
      partitionField: string | null;
      grain: string[];
      modelType: string | null;
      dateField: string | null;
      keyFields: string[];
      confirmed: boolean;
    }>`select id, partition_field, grain, model_type, date_field, key_fields,
        exists (select 1 from clearance_confirmations where resource_id = resources.id) as confirmed
      from resources where collection_id = ${collection.id} and withdrawn_at is null order by id`.execute(db);
    for (const resource of resources.rows) {
      const fields = (await sql<{ name: string; dataType: string | null }>`select name, data_type from resource_fields where resource_id = ${resource.id}`.execute(db)).rows;
      const labelled = new Set((await sql<{ field: string }>`select field from field_classifications where resource_id = ${resource.id}`.execute(db)).rows.map((row) => row.field));
      const hidden = new Set((await sql<{ field: string }>`select field from hidden_fields where resource_id = ${resource.id}`.execute(db)).rows.map((row) => row.field));
      const typeFields = (await sql<{ field: string; role: TypeRole }>`select field, role from resource_type_fields where resource_id = ${resource.id}`.execute(db)).rows;
      const mappings = (await sql<{ field: string; identity: string }>`select field, identity from resource_mappings where resource_id = ${resource.id}`.execute(db)).rows;
      const dateField = dateFieldOf(resource.dateField, resource.modelType as never, typeFields, fields).field;
      const locked = lockedFields({ partition: resource.partitionField, grain: resource.grain, dateField, typeFields, mappings, keyFields: resource.keyFields });
      const open = fields.map((field) => field.name).filter((name) => !labelled.has(name));
      const notOffered = open.filter((name) => hidden.has(name) && !locked.has(name));
      const common = open.filter((name) => !notOffered.includes(name));
      if (common.length > 0) {
        await sql`insert into field_classifications (resource_id, field, classification) select ${resource.id}, unnest(${common}::text[]), 'common'`.execute(db);
      }
      if (notOffered.length > 0) {
        await sql`insert into field_classifications (resource_id, field, classification) select ${resource.id}, unnest(${notOffered}::text[]), null`.execute(db);
      }
      if (!resource.confirmed) {
        await sql`insert into clearance_confirmations (resource_id, confirmed_by, confirmed_by_name) values (${resource.id}, null, 'Data Hub')`.execute(db);
        await sql`insert into resource_log (resource_id, log_id, params) values (${resource.id}, 'RES-029', ${JSON.stringify({ actor: 'Data Hub' })}::jsonb)`.execute(db);
      }
    }

    if (collection.clearanceStartedAt !== null) continue;
    await sql`update collections set clearance_started_at = now() where id = ${collection.id}`.execute(db);
    await log('COL-026', {});
    const own = await sql<{ name: string; forApplications: boolean; holders: unknown[] }>`
      select name, for_applications, holders from clearances where collection_id = ${collection.id} and automatic is null and deleted_at is null`.execute(db);
    if (collection.visibility === 'public' && own.rows.length === 0) {
      // Without a Clearance of its own, the name company is free: a deleted one leaves its name.
      await sql`insert into clearances (collection_id, name, description, holders, lines, updated_by_name)
        values (${collection.id}, 'company', 'What colleagues saw before Clearance: every field offered, as it is. Made by Data Hub when Clearance started.',
          ${JSON.stringify([{ allUsers: true }])}::jsonb, ${EVERYTHING}::jsonb, 'Data Hub')`.execute(db);
      await log('COL-016', { clearance: fullName(collection.name, 'company') });
      continue;
    }
    const allUsers = own.rows.some((row) => !row.forApplications && row.holders.some((holder) => typeof holder === 'object' && holder !== null && 'allUsers' in holder));
    const visibility = allUsers ? 'public' : 'private';
    if (visibility !== collection.visibility) {
      await sql`update collections set visibility = ${visibility} where id = ${collection.id}`.execute(db);
      await log('COL-004', { visibility });
    }
  }
}

/**
 * Back to the start per Collection: what Data Hub confirmed is not confirmed, and a Collection it started has not
 * started. The labels, the Clearances it made and private and public stay, as an Owner could have chosen them, and the
 * Log, which is append-only, keeps what happened.
 */
export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`update collections set clearance_started_at = null
    where id in (select collection_id from collection_log where log_id = 'COL-026' and actor_id is null)`.execute(db);
  await sql`delete from clearance_confirmations where confirmed_by is null`.execute(db);
  await sql`alter table clearance_confirmations alter column confirmed_by set not null`.execute(db);
}
