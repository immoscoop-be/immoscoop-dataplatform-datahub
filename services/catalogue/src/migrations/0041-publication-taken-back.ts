import { type Kysely, sql } from 'kysely';

/**
 * A published Resource that leaves its Collection loses its Publication (DEC-PL-44): from this release on, taking it out
 * takes it back. Until now it kept it, so Data Hub takes back, once, the Publication of every Resource that left its
 * Collection published and was not opened again since:
 *
 * - one in a Collection that waits for its Confirmation there (DEC-PL-36): published, every Confirmation of it lapsed when
 *   it left the Collection they were made in (`0040-confirmation-lapsed`), and its Classifications not confirmed in the
 *   Collection it came into. Only its Owner Unit and the Data Team saw it, as before a Publication;
 * - one Without a Collection that is published: taken out while published, it would arrive published wherever it goes.
 *
 * Each gets `RES-030` in its Log, with Data Hub as its actor and the Collection it left, from its last `COL-031`; its
 * Publication before stays in its Log. Its Level stays: leaving put it at 2 · Described at most. One that moved and was
 * confirmed in its new Collection keeps its Publication: that Confirmation opened it there already (OP-PL-15).
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  // The rows come back with their names in camelCase (CamelCasePlugin).
  const rows = await sql<{ id: string; leftFrom: string | null }>`
    select r.id,
      (select l.params->>'collection' from resource_log l where l.resource_id = r.id and l.log_id = 'COL-031' order by l.id desc limit 1) as left_from
    from resources r
    where r.published_at is not null
      and (r.collection_id is null
        or (exists (select 1 from resource_confirmations lapsed where lapsed.resource_id = r.id and lapsed.lapsed_at is not null)
          and not exists (select 1 from resource_confirmations held where held.resource_id = r.id and held.lapsed_at is null)
          and not exists (select 1 from clearance_confirmations here where here.resource_id = r.id)))
    order by r.id
    for update of r`.execute(db);
  for (const row of rows.rows) {
    await sql`update resources set published_at = null, published_by = null, updated_at = now() where id = ${row.id}`.execute(db);
    await sql`insert into resource_log (resource_id, log_id, params)
      values (${row.id}, 'RES-030', ${JSON.stringify({ collection: row.leftFrom ?? '', actor: 'Data Hub' })}::jsonb)`.execute(db);
  }
}

/**
 * Back: a Resource whose Publication this migration took back, and that nobody published or took out since, is
 * published again as its last Publication left it, by whom and when `PUB-040` says. The Log, which is append-only,
 * keeps the `RES-030` it wrote.
 */
export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`
    update resources r set published_at = p.at, published_by = p.params->>'owner'
    from (select distinct on (resource_id) resource_id, at, params from resource_log where log_id = 'PUB-040' order by resource_id, id desc) p
    where p.resource_id = r.id
      and r.published_at is null
      and (select t.actor_id is null and t.params->>'actor' = 'Data Hub' from resource_log t
        where t.resource_id = r.id and t.log_id = 'RES-030' order by t.id desc limit 1)
      and not exists (select 1 from resource_log o where o.resource_id = r.id and o.log_id = 'COL-031'
        and o.id > (select max(t.id) from resource_log t where t.resource_id = r.id and t.log_id = 'RES-030'))`.execute(db);
}
