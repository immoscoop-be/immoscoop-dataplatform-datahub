import { type Kysely, sql } from 'kysely';

/**
 * Values without a match is no EDA-Probe of its own any more: Relationships hold takes it in (DEC-ED-53). It never
 * ran, so nothing should be stored under it; any row that is, an added EDA-Probe, a run with its results or a reading,
 * goes, so that every stored EDA-Probe is one Data Hub knows.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`delete from eda_readings where probe = 'valuesWithoutAMatch'`.execute(db);
  await sql`delete from eda_runs where probe = 'valuesWithoutAMatch'`.execute(db);
  await sql`delete from eda_probes where probe = 'valuesWithoutAMatch'`.execute(db);
}

/** What went cannot come back, and nothing needs it: there is nothing to undo. */
export async function down(): Promise<void> {}
