import { type Kysely, sql } from 'kysely';

/**
 * Every EDA starts over, once (DEC-ED-125): eda removes every EDA (its migration `0007-start-over`), so no Resource is
 * explored any more. As when its EDA goes (FR-MR-07), one at 4 · Explored is 3 · Confirmed again, with `MAT-021` in its
 * Log and, in a Collection, the Message `MSG-RES-05` to its Owner (FR-MR-09); one explored below 3 · Confirmed keeps its
 * Level. The Notes written from an EDA stay, with the day of the run they were written on.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  // The rows come back with their names in camelCase (CamelCasePlugin).
  const explored = await sql<{ id: string; level: number; collectionId: string | null; publishedAt: Date | null }>`
    select id, level, collection_id, published_at from resources where explored for update`.execute(db);
  for (const row of explored.rows) {
    const level = row.level === 4 ? 3 : row.level;
    await sql`update resources set explored = false, level = ${level}, updated_at = now() where id = ${row.id}`.execute(db);
    if (level < row.level) {
      await sql`insert into resource_log (resource_id, log_id, params) values (${row.id}, 'MAT-021', ${JSON.stringify({ level: String(level), reason: 'eda' })}::jsonb)`.execute(db);
      if (row.collectionId) {
        const params = { from: String(row.level), to: String(level), cause: 'eda', published: row.publishedAt ? 'yes' : 'no' };
        await sql`insert into messages (type, subject_kind, subject_id, params) values ('MSG-RES-05', 'resource', ${row.id}, ${JSON.stringify(params)}::jsonb)`.execute(db);
      }
    }
  }
}

/** Which Resource was explored cannot be known again, and an EDA finished anew says so itself: there is nothing to undo. */
export async function down(): Promise<void> {}
