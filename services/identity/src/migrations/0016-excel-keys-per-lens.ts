import { type Kysely, sql } from 'kysely';

/**
 * An Excel key for one Lens and one workbook (DEC-CH-07, TR-PF-07): the Lens it opens, by ID and by its name when the
 * key was made, and the reference of its own address, `/odata/k/{ref}`, so that Excel never sends the key of one
 * workbook for another. A key made before has neither: it is for every Lens, at the address of the Lens, until its end.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await db.schema
    .alterTable('excel_keys')
    .addColumn('lens_id', 'uuid')
    .addColumn('lens_name', 'text', (column) => column.check(sql`char_length(lens_name) between 1 and 200`))
    .addColumn('ref', 'text', (column) => column.unique().check(sql`ref ~ '^[0-9a-f]{12}$'`))
    .execute();
  await sql`alter table excel_keys add constraint excel_keys_lens_and_ref check ((lens_id is null) = (ref is null) and (lens_id is null) = (lens_name is null))`.execute(db);
  await db.schema.createIndex('excel_keys_lens').on('excel_keys').column('lens_id').execute();
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await db.schema.dropIndex('excel_keys_lens').execute();
  await sql`alter table excel_keys drop constraint excel_keys_lens_and_ref`.execute(db);
  await db.schema.alterTable('excel_keys').dropColumn('ref').dropColumn('lens_name').dropColumn('lens_id').execute();
}
