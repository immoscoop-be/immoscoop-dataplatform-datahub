import {
  type Clearance,
  type Classification,
  COMMON,
  type CollectionFacts,
  DESCRIPTION_MAX,
  FIXED_CLASSIFICATIONS,
  fixedForm,
  type FieldItem,
  type FieldsPick,
  fullName,
  type HashKind,
  type Holder,
  holds,
  type Line,
  type MaskPattern,
  nameProblem,
  PERSONAL_DATA,
  personalOpening,
  type Problem,
  problemsOf,
  type ResourceFacts,
  type Runner,
  type Sight,
  sightOf,
  type Suggestion,
  suggestClassification,
} from '@datahub/contracts/clearance';
import type { LockReason } from '@datahub/contracts/hidden-fields';
import { type Kysely, sql, type Transaction } from 'kysely';
import { awaitsConfirmation, confirmHere } from './confirmations.js';
import type { CatalogueDatabase } from './database.js';
import type { Viewer } from './viewer.js';

/**
 * Clearance in catalogue (FR-PL-18 to FR-PL-32, TR-PL-14 to TR-PL-20): the Clearances and Classifications of a
 * Collection and the Classification of each field of its Resources, kept here and read through the one function of
 * `@datahub/contracts/clearance`. Until Clearance starts for a Collection, once every field of its Resources is
 * confirmed (DEC-PL-25), nothing decides what someone sees from these tables. Migration `0039-clearance-everywhere`
 * started it in every Collection at once (DEC-PL-32); one made later starts with the Confirmation of its Resources.
 *
 * `.owner` and `.datateam` are made with the first read of a Collection's Clearances: `.owner` is held through the
 * Owner Unit, whatever is stored, and grants view on everything until its Owner narrows it; `.datateam` is held by the
 * Data Team and never changes (DEC-PL-17). The fixed pair of Classifications is made the same way (DEC-PL-19).
 */

type Database = Kysely<CatalogueDatabase> | Transaction<CatalogueDatabase>;

/** Who holds `.datateam`: a runner holds it when they are of the Data Team, as `runnerOf` says. */
export const DATA_TEAM_GROUP = '.datateam';

/** The lines `.owner` and `.datateam` start with: view on every row and field of every Resource. */
const EVERYTHING: Line[] = [{ kind: 'grant', resources: { every: true }, rows: [], fields: { every: true }, form: 'view' }];

/**
 * A row of `clearances` as Clearance reads it. A line in totals kept through the API on 2026-12-12 may still name
 * `periods`, the finest period of a date field it groups by, which a line no longer names (DEC-UX-457): it is left out
 * on read, so that it counts nowhere and does not come back to a page that sends the lines again; `parseLine` refuses
 * it on write. The stored row keeps it until the Clearance is saved again, so that no migration is needed.
 */
function kept<Row extends { lines: Line[] }>(row: Row): Row {
  if (!row.lines.some((line) => 'periods' in line)) return row;
  return { ...row, lines: row.lines.map(withoutPeriods) };
}

function withoutPeriods(line: Line): Line {
  if (!('periods' in line)) return line;
  const { periods: _periods, ...rest } = line;
  return rest;
}

/**
 * Who runs, from who asks (DEC-PL-14): a User with their Groups; a Data Admin, whose Permission group holds
 * `resources.assign` (the definition of a Data Admin), also holds `.datateam`.
 */
export function runnerOf(viewer: Viewer): Runner {
  return userRunner(viewer.id, viewer.groups, viewer.permissions[DATA_ADMIN]?.on === true);
}

/** The Permission that makes a Data Admin, who holds `.datateam`. */
export const DATA_ADMIN = 'resources.assign';

/** A User as a runner: with their Groups, and `.datateam` when they are a Data Admin (DEC-PL-17). */
export function userRunner(user: string, groups: readonly string[], dataAdmin: boolean): Runner {
  return { user, groups: dataAdmin ? [...groups, DATA_TEAM_GROUP] : [...groups] };
}

export interface ClearanceView {
  id: string;
  /** Its own name, such as `sales-be`; its full name adds the Collection: `credit-leads.sales-be`. */
  name: string;
  fullName: string;
  automatic: 'owner' | 'datateam' | null;
  forApplications: boolean;
  description: string;
  holders: Holder[];
  lines: Line[];
  createdAt: Date;
  updatedAt: Date;
  updatedByName: string | null;
  /** What its rules do not allow, for a line stored before its check; none for a Clearance saved here (TR-PL-12). */
  problems: Problem[];
}

export interface ClassificationView {
  name: string;
  fullName: string;
  description: string;
  personal: boolean;
  mask: MaskPattern;
  hash: HashKind;
  /** `common` and `personal-data`: never renamed or deleted, and their personal data never changes (DEC-PL-19). */
  fixed: boolean;
  /** How many fields of the Resources of the Collection are in it. */
  fields: number;
  /** The full names of the Clearances whose lines name it. */
  namedIn: string[];
}

export interface FieldLabel {
  field: string;
  /** Its Classification; null while it is Not Offered (DEC-PL-20). */
  classification: string | null;
  /** Whether someone gave it one, or made it Not Offered on purpose; false for a field nobody labelled yet. */
  labelled: boolean;
  /** What Data Hub suggests, for a field not labelled while its Resource is not confirmed (DEC-PL-25). */
  suggestion: Suggestion | null;
  /** Why it is never Not Offered: what the Resource stands on (DEC-RC-47). */
  locked: LockReason[];
}

export interface ResourceLabels {
  id: string;
  displayName: string;
  published: boolean;
  /**
   * Published in another Collection and not confirmed in this one yet: until its Classifications are confirmed here,
   * only `.owner` and `.datateam` reach it, and its Level stays where leaving put it (DEC-PL-36).
   */
  awaitingConfirmation: boolean;
  confirmed: { byName: string; at: Date } | null;
  fields: FieldLabel[];
}

/** Everything the pages of Who sees a Collection read (FR-PL-25). */
export interface ClearanceState {
  collection: { id: string; name: string; ownerUnitId: string; visibility: string; startedAt: Date | null };
  classifications: ClassificationView[];
  clearances: ClearanceView[];
  resources: ResourceLabels[];
}

export type ClearanceOutcome =
  | { outcome: 'done'; clearance: ClearanceView }
  | { outcome: 'not_found' }
  | { outcome: 'invalid'; message: string }
  | { outcome: 'problems'; problems: Problem[] }
  | { outcome: 'locked'; message: string }
  | { outcome: 'name_taken' };

export type ClassificationOutcome =
  | { outcome: 'done'; classification: ClassificationView }
  | { outcome: 'not_found' }
  | { outcome: 'invalid'; message: string }
  | { outcome: 'locked'; message: string }
  | { outcome: 'name_taken' }
  | { outcome: 'not_empty'; fields: number };

export type LabelOutcome =
  | { outcome: 'done'; resource: ResourceLabels; started: boolean }
  | { outcome: 'not_found' }
  | { outcome: 'invalid'; message: string }
  | { outcome: 'locked'; fields: { field: string; locked: LockReason[] }[] };

export interface NewClearance {
  name: string;
  forApplications: boolean;
  description: string;
  holders: Holder[];
  lines: Line[];
}

export interface ClearanceChange {
  name?: string;
  description?: string;
  holders?: Holder[];
  lines?: Line[];
}

export interface NewClassification {
  name: string;
  description: string;
  personal: boolean;
  mask: MaskPattern;
  hash: HashKind;
}

export type ClassificationChange = Partial<NewClassification>;

/** One field to label: its Classification, or null for Not Offered. */
export interface Label {
  field: string;
  classification: string | null;
}

/** What someone sees of each Resource of a Collection, for the tab Test (FR-PL-29). */
export interface TestResult {
  resources: {
    id: string;
    displayName: string;
    /** Per field its form and the Clearance that decided it, or `rows` when it differs per row. */
    fields: { field: string; classification: string | null; form: string; by: string | null }[];
    totals: { k: number; by: string }[];
  }[];
  /** The full names of the Clearances the runner holds. */
  held: string[];
  /** The Groups of the runner that hold a Clearance of the Collection, `.datateam` among them: how they reach it. */
  through: string[];
}

/** What a Group, or All Users, holds of a Collection, for Movements (FR-PL-30). */
export interface Holding {
  /** The Clearances it holds, by ID and full name. */
  clearances: { id: string; fullName: string }[];
  /**
   * Whether it opens personal data: for a Group, a field of a personal Classification that its members see in some
   * form through it and that All Users do not; for All Users, any such field.
   */
  personal: boolean;
}

/** The Groups that hold a Clearance of a Collection, by ID, and All Users when a Clearance is held by them. */
export interface Holdings {
  groups: Record<string, Holding>;
  allUsers: Holding | null;
}

/**
 * A Collection where Clearance started and a Group holds a Clearance, `.owner` for its Owner Unit among them, with what
 * the one function reads to work out what its members get through it (FR-PL-34, TR-PL-25).
 */
export interface HeldCollection {
  collection: { id: string; name: string; ownerUnit: { id: string; name: string } };
  classifications: Classification[];
  /** Its Resources that are not withdrawn, published or not, each with its Display Name. */
  resources: (ResourceFacts & { displayName: string })[];
  /** Every Clearance of the Collection, held by the Group or not, by ID and own name, its automatic holders filled in. */
  clearances: { id: string; name: string; clearance: Clearance }[];
}

/** One entry of the Log of a Collection about one Clearance or one Classification (DEC-PL-35). */
export interface HistoryEntry {
  logId: string;
  params: Record<string, string>;
  at: Date;
}

/** Whose History: one Clearance by its ID, or one Classification by its own name. */
export type HistoryOf = { clearance: string } | { classification: string };

export interface Clearances {
  /** The Clearances, Classifications and labelled fields of a Collection; undefined when it does not exist. */
  state(collectionId: string): Promise<ClearanceState | undefined>;
  create(collectionId: string, input: NewClearance, viewer: Viewer): Promise<ClearanceOutcome>;
  change(collectionId: string, clearanceId: string, change: ClearanceChange, viewer: Viewer): Promise<ClearanceOutcome>;
  remove(collectionId: string, clearanceId: string, viewer: Viewer): Promise<ClearanceOutcome>;
  createClassification(collectionId: string, input: NewClassification, viewer: Viewer): Promise<ClassificationOutcome>;
  changeClassification(collectionId: string, name: string, change: ClassificationChange, viewer: Viewer): Promise<ClassificationOutcome>;
  removeClassification(collectionId: string, name: string, viewer: Viewer): Promise<ClassificationOutcome>;
  /** Gives fields of a Resource their Classification, or makes them Not Offered (FR-PL-32). */
  label(resourceId: string, labels: readonly Label[], viewer: Viewer): Promise<LabelOutcome>;
  /**
   * Its Owner confirms the Classifications of a Resource; the last one of a Collection starts Clearance for it. One that
   * came in published from another Collection is confirmed here with it, which brings its Level back (DEC-PL-36).
   */
  confirm(resourceId: string, viewer: Viewer): Promise<LabelOutcome>;
  /** What a runner sees of the Collection, with an unsaved change to one Clearance when given (FR-PL-29, DEC-PL-29). */
  test(collectionId: string, runner: Runner, changed?: { id: string; holders?: Holder[]; lines?: Line[] }): Promise<TestResult | undefined>;
  /** What a runner sees of one Resource of a Collection where Clearance started; undefined where it did not (TR-PL-11). */
  sight(resourceId: string, runner: Runner): Promise<Sight | undefined>;
  /** What each runner sees of one Resource, in one read, in their order; undefined where Clearance did not start (FR-SR-84). */
  sights(resourceId: string, runners: readonly Runner[]): Promise<Sight[] | undefined>;
  /** The Collection a Resource that is not withdrawn sits in; undefined when it has none. */
  collectionOfResource(resourceId: string): Promise<string | undefined>;
  /**
   * The History of one Clearance or one Classification, newest first: the entries of the Log of its Collection about
   * it, under every name it had, back to when it was made, with the start of Clearance (DEC-PL-35). Undefined when it
   * does not exist.
   */
  history(collectionId: string, of: HistoryOf): Promise<HistoryEntry[] | undefined>;
  /** Who holds the Clearances of a Collection, for Movements (FR-PL-30); undefined when it does not exist. */
  holdings(collectionId: string): Promise<Holdings | undefined>;
  /**
   * The Collections, not dissolved and where Clearance started, in which a Group holds a Clearance, by name: what its
   * members get through it (FR-PL-34, TR-PL-25).
   */
  heldBy(groupId: string): Promise<HeldCollection[]>;
}

/** The fields a Resource stands on, for labelling: never Not Offered (DEC-RC-47). */
export type LockedFields = (resourceId: string) => Promise<Map<string, LockReason[]>>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * The Log IDs of a History, by what it is about (DEC-PL-35): made, renamed and deleted, the other changes, and the start
 * of Clearance, which is when a Clearance or a Classification begins to count.
 */
const HISTORY = {
  clearance: { made: 'COL-016', renamed: 'COL-019', deleted: 'COL-021', ids: ['COL-016', 'COL-017', 'COL-018', 'COL-019', 'COL-020', 'COL-021', 'COL-026'] },
  classification: { made: 'COL-022', renamed: 'COL-024', deleted: 'COL-025', ids: ['COL-022', 'COL-023', 'COL-024', 'COL-025', 'COL-026'] },
} as const;

/** The Resources a line names: its one Resource, or those its every Resource leaves out. */
const resourcesNamed = (line: Line): readonly string[] => (line.kind === 'totals' ? [line.resource] : 'resource' in line.resources ? [line.resources.resource] : (line.resources.except ?? []));

/** The holders `company` is made with, at the start of a public Collection (OP-PL-04). */
const ALL_USERS: Holder[] = [{ allUsers: true }];

/** The own name in a full name, whatever the Collection was called then: `credit-leads.sales-be` gives `sales-be`. */
const ownName = (full: string | undefined): string => (full === undefined ? '' : full.slice(full.lastIndexOf('.') + 1));
const FIXED = new Set<string>([COMMON, PERSONAL_DATA]);

/** Whether a line names a Classification among its field items. */
const itemsOf = (fields: FieldsPick): readonly FieldItem[] => ('only' in fields ? fields.only : (fields.except ?? []));
const names = (line: Line, classification: string): boolean =>
  line.kind !== 'totals' && itemsOf(line.fields).some((item) => 'classification' in item && item.classification === classification);

/** A line with a Classification renamed in its field items. */
function renamed(line: Line, from: string, to: string): Line {
  if (line.kind === 'totals') return line;
  const swap = (item: FieldItem): FieldItem => ('classification' in item && item.classification === from ? { classification: to } : item);
  const fields: FieldsPick = 'only' in line.fields ? { only: line.fields.only.map(swap) } : { ...line.fields, ...(line.fields.except ? { except: line.fields.except.map(swap) } : {}) };
  return { ...line, fields };
}

/**
 * The lines without a Classification that is deleted (EC-PL-08): each line loses it; a line whose fields named only it
 * goes, as nothing is left for it to reach.
 */
function without(lines: readonly Line[], classification: string): Line[] {
  const kept: Line[] = [];
  for (const line of lines) {
    if (!names(line, classification)) {
      kept.push(line);
      continue;
    }
    if (line.kind === 'totals') continue;
    const keep = (item: FieldItem) => !('classification' in item && item.classification === classification);
    if ('only' in line.fields) {
      const only = line.fields.only.filter(keep);
      if (only.length > 0) kept.push({ ...line, fields: { only } });
    } else {
      kept.push({ ...line, fields: { every: true, except: (line.fields.except ?? []).filter(keep) } });
    }
  }
  return kept;
}

export function createClearances(db: Kysely<CatalogueDatabase>, lockedFields: LockedFields): Clearances {
  async function collectionOf(trx: Database, id: string) {
    if (!UUID.test(id)) return undefined;
    return trx
      .selectFrom('collections')
      .select(['id', 'name', 'ownerUnitId', 'visibility', 'clearanceStartedAt'])
      .where('id', '=', id)
      .where('dissolvedAt', 'is', null)
      .executeTakeFirst();
  }

  /** The fixed pair of Classifications and `.owner` and `.datateam`, made when a Collection has none yet. */
  async function ensure(trx: Database, collectionId: string) {
    await trx
      .insertInto('classifications')
      .values(FIXED_CLASSIFICATIONS.map((one) => ({ collectionId, name: one.name, personal: one.personal })))
      .onConflict((conflict) => conflict.columns(['collectionId', 'name']).doNothing())
      .execute();
    for (const automatic of ['owner', 'datateam'] as const) {
      await sql`insert into clearances (collection_id, name, automatic, lines)
        select ${collectionId}, ${automatic}, ${automatic}, ${JSON.stringify(EVERYTHING)}::jsonb
        where not exists (select 1 from clearances where collection_id = ${collectionId} and automatic = ${automatic} and deleted_at is null)`.execute(trx);
    }
  }

  async function classificationsOf(trx: Database, collectionId: string) {
    return trx.selectFrom('classifications').selectAll().where('collectionId', '=', collectionId).orderBy('createdAt').orderBy('name').execute();
  }

  async function clearanceRows(trx: Database, collectionId: string) {
    const rows = await trx.selectFrom('clearances').selectAll().where('collectionId', '=', collectionId).where('deletedAt', 'is', null).orderBy('createdAt').orderBy('name').execute();
    return rows.map(kept);
  }

  async function clearanceRow(trx: Database, collectionId: string, clearanceId: string) {
    const row = await trx.selectFrom('clearances').selectAll().where('id', '=', clearanceId).where('collectionId', '=', collectionId).where('deletedAt', 'is', null).executeTakeFirst();
    return row && kept(row);
  }

  /** The Resources of a Collection that are not withdrawn, each with its fields and their labels. */
  async function resourcesOf(trx: Database, collectionId: string) {
    const resources = await trx
      .selectFrom('resources')
      .leftJoin('clearanceConfirmations', 'clearanceConfirmations.resourceId', 'resources.id')
      .select(['resources.id', 'resources.displayName', 'resources.publishedAt', 'clearanceConfirmations.confirmedByName', 'clearanceConfirmations.confirmedAt'])
      .select(awaitsConfirmation('resources').as('awaitingConfirmation'))
      .where('resources.collectionId', '=', collectionId)
      .where('resources.withdrawnAt', 'is', null)
      .orderBy('resources.displayName')
      .execute();
    if (resources.length === 0) return [];
    const ids = resources.map((resource) => resource.id);
    const fields = await trx.selectFrom('resourceFields').select(['resourceId', 'name']).where('resourceId', 'in', ids).orderBy(sql`position nulls last`).orderBy('name').execute();
    const labels = await trx.selectFrom('fieldClassifications').select(['resourceId', 'field', 'classification']).where('resourceId', 'in', ids).execute();
    const hidden = await trx.selectFrom('hiddenFields').select(['resourceId', 'field']).where('resourceId', 'in', ids).execute();
    return resources.map((resource) => ({
      ...resource,
      fields: fields.filter((field) => field.resourceId === resource.id).map((field) => field.name),
      labels: new Map(labels.filter((label) => label.resourceId === resource.id).map((label) => [label.field, label.classification])),
      hidden: new Set(hidden.filter((one) => one.resourceId === resource.id).map((one) => one.field)),
    }));
  }

  type ResourceRows = Awaited<ReturnType<typeof resourcesOf>>;
  type ClearanceRow = Awaited<ReturnType<typeof clearanceRows>>[number];

  /**
   * The Resources as Clearance reads them: a label that names no Classification of the Collection is Not Offered. One
   * published in another Collection counts as published here only once it is confirmed here, so that until then only
   * `.owner` and `.datateam` reach it (DEC-PL-36).
   */
  function factsOf(resources: ResourceRows, known: ReadonlySet<string>): ResourceFacts[] {
    return resources.map((resource) => ({
      id: resource.id,
      published: resource.publishedAt !== null && !resource.awaitingConfirmation,
      fields: resource.fields.map((name) => {
        const label = resource.labels.get(name) ?? null;
        return { name, classification: label !== null && known.has(label) ? label : null };
      }),
    }));
  }

  /** A Clearance as the one function reads it, its automatic holders filled in. */
  function asClearance(row: ClearanceRow, collection: { name: string; ownerUnitId: string }): Clearance {
    const holders: Holder[] = row.automatic === 'owner' ? [{ group: collection.ownerUnitId }] : row.automatic === 'datateam' ? [{ group: DATA_TEAM_GROUP }] : row.holders;
    const lines = row.automatic === 'datateam' ? EVERYTHING : row.lines;
    return { name: fullName(collection.name, row.name), automatic: row.automatic, holders, lines };
  }

  function viewOf(row: ClearanceRow, collection: { name: string; ownerUnitId: string }, facts: CollectionFacts): ClearanceView {
    const clearance = asClearance(row, collection);
    return {
      id: row.id,
      name: row.name,
      fullName: clearance.name,
      automatic: row.automatic,
      forApplications: row.forApplications,
      description: row.description,
      holders: [...clearance.holders],
      lines: [...clearance.lines],
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      updatedByName: row.updatedByName,
      problems: problemsOf(clearance, facts),
    };
  }

  async function stateOf(trx: Database, collectionId: string): Promise<ClearanceState | undefined> {
    const collection = await collectionOf(trx, collectionId);
    if (!collection) return undefined;
    await ensure(trx, collectionId);
    const [classificationRows, rows, resources] = await Promise.all([classificationsOf(trx, collectionId), clearanceRows(trx, collectionId), resourcesOf(trx, collectionId)]);
    const known = new Set(classificationRows.map((one) => one.name));
    const facts: CollectionFacts = { resources: factsOf(resources, known), classifications: classificationRows.map(({ name, personal }) => ({ name, personal })) };
    const clearances = rows.map((row) => viewOf(row, collection, facts));
    const count = new Map<string, number>();
    for (const resource of facts.resources) for (const field of resource.fields) if (field.classification) count.set(field.classification, (count.get(field.classification) ?? 0) + 1);
    const classifications = classificationRows.map((row) => ({
      name: row.name,
      fullName: fullName(collection.name, row.name),
      description: row.description,
      personal: row.personal,
      mask: row.mask,
      hash: row.hash,
      fixed: FIXED.has(row.name),
      fields: count.get(row.name) ?? 0,
      namedIn: clearances.filter((clearance) => clearance.lines.some((line) => names(line, row.name))).map((clearance) => clearance.fullName),
    }));
    // The fixed pair first, then the others in the order they were made.
    classifications.sort((a, b) => Number(b.fixed) - Number(a.fixed));
    const order = (row: ClearanceView) => (row.automatic === 'owner' ? 0 : row.automatic === 'datateam' ? 1 : 2);
    clearances.sort((a, b) => order(a) - order(b) || a.name.localeCompare(b.name));
    return {
      collection: { id: collection.id, name: collection.name, ownerUnitId: collection.ownerUnitId, visibility: collection.visibility, startedAt: collection.clearanceStartedAt },
      classifications,
      clearances,
      resources: await Promise.all(resources.map((resource) => labelsOf(resource, known))),
    };
  }

  async function labelsOf(resource: ResourceRows[number], known: ReadonlySet<string>): Promise<ResourceLabels> {
    const locks = await lockedFields(resource.id);
    const confirmed = resource.confirmedAt && resource.confirmedByName ? { byName: resource.confirmedByName, at: resource.confirmedAt } : null;
    return {
      id: resource.id,
      displayName: resource.displayName,
      published: resource.publishedAt !== null,
      awaitingConfirmation: resource.awaitingConfirmation,
      confirmed,
      fields: resource.fields.map((field) => {
        const labelled = resource.labels.has(field);
        const label = resource.labels.get(field) ?? null;
        const locked = locks.get(field) ?? [];
        // A field it stands on is never Not Offered: Data Hub suggests common for it, never to keep it out (DEC-RC-47).
        const suggested = labelled || confirmed ? null : suggestClassification({ name: field, hidden: resource.hidden.has(field) && locked.length === 0 });
        return { field, classification: label !== null && known.has(label) ? label : null, labelled, suggestion: suggested, locked };
      }),
    };
  }

  async function log(trx: Database, collectionId: string, logId: string, params: Record<string, string>, viewer: Viewer | null) {
    await trx
      .insertInto('collectionLog')
      .values({ collectionId, logId, params: { ...params, actor: viewer?.name ?? 'Data Hub' }, actorId: viewer?.id ?? null })
      .execute();
  }

  /**
   * The Display Name of every Resource that these lines name, as JSON, as it is now: the Log keeps it with a change of
   * the lines, so that the History of the Clearance names a Resource that left the Collection since (DEC-PL-42).
   */
  async function namesOfResources(trx: Database, ...lists: (readonly Line[])[]): Promise<string> {
    const ids = [...new Set(lists.flat().flatMap(resourcesNamed))].filter((id) => UUID.test(id));
    if (ids.length === 0) return '{}';
    const rows = await trx.selectFrom('resources').select(['id', 'displayName']).where('id', 'in', ids).orderBy('id').execute();
    return JSON.stringify(Object.fromEntries(rows.map((row) => [row.id, row.displayName])));
  }

  /** What a change of the lines of a Clearance keeps in its Log Entry (`COL-017`): its lines before and after (DEC-PL-42). */
  async function linesChange(trx: Database, before: readonly Line[], after: readonly Line[]): Promise<Record<string, string>> {
    return { before: JSON.stringify(before), after: JSON.stringify(after), resources: await namesOfResources(trx, before, after) };
  }

  async function logResource(trx: Database, resourceId: string, logId: string, params: Record<string, string>, viewer: Viewer) {
    await trx.insertInto('resourceLog').values({ resourceId, logId, params: { ...params, actor: viewer.name }, actorId: viewer.id }).execute();
  }

  /** The facts a Clearance of the Collection is checked against (TR-PL-12). */
  async function factsFor(trx: Database, collectionId: string): Promise<CollectionFacts> {
    const classificationRows = await classificationsOf(trx, collectionId);
    const known = new Set(classificationRows.map((one) => one.name));
    return { resources: factsOf(await resourcesOf(trx, collectionId), known), classifications: classificationRows.map(({ name, personal }) => ({ name, personal })) };
  }

  /** A held lock on the Collection, so that two changes to its Clearances never interleave. */
  async function lockCollection(trx: Database, collectionId: string) {
    return trx
      .selectFrom('collections')
      .select(['id', 'name', 'ownerUnitId', 'visibility', 'clearanceStartedAt'])
      .where('id', '=', collectionId)
      .where('dissolvedAt', 'is', null)
      .forUpdate()
      .executeTakeFirst();
  }

  /**
   * Private and public follow the Clearances once Clearance started for a Collection (DEC-PL-14): public while a
   * Clearance for people is held by All Users, else private, so that what lists and finds a Collection keeps working.
   * A change goes into its Log as a change of private or public always did (`COL-004`).
   */
  async function followVisibility(trx: Database, collection: { id: string; visibility: string; clearanceStartedAt: Date | null }, viewer: Viewer | null) {
    if (collection.clearanceStartedAt === null) return;
    const rows = await clearanceRows(trx, collection.id);
    const allUsers = rows.some((row) => !row.forApplications && row.automatic === null && row.holders.some((holder) => 'allUsers' in holder));
    const visibility = allUsers ? 'public' : 'private';
    if (visibility === collection.visibility) return;
    await trx.updateTable('collections').set({ visibility }).where('id', '=', collection.id).execute();
    await log(trx, collection.id, 'COL-004', { visibility }, viewer);
  }

  /**
   * Tells the Data Team when a save opens personal data (DEC-PL-15, FR-PL-27, `MSG-COL-02`): when the grants of a
   * Clearance give a personal Classification they did not give before, a new Clearance included, or when All Users or an
   * application comes to hold one whose grants give personal data. `.owner` and `.datateam` never tell: they hold the
   * data of the Owner Unit and of the Data Team itself. Who saved it is not told (`actorId`).
   */
  async function tellOpened(
    trx: Database,
    collection: { id: string; name: string },
    before: Pick<Clearance, 'holders' | 'lines'> | null,
    after: { name: string; holders: readonly Holder[]; lines: readonly Line[] },
    facts: CollectionFacts,
    viewer: Viewer,
  ) {
    const personal = facts.classifications.filter((one) => one.personal).map((one) => one.name);
    const classificationOf = (resource: string, field: string) =>
      facts.resources.find((one) => one.id === resource)?.fields.find((one) => one.name === field)?.classification ?? null;
    const opening = personalOpening(before, after, personal, classificationOf);
    if (!opening) return;
    await trx
      .insertInto('messages')
      .values({
        type: 'MSG-COL-02',
        subjectKind: 'collection',
        subjectId: collection.id,
        writerId: null,
        params: {
          subject: collection.name,
          clearance: fullName(collection.name, after.name),
          classifications: opening.classifications.join(', '),
          reach: opening.reach,
          applications: opening.applications.join(', '),
          actor: viewer.name,
          actorId: viewer.id,
        },
        state: null,
      })
      .execute();
  }

  const holdersProblem = (holders: readonly Holder[], forApplications: boolean): string | null =>
    holders.some((holder) => ('application' in holder) !== forApplications)
      ? forApplications
        ? 'A Clearance for applications is held by applications only.'
        : 'A Clearance for people is held by Users, Groups or All Users, never by an application.'
      : null;

  async function nameFree(trx: Database, collectionId: string, name: string, except?: string): Promise<boolean> {
    const taken = await trx
      .selectFrom('clearances')
      .select('id')
      .where('collectionId', '=', collectionId)
      .where('name', '=', name)
      .where('deletedAt', 'is', null)
      .$if(except !== undefined, (query) => query.where('id', '!=', except as string))
      .executeTakeFirst();
    return taken === undefined;
  }

  /** Data Hub starts Clearance for a Collection once every Resource in it is confirmed (DEC-PL-25). */
  async function startIfReady(trx: Database, collectionId: string, viewer: Viewer): Promise<boolean> {
    const collection = await lockCollection(trx, collectionId);
    if (!collection || collection.clearanceStartedAt !== null) return false;
    const waiting = await trx
      .selectFrom('resources')
      .leftJoin('clearanceConfirmations', 'clearanceConfirmations.resourceId', 'resources.id')
      .select('resources.id')
      .where('resources.collectionId', '=', collectionId)
      .where('resources.withdrawnAt', 'is', null)
      .where('clearanceConfirmations.resourceId', 'is', null)
      .executeTakeFirst();
    if (waiting) return false;
    await trx.updateTable('collections').set({ clearanceStartedAt: new Date() }).where('id', '=', collectionId).execute();
    await log(trx, collectionId, 'COL-026', {}, viewer);
    // A public Collection keeps what colleagues saw: a Clearance held by All Users that grants every field offered,
    // unless its Owner made Clearances of their own before the start, which then say who sees what (OP-PL-04).
    const own = await trx.selectFrom('clearances').select('id').where('collectionId', '=', collectionId).where('automatic', 'is', null).where('deletedAt', 'is', null).executeTakeFirst();
    if (collection.visibility === 'public' && !own) {
      const name = (await nameFree(trx, collectionId, 'company')) ? 'company' : 'company-before-clearance';
      await trx
        .insertInto('clearances')
        .values({
          collectionId,
          name,
          description: 'What colleagues saw before Clearance: every field offered, as it is. Made by Data Hub when Clearance started.',
          holders: JSON.stringify(ALL_USERS),
          lines: JSON.stringify(EVERYTHING),
          updatedByName: 'Data Hub',
        })
        .execute();
      await log(trx, collectionId, 'COL-016', { clearance: fullName(collection.name, name), holders: JSON.stringify(ALL_USERS), lines: JSON.stringify(EVERYTHING), resources: '{}' }, null);
    }
    // Its own Clearances say who sees it from now on, also whether it is public (DEC-PL-14).
    await followVisibility(trx, { ...collection, clearanceStartedAt: new Date() }, null);
    return true;
  }

  async function resourceOf(trx: Database, resourceId: string) {
    if (!UUID.test(resourceId)) return undefined;
    return trx.selectFrom('resources').select(['id', 'collectionId']).where('id', '=', resourceId).where('withdrawnAt', 'is', null).forUpdate().executeTakeFirst();
  }

  async function labelsNow(trx: Database, resourceId: string, collectionId: string): Promise<ResourceLabels> {
    const known = new Set((await classificationsOf(trx, collectionId)).map((one) => one.name));
    const resource = (await resourcesOf(trx, collectionId)).find((one) => one.id === resourceId);
    if (!resource) throw new Error(`Resource ${resourceId} left its Collection while it was labelled`);
    return labelsOf(resource, known);
  }

  /** What each runner sees of one Resource, in one transaction (TR-PL-11, FR-SR-84). */
  async function sightsOf(resourceId: string, runners: readonly Runner[]): Promise<Sight[] | undefined> {
    if (!UUID.test(resourceId)) return undefined;
    return db.transaction().execute(async (trx) => {
      const resource = await trx.selectFrom('resources').select(['id', 'collectionId']).where('id', '=', resourceId).executeTakeFirst();
      if (!resource?.collectionId) return undefined;
      const collection = await collectionOf(trx, resource.collectionId);
      if (!collection || collection.clearanceStartedAt === null) return undefined;
      const classificationRows = await classificationsOf(trx, collection.id);
      const known = new Set(classificationRows.map((one) => one.name));
      const resources = await resourcesOf(trx, collection.id);
      const facts = factsOf(resources, known).find((one) => one.id === resourceId);
      if (!facts) return undefined;
      const clearances = (await clearanceRows(trx, collection.id)).map((row) => asClearance(row, collection));
      const classifications = classificationRows.map(({ name, personal }) => ({ name, personal }));
      return runners.map((runner) => sightOf({ resource: facts, classifications, clearances, runner }));
    });
  }

  return {
    async state(collectionId) {
      return db.transaction().execute((trx) => stateOf(trx, collectionId));
    },

    async create(collectionId, input, viewer) {
      return db.transaction().execute(async (trx): Promise<ClearanceOutcome> => {
        const collection = await lockCollection(trx, collectionId);
        if (!collection) return { outcome: 'not_found' };
        await ensure(trx, collectionId);
        const named = nameProblem(input.name);
        if (named) return { outcome: 'invalid', message: named };
        if (input.name === 'owner' || input.name === 'datateam') return { outcome: 'name_taken' };
        if (input.description.length > DESCRIPTION_MAX) return { outcome: 'invalid', message: `A description has at most ${DESCRIPTION_MAX} characters.` };
        const holders = holdersProblem(input.holders, input.forApplications);
        if (holders) return { outcome: 'invalid', message: holders };
        if (!(await nameFree(trx, collectionId, input.name))) return { outcome: 'name_taken' };
        const facts = await factsFor(trx, collectionId);
        const problems = problemsOf({ name: input.name, automatic: null, holders: input.holders, lines: input.lines }, facts);
        if (problems.length > 0) return { outcome: 'problems', problems };
        const row = await trx
          .insertInto('clearances')
          .values({
            collectionId,
            name: input.name,
            forApplications: input.forApplications,
            description: input.description,
            holders: JSON.stringify(input.holders),
            lines: JSON.stringify(input.lines),
            createdBy: viewer.id,
            createdByName: viewer.name,
            updatedByName: viewer.name,
          })
          .returningAll()
          .executeTakeFirstOrThrow();
        // What it was made with, so that its History says it (DEC-PL-42).
        const made = { holders: JSON.stringify(input.holders), lines: JSON.stringify(input.lines), resources: await namesOfResources(trx, input.lines) };
        await log(trx, collectionId, 'COL-016', { clearance: fullName(collection.name, input.name), ...made }, viewer);
        await tellOpened(trx, collection, null, input, facts, viewer);
        await followVisibility(trx, collection, viewer);
        return { outcome: 'done', clearance: viewOf(row, collection, facts) };
      });
    },

    async change(collectionId, clearanceId, change, viewer) {
      if (!UUID.test(clearanceId)) return { outcome: 'not_found' };
      return db.transaction().execute(async (trx): Promise<ClearanceOutcome> => {
        const collection = await lockCollection(trx, collectionId);
        if (!collection) return { outcome: 'not_found' };
        const row = await clearanceRow(trx, collectionId, clearanceId);
        if (!row) return { outcome: 'not_found' };
        if (row.automatic === 'datateam') return { outcome: 'locked', message: '.datateam is fixed: the Data Team sees everything, never capped.' };
        if (row.automatic === 'owner' && (change.name !== undefined || change.holders !== undefined)) {
          return { outcome: 'locked', message: '.owner keeps its name, and its holders follow the Owner Unit; only its lines may narrow it.' };
        }
        if (change.name !== undefined) {
          const named = nameProblem(change.name);
          if (named) return { outcome: 'invalid', message: named };
          if (change.name === 'owner' || change.name === 'datateam' || !(await nameFree(trx, collectionId, change.name, clearanceId))) return { outcome: 'name_taken' };
        }
        if (change.description !== undefined && change.description.length > DESCRIPTION_MAX) {
          return { outcome: 'invalid', message: `A description has at most ${DESCRIPTION_MAX} characters.` };
        }
        if (change.holders !== undefined) {
          const holders = holdersProblem(change.holders, row.forApplications);
          if (holders) return { outcome: 'invalid', message: holders };
        }
        const facts = await factsFor(trx, collectionId);
        const next = { ...row, ...(change.name !== undefined ? { name: change.name } : {}), ...(change.description !== undefined ? { description: change.description } : {}) };
        if (change.holders !== undefined) next.holders = change.holders;
        if (change.lines !== undefined) next.lines = change.lines;
        const problems = problemsOf(asClearance(next, collection), facts);
        if ((change.lines !== undefined || change.holders !== undefined) && problems.length > 0) return { outcome: 'problems', problems };
        const updated = await trx
          .updateTable('clearances')
          .set({
            name: next.name,
            description: next.description,
            holders: JSON.stringify(next.holders),
            lines: JSON.stringify(next.lines),
            updatedByName: viewer.name,
            updatedAt: new Date(),
          })
          .where('id', '=', clearanceId)
          .returningAll()
          .executeTakeFirstOrThrow();
        const was = fullName(collection.name, row.name);
        // A change of its lines or holders keeps them before and after, so that its History says which changed (DEC-PL-42).
        if (change.lines !== undefined && JSON.stringify(change.lines) !== JSON.stringify(row.lines)) {
          await log(trx, collectionId, 'COL-017', { clearance: was, ...(await linesChange(trx, row.lines, change.lines)) }, viewer);
        }
        if (change.holders !== undefined && JSON.stringify(change.holders) !== JSON.stringify(row.holders)) {
          await log(trx, collectionId, 'COL-018', { clearance: was, before: JSON.stringify(row.holders), after: JSON.stringify(change.holders) }, viewer);
        }
        if (change.description !== undefined && change.description !== row.description) await log(trx, collectionId, 'COL-020', { clearance: was }, viewer);
        if (change.name !== undefined && change.name !== row.name) await log(trx, collectionId, 'COL-019', { clearance: was, to: fullName(collection.name, change.name) }, viewer);
        if (row.automatic === null && (change.lines !== undefined || change.holders !== undefined)) await tellOpened(trx, collection, row, next, facts, viewer);
        if (change.holders !== undefined) await followVisibility(trx, collection, viewer);
        return { outcome: 'done', clearance: viewOf(updated, collection, facts) };
      });
    },

    async remove(collectionId, clearanceId, viewer) {
      if (!UUID.test(clearanceId)) return { outcome: 'not_found' };
      return db.transaction().execute(async (trx): Promise<ClearanceOutcome> => {
        const collection = await lockCollection(trx, collectionId);
        if (!collection) return { outcome: 'not_found' };
        const row = await clearanceRow(trx, collectionId, clearanceId);
        if (!row) return { outcome: 'not_found' };
        if (row.automatic) return { outcome: 'locked', message: `.${row.automatic} is never deleted.` };
        const deleted = await trx.updateTable('clearances').set({ deletedAt: new Date(), updatedByName: viewer.name, updatedAt: new Date() }).where('id', '=', clearanceId).returningAll().executeTakeFirstOrThrow();
        await log(trx, collectionId, 'COL-021', { clearance: fullName(collection.name, row.name) }, viewer);
        await followVisibility(trx, collection, viewer);
        return { outcome: 'done', clearance: viewOf(deleted, collection, await factsFor(trx, collectionId)) };
      });
    },

    async createClassification(collectionId, input, viewer) {
      return db.transaction().execute(async (trx): Promise<ClassificationOutcome> => {
        const collection = await lockCollection(trx, collectionId);
        if (!collection) return { outcome: 'not_found' };
        await ensure(trx, collectionId);
        const named = nameProblem(input.name);
        if (named) return { outcome: 'invalid', message: named };
        if (input.description.length > DESCRIPTION_MAX) return { outcome: 'invalid', message: `A description has at most ${DESCRIPTION_MAX} characters.` };
        const taken = await trx.selectFrom('classifications').select('name').where('collectionId', '=', collectionId).where('name', '=', input.name).executeTakeFirst();
        if (taken) return { outcome: 'name_taken' };
        await trx.insertInto('classifications').values({ collectionId, ...input, createdBy: viewer.id, createdByName: viewer.name }).execute();
        await log(trx, collectionId, 'COL-022', { classification: fullName(collection.name, input.name) }, viewer);
        return found(trx, collectionId, input.name);
      });
    },

    async changeClassification(collectionId, name, change, viewer) {
      return db.transaction().execute(async (trx): Promise<ClassificationOutcome> => {
        const collection = await lockCollection(trx, collectionId);
        if (!collection) return { outcome: 'not_found' };
        await ensure(trx, collectionId);
        const row = await trx.selectFrom('classifications').selectAll().where('collectionId', '=', collectionId).where('name', '=', name).executeTakeFirst();
        if (!row) return { outcome: 'not_found' };
        const fixed = FIXED.has(name);
        if (fixed && change.name !== undefined && change.name !== name) return { outcome: 'locked', message: `${name} is fixed: it is never renamed.` };
        if (fixed && change.personal !== undefined && change.personal !== row.personal) {
          return { outcome: 'locked', message: name === COMMON ? 'common is never personal data.' : 'personal-data is always personal data.' };
        }
        if (change.name !== undefined && change.name !== name) {
          const named = nameProblem(change.name);
          if (named) return { outcome: 'invalid', message: named };
          const taken = await trx.selectFrom('classifications').select('name').where('collectionId', '=', collectionId).where('name', '=', change.name).executeTakeFirst();
          if (taken) return { outcome: 'name_taken' };
        }
        if (change.description !== undefined && change.description.length > DESCRIPTION_MAX) {
          return { outcome: 'invalid', message: `A description has at most ${DESCRIPTION_MAX} characters.` };
        }
        const to = change.name ?? name;
        const { name: _name, ...rest } = change;
        await trx.updateTable('classifications').set({ ...rest, name: to }).where('collectionId', '=', collectionId).where('name', '=', name).execute();
        if (to !== name) {
          // Its fields and the lines that name it follow the new name, in the same change.
          await sql`update field_classifications set classification = ${to}
            where classification = ${name} and resource_id in (select id from resources where collection_id = ${collectionId})`.execute(trx);
          for (const clearance of await clearanceRows(trx, collectionId)) {
            if (!clearance.lines.some((line) => names(line, name))) continue;
            await trx.updateTable('clearances').set({ lines: JSON.stringify(clearance.lines.map((line) => renamed(line, name, to))) }).where('id', '=', clearance.id).execute();
          }
          await log(trx, collectionId, 'COL-024', { classification: fullName(collection.name, name), to: fullName(collection.name, to) }, viewer);
        }
        const changedLooks = (Object.keys(rest) as (keyof typeof rest)[]).some((key) => rest[key] !== undefined && rest[key] !== row[key]);
        if (changedLooks) await log(trx, collectionId, 'COL-023', { classification: fullName(collection.name, to) }, viewer);
        return found(trx, collectionId, to);
      });
    },

    async removeClassification(collectionId, name, viewer) {
      return db.transaction().execute(async (trx): Promise<ClassificationOutcome> => {
        const collection = await lockCollection(trx, collectionId);
        if (!collection) return { outcome: 'not_found' };
        if (FIXED.has(name)) return { outcome: 'locked', message: `${name} is fixed: it is never deleted.` };
        const row = await trx.selectFrom('classifications').select('name').where('collectionId', '=', collectionId).where('name', '=', name).executeTakeFirst();
        if (!row) return { outcome: 'not_found' };
        // Only an empty one goes, so that no field opens or closes by accident (DEC-PL-26).
        const inIt = await sql<{ count: string }>`select count(*) as count from field_classifications
          where classification = ${name} and resource_id in (select id from resources where collection_id = ${collectionId} and withdrawn_at is null)`.execute(trx);
        const fields = Number(inIt.rows[0]?.count ?? 0);
        if (fields > 0) return { outcome: 'not_empty', fields };
        const view = await found(trx, collectionId, name);
        for (const clearance of await clearanceRows(trx, collectionId)) {
          if (!clearance.lines.some((line) => names(line, name))) continue;
          const lines = without(clearance.lines, name);
          await trx.updateTable('clearances').set({ lines: JSON.stringify(lines), updatedByName: viewer.name, updatedAt: new Date() }).where('id', '=', clearance.id).execute();
          await log(trx, collectionId, 'COL-017', { clearance: fullName(collection.name, clearance.name), ...(await linesChange(trx, clearance.lines, lines)) }, viewer);
        }
        // A label of a withdrawn Resource that named it is Not Offered from now on.
        await sql`update field_classifications set classification = null
          where classification = ${name} and resource_id in (select id from resources where collection_id = ${collectionId})`.execute(trx);
        await trx.deleteFrom('classifications').where('collectionId', '=', collectionId).where('name', '=', name).execute();
        await log(trx, collectionId, 'COL-025', { classification: fullName(collection.name, name) }, viewer);
        return view;
      });
    },

    async label(resourceId, labels, viewer) {
      return db.transaction().execute(async (trx): Promise<LabelOutcome> => {
        const resource = await resourceOf(trx, resourceId);
        if (!resource || !resource.collectionId) return { outcome: 'not_found' };
        const collectionId = resource.collectionId;
        await ensure(trx, collectionId);
        const known = new Set((await classificationsOf(trx, collectionId)).map((one) => one.name));
        const fields = new Set((await trx.selectFrom('resourceFields').select('name').where('resourceId', '=', resourceId).execute()).map((one) => one.name));
        const stranger = labels.find((label) => !fields.has(label.field));
        if (stranger) return { outcome: 'invalid', message: `This Resource has no field ${stranger.field}.` };
        const unknown = labels.find((label) => label.classification !== null && !known.has(label.classification));
        if (unknown) return { outcome: 'invalid', message: `Its Collection has no Classification ${unknown.classification}.` };
        const locks = await lockedFields(resourceId);
        const refused = labels.filter((label) => label.classification === null && (locks.get(label.field)?.length ?? 0) > 0);
        if (refused.length > 0) return { outcome: 'locked', fields: refused.map((label) => ({ field: label.field, locked: locks.get(label.field) ?? [] })) };
        const before = new Map((await trx.selectFrom('fieldClassifications').select(['field', 'classification']).where('resourceId', '=', resourceId).execute()).map((row) => [row.field, row.classification]));
        const changed = labels.filter((label) => !before.has(label.field) || before.get(label.field) !== label.classification);
        if (changed.length > 0) {
          await trx
            .insertInto('fieldClassifications')
            .values(changed.map((label) => ({ resourceId, field: label.field, classification: label.classification, setBy: viewer.id, setByName: viewer.name })))
            .onConflict((conflict) =>
              conflict.columns(['resourceId', 'field']).doUpdateSet((eb) => ({
                classification: eb.ref('excluded.classification'),
                setBy: eb.ref('excluded.setBy'),
                setByName: eb.ref('excluded.setByName'),
                setAt: new Date(),
              })),
            )
            .execute();
          const into = new Map<string | null, string[]>();
          for (const label of changed) into.set(label.classification, [...(into.get(label.classification) ?? []), label.field]);
          const collection = await collectionOf(trx, collectionId);
          for (const [classification, put] of into) {
            if (classification === null) await logResource(trx, resourceId, 'RES-028', { fields: put.join(', ') }, viewer);
            else await logResource(trx, resourceId, 'RES-027', { fields: put.join(', '), classification: fullName(collection?.name ?? '', classification) }, viewer);
          }
        }
        return { outcome: 'done', resource: await labelsNow(trx, resourceId, collectionId), started: false };
      });
    },

    async confirm(resourceId, viewer) {
      return db.transaction().execute(async (trx): Promise<LabelOutcome> => {
        const resource = await resourceOf(trx, resourceId);
        if (!resource || !resource.collectionId) return { outcome: 'not_found' };
        const collectionId = resource.collectionId;
        await ensure(trx, collectionId);
        const known = new Set((await classificationsOf(trx, collectionId)).map((one) => one.name));
        const current = (await resourcesOf(trx, collectionId)).find((one) => one.id === resourceId);
        if (!current) return { outcome: 'not_found' };
        const labelled = await labelsOf(current, known);
        // What is not labelled yet takes what Data Hub suggests: confirming says yes to the suggestions (FR-PL-32).
        const take = labelled.fields.filter((field) => !field.labelled && field.suggestion).map((field) => ({ field: field.field, classification: field.suggestion?.classification ?? null }));
        if (take.length > 0) {
          await trx
            .insertInto('fieldClassifications')
            .values(take.map((label) => ({ resourceId, field: label.field, classification: label.classification, setBy: viewer.id, setByName: viewer.name })))
            .onConflict((conflict) => conflict.columns(['resourceId', 'field']).doNothing())
            .execute();
        }
        await trx
          .insertInto('clearanceConfirmations')
          .values({ resourceId, confirmedBy: viewer.id, confirmedByName: viewer.name })
          .onConflict((conflict) => conflict.column('resourceId').doUpdateSet({ confirmedBy: viewer.id, confirmedByName: viewer.name, confirmedAt: new Date() }))
          .execute();
        await logResource(trx, resourceId, 'RES-029', {}, viewer);
        // A Resource that came in published is confirmed in this Collection with it: its Level comes back, and the
        // other Clearances of the Collection reach it from now on (DEC-PL-36).
        await confirmHere(trx, resourceId, viewer);
        const started = await startIfReady(trx, collectionId, viewer);
        return { outcome: 'done', resource: await labelsNow(trx, resourceId, collectionId), started };
      });
    },

    async test(collectionId, runner, changed) {
      return db.transaction().execute(async (trx): Promise<TestResult | undefined> => {
        const collection = await collectionOf(trx, collectionId);
        if (!collection) return undefined;
        await ensure(trx, collectionId);
        const classificationRows = await classificationsOf(trx, collectionId);
        const known = new Set(classificationRows.map((one) => one.name));
        const classifications: Classification[] = classificationRows.map(({ name, personal }) => ({ name, personal }));
        const resources = await resourcesOf(trx, collectionId);
        const clearances = (await clearanceRows(trx, collectionId)).map((row) => {
          if (!changed || row.id !== changed.id || row.automatic === 'datateam') return asClearance(row, collection);
          return asClearance({ ...row, ...(changed.holders && !row.automatic ? { holders: changed.holders } : {}), ...(changed.lines ? { lines: changed.lines } : {}) }, collection);
        });
        return {
          resources: factsOf(resources, known).map((facts, index) => {
            const sight = sightOf({ resource: facts, classifications, clearances, runner });
            return {
              id: facts.id,
              displayName: resources[index]?.displayName ?? '',
              fields: sight.fields.map((field) => {
                const fixed = fixedForm(field);
                return { field: field.field, classification: field.classification, form: fixed ? fixed.form : 'rows', by: fixed ? fixed.by : null };
              }),
              totals: sight.totals.map((one) => ({ k: one.k, by: one.by })),
            };
          }),
          held: clearances.filter((clearance) => holds(clearance, runner)).map((clearance) => clearance.name),
          through:
            'groups' in runner ? runner.groups.filter((group) => clearances.some((clearance) => clearance.holders.some((holder) => 'group' in holder && holder.group === group))) : [],
        };
      });
    },

    async sight(resourceId, runner) {
      return (await sightsOf(resourceId, [runner]))?.[0];
    },

    sights: sightsOf,

    async collectionOfResource(resourceId) {
      if (!UUID.test(resourceId)) return undefined;
      const row = await db.selectFrom('resources').select('collectionId').where('id', '=', resourceId).where('withdrawnAt', 'is', null).executeTakeFirst();
      return row?.collectionId ?? undefined;
    },

    async holdings(collectionId) {
      if (!UUID.test(collectionId)) return undefined;
      return db.transaction().execute(async (trx): Promise<Holdings | undefined> => {
        const collection = await collectionOf(trx, collectionId);
        if (!collection) return undefined;
        await ensure(trx, collectionId);
        const classificationRows = await classificationsOf(trx, collectionId);
        const known = new Set(classificationRows.map((one) => one.name));
        const personalNames = new Set(classificationRows.filter((one) => one.personal).map((one) => one.name));
        const classifications: Classification[] = classificationRows.map(({ name, personal }) => ({ name, personal }));
        const resources = factsOf(await resourcesOf(trx, collectionId), known);
        const rows = (await clearanceRows(trx, collectionId)).map((row) => ({ id: row.id, clearance: asClearance(row, collection) }));
        const clearances = rows.map((one) => one.clearance);
        /** The personal fields a runner sees in some form, on some row, as `resource:field`. */
        const personalSeen = (runner: Runner) =>
          new Set(
            resources.flatMap((resource) =>
              sightOf({ resource, classifications, clearances, runner })
                .fields.filter((field) => field.classification !== null && personalNames.has(field.classification))
                .filter((field) => {
                  const fixed = fixedForm(field);
                  return fixed ? fixed.form !== 'none' : field.rules.some((rule) => rule.kind === 'grant');
                })
                .map((field) => `${resource.id}:${field.field}`),
            ),
          );
        const everyone = personalSeen({ user: '', groups: [] });
        const groups: Record<string, Holding> = {};
        let allUsers: Holding | null = null;
        for (const { id, clearance } of rows) {
          for (const holder of clearance.holders) {
            if ('group' in holder && holder.group !== DATA_TEAM_GROUP) {
              const holding = (groups[holder.group] ??= { clearances: [], personal: false });
              holding.clearances.push({ id, fullName: clearance.name });
            } else if ('allUsers' in holder) {
              allUsers ??= { clearances: [], personal: everyone.size > 0 };
              allUsers.clearances.push({ id, fullName: clearance.name });
            }
          }
        }
        for (const [group, holding] of Object.entries(groups)) {
          holding.personal = [...personalSeen({ user: '', groups: [group] })].some((key) => !everyone.has(key));
        }
        return { groups, allUsers };
      });
    },

    async heldBy(groupId) {
      if (groupId.length === 0 || groupId.length > 200) return [];
      return db.transaction().execute(async (trx): Promise<HeldCollection[]> => {
        const collections = await trx
          .selectFrom('collections')
          .select(['id', 'name', 'ownerUnitId', 'ownerUnitName'])
          .where('dissolvedAt', 'is', null)
          .where('clearanceStartedAt', 'is not', null)
          .where((eb) =>
            eb.exists(
              eb
                .selectFrom('clearances')
                .select(sql`1`.as('one'))
                .whereRef('clearances.collectionId', '=', 'collections.id')
                .where('clearances.deletedAt', 'is', null)
                .where((inner) =>
                  inner.or([
                    inner(sql`clearances.holders`, '@>', sql`jsonb_build_array(jsonb_build_object('group', ${groupId}::text))`),
                    inner.and([inner('clearances.automatic', '=', 'owner'), inner('collections.ownerUnitId', '=', groupId)]),
                  ]),
                ),
            ),
          )
          .orderBy(sql`lower(name)`)
          .execute();
        return Promise.all(
          collections.map(async (collection) => {
            const [classificationRows, resources, rows] = await Promise.all([classificationsOf(trx, collection.id), resourcesOf(trx, collection.id), clearanceRows(trx, collection.id)]);
            const known = new Set(classificationRows.map((one) => one.name));
            return {
              collection: { id: collection.id, name: collection.name, ownerUnit: { id: collection.ownerUnitId, name: collection.ownerUnitName } },
              classifications: classificationRows.map(({ name, personal }) => ({ name, personal })),
              resources: factsOf(resources, known).map((facts, index) => ({ ...facts, displayName: resources[index]?.displayName ?? '' })),
              clearances: rows.map((row) => ({ id: row.id, name: row.name, clearance: asClearance(row, collection) })),
            };
          }),
        );
      });
    },

    async history(collectionId, of) {
      if (!UUID.test(collectionId)) return undefined;
      const about = 'clearance' in of ? 'clearance' : 'classification';
      let current: { name: string } | undefined;
      if ('clearance' in of) {
        if (!UUID.test(of.clearance)) return undefined;
        current = await db.selectFrom('clearances').select('name').where('id', '=', of.clearance).where('collectionId', '=', collectionId).where('deletedAt', 'is', null).executeTakeFirst();
      } else {
        current = await db.selectFrom('classifications').select('name').where('collectionId', '=', collectionId).where('name', '=', of.classification).executeTakeFirst();
      }
      if (!current) return undefined;
      const kind = HISTORY[about];
      const rows = await db
        .selectFrom('collectionLog')
        .select(['logId', 'params', 'at'])
        .where('collectionId', '=', collectionId)
        .where('logId', 'in', [...kind.ids])
        .orderBy('id', 'desc')
        .execute();
      // Back in time from its name now: a rename to that name gives the name it had before; the entry that made it,
      // or one that deleted an earlier one by the same name, is where its History begins.
      const entries: HistoryEntry[] = [];
      let name = current.name;
      for (const row of rows) {
        if (row.logId === 'COL-026') {
          entries.push(row);
        } else if (row.logId === kind.renamed) {
          if (ownName(row.params.to) !== name) continue;
          entries.push(row);
          name = ownName(row.params[about]);
        } else if (ownName(row.params[about]) === name) {
          if (row.logId === kind.deleted) break;
          entries.push(row);
          if (row.logId === kind.made) break;
        }
      }
      return entries;
    },
  };

  async function found(trx: Database, collectionId: string, name: string): Promise<ClassificationOutcome> {
    const state = await stateOf(trx, collectionId);
    const classification = state?.classifications.find((one) => one.name === name);
    return classification ? { outcome: 'done', classification } : { outcome: 'not_found' };
  }
}
