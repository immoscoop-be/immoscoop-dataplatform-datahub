import { type DataHubReading, type EdaStatus, type ProbeKey, type ProbeResult, type Selection, segmentsOf, segmentSubject, type Who } from '@datahub/contracts/eda';
import { type Kysely, type Selectable, sql } from 'kysely';
import type { EdaDatabase } from './database.js';

/** An EDA of a Resource (DEC-ED-20). */
export interface Eda {
  id: string;
  resourceId: string;
  status: EdaStatus;
  startedBy: Who;
  startedAt: Date;
  exploredAt: Date | null;
  /** When catalogue heard that it is Explored; null until it did (TR-ED-05). */
  toldAt: Date | null;
  /** The needed EDA-Probes and how many are complete, as last computed, for the panel (FR-ED-03). */
  needed: { total: number; complete: number };
}

/** An EDA-Probe added to an EDA, with the fields and parameters it is set on (DEC-ED-17). */
export interface AddedProbe {
  probe: ProbeKey;
  fields: string[];
  params: Record<string, unknown>;
  addedBy: Who;
  addedAt: Date;
}

/**
 * The run a result comes from, as a last run of its EDA-Probe holds it: each subject keeps the result of the last run on
 * it (DEC-ED-77), so the results of one last run can come from several runs, each with its own time and parameters.
 */
export interface RanOf {
  runId: string;
  at: Date;
  by: Who;
  bytes: number;
  /** The rows it read; null for a run made before eda counted them (DEC-UX-426). */
  rows: number | null;
  params: Record<string, unknown>;
}

/** A run of an EDA-Probe, with its result per subject (FR-ED-06, TR-ED-03). */
export interface Run {
  id: string;
  probe: ProbeKey;
  fields: string[];
  params: Record<string, unknown>;
  /** The rows it ran on: the whole table, without conditions, or a selection of its rows (OP-ED-12). */
  selection: Selection;
  ranBy: Who;
  ranAt: Date;
  bytes: number;
  /**
   * The rows it read, of the table or of its selection, counted in the same scan (DEC-UX-426); null for a run made
   * before eda counted them.
   */
  rows: number | null;
  queryRunId: string;
  /** Its results; in a last run, each with the run it comes from (DEC-ED-77). */
  results: { subject: string; data: ProbeResult; reading: DataHubReading; ran?: RanOf }[];
}

/** A result marked as seen by who works on the EDA, per EDA-Probe and subject, by whom and when (DEC-ED-78, FR-ED-32). */
export interface SeenMark {
  probe: ProbeKey;
  subject: string;
  by: Who;
  at: Date;
}

/**
 * What an EDA holds: its EDA-Probes, the last run of each on the whole table, and the results marked as seen. A
 * run on a selection of rows is never the last run of its EDA-Probe (OP-ED-12). The last run of an EDA-Probe is made of
 * the last result of each subject it is set on, as a run may run on some of its fields only (DEC-ED-77): its fields are
 * those a run of it covered since, its parameters those it is set on, its time, who ran it and what it read those of
 * the newest run among them. It holds only the fields its EDA-Probe is still set on, with their results: a field taken
 * out of it no longer counts or shows, though its run stays kept (DEC-ED-40).
 */
export interface EdaState {
  probes: AddedProbe[];
  lastRuns: Run[];
  seen: SeenMark[];
}

export interface Edas {
  /** The EDA of a Resource, if it has one. */
  ofResource(resourceId: string): Promise<Eda | undefined>;
  /** The EDAs of these Resources. */
  ofResources(resourceIds: readonly string[]): Promise<Eda[]>;
  /** Starts the EDA of a Resource, In progress; 'exists' when it has one (FR-ED-02). */
  start(resourceId: string, by: Who): Promise<Eda | 'exists'>;
  state(edaId: string): Promise<EdaState>;
  /**
   * Keeps a run and its results. A run on the whole table adds its EDA-Probe if it is not yet; an EDA-Probe added keeps
   * who added it and when, and is set on what it last ran with (FR-ED-06, DEC-ED-17). A run on a selection of rows
   * changes nothing of its EDA-Probe, which it neither adds nor sets (OP-ED-12).
   */
  /**
   * `setOn`, when given, is what the EDA-Probe stays set on, beyond the fields the run covers: Relationships hold leaves
   * a field without a list out of a run and stays set on it (DEC-ED-60).
   */
  keepRun(edaId: string, run: Omit<Run, 'id' | 'ranAt'> & { setOn?: string[] }): Promise<Run>;
  /** Marks a result as seen, by whom and now, in place of an earlier mark (FR-ED-32). */
  see(edaId: string, mark: Omit<SeenMark, 'at'>): Promise<SeenMark>;
  /** Marks a result as not seen; whether it was (FR-ED-32). */
  unsee(edaId: string, probe: ProbeKey, subject: string): Promise<boolean>;
  /**
   * Takes a field out of an EDA-Probe added to an EDA (DEC-ED-40): it is no longer set on it, its parameters lose what
   * they held for it alone, and its result is no longer marked as seen; its runs stay kept. 'not_added' when the EDA-Probe is
   * not added, 'not_set' when it is not set on that field; else the EDA-Probe as it is after, which stays added with no
   * field left.
   */
  removeField(edaId: string, probe: ProbeKey, field: string, paramsWithout: (params: Record<string, unknown>) => Record<string, unknown>): Promise<AddedProbe | 'not_added' | 'not_set'>;
  /** Makes an EDA in progress Explored, now; the EDA as it is after (FR-ED-12). */
  explore(edaId: string): Promise<Eda>;
  /** catalogue heard that it is Explored (TR-ED-05). */
  told(edaId: string): Promise<void>;
  /** Keeps how many needed EDA-Probes it has and how many are complete, for the panel. */
  count(edaId: string, needed: { total: number; complete: number }): Promise<void>;
}

const UNIQUE_VIOLATION = '23505';

type EdaRow = Selectable<EdaDatabase['edas']>;
const probeOf = (row: Selectable<EdaDatabase['edaProbes']>): AddedProbe => ({
  probe: row.probe,
  fields: row.fields,
  params: row.params,
  addedBy: { id: row.addedById, name: row.addedByName },
  addedAt: row.addedAt,
});

/**
 * The last run of an EDA-Probe, from its runs on the whole table, newest first (DEC-ED-77): per subject the result of
 * the newest run that gave one, as far as its EDA-Probe is still set on it (DEC-ED-40). A result for the table as a
 * whole comes from a run on a field it is still set on; that of a field, while it is set on it; that of a segment,
 * while it is set (DEC-ED-71). Its fields are those of the runs it takes a result from that it is still set on, in the
 * order it is set on them; its parameters those it is set on. Null when no result is left. An EDA-Probe that is not
 * added keeps its newest run as it is.
 */
export function lastOf(runs: readonly Run[], added: AddedProbe | undefined): Run | null {
  const newest = runs[0];
  if (!newest) return null;
  const ranOf = (run: Run): RanOf => ({ runId: run.id, at: run.ranAt, by: run.ranBy, bytes: run.bytes, rows: run.rows, params: run.params });
  if (!added) return { ...newest, results: newest.results.map((result) => ({ ...result, ran: ranOf(newest) })) };
  const segments = segmentsOf(added.params).map(segmentSubject);
  const taken = new Map<string, { run: Run; result: Run['results'][number] }>();
  for (const run of runs) {
    if (!run.fields.some((field) => added.fields.includes(field))) continue;
    const ranSegments = new Set(segmentsOf(run.params).map(segmentSubject));
    for (const result of run.results) {
      if (taken.has(result.subject)) continue;
      const kept =
        result.subject === '' ||
        (ranSegments.has(result.subject) ? segments.includes(result.subject) : added.fields.includes(result.subject) && run.fields.includes(result.subject));
      if (kept) taken.set(result.subject, { run, result });
    }
  }
  if (taken.size === 0) return null;
  const from = runs.filter((run) => [...taken.values()].some((one) => one.run === run));
  const last = from[0] ?? newest;
  // The table as a whole first, then the fields in the order it is set on them, then its segments.
  const order = ['', ...added.fields, ...segments];
  const place = (subject: string) => {
    const at = order.indexOf(subject);
    return at === -1 ? order.length : at;
  };
  const results = [...taken.entries()]
    .sort(([one], [other]) => place(one) - place(other))
    .map(([, { run, result }]) => ({ subject: result.subject, data: result.data, reading: result.reading, ran: ranOf(run) }));
  return {
    ...last,
    fields: added.fields.filter((field) => from.some((run) => run.fields.includes(field))),
    params: added.params,
    results,
  };
}

const edaOf = (row: EdaRow): Eda => ({
  id: row.id,
  resourceId: row.resourceId,
  status: row.status,
  startedBy: { id: row.startedById, name: row.startedByName },
  startedAt: row.startedAt,
  exploredAt: row.exploredAt,
  toldAt: row.toldAt,
  needed: { total: row.neededTotal, complete: row.neededComplete },
});

/** The EDAs in the schema `eda` (TR-ED-01). Who may do what is decided by the routes. */
export function createEdas(db: Kysely<EdaDatabase>): Edas {
  return {
    async ofResource(resourceId) {
      const row = await db.selectFrom('edas').selectAll().where('resourceId', '=', resourceId).executeTakeFirst();
      return row && edaOf(row);
    },

    async ofResources(resourceIds) {
      if (resourceIds.length === 0) return [];
      return (await db.selectFrom('edas').selectAll().where('resourceId', 'in', [...resourceIds]).execute()).map(edaOf);
    },

    async start(resourceId, by) {
      try {
        const row = await db.insertInto('edas').values({ resourceId, startedById: by.id, startedByName: by.name }).returningAll().executeTakeFirstOrThrow();
        return edaOf(row);
      } catch (error) {
        if ((error as { code?: string }).code === UNIQUE_VIOLATION) return 'exists';
        throw error;
      }
    },

    async state(edaId) {
      const probes = (await db.selectFrom('edaProbes').selectAll().where('edaId', '=', edaId).execute()).map(probeOf);
      // Every run on the whole table, newest first (OP-ED-12): the last run of each EDA-Probe takes per subject the
      // result of the newest run that gave one (DEC-ED-77). The data is read only of the runs a result is taken from.
      const runs = await db
        .selectFrom('edaRuns')
        .selectAll()
        .where('edaId', '=', edaId)
        .where(sql<boolean>`selection -> 'where' = '[]'::jsonb`)
        .orderBy('ranAt', 'desc')
        .orderBy('id')
        .execute();
      const subjects = runs.length
        ? await db
            .selectFrom('edaResults')
            .select(['runId', 'subject', 'reading'])
            .where(
              'runId',
              'in',
              runs.map((run) => run.id),
            )
            .orderBy('runId')
            .orderBy('position')
            .execute()
        : [];
      const ran = runs.map(
        (row): Run => ({
          id: row.id,
          probe: row.probe,
          fields: row.fields,
          params: row.params,
          selection: row.selection,
          ranBy: { id: row.ranById, name: row.ranByName },
          ranAt: row.ranAt,
          bytes: Number(row.bytes),
          rows: row.rows === null ? null : Number(row.rows),
          queryRunId: row.queryRunId,
          // The data follows once it is known which results are taken.
          results: subjects.filter((result) => result.runId === row.id).map(({ subject, reading }) => ({ subject, data: null as unknown as ProbeResult, reading })),
        }),
      );
      // Only the fields each EDA-Probe is still set on (DEC-ED-40).
      const lasts = [...new Set(ran.map((run) => run.probe))]
        .map((probe) =>
          lastOf(
            ran.filter((run) => run.probe === probe),
            probes.find((one) => one.probe === probe),
          ),
        )
        .filter((run): run is Run => run !== null);
      const taken = [...new Set(lasts.flatMap((run) => run.results.flatMap((result) => (result.ran ? [result.ran.runId] : []))))];
      const data = taken.length
        ? await db
            .selectFrom('edaResults')
            .select(['runId', 'subject', 'data'])
            .where('runId', 'in', taken)
            .execute()
        : [];
      const dataOf = new Map(data.map((row) => [`${row.runId} ${row.subject}`, row.data]));
      const lastRuns = lasts.map((run) => ({ ...run, results: run.results.map((result) => ({ ...result, data: dataOf.get(`${result.ran?.runId} ${result.subject}`) as ProbeResult })) }));
      const seen = (await db.selectFrom('edaSeen').selectAll().where('edaId', '=', edaId).execute()).map(
        (row): SeenMark => ({ probe: row.probe, subject: row.subject, by: { id: row.byId, name: row.byName }, at: row.at }),
      );
      return { probes, lastRuns, seen };
    },

    async keepRun(edaId, { setOn, ...run }) {
      return db.transaction().execute(async (trx) => {
        const fields = JSON.stringify(run.fields);
        const params = JSON.stringify(run.params);
        if (run.selection.where.length === 0) {
          const set = JSON.stringify(setOn ?? run.fields);
          await trx
            .insertInto('edaProbes')
            .values({ edaId, probe: run.probe, fields: set, params, addedById: run.ranBy.id, addedByName: run.ranBy.name })
            .onConflict((conflict) => conflict.columns(['edaId', 'probe']).doUpdateSet({ fields: set, params }))
            .execute();
        }
        const row = await trx
          .insertInto('edaRuns')
          .values({
            edaId,
            probe: run.probe,
            fields,
            params,
            selection: JSON.stringify(run.selection),
            ranById: run.ranBy.id,
            ranByName: run.ranBy.name,
            bytes: run.bytes,
            rows: run.rows,
            queryRunId: run.queryRunId,
          })
          .returning(['id', 'ranAt'])
          .executeTakeFirstOrThrow();
        if (run.results.length) {
          await trx
            .insertInto('edaResults')
            .values(run.results.map((result, position) => ({ runId: row.id, subject: result.subject, position, data: JSON.stringify(result.data), reading: result.reading })))
            .execute();
        }
        return { ...run, id: row.id, ranAt: row.ranAt };
      });
    },

    async see(edaId, { probe, subject, by }) {
      const row = await db
        .insertInto('edaSeen')
        .values({ edaId, probe, subject, byId: by.id, byName: by.name })
        .onConflict((conflict) => conflict.columns(['edaId', 'probe', 'subject']).doUpdateSet({ byId: by.id, byName: by.name, at: new Date() }))
        .returningAll()
        .executeTakeFirstOrThrow();
      return { probe: row.probe, subject: row.subject, by: { id: row.byId, name: row.byName }, at: row.at };
    },

    async unsee(edaId, probe, subject) {
      const gone = await db.deleteFrom('edaSeen').where('edaId', '=', edaId).where('probe', '=', probe).where('subject', '=', subject).executeTakeFirst();
      return Number(gone.numDeletedRows) > 0;
    },

    async removeField(edaId, probe, field, paramsWithout) {
      return db.transaction().execute(async (trx) => {
        const row = await trx.selectFrom('edaProbes').selectAll().where('edaId', '=', edaId).where('probe', '=', probe).forUpdate().executeTakeFirst();
        if (!row) return 'not_added' as const;
        // A field it is set on, or a segment of one (FR-ED-27).
        const segments = segmentsOf(row.params).map(segmentSubject);
        if (!row.fields.includes(field) && !segments.includes(field)) return 'not_set' as const;
        const fields = row.fields.filter((one) => one !== field);
        const params = paramsWithout(row.params);
        const left = new Set(segmentsOf(params).map(segmentSubject));
        const subjects = [field, ...segments.filter((subject) => subject !== field && !left.has(subject))];
        const changed = await trx
          .updateTable('edaProbes')
          .set({ fields: JSON.stringify(fields), params: JSON.stringify(params) })
          .where('edaId', '=', edaId)
          .where('probe', '=', probe)
          .returningAll()
          .executeTakeFirstOrThrow();
        // Its mark of seen goes with it, and those of the segments that go with a field: a result of that field, run
        // again later, waits to be looked at again.
        await trx.deleteFrom('edaSeen').where('edaId', '=', edaId).where('probe', '=', probe).where('subject', 'in', subjects).execute();
        return probeOf(changed);
      });
    },

    async explore(edaId) {
      await db.updateTable('edas').set({ status: 'explored', exploredAt: new Date() }).where('id', '=', edaId).where('status', '=', 'inProgress').execute();
      return edaOf(await db.selectFrom('edas').selectAll().where('id', '=', edaId).executeTakeFirstOrThrow());
    },

    async told(edaId) {
      await db.updateTable('edas').set({ toldAt: new Date() }).where('id', '=', edaId).execute();
    },

    async count(edaId, needed) {
      await db.updateTable('edas').set({ neededTotal: needed.total, neededComplete: needed.complete }).where('id', '=', edaId).execute();
    },
  };
}
