import { type Kysely, sql } from 'kysely';

/**
 * The readings of who works on an EDA become one, Seen (DEC-ED-78, DEC-RC-45, FR-ED-32): a result read as Expected is
 * marked as seen, by whoever read it and when, as Expected said it was looked at and is fine; one read as Known or A
 * problem is no longer read, as Seen without a Note would say the same, and is to be looked at again. What is known about
 * a result is written as Notes, in catalogue.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`delete from eda_readings where reading <> 'expected'`.execute(db);
  await sql`alter table eda_readings rename to eda_seen`.execute(db);
  await sql`alter table eda_seen rename constraint eda_readings_pkey to eda_seen_pkey`.execute(db);
  await db.schema.alterTable('eda_seen').dropColumn('reading').execute();
}

/** Every result marked as seen is read as Expected again; Known and A problem do not come back. */
export async function down(db: Kysely<unknown>): Promise<void> {
  await db.schema
    .alterTable('eda_seen')
    .addColumn('reading', 'text', (column) => column.notNull().defaultTo('expected').check(sql`reading in ('expected', 'known', 'problem')`))
    .execute();
  await sql`alter table eda_seen alter column reading drop default`.execute(db);
  await sql`alter table eda_seen rename constraint eda_seen_pkey to eda_readings_pkey`.execute(db);
  await sql`alter table eda_seen rename to eda_readings`.execute(db);
}
