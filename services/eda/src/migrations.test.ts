import { randomBytes } from 'node:crypto';
import { createDatabase, migrate } from '@datahub/db';
import { sql } from 'kysely';
import { afterAll, describe, expect, it } from 'vitest';
import { migrations } from './migrations/index.js';
import * as seen from './migrations/0004-seen.js';
import * as runRows from './migrations/0006-run-rows.js';

// A Postgres to run against: CI starts one; locally, set DATAHUB_TEST_DATABASE_URL.
const url = process.env.DATAHUB_TEST_DATABASE_URL;
if (!url && process.env.CI) {
  throw new Error('DATAHUB_TEST_DATABASE_URL must be set in CI');
}

/** The migrations up to, not including, the one of this name. */
const before = (name: string) => Object.fromEntries(Object.entries(migrations).filter(([migration]) => migration < name));

describe.skipIf(!url)('eda migrations', () => {
  const schema = `eda_migrations_${randomBytes(4).toString('hex')}`;
  const admin = createDatabase<unknown>({ connectionString: url }, schema);

  afterAll(async () => {
    await sql`drop schema if exists ${sql.id(schema)} cascade`.execute(admin.db);
    await admin.close();
  });

  it('keep of the readings Expected as Seen, by who read it and when, and remove Known and A problem (DEC-ED-78, DEC-RC-45)', async () => {
    await migrate({ db: admin.db, schema, migrations: before('0004'), serviceUser: 'postgres' });
    // Two EDAs as in prod: readings on the table as a whole, on fields and on a segment, of three Users.
    const eda = '3f6a2b1c-4d5e-4f60-8a71-9b2c3d4e5f60';
    const other = '4a7b3c2d-5e6f-4a71-9b82-0c3d4e5f6a71';
    await sql`
      insert into edas (id, resource_id, started_by_id, started_by_name)
      values (${eda}, '6f1c2b4e-8a1d-4c3e-9f20-1b2c3d4e5f60', '103', 'Dirk Vos'),
             (${other}, '7a2d3c5f-9b2e-4d4f-8a31-2c3d4e5f6a71', '104', 'Mia Peeters')`.execute(admin.db);
    await sql`
      insert into eda_readings (eda_id, probe, subject, reading, by_id, by_name, at)
      values (${eda}, 'grainHolds', '', 'expected', '103', 'Dirk Vos', '2026-11-20T09:00:00Z'),
             (${eda}, 'nullsPerKeyField', 'lead_source', 'expected', '104', 'Mia Peeters', '2026-11-20T09:05:00Z'),
             (${eda}, 'nullsPerKeyField', 'lead_channel', 'known', '103', 'Dirk Vos', '2026-11-20T09:06:00Z'),
             (${eda}, 'distributionOfNumbers', 'lead_count · lead_channel is partner', 'problem', '103', 'Dirk Vos', '2026-11-20T09:07:00Z'),
             (${other}, 'dateRange', 'created_at', 'expected', '105', 'An Claes', '2026-11-21T10:00:00Z'),
             (${other}, 'nullsPerKeyField', 'channel', 'problem', '105', 'An Claes', '2026-11-21T10:01:00Z')`.execute(admin.db);

    const results = await migrate({ db: admin.db, schema, migrations: before('0005'), serviceUser: 'postgres' });
    expect(results.map((result) => [result.migrationName, result.status])).toEqual([['0004-seen', 'Success']]);

    const marks = await sql<Record<string, unknown>>`select * from eda_seen order by at`.execute(admin.db);
    expect(marks.rows).toEqual([
      { edaId: eda, probe: 'grainHolds', subject: '', byId: '103', byName: 'Dirk Vos', at: new Date('2026-11-20T09:00:00Z') },
      { edaId: eda, probe: 'nullsPerKeyField', subject: 'lead_source', byId: '104', byName: 'Mia Peeters', at: new Date('2026-11-20T09:05:00Z') },
      { edaId: other, probe: 'dateRange', subject: 'created_at', byId: '105', byName: 'An Claes', at: new Date('2026-11-21T10:00:00Z') },
    ]);
    // One mark per result: marked again, it is the same row.
    await expect(sql`insert into eda_seen (eda_id, probe, subject, by_id, by_name) values (${eda}, 'grainHolds', '', '104', 'Mia Peeters')`.execute(admin.db)).rejects.toThrow(
      /eda_seen_pkey/,
    );
    // It goes with its EDA.
    await sql`delete from edas where id = ${other}`.execute(admin.db);
    expect((await sql`select 1 from eda_seen where eda_id = ${other}`.execute(admin.db)).rows).toEqual([]);

    // Down, every mark is a reading Expected again; up again, they are marks.
    await seen.down(admin.db);
    const readings = await sql<{ subject: string; reading: string }>`select subject, reading from eda_readings order by at`.execute(admin.db);
    expect(readings.rows).toEqual([
      { subject: '', reading: 'expected' },
      { subject: 'lead_source', reading: 'expected' },
    ]);
    await expect(sql`insert into eda_readings (eda_id, probe, subject, reading, by_id, by_name) values (${eda}, 'dateRange', 'x', 'fine', '1', 'A')`.execute(admin.db)).rejects.toThrow(
      /check/,
    );
    await seen.up(admin.db);
    expect((await sql`select subject from eda_seen`.execute(admin.db)).rows).toHaveLength(2);
  });

  it('remove what is stored under Where gaps cluster, now part of Nulls per Key Field (DEC-ED-95), and keep the rest', async () => {
    const eda = '5b8c4d3e-6f70-4b82-8c93-1d4e5f6a7b82';
    await sql`insert into edas (id, resource_id, started_by_id, started_by_name) values (${eda}, '8b3e4d6a-0c3f-4e5a-9b42-3d4e5f6a7b82', '103', 'Dirk Vos')`.execute(admin.db);
    await sql`insert into eda_probes (eda_id, probe, fields, added_by_id, added_by_name) values (${eda}, 'whereGapsCluster', '[]', '103', 'Dirk Vos'), (${eda}, 'nullsPerKeyField', '[]', '103', 'Dirk Vos')`.execute(admin.db);
    await sql`insert into eda_seen (eda_id, probe, subject, by_id, by_name) values (${eda}, 'whereGapsCluster', 'lead_source', '103', 'Dirk Vos'), (${eda}, 'nullsPerKeyField', 'lead_source', '103', 'Dirk Vos')`.execute(
      admin.db,
    );

    const results = await migrate({ db: admin.db, schema, migrations: before('0006'), serviceUser: 'postgres' });
    expect(results.map((result) => [result.migrationName, result.status])).toEqual([['0005-where-gaps-cluster', 'Success']]);
    expect((await sql`select probe from eda_probes where eda_id = ${eda}`.execute(admin.db)).rows).toEqual([{ probe: 'nullsPerKeyField' }]);
    expect((await sql`select probe from eda_seen where eda_id = ${eda}`.execute(admin.db)).rows).toEqual([{ probe: 'nullsPerKeyField' }]);
  });

  it('keep the rows a run read beside its bytes, none for a run made before (DEC-UX-426)', async () => {
    const eda = '6c9d5e4f-7a81-4c93-9da4-2e5f6a7b8c93';
    const old = '7d0e6f5a-8b92-4da4-8eb5-3f6a7b8c9da4';
    await sql`insert into edas (id, resource_id, started_by_id, started_by_name) values (${eda}, '9c4f5e7b-1d4a-4f6b-8c53-4e5f6a7b8c93', '103', 'Dirk Vos')`.execute(admin.db);
    await sql`
      insert into eda_runs (id, eda_id, probe, fields, params, ran_by_id, ran_by_name, ran_at, bytes, query_run_id)
      values (${old}, ${eda}, 'grainHolds', '["lead_id"]', '{}', '103', 'Dirk Vos', '2026-11-20T09:00:00Z', 36000000, 'q-1')`.execute(admin.db);

    const results = await migrate({ db: admin.db, schema, migrations: before('0007'), serviceUser: 'postgres' });
    expect(results.map((result) => [result.migrationName, result.status])).toEqual([['0006-run-rows', 'Success']]);
    // A run made before keeps what it read, and has no rows: never guessed.
    expect((await sql`select bytes, rows from eda_runs where id = ${old}`.execute(admin.db)).rows).toEqual([{ bytes: '36000000', rows: null }]);
    // A run since keeps its rows.
    await sql`
      insert into eda_runs (eda_id, probe, fields, params, ran_by_id, ran_by_name, bytes, rows, query_run_id)
      values (${eda}, 'grainHolds', '["lead_id"]', '{}', '103', 'Dirk Vos', 36000000, 41866, 'q-2')`.execute(admin.db);
    expect((await sql`select rows from eda_runs where eda_id = ${eda} order by ran_at`.execute(admin.db)).rows).toEqual([{ rows: null }, { rows: '41866' }]);

    // Down, the runs stay without their rows; up again, every run has none.
    await runRows.down(admin.db);
    expect((await sql`select bytes from eda_runs where eda_id = ${eda}`.execute(admin.db)).rows).toHaveLength(2);
    await expect(sql`select rows from eda_runs`.execute(admin.db)).rejects.toThrow(/rows/);
    await runRows.up(admin.db);
    expect((await sql`select rows from eda_runs where eda_id = ${eda}`.execute(admin.db)).rows).toEqual([{ rows: null }, { rows: null }]);
  });

  it('start every EDA over: each goes with its EDA-Probes, its runs and their results and its marks of seen (DEC-ED-125)', async () => {
    const eda = '8e1f7a6b-9ca3-4eb5-9fc6-4a7b8c9daeb5';
    const run = '9f2a8b7c-adb4-4fc6-a0d7-5b8c9daebfc6';
    const resource = 'ad5a6f8c-2e5b-4a7c-9d64-5f6a7b8c9da4';
    await sql`insert into edas (id, resource_id, started_by_id, started_by_name) values (${eda}, ${resource}, '103', 'Dirk Vos')`.execute(admin.db);
    await sql`insert into eda_probes (eda_id, probe, fields, added_by_id, added_by_name) values (${eda}, 'volumeOverTime', '["lead_date"]', '103', 'Dirk Vos')`.execute(admin.db);
    await sql`
      insert into eda_runs (id, eda_id, probe, fields, params, ran_by_id, ran_by_name, bytes, rows, query_run_id)
      values (${run}, ${eda}, 'volumeOverTime', '["lead_date"]', '{}', '103', 'Dirk Vos', 1100000, 41866, 'q-3')`.execute(admin.db);
    await sql`insert into eda_results (run_id, subject, position, data, reading) values (${run}, 'lead_date', 0, '{"unit":"day","empty":[]}', 'look')`.execute(admin.db);
    await sql`insert into eda_seen (eda_id, probe, subject, by_id, by_name) values (${eda}, 'volumeOverTime', 'lead_date', '103', 'Dirk Vos')`.execute(admin.db);

    const results = await migrate({ db: admin.db, schema, migrations, serviceUser: 'postgres' });
    expect(results.map((result) => [result.migrationName, result.status])).toEqual([['0007-start-over', 'Success']]);
    // Nothing of any EDA stays, those of the migrations before included.
    for (const table of ['edas', 'eda_probes', 'eda_runs', 'eda_results', 'eda_seen']) {
      expect((await sql<{ count: string }>`select count(*) from ${sql.table(table)}`.execute(admin.db)).rows).toEqual([{ count: '0' }]);
    }
    // The Resource starts its EDA anew.
    await sql`insert into edas (resource_id, started_by_id, started_by_name) values (${resource}, '103', 'Dirk Vos')`.execute(admin.db);
    expect((await sql`select status from edas where resource_id = ${resource}`.execute(admin.db)).rows).toEqual([{ status: 'inProgress' }]);
  });
});
