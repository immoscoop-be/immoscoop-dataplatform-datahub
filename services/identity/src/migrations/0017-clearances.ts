import { type Kysely, sql } from 'kysely';

/**
 * A new Permission in every Permission group (DEC-PL-27): `clearances.manage`, Manage Clearances, who sees a Collection
 * through its Clearances and Classifications. A group gets it as `collections.manage` has it, yes or no and on which
 * Collections, as that Permission says who sees a Collection until Clearance starts: nothing changes for anyone.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`update permission_groups
    set permissions = permissions || jsonb_build_object('clearances.manage', coalesce(permissions -> 'collections.manage', '{"on": false, "values": {"reach": "theirs"}}'::jsonb))
    where not permissions ? 'clearances.manage'`.execute(db);
}
