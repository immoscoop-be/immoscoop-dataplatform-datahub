import { isSegmentSubject, PROBE_KEYS, type ProbeKey, type Selection } from '@datahub/contracts/eda';
import { FIRST_CHART } from './charts.js';
import { selectionFrom } from './dig.js';
import { ADMIN_TOOLS, type AdminTool, SECTIONS, type Section } from './sections.js';

/** The tabs of My page that part 1 builds; Excel keys come with part 9 (DEC-UX-85, DEC-UX-108). */
export const MY_PAGE_TABS = ['profile', 'keys', 'background'] as const;
export type MyPageTab = (typeof MY_PAGE_TABS)[number];

/**
 * What an object page shows of its Messages: the slide-in with all of them (FR-CV-07), or one in a floating
 * window over the page, opened in context (FR-CV-09); the address names the Message.
 */
export type Talk = { readonly messages?: true; readonly message?: string };

/**
 * A spot on the page of a Resource, at an address of its own after it (DEC-CL-19, DEC-UX-274): a tab, or a part of
 * its Overview. A link from Claude opens the part that a step of the Owner Journey writes, such as its Notes.
 */
/**
 * The spots of a Resource; `classifications` is the tab Columns in the mode of its Owner, labelling each field with a
 * Classification (FR-PL-32, DEC-UX-442): reached by its address only while Clearance ships dark.
 */
export const RESOURCE_SPOTS = ['columns', 'classifications', 'eda', 'lineage', 'history', 'preview', 'summary', 'description', 'behaviour', 'gaps', 'querying', 'entities', 'maturity', 'changes', 'danger'] as const;
export type ResourceSpot = (typeof RESOURCE_SPOTS)[number];

/** The tabs of the page of the first EDA (DEC-UX-321), whose old addresses lead to the tab EDA (DEC-ED-114). */
const EDA_TABS = ['overview', 'steps', 'profile'] as const;

/**
 * Dig into what a result found (FR-ED-20), on the tab EDA of a Resource in place of its grid (DEC-ED-114): the selection
 * of rows, kept in the query of its address as JSON, and the cell whose result it started from, its EDA-Probe and its
 * field, which it leads back to; without its field, it leads back to the tab EDA.
 */
export interface DigAt {
  readonly selection: Selection;
  readonly from: ProbeKey | null;
  readonly field?: string;
}

/** A cell of edaV2 on the tab EDA of a Resource: one EDA-Probe on one field. */
export interface EdaCell {
  readonly probe: ProbeKey;
  readonly field: string;
  /**
   * The query open over it in the query sheet (DEC-ED-80, DEC-UX-421): kept in the address, so that the back of the
   * browser, after Open in Query, comes back to it, showing its last run without running it again.
   */
  readonly query?: string;
  /**
   * The part of its result a query of the query sheet is on, in place of `query` (DEC-ED-86, DEC-ED-92, DEC-ED-98): what
   * the chart shows (`view`), what is selected on it (`sel`), a period between two dates of Date range (`period`) or a
   * value off its step (`off`), each from a day to a day; a tile of Nulls, the empty rows of a value of a Key Field
   * (`tile`), or its few empty rows (`few`). Back from Query, the cell shows that part again and opens its query without
   * running it.
   */
  readonly part?: EdaPart;
}

/**
 * A part of the result of a cell its query is on (DEC-ED-86, DEC-ED-92, DEC-ED-98): from its first day to its last; a
 * tile of Nulls, by its Key Field and the key of the tile in it; or the few empty rows of Nulls.
 */
export type EdaPart =
  | { readonly kind: 'view' | 'sel' | 'period' | 'off'; readonly from: string; readonly to: string }
  | { readonly kind: 'tile'; readonly key: string; readonly tile: string }
  | { readonly kind: 'few' };

/** A part as the address holds it: `view:2026-01-01~2026-03-31`, `tile:lead_source~value:app` or `few`. */
export const partTag = (part: EdaPart): string => (part.kind === 'few' ? 'few' : part.kind === 'tile' ? `tile:${part.key}~${part.tile}` : `${part.kind}:${part.from}~${part.to}`);

/** A part from the address, or undefined when it is none. */
export function partOf(tag: string): EdaPart | undefined {
  if (tag === 'few') return { kind: 'few' };
  const [, key, tile] = /^tile:([^~]+)~(.+)$/s.exec(tag) ?? [];
  if (key && tile) return { kind: 'tile', key, tile };
  const [, kind, from, to] = /^(view|sel|period|off):(\d{4}-\d{2}-\d{2})~(\d{4}-\d{2}-\d{2})$/.exec(tag) ?? [];
  return (kind === 'view' || kind === 'sel' || kind === 'period' || kind === 'off') && from && to && from <= to ? { kind, from, to } : undefined;
}

/** How a query of edaV2 opens in the query sheet: on a part of the result, kept in the address; run, or showing its last run. */
export interface EdaSheetHow {
  readonly part?: EdaPart;
  readonly run?: boolean;
}

export type Route =
  | { readonly kind: 'start'; readonly section: Section }
  /** The Message Centre, with one Message opened on the right (FR-CV-06). */
  | { readonly kind: 'messages'; readonly id: string | null; readonly section: Section }
  | { readonly kind: 'me'; readonly tab: MyPageTab }
  /**
   * Groups, reached from My page, with no place in the rail (DEC-UX-200): the list, one Group opened on the right, or
   * the sheet of a new Group over the list (FR-UM-13, FR-UM-18).
   */
  | { readonly kind: 'groups'; readonly id: string | null; readonly making?: true }
  /**
   * The page of a Resource, in the section Collections; on its tab EDA (edaV2), the page of one cell, an EDA-Probe on a
   * field, the grid with the row of a field marked, back from its cell, or Dig into a selection of its rows (FR-ED-20).
   */
  | ({ readonly kind: 'resource'; readonly id: string; readonly section: Section; readonly at?: ResourceSpot; readonly cell?: EdaCell; readonly field?: string; readonly dig?: DigAt } & Talk)
  /** The page of a Collection (FR-CO-25). */
  | ({ readonly kind: 'collection'; readonly id: string; readonly section: Section } & Talk)
  /** The page of a folder of a Collection (FR-CO-38). */
  | { readonly kind: 'folder'; readonly collection: string; readonly id: string; readonly section: Section }
  /** An empty Collection page, being made (FR-CO-12). */
  | { readonly kind: 'newCollection'; readonly section: Section }
  /** A new query, on a Resource when it starts from its page (FR-SR-46), or for a Collection from its "New Lens" (DEC-UX-123). */
  | { readonly kind: 'newQuery'; readonly resource: string | null; readonly forCollection?: string; readonly section: Section }
  /** A query, in the section Query (FR-SR-41); with `run`, its history, at one run or at all (DEC-UX-74). */
  | ({ readonly kind: 'query'; readonly id: string; readonly run: number | 'all' | null; readonly section: Section } & Talk)
  /** The page of a Project, in the section Query (DEC-UX-285). */
  | { readonly kind: 'project'; readonly id: string; readonly section: Section }
  /** All projects: every Project the User is in, the archived ones too (DEC-UX-354). */
  | { readonly kind: 'projects'; readonly section: Section }
  /** Make it a lens, from a query, in the section Query (DEC-UX-25). */
  | { readonly kind: 'newLens'; readonly query: string; readonly section: Section }
  /** The page of a Lens, in the section Collections (DEC-UX-66). */
  | ({ readonly kind: 'lens'; readonly id: string; readonly section: Section } & Talk)
  /** Edit a Lens, for its Owner Unit (FR-LE-06). */
  | { readonly kind: 'editLens'; readonly id: string; readonly section: Section }
  /** A Learning Card, by its number, in five steps (FR-LR-27); its Messages too (FR-LR-06). */
  | ({ readonly kind: 'learningCard'; readonly id: string; readonly section: Section } & Talk)
  /** See it of a Learning Card, on a page of its own (FR-LR-29). */
  | { readonly kind: 'learningSee'; readonly id: string; readonly section: Section }
  /** A tool of Admin, for the Data Team (DEC-UX-130); on Users, with one User opened (FR-PL-07). */
  | { readonly kind: 'admin'; readonly tool: AdminTool; readonly section: Section; readonly user?: string }
  /** A chart of semgraph, in Charts, its gallery (FR-CH-06). */
  | { readonly kind: 'chart'; readonly id: string; readonly section: Section }
  /**
   * Who sees a Collection (FR-PL-25), in the section Collections, on one of its tabs; a Clearance or Classification
   * opened inside its tab, or a new one being made (DEC-UX-438); Test on one Resource (FR-PL-29).
   */
  | { readonly kind: 'whoSees'; readonly id: string; readonly tab: WhoSeesTab; readonly open?: string; readonly making?: true; readonly resource?: string; readonly section: Section }
  | { readonly kind: 'redirect'; readonly to: string }
  | { readonly kind: 'notFound' };

/** The tabs of Who sees a Collection that are built; Movements waits for its route (FR-PL-30). */
export type WhoSeesTab = 'clearances' | 'classifications' | 'test' | 'movements';

export const HOME = '/collections';
export const myPagePath = (tab: MyPageTab): string => (tab === 'profile' ? '/me' : `/me/${tab}`);
export const resourcePath = (id: string, at?: ResourceSpot): string => `/resources/${encodeURIComponent(id)}${at ? `/${at}` : ''}`;
/** The tab EDA of a Resource (edaV2): its grid, with the row of a field marked when it comes back from a cell of it. */
export const edaTabPath = (id: string, field?: string): string => `${resourcePath(id, 'eda')}${field ? `?${new URLSearchParams({ field })}` : ''}`;
/**
 * A cell of edaV2 on the tab EDA of a Resource: one EDA-Probe on one field; with a query, that query in the query sheet
 * over it (DEC-ED-80), named by its ID or by the part of the result it is on.
 */
export const edaCellPath = (id: string, probe: ProbeKey, field: string, query?: string | EdaPart): string =>
  `${resourcePath(id, 'eda')}/${probe}/${encodeURIComponent(field)}${query ? `?query=${encodeURIComponent(typeof query === 'string' ? query : partTag(query))}` : ''}`;
/** Groups, and one Group opened in it (FR-UM-18). */
export const GROUPS = '/groups';
export const groupPath = (id: string): string => `${GROUPS}/${encodeURIComponent(id)}`;
/** The sheet of a new Group, over the list (FR-UM-13). */
export const NEW_GROUP = `${GROUPS}/new`;
export const collectionPath = (id: string): string => `/collections/${encodeURIComponent(id)}`;
export const NEW_COLLECTION = '/collections/new';
/** A folder of a Collection, at an address under it (FR-CO-38). */
export const folderPath = (collection: string, id: string): string => `${collectionPath(collection)}/folders/${encodeURIComponent(id)}`;
/** Who sees a Collection, on a tab (FR-PL-25). */
export const whoSeesPath = (collection: string, tab: WhoSeesTab = 'clearances'): string => `${collectionPath(collection)}/clearance${tab === 'clearances' ? '' : `/${tab}`}`;
/** One Clearance of a Collection, inside the tab Clearances, or a new one (DEC-UX-438). */
export const clearancePath = (collection: string, id: string | 'new'): string =>
  id === 'new' ? `${collectionPath(collection)}/clearance/new-clearance` : `${collectionPath(collection)}/clearance/clearances/${encodeURIComponent(id)}`;
/** One Classification of a Collection, inside the tab Classifications, or a new one; `new` is a name a Classification may have. */
export const classificationPath = (collection: string, name: string | null): string =>
  name === null ? `${collectionPath(collection)}/clearance/new-classification` : `${collectionPath(collection)}/clearance/classifications/${encodeURIComponent(name)}`;
/** The tab Test of Who sees a Collection, on one Resource. */
export const clearanceTestPath = (collection: string, resource?: string): string => `${whoSeesPath(collection, 'test')}${resource ? `?${new URLSearchParams({ resource })}` : ''}`;
export const NEW_QUERY = '/query/new';
export const queryPath = (id: string): string => `/query/${encodeURIComponent(id)}`;
/** The history of a query, at one of its runs or at all of them, as the panel opens it (DEC-UX-74). */
export const queryRunsPath = (id: string, run?: number): string => `${queryPath(id)}/runs${run === undefined ? '' : `/${run}`}`;
/** A new query on a Resource, as "Query" on its page starts it (FR-SR-46). */
export const newQueryPath = (resource: string): string => `${NEW_QUERY}/${encodeURIComponent(resource)}`;
/** Make it a lens, from a query (DEC-UX-25). */
export const newLensPath = (query: string): string => `${queryPath(query)}/lens`;
export const lensPath = (id: string): string => `/lenses/${encodeURIComponent(id)}`;
export const editLensPath = (id: string): string => `${lensPath(id)}/edit`;
/** "New Lens" on a Collection: a new query, whose "Make it a lens" offers that Collection first (DEC-UX-123). */
export const newLensForPath = (collection: string): string => `${NEW_QUERY}/for/${encodeURIComponent(collection)}`;
/** A Learning Card, at its own address (DEC-LR-12). */
export const learningPath = (number: string): string => `/learning/${encodeURIComponent(number)}`;
/** See it of a Learning Card, on its own (FR-LR-29). */
export const seePath = (number: string): string => `${learningPath(number)}/see`;
export const MESSAGES = '/messages';
/**
 * Where something of the EDA leads (DEC-ED-114): the cell of its EDA-Probe on its field, or the tab EDA when it has no
 * field, such as The Grain holds, or a segment, whose subject is no field.
 */
export const edaPlacePath = (id: string, probe: ProbeKey | null, field?: string | null): string =>
  probe && field && !isSegmentSubject(field) ? edaCellPath(id, probe, field) : edaTabPath(id);
/**
 * Dig into a selection of the rows of a Resource (FR-ED-20), on its tab EDA: from the result of an EDA-Probe on a field,
 * the cell it leads back to.
 */
export const digPath = (id: string, selection: Selection, from?: ProbeKey | null, field?: string | null): string =>
  `${resourcePath(id, 'eda')}/dig?${new URLSearchParams({ ...(from ? { from } : {}), ...(from && field ? { field } : {}), selection: JSON.stringify(selection) })}`;
/** The Dig into an address holds, its selection checked as eda checks it (TR-ED-11); null when it holds none eda could dig into. */
function digOf(asked: URLSearchParams): DigAt | null {
  const selection = selectionFrom(asked.get('selection'));
  const from = PROBE_KEYS.find((key) => key === asked.get('from')) ?? null;
  const field = from ? asked.get('field') : null;
  return selection ? { selection, from, ...(field ? { field } : {}) } : null;
}
/** A chart in Charts, by the id semgraph gives it (FR-CH-06). */
export const chartPath = (id: string): string => `/charts/${encodeURIComponent(id)}`;
/** A Message opened in the Message Centre. */
export const messagePath = (id: string): string => `${MESSAGES}/${encodeURIComponent(id)}`;
/** Users in Admin, with one User opened (FR-PL-07). */
export const usersPath = (googleId?: string): string => (googleId ? `/admin/users/${encodeURIComponent(googleId)}` : '/admin/users');
/**
 * The page of an object a Message is on (FR-CV-02). A Message about a User, of their Permission group (FR-PL-12),
 * leads that User to My page, and the Data Team to that User on Users when Admin was given back (MSG-USR-02) or
 * when they are new (MSG-USR-03).
 */
export function objectPath(subject: { kind: string; id: string }, type?: string, params?: Readonly<Record<string, string>>): string {
  if (subject.kind === 'user') {
    // A Project shared with the User, or deleted, opens its page; taken out of one, Query (MSG-QRY-03 to MSG-QRY-05).
    if ((type === 'MSG-QRY-03' || type === 'MSG-QRY-05') && params?.projectId) return `/query/projects/${encodeURIComponent(params.projectId)}`;
    if (type === 'MSG-QRY-04') return '/query';
    return type === 'MSG-USR-02' || type === 'MSG-USR-03' ? usersPath(subject.id) : myPagePath('profile');
  }
  return subject.kind === 'resource'
    ? resourcePath(subject.id)
    : subject.kind === 'collection'
      ? collectionPath(subject.id)
      : subject.kind === 'lens'
        ? lensPath(subject.id)
        : subject.kind === 'learningCard'
          ? learningPath(subject.id)
          : // An Excel key is listed on My page, with the other keys of its User (FR-PL-02).
            subject.kind === 'excelKey'
            ? myPagePath('keys')
            : queryPath(subject.id);
}
/** The Messages on an object, in its slide-in (FR-CV-07). */
export const messagesOnPath = (subject: { kind: string; id: string }): string => `${objectPath(subject)}/messages`;
/** A Message opened in context: the page of its object, with the Message in a floating window (FR-CV-09); notifications link to it too. */
export { contextPath } from '@datahub/contracts/messages';

/**
 * What an address shows. Every address that is no page of Data Hub shows the one page for what does
 * not exist or may not be seen, which does not say which of the two it is (DEC-UX-32, FR-CO-32). Admin opens on
 * the first of the tools the User may open, every tool when they are not given.
 */
export function route(address: string, adminTools: readonly AdminTool[] = ADMIN_TOOLS.map((tool) => tool.id)): Route {
  // Which page it is follows from the path; only Dig into, the row the tab EDA marks and the query of a cell read the query.
  const mark = address.indexOf('?');
  const path = mark < 0 ? address : address.slice(0, mark);
  const asked = new URLSearchParams(mark < 0 ? '' : address.slice(mark + 1));
  const clean = path.length > 1 ? path.replace(/\/+$/, '') : path;
  if (clean === '/') {
    return { kind: 'redirect', to: HOME };
  }
  // Admin opens on its first tool the User may open (OP-UX-52, FR-PL-14).
  const admin = SECTIONS.find((candidate) => candidate.id === 'admin');
  if (admin && clean === admin.path) {
    return { kind: 'redirect', to: (ADMIN_TOOLS.find((tool) => adminTools.includes(tool.id)) ?? ADMIN_TOOLS[0]).path };
  }
  const tool = ADMIN_TOOLS.find((candidate) => candidate.path === clean);
  if (admin && tool) {
    return { kind: 'admin', tool: tool.id, section: admin };
  }
  const [, user] = /^\/admin\/users\/([^/]+)$/.exec(clean) ?? [];
  if (admin && user) {
    try {
      return { kind: 'admin', tool: 'users', section: admin, user: decodeURIComponent(user) };
    } catch {
      return { kind: 'notFound' };
    }
  }
  // Charts opens on its first chart (DEC-UX-182).
  const charts = SECTIONS.find((candidate) => candidate.id === 'charts');
  if (charts && clean === charts.path) {
    return { kind: 'redirect', to: chartPath(FIRST_CHART) };
  }
  const [, chart] = /^\/charts\/([^/]+)$/.exec(clean) ?? [];
  if (charts && chart) {
    try {
      return { kind: 'chart', id: decodeURIComponent(chart), section: charts };
    } catch {
      return { kind: 'notFound' };
    }
  }
  // The addresses of the first EDA, whose screens are turned off (DEC-ED-114), lead to the tab EDA of its Resource, so
  // that bookmarks and links keep working: the section, which has no place in the rail any more, to Collections, where
  // the Resources are; its page, Overview, Profile and the detail of an EDA-Probe, which has no field and so no cell,
  // to the tab EDA; and Dig into to Dig into on the tab EDA. What was no page there stays none.
  if (clean === '/eda') {
    return { kind: 'redirect', to: HOME };
  }
  const [, edaOf, edaAt] = /^\/eda\/([^/]+)(?:\/(.+))?$/.exec(clean) ?? [];
  if (edaOf) {
    let id: string;
    try {
      id = decodeURIComponent(edaOf);
    } catch {
      return { kind: 'notFound' };
    }
    if (edaAt === undefined || EDA_TABS.some((one) => one === edaAt && one !== 'steps') || PROBE_KEYS.some((key) => edaAt === `probes/${key}`)) {
      return { kind: 'redirect', to: edaTabPath(id) };
    }
    const dig = edaAt === 'dig' ? digOf(asked) : null;
    return dig ? { kind: 'redirect', to: digPath(id, dig.selection, dig.from, dig.field) } : { kind: 'notFound' };
  }
  const section = SECTIONS.find((candidate) => candidate.path === clean);
  if (section) {
    return section.id === 'messages' ? { kind: 'messages', id: null, section } : { kind: 'start', section };
  }
  const messages = SECTIONS.find((candidate) => candidate.id === 'messages');
  const [, opened] = /^\/messages\/([^/]+)$/.exec(clean) ?? [];
  if (messages && opened) {
    try {
      return { kind: 'messages', id: decodeURIComponent(opened), section: messages };
    } catch {
      return { kind: 'notFound' };
    }
  }
  // The Messages on an object, or one of them in context, after the address of its page.
  const [, page, , talked] = /^(.+?)\/messages(\/([^/]+))?$/.exec(clean) ?? [];
  if (page && !page.startsWith('/messages')) {
    const under = route(page);
    if (under.kind === 'resource' || under.kind === 'collection' || under.kind === 'lens' || under.kind === 'learningCard' || (under.kind === 'query' && under.run === null && talked)) {
      try {
        return talked ? { ...under, message: decodeURIComponent(talked) } : { ...under, messages: true };
      } catch {
        return { kind: 'notFound' };
      }
    }
    return { kind: 'notFound' };
  }
  if (clean === '/me') {
    return { kind: 'me', tab: 'profile' };
  }
  const tab = MY_PAGE_TABS.find((candidate) => clean === `/me/${candidate}` && candidate !== 'profile');
  if (tab) {
    return { kind: 'me', tab };
  }
  // Groups, from My page: the list, a new Group, or one Group opened (FR-UM-18).
  if (clean === GROUPS) {
    return { kind: 'groups', id: null };
  }
  if (clean === NEW_GROUP) {
    return { kind: 'groups', id: null, making: true };
  }
  const [, groupId] = /^\/groups\/([^/]+)$/.exec(clean) ?? [];
  if (groupId) {
    try {
      return { kind: 'groups', id: decodeURIComponent(groupId) };
    } catch {
      return { kind: 'notFound' };
    }
  }
  const learning = SECTIONS.find((candidate) => candidate.id === 'learning');
  const [, card, see] = /^\/learning\/([^/]+)(\/see)?$/.exec(clean) ?? [];
  if (learning && card) {
    try {
      const id = decodeURIComponent(card);
      return see ? { kind: 'learningSee', id, section: learning } : { kind: 'learningCard', id, section: learning };
    } catch {
      return { kind: 'notFound' };
    }
  }
  const query = SECTIONS.find((candidate) => candidate.id === 'query');
  const [, queryId, runs, runNumber] = /^\/query\/([^/]+)(\/runs(?:\/([1-9]\d{0,8}))?)?$/.exec(clean) ?? [];
  const [, newOn] = /^\/query\/new\/([^/]+)$/.exec(clean) ?? [];
  const [, newFor] = /^\/query\/new\/for\/([^/]+)$/.exec(clean) ?? [];
  const [, lensFrom] = /^\/query\/([^/]+)\/lens$/.exec(clean) ?? [];
  const [, projectId] = /^\/query\/projects\/([^/]+)$/.exec(clean) ?? [];
  try {
    if (query && clean === '/query/projects') {
      return { kind: 'projects', section: query };
    }
    if (query && projectId) {
      return { kind: 'project', id: decodeURIComponent(projectId), section: query };
    }
    if (query && clean === NEW_QUERY) {
      return { kind: 'newQuery', resource: null, section: query };
    }
    if (query && newFor) {
      return { kind: 'newQuery', resource: null, forCollection: decodeURIComponent(newFor), section: query };
    }
    if (query && newOn) {
      return { kind: 'newQuery', resource: decodeURIComponent(newOn), section: query };
    }
    if (query && lensFrom && lensFrom !== 'new') {
      return { kind: 'newLens', query: decodeURIComponent(lensFrom), section: query };
    }
    if (query && queryId && queryId !== 'new') {
      return { kind: 'query', id: decodeURIComponent(queryId), run: runNumber ? Number(runNumber) : runs ? 'all' : null, section: query };
    }
  } catch {
    return { kind: 'notFound' };
  }
  const collections = SECTIONS.find((candidate) => candidate.id === 'collections');
  if (!collections) {
    return { kind: 'notFound' };
  }
  if (clean === NEW_COLLECTION) {
    return { kind: 'newCollection', section: collections };
  }
  const [, editing] = /^\/lenses\/([^/]+)\/edit$/.exec(clean) ?? [];
  if (editing) {
    try {
      return { kind: 'editLens', id: decodeURIComponent(editing), section: collections };
    } catch {
      return { kind: 'notFound' };
    }
  }
  // Who sees a Collection (FR-PL-25): its tabs, one Clearance or Classification inside its tab, or a new one.
  const [, seen, seenRest] = /^\/collections\/([^/]+)\/clearance(\/.*)?$/.exec(clean) ?? [];
  if (seen) {
    try {
      const id = decodeURIComponent(seen);
      const rest = seenRest ?? '';
      const [, opened, openedName] = /^\/(clearances|classifications)\/([^/]+)$/.exec(rest) ?? [];
      if (rest === '') return { kind: 'whoSees', id, tab: 'clearances', section: collections };
      if (rest === '/classifications') return { kind: 'whoSees', id, tab: 'classifications', section: collections };
      if (rest === '/movements') return { kind: 'whoSees', id, tab: 'movements', section: collections };
      if (rest === '/test') {
        const resource = asked.get('resource');
        return { kind: 'whoSees', id, tab: 'test', ...(resource ? { resource } : {}), section: collections };
      }
      if (rest === '/new-clearance') return { kind: 'whoSees', id, tab: 'clearances', making: true, section: collections };
      if (rest === '/new-classification') return { kind: 'whoSees', id, tab: 'classifications', making: true, section: collections };
      if (opened && openedName) return { kind: 'whoSees', id, tab: opened === 'clearances' ? 'clearances' : 'classifications', open: decodeURIComponent(openedName), section: collections };
      return { kind: 'notFound' };
    } catch {
      return { kind: 'notFound' };
    }
  }
  const [, inCollection, folder] = /^\/collections\/([^/]+)\/folders\/([^/]+)$/.exec(clean) ?? [];
  if (inCollection && folder) {
    try {
      return { kind: 'folder', collection: decodeURIComponent(inCollection), id: decodeURIComponent(folder), section: collections };
    } catch {
      return { kind: 'notFound' };
    }
  }
  // Dig into a selection of the rows of a Resource, on its tab EDA (FR-ED-20): a selection that is no selection eda could
  // dig into is no page (TR-ED-11).
  const [, digged] = /^\/resources\/([^/]+)\/eda\/dig$/.exec(clean) ?? [];
  if (digged) {
    const dig = digOf(asked);
    if (!dig) {
      return { kind: 'notFound' };
    }
    try {
      return { kind: 'resource', id: decodeURIComponent(digged), section: collections, at: 'eda', dig };
    } catch {
      return { kind: 'notFound' };
    }
  }
  // A cell of edaV2 on the tab EDA of a Resource: one EDA-Probe on one field.
  const [, celled, cellProbe, cellField] = /^\/resources\/([^/]+)\/eda\/([^/]+)\/([^/]+)$/.exec(clean) ?? [];
  if (celled && cellProbe && cellField) {
    const probe = PROBE_KEYS.find((one) => one === cellProbe);
    if (!probe) {
      return { kind: 'notFound' };
    }
    try {
      // The query open over it in the query sheet (DEC-ED-80): by its ID, or by the part of the result it is on.
      const sheet = asked.get('query');
      const part = sheet ? partOf(sheet) : undefined;
      return { kind: 'resource', id: decodeURIComponent(celled), section: collections, at: 'eda', cell: { probe, field: decodeURIComponent(cellField), ...(part ? { part } : sheet ? { query: sheet } : {}) } };
    } catch {
      return { kind: 'notFound' };
    }
  }
  // A spot on the page of a Resource: one of its tabs, or a part of its Overview (DEC-CL-19).
  const [, spotted, spot] = /^\/resources\/([^/]+)\/([^/]+)$/.exec(clean) ?? [];
  if (spotted && spot) {
    const at = RESOURCE_SPOTS.find((one) => one === spot);
    if (!at) {
      return { kind: 'notFound' };
    }
    try {
      // Back from a cell of edaV2, the grid marks the row of its field.
      const field = at === 'eda' ? asked.get('field') : null;
      return { kind: 'resource', id: decodeURIComponent(spotted), section: collections, at, ...(field ? { field } : {}) };
    } catch {
      return { kind: 'notFound' };
    }
  }
  const [, kind, id] = /^\/(resources|collections|lenses)\/([^/]+)$/.exec(clean) ?? [];
  if (kind && id) {
    try {
      return { kind: kind === 'resources' ? 'resource' : kind === 'lenses' ? 'lens' : 'collection', id: decodeURIComponent(id), section: collections };
    } catch {
      return { kind: 'notFound' };
    }
  }
  return { kind: 'notFound' };
}
