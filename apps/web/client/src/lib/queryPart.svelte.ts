import type { EdaOrigin } from '@datahub/contracts/eda';
import type { GrantForm } from '@datahub/contracts/clearance';
import { askedForm, type SourceAsk } from '@datahub/contracts/source-cte';
import type SqlEditor from '@datahub/ui/components/SqlEditor.svelte';
import type { At, AtCursor, ErrorMark, Explained, ParameterSuggestion, Suggestion, TableSuggestion } from '@datahub/ui/components/SqlEditor.svelte';
import { formatBigQuery } from '@datahub/ui/components/sqlFormat.js';
import { formatBytes } from '@datahub/ui/foundations/bytes.js';
import type { IconName } from '@datahub/ui/foundations/icons.js';
import { currentLanguage, t } from '@datahub/ui/foundations/texts.svelte.js';
import { day } from '@datahub/ui/foundations/when.js';
import { tick } from 'svelte';
import { NotFound as Missing } from './api.js';
import type { Collection } from './catalogue.js';
import { formWord } from './clearance.js';
import { asCsv, asJson, type CopyFormat, ROWS_COPIED } from './copyResult.js';
import { PROBE_TEXTS } from './eda.js';
import { clock, when as whenIn } from './moment.js';
import { dayOf, describe, formatDay, isFunction, kindOf, lineOf, namesOf } from './parameters.js';
import type { Missing as Lost, Page, Parameter, ParameterKind, Preflight, Problem, Query, QueryClient, Run, Warning } from './query.js';
import { clearedForm, filterSaid, type ResourceSource, seenNow, withFields, withForm, withTicked } from './sources.js';

/**
 * The query and its result (DEC-UX-421): one part, shared by the Query page and the query sheet. The query: its
 * Resources, the SQL in the editor, its Parameters, the Pre-flight that follows them while typing pauses (DEC-UX-154),
 * and Run, or above 1 GB a Request to the Data Team (DEC-UX-116); its result: a grid of 100 rows a page with its Query
 * ID and Copy (FR-SR-51, DEC-UX-292), or why it did not run (DEC-UX-373). On the Query page the two split its height
 * (DEC-UX-144), in the query sheet they are its two tabs. What it holds is here, shared by the two components that draw
 * it (`QueryPartQuery.svelte` and `QueryPartResult.svelte`) and by the page or sheet around them; what belongs to the
 * query as a thing, its name, its Project, its History and Make it a lens, stays on the Query page.
 *
 * Made while its page or sheet is made, as it follows them with effects of its own.
 */

/** The two halves of the part: the query and its result. */
export type Pane = 'query' | 'result';

/** An @name of the SQL that is not a Parameter, where it first is, with the kind suggested for it. */
export interface MissingParameter {
  name: string;
  line: number;
  suggestedKind: ParameterKind | null;
}

/** What the page or sheet gives the part: each read when it is needed, as it may change. */
export interface QueryPartOptions {
  /** The ID of the query. */
  id: () => string;
  client: () => QueryClient;
  collections: () => readonly Collection[] | undefined;
  /** A run ended, or a Request was sent, or its Resources changed: the panel of Query shows it. */
  onran: () => void;
  /** Its runs are read for its History, which the Query page shows. */
  history?: boolean;
  /** Shows a half of the part where only one shows at a time: Run shows the result, Go to line the query. */
  reveal?: (pane: Pane) => void;
  /** What the User gets of a Resource, for the line of its Source CTE (FR-SR-79); without it, the lines are not drawn. */
  source?: (id: string) => Promise<ResourceSource | null>;
}

/**
 * How long typing pauses before the Pre-flight is asked again; anything else is checked at once: a query opened, a
 * change of its Parameters, a filter added, a run taken over (DEC-UX-154).
 */
const PAUSE = 2000;

/** The SQL and Parameters as one, to tell whether the Pre-flight is of what is written now. */
const keyOf = (text: string, values: readonly Parameter[]): string => `${text}\u0000${JSON.stringify(values)}`;

/** The SQL of a query as it opens: in the house layout, as Format writes it (DEC-UX-233); SQL Format cannot read stays as it is. */
export function formatted(text: string): string {
  if (text.trim() === '') return text;
  try {
    return formatBigQuery(text);
  } catch {
    return text;
  }
}

/**
 * Where a query opened from the EDA came from, as plain text, without a link back (DEC-ED-44, DEC-ED-47): the
 * EDA-Probe, its field or all of them, a finding, and the day of the run whose SQL it took.
 */
export function fromEdaSaid(origin: EdaOrigin | null | undefined): string {
  if (!origin) return '';
  const what = `${t(PROBE_TEXTS[origin.probe])}${origin.field ? ` · ${origin.field}` : ''}${origin.finding ? `, ${origin.finding.label}` : ''}`;
  return t('query.fromEda', { what, date: day(origin.ranAt, currentLanguage()) });
}

/** The line and column of a problem, in the SQL that was run: BigQuery's "at [9:9]", or where Data Hub found it. */
function placeOf(problem: Problem, text: string): { line: number; column: number } | null {
  if (problem.kind === 'invalid') {
    const at = /\[(\d+):(\d+)\]\s*$/.exec(problem.message);
    return at ? { line: Number(at[1]), column: Number(at[2]) } : null;
  }
  if ((problem.kind === 'outside' || problem.kind === 'unknown' || problem.kind === 'undefinedParameter' || problem.kind === 'notChosen') && problem.start !== null) {
    const before = text.slice(0, problem.start);
    return { line: before.split('\n').length, column: problem.start - before.lastIndexOf('\n') };
  }
  return null;
}

/** The word at a line and column of the SQL, as BigQuery places an error: a name, plain or between backticks; null where none starts there. */
export function wordAt(text: string, place: { line: number; column: number } | null): { from: number; to: number } | null {
  if (!place) return null;
  const lines = text.split('\n');
  if (place.line < 1 || place.line > lines.length) return null;
  const from = lines.slice(0, place.line - 1).reduce((sum, line) => sum + line.length + 1, 0) + place.column - 1;
  const word = /^(?:[A-Za-z_][A-Za-z0-9_]*|`[^`\n]+`)/.exec(text.slice(from, from + 310));
  return word ? { from, to: from + word[0].length } : null;
}

/** Each problem once: an @name is named once, however often it is in the SQL. */
const once = <T extends Problem | Warning>(notes: readonly T[]): T[] =>
  notes.filter((note, index, all) => note.kind !== 'undefinedParameter' || all.findIndex((other) => other.kind === 'undefinedParameter' && other.name === note.name) === index);

/** Why a Run did not run, as its result says it (DEC-UX-373). */
export interface Stopped {
  urgent: boolean;
  icon: IconName;
  title: string;
  text: string;
  error: string | null;
  notes: string[];
  at: { line: number; column: number } | null;
}

export class QueryPart {
  readonly #options: QueryPartOptions;

  /** The query: undefined while it is read, null when it is not there for the User. */
  query = $state<Query | null | undefined>();
  /** Whether the User writes and runs it: theirs, or of a Project they are in (DEC-SR-47). */
  readonly editable = $derived(this.query ? (this.query.editable ?? this.query.mine) : false);
  sql = $state('');
  /** It reads nothing yet: an empty query of a Project, whose Run waits for a Resource (FR-SR-68, OP-UX-105). */
  readonly empty = $derived(!!this.query && this.query.resources.length === 0 && !/\bfrom\b/i.test(this.sql));
  parameters = $state<Parameter[]>([]);
  preflight = $state<Preflight | null>(null);
  /** What it misses while it is Broken: Run is off and a callout names it, until a change runs or it comes back (FR-SR-53). */
  broken = $state<Lost | null>(null);
  /** The SQL and Parameters the Pre-flight is of: its marks hold only while they are the same. */
  checked = $state('');
  checking = $state(false);
  /** The Pre-flight could not be read: the bar says so, and Run checks again (DEC-UX-280). */
  checkFailed = $state(false);
  run = $state<Run | null>(null);
  page = $state<Page | null>(null);
  expired = $state(false);
  failure = $state<string | null>(null);
  /** Why the last Run did not run, when its check stopped it: shown in place of the result of before (DEC-UX-373). */
  stopped = $state<{ preflight: Preflight; sql: string } | null>(null);
  /** The last run with a result, a click away while the last Run did not run or failed (DEC-UX-373). */
  earlier = $state<Run | null>(null);
  running = $state(false);
  paging = $state(false);
  /** Its runs, newest first, for its History on the Query page. */
  history = $state<Run[] | undefined>();
  /**
   * What its SQL reads of each of its Resources, its Source CTEs, as query keeps them and follows the SQL (FR-SR-79); null
   * for a query of before them.
   */
  sources = $state<SourceAsk[] | null>(null);
  /** What the User gets of each of its Resources, by ID, for the lines of their Source CTEs; null for one they do not see. */
  sourceFacts = $state<Record<string, ResourceSource | null>>({});
  /** The lines of the Resources that are unfolded, by the name of their Source CTE; folded by default (DEC-UX-443). */
  unfolded = $state<Record<string, boolean>>({});
  /** Its Source CTEs could not be kept as chosen: the line of the Resource says so. */
  sourcesFailed = $state(false);
  /**
   * Whether the User may see the rows of a run now, by Query ID, as its rows last answered: what it asked more than they
   * get, or null once they were shown (FR-SR-87). Before its rows are asked, the list of runs says it.
   */
  notCleared = $state<Record<string, Problem[] | null>>({});
  /** The fields the User lowered while the query is open, by `source.field`, with the form each asked before. */
  lowered = $state<Record<string, GrantForm>>({});
  loadingHistory = $state(false);
  /** A run of its history, shown read only, with its result while BigQuery keeps it (OP-UX-27, DEC-UX-99). */
  preview = $state<{ run: Run; page: Page | null; expired: boolean } | null>(null);
  parameterWindow = $state<{ key: number; parameter: Parameter | null; defines: MissingParameter | null } | null>(null);
  /** What Info on a word of the SQL opened (DEC-UX-372): the Summary of a Resource, or the descriptions of a field. */
  summaryWindow = $state<TableSuggestion | null>(null);
  /** A table outside Data Hub explained with Info in the SQL, by a power user (FR-SR-62). */
  outsideWindow = $state<TableSuggestion | null>(null);
  fieldExplained = $state<{ fields: Suggestion[]; at: At } | null>(null);
  /** The word under the cursor that Info explains: "Show info" in the quick window opens it (DEC-UX-238). */
  atCursor = $state<AtCursor | null>(null);
  /** Another set of Resources, which starts a new query in a sheet of the Query page (DEC-UX-73). */
  newSet = $state<{ mode: 'add' | 'remove' | 'same'; resource: string | null } | null>(null);
  /** Find a table, for a power user, in a sheet of the Query page (FR-SR-58). */
  finding = $state(false);
  requestOpen = $state(false);
  requestText = $state('');
  sending = $state(false);
  requestFailed = $state(false);
  /** The editor of its SQL, the bar of Run and the word of a Request, as the query draws them. */
  editor = $state<SqlEditor | undefined>();
  runBar = $state<HTMLElement | undefined>();
  requestField = $state<HTMLTextAreaElement | undefined>();
  /** What the last copy of the result held, for its toast (DEC-UX-292). */
  copied = $state<{ key: number; format: CopyFormat; count: number; total: number; failed: boolean }>({ key: 0, format: 'json', count: 0, total: 0, failed: false });
  /**
   * The line at the foot of the query (DEC-UX-154): the last Pre-flight, kept, softer, while what is written is checked
   * again; what stops the query when it cannot run. Each keeps what it said while it fades out.
   */
  flight = $state<Preflight | null>(null);
  fault = $state<Problem[]>([]);

  /** The next change is no typing: a query opened, a filter added, a run taken over. */
  atOnce = true;
  /** The Pre-flight waiting for typing to pause, to ask it at once instead. */
  pending: { timer: ReturnType<typeof setTimeout>; ask: () => void } | null = null;
  /** When the User last typed in the SQL, to keep another's change of it waiting (OP-UX-99). */
  lastTyped = 0;
  #loadedId: string | undefined;
  /** The reading of the query that opened last, done once the query is read; the page of its last run may follow. */
  #reading: Promise<void> = Promise.resolve();
  #windows = 0;
  #sequence = 0;
  /** Asks the Pre-flight again at once, as after its Source CTEs changed: the SQL itself did not. */
  #recheck = $state(0);
  /** The SQL of the last Pre-flight asked: a different text was typed. */
  #askedText: string | null = null;

  readonly language = $derived(currentLanguage());
  readonly key = $derived(keyOf(this.sql, this.parameters));
  /** The problems and warnings of the Pre-flight of the SQL and Parameters as they are now. */
  readonly current = $derived(this.preflight && this.checked === this.key ? this.preflight : null);
  readonly problems = $derived(this.current?.problems ?? []);
  readonly failing = $derived((this.preflight?.problems.length ?? 0) > 0);
  /**
   * The tables outside Data Hub a power user's query reads, from the last Pre-flight, so that they stay while the SQL
   * changes (FR-SR-56, DEC-UX-220). A query that reads one, or no Resource at all, cannot become a Lens.
   */
  readonly known = $derived(this.preflight?.tables ?? []);
  /**
   * The Hidden Fields it reads, for the Owner Unit and the Data Team, from the last Pre-flight: a Lens reads only what
   * colleagues see, so it cannot become one until they are out of the SQL or shown again (FR-RC-59, DEC-RC-50).
   */
  readonly hiddenFields = $derived(this.preflight?.hiddenFields ?? []);
  readonly visible = $derived(this.query?.resources.flatMap((resource) => (resource.visible ? [resource] : [])) ?? []);
  /** Partitioned Resources it reads: they read less with a filter on their partition column. */
  readonly partitioned = $derived(this.visible.filter((resource) => resource.partition));
  /** The SQL and Parameters shown: of the query, or of the run being previewed. */
  readonly shownSql = $derived(this.preview ? this.preview.run.sql : this.sql);
  readonly shownParameters = $derived(this.preview ? this.preview.run.parameters : this.parameters);
  /** The run shown, the last one or one previewed from the history, and its page. */
  readonly shownRun = $derived(this.preview ? this.preview.run : this.run);
  readonly shownPage = $derived(this.preview ? this.preview.page : this.expired ? null : this.page);
  /** What the menu of the copy says it copies: the first 100 of all, or all of them when they are fewer (DEC-UX-294). */
  readonly copyCaption = $derived(
    !this.shownPage
      ? ''
      : this.shownPage.totalRows > ROWS_COPIED
        ? t('query.copy.captionFirst', { count: ROWS_COPIED, total: this.shownPage.totalRows })
        : t('query.copy.captionAll', { count: this.shownPage.totalRows }),
  );

  /** The columns of its Resources, partition and cluster columns first and marked (FR-SR-42, DEC-UX-115). */
  readonly suggestions: Suggestion[] = $derived(
    this.visible.flatMap((resource) =>
      resource.fields.map((field) => {
        const cluster = resource.clusterBy.indexOf(field.name);
        return {
          name: field.name,
          type: field.dataType,
          resource: resource.displayName,
          role: resource.partition?.field === field.name ? { kind: 'partition' as const } : cluster >= 0 ? { kind: 'cluster' as const, place: cluster + 1 } : null,
          description: field.description,
          businessDescription: field.businessDescription,
        };
      }),
    ),
  );
  /** Its Parameters after `@`, each with its type and value. */
  readonly parameterSuggestions: ParameterSuggestion[] = $derived(
    this.parameters.flatMap((parameter) =>
      namesOf(parameter).map((name) => ({ name, type: parameter.kind === 'period' ? 'DATE' : kindOf(parameter.kind).type, value: describe(parameter, this.language).value })),
    ),
  );
  readonly marks: ErrorMark[] = $derived(
    this.problems.flatMap((problem): ErrorMark[] => {
      if ((problem.kind === 'outside' || problem.kind === 'unknown') && problem.start !== null && problem.end !== null) {
        return [{ from: problem.start, to: problem.end, message: this.said(problem), kind: 'outside' }];
      }
      if (problem.kind === 'undefinedParameter') return [{ from: problem.start, to: problem.end, message: t('query.problem.undefinedParameter', { name: problem.name }), kind: 'undefined' }];
      // A field the line of its Resource does not choose, marked on its word (FR-SR-86).
      if (problem.kind === 'notChosen' && problem.start !== null && problem.end !== null) return [{ from: problem.start, to: problem.end, message: `${this.said(problem)} ${problem.message}` }];
      // What BigQuery refused, on the word at its place on the lines of the User (FR-SR-86, TR-SR-60).
      if (problem.kind === 'invalid') {
        const word = wordAt(this.sql, placeOf(problem, this.sql));
        // Where BigQuery names the name it did not find, only that name is marked.
        const named = /(?:Unrecognized name:|Name) (\w+)/.exec(problem.message)?.[1];
        if (!word || (named && this.sql.slice(word.from, word.to).replaceAll('`', '').toLowerCase() !== named.toLowerCase())) return [];
        return [{ ...word, message: this.said(problem) }];
      }
      return [];
    }),
  );
  /** The @names of the SQL that are not a Parameter, each once, where it first is. */
  readonly missing: MissingParameter[] = $derived(
    this.problems
      .flatMap((problem) => (problem.kind === 'undefinedParameter' ? [{ name: problem.name, line: this.sql.slice(0, problem.start).split('\n').length, suggestedKind: problem.suggestedKind }] : []))
      .filter((entry, index, all) => all.findIndex((other) => other.name === entry.name) === index),
  );
  /** The tables outside its Resources, each once, with the Resource the User may see by that name, to start a new query with. */
  readonly outside = $derived(
    this.problems
      .flatMap((problem) => (problem.kind === 'outside' ? [problem.name] : []))
      .filter((name, index, all) => all.indexOf(name) === index)
      .map((name) => {
        // The Key is in lower case; the SQL names the table in its own case.
        const written = name.toLowerCase();
        const item = (this.#options.collections() ?? [])
          .flatMap((collection) => collection.resources)
          .find((candidate) => candidate.key === written || (written.split('.').length === 2 && candidate.key.endsWith(`.${written}`)));
        return { name, resource: item && !this.query?.resources.some((resource) => resource.id === item.id) ? item.id : null };
      }),
  );
  /** The tables outside Data Hub the query reads: Info explains them, the editor never suggests them (FR-SR-62). */
  readonly outsideTables: TableSuggestion[] = $derived(this.known.map((table) => ({ id: table.key, name: table.name, fullName: table.fullName, outside: true })));
  /** Their columns from dbt, or from BigQuery for a table only it knows (DEC-UX-368), which Info explains as it does a field of a Resource, without a Business Description. */
  readonly outsideFields: Suggestion[] = $derived(
    this.known.flatMap((table) =>
      (table.columns ?? []).map((column) => ({
        name: column.name,
        type: column.dataType,
        resource: table.name,
        role: table.partition?.field === column.name ? { kind: 'partition' as const } : null,
        description: column.description,
        businessDescription: '',
        outside: true,
        ...(table.layer === null ? { from: 'bigquery' as const } : {}),
      })),
    ),
  );
  /**
   * What the editor suggests after `from` and `join`: the Resources of the query, then every other one the User may
   * use, while the query may take one more, each once (DEC-UX-148, DEC-UX-155).
   */
  readonly tables: TableSuggestion[] = $derived.by(() => {
    const query = this.query;
    if (!query) return [];
    // Its own Resources by the names of their Source CTEs, which its SQL reads (FR-SR-79).
    const sourceOf = (id: string) => query.sources?.find((source) => source.resource === id)?.name;
    const own = query.resources.flatMap((resource) => (resource.visible ? [{ id: resource.id, name: resource.displayName, fullName: sourceOf(resource.id) ?? resource.fullName ?? resource.key }] : []));
    if (!this.editable || query.resources.length >= 10) return [...own, ...this.outsideTables];
    const taken = new Set(query.resources.map((resource) => resource.id));
    const others = (this.#options.collections() ?? [])
      .flatMap((collection) => collection.resources)
      .filter((item) => {
        // A Resource in two Collections is suggested once.
        if (item.withdrawn || taken.has(item.id)) return false;
        taken.add(item.id);
        return true;
      })
      // By the name its Source CTE gets once the query reads it: the table of its Key.
      .map((item) => ({ id: item.id, name: item.displayName, fullName: query.sources ? (item.key.split('.').at(-1) ?? item.key) : item.key, other: true }));
    return [...own, ...others, ...this.outsideTables];
  });

  constructor(options: QueryPartOptions) {
    this.#options = options;

    // The query, read when it opens or when another opens in its place.
    $effect(() => {
      const id = this.#options.id();
      if (id === this.#loadedId) return;
      this.#loadedId = id;
      this.query = undefined;
      this.preflight = null;
      this.broken = null;
      this.page = null;
      this.run = null;
      this.expired = false;
      this.failure = null;
      this.stopped = null;
      this.earlier = null;
      this.history = undefined;
      this.preview = null;
      this.parameterWindow = null;
      this.summaryWindow = null;
      this.outsideWindow = null;
      this.fieldExplained = null;
      this.newSet = null;
      this.finding = false;
      this.requestOpen = false;
      this.requestText = '';
      this.sources = null;
      this.sourceFacts = {};
      this.unfolded = {};
      this.sourcesFailed = false;
      this.notCleared = {};
      this.lowered = {};
      this.#reading = new Promise((read) => void this.#read(id, read));
    });

    // The Pre-flight follows the SQL and the Parameters, once typing pauses two seconds; anything else is checked at
    // once (DEC-UX-154). query keeps both.
    $effect(() => {
      const text = this.sql;
      const values = JSON.parse(JSON.stringify(this.parameters)) as Parameter[];
      void this.#recheck;
      if (!this.editable) return;
      const typed = !this.atOnce && this.#askedText !== null && text !== this.#askedText;
      if (typed) this.lastTyped = Date.now();
      this.atOnce = false;
      this.#askedText = text;
      const asked = ++this.#sequence;
      this.checking = true;
      this.checkFailed = false;
      const ask = () => {
        this.pending = null;
        this.#options
          .client()
          .check(this.#options.id(), text, values)
          .then(
            (result) => {
              if (asked !== this.#sequence) return;
              this.preflight = result.preflight;
              this.checked = keyOf(text, values);
              this.checking = false;
              this.brokenNow(result.broken);
              // Its Source CTEs follow the SQL while the User does not choose their fields (FR-SR-80, OP-SR-29).
              if (result.sources !== undefined) this.sources = result.sources;
            },
            (error: unknown) => {
              if (asked === this.#sequence) [this.checking, this.checkFailed] = [false, true];
              console.error('The Pre-flight could not be read', error);
            },
          );
      };
      const timer = setTimeout(ask, typed ? PAUSE : 0);
      this.pending = { timer, ask };
      return () => {
        clearTimeout(timer);
        if (this.pending?.timer === timer) this.pending = null;
      };
    });

    // The line at the foot keeps the last Pre-flight, or what stops the query, while the other fades in (DEC-UX-154).
    $effect.pre(() => {
      const preflight = this.preflight;
      if (!preflight) {
        this.flight = null;
        this.fault = [];
      } else if (preflight.problems.length > 0) {
        this.fault = once(preflight.problems);
      } else {
        this.flight = preflight;
      }
    });
  }

  /** The query whose answers are still awaited: an answer for another one is dropped. */
  get loadedId(): string | undefined {
    return this.#loadedId;
  }

  /**
   * Reads the query as it opens: its SQL formatted, its last run, and the first page of that run for who writes it.
   * `read` is called once the query is read, before that page comes.
   */
  async #read(id: string, read: () => void): Promise<void> {
    let found: Query;
    try {
      found = await this.#options.client().get(id);
    } catch (error) {
      if (this.#loadedId === id) {
        if (error instanceof Missing) this.query = null;
        else console.error(`The query ${id} could not be read`, error);
      }
      read();
      return;
    }
    if (this.#loadedId !== id) {
      read();
      return;
    }
    this.query = found;
    this.broken = found.broken ?? null;
    this.sources = found.sources ?? null;
    void this.#readSources(found);
    this.atOnce = true;
    // It opens formatted, as a click on Format writes it; their own query keeps it through its Pre-flight (DEC-UX-233).
    this.sql = formatted(found.sql);
    this.parameters = found.parameters;
    this.run = found.lastRun;
    this.failure = found.lastRun?.state === 'failed' ? found.lastRun.error : null;
    read();
    if (this.#options.history) this.loadHistory();
    const last = found.lastRun;
    if ((found.editable ?? found.mine) && last?.state === 'done') {
      const rows = await this.rowsOf(last, 1);
      // Unless a run took its place meanwhile, such as the one the click that opened it starts (DEC-ED-80).
      if (rows !== undefined && this.#loadedId === id && this.run?.ref === last.ref) [this.page, this.expired] = [rows, rows === null];
    }
  }

  /**
   * Resolves once the query is read: the query, or null when it is not there or another query opened in its place
   * meanwhile. Asked after the part's own effects ran, as an effect of the page or sheet around it does.
   */
  async ready(): Promise<Query | null> {
    const id = this.#loadedId;
    await this.#reading;
    return id !== undefined && this.#loadedId === id ? (this.query ?? null) : null;
  }

  /** SQL and Parameters taken from elsewhere, not typed: their Pre-flight is asked at once. */
  write(sql: string, parameters?: Parameter[]): void {
    this.atOnce = true;
    this.sql = sql;
    if (parameters) this.parameters = parameters;
  }

  /** Reads it again after its Resources changed in it, keeping what is written (FR-SR-67). */
  async #reread(): Promise<void> {
    const id = this.#options.id();
    const found = await this.#options.client().get(id);
    if (this.#loadedId !== id || !this.query) return;
    this.query = { ...found, sql: this.query.sql };
    this.broken = found.broken ?? null;
    this.sources = found.sources ?? null;
    void this.#readSources(found);
  }

  /** What the User gets of each Resource of the query, for the lines of their Source CTEs; read once per Resource. */
  async #readSources(found: Query): Promise<void> {
    const read = this.#options.source;
    if (!read || !found.sources) return;
    const missing = found.resources.filter((resource) => resource.visible && !(resource.id in this.sourceFacts));
    const got = await Promise.all(
      missing.map((resource) =>
        read(resource.id).catch((error: unknown) => {
          console.error(`What you get of ${resource.displayName} could not be read`, error);
          return null;
        }),
      ),
    );
    if (this.#loadedId !== found.id) return;
    this.sourceFacts = { ...this.sourceFacts, ...Object.fromEntries(missing.map((resource, index) => [resource.id, got[index] ?? null])) };
  }

  /**
   * Keeps its Source CTEs as the User chose them in the lines of its Resources (FR-SR-80, FR-SR-81), and asks the
   * Pre-flight again at once: what runs for whom follows from them (FR-SR-83).
   */
  changeSources = async (next: SourceAsk[]): Promise<boolean> => {
    const before = this.sources;
    this.sources = next;
    this.sourcesFailed = false;
    try {
      const kept = await this.#options.client().changeSources(this.#options.id(), next);
      this.sources = kept ?? next;
      this.atOnce = true;
      this.#recheck += 1;
      return true;
    } catch (error) {
      console.error('The Source CTEs of the query could not be kept', error);
      this.sources = before;
      this.sourcesFailed = true;
      return false;
    }
  };

  /** Lowers a field of a Source CTE to a form the User gets, as the Broken callout and the bar offer (FR-SR-83, DEC-SR-53). */
  lower = (source: string, field: string, form: GrantForm): Promise<boolean> => this.lowerAll([{ source, field, form }]);

  /**
   * Lowers fields of its Source CTEs at once, as Runnable by offers when several stop the members of a Group
   * (DEC-UX-462): one change of its Source CTEs, each field remembered with the form it asked before.
   */
  lowerAll = async (lowerings: readonly { source: string; field: string; form: GrantForm }[]): Promise<boolean> => {
    const before = this.sources ?? [];
    const was = lowerings.map(({ source, field }) => {
      const asked = before.find((ask) => ask.name === source);
      return asked ? askedForm(asked, field) : null;
    });
    const kept = await this.changeSources(lowerings.reduce((sources, { source, field, form }) => withForm(sources, source, field, form), before));
    if (!kept) return false;
    const lowered = { ...this.lowered };
    lowerings.forEach(({ source, field, form }, index) => {
      const key = `${source}.${field}`;
      const asked = was[index];
      if (asked && asked !== form) lowered[key] = lowered[key] ?? asked;
    });
    this.lowered = lowered;
    return true;
  };

  /**
   * Keeps the fields of a Source CTE as its User chose them on the line of its Resource (FR-SR-80): from then on they
   * are theirs, and no longer follow the SQL (DEC-SR-57).
   */
  chooseFields = (source: string, fields: SourceAsk['fields']): Promise<boolean> => this.changeSources(withFields(this.sources ?? [], source, fields));

  /** Whether a field the SQL reads can be added to the line of its Resource: it is cleared for the User (FR-SR-86). */
  addable(source: string, field: string): boolean {
    const ask = this.sources?.find((one) => one.name === source);
    const facts = ask ? this.sourceFacts[ask.resource] : null;
    // On the rows its Filter reads now, each Parameter its value and each day counted from today today's (DEC-SR-62).
    return !!ask && !!facts && clearedForm(seenNow(ask, facts, this.parameters).ask, facts, field) !== null;
  }

  /** Add it to its line: a field the SQL reads that the line of its Resource does not choose, in one click (FR-SR-86, DEC-SR-57). */
  addToLine = async (source: string, field: string): Promise<boolean> => {
    const ask = this.sources?.find((one) => one.name === source);
    const facts = ask ? this.sourceFacts[ask.resource] : null;
    const fields = ask && facts ? withTicked(seenNow(ask, facts, this.parameters).ask, facts, field, true) : null;
    return fields ? this.chooseFields(source, fields) : false;
  };

  /** Changes its Resources in it: "Just add" or "Just take it out" (DEC-UX-287, DEC-UX-289). */
  changeResources = async (resources: string[], next: string): Promise<boolean> => {
    try {
      await this.#options.client().changeResources(this.#options.id(), resources);
      if (next !== this.sql) this.write(next);
      await this.#reread();
      this.newSet = null;
      this.#options.onran();
      return true;
    } catch (error) {
      console.error('The Resources of the query could not be changed', error);
      return false;
    }
  };

  /** Its runs for its History, newest first, 20 at a time. */
  loadHistory(before?: number): void {
    this.loadingHistory = true;
    const asked = this.#options.id();
    this.#options
      .client()
      .runs(asked, { before, limit: 20 })
      .then(
        (found) => {
          if (this.#loadedId === asked) this.history = before ? [...(this.history ?? []), ...found] : found;
        },
        (error: unknown) => console.error('The history could not be read', error),
      )
      .finally(() => (this.loadingHistory = false));
  }

  /**
   * A page of a run; null once BigQuery no longer keeps it, undefined when it could not be read, or when the User may
   * not see its rows now, which `notCleared` then says (FR-SR-87).
   */
  async rowsOf(of: Run, number: number): Promise<Page | null | undefined> {
    this.paging = true;
    const found = await this.#options
      .client()
      .rows(of.ref, number)
      .catch((error: unknown) => {
        console.error('The rows could not be read', error);
        return undefined;
      });
    this.paging = false;
    if (found && 'notCleared' in found) {
      this.notCleared = { ...this.notCleared, [of.ref]: found.notCleared };
      return undefined;
    }
    if (found !== undefined && this.notClearedOf(of) !== null) this.notCleared = { ...this.notCleared, [of.ref]: null };
    return found;
  }

  /** What a run asked more than the User gets now, when its rows are not shown to them; null when they are (FR-SR-87). */
  notClearedOf = (run: Run | null | undefined): Problem[] | null => {
    if (!run) return null;
    if (run.ref in this.notCleared) return this.notCleared[run.ref] ?? null;
    // The list of runs says it for each run of the User (TR-SR-67); the run on screen may come from there.
    return run.notCleared ?? this.history?.find((one) => one.ref === run.ref)?.notCleared ?? null;
  };

  /** Turns the result shown to another page. */
  turn = async (number: number): Promise<void> => {
    if (this.preview) {
      const shown = this.preview.run;
      const found = await this.rowsOf(shown, number);
      if (found !== undefined && this.preview?.run.ref === shown.ref) this.preview = { run: shown, page: found, expired: found === null };
    } else if (this.run) {
      const found = await this.rowsOf(this.run, number);
      if (found !== undefined) [this.page, this.expired] = [found, found === null];
    }
  };

  /** Runs SQL with values, approved or not: its result, or why it did not run, shows in the result. */
  async runWith(text: string, values: readonly Parameter[], approve: boolean): Promise<void> {
    this.running = true;
    this.#options.reveal?.('result');
    this.preview = null;
    this.stopped = null;
    // What there is to show a click away when this Run gives no result of its own.
    const before = this.run?.state === 'done' ? this.run : this.earlier;
    const outcome = await this.#options
      .client()
      .run(this.#options.id(), text, values, approve)
      .catch((error: unknown) => {
        console.error('The query could not run', error);
        return null;
      });
    this.running = false;
    if (!outcome) {
      this.failure = t('query.runFailed');
      this.earlier = before;
      return;
    }
    if (outcome.kind === 'refused') {
      this.preflight = outcome.preflight;
      this.checked = keyOf(text, values);
      // It did not run: the result says why, not what the run before gave (DEC-UX-373).
      this.stopped = { preflight: outcome.preflight, sql: text };
      this.earlier = before;
      if (outcome.broken !== undefined) this.brokenNow(outcome.broken);
      return;
    }
    if (outcome.kind === 'ran') {
      [this.run, this.page, this.expired, this.failure, this.earlier] = [outcome.run, outcome.page, false, null, null];
      this.brokenNow(null);
    } else {
      [this.run, this.page, this.failure, this.earlier] = [outcome.run, null, outcome.message, before];
      if (outcome.broken !== undefined) this.brokenNow(outcome.broken);
    }
    if (outcome.run) {
      this.history = [outcome.run, ...(this.history ?? [])];
      if (this.query) this.query.runs += 1;
    }
    this.#options.onran();
  }

  /** Whether it is Broken now, as query said: the panel shows its red dot, or no longer (FR-SR-53). */
  brokenNow(now: Lost | null): void {
    const changed = (this.broken === null) !== (now === null);
    this.broken = now;
    if (this.query) this.query.broken = now;
    if (changed) this.#options.onran();
  }

  /** The Pre-flight waiting for typing to pause is asked now: query keeps what is written with it. */
  keepNow(): void {
    if (!this.pending) return;
    clearTimeout(this.pending.timer);
    this.pending.ask();
  }

  /** The button that runs it, focused for the second click that approves the run (DEC-UX-280). */
  #focusRun(): void {
    this.runBar?.querySelector<HTMLButtonElement>('button.run')?.focus();
  }

  /**
   * Run never waits for the Pre-flight (DEC-UX-280). With one of what is written now, it does what that says. Without,
   * the run goes to query at once, which checks it first, as before every run: what reads up to 100 MB runs and shows
   * its result; what needs an approval, goes to the Data Team or cannot run comes back as its Pre-flight, and the
   * button says what is next, with the focus for the second click that approves it.
   */
  start = async (): Promise<void> => {
    const now = this.current;
    if (now) return this.runWith(this.sql, this.parameters, now.range !== 'free');
    // The Pre-flight waiting for typing to pause is asked now, to fill the bar; the run does not wait for it.
    this.keepNow();
    await this.runWith(this.sql, this.parameters, false);
    // The run refused for an approval: its Pre-flight is shown now, with Approve and run.
    const after = this.current as Preflight | null;
    if (after && after.runnable && after.range !== 'free') {
      await tick();
      this.#focusRun();
    }
  };

  /**
   * Runs it as it is, without approving it: what the click that opened it from another page does (DEC-ED-80). Above
   * 100 MB it does not run, and its result says so, with Approve and run.
   */
  async runNow(): Promise<void> {
    if (!this.query || !this.editable || this.running || this.broken !== null || this.empty) return;
    this.keepNow();
    await this.runWith(this.sql, this.parameters, false);
  }

  /**
   * Cmd+Enter, or Ctrl+Enter, in the editor does what the button that runs it does (DEC-UX-142): it runs what reads up
   * to 100 MB; for more, it puts the focus on the button, which asks for the approval. What the Pre-flight blocks, or
   * what goes to the Data Team, does not run. Neither waits for the Pre-flight of what was typed: the run checks it
   * first (DEC-UX-280).
   */
  runFromKeys = (): void => {
    const now = this.current;
    if (!this.query || !this.editable || this.running || this.broken !== null || this.empty) return;
    if (!now || now.range === 'free') {
      if (!now || now.runnable) void this.start();
      return;
    }
    if (!now.runnable) return;
    if (now.range === 'approve' || this.query.request?.state === 'accepted') this.#focusRun();
  };

  /** The Request to the Data Team opened on its button, ready for a word (DEC-UX-116). */
  openRequest = async (): Promise<void> => {
    this.requestOpen = true;
    await tick();
    this.requestField?.focus();
  };

  /** Sends the Request to run it to the Data Team (DEC-UX-116). */
  send = async (): Promise<void> => {
    this.sending = true;
    this.requestFailed = false;
    const outcome = await this.#options
      .client()
      .request(this.#options.id(), this.sql, this.parameters, this.requestText)
      .catch((error: unknown) => {
        console.error('The Request could not be sent', error);
        return null;
      });
    this.sending = false;
    if (!outcome) {
      this.requestFailed = true;
      return;
    }
    if (outcome.kind === 'refused') {
      this.preflight = outcome.preflight;
      this.checked = this.key;
      return;
    }
    if (this.query) this.query.request = outcome.request;
    this.requestOpen = false;
    this.#options.onran();
  };

  /** Shows a run of its history read only: its SQL and values, and its result while it is kept. */
  openPreview = async (of: Run): Promise<void> => {
    this.#options.reveal?.('result');
    this.preview = { run: of, page: null, expired: false };
    if (of.state !== 'done' || !this.editable) return;
    const found = await this.rowsOf(of, 1);
    // Unless another run is previewed by now.
    if (found !== undefined && this.preview?.run.ref === of.ref) this.preview = { run: of, page: found, expired: found === null };
  };

  /** Takes the SQL and values of a run into the query: its next run is a new variation (DEC-UX-74). */
  apply = (of: Run): void => {
    this.write(of.sql, JSON.parse(JSON.stringify(of.parameters)) as Parameter[]);
    this.preview = null;
    this.#options.reveal?.('result');
  };

  /** Runs a run of the history again, whose result is no longer kept: a new run of the query. */
  runAgain = (of: Run): void => {
    this.apply(of);
    void this.runWith(of.sql, of.parameters, false);
  };

  /** Puts the cursor on a line of its SQL, the query shown (DEC-UX-373). */
  goTo = async (line: number, column: number): Promise<void> => {
    this.#options.reveal?.('query');
    await tick();
    this.editor?.goTo(line, column);
  };

  /** The Query ID of the result shown, on the clipboard, as its copy button does (DEC-UX-72). */
  copyRef = async (ref: string): Promise<void> => {
    try {
      await navigator.clipboard.writeText(ref);
    } catch (error) {
      // A browser that refuses the clipboard leaves the Query ID to be selected under the result.
      console.error('The Query ID could not be copied', error);
    }
  };

  /**
   * Copy as JSON or as CSV: the first 100 rows of the result shown, whichever page shows, with the names of its fields
   * (DEC-UX-292, FR-SR-70); its first page is read again from the same run when another page shows.
   */
  copyResult = async (format: CopyFormat): Promise<void> => {
    const of = this.shownRun;
    const shown = this.shownPage;
    if (!of || !shown) return;
    const fail = (): void => {
      this.copied = { ...this.copied, key: this.copied.key + 1, format, failed: true };
    };
    const read = shown.number === 1 ? shown : await this.#options.client().rows(of.ref, 1).catch(() => null);
    const first = read && 'notCleared' in read ? null : read;
    if (!first) {
      fail();
      return;
    }
    try {
      await navigator.clipboard.writeText(format === 'json' ? asJson(first.columns, first.rows) : asCsv(first.columns, first.rows));
      this.copied = { key: this.copied.key + 1, format, count: Math.min(first.rows.length, ROWS_COPIED), total: first.totalRows, failed: false };
    } catch (error) {
      console.error('The result could not be copied', error);
      fail();
    }
  };

  /** Opens the window of a Parameter, a new one, or one to define an @name of the SQL. */
  openParameter = (parameter: Parameter | null, defines: MissingParameter | null = null): void => {
    this.parameterWindow = { key: ++this.#windows, parameter, defines };
  };

  /** Keeps a Parameter, and closes its window: the work in it is done (DEC-UX-219). */
  saveParameter = (next: Parameter, before: string | null): void => {
    this.parameters = before === null ? [...this.parameters, next] : this.parameters.map((parameter) => (parameter.name === before ? next : parameter));
    this.parameterWindow = null;
  };

  removeParameter = (name: string): void => {
    this.parameters = this.parameters.filter((parameter) => parameter.name !== name);
    this.parameterWindow = null;
  };

  /** What Data Hub knows of a table outside it, for its window (FR-SR-62). */
  outsideTable = (key: string, fullName: string): ReturnType<QueryClient['outsideTable']> => this.#options.client().outsideTable(key, fullName);

  /** A click on a Resource or a table outside Data Hub on top of the frame: what Info on its name opens (DEC-UX-259). */
  openTable = (table: TableSuggestion): void => {
    this.fieldExplained = null;
    this.summaryWindow = table.outside ? null : table;
    this.outsideWindow = table.outside ? table : null;
  };

  /** Info on a word of the SQL (DEC-UX-372): a Parameter, a Resource, a table outside Data Hub, or a field. */
  explain = (what: Explained, summaries: boolean): void => {
    this.fieldExplained = null;
    if (what.kind === 'parameter') {
      const parameter = this.parameters.find((candidate) => namesOf(candidate).includes(what.name));
      if (parameter) this.openParameter(parameter);
    } else if (what.kind === 'table') {
      // A table outside Data Hub has no Summary: what dbt and BigQuery know of it (FR-SR-62).
      if (what.table.outside) {
        this.summaryWindow = null;
        this.outsideWindow = what.table;
      } else if (summaries) {
        this.outsideWindow = null;
        this.summaryWindow = what.table;
      }
    } else {
      const fields = [...this.suggestions, ...this.outsideFields].filter((field) => field.name.toLowerCase() === what.name.toLowerCase());
      if (fields.length > 0) this.fieldExplained = { fields, at: what.at };
    }
  };

  bytes = (value: number): string => formatBytes(value, this.language);
  /** When something happened, as the history says it: "today, 08:12", "23 Oct, 10:02". */
  when = (at: string): string => whenIn(at, this.language);
  /** The time of today, or the day and time before. */
  since = (at: string): string => (new Date(at).toDateString() === new Date().toDateString() ? clock(at, this.language) : this.when(at));

  /** A value as a run used it: a function as the day it gave that day, where Data Hub can tell. */
  #valueAt(parameter: Parameter, at: Date): string {
    const dated = (value: string) => {
      const found = isFunction('date', value) ? dayOf(value, at) : value;
      return found ? formatDay(found, this.language) : value;
    };
    if (parameter.kind === 'date') return dated(parameter.value);
    if (parameter.kind === 'period') return t('param.period', { from: dated(parameter.value), to: dated(parameter.to) });
    return describe(parameter, this.language).value;
  }

  /** "with @dateFrom 1 Jan 2026, …": the values of a run, of the Parameters in its SQL. */
  valuesOf(of: Run): string {
    const used = of.parameters.filter((parameter) => namesOf(parameter).some((name) => lineOf(of.sql, name) !== null));
    return used.length ? `, ${t('query.with', { values: used.map((parameter) => `@${parameter.name} ${this.#valueAt(parameter, new Date(of.startedAt))}`).join(', ') })}` : '';
  }

  /** Why a Run did not run, as its result says it (DEC-UX-373): an error, or waiting for an approval or for the Data Team. */
  whyStopped(of: { preflight: Preflight; sql: string }): Stopped {
    const { preflight: checked, sql: text } = of;
    if (!checked.runnable) {
      const invalid = checked.problems.find((problem) => problem.kind === 'invalid' || problem.kind === 'notChosen');
      const at = checked.problems.map((problem) => placeOf(problem, text)).find((place) => place !== null) ?? null;
      return {
        urgent: true,
        icon: 'warning-fill',
        title: at ? t('query.stopped.errorOn', { line: at.line }) : t('query.stopped.error'),
        text: invalid ? t('query.stopped.bigquery') : '',
        error: invalid?.message ?? null,
        notes: checked.problems.filter((problem) => problem.kind !== 'invalid').map((problem) => this.said(problem)),
        at,
      };
    }
    const read = this.bytes(checked.bytes ?? 0);
    if (checked.range === 'request') {
      return {
        urgent: false,
        icon: 'hourglass-medium-fill',
        title: t('query.stopped.request', { bytes: read, limit: this.bytes(checked.thresholds.request) }),
        text: t('query.stopped.request.text'),
        error: null,
        notes: checked.warnings.map((warning) => this.said(warning)),
        at: null,
      };
    }
    return {
      urgent: false,
      icon: 'play-fill',
      title: t('query.stopped.approve', { bytes: read, limit: this.bytes(checked.thresholds.approve) }),
      text: t('query.stopped.approve.text'),
      error: null,
      notes: checked.warnings.map((warning) => this.said(warning)),
      at: null,
    };
  }

  /** A problem or warning of the Pre-flight in a sentence. */
  said(problem: Problem | Warning): string {
    switch (problem.kind) {
      case 'empty':
        return t('query.problem.empty');
      case 'notVisible':
        return t('query.problem.notVisible', { name: problem.resource.displayName });
      case 'outside':
        return t('query.problem.outside', { name: problem.name });
      case 'unknown':
        return t('query.problem.unknown', { name: problem.name });
      case 'undefinedParameter':
        return t('query.problem.undefinedParameter', { name: problem.name });
      case 'notSelect':
        return t('query.problem.notSelect');
      case 'filterRequired':
        return t('query.problem.filterRequired', { name: problem.resource.displayName, column: problem.column });
      case 'invalid':
        return t('query.problem.invalid', { message: problem.message });
      case 'tooLarge':
        return t('query.problem.tooLarge', { bytes: this.bytes(problem.bytes), limit: this.bytes(problem.limit) });
      case 'key':
        return t('query.problem.key', { name: problem.name, source: problem.source });
      case 'sourceName':
        return t('query.problem.sourceName', { name: problem.name });
      case 'filter':
        return t('query.problem.filter', { source: problem.source, why: filterSaid(problem.reason, problem.field, problem.parameter) });
      case 'notChosen':
        return problem.line === null
          ? t('query.problem.notChosen', { field: problem.field, name: problem.resource.displayName })
          : t('query.problem.notChosen.line', { line: problem.line, field: problem.field, name: problem.resource.displayName });
      case 'clearance':
        if (problem.reason === 'totals') return t('query.problem.clearance.totals', { source: problem.source, name: problem.resource.displayName });
        if (problem.reason === 'name') return t('query.problem.clearance.name', { source: problem.source, field: problem.field ?? '' });
        return t('query.problem.clearance', {
          source: problem.source,
          field: problem.field ?? '',
          name: problem.resource.displayName,
          asked: formWord(problem.asked ?? 'view'),
          gets: formWord(problem.gets ?? 'none'),
        });
      case 'noPartitionFilter':
        return problem.bytesWithFilter === null
          ? t('query.warning.noFilter', { name: problem.resource.displayName, column: problem.column })
          : t('query.warning.noFilter.with', { name: problem.resource.displayName, column: problem.column, bytes: this.bytes(problem.bytesWithFilter) });
    }
  }
}
