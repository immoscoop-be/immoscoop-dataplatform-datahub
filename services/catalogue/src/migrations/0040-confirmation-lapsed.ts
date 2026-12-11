import type { Kysely } from 'kysely';

/**
 * A Confirmation lapses when its Resource leaves the Collection it was confirmed in (DEC-PL-33, FR-CO-08): it stays, as
 * what happened, but no longer lifts the Level, so that a Resource without a Collection stays at most 2 · Described
 * (FR-CO-07) and a new Current Version does not lift it again. `lapsed_at` is when it left; null while it holds.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await db.schema.alterTable('resource_confirmations').addColumn('lapsed_at', 'timestamptz').execute();
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await db.schema.alterTable('resource_confirmations').dropColumn('lapsed_at').execute();
}
