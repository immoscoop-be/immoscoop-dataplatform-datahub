import { randomBytes } from 'node:crypto';
import type { EdaOrigin } from '@datahub/contracts/eda';
import type { SourceAsk } from '@datahub/contracts/source-cte';
import { type Kysely, sql } from 'kysely';
import { hiddenParams, type Missing, type NamedResource, type QueryDatabase, type QueryKind, type ResultColumn, type RunPurpose, type RunState } from './database.js';
import type { Parameter } from './parameters.js';

/** Who asks: the fixed Google ID and name from the Access Token; what they may do is in its Permissions (TR-PL-06). */
export interface Viewer {
  id: string;
  name: string;
  /** Through Claude, as its Access Token says; the web app otherwise (DEC-CL-11). */
  through?: 'claude' | null;
}

export interface Query {
  id: string;
  ownerId: string;
  ownerName: string;
  /** Made through Claude (DEC-CL-11); null for the web app. */
  through: 'claude' | null;
  name: string;
  question: string;
  resources: NamedResource[];
  sql: string;
  parameters: Parameter[];
  /** The query it was started from, and after which of its runs (DEC-UX-73). */
  startedFrom: string | null;
  startedAfterRun: number | null;
  /** A query written in Query, or the previews of a Resource (FR-SR-38). */
  kind: QueryKind;
  previewOf: string | null;
  /** For the runs of a Lens by one User, the Lens (FR-LE-12). */
  lensOf: string | null;
  /** For the runs of the EDA-Probes of a Resource by one User, the Resource (TR-ED-04). */
  edaOf: string | null;
  /** The Lens this query is used as, when "Open in Query" made it (DEC-LE-18). */
  forLens: string | null;
  /** The Collection whose "New Lens" started it (DEC-UX-123). */
  forCollection: string | null;
  createdAt: Date;
  updatedAt: Date;
  lastRunAt: Date | null;
  /** What it misses while it is Broken (FR-SR-53). */
  broken: Missing | null;
  /** Its SQL as BigQuery reads it, and its Parameters, kept at its last Pre-flight that passed, for a dry run without its User (DEC-SR-44). */
  checkSql: string | null;
  checkParameters: Parameter[];
  /** The Keys of the Resources its check reads through their visible fields, as its User does (TR-SR-53). */
  checkThrough?: string[];
  /** Who changed its SQL last, and when; null before anyone did (OP-UX-99). */
  sqlChangedById?: string | null;
  sqlChangedByName?: string | null;
  sqlChangedAt?: Date | null;
  /** Opened from the EDA: where it came from (DEC-ED-44, DEC-ED-47); null otherwise. */
  fromEda: EdaOrigin | null;
  /** Opened from the EDA: its Resource, EDA-Probe, field and finding, one query each (TR-ED-13). */
  edaKey: string | null;
  /**
   * What it asks of each of its Resources, as Source CTEs (FR-SR-79): its SQL reads them by their names. Null for a query
   * kept before them, until it is first read again (DEC-SR-55), and for a Preview and the query of an EDA-Probe.
   */
  sources: SourceAsk[] | null;
}

/** A query in the panel of Query: one item per query, with how many runs (DEC-UX-74). */
export interface QueryItem extends Pick<Query, 'id' | 'name' | 'ownerName' | 'kind' | 'lensOf' | 'createdAt' | 'lastRunAt' | 'broken' | 'through'> {
  resources: Pick<NamedResource, 'id' | 'displayName'>[];
  runs: number;
  /** Whether the User who asks hid it from their panel (DEC-UX-138). */
  hidden: boolean;
  /** The Project it is in, named in its line (OP-UX-103). */
  project: { id: string; name: string } | null;
}

/** What the panel of Query leaves out until its chip is on (DEC-UX-137): a hidden query counts as hidden, whatever its kind. */
export type Shown = 'previews' | 'lenses' | 'hidden';
export const SHOWN: readonly Shown[] = ['previews', 'lenses', 'hidden'];

/** Which queries to list: since and before when they last ran, which of those left out, matching which words. */
export interface ListOptions {
  from?: Date;
  to?: Date;
  /** Without it, every query; with it, the plain queries and these. */
  show?: readonly Shown[];
  search?: string;
  limit?: number;
}

/** How many queries a day holds in the time zone of the User, by what the panel shows them as (DEC-UX-139). */
export interface QueryDay {
  day: string;
  queries: number;
  previews: number;
  lenses: number;
  hidden: number;
}

/** A query on a Resource, as its tab History lists it (FR-SR-44): its last run and what that read. */
export interface QueryOnResource extends Pick<Query, 'id' | 'name' | 'ownerId' | 'ownerName' | 'kind' | 'lensOf' | 'lastRunAt' | 'broken' | 'through'> {
  runs: number;
  lastRead: number | null;
  lastEstimate: number;
  lastState: RunState;
}

/** A run of a query: a line of the Query Log (DEC-LN-01). */
export interface Run {
  id: string;
  queryId: string;
  number: number;
  queryRef: string;
  userId: string;
  userName: string;
  /** Run through Claude (DEC-CL-11); null for the web app. */
  through: 'claude' | null;
  sql: string;
  parameters: Parameter[];
  /** A run the User asked for, or the read of the values of the choices of a Preview (DEC-SR-40). */
  purpose: RunPurpose;
  resources: NamedResource[];
  estimatedBytes: number;
  approved: boolean;
  jobId: string | null;
  jobLocation: string | null;
  state: RunState;
  error: string | null;
  processedBytes: number | null;
  billedBytes: number | null;
  partitions: number | null;
  rowCount: number | null;
  columns: ResultColumn[] | null;
  startedAt: Date;
  finishedAt: Date | null;
  /** What it asked of each Resource; null for a run of before Source CTEs, checked by what its SQL reads (FR-SR-87). */
  sources: SourceAsk[] | null;
}

export interface Finish {
  jobId: string;
  jobLocation: string;
  processedBytes: number;
  billedBytes: number | null;
  partitions: number | null;
  rowCount: number;
  columns: ResultColumn[];
}

/** What a query starts with: its own SQL and Parameters, or those of the query it is started from. */
export interface NewQuery {
  owner: Viewer;
  name: string;
  question: string;
  resources: NamedResource[];
  sql: string;
  parameters?: Parameter[];
  startedFrom?: { id: string; afterRun: number | null };
  forCollection?: string;
  /** What it asks of each of its Resources, as Source CTEs (FR-SR-79). */
  sources?: SourceAsk[];
}

/** The query of an EDA-Probe as eda asks to keep it, opened from the EDA by its User (DEC-ED-43, DEC-ED-44, TR-ED-13). */
export interface EdaQuery {
  owner: Viewer;
  /** The Resource of the EDA, which the query reads. */
  resource: NamedResource;
  /** The name and sentence of the Project of the EDA, should it be made now. */
  project: { name: string; description: string };
  name: string;
  question: string;
  sql: string;
  origin: EdaOrigin;
  /** One query per Resource, EDA-Probe, field and finding (`edaKeyOf`). */
  key: string;
  /** Take its SQL and when it ran anew into the query there is. */
  again: boolean;
}

export interface Queries {
  create(fields: NewQuery): Promise<Query>;
  /**
   * The query of an EDA-Probe in the Project of its EDA, in one transaction (DEC-ED-43, DEC-ED-44, TR-ED-13): the
   * Project, made the first time by Data Hub as its User; its User in it, as the system put them there; and the query
   * of that EDA-Probe, field and finding, made the first time as theirs at the end of the Project, or found, whoever
   * made it, its SQL taken anew with again. `created` says whether the query is new.
   */
  fromEda(fields: EdaQuery): Promise<{ query: Query; projectId: string; created: boolean }>;
  /** The queries of the User, or with all, everyone's (DEC-LN-01): the last run or made first. */
  list(viewer: Viewer, all: boolean, options?: ListOptions): Promise<QueryItem[]>;
  /** How many queries each day holds, in this time zone, newest day first (DEC-UX-139). */
  days(viewer: Viewer, all: boolean, timeZone: string): Promise<QueryDay[]>;
  /** Hides a query from the panel of this User, or shows it again (DEC-UX-138). */
  hide(queryId: string, userId: string, hidden: boolean): Promise<void>;
  /** Whether this User hid the query. */
  hidden(queryId: string, userId: string): Promise<boolean>;
  get(id: string): Promise<Query | undefined>;
  /** Changes it; with who changes it, a new SQL says who changed it last (OP-UX-99). */
  update(id: string, fields: Partial<Pick<Query, 'name' | 'question' | 'sql' | 'parameters' | 'resources'>> & { sources?: SourceAsk[] }, by?: Viewer): Promise<Query | undefined>;
  /** Turns a query of before into one that reads Source CTEs, once: only while it has none (DEC-SR-55). */
  convert(id: string, sql: string, sources: SourceAsk[]): Promise<Query | undefined>;
  /**
   * Marks the User as having the query open now, unless mark is false, and answers the others who had it open in the
   * last 40 seconds (OP-UX-99).
   */
  present(queryId: string, viewer: Viewer, mark?: boolean): Promise<{ id: string; name: string }[]>;
  /** The previews of a Resource by this User, made the first time they are asked for (FR-SR-38). */
  previewFor(owner: Viewer, resource: NamedResource, name: string): Promise<Query>;
  /** The previews of a Resource by this User, if there are. */
  previewOf(owner: Viewer, resourceId: string): Promise<Query | undefined>;
  /**
   * The runs of the EDA-Probes of a Resource by this User, made the first time eda has one run for them (TR-ED-04):
   * in the Query Log, never in their panel.
   */
  edaFor(owner: Viewer, resource: NamedResource, name: string): Promise<Query>;
  /**
   * The query of this User used as a Lens, made from its SQL and Parameters the first time they open it in
   * Query (DEC-LE-18); `created` says whether it is new.
   */
  /** When the User last ran each Lens, by the queries of the kind lens that hold their runs (FR-CO-37). */
  lensRuns(ownerId: string): Promise<Map<string, Date>>;
  /** Who ran a Lens since then, on its page or from Excel, by their IDs (FR-LE-18). */
  lensUsers(lensId: string, since: Date): Promise<string[]>;
  forLens(owner: Viewer, lens: { id: string; name: string; question: string; resources: NamedResource[]; sql: string; parameters: Parameter[]; sources?: SourceAsk[] | null }): Promise<{ query: Query; created: boolean }>;
  /** The runs of a Lens by this User, a query made the first time they run it (FR-LE-12). */
  lensFor(owner: Viewer, lens: { id: string; name: string; resources: NamedResource[]; sql: string }): Promise<Query>;
  /** Every query with a run on this Resource, its last run first (FR-SR-44). */
  on(resourceId: string): Promise<QueryOnResource[]>;
  /**
   * Starts a run: its number in its query and its Query ID (FR-LN-05). A read of values is numbered apart
   * and leaves the query as it is (DEC-SR-40).
   */
  startRun(fields: { query: Query; user: Viewer; sql: string; parameters: Parameter[]; estimatedBytes: number; approved: boolean; purpose?: RunPurpose; sources?: SourceAsk[] | null }): Promise<Run>;
  finishRun(id: string, finish: Finish): Promise<Run>;
  failRun(id: string, error: string): Promise<Run>;
  /** A run by its Query ID. */
  run(queryRef: string): Promise<Run | undefined>;
  lastRun(queryId: string): Promise<Run | undefined>;
  /** Its runs, newest first: the history of a query (DEC-UX-74), from before a run number on. */
  runs(queryId: string, options: { before?: number; limit: number }): Promise<Run[]>;
  /** How many runs a query has. */
  runCount(queryId: string): Promise<number>;
  /** It misses a table or a column (`BRK-001`), or works again (`BRK-002`); `changed` says whether that is news (FR-SR-53). */
  breaks(id: string, missing: Omit<Missing, 'since'>): Promise<{ query: Query; changed: boolean }>;
  works(id: string): Promise<{ query: Query; changed: boolean }>;
  /**
   * Keeps its SQL as BigQuery reads it, with its Parameters, for a dry run without its User (DEC-SR-44), and the Keys of
   * the Resources it reads through their visible fields, as its User does (TR-SR-53).
   */
  keepCheck(id: string, checkSql: string, parameters: readonly Parameter[], through?: readonly string[]): Promise<void>;
  /**
   * The queries Data Hub can dry-run without their User: every one with its SQL kept, or those that read one of
   * these Resources (FR-SR-52). A Preview is made afresh from its Resource each time, and the runs of a Lens
   * follow their Lens, so neither is checked.
   */
  toCheck(resourceIds?: readonly string[]): Promise<Query[]>;
  /**
   * The SQL of each query that read this Resource in a run since then, once per query and SQL, run by another User
   * than this one: no Preview and no run of a Lens, which a Lens is for (TR-SR-53).
   */
  ranOn(resourceId: string, since: Date, notBy: string): Promise<{ queryId: string; sql: string }[]>;
}

/** The Query ID of a run: the day and six random hex digits, such as q-20261029-4c2e1a (FR-LN-05). */
export function queryRefOf(at: Date, random: () => string = () => randomBytes(3).toString('hex')): string {
  return `q-${at.toISOString().slice(0, 10).replaceAll('-', '')}-${random()}`;
}

type RunRow = Omit<Run, 'estimatedBytes' | 'processedBytes' | 'billedBytes' | 'rowCount'> & {
  estimatedBytes: string;
  processedBytes: string | null;
  billedBytes: string | null;
  rowCount: string | null;
};

const runOf = (row: RunRow): Run => ({
  ...row,
  estimatedBytes: Number(row.estimatedBytes),
  processedBytes: row.processedBytes === null ? null : Number(row.processedBytes),
  billedBytes: row.billedBytes === null ? null : Number(row.billedBytes),
  rowCount: row.rowCount === null ? null : Number(row.rowCount),
});

const UNIQUE_VIOLATION = '23505';

export function createQueries(db: Kysely<QueryDatabase>): Queries {
  async function queryById(id: string): Promise<Query | undefined> {
    if (!/^[0-9a-f-]{36}$/i.test(id)) return undefined;
    return db.selectFrom('queries').selectAll().where('id', '=', id).executeTakeFirst();
  }

  const previewOf = (owner: Viewer, resourceId: string): Promise<Query | undefined> =>
    db.selectFrom('queries').selectAll().where('kind', '=', 'preview').where('ownerId', '=', owner.id).where('previewOf', '=', resourceId).executeTakeFirst();

  return {
    async create({ owner, name, question, resources, sql: text, parameters = [], startedFrom, forCollection, sources }) {
      return db
        .insertInto('queries')
        .values({
          ownerId: owner.id,
          ownerName: owner.name,
          through: owner.through ?? null,
          name,
          question,
          resources: JSON.stringify(resources),
          sql: text,
          parameters: JSON.stringify(parameters),
          startedFrom: startedFrom?.id ?? null,
          startedAfterRun: startedFrom?.afterRun ?? null,
          forCollection: forCollection ?? null,
          sources: sources ? JSON.stringify(sources) : null,
        })
        .returningAll()
        .executeTakeFirstOrThrow();
    },

    async fromEda({ owner, resource, project, name, question, sql: text, origin, key, again }) {
      return db.transaction().execute(async (trx) => {
        // The Project of the EDA: one live one per Resource; two first opens at once, one makes it, the other finds it.
        const live = () => trx.selectFrom('projects').select('id').where('edaOf', '=', resource.id).where('deletedAt', 'is', null).executeTakeFirst();
        let found = await live();
        if (!found) {
          await trx
            .insertInto('projects')
            .values({ name: project.name, description: project.description, madeById: owner.id, madeByName: owner.name, edaOf: resource.id })
            .onConflict((conflict) => conflict.column('edaOf').where('edaOf', 'is not', null).where('deletedAt', 'is', null).doNothing())
            .execute();
          found = await live();
        }
        if (!found) throw new Error('The Project of the EDA was neither found nor made');
        const projectId = found.id;
        // Whoever opens a query from the EDA is in its Project, put there by Data Hub: nobody added them, nobody is told.
        const joined = await trx
          .insertInto('projectMembers')
          .values({ projectId, userId: owner.id, userName: owner.name, addedById: null, addedByName: null })
          .onConflict((conflict) => conflict.columns(['projectId', 'userId']).doNothing())
          .returning('userId')
          .executeTakeFirst();

        const byKey = () => trx.selectFrom('queries').selectAll().where('edaKey', '=', key).executeTakeFirst();
        let query = await byKey();
        let created = false;
        if (!query) {
          // Two first opens at once: one of them makes it, the other finds it.
          const made = await trx
            .insertInto('queries')
            .values({
              ownerId: owner.id,
              ownerName: owner.name,
              through: owner.through ?? null,
              name,
              question,
              resources: JSON.stringify([resource]),
              sql: text,
              fromEda: JSON.stringify(origin),
              edaKey: key,
            })
            .onConflict((conflict) => conflict.column('edaKey').where('edaKey', 'is not', null).doNothing())
            .returningAll()
            .executeTakeFirst();
          created = made !== undefined;
          query = made ?? (await byKey());
        }
        if (!query) throw new Error('The query of the EDA-Probe was neither found nor made');

        // At the end of the Project of the EDA when it is in none: new, or taken out of it. One someone moved to
        // another Project stays there (OP-UX-93).
        const placed = await trx.selectFrom('projectQueries').select('projectId').where('queryId', '=', query.id).executeTakeFirst();
        if (!placed) {
          const last = await trx.selectFrom('projectQueries').select(sql<number | null>`max(position)`.as('max')).where('projectId', '=', projectId).executeTakeFirstOrThrow();
          await trx
            .insertInto('projectQueries')
            .values({ projectId, queryId: query.id, position: (last.max ?? -1) + 1, addedById: owner.id })
            .onConflict((conflict) => conflict.column('queryId').doNothing())
            .execute();
        }

        // Again: the SQL of the EDA-Probe as it is now, as the User would write it in, who changed it last and when it
        // ran; only in a query they write, theirs or of a Project they are in (DEC-SR-47). It reads its Resource by its
        // Key, so it is converted to its Source CTEs again when it is read next (DEC-SR-55).
        const writes =
          !placed ||
          placed.projectId === projectId ||
          query.ownerId === owner.id ||
          (await trx.selectFrom('projectMembers').select('userId').where('projectId', '=', placed.projectId).where('userId', '=', owner.id).executeTakeFirst()) !== undefined;
        if (!created && again && writes) {
          const now = new Date();
          const changed = text !== query.sql ? { sqlChangedById: owner.id, sqlChangedByName: owner.name, sqlChangedAt: now } : {};
          query = await trx
            .updateTable('queries')
            .set({ sql: text, sources: null, fromEda: JSON.stringify(origin), ...changed, updatedAt: now })
            .where('id', '=', query.id)
            .returningAll()
            .executeTakeFirstOrThrow();
        }
        if (joined || !placed) await trx.updateTable('projects').set({ updatedAt: new Date() }).where('id', '=', projectId).execute();
        return { query, projectId, created };
      });
    },

    async list(viewer, all, { from, to, show, search, limit = 200 } = {}) {
      const hidden = sql<boolean>`exists (select 1 from hidden_queries h where h.query_id = q.id and h.user_id = ${viewer.id})`;
      const words = search?.trim().toLowerCase();
      const rows = await db
        .selectFrom('queries as q')
        .select(['q.id', 'q.name', 'q.ownerName', 'q.through', 'q.kind', 'q.lensOf', 'q.resources', 'q.createdAt', 'q.lastRunAt', 'q.broken'])
        .select((eb) => eb.selectFrom('runs').whereRef('runs.queryId', '=', 'q.id').where('runs.purpose', '=', 'run').select(sql<string>`count(*)`.as('count')).as('runs'))
        .select(hidden.as('hidden'))
        .select(
          sql<{ id: string; name: string } | null>`(select json_build_object('id', p.id, 'name', p.name) from project_queries pq join projects p on p.id = pq.project_id where pq.query_id = q.id and p.deleted_at is null)`.as('project'),
        )
        // The runs of the EDA-Probes are in the Query Log, never in the panel (TR-ED-04).
        .where('q.kind', '!=', 'eda')
        // Their own queries, and those of others they ran, such as in a Project (OP-UX-103).
        .$if(!all, (query) => query.where((eb) => eb.or([eb('q.ownerId', '=', viewer.id), sql<boolean>`exists (select 1 from runs r where r.query_id = q.id and r.user_id = ${viewer.id})`])))
        .$if(from !== undefined, (query) => query.where(sql<boolean>`coalesce(q.last_run_at, q.created_at) >= ${from}`))
        .$if(to !== undefined, (query) => query.where(sql<boolean>`coalesce(q.last_run_at, q.created_at) < ${to}`))
        // The plain queries, and of what the panel leaves out only what is asked for (DEC-UX-137).
        .$if(show !== undefined, (query) =>
          query.where(
            sql<boolean>`case when ${hidden} then ${(show ?? []).includes('hidden')} when q.kind = 'preview' then ${(show ?? []).includes('previews')} when q.kind = 'lens' then ${(show ?? []).includes('lenses')} else true end`,
          ),
        )
        .$if(!!words, (query) => {
          const like = `%${(words ?? '').replace(/[\\%_]/g, (character) => `\\${character}`)}%`;
          return query.where(sql<boolean>`(lower(q.name) like ${like} or lower(q.owner_name) like ${like} or lower(q.resources::text) like ${like})`);
        })
        .orderBy(sql`coalesce(q.last_run_at, q.created_at)`, 'desc')
        .limit(Math.min(Math.max(limit, 1), 200))
        .execute();
      return rows.map((row) => ({
        id: row.id,
        name: row.name,
        ownerName: row.ownerName,
        through: row.through,
        kind: row.kind,
        lensOf: row.lensOf,
        createdAt: row.createdAt,
        lastRunAt: row.lastRunAt,
        broken: row.broken,
        resources: row.resources.map(({ id, displayName }) => ({ id, displayName })),
        runs: Number(row.runs ?? 0),
        hidden: row.hidden === true,
        project: row.project ?? null,
      }));
    },

    async days(viewer, all, timeZone) {
      const { rows } = await sql<{ day: string; queries: string; previews: string; lenses: string; hidden: string }>`
        with listed as (
          select to_char((coalesce(q.last_run_at, q.created_at) at time zone ${timeZone})::date, 'YYYY-MM-DD') as day,
            case when exists (select 1 from hidden_queries h where h.query_id = q.id and h.user_id = ${viewer.id}) then 'hidden'
              when q.kind = 'preview' then 'previews' when q.kind = 'lens' then 'lenses' else 'queries' end as shown
          from queries q
          where q.kind <> 'eda' and (${all} or q.owner_id = ${viewer.id} or exists (select 1 from runs r where r.query_id = q.id and r.user_id = ${viewer.id}))
        )
        select day,
          count(*) filter (where shown = 'queries') as queries,
          count(*) filter (where shown = 'previews') as previews,
          count(*) filter (where shown = 'lenses') as lenses,
          count(*) filter (where shown = 'hidden') as hidden
        from listed group by day order by day desc`.execute(db);
      return rows.map((row) => ({ day: row.day, queries: Number(row.queries), previews: Number(row.previews), lenses: Number(row.lenses), hidden: Number(row.hidden) }));
    },

    async hide(queryId, userId, hidden) {
      if (hidden) await db.insertInto('hiddenQueries').values({ queryId, userId }).onConflict((conflict) => conflict.columns(['queryId', 'userId']).doNothing()).execute();
      else await db.deleteFrom('hiddenQueries').where('queryId', '=', queryId).where('userId', '=', userId).execute();
    },

    async hidden(queryId, userId) {
      return (await db.selectFrom('hiddenQueries').select('queryId').where('queryId', '=', queryId).where('userId', '=', userId).executeTakeFirst()) !== undefined;
    },

    get: queryById,

    async update(id, { parameters, resources, sources, ...fields }, by) {
      const found = await queryById(id);
      if (!found) return undefined;
      const now = new Date();
      // A new SQL says who wrote it, so that someone else in it sees who changed it (OP-UX-99).
      const changed = by && fields.sql !== undefined && fields.sql !== found.sql ? { sqlChangedById: by.id, sqlChangedByName: by.name, sqlChangedAt: now } : {};
      return db
        .updateTable('queries')
        .set({
          ...fields,
          ...changed,
          ...(parameters ? { parameters: JSON.stringify(parameters) } : {}),
          ...(resources ? { resources: JSON.stringify(resources) } : {}),
          ...(sources ? { sources: JSON.stringify(sources) } : {}),
          updatedAt: now,
        })
        .where('id', '=', id)
        .returningAll()
        .executeTakeFirstOrThrow();
    },

    async convert(id, text, sources) {
      await db.updateTable('queries').set({ sql: text, sources: JSON.stringify(sources) }).where('id', '=', id).where('sources', 'is', null).execute();
      return queryById(id);
    },

    async present(queryId, viewer, mark = true) {
      if (mark) {
        await db
        .insertInto('queryPresence')
        .values({ queryId, userId: viewer.id, userName: viewer.name, seenAt: new Date() })
          .onConflict((conflict) => conflict.columns(['queryId', 'userId']).doUpdateSet({ userName: viewer.name, seenAt: new Date() }))
          .execute();
      }
      const rows = await db
        .selectFrom('queryPresence')
        .select(['userId', 'userName'])
        .where('queryId', '=', queryId)
        .where('userId', '!=', viewer.id)
        .where('seenAt', '>', new Date(Date.now() - 40_000))
        .orderBy('seenAt', 'desc')
        .execute();
      return rows.map((row) => ({ id: row.userId, name: row.userName }));
    },

    async previewFor(owner, resource, name) {
      const found = await previewOf(owner, resource.id);
      if (found) return found;
      // Two first previews at once: one of them makes it, the other finds it.
      await db
        .insertInto('queries')
        .values({ ownerId: owner.id, ownerName: owner.name, name, question: '', resources: JSON.stringify([resource]), sql: '', kind: 'preview', previewOf: resource.id })
        .onConflict((conflict) => conflict.columns(['ownerId', 'previewOf']).where('kind', '=', 'preview').doNothing())
        .execute();
      return (await previewOf(owner, resource.id)) as Query;
    },

    previewOf,

    async edaFor(owner, resource, name) {
      const find = () => db.selectFrom('queries').selectAll().where('kind', '=', 'eda').where('ownerId', '=', owner.id).where('edaOf', '=', resource.id).executeTakeFirst();
      const found = await find();
      if (found) return found;
      // Two first runs at once: one of them makes it, the other finds it.
      await db
        .insertInto('queries')
        .values({ ownerId: owner.id, ownerName: owner.name, name, question: '', resources: JSON.stringify([resource]), sql: '', kind: 'eda', edaOf: resource.id })
        .onConflict((conflict) => conflict.columns(['ownerId', 'edaOf']).where('kind', '=', 'eda').doNothing())
        .execute();
      return (await find()) as Query;
    },

    async lensRuns(ownerId) {
      const rows = await db
        .selectFrom('queries')
        .select(['lensOf', 'lastRunAt'])
        .where('ownerId', '=', ownerId)
        .where('kind', '=', 'lens')
        .where('lastRunAt', 'is not', null)
        .execute();
      return new Map(rows.flatMap((row) => (row.lensOf && row.lastRunAt ? [[row.lensOf, row.lastRunAt] as const] : [])));
    },

    async lensUsers(lensId, since) {
      const rows = await db
        .selectFrom('runs')
        .innerJoin('queries', 'queries.id', 'runs.queryId')
        .select('runs.userId')
        .distinct()
        .where('queries.kind', '=', 'lens')
        .where('queries.lensOf', '=', lensId)
        .where('runs.startedAt', '>=', since)
        .execute();
      return rows.map((row) => row.userId);
    },

    async forLens(owner, lens) {
      const find = () => db.selectFrom('queries').selectAll().where('ownerId', '=', owner.id).where('forLens', '=', lens.id).executeTakeFirst();
      const found = await find();
      if (found) return { query: found, created: false };
      // Two at once: one of them makes it, the other finds it.
      const made = await db
        .insertInto('queries')
        .values({
          ownerId: owner.id,
          ownerName: owner.name,
          name: lens.name,
          question: lens.question,
          resources: JSON.stringify(lens.resources),
          sql: lens.sql,
          parameters: JSON.stringify(lens.parameters),
          forLens: lens.id,
          sources: lens.sources ? JSON.stringify(lens.sources) : null,
        })
        .onConflict((conflict) => conflict.columns(['ownerId', 'forLens']).where('forLens', 'is not', null).doNothing())
        .returningAll()
        .executeTakeFirst();
      return made ? { query: made, created: true } : { query: (await find()) as Query, created: false };
    },

    async lensFor(owner, lens) {
      const find = () => db.selectFrom('queries').selectAll().where('kind', '=', 'lens').where('ownerId', '=', owner.id).where('lensOf', '=', lens.id).executeTakeFirst();
      const found = await find();
      // A new version of the Lens, or a new name, is what its next run is of (FR-LE-16).
      if (found && found.name === lens.name && found.sql === lens.sql && JSON.stringify(found.resources) === JSON.stringify(lens.resources)) return found;
      if (found) {
        return db
          .updateTable('queries')
          .set({ name: lens.name, sql: lens.sql, resources: JSON.stringify(lens.resources), updatedAt: new Date() })
          .where('id', '=', found.id)
          .returningAll()
          .executeTakeFirstOrThrow();
      }
      // Two first runs at once: one of them makes it, the other finds it.
      await db
        .insertInto('queries')
        .values({ ownerId: owner.id, ownerName: owner.name, name: lens.name, question: '', resources: JSON.stringify(lens.resources), sql: lens.sql, kind: 'lens', lensOf: lens.id })
        .onConflict((conflict) => conflict.columns(['ownerId', 'lensOf']).where('kind', '=', 'lens').doNothing())
        .execute();
      return (await find()) as Query;
    },

    async on(resourceId) {
      const rows = await db
        .selectFrom('queries as q')
        .innerJoin(
          (eb) =>
            eb
              .selectFrom('runs')
              .where('purpose', '=', 'run')
              .select(['queryId', sql<string>`count(*)`.as('runs'), sql<number>`max(number)`.as('last')])
              .groupBy('queryId')
              .as('counted'),
          (join) => join.onRef('counted.queryId', '=', 'q.id'),
        )
        .innerJoin('runs as last', (join) => join.onRef('last.queryId', '=', 'q.id').onRef('last.number', '=', 'counted.last').on('last.purpose', '=', 'run'))
        .select(['q.id', 'q.name', 'q.ownerId', 'q.ownerName', 'q.through', 'q.kind', 'q.lensOf', 'q.lastRunAt', 'q.broken', 'counted.runs', 'last.processedBytes', 'last.estimatedBytes', 'last.state'])
        .where(sql<boolean>`q.resources @> ${JSON.stringify([{ id: resourceId }])}::jsonb`)
        // The runs of its EDA-Probes are kept with its EDA, not among the queries on it (TR-ED-04).
        .where('q.kind', '!=', 'eda')
        .orderBy('q.lastRunAt', 'desc')
        .limit(200)
        .execute();
      return rows.map((row) => ({
        id: row.id,
        name: row.name,
        ownerId: row.ownerId,
        ownerName: row.ownerName,
        through: row.through,
        kind: row.kind,
        lensOf: row.lensOf,
        lastRunAt: row.lastRunAt,
        broken: row.broken,
        runs: Number(row.runs),
        lastRead: row.processedBytes === null ? null : Number(row.processedBytes),
        lastEstimate: Number(row.estimatedBytes),
        lastState: row.state,
      }));
    },

    async startRun({ query, user, sql: text, parameters, estimatedBytes, approved, purpose = 'run', sources = null }) {
      for (let attempt = 0; ; attempt += 1) {
        try {
          return await db.transaction().execute(async (trx) => {
            // One run at a time takes the next number of its query.
            await trx.selectFrom('queries').select('id').where('id', '=', query.id).forUpdate().executeTakeFirstOrThrow();
            const last = await trx
              .selectFrom('runs')
              .select(sql<number>`coalesce(max(number), 0)`.as('number'))
              .where('queryId', '=', query.id)
              .where('purpose', '=', purpose)
              .executeTakeFirstOrThrow();
            const row = await trx
              .insertInto('runs')
              .values({
                queryId: query.id,
                number: Number(last.number) + 1,
                queryRef: queryRefOf(new Date()),
                userId: user.id,
                userName: user.name,
                through: user.through ?? null,
                sql: text,
                parameters: JSON.stringify(parameters),
                purpose,
                resources: JSON.stringify(query.resources),
                estimatedBytes,
                approved,
                sources: sources ? JSON.stringify(sources) : null,
              })
              .returningAll()
              .executeTakeFirstOrThrow();
            if (purpose === 'values') return runOf(row as RunRow);
            await trx
              .updateTable('queries')
              .set({ sql: text, parameters: JSON.stringify(parameters), lastRunAt: new Date(), updatedAt: new Date() })
              .where('id', '=', query.id)
              .execute();
            return runOf(row as RunRow);
          });
        } catch (error) {
          // Two runs on the same day with the same six digits: draw again.
          if ((error as { code?: string }).code !== UNIQUE_VIOLATION || attempt >= 3) throw error;
        }
      }
    },

    async finishRun(id, finish) {
      const row = await db
        .updateTable('runs')
        .set({ ...finish, columns: JSON.stringify(finish.columns), state: 'done', finishedAt: new Date() })
        .where('id', '=', id)
        .returningAll()
        .executeTakeFirstOrThrow();
      return runOf(row as RunRow);
    },

    async failRun(id, error) {
      const row = await db.updateTable('runs').set({ state: 'failed', error, finishedAt: new Date() }).where('id', '=', id).returningAll().executeTakeFirstOrThrow();
      return runOf(row as RunRow);
    },

    async run(queryRef) {
      const row = await db.selectFrom('runs').selectAll().where('queryRef', '=', queryRef).executeTakeFirst();
      return row ? runOf(row as RunRow) : undefined;
    },

    async lastRun(queryId) {
      const row = await db.selectFrom('runs').selectAll().where('queryId', '=', queryId).where('purpose', '=', 'run').orderBy('number', 'desc').limit(1).executeTakeFirst();
      return row ? runOf(row as RunRow) : undefined;
    },

    async runs(queryId, { before, limit }) {
      const rows = await db
        .selectFrom('runs')
        .selectAll()
        .where('queryId', '=', queryId)
        .where('purpose', '=', 'run')
        .$if(before !== undefined, (query) => query.where('number', '<', before as number))
        .orderBy('number', 'desc')
        .limit(limit)
        .execute();
      return rows.map((row) => runOf(row as RunRow));
    },

    async runCount(queryId) {
      const row = await db.selectFrom('runs').select(sql<string>`count(*)`.as('count')).where('queryId', '=', queryId).where('purpose', '=', 'run').executeTakeFirstOrThrow();
      return Number(row.count);
    },

    async breaks(id, missing) {
      return db.transaction().execute(async (trx) => {
        const row = await trx.selectFrom('queries').selectAll().where('id', '=', id).forUpdate().executeTakeFirstOrThrow();
        if (row.broken) return { query: row, changed: false };
        const broken: Missing = { ...missing, since: new Date().toISOString() };
        const query = await trx.updateTable('queries').set({ broken: JSON.stringify(broken) }).where('id', '=', id).returningAll().executeTakeFirstOrThrow();
        await trx.insertInto('queryLog').values({ queryId: id, logId: 'BRK-001', params: JSON.stringify({ missing: missing.name, run: '', ...hiddenParams(missing) }) }).execute();
        return { query, changed: true };
      });
    },

    async works(id) {
      return db.transaction().execute(async (trx) => {
        const row = await trx.selectFrom('queries').selectAll().where('id', '=', id).forUpdate().executeTakeFirstOrThrow();
        if (!row.broken) return { query: row, changed: false };
        const query = await trx.updateTable('queries').set({ broken: null }).where('id', '=', id).returningAll().executeTakeFirstOrThrow();
        await trx.insertInto('queryLog').values({ queryId: id, logId: 'BRK-002', params: JSON.stringify({ restored: row.broken.name, run: '' }) }).execute();
        return { query, changed: true };
      });
    },

    async keepCheck(id, checkSql, parameters, through = []) {
      const kept = JSON.stringify(parameters);
      const keys = [...through].sort();
      await db
        .updateTable('queries')
        .set({ checkSql, checkParameters: kept, checkThrough: keys })
        .where('id', '=', id)
        .where(sql<boolean>`(check_sql is distinct from ${checkSql} or check_parameters <> ${kept}::jsonb or check_through <> ${keys}::text[])`)
        .execute();
    },

    async ranOn(resourceId, since, notBy) {
      return db
        .selectFrom('runs')
        .innerJoin('queries', 'queries.id', 'runs.queryId')
        .select(['runs.queryId as queryId', 'runs.sql as sql'])
        .distinct()
        .where('runs.purpose', '=', 'run')
        .where('queries.kind', 'in', ['query', 'eda'])
        .where('runs.userId', '<>', notBy)
        .where('runs.startedAt', '>=', since)
        .where(sql<boolean>`runs.resources @> ${JSON.stringify([{ id: resourceId }])}::jsonb`)
        .execute();
    },

    async toCheck(resourceIds) {
      if (resourceIds && resourceIds.length === 0) return [];
      return db
        .selectFrom('queries')
        .selectAll()
        .where('kind', '=', 'query')
        .where('checkSql', 'is not', null)
        .$if(resourceIds !== undefined, (query) =>
          query.where((eb) => eb.or((resourceIds ?? []).map((id) => sql<boolean>`resources @> ${JSON.stringify([{ id }])}::jsonb`))),
        )
        .orderBy('id')
        .execute();
    },
  };
}
