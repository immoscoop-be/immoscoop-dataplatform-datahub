import type { Form, GrantForm } from '@datahub/contracts/clearance';
import type { EdaOrigin } from '@datahub/contracts/eda';
import type { SourceAsk } from '@datahub/contracts/source-cte';
import { createCall, Refused } from './api.js';
import type { Config } from './config.js';
import type { Session } from './session.js';

/** A field of a Resource of a query, as the editor suggests it (DEC-UX-115). */
export interface QueryField {
  name: string;
  dataType: string | null;
  description: string;
  businessDescription: string;
}

/** A Resource of a query, as the User may see it now; or only its name, when they no longer may. */
export type QueryResource =
  | {
      visible: true;
      id: string;
      key: string;
      /** The full name of its table in its own case, which BigQuery is asked for (DEC-SR-44). */
      fullName?: string;
      displayName: string;
      collectionId: string | null;
      level: number;
      deprecated: boolean;
      /** Whether its Owner published it: a Lens is made only on published Resources (DEC-LE-22). */
      published?: boolean;
      partition: { field: string; unit: string | null } | null;
      clusterBy: string[];
      partitionFilter: 'none' | 'dataHub' | 'bigQuery';
      fields: QueryField[];
    }
  | { visible: false; id: string; displayName: string };

/** The standard list of kinds of a Parameter (DEC-UX-71). */
export type ParameterKind = 'date' | 'period' | 'number' | 'decimal' | 'text' | 'choice' | 'several' | 'yesno';

/** A Parameter of a query: a name, a kind and a value; a Period is `@name_from` and `@name_to` (DEC-UX-71). */
export type Parameter =
  | { name: string; kind: 'date' | 'number' | 'decimal' | 'text'; value: string }
  | { name: string; kind: 'period'; value: string; to: string }
  | { name: string; kind: 'choice'; value: string; list: string[] }
  | { name: string; kind: 'several'; value: string[]; list: string[] }
  | { name: string; kind: 'yesno'; value: boolean };

/** A Request to the Data Team to run a query above 1 GB (MSG-QRY-01, DEC-UX-116), or to accept a Lens (MSG-LEN-01). */
export interface QueryRequest {
  /** Its Message, which opens in the Message Centre; given on a Lens. */
  id?: string;
  state: 'waiting' | 'accepted' | 'refused';
  sentAt: string;
  reads: number;
  text: string;
  /** The decision of the Data Team, its reply (MSG-CNV-05); given on a Lens. */
  decision?: { outcome: 'accepted' | 'refused'; text: string; writerName: string; at: string } | null;
}

/** A query written in Query, the previews of a Resource by one User (FR-SR-38), or the runs of a Lens by one User (FR-LE-12). */
export type QueryKind = 'query' | 'preview' | 'lens';

/** A query in the panel of Query: one item per query (DEC-UX-74). */
export interface QueryItem {
  id: string;
  name: string;
  ownerName: string;
  kind: QueryKind;
  /** For the runs of a Lens, the Lens: it opens on its page, never with its SQL (FR-LE-14). */
  lensOf: string | null;
  resources: { id: string; displayName: string }[];
  runs: number;
  createdAt: string;
  lastRunAt: string | null;
  /** Its Request to the Data Team, if it sent one. */
  request: QueryRequest | null;
  /** Whether the User hid it from their panel (DEC-UX-138). */
  hidden?: boolean;
  /** The Project it is in, named in its line in the history (OP-UX-103). */
  project?: { id: string; name: string } | null;
  /** Made through Claude, which it keeps once its User goes on in Query (DEC-CL-11). */
  through?: 'claude' | null;
  /** What it misses while it is Broken, for the red dot in the panel (FR-SR-53, DEC-UX-81). */
  broken?: Missing | null;
}

/** What the panel of Query leaves out until its chip is on (DEC-UX-137). */
export type Shown = 'previews' | 'lenses' | 'hidden';
export const SHOWN: readonly Shown[] = ['previews', 'lenses', 'hidden'];

/** How many queries a day holds in the time zone of the User, by what the panel shows them as (DEC-UX-139). */
export interface QueryDay {
  day: string;
  queries: number;
  previews: number;
  lenses: number;
  hidden: number;
}

/** Which queries the panel asks for: a period, what it adds, words that search them all. */
export interface ListOptions {
  from?: string;
  to?: string;
  show?: readonly Shown[];
  q?: string;
  limit?: number;
}

export interface ResultColumn {
  name: string;
  type: string;
}

/** A run of a query, a line of the Query Log (DEC-LN-01). */
export interface Run {
  /** Its Query ID, such as q-20261029-4c2e1a (FR-LN-06). */
  ref: string;
  number: number;
  /** Run through Claude, or in the web app (DEC-CL-11). */
  through?: 'claude' | null;
  /** The SQL and values it ran with: a variation of its query (DEC-UX-74). */
  sql: string;
  parameters: Parameter[];
  state: 'running' | 'done' | 'failed';
  error: string | null;
  userName: string;
  estimatedBytes: number;
  approved: boolean;
  processedBytes: number | null;
  billedBytes: number | null;
  partitions: number | null;
  rowCount: number | null;
  columns: ResultColumn[] | null;
  startedAt: string;
  finishedAt: string | null;
  /**
   * For a run of the User with a result, in the list of runs: what it asked more than they get now, so that its rows are
   * not shown; null when they are (FR-SR-87, DEC-SR-54). Absent elsewhere.
   */
  notCleared?: Problem[] | null;
}

export interface Query {
  id: string;
  kind: QueryKind;
  name: string;
  question: string;
  sql: string;
  parameters: Parameter[];
  ownerName: string;
  /** Whether the User made it: only they write and run it. */
  mine: boolean;
  /** Whether the User hid it from their panel (DEC-UX-138). */
  hidden?: boolean;
  createdAt: string;
  lastRunAt: string | null;
  resources: QueryResource[];
  lastRun: Run | null;
  /** How many runs it has. */
  runs: number;
  /** Its Request to the Data Team, if its author sent one. */
  request: QueryRequest | null;
  /** The query it was started from with another set of Resources, and after which of its runs (DEC-UX-73). */
  startedFrom: { id: string; name: string; afterRun: number | null } | null;
  /** The Lens it is used as: made from it, or opened as it in Query (DEC-LE-03, DEC-LE-18). */
  lens: { id: string; name: string; collectionId: string; state: LensState; createdAt: string; version: number; range: 'free' | 'approve' | 'request'; reads: number } | null;
  /** The Collection whose "New Lens" started it, offered first when it becomes a Lens (DEC-UX-123). */
  forCollection: string | null;
  /** What it misses while it is Broken: Run is off, and a callout names it (FR-SR-53, DEC-UX-160). */
  broken?: Missing | null;
  /** The Project it is in, if any (FR-SR-63). */
  project?: { id: string; name: string } | null;
  /** Where it came from when it was opened from the EDA, said under its question as plain text (DEC-ED-44, DEC-ED-47). */
  fromEda?: EdaOrigin | null;
  /** Whether the User writes and runs it: theirs, or of a Project they are in, and they may make queries (DEC-SR-47). */
  editable?: boolean;
  /** Who changed its SQL last, and when (OP-UX-99). */
  sqlChanged?: { at: string; by: { id: string; name: string } } | null;
  /**
   * Its Source CTEs, by name: what its SQL reads of each of its Resources, which Data Hub writes before it for whoever
   * runs it (FR-SR-79); null for a query of before them, until it is read again (DEC-SR-55).
   */
  sources?: SourceAsk[] | null;
}

/** Show SQL (FR-SR-85): what Data Hub sends to BigQuery for the User now, each line with BigQuery's number and theirs. */
export interface ShownSql {
  sql: string;
  /** How many lines Data Hub writes before line 1 of the User. */
  offset: number;
  lines: { bigQuery: number; yours: number | null; text: string }[];
  ctes: { name: string; from: number; to: number }[];
}

/**
 * Why one member of a Group cannot run a query, per line of a Resource (FR-SR-84): they do not see the Resource, they get
 * a field it asks in a more closed form (`none` when not at all), or no line in totals allows its totals. A member who
 * sees the Resource only in totals, while its line asks rows, has one shortfall `totals` with `gets` `totals`, not one
 * per field (OP-UX-195). Never the Clearance behind it (DEC-SR-53).
 */
export interface Shortfall {
  source: string;
  resource: { id: string; displayName: string };
  reason: 'notVisible' | 'field' | 'totals';
  field: string | null;
  asked: Form | null;
  gets: Form | null;
}

/** A field of a line asked in a more closed form, as the lowering that lets every member of a Group run it says it. */
export interface Lowering {
  source: string;
  resource: { id: string; displayName: string };
  field: string;
  form: GrantForm;
}

/** Runnable by (FR-SR-84): who of a Group can run the query as it stands, who cannot and why, and the lowering for all. */
export interface RunnableBy {
  group: { id: string; name: string };
  /** How many members it has now. */
  members: number;
  can: string[];
  cannot: { name: string; shortfalls: Shortfall[] }[];
  /** null when every member runs it already, or when no lowering of its fields alone lets every member run it. */
  lowering: Lowering[] | null;
}

/** The rows of a run its User may not see now: what that run asked more than their Clearances give now (FR-SR-87). */
export interface NotCleared {
  notCleared: Problem[];
}

/** Who else is in a query of a Project now, and who changed its SQL last (OP-UX-99). */
export interface Presence {
  others: { id: string; name: string }[];
  sqlChanged: { at: string; by: { id: string; name: string } } | null;
}

/**
 * A Lens is published; or waits for the Data Team while one run reads more than 1 GB (FR-LE-09), and stays
 * unpublished once they refused it (DEC-UX-128); or stopped, after a run with its defaults grew past 1 GB,
 * until the Data Team accepts it again (DEC-LE-11).
 */
export type LensState = 'published' | 'waiting' | 'stopped' | 'refused';

/** What a Broken Lens or query misses: a table or a column, and since when (FR-LE-17, FR-SR-53). */
export interface Missing {
  kind: 'table' | 'column';
  name: string;
  since: string;
  /** For a column that is a Hidden Field of a Resource it reads: who hid it, null for Data Hub, and when (TR-SR-54). */
  hidden?: { by: string | null; at: string };
  /**
   * For whoever runs it alone: a Source CTE asks a field in a form their Clearances do not give now, and the form they
   * get, never which Clearance (FR-SR-83).
   */
  clearance?: { resource: { id: string; displayName: string }; source: string; asked: SourceForm | null; gets: SourceForm | 'totals' | 'none' | null };
}

/** How a Source CTE asks a field: as it is, masked or hashed (FR-SR-80). */
export type SourceForm = 'view' | 'masked' | 'hashed';

/** What reads fields of a Resource: its Lenses by name, and how many queries of colleagues (FR-RC-60). */
export interface Readers {
  lenses: { id: string; name: string }[];
  queries: number;
}

/** A Parameter of a Lens: one of its query, with the name Users see and its default (DEC-LE-01). */
export type LensParameter = Parameter & { label: string };

/** A Lens as a list shows it: the panel of Collections and the page of a Collection (FR-CO-28, FR-CO-36). */
export interface LensItem {
  id: string;
  name: string;
  question: string;
  shows: string;
  tags: string[];
  collectionId: string;
  /** The lowest Level of what it is built on (DEC-DH-10). */
  level: number;
  state: LensState;
  resources: { id: string; displayName: string }[];
  authorName: string;
  mine: boolean;
  createdAt: string;
  publishedAt: string | null;
  /** What it misses while it is Broken, for the red dot wherever it is listed (DEC-UX-81). */
  broken: Missing | null;
  /** When the User last ran it, for the start screen of Collections (FR-CO-37). */
  lastRunAt?: string | null;
}

/** A piece of a text, and whether it is a word the question shares (DEC-UX-23). */
export interface Marked {
  text: string;
  shared: boolean;
}

/** A Lens a new query may reuse, with the words it shares with its question (FR-SR-47, FR-SR-48, DEC-SR-42). */
export interface LensSuggestion extends LensItem {
  shared: number;
  marked: { name: Marked[]; question: Marked[]; shows: Marked[] } | null;
  sharedTags: string[];
}

/** The Lenses on exactly the Resources of a query, and those on them and more (DEC-UX-22). */
export interface LensSuggestions {
  exact: LensSuggestion[];
  more: LensSuggestion[];
}

/** A line of the Log of a Lens: it became Broken, or worked again (FR-SR-52). */
export interface LensLogEntry {
  logId: 'BRK-001' | 'BRK-002' | 'LEN-001' | 'LEN-002';
  params: Record<string, string>;
  at: string;
}

/**
 * A field of the result of a Lens as Users see it (FR-LE-19): its type, and its description, taken from a field of one of
 * its Resources, or written by its author when `from` is null. An empty description is none.
 */
export interface LensField {
  name: string;
  type: string;
  description: string;
  from: { resourceId: string; field: string } | null;
}

/** A Lens as its page shows it: everything but its SQL (FR-LE-14). */
export interface Lens extends Omit<LensItem, 'resources'> {
  steps: string[];
  parameters: LensParameter[];
  /** Its fields, each with its description (FR-LE-19); a Lens made before has none. */
  fields?: LensField[];
  resources: { id: string; displayName: string; collectionId: string | null; level: number }[];
  /** Whether the User may change it: its Owner Unit and the Data Team (DEC-CO-15, DEC-CO-18). */
  canManage: boolean;
  version: number;
  range: 'free' | 'approve' | 'request';
  reads: number;
  fromQuery: { id: string; name: string } | null;
  /** Its Request to the Data Team, while it waits or once it was refused (FR-LE-09, DEC-UX-128). */
  request: QueryRequest | null;
  /** Since when it stopped, and what one run with its defaults read then (DEC-LE-11). */
  stoppedAt: string | null;
  stoppedReads: number | null;
  /** Every version, newest first, with who made it from which query (FR-LE-16, DEC-LE-18). */
  versions: { version: number; madeByName: string; madeAt: string; fromQuery: string }[];
  log: LensLogEntry[];
  /** How many Users ran it in the last 30 days, for the Danger zone of its Edit; only for who may delete it (FR-LE-18). */
  usedBy?: number;
}

/** What the address of a deleted Lens tells whoever saw it: its name, and by whom, when and why (FR-LE-18). */
export interface DeletedLens {
  id: string;
  name: string;
  collectionId: string;
  deleted: { at: string; byName: string; reason: string };
}

/** The Lens was deleted: its address says so (FR-LE-18). */
export class LensDeleted extends Error {
  constructor(readonly lens: DeletedLens) {
    super(`The Lens ${lens.id} was deleted`);
  }
}

/** What its Owner Unit changes about a Lens: what it tells and the descriptions of its fields, never its SQL (FR-LE-06, DEC-UX-27, DEC-UX-231). */
export type LensEdit = Partial<Pick<NewLens, 'name' | 'question' | 'shows' | 'steps' | 'tags' | 'labels' | 'fields'>>;

/** What its author tells about a new Lens (FR-LE-06, DEC-LE-16). */
export interface NewLens {
  queryId: string;
  collectionId: string;
  name: string;
  question: string;
  shows: string;
  steps: string[];
  tags: string[];
  labels: Record<string, string>;
  /** The description of each field of its result, by name (FR-LE-19). */
  fields?: Omit<LensField, 'type'>[];
  approve?: boolean;
  text?: string;
}

/** The value a User chose for a Parameter of a Lens; a Period has its end too. */
export type LensValue = string | string[] | boolean | { value: string; to: string };

/** A page of a result: 100 rows of the same run (FR-SR-51). */
export interface Page {
  number: number;
  size: number;
  totalRows: number;
  columns: ResultColumn[];
  rows: (string | null)[][];
}

export type Problem =
  | { kind: 'empty' }
  | { kind: 'notVisible'; resource: { id: string; displayName: string } }
  | { kind: 'outside'; name: string; start: number | null; end: number | null }
  /** In a power user's query: a table Data Hub does not know from a dbt project it follows (FR-SR-56). */
  | { kind: 'unknown'; name: string; start: number | null; end: number | null }
  /** An @name that is not a Parameter, with the kind suggested from the column it is compared with. */
  | { kind: 'undefinedParameter'; name: string; start: number; end: number; suggestedKind: ParameterKind | null }
  | { kind: 'notSelect'; statementType: string }
  /** With the SQL that adds the filter, where Data Hub can tell where it goes (DEC-SR-35). */
  | { kind: 'filterRequired'; resource: { id: string; displayName: string }; column: string; fix: string | null }
  | { kind: 'invalid'; message: string }
  /** It reads more than the Permission group of the User lets one run read, and theirs sends no Request (`runs.ranges`). */
  | { kind: 'tooLarge'; bytes: number; limit: number }
  /** It names the Key of one of its Resources, which it reads only through its Source CTE, with the SQL that does (FR-SR-79). */
  | { kind: 'key'; name: string; source: string; start: number | null; end: number | null; fix: string }
  /** A Source CTE asks more than whoever runs gets now: the field, what it asks and what they get (FR-SR-83). */
  | {
      kind: 'clearance';
      resource: { id: string; displayName: string };
      source: string;
      reason: 'field' | 'unknownField' | 'totals' | 'name';
      field: string | null;
      asked: SourceForm | null;
      gets: SourceForm | 'totals' | 'none' | null;
      started: boolean;
    }
  /** A CTE of its SQL named as one of its Source CTEs. */
  | { kind: 'sourceName'; name: string }
  /**
   * A condition of the Filter of a Source CTE with no value for this run (DEC-SR-62): a Parameter the query no longer
   * has, one that holds a function or a value the field does not take, several values where one is compared, or a day
   * counted from today on a field that holds no day.
   */
  | {
      kind: 'filter';
      resource: { id: string; displayName: string };
      source: string;
      field: string;
      reason: 'parameterGone' | 'parameterFunction' | 'parameterValue' | 'parameterList' | 'notADay';
      parameter: string | null;
    }
  /** A field its SQL reads that the line of its Resource does not choose: where it stands, and BigQuery's words (FR-SR-86, DEC-SR-57). */
  | { kind: 'notChosen'; resource: { id: string; displayName: string }; source: string; field: string; line: number | null; start: number | null; end: number | null; message: string };

export interface Warning {
  kind: 'noPartitionFilter';
  resource: { id: string; displayName: string };
  column: string;
  fix: string | null;
  /** What it reads with that filter (FR-SR-40). */
  bytesWithFilter: number | null;
}

/** The Pre-flight of a query (FR-SR-36, TR-SR-16). */
export interface Preflight {
  runnable: boolean;
  bytes: number | null;
  range: 'free' | 'approve' | 'request' | null;
  partitions: number | null;
  problems: Problem[];
  warnings: Warning[];
  /** The ranges of the User, from their Permission group (`runs.ranges`): above `request`, a Request or no run at all. */
  /** Above the second: a Request, it cannot run, or the User approves it too, without a limit (DEC-PL-12). */
  thresholds: { approve: number; request: number; above?: 'request' | 'refuse' | 'approve' };
  /** The Parameters that are not in the SQL: they are not sent. */
  unused: string[];
  /** The tables outside Data Hub a power user's query reads: Data Hub knows them, they are no Resource (FR-SR-56). */
  tables?: OutsideTable[];
  /** The columns of its result, as the dry run says them (FR-LE-19). */
  columns?: ResultColumn[];
  /**
   * For the Owner Unit and the Data Team: the Hidden Fields its SQL reads, which keep it from becoming a Lens
   * (FR-RC-59, DEC-RC-50); `lensable` false then. Left out by an older query.
   */
  hiddenFields?: string[];
  lensable?: boolean;
}

/**
 * A table outside Data Hub, known from a dbt project Data Hub follows, with its layer (DEC-UX-220); or a table only
 * BigQuery knows in the project of Data Hub, without layer (DEC-SR-50, DEC-UX-368).
 */
export interface OutsideTable {
  key: string;
  fullName: string;
  name: string;
  /** Null for a table only BigQuery knows: dbt does not know it, or not yet. */
  layer: string | null;
  /** The dbt project it comes from, as Add a Resource names it (DEC-UX-454); null or absent for a table only BigQuery knows. */
  projectName?: string | null;
  /** Its columns from dbt, or from BigQuery for a table only BigQuery knows: Info on one explains it (FR-SR-62, DEC-UX-372); older answers may lack them. */
  columns?: { name: string; dataType: string | null; description: string }[];
  partition?: { field: string; unit: string | null } | null;
}

/** What Data Hub knows of a table outside it, from dbt and from BigQuery now (FR-SR-62, DEC-UX-247). */
export interface OutsideTableInfo {
  key: string;
  fullName: string;
  name: string;
  /** Null for a table only BigQuery knows: nothing comes from dbt (DEC-UX-368). */
  layer: string | null;
  resourceType: string | null;
  projectName: string | null;
  /** How dbt makes it: `table`, `view`, `incremental`…; null for a source. */
  materialized: string | null;
  description: string;
  /** What BigQuery says of it now; null when it did not answer, and what dbt knew stands instead. */
  bigquery: { type: string; bytes: number | null; rows: number | null; partitions: number | null; modifiedAt: string | null } | null;
  partition: { field: string; unit: string | null; required: boolean } | null;
  clusterBy: string[];
  columns: { name: string; type: string | null; description: string; from: 'dbt' | 'bigquery' | null; partition: boolean; cluster: number | null }[];
}

/** What a run came to: its result, or why it did not run. */
export type RunOutcome =
  | { kind: 'ran'; run: Run; page: Page }
  /** The Pre-flight changed: it cannot run, or needs approval, or goes to the Data Team; and whether the query is Broken now. */
  | { kind: 'refused'; preflight: Preflight; broken?: Missing | null }
  /** BigQuery refused it, in its own words; the run is kept as failed. */
  | { kind: 'failed'; message: string; run: Run | null; broken?: Missing | null };

/** The size and partitions of a Resource, from BigQuery; for a view, of the table beneath it (FR-SR-39). */
export interface Storage {
  key: string;
  bytes: number | null;
  rows: number | null;
  partitions: number | null;
  modifiedAt: string | null;
  /** Whether they are of the table beneath a view. */
  beneath: boolean;
}

/** The first row of a Resource on a date field (DEC-RC-33): its day, and where it came from; none when it cannot be told cheaply. */
export interface FirstRow {
  day: string | null;
  from: 'partitions' | 'lowest' | null;
}

/** The window of a Preview: its newest 1, 4 or 12 partitions that hold rows (DEC-SR-39). */
export type PreviewWindow = 1 | 4 | 12;

/** What a Preview offers to choose by (FR-SR-38, DEC-SR-37). */
export interface PreviewChoices {
  window: { field: string; unit: string | null; from: string | null; window: PreviewWindow } | null;
  choices: { field: string; dataType: string; role: 'cluster' | 'keyField'; kind: ParameterKind; values: string[] | null }[];
  /** For a colleague (DEC-UX-466): the form of each column they get masked or hashed, which its head names. */
  forms?: Record<string, Exclude<GrantForm, 'view'>>;
  /** For a colleague who gets the partition column masked or hashed: why their Preview has no window (DEC-SR-64). */
  noWindow?: { field: string; form: Exclude<GrantForm, 'view'> } | null;
  /** For a colleague who gets no field of its rows: in totals only, with each line in totals, or no field at all. */
  nothing?: { reason: 'totals'; totals: { k: number; by: string }[] } | { reason: 'none' } | null;
}

/** The values chosen in a Preview, by column; null for all. */
export type PreviewValues = Record<string, string | null>;

/** A query on a Resource, as its tab History lists it (FR-SR-44). */
export interface QueryOnResource {
  /** The query; for a Lens, the Lens. */
  id: string;
  name: string;
  kind: QueryKind;
  ownerName: string;
  /** Made through Claude (DEC-CL-11). */
  through?: 'claude' | null;
  mine: boolean;
  runs: number;
  lastRunAt: string | null;
  lastRead: number | null;
  lastEstimate: number;
  lastState: 'running' | 'done' | 'failed';
  /** What it misses while it is Broken, for the red dot (FR-SR-53, DEC-UX-81); for a Lens, of the Lens. */
  broken?: Missing | null;
}

/** What a new query is made of: its own Resources, or the SQL and Parameters of the query it is started from. */
export interface NewQuery {
  name: string;
  question: string;
  resources: readonly string[];
  sql?: string;
  parameters?: readonly Parameter[];
  startedFrom?: string;
  /** Started from "New Lens" on this Collection (DEC-UX-123). */
  forCollection?: string;
  /** Made in this Project, at the end of its row; then also without Resources (FR-SR-68). */
  project?: string;
  /** What it asks of each of its Resources, as Source CTEs (FR-SR-79); without it, query starts them from its SQL. */
  sources?: readonly SourceAsk[];
}

/** A run of a Lens that did not run because the Lens stopped or is Broken: its page reads it again. */
export interface LensHalted {
  kind: 'halted';
  reason: 'stopped' | 'broken';
}

/** query's routes (TR-SR-15 to TR-SR-17), with the Access Token of the User. */
export function createQuery(config: Config, session: Pick<Session, 'accessToken'>, request?: typeof fetch) {
  const call = createCall('query', config.queryUrl, session, request);
  const query = (id: string) => `/queries/${encodeURIComponent(id)}`;
  const resource = (id: string) => `/resources/${encodeURIComponent(id)}`;

  /** What a run came to: its result, the Pre-flight when that changed, or the refusal of BigQuery. */
  async function outcomeOf(sent: Promise<Response>): Promise<RunOutcome> {
    try {
      const body = (await (await sent).json()) as { run: Run; page: Page };
      return { kind: 'ran', ...body };
    } catch (error) {
      if (error instanceof Refused && error.status === 409 && error.body?.preflight) {
        return { kind: 'refused', preflight: error.body.preflight as Preflight, ...brokenIn(error.body) };
      }
      if (error instanceof Refused && error.status === 422) {
        return { kind: 'failed', message: error.detail ?? '', run: (error.body?.run as Run | undefined) ?? null, ...brokenIn(error.body) };
      }
      throw error;
    }
  }

  /** The Pre-flight, and whether the query is Broken now: a change that runs makes it work again (FR-SR-53). */
  async function check(id: string, sql: string, parameters: readonly Parameter[]): Promise<{ preflight: Preflight; broken: Missing | null; sources?: SourceAsk[] | null }> {
    const body = (await (await call(`${query(id)}/preflight`, { method: 'POST', body: { sql, parameters } })).json()) as {
      preflight: Preflight;
      broken?: Missing | null;
      sources?: SourceAsk[] | null;
    };
    // Its Source CTEs as they follow the SQL now (FR-SR-79); an older answer leaves them out.
    return { preflight: body.preflight, broken: body.broken ?? null, ...(body.sources !== undefined ? { sources: body.sources } : {}) };
  }

  /** Whether a query is Broken now, when query said so with its answer (FR-SR-53). */
  function brokenIn(body: Record<string, unknown> | undefined): { broken?: Missing | null } {
    return body && 'broken' in body ? { broken: (body.broken as Missing | null) ?? null } : {};
  }

  /** A Lens that stopped or broke when it was checked: its page reads it again (DEC-UX-81, DEC-UX-125). */
  function haltedBy(error: unknown): LensHalted {
    if (error instanceof Refused && error.status === 409 && (error.code === 'stopped' || error.code === 'broken')) return { kind: 'halted', reason: error.code };
    throw error;
  }

  return {
    /** The queries of the User, or everyone's for the Data Team; of a period, with what the panel adds, matching words. */
    async list(all = false, options: ListOptions = {}): Promise<QueryItem[]> {
      const params = new URLSearchParams();
      if (all) params.set('all', 'true');
      if (options.from) params.set('from', options.from);
      if (options.to) params.set('to', options.to);
      if (options.show) params.set('show', options.show.join(','));
      if (options.q) params.set('q', options.q);
      if (options.limit) params.set('limit', String(options.limit));
      const search = params.toString();
      return ((await (await call(search ? `/queries?${search}` : '/queries')).json()) as { queries: QueryItem[] }).queries;
    },
    /** How many queries each day holds, in the time zone of this browser (DEC-UX-139). */
    async days(all = false): Promise<QueryDay[]> {
      const params = new URLSearchParams({ tz: Intl.DateTimeFormat().resolvedOptions().timeZone, ...(all ? { all: 'true' } : {}) });
      return ((await (await call(`/queries/days?${params}`)).json()) as { days: QueryDay[] }).days;
    },
    /** Hides a query from the panel of the User, or shows it again (DEC-UX-138). */
    async hide(id: string, hidden: boolean): Promise<void> {
      await call(`${query(id)}/hidden`, { method: hidden ? 'PUT' : 'DELETE' });
    },
    async create(fields: NewQuery): Promise<Query> {
      return ((await (await call('/queries', { method: 'POST', body: fields })).json()) as { query: Query }).query;
    },
    async get(id: string): Promise<Query> {
      return ((await (await call(query(id))).json()) as { query: Query }).query;
    },
    /**
     * Changes its Resources in it (FR-SR-67, DEC-SR-48): it reads the new set from its next run, each run keeping
     * those it read.
     */
    async changeResources(id: string, resources: readonly string[]): Promise<void> {
      await call(query(id), { method: 'PATCH', body: { resources } });
    },
    /** Says the User has it open, and answers who else does, and who changed its SQL last (OP-UX-99). */
    async presence(id: string): Promise<Presence> {
      return (await (await call(`${query(id)}/presence`, { method: 'PUT' })).json()) as Presence;
    },
    /** Changes its name or question, for who made it (DEC-UX-119). */
    async rename(id: string, fields: { name: string; question: string }): Promise<void> {
      await call(query(id), { method: 'PATCH', body: fields });
    },
    /**
     * The Lenses and how many queries of colleagues in the last 90 days read one of these fields of a Resource: what
     * Columns says before it hides one (FR-RC-60). Only for its Owner Unit and the Data Team.
     */
    async readers(resourceId: string, fields: readonly string[]): Promise<Readers> {
      return (await (await call(`${resource(resourceId)}/readers?fields=${encodeURIComponent(fields.join(','))}`)).json()) as Readers;
    },
    /** The size and partitions of a Resource; null where BigQuery does not tell them. */
    async storage(resourceId: string): Promise<Storage | null> {
      return ((await (await call(`${resource(resourceId)}/storage`)).json()) as { storage: Storage | null }).storage;
    },
    /** The first row of a Resource on one of its date fields, for the line under Reliable Since (DEC-RC-33). */
    async firstRow(resourceId: string, field: string): Promise<FirstRow> {
      return ((await (await call(`${resource(resourceId)}/first-row?field=${encodeURIComponent(field)}`)).json()) as { firstRow: FirstRow }).firstRow;
    },
    /** The choices of a Preview for its window, their values read once (DEC-SR-37). */
    async previewChoices(resourceId: string, window: PreviewWindow): Promise<PreviewChoices> {
      return (await (await call(`${resource(resourceId)}/preview/choices`, { method: 'POST', body: { window } })).json()) as PreviewChoices;
    },
    /** The Pre-flight of a Preview, and the Request of the User on their previews. */
    async previewPreflight(resourceId: string, window: PreviewWindow, values: PreviewValues): Promise<{ preflight: Preflight; request: QueryRequest | null }> {
      return (await (await call(`${resource(resourceId)}/preview/preflight`, { method: 'POST', body: { window, values } })).json()) as { preflight: Preflight; request: QueryRequest | null };
    },
    async previewRun(resourceId: string, window: PreviewWindow, values: PreviewValues, approve: boolean): Promise<RunOutcome> {
      return outcomeOf(call(`${resource(resourceId)}/preview/runs`, { method: 'POST', body: { window, values, approve } }));
    },
    async previewRequest(resourceId: string, window: PreviewWindow, values: PreviewValues, text: string): Promise<QueryRequest> {
      return ((await (await call(`${resource(resourceId)}/preview/requests`, { method: 'POST', body: { window, values, text } })).json()) as { request: QueryRequest }).request;
    },
    /** The queries on a Resource, for its Owner Unit and the Data Team (FR-SR-44, DEC-SR-41). */
    async onResource(resourceId: string): Promise<{ summary: { queries: number; lenses: number; colleagues: number }; queries: QueryOnResource[] }> {
      return (await (await call(`${resource(resourceId)}/queries`)).json()) as { summary: { queries: number; lenses: number; colleagues: number }; queries: QueryOnResource[] };
    },
    /** The Pre-flight of what is written; query keeps the SQL and Parameters with it. */
    async preflight(id: string, sql: string, parameters: readonly Parameter[]): Promise<Preflight> {
      return (await check(id, sql, parameters)).preflight;
    },
    check,
    /** Its history, newest first: the runs before a number, or the last ones (DEC-UX-74). */
    async runs(id: string, options: { before?: number; limit?: number } = {}): Promise<Run[]> {
      const search = new URLSearchParams({ limit: String(options.limit ?? 20), ...(options.before ? { before: String(options.before) } : {}) });
      return ((await (await call(`${query(id)}/runs?${search}`)).json()) as { runs: Run[] }).runs;
    },
    /** Sends it to the Data Team, above 1 GB (DEC-UX-116); or the Pre-flight, when that changed. */
    async request(id: string, sql: string, parameters: readonly Parameter[], text: string): Promise<{ kind: 'sent'; request: QueryRequest } | { kind: 'refused'; preflight: Preflight }> {
      try {
        const body = (await (await call(`${query(id)}/requests`, { method: 'POST', body: { sql, parameters, text } })).json()) as { request: QueryRequest };
        return { kind: 'sent', request: body.request };
      } catch (error) {
        if (error instanceof Refused && error.status === 409 && error.body?.preflight) return { kind: 'refused', preflight: error.body.preflight as Preflight };
        throw error;
      }
    },
    async run(id: string, sql: string, parameters: readonly Parameter[], approve: boolean): Promise<RunOutcome> {
      return outcomeOf(call(`${query(id)}/runs`, { method: 'POST', body: { sql, parameters, approve } }));
    },
    /** The Lenses the User sees (DEC-LE-09, DEC-CO-16). */
    async lenses(): Promise<LensItem[]> {
      return ((await (await call('/lenses')).json()) as { lenses: LensItem[] }).lenses;
    },
    /** The Lenses a new query may reuse, by its Resources and the words of its question (FR-SR-47, FR-SR-48). */
    /** The SQL with a CTE at its start for each Resource and table added (FR-SR-59, DEC-UX-225), and those CTEs. */
    /**
     * What dbt and BigQuery know of a table outside Data Hub, for a power user (FR-SR-62); with its full name in its own
     * case, which BigQuery needs for a table only it knows (DEC-UX-368).
     */
    async outsideTable(key: string, fullName?: string): Promise<OutsideTableInfo> {
      const name = fullName ? `&name=${encodeURIComponent(fullName)}` : '';
      return ((await (await call(`/outside-table?key=${encodeURIComponent(key)}${name}`)).json()) as { table: OutsideTableInfo }).table;
    },
    async ctes(sql: string, added: { resources?: readonly string[]; tables?: readonly string[] }): Promise<{ sql: string; ctes: string[] }> {
      return (await (await call('/queries/ctes', { method: 'POST', body: { sql, resources: added.resources ?? [], tables: added.tables ?? [] } })).json()) as { sql: string; ctes: string[] };
    },
    async suggestions(resources: readonly string[], question: string): Promise<LensSuggestions> {
      const search = new URLSearchParams({ resources: resources.join(','), question });
      return (await (await call(`/lenses/suggestions?${search}`)).json()) as LensSuggestions;
    },
    /** The Lenses the User sees that share words with a question, for the search of the start screen (DEC-UX-127). */
    async searchLenses(question: string): Promise<LensSuggestion[]> {
      return ((await (await call(`/lenses/search?${new URLSearchParams({ question })}`)).json()) as { lenses: LensSuggestion[] }).lenses;
    },
    /** The Lens; LensDeleted when it was deleted, for whoever saw it (FR-LE-18). */
    async lens(id: string): Promise<Lens> {
      try {
        return ((await (await call(`/lenses/${encodeURIComponent(id)}`)).json()) as { lens: Lens }).lens;
      } catch (error) {
        if (error instanceof Refused && error.status === 410 && error.body?.lens) throw new LensDeleted(error.body.lens as DeletedLens);
        throw error;
      }
    },
    /** Deletes a Lens for good, for its Owner Unit and the Data Team, with why (FR-LE-18): how many Users are told. */
    async deleteLens(id: string, reason: string): Promise<{ lens: { id: string; name: string; collectionId: string }; told: number }> {
      return (await (await call(`/lenses/${encodeURIComponent(id)}`, { method: 'DELETE', body: { reason } })).json()) as { lens: { id: string; name: string; collectionId: string }; told: number };
    },
    /**
     * Makes a Lens of a query (FR-LE-07): made, published or waiting for the Data Team; or the size check,
     * when one run reads more than 100 MB and its author did not say to publish it anyway (FR-LE-08).
     */
    async makeLens(fields: NewLens): Promise<{ kind: 'made'; lens: Lens } | { kind: 'refused'; preflight: Preflight }> {
      try {
        return { kind: 'made', lens: ((await (await call('/lenses', { method: 'POST', body: fields })).json()) as { lens: Lens }).lens };
      } catch (error) {
        if (error instanceof Refused && error.status === 409 && error.body?.preflight) return { kind: 'refused', preflight: error.body.preflight as Preflight };
        throw error;
      }
    },
    /** The Pre-flight of a run of a Lens with the values the User chose (DEC-UX-28); or that it stopped or broke just now. */
    async lensPreflight(id: string, values: Record<string, LensValue>): Promise<Preflight | LensHalted> {
      try {
        return ((await (await call(`/lenses/${encodeURIComponent(id)}/preflight`, { method: 'POST', body: { values } })).json()) as { preflight: Preflight }).preflight;
      } catch (error) {
        return haltedBy(error);
      }
    },
    async lensRun(id: string, values: Record<string, LensValue>, approve: boolean): Promise<RunOutcome | LensHalted> {
      try {
        return await outcomeOf(call(`/lenses/${encodeURIComponent(id)}/runs`, { method: 'POST', body: { values, approve } }));
      } catch (error) {
        return haltedBy(error);
      }
    },
    /** Changes what a Lens tells, for its Owner Unit (FR-LE-06). */
    async editLens(id: string, changes: LensEdit): Promise<Lens> {
      return ((await (await call(`/lenses/${encodeURIComponent(id)}`, { method: 'PATCH', body: changes })).json()) as { lens: Lens }).lens;
    },
    /** "Open in Query": its query for its author, a query of their own, used as it, for anyone else of its Owner Unit (DEC-LE-18). */
    async openLens(id: string): Promise<string> {
      return ((await (await call(`/lenses/${encodeURIComponent(id)}/query`, { method: 'POST' })).json()) as { queryId: string }).queryId;
    },
    /**
     * "Update the Lens" from a query used as it (FR-LE-16): its next version, published or waiting for the
     * Data Team; or the size check, when one run reads more than 100 MB and the User did not say to go on.
     */
    /** The decision of the Data Team on the Request on a Lens: accepted, or refused with a reason (FR-LE-09). */
    async decideLens(id: string, outcome: 'accepted' | 'refused', text: string): Promise<Lens> {
      return ((await (await call(`/lenses/${encodeURIComponent(id)}/decision`, { method: 'POST', body: { outcome, text } })).json()) as { lens: Lens }).lens;
    },
    async updateLens(id: string, queryId: string, approve: boolean, text: string): Promise<{ kind: 'updated'; lens: Lens } | { kind: 'refused'; preflight: Preflight }> {
      try {
        return { kind: 'updated', lens: ((await (await call(`/lenses/${encodeURIComponent(id)}/version`, { method: 'PUT', body: { queryId, approve, text } })).json()) as { lens: Lens }).lens };
      } catch (error) {
        if (error instanceof Refused && error.status === 409 && error.body?.preflight) return { kind: 'refused', preflight: error.body.preflight as Preflight };
        throw error;
      }
    },
    /** Sends a waiting Lens to the Data Team again, when it could not be sent (FR-LE-09). */
    async lensRequest(id: string, text: string): Promise<QueryRequest> {
      return ((await (await call(`/lenses/${encodeURIComponent(id)}/requests`, { method: 'POST', body: { text } })).json()) as { request: QueryRequest }).request;
    },
    /**
     * A page of a run, from the same job; null once BigQuery no longer keeps it (DEC-UX-99); what that run asked more than
     * the User gets now, when their Clearances no longer give it, so that its rows are not shown (FR-SR-87).
     */
    async rows(ref: string, page: number): Promise<Page | null | NotCleared> {
      try {
        return ((await (await call(`/runs/${encodeURIComponent(ref)}/rows?page=${page}`)).json()) as { page: Page }).page;
      } catch (error) {
        if (error instanceof Refused && error.status === 410) return null;
        if (error instanceof Refused && error.status === 403 && error.code === 'not_cleared') return { notCleared: (error.body?.problems as Problem[] | undefined) ?? [] };
        throw error;
      }
    },
    /** What its Source CTEs ask of each Resource, as the User chose it in their lines (FR-SR-80); answers them as kept. */
    async changeSources(id: string, sources: readonly SourceAsk[]): Promise<SourceAsk[] | null> {
      return (((await (await call(query(id), { method: 'PATCH', body: { sources } })).json()) as { query: { sources?: SourceAsk[] | null } | null }).query?.sources ?? null);
    },
    /**
     * Show SQL (FR-SR-85): the SQL Data Hub sends to BigQuery for the User now; or, when a Source CTE asks more than they
     * get, why it writes none.
     */
    /**
     * Runnable by (FR-SR-84): who of a Group the User is in or manages, any Group for the Data Team (DEC-UX-462), can
     * run the query as it stands; or, when they no longer see a Resource it reads, why it works out nothing. It runs
     * nothing.
     */
    async runnable(id: string, group: string): Promise<{ kind: 'runnable'; runnable: RunnableBy } | { kind: 'refused'; problems: Problem[] }> {
      try {
        return { kind: 'runnable', runnable: (await (await call(`${query(id)}/runnable?${new URLSearchParams({ group })}`)).json()) as RunnableBy };
      } catch (error) {
        if (error instanceof Refused && error.status === 409) return { kind: 'refused', problems: (error.body?.problems as Problem[] | undefined) ?? [] };
        throw error;
      }
    },
    async shownSql(id: string): Promise<{ kind: 'sql'; sql: ShownSql } | { kind: 'refused'; problems: Problem[] }> {
      try {
        return { kind: 'sql', sql: (await (await call(`${query(id)}/sql`)).json()) as ShownSql };
      } catch (error) {
        if (error instanceof Refused && error.status === 409) return { kind: 'refused', problems: (error.body?.problems as Problem[] | undefined) ?? [] };
        throw error;
      }
    },
  };
}

export type QueryClient = ReturnType<typeof createQuery>;
