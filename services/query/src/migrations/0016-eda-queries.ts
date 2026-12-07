import { type Kysely, sql } from 'kysely';

/**
 * The queries behind an EDA (DEC-ED-43, DEC-ED-44, TR-ED-13): one Project per EDA, by the Resource it explores
 * (`projects.eda_of`, its ID in catalogue), one live Project at most per Resource; and in it the query of each EDA-Probe,
 * field and finding opened, once (`queries.eda_key`), keeping where it came from (`queries.from_eda`, an `EdaOrigin`).
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await db.schema.alterTable('projects').addColumn('eda_of', 'uuid').execute();
  // A deleted Project of an EDA leaves room for a new one.
  await sql`create unique index projects_one_eda on projects (eda_of) where eda_of is not null and deleted_at is null`.execute(db);
  await db.schema.alterTable('queries').addColumn('from_eda', 'jsonb').addColumn('eda_key', 'text').execute();
  await sql`create unique index queries_one_eda_key on queries (eda_key) where eda_key is not null`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  // The queries and Projects stay, as queries and Projects of their own.
  await db.schema.dropIndex('queries_one_eda_key').execute();
  await db.schema.alterTable('queries').dropColumn('from_eda').dropColumn('eda_key').execute();
  await db.schema.dropIndex('projects_one_eda').execute();
  await db.schema.alterTable('projects').dropColumn('eda_of').execute();
}
