<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import DragGhost from '@datahub/ui/components/DragGhost.svelte';
  import EnvRibbon from '@datahub/ui/marks/EnvRibbon.svelte';
  import type { RailItem } from '@datahub/ui/components/Rail.svelte';
  import Toast from '@datahub/ui/components/Toast.svelte';
  import { addTexts, setLanguage, currentLanguage, type Language } from '@datahub/ui/foundations/texts.svelte.js';
  import { tokenPixels } from '@datahub/ui/foundations/tokens.js';
  import { t } from '@datahub/ui/foundations/texts.svelte.js';
  import IconButton from '@datahub/ui/primitives/IconButton.svelte';
  import { levelName } from '@datahub/ui/foundations/levels.js';
  import Loading from '@datahub/ui/primitives/Loading.svelte';
  import { NotFound as Missing, onPermissionRefused, onSignedOut } from './lib/api.js';
  import { Backgrounds } from './lib/background.svelte.js';
  import { createCatalogue, type Collection, type LogEntry, type Resource, type ResourceDetail, type ToComplete } from './lib/catalogue.js';
  import { type ChartsOverview, createCharts } from './lib/charts.js';
  import type { EdaOrigin, EdaView, OpenInQueryAsk, ProbeKey } from '@datahub/contracts/eda';
  import { createEda, type EdaList, type EdaRecorder, type EdaTable, type EdaTalk, isNew, startPassed, tableFrom } from './lib/eda.js';
  import { listSql } from './lib/edaRelations.js';
  import { dragging, type Mover } from './lib/dragging.svelte.js';
  import type { Config } from './lib/config.js';
  import { createIdentity, type GroupSummary, SignedOut, type Me } from './lib/identity.js';
  import {
    type Conversation,
    type Counts,
    createMessages,
    type Filter,
    LIST_ASKED,
    type Message,
    MESSAGE_MARKS,
    type MessageMark,
    REPORT,
    SUBJECT_TITLES,
    WRITTEN_ON,
    type WrittenKind,
    type WrittenOn,
  } from './lib/messages.js';
  import { initialsOf } from './lib/initials.js';
  import { type OpenedFrom, provideLearning } from './lib/learning-context.js';
  import { type Card, cardsIn, createLearning, drawExample, LEVELS, type LevelId, type Progress, type Step, suggestedLevels, topicOf, writtenCards } from './lib/learning.js';
  import { createQuery, type DeletedLens, type Lens, LensDeleted, type LensItem, type Run } from './lib/query.js';
  import { createRegistry } from './lib/registry.js';
  import { digitOf, type FlagMark, keyed, markOf, modLabel, onMac, placeOf, type QueryStatus, withMod } from './lib/flags.js';
  import { ALL_PROJECTS, createProjects, isDeleted, moved as reordered, type Project, type ProjectItem, projectPath } from './lib/projects.js';
  import { type QuickRow, used } from './lib/quick.js';
  import { quickSearchOf } from './lib/quickSearch.js';
  import { provideScreenCommands } from './lib/commands.svelte.js';
  import { collectionPath, edaCellPath, type EdaSheetHow, edaPath, GROUPS, partTag, learningPath, lensPath, messagesOnPath, myPagePath, NEW_COLLECTION, NEW_QUERY, objectPath, probePath, queryPath, resourcePath, route } from './lib/routes.js';
  import { Router } from './lib/router.svelte.js';
  import { can, mayQuery, NO_PERMISSIONS, PERMISSION_KEYS, PERMISSION_TEXTS, permissionValue, rangesOf, reach, sees } from './lib/permissions.js';
  import { ADMIN_TOOLS, type AdminTool, SECTIONS, sectionFor, sectionLabel, toolsFor } from './lib/sections.js';
  import { createSession, SignInProblem } from './lib/session.js';
  import { Settings } from './lib/settings.svelte.js';
  import { ThemeOnScreen } from './lib/theme.svelte.js';
  import AdminPanel from './screens/AdminPanel.svelte';
  import type { SummaryData } from './screens/ResourceSummaryWindow.svelte';
  import AdminExcelKeys from './screens/AdminExcelKeys.svelte';
  import AdminPermissionGroups from './screens/AdminPermissionGroups.svelte';
  import AdminUsers from './screens/AdminUsers.svelte';
  import AdminWebhooks from './screens/AdminWebhooks.svelte';
  import AdminWithdrawn from './screens/AdminWithdrawn.svelte';
  import ChartPage from './screens/ChartPage.svelte';
  import ChartsPanel from './screens/ChartsPanel.svelte';
  import EdaFlow from './screens/EdaFlow.svelte';
  import EdaPage from './screens/EdaPage.svelte';
  import EdaPanel from './screens/EdaPanel.svelte';
  import CollectionPage from './screens/CollectionPage.svelte';
  import CollectionsPanel from './screens/CollectionsPanel.svelte';
  import CollectionsStart from './screens/CollectionsStart.svelte';
  import FolderPage from './screens/FolderPage.svelte';
  import GroupsPage from './screens/GroupsPage.svelte';
  import LearningCardPage from './screens/LearningCardPage.svelte';
  import LearningPanel from './screens/LearningPanel.svelte';
  import LearningSee from './screens/LearningSee.svelte';
  import LearningStart from './screens/LearningStart.svelte';
  import LearningWindow from './screens/LearningWindow.svelte';
  import LensNew from './screens/LensNew.svelte';
  import LensGone from './screens/LensGone.svelte';
  import LensPage from './screens/LensPage.svelte';
  import MessageCentre from './screens/MessageCentre.svelte';
  import MessagesPanel from './screens/MessagesPanel.svelte';
  import MessagesSheet from './screens/MessagesSheet.svelte';
  import MessageWindow from './screens/MessageWindow.svelte';
  import MyPage from './screens/MyPage.svelte';
  import NotFound from './screens/NotFound.svelte';
  import QueryNew from './screens/QueryNew.svelte';
  import { day } from '@datahub/ui/foundations/when.js';
  import QueryFlags from './screens/QueryFlags.svelte';
  import ProjectSheet from './screens/ProjectSheet.svelte';
  import AllProjects from './screens/AllProjects.svelte';
  import ProjectPage from './screens/ProjectPage.svelte';
  import QueryPanel from './screens/QueryPanel.svelte';
  import QuickWindow from './screens/QuickWindow.svelte';
  import PublishFlow from './screens/PublishFlow.svelte';
  import { flowBox } from './lib/flowBox.svelte.js';
  import { FLOW_PLACES, type FlowStepId } from './lib/flowBox.js';
  import ResourcePage from './screens/ResourcePage.svelte';
  import AppShell from './templates/AppShell.svelte';
  import SignIn from './templates/SignIn.svelte';
  import { TEXTS } from './texts/index.js';

  let { config }: { config: Config } = $props();

  addTexts(TEXTS);
  const session = createSession();
  const identity = $derived(createIdentity(config, session));
  const catalogue = $derived(createCatalogue(config, session));
  const registry = $derived(createRegistry(config, session));
  const queries = $derived(createQuery(config, session));
  const projectsClient = $derived(createProjects(config, session));
  const messages = $derived(createMessages(config, session));
  /** eda, the EDA of each Resource, for a User who may explore Resources (TR-ED-07). */
  const edaClient = $derived(createEda(config, session));
  const learning = $derived(createLearning(config, session));
  /** semgraph, whose gallery Charts shows; open to everyone, so without Access Token (TR-PF-34). */
  const charts = $derived(createCharts(config));
  const router = new Router();
  const themeOnScreen = new ThemeOnScreen();

  type Status =
    | { readonly kind: 'starting' }
    | { readonly kind: 'signedOut'; readonly problem?: string; readonly account?: string }
    | { readonly kind: 'signedIn'; readonly me: Me; readonly settings: Settings; readonly backgrounds: Backgrounds };
  let status = $state<Status>({ kind: 'starting' });
  /** The Groups the User is in or manages, for My page, read when it opens: undefined while they come, null when they did not. */
  let groups: readonly GroupSummary[] | null | undefined = $state();
  /** For the Data Team, the Resources that wait for a Collection, read when Data Hub starts (FR-SR-35). */
  let waiting: readonly Resource[] | undefined = $state();
  /** For a Data Admin, the Resources whose model type is incomplete, read with the panel (FR-CO-45). */
  let toComplete: readonly ToComplete[] | undefined = $state();
  /** Every Collection the User sees, read when Data Hub starts and after a change (FR-CO-18). */
  let collections: readonly Collection[] | undefined = $state();
  /** Grows after a new query, a run or a Request: the panel of Query reads its periods again (DEC-UX-139). */
  let queriesVersion = $state(0);
  /**
   * The name of the query that is open, for the breadcrumb; the Project it is in, and whether the User writes it, for
   * the row on top (DEC-UX-282).
   */
  let queryName: { id: string; name: string; project?: { id: string; name: string } | null; editable?: boolean; kind?: string } | undefined = $state();
  /** A query hidden or shown again from the panel, which its page then shows so (DEC-UX-138). */
  let queryHidden: { id: string; hidden: boolean } | undefined = $state();
  /** The name of a new query being made: it stands in the panel as not run yet. */
  let draft = $state('');
  /** The Lenses the User sees, for the panel of Collections and the page of a Collection (FR-CO-28, FR-CO-36). */
  let lenses: readonly LensItem[] | undefined = $state();
  /** The Lens whose page is open: undefined while it comes, null when it does not exist or may not be seen. */
  /** The Lens whose page or Edit is open: undefined while it comes, null when there is none; a deleted one says how (FR-LE-18). */
  let openedLens: { id: string; lens?: Lens | null; deleted?: DeletedLens } | undefined = $state();
  /** The Resource whose page is open: undefined while it comes, null when it does not exist or may not be seen. */
  let opened: { id: string; resource?: ResourceDetail | null; log?: readonly LogEntry[] } | undefined = $state();
  /** How many conversations for the User moved since they read them, on Messages in the rail (FR-CV-06). */
  let unread = $state(0);
  /** For the Data Team, the deliveries of the webhook to look at, for the panel of Admin (FR-AR-19). */
  let webhooksToLookAt: number | undefined = $state();
  /** How many Excel keys are active, for the panel of Admin, once its page told (FR-PL-03). */
  let activeKeys: number | undefined = $state();
  /** How many Users and Permission groups there are, for the panel of Admin, once their pages told (FR-PL-06, FR-PL-09). */
  let userCount: number | undefined = $state();
  let groupCount: number | undefined = $state();
  let withdrawnCount: number | undefined = $state();
  /** The Permission group Users shows, as "see them on Users" of a group asks (FR-PL-09). */
  let usersOf: string | null = $state(null);
  /** The view of the Message Centre chosen in its panel, and what it holds: null when it could not be read. */
  // It opens on what moved since the User last looked (DEC-UX-136).
  let messageFilter = $state<Filter>({ view: 'unread' });
  let centre: { messages: Message[]; counts: Counts } | null | undefined = $state();
  /** The Message opened in the Message Centre or in context: undefined while it comes, null when it could not be read. */
  let openedMessage: { id: string; message?: Conversation | null } | undefined = $state();
  /** What a person wrote on the object whose page is open, for "Messages" and its slide-in (FR-CV-07). */
  let onObject: { key: string; messages?: Conversation[]; kinds?: readonly string[] } | undefined = $state();
  /** The written Learning Cards this page shows: a draft only outside prod (DEC-LR-25). */
  const shownCards = $derived(writtenCards(config.environment));
  /** The same cards in a language, once its translations are read; in English until then. */
  let translated: { language: Language; cards: ReadonlyMap<string, Card> } | undefined = $state();
  const localCards = $derived(translated?.language === currentLanguage() ? translated.cards : shownCards);
  /** What semgraph offers, for Charts, in the language it was read in: null when semgraph did not answer (FR-CH-06). */
  let chartsOverview: { language: Language; overview: ChartsOverview | null } | undefined = $state();
  /** The language the overview of semgraph was last asked in, so that it is asked once per language. */
  let chartsAsked: Language | undefined;
  /** What the User did with the Learning Cards, read when the Learning Centre opens (FR-LR-32): null when it could not be read. */
  let progress: readonly Progress[] | null | undefined = $state();
  /** A Learning Level the start screen of the Learning Centre unfolds in its panel. */
  let unfoldLevel: { id: LevelId } | undefined = $state();
  /** The step the page of a card opens on, asked for by See it on its own; taken when that page opens. */
  let openOn: { card: string; step: Step } | undefined;
  /** A page explains its system text: the progress and the translations are read, once (FR-LR-36). */
  let learningWanted = $state(false);
  /** The card open in the floating window, over the page, and where it was opened from (FR-LR-12). */
  let windowCard: { card: string; from: OpenedFrom } | undefined = $state();
  provideLearning({
    get shown() {
      return shownCards;
    },
    get cards() {
      return localCards;
    },
    get progress() {
      return progress;
    },
    get window() {
      return windowCard;
    },
    want: () => (learningWanted = true),
    open: (card, from) => (windowCard = { card, from }),
    seen: (card) => {
      if (progress && !progress.some((one) => one.card === card)) openStep(card, 'core');
    },
    understand: (card, understood) => understandCard(card, understood),
  });

  /** A sign-in that went wrong comes back with its code in the address, and a refused account in the fragment. */
  function takeProblem(): { problem?: string; account?: string } {
    const problem = new URLSearchParams(location.search).get('error') ?? undefined;
    const account = new URLSearchParams(location.hash.slice(1)).get('account') ?? undefined;
    if (problem || account) {
      // The router keeps the query of the address: it leaves with the problem, so that signing in again does not bring it back.
      router.go(location.pathname, { replace: true });
    }
    return { problem, account };
  }

  function signedOut(problem?: string, account?: string): void {
    setLanguage('nl');
    status = { kind: 'signedOut', problem, account };
  }

  onMount(async () => {
    const { problem, account } = takeProblem();
    try {
      if (!(await session.accessToken())) {
        return signedOut(problem, account);
      }
      const [me, values] = await Promise.all([identity.me(), identity.settings()]);
      const settings = new Settings(
        values,
        (key, value) => identity.saveSetting(key, value),
        (key) => identity.removeSetting(key),
      );
      status = { kind: 'signedIn', me, settings, backgrounds: new Backgrounds(settings) };
    } catch (error) {
      if (error instanceof SignInProblem) {
        return signedOut(error.code);
      }
      if (error instanceof SignedOut) {
        return signedOut();
      }
      throw error;
    }
  });

  const settings = $derived(status.kind === 'signedIn' ? status.settings : undefined);
  /** Light or dark: always the system's, unless switched in the rail for this session (DEC-UX-172). */
  const theme = $derived(themeOnScreen.current);
  /**
   * The Permissions of the User, from `GET /me` (FR-PL-14): what the rail, the pages and their actions show, never a
   * role. Before the sign-in, every Permission is no.
   */
  const permissions = $derived(status.kind === 'signedIn' ? status.me.permissions : NO_PERMISSIONS);
  /** The tools of Admin the User may open, chosen in `admin.open`. */
  const adminTools: AdminTool[] = $derived(toolsFor(permissions));
  const page = $derived(route(router.path, adminTools));
  // The filter a group asked of Users holds while Users is open, not on a later visit.
  $effect(() => {
    if (!(page.kind === 'admin' && page.tool === 'users')) usersOf = null;
  });

  let themed = false;
  $effect(() => {
    const root = document.documentElement;
    // Day and night switch at once: every transition is off until the new colours are on screen (DEC-UX-149).
    if (themed && root.dataset.theme !== theme) {
      root.classList.add('theme-switching');
      root.dataset.theme = theme;
      void root.offsetHeight;
      requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('theme-switching')));
    } else {
      root.dataset.theme = theme;
    }
    themed = true;
  });
  $effect(() => {
    if (settings) {
      setLanguage(settings.values.language ?? 'nl');
    }
  });
  // Once it is known who signs in: Admin opens on the first tool the User may open.
  $effect(() => {
    if (page.kind === 'redirect' && status.kind !== 'starting') {
      router.go(page.to, { replace: true });
    }
  });
  $effect(() => {
    if (status.kind === 'signedIn' && page.kind === 'me' && groups === undefined) {
      identity.groups().then(
        (found) => (groups = found),
        () => (groups = null),
      );
    }
  });
  /** The Groups the User is in, by name, to own a new Collection made with a Lens (DEC-CO-24, DEC-UX-200). */
  const groupsOfUser = async () => (await identity.groups()).filter((group) => group.isMember).map(({ id, name }) => ({ id, name }));
  /**
   * The Groups the User is in changed, on Groups: the next Access Token carries them, at once (FR-UM-19), and what
   * the page shows from them is read again: who they are, My page and the Collections they own.
   */
  async function membershipChanged(): Promise<void> {
    session.renew();
    groups = undefined;
    try {
      const me = await identity.me();
      if (status.kind === 'signedIn') status = { ...status, me };
    } catch (error) {
      console.error('Who the User is could not be read again', error);
    }
    refresh();
  }
  /** Who sees all of the catalogue sees the Resources without a Collection too (DEC-PL-02, FR-SR-35). */
  const seesAll = $derived(sees(permissions) === 'all');
  /** Who may explore Resources sees the section EDA and Start the EDA (`eda.use`, FR-ED-01). */
  const mayExplore = $derived(can(permissions, 'eda.use'));
  /** The EDAs of the Resources the User sees, for the panel of EDA: undefined until read, null when eda did not answer (FR-ED-03). */
  let edas: EdaList | null | undefined = $state();
  /** Reads the EDAs again, after one started, ran or was read. */
  function readEdas(): void {
    edaClient.list().then(
      (found) => (edas = found),
      (error: unknown) => {
        console.error('The EDAs could not be read', error);
        edas = null;
      },
    );
  }
  // The panel of EDA reads the EDAs when the section opens.
  $effect(() => {
    if (status.kind === 'signedIn' && mayExplore && section?.id === 'eda' && untrack(() => edas) === undefined) readEdas();
  });

  /** The Permission a service last refused for, by its name, for the line on screen (EC-PL-01); a new key shows it again. */
  let lost = $state({ key: 0, name: '' });
  /**
   * A service refused for a Permission the User lacks (EC-PL-01): what they may do changed since their Access Token
   * was made. It is renewed, their Permissions read again, and the page shows what they may do now.
   */
  async function permissionLost(permission: string): Promise<void> {
    session.renew();
    try {
      const me = await identity.me();
      if (status.kind === 'signedIn') status = { ...status, me };
    } catch (error) {
      console.error('The Permissions could not be read again', error);
    }
    const known = PERMISSION_KEYS.find((key) => key === permission);
    lost = { key: lost.key + 1, name: known ? t(PERMISSION_TEXTS[known].name) : permission };
  }
  $effect(() => onPermissionRefused((permission) => void permissionLost(permission)));
  // The session ended while the User worked: the sign-in, which brings them back to this page, not a loader.
  $effect(() =>
    onSignedOut(() => {
      if (status.kind === 'signedIn') signedOut();
    }),
  );

  /** What was moved last, and where to, for the line on screen (DEC-UX-157); a new key shows it again. */
  let moved = $state({ key: 0, name: '', to: '', failed: false });
  /** Moves something of a Collection into one of its folders, or to its top, and says where it went (FR-CO-40). */
  const move: Mover = async (collection, item, to) => {
    try {
      await catalogue.move(collection.id, item.kind, item.id, to?.id ?? null);
      await refresh();
      moved = { key: moved.key + 1, name: item.name, to: to?.name ?? collection.name, failed: false };
    } catch (error) {
      console.error(`${item.name} could not be moved`, error);
      moved = { key: moved.key + 1, name: item.name, to: '', failed: true };
    }
  };

  /**
   * Reads again what the panel shows: the Collections, for who sees all the Resources that wait, and for a Data Admin
   * the Resources to complete, which the panel leaves out when they cannot be read (FR-CO-45).
   */
  async function refresh(): Promise<void> {
    const read = [
      catalogue.collections().then((found) => (collections = found)),
      ...(seesAll ? [catalogue.waiting().then((found) => (waiting = found))] : []),
    ];
    if (can(permissions, 'resources.assign')) {
      catalogue.toComplete().then(
        (found) => (toComplete = found),
        (error: unknown) => {
          toComplete = undefined;
          console.error('The Resources to complete could not be read', error);
        },
      );
    } else {
      toComplete = undefined;
    }
    // The panel shows the Collections even when query does not tell the Lenses.
    queries.lenses().then(
      (found) => (lenses = found),
      (error: unknown) => console.error('The Lenses could not be read', error),
    );
    await Promise.all(read).catch((error: unknown) => console.error('The Collections could not be read', error));
  }
  /** The last runs of the query that is open, which unfolds to them in the panel (DEC-UX-74). */
  let currentRuns: readonly Run[] | undefined = $state();
  const openQuery = $derived(page.kind === 'query' ? page.id : undefined);
  function readRuns(id: string): void {
    queries.runs(id, { limit: 3 }).then(
      (found) => {
        if (openQuery === id) currentRuns = found;
      },
      (error: unknown) => console.error('The runs could not be read', error),
    );
  }
  $effect(() => {
    currentRuns = undefined;
    if (openQuery && status.kind === 'signedIn') readRuns(openQuery);
  });
  /** Reads again the queries in the panel of Query, after a new one, a run or a Request. */
  async function refreshQueries(): Promise<void> {
    if (openQuery) readRuns(openQuery);
    queriesVersion += 1;
  }
  /** Grows when the User asks to read the queries again: the page of a Project open then reads itself again too. */
  let refreshed = $state(0);
  /**
   * The User reads the queries again, with ↻ in the panel or the quick window (DEC-UX-163, DEC-UX-254): the panel, and
   * the Projects too, their row and the page of one, as Claude may have made or moved queries in them meanwhile.
   */
  function refreshAll(): void {
    void refreshQueries();
    refreshProjects();
    refreshed += 1;
  }
  // Query opens on the last query of the User, or on a new one when they have none; previews, Lenses and hidden queries do not count (DEC-UX-137).
  $effect(() => {
    if (status.kind !== 'signedIn' || page.kind !== 'start' || page.section.id !== 'query' || !mayQuery(permissions)) return;
    queries.list(false, { show: [], limit: 1 }).then(
      ([last]) => page.kind === 'start' && page.section.id === 'query' && router.go(last ? queryPath(last.id) : NEW_QUERY, { replace: true }),
      (error: unknown) => console.error('The last query could not be read', error),
    );
  });
  // The name of the query that is open, for the breadcrumb; again after a rename.
  $effect(() => {
    if (status.kind !== 'signedIn' || page.kind !== 'query') return;
    const id = page.id;
    void queriesVersion;
    queries.get(id).then(
      (found) => (queryName = { id, name: found.name, project: found.project ?? null, editable: found.editable ?? found.mine, kind: found.kind }),
      () => undefined,
    );
  });
  $effect(() => {
    const language = currentLanguage();
    if ((section?.id !== 'learning' && !learningWanted) || translated?.language === language) return;
    cardsIn(language, shownCards).then((cards) => (translated = { language, cards }));
  });
  // Charts reads what semgraph offers when it opens, and again in another language.
  $effect(() => {
    const language = currentLanguage();
    if (status.kind !== 'signedIn' || section?.id !== 'charts' || chartsAsked === language) return;
    chartsAsked = language;
    charts.overview(language).then(
      (overview) => (chartsOverview = { language, overview }),
      (error: unknown) => {
        console.error('semgraph did not give its charts', error);
        chartsOverview = { language, overview: null };
        chartsAsked = undefined;
      },
    );
  });
  const chartsShown = $derived(chartsOverview?.language === currentLanguage() ? chartsOverview.overview : undefined);
  $effect(() => {
    if (status.kind === 'signedIn' && (section?.id === 'learning' || learningWanted) && progress === undefined) {
      learning.progress().then(
        (found) => (progress = found),
        (error: unknown) => {
          console.error('The progress in the Learning Centre could not be read', error);
          progress = null;
        },
      );
    }
  });
  /** What the User did with a card, as catalogue keeps it now. */
  function keepProgress(card: string, entry: Progress | undefined): void {
    progress = [...(progress ?? []).filter((one) => one.card !== card), ...(entry ? [entry] : [])];
  }
  /** The User opened a step of a card: it is seen, and Continue opens it there (FR-LR-32). */
  function openStep(card: string, step: Step): void {
    openOn = undefined;
    learning.open(card, step).then(
      (entry) => keepProgress(card, entry),
      (error: unknown) => console.error(`The progress on ${card} could not be kept`, error),
    );
  }
  /** "I understand it", or undone: shown at once, then as catalogue keeps it (FR-LR-28). */
  function understandCard(card: string, understood: boolean): void {
    const before = progress?.find((one) => one.card === card);
    const now = new Date().toISOString();
    keepProgress(card, { card, seenAt: before?.seenAt ?? now, lastAt: now, step: before?.step ?? 'why', understoodAt: understood ? now : null });
    learning.understand(card, understood).then(
      (entry) => keepProgress(card, entry),
      (error: unknown) => {
        console.error(`Understanding ${card} could not be kept`, error);
        keepProgress(card, before);
      },
    );
  }
  /** The step a card opens on: the one asked for, or where the User stopped while they do not understand it yet. */
  function startOf(card: string): Step {
    if (openOn?.card === card) return openOn.step;
    const entry = progress?.find((one) => one.card === card);
    return entry && !entry.understoodAt ? entry.step : 'why';
  }
  const drawCard = (chart: Parameters<typeof drawExample>[1], drawn: 'light' | 'dark') => drawExample(config, chart, drawn);
  let started = false;
  $effect(() => {
    if (status.kind === 'signedIn' && !started) {
      started = true;
      refresh();
    }
  });
  $effect(() => {
    if (status.kind !== 'signedIn' || page.kind !== 'resource' || opened?.id === page.id) {
      return;
    }
    const id = page.id;
    opened = { id };
    const missing = (error: unknown) => {
      if (opened?.id !== id) {
        return;
      }
      if (error instanceof Missing) {
        opened = { id, resource: null };
      } else {
        console.error(`The Resource ${id} could not be read`, error);
      }
    };
    catalogue.resource(id).then((resource) => opened?.id === id && (opened = { ...opened, resource }), missing);
    catalogue.log(id).then((log) => opened?.id === id && (opened = { ...opened, log }), missing);
  });

  /**
   * The Resource of the Flow Box (DEC-UX-299), read afresh each time it opens and each time the User goes elsewhere,
   * and taken from the page of the Resource while that is open, so that a step ticks as soon as it is saved. Nothing of
   * it is stored (DEC-UX-306).
   */
  let flowResource: ResourceDetail | undefined = $state();
  /** The Resource the Flow Box guides through publishing, while that is the flow open. */
  const publishing = $derived(flowBox.open?.flow === 'publish' ? flowBox.open.resource : undefined);
  $effect(() => {
    const id = publishing;
    void router.path;
    if (!id) {
      flowResource = undefined;
      return;
    }
    const shown = untrack(() => opened);
    if (shown?.id === id && shown.resource) {
      flowResource = shown.resource;
      return;
    }
    catalogue.resource(id).then(
      (found) => publishing === id && (flowResource = found),
      (error: unknown) => {
        if (error instanceof Missing && publishing === id) flowBox.close();
        else console.error(`The Resource ${id} of the Flow Box could not be read`, error);
      },
    );
  });
  $effect(() => {
    if (opened?.resource && opened.id === publishing) flowResource = opened.resource;
  });

  /** In a narrow window, opening the Flow Box folds the panel to make room (DEC-UX-307). */
  function foldPanel(): void {
    if (matchMedia(`(max-width: ${tokenPixels('--flow-box-fold-below') - 0.02}px)`).matches) settings?.set('panel.open', false);
  }

  /** Opens the Flow Box on a Resource, to describe and publish it (FR-MR-20). */
  function guide(id: string): void {
    flowBox.show(id);
    foldPanel();
  }

  /**
   * The EDA of the guide in the Flow Box (FR-ED-14): read afresh each time it opens and each time the User goes
   * elsewhere, and taken from the page of its EDA while that is open, so that its steps follow each run and reading
   * (TR-ED-09). Nothing of it is stored (DEC-UX-306).
   */
  let flowEda: { id: string; view: EdaView } | undefined = $state();
  /** The EDA as the page of an EDA last had it; `edaShownAt` counts them, so that a slower read never overtakes one. */
  let edaShown: { id: string; view: EdaView } | undefined = $state();
  let edaShownAt = 0;
  function showEda(view: EdaView): void {
    edaShownAt += 1;
    edaShown = { id: view.resource.id, view };
  }
  /** The Resource whose EDA the Flow Box guides through its EDA-Setup, while that is the flow open. */
  const exploring = $derived(flowBox.open?.flow === 'eda' ? flowBox.open.resource : undefined);
  $effect(() => {
    const id = exploring;
    void router.path;
    if (!id) {
      flowEda = undefined;
      return;
    }
    if (status.kind !== 'signedIn') return;
    // Only for a User who may explore Resources (FR-ED-01).
    if (!mayExplore) {
      flowBox.close();
      return;
    }
    const shown = untrack(() => edaShown);
    if (shown?.id === id && untrack(() => page.kind === 'eda' && page.id === id)) {
      flowEda = shown;
      return;
    }
    const since = edaShownAt;
    edaClient.get(id).then(
      (found) => {
        if (exploring !== id) return;
        if (!found) flowBox.close();
        else if (edaShownAt === since || edaShown?.id !== id) flowEda = { id, view: found };
      },
      (error: unknown) => console.error(`The EDA of ${id} of the Flow Box could not be read`, error),
    );
  });
  $effect(() => {
    if (edaShown && edaShown.id === exploring) flowEda = edaShown;
  });
  // The guide is there while the EDA is in progress (FR-ED-14).
  $effect(() => {
    if (flowEda && flowEda.id === exploring && flowEda.view.status !== 'inProgress') flowBox.close();
  });

  /**
   * Opens the guide of the EDA of a Resource in the Flow Box (FR-ED-14), in place of the one open (DEC-UX-308): by Guide
   * me, or by Next on the start of a new EDA with its box Set up the guide ticked (DEC-UX-405). It shows open, and in a
   * narrow window the panel folds (DEC-UX-307); set up from the start, it folds to its strip on the tab Steps until it is
   * opened there (DEC-UX-402), while Guide me shows it open there too.
   */
  function guideEda(id: string, fromStart = false): void {
    flowBox.show(id, 'eda', { foldsOnSteps: fromStart });
    foldPanel();
  }

  /**
   * What the start of a new EDA says of its table besides the EDA (DEC-UX-405): its Resource from catalogue, for its
   * partition and descriptions, and its storage from query, as the page of the Resource shows it; a part that does not
   * come is left out.
   */
  async function edaTableOf(id: string): Promise<EdaTable> {
    const [detail, storage] = await Promise.all([catalogue.resource(id).catch(() => null), queries.storage(id).catch(() => null)]);
    return tableFrom(detail, storage);
  }

  /**
   * Opens an EDA-Probe in Query (DEC-ED-43 to DEC-ED-45): eda makes the User's own query in the Project of the EDA, or
   * answers the one there is; the guide of the EDA opens in the Flow Box, the way back to the EDA (DEC-ED-47), minimized
   * to its strip, also when it was open, so that the query keeps the width of the main area (DEC-ED-67); and the page
   * goes to the query.
   */
  async function openEdaQuery(resource: string, probe: ProbeKey, ask: OpenInQueryAsk): Promise<void> {
    const answer = await edaClient.openInQuery(resource, probe, ask);
    if (flowBox.open?.flow !== 'eda' || flowBox.open.resource !== resource) flowBox.show(resource, 'eda');
    flowBox.minimize(true);
    refreshProjects();
    await refreshQueries();
    router.go(queryPath(answer.queryId));
  }
  /**
   * The query the query sheet runs as it opens: the one a click in edaV2 asked for, and whether eda made it just now
   * (DEC-ED-80). Opened again from the address, as the back of the browser does, the sheet shows its last run instead.
   */
  let sheetRun = $state<{ id: string; made: boolean } | null>(null);
  /**
   * The query of the part of a result the address names, such as what the chart of Volume over time shows (DEC-ED-86):
   * the address keeps the part, so that the cell shows it again when the User comes back; this keeps its query.
   */
  let sheetPart = $state<{ tag: string; id: string } | null>(null);
  /**
   * Opens a query of edaV2 in the query sheet over the page of its cell (DEC-ED-80, DEC-UX-421): eda makes the User's
   * own query in the Project of the EDA, or answers the one there is, and the address keeps the sheet open, so that the
   * back of the browser, after Open in Query, comes back to it. Every query the EDA makes opens this way, a finding too.
   */
  async function openEdaSheet(resource: string, probe: ProbeKey, ask: OpenInQueryAsk, how: EdaSheetHow = {}): Promise<void> {
    const tag = how.part ? partTag(how.part) : null;
    const run = how.run ?? true;
    // Back on a part whose query this session opened already: the sheet shows its last run, without asking eda again.
    const known = !run && tag !== null && sheetPart?.tag === tag ? sheetPart.id : null;
    const answer = known ? null : await edaClient.openInQuery(resource, probe, ask);
    if (answer) {
      refreshProjects();
      void refreshQueries();
    }
    const cell = page.kind === 'resource' && page.id === resource ? page.cell : undefined;
    // Gone elsewhere meanwhile: the click opens nothing, and runs nothing later.
    sheetRun = cell && answer && run ? { id: answer.queryId, made: answer.created } : null;
    if (tag !== null && (answer || known)) sheetPart = { tag, id: answer?.queryId ?? known ?? '' };
    if (cell) router.go(edaCellPath(resource, cell.probe, cell.field, how.part ?? answer?.queryId), { replace: true });
  }
  /**
   * A new query on the list a field is matched against in Relationships hold (DEC-ED-50, DEC-UX-408): in the Project of
   * the EDA once it has one, reading that list alone, its SQL prepared to play with; the guide of the EDA stays beside
   * it, minimized, as for a query opened from the EDA.
   */
  async function openListQuery(resource: string, list: { id: string; displayName: string; field: string }): Promise<void> {
    const found = await catalogue.resource(list.id);
    const project = projectList?.find((one) => one.edaOf === resource);
    const made = await queries.create({
      name: t('eda.rel.listQuery.name', { list: list.displayName }),
      question: '',
      resources: [list.id],
      sql: listSql(found.fullName ?? found.key, list.field, list.displayName),
      ...(project ? { project: project.id } : {}),
    });
    if (project) {
      placed = { ...placed, [made.id]: { id: project.id, name: project.name } };
      refreshProjects();
    }
    if (flowBox.open?.flow !== 'eda' || flowBox.open.resource !== resource) flowBox.show(resource, 'eda');
    flowBox.minimize(true);
    await refreshQueries();
    router.go(queryPath(made.id));
  }
  /**
   * What a query opened from the EDA asks of it, for a User who may explore Resources (DEC-ED-44): when its EDA-Probe
   * last ran, on its field when it has one (DEC-ED-77), to say that it ran again since; and its SQL as it is now, taken
   * again into the query.
   */
  const edaOfQuery = $derived(
    can(permissions, 'eda.use')
      ? {
          ranAt: async (origin: EdaOrigin) => {
            const last = (await edaClient.get(origin.resource))?.probes.find((one) => one.key === origin.probe)?.lastRun;
            if (!last) return null;
            const own = origin.field === null ? undefined : last.results.find((result) => result.subject === origin.field)?.ran;
            return own?.at ?? last.ranAt;
          },
          again: async (origin: EdaOrigin) => {
            await edaClient.openInQuery(origin.resource, origin.probe, { field: origin.field, finding: origin.finding, again: true });
            void refreshQueries();
          },
        }
      : undefined,
  );

  /**
   * On the tab Steps of the EDA it guides, the guide shows folded until the User opens it there (DEC-UX-327); not on the
   * start of a new EDA, which holds that address while it shows, the guide open beside it (DEC-UX-405).
   */
  const onStart = $derived(page.kind === 'eda' && flowEda?.id === page.id && isNew(flowEda.view) && !startPassed(page.id));
  const onGuidedSteps = $derived(
    flowBox.open?.flow === 'eda' && page.kind === 'eda' && page.id === flowBox.open.resource && page.tab === 'steps' && page.probe === null && !page.dig && !onStart,
  );
  /** Whether the Flow Box shows as its strip. */
  const flowFolded = $derived(flowBox.folded(onGuidedSteps));
  /** Minimizes or maximizes the Flow Box; the guide of an EDA opened in a narrow window folds the panel (DEC-UX-307). */
  function minimizeFlow(minimized: boolean): void {
    flowBox.minimize(minimized, onGuidedSteps);
    if (!minimized && flowBox.open?.flow === 'eda') foldPanel();
  }

  /** A step of the Flow Box: its place on the page of its Resource, opened for editing (DEC-UX-303). */
  function toStep(step: FlowStepId): void {
    const id = flowBox.open?.resource;
    if (!id) return;
    flowBox.aimAt(id, step);
    const place = FLOW_PLACES[step];
    if (page.kind === 'resource' && page.id === id && (place === null || page.at === place)) return;
    router.go(resourcePath(id, place ?? undefined));
  }
  $effect(() => {
    if (status.kind !== 'signedIn' || (page.kind !== 'lens' && page.kind !== 'editLens') || openedLens?.id === page.id) {
      return;
    }
    readLens(page.id);
  });
  /** Reads the Lens whose page is open: again too, after it stopped or broke while it was checked. */
  function readLens(id: string): void {
    if (openedLens?.id !== id) openedLens = { id };
    queries.lens(id).then(
      (lens) => openedLens?.id === id && (openedLens = { id, lens }),
      (error: unknown) => {
        if (openedLens?.id !== id) return;
        if (error instanceof LensDeleted) openedLens = { id, lens: null, deleted: error.lens };
        else if (error instanceof Missing) openedLens = { id, lens: null };
        else console.error(`The Lens ${id} could not be read`, error);
      },
    );
  }
  /** The number on Messages in the rail, read when Data Hub starts, every minute, and after a Message moves. */
  function readUnread(): void {
    messages.unread().then(
      (count) => (unread = count),
      (error: unknown) => console.error('The unread Messages could not be counted', error),
    );
  }
  $effect(() => {
    if (status.kind !== 'signedIn') return;
    readUnread();
    const timer = setInterval(readUnread, 60_000);
    return () => clearInterval(timer);
  });
  /** The Messages of the view chosen in the panel of the Message Centre. */
  function readCentre(): void {
    const filter = messageFilter;
    messages.list(filter).then(
      (found) => filter === messageFilter && (centre = found),
      (error: unknown) => {
        console.error('The Messages could not be read', error);
        if (filter === messageFilter) centre = null;
      },
    );
  }
  const inCentre = $derived(page.kind === 'messages');
  $effect(() => {
    if (status.kind === 'signedIn' && inCentre && messageFilter) readCentre();
  });
  /** The object whose page is open, whose Messages "Messages" counts and its slide-in shows. */
  const talkedAbout: { kind: WrittenOn; id: string } | undefined = $derived(
    page.kind === 'resource' || page.kind === 'collection' || page.kind === 'lens' || page.kind === 'learningCard' ? { kind: page.kind, id: page.id } : undefined,
  );
  /** The Message the address names: opened in the Message Centre, or in context over the page of its object. */
  const talkedId = $derived(
    page.kind === 'messages'
      ? page.id
      : page.kind === 'resource' || page.kind === 'collection' || page.kind === 'lens' || page.kind === 'query' || page.kind === 'learningCard'
        ? (page.message ?? null)
        : null,
  );
  /** The Summary of a Resource, as its page builds it, for Info on its name in the SQL (DEC-UX-372): a piece that does not come leaves out its part. */
  async function summaryOf(id: string): Promise<SummaryData> {
    const [resource, log, related, storage, threads] = await Promise.all([
      catalogue.resource(id),
      catalogue.log(id).catch(() => undefined),
      catalogue.related(id).catch(() => undefined),
      queries.storage(id).catch(() => null),
      messages.on('resource', id).then(
        (found) => found.messages.filter((message) => ['question', 'remark', 'signal'].includes(message.kind)),
        () => undefined,
      ),
    ]);
    return { resource, log, related, storage, threads };
  }

  function readOnObject(subject: { kind: WrittenOn; id: string }): void {
    const key = `${subject.kind}:${subject.id}`;
    if (onObject?.key !== key) onObject = { key };
    messages.on(subject.kind, subject.id).then(
      // What a person writes on it: Questions, Remarks and Signals (FR-CV-07), a description from dbt reported as wrong (FR-CV-17)
      // and a list of an Entity asked for (DEC-ED-60).
      (found) =>
        onObject?.key === key &&
        (onObject = { key, messages: found.messages.filter((message) => ['question', 'remark', 'signal'].includes(message.kind) || message.type === REPORT || message.type === LIST_ASKED), kinds: found.kinds }),
      (error: unknown) => {
        if (!(error instanceof Missing)) console.error('The Messages on this page could not be read', error);
        if (onObject?.key === key) onObject = { key, messages: [] };
      },
    );
  }
  $effect(() => {
    if (status.kind === 'signedIn' && talkedAbout && onObject?.key !== `${talkedAbout.kind}:${talkedAbout.id}`) readOnObject(talkedAbout);
  });
  /** Opens a Message, and marks it read: the dot and the number in the rail follow. */
  function openMessage(id: string): void {
    openedMessage = { id };
    messages.conversation(id).then(
      (message) => {
        if (openedMessage?.id !== id) return;
        openedMessage = { id, message };
        if (message.unread) {
          messages.read(id).then(
            () => {
              readUnread();
              if (centre) centre = { ...centre, messages: centre.messages.map((item) => (item.id === id ? { ...item, unread: false } : item)) };
            },
            (error: unknown) => console.error('The Message could not be marked read', error),
          );
        }
      },
      (error: unknown) => {
        if (!(error instanceof Missing)) console.error(`The Message ${id} could not be read`, error);
        if (openedMessage?.id === id) openedMessage = { id, message: null };
      },
    );
  }
  $effect(() => {
    if (status.kind === 'signedIn' && talkedId && openedMessage?.id !== talkedId) openMessage(talkedId);
  });
  /** After a reply or a decision: the Message as it is now, in the list and on the page of its object. */
  /** Every Message of the list shown marked read at once, from the quick window (DEC-UX-255). */
  function readAll(ids: string[]): void {
    Promise.all(ids.map((id) => messages.read(id))).then(
      () => {
        readUnread();
        readCentre();
      },
      (error: unknown) => {
        console.error('The Messages could not all be marked read', error);
        readUnread();
        readCentre();
      },
    );
  }
  /**
   * Gone somewhere from the quick window: the cursor goes into the search of the screen that opens, once it is there,
   * such as that of Groups; the search of the panel only for a section, whose search lives there, such as Messages. Not
   * when the screen put the cursor somewhere itself, or after two seconds (DEC-UX-256).
   */
  function searchWhereWent(row: QuickRow): void {
    const panelToo = row.group === 'goTo';
    const until = Date.now() + 2000;
    const look = () => {
      const active = document.activeElement;
      if (active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement || (active instanceof HTMLElement && active.isContentEditable)) return;
      const field =
        document.querySelector<HTMLInputElement>('main input[type="search"]') ??
        (panelToo ? document.querySelector<HTMLInputElement>('aside.panel:not([inert]) input[type="search"]') : null);
      if (field) field.focus();
      else if (Date.now() < until) setTimeout(look, 50);
    };
    setTimeout(look, 0);
  }
  function changedMessage(message: Conversation): void {
    openedMessage = { id: message.id, message };
    if (centre) centre = { ...centre, messages: centre.messages.map((item) => (item.id === message.id ? { ...message, unread: false } : item)) };
    if (talkedAbout) readOnObject(talkedAbout);
    readUnread();
  }
  /**
   * A mark of the User set or taken off (FR-CV-19): on the Message wherever it shows, and in the counts of the panel. The
   * list is not read again, so that a line taken off in the view of its mark stays there, faded, until another view is
   * chosen (DEC-UX-366).
   */
  function markMessage(id: string, mark: MessageMark, on: boolean): void {
    const known = centre?.messages.find((item) => item.id === id)?.marks ?? (openedMessage?.message?.id === id ? openedMessage.message.marks : undefined);
    messages.mark(id, mark, on).then(
      (marks) => {
        if (openedMessage?.message?.id === id) openedMessage = { id: openedMessage.id, message: { ...openedMessage.message, marks } };
        if (onObject?.messages) onObject = { ...onObject, messages: onObject.messages.map((item) => (item.id === id ? { ...item, marks } : item)) };
        if (!centre) return;
        const counted = centre.counts.marks;
        // Its marks before were not known here: the counts are read again rather than guessed.
        if (!counted || !known) {
          messages.list(messageFilter).then(
            (found) => centre && (centre = { ...centre, counts: found.counts }),
            (error: unknown) => console.error('The counts of the marks could not be read', error),
          );
        }
        const recounted = counted && known ? Object.fromEntries(MESSAGE_MARKS.map((one) => [one, counted[one] + Number(marks.includes(one)) - Number(known.includes(one))])) : counted;
        centre = { messages: centre.messages.map((item) => (item.id === id ? { ...item, marks } : item)), counts: { ...centre.counts, ...(recounted ? { marks: recounted as Record<MessageMark, number> } : {}) } };
      },
      (error: unknown) => console.error('The mark could not be saved', error),
    );
  }
  /** A conversation deleted for everyone (FR-CV-18): it leaves the Message Centre, the window and the counts. */
  function deletedMessage(id: string): void {
    if (openedMessage?.id === id) openedMessage = undefined;
    if (centre) centre = { ...centre, messages: centre.messages.filter((item) => item.id !== id) };
    if (talkedAbout) readOnObject(talkedAbout);
    readUnread();
    router.go(router.path.replace(/\/messages\/[^/]+$/, page.kind === 'messages' ? '/messages' : ''));
  }
  /** The decision of the Data Team on a Request on a Lens, in query, which changes the Lens with it (FR-LE-09). */
  async function decideLens(lensId: string, outcome: 'accepted' | 'refused', text: string): Promise<void> {
    const lens = await queries.decideLens(lensId, outcome, text);
    if (openedLens?.id === lensId) openedLens = { id: lensId, lens };
    refresh();
  }
  /** "Messages" in the head of the page, with their number once they are read. */
  /** The kind a Message is to be written in, when the quick window asked for one, such as Add a Remark (DEC-UX-257). */
  let writeKind = $state<WrittenKind | null>(null);
  /** A description from dbt reported as wrong: "Seems wrong?" opens the Messages on its form (FR-CV-17). */
  let reportOn = $state<{ resource: string; field: string | null; quoted: string; should: string } | null>(null);
  const messagesButton = $derived.by(() => {
    if (!talkedAbout) return undefined;
    const about = talkedAbout;
    const href = messagesOnPath(talkedAbout);
    const kinds = (onObject?.kinds ?? writes).filter((kind): kind is WrittenKind => (WRITTEN_ON[talkedAbout.kind] as readonly string[]).includes(kind));
    return {
      count: onObject?.messages?.length ?? null,
      href,
      kinds,
      write: (kind: WrittenKind) => {
        writeKind = kind;
        router.go(href);
      },
      report:
        talkedAbout.kind === 'resource'
          ? (report: { field: string | null; quoted: string; should: string }) => {
              reportOn = { resource: about.id, ...report };
              router.go(href);
            }
          : undefined,
    };
  });

  /** After a Lens is deleted: the panels lose it, and its Collection opens (FR-LE-18). */
  function deleted(lens: { id: string; collectionId: string }): void {
    openedLens = undefined;
    refresh();
    refreshQueries();
    router.go(collectionPath(lens.collectionId));
  }
  /** After a Lens is made, edited or updated from its query: the panels show it, and its page opens. */
  async function made(lens: Lens): Promise<void> {
    openedLens = { id: lens.id, lens };
    refresh();
    refreshQueries();
    router.go(lensPath(lens.id));
  }
  $effect(() => {
    const title =
      page.kind === 'start' || page.kind === 'messages'
        ? sectionLabel(page.section)
        : page.kind === 'admin'
          ? ADMIN_TOOLS.find((tool) => tool.id === page.tool)?.name
        : page.kind === 'me' && status.kind === 'signedIn'
          ? status.me.name
        : page.kind === 'groups'
          ? 'Groups'
          : page.kind === 'resource'
            ? opened?.resource?.displayName
            : page.kind === 'collection'
              ? collections?.find((collection) => collection.id === page.id)?.name
              : page.kind === 'folder'
                ? collections?.find((collection) => collection.id === page.collection)?.folders.find((folder) => folder.id === page.id)?.name
              : page.kind === 'newCollection'
                ? t('collections.new')
                : page.kind === 'newQuery'
                  ? t('query.new')
                  : page.kind === 'query'
                    ? (queryName?.id === page.id ? queryName.name : 'Query')
                    : page.kind === 'project'
                      ? (projectList?.find((one) => one.id === page.id)?.name ?? 'Query')
                    : page.kind === 'projects'
                      ? t('projects.title')
                    : page.kind === 'newLens'
                      ? t('lens.make.title')
                      : page.kind === 'lens'
                        ? openedLens?.lens?.name
                        : page.kind === 'editLens'
                          ? t('lens.edit.title')
                          : page.kind === 'learningCard' || page.kind === 'learningSee'
                            ? cardTitle(page.id)
                            : page.kind === 'chart'
                              ? (chartsShown?.charts.find((chart) => chart.id === page.id)?.title ?? sectionLabel(page.section))
                              : page.kind === 'eda'
                                ? [sectionLabel(page.section), edas?.edas.find((one) => one.resource.id === page.id)?.resource.displayName].filter(Boolean).join(' · ')
                                : undefined;
    // The title of the tab begins with the environment, as its ribbon does; prod wears nothing (DEC-UX-203).
    const environment = config.environment ?? 'local';
    const named = title ? `Data Hub — ${title}` : 'Data Hub';
    document.title = environment === 'prod' ? named : `${environment} · ${named}`;
  });

  const items: readonly RailItem[] = $derived(
    SECTIONS.filter((section) => sectionFor(section, permissions)).map((section) => ({
      id: section.id,
      label: sectionLabel(section),
      icon: section.icon,
      href: section.path,
      ...(section.id === 'messages' && unread > 0 ? { unread } : {}),
      // Admin, a little apart from the sections above it (DEC-UX-130).
      ...(section.id === 'admin' ? { apart: true } : {}),
    })),
  );
  const section = $derived(
    page.kind === 'start' ||
      page.kind === 'messages' ||
      page.kind === 'resource' ||
      page.kind === 'collection' ||
      page.kind === 'folder' ||
      page.kind === 'newCollection' ||
      page.kind === 'newQuery' ||
      page.kind === 'query' ||
      page.kind === 'project' ||
      page.kind === 'projects' ||
      page.kind === 'newLens' ||
      page.kind === 'lens' ||
      page.kind === 'editLens' ||
      page.kind === 'learningCard' ||
      page.kind === 'learningSee' ||
      page.kind === 'admin' ||
      page.kind === 'chart' ||
      page.kind === 'eda'
      ? page.section
      : undefined,
  );
  /** Cmd on a Mac, Ctrl elsewhere: how the keys are pressed and written. */
  const mac = onMac();
  /** What each open query tells, for the mark on its tab: a run going, a failure, Broken. */
  let queryStatus = $state<Record<string, QueryStatus>>({});
  /** A run ended while the User was in another query: its tab says so until they open it again. */
  let unseen = $state<Record<string, boolean>>({});
  /** What each open query offers in the quick window (DEC-UX-237). */
  let queryCommands = $state<Record<string, QuickRow[]>>({});
  /** What every other screen can do now, as it tells it (DEC-UX-240). */
  const screenCommands = provideScreenCommands((path) => router.go(path));
  /**
   * The queries of the row opened since this browser tab loaded: each stays as the User left it while they work in another,
   * its result, its tab and a run still going, until the tab closes or reloads (OP-UX-85).
   */
  let kept = $state<string[]>([]);
  const openId = $derived(page.kind === 'query' ? page.id : undefined);
  $effect(() => {
    const id = openId;
    if (!id) return;
    if (row.includes(id) && !kept.includes(id)) kept = [...kept, id];
    if (unseen[id]) unseen = { ...unseen, [id]: false };
  });
  /**
   * The query pages that live: those kept and still in the row, and the one open, always, also when it was just taken out
   * of its Project: that takes it off the row on top, never off the screen (DEC-UX-291).
   */
  const alive = $derived.by(() => {
    const live = kept.filter((id) => row.includes(id));
    return openId && !live.includes(openId) ? [...live, openId] : live;
  });
  function statusOf(id: string, now: QueryStatus): void {
    const before = queryStatus[id];
    queryStatus = { ...queryStatus, [id]: now };
    if (before?.running && !now.running && openId !== id) unseen = { ...unseen, [id]: true };
  }

  /** A Project the open query was just put in, or taken out of (null), here: its page and the row follow at once. */
  let placed = $state<Record<string, { id: string; name: string } | null>>({});
  /** The Project the open query is in: what was just done here, else what query said of it; undefined while not known. */
  const openProject = $derived.by((): { id: string; name: string } | null | undefined => {
    if (page.kind !== 'query') return null;
    const id = page.id;
    if (id in placed) return placed[id];
    return queryName?.id === id ? (queryName.project ?? null) : undefined;
  });
  /**
   * The active Project, which follows what is open (DEC-UX-317): its details, or the Project of the open query; none on
   * a query in no Project, on a new query and elsewhere. While the open query is still read, the one before stays.
   */
  let working = $state<string | null>(null);
  $effect(() => {
    const next = page.kind === 'project' ? page.id : page.kind === 'query' ? openProject === undefined ? undefined : (openProject?.id ?? null) : null;
    if (next !== undefined && next !== untrack(() => working)) working = next;
  });
  /** The Projects the User is in, for the panel, the Project button and the quick window (DEC-UX-285). */
  let projectList = $state<ProjectItem[] | undefined>();
  /** The active Project, its queries in the one order of everyone in it (OP-UX-95). */
  let workProject = $state<Project | undefined>();
  /** Grows after a change to a Project: its list and the row are read again. */
  let projectsVersion = $state(0);
  /** The pop-out of the row that is open: the whole row. */
  let rowPop = $state<'all' | null>(null);
  /** The sheet of the Project button or of New project (DEC-UX-318): for which query, and what it does. */
  let projectSheet = $state<{ mode: 'add' | 'move' | 'new'; query: { id: string; name: string } | null } | null>(null);
  function refreshProjects(): void {
    projectsVersion += 1;
  }
  /** Archives a Project out of the panel of the User, from its hover there (DEC-UX-354, DEC-UX-355). */
  async function archiveProject(project: ProjectItem): Promise<void> {
    try {
      await projectsClient.archive(project.id);
    } catch (error) {
      console.error('The project could not be archived', error);
    }
    refreshProjects();
  }
  $effect(() => {
    if (status.kind !== 'signedIn' || !mayQuery(permissions)) return;
    void projectsVersion;
    projectsClient.list().then(
      (found) => (projectList = found),
      (error: unknown) => console.error('The projects could not be read', error),
    );
  });
  // The queries of the active Project; one the User is no longer in, or that was deleted, is not shown.
  $effect(() => {
    if (status.kind !== 'signedIn' || !working) {
      workProject = undefined;
      return;
    }
    const id = working;
    void projectsVersion;
    projectsClient.get(id).then(
      (found) => {
        if (working !== id) return;
        workProject = isDeleted(found) ? undefined : found;
      },
      (error: unknown) => {
        if (working === id) workProject = undefined;
        if (!(error instanceof Missing)) console.error('The project could not be read', error);
      },
    );
  });
  /** What a query of the Project shows on its tab: what its page tells, else its last run (DEC-UX-236). */
  function projectMark(query: Project['queries'][number]): FlagMark {
    const told = markOf(queryStatus[query.id], unseen[query.id] ?? false);
    if (told || queryStatus[query.id]) return told;
    if (query.lastRun?.state === 'running') return 'running';
    return query.broken ? 'broken' : null;
  }
  /** The row on top: the queries of the active Project (DEC-UX-317); none without one. */
  const rowItems = $derived(
    working && workProject?.id === working
      ? workProject.queries.map((query) => ({ id: query.id, name: query.name, mark: query.locked ? null : projectMark(query), by: query.owner.name, locked: query.locked }))
      : [],
  );
  const row: readonly string[] = $derived(rowItems.map((item) => item.id));
  /** Puts a query in a Project, out of the one it was in: that Project is then active, as the query is open (DEC-UX-318). */
  async function putInProject(query: string, target: { to: string } | { name: string; description?: string }): Promise<void> {
    if ('name' in target) {
      const made = await projectsClient.create({ name: target.name, description: target.description ?? '', queries: [query] });
      placed = { ...placed, [query]: { id: made.id, name: made.name } };
    } else {
      await projectsClient.addQuery(target.to, query);
      const name = projectList?.find((one) => one.id === target.to)?.name ?? '';
      placed = { ...placed, [query]: { id: target.to, name } };
    }
    refreshProjects();
    refreshQueries();
  }
  /**
   * Takes a query out of its Project, at once (DEC-UX-291). The Project stays active: the User stays where they are, or,
   * when it was the open query, the details of the Project open (DEC-UX-370).
   */
  async function takeOutOfProject(query: string, project: string): Promise<void> {
    placed = { ...placed, [query]: null };
    if (page.kind === 'query' && page.id === query) router.go(projectPath(project));
    if (workProject?.id === project) workProject = { ...workProject, queries: workProject.queries.filter((one) => one.id !== query) };
    try {
      await projectsClient.removeQuery(project, query);
    } catch (error) {
      console.error('The query could not be taken out of the project', error);
    }
    refreshProjects();
    refreshQueries();
  }
  /** The × on a tab: at once, without asking; it stays with whoever made it, in their history (OP-UX-106). */
  async function removeFromRow(id: string): Promise<void> {
    if (working) await takeOutOfProject(id, working);
  }
  async function moveInRow(from: number, to: number): Promise<void> {
    if (!working || !workProject) return;
    // One order for everyone in it (OP-UX-95).
    const next = reordered(workProject.queries, from, to);
    workProject = { ...workProject, queries: next };
    try {
      await projectsClient.order(working, next.map((query) => query.id));
    } catch (error) {
      console.error('The order could not be kept', error);
      refreshProjects();
    }
  }
  /**
   * New query on the page of a Project: an empty query in it, named "New query" and the date, opened at once without
   * the screen of a new query (DEC-UX-290, OP-UX-105).
   */
  async function newEmptyQuery(projectId: string | null): Promise<void> {
    const name = t('query.empty.name', { date: day(new Date(), currentLanguage()) });
    const made = await queries.create({ name, question: '', resources: [], sql: '', ...(projectId ? { project: projectId } : {}) });
    if (projectId) {
      // Made in it, so that Project is active as soon as it opens (DEC-UX-317).
      placed = { ...placed, [made.id]: { id: projectId, name: projectList?.find((one) => one.id === projectId)?.name ?? '' } };
      refreshProjects();
    }
    await refreshQueries();
    router.go(queryPath(made.id));
  }
  /** New query in a Project, from the quick window: an empty query in it, opened, so that Project is active (DEC-UX-293). */
  function newQueryIn(projectId: string): void {
    void newEmptyQuery(projectId).catch((error: unknown) => console.error('The query could not be made', error));
  }
  /** New project, from the panel or the quick window: the User is in it alone, and its details open (DEC-UX-317). */
  async function newProject(fields: { name: string; description: string }): Promise<void> {
    const made = await projectsClient.create({ name: fields.name, description: fields.description, queries: [] });
    refreshProjects();
    router.go(projectPath(made.id));
  }
  /** The open query that the Project button acts on, for who writes it (DEC-UX-318, OP-UX-98). */
  const placeable = $derived(page.kind === 'query' && queryName?.id === page.id && queryName.kind === 'query' && queryName.editable === true && can(permissions, 'queries.make'));
  /** On the screens of Query, Cmd+1 to Cmd+0 open the queries of the active Project; elsewhere they stay the browser's (OP-UX-86). */
  const inQuery = $derived(section?.id === 'query' && mayQuery(permissions));

  /** The quick window, Cmd+Shift+P or Cmd+K anywhere in Data Hub (DEC-UX-237, OP-UX-87). */
  let quickOpen = $state(false);
  /** The words a link asked it to search, typed in when it opens (DEC-UX-379). */
  let quickWords = $state('');
  // A link with ?quick-search= opens the page of its path, then the quick window with its words typed in; the address
  // loses the parameter, so that reloading or going back does not open it again (DEC-UX-379). Nothing is done by itself.
  $effect(() => {
    if (status.kind !== 'signedIn') return;
    const asked = quickSearchOf(router.path);
    if (!asked) return;
    untrack(() => {
      router.go(asked.rest, { replace: true });
      quickWords = asked.words;
      quickOpen = true;
    });
  });
  /** What the User did from the quick window in this session, most recent first (DEC-UX-242). */
  let quickUsed = $state<string[]>([]);
  $effect(() => {
    if (status.kind !== 'signedIn') return;
    const keys = (event: KeyboardEvent) => {
      if (!withMod(event, mac) || event.altKey) return;
      const letter = event.key.toLowerCase();
      if ((event.shiftKey && (letter === 'p' || event.code === 'KeyP')) || (!event.shiftKey && (letter === 'k' || event.code === 'KeyK'))) {
        event.preventDefault();
        event.stopPropagation();
        quickOpen = !quickOpen;
        quickWords = '';
        return;
      }
      // While the quick window is open, Cmd+1 to Cmd+9 are its own: they highlight a row there (DEC-UX-242).
      if (quickOpen) return;
      // By where the key is, so that a keyboard that needs Shift for its digits, such as AZERTY, works too.
      const digit = /^Digit([0-9])$/.exec(event.code)?.[1] ?? (/^[0-9]$/.test(event.key) ? event.key : undefined);
      if (!event.shiftKey && digit !== undefined && inQuery) {
        // The first ten of the row; a locked query of a Project opens the page of the Project (OP-UX-97).
        const item = rowItems[placeOf(digit)];
        if (item) {
          event.preventDefault();
          event.stopPropagation();
          quickOpen = false;
          router.go(item.locked && working ? projectPath(working) : queryPath(item.id));
        }
      }
    };
    window.addEventListener('keydown', keys, true);
    return () => window.removeEventListener('keydown', keys, true);
  });
  /** Where the quick window opened, which its commands belong to. */
  const quickWhere = $derived(
    page.kind === 'query'
      ? queryName?.id === page.id
        ? `Query · ${queryName.name}`
        : 'Query'
      : (screenCommands.where ?? (section ? sectionLabel(section) : page.kind === 'me' ? 'My page' : page.kind === 'groups' ? 'Groups' : null)),
  );
  /** Every row of the quick window: the commands of the screen and of Data Hub, the queries of the row, the places and what the User may see (OP-UX-88). */
  const quickRows: QuickRow[] = $derived.by(() => {
    if (status.kind !== 'signedIn') return [];
    const language = currentLanguage();
    const rows: QuickRow[] = [...(page.kind === 'query' ? (queryCommands[page.id] ?? []) : screenCommands.rows)];
    const command = t('quick.kind.command');
    if (mayQuery(permissions) && can(permissions, 'queries.make')) {
      rows.push({ key: 'new-query', group: 'commands', icon: 'plus-circle-fill', title: t('query.new'), meta: t('quick.new.meta'), kind: command, words: t('quick.new.words'), does: 'do', run: () => router.go(NEW_QUERY) });
      // A blank query, in no Project, only for a power user, who may write SQL without Resources (DEC-UX-293, DEC-SR-46).
      if (can(permissions, 'queries.outside')) {
        rows.push({ key: 'new-blank', group: 'commands', icon: 'file-plus', title: t('quick.newBlank'), meta: t('quick.newBlank.meta'), kind: command, words: t('quick.newBlank.words'), does: 'do', run: () => void newEmptyQuery(null).catch((error: unknown) => console.error('The query could not be made', error)) });
      }
      // An empty query in each Project the User is in, the active one first (DEC-UX-293).
      const ins = [...(projectList ?? [])].sort((a, b) => Number(b.id === working) - Number(a.id === working));
      for (const one of ins) {
        rows.push({ key: `new-in:${one.id}`, group: 'commands', icon: 'folders-fill', title: t('quick.newIn', { name: one.name }), meta: t('quick.newIn.meta'), kind: command, words: t('quick.newIn.words'), does: 'do', run: () => newQueryIn(one.id) });
      }
    }
    if (flowBox.open) {
      const minimized = flowFolded;
      rows.push({ key: 'flowbox:size', group: 'commands', icon: minimized ? 'arrows-out-simple' : 'arrows-in-simple', title: t(minimized ? 'quick.flow.maximize' : 'quick.flow.minimize'), kind: command, words: t('quick.flow.words'), does: 'do', run: () => minimizeFlow(!minimized) });
      rows.push({ key: 'flowbox:close', group: 'commands', icon: 'x', title: t('quick.flow.close'), kind: command, words: t('quick.flow.words'), does: 'do', run: () => flowBox.close() });
    }
    rows.push({ key: 'theme', group: 'commands', icon: theme === 'dark' ? 'sun-fill' : 'moon-fill', title: t('quick.theme'), kind: command, words: t('quick.theme.words'), does: 'do', run: () => themeOnScreen.switch() });
    // The panel, on every screen that has one, as « in its head does; one key for both, as a pair (DEC-UX-254).
    if (section) {
      const open = panelOpen;
      rows.push({ key: 'panel', group: 'commands', icon: open ? 'caret-double-left-fill' : 'caret-double-right', title: t(open ? 'quick.panel.hide' : 'quick.panel.show'), kind: command, words: t('quick.panel.words'), does: 'do', run: () => settings?.set('panel.open', !open) });
    }
    // On the screens of Query, the queries read again, as ↻ in the head of its panel does (DEC-UX-254, DEC-UX-163).
    if (section?.id === 'query') {
      rows.push({ key: 'refresh-queries', group: 'commands', icon: 'arrows-clockwise', title: t('quick.query.refresh'), meta: t('quick.query.refresh.meta'), kind: command, words: t('quick.query.refresh.words'), does: 'do', run: refreshAll });
    }
    // On a query of the row, the next and the previous one, round the row (DEC-UX-241).
    const open = (item: (typeof rowItems)[number]) => router.go(item.locked && working ? projectPath(working) : queryPath(item.id));
    const here = openId ? row.indexOf(openId) : -1;
    if (here >= 0 && row.length > 1) {
      const step = (by: 1 | -1) => (here + by + row.length) % row.length;
      for (const [by, key, icon] of [[1, 'quick.row.next', 'arrow-right'], [-1, 'quick.row.previous', 'arrow-left']] as const) {
        const at = step(by);
        const item = rowItems[at];
        if (item) rows.push({ key: `row:${by > 0 ? 'next' : 'previous'}`, group: 'row', icon, title: t(key), meta: `${item.name || '…'}${keyed(at) ? ` · ${modLabel(mac)}${digitOf(at)}` : ''}`, kind: command, words: t('quick.row.words'), does: 'go', run: () => open(item) });
      }
    }
    rowItems.forEach((item, at) =>
      rows.push({ key: `row:${item.id}`, group: 'row', icon: 'folders-fill', title: item.name || '…', meta: keyed(at) ? `${modLabel(mac)}${digitOf(at)}` : undefined, kind: t('quick.kind.query'), does: 'open', run: () => open(item) }),
    );
    // New project, on every screen of Query (DEC-UX-288, FR-SR-69); the Project button of the open query is a command of
    // its page (DEC-UX-318).
    if (section?.id === 'query' && can(permissions, 'queries.make')) {
      rows.push({ key: 'project:new', group: 'commands', icon: 'plus', title: t('row.newProject'), kind: command, words: t('quick.project.words'), does: 'do', run: () => (projectSheet = { mode: 'new', query: null }) });
    }
    // All projects, the archived ones too, on every screen of Query (DEC-UX-354).
    if (section?.id === 'query' && (projectList?.length ?? 0) > 0) {
      rows.push({ key: 'projects:all', group: 'commands', icon: 'archive', title: t('quick.projects.all'), meta: t('quick.projects.all.meta'), kind: command, words: t('quick.projects.all.words'), does: 'go', run: () => router.go(ALL_PROJECTS) });
    }
    // Each Project is a place to go to, after the queries of the row (DEC-UX-288); an archived one says so.
    for (const one of projectList ?? []) {
      const meta = one.archivedAt ? `${t('row.queries', { count: one.queries })} · ${t('query.projects.archivedMark')}` : t('row.queries', { count: one.queries });
      rows.push({ key: `projectPage:${one.id}`, group: 'projects', icon: 'folders-fill', title: one.name, meta, words: one.description, kind: 'Project', does: 'open', run: () => router.go(projectPath(one.id)) });
    }
    for (const collection of collections ?? []) {
      rows.push({ key: `collection:${collection.id}`, group: 'collections', icon: 'stack', title: collection.name, meta: t('quick.collection.meta', { count: collection.resources.filter((item) => !item.withdrawn).length }), kind: 'Collection', does: 'open', run: () => router.go(collectionPath(collection.id)) });
      for (const item of collection.resources) {
        if (item.withdrawn) continue;
        rows.push({ key: `resource:${item.id}`, group: 'resources', icon: 'table', title: item.displayName, meta: `${collection.name} · ${item.level} · ${levelName(item.level)}`, words: item.key, kind: 'Resource', does: 'open', run: () => router.go(resourcePath(item.id)) });
      }
    }
    for (const lens of lenses ?? []) {
      const where = collections?.find((collection) => collection.id === lens.collectionId)?.name ?? '';
      rows.push({ key: `lens:${lens.id}`, group: 'lenses', icon: 'aperture', title: lens.name, meta: where, words: lens.question, kind: 'Lens', does: 'open', run: () => router.go(lensPath(lens.id)) });
    }
    for (const number of localCards.keys()) {
      const topic = topicOf(number);
      if (topic) rows.push({ key: `card:${number}`, group: 'cards', icon: 'graduation-cap-fill', title: topic.title[language], meta: number, kind: 'Learning Card', does: 'open', run: () => router.go(learningPath(number)) });
    }
    for (const one of SECTIONS.filter((candidate) => sectionFor(candidate, permissions))) {
      if (one.id === 'admin') continue;
      rows.push({ key: `section:${one.id}`, group: 'goTo', icon: one.icon, title: sectionLabel(one), meta: one.id === 'messages' && unread > 0 ? t('quick.unread', { count: unread }) : undefined, kind: t('quick.kind.section'), does: 'go', run: () => router.go(one.path) });
    }
    rows.push({ key: 'section:me', group: 'goTo', icon: 'user', title: 'My page', kind: t('quick.kind.section'), does: 'go', run: () => router.go(myPagePath('profile')) });
    rows.push({ key: 'section:groups', group: 'goTo', icon: 'users-three', title: 'Groups', kind: t('quick.kind.section'), does: 'go', run: () => router.go(GROUPS) });
    for (const tool of ADMIN_TOOLS.filter((candidate) => adminTools.includes(candidate.id))) {
      rows.push({ key: `admin:${tool.id}`, group: 'goTo', icon: tool.icon, title: `Admin · ${tool.name}`, kind: t('quick.kind.section'), does: 'go', run: () => router.go(tool.path) });
    }
    return rows;
  });
  /** The User's own queries matching the words typed, newest first. */
  async function findQueries(words: string): Promise<QuickRow[]> {
    if (!mayQuery(permissions)) return [];
    const found = await queries.list(false, { q: words, limit: 4 });
    return found
      .filter((item) => item.kind === 'query')
      .map((item): QuickRow => ({ key: `query:${item.id}`, group: 'queries', icon: 'terminal-window', title: item.name, meta: item.resources.map((resource) => resource.displayName).join(', '), kind: t('quick.kind.query'), does: 'open', run: () => router.go(queryPath(item.id)) }));
  }

  /** The Collection whose page is open, or that holds the Resource or Lens whose page is open (FR-CO-19). */
  const currentCollection = $derived(
    page.kind === 'collection'
      ? page.id
      : page.kind === 'folder'
        ? page.collection
        : page.kind === 'resource'
        ? (opened?.resource?.collectionId ?? undefined)
        : page.kind === 'lens' || page.kind === 'editLens'
          ? (openedLens?.lens?.collectionId ?? undefined)
          : undefined,
  );
  /** The version of the intro of Collections: after a big change it is raised, and the intro shows again. */
  const INTRO_VERSION = 1;
  /** The version of the intro of the Learning Centre. */
  const LEARNING_INTRO = 1;
  /** A Learning Card by its number and title, in the language of the User. */
  function cardTitle(number: string): string | undefined {
    const topic = topicOf(number);
    return topic && `${topic.number} ${topic.title[currentLanguage()]}`;
  }
  /** The Learning Levels Data Hub suggests to the User: Learning Level 4 also to a member of an Owner Unit that owns a Collection (DEC-LR-27). */
  const levels = $derived(
    status.kind === 'signedIn'
      ? suggestedLevels({
          dataAdmin: can(permissions, 'resources.assign'),
          owner: (collections ?? []).some((collection) => status.kind === 'signedIn' && status.me.groups.includes(collection.ownerUnit.id)),
        })
      : suggestedLevels({ dataAdmin: false, owner: false }),
  );
  /** A page of Query, which a User who may neither make queries nor Preview does not have (FR-PL-14). */
  const queryPage = $derived(page.kind === 'newQuery' || page.kind === 'query' || page.kind === 'project' || page.kind === 'projects' || page.kind === 'newLens' || (page.kind === 'start' && page.section.id === 'query'));
  /** The kinds of Message the User may write (`messages.write`, DEC-PL-04). */
  const writes = $derived.by(() => {
    const kinds = permissions['messages.write'].values.kinds;
    return can(permissions, 'messages.write') && Array.isArray(kinds) ? kinds : [];
  });
  /** The Messages of the Resource of an EDA, for Ask the Data Team for a list on Relationships hold (DEC-ED-60). */
  const edaTalk = $derived<EdaTalk>({
    client: messages,
    writes,
    decides: can(permissions, 'requests.decide'),
    ownerOf: (collection) => collections?.find((one) => one.id === collection)?.ownerUnit.name ?? null,
    onchanged: () => readUnread(),
  });
  /**
   * What the detail of an EDA-Probe records from a reading (DEC-ED-38, DEC-UX-388): the Known Gaps and pitfalls of the
   * Resource Card, and, for A problem, a Signal to the Data Team on the Resource, for a User who may write one.
   */
  const edaRecorder = $derived<EdaRecorder>({
    card: (id) => catalogue.resource(id),
    addGap: catalogue.addGap,
    changeGap: catalogue.changeGap,
    removeGap: catalogue.removeGap,
    addPitfall: catalogue.addPitfall,
    changePitfall: catalogue.changePitfall,
    removePitfall: catalogue.removePitfall,
    ...(writes.includes('signal')
      ? {
          signal: async (id: string, text: string) => {
            await messages.write({ kind: 'resource', id }, 'signal', text);
          },
        }
      : {}),
  });

  /** The panel is open unless the User shut it; that is remembered (navigation rule 5). */
  const panelOpen = $derived(settings?.values['panel.open'] ?? true);

  /**
   * The navigation rules: a click on another main item goes to that section and slides its panel
   * open; a click on the main item the page is in slides the panel in or out.
   */
  function select(id: string): void {
    const next = SECTIONS.find((candidate) => candidate.id === id);
    if (!next || !settings) {
      return;
    }
    if (section?.id === id) {
      settings.set('panel.open', !panelOpen);
      return;
    }
    settings.set('panel.open', true);
    router.go(next.path);
  }
</script>

<svelte:document onclick={(event) => router.follow(event)} />

<!-- Every environment but prod wears a ribbon with its name, on every screen, the sign-in included (DEC-UX-203). -->
<EnvRibbon environment={config.environment ?? 'local'} />

{#if status.kind === 'signedOut'}
  <SignIn {theme} next={router.path} problem={status.problem} account={status.account} />
{:else if status.kind === 'signedIn'}
  {@const signedIn = status}
  <AppShell
    background={signedIn.backgrounds.of(theme)}
    {theme}
    {items}
    section={section?.id}
    panelTitle={section ? sectionLabel(section) : ''}
    {panelOpen}
    initials={initialsOf(signedIn.me.name)}
    myPageActive={page.kind === 'me' || page.kind === 'groups'}
    onselect={select}
    ontheme={() => themeOnScreen.switch()}
    oncollapse={() => signedIn.settings.set('panel.open', false)}
    panel={section ? panel : undefined}
    panelActions={section?.id === 'collections' && can(permissions, 'collections.make') ? newCollection : section?.id === 'query' && can(permissions, 'queries.make') ? newQuery : undefined}
    side={(flowBox.open?.flow === 'publish' && flowResource) || (flowBox.open?.flow === 'eda' && flowEda?.id === flowBox.open.resource) ? flowSide : undefined}
  >
    {#if inQuery && page.kind !== 'query'}
      <!-- The row of the active Project on top of every screen of Query (DEC-UX-317). -->
      {@render flagsBar()}
    {/if}
    {#if page.kind === 'start' && page.section.id === 'collections'}
      <CollectionsStart
        {collections}
        {lenses}
        onsearch={async (question) => {
          const [found, lensesFound] = await Promise.all([catalogue.search(question), queries.searchLenses(question)]);
          return { lenses: lensesFound, ...found };
        }}
        groups={signedIn.me.groups}
        makes={can(permissions, 'collections.make')}
        queries={can(permissions, 'queries.make')}
        intro={signedIn.settings.values['intro.collections'] !== INTRO_VERSION}
        ondismiss={() => signedIn.settings.set('intro.collections', INTRO_VERSION)}
        onshow={() => signedIn.settings.forget('intro.collections')}
      />
    {:else if page.kind === 'messages'}
      <MessageCentre
        filter={messageFilter}
        found={centre}
        opened={page.id ? openedMessage : undefined}
        client={messages}
        forDataTeam={can(permissions, 'messages.dataTeam')}
        decides={can(permissions, 'requests.decide')}
        {decideLens}
        onchanged={changedMessage}
        ondeleted={deletedMessage}
        onreadall={readAll}
        onmark={markMessage}
      />
    {:else if queryPage && !mayQuery(permissions)}
      <NotFound />
    {:else if (page.kind === 'eda' || (page.kind === 'start' && page.section.id === 'eda')) && !mayExplore}
      <!-- The section EDA is for who may explore Resources; to anyone else it is what may not be seen (FR-ED-01). -->
      <NotFound />
    {:else if page.kind === 'start' && page.section.id === 'eda'}
      <div class="eda-start">
        <h1 class="page-title">EDA</h1>
        <p>{t('eda.start.text')}</p>
      </div>
    {:else if page.kind === 'eda'}
      {#key page.id}
        {@const edaId = page.id}
        <EdaPage
          id={page.id}
          tab={page.tab}
          probe={page.probe}
          dig={page.dig ?? null}
          client={edaClient}
          onchanged={readEdas}
          onview={showEda}
          guided={exploring === page.id}
          onguide={(from) => page.kind === 'eda' && guideEda(page.id, from === 'start')}
          go={(path) => router.go(path)}
          canQuery={can(permissions, 'queries.make')}
          onquery={(probe, ask) => openEdaQuery(edaId, probe, ask)}
          recorder={edaRecorder}
          table={edaTableOf}
          {summaryOf}
          onlistquery={(list) => openListQuery(edaId, list)}
          talk={edaTalk}
          queries={(() => {
            const project = projectList?.find((one) => one.edaOf === edaId);
            return project ? { id: project.id, count: project.queries } : null;
          })()}
        />
      {/key}
    {:else if page.kind === 'start' && page.section.id === 'learning'}
      <LearningStart
        shown={shownCards}
        cards={localCards}
        progress={progress ?? undefined}
        {levels}
        intro={signedIn.settings.values['intro.learning'] !== LEARNING_INTRO}
        ondismiss={() => signedIn.settings.set('intro.learning', LEARNING_INTRO)}
        onshow={() => signedIn.settings.forget('intro.learning')}
        onlevel={(id) => {
          unfoldLevel = { id };
          signedIn.settings.set('panel.open', true);
        }}
      />
    {:else if page.kind === 'learningCard' || page.kind === 'learningSee'}
      {@const topic = topicOf(page.id)}
      {@const card = localCards.get(page.id)}
      {@const understood = Boolean(progress?.find((one) => one.card === page.id)?.understoodAt)}
      {#if topic && card && page.kind === 'learningCard'}
        <!-- A card opens where the User stopped, so it waits for their progress. -->
        {#if progress !== undefined}{#key topic.number}
          <LearningCardPage
            {topic}
            {card}
            cards={localCards}
            {understood}
            start={startOf(topic.number)}
            {theme}
            draw={drawCard}
            messages={messagesButton ?? { href: messagesOnPath({ kind: 'learningCard', id: topic.number }), count: null }}
            onstep={(step) => openStep(topic.number, step)}
            onunderstand={(yes) => understandCard(topic.number, yes)}
          />
        {/key}{:else}<Loading />{/if}
      {:else if topic && card?.see}
        <LearningSee
          {topic}
          card={{ ...card, see: card.see }}
          {understood}
          {theme}
          draw={drawCard}
          onopen={() => openStep(topic.number, 'see')}
          onunderstand={(yes) => understandCard(topic.number, yes)}
          onwhole={(step) => (openOn = { card: topic.number, step })}
          onback={() => history.back()}
        />
      {:else}
        <NotFound />
      {/if}
    {:else if page.kind === 'chart'}
      <ChartPage id={page.id} overview={chartsShown} {charts} language={currentLanguage()} {theme} />
    {:else if page.kind === 'newQuery'}
      {#key page.resource}
        <QueryNew
          initial={page.resource}
          {collections}
          {catalogue}
          outside={can(permissions, 'queries.outside')}
          lensesOn={(on, words) => queries.suggestions(on, words)}
          ondraft={(name) => (draft = name)}
          onstart={async (fields) => {
            try {
              // From "New Lens" on a Collection, the query remembers it, for "Make it a lens" (DEC-UX-123).
              const made = await queries.create(page.forCollection ? { ...fields, forCollection: page.forCollection } : fields);
              await refreshQueries();
              router.go(queryPath(made.id));
              return true;
            } catch (error) {
              console.error('The query could not be made', error);
              return false;
            }
          }}
        />
      {/key}
    {:else if page.kind === 'query'}
      <!-- Its page lives below the others, where the queries of the row stay open (OP-UX-85). -->
    {:else if page.kind === 'project'}
      <!-- The page of a Project: its queries in one order, who is in it, Share, Leave and Delete (DEC-UX-285). -->
      {#key page.id}
        {@const projectId = page.id}
        <ProjectPage
          id={projectId}
          version={refreshed}
          projects={projectsClient}
          {identity}
          me={{ id: signedIn.me.sub, name: signedIn.me.name }}
          canMake={can(permissions, 'queries.make')}
          onnewquery={() => newEmptyQuery(projectId)}
          onchanged={() => {
            refreshProjects();
            refreshQueries();
          }}
          go={(path) => router.go(path)}
        />
      {/key}
    {:else if page.kind === 'projects'}
      <!-- All projects: every Project the User is in, the archived ones too (DEC-UX-354). -->
      <AllProjects
        list={projectList}
        projects={projectsClient}
        me={signedIn.me.sub}
        onchanged={refreshProjects}
        onnewproject={can(permissions, 'queries.make') ? () => (projectSheet = { mode: 'new', query: null }) : undefined}
        go={(path) => router.go(path)}
      />
    {:else if page.kind === 'newLens'}
      {#key page.query}
        <LensNew
          queryId={page.query}
          client={queries}
          {catalogue}
          {collections}
          me={{ name: signedIn.me.name, groups: signedIn.me.groups }}
          everyLens={reach(permissions, 'lenses.manage') === 'every'}
          canMake={can(permissions, 'lenses.make')}
          loadGroups={groupsOfUser}
          onmade={made}
        />
      {/key}
    {:else if page.kind === 'lens'}
      {#if openedLens?.lens?.state === 'waiting' || openedLens?.lens?.state === 'refused'}
        <!-- A Lens that waits for the Data Team opens as its author made it, frozen (lens-new-context, DEC-LE-05); refused, it says so (DEC-UX-128). -->
        <LensNew
          lens={openedLens.lens}
          client={queries}
          {catalogue}
          {collections}
          me={{ name: signedIn.me.name, groups: signedIn.me.groups }}
          everyLens={reach(permissions, 'lenses.manage') === 'every'}
          canMake={can(permissions, 'lenses.make')}
          loadGroups={groupsOfUser}
          onmade={made}
        />
      {:else if openedLens?.lens}
        {@const lens = openedLens.lens}
        <LensPage
          {lens}
          messages={messagesButton}
          excel={can(permissions, 'excel.keys')
            ? {
                email: signedIn.me.email,
                identity,
                feedOf: (ref: string) => `${config.queryUrl}/odata/k/${encodeURIComponent(ref)}/Rows`,
                lifetimeDays: Number(permissionValue(permissions, 'excel.keys', 'lifetimeDays') ?? 365),
                approve: rangesOf(permissions).approve,
              }
            : undefined}
          canQuery={can(permissions, 'queries.make')}
          client={queries}
          collection={collections?.find((collection) => collection.id === lens.collectionId)}
          onchanged={() => {
            readLens(lens.id);
            refresh();
          }}
          onopened={(id) => {
            refreshQueries();
            router.go(queryPath(id));
          }}
        />
      {:else if openedLens?.deleted}
        {@const gone = openedLens.deleted}
        <LensGone lens={gone} collection={collections?.find((collection) => collection.id === gone.collectionId)} messages={messagesButton} />
      {:else if openedLens?.lens === null}
        <NotFound />
      {:else}
        <Loading />
      {/if}
    {:else if page.kind === 'editLens'}
      <!-- Its Owner Unit edits what a Lens tells; a Lens that waits for the Data Team is not changed (DEC-LE-05). -->
      {#if openedLens?.lens && openedLens.lens.canManage && openedLens.lens.state !== 'waiting'}
        {#key openedLens.lens.id}
          <LensNew
            editing={openedLens.lens}
            client={queries}
            {catalogue}
            {collections}
            me={{ name: signedIn.me.name, groups: signedIn.me.groups }}
            everyLens={reach(permissions, 'lenses.manage') === 'every'}
            canMake={can(permissions, 'lenses.make')}
            loadGroups={groupsOfUser}
            onmade={made}
            ondeleted={deleted}
          />
        {/key}
      {:else if openedLens?.lens !== undefined}
        <NotFound />
      {:else}
        <Loading />
      {/if}
    {:else if page.kind === 'collection' || page.kind === 'newCollection'}
      <CollectionPage
        id={page.kind === 'collection' ? page.id : undefined}
        lenses={lenses?.filter((lens) => page.kind === 'collection' && lens.collectionId === page.id)}
        {catalogue}
        {identity}
        {registry}
        assigns={can(permissions, 'resources.assign')}
        removes={reach(permissions, 'resources.remove')}
        anyOwnerUnit={can(permissions, 'collections.make') && permissions['collections.make'].values.ownerUnit === 'any'}
        own={signedIn.me.groups}
        {waiting}
        go={(path) => router.go(path)}
        onchanged={refresh}
        onmove={move}
        listed={page.kind === 'collection' ? collections?.find((collection) => collection.id === page.id) : undefined}
        messages={page.kind === 'collection' ? messagesButton : undefined}
      />
    {:else if page.kind === 'folder'}
      <FolderPage
        collection={collections === undefined ? undefined : (collections.find((collection) => collection.id === page.collection) ?? null)}
        folderId={page.id}
        {lenses}
        {catalogue}
        removes={reach(permissions, 'resources.remove')}
        own={signedIn.me.groups}
        go={(path) => router.go(path)}
        onchanged={refresh}
        onmove={move}
      />
    {:else if page.kind === 'me'}
      <MyPage
        me={signedIn.me}
        initials={initialsOf(signedIn.me.name)}
        tab={page.tab}
        language={currentLanguage()}
        {groups}
        {theme}
        backgroundChoice={signedIn.backgrounds.choiceOf(theme)}
        onlanguage={(language: Language) => signedIn.settings.set('language', language)}
        onbackground={(choice) => signedIn.backgrounds.choose(theme, choice)}
        {identity}
        slack={catalogue}
      />
    {:else if page.kind === 'groups'}
      <!-- Groups, from My page, with no place in the rail (DEC-UX-200, FR-UM-18). -->
      <GroupsPage
        {identity}
        {catalogue}
        environment={config.environment ?? 'local'}
        me={{ sub: signedIn.me.sub, email: signedIn.me.email, name: signedIn.me.name }}
        id={page.id}
        making={page.making ?? false}
        makes={can(permissions, 'groups.manage')}
        every={can(permissions, 'groups.all.manage')}
        {collections}
        go={(path) => router.go(path)}
        onmembership={() => void membershipChanged()}
      />
    {:else if page.kind === 'resource'}
      {#if opened?.resource}
        {@const resource = opened.resource}
        <ResourcePage
          {resource}
          at={page.at}
          cell={page.cell}
          marked={page.field}
          messages={messagesButton}
          threads={onObject?.key === `resource:${resource.id}` ? onObject.messages : undefined}
          log={opened.log}
          collection={collections?.find((collection) => collection.id === resource.collectionId)}
          {collections}
          {catalogue}
          {registry}
          {queries}
          {permissions}
          groups={status.kind === 'signedIn' ? status.me.groups : []}
          onchange={(updated) => {
            if (opened?.id === updated.id) {
              opened = { ...opened, resource: updated };
            }
            // Published or deprecated, the panel shows it so.
            refresh();
          }}
          onrun={() => refreshQueries()}
          onguide={() => guide(resource.id)}
          explore={mayExplore
            ? {
                client: edaClient,
                go: (path) => router.go(path),
                // The EDA opens on its start, whose box sets up its guide (DEC-UX-405).
                onstarted: (view) => {
                  readEdas();
                  showEda(view);
                },
                ...(can(permissions, 'queries.make') ? { onquery: (probe: ProbeKey, ask: OpenInQueryAsk, how?: EdaSheetHow) => openEdaSheet(resource.id, probe, ask, how) } : {}),
                recorder: edaRecorder,
              }
            : undefined}
        />
        {@const partQuery = page.cell?.part && sheetPart?.tag === partTag(page.cell.part) ? sheetPart.id : undefined}
        {#if page.cell && (page.cell.query ?? partQuery) && mayQuery(permissions)}
          {@const cell = page.cell}
          {@const sheet = page.cell.query ?? partQuery ?? ''}
          <!-- A query of edaV2 in the query sheet over the page of its cell (DEC-ED-80, DEC-UX-421); the editor comes with it. -->
          {#await import('./screens/QuerySheet.svelte') then { default: QuerySheet }}
            {#key sheet}
              <QuerySheet
                id={sheet}
                client={queries}
                {collections}
                nonce={config.styleNonce}
                {summaryOf}
                run={sheetRun?.id === sheet}
                made={sheetRun?.id === sheet && sheetRun.made}
                onrun={() => (sheetRun = null)}
                onran={refreshQueries}
                onclose={() => router.go(edaCellPath(resource.id, cell.probe, cell.field), { replace: true })}
              />
            {/key}
          {/await}
        {/if}
      {:else if opened?.resource === null}
        <NotFound />
      {:else}
        <Loading />
      {/if}
    {:else if page.kind === 'admin'}
      <!-- Admin shows only the tools of `admin.open`; the services refuse the others too (DEC-UX-130, FR-PL-14). -->
      {#if !adminTools.includes(page.tool)}
        <NotFound />
      {:else if page.tool === 'keys'}
        <AdminExcelKeys {identity} environment={config.environment ?? 'local'} me={signedIn.me.sub} onactive={(count) => (activeKeys = count)} />
      {:else if page.tool === 'users'}
        <AdminUsers
          {identity}
          environment={config.environment ?? 'local'}
          me={signedIn.me.sub}
          filter={usersOf}
          user={page.user}
          groupsHref={adminTools.includes('permissionGroups') ? ADMIN_TOOLS.find((tool) => tool.id === 'permissionGroups')?.path : undefined}
          oncount={(count) => (userCount = count)}
        />
      {:else if page.tool === 'permissionGroups'}
        <AdminPermissionGroups
          {identity}
          environment={config.environment ?? 'local'}
          usersHref={adminTools.includes('users') ? ADMIN_TOOLS.find((tool) => tool.id === 'users')?.path : undefined}
          onusers={(group) => (usersOf = group)}
          oncount={(count) => (groupCount = count)}
        />
      {:else if page.tool === 'withdrawn'}
        <AdminWithdrawn {catalogue} environment={config.environment ?? 'local'} go={(path) => router.go(path)} oncount={(count) => (withdrawnCount = count)} />
      {:else}
        <AdminWebhooks {registry} environment={config.environment ?? 'local'} ontolookat={(count) => (webhooksToLookAt = count)} />
      {/if}
    {:else if page.kind === 'notFound'}
      <NotFound />
    {/if}
    {#if mayQuery(permissions) && alive.length > 0}
      <!-- Every query of the row opened since this tab loaded stays as the User left it; only the open one shows (OP-UX-85). -->
      <div class="query-screen" style:display={page.kind === 'query' ? undefined : 'none'}>
        {#if page.kind === 'query'}{@render flagsBar()}{/if}
        <div class="query-pages">
          <!-- The editor of Query comes when a query opens, so that the other pages load without it. -->
          {#await import('./screens/QueryPage.svelte') then { default: QueryPage }}
            {#each alive as id (id)}
              {@const shown = page.kind === 'query' && page.id === id}
              <div class="query-kept" style:display={shown ? undefined : 'none'}>
                <QueryPage
                  {id}
                  opened={shown && page.kind === 'query' ? page.run : null}
                  client={queries}
                  {summaryOf}
                  findTables={can(permissions, 'queries.outside') ? (words, filter) => registry.findTables(words, filter) : undefined}
                  {collections}
                  nonce={config.styleNonce}
                  onran={refreshQueries}
                  onmade={(made) => {
                    refreshQueries();
                    router.go(queryPath(made.id));
                  }}
                  onlens={made}
                  hiddenChange={queryHidden}
                  layout={settings?.values['query.layout'] ?? 'horizontal'}
                  onlayout={(layout) => settings?.set('query.layout', layout)}
                  onhidden={(id, hidden) => {
                    queryHidden = { id, hidden };
                    refreshQueries();
                  }}
                  {shown}
                  me={signedIn.me.sub}
                  projectNow={id in placed ? placed[id] : undefined}
                  placeable={shown && placeable}
                  onproject={(kind, query, inIt) =>
                    kind === 'remove' && inIt ? void takeOutOfProject(query.id, inIt.id) : kind !== 'remove' && (projectSheet = { mode: kind, query })}
                  onstatus={statusOf}
                  oncommands={(of, rows) => (queryCommands = { ...queryCommands, [of]: rows })}
                  go={(path) => router.go(path)}
                  eda={edaOfQuery}
                  {mac}
                />
              </div>
            {/each}
          {/await}
        </div>
      </div>
    {/if}
    {#if talkedAbout && (page.kind === 'resource' || page.kind === 'collection' || page.kind === 'lens') && page.messages}
      {@const about = talkedAbout}
      {@const collection =
        page.kind === 'collection'
          ? collections?.find((one) => one.id === about.id)
          : collections?.find((one) => one.id === (page.kind === 'resource' ? opened?.resource?.collectionId : openedLens?.lens?.collectionId))}
      {@const name = page.kind === 'collection' ? collection?.name : page.kind === 'resource' ? opened?.resource?.displayName : openedLens?.lens?.name}
      {#if name}
        <MessagesSheet
          writes={onObject?.kinds ?? writes}
          subject={{ ...about, name }}
          meta={page.kind === 'collection' ? `Collection · ${collection?.ownerUnit.name ?? ''}` : `${SUBJECT_TITLES[about.kind]}${collection ? ` · ${collection.name}` : ''}`}
          owner={collection?.ownerUnit.name ?? null}
          messages={onObject?.messages}
          client={messages}
          onchanged={() => {
            readOnObject(about);
            readUnread();
          }}
          onclose={() => {
            writeKind = null;
            reportOn = null;
            router.go(objectPath(about));
          }}
          start={writeKind}
          report={page.kind === 'resource' && reportOn?.resource === about.id ? reportOn : null}
          onreported={() => (reportOn = null)}
          decides={can(permissions, 'requests.decide')}
        />
      {/if}
    {/if}
    {#if page.kind === 'learningCard' && page.messages}
      {@const about = { kind: 'learningCard' as const, id: page.id }}
      {@const name = cardTitle(page.id)}
      {#if name && localCards.has(page.id)}
        <MessagesSheet
          writes={onObject?.kinds ?? writes}
          subject={{ ...about, name }}
          meta={t('learning.messages.meta', { level: LEVELS.find((level) => level.id === topicOf(page.id)?.level)?.name ?? '' })}
          owner={null}
          messages={onObject?.messages}
          client={messages}
          onchanged={() => {
            readOnObject(about);
            readUnread();
          }}
          onclose={() => router.go(objectPath(about))}
        />
      {/if}
    {/if}
    {#if windowCard}
      {@const opened = windowCard}
      {@const topic = topicOf(opened.card)}
      {@const card = localCards.get(opened.card)}
      {#if topic && card}
        {#key opened.card}
          <LearningWindow
            {topic}
            {card}
            cards={localCards}
            understood={Boolean(progress?.find((one) => one.card === opened.card)?.understoodAt)}
            start={startOf(opened.card)}
            {theme}
            draw={drawCard}
            onstep={(step) => openStep(opened.card, step)}
            onunderstand={(yes) => understandCard(opened.card, yes)}
            onclose={() => (windowCard = undefined)}
          />
        {/key}
      {/if}
    {/if}
    {#if talkedId && page.kind !== 'messages'}
      {@const id = talkedId}
      <MessageWindow
        {id}
        message={openedMessage?.id === id ? openedMessage.message : undefined}
        count={talkedAbout ? (onObject?.messages?.length ?? 0) : null}
        client={messages}
        decides={can(permissions, 'requests.decide')}
        {decideLens}
        onchanged={changedMessage}
        ondeleted={deletedMessage}
        onclose={() => router.go(router.path.replace(/\/messages\/[^/]+$/, ''))}
        onmark={markMessage}
      />
    {/if}
  </AppShell>
  {#if quickOpen}
    <!-- Cmd+Shift+P or Cmd+K, anywhere in Data Hub (DEC-UX-237). -->
    <QuickWindow where={quickWhere} screenGroup={page.kind === 'query' ? t('quick.group.query') : (screenCommands.group ?? t('quick.group.query'))} rows={quickRows} {findQueries} initial={quickWords} onclose={() => ([quickOpen, quickWords] = [false, ''])} recent={quickUsed} onused={(key) => (quickUsed = used(quickUsed, key))} onwent={searchWhereWent} {mac} />
  {/if}
  <!-- What is dragged, and the line that says where it went (DEC-UX-157). -->
  <DragGhost item={dragging.item} />
  <Toast key={moved.key} tone={moved.failed ? 'failed' : 'done'}>
    {#if moved.failed}{t('folder.moveFailed', { name: moved.name })}{:else}{t('folder.moved', { name: moved.name })} <b>{moved.to}</b>{/if}
  </Toast>
  <!-- A service refused for a Permission the User no longer has: the page follows what they may do now (EC-PL-01). -->
  <Toast key={lost.key} tone="failed">{t('permissions.changed', { permission: lost.name })}</Toast>
{/if}

{#snippet flowSide()}
  {#if flowBox.open?.flow === 'publish' && flowResource}
    {@const resource = flowResource}
    <PublishFlow
      {resource}
      collection={collections?.find((collection) => collection.id === resource.collectionId)?.name ?? ''}
      minimized={flowBox.open.minimized}
      here={page.kind === 'resource' && page.id === resource.id ? (page.at ?? null) : null}
      cardTitle={(card) => (localCards.has(card) ? topicOf(card)?.title[currentLanguage()] : undefined)}
      onstep={toStep}
      oncard={(card) => (windowCard = { card, from: 'flow' })}
      onobject={() => router.go(resourcePath(resource.id))}
      onminimize={(minimized) => flowBox.minimize(minimized)}
      onclose={() => flowBox.close()}
    />
  {:else if flowBox.open?.flow === 'eda' && flowEda && flowEda.id === flowBox.open.resource}
    {@const eda = flowEda.view}
    <EdaFlow
      view={eda}
      minimized={flowFolded}
      here={page.kind === 'eda' && page.id === eda.resource.id ? page.probe : null}
      cardTitle={(card) => (localCards.has(card) ? topicOf(card)?.title[currentLanguage()] : undefined)}
      onstep={(probe) => router.go(probePath(eda.resource.id, probe))}
      oncard={(card) => (windowCard = { card, from: 'flow' })}
      onobject={() => router.go(edaPath(eda.resource.id))}
      onminimize={minimizeFlow}
      onclose={() => flowBox.close()}
    />
  {/if}
{/snippet}

{#snippet panel()}
  {#if section?.id === 'collections' && status.kind === 'signedIn'}
    <CollectionsPanel
      {collections}
      {lenses}
      {waiting}
      {toComplete}
      {currentCollection}
      currentResource={page.kind === 'resource' ? page.id : undefined}
      currentLens={page.kind === 'lens' ? page.id : undefined}
      currentFolder={page.kind === 'folder' ? page.id : undefined}
      groups={status.me.groups}
      onmove={move}
    />
  {:else if section?.id === 'learning' && status.kind === 'signedIn'}
    <LearningPanel shown={shownCards} progress={progress ?? []} current={page.kind === 'learningCard' || page.kind === 'learningSee' ? page.id : undefined} unfold={unfoldLevel} />
  {:else if section?.id === 'admin' && adminTools.length > 0}
    <AdminPanel
      current={page.kind === 'admin' ? page.tool : undefined}
      tools={adminTools}
      environment={config.environment ?? 'local'}
      counts={{
        ...(webhooksToLookAt === undefined ? {} : { webhooks: webhooksToLookAt }),
        ...(activeKeys === undefined ? {} : { keys: activeKeys }),
        ...(userCount === undefined ? {} : { users: userCount }),
        ...(groupCount === undefined ? {} : { permissionGroups: groupCount }),
        ...(withdrawnCount === undefined ? {} : { withdrawn: withdrawnCount }),
      }}
    />
  {:else if section?.id === 'messages' && status.kind === 'signedIn'}
    <MessagesPanel filter={messageFilter} counts={centre?.counts} onfilter={(filter) => (messageFilter = filter)} />
  {:else if section?.id === 'query' && status.kind === 'signedIn' && mayQuery(permissions)}
    <QueryPanel
      client={queries}
      everyone={reach(permissions, 'queries.seeOthers') === 'every'}
      current={openQuery}
      runs={currentRuns}
      draft={page.kind === 'newQuery' ? draft : null}
      version={queriesVersion}
      onhidden={(id, hidden) => (queryHidden = { id, hidden })}
      projects={projectList}
      active={working}
      me={status.me.sub}
      currentProject={page.kind === 'project' ? page.id : undefined}
      loadProject={(id) => projectsClient.get(id)}
      onnewproject={can(permissions, 'queries.make') ? () => (projectSheet = { mode: 'new', query: null }) : undefined}
      onarchive={archiveProject}
    />
  {:else if section?.id === 'eda' && status.kind === 'signedIn' && mayExplore}
    <EdaPanel list={edas} {collections} current={page.kind === 'eda' ? page.id : undefined} />
  {:else if section?.id === 'charts' && status.kind === 'signedIn'}
    <ChartsPanel overview={chartsShown} current={page.kind === 'chart' ? page.id : undefined} iconUrl={(id) => charts.iconUrl(id)} />
  {/if}
{/snippet}

{#snippet newQuery()}
  <!-- Reads the queries again, such as those Claude made meanwhile, and the Projects with them (DEC-UX-163). -->
  <IconButton icon="arrows-clockwise" label={t('query.refresh')} onclick={refreshAll} />
  <IconButton icon="plus-circle-fill" label={t('query.new')} href={NEW_QUERY} />
{/snippet}

{#snippet flagsBar()}
  <!-- With no Project active, no row (DEC-UX-317). -->
  {#if working && workProject?.id === working}
    <QueryFlags
      items={rowItems}
      current={page.kind === 'query' ? openId : undefined}
      details={page.kind === 'project'}
      {mac}
      project={{ id: workProject.id, name: workProject.name, people: workProject.members.length }}
      bind:pop={rowPop}
      onremove={(id) => void removeFromRow(id)}
      onmove={(from, to) => void moveInRow(from, to)}
    />
  {/if}
  {#if projectSheet}
    {@const asked = projectSheet}
    <ProjectSheet
      mode={asked.mode}
      query={asked.query}
      projects={projectList ?? []}
      current={asked.query ? (asked.query.id in placed ? (placed[asked.query.id] ?? null) : asked.query.id === queryName?.id ? (queryName.project ?? null) : null) : null}
      me={status.kind === 'signedIn' ? status.me.sub : ''}
      onput={(target) => (asked.query ? putInProject(asked.query.id, target) : newProject({ name: 'name' in target ? target.name : '', description: 'name' in target ? (target.description ?? '') : '' }))}
      onclose={() => (projectSheet = null)}
    />
  {/if}
{/snippet}

{#snippet newCollection()}
  <IconButton icon="plus-circle-fill" label={t('collections.new')} href={NEW_COLLECTION} />
{/snippet}

<style>
  /* A query fills the height of the screen under the row of the active Project (DEC-UX-144, DEC-UX-317). */
  .query-screen { height: 100%; min-height: 0; display: flex; flex-direction: column; }
  .query-pages { flex: 1; min-height: 0; }
  .query-kept { height: 100%; }
  .eda-start { margin-top: 8px; max-width: 640px; }
  .eda-start p { margin: 10px 0 0; font-size: var(--text-small); line-height: 1.55; color: var(--text-secondary); }
</style>
