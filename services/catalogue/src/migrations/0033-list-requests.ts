import { type Kysely, sql } from 'kysely';

/**
 * A list of an Entity asked for on Relationships hold (MSG-RES-12, DEC-ED-60): one stays open per writer, Resource and
 * identity, waiting or accepted, so that one writer may ask a list for each Entity a Resource points to. The one waiting
 * Request per writer, object and type of the other Requests leaves it out. A decision on a Request on a Resource says
 * what it asked (`about`), as the decisions of before were all on a description from dbt (MSG-RES-10).
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await db.schema.dropIndex('messages_one_waiting_request').execute();
  await sql`create unique index messages_one_waiting_request on messages (type, subject_kind, subject_id, writer_id) where state = 'waiting' and writer_id is not null and type <> 'MSG-RES-10' and type <> 'MSG-RES-12'`.execute(db);
  await sql`create unique index messages_one_open_list on messages (subject_id, writer_id, (params->>'identity')) where type = 'MSG-RES-12' and state in ('waiting', 'accepted')`.execute(db);
  await sql`update messages set params = params || '{"about": "description"}'::jsonb where type = 'MSG-CNV-05' and subject_kind = 'resource' and not params ? 'about'`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await db.schema.dropIndex('messages_one_open_list').execute();
  await sql`delete from messages where type = 'MSG-RES-13' or parent_id in (select id from messages where type = 'MSG-RES-12')`.execute(db);
  await sql`delete from messages where type = 'MSG-RES-12'`.execute(db);
  await sql`update messages set params = params - 'about' where type = 'MSG-CNV-05' and subject_kind = 'resource'`.execute(db);
  await db.schema.dropIndex('messages_one_waiting_request').execute();
  await sql`create unique index messages_one_waiting_request on messages (type, subject_kind, subject_id, writer_id) where state = 'waiting' and writer_id is not null and type <> 'MSG-RES-10'`.execute(db);
}
