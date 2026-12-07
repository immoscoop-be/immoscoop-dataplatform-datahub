import { type Kysely, sql } from 'kysely';

/**
 * The Resources the check of a query reads through their visible fields, as its User does (TR-SR-53): their Keys
 * (`queries.check_through`). The check gets their visible fields from catalogue when it runs, so that a field hidden
 * after its last Pre-flight makes it Broken; a query kept before reads its tables as before.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await db.schema
    .alterTable('queries')
    .addColumn('check_through', sql`text[]`, (column) => column.notNull().defaultTo(sql`'{}'`))
    .execute();
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await db.schema.alterTable('queries').dropColumn('check_through').execute();
}
