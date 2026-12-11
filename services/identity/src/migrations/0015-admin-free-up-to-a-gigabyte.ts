import { type Kysely, sql } from 'kysely';

/**
 * Admin runs freely up to 1 GB (DEC-PL-13): a Data Admin approves a run only above 1 GB, where they approve it
 * themselves, without a limit, after its warning (DEC-PL-12). Admin is locked, so its Permissions change only here.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`update permission_groups
    set permissions = jsonb_set(permissions, '{runs.ranges,values,freeMb}', '1000'::jsonb)
    where starting = 'admin'`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`update permission_groups
    set permissions = jsonb_set(permissions, '{runs.ranges,values,freeMb}', '100'::jsonb)
    where starting = 'admin'`.execute(db);
}
