import type { Kysely } from 'kysely';

/**
 * The rows a run read, beside what it read (DEC-UX-426): those of the table, or of the selection it ran on (OP-ED-12),
 * counted in the same scan. A run made before has none: it stays null, never guessed.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await db.schema.alterTable('eda_runs').addColumn('rows', 'bigint').execute();
}

/** The runs keep everything else; only the rows they read go. */
export async function down(db: Kysely<unknown>): Promise<void> {
  await db.schema.alterTable('eda_runs').dropColumn('rows').execute();
}
