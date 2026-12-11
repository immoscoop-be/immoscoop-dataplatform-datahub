import { type Kysely, sql } from 'kysely';

/**
 * Notes take the place of the Known Gaps, and the pitfalls are one text again (DEC-RC-37 to DEC-RC-45, TR-SR-46,
 * TR-SR-47).
 *
 * A Note is one row of `notes`: its number from the sequence `note_numbers`, counted across Data Hub and never reused,
 * its Resource, its type and the status that type has, its title and body, its scope as the conditions of the Row
 * filter and the fields it is about, where it came from, who wrote it, who changed it last, and who removed it. What it
 * was written as stays: its number, Resource, type, origin and who wrote it never change, and a Note is never deleted,
 * only removed, so that its code is taken for good.
 *
 * The move (DEC-RC-43, DEC-RC-45), in this order:
 * 1. The pitfalls of a Resource, its items not recorded from the EDA in the order they were added, become one text
 *    again, joined by a blank line, each item as it is.
 * 2. Each Known Gap becomes a Gap, open, written in the web app, with who added it and when: its period a condition on
 *    the date field it names, else on the Date Field of the Resource, its rows a condition one of or empty, and its
 *    fields the fields it is about. A period without any date field to hold on stays in its body as words.
 * 3. A Known Gap recorded from the EDA keeps its EDA-Probe and field as its origin, without a run, which was not kept;
 *    one recorded as an issue becomes an Issue, open, linked to the Signal its writer sent with it, if any.
 * 4. A pitfall recorded from the EDA becomes a Note with that origin too: an Issue, open, where it was an issue, with its
 *    Signal; else an Observation, as it says how the data is.
 * 5. Each Note made goes into the Log of its Resource (`NTE-008`), and the Known Gaps and pitfall items go.
 *
 * The readings of the EDA move in eda (its migration `0004-seen`).
 */

/** The statuses of each type (DEC-RC-40). */
const STATUS_OF_TYPE = sql`
  (type = 'issue' and status in ('open', 'fixed', 'wontfix'))
  or (type = 'gap' and status in ('open', 'closed'))
  or (type = 'observation' and status is null)`;

type NoteType = 'issue' | 'gap' | 'observation';
const PREFIX: Record<NoteType, string> = { issue: 'ISS', gap: 'GAP', observation: 'OBS' };

/** A condition of the Row filter as it is kept, frozen here as the move writes it. */
interface Condition {
  field: string;
  operator: string;
  values: (string | number | boolean)[];
}

/** The scope of a Known Gap as it was kept (FR-RC-24). */
interface GapScope {
  period?: { from: string | null; to: string | null; dateField?: string };
  fields?: string[];
  rows?: { field: string; is: 'oneOf'; values: string[] } | { field: string; is: 'empty' };
}

/** The roles whose field is the Date Field, per table type, the first held one first (DEC-RC-29), as on the day of the move. */
const DATE_ROLES: Record<string, string[]> = { event: ['happenedAt'], fact: ['occurredAt'], aggregate: ['period'], state: ['createdAt', 'updatedAt'] };

/** The kind of value a field of a type holds, as the Row filter reads it on the day of the move. */
function kindOf(type: string | null): 'text' | 'int' | 'decimal' | 'float' | 'bool' | 'day' | null {
  const base = (type ?? '').trim().toUpperCase().replace(/[(<].*$/s, '').trim();
  const standard: Record<string, string> = { INTEGER: 'INT64', INT: 'INT64', SMALLINT: 'INT64', BIGINT: 'INT64', TINYINT: 'INT64', BYTEINT: 'INT64', FLOAT: 'FLOAT64', BOOLEAN: 'BOOL', DECIMAL: 'NUMERIC', BIGDECIMAL: 'BIGNUMERIC' };
  const kinds: Record<string, 'text' | 'int' | 'decimal' | 'float' | 'bool' | 'day'> = {
    STRING: 'text',
    INT64: 'int',
    NUMERIC: 'decimal',
    BIGNUMERIC: 'decimal',
    FLOAT64: 'float',
    BOOL: 'bool',
    DATE: 'day',
    DATETIME: 'day',
    TIMESTAMP: 'day',
  };
  return kinds[standard[base] ?? base] ?? null;
}

/** A value of a Known Gap, typed as it was written, as the Row filter keeps it for the type of its field. */
function typed(value: string, type: string | null): string | number | boolean {
  switch (kindOf(type)) {
    case 'float': {
      const number = Number(value);
      return value.trim() !== '' && Number.isFinite(number) ? number : value;
    }
    case 'bool':
      return value.toLowerCase() === 'true' ? true : value.toLowerCase() === 'false' ? false : value;
    default:
      return value;
  }
}

/** The title of a Note made from a text: its first line, cut at 200 characters; the whole text is its body when it is more. */
function titleAndBody(text: string, otherwise: string): { title: string; body: string } {
  const whole = text.trim();
  const first = whole.split(/\r?\n/).map((line) => line.trim()).find((line) => line !== '') ?? otherwise;
  const title = first.length > 200 ? `${first.slice(0, 199)}…` : first;
  return { title, body: title === whole ? '' : whole };
}

/** A period in words, for a Known Gap whose period has no date field to hold on. */
function periodWords(period: NonNullable<GapScope['period']>): string {
  const { from, to } = period;
  const when = from && from === to ? `on ${from}` : from && to ? `from ${from} until ${to}` : from ? `from ${from}` : `until ${to}`;
  return `Holds ${when}; the Known Gap it was made from named no date field for its period.`;
}

interface Field {
  name: string;
  dataType: string | null;
}

/** The fields of every Resource, the roles of their model types, and how each Resource reads its Date Field. */
async function fieldsByResource(db: Kysely<unknown>) {
  const fields = await sql<{ resourceId: string; name: string; dataType: string | null }>`
    select resource_id as "resourceId", name, data_type as "dataType" from resource_fields`.execute(db);
  const roles = await sql<{ resourceId: string; field: string; role: string }>`
    select resource_id as "resourceId", field, role from resource_type_fields`.execute(db);
  const byResource = new Map<string, Field[]>();
  for (const field of fields.rows) byResource.set(field.resourceId, [...(byResource.get(field.resourceId) ?? []), field]);
  const rolesBy = new Map<string, { field: string; role: string }[]>();
  for (const role of roles.rows) rolesBy.set(role.resourceId, [...(rolesBy.get(role.resourceId) ?? []), role]);
  return {
    fields: (resourceId: string) => byResource.get(resourceId) ?? [],
    /** The Date Field: the one chosen, else the field of the first time role of its model type it still has (FR-RC-32). */
    dateField(resourceId: string, chosen: string | null, modelType: string | null): string | null {
      if (chosen) return chosen;
      const present = new Set((byResource.get(resourceId) ?? []).map((field) => field.name));
      for (const role of (modelType && DATE_ROLES[modelType]) ?? []) {
        const held = (rolesBy.get(resourceId) ?? []).find((one) => one.role === role && present.has(one.field));
        if (held) return held.field;
      }
      return null;
    },
  };
}

/** The scope of a Known Gap as the conditions and the fields it is about, with what stays in words. */
function scopeOf(scope: GapScope | null, fields: Field[], dateField: string | null): { conditions: Condition[]; about: string[]; words: string | null } {
  const conditions: Condition[] = [];
  let words: string | null = null;
  const period = scope?.period;
  if (period) {
    const on = period.dateField ?? dateField;
    if (!on) {
      words = periodWords(period);
    } else if (period.from && period.from === period.to) {
      conditions.push({ field: on, operator: 'eq', values: [period.from] });
    } else if (period.from && period.to) {
      conditions.push({ field: on, operator: 'between', values: [period.from, period.to] });
    } else if (period.from) {
      conditions.push({ field: on, operator: 'ge', values: [period.from] });
    } else if (period.to) {
      conditions.push({ field: on, operator: 'le', values: [period.to] });
    }
  }
  const rows = scope?.rows;
  if (rows?.is === 'empty') {
    conditions.push({ field: rows.field, operator: 'isNull', values: [] });
  } else if (rows?.is === 'oneOf') {
    const type = fields.find((field) => field.name === rows.field)?.dataType ?? null;
    const values = [...new Set(rows.values.map((value) => typed(value, type)))];
    conditions.push({ field: rows.field, operator: values.length === 1 ? 'eq' : 'in', values });
  }
  return { conditions, about: [...new Set(scope?.fields ?? [])], words };
}

export async function up(db: Kysely<unknown>): Promise<void> {
  // The number of a Note, counted across Data Hub: a sequence never gives a number twice, also after a rollback. A
  // migration down keeps it, so that a number is not given again once it comes back up.
  await sql`create sequence if not exists note_numbers as bigint start 1`.execute(db);
  await db.schema
    .createTable('notes')
    .addColumn('number', 'bigint', (column) => column.primaryKey().defaultTo(sql`nextval('note_numbers')`))
    .addColumn('resource_id', 'uuid', (column) => column.notNull().references('resources.id'))
    .addColumn('type', 'text', (column) => column.notNull().check(sql`type in ('issue', 'gap', 'observation')`))
    .addColumn('status', 'text')
    .addColumn('title', 'text', (column) => column.notNull().check(sql`char_length(title) between 1 and 200 and title !~ '[\r\n]'`))
    .addColumn('body', 'text', (column) => column.notNull().defaultTo('').check(sql`char_length(body) <= 10000`))
    // The conditions of the Row filter, as it keeps them (DEC-RC-44); none for every row.
    .addColumn('conditions', 'jsonb', (column) => column.notNull().defaultTo(sql`'[]'::jsonb`).check(sql`jsonb_typeof(conditions) = 'array'`))
    .addColumn('about', sql`text[]`, (column) => column.notNull().defaultTo(sql`'{}'`))
    .addColumn('origin', 'text', (column) => column.notNull().check(sql`origin in ('web', 'claude', 'eda')`))
    // From the EDA: its EDA-Probe, its field or null for the table, and its run by its ID in eda and when it ran.
    .addColumn('eda_probe', 'text')
    .addColumn('eda_field', 'text')
    .addColumn('eda_run_id', 'text')
    .addColumn('eda_run_at', 'timestamptz')
    // The Signal it is linked to; it goes with the Signal when that is deleted.
    .addColumn('signal_id', 'uuid', (column) => column.references('messages.id').onDelete('set null'))
    // The fixed Google ID and the name of whoever wrote it, and when; null for a Known Gap of before that kept neither.
    .addColumn('added_by', 'text')
    .addColumn('added_by_name', 'text')
    .addColumn('added_at', 'timestamptz')
    .addColumn('changed_by', 'text')
    .addColumn('changed_by_name', 'text')
    .addColumn('changed_at', 'timestamptz')
    .addColumn('removed_by', 'text')
    .addColumn('removed_by_name', 'text')
    .addColumn('removed_at', 'timestamptz')
    .addCheckConstraint('notes_status_of_type', STATUS_OF_TYPE)
    .addCheckConstraint('notes_from_eda', sql`(origin = 'eda') = (eda_probe is not null) and (origin = 'eda' or (eda_field is null and eda_run_id is null))`)
    .addCheckConstraint('notes_eda_run', sql`(eda_run_id is null) = (eda_run_at is null)`)
    .addCheckConstraint('notes_removed', sql`(removed_at is null) = (removed_by_name is null)`)
    .execute();
  await db.schema.createIndex('notes_of_resource').on('notes').columns(['resource_id', 'number']).execute();

  // What a Note was written as stays, and a Note is never deleted: removed, it is kept as it was, its code taken.
  await sql`
    create function notes_kept() returns trigger language plpgsql as $$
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
    $$`.execute(db);
  await sql`create trigger notes_kept before update or delete on notes for each row execute function notes_kept()`.execute(db);
  await sql`create trigger notes_no_truncate before truncate on notes for each statement execute function notes_kept()`.execute(db);

  // The pitfalls one text again, in Markdown (FR-RC-23).
  await db.schema.alterTable('resources').addColumn('pitfalls', 'text', (column) => column.notNull().defaultTo('')).execute();

  // 1. The items not recorded from the EDA, in their order, joined by a blank line.
  await sql`
    update resources resource set pitfalls = items.text
    from (select resource_id, string_agg(text, E'\n\n' order by id) as text from pitfalls where eda is null group by resource_id) items
    where items.resource_id = resource.id`.execute(db);

  const by = await fieldsByResource(db);

  /** A Note made by the move, with its Log Entry; its number is the next of the sequence. */
  async function made(note: {
    resourceId: string;
    type: NoteType;
    title: string;
    body: string;
    conditions: Condition[];
    about: string[];
    eda: { probe: string; field: string | null } | null;
    signalId: string | null;
    addedBy: string | null;
    addedByName: string | null;
    addedAt: Date | null;
    from: 'knownGap' | 'pitfall';
  }): Promise<void> {
    const status = note.type === 'observation' ? null : 'open';
    const { rows } = await sql<{ number: string }>`
      insert into notes (resource_id, type, status, title, body, conditions, about, origin, eda_probe, eda_field, signal_id, added_by, added_by_name, added_at)
      values (${note.resourceId}, ${note.type}, ${status}, ${note.title}, ${note.body}, ${JSON.stringify(note.conditions)}::jsonb, ${note.about}::text[],
        ${note.eda ? 'eda' : 'web'}, ${note.eda?.probe ?? null}, ${note.eda?.field ?? null}, ${note.signalId}, ${note.addedBy}, ${note.addedByName}, ${note.addedAt})
      returning number`.execute(db);
    const code = `${PREFIX[note.type]}-${rows[0]?.number}`;
    await sql`
      insert into resource_log (resource_id, log_id, params)
      values (${note.resourceId}, 'NTE-008', ${JSON.stringify({ code, from: note.from, title: note.title })}::jsonb)`.execute(db);
  }

  /**
   * The Signal its writer sent with an issue recorded from the EDA: theirs, on the Resource, within an hour of it, the
   * nearest in time, and not linked to another Note already.
   */
  async function signalOf(resourceId: string, writer: string | null, at: Date | null): Promise<string | null> {
    if (writer === null || at === null) return null;
    const { rows } = await sql<{ id: string }>`
      select id from messages
      where type = 'MSG-CNV-03' and subject_kind = 'resource' and subject_id = ${resourceId} and parent_id is null and writer_id = ${writer}
        and created_at between ${at}::timestamptz - interval '1 hour' and ${at}::timestamptz + interval '1 hour'
        and not exists (select 1 from notes note where note.signal_id = messages.id)
      order by abs(extract(epoch from created_at - ${at}::timestamptz)), id
      limit 1`.execute(db);
    return rows[0]?.id ?? null;
  }

  /** What the EDA recorded is about its field, as a Note written there starts (DEC-RC-42). */
  const aboutEda = (about: string[], conditions: Condition[], eda: { field: string | null } | null) =>
    eda?.field && !about.includes(eda.field) && !conditions.some((condition) => condition.field === eda.field) ? [...about, eda.field] : about;

  // 2 and 3. Every Known Gap, in the order they were added.
  const gaps = await sql<{
    resourceId: string;
    text: string;
    scope: GapScope | null;
    eda: { probe: string; field: string | null } | null;
    issue: boolean;
    addedBy: string | null;
    addedByName: string | null;
    addedAt: Date | null;
    dateField: string | null;
    modelType: string | null;
  }>`
    select gap.resource_id as "resourceId", gap.text, gap.scope, gap.eda, gap.issue, gap.added_by as "addedBy", gap.added_by_name as "addedByName",
      gap.added_at as "addedAt", resource.date_field as "dateField", resource.model_type as "modelType"
    from known_gaps gap join resources resource on resource.id = gap.resource_id
    order by gap.id`.execute(db);
  for (const gap of gaps.rows) {
    const fields = by.fields(gap.resourceId);
    const scope = scopeOf(gap.scope, fields, by.dateField(gap.resourceId, gap.dateField, gap.modelType));
    const { title, body } = titleAndBody(gap.text, 'Known Gap');
    const issue = gap.issue && gap.eda !== null;
    await made({
      resourceId: gap.resourceId,
      type: issue ? 'issue' : 'gap',
      title,
      body: [body, scope.words].filter(Boolean).join('\n\n'),
      conditions: scope.conditions,
      about: aboutEda(scope.about, scope.conditions, gap.eda),
      eda: gap.eda ? { probe: gap.eda.probe, field: gap.eda.field ?? null } : null,
      signalId: issue ? await signalOf(gap.resourceId, gap.addedBy, gap.addedAt) : null,
      addedBy: gap.addedBy,
      addedByName: gap.addedByName,
      addedAt: gap.addedAt,
      from: 'knownGap',
    });
  }

  // 4. Every pitfall recorded from the EDA, in the order they were added.
  const recorded = await sql<{
    resourceId: string;
    text: string;
    eda: { probe: string; field: string | null };
    issue: boolean;
    addedBy: string | null;
    addedByName: string | null;
    addedAt: Date | null;
  }>`
    select resource_id as "resourceId", text, eda, issue, added_by as "addedBy", added_by_name as "addedByName", added_at as "addedAt"
    from pitfalls where eda is not null order by id`.execute(db);
  for (const pitfall of recorded.rows) {
    const { title, body } = titleAndBody(pitfall.text, 'Pitfall');
    await made({
      resourceId: pitfall.resourceId,
      type: pitfall.issue ? 'issue' : 'observation',
      title,
      body,
      conditions: [],
      about: aboutEda([], [], pitfall.eda),
      eda: { probe: pitfall.eda.probe, field: pitfall.eda.field ?? null },
      signalId: pitfall.issue ? await signalOf(pitfall.resourceId, pitfall.addedBy, pitfall.addedAt) : null,
      addedBy: pitfall.addedBy,
      addedByName: pitfall.addedByName,
      addedAt: pitfall.addedAt,
      from: 'pitfall',
    });
  }

  // 5. The Known Gaps and pitfall items go.
  await db.schema.dropTable('known_gaps').execute();
  await db.schema.dropTable('pitfalls').execute();
}

/**
 * The Known Gaps and pitfall items back, as far as they can be told back: every Gap and Issue that was not removed
 * becomes a Known Gap of its title and body, the fields it is about its fields, from the EDA where it came from there;
 * its conditions cannot all be told back as a scope, and go. An Observation from the EDA becomes a pitfall item, as
 * does the one text of the pitfalls of a Resource. The sequence of their numbers stays, so that none is given again.
 */
export async function down(db: Kysely<unknown>): Promise<void> {
  await db.schema
    .createTable('known_gaps')
    .addColumn('id', 'bigint', (column) => column.primaryKey().generatedAlwaysAsIdentity())
    .addColumn('resource_id', 'uuid', (column) => column.notNull().references('resources.id').onDelete('cascade'))
    .addColumn('text', 'text', (column) => column.notNull().check(sql`char_length(text) between 1 and 1000`))
    .addColumn('added_by', 'text')
    .addColumn('added_by_name', 'text')
    .addColumn('added_at', 'timestamptz')
    .addColumn('scope', 'jsonb')
    .addColumn('eda', 'jsonb')
    .addColumn('issue', 'boolean', (column) => column.notNull().defaultTo(false))
    .execute();
  await db.schema.createIndex('known_gaps_of_resource').on('known_gaps').columns(['resource_id', 'id']).execute();
  await db.schema
    .createTable('pitfalls')
    .addColumn('id', 'bigint', (column) => column.primaryKey().generatedAlwaysAsIdentity())
    .addColumn('resource_id', 'uuid', (column) => column.notNull().references('resources.id').onDelete('cascade'))
    .addColumn('text', 'text', (column) => column.notNull().check(sql`char_length(text) between 1 and 2000`))
    .addColumn('added_by', 'text')
    .addColumn('added_by_name', 'text')
    .addColumn('added_at', 'timestamptz')
    .addColumn('eda', 'jsonb')
    .addColumn('issue', 'boolean', (column) => column.notNull().defaultTo(false))
    .execute();
  await db.schema.createIndex('pitfalls_of_resource').on('pitfalls').columns(['resource_id', 'id']).execute();
  await sql`alter table known_gaps add constraint known_gaps_scope_object check (scope is null or jsonb_typeof(scope) = 'object')`.execute(db);
  for (const table of ['pitfalls', 'known_gaps']) {
    await sql`alter table ${sql.table(table)} add constraint ${sql.id(`${table}_eda_object`)} check (eda is null or jsonb_typeof(eda) = 'object')`.execute(db);
    await sql`alter table ${sql.table(table)} add constraint ${sql.id(`${table}_issue_from_eda`)} check (not issue or eda is not null)`.execute(db);
  }
  const eda = sql`case when origin = 'eda' then jsonb_build_object('probe', eda_probe, 'field', eda_field) end`;
  await sql`
    insert into known_gaps (resource_id, text, added_by, added_by_name, added_at, scope, eda, issue)
    select resource_id, left(case when body = '' then title else title || E'\n\n' || body end, 1000), added_by, added_by_name, added_at,
      case when cardinality(about) > 0 then jsonb_build_object('fields', to_jsonb(about[1:20])) end, ${eda}, type = 'issue' and origin = 'eda'
    from notes where type in ('gap', 'issue') and removed_at is null
    order by number`.execute(db);
  await sql`
    insert into pitfalls (resource_id, text)
    select id, left(btrim(pitfalls, E' \\t\\r\\n'), 2000) from resources where btrim(pitfalls, E' \\t\\r\\n') <> '' order by id`.execute(db);
  await sql`
    insert into pitfalls (resource_id, text, added_by, added_by_name, added_at, eda)
    select resource_id, left(case when body = '' then title else title || E'\n\n' || body end, 2000), added_by, added_by_name, added_at, ${eda}
    from notes where type = 'observation' and origin = 'eda' and removed_at is null
    order by number`.execute(db);
  await db.schema.alterTable('resources').dropColumn('pitfalls').execute();
  await db.schema.dropTable('notes').execute();
  await sql`drop function notes_kept()`.execute(db);
}
