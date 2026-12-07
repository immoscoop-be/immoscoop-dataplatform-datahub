import { type Kysely, sql } from 'kysely';

/**
 * Every EDA starts over, once (DEC-ED-125): each EDA stored until now goes, and with it the EDA-Probes added to it, the
 * fields they are set on, its runs with their results and its marks of seen, so that no result shows in a layout of
 * before. A Resource that had one shows Start the EDA again. What a Resource Explored by one comes to is
 * catalogue's (its migration `0036-eda-start-over`); the Notes written from an EDA stay there.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  // The EDA-Probes, the runs and the marks of seen go with their EDA, the results with their run (on delete cascade).
  await sql`delete from edas`.execute(db);
}

/** What went cannot come back, and nothing needs it: there is nothing to undo. */
export async function down(): Promise<void> {}
