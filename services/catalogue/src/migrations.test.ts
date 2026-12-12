import { randomBytes } from 'node:crypto';
import { MODEL_TYPES, TYPE_ROLES } from '@datahub/contracts/model-types';
import { createDatabase, migrate } from '@datahub/db';
import { sql } from 'kysely';
import { afterAll, describe, expect, it } from 'vitest';
import { migrations } from './migrations/index.js';
import * as pitfallsAsItems from './migrations/0032-pitfalls-as-items.js';
import * as notesMove from './migrations/0034-notes.js';
import * as notesGoneFields from './migrations/0035-notes-gone-fields.js';
import * as hiddenFields from './migrations/0037-hidden-fields.js';
import * as clearanceEverywhere from './migrations/0039-clearance-everywhere.js';
import * as publicationTakenBack from './migrations/0041-publication-taken-back.js';

// A Postgres to run against: CI starts one; locally, set DATAHUB_TEST_DATABASE_URL.
const url = process.env.DATAHUB_TEST_DATABASE_URL;
if (!url && process.env.CI) {
  throw new Error('DATAHUB_TEST_DATABASE_URL must be set in CI');
}

/** The migrations up to, not including, the one of this name. */
const before = (name: string) => Object.fromEntries(Object.entries(migrations).filter(([migration]) => migration < name));

describe.skipIf(!url)('catalogue migrations', () => {
  const schema = `catalogue_migrations_${randomBytes(4).toString('hex')}`;
  const admin = createDatabase<unknown>({ connectionString: url }, schema);
  const count = async (table: string) => Number((await sql<{ count: string }>`select count(*) from ${sql.table(table)}`.execute(admin.db)).rows[0]?.count);

  afterAll(async () => {
    await sql`drop schema if exists ${sql.id(schema)} cascade`.execute(admin.db);
    await admin.close();
  });

  it('start the Resources afresh over those registered before, and keep the Collections (DEC-DH-76)', async () => {
    // The database as it was before the rebuild: a Collection, a Resource in it, and its Log.
    await migrate({ db: admin.db, schema, migrations: before('0004'), serviceUser: 'postgres' });
    await sql`
      insert into collections (id, name, description, colour, owner_unit_id, owner_unit_email, owner_unit_name, created_by)
      values ('7c0b5a52-3f4a-4bf0-9a49-2f3f5c1d9a10', 'Leads', 'Leads.', 'rose', 'g1', 'g1@thenextimmoscoop.be', 'G1', 'u1')`.execute(admin.db);
    await sql`
      insert into resources (id, key, project_id, node_id, name, resource_type, requested_name, display_name, collection_id)
      values ('0d4b1f0e-2a8e-4d5e-9b62-9a1e0c3f7b21', 'p.d.leads', '9367', 'model.p.leads', 'leads', 'model', 'leads', 'leads', '7c0b5a52-3f4a-4bf0-9a49-2f3f5c1d9a10')`.execute(admin.db);
    await sql`insert into resource_log (resource_id, log_id) values ('0d4b1f0e-2a8e-4d5e-9b62-9a1e0c3f7b21', 'RES-001')`.execute(admin.db);
    await sql`insert into resource_syncs (project_id, run_id) values ('9367', 100)`.execute(admin.db);

    const results = await migrate({ db: admin.db, schema, migrations: before('0005'), serviceUser: 'postgres' });
    expect(results.map((result) => [result.migrationName, result.status])).toEqual([['0004-resources-afresh', 'Success']]);

    expect(await count('collections')).toBe(1);
    expect(await count('resources')).toBe(0);
    expect(await count('resource_log')).toBe(0);
    // No run is remembered, so the next call of registry registers every exposed table anew.
    expect(await count('resource_syncs')).toBe(0);
    // The new Log is append-only again.
    await expect(sql`truncate resource_log`.execute(admin.db)).rejects.toThrow(/append-only/);
  });

  it('start the Collections afresh, without colour and with a required icon, and every Resource waits for one again (DEC-CO-23, DEC-CO-25)', async () => {
    // Where the test before left off: a Collection with a colour and its Log, and a Resource in it.
    await sql`insert into collection_log (collection_id, log_id) values ('7c0b5a52-3f4a-4bf0-9a49-2f3f5c1d9a10', 'COL-001')`.execute(admin.db);
    await sql`
      insert into resources (id, key, project_id, node_id, name, resource_type, requested_name, display_name, level, collection_id)
      values ('0d4b1f0e-2a8e-4d5e-9b62-9a1e0c3f7b21', 'p.d.leads', '9367', 'model.p.leads', 'leads', 'model', 'leads', 'leads', 1, '7c0b5a52-3f4a-4bf0-9a49-2f3f5c1d9a10')`.execute(admin.db);
    await sql`
      insert into messages (type, subject_kind, subject_id, state)
      values ('MSG-RES-01', 'resource', '0d4b1f0e-2a8e-4d5e-9b62-9a1e0c3f7b21', 'inCollection')`.execute(admin.db);

    const results = await migrate({ db: admin.db, schema, migrations: before('0018'), serviceUser: 'postgres' });
    expect(results.map((result) => [result.migrationName, result.status])).toEqual([
      ['0005-collections-afresh', 'Success'],
      ['0006-grain-and-mappings', 'Success'],
      ['0007-resource-card', 'Success'],
      ['0008-publication', 'Success'],
      ['0009-requests', 'Success'],
      ['0010-search-words', 'Success'],
      ['0011-conversations', 'Success'],
      ['0012-full-name', 'Success'],
      ['0013-notifications', 'Success'],
      ['0014-learning-progress', 'Success'],
      ['0015-folders', 'Success'],
      ['0016-excel-key-messages', 'Success'],
      ['0017-folder-descriptions', 'Success'],
    ]);

    expect(await count('collections')).toBe(0);
    expect(await count('collection_log')).toBe(0);
    expect((await sql<{ collectionId: string | null }>`select collection_id from resources`.execute(admin.db)).rows).toEqual([{ collectionId: null }]);
    expect((await sql<{ state: string }>`select state from messages`.execute(admin.db)).rows).toEqual([{ state: 'waiting' }]);
    // No colour any more, an icon always, and a Resource still points at a Collection that exists.
    const columns = (await sql<{ columnName: string }>`
      select column_name from information_schema.columns where table_schema = ${schema} and table_name = 'collections'`.execute(admin.db)).rows.map((row) => row.columnName);
    expect(columns).toContain('icon');
    expect(columns).not.toContain('colour');
    await expect(sql`
      insert into collections (name, description, owner_unit_id, owner_unit_email, owner_unit_name, created_by, created_by_name)
      values ('Leads', 'Leads.', 'g1', 'g1@thenextimmoscoop.be', 'G1', 'u1', 'An')`.execute(admin.db)).rejects.toThrow(/icon/);
    await expect(sql`update resources set collection_id = '7c0b5a52-3f4a-4bf0-9a49-2f3f5c1d9a10'`.execute(admin.db)).rejects.toThrow(/foreign key/);
    await expect(sql`truncate collection_log`.execute(admin.db)).rejects.toThrow(/append-only/);
    // A Message from before is not notified; one written now is, from the moment it is written (DEC-LN-02).
    expect(await count('notifications')).toBe(0);
    await sql`insert into messages (type, subject_kind, subject_id, state) values ('MSG-RES-01', 'resource', 'r-2', 'waiting')`.execute(admin.db);
    expect(await count('notifications')).toBe(1);
  });

  it('moves the Known Gaps of before into items of their own, in their order, without anyone who added them (FR-RC-21)', async () => {
    await sql`update resources set known_gaps = array['No partner leads before March.', '  ', ' visitorId is missing. ']`.execute(admin.db);

    const results = await migrate({ db: admin.db, schema, migrations: before('0020'), serviceUser: 'postgres' });
    expect(results.map((result) => [result.migrationName, result.status])).toEqual([
      ['0018-known-gaps', 'Success'],
      ['0019-known-gap-scope', 'Success'],
    ]);

    const gaps = await sql<{ text: string; addedBy: string | null; addedAt: Date | null }>`
      select text, added_by as "addedBy", added_at as "addedAt" from known_gaps order by id`.execute(admin.db);
    expect(gaps.rows).toEqual([
      { text: 'No partner leads before March.', addedBy: null, addedAt: null },
      { text: 'visitorId is missing.', addedBy: null, addedAt: null },
    ]);
    const columns = (await sql<{ columnName: string }>`
      select column_name from information_schema.columns where table_schema = ${schema} and table_name = 'resources'`.execute(admin.db)).rows.map((row) => row.columnName);
    expect(columns).not.toContain('known_gaps');
    // A gap is never empty, and goes with its Resource.
    await expect(sql`insert into known_gaps (resource_id, text) values ('0d4b1f0e-2a8e-4d5e-9b62-9a1e0c3f7b21', '')`.execute(admin.db)).rejects.toThrow(/check/);
    // A gap of before is free text: without a scope; a scope is a JSON object (FR-RC-24).
    expect((await sql<{ scope: unknown }>`select scope from known_gaps`.execute(admin.db)).rows.every((row) => row.scope === null)).toBe(true);
    await expect(sql`update known_gaps set scope = '[1]'::jsonb`.execute(admin.db)).rejects.toThrow(/known_gaps_scope_object/);
  });

  it('takes the field out of the period of every Known Gap kept so far, and keeps the rest of its scope (DEC-UX-178)', async () => {
    const period = { period: { field: 'week_start', from: null, to: '2025-02-28' }, rows: { field: 'lead_source', is: 'oneOf', values: ['partner'] } };
    await sql`update known_gaps set scope = ${JSON.stringify(period)}::jsonb where text like 'No partner%'`.execute(admin.db);
    await sql`update known_gaps set scope = ${JSON.stringify({ fields: ['visitorId'] })}::jsonb where text like 'visitorId%'`.execute(admin.db);

    const results = await migrate({ db: admin.db, schema, migrations: before('0021'), serviceUser: 'postgres' });
    expect(results.map((result) => [result.migrationName, result.status])).toEqual([['0020-gap-period-without-field', 'Success']]);

    const scopes = await sql<{ scope: unknown }>`select scope from known_gaps order by id`.execute(admin.db);
    expect(scopes.rows.map((row) => row.scope)).toEqual([
      { period: { from: null, to: '2025-02-28' }, rows: { field: 'lead_source', is: 'oneOf', values: ['partner'] } },
      { fields: ['visitorId'] },
    ]);
    await sql`delete from resources`.execute(admin.db);
    expect(await count('known_gaps')).toBe(0);
  });

  it('keeps a Lens that query deleted, for the Messages on it (FR-LE-18)', async () => {
    const results = await migrate({ db: admin.db, schema, migrations: before('0022'), serviceUser: 'postgres' });
    expect(results.map((result) => [result.migrationName, result.status])).toEqual([['0021-lens-deleted', 'Success']]);
    const lens = (state: string) => sql`insert into lenses (id, name, collection_id, resource_ids, state, author_id, author_name)
      values (gen_random_uuid(), 'Leads', gen_random_uuid(), '{}', ${state}, 'u-an', 'An')`;
    await lens('deleted').execute(admin.db);
    await expect(lens('gone').execute(admin.db)).rejects.toThrow(/lenses_state_check/);
  });

  it('keeps a Message about a User, such as their move to another Permission group (FR-PL-12, EC-PL-03)', async () => {
    const message = sql`insert into messages (type, subject_kind, subject_id, params) values ('MSG-USR-01', 'user', 'u-an', '{"user": "u-an"}')`;
    await expect(message.execute(admin.db)).rejects.toThrow(/messages_subject_kind_check/);
    const results = await migrate({ db: admin.db, schema, migrations: before('0023'), serviceUser: 'postgres' });
    expect(results.map((result) => [result.migrationName, result.status])).toEqual([['0022-user-messages', 'Success']]);
    await message.execute(admin.db);
    await expect(sql`insert into messages (type, subject_kind, subject_id) values ('MSG-USR-01', 'person', 'u-an')`.execute(admin.db)).rejects.toThrow(/messages_subject_kind_check/);
  });

  it('keeps an Owner Unit without an address, a Group of Data Hub (DEC-UM-10)', async () => {
    const results = await migrate({ db: admin.db, schema, migrations: before('0024'), serviceUser: 'postgres' });
    expect(results.map((result) => [result.migrationName, result.status])).toEqual([['0023-owner-units-in-data-hub', 'Success']]);
    const columns = await sql<{ isNullable: string }>`select is_nullable from information_schema.columns
      where table_schema = ${schema} and table_name = 'collections' and column_name = 'owner_unit_email'`.execute(admin.db);
    expect(columns.rows).toEqual([{ isNullable: 'YES' }]);
  });

  it('keeps one confirmed address for Slack per User, in lower case, and one code per User (FR-LN-07, OP-LN-08)', async () => {
    const results = await migrate({ db: admin.db, schema, migrations: before('0025'), serviceUser: 'postgres' });
    expect(results.map((result) => [result.migrationName, result.status])).toEqual([['0024-slack-addresses', 'Success']]);
    await sql`insert into slack_addresses (user_id, email) values ('u-an', 'an@immoscoop.be')`.execute(admin.db);
    await expect(sql`insert into slack_addresses (user_id, email) values ('u-an', 'an.claes@immoscoop.be')`.execute(admin.db)).rejects.toThrow(/slack_addresses_pkey/);
    await expect(sql`insert into slack_addresses (user_id, email) values ('u-bo', 'Bo@immoscoop.be')`.execute(admin.db)).rejects.toThrow(/check/);
    const code = (tries: number) => sql`insert into slack_codes (user_id, email, slack_name, code_hash, expires_at, tries_left)
      values ('u-an', 'an@immoscoop.be', 'An', 'hash', now(), ${tries})`;
    await expect(code(-1).execute(admin.db)).rejects.toThrow(/check/);
    await code(5).execute(admin.db);
    await expect(code(5).execute(admin.db)).rejects.toThrow(/slack_codes_pkey/);
  });

  it('keeps what the Owner Unit said in a step of the Owner Journey, once per answer, and the declaration of a Confirmation (DEC-MR-16, DEC-MR-17)', async () => {
    const results = await migrate({ db: admin.db, schema, migrations: before('0026'), serviceUser: 'postgres' });
    expect(results.map((result) => [result.migrationName, result.status])).toEqual([['0025-owner-journey', 'Success']]);
    const id = (await sql<{ id: string }>`insert into resources (key, display_name, name, requested_name, resource_type, project_id, node_id, level) values ('p.d.journey', 'Journey', 'journey', 'journey', 'model', 'dbt-prod', 'model.p.journey', 2) returning id`.execute(admin.db)).rows[0]!.id;
    const record = (step: string, answer: string) => sql`insert into journey_records (resource_id, step, answer, user_id, user_name) values (${id}, ${step}, ${answer}, 'u-an', 'An')`;
    await record('pitfalls', 'nothing').execute(admin.db);
    await expect(record('pitfalls', 'nothing').execute(admin.db)).rejects.toThrow(/journey_records_pk/);
    await expect(record('publish', 'nothing').execute(admin.db)).rejects.toThrow(/check/);
    await expect(record('pitfalls', 'maybe').execute(admin.db)).rejects.toThrow(/check/);
    const columns = await sql<{ columnName: string }>`select column_name from information_schema.columns
      where table_schema = ${schema} and table_name = 'resource_confirmations' and column_name = 'declaration'`.execute(admin.db);
    expect(columns.rows).toHaveLength(1);
  });

  it('takes `other` as a model type, and keeps per Resource each field that holds a role of it, once per field (FR-CO-44, DEC-RC-21)', async () => {
    const id = (await sql<{ id: string }>`select id from resources where key = 'p.d.journey'`.execute(admin.db)).rows[0]!.id;
    const typed = (type: string) => sql`update resources set model_type = ${type} where id = ${id}`;
    await expect(typed('other').execute(admin.db)).rejects.toThrow(/resources_model_type_check/);
    await sql`update resources set reliable_since = '2025-01-01' where id = ${id}`.execute(admin.db);
    const results = await migrate({ db: admin.db, schema, migrations: before('0027'), serviceUser: 'postgres' });
    expect(results.map((result) => [result.migrationName, result.status])).toEqual([['0026-type-fields', 'Success']]);
    // Every model type of the shared definition, and nothing else.
    for (const type of MODEL_TYPES) await typed(type).execute(admin.db);
    await expect(typed('cube').execute(admin.db)).rejects.toThrow(/resources_model_type_check/);

    const role = (field: string, name: string, origin = 'here') =>
      sql`insert into resource_type_fields (resource_id, field, role, origin) values (${id}, ${field}, ${name}, ${origin})`;
    for (const [index, name] of TYPE_ROLES.entries()) await role(`field_${index}`, name).execute(admin.db);
    await expect(role('field_0', 'measure').execute(admin.db)).rejects.toThrow(/resource_type_fields_pkey/);
    await expect(role('other_field', 'when').execute(admin.db)).rejects.toThrow(/check/);
    await expect(role('other_field', 'about', 'name').execute(admin.db)).rejects.toThrow(/check/);
    await expect(sql`insert into resource_type_fields (resource_id, field, role, origin) values (gen_random_uuid(), 'a', 'about', 'here')`.execute(admin.db)).rejects.toThrow(
      /foreign key/,
    );
  });

  it('keeps Reliable Since as from its first row or a later day with why, a day of before as a later day, and the Date Field chosen (FR-RC-31, FR-RC-32)', async () => {
    const id = (await sql<{ id: string }>`select id from resources where key = 'p.d.journey'`.execute(admin.db)).rows[0]!.id;
    const results = await migrate({ db: admin.db, schema, migrations: before('0028'), serviceUser: 'postgres' });
    expect(results.map((result) => [result.migrationName, result.status])).toEqual([['0027-reliable-since', 'Success']]);
    // The day set before is a later day, without why nor who.
    const kept = await sql<{ from: string; why: string; by: string | null }>`select reliable_since_from as from, reliable_since_why as why, reliable_since_by_name as by from resources where id = ${id}`.execute(admin.db);
    expect(kept.rows[0]).toEqual({ from: 'day', why: '', by: null });
    const set = (from: string | null, day: string | null) => sql`update resources set reliable_since_from = ${from}, reliable_since = ${day} where id = ${id}`;
    await set('firstRow', null).execute(admin.db);
    await set(null, null).execute(admin.db);
    await expect(set('firstRow', '2025-01-01').execute(admin.db)).rejects.toThrow(/resources_reliable_since_check/);
    await expect(set('day', null).execute(admin.db)).rejects.toThrow(/resources_reliable_since_check/);
    await expect(set(null, '2025-01-01').execute(admin.db)).rejects.toThrow(/resources_reliable_since_check/);
    await expect(set('always', null).execute(admin.db)).rejects.toThrow(/check/);
    await sql`update resources set date_field = 'week_start' where id = ${id}`.execute(admin.db);
  });

  it('folds the Parameters into the Key Fields: their lists and the answers to their step go (DEC-RC-34)', async () => {
    const id = (await sql<{ id: string }>`select id from resources where key = 'p.d.journey'`.execute(admin.db)).rows[0]!.id;
    await sql`update resources set parameters = '{lead_source}' where id = ${id}`.execute(admin.db);
    await sql`insert into journey_records (resource_id, step, answer, user_id, user_name) values (${id}, 'parameters', 'nothing', 'u-an', 'An')`.execute(admin.db);
    const results = await migrate({ db: admin.db, schema, migrations: before('0029'), serviceUser: 'postgres' });
    expect(results.map((result) => [result.migrationName, result.status])).toEqual([['0028-parameters-into-key-fields', 'Success']]);
    const columns = await sql<{ name: string }>`select column_name as name from information_schema.columns where table_schema = ${schema} and table_name = 'resources' and column_name = 'parameters'`.execute(admin.db);
    expect(columns.rows).toEqual([]);
    const steps = await sql<{ step: string }>`select step from journey_records where resource_id = ${id}`.execute(admin.db);
    expect(steps.rows.map((row) => row.step)).not.toContain('parameters');
    await expect(sql`insert into journey_records (resource_id, step, answer, user_id, user_name) values (${id}, 'parameters', 'nothing', 'u-an', 'An')`.execute(admin.db)).rejects.toThrow(/journey_records_step_check/);
  });

  it('keeps whether a Resource is explored, none to start with (TR-ED-05)', async () => {
    const id = (await sql<{ id: string }>`select id from resources where key = 'p.d.journey'`.execute(admin.db)).rows[0]!.id;
    const results = await migrate({ db: admin.db, schema, migrations: before('0030'), serviceUser: 'postgres' });
    expect(results.map((result) => [result.migrationName, result.status])).toEqual([['0029-explored', 'Success']]);
    const explored = await sql<{ explored: boolean }>`select explored from resources where id = ${id}`.execute(admin.db);
    expect(explored.rows).toEqual([{ explored: false }]);
    await expect(sql`update resources set explored = null where id = ${id}`.execute(admin.db)).rejects.toThrow(/null/);
  });

  it('lets one Request wait per description from dbt reported as wrong, whoever sent it, and the others one per writer (FR-CV-17)', async () => {
    const id = (await sql<{ id: string }>`select id from resources where key = 'p.d.journey'`.execute(admin.db)).rows[0]!.id;
    const results = await migrate({ db: admin.db, schema, migrations: before('0031'), serviceUser: 'postgres' });
    expect(results.map((result) => [result.migrationName, result.status])).toEqual([['0030-description-reports', 'Success']]);
    const report = (writer: string, field: string | null) =>
      sql`insert into messages (type, subject_kind, subject_id, writer_id, params, state) values ('MSG-RES-10', 'resource', ${id}, ${writer}, ${JSON.stringify(field ? { field } : {})}::jsonb, 'waiting')`.execute(admin.db);
    await report('u-an', 'week_start');
    // The same writer reports another description; someone else the same one is refused, and joins it instead.
    await report('u-an', null);
    await expect(report('u-jan', 'week_start')).rejects.toThrow(/messages_one_waiting_report/);
    // The other Requests keep one waiting per writer, object and type.
    const query = (writer: string) =>
      sql`insert into messages (type, subject_kind, subject_id, writer_id, params, state) values ('MSG-QRY-01', 'query', 'q-1', ${writer}, '{}'::jsonb, 'waiting')`.execute(admin.db);
    await query('u-an');
    await expect(query('u-an')).rejects.toThrow(/messages_one_waiting_request/);
    await query('u-jan');
  });

  it('keeps the marks of a User on a conversation, only the three marks, and drops them with it (FR-CV-19)', async () => {
    const results = await migrate({ db: admin.db, schema, migrations: before('0032'), serviceUser: 'postgres' });
    expect(results.map((result) => [result.migrationName, result.status])).toEqual([['0031-message-marks', 'Success']]);
    const message = (await sql<{ id: string }>`insert into messages (type, subject_kind, subject_id, writer_id, params, state) values ('MSG-CNV-01', 'collection', 'c-1', 'u-an', '{}'::jsonb, 'open') returning id`.execute(admin.db)).rows[0]!.id;
    const mark = (user: string, name: string) => sql`insert into message_marks (message_id, user_id, mark) values (${message}, ${user}, ${name})`.execute(admin.db);
    await mark('u-an', 'followUp');
    await mark('u-an', 'starred');
    await mark('u-jan', 'followUp');
    await expect(mark('u-an', 'followUp')).rejects.toThrow(/message_marks_pkey/);
    await expect(mark('u-an', 'someday')).rejects.toThrow(/check/);
    await sql`delete from messages where id = ${message}`.execute(admin.db);
    expect((await sql<{ count: string }>`select count(*) as count from message_marks`.execute(admin.db)).rows[0]!.count).toBe('0');
  });

  it('makes each text of pitfalls of before one item, as written, by whoever last wrote it as the Log says; an empty text none (DEC-RC-36)', async () => {
    const journey = (await sql<{ id: string }>`select id from resources where key = 'p.d.journey'`.execute(admin.db)).rows[0]!.id;
    const resource = async (key: string, pitfalls: string) =>
      (
        await sql<{ id: string }>`insert into resources (key, display_name, name, requested_name, resource_type, project_id, node_id, level, pitfalls)
          values (${key}, ${key}, ${key}, ${key}, 'model', 'dbt-prod', ${`model.p.${key}`}, 2, ${pitfalls}) returning id`.execute(admin.db)
      ).rows[0]!.id;
    // As the published Resources held them in prod: a list of bullets, each a bold title and an explanation.
    const written = [
      '- **The current week is not complete.** Its leads still come in until Monday.',
      '- **A lead counts once per agency.** Leads sent to two agencies count twice in the total.',
    ].join('\n');
    await sql`update resources set pitfalls = ${`  ${written}\n`} where id = ${journey}`.execute(admin.db);
    const unlogged = await resource('p.d.unlogged', 'Do not average the position.');
    const blank = await resource('p.d.blank', '   ');
    const empty = await resource('p.d.empty', '');
    const log = (id: string, field: string, actorId: string | null, actor: string, at: string) =>
      sql`insert into resource_log (resource_id, log_id, params, actor_id, at) values (${id}, 'RES-005', ${JSON.stringify({ field, actor })}::jsonb, ${actorId}, ${at})`.execute(admin.db);
    // Jan wrote the pitfalls first, An last; a later change of the intended use is not theirs.
    await log(journey, 'pitfalls', 'u-jan', 'Jan Peeters', '2026-11-10T09:00:00Z');
    await log(journey, 'pitfalls', 'u-an', 'An Claes', '2026-11-14T15:30:00Z');
    await log(journey, 'intendedUse', 'u-bo', 'Bo Smet', '2026-11-20T08:00:00Z');
    await log(blank, 'pitfalls', 'u-an', 'An Claes', '2026-11-14T15:30:00Z');
    // A Known Gap of before, which stays as it is: not from the EDA, no issue.
    await sql`insert into known_gaps (resource_id, text, added_by, added_by_name, added_at) values (${journey}, 'No partner leads before March.', 'u-an', 'An Claes', now())`.execute(admin.db);

    const results = await migrate({ db: admin.db, schema, migrations: before('0033'), serviceUser: 'postgres' });
    expect(results.map((result) => [result.migrationName, result.status])).toEqual([['0032-pitfalls-as-items', 'Success']]);

    const items = await sql<{ resourceId: string; text: string; addedBy: string | null; addedByName: string | null; addedAt: Date | null; eda: unknown; issue: boolean }>`
      select resource_id, text, added_by, added_by_name, added_at, eda, issue from pitfalls order by added_at nulls last`.execute(admin.db);
    expect(items.rows).toEqual([
      { resourceId: journey, text: written, addedBy: 'u-an', addedByName: 'An Claes', addedAt: new Date('2026-11-14T15:30:00Z'), eda: null, issue: false },
      { resourceId: unlogged, text: 'Do not average the position.', addedBy: null, addedByName: null, addedAt: null, eda: null, issue: false },
    ]);
    expect(items.rows.map((row) => row.resourceId)).not.toContain(blank);
    expect(items.rows.map((row) => row.resourceId)).not.toContain(empty);
    const columns = await sql<{ name: string }>`select column_name as name from information_schema.columns where table_schema = ${schema} and table_name = 'resources' and column_name = 'pitfalls'`.execute(admin.db);
    expect(columns.rows).toEqual([]);
    expect((await sql<{ eda: unknown; issue: boolean }>`select eda, issue from known_gaps`.execute(admin.db)).rows).toEqual([{ eda: null, issue: false }]);

    // A pitfall is never empty nor longer than 2000 characters; an issue is only from the EDA; where it came from is an object.
    const add = (text: string, eda: object | null = null, issue = false) =>
      sql`insert into pitfalls (resource_id, text, eda, issue) values (${journey}, ${text}, ${eda === null ? null : JSON.stringify(eda)}::jsonb, ${issue})`.execute(admin.db);
    await expect(add('')).rejects.toThrow(/check/);
    await expect(add('x'.repeat(2001))).rejects.toThrow(/check/);
    await expect(add('Counted twice.', null, true)).rejects.toThrow(/pitfalls_issue_from_eda/);
    await expect(add('Counted twice.', ['distributionOfCategories'])).rejects.toThrow(/pitfalls_eda_object/);
    await add('Partner leads count twice.', { probe: 'distributionOfCategories', field: 'lead_source' }, true);
    await expect(sql`update known_gaps set issue = true`.execute(admin.db)).rejects.toThrow(/known_gaps_issue_from_eda/);
    await sql`update known_gaps set eda = ${JSON.stringify({ probe: 'nullsPerKeyField', field: null })}::jsonb, issue = true`.execute(admin.db);

    // Down: the items back as one text, joined by a blank line in their order; where they came from goes.
    await pitfallsAsItems.down(admin.db);
    const texts = await sql<{ id: string; pitfalls: string }>`select id, pitfalls from resources where id in (${journey}, ${unlogged}, ${blank})`.execute(admin.db);
    expect(Object.fromEntries(texts.rows.map((row) => [row.id, row.pitfalls]))).toEqual({
      [journey]: `${written}\n\nPartner leads count twice.`,
      [unlogged]: 'Do not average the position.',
      [blank]: '',
    });
    const gapColumns = await sql<{ name: string }>`select column_name as name from information_schema.columns where table_schema = ${schema} and table_name = 'known_gaps'`.execute(admin.db);
    expect(gapColumns.rows.map((row) => row.name)).not.toContain('eda');
    expect(gapColumns.rows.map((row) => row.name)).not.toContain('issue');
    const tables = await sql<{ name: string }>`select table_name as name from information_schema.tables where table_schema = ${schema} and table_name = 'pitfalls'`.execute(admin.db);
    expect(tables.rows).toEqual([]);
    // And up again: each text one item once more.
    await pitfallsAsItems.up(admin.db);
    expect((await sql<{ text: string }>`select text from pitfalls where resource_id = ${journey}`.execute(admin.db)).rows).toEqual([{ text: `${written}\n\nPartner leads count twice.` }]);
  });

  it('keeps one Request for a list open per writer, Resource and identity, and says what the decisions of before were about (DEC-ED-60, MSG-RES-12)', async () => {
    const id = (await sql<{ id: string }>`select id from resources where key = 'p.d.journey'`.execute(admin.db)).rows[0]!.id;
    // A decision of before on a description from dbt, and one on a query.
    const decision = (kind: string) =>
      sql<{ id: string }>`insert into messages (type, subject_kind, subject_id, writer_id, params, state) values ('MSG-CNV-05', ${kind}, ${kind === 'resource' ? id : 'q-2'}, 'u-dirk', '{"outcome": "accepted"}'::jsonb, null) returning id`.execute(admin.db);
    const onResource = (await decision('resource')).rows[0]!.id;
    const onQuery = (await decision('query')).rows[0]!.id;
    const results = await migrate({ db: admin.db, schema, migrations: before('0034'), serviceUser: 'postgres' });
    expect(results.map((result) => [result.migrationName, result.status])).toEqual([['0033-list-requests', 'Success']]);
    const about = await sql<{ id: string; about: string | null }>`select id, params->>'about' as about from messages where id in (${onResource}, ${onQuery})`.execute(admin.db);
    expect(Object.fromEntries(about.rows.map((row) => [row.id, row.about]))).toEqual({ [onResource]: 'description', [onQuery]: null });

    const ask = (writer: string, identity: string, state = 'waiting') =>
      sql`insert into messages (type, subject_kind, subject_id, writer_id, params, state) values ('MSG-RES-12', 'resource', ${id}, ${writer}, ${JSON.stringify({ identity })}::jsonb, ${state})`.execute(admin.db);
    // One writer asks a list for each Entity the Resource points to; another writer the same one.
    await ask('u-an', 'office.officeId');
    await ask('u-an', 'agent.agentId');
    await ask('u-jan', 'office.officeId');
    await expect(ask('u-an', 'office.officeId')).rejects.toThrow(/messages_one_open_list/);
    // Accepted, it is still open; once listed or refused, a new one may be asked.
    await sql`update messages set state = 'accepted' where type = 'MSG-RES-12' and writer_id = 'u-an' and params->>'identity' = 'office.officeId'`.execute(admin.db);
    await expect(ask('u-an', 'office.officeId')).rejects.toThrow(/messages_one_open_list/);
    await sql`update messages set state = 'listed' where type = 'MSG-RES-12' and writer_id = 'u-an' and params->>'identity' = 'office.officeId'`.execute(admin.db);
    await ask('u-an', 'office.officeId');
    // The other Requests keep one waiting per writer, object and type.
    const query = (writer: string) =>
      sql`insert into messages (type, subject_kind, subject_id, writer_id, params, state) values ('MSG-QRY-01', 'query', 'q-3', ${writer}, '{}'::jsonb, 'waiting')`.execute(admin.db);
    await query('u-an');
    await expect(query('u-an')).rejects.toThrow(/messages_one_waiting_request/);
  });

  it('moves to Notes: the Known Gaps become Gaps with their scope, the pitfalls one text, and what the EDA recorded a Note of that origin (DEC-RC-43, DEC-RC-45)', async () => {
    const resource = async (key: string, modelType: string | null = null) =>
      (
        await sql<{ id: string }>`insert into resources (key, display_name, name, requested_name, resource_type, project_id, node_id, level, model_type)
          values (${key}, ${key}, ${key}, ${key}, 'model', 'dbt-prod', ${`model.p.${key}`}, 2, ${modelType}) returning id`.execute(admin.db)
      ).rows[0]!.id;
    const id = async (key: string) => (await sql<{ id: string }>`select id from resources where key = ${key}`.execute(admin.db)).rows[0]!.id;
    const [journey, unlogged, blank] = [await id('p.d.journey'), await id('p.d.unlogged'), await id('p.d.blank')];
    // A Resource of leads per week: an aggregate whose period is week_start, its Date Field from its table type.
    const leads = await resource('p.d.lead_weeks', 'aggregate');
    const field = (resourceId: string, name: string, position: number, type: string) =>
      sql`insert into resource_fields (resource_id, name, position, data_type) values (${resourceId}, ${name}, ${position}, ${type})`.execute(admin.db);
    await field(leads, 'week_start', 1, 'DATE');
    await field(leads, 'lead_source', 2, 'STRING');
    await field(leads, 'lead_count', 3, 'INT64');
    await field(leads, 'score', 4, 'FLOAT64');
    await sql`insert into resource_type_fields (resource_id, field, role, origin) values (${leads}, 'week_start', 'period', 'here')`.execute(admin.db);
    // A Resource without any date field to hold a period on.
    const plain = await resource('p.d.plain');
    await field(plain, 'agent_id', 1, 'STRING');

    const gap = (resourceId: string, text: string, scope: object | null, eda: object | null = null, issue = false, by: [string, string, string] | null = null) =>
      sql`insert into known_gaps (resource_id, text, scope, eda, issue, added_by, added_by_name, added_at)
        values (${resourceId}, ${text}, ${scope === null ? null : JSON.stringify(scope)}::jsonb, ${eda === null ? null : JSON.stringify(eda)}::jsonb, ${issue},
          ${by?.[0] ?? null}, ${by?.[1] ?? null}, ${by?.[2] ?? null})`.execute(admin.db);
    const jan: [string, string, string] = ['u-jan', 'Jan Peeters', '2026-11-10T09:00:00Z'];
    const an: [string, string, string] = ['u-an', 'An Claes', '2026-11-20T14:00:00Z'];
    // As they were in prod: free text, two lines, without who added it.
    await gap(leads, 'No partner leads before March.\nThey were loaded from April 2025 on.', null);
    // A period on the Date Field of the Resource, rows one of two sources, and the field it concerns.
    await gap(leads, 'No partner or fair leads in the first two months of 2025.', { period: { from: '2025-01-01', to: '2025-02-28' }, rows: { field: 'lead_source', is: 'oneOf', values: ['partner', 'fair'] }, fields: ['lead_count'] }, null, false, jan);
    // A period open at its start on a date field it names, rows one value of a number; one day; rows empty.
    await gap(leads, 'Scores of 1.5 were guessed until 2025.', { period: { from: null, to: '2024-12-31', dateField: 'week_start' }, rows: { field: 'score', is: 'oneOf', values: ['1.5'] } }, null, false, jan);
    await gap(leads, 'No source on the day of the migration.', { period: { from: '2026-10-21', to: '2026-10-21' }, rows: { field: 'lead_source', is: 'empty' } }, null, false, an);
    // A period on a Resource without a date field: it stays in words.
    await gap(plain, 'Agents were not loaded in 2024.', { period: { from: '2024-01-01', to: '2024-12-31' } }, null, false, an);
    // Recorded from the EDA: a Known Gap, and one read as A problem, with the Signal its writer sent with it.
    await gap(leads, 'Fair leads have no source before 2025.', { fields: ['lead_source'] }, { probe: 'distributionOfCategories', field: 'lead_source' }, false, an);
    await gap(leads, 'Partner leads count twice.', null, { probe: 'distributionOfCategories', field: 'lead_source' }, true, an);
    const signal = (writer: string, at: string, on = leads) =>
      sql<{ id: string }>`insert into messages (type, subject_kind, subject_id, writer_id, params, state, created_at)
        values ('MSG-CNV-03', 'resource', ${on}, ${writer}, '{}'::jsonb, 'open', ${at}) returning id`.execute(admin.db);
    const sent = (await signal('u-an', '2026-11-20T14:00:05Z')).rows[0]!.id;
    await signal('u-jan', '2026-11-20T14:00:02Z');
    await signal('u-an', '2026-11-20T16:00:00Z');
    // The pitfalls of the leads as items, and two recorded from the EDA, one of them an issue.
    const pitfall = (text: string, eda: object | null = null, issue = false) =>
      sql`insert into pitfalls (resource_id, text, eda, issue, added_by, added_by_name, added_at) values (${leads}, ${text}, ${eda === null ? null : JSON.stringify(eda)}::jsonb, ${issue}, 'u-an', 'An Claes', ${an[2]})`.execute(admin.db);
    await pitfall('A week runs **Monday to Sunday**.');
    await pitfall('Do not add up **lead_count** over sources.');
    await pitfall('One row per week and source.', { probe: 'grainHolds', field: null });
    await pitfall('Partner leads count twice in **lead_count**.', { probe: 'volumeOverTime', field: 'week_start' }, true);

    const results = await migrate({ db: admin.db, schema, migrations: before('0035'), serviceUser: 'postgres' });
    expect(results.map((result) => [result.migrationName, result.status])).toEqual([['0034-notes', 'Success']]);

    // The pitfalls one text, its items in their order joined by a blank line; what the EDA recorded is not in it.
    const texts = await sql<{ id: string; pitfalls: string }>`select id, pitfalls from resources where id in (${journey}, ${unlogged}, ${blank}, ${leads})`.execute(admin.db);
    expect(Object.fromEntries(texts.rows.map((row) => [row.id, row.pitfalls]))).toEqual({
      [journey]: expect.stringContaining('**The current week is not complete.**'),
      [unlogged]: 'Do not average the position.',
      [blank]: '',
      [leads]: 'A week runs **Monday to Sunday**.\n\nDo not add up **lead_count** over sources.',
    });

    const notes = await sql<Record<string, unknown>>`
      select number, resource_id, type, status, title, body, conditions, about, origin, eda_probe, eda_field, eda_run_id, signal_id, added_by_name, added_at
      from notes order by number`.execute(admin.db);
    const made = notes.rows.map(({ number: _number, ...note }) => note);
    const note = (resourceId: string, type: string, title: string, rest: Record<string, unknown> = {}) => ({
      resourceId: resourceId,
      type,
      status: type === 'observation' ? null : 'open',
      title,
      body: '',
      conditions: [],
      about: [],
      origin: 'web',
      edaProbe: null,
      edaField: null,
      edaRunId: null,
      signalId: null,
      addedByName: null,
      addedAt: null,
      ...rest,
    });
    const byAn = { addedByName: 'An Claes', addedAt: new Date(an[2]) };
    const byJan = { addedByName: 'Jan Peeters', addedAt: new Date(jan[2]) };
    const lead = { origin: 'eda', edaProbe: 'distributionOfCategories', edaField: 'lead_source', ...byAn };
    expect(made).toEqual([
      // The Known Gap of the tests before, with who added it; where in the EDA it came from went with 0032 down.
      note(journey, 'gap', 'No partner leads before March.', { addedByName: 'An Claes', addedAt: expect.any(Date) }),
      note(leads, 'gap', 'No partner leads before March.', { body: 'No partner leads before March.\nThey were loaded from April 2025 on.' }),
      note(leads, 'gap', 'No partner or fair leads in the first two months of 2025.', {
        conditions: [
          { field: 'week_start', operator: 'between', values: ['2025-01-01', '2025-02-28'] },
          { field: 'lead_source', operator: 'in', values: ['partner', 'fair'] },
        ],
        about: ['lead_count'],
        ...byJan,
      }),
      note(leads, 'gap', 'Scores of 1.5 were guessed until 2025.', {
        conditions: [
          { field: 'week_start', operator: 'le', values: ['2024-12-31'] },
          { field: 'score', operator: 'eq', values: [1.5] },
        ],
        ...byJan,
      }),
      note(leads, 'gap', 'No source on the day of the migration.', {
        conditions: [
          { field: 'week_start', operator: 'eq', values: ['2026-10-21'] },
          { field: 'lead_source', operator: 'isNull', values: [] },
        ],
        ...byAn,
      }),
      note(plain, 'gap', 'Agents were not loaded in 2024.', { body: 'Holds from 2024-01-01 until 2024-12-31; the Known Gap it was made from named no date field for its period.', ...byAn }),
      note(leads, 'gap', 'Fair leads have no source before 2025.', { about: ['lead_source'], ...lead }),
      note(leads, 'issue', 'Partner leads count twice.', { about: ['lead_source'], signalId: sent, ...lead }),
      note(leads, 'observation', 'One row per week and source.', { origin: 'eda', edaProbe: 'grainHolds', ...byAn }),
      note(leads, 'issue', 'Partner leads count twice in **lead_count**.', { origin: 'eda', edaProbe: 'volumeOverTime', edaField: 'week_start', about: ['week_start'], ...byAn }),
    ]);
    // Each in the Log of its Resource, with its code.
    const numbers = notes.rows.map((row) => row.number as string);
    const logged = await sql<{ code: string; from: string }>`select params ->> 'code' as code, params ->> 'from' as from from resource_log where log_id = 'NTE-008' order by id`.execute(admin.db);
    expect(logged.rows.map((row) => row.code)).toEqual(['GAP', 'GAP', 'GAP', 'GAP', 'GAP', 'GAP', 'GAP', 'ISS', 'OBS', 'ISS'].map((prefix, place) => `${prefix}-${numbers[place]}`));
    expect(logged.rows.map((row) => row.from)).toEqual([...Array(8).fill('knownGap'), 'pitfall', 'pitfall']);
    const tables = await sql<{ name: string }>`select table_name as name from information_schema.tables where table_schema = ${schema} and table_name in ('known_gaps', 'pitfalls')`.execute(admin.db);
    expect(tables.rows).toEqual([]);

    // The rules of a Note: a status of its type, a title of one line, an origin with what it needs; never deleted, its
    // number, Resource, type and origin fixed, and once removed, it stays as it was.
    const insert = (type: string, status: string | null, title = 'A Note.', origin = 'web', probe: string | null = null) =>
      sql<{ number: string }>`insert into notes (resource_id, type, status, title, origin, eda_probe) values (${leads}, ${type}, ${status}, ${title}, ${origin}, ${probe}) returning number`.execute(admin.db);
    await expect(insert('gap', 'fixed')).rejects.toThrow(/notes_status_of_type/);
    await expect(insert('observation', 'open')).rejects.toThrow(/notes_status_of_type/);
    await expect(insert('issue', 'open', 'Two\nlines.')).rejects.toThrow(/check/);
    await expect(insert('issue', 'open', 'From the EDA.', 'eda')).rejects.toThrow(/notes_from_eda/);
    await expect(insert('issue', 'open', 'By hand.', 'web', 'grainHolds')).rejects.toThrow(/notes_from_eda/);
    const fresh = (await insert('issue', 'wontfix')).rows[0]!.number;
    expect(Number(fresh)).toBeGreaterThan(Number(numbers.at(-1)));
    await expect(sql`delete from notes where number = ${fresh}`.execute(admin.db)).rejects.toThrow(/never deleted/);
    await expect(sql`update notes set type = 'gap', status = 'open' where number = ${fresh}`.execute(admin.db)).rejects.toThrow(/stay as it was written/);
    await sql`update notes set removed_by = 'u-an', removed_by_name = 'An Claes', removed_at = now() where number = ${fresh}`.execute(admin.db);
    await expect(sql`update notes set title = 'Changed.' where number = ${fresh}`.execute(admin.db)).rejects.toThrow(/stays as it was removed/);
    await expect(sql`update notes set removed_at = null, removed_by_name = null where number = ${fresh}`.execute(admin.db)).rejects.toThrow(/stays as it was removed/);
    // A Signal deleted leaves the Note, without it.
    await sql`delete from messages where id = ${sent}`.execute(admin.db);
    expect((await sql<{ signalId: string | null }>`select signal_id from notes where number = ${numbers[7]}`.execute(admin.db)).rows).toEqual([{ signalId: null }]);

    // Down: back to Known Gaps and pitfall items as far as they can be told back, the removed Note left out; up again,
    // Notes once more, numbered on from where the sequence was, as a number is never given twice.
    await notesMove.down(admin.db);
    expect(await count('known_gaps')).toBe(9);
    const items = await sql<{ text: string; eda: unknown }>`select text, eda from pitfalls where resource_id = ${leads} order by id`.execute(admin.db);
    expect(items.rows).toEqual([
      { text: 'A week runs **Monday to Sunday**.\n\nDo not add up **lead_count** over sources.', eda: null },
      { text: 'One row per week and source.', eda: { probe: 'grainHolds', field: null } },
    ]);
    await notesMove.up(admin.db);
    expect(await count('notes')).toBe(10);
    expect(Number((await sql<{ number: string }>`select min(number) as number from notes`.execute(admin.db)).rows[0]!.number)).toBeGreaterThan(Number(fresh));
  });

  it('keeps the fields that made Data Hub remove a Note, and keeps them, and who removed it, once it is removed (DEC-UX-425)', async () => {
    const results = await migrate({ db: admin.db, schema, migrations: before('0036'), serviceUser: 'postgres' });
    expect(results.map((result) => [result.migrationName, result.status])).toEqual([['0035-notes-gone-fields', 'Success']]);
    const numbers = (await sql<{ number: string }>`select number from notes where removed_at is null order by number limit 2`.execute(admin.db)).rows.map((row) => row.number);
    const [byDataHub, byHand] = [numbers[0]!, numbers[1]!];
    // Only on a removed Note, and never empty.
    await expect(sql`update notes set gone_fields = '{lead_source}' where number = ${byDataHub}`.execute(admin.db)).rejects.toThrow(/notes_gone_fields/);
    await expect(sql`update notes set removed_by = 'datahub', removed_by_name = 'Data Hub', removed_at = now(), gone_fields = '{}' where number = ${byDataHub}`.execute(admin.db)).rejects.toThrow(/notes_gone_fields/);
    await sql`update notes set removed_by = 'datahub', removed_by_name = 'Data Hub', removed_at = now(), gone_fields = '{lead_source}' where number = ${byDataHub}`.execute(admin.db);
    await sql`update notes set removed_by = 'u-an', removed_by_name = 'An Claes', removed_at = now() where number = ${byHand}`.execute(admin.db);
    // Removed, who removed it and why stay as they are.
    await expect(sql`update notes set gone_fields = '{week_start}' where number = ${byDataHub}`.execute(admin.db)).rejects.toThrow(/stays as it was removed/);
    await expect(sql`update notes set removed_by = 'u-jan' where number = ${byHand}`.execute(admin.db)).rejects.toThrow(/stays as it was removed/);
    await expect(sql`update notes set gone_fields = '{week_start}' where number = ${byHand}`.execute(admin.db)).rejects.toThrow(/stays as it was removed/);

    // Down: the fields go, the Note stays removed by Data Hub, by name; up again, none is known.
    await notesGoneFields.down(admin.db);
    const columns = await sql<{ name: string }>`select column_name as name from information_schema.columns where table_schema = ${schema} and table_name = 'notes' and column_name = 'gone_fields'`.execute(admin.db);
    expect(columns.rows).toEqual([]);
    expect((await sql<{ name: string }>`select removed_by_name as name from notes where number = ${byDataHub}`.execute(admin.db)).rows).toEqual([{ name: 'Data Hub' }]);
    await notesGoneFields.up(admin.db);
    expect((await sql<{ fields: string[] | null }>`select gone_fields as fields from notes where number = ${byDataHub}`.execute(admin.db)).rows).toEqual([{ fields: null }]);
  });

  it('starts every EDA over: no Resource is explored, one at 4 · Explored is 3 · Confirmed again with its Log and its Owner told (DEC-ED-125, FR-MR-07)', async () => {
    const collection = (
      await sql<{ id: string }>`
        insert into collections (name, description, icon, owner_unit_id, owner_unit_email, owner_unit_name, created_by, created_by_name)
        values ('Leads', 'Leads.', 'house', 'g-leads', 'leads@example.com', 'Leads', 'u-an', 'An Claes') returning id`.execute(admin.db)
    ).rows[0]!.id;
    const resource = async (key: string, level: number, explored: boolean, inCollection: boolean) =>
      (
        await sql<{ id: string }>`insert into resources (key, display_name, name, requested_name, resource_type, project_id, node_id, level, explored, collection_id, published_at)
          values (${key}, ${key}, ${key}, ${key}, 'model', 'dbt-prod', ${`model.p.${key}`}, ${level}, ${explored}, ${inCollection ? collection : null}, ${inCollection ? new Date('2026-11-20T09:00:00Z') : null})
          returning id`.execute(admin.db)
      ).rows[0]!.id;
    const explored = await resource('p.d.explored', 4, true, true);
    // Explored below 3 · Confirmed, it waits there (DEC-MR-21); outside a Collection, it has no Owner to tell.
    const waiting = await resource('p.d.waiting', 2, true, true);
    const loose = await resource('p.d.loose', 4, true, false);
    const confirmed = await resource('p.d.confirmed', 3, false, true);
    const ids = [explored, waiting, loose, confirmed];

    const results = await migrate({ db: admin.db, schema, migrations, serviceUser: 'postgres' });
    expect(results.map((result) => [result.migrationName, result.status])).toEqual([
      ['0036-eda-start-over', 'Success'],
      ['0037-hidden-fields', 'Success'],
      ['0038-clearance', 'Success'],
      ['0039-clearance-everywhere', 'Success'],
      ['0040-confirmation-lapsed', 'Success'],
      ['0041-publication-taken-back', 'Success'],
    ]);
    const levels = await sql<{ key: string; level: number; explored: boolean }>`select key, level, explored from resources where id in (${sql.join(ids)}) order by key`.execute(admin.db);
    expect(levels.rows).toEqual([
      { key: 'p.d.confirmed', level: 3, explored: false },
      { key: 'p.d.explored', level: 3, explored: false },
      { key: 'p.d.loose', level: 3, explored: false },
      { key: 'p.d.waiting', level: 2, explored: false },
    ]);
    expect((await sql`select count(*)::int as count from resources where explored`.execute(admin.db)).rows).toEqual([{ count: 0 }]);
    // A drop is in the Log of its Resource, as when its EDA goes; a Level that stays writes nothing.
    const log = await sql<{ resourceId: string; params: unknown }>`select resource_id as "resourceId", params from resource_log where log_id = 'MAT-021' and resource_id in (${sql.join(ids)}) order by resource_id`.execute(admin.db);
    expect(log.rows).toEqual(
      [explored, loose].sort().map((resourceId) => ({ resourceId, params: { level: '3', reason: 'eda' } })),
    );
    // Its Owner is told, in a Collection only, that it stays published.
    const messages = await sql<{ subjectId: string; params: unknown }>`select subject_id as "subjectId", params from messages where type = 'MSG-RES-05' and subject_id in (${sql.join(ids)})`.execute(admin.db);
    expect(messages.rows).toEqual([{ subjectId: explored, params: { from: '4', to: '3', cause: 'eda', published: 'yes' } }]);
  });
  it('starts Hidden Fields without a change for colleagues: none on a published Resource, every field but what it stands on for one not published (DEC-RC-48)', async () => {
    await hiddenFields.down(admin.db);
    const resource = async (key: string, published: boolean) =>
      (
        await sql<{ id: string }>`insert into resources (key, display_name, name, requested_name, resource_type, project_id, node_id, level, key_fields, partition_field, published_at)
          values (${key}, ${key}, ${key}, ${key}, 'model', 'dbt-prod', ${`model.p.${key}`}, 2, ${['draft_id']}, 'day', ${published ? new Date('2026-11-20T09:00:00Z') : null})
          returning id`.execute(admin.db)
      ).rows[0]!.id;
    const shown = await resource('p.d.shown', true);
    const draft = await resource('p.d.draft', false);
    for (const id of [shown, draft]) {
      for (const [position, name] of ['draft_id', 'day', 'agent_id', 'price'].entries()) {
        await sql`insert into resource_fields (resource_id, name, position, data_type) values (${id}, ${name}, ${position + 1}, 'STRING')`.execute(admin.db);
      }
    }
    await hiddenFields.up(admin.db);
    // Its Key Field and its partition column stay visible; the rest is hidden, by Data Hub, with one entry in its Log.
    const rows = await sql<{ resourceId: string; field: string; hiddenBy: string | null }>`
      select resource_id as "resourceId", field, hidden_by as "hiddenBy" from hidden_fields where resource_id in (${shown}, ${draft}) order by field`.execute(admin.db);
    expect(rows.rows).toEqual([
      { resourceId: draft, field: 'agent_id', hiddenBy: null },
      { resourceId: draft, field: 'price', hiddenBy: null },
    ]);
    const log = await sql<{ resourceId: string; params: unknown }>`select resource_id as "resourceId", params from resource_log where log_id = 'RES-025' and resource_id in (${shown}, ${draft})`.execute(admin.db);
    expect(log.rows).toEqual([{ resourceId: draft, params: { actor: 'Data Hub', fields: 'agent_id, price', reason: 'move' } }]);
  });

  it('starts Clearance in every Collection at once: every field common, a hidden one Not Offered, every Resource confirmed by Data Hub (DEC-PL-32)', async () => {
    await clearanceEverywhere.down(admin.db);
    const collection = async (name: string, visibility: 'private' | 'public', dissolved = false) =>
      (
        await sql<{ id: string }>`
          insert into collections (name, description, icon, owner_unit_id, owner_unit_email, owner_unit_name, created_by, created_by_name, visibility, dissolved_at)
          values (${name}, 'About it.', 'house', 'g-owner', null, 'Owners', 'u-an', 'An Claes', ${visibility}, ${dissolved ? new Date('2026-11-01T09:00:00Z') : null}) returning id`.execute(admin.db)
      ).rows[0]!.id;
    const resource = async (key: string, collectionId: string, withdrawn = false) => {
      const id = (
        await sql<{ id: string }>`insert into resources (key, display_name, name, requested_name, resource_type, project_id, node_id, level, key_fields, partition_field, collection_id, published_at, withdrawn_at)
          values (${key}, ${key}, ${key}, ${key}, 'model', 'dbt-prod', ${`model.p.${key}`}, 3, ${['lead_id']}, 'day', ${collectionId}, ${new Date('2026-11-20T09:00:00Z')}, ${withdrawn ? new Date('2026-12-01T09:00:00Z') : null})
          returning id`.execute(admin.db)
      ).rows[0]!.id;
      for (const [position, name] of ['lead_id', 'day', 'email', 'notes'].entries()) {
        await sql`insert into resource_fields (resource_id, name, position, data_type) values (${id}, ${name}, ${position + 1}, 'STRING')`.execute(admin.db);
      }
      return id;
    };
    const open = await collection('Open leads', 'public');
    const closed = await collection('Closed leads', 'private');
    const shared = await collection('Shared leads', 'public');
    const everyone = await collection('Everyone leads', 'public');
    const gone = await collection('Gone leads', 'public', true);
    const empty = await collection('Empty leads', 'public');
    const leads = await resource('p.d.open_leads', open);
    const withdrawn = await resource('p.d.withdrawn_leads', open, true);
    const confirmed = await resource('p.d.closed_leads', closed);
    const sharedLeads = await resource('p.d.shared_leads', shared);
    const goneLeads = await resource('p.d.gone_leads', gone);
    // Hidden today: notes, and day, which the Resource stands on as its partition column, so it is never Not Offered.
    await sql`insert into hidden_fields (resource_id, field) values (${leads}, 'notes'), (${leads}, 'day')`.execute(admin.db);
    // An Owner labelled and confirmed one already; their label stays, and Data Hub confirms nothing again.
    await sql`insert into classifications (collection_id, name, personal) values (${closed}, 'common', false), (${closed}, 'personal-data', true)`.execute(admin.db);
    await sql`insert into field_classifications (resource_id, field, classification, set_by, set_by_name) values (${confirmed}, 'email', 'personal-data', 'u-an', 'An Claes')`.execute(admin.db);
    await sql`insert into clearance_confirmations (resource_id, confirmed_by, confirmed_by_name) values (${confirmed}, 'u-an', 'An Claes')`.execute(admin.db);
    // Clearances of their own: one for a Group, one for All Users.
    await sql`insert into clearances (collection_id, name, holders, lines) values (${shared}, 'sales', ${JSON.stringify([{ group: 'g-sales' }])}::jsonb, '[]'::jsonb),
      (${everyone}, 'all', ${JSON.stringify([{ allUsers: true }])}::jsonb, '[]'::jsonb)`.execute(admin.db);

    await clearanceEverywhere.up(admin.db);

    const ids = [open, closed, shared, everyone, gone, empty];
    const started = await sql<{ id: string; visibility: string; started: boolean }>`
      select id, visibility, clearance_started_at is not null as started from collections where id in (${sql.join(ids)})`.execute(admin.db);
    expect(Object.fromEntries(started.rows.map((row) => [row.id, [row.visibility, row.started]]))).toEqual({
      [open]: ['public', true],
      [closed]: ['private', true],
      // Its own Clearance says who sees it, and none is held by All Users: private from now on.
      [shared]: ['private', true],
      [everyone]: ['public', true],
      [gone]: ['public', false],
      [empty]: ['public', true],
    });
    const clearances = await sql<{ collectionId: string; name: string; holders: unknown }>`
      select collection_id as "collectionId", name, holders from clearances where collection_id in (${sql.join(ids)}) and deleted_at is null order by collection_id, name`.execute(admin.db);
    const named = (id: string) => clearances.rows.filter((row) => row.collectionId === id).map((row) => [row.name, row.holders]);
    expect(named(open)).toEqual([
      ['company', [{ allUsers: true }]],
      ['datateam', []],
      ['owner', []],
    ]);
    expect(named(closed).map(([name]) => name)).toEqual(['datateam', 'owner']);
    expect(named(shared).map(([name]) => name)).toEqual(['datateam', 'owner', 'sales']);
    expect(named(everyone).map(([name]) => name)).toEqual(['all', 'datateam', 'owner']);
    expect(named(gone)).toEqual([]);
    expect(named(empty).map(([name]) => name)).toEqual(['company', 'datateam', 'owner']);
    const fixed = await sql<{ collectionId: string; name: string }>`select collection_id as "collectionId", name from classifications where collection_id in (${sql.join(ids)}) order by name`.execute(admin.db);
    expect(fixed.rows.filter((row) => row.collectionId === shared).map((row) => row.name)).toEqual(['common', 'personal-data']);
    expect(fixed.rows.filter((row) => row.collectionId === gone)).toEqual([]);

    const labels = await sql<{ resourceId: string; field: string; classification: string | null; setByName: string | null }>`
      select resource_id as "resourceId", field, classification, set_by_name as "setByName" from field_classifications
      where resource_id in (${sql.join([leads, withdrawn, confirmed, sharedLeads, goneLeads])}) order by field`.execute(admin.db);
    const labelsOf = (id: string) => Object.fromEntries(labels.rows.filter((row) => row.resourceId === id).map((row) => [row.field, row.classification]));
    expect(labelsOf(leads)).toEqual({ day: 'common', email: 'common', lead_id: 'common', notes: null });
    expect(labelsOf(confirmed)).toEqual({ day: 'common', email: 'personal-data', lead_id: 'common', notes: 'common' });
    expect(labelsOf(sharedLeads)).toEqual({ day: 'common', email: 'common', lead_id: 'common', notes: 'common' });
    expect(labelsOf(withdrawn)).toEqual({});
    expect(labelsOf(goneLeads)).toEqual({});
    expect(labels.rows.find((row) => row.resourceId === confirmed && row.field === 'email')?.setByName).toBe('An Claes');

    const confirmations = await sql<{ resourceId: string; confirmedBy: string | null; confirmedByName: string }>`
      select resource_id as "resourceId", confirmed_by as "confirmedBy", confirmed_by_name as "confirmedByName" from clearance_confirmations
      where resource_id in (${sql.join([leads, withdrawn, confirmed, sharedLeads, goneLeads])})`.execute(admin.db);
    expect(Object.fromEntries(confirmations.rows.map((row) => [row.resourceId, [row.confirmedBy, row.confirmedByName]]))).toEqual({
      [leads]: [null, 'Data Hub'],
      [confirmed]: ['u-an', 'An Claes'],
      [sharedLeads]: [null, 'Data Hub'],
    });
    const resourceLog = await sql<{ resourceId: string; params: unknown }>`
      select resource_id as "resourceId", params from resource_log where log_id = 'RES-029' and resource_id in (${sql.join([leads, withdrawn, confirmed, sharedLeads, goneLeads])}) order by resource_id`.execute(admin.db);
    expect(resourceLog.rows).toEqual([leads, sharedLeads].sort().map((resourceId) => ({ resourceId, params: { actor: 'Data Hub' } })));
    const collectionLog = await sql<{ collectionId: string; logId: string; params: unknown; actorId: string | null }>`
      select collection_id as "collectionId", log_id as "logId", params, actor_id as "actorId" from collection_log where collection_id in (${sql.join(ids)}) order by id`.execute(admin.db);
    const entries = (id: string) => collectionLog.rows.filter((row) => row.collectionId === id).map((row) => [row.logId, row.params, row.actorId]);
    expect(entries(open)).toEqual([
      ['COL-026', { actor: 'Data Hub' }, null],
      ['COL-016', { actor: 'Data Hub', clearance: 'open-leads.company' }, null],
    ]);
    expect(entries(closed)).toEqual([['COL-026', { actor: 'Data Hub' }, null]]);
    expect(entries(shared)).toEqual([
      ['COL-026', { actor: 'Data Hub' }, null],
      ['COL-004', { actor: 'Data Hub', visibility: 'private' }, null],
    ]);
    expect(entries(everyone)).toEqual([['COL-026', { actor: 'Data Hub' }, null]]);
    expect(entries(gone)).toEqual([]);

    // Run again, it starts nothing again: a Collection started stays as it is.
    await clearanceEverywhere.down(admin.db);
    expect((await sql<{ count: number }>`select count(*)::int as count from clearance_confirmations where confirmed_by is null`.execute(admin.db)).rows).toEqual([{ count: 0 }]);
    await clearanceEverywhere.up(admin.db);
    expect((await sql<{ count: number }>`select count(*)::int as count from clearances where collection_id = ${open} and name = 'company' and deleted_at is null`.execute(admin.db)).rows).toEqual([{ count: 1 }]);
  });

  it('takes back the Publication of a Resource that left its Collection published and was not opened again since (DEC-PL-44)', async () => {
    const collection = async (name: string) =>
      (
        await sql<{ id: string }>`
          insert into collections (name, description, icon, owner_unit_id, owner_unit_email, owner_unit_name, created_by, created_by_name)
          values (${name}, 'About it.', 'house', 'g-owner', null, 'Owners', 'u-an', 'An Claes') returning id`.execute(admin.db)
      ).rows[0]!.id;
    const leads = await collection('Leads that moved');
    const credit = await collection('Credit leads that came in');
    const published = new Date('2026-11-20T09:00:00Z');
    /** A Resource at a Level, in a Collection or none, published or not, with its Publication in its Log. */
    const resource = async (key: string, collectionId: string | null, publishedAt: Date | null) => {
      const id = (
        await sql<{ id: string }>`insert into resources (key, display_name, name, requested_name, resource_type, project_id, node_id, level, collection_id, published_at, published_by)
          values (${key}, ${key}, ${key}, ${key}, 'model', 'dbt-prod', ${`model.p.${key}`}, ${publishedAt ? 3 : 2}, ${collectionId}, ${publishedAt}, ${publishedAt ? 'An Claes' : null})
          returning id`.execute(admin.db)
      ).rows[0]!.id;
      if (publishedAt) {
        await sql`insert into resource_log (resource_id, log_id, params, actor_id, at) values (${id}, 'PUB-040', ${JSON.stringify({ owner: 'An Claes', level: '3' })}::jsonb, 'u-an', ${publishedAt})`.execute(admin.db);
      }
      return id;
    };
    const confirmation = (id: string, lapsed: boolean) =>
      sql`insert into resource_confirmations (resource_id, owner_id, owner_name, structure, types, descriptions, fields, lapsed_at)
        values (${id}, 'u-an', 'An Claes', 's', 't', 'd', '[]'::jsonb, ${lapsed ? new Date('2026-12-05T09:00:00Z') : null})`.execute(admin.db);
    /** Taken out of Leads that moved, as catalogue did until now: its Level down, its Confirmations lapsed, its Publication kept. */
    const leftLeads = async (id: string, to: string | null) => {
      await sql`update resources set collection_id = ${to}, level = 2 where id = ${id}`.execute(admin.db);
      await sql`insert into resource_log (resource_id, log_id, params, actor_id) values (${id}, 'COL-031', ${JSON.stringify({ collection: 'Leads that moved', actor: 'Dirk' })}::jsonb, 'u-dirk')`.execute(admin.db);
    };

    // Moved published, and waiting for its Confirmation in Credit leads that came in: taken back.
    const waiting = await resource('p.d.moved_waiting', leads, published);
    await confirmation(waiting, false);
    await sql`update resource_confirmations set lapsed_at = now() where resource_id = ${waiting}`.execute(admin.db);
    await leftLeads(waiting, credit);
    // Moved published, and confirmed in Credit leads that came in already: opened there, it keeps its Publication.
    const confirmed = await resource('p.d.moved_confirmed', leads, published);
    await confirmation(confirmed, true);
    await leftLeads(confirmed, credit);
    await confirmation(confirmed, false);
    await sql`insert into clearance_confirmations (resource_id, confirmed_by, confirmed_by_name) values (${confirmed}, 'u-kim', 'Kim')`.execute(admin.db);
    // Taken out published, and Without a Collection since: taken back.
    const loose = await resource('p.d.taken_out', leads, published);
    await confirmation(loose, true);
    await leftLeads(loose, null);
    // Published in its own Collection, never moved: kept. Never published, moved: nothing to take back.
    const home = await resource('p.d.home', leads, published);
    await confirmation(home, false);
    const draft = await resource('p.d.draft_moved', leads, null);
    await leftLeads(draft, credit);
    const ids = [waiting, confirmed, loose, home, draft];
    const state = async () =>
      Object.fromEntries(
        (await sql<{ id: string; publishedAt: Date | null; publishedBy: string | null; level: number }>`
          select id, published_at, published_by, level from resources where id in (${sql.join(ids)})`.execute(admin.db)).rows.map((row) => [row.id, [row.publishedAt !== null, row.publishedBy, row.level]]),
      );

    await publicationTakenBack.up(admin.db);

    expect(await state()).toEqual({
      [waiting]: [false, null, 2],
      [confirmed]: [true, 'An Claes', 2],
      [loose]: [false, null, 2],
      [home]: [true, 'An Claes', 3],
      [draft]: [false, null, 2],
    });
    const taken = await sql<{ resourceId: string; params: unknown; actorId: string | null }>`
      select resource_id as "resourceId", params, actor_id as "actorId" from resource_log where log_id = 'RES-030' and resource_id in (${sql.join(ids)}) order by resource_id`.execute(admin.db);
    expect(taken.rows).toEqual([waiting, loose].sort().map((resourceId) => ({ resourceId, params: { collection: 'Leads that moved', actor: 'Data Hub' }, actorId: null })));
    // Its Publication before stays in its Log.
    expect((await sql<{ count: number }>`select count(*)::int as count from resource_log where log_id = 'PUB-040' and resource_id in (${waiting}, ${loose})`.execute(admin.db)).rows).toEqual([{ count: 2 }]);

    // Back: published again as its last Publication left it; one taken out since stays as it is.
    await sql`insert into resource_log (resource_id, log_id, params, actor_id) values (${loose}, 'COL-031', ${JSON.stringify({ collection: 'Credit leads that came in', actor: 'Dirk' })}::jsonb, 'u-dirk')`.execute(admin.db);
    await publicationTakenBack.down(admin.db);
    const back = await state();
    expect(back[waiting]).toEqual([true, 'An Claes', 2]);
    expect(back[loose]).toEqual([false, null, 2]);
    expect((await sql<{ publishedAt: Date }>`select published_at from resources where id = ${waiting}`.execute(admin.db)).rows[0]?.publishedAt).toEqual(published);
  });
});
