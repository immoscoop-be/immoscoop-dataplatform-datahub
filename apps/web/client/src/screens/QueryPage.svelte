<script lang="ts">
  import type { EdaOrigin } from '@datahub/contracts/eda';
  import { tick, untrack } from 'svelte';
  import { NO_PASSWORD_MANAGER } from '@datahub/ui/foundations/fields.js';
  import Icon from '@datahub/ui/foundations/Icon.svelte';
  import type { IconName } from '@datahub/ui/foundations/icons.js';
  import { levelName } from '@datahub/ui/foundations/levels.js';
  import { currentLanguage, t, tParts } from '@datahub/ui/foundations/texts.svelte.js';
  import { day } from '@datahub/ui/foundations/when.js';
  import KindIcon from '@datahub/ui/marks/KindIcon.svelte';
  import MaturityIcon from '@datahub/ui/marks/MaturityIcon.svelte';
  import Button from '@datahub/ui/primitives/Button.svelte';
  import Field from '@datahub/ui/primitives/Field.svelte';
  import Loading from '@datahub/ui/primitives/Loading.svelte';
  import Segmented from '@datahub/ui/primitives/Segmented.svelte';
  import Callout from '@datahub/ui/containers/Callout.svelte';
  import Sheet from '@datahub/ui/containers/Sheet.svelte';
  import MenuButton, { type MenuChoice } from '@datahub/ui/containers/MenuButton.svelte';
  import { clearanceShort, hiddenMissing, missingOfQuery } from '../lib/broken.js';
  import { ROWS_COPIED } from '../lib/copyResult.js';
  import type { Collection } from '../lib/catalogue.js';
  import { PROBE_TEXTS } from '../lib/eda.js';
  import { formatDay } from '../lib/parameters.js';
  import type { Lens, LensSuggestions as Found, NewQuery, Query, QueryClient } from '../lib/query.js';
  import { formatted, fromEdaSaid as originSaid, QueryPart } from '../lib/queryPart.svelte.js';
  import { newLensPath, resourcePath } from '../lib/routes.js';
  import NewSetSheet from './NewSetSheet.svelte';
  import RunnableBySheet, { type GroupToPick } from './RunnableBySheet.svelte';
  import ShowSqlSheet from './ShowSqlSheet.svelte';
  import { formSaid, loweringOf, type ResourceSource } from '../lib/sources.js';
  import NotFound from './NotFound.svelte';
  import FindTableSheet from './FindTableSheet.svelte';
  import type { KnownTable } from '../lib/registry.js';
  import { type QueryStatus } from '../lib/flags.js';
  import type { QuickRow } from '../lib/quick.js';
  import type { SummaryData } from './ResourceSummaryWindow.svelte';
  import QueryHistory from './QueryHistory.svelte';
  import QueryPartQuery from './QueryPartQuery.svelte';
  import QueryPartResult from './QueryPartResult.svelte';
  import LensSuggestions from './LensSuggestions.svelte';
  import UpdateLensSheet from './UpdateLensSheet.svelte';

  /**
   * A query (query, DEC-UX-70 to DEC-UX-74): its name and question, and where it started from; under them the query
   * and its result (DEC-UX-421), the part the query sheet shows as well: on top of its frame "Reads only" and its
   * Resources, another set of which starts a new query in a sheet; the SQL in an editor that takes the height that is
   * left, with its Parameters to its right, or under it next to the result (DEC-UX-147), each box folding; at the foot
   * of the frame, staying in view, the Pre-flight and Run, or above 1 GB a Request to the Data Team (DEC-UX-116); under
   * it the result, a grid of 100 rows a page with its Query ID (FR-SR-51, FR-LN-06), and its history, every run a
   * variation, to preview and apply. The Pre-flight follows the SQL and the Parameters while typing pauses (FR-SR-36).
   * Only who made a query writes and runs it, and changes its name and question in place (DEC-UX-119); the Data Team
   * reads everyone's (DEC-LN-01). A query used as a Lens says so, and "Update the Lens" takes the place of "Make it a
   * lens", in a sheet (DEC-UX-77, FR-LE-16).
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
    sourceOf,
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
    groupsToPick,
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
    /** What the User gets of a Resource, for the line of its Source CTE at the top of the SQL (FR-SR-79). */
    sourceOf?: (id: string) => Promise<ResourceSource | null>;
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
    /**
     * The Groups to pick for Runnable by (FR-SR-84, DEC-UX-462): those the User is in or manages, and for the Data Team
     * every Group; absent, Runnable by is not offered.
     */
    groupsToPick?: () => Promise<GroupToPick[]>;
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
    // Dragged to the edge, the query folds away (DEC-UX-430); the divider keeps the place it had.
    let edge = false;
    const before = split;
    const move = (moved: PointerEvent) => {
      const box = work?.getBoundingClientRect();
      if (!box || box.width === 0 || box.height === 0) return;
      const at = layout === 'sideBySide' ? ((moved.clientX - box.left) / box.width) * 100 : ((moved.clientY - box.top) / box.height) * 100;
      edge = at < EDGE;
      split = clamp(at);
    };
    const up = () => {
      dragging = false;
      divider.removeEventListener('pointermove', move);
      divider.removeEventListener('pointerup', up);
      if (edge) {
        split = before;
        fold(true);
      } else keepSplit();
    };
    divider.addEventListener('pointermove', move);
    divider.addEventListener('pointerup', up);
  }
  /** Dragged closer to the edge than this, in percent, the divider folds the query away (DEC-UX-430). */
  const EDGE = 8;
  /**
   * The whole query folded to a slim bar that says only "Query", so that the result takes the room (DEC-UX-429,
   * DEC-UX-430): folded stays folded in this browser, per layout, as where the divider stands (OP-UX-169).
   */
  const foldKey = (of: Layout) => `datahub.query.folded.${of}`;
  function storedFold(of: Layout): boolean {
    try {
      return localStorage.getItem(foldKey(of)) === '1';
    } catch {
      return false;
    }
  }
  let folded = $state(false);
  let foldBar = $state<HTMLButtonElement | undefined>();
  // By a function: the part is made further down, and read only once the page runs.
  const loaded = $derived.by(() => !!part.query);
  // A query opens as the User left the layout; one without SQL yet opens unfolded, as there is nothing to look at but its editor.
  $effect(() => {
    if (!loaded) return;
    const of = layout;
    folded = untrack(() => storedFold(of) && part.sql.trim() !== '');
  });
  /** Folds the query away, or back; while it is folded, the floating windows it opened close (DEC-UX-430). */
  function fold(on: boolean): void {
    folded = on;
    if (on) {
      part.parameterWindow = null;
      part.summaryWindow = null;
      part.outsideWindow = null;
      part.fieldExplained = null;
    }
    try {
      if (on) localStorage.setItem(foldKey(layout), '1');
      else localStorage.removeItem(foldKey(layout));
    } catch {
      // Without storage, the query stays folded for this visit only.
    }
    if (on) void tick().then(() => foldBar?.focus());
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

  let tab = $state<'result' | 'history'>('result');
  /** The query and its result (DEC-UX-421): what the query sheet shows of it as well. */
  const part = new QueryPart({
    id: () => id,
    client: () => client,
    collections: () => collections,
    onran: () => onran(),
    history: true,
    source: (resource: string) => sourceOf?.(resource) ?? Promise.resolve(null),
    // A run, a preview or an apply shows the result in place of the History.
    reveal: (pane) => {
      if (pane === 'result') tab = 'result';
      // Go to line of a run that did not run needs the SQL: the query unfolds first (DEC-UX-430).
      if (pane === 'query' && folded) fold(false);
    },
  });
  const query = $derived(part.query);
  const editable = $derived(part.editable);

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
      { key: 'remove', icon: 'minus-circle', label: t('query.project.remove'), hint: t('query.project.remove.meta', { name: inIt.name }), run: () => (part.keepNow(), onproject('remove', it, inIt)) },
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
  /** Its name and question while they are changed in place (DEC-UX-119). */
  let renaming = $state<{ name: string; question: string } | null>(null);
  let renameSaving = $state(false);
  let renameField = $state<HTMLInputElement | undefined>();
  let renameFailed = $state(false);
  let updating = $state(false);
  /** The Lenses on its Resources, to reuse while writing (DEC-UX-73); not for a query used as a Lens (DEC-UX-77). */
  let lensesOn = $state<Found | undefined>();
  let lensesOpen = $state(false);
  /** Show SQL, from the quick window only (DEC-UX-446). */
  let sqlShown = $state(false);
  /** Runnable by, from the quick window only (DEC-UX-446). */
  let runnableShown = $state(false);

  // What belongs to the query as a thing starts again when another query opens in its place; the part reads it.
  let pageOf: string | undefined;
  $effect(() => {
    if (id === pageOf) return;
    pageOf = id;
    renaming = null;
    updating = false;
    lensesOn = undefined;
    lensesOpen = false;
    sqlShown = false;
    runnableShown = false;
    tab = 'result';
  });

  // Two in one query of a Project at once (OP-UX-99): who else is in it, every ten seconds while it is on screen; a
  // change of the SQL by another while the User types waits behind "Show it", never replacing what is typed.
  let others = $state<{ id: string; name: string }[]>([]);
  let theirChange = $state<{ at: string; by: string } | null>(null);
  let knownChange: string | null = null;
  const PRESENCE = 10_000;
  $effect(() => {
    const of = query?.id;
    if (!of || !shown || !projectShown) {
      others = [];
      return;
    }
    knownChange = untrack(() => part.query?.sqlChanged?.at ?? null);
    const beat = async () => {
      try {
        const now = await client.presence(of);
        if (part.query?.id !== of) return;
        others = now.others;
        const changed = now.sqlChanged;
        if (!changed || changed.at === knownChange) return;
        knownChange = changed.at;
        if (changed.by.id === me) return;
        if (Date.now() - part.lastTyped < PRESENCE || part.pending) theirChange = { at: changed.at, by: changed.by.name };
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
  const fromEdaSaid = $derived(originSaid(fromEda));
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
      if (part.loadedId !== id || !part.query) return;
      part.query = { ...part.query, sql: found.sql, parameters: found.parameters, sqlChanged: found.sqlChanged ?? null, fromEda: found.fromEda ?? null };
      part.write(formatted(found.sql), found.parameters);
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
      if (part.loadedId !== id || !part.query) return;
      part.query = { ...part.query, sql: found.sql, parameters: found.parameters, sqlChanged: found.sqlChanged ?? null };
      part.write(formatted(found.sql), found.parameters);
    } catch (error) {
      console.error('Their change of the SQL could not be read', error);
    }
  }

  // The Lenses on its Resources, by the words of its question, for "Lenses on these Resources" (FR-SR-47).
  const lensKey = $derived(query && query.kind === 'query' && !query.lens ? `${query.id}\u0000${visibleIds().join(',')}\u0000${query.question}` : null);
  function visibleIds(): string[] {
    return part.query?.resources.flatMap((resource) => (resource.visible ? [resource.id] : [])) ?? [];
  }
  $effect(() => {
    const key = lensKey;
    const on = visibleIds();
    const of = part.query;
    if (key === null || on.length === 0 || !of) return;
    const words = of.question;
    client.suggestions(on, words).then(
      (found) => lensKey === key && (lensesOn = found),
      (error: unknown) => console.error('The Lenses on these Resources could not be read', error),
    );
  });

  // A run chosen in the panel opens in its history.
  $effect(() => {
    if (opened !== null) tab = 'history';
  });

  // What its tab tells while the User is in another query: a run going, its last run failed, Broken (DEC-UX-236).
  $effect(() => {
    const now = { running: part.running, failed: part.failure !== null, broken: part.broken !== null };
    // What the page that listens reads is its own: this effect follows only the query.
    untrack(() => onstatus?.(id, now));
  });

  /** Its name and question opened in place, the name ready to type (DEC-UX-119), as a click on them does. */
  async function startRename(): Promise<void> {
    if (!part.query) return;
    renaming = { name: part.query.name, question: part.query.question };
    renameFailed = false;
    await tick();
    renameField?.focus();
  }

  /**
   * What can be done to it now, for the quick window (DEC-UX-237, DEC-UX-239): a command for every button of the page
   * that does something to it, of each pair only the one that applies, under one key, so that Recently used keeps it
   * (DEC-UX-242), and what may not be done now greyed, with why
   * (DEC-UX-207). Writing and running it is for who made it, as on the page.
   */
  $effect(() => {
    if (!oncommands) return;
    const found = part.query;
    const tell = oncommands;
    if (!found) {
      untrack(() => tell(id, []));
      return;
    }
    const preview = part.preview;
    const current = part.current;
    const shownRun = part.shownRun;
    const shownPage = part.shownPage;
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
    if (part.atCursor && !preview) {
      const word = part.atCursor;
      const about = { parameter: 'quick.query.info.parameter', table: 'quick.query.info.table', field: 'quick.query.info.field' } as const;
      const meta = t(word.kind === 'table' && word.outside ? 'quick.query.info.outside' : about[word.kind], { name: word.name });
      rows.push(command('info', 'info', t('quick.query.info'), () => part.editor?.explainAtCursor(), { meta, words: t('quick.query.info.words') }));
    }
    if (writes) {
      rows.push(runCommand(found, command));
      // The filter the Pre-flight asks for, as "Add the filter" next to it adds it.
      const note = [...(current?.problems ?? []), ...(current?.warnings ?? [])].find((one) => (one.kind === 'filterRequired' || one.kind === 'noPartitionFilter') && one.fix);
      if (note && (note.kind === 'filterRequired' || note.kind === 'noPartitionFilter') && note.fix) {
        const fix = note.fix;
        const less = note.kind === 'noPartitionFilter' && note.bytesWithFilter !== null ? part.bytes(note.bytesWithFilter) : null;
        rows.push(
          command('filter', 'funnel', t('quick.query.filter'), () => part.write(fix), {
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
        const why = noLensWhy && lens.state !== 'waiting' ? noLensWhy : lens.state === 'waiting' ? t('lens.update.waiting') : undefined;
        rows.push(command('lens', 'arrows-clockwise', t('lens.update.button'), () => (updating = true), { meta: t('quick.query.update.meta', { name: lens.name }), words: t('quick.query.update.words'), ...(why ? { why } : {}) }));
      } else if (go) {
        const open = go;
        const why = noLensWhy ?? (unpublished.length > 0 ? t('quick.query.lens.unpublished', { names: unpublished.map((resource) => resource.displayName).join(', ') }) : undefined);
        rows.push(command('lens', 'aperture', t('quick.query.lens'), () => open(newLensPath(found.id)), { meta: t('quick.query.lens.meta'), words: t('quick.query.lens.words'), ...(why ? { why } : {}) }));
      }
    }
    // Its Project button, as on the page (DEC-UX-318): Add to project in none, or Change project and Remove from project;
    // adding and taking out are a pair, under one key.
    for (const choice of projectChoices) {
      rows.push(command(choice.key === 'move' ? 'project-move' : 'project', choice.icon, choice.label, choice.run, { meta: choice.hint, words: t('quick.project.words') }));
    }
    if ((found.editable ?? found.mine)) rows.push(command('rename', 'pencil-simple', t('quick.query.rename'), () => void startRename(), { meta: t('quick.query.rename.meta'), words: t('quick.query.rename.words') }));
    rows.push(command('fold', 'arrows-in-line-vertical', t('quick.query.fold'), () => part.editor?.foldAll(), { meta: t('quick.query.fold.meta'), words: t('quick.query.fold.words') }));
    // Who of a Group can run it, and what Data Hub sends to BigQuery, once it reads through Source CTEs (DEC-UX-446).
    if (part.sources && groupsToPick) rows.push(command('runnable', 'users-three', t('quick.query.runnable'), () => (runnableShown = true), { meta: t('quick.query.runnable.meta'), words: t('quick.query.runnable.words') }));
    if (part.sources) rows.push(command('sql', 'code', t('quick.query.shownSql'), () => (sqlShown = true), { meta: t('quick.query.shownSql.meta'), words: t('quick.query.shownSql.words') }));
    if (own) rows.push(command('format', 'text-align-left', t('quick.query.format'), () => part.editor?.formatSql(), { meta: t('quick.query.format.meta'), keys: mac ? '⇧⌥F' : 'Shift+Alt+F', words: t('quick.query.format.words') }));
    if (writes) rows.push(command('parameter', 'function', t('quick.query.parameter'), () => part.openParameter(null), { meta: t('quick.query.parameter.meta'), words: t('quick.query.parameter.words') }));
    if (own && found.resources.length < 10) rows.push(command('resource', 'plus', t('quick.query.resource'), () => (part.newSet = { mode: 'add', resource: null }), { meta: t('quick.query.resource.meta'), words: t('quick.query.resource.words') }));
    // One for each of its Resources, as the × on its chip: it starts a new query without it (DEC-UX-73).
    if (writes && found.resources.length > 1) {
      for (const resource of found.resources) {
        rows.push(command(`remove:${resource.id}`, 'minus-circle', t('quick.query.remove', { name: resource.displayName }), () => (part.newSet = { mode: 'remove', resource: resource.id }), { meta: t('quick.query.remove.meta'), words: t('quick.query.remove.words') }));
      }
    }
    if (own && findTables) rows.push(command('table', 'magnifying-glass', t('quick.query.table'), () => (part.finding = true), { meta: t('quick.query.table.meta'), words: t('quick.query.table.words') }));
    if (own && found.resources.length > 0) rows.push(command('copy', 'git-branch', t('quick.query.copy'), () => (part.newSet = { mode: 'same', resource: null }), { meta: t('quick.query.copy.meta'), words: t('quick.query.copy.words') }));
    // The Lenses on its Resources, to reuse one (DEC-UX-73); not on a query used as a Lens (DEC-UX-77).
    if (!found.lens && found.kind === 'query' && part.visible.length > 0) {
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
      rows.push(command('ref', 'copy', t('query.copyRef'), () => void part.copyRef(ref), { meta: t('quick.query.ref.meta', { ref, number: shownRun.number }), words: t('quick.query.ref.words') }));
    }
    // Its two copy buttons, while a result shows (DEC-UX-292).
    if (shownRun && shownPage && tab === 'result') {
      const total = shownPage.totalRows;
      const meta =
        total > ROWS_COPIED
          ? t('quick.query.copyResult.metaFirst', { count: ROWS_COPIED, total, number: shownRun.number })
          : t('quick.query.copyResult.metaAll', { count: total, number: shownRun.number });
      rows.push(command('copy-json', 'brackets-curly', t('quick.query.copyJson'), () => void part.copyResult('json'), { meta, words: t('quick.query.copyResult.words') }));
      rows.push(command('copy-csv', 'file-csv', t('quick.query.copyCsv'), () => void part.copyResult('csv'), { meta, words: t('quick.query.copyResult.words') }));
    }
    rows.push(
      hidden
        ? command('hidden', 'eye', t('quick.query.show'), () => void toggleHidden(), { meta: t('quick.query.show.meta'), words: t('quick.query.show.words') })
        : command('hidden', 'eye-slash-fill', t('quick.query.hide'), () => void toggleHidden(), { meta: t('quick.query.hide.meta'), words: t('quick.query.hide.words') }),
    );
    // Fold the query to a slim bar, so that the result takes the room, or unfold it (DEC-UX-430).
    const side = layout === 'sideBySide';
    rows.push(
      folded
        ? command('pane', side ? 'caret-double-right' : 'caret-double-down', t('query.pane.unfold'), () => fold(false), { meta: t('quick.query.pane.unfold.meta'), words: t('quick.query.pane.unfold.words') })
        : command('pane', side ? 'caret-double-left' : 'caret-double-up', t('query.pane.fold'), () => fold(true), { meta: t('quick.query.pane.fold.meta'), words: t('quick.query.pane.fold.words') }),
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
    const current = part.current;
    const reads = current?.bytes !== null && current?.bytes !== undefined ? part.bytes(current.bytes) : null;
    const words = t('quick.query.run.words');
    const request = found.request;
    if (current?.range === 'request' && request?.state === 'waiting') {
      return command('run', 'paper-plane-tilt', t('query.request.send'), () => undefined, { words, why: t('query.request.waiting', { time: part.since(request.sentAt) }) });
    }
    if (current?.range === 'request' && !current.problems.some((problem) => problem.kind === 'tooLarge') && request?.state !== 'accepted') {
      return command('run', 'paper-plane-tilt', t('query.request.send'), () => void part.openRequest(), {
        words,
        ...(reads ? { meta: t('quick.query.run.request.meta', { bytes: reads }) } : {}),
        ...(current.runnable && !part.checking ? {} : { why: t('query.cannotRun') }),
      });
    }
    const approve = current?.range === 'approve' || current?.range === 'request';
    // Without a Pre-flight of what is written now, Run checks it first and then does what it says (DEC-UX-280).
    const why = part.broken !== null ? t('query.broken.run') : part.running ? t('quick.query.run.running') : current && !current.runnable ? t('query.cannotRun') : null;
    const meta = !current ? t('quick.query.run.checking') : reads ? t(approve ? 'quick.query.run.approve.meta' : 'quick.query.run.meta', { bytes: reads }) : null;
    return command('run', 'play-fill', t(approve ? 'run.approve' : 'run.run'), part.runFromKeys, { keys: mac ? '⌘↵' : 'Ctrl+Enter', words, ...(meta ? { meta } : {}), ...(why ? { why } : {}) });
  }

  async function startNew(fields: NewQuery): Promise<boolean> {
    try {
      const made = await client.create(fields);
      part.newSet = null;
      onmade(made);
      return true;
    } catch (error) {
      console.error('The new query could not be made', error);
      return false;
    }
  }

  /** Saves its name and question, changed in place; a name stays required (DEC-UX-119, FR-SR-45). */
  async function rename(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    if (!part.query || !renaming || renaming.name.trim() === '') return;
    const fields = { name: renaming.name.trim(), question: renaming.question.trim() };
    const of = part.query.id;
    renameSaving = true;
    renameFailed = false;
    try {
      await client.rename(of, fields);
      if (part.query?.id === of) part.query = { ...part.query, ...fields };
      renaming = null;
      onran();
    } catch (error) {
      console.error('The name of the query could not be saved', error);
      renameFailed = true;
    } finally {
      renameSaving = false;
    }
  }

  const collectionName = (collectionId: string | null) => collections?.find((collection) => collection.id === collectionId)?.name ?? '';
  const noLens = $derived(part.known.length > 0 ? 'query.known.hint' : query && query.resources.length === 0 ? 'query.noResources.hint' : null);
  /**
   * The Hidden Fields it reads, each with the Resource that holds it (DEC-UX-432): a Lens reads only what colleagues see,
   * so "Make it a Lens" and "Update the Lens" are greyed and name them, and a line under the question links to Columns.
   */
  const hiddenReads = $derived.by(() => {
    const visible = (query?.resources ?? []).flatMap((resource) => (resource.visible ? [resource] : []));
    return part.hiddenFields.map((name) => ({ name, resource: visible.find((resource) => resource.fields.some((field) => field.name === name)) ?? (visible.length === 1 ? visible[0] : undefined) }));
  });
  const hiddenIn = $derived([...new Map(hiddenReads.flatMap(({ resource }) => (resource ? [[resource.id, resource] as const] : []))).values()]);
  /** Why it cannot become a Lens, as a hover says it: a table outside Data Hub or no Resource first, then a Hidden Field. */
  const noLensWhy = $derived(noLens ? t(noLens) : hiddenReads.length > 0 ? t('quick.query.lens.hidden', { fields: hiddenReads.map(({ name }) => name).join(', ') }) : null);

  const startLine = $derived.by(() => {
    if (!query) return '';
    const date = part.when(query.createdAt);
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
            >{#each tParts('query.unpublished', {}, { names: '' }) as piece, index (index)}{#if 'name' in piece}{#each unpublished as resource, at (resource.id)}{#if at > 0}, {/if}<a
                    href={resourcePath(resource.id)}>{resource.displayName}</a
                  >{/each}{:else}{piece.text}{/if}{/each}</span
          >
        </p>
      {/if}
      {#if query.mine && query.kind === 'query' && hiddenReads.length > 0}
        <!-- The Hidden Fields it reads, for the Owner Unit and the Data Team, with a link to Columns (FR-RC-59, DEC-UX-432). -->
        <p class="meta origin hidden-fields">
          <Icon name="eye-slash" /><span
            >{#each tParts('query.hidden', {}, { fields: '' }) as piece, index (index)}{#if 'name' in piece}{#each hiddenReads as read, at (read.name)}{#if at > 0}{', '}{/if}<span class="mono">{read.name}</span>{/each}{:else}{piece.text}{/if}{/each}{#each hiddenIn as resource (resource.id)}{' '}<a href={resourcePath(resource.id, 'columns')}>{t('query.hidden.columns', { name: resource.displayName })}</a>{/each}</span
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
      {#if part.sources && !part.preview && !folded}
        <!-- With the lines of its Resources, Fold the query stands in the row of the title (DEC-UX-443, DEC-UX-429). -->
        <button type="button" class="pane-fold" aria-label={t('query.pane.fold')} title={t('query.pane.fold.hint')} onclick={() => fold(true)}
          ><Icon name={layout === 'sideBySide' ? 'caret-double-left' : 'caret-double-up'} /></button
        >
      {/if}
      <span class="layouts" role="group" aria-label={t('query.layout')}>
        {#each [['horizontal', 'rows', t('query.layout.horizontal')], ['sideBySide', 'columns', t('query.layout.sideBySide')]] as const as [option, icon, name] (option)}
          <button type="button" aria-pressed={layout === option} aria-label={name} title={name} onclick={() => onlayout?.(option)}><Icon name={icon} /></button>
        {/each}
      </span>
      <!-- No New query here: the panel has it, and the quick window (DEC-UX-252). -->
      <!-- The Project button (DEC-UX-318): Add to project in none; Change project and Remove from project in one. -->
      {#if projectChoices.length > 0}<MenuButton icon="folders-fill" text="Project" variant="outline" label="Project" choices={projectChoices} />{/if}
      <!-- The Lenses on its Resources stand next to Make it a Lens, not on a row of their own (DEC-UX-454). -->
      {#if !query.lens && query.kind === 'query'}{@render lensesButton()}{/if}
      <!-- No Hide here: the eye in the panel and the quick window hide a query (DEC-UX-246). -->
      {#if query.mine && query.kind === 'query' && query.lens}
        <!-- A query used as a Lens overwrites it, after its size check (DEC-UX-77); greyed, it says why (DEC-UX-232). -->
        {#if (noLens || hiddenReads.length > 0) && query.lens.state !== 'waiting'}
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
        {#if noLens || hiddenReads.length > 0 || unpublished.length > 0}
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
        <b class="why-title">{t(part.known.length === 0 && hiddenReads.length > 0 ? 'query.why.hidden.title' : 'query.why.title')}</b>
        {#if part.known.length > 0}
          {t('query.why.known', { count: part.known.length })}
          <span class="why-list">
            {#each part.known as table (table.key)}<span class="why-item"><Icon name={table.layer === null ? 'database' : 'cube'} /><span class="mono">{table.name}</span><span class="meta">{table.layer ?? t('query.known.notInDbt')}</span></span>{/each}
          </span>
          {t('query.why.known.then')}
        {:else if hiddenReads.length > 0}
          {t('query.why.hidden')}
          <span class="why-list">
            {#each hiddenReads as read (read.name)}<span class="why-item"><Icon name="eye-slash" /><span class="mono">{read.name}</span>{#if read.resource}<span class="meta">{read.resource.displayName}</span>{/if}</span>{/each}
          </span>
          {t('query.why.hidden.then', { count: hiddenReads.length })}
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

  {#if part.broken}
    <!-- A Broken query: Run is off and this names what it misses, and since when (FR-SR-53, DEC-UX-160). -->
    {@const lowering = part.broken.clearance && editable ? loweringOf(part.broken.clearance, part.broken.name) : null}
    <div class="broken">
      <Callout icon="link-break-fill" tone="urgent">
        {#snippet action()}
          {#if lowering}
            <!-- The lowering that lets it run for its User again, in one click; it is never lowered for them (FR-SR-83, DEC-UX-447). -->
            <Button variant="outline" onclick={() => void part.lower(lowering.source, lowering.field, lowering.form)}>{t('query.lower', { form: formSaid(lowering.form) })}</Button>
          {/if}
        {/snippet}
        <b>{t(part.broken.clearance ? 'query.broken.title.clearance' : 'query.broken.title')}</b>
        {#if clearanceShort(part.broken)}
          <!-- For whoever runs it alone: a field in a form their Clearances do not give now (FR-SR-83). -->
          {clearanceShort(part.broken)}
        {:else if hiddenMissing(part.broken)}
          {@const hidden = hiddenMissing(part.broken)!}
          <!-- A Hidden Field: who hid it and when, rather than gone (TR-SR-54). -->
          {t('query.broken.hidden', { name: hidden.name, by: hidden.by, date: formatDay(hidden.at, currentLanguage()) })}
        {:else}
          {t('query.broken.text', { missing: missingOfQuery(part.broken, query.resources) ?? '', date: formatDay(part.broken.since.slice(0, 10), currentLanguage()) })}
        {/if}
      </Callout>
    </div>
  {/if}

  <!-- The query and its result split the height that is left (DEC-UX-144), above each other or side by side (DEC-UX-143). -->
  <div class="work" class:side={layout === 'sideBySide'} class:folded class:dragging bind:this={work} style:--split="{split}%">
    {#if folded}
      <!-- The query folded (DEC-UX-429, DEC-UX-430): a slim bar that says only "Query"; a click anywhere on it unfolds the query as it was. -->
      <button type="button" class="fold-bar" bind:this={foldBar} aria-label={t('query.pane.unfold')} title={t('query.pane.unfold')} onclick={() => fold(false)}>
        <Icon name={layout === 'sideBySide' ? 'caret-double-right' : 'caret-double-down'} /><span>{t('query.pane.name')}</span>
      </button>
    {/if}
    <QueryPartQuery {part} {nonce} {collections} {layout} sets {summaryOf} finds={!!findTables} hidden={folded} onfold={() => fold(true)} />

    <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
    <div
      class="divider"
      hidden={folded}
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

    <QueryPartResult {part} tabs={resultTabs} instead={tab === 'history' ? historyList : undefined} />
  </div>
  </div>

  {#if part.newSet}
    <NewSetSheet
      {query}
      sql={part.sql}
      parameters={part.parameters}
      {collections}
      mode={part.newSet.mode}
      resource={part.newSet.resource}
      onclose={() => (part.newSet = null)}
      onstart={startNew}
      onchange={editable && query.kind === 'query' ? part.changeResources : undefined}
      lensesOn={(on, words) => client.suggestions(on, words)}
      ctesOf={(text, ids) => client.ctes(text, { resources: ids })}
    />
  {/if}

  {#if part.finding && findTables}
    <FindTableSheet
      queryName={query.name}
      sql={part.sql}
      find={findTables}
      ctesOf={(text, keys) => client.ctes(text, { tables: keys })}
      onadd={(next) => {
        part.sql = next;
        part.finding = false;
      }}
      onresource={(table) => {
        const id = (collections ?? []).flatMap((collection) => collection.resources).find((item) => item.key === table.key)?.id;
        part.finding = false;
        if (id) part.newSet = { mode: 'add', resource: id };
      }}
      onclose={() => (part.finding = false)}
    />
  {/if}

  {#if runnableShown && groupsToPick}
    <RunnableBySheet
      groups={groupsToPick}
      load={(group) => client.runnable(id, group)}
      lower={editable ? (lowerings) => part.lowerAll(lowerings) : undefined}
      said={(problem) => part.said(problem)}
      form={(form) => formSaid(form)}
      onclose={() => (runnableShown = false)}
    />
  {/if}
  {#if sqlShown}
    <ShowSqlSheet load={() => client.shownSql(id)} said={(problem) => part.said(problem)} onclose={() => (sqlShown = false)} />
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
      preflight={part.current}
      {client}
      onclose={() => (updating = false)}
      onupdated={(lens) => {
        updating = false;
        onlens(lens);
      }}
    />
  {/if}
{:else}
  <Loading />
{/if}

<!-- The Lenses on its Resources, in the row of the title (DEC-UX-454); a query used as a Lens already is one (DEC-UX-77). -->
{#snippet lensesButton()}
  <!-- Only how many, its full name on a hover; "Lenses" while they are looked up (DEC-UX-260). -->
  <Button variant="outline" disabled={!lensesOn} title={`${t('quick.query.lenses')}\n${t('lenses.sheet.hint')}`} onclick={() => (lensesOpen = true)}
    ><Icon name="aperture" />{lensesOn ? t('query.lensesOn', { count: lensesOn.exact.length + lensesOn.more.length }) : t('query.lensesOn.looking')}</Button
  >
{/snippet}

<!-- The result and its History, as two tabs over the result (DEC-UX-74). -->
{#snippet resultTabs()}
  <Segmented
    options={[
      { value: 'result', label: part.stopped && !part.preview ? t('query.stopped.tab') : part.shownRun ? t('query.resultOf', { number: part.shownRun.number }) : t('query.result') },
      { value: 'history', label: t('query.historyTab', { count: part.query?.runs ?? 0 }) },
    ]}
    bind:value={tab}
    label={t('query.resultTabs')}
    surface="sub"
  />
{/snippet}

{#snippet historyList()}
  <QueryHistory
    runs={part.history}
    shown={part.shownRun?.number ?? null}
    flash={typeof opened === 'number' ? opened : null}
    readonly={!editable}
    loading={part.loadingHistory}
    start={startLine}
    when={part.when}
    onpreview={part.openPreview}
    onapply={part.apply}
    onmore={() => part.loadHistory(part.history?.at(-1)?.number)}
    notCleared={(run) => part.notClearedOf(run) !== null}
  />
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
  /* The query folded to a slim bar (DEC-UX-430): above the result, a bar along the top with "Query" across; next to it, a
     bar on the left with the word upright, read from the bottom up. The result takes the rest. */
  .work.folded { grid-template-rows: 44px minmax(0, 1fr); row-gap: 14px; }
  .work.side.folded { grid-template-rows: minmax(0, 1fr); grid-template-columns: 44px minmax(0, 1fr); column-gap: 14px; }
  .divider[hidden] { display: none; }
  .fold-bar { display: flex; align-items: center; gap: 10px; min-width: 0; min-height: 0; padding: 0 18px; border: 0; border-radius: var(--radius-xl); background: var(--card);
    font-family: var(--font-family); font-size: var(--text-small); font-weight: var(--weight-medium); letter-spacing: 0.02em; color: var(--text-secondary); text-align: left; cursor: pointer; overflow: hidden; }
  .side .fold-bar { flex-direction: column; padding: 18px 0; gap: 14px; }
  .side .fold-bar span { writing-mode: vertical-rl; transform: rotate(180deg); }
  .fold-bar :global(svg) { flex: none; font-size: 15px; color: var(--text-muted); }
  .fold-bar:hover, .fold-bar:hover :global(svg) { color: var(--text-primary); }
  .fold-bar:focus-visible { outline: 2px solid var(--text-secondary); outline-offset: 2px; }
  .divider { display: flex; align-items: center; justify-content: center; cursor: row-resize; touch-action: none; }
  .side .divider { cursor: col-resize; }
  .divider::before { content: ''; width: 44px; height: 4px; border-radius: var(--radius-pill); background: var(--tint-active); transition: background var(--motion-fold) ease; }
  .side .divider::before { width: 4px; height: 44px; }
  .divider:hover::before, .divider:focus-visible::before, .dragging .divider::before { background: var(--text-muted); }
  .divider:focus-visible { outline: none; }
  .pane-fold { width: 34px; height: 34px; border: 0; border-radius: 50%; background: none; color: var(--text-muted); display: inline-flex; align-items: center; justify-content: center; font-size: 15px; cursor: pointer; }
  .pane-fold:hover { background: var(--tint-active); color: var(--text-primary); }
  .pane-fold:focus-visible { outline: 2px solid var(--text-secondary); }
  .layouts { display: inline-flex; gap: 2px; padding: 2px; border-radius: var(--radius-pill); background: var(--surface-sub); }
  .layouts button { width: 30px; height: 30px; border: 0; border-radius: var(--radius-pill); background: none; color: var(--text-muted); display: inline-flex; align-items: center; justify-content: center; font-size: 15px; cursor: pointer; }
  .layouts button[aria-pressed='true'] { background: var(--card); color: var(--text-primary); }
  .layouts button:focus-visible { outline: 2px solid var(--text-secondary); }
  .sheet-over { display: block; margin: 0 0 2px; }
  .sheet-intro { display: block; line-height: 1.5; margin: 8px 0 0; }
  .sheet-lenses { flex: 1; overflow: auto; margin: 4px -4px 0; padding: 0 4px; }
  .text-link { all: unset; cursor: pointer; text-decoration: underline; text-underline-offset: 3px; }
  .text-link:focus-visible { outline: 2px solid var(--text-secondary); }
  .presence { display: flex; align-items: center; gap: 6px; margin: 4px 0 0; }
  .presence.changed { color: var(--text-secondary); }
</style>
