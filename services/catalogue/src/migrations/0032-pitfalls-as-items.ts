import { type Kysely, sql } from 'kysely';

/**
 * Pitfalls become items, one at a time, as Known Gaps are, each with who added it and when (DEC-RC-36, FR-RC-36). The
 * text of before becomes one item, as written and not split, added by whoever last wrote it, on that day, as the Log of
 * the Resource says (`RES-005` for its pitfalls); without such an entry, without anyone who added it. A Known Gap and a
 * pitfall recorded from a result of the EDA keep where they came from, the EDA-Probe and the field or null for the
 * table, and whether they are an issue, which only a Known Gap or pitfall from the EDA can be (DEC-ED-38, DEC-ED-40).
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await db.schema
    .createTable('pitfalls')
    .addColumn('id', 'bigint', (column) => column.primaryKey().generatedAlwaysAsIdentity())
    .addColumn('resource_id', 'uuid', (column) => column.notNull().references('resources.id').onDelete('cascade'))
    .addColumn('text', 'text', (column) => column.notNull().check(sql`char_length(text) between 1 and 2000`))
    // The fixed Google ID and the name of whoever added it, and when; null when the Log does not say.
    .addColumn('added_by', 'text')
    .addColumn('added_by_name', 'text')
    .addColumn('added_at', 'timestamptz')
    .addColumn('eda', 'jsonb')
    .addColumn('issue', 'boolean', (column) => column.notNull().defaultTo(false))
    .execute();
  await db.schema.createIndex('pitfalls_of_resource').on('pitfalls').columns(['resource_id', 'id']).execute();
  await db.schema.alterTable('known_gaps').addColumn('eda', 'jsonb').execute();
  await db.schema.alterTable('known_gaps').addColumn('issue', 'boolean', (column) => column.notNull().defaultTo(false)).execute();
  for (const table of ['pitfalls', 'known_gaps']) {
    await sql`alter table ${sql.table(table)} add constraint ${sql.id(`${table}_eda_object`)} check (eda is null or jsonb_typeof(eda) = 'object')`.execute(db);
    await sql`alter table ${sql.table(table)} add constraint ${sql.id(`${table}_issue_from_eda`)} check (not issue or eda is not null)`.execute(db);
  }
  await sql`
    insert into pitfalls (resource_id, text, added_by, added_by_name, added_at)
    select resource.id, btrim(resource.pitfalls, E' \\t\\r\\n'), written.actor_id, written.params ->> 'actor', written.at
    from resources resource
    left join lateral (
      select entry.actor_id, entry.params, entry.at from resource_log entry
      where entry.resource_id = resource.id and entry.log_id = 'RES-005' and entry.params ->> 'field' = 'pitfalls'
      order by entry.id desc limit 1
    ) written on true
    where btrim(resource.pitfalls, E' \\t\\r\\n') <> ''
    order by resource.id`.execute(db);
  await db.schema.alterTable('resources').dropColumn('pitfalls').execute();
}

/**
 * The pitfalls of a Resource back as one text, its items joined by a blank line in their order, cut at the 2000
 * characters the text had; where they came from in the EDA, and whether they were an issue, go.
 */
export async function down(db: Kysely<unknown>): Promise<void> {
  await db.schema
    .alterTable('resources')
    .addColumn('pitfalls', 'text', (column) => column.notNull().defaultTo('').check(sql`char_length(pitfalls) <= 2000`))
    .execute();
  await sql`
    update resources resource set pitfalls = left(items.text, 2000)
    from (select resource_id, string_agg(text, E'\n\n' order by id) as text from pitfalls group by resource_id) items
    where items.resource_id = resource.id`.execute(db);
  await db.schema.dropTable('pitfalls').execute();
  await db.schema.alterTable('known_gaps').dropColumn('eda').dropColumn('issue').execute();
}
