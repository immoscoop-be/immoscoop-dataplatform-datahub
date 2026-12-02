<script lang="ts">
  import type { EdaOrigin } from '@datahub/contracts/eda';
  import { tick, untrack } from 'svelte';
  import { NO_PASSWORD_MANAGER } from '@datahub/ui/foundations/fields.js';
  import DataGrid from '@datahub/ui/components/DataGrid.svelte';
  import Pager from '@datahub/ui/components/Pager.svelte';
  import RunButton from '@datahub/ui/components/RunButton.svelte';
  import SqlEditor, { type At, type AtCursor, CTE_LINE, type ErrorMark, type Explained, type ParameterSuggestion, type Suggestion, type TableSuggestion } from '@datahub/ui/components/SqlEditor.svelte';
  import { formatBytes } from '@datahub/ui/foundations/bytes.js';
  import Icon from '@datahub/ui/foundations/Icon.svelte';
  import type { IconName } from '@datahub/ui/foundations/icons.js';
  import { levelName } from '@datahub/ui/foundations/levels.js';
  import { formatBigQuery } from '@datahub/ui/components/sqlFormat.js';
  import { currentLanguage, t, tParts } from '@datahub/ui/foundations/texts.svelte.js';
  import { ago, day } from '@datahub/ui/foundations/when.js';
  import KindIcon from '@datahub/ui/marks/KindIcon.svelte';
  import MaturityIcon from '@datahub/ui/marks/MaturityIcon.svelte';
  import Button from '@datahub/ui/primitives/Button.svelte';
  import CopyButton from '@datahub/ui/primitives/CopyButton.svelte';
  import Field from '@datahub/ui/primitives/Field.svelte';
  import Gauge from '@datahub/ui/primitives/Gauge.svelte';
  import Loading from '@datahub/ui/primitives/Loading.svelte';
  import Segmented from '@datahub/ui/primitives/Segmented.svelte';
  import Callout from '@datahub/ui/containers/Callout.svelte';
  import Sheet from '@datahub/ui/containers/Sheet.svelte';
  import MenuButton, { type MenuChoice } from '@datahub/ui/containers/MenuButton.svelte';
  import Toast from '@datahub/ui/components/Toast.svelte';
  import { NotFound as Missing } from '../lib/api.js';
  import { missingOfQuery } from '../lib/broken.js';
  import { asCsv, asJson, type CopyFormat, ROWS_COPIED } from '../lib/copyResult.js';
  import type { Collection } from '../lib/catalogue.js';
  import { clock, when as whenIn } from '../lib/moment.js';
  import { PROBE_TEXTS } from '../lib/eda.js';
  import { dayOf, describe, formatDay, isFunction, kindOf, lineOf, namesOf } from '../lib/parameters.js';
  import type { Lens, LensSuggestions as Found, Missing as Lost, NewQuery, Page, Parameter, Preflight, Problem, Query, QueryClient, Run, Warning } from '../lib/query.js';
  import { lensPath, newLensPath, resourcePath } from '../lib/routes.js';
  import { projectPath } from '../lib/projects.js';
  import NewSetSheet from './NewSetSheet.svelte';
  import NotFound from './NotFound.svelte';
  import FieldExplain from './FieldExplain.svelte';
  import FindTableSheet from './FindTableSheet.svelte';
  import type { KnownTable } from '../lib/registry.js';
  import { type QueryStatus } from '../lib/flags.js';
  import type { QuickRow } from '../lib/quick.js';
  import ParameterWindow from './ParameterWindow.svelte';
  import OutsideTableWindow from './OutsideTableWindow.svelte';
  import ResourceSummaryWindow, { type SummaryData } from './ResourceSummaryWindow.svelte';
  import QueryHistory from './QueryHistory.svelte';
  import QueryParameters, { type Missing as MissingParameter } from './QueryParameters.svelte';
  import LensSuggestions from './LensSuggestions.svelte';
  import UpdateLensSheet from './UpdateLensSheet.svelte';

  /**
   * A query (query, DEC-UX-70 to DEC-UX-74): its name and question, and where it started from; on top of
   * its frame "Reads only" and its Resources, another set of which starts a new query in a sheet; the SQL in
   * an editor that takes the height that is left, with its Parameters to its right, or under it next to the result
   * (DEC-UX-147), each box folding; at the foot of the frame,
   * staying in view, the Pre-flight and Run, or above 1 GB a Request to the Data Team (DEC-UX-116); under
   * it the result, a grid of 100 rows a page with its Query ID (FR-SR-51, FR-LN-06), and its history, every
   * run a variation, to preview and apply. The Pre-flight follows the SQL and the Parameters while typing
   * pauses (FR-SR-36). Only who made a query writes and runs it, and changes its name and question in place
   * (DEC-UX-119); the Data Team reads everyone's (DEC-LN-01). A query used as a Lens says so, and "Update
   * the Lens" takes the place of "Make it a lens", in a sheet (DEC-UX-77, FR-LE-16).
   */
  let {
    id,
    opened = null,
    client,
    collections,
    nonce,
    onran,
    onmade,
    onlens,
    hiddenChange,
    onhidden,
    summaryOf,
    findTables,
    layout = 'horizontal',
    onlayout,
    onstatus,
    oncommands,
    go,
    mac = false,
    shown = true,
    me = '',
    projectNow,
    placeable = false,
    onproject,
    eda,
  }: {
    id: string;
    /** Its history opened from the panel, at one of its runs or at all of them. */
    opened?: number | 'all' | null;
    client: QueryClient;
    collections: readonly Collection[] | undefined;
    /** The nonce of the page, for the styles of the editor. */
    nonce: string | undefined;
    /** A run ended, or a Request was sent: the panel shows it. */
    onran: () => void;
    /** A new query was started from this one, with another set of Resources. */
    onmade: (made: Query) => void;
    /** The Lens it is used as was updated from it. */
    onlens: (lens: Lens) => void;
    /** The last query hidden or shown again, here or in the panel (DEC-UX-138). */
    hiddenChange?: { id: string; hidden: boolean };
    /** It was hidden or shown again here. */
    onhidden?: (id: string, hidden: boolean) => void;
    /** The Summary of a Resource, for Info on its name in the SQL (DEC-UX-372). */
    summaryOf?: (id: string) => Promise<SummaryData>;
    /** For a power user, with `queries.outside`: the tables Data Hub knows, to find and add (FR-SR-58). */
    findTables?: (words: string, filter: { layer?: string; project?: string }) => Promise<KnownTable[]>;
    /** The query above the result, or next to it, as the User chose it (DEC-UX-143). */
    layout?: Layout;
    onlayout?: (layout: Layout) => void;
    /** What it tells on its tab while the User is in another query: a run going, a failure, Broken (OP-UX-85). */
    onstatus?: (id: string, status: QueryStatus) => void;
    /** What can be done to it now, for the quick window (DEC-UX-237). */
    oncommands?: (id: string, commands: QuickRow[]) => void;
    /** Goes to another page of Data Hub, for a command of the quick window such as Make it a Lens. */
    go?: (path: string) => void;
    /** Cmd on a Mac, Ctrl elsewhere, as its keys are written. */
    mac?: boolean;
    /** It is the page on screen, not one kept below (OP-UX-85). */
    shown?: boolean;
    /** The ID of the User, to tell their own change of the SQL from another's (OP-UX-99). */
    me?: string;
    /** The Project it is in now, as the App knows it after a change there; undefined: as it was read. */
    projectNow?: { id: string; name: string } | null;
    /** The User writes it, so it may go into a Project or move to another (DEC-UX-318, OP-UX-98). */
    placeable?: boolean;
    /** The Project button (DEC-UX-318): add it to a Project, move it to another, or take it out of the one it is in. */
    onproject?: (kind: 'add' | 'move' | 'remove', query: { id: string; name: string }, inIt: { id: string; name: string } | null) => void;
    /**
     * For a query opened from the EDA, and a User who may explore Resources (DEC-ED-44): when its EDA-Probe last ran,
     * and its SQL as it is now taken again into the query.
     */
    eda?: { ranAt: (origin: EdaOrigin) => Promise<string | null>; again: (origin: EdaOrigin) => Promise<void> };
  } = $props();
  /** Several queries stay open at once (OP-UX-85): what one names by an id is its own. */
  const uid = $props.id();

  /** How much room the query takes, in percent, at first and at least and at most, per layout (DEC-UX-144). */
  const SPLIT = { horizontal: 55, sideBySide: 45 } as const;
  const clamp = (value: number) => Math.min(80, Math.max(20, value));
  const splitKey = (of: Layout) => `datahub.query.split.${of}`;
  /** Where the User dragged the divider, kept in this browser per layout. */
  function storedSplit(of: Layout): number {
    try {
      const stored = Number(localStorage.getItem(splitKey(of)));
      return stored >= 20 && stored <= 80 ? stored : SPLIT[of];
    } catch {
      return SPLIT[of];
    }
  }
  let work = $state<HTMLElement | undefined>();
  let split = $state<number>(SPLIT.horizontal);
  let dragging = $state(false);
  $effect(() => {
    split = storedSplit(layout);
  });
  function keepSplit(): void {
    try {
      localStorage.setItem(splitKey(layout), String(Math.round(split)));
    } catch {
      // Without storage, the divider keeps its place for this visit only.
    }
  }
  /** Dragging the divider gives the query or the result more room (DEC-UX-144). */
  function drag(event: PointerEvent): void {
    const divider = event.currentTarget as HTMLElement;
    divider.setPointerCapture?.(event.pointerId);
    dragging = true;
    const move = (moved: PointerEvent) => {
      const box = work?.getBoundingClientRect();
      if (!box || box.width === 0 || box.height === 0) return;
      split = clamp(layout === 'sideBySide' ? ((moved.clientX - box.left) / box.width) * 100 : ((moved.clientY - box.top) / box.height) * 100);
    };
    const up = () => {
      dragging = false;
      divider.removeEventListener('pointermove', move);
      divider.removeEventListener('pointerup', up);
      keepSplit();
    };
    divider.addEventListener('pointermove', move);
    divider.addEventListener('pointerup', up);
  }
  function nudge(event: KeyboardEvent): void {
    const step = { ArrowUp: -5, ArrowLeft: -5, ArrowDown: 5, ArrowRight: 5 }[event.key];
    if (!step) return;
    event.preventDefault();
    split = clamp(split + step);
    keepSplit();
  }

  /** The query above the result, or next to it (DEC-UX-143). */
  type Layout = 'horizontal' | 'sideBySide';

  /**
   * How long typing pauses before the Pre-flight is asked again; anything else is checked at once: a
   * query opened, a change of its Parameters, a filter added, a run taken over (DEC-UX-154).
   */
  const PAUSE = 2000;

  let query = $state<Query | null | undefined>();
  /** Whether the User writes and runs it: theirs, or of a Project they are in (DEC-SR-47). */
  const editable = $derived(query ? (query.editable ?? query.mine) : false);
  /** The Project it is in, as its Project button and the row on top know it (OP-UX-94). */
  const projectShown = $derived(projectNow !== undefined ? projectNow : (query?.project ?? null));
  /** What its Project button offers, by the state of the query and who writes it (DEC-UX-318). */
  const projectChoices = $derived.by((): MenuChoice[] => {
    const shown = query;
    if (!shown || shown.kind !== 'query' || !onproject) return [];
    const it = { id: shown.id, name: shown.name };
    const inIt = projectShown;
    if (!inIt) return placeable ? [{ key: 'add', icon: 'folder-simple-plus', label: t('query.project.add'), hint: t('query.project.add.meta'), run: () => onproject('add', it, null) }] : [];
    return [
      ...(placeable ? [{ key: 'move', icon: 'arrows-left-right' as const, label: t('query.project.move'), hint: t('query.project.move.meta', { name: inIt.name }), run: () => onproject('move', it, inIt) }] : []),
      // The details of the Project open next (DEC-UX-370): what was typed is kept first, as the Pre-flight keeps it.
      { key: 'remove', icon: 'minus-circle', label: t('query.project.remove'), hint: t('query.project.remove.meta', { name: inIt.name }), run: () => (keepNow(), onproject('remove', it, inIt)) },
    ];
  });

  /** Its Resources not published yet: they grey "Make it a lens", with why (DEC-LE-22, DEC-UX-218). */
  const unpublished = $derived((query?.resources ?? []).flatMap((resource) => (resource.visible && resource.published === false ? [resource] : [])));
  /** Whether the User hid it from their panel: as it was read, or as changed since (DEC-UX-138). */
  const hidden = $derived(hiddenChange?.id === id ? hiddenChange.hidden : (query?.hidden ?? false));
  let hiding = $state(false);

  async function toggleHidden() {
    hiding = true;
    try {
      await client.hide(id, !hidden);
      onhidden?.(id, !hidden);
    } catch (error) {
      console.error('The query could not be hidden', error);
    } finally {
      hiding = false;
    }
  }
  let sql = $state('');
  /** It reads nothing yet: an empty query of a Project, whose Run waits for a Resource (FR-SR-68, OP-UX-105). */
  const empty = $derived(!!query && query.resources.length === 0 && !/\bfrom\b/i.test(sql));
  let parameters = $state<Parameter[]>([]);
  let preflight = $state<Preflight | null>(null);
  /** What it misses while it is Broken: Run is off and a callout names it, until a change runs or it comes back (FR-SR-53). */
  let broken = $state<Lost | null>(null);
  /** The SQL and Parameters the Pre-flight is of: its marks hold only while they are the same. */
  let checked = $state('');
  let checking = $state(false);
  /** The Pre-flight could not be read: the bar says so, and Run checks again (DEC-UX-280). */
  let checkFailed = $state(false);
  let run = $state<Run | null>(null);
  let page = $state<Page | null>(null);
  let expired = $state(false);
  let failure = $state<string | null>(null);
  /** Why the last Run did not run, when its check stopped it: shown in place of the result of before (DEC-UX-373). */
  let stopped = $state<{ preflight: Preflight; sql: string } | null>(null);
  /** The last run with a result, a click away while the last Run did not run or failed (DEC-UX-373). */
  let earlier = $state<Run | null>(null);
  let running = $state(false);
  let paging = $state(false);
  let boxOpen = $state(true);
  let parametersOpen = $state(true);
  // Next to the result, the Parameters start folded to their line of chips, so the editor keeps the room (DEC-UX-147).
  $effect.pre(() => {
    parametersOpen = layout !== 'sideBySide';
  });
  let editor = $state<SqlEditor | undefined>();
  let tab = $state<'result' | 'history'>('result');
  let history = $state<Run[] | undefined>();
  let loadingHistory = $state(false);
  /** A run of its history, shown read only, with its result while BigQuery keeps it (OP-UX-27, DEC-UX-99). */
  let preview = $state<{ run: Run; page: Page | null; expired: boolean } | null>(null);
  let parameterWindow = $state<{ key: number; parameter: Parameter | null; defines: MissingParameter | null } | null>(null);
  /** What Info on a word of the SQL opened (DEC-UX-372): the Summary of a Resource, or the descriptions of a field. */
  let summaryWindow = $state<TableSuggestion | null>(null);
  /** A table outside Data Hub explained with Info in the SQL, by a power user (FR-SR-62). */
  let outsideWindow = $state<TableSuggestion | null>(null);
  let fieldExplained = $state<{ fields: Suggestion[]; at: At } | null>(null);
  /** The word under the cursor that Info explains: "Show info" in the quick window opens it (DEC-UX-238). */
  let atCursor = $state<AtCursor | null>(null);
  let windows = 0;
  let newSet = $state<{ mode: 'add' | 'remove' | 'same'; resource: string | null } | null>(null);
  let finding = $state(false);
  let requestOpen = $state(false);
  let requestText = $state('');
  let sending = $state(false);
  let requestFailed = $state(false);
  /** Its name and question while they are changed in place (DEC-UX-119). */
  let renaming = $state<{ name: string; question: string } | null>(null);
  let renameSaving = $state(false);
  let renameField = $state<HTMLInputElement | undefined>();
  let requestField = $state<HTMLTextAreaElement | undefined>();
  let renameFailed = $state(false);
  let updating = $state(false);
  /** The Lenses on its Resources, to reuse while writing (DEC-UX-73); not for a query used as a Lens (DEC-UX-77). */
  let lensesOn = $state<Found | undefined>();
  let lensesOpen = $state(false);
  let loadedId: string | undefined;

  /** The SQL of a query as it opens: in the house layout, as Format writes it (DEC-UX-233); SQL Format cannot read stays as it is. */
  function formatted(text: string): string {
    if (text.trim() === '') return text;
    try {
      return formatBigQuery(text);
    } catch {
      return text;
    }
  }

  $effect(() => {
    if (id === loadedId) return;
    loadedId = id;
    query = undefined;
    preflight = null;
    broken = null;
    page = null;
    run = null;
    expired = false;
    failure = null;
    history = undefined;
    preview = null;
    parameterWindow = null;
    summaryWindow = null;
    outsideWindow = null;
    fieldExplained = null;
    newSet = null;
    finding = false;
    requestOpen = false;
    requestText = '';
    renaming = null;
    updating = false;
    lensesOn = undefined;
    lensesOpen = false;
    tab = 'result';
    client.get(id).then(
      async (found) => {
        if (loadedId !== id) return;
        query = found;
        broken = found.broken ?? null;
        atOnce = true;
        // It opens formatted, as a click on Format writes it; their own query keeps it through its Pre-flight (DEC-UX-233).
        sql = formatted(found.sql);
        parameters = found.parameters;
        run = found.lastRun;
        failure = found.lastRun?.state === 'failed' ? found.lastRun.error : null;
        loadHistory();
        if ((found.editable ?? found.mine) && found.lastRun?.state === 'done') {
          const rows = await rowsOf(found.lastRun, 1);
          if (rows !== undefined && loadedId === id) [page, expired] = [rows, rows === null];
        }
      },
      (error: unknown) => {
        if (error instanceof Missing) query = null;
        else console.error(`The query ${id} could not be read`, error);
      },
    );
  });

  /** Reads it again after its Resources changed in it, keeping what is written (FR-SR-67). */
  async function reread(): Promise<void> {
    const found = await client.get(id);
    if (loadedId !== id || !query) return;
    query = { ...found, sql: query.sql };
    broken = found.broken ?? null;
  }
  /** Changes its Resources in it: "Just add" or "Just take it out" (DEC-UX-287, DEC-UX-289). */
  async function changeResources(resources: string[], next: string): Promise<boolean> {
    try {
      await client.changeResources(id, resources);
      if (next !== sql) {
        atOnce = true;
        sql = next;
      }
      await reread();
      newSet = null;
      onran();
      return true;
    } catch (error) {
      console.error('The Resources of the query could not be changed', error);
      return false;
    }
  }

  // Two in one query of a Project at once (OP-UX-99): who else is in it, every ten seconds while it is on screen; a
  // change of the SQL by another while the User types waits behind "Show it", never replacing what is typed.
  let others = $state<{ id: string; name: string }[]>([]);
  let theirChange = $state<{ at: string; by: string } | null>(null);
  let knownChange: string | null = null;
  let lastTyped = 0;
  const PRESENCE = 10_000;
  $effect(() => {
    const of = query?.id;
    if (!of || !shown || !projectShown) {
      others = [];
      return;
    }
    knownChange = untrack(() => query?.sqlChanged?.at ?? null);
    const beat = async () => {
      try {
        const now = await client.presence(of);
        if (query?.id !== of) return;
        others = now.others;
        const changed = now.sqlChanged;
        if (!changed || changed.at === knownChange) return;
        knownChange = changed.at;
        if (changed.by.id === me) return;
        if (Date.now() - lastTyped < PRESENCE || pending) theirChange = { at: changed.at, by: changed.by.name };
        else void takeTheirs();
      } catch (error) {
        console.error('Who else is in this query could not be read', error);
      }
    };
    void beat();
    const timer = setInterval(() => void beat(), PRESENCE);
    return () => clearInterval(timer);
  });
  /**
   * Where a query opened from the EDA came from, as plain text, without a link back (DEC-ED-44, DEC-ED-47): the
   * EDA-Probe, its field or all of them, a finding, and the day of the run whose SQL it took.
   */
  const fromEda = $derived(query?.fromEda ?? null);
  const fromEdaSaid = $derived.by(() => {
    if (!fromEda) return '';
    const what = `${t(PROBE_TEXTS[fromEda.probe])}${fromEda.field ? ` · ${fromEda.field}` : ''}${fromEda.finding ? `, ${fromEda.finding.label}` : ''}`;
    return t('query.fromEda', { what, date: day(fromEda.ranAt, currentLanguage()) });
  });
  /** When its EDA-Probe last ran, read from the EDA: a later run than the one it took says so, with Take its SQL again. */
  let edaRanAt = $state<string | null>(null);
  let takingAgain = $state(false);
  let againFailed = $state(false);
  const originKey = $derived(fromEda ? JSON.stringify(fromEda) : '');
  $effect(() => {
    const key = originKey;
    edaRanAt = null;
    againFailed = false;
    const origin = untrack(() => fromEda);
    if (!key || !origin || !eda) return;
    eda.ranAt(origin).then(
      (at) => {
        if (originKey === key) edaRanAt = at;
      },
      (error: unknown) => console.error('The EDA of the query could not be read', error),
    );
  });
  const ranAgain = $derived(fromEda && edaRanAt && Date.parse(edaRanAt) > Date.parse(fromEda.ranAt) ? edaRanAt : null);
  /** Takes the SQL of the EDA-Probe as it is now into the query; what the User wrote in it before goes (DEC-ED-44). */
  async function takeAgain(): Promise<void> {
    const origin = fromEda;
    if (!origin || !eda || takingAgain) return;
    takingAgain = true;
    againFailed = false;
    try {
      await eda.again(origin);
      const found = await client.get(id);
      if (loadedId !== id || !query) return;
      query = { ...query, sql: found.sql, parameters: found.parameters, sqlChanged: found.sqlChanged ?? null, fromEda: found.fromEda ?? null };
      atOnce = true;
      sql = formatted(found.sql);
      parameters = found.parameters;
    } catch (error) {
      console.error('The SQL of the EDA-Probe could not be taken again', error);
      againFailed = true;
    } finally {
      takingAgain = false;
    }
  }

  /** Takes the SQL as another in the query wrote it (OP-UX-99). */
  async function takeTheirs(): Promise<void> {
    theirChange = null;
    try {
      const found = await client.get(id);
      if (loadedId !== id || !query) return;
      query = { ...query, sql: found.sql, parameters: found.parameters, sqlChanged: found.sqlChanged ?? null };
      atOnce = true;
      sql = formatted(found.sql);
      parameters = found.parameters;
    } catch (error) {
      console.error('Their change of the SQL could not be read', error);
    }
  }

  // The Lenses on its Resources, by the words of its question, for "Lenses on these Resources" (FR-SR-47).
  const lensKey = $derived(query && query.kind === 'query' && !query.lens ? `${query.id}\u0000${visibleIds().join(',')}\u0000${query.question}` : null);
  function visibleIds(): string[] {
    return query?.resources.flatMap((resource) => (resource.visible ? [resource.id] : [])) ?? [];
  }
  $effect(() => {
    const key = lensKey;
    const on = visibleIds();
    if (key === null || on.length === 0 || !query) return;
    const words = query.question;
    client.suggestions(on, words).then(
      (found) => lensKey === key && (lensesOn = found),
      (error: unknown) => console.error('The Lenses on these Resources could not be read', error),
    );
  });

  // A run chosen in the panel opens in its history.
  $effect(() => {
    if (opened !== null) tab = 'history';
  });

  function loadHistory(before?: number): void {
    loadingHistory = true;
    const asked = id;
    client
      .runs(asked, { before, limit: 20 })
      .then(
        (found) => {
          if (loadedId === asked) history = before ? [...(history ?? []), ...found] : found;
        },
        (error: unknown) => console.error('The history could not be read', error),
      )
      .finally(() => (loadingHistory = false));
  }

  /** The SQL and Parameters as one, to tell whether the Pre-flight is of what is written now. */
  const keyOf = (text: string, values: readonly Parameter[]) => `${text}\u0000${JSON.stringify(values)}`;
  const key = $derived(keyOf(sql, parameters));

  // The Pre-flight follows the SQL and the Parameters, once typing pauses two seconds; anything else
  // is checked at once (DEC-UX-154). query keeps both.
  let sequence = 0;
  /** The SQL of the last Pre-flight asked: a different text was typed. */
  let askedText: string | null = null;
  /** The next change is no typing: a query opened, a filter added, a run taken over. */
  let atOnce = true;
  /** The Pre-flight waiting for typing to pause, to ask it at once instead. */
  let pending: { timer: ReturnType<typeof setTimeout>; ask: () => void } | null = null;
  $effect(() => {
    const text = sql;
    const values = JSON.parse(JSON.stringify(parameters)) as Parameter[];
    if (!editable) return;
    const typed = !atOnce && askedText !== null && text !== askedText;
    if (typed) lastTyped = Date.now();
    atOnce = false;
    askedText = text;
    const asked = ++sequence;
    checking = true;
    checkFailed = false;
    const ask = () => {
      pending = null;
      client.check(id, text, values).then(
        (result) => {
          if (asked !== sequence) return;
          preflight = result.preflight;
          checked = keyOf(text, values);
          checking = false;
          brokenNow(result.broken);
        },
        (error: unknown) => {
          if (asked === sequence) [checking, checkFailed] = [false, true];
          console.error('The Pre-flight could not be read', error);
        },
      );
    };
    const timer = setTimeout(ask, typed ? PAUSE : 0);
    pending = { timer, ask };
    return () => {
      clearTimeout(timer);
      if (pending?.timer === timer) pending = null;
    };
  });

  /** A page of a run; null once BigQuery no longer keeps it, undefined when it could not be read. */
  async function rowsOf(of: Run, number: number): Promise<Page | null | undefined> {
    paging = true;
    const found = await client.rows(of.ref, number).catch((error: unknown) => {
      console.error('The rows could not be read', error);
      return undefined;
    });
    paging = false;
    return found;
  }

  async function turn(number: number): Promise<void> {
    if (preview) {
      const shown = preview.run;
      const found = await rowsOf(shown, number);
      if (found !== undefined && preview?.run.ref === shown.ref) preview = { run: shown, page: found, expired: found === null };
    } else if (run) {
      const found = await rowsOf(run, number);
      if (found !== undefined) [page, expired] = [found, found === null];
    }
  }

  async function runWith(text: string, values: readonly Parameter[], approve: boolean): Promise<void> {
    running = true;
    tab = 'result';
    preview = null;
    stopped = null;
    // What there is to show a click away when this Run gives no result of its own.
    const before = run?.state === 'done' ? run : earlier;
    const outcome = await client.run(id, text, values, approve).catch((error: unknown) => {
      console.error('The query could not run', error);
      return null;
    });
    running = false;
    if (!outcome) {
      failure = t('query.runFailed');
      earlier = before;
      return;
    }
    if (outcome.kind === 'refused') {
      preflight = outcome.preflight;
      checked = keyOf(text, values);
      // It did not run: the result says why, not what the run before gave (DEC-UX-373).
      stopped = { preflight: outcome.preflight, sql: text };
      earlier = before;
      if (outcome.broken !== undefined) brokenNow(outcome.broken);
      return;
    }
    if (outcome.kind === 'ran') {
      [run, page, expired, failure, earlier] = [outcome.run, outcome.page, false, null, null];
      brokenNow(null);
    } else {
      [run, page, failure, earlier] = [outcome.run, null, outcome.message, before];
      if (outcome.broken !== undefined) brokenNow(outcome.broken);
    }
    if (outcome.run) {
      history = [outcome.run, ...(history ?? [])];
      if (query) query.runs += 1;
    }
    onran();
  }

  /** Whether it is Broken now, as query said: the panel shows its red dot, or no longer (FR-SR-53). */
  function brokenNow(now: Lost | null): void {
    const changed = (broken === null) !== (now === null);
    broken = now;
    if (query) query.broken = now;
    if (changed) onran();
  }

  /**
   * Run never waits for the Pre-flight (DEC-UX-280). With one of what is written now, it does what that says. Without,
   * the run goes to query at once, which checks it first, as before every run: what reads up to 100 MB runs and shows
   * its result; what needs an approval, goes to the Data Team or cannot run comes back as its Pre-flight, and the
   * button says what is next, with the focus for the second click that approves it.
   */
  /** The Pre-flight of what is written now, as read again after a run (TypeScript keeps no track of a run changing it). */
  const nowChecked = (): Preflight | null => current;

  /** The Pre-flight waiting for typing to pause is asked now: query keeps what is written with it. */
  function keepNow(): void {
    if (!pending) return;
    clearTimeout(pending.timer);
    pending.ask();
  }

  async function start(): Promise<void> {
    if (current) return runWith(sql, parameters, current.range !== 'free');
    // The Pre-flight waiting for typing to pause is asked now, to fill the bar; the run does not wait for it.
    keepNow();
    await runWith(sql, parameters, false);
    // The run refused for an approval: its Pre-flight is shown now, with Approve and run.
    const after = nowChecked();
    if (after && after.runnable && after.range !== 'free') {
      await tick();
      runBar?.querySelector<HTMLButtonElement>('button.run')?.focus();
    }
  }

  // What its tab tells while the User is in another query: a run going, its last run failed, Broken (DEC-UX-236).
  $effect(() => {
    const now = { running, failed: failure !== null, broken: broken !== null };
    // What the page that listens reads is its own: this effect follows only the query.
    untrack(() => onstatus?.(id, now));
  });

  /** Its name and question opened in place, the name ready to type (DEC-UX-119), as a click on them does. */
  async function startRename(): Promise<void> {
    if (!query) return;
    renaming = { name: query.name, question: query.question };
    renameFailed = false;
    await tick();
    renameField?.focus();
  }

  /** The Request to the Data Team opened on its button, ready for a word (DEC-UX-116). */
  async function openRequest(): Promise<void> {
    requestOpen = true;
    await tick();
    requestField?.focus();
  }

  /** The Query ID of the result shown, on the clipboard, as its copy button does (DEC-UX-72). */
  async function copyRef(ref: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(ref);
    } catch (error) {
      // A browser that refuses the clipboard leaves the Query ID to be selected under the result.
      console.error('The Query ID could not be copied', error);
    }
  }

  /** What the last copy of the result held, for its toast (DEC-UX-292). */
  let copied = $state<{ key: number; format: CopyFormat; count: number; total: number; failed: boolean }>({ key: 0, format: 'json', count: 0, total: 0, failed: false });

  /** The result shown, of the last run or of a run previewed from the history, with its page. */
  const shownPage = $derived(preview ? preview.page : expired ? null : page);

  /**
   * Copy as JSON or as CSV: the first 100 rows of the result shown, whichever page shows, with the names of its fields
   * (DEC-UX-292, FR-SR-70); its first page is read again from the same run when another page shows.
   */
  async function copyResult(format: CopyFormat): Promise<void> {
    const of = shownRun;
    const shown = shownPage;
    if (!of || !shown) return;
    const fail = (): void => {
      copied = { ...copied, key: copied.key + 1, format, failed: true };
    };
    const first = shown.number === 1 ? shown : await client.rows(of.ref, 1).catch(() => null);
    if (!first) {
      fail();
      return;
    }
    try {
      await navigator.clipboard.writeText(format === 'json' ? asJson(first.columns, first.rows) : asCsv(first.columns, first.rows));
      copied = { key: copied.key + 1, format, count: Math.min(first.rows.length, ROWS_COPIED), total: first.totalRows, failed: false };
    } catch (error) {
      console.error('The result could not be copied', error);
      fail();
    }
  }

  /** What the menu of the copy says it copies: the first 100 of all, or all of them when they are fewer (DEC-UX-294). */
  const copyCaption = $derived(
    !shownPage ? '' : shownPage.totalRows > ROWS_COPIED ? t('query.copy.captionFirst', { count: ROWS_COPIED, total: shownPage.totalRows }) : t('query.copy.captionAll', { count: shownPage.totalRows }),
  );

  /**
   * What can be done to it now, for the quick window (DEC-UX-237, DEC-UX-239): a command for every button of the page
   * that does something to it, of each pair only the one that applies, under one key, so that Recently used keeps it
   * (DEC-UX-242), and what may not be done now greyed, with why
   * (DEC-UX-207). Writing and running it is for who made it, as on the page.
   */
  $effect(() => {
    if (!oncommands) return;
    const found = query;
    const tell = oncommands;
    if (!found) {
      untrack(() => tell(id, []));
      return;
    }
    const own = (found.editable ?? found.mine) && found.kind === 'query' && !preview;
    /** Its maker, on the query itself rather than on a past run: they write and run it. */
    const writes = (found.editable ?? found.mine) && !preview;
    const command = (key: string, icon: IconName, title: string, run: () => void, more: Partial<QuickRow> = {}): QuickRow => ({
      key: `query:${key}`,
      group: 'screen',
      icon,
      title,
      kind: t('quick.kind.command'),
      does: 'do',
      run,
      ...more,
    });
    const rows: QuickRow[] = [];
    // What the cursor is on comes first: a field, a Parameter or a Resource, explained as its Info does (DEC-UX-238).
    if (atCursor && !preview) {
      const word = atCursor;
      const about = { parameter: 'quick.query.info.parameter', table: 'quick.query.info.table', field: 'quick.query.info.field' } as const;
      const meta = t(word.kind === 'table' && word.outside ? 'quick.query.info.outside' : about[word.kind], { name: word.name });
      rows.push(command('info', 'info', t('quick.query.info'), () => editor?.explainAtCursor(), { meta, words: t('quick.query.info.words') }));
    }
    if (writes) {
      rows.push(runCommand(found, command));
      // The filter the Pre-flight asks for, as "Add the filter" next to it adds it.
      const note = [...(current?.problems ?? []), ...(current?.warnings ?? [])].find((one) => (one.kind === 'filterRequired' || one.kind === 'noPartitionFilter') && one.fix);
      if (note && (note.kind === 'filterRequired' || note.kind === 'noPartitionFilter') && note.fix) {
        const fix = note.fix;
        const less = note.kind === 'noPartitionFilter' && note.bytesWithFilter !== null ? bytes(note.bytesWithFilter) : null;
        rows.push(
          command('filter', 'funnel', t('quick.query.filter'), () => ((atOnce = true), (sql = fix)), {
            meta: t(less ? 'quick.query.filter.less' : 'quick.query.filter.meta', { column: note.column, name: note.resource.displayName, bytes: less ?? '' }),
            words: t('quick.query.filter.words'),
          }),
        );
      }
    }
    if (found.mine && found.kind === 'query') {
      const lens = found.lens;
      if (lens) {
        // Its Lens, overwritten after a size check, greyed as its button is (DEC-UX-77, DEC-UX-232).
        const why = noLens && lens.state !== 'waiting' ? t(noLens) : lens.state === 'waiting' ? t('lens.update.waiting') : undefined;
        rows.push(command('lens', 'arrows-clockwise', t('lens.update.button'), () => (updating = true), { meta: t('quick.query.update.meta', { name: lens.name }), words: t('quick.query.update.words'), ...(why ? { why } : {}) }));
      } else if (go) {
        const open = go;
        const why = noLens ? t(noLens) : unpublished.length > 0 ? t('quick.query.lens.unpublished', { names: unpublished.map((resource) => resource.displayName).join(', ') }) : undefined;
        rows.push(command('lens', 'aperture', t('quick.query.lens'), () => open(newLensPath(found.id)), { meta: t('quick.query.lens.meta'), words: t('quick.query.lens.words'), ...(why ? { why } : {}) }));
      }
    }
    // Its Project button, as on the page (DEC-UX-318): Add to project in none, or Change project and Remove from project;
    // adding and taking out are a pair, under one key.
    for (const choice of projectChoices) {
      rows.push(command(choice.key === 'move' ? 'project-move' : 'project', choice.icon, choice.label, choice.run, { meta: choice.hint, words: t('quick.project.words') }));
    }
    if ((found.editable ?? found.mine)) rows.push(command('rename', 'pencil-simple', t('quick.query.rename'), () => void startRename(), { meta: t('quick.query.rename.meta'), words: t('quick.query.rename.words') }));
    rows.push(command('fold', 'arrows-in-line-vertical', t('quick.query.fold'), () => editor?.foldAll(), { meta: t('quick.query.fold.meta'), words: t('quick.query.fold.words') }));
    if (own) rows.push(command('format', 'text-align-left', t('quick.query.format'), () => editor?.formatSql(), { meta: t('quick.query.format.meta'), keys: mac ? '⇧⌥F' : 'Shift+Alt+F', words: t('quick.query.format.words') }));
    if (writes) rows.push(command('parameter', 'function', t('quick.query.parameter'), () => openParameter(null), { meta: t('quick.query.parameter.meta'), words: t('quick.query.parameter.words') }));
    if (own && found.resources.length < 10) rows.push(command('resource', 'plus', t('quick.query.resource'), () => (newSet = { mode: 'add', resource: null }), { meta: t('quick.query.resource.meta'), words: t('quick.query.resource.words') }));
    // One for each of its Resources, as the × on its chip: it starts a new query without it (DEC-UX-73).
    if (writes && found.resources.length > 1) {
      for (const resource of found.resources) {
        rows.push(command(`remove:${resource.id}`, 'minus-circle', t('quick.query.remove', { name: resource.displayName }), () => (newSet = { mode: 'remove', resource: resource.id }), { meta: t('quick.query.remove.meta'), words: t('quick.query.remove.words') }));
      }
    }
    if (own && findTables) rows.push(command('table', 'magnifying-glass', t('quick.query.table'), () => (finding = true), { meta: t('quick.query.table.meta'), words: t('quick.query.table.words') }));
    if (own && found.resources.length > 0) rows.push(command('copy', 'git-branch', t('quick.query.copy'), () => (newSet = { mode: 'same', resource: null }), { meta: t('quick.query.copy.meta'), words: t('quick.query.copy.words') }));
    // The Lenses on its Resources, to reuse one (DEC-UX-73); not on a query used as a Lens (DEC-UX-77).
    if (!found.lens && found.kind === 'query' && visible.length > 0) {
      const lenses = lensesOn;
      rows.push(
        command('lenses', 'aperture', t('quick.query.lenses'), () => (lensesOpen = true), {
          words: t('quick.query.lenses.words'),
          ...(lenses ? { meta: t('quick.query.lenses.meta', { count: lenses.exact.length + lenses.more.length }) } : { why: t('quick.query.lenses.looking') }),
        }),
      );
    }
    rows.push(
      tab === 'history'
        ? command('tab', 'table', t('quick.query.result'), () => (tab = 'result'), { ...(shownRun ? { meta: t('quick.query.result.meta', { number: shownRun.number }) } : {}), words: t('quick.query.result.words') })
        : command('tab', 'clock-counter-clockwise', t('quick.query.history'), () => (tab = 'history'), { meta: t('quick.query.history.meta', { count: found.runs }), words: t('quick.query.history.words') }),
    );
    if (shownRun) {
      const ref = shownRun.ref;
      rows.push(command('ref', 'copy', t('query.copyRef'), () => void copyRef(ref), { meta: t('quick.query.ref.meta', { ref, number: shownRun.number }), words: t('quick.query.ref.words') }));
    }
    // Its two copy buttons, while a result shows (DEC-UX-292).
    if (shownRun && shownPage && tab === 'result') {
      const total = shownPage.totalRows;
      const meta =
        total > ROWS_COPIED
          ? t('quick.query.copyResult.metaFirst', { count: ROWS_COPIED, total, number: shownRun.number })
          : t('quick.query.copyResult.metaAll', { count: total, number: shownRun.number });
      rows.push(command('copy-json', 'brackets-curly', t('quick.query.copyJson'), () => void copyResult('json'), { meta, words: t('quick.query.copyResult.words') }));
      rows.push(command('copy-csv', 'file-csv', t('quick.query.copyCsv'), () => void copyResult('csv'), { meta, words: t('quick.query.copyResult.words') }));
    }
    rows.push(
      hidden
        ? command('hidden', 'eye', t('quick.query.show'), () => void toggleHidden(), { meta: t('quick.query.show.meta'), words: t('quick.query.show.words') })
        : command('hidden', 'eye-slash-fill', t('quick.query.hide'), () => void toggleHidden(), { meta: t('quick.query.hide.meta'), words: t('quick.query.hide.words') }),
    );
    if (onlayout) {
      const choose = onlayout;
      rows.push(
        layout === 'horizontal'
          ? command('view', 'columns', t('quick.query.side'), () => choose('sideBySide'), { meta: t('quick.query.view.meta'), words: t('quick.query.view.words') })
          : command('view', 'rows', t('quick.query.above'), () => choose('horizontal'), { meta: t('quick.query.view.meta'), words: t('quick.query.view.words') }),
      );
    }
    untrack(() => tell(id, rows));
  });

  /**
   * Run in the quick window does what Cmd+Enter does (DEC-UX-142, DEC-UX-239): up to 100 MB it runs; above, as Approve
   * and run, it puts the focus on the red button, where Enter approves it; above 1 GB, as Send to the Data Team, it
   * opens the Request on its button. Greyed, with why, while it runs, when the Pre-flight stops it, when it is Broken or
   * when its Request waits.
   */
  function runCommand(found: Query, command: (key: string, icon: IconName, title: string, run: () => void, more?: Partial<QuickRow>) => QuickRow): QuickRow {
    const reads = current?.bytes !== null && current?.bytes !== undefined ? bytes(current.bytes) : null;
    const words = t('quick.query.run.words');
    const request = found.request;
    if (current?.range === 'request' && request?.state === 'waiting') {
      return command('run', 'paper-plane-tilt', t('query.request.send'), () => undefined, { words, why: t('query.request.waiting', { time: since(request.sentAt) }) });
    }
    if (current?.range === 'request' && !current.problems.some((problem) => problem.kind === 'tooLarge') && request?.state !== 'accepted') {
      return command('run', 'paper-plane-tilt', t('query.request.send'), () => void openRequest(), {
        words,
        ...(reads ? { meta: t('quick.query.run.request.meta', { bytes: reads }) } : {}),
        ...(current.runnable && !checking ? {} : { why: t('query.cannotRun') }),
      });
    }
    const approve = current?.range === 'approve' || current?.range === 'request';
    // Without a Pre-flight of what is written now, Run checks it first and then does what it says (DEC-UX-280).
    const why = broken !== null ? t('query.broken.run') : running ? t('quick.query.run.running') : current && !current.runnable ? t('query.cannotRun') : null;
    const meta = !current ? t('quick.query.run.checking') : reads ? t(approve ? 'quick.query.run.approve.meta' : 'quick.query.run.meta', { bytes: reads }) : null;
    return command('run', 'play-fill', t(approve ? 'run.approve' : 'run.run'), runFromKeys, { keys: mac ? '⌘↵' : 'Ctrl+Enter', words, ...(meta ? { meta } : {}), ...(why ? { why } : {}) });
  }
  let runBar = $state<HTMLElement | undefined>();

  /**
   * Cmd+Enter, or Ctrl+Enter, in the editor does what the button that runs it does (DEC-UX-142): it runs
   * what reads up to 100 MB; for more, it puts the focus on the button, which asks for the approval.
   * What the Pre-flight blocks, or what goes to the Data Team, does not run. Neither waits for the
   * Pre-flight of what was typed: the run checks it first (DEC-UX-280).
   */
  function runFromKeys(): void {
    if (!query || !editable || running || broken !== null || empty) return;
    if (!current || current.range === 'free') {
      if (!current || current.runnable) void start();
      return;
    }
    if (!current.runnable) return;
    if (current.range === 'approve' || query.request?.state === 'accepted') runBar?.querySelector<HTMLButtonElement>('button.run')?.focus();
  }

  /** Shows a run of its history read only: its SQL and values, and its result while it is kept. */
  async function openPreview(of: Run): Promise<void> {
    tab = 'result';
    preview = { run: of, page: null, expired: false };
    if (of.state !== 'done' || !editable) return;
    const found = await rowsOf(of, 1);
    // Unless another run is previewed by now.
    if (found !== undefined && preview?.run.ref === of.ref) preview = { run: of, page: found, expired: found === null };
  }

  /** Takes the SQL and values of a run into the query: its next run is a new variation (DEC-UX-74). */
  function apply(of: Run): void {
    atOnce = true;
    sql = of.sql;
    parameters = JSON.parse(JSON.stringify(of.parameters)) as Parameter[];
    preview = null;
    tab = 'result';
  }

  /** Runs a run of the history again, whose result is no longer kept: a new run of the query. */
  function runAgain(of: Run): void {
    apply(of);
    void runWith(of.sql, of.parameters, false);
  }

  async function send(): Promise<void> {
    sending = true;
    requestFailed = false;
    const outcome = await client.request(id, sql, parameters, requestText).catch((error: unknown) => {
      console.error('The Request could not be sent', error);
      return null;
    });
    sending = false;
    if (!outcome) {
      requestFailed = true;
      return;
    }
    if (outcome.kind === 'refused') {
      preflight = outcome.preflight;
      checked = key;
      return;
    }
    if (query) query.request = outcome.request;
    requestOpen = false;
    onran();
  }

  async function startNew(fields: NewQuery): Promise<boolean> {
    try {
      const made = await client.create(fields);
      newSet = null;
      onmade(made);
      return true;
    } catch (error) {
      console.error('The new query could not be made', error);
      return false;
    }
  }

  /** Keeps a Parameter, and closes its window: the work in it is done (DEC-UX-219). */
  function saveParameter(next: Parameter, before: string | null): void {
    parameters = before === null ? [...parameters, next] : parameters.map((parameter) => (parameter.name === before ? next : parameter));
    parameterWindow = null;
  }

  /** Saves its name and question, changed in place; a name stays required (DEC-UX-119, FR-SR-45). */
  async function rename(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    if (!query || !renaming || renaming.name.trim() === '') return;
    const fields = { name: renaming.name.trim(), question: renaming.question.trim() };
    const of = query.id;
    renameSaving = true;
    renameFailed = false;
    try {
      await client.rename(of, fields);
      if (query?.id === of) query = { ...query, ...fields };
      renaming = null;
      onran();
    } catch (error) {
      console.error('The name of the query could not be saved', error);
      renameFailed = true;
    } finally {
      renameSaving = false;
    }
  }

  function removeParameter(name: string): void {
    parameters = parameters.filter((parameter) => parameter.name !== name);
    parameterWindow = null;
  }

  const openParameter = (parameter: Parameter | null, defines: MissingParameter | null = null) => (parameterWindow = { key: ++windows, parameter, defines });

  /** A click on a Resource or a table outside Data Hub on top of the frame: what Info on its name opens (DEC-UX-259). */
  function openTable(table: TableSuggestion): void {
    fieldExplained = null;
    summaryWindow = table.outside ? null : table;
    outsideWindow = table.outside ? table : null;
  }

  function explain(what: Explained): void {
    fieldExplained = null;
    if (what.kind === 'parameter') {
      const parameter = parameters.find((candidate) => namesOf(candidate).includes(what.name));
      if (parameter) openParameter(parameter);
    } else if (what.kind === 'table') {
      // A table outside Data Hub has no Summary: what dbt and BigQuery know of it (FR-SR-62).
      if (what.table.outside) {
        summaryWindow = null;
        outsideWindow = what.table;
      } else if (summaryOf) {
        outsideWindow = null;
        summaryWindow = what.table;
      }
    } else {
      const fields = [...suggestions, ...outsideFields].filter((field) => field.name.toLowerCase() === what.name.toLowerCase());
      if (fields.length > 0) fieldExplained = { fields, at: what.at };
    }
  }

  const language = $derived(currentLanguage());
  const bytes = (value: number) => formatBytes(value, language);
  const visible = $derived(query?.resources.flatMap((resource) => (resource.visible ? [resource] : [])) ?? []);
  const collectionName = (collectionId: string | null) => collections?.find((collection) => collection.id === collectionId)?.name ?? '';
  /** The SQL and Parameters shown: of the query, or of the run being previewed. */
  const shownSql = $derived(preview ? preview.run.sql : sql);
  const shownParameters = $derived(preview ? preview.run.parameters : parameters);

  /** The columns of its Resources, partition and cluster columns first and marked (FR-SR-42, DEC-UX-115). */
  const suggestions: Suggestion[] = $derived(
    visible.flatMap((resource) =>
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
  const parameterSuggestions: ParameterSuggestion[] = $derived(
    parameters.flatMap((parameter) =>
      namesOf(parameter).map((name) => ({ name, type: parameter.kind === 'period' ? 'DATE' : kindOf(parameter.kind).type, value: describe(parameter, language).value })),
    ),
  );

  /** The problems and warnings of the Pre-flight of the SQL and Parameters as they are now. */
  const current = $derived(preflight && checked === key ? preflight : null);
  const problems = $derived(current?.problems ?? []);
  /**
   * The tables outside Data Hub a power user's query reads, from the last Pre-flight, so that they stay while the
   * SQL changes (FR-SR-56, DEC-UX-220). A query that reads one, or no Resource at all, cannot become a Lens.
   */
  const known = $derived(preflight?.tables ?? []);
  const noLens = $derived(known.length > 0 ? 'query.known.hint' : query && query.resources.length === 0 ? 'query.noResources.hint' : null);
  const marks: ErrorMark[] = $derived(
    problems.flatMap((problem): ErrorMark[] => {
      if ((problem.kind === 'outside' || problem.kind === 'unknown') && problem.start !== null && problem.end !== null) {
        return [{ from: problem.start, to: problem.end, message: said(problem), kind: 'outside' }];
      }
      if (problem.kind === 'undefinedParameter') return [{ from: problem.start, to: problem.end, message: t('query.problem.undefinedParameter', { name: problem.name }), kind: 'undefined' }];
      return [];
    }),
  );
  /** The @names of the SQL that are not a Parameter, each once, where it first is. */
  const missing: MissingParameter[] = $derived(
    problems.flatMap((problem) => (problem.kind === 'undefinedParameter' ? [{ name: problem.name, line: sql.slice(0, problem.start).split('\n').length, suggestedKind: problem.suggestedKind }] : [])).filter((entry, index, all) => all.findIndex((other) => other.name === entry.name) === index),
  );
  /** The tables outside its Resources, each once, with the Resource the User may see by that name, to start a new query with. */
  const outside = $derived(
    problems
      .flatMap((problem) => (problem.kind === 'outside' ? [problem.name] : []))
      .filter((name, index, all) => all.indexOf(name) === index)
      .map((name) => {
        // The Key is in lower case; the SQL names the table in its own case.
        const written = name.toLowerCase();
        const item = (collections ?? []).flatMap((collection) => collection.resources).find((candidate) => candidate.key === written || (written.split('.').length === 2 && candidate.key.endsWith(`.${written}`)));
        return { name, resource: item && !query?.resources.some((resource) => resource.id === item.id) ? item.id : null };
      }),
  );

  /** The line and column of a problem, in the SQL that was run: BigQuery's "at [9:9]", or where Data Hub found it. */
  function placeOf(problem: Problem, text: string): { line: number; column: number } | null {
    if (problem.kind === 'invalid') {
      const at = /\[(\d+):(\d+)\]\s*$/.exec(problem.message);
      return at ? { line: Number(at[1]), column: Number(at[2]) } : null;
    }
    if ((problem.kind === 'outside' || problem.kind === 'unknown' || problem.kind === 'undefinedParameter') && problem.start !== null) {
      const before = text.slice(0, problem.start);
      return { line: before.split('\n').length, column: problem.start - before.lastIndexOf('\n') };
    }
    return null;
  }

  /** Why a Run did not run, as its result says it (DEC-UX-373): an error, or waiting for an approval or for the Data Team. */
  function whyStopped(of: { preflight: Preflight; sql: string }): { urgent: boolean; icon: IconName; title: string; text: string; error: string | null; notes: string[]; at: { line: number; column: number } | null } {
    const { preflight: checked, sql: text } = of;
    if (!checked.runnable) {
      const invalid = checked.problems.find((problem) => problem.kind === 'invalid');
      const at = checked.problems.map((problem) => placeOf(problem, text)).find((place) => place !== null) ?? null;
      return {
        urgent: true,
        icon: 'warning-fill',
        title: at ? t('query.stopped.errorOn', { line: at.line }) : t('query.stopped.error'),
        text: invalid ? t('query.stopped.bigquery') : '',
        error: invalid?.message ?? null,
        notes: checked.problems.filter((problem) => problem.kind !== 'invalid').map(said),
        at,
      };
    }
    const read = bytes(checked.bytes ?? 0);
    if (checked.range === 'request') {
      return { urgent: false, icon: 'hourglass-medium-fill', title: t('query.stopped.request', { bytes: read, limit: bytes(checked.thresholds.request) }), text: t('query.stopped.request.text'), error: null, notes: checked.warnings.map(said), at: null };
    }
    return { urgent: false, icon: 'play-fill', title: t('query.stopped.approve', { bytes: read, limit: bytes(checked.thresholds.approve) }), text: t('query.stopped.approve.text'), error: null, notes: checked.warnings.map(said), at: null };
  }

  function said(problem: Problem | Warning): string {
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
        return t('query.problem.tooLarge', { bytes: bytes(problem.bytes), limit: bytes(problem.limit) });
      case 'noPartitionFilter':
        return problem.bytesWithFilter === null
          ? t('query.warning.noFilter', { name: problem.resource.displayName, column: problem.column })
          : t('query.warning.noFilter.with', { name: problem.resource.displayName, column: problem.column, bytes: bytes(problem.bytesWithFilter) });
    }
  }
  /**
   * What the editor suggests after `from` and `join`: the Resources of the query, then every other one
   * the User may use, while the query may take one more, each once (DEC-UX-148, DEC-UX-155).
   */
  const tables: TableSuggestion[] = $derived.by(() => {
    if (!query) return [];
    const own = query.resources.flatMap((resource) => (resource.visible ? [{ id: resource.id, name: resource.displayName, fullName: resource.fullName ?? resource.key }] : []));
    if (!editable || query.resources.length >= 10) return [...own, ...outsideTables];
    const taken = new Set(query.resources.map((resource) => resource.id));
    const others = (collections ?? [])
      .flatMap((collection) => collection.resources)
      .filter((item) => {
        // A Resource in two Collections is suggested once.
        if (item.withdrawn || taken.has(item.id)) return false;
        taken.add(item.id);
        return true;
      })
      .map((item) => ({ id: item.id, name: item.displayName, fullName: item.key, other: true }));
    return [...own, ...others, ...outsideTables];
  });
  /** The tables outside Data Hub the query reads: Info explains them, the editor never suggests them (FR-SR-62). */
  const outsideTables: TableSuggestion[] = $derived(known.map((table) => ({ id: table.key, name: table.name, fullName: table.fullName, outside: true })));
  /** Their columns from dbt, or from BigQuery for a table only it knows (DEC-UX-368), which Info explains as it does a field of a Resource, without a Business Description. */
  const outsideFields: Suggestion[] = $derived(
    known.flatMap((table) =>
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

  /** Each problem once: an @name is named once, however often it is in the SQL. */
  const once = <T extends Problem | Warning>(notes: readonly T[]): T[] =>
    notes.filter((note, index, all) => note.kind !== 'undefinedParameter' || all.findIndex((other) => other.kind === 'undefinedParameter' && other.name === note.name) === index);
  /**
   * The line at the foot of the query (DEC-UX-154): the last Pre-flight, kept, softer, while what is
   * written is checked again; what stops the query when it cannot run. Each keeps what it said while
   * it fades out.
   */
  const failing = $derived((preflight?.problems.length ?? 0) > 0);
  let flight = $state<Preflight | null>(null);
  let fault = $state<Problem[]>([]);
  $effect.pre(() => {
    if (!preflight) {
      flight = null;
      fault = [];
    } else if (preflight.problems.length > 0) {
      fault = once(preflight.problems);
    } else {
      flight = preflight;
    }
  });

  /** The box of the SQL folded: how many lines and CTEs (DEC-UX-76). */
  const summary = $derived(t('query.sqlSummary', { lines: shownSql.split('\n').length, ctes: shownSql.split('\n').filter((line) => CTE_LINE.test(line)).length }));
  /** Partitioned Resources it reads: they read less with a filter on their partition column. */
  const partitioned = $derived(visible.filter((resource) => resource.partition));

  /** When something happened, as the history says it: "today, 08:12", "23 Oct, 10:02". */
  const when = (at: string) => whenIn(at, language);
  /** The time of today, or the day and time before. */
  const since = (at: string) => (new Date(at).toDateString() === new Date().toDateString() ? clock(at, language) : when(at));

  /** A value as a run used it: a function as the day it gave that day, where Data Hub can tell. */
  function valueAt(parameter: Parameter, at: Date): string {
    const dated = (value: string) => {
      const found = isFunction('date', value) ? dayOf(value, at) : value;
      return found ? formatDay(found, language) : value;
    };
    if (parameter.kind === 'date') return dated(parameter.value);
    if (parameter.kind === 'period') return t('param.period', { from: dated(parameter.value), to: dated(parameter.to) });
    return describe(parameter, language).value;
  }
  /** "with @dateFrom 1 Jan 2026, …": the values of a run, of the Parameters in its SQL. */
  function valuesOf(of: Run): string {
    const used = of.parameters.filter((parameter) => namesOf(parameter).some((name) => lineOf(of.sql, name) !== null));
    return used.length ? `, ${t('query.with', { values: used.map((parameter) => `@${parameter.name} ${valueAt(parameter, new Date(of.startedAt))}`).join(', ') })}` : '';
  }

  const shownRun = $derived(preview ? preview.run : run);
  const startLine = $derived.by(() => {
    if (!query) return '';
    const date = when(query.createdAt);
    const from = query.startedFrom;
    if (!from) return t('history.start', { date, resources: query.resources.map((resource) => resource.displayName).join(', ') });
    return from.afterRun === null ? t('history.startFrom', { date, name: from.name }) : t('history.startFrom.after', { date, name: from.name, run: from.afterRun });
  });
</script>

{#if query === null}
  <NotFound />
{:else if query}
  <!-- The page fills the height of the screen; the query and the result each scroll on their own (DEC-UX-144). -->
  <div class="page">
  <header class="head">
    <div class="titles">
      <!-- No breadcrumb: the row on top names its Project (DEC-UX-374). -->
      {#if renaming}
        <form class="rename" onsubmit={rename}>
          <Field label={t('query.name')}><input {...NO_PASSWORD_MANAGER} bind:this={renameField} type="text" bind:value={renaming.name} maxlength="120" required /></Field>
          <Field label={t('query.question')}><textarea {...NO_PASSWORD_MANAGER} bind:value={renaming.question} rows="2" maxlength="500"></textarea></Field>
          <span class="rename-actions">
            <Button type="submit" disabled={renameSaving || renaming.name.trim() === ''}>{t('query.save')}</Button>
            <Button variant="quiet" onclick={() => (renaming = null)}>{t('query.cancel')}</Button>
            {#if renameFailed}<span class="rename-failed" role="alert">{t('query.renameFailed')}</span>{/if}
          </span>
        </form>
      {:else if editable}
        {@const start = () => query && ((renaming = { name: query.name, question: query.question }), (renameFailed = false))}
        <!-- On one line, ending in … when longer; the whole name on a hover (DEC-UX-251). -->
        <h1 class="page-title one-line"><button type="button" class="in-place" title={`${query.name}\n${t('query.rename')}`} onclick={start}>{query.name}</button></h1>
        {#if query.question}<p class="question"><button type="button" class="in-place" title={t('query.rename')} onclick={start}>{query.question}</button></p>{/if}
      {:else}
        <h1 class="page-title one-line" title={query.name}>{query.name}</h1>
        {#if query.question}<p class="question">{query.question}</p>{/if}
      {/if}
      {#if fromEda}
        <!-- Opened from the EDA: where it came from, as plain text; the way back is the guide of the EDA (DEC-ED-47). -->
        <p class="meta origin from-eda"><Icon name="binoculars-fill" /><span>{fromEdaSaid}</span></p>
        {#if ranAgain}
          <div class="meta origin eda-again" role="status">
            <Icon name="arrows-clockwise" />
            <span>{t('query.fromEda.again', { probe: t(PROBE_TEXTS[fromEda.probe]), date: day(ranAgain, currentLanguage()) })}</span>
            {#if editable}<Button variant="outline" disabled={takingAgain} onclick={takeAgain}>{t('query.fromEda.take')}</Button>{/if}
          </div>
          {#if againFailed}<p class="meta failed" role="alert">{t('query.fromEda.failed')}</p>{/if}
        {/if}
      {/if}
      <!-- Where it started from is in its History, not here (DEC-UX-250). -->
      <!-- A query used as a Lens says so on the hover of "Update the Lens", not under its question (DEC-UX-374). -->
      {#if query.mine && query.kind === 'query' && !query.lens && unpublished.length > 0}
        <!-- A Lens is made only on published Resources: which ones are not yet, with a link to each (DEC-UX-218). -->
        <p class="meta origin unpublished">
          <Icon name="globe-simple" /><span
            >{#each tParts('query.unpublished', {}, { names: '' }) as part, index (index)}{#if 'name' in part}{#each unpublished as resource, at (resource.id)}{#if at > 0}, {/if}<a
                    href={resourcePath(resource.id)}>{resource.displayName}</a
                  >{/each}{:else}{part.text}{/if}{/each}</span
          >
        </p>
      {/if}
      {#if !editable}<p class="meta">{t('query.of', { name: query.ownerName })}</p>{:else if !query.mine}<p class="meta">{t('query.madeBy', { name: query.ownerName })}</p>{/if}
      {#if others.length > 0}
        <!-- Two in one query at once see each other (OP-UX-99). -->
        <p class="meta presence"><Icon name="users" />{t('query.presence', { names: others.map((one) => one.name).join(', '), count: others.length })}</p>
      {/if}
      {#if theirChange}
        {@const change = theirChange}
        <p class="meta presence changed" role="status">
          <Icon name="pencil-simple" />{t('query.presence.changed', { name: change.by })}
          <button type="button" class="text-link" onclick={() => void takeTheirs()}>{t('query.presence.show')}</button>
        </p>
      {/if}
    </div>
    <div class="actions">
      <span class="layouts" role="group" aria-label={t('query.layout')}>
        {#each [['horizontal', 'rows', t('query.layout.horizontal')], ['sideBySide', 'columns', t('query.layout.sideBySide')]] as const as [option, icon, name] (option)}
          <button type="button" aria-pressed={layout === option} aria-label={name} title={name} onclick={() => onlayout?.(option)}><Icon name={icon} /></button>
        {/each}
      </span>
      <!-- No New query here: the panel has it, and the quick window (DEC-UX-252). -->
      <!-- The Project button (DEC-UX-318): Add to project in none; Change project and Remove from project in one. -->
      {#if projectChoices.length > 0}<MenuButton icon="folders-fill" text="Project" variant="outline" label="Project" choices={projectChoices} />{/if}
      <!-- No Hide here: the eye in the panel and the quick window hide a query (DEC-UX-246). -->
      {#if query.mine && query.kind === 'query' && query.lens}
        <!-- A query used as a Lens overwrites it, after its size check (DEC-UX-77); greyed, it says why (DEC-UX-232). -->
        {#if noLens && query.lens.state !== 'waiting'}
          {@render whyNot(t('lens.update.button'), 'arrows-clockwise')}
        {:else}
          {@const lens = query.lens}
          {@const waiting = lens.state === 'waiting'}
          <!-- Its hover says which Lens it is used as, since when, and what the button does (DEC-UX-374). -->
          <Button
            disabled={waiting}
            title={`${t(waiting ? 'query.usedAs.waiting' : 'query.usedAs', { name: lens.name, date: formatDay(lens.createdAt.slice(0, 10), currentLanguage()) })} ${t(waiting ? 'lens.update.waiting' : 'query.usedAs.update')}`}
            onclick={() => (updating = true)}
            ><Icon name="arrows-clockwise" />{t('lens.update.button')}</Button
          >
        {/if}
      {:else if query.mine && query.kind === 'query'}
        <!-- The logical next step once a query answers a question that comes back (DEC-UX-25); greyed on a Resource not published, it says why (DEC-UX-218, DEC-UX-232). -->
        {#if noLens || unpublished.length > 0}
          {@render whyNot(t('query.makeLens'), null)}
        {:else}
          <Button href={newLensPath(query.id)}>{t('query.makeLens')}</Button>
        {/if}
      {/if}
    </div>
  </header>

  <!--
    A greyed "Make it a lens" or "Update the lens" says why on a hover or on keyboard focus (DEC-UX-232): each Resource
    not published yet with its Level, or each table outside Data Hub it reads, and what makes the button work.
  -->
  {#snippet whyNot(label: string, icon: IconName | null)}
    <!-- Focusable, so that the keyboard reaches why as a hover does; the button itself is disabled. -->
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <span class="why-anchor" tabindex="0" role="group" aria-label={label} aria-describedby={`${uid}-why-lens`}>
      <Button disabled>{#if icon}<Icon name={icon} />{/if}{label}</Button>
      <span class="why-pop" id={`${uid}-why-lens`} role="tooltip">
        <b class="why-title">{t('query.why.title')}</b>
        {#if known.length > 0}
          {t('query.why.known', { count: known.length })}
          <span class="why-list">
            {#each known as table (table.key)}<span class="why-item"><Icon name={table.layer === null ? 'database' : 'cube'} /><span class="mono">{table.name}</span><span class="meta">{table.layer ?? t('query.known.notInDbt')}</span></span>{/each}
          </span>
          {t('query.why.known.then')}
        {:else if unpublished.length > 0}
          {t('query.why.unpublished')}
          <span class="why-list">
            {#each unpublished as resource (resource.id)}<span class="why-item"><KindIcon kind="resource" />{resource.displayName}<span class="meta">{levelName(resource.level)}</span><MaturityIcon level={resource.level} small /></span>{/each}
          </span>
          {t('query.why.unpublished.then', { count: unpublished.length })}
        {:else}
          {t('query.why.none')}
        {/if}
      </span>
    </span>
  {/snippet}

  {#if broken}
    <!-- A Broken query: Run is off and this names what it misses, and since when (FR-SR-53, DEC-UX-160). -->
    <div class="broken">
      <Callout icon="link-break-fill" tone="urgent">
        <b>{t('query.broken.title')}</b>
        {t('query.broken.text', { missing: missingOfQuery(broken, query.resources) ?? '', date: formatDay(broken.since.slice(0, 10), currentLanguage()) })}
      </Callout>
    </div>
  {/if}

  <div class="work" class:side={layout === 'sideBySide'} class:dragging bind:this={work} style:--split="{split}%">
  <section class="frame card" aria-label={query.name}>
    <div class="scope">
      <span class="label">{t('query.readsOnly')}</span>
      <span class="chips">
        {#each query.resources as resource (resource.id)}
          <span class="chip" class:gone={!resource.visible}>
            {#if resource.visible && summaryOf}
              <!-- A click opens its Summary over the query, as Info on its name does; "Open the Resource" is in it (DEC-UX-259). -->
              <button type="button" class="open" title={t('query.chip.summary')} onclick={() => openTable({ id: resource.id, name: resource.displayName, fullName: resource.fullName ?? resource.key })}>
                <KindIcon kind="resource" />{resource.displayName}{#if collectionName(resource.collectionId)}<span class="meta">· {collectionName(resource.collectionId)}</span>{/if}
                <MaturityIcon level={resource.level} small />
              </button>
            {:else if resource.visible}
              <a href={resourcePath(resource.id)}>
                <KindIcon kind="resource" />{resource.displayName}{#if collectionName(resource.collectionId)}<span class="meta">· {collectionName(resource.collectionId)}</span>{/if}
                <MaturityIcon level={resource.level} small />
              </a>
            {:else}
              <span title={t('query.problem.notVisible', { name: resource.displayName })}><Icon name="lock-simple" />{resource.displayName}</span>
            {/if}
            {#if editable && !preview && query.resources.length > 1}
              <button type="button" class="x" aria-label={t('query.remove', { name: resource.displayName })} onclick={() => (newSet = { mode: 'remove', resource: resource.id })}><Icon name="x" /></button>
            {/if}
          </span>
        {/each}
        {#each known as table (table.key)}
          <!-- A table outside Data Hub: quiet, dashed, without Level, Owner or Publication (DEC-UX-220). -->
          <!-- Only its name; its layer and that it is no Resource on a hover (DEC-UX-243). -->
          <!-- A click opens its window, as Info on its name does (DEC-UX-259). -->
          <!-- A table only BigQuery knows: the same chip, a database for the cube of a dbt model (DEC-UX-368). -->
          <button
            type="button"
            class="chip known"
            title={table.layer === null ? t('query.known.bigquery') : t('query.known.title', { layer: table.layer })}
            onclick={() => openTable({ id: table.key, name: table.name, fullName: table.fullName, outside: true })}><Icon name={table.layer === null ? 'database' : 'cube'} /><span class="mono">{table.name}</span></button
          >
        {/each}
        {#each outside as table (table.name)}
          <span class="chip outside">
            <Icon name="warning-fill" />{t('query.problem.outside', { name: table.name })}
            {#if table.resource && editable}
              {@const add = table.resource}
              <button type="button" class="text-link" onclick={() => (newSet = { mode: 'add', resource: add })}>{t('query.startWith')}</button>
            {/if}
          </span>
        {/each}
      </span>
      <!-- On one line: the chips scroll sideways, these stay in view, as icons with their name on a hover (DEC-UX-249). -->
      {#if editable && !preview && query.resources.length < 10}
        <button type="button" class="add" aria-label={t('query.resources.add')} title={t('query.resources.add')} onclick={() => (newSet = { mode: 'add', resource: null })}><Icon name="plus" /></button>
      {/if}
      {#if editable && !preview && query.kind === 'query' && findTables}
        <!-- A power user also finds tables Data Hub knows outside its Resources (DEC-UX-224). -->
        <button type="button" class="add" aria-label={t('find.button')} title={`${t('find.button')}\n${t('find.button.hint')}`} onclick={() => (finding = true)}><Icon name="magnifying-glass" /></button>
      {/if}
      <!-- A query used as a Lens already is one (DEC-UX-77). -->
      {#if !query.lens && query.kind === 'query'}
        <span class="end">
          <!-- Only how many, its full name on a hover; "Lenses" while they are looked up (DEC-UX-260). -->
          <Button variant="quiet" disabled={!lensesOn} title={`${t('quick.query.lenses')}\n${t('lenses.sheet.hint')}`} onclick={() => (lensesOpen = true)}
            ><Icon name="aperture" />{lensesOn ? t('query.lensesOn', { count: lensesOn.exact.length + lensesOn.more.length }) : t('query.lensesOn.looking')}</Button
          >
        </span>
      {/if}
    </div>

    <!-- The editor takes the height that is left; its Parameters stand to its right, or under it next to the result (DEC-UX-147). -->
    <div class="body">
    <div class="box editor-box" class:open={boxOpen}>
      <div class="box-head">
        <button type="button" class="toggle" aria-expanded={boxOpen} aria-label={t(boxOpen ? 'editor.fold' : 'editor.unfold')} onclick={() => (boxOpen = !boxOpen)}><Icon name="caret-down" /></button>
        <span class="label">BigQuery SQL</span>
        {#if !boxOpen}<span class="meta">{summary}</span>{/if}
        <!-- Fold all and Format the SQL are in the quick window, not here (DEC-UX-248). -->
        <span class="grow"></span>
      </div>
      <div class="sql" hidden={!boxOpen}>
        {#if preview}
          {#key preview.run.number}
            <SqlEditor value={preview.run.sql} {suggestions} label={t('history.run', { number: preview.run.number })} readonly {nonce} />
          {/key}
        {:else}
          <SqlEditor
            bind:this={editor}
            bind:value={sql}
            {suggestions}
            parameters={parameterSuggestions}
            {tables}
            {outsideFields}
            onnewtable={editable && query.resources.length < 10 ? () => (newSet = { mode: 'add', resource: null }) : undefined}
            onothertable={(table) => (newSet = { mode: 'add', resource: table.id })}
            {marks}
            onmark={(mark) => {
              const entry = missing.find((candidate) => sql.slice(mark.from, mark.to) === `@${candidate.name}`);
              if (entry) openParameter(null, entry);
            }}
            onrun={runFromKeys}
            onexplain={explain}
            oncursor={(word) => (atCursor = word)}
            label={t('query.sql', { name: query.name })}
            readonly={!editable}
            {nonce}
          />
        {/if}
      </div>
    </div>

    <div class="params">
    <QueryParameters
      parameters={shownParameters}
      sql={shownSql}
      unused={preview ? [] : (current?.unused ?? [])}
      missing={preview ? [] : missing}
      bind:open={parametersOpen}
      readonly={!editable || !!preview}
      onedit={(name) => openParameter(shownParameters.find((parameter) => parameter.name === name) ?? null)}
      ondefine={(entry) => openParameter(null, entry)}
      onadd={() => openParameter(null)}
    />
    </div>
    </div>

    {#if editable && !preview}
      <div class="run-bar" bind:this={runBar}>
        {#snippet fixOf(note: Problem | Warning)}
          {#if (note.kind === 'filterRequired' || note.kind === 'noPartitionFilter') && note.fix}
            {@const fix = note.fix}
            <button type="button" class="text-link" onclick={() => ((atOnce = true), (sql = fix))}>{t('query.addFilter')}</button>
          {:else if note.kind === 'undefinedParameter'}
            {@const entry = missing.find((candidate) => candidate.name === note.name)}
            {#if entry}<button type="button" class="text-link" onclick={() => openParameter(null, entry)}>{t('query.defineIt')}</button>{/if}
          {/if}
        {/snippet}
        <!-- One line of a fixed height: the Pre-flight, or what stops the query; the one fades out a
             little quicker than the other fades in, so the query never changes height (DEC-UX-154). -->
        <div class="status" class:stale={!current} aria-busy={checking} aria-live="polite">
          <span class="layer flight" class:shown={!failing} aria-hidden={failing} inert={failing}>
            <span class="meta">Pre-flight</span>
            {#if checkFailed && !current}
              <!-- What was written could not be checked: no gauge of before, and Run checks again (DEC-UX-280). -->
              <span class="meta">{t('query.checkFailed')}</span>
            {:else if flight?.bytes !== null && flight?.bytes !== undefined}
              <Gauge bytes={flight.bytes} approve={flight.thresholds.approve} request={flight.thresholds.request} />
              <span class="meta reads"
                >{[
                  flight.partitions !== null ? t('query.partitions', { count: flight.partitions }) : t('query.reads', { bytes: bytes(flight.bytes) }),
                  partitioned.length === 1 && partitioned[0]?.partition ? t('query.through', { column: partitioned[0].partition.field }) : '',
                ]
                  .filter(Boolean)
                  .join(' ')}</span
              >
              {#if flight.thresholds.above === 'approve' && flight.bytes > flight.thresholds.request}
                <!-- No limit for who approves any run (DEC-PL-12), but a warning above the second threshold -->
                <span class="warning large-run" title={t('query.large', { request: bytes(flight.thresholds.request) })}><Icon name="warning-fill" /><span class="said">{t('query.large', { request: bytes(flight.thresholds.request) })}</span></span>
              {/if}
              {#each flight.warnings.slice(0, 1) as warning, index (index)}
                <span class="warning" title={said(warning)}><Icon name="warning-fill" /><span class="said">{said(warning)}</span>{@render fixOf(warning)}</span>
              {/each}
            {:else if empty}
              <span class="meta">{t('query.empty.run')}</span>
            {:else}
              <span class="meta">{t(checking ? 'query.checking' : 'query.notChecked')}</span>
            {/if}
          </span>
          <span class="layer fault" class:shown={failing} aria-hidden={!failing} inert={!failing}>
            {#if fault[0]}
              {@const first = fault[0]}
              <Icon name="warning-fill" />
              <span class="said" title={fault.map(said).join('\n')}>{said(first)}</span>
              {@render fixOf(first)}
              {#if fault.length > 1}<span class="more" title={fault.slice(1).map(said).join('\n')}>+{fault.length - 1}</span>{/if}
            {/if}
          </span>
        </div>
        {#if current?.range === 'request' && query.request?.state === 'waiting'}
          <span class="waiting"><Icon name="hourglass-medium-fill" />{t('query.request.waiting', { time: since(query.request.sentAt) })}</span>
        {:else if current?.range === 'request' && !current.problems.some((problem) => problem.kind === 'tooLarge') && query.request?.state !== 'accepted'}
          <RunButton
            bytes={current.bytes}
            approve
            icon="paper-plane-tilt"
            label={t('query.request.send')}
            disabled={!current.runnable || checking}
            title={!current.runnable ? t('query.cannotRun') : undefined}
            open={requestOpen}
            onclick={() => (requestOpen = !requestOpen)}
          >
            {#snippet popout()}
              <span class="request">
                <span><b>{t('query.request.large')}</b> {t('query.request.why', { request: bytes(current?.thresholds.request ?? 0) })}</span>
                <label class="word"><span>{t('query.request.word')}</span><textarea {...NO_PASSWORD_MANAGER} bind:this={requestField} rows="2" maxlength="500" bind:value={requestText}></textarea></label>
                <Button wide disabled={sending} onclick={send}><Icon name="paper-plane-tilt" />{t('query.request.sendIt')}</Button>
                <span class="after" class:failed={requestFailed} role={requestFailed ? 'alert' : undefined}>{t(requestFailed ? 'query.request.failed' : 'query.request.after')}</span>
              </span>
            {/snippet}
          </RunButton>
        {:else}
          <!-- What the run reads, on rest over Run: given only once the Pre-flight knows it; else the pop-out showed empty (DEC-UX-280). -->
          {#snippet explainRun()}
            {#if current && current.bytes !== null}
              {@const words = { bytes: bytes(current.bytes), approve: bytes(current.thresholds.approve), request: bytes(current.thresholds.request) }}
              {@const own = current.thresholds.above === 'approve'}
              {#if own && current.range === 'approve' && current.bytes > current.thresholds.request}
                <!-- Without a limit, with a warning: above the second threshold the User approves it themselves (DEC-PL-12) -->
                <b>{t('query.explain.large', words)}</b>
              {:else}
                <b>{current.range === 'request' ? t('query.explain.accepted', words) : current.range === 'approve' ? t(own ? 'query.explain.approve.own' : 'query.explain.approve', words) : t(own ? 'query.explain.free.own' : 'query.explain.free', words)}</b>
              {/if}
              {t('query.explain.atMost')}
              {#if partitioned.length > 0}
                {t('query.explain.less', { columns: partitioned.map((resource) => resource.partition?.field).join(', ') })}
              {/if}
            {/if}
          {/snippet}
          <RunButton
            bytes={current?.bytes ?? null}
            approve={current?.range === 'approve' || current?.range === 'request'}
            disabled={(current !== null && !current.runnable) || broken !== null || empty}
            busy={running}
            title={empty ? t('query.empty.run') : broken !== null ? t('query.broken.run') : current && !current.runnable ? t('query.cannotRun') : undefined}
            onclick={start}
            explain={current && current.bytes !== null ? explainRun : undefined}
          />
        {/if}
      </div>
    {/if}
  </section>

  <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
  <div
    class="divider"
    role="separator"
    tabindex="0"
    aria-orientation={layout === 'sideBySide' ? 'vertical' : 'horizontal'}
    aria-valuenow={Math.round(split)}
    aria-valuemin={20}
    aria-valuemax={80}
    aria-label={t('query.divider')}
    title={t('query.divider')}
    onpointerdown={drag}
    onkeydown={nudge}
  ></div>

  <section class="result card" aria-label={t('query.result')}>
    <div class="result-head">
      <Segmented
        options={[
          { value: 'result', label: stopped && !preview ? t('query.stopped.tab') : shownRun ? t('query.resultOf', { number: shownRun.number }) : t('query.result') },
          { value: 'history', label: t('query.historyTab', { count: query.runs }) },
        ]}
        bind:value={tab}
        label={t('query.resultTabs')}
        surface="sub"
      />
      {#if tab === 'result' && shownRun && !(stopped && !preview)}<span class="meta">{ago(shownRun.startedAt, language)}{valuesOf(shownRun)}</span>{/if}
      {#if tab === 'result' && shownRun && shownPage && shownRun.state !== 'failed' && !running && !(stopped && !preview)}
        <!-- Copy the result, in its upper right corner: a menu button with its first 100 rows as JSON or CSV (DEC-UX-292, DEC-UX-294) -->
        <span class="copy-result">
          <MenuButton
            icon="copy"
            label={t('query.copy.menu')}
            caption={copyCaption}
            choices={[
              { key: 'json', icon: 'brackets-curly', label: t('query.copy.json'), hint: t('query.copy.json.hint'), run: () => void copyResult('json') },
              { key: 'csv', icon: 'file-csv', label: t('query.copy.csv'), hint: t('query.copy.csv.hint'), run: () => void copyResult('csv') },
            ]}
          />
        </span>
      {/if}
    </div>
    {#if tab === 'history'}
      <QueryHistory
        runs={history}
        shown={shownRun?.number ?? null}
        flash={typeof opened === 'number' ? opened : null}
        readonly={!editable}
        loading={loadingHistory}
        start={startLine}
        {when}
        onpreview={openPreview}
        onapply={apply}
        onmore={() => loadHistory(history?.at(-1)?.number)}
      />
    {:else if preview}
      {@const shown = preview}
      <div class="preview-bar">
        <Icon name="eye-fill" />
        <p><b>{t('history.previewOf', { number: shown.run.number, when: when(shown.run.startedAt) })}</b> {t(shown.expired ? 'history.preview.expired' : 'history.preview.kept')}</p>
        <Button variant="outline" onclick={() => (preview = null)}>{t('history.close')}</Button>
        {#if shown.expired && editable}<Button variant="outline" onclick={() => runAgain(shown.run)}><Icon name="play-fill" />{t('query.runAgain')}</Button>{/if}
        {#if editable}<Button onclick={() => apply(shown.run)}><Icon name="arrow-counter-clockwise" />{t('history.apply')}</Button>{/if}
      </div>
      {#if shown.run.state === 'failed'}
        <p class="empty failed" role="alert"><Icon name="warning-fill" /><span><b>{t('query.failed')}</b> {shown.run.error}</span></p>
      {:else if shown.page}
        {@render grid(shown.run, shown.page)}
      {:else if !editable}
        <p class="empty"><Icon name="info" /><span>{t('query.notYours', { name: shown.run.userName, ref: shown.run.ref })}</span></p>
      {/if}
    {:else if running}
      <p class="empty"><Icon name="play-fill" /><span>{t('query.running')}</span><Loading inline /></p>
    {:else if stopped}
      <!-- It did not run: why, in place of the result of before, which stays a click away (DEC-UX-373) -->
      {@const why = whyStopped(stopped)}
      <div class="outcome">
        <div class={['reason', why.urgent ? 'urgent' : 'caution']} role={why.urgent ? 'alert' : 'status'}>
          <Icon name={why.icon} />
          <div>
            <p><b>{why.title}</b>{#if why.text}{' '}{why.text}{/if}</p>
            {#if why.error}<p class="bq-error">{why.error}</p>{/if}
            {#each why.notes as note (note)}<p>{note}</p>{/each}
            {#if why.at}
              {@const at = why.at}
              <p><Button variant="outline" onclick={() => editor?.goTo(at.line, at.column)}><Icon name="arrow-bend-up-left-fill" />{t('query.stopped.goTo', { line: at.line })}</Button></p>
            {/if}
          </div>
        </div>
        {#if earlier}{@render lastResult(earlier)}{/if}
      </div>
    {:else if failure}
      <p class="empty failed" role="alert"><Icon name="warning-fill" /><span><b>{t('query.failed')}</b> {failure}</span></p>
      {#if earlier}{@render lastResult(earlier)}{/if}
    {:else if expired && run}
      <p class="empty">
        <Icon name="info" /><span><b>{t('query.expired')}</b> {t('query.expired.text')}</span>
        {#if editable}<Button variant="outline" disabled={current !== null && !current.runnable} onclick={start}>{t('query.runAgain')}</Button>{/if}
      </p>
    {:else if page && run}
      {@render grid(run, page)}
    {:else if run && !editable}
      <p class="empty"><Icon name="info" /><span>{t('query.notYours', { name: run.userName, ref: run.ref })}</span></p>
    {:else if !run}
      <p class="empty"><Icon name="play-fill" /><span><b>{t('query.notRun')}</b> {t('query.notRun.text')}</span></p>
    {/if}
  </section>
  </div>
  </div>

  {#if summaryWindow && summaryOf}
    {#key summaryWindow.id}
      <ResourceSummaryWindow table={summaryWindow} load={summaryOf} onclose={() => (summaryWindow = null)} />
    {/key}
  {/if}
  {#if outsideWindow}
    {#key outsideWindow.id}
      <OutsideTableWindow table={outsideWindow} load={(key, fullName) => client.outsideTable(key, fullName)} onclose={() => (outsideWindow = null)} />
    {/key}
  {/if}
  {#if fieldExplained}
    <FieldExplain fields={fieldExplained.fields} at={fieldExplained.at} onclose={() => (fieldExplained = null)} />
  {/if}

  {#if parameterWindow}
    {#key parameterWindow.key}
      <ParameterWindow
        queryName={query.name}
        parameter={parameterWindow.parameter}
        defines={parameterWindow.defines}
        others={parameters}
        sql={shownSql}
        readonly={!editable || !!preview}
        onsave={saveParameter}
        onremove={removeParameter}
        onclose={() => (parameterWindow = null)}
      />
    {/key}
  {/if}

  {#if newSet}
    <NewSetSheet
      {query}
      {sql}
      {parameters}
      {collections}
      mode={newSet.mode}
      resource={newSet.resource}
      onclose={() => (newSet = null)}
      onstart={startNew}
      onchange={editable && query.kind === 'query' ? changeResources : undefined}
      lensesOn={(on, words) => client.suggestions(on, words)}
      ctesOf={(text, ids) => client.ctes(text, { resources: ids })}
    />
  {/if}

  {#if finding && findTables}
    <FindTableSheet
      queryName={query.name}
      {sql}
      find={findTables}
      ctesOf={(text, keys) => client.ctes(text, { tables: keys })}
      onadd={(next) => {
        sql = next;
        finding = false;
      }}
      onresource={(table) => {
        const id = (collections ?? []).flatMap((collection) => collection.resources).find((item) => item.key === table.key)?.id;
        finding = false;
        if (id) newSet = { mode: 'add', resource: id };
      }}
      onclose={() => (finding = false)}
    />
  {/if}

  {#if lensesOpen && lensesOn}
    <Sheet title={t('lenses.sheet.title')} onclose={() => (lensesOpen = false)}>
      {#snippet top()}<p class="meta sheet-over">{t('lenses.sheet.over')}</p>{/snippet}
      <p class="meta sheet-intro">{t('lenses.sheet.intro')}</p>
      <div class="sheet-lenses"><LensSuggestions found={lensesOn} resources={visibleIds()} {collections} /></div>
      {#snippet foot()}<Button variant="quiet" onclick={() => (lensesOpen = false)}>{t('lenses.sheet.back')}</Button>{/snippet}
    </Sheet>
  {/if}

  {#if updating && query.lens}
    <UpdateLensSheet
      {query}
      lens={query.lens}
      collection={collectionName(query.lens.collectionId)}
      preflight={current}
      {client}
      onclose={() => (updating = false)}
      onupdated={(lens) => {
        updating = false;
        onlens(lens);
      }}
    />
  {/if}
  <Toast key={copied.key} tone={copied.failed ? 'failed' : 'done'}>
    {#if copied.failed}{t('query.copied.failed')}
    {:else if copied.total > copied.count}{t('query.copied.first', { count: copied.count, total: copied.total, format: copied.format.toUpperCase() })}
    {:else}{t('query.copied.all', { count: copied.count, format: copied.format.toUpperCase() })}{/if}
  </Toast>
{:else}
  <Loading />
{/if}

{#snippet lastResult(of: Run)}
  <p class="last-result">
    <Icon name="clock-counter-clockwise" /><span>{t('query.stopped.last', { number: of.number, when: when(of.startedAt) })}</span>
    <button class="show-last" type="button" onclick={() => openPreview(of)}>{t('query.stopped.show')}</button>
  </p>
{/snippet}

{#snippet grid(of: Run, rows: Page)}
  <DataGrid columns={rows.columns} rows={rows.rows} first={(rows.number - 1) * rows.size + 1} label={t('query.resultOf', { number: of.number })} fill />
  <div class="foot">
    <span>{t('query.rows', { count: rows.totalRows })}</span>
    {#if of.processedBytes !== null}<span class="dot">·</span><span>{t('query.read', { bytes: bytes(of.processedBytes) })}</span>{/if}
    {#if of.partitions !== null}<span class="dot">·</span><span>{t('query.partitions', { count: of.partitions })}</span>{/if}
    <span class="dot">·</span>
    <span class="ref">{t('query.ref')} <span class="mono">{of.ref}</span><CopyButton text={of.ref} label={t('query.copyRef')} /></span>
    <span class="pager"><Pager page={rows.number} size={rows.size} total={rows.totalRows} busy={paging} onpage={turn} /></span>
  </div>
{/snippet}

<style>
  .head { display: flex; align-items: flex-start; gap: 16px; margin-top: 8px; }
  .titles { flex: 1; min-width: 0; }
  .question { margin: 4px 0 0; font-size: var(--text-small); color: var(--text-secondary); }
  .in-place { all: unset; cursor: text; border-radius: var(--radius-sm); }
  .in-place:hover { background: var(--tint-hover); }
  .in-place:focus-visible { outline: 2px solid var(--text-secondary); outline-offset: 2px; }
  .rename { max-width: 640px; margin-top: 6px; }
  .rename-actions { display: flex; align-items: center; gap: 8px; }
  .rename-failed { font-size: var(--text-small); color: var(--signal-urgent); }
  .origin { display: flex; align-items: center; gap: 6px; margin: 6px 0 0; }
  .origin a { color: var(--text-secondary); }
  .from-eda :global(.icon) { color: var(--text-muted); }
  .eda-again { flex-wrap: wrap; padding: 8px 12px; border-radius: var(--radius-md); background: var(--surface-sub); }
  .eda-again span { flex: 1; min-width: 240px; }
  .one-line, .one-line .in-place { display: block; max-width: 100%; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .actions { display: flex; gap: 8px; flex-wrap: wrap; justify-content: flex-end; }
  /* Why the button is greyed, on a hover or on focus (DEC-UX-232) */
  .kbd { font-size: var(--text-meta); background: var(--card); border-radius: var(--radius-mark); padding: 1px 5px; }
  .why-anchor { position: relative; display: inline-flex; border-radius: var(--radius-pill); }
  .why-anchor :global(button:disabled) { pointer-events: none; }
  .why-anchor:focus-visible { outline: 2px solid var(--text-secondary); outline-offset: 2px; }
  .why-pop { display: none; position: absolute; right: 0; top: calc(100% + 10px); z-index: 20; width: 300px; padding: 12px 14px; border-radius: var(--radius-md);
    background: var(--surface-solid); box-shadow: var(--sheet-shadow); outline: 1px solid var(--tint-active); font-size: var(--text-small); line-height: 1.5; color: var(--text-secondary); white-space: normal; text-align: left; }
  .why-anchor:hover .why-pop, .why-anchor:focus-within .why-pop { display: block; }
  .why-title { display: block; margin-bottom: 4px; font-weight: var(--weight-medium); color: var(--text-primary); }
  .why-list { display: grid; gap: 4px; margin: 6px 0 8px; }
  .why-item { display: flex; align-items: center; gap: 6px; color: var(--text-primary); }
  /* The pop-out is itself the hover, so a table name shows whole: it wraps anywhere inside the box rather than run out of it, and its layer stays in view. */
  .why-item .mono { min-width: 0; overflow-wrap: anywhere; }
  .why-item .meta { margin-left: auto; flex: none; white-space: nowrap; }
  /* The page fills the height of the screen: the query and the result split it, each scrolling on its own (DEC-UX-144). */
  .page { height: 100%; min-height: 0; display: flex; flex-direction: column; }
  .head { flex: none; }
  .broken { flex: none; }
  .work { flex: 1; min-height: 360px; display: grid; margin-top: 14px; grid-template-rows: minmax(0, var(--split)) 14px minmax(0, 1fr); }
  .work.side { grid-template-rows: minmax(0, 1fr); grid-template-columns: minmax(0, var(--split)) 14px minmax(0, 1fr); }
  .work.dragging { user-select: none; }
  .divider { display: flex; align-items: center; justify-content: center; cursor: row-resize; touch-action: none; }
  .side .divider { cursor: col-resize; }
  .divider::before { content: ''; width: 44px; height: 4px; border-radius: var(--radius-pill); background: var(--tint-active); transition: background var(--motion-fold) ease; }
  .side .divider::before { width: 4px; height: 44px; }
  .divider:hover::before, .divider:focus-visible::before, .dragging .divider::before { background: var(--text-muted); }
  .divider:focus-visible { outline: none; }
  .layouts { display: inline-flex; gap: 2px; padding: 2px; border-radius: var(--radius-pill); background: var(--surface-sub); }
  .layouts button { width: 30px; height: 30px; border: 0; border-radius: var(--radius-pill); background: none; color: var(--text-muted); display: inline-flex; align-items: center; justify-content: center; font-size: 15px; cursor: pointer; }
  .layouts button[aria-pressed='true'] { background: var(--card); color: var(--text-primary); }
  .layouts button:focus-visible { outline: 2px solid var(--text-secondary); }
  .frame { min-height: 0; overflow: auto; border-radius: var(--radius-xl); padding: 14px 14px 0; display: flex; flex-direction: column; gap: 10px; }
  /* The editor takes the height that is left, scrolling in itself; its Parameters stand to its right, or, next to
     the result, under it (DEC-UX-147). */
  .body { flex: 1 1 auto; min-height: 140px; display: grid; grid-template-columns: minmax(0, 1fr) minmax(250px, 32%); gap: 10px; align-items: stretch; }
  .side .body { display: flex; flex-direction: column; }
  .editor-box { min-height: 0; display: flex; flex-direction: column; }
  .editor-box:not(.open) { align-self: start; }
  .side .editor-box.open { flex: 1 1 auto; }
  .sql { flex: 1 1 auto; min-height: 80px; display: flex; flex-direction: column; }
  .sql[hidden] { display: none; }
  .sql > :global(.editor) { flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; }
  .sql > :global(.editor .cm-editor) { flex: 1 1 auto; min-height: 0; }
  .params { min-height: 0; overflow: auto; }
  .side .params { flex: none; max-height: 40%; }
  .sheet-over { display: block; margin: 0 0 2px; }
  .sheet-intro { display: block; line-height: 1.5; margin: 8px 0 0; }
  .sheet-lenses { flex: 1; overflow: auto; margin: 4px -4px 0; padding: 0 4px; }
  .scope { display: flex; align-items: center; gap: 8px; padding: 2px 2px 0; }
  .scope > .label { flex: none; line-height: 26px; margin: 0; }
  /* One line: what does not fit scrolls sideways (DEC-UX-249). */
  .chips { flex: 0 1 auto; min-width: 0; display: flex; align-items: center; gap: 6px; overflow-x: auto; scrollbar-width: thin; }
  .chips > * { flex: none; }
  .scope > .end { margin-left: auto; flex: none; }
  .chip { display: inline-flex; align-items: center; gap: 5px; white-space: nowrap; font-size: var(--text-meta); color: var(--text-primary); background: var(--surface-sub); padding: 4px 6px 4px 10px; border-radius: var(--radius-pill); }
  .chip > a, .chip > span, .chip > .open { display: inline-flex; align-items: center; gap: 5px; color: inherit; text-decoration: none; padding-right: 4px; }
  .chip > .open { font: inherit; border: 0; background: none; padding: 0 4px 0 0; cursor: pointer; }
  button.chip { font: inherit; border: 0; padding: 4px 10px; cursor: pointer; }
  .chip:hover { background: var(--tint-active); }
  .chip .meta { white-space: nowrap; }
  .chip.gone { color: var(--text-muted); }
  .chip.known { color: var(--text-secondary); background: transparent; outline: 1.5px dashed var(--text-muted); outline-offset: -1.5px; padding-right: 10px; }
  .chip.known:hover { background: transparent; }
  .chip.outside { color: var(--signal-warn); background: color-mix(in srgb, var(--signal-warn) 12%, var(--surface-solid)); padding-right: 10px; }
  .chip.outside .text-link { color: var(--signal-warn); font-weight: var(--weight-medium); }
  .x { width: 20px; height: 20px; border: 0; border-radius: 50%; background: none; color: var(--text-muted); display: inline-flex; align-items: center; justify-content: center; cursor: pointer; font-size: 11px; }
  .x:hover { background: var(--tint-active); color: var(--text-primary); }
  .add { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 28px; height: 28px; box-sizing: border-box; font-size: 13px; color: var(--text-secondary); background: none; border: 1px dashed var(--tint-active); border-radius: 50%; cursor: pointer; }
  .add:focus-visible { outline: 2px solid var(--text-secondary); outline-offset: 2px; }
  .add:hover { color: var(--text-primary); }
  .box { border-radius: var(--radius-lg); background: var(--surface-sub); padding: 10px 14px 14px; }
  .box-head { display: flex; align-items: center; gap: 8px; min-height: 34px; margin-bottom: 6px; flex-wrap: wrap; }
  .box-head .label { margin: 0; }
  .toggle { width: 26px; height: 26px; margin-left: -6px; border: 0; border-radius: var(--radius-sm); background: none; color: var(--text-secondary); cursor: pointer; display: inline-flex; align-items: center; justify-content: center; font-size: 13px; }
  .toggle:hover { background: var(--tint-active); }
  .toggle :global(.icon) { transition: transform var(--motion-fold) ease; }
  .toggle[aria-expanded='false'] :global(.icon) { transform: rotate(-90deg); }
  .grow { flex: 1; }
  .run-bar { position: sticky; bottom: 0; z-index: 4; display: flex; align-items: center; gap: 12px; flex-wrap: nowrap; margin: 2px -14px 0; padding: 12px 14px;
    border-top: 1px solid var(--tint-hover); border-radius: 0 0 var(--radius-xl) var(--radius-xl); background: var(--card); }
  .frame:not(:has(.run-bar)) { padding-bottom: 14px; }
  /* The line at the foot: a fixed height, the Pre-flight and what stops the query in one place,
     cross-fading, the old one a little quicker; while what is written is checked again, softer (DEC-UX-154). */
  .status { flex: 1 1 auto; min-width: 0; height: 48px; display: grid; align-items: center; }
  .layer { grid-area: 1 / 1; min-width: 0; display: flex; align-items: center; flex-wrap: wrap; gap: 2px 10px; overflow: hidden; max-height: 48px;
    opacity: 0; transition: opacity var(--motion-status-out); }
  .layer.shown { opacity: 1; transition: opacity var(--motion-status-in); }
  .status.stale .layer.shown { opacity: .6; }
  .reads { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
  .warning { flex: 1 1 100%; min-width: 0; display: flex; align-items: center; gap: 6px; font-size: var(--text-meta); color: var(--signal-warn); white-space: nowrap; }
  .warning .said { overflow: hidden; text-overflow: ellipsis; min-width: 0; }
  .warning .text-link, .fault .text-link { color: var(--signal-warn); font-weight: var(--weight-medium); flex: none; }
  .fault { flex-wrap: nowrap; gap: 6px; font-size: var(--text-small); color: var(--signal-warn); }
  .fault .said { min-width: 0; line-height: 1.4; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; overflow-wrap: anywhere; }
  .fault .more { flex: none; font-size: var(--text-meta); color: var(--text-muted); }
  .text-link { all: unset; cursor: pointer; text-decoration: underline; text-underline-offset: 3px; }
  .text-link:focus-visible { outline: 2px solid var(--text-secondary); }
  .waiting { display: inline-flex; align-items: center; gap: 6px; font-size: var(--text-small); color: var(--text-secondary); }
  .request { display: flex; flex-direction: column; gap: 10px; }
  .word { display: flex; flex-direction: column; gap: 4px; font-size: var(--text-meta); color: var(--text-muted); }
  .word textarea { box-sizing: border-box; width: 100%; resize: vertical; font: var(--text-small) var(--font-family); color: var(--text-primary); background: var(--surface-sub); border: 0; border-radius: var(--radius-field); padding: 7px 9px; }
  .word textarea:focus-visible { outline: 2px solid var(--text-secondary); }
  .after { font-size: var(--text-meta); color: var(--text-muted); }
  .after.failed { color: var(--signal-urgent); }
  /* The grid of a result takes all the height of its pane; its head and foot keep theirs (DEC-UX-226). */
  .result { min-height: 0; overflow: auto; border-radius: var(--radius-xl); padding: 16px; display: flex; flex-direction: column; }
  .result > :global(*) { flex: none; }
  .result > :global(.wrap.fill) { flex: 1 1 auto; }
  .result-head { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; margin-bottom: 10px; }
  /* Copy as JSON and Copy as CSV, in the upper right corner of the result (DEC-UX-292): the line of its tabs keeps them
     there, its facts giving way. */
  .result-head:has(.copy-result) { flex-wrap: nowrap; }
  .result-head:has(.copy-result) > .meta { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .copy-result { margin-left: auto; display: inline-flex; gap: 4px; flex-shrink: 0; }
  .preview-bar { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin: 0 0 10px; padding: 12px 14px; border-radius: var(--radius-md);
    background: color-mix(in srgb, var(--signal-warn) 10%, var(--surface-solid)); font-size: var(--text-small); line-height: 1.5; }
  .preview-bar > :global(.icon) { font-size: 18px; color: var(--signal-warn); }
  .preview-bar p { flex: 1; min-width: 240px; margin: 0; }
  .preview-bar b { font-weight: var(--weight-medium); }
  .empty { display: flex; gap: 12px; align-items: flex-start; flex-wrap: wrap; margin: 0; padding: 28px 22px; border-radius: var(--radius-md); background: var(--surface-sub); font-size: var(--text-small); line-height: 1.5; }
  .empty > :global(.icon) { font-size: 22px; color: var(--text-secondary); flex: none; }
  .empty > span { flex: 1; min-width: 200px; }
  .empty b { font-weight: var(--weight-medium); }
  .failed > :global(.icon) { color: var(--signal-urgent); }
  /* Why a Run did not run, in place of the result of before (DEC-UX-373) */
  .outcome { display: flex; flex-direction: column; gap: 8px; }
  .reason { display: flex; gap: 10px; align-items: flex-start; padding: 14px 16px; border-radius: var(--radius-md); font-size: var(--text-small); line-height: 1.5; }
  .reason > :global(.icon) { font-size: 18px; flex: none; margin-top: 1px; }
  .reason > div { display: flex; flex-direction: column; gap: 8px; min-width: 0; }
  .reason p { margin: 0; }
  .reason b { font-weight: var(--weight-medium); }
  .reason.urgent { background: color-mix(in srgb, var(--signal-urgent) 11%, var(--surface-solid)); }
  .reason.urgent > :global(.icon) { color: var(--signal-urgent); }
  .reason.caution { background: color-mix(in srgb, var(--signal-warn) 13%, var(--surface-solid)); }
  .reason.caution > :global(.icon) { color: var(--signal-warn); }
  .bq-error { font: 12px/1.55 var(--font-mono); color: var(--text-primary); background: var(--surface-solid); border-radius: var(--radius-sm); padding: 8px 10px; overflow-wrap: anywhere; }
  .last-result { display: flex; align-items: center; gap: 6px; margin: 0; padding: 0 4px; color: var(--text-muted); font-size: var(--text-small); }
  .last-result > :global(.icon) { font-size: 15px; }
  .show-last { border: 0; background: none; padding: 0; font: inherit; color: var(--text-secondary); cursor: pointer; text-decoration: underline; text-underline-offset: 3px; }
  .show-last:hover { color: var(--text-primary); }
  .foot { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; margin-top: 6px; padding: 8px 10px 0; font-size: var(--text-meta); color: var(--text-muted); }
  .dot { color: var(--tint-active); }
  .ref { display: inline-flex; align-items: center; gap: 4px; color: var(--text-secondary); }
  .pager { margin-left: auto; }
  .presence { display: flex; align-items: center; gap: 6px; margin: 4px 0 0; }
  .presence.changed { color: var(--text-secondary); }
</style>
