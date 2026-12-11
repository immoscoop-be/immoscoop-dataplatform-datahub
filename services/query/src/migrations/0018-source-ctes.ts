import { type Kysely, sql } from 'kysely';

/**
 * What a query, a run and a Lens ask of each of their Resources, as Source CTEs (FR-SR-79, TR-SR-57): `sources`, a list
 * of the Source CTEs in JSON, on `queries`, `runs`, `lenses` and `lens_versions`. Null for what was kept before Source
 * CTEs: a query or a Lens of before is turned into one that reads them when it is first read again (DEC-SR-55), and a run
 * of before is checked by what its SQL reads (FR-SR-87).
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  for (const table of ['queries', 'runs', 'lenses', 'lens_versions']) {
    await db.schema.alterTable(table).addColumn('sources', sql`jsonb`).execute();
  }
}

export async function down(db: Kysely<unknown>): Promise<void> {
  for (const table of ['queries', 'runs', 'lenses', 'lens_versions']) {
    await db.schema.alterTable(table).dropColumn('sources').execute();
  }
}
