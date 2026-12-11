import { lockedFields } from '@datahub/contracts/hidden-fields';
import type { TypeRole } from '@datahub/contracts/model-types';
import { dateFieldOf } from '@datahub/contracts/reliable';
import { type Kysely, sql } from 'kysely';

/**
 * Hidden Fields (DEC-RC-46, TR-SR-52): per Resource and field, who hid it, or Data Hub, and when; a field without a row
 * is visible to colleagues.
 *
 * The move changes nothing for a colleague (DEC-RC-48): a published Resource keeps every field visible; one not
 * published yet keeps its Key Fields and the fields it stands on visible (DEC-RC-47) and gets a row by Data Hub for
 * every other field. Its Log says so, once per Resource, with `RES-025`.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await db.schema
    .createTable('hidden_fields')
    .addColumn('resource_id', 'uuid', (column) => column.notNull().references('resources.id'))
    .addColumn('field', 'text', (column) => column.notNull())
    // The fixed Google ID and name of who hid it; both null when Data Hub did.
    .addColumn('hidden_by', 'text')
    .addColumn('hidden_by_name', 'text')
    .addColumn('hidden_at', 'timestamptz', (column) => column.notNull().defaultTo(sql`now()`))
    .addPrimaryKeyConstraint('hidden_fields_pkey', ['resource_id', 'field'])
    .execute();

  // The rows come back with their names in camelCase (CamelCasePlugin).
  const unpublished = await sql<{
    id: string;
    partitionField: string | null;
    grain: string[];
    modelType: string | null;
    dateField: string | null;
    keyFields: string[];
  }>`select id, partition_field, grain, model_type, date_field, key_fields from resources where published_at is null`.execute(db);
  for (const resource of unpublished.rows) {
    const fields = (await sql<{ name: string; dataType: string | null }>`select name, data_type from resource_fields where resource_id = ${resource.id}`.execute(db)).rows;
    if (fields.length === 0) continue;
    const typeFields = (await sql<{ field: string; role: TypeRole }>`select field, role from resource_type_fields where resource_id = ${resource.id}`.execute(db)).rows;
    const mappings = (await sql<{ field: string; identity: string }>`select field, identity from resource_mappings where resource_id = ${resource.id}`.execute(db)).rows;
    const dateField = dateFieldOf(resource.dateField, resource.modelType as never, typeFields, fields).field;
    const locked = lockedFields({ partition: resource.partitionField, grain: resource.grain, dateField, typeFields, mappings, keyFields: resource.keyFields });
    const hidden = fields.map((field) => field.name).filter((name) => !locked.has(name));
    if (hidden.length === 0) continue;
    await sql`insert into hidden_fields (resource_id, field) select ${resource.id}, unnest(${hidden}::text[])`.execute(db);
    const params = { actor: 'Data Hub', fields: hidden.join(', '), reason: 'move' };
    await sql`insert into resource_log (resource_id, log_id, params) values (${resource.id}, 'RES-025', ${JSON.stringify(params)}::jsonb)`.execute(db);
  }
}

/** Every field is visible again; the Log is append-only, so its entries about Hidden Fields stay, as what happened. */
export async function down(db: Kysely<unknown>): Promise<void> {
  await db.schema.dropTable('hidden_fields').execute();
}
