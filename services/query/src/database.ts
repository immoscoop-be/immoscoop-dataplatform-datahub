import type { EdaOrigin } from '@datahub/contracts/eda';
import type { Form, GrantForm } from '@datahub/contracts/clearance';
import type { SourceAsk } from '@datahub/contracts/source-cte';
import type { ColumnType, Generated } from 'kysely';
import type { Parameter } from './parameters.js';

/** A Parameter of a Lens: one of its query, with the name Users see (DEC-DH-11). */
export type LensParameterRow = Parameter & { label: string };

/**
 * A field of the result of a Lens as Users see it (FR-LE-19): its name and type, and its description, taken from a
 * field of one of its Resources, or written by its author when `from` is null. An empty description is none.
 */
export interface LensField {
  name: string;
  type: string;
  description: string;
  /** The field of one of its Resources the description was taken from (DEC-UX-227). */
  from: { resourceId: string; field: string } | null;
}

/** A timestamp: read as a Date, written as a Date or left to the database. */
type Timestamp = ColumnType<Date, Date | undefined, Date>;

/** A Resource of a query as it was named when the query was made, so that it can be named without catalogue. */
export interface NamedResource {
  /** Its ID in catalogue. */
  id: string;
  /** Its full name in BigQuery, `project.dataset.table`. */
  key: string;
  displayName: string;
}

/** A column of a result: its name and its type in BigQuery. */
export interface ResultColumn {
  name: string;
  type: string;
}

export type RunState = 'running' | 'done' | 'failed';

/**
 * A query written in Query, the previews of a Resource by one User (FR-SR-38), the runs of a Lens by one User
 * (FR-LE-12), or the runs of the EDA-Probes of a Resource by one User, which eda has query run (TR-ED-04).
 */
export type QueryKind = 'query' | 'preview' | 'lens' | 'eda';

/**
 * A Lens is published; waits for the Data Team while one run reads more than 1 GB (FR-LE-09); or stopped,
 * after a run with its defaults grew past 1 GB, until the Data Team accepts it again (DEC-LE-11).
 */
export type LensState = 'published' | 'waiting' | 'stopped' | 'refused';

/** What a Broken Lens misses, a table or a column, as BigQuery names it, and since when (FR-LE-17). */
export interface Missing {
  kind: 'table' | 'column';
  name: string;
  since: string;
  /** For a column that is a Hidden Field of a Resource it reads: who hid it, and when (TR-SR-53). */
  hidden?: { by: string | null; at: string };
  /**
   * For a field a Source CTE asks in a form more open than the User who runs gets now (FR-SR-83): what it asks and what
   * they get, never the Clearance. Per runner, so never kept: the query is Broken for them alone, and no Message goes.
   */
  clearance?: { resource: Pick<NamedResource, 'id' | 'displayName'>; source: string; asked: GrantForm | null; gets: Form | null };
}

/**
 * What `BRK-001` says more of a Hidden Field (TR-SR-53): that it is one, who hid it and the day. A Log line kept before
 * has none of them, and says what it said.
 */
export const hiddenParams = (missing: Omit<Missing, 'since'>): Record<string, string> =>
  missing.hidden ? { hidden: 'yes', hiddenBy: missing.hidden.by ?? 'Data Hub', hiddenAt: missing.hidden.at.slice(0, 10) } : {};

/** Broken and works again (FR-SR-52); a Request on it accepted or refused by the Data Team (FR-LE-09); deleted (FR-LE-18). */
export type LensLogId = 'BRK-001' | 'BRK-002' | 'LEN-001' | 'LEN-002' | 'LEN-003';

/** The range one run of a Lens was measured in (FR-LE-08, DEC-SR-29). */
export type LensRange = 'free' | 'approve' | 'request';

/** A run the User asked for, or the read of the values of the choices of a Preview (DEC-SR-40). */
export type RunPurpose = 'run' | 'values';

/** The tables of query, in camelCase (the columns are snake_case in Postgres). */
export interface QueryDatabase {
  /** One row per query: its name, its question and its Resources, and the SQL being written (DEC-UX-73). */
  queries: {
    id: Generated<string>;
    /** The fixed Google ID of who made it, and their name at that moment. */
    ownerId: string;
    ownerName: string;
    /** Made through Claude, which it keeps also when its User goes on in Query; null for the web app (DEC-CL-11). */
    through: Generated<'claude' | null>;
    name: string;
    question: Generated<string>;
    resources: ColumnType<NamedResource[], string, string>;
    sql: Generated<string>;
    /** Its Parameters, with the values the next run takes (DEC-UX-71). */
    parameters: ColumnType<Parameter[], string | undefined, string>;
    /** The query it was started from with another set of Resources, and after which of its runs (DEC-UX-73). */
    startedFrom: string | null;
    startedAfterRun: number | null;
    kind: Generated<QueryKind>;
    /** For the previews of a Resource, its ID in catalogue. */
    previewOf: string | null;
    /** For the runs of a Lens by one User, the Lens. */
    lensOf: string | null;
    /** For the runs of the EDA-Probes of a Resource by one User, its ID in catalogue (TR-ED-04). */
    edaOf: string | null;
    /** The Lens this query is used as, when "Open in Query" made it for someone of its Owner Unit (DEC-LE-18). */
    forLens: string | null;
    /** The Collection whose "New Lens" started it, offered first when it becomes a Lens (DEC-UX-123). */
    forCollection: string | null;
    createdAt: Timestamp;
    updatedAt: Timestamp;
    lastRunAt: Date | null;
    /** What it misses while it is Broken, a table or a column, and since when (FR-SR-53). */
    broken: ColumnType<Missing | null, string | null | undefined, string | null>;
    /** Its SQL with the full names of its Resources in their own case, for a dry run without its User (DEC-SR-44). */
    checkSql: ColumnType<string | null, string | null | undefined, string | null>;
    /** The Parameters that SQL was checked with. */
    checkParameters: ColumnType<Parameter[], string | undefined, string>;
    /** The Keys of the Resources its check reads through their visible fields, as its User does (TR-SR-53). */
    checkThrough: ColumnType<string[], string[] | undefined, string[]>;
    /** Who changed its SQL last, and when; null before anyone did (OP-UX-99). */
    sqlChangedById: Generated<string | null>;
    sqlChangedByName: Generated<string | null>;
    sqlChangedAt: Generated<Date | null>;
    /** Opened from the EDA: where it came from, said under its question (DEC-ED-44, DEC-ED-47); null otherwise. */
    fromEda: ColumnType<EdaOrigin | null, string | null | undefined, string | null>;
    /** Opened from the EDA: its Resource, EDA-Probe, field and finding, one query each (DEC-ED-43, TR-ED-13). */
    edaKey: ColumnType<string | null, string | null | undefined, string | null>;
    /** What it asks of each of its Resources, as Source CTEs (FR-SR-79); null for what was kept before them (DEC-SR-55). */
    sources: ColumnType<SourceAsk[] | null, string | null | undefined, string | null>;
  };
  /** One row per Lens: a query with its Parameters, in a Collection (DEC-LE-06, DEC-CO-20). */
  lenses: {
    id: Generated<string>;
    collectionId: string;
    /** The query it was made from, used as this Lens (DEC-LE-03). */
    queryId: string;
    authorId: string;
    authorName: string;
    name: string;
    question: Generated<string>;
    /** What it shows, in a sentence or two (FR-LE-06). */
    shows: Generated<string>;
    /** What it does, step by step, as its author wrote it (DEC-LE-16). */
    steps: ColumnType<string[], string | undefined, string>;
    tags: ColumnType<string[], string | undefined, string>;
    sql: string;
    /** Its Parameters, each with the name Users see and its default (DEC-LE-01). */
    parameters: ColumnType<LensParameterRow[], string | undefined, string>;
    resources: ColumnType<NamedResource[], string, string>;
    /** Its fields, each with its description (FR-LE-19). */
    fields: ColumnType<LensField[], string | undefined, string>;
    version: Generated<number>;
    state: LensState;
    range: LensRange;
    /** What one run read when it was measured; a bigint, which pg reads as a string. */
    reads: ColumnType<string, number, number>;
    createdAt: Timestamp;
    updatedAt: Timestamp;
    publishedAt: Date | null;
    stoppedAt: Date | null;
    stoppedReads: ColumnType<string | null, number | null, number | null>;
    broken: ColumnType<Missing | null, string | null, string | null>;
    /** When, by whom and why it was deleted; null while it is not (FR-LE-18). */
    deletedAt: ColumnType<Date | null, Date | null | undefined, Date | null>;
    deletedById: ColumnType<string | null, string | null | undefined, string | null>;
    deletedByName: ColumnType<string | null, string | null | undefined, string | null>;
    deletedReason: ColumnType<string | null, string | null | undefined, string | null>;
    /** What it asks of each of its Resources, as Source CTEs (FR-SR-79); null for what was kept before them (DEC-SR-55). */
    sources: ColumnType<SourceAsk[] | null, string | null | undefined, string | null>;
  };
  /** The Log of a Lens (FR-SR-52). */
  lensLog: {
    id: Generated<string>;
    lensId: string;
    logId: LensLogId;
    params: ColumnType<Record<string, string>, string, string>;
    at: Timestamp;
  };
  /** The Log of a query (FR-SR-52): when it became Broken and when it worked again. */
  queryLog: {
    id: Generated<string>;
    queryId: string;
    logId: 'BRK-001' | 'BRK-002';
    params: ColumnType<Record<string, string>, string, string>;
    at: Timestamp;
  };
  /** Every version of a Lens (FR-LE-16). */
  lensVersions: {
    lensId: string;
    version: number;
    sql: string;
    parameters: ColumnType<LensParameterRow[], string, string>;
    resources: ColumnType<NamedResource[], string, string>;
    range: LensRange;
    reads: ColumnType<string, number, number>;
    madeById: string;
    madeByName: string;
    fromQueryId: string;
    madeAt: Timestamp;
    /** What it asks of each of its Resources, as Source CTEs (FR-SR-79); null for what was kept before them (DEC-SR-55). */
    sources: ColumnType<SourceAsk[] | null, string | null | undefined, string | null>;
  };
  /** The Query Log: one row per run of a query (DEC-LN-01, FR-LN-05). */
  runs: {
    /** A bigint in Postgres, which pg reads as a string. */
    id: Generated<string>;
    queryId: string;
    number: number;
    /** The Query ID, such as q-20261029-4c2e1a. */
    queryRef: string;
    userId: string;
    userName: string;
    /** Run through Claude; null for the web app (DEC-CL-11). */
    through: Generated<'claude' | null>;
    sql: string;
    /** The Parameters and the values it ran with. */
    parameters: ColumnType<Parameter[], string | undefined, string>;
    purpose: Generated<RunPurpose>;
    resources: ColumnType<NamedResource[], string, string>;
    /** What the Pre-flight said the run reads, at most; bigints, which pg reads as strings. */
    estimatedBytes: ColumnType<string, number, number>;
    approved: Generated<boolean>;
    jobId: string | null;
    jobLocation: string | null;
    state: Generated<RunState>;
    error: string | null;
    processedBytes: ColumnType<string | null, number | null, number | null>;
    billedBytes: ColumnType<string | null, number | null, number | null>;
    partitions: number | null;
    rowCount: ColumnType<string | null, number | null, number | null>;
    columns: ColumnType<ResultColumn[] | null, string | null, string | null>;
    startedAt: Timestamp;
    finishedAt: Date | null;
    /** What the run asked of each Resource, so that its result shows only to whoever could run it now (FR-SR-87). */
    sources: ColumnType<SourceAsk[] | null, string | null | undefined, string | null>;
  };
  /** A Project: a set of queries Users work on together (FR-SR-63); deleted, it keeps when, by whom and why (OP-UX-100). */
  projects: {
    id: Generated<string>;
    name: string;
    description: Generated<string>;
    madeById: string;
    madeByName: string;
    createdAt: Timestamp;
    updatedAt: Timestamp;
    deletedAt: ColumnType<Date | null, Date | null | undefined, Date | null>;
    deletedById: ColumnType<string | null, string | null | undefined, string | null>;
    deletedByName: ColumnType<string | null, string | null | undefined, string | null>;
    deletedReason: ColumnType<string | null, string | null | undefined, string | null>;
    /** The Project of the EDA of this Resource, by its ID in catalogue, made by Data Hub (DEC-ED-43); null otherwise. */
    edaOf: ColumnType<string | null, string | null | undefined, string | null>;
  };
  /** Who is in a Project, and who added them (FR-SR-65). */
  projectMembers: {
    projectId: string;
    userId: string;
    userName: string;
    addedById: string | null;
    addedByName: string | null;
    addedAt: Timestamp;
    /** When this User archived it, out of their panel only (DEC-UX-354, DEC-UX-355); null while it is in it. */
    archivedAt: ColumnType<Date | null, Date | null | undefined, Date | null>;
  };
  /** The queries of a Project, in one order for everyone in it (OP-UX-95); a query is in one Project at most (OP-UX-93). */
  projectQueries: {
    projectId: string;
    queryId: string;
    position: number;
    addedById: string;
    addedAt: Timestamp;
  };
  /** Who has a query of a Project open now, as their page tells every few seconds (OP-UX-99). */
  queryPresence: {
    queryId: string;
    userId: string;
    userName: string;
    seenAt: Timestamp;
  };
  /** The queries a User hid from their panel of Query, for them alone (DEC-UX-138). */
  hiddenQueries: {
    queryId: string;
    userId: string;
    hiddenAt: Generated<Date>;
  };
}
