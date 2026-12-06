import { type Kysely, sql } from 'kysely';

/**
 * Where gaps cluster is no EDA-Probe of its own any more: Nulls per Key Field takes it in (DEC-ED-95). It never ran,
 * so nothing should be stored under it; any row that is, an added EDA-Probe, a run with its results or a mark of seen,
 * goes, so that every stored EDA-Probe is one Data Hub knows.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`delete from eda_seen where probe = 'whereGapsCluster'`.execute(db);
  await sql`delete from eda_runs where probe = 'whereGapsCluster'`.execute(db);
  await sql`delete from eda_probes where probe = 'whereGapsCluster'`.execute(db);
}

/** What went cannot come back, and nothing needs it: there is nothing to undo. */
export async function down(): Promise<void> {}
