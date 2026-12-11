import { type Kysely, sql } from 'kysely';

/**
 * A Note whose condition names a field that has left its Resource is removed by Data Hub (DEC-UX-425, FR-RC-54).
 *
 * Data Hub removes it as a person does, kept in the history and its code taken for good, with `removed_by` `datahub`
 * and `removed_by_name` Data Hub, and keeps in `gone_fields` the fields of its conditions that had left the Resource;
 * a Note a person removed has none. The trigger `notes_kept` now also keeps who removed it and those fields as they
 * were once it is removed.
 */

/** The trigger of `0034-notes`, with who removed a Note and the fields that made Data Hub remove it kept too. */
const KEPT = sql`
  create or replace function notes_kept() returns trigger language plpgsql as $$
  begin
    if tg_op = 'DELETE' then
      raise exception 'A Note is never deleted: it is removed and kept';
    end if;
    if new.number <> old.number or new.resource_id <> old.resource_id or new.type <> old.type or new.origin <> old.origin
      or new.eda_probe is distinct from old.eda_probe or new.eda_field is distinct from old.eda_field
      or new.eda_run_id is distinct from old.eda_run_id or new.eda_run_at is distinct from old.eda_run_at
      or new.added_by is distinct from old.added_by or new.added_by_name is distinct from old.added_by_name
      or new.added_at is distinct from old.added_at then
      raise exception 'The number, Resource, type, origin and writer of a Note stay as it was written';
    end if;
    if old.removed_at is not null and (new.removed_at is distinct from old.removed_at or new.removed_by_name is distinct from old.removed_by_name
      or new.removed_by is distinct from old.removed_by or new.gone_fields is distinct from old.gone_fields
      or new.title <> old.title or new.body <> old.body or new.conditions <> old.conditions or new.about <> old.about
      or new.status is distinct from old.status) then
      raise exception 'A Note that was removed stays as it was removed';
    end if;
    return new;
  end
  $$`;

/** The trigger as `0034-notes` made it. */
const KEPT_BEFORE = sql`
  create or replace function notes_kept() returns trigger language plpgsql as $$
  begin
    if tg_op = 'DELETE' then
      raise exception 'A Note is never deleted: it is removed and kept';
    end if;
    if new.number <> old.number or new.resource_id <> old.resource_id or new.type <> old.type or new.origin <> old.origin
      or new.eda_probe is distinct from old.eda_probe or new.eda_field is distinct from old.eda_field
      or new.eda_run_id is distinct from old.eda_run_id or new.eda_run_at is distinct from old.eda_run_at
      or new.added_by is distinct from old.added_by or new.added_by_name is distinct from old.added_by_name
      or new.added_at is distinct from old.added_at then
      raise exception 'The number, Resource, type, origin and writer of a Note stay as it was written';
    end if;
    if old.removed_at is not null and (new.removed_at is distinct from old.removed_at or new.removed_by_name is distinct from old.removed_by_name
      or new.title <> old.title or new.body <> old.body or new.conditions <> old.conditions or new.about <> old.about
      or new.status is distinct from old.status) then
      raise exception 'A Note that was removed stays as it was removed';
    end if;
    return new;
  end
  $$`;

export async function up(db: Kysely<unknown>): Promise<void> {
  // The fields of its conditions that had left the Resource when Data Hub removed it; null when a person removed it.
  await db.schema.alterTable('notes').addColumn('gone_fields', sql`text[]`).execute();
  await db.schema.alterTable('notes').addCheckConstraint('notes_gone_fields', sql`gone_fields is null or (removed_at is not null and cardinality(gone_fields) > 0)`).execute();
  await KEPT.execute(db);
}

/** Back to `0034-notes`: the fields go, and a Note removed by Data Hub stays removed by Data Hub, by name. */
export async function down(db: Kysely<unknown>): Promise<void> {
  await KEPT_BEFORE.execute(db);
  await db.schema.alterTable('notes').dropConstraint('notes_gone_fields').execute();
  await db.schema.alterTable('notes').dropColumn('gone_fields').execute();
}
