import type { Form, GrantForm, MaskPattern } from '@datahub/contracts/clearance';
import type { ReliableSince, ReliableSinceInput } from '@datahub/contracts/reliable';
import type { Note, NoteFilter, NoteOrigin, NoteStep, NoteType } from '@datahub/contracts/notes';
import type { Condition } from '@datahub/contracts/row-filter';
import type { HiddenBy, HiddenFieldsChange, LockReason } from '@datahub/contracts/hidden-fields';
import type { Journey, JourneyAnswer, JourneyStepId } from '@datahub/contracts/journey';
import type { MissingOfType, ModelType, TypeField, TypeRole } from '@datahub/contracts/model-types';
import { createCall, NotFound, Refused } from './api.js';
import type { Config } from './config.js';
import type { Session } from './session.js';
import type { Marked } from './query.js';
import type { ResourceSource } from './sources.js';
import type { ClassificationView, ClearanceChange, ClearanceState, ClearanceView, Movements, NewClassification, NewClearance, ResourceLabels, TestResult, TestRunner } from './clearance.js';
import type { GroupClearance, PersonChanges } from './groupGets.js';

/** A Resource as catalogue gives it (TR-SR-05). */
export interface Resource {
  id: string;
  key: string;
  /** The full name of its table in its own case, as BigQuery knows it; what is shown and copied. */
  fullName?: string;
  displayName: string;
  name: string;
  resourceType: string;
  projectId: string;
  projectName: string | null;
  /** The Node of the registry it is the table of. */
  nodeId: string;
  description: string;
  exposures: string[];
  collectionId: string | null;
  level: number;
  registeredAt: string;
  withdrawn: boolean;
  /** Published: everyone who sees its Collection sees it (FR-SR-31). */
  published: boolean;
  /** Its use is discouraged (FR-SR-50). */
  deprecated: boolean;
}

export interface Field {
  name: string;
  position: number | null;
  dataType: string | null;
  /** From dbt. */
  description: string;
  /** From the Owner or the Data Team, next to the one from dbt; empty when there is none (FR-RC-16). */
  businessDescription: string;
  /**
   * For its Owner Unit and the Data Team: hidden for colleagues, by whom (null: Data Hub) and when, or null when they
   * see it (FR-RC-55); and why it cannot be hidden, empty when it can (DEC-RC-47). Every other User gets neither.
   */
  hidden?: HiddenBy | null;
  locked?: LockReason[];
  /** For a colleague, once Clearance started for its Collection: the form they get it in (FR-PL-33). */
  gets?: FieldGets;
}

/**
 * The form a colleague gets a field in, and how it looks (FR-PL-33, TR-PL-22): as is, masked or hashed on every row they
 * see; `rows` where it differs per row, `totals` where it comes only in totals, the words of Test (DEC-UX-465).
 */
export interface FieldGets {
  form: GrantForm | 'rows' | 'totals';
  /** Of a personal Classification. */
  personal: boolean;
  /** How a masked value looks, as its Classification masks it; null for a field not masked on any row. */
  mask: MaskPattern | null;
  /** For `rows` and `totals`: which rows give which form, for its hover. */
  rows?: FormOnRows[];
}

/**
 * Which rows give a field which form (DEC-UX-465): the rows of a Row filter, every other row, or some rows, where the
 * conditions name a field the colleague does not get.
 */
export interface FormOnRows {
  on: readonly Condition[] | 'other' | 'some';
  form: Form;
  /** The Clearance that decides it; null where no line gives the field there. */
  by: string | null;
  /** In totals: the smallest group of the line. */
  k?: number;
}

/** The mapping of a field, as the Data Admin recorded it (DEC-RC-05, DEC-RC-06, DEC-RC-14). */
export interface Mapping {
  field: string;
  kind: 'is' | 'relation' | 'performedBy';
  relationType: string | null;
  identity: string;
  subject: string | null;
  origin: 'domainModel' | 'name' | 'here';
  inDomainModel: boolean;
}

/** Where a fact recorded when adding a Resource came from: dbt, a dbt test, the Domain Model, or the Data Admin. */
export type DetailOrigin = 'dbt' | 'test' | 'domainModel' | 'here';

/** A field holding a role of the model type of its Resource, and where that came from (FR-CO-44). */
export interface RecordedTypeField {
  field: string;
  role: TypeRole;
  origin: DetailOrigin;
}

/** What the Data Admin recorded when adding a Resource (FR-CO-33, FR-CO-34, FR-CO-44, TR-CO-05). */
export interface Details {
  partition: { field: string; unit: 'hour' | 'day' | 'month' | 'year' | null } | null;
  clusterBy: string[];
  partitionFilter: 'none' | 'dataHub' | 'bigQuery';
  grain: string[];
  grainSentence: string;
  modelType: ModelType | null;
  origins: Partial<Record<'partition' | 'clusterBy' | 'partitionFilter' | 'grain' | 'grainSentence' | 'modelType', DetailOrigin>>;
  /** The fields that hold the roles of its model type; left out by an older catalogue. */
  typeFields?: RecordedTypeField[];
  release: string | null;
  mappings: Mapping[];
}

/** What its model type still misses, and the roles whose field is gone from dbt (FR-CO-45, FR-RC-29). */
export interface TypeState {
  missing: MissingOfType[];
  gone: TypeField[];
}

/** A Resource whose model type misses a field it asks for, or that has none yet, for the Data Team (FR-CO-45). */
export interface ToComplete {
  id: string;
  displayName: string;
  collection: { id: string; name: string };
  level: number;
  missing: MissingOfType[];
  gone: TypeField[];
}

/** What changes about a Resource at once; its Notes change one at a time, through their own routes (FR-RC-41). */
export type CardChanges = Partial<Omit<Card, 'notes' | 'reliableSince'> & { reliableSince: ReliableSinceInput | null }>;

/** What the Owner and the Data Team keep about a Resource in Data Hub (FR-RC-15, TR-SR-10). */
export interface Card {
  businessDescription: string;
  intendedUse: string;
  /** One text in Markdown, as the intended use (FR-RC-23, DEC-RC-43). */
  pitfalls: string;
  /** Its Notes in force, in the order of the Notes table (FR-RC-40, DEC-RC-42); written one at a time, in the Note sheet (FR-RC-41). */
  notes: Note[];
  /**
   * From which day the whole table can be relied on, or from its first row, with why not earlier and who set it
   * (FR-RC-31); null while not set, which is never either. A day set before has no why, nor who.
   */
  reliableSince: (ReliableSince & { setBy: string | null; setAt: string | null }) | null;
  /** The Date Field its Owner Unit or the Data Team chose; null takes the one its table type gives (FR-RC-32). */
  dateField: string | null;
  keyFields: string[];
}

/** A Resource with its fields, and the columns of its table left out of it (DEC-SR-33). */
export interface ResourceDetail extends Resource {
  fields: Field[];
  leftOut: { name: string; dataType: string | null; reason: string }[];
  details: Details;
  card: Card;
  /** Who published it and when, and who confirmed it last and when (FR-RC-12); null until it is published. */
  publication: { publishedAt: string; publishedBy: string; confirmedAt: string; confirmedBy: string } | null;
  /** Who deprecated it, when, why and what to use instead (DEC-UX-101). */
  deprecation: { at: string; by: string; reason: string; insteadOf: { id: string; displayName: string } | null } | null;
  /** The fields that changed since its last Confirmation, not marked seen yet: its warning (FR-MR-12). */
  changes: { field: string; change: 'added' | 'removed' | 'retyped'; old: string | null; new: string | null; at: string }[];
  /** The descriptions from dbt that changed in the last 30 days, with the text before; no field for the table (FR-RC-17). */
  descriptionChanges: { field: string | null; before: string; at: string }[];
  /** The Owner Journey: its steps, the next one, and whether it is ready to publish (DEC-MR-15); left out by an older catalogue. */
  journey?: Journey;
  /** What its model type still misses, and the roles whose field is gone (FR-CO-45, FR-RC-29); left out by an older catalogue. */
  typeState?: TypeState;
  /**
   * What the User may do with it, as catalogue says from their Permissions and its Owner Unit (TR-PL-06): describe
   * any attribute, each attribute (DEC-PL-03), publish it as its Owner (DEC-PL-06), deprecate it, and the work of a
   * Data Admin. Left out by an older catalogue, when the page falls back on whether the User manages its Collection.
   */
  canEdit?: boolean;
  canDescribe?: Readonly<Record<DescribeAttribute, boolean>>;
  canPublish?: boolean;
  canDeprecate?: boolean;
  canAssign?: boolean;
  /** May take it out of its Collection (`resources.remove`, DEC-PL-08); left out by an older catalogue. */
  canRemove?: boolean;
  /** May hide its fields from colleagues and show them again, who may describe its Key Fields (FR-RC-55). */
  canHideFields?: boolean;
  /** How many of its fields colleagues see (FR-RC-55); left out by an older catalogue. */
  visibleFields?: number;
  /**
   * For a colleague, once Clearance started for its Collection: its fields are only those their Clearances give them,
   * each with the form they get it in (FR-PL-33, TR-PL-22). Left out for everyone else.
   */
  cleared?: boolean;
}

/** A Note as it opens by its Note Code (FR-RC-42): with its history from the Log, the newest first, its Resource, and whether the User may write it. */
export interface OpenedNote {
  note: Note & { history: LogEntry[] };
  resource: { id: string; displayName: string };
  canWrite: boolean;
}

/** A new Note, as it is sent (FR-RC-40): its type, title, body and scope, where it came from, and the Signal it is linked to. */
export interface NoteInput {
  type: NoteType;
  title: string;
  body: string;
  conditions: Condition[];
  about: string[];
  origin: NoteOrigin;
  signal: string | null;
}

/** What changes of a Note: its title, body and scope; its type and where it came from stay (FR-RC-41). */
export type NoteChange = Partial<Pick<NoteInput, 'title' | 'body' | 'conditions' | 'about'>>;

/** The attributes of a Resource that are described one by one (DEC-PL-03). */
export type DescribeAttribute = 'description' | 'behaviour' | 'pitfalls' | 'availableSince' | 'gaps' | 'keyFields' | 'entityMapping';

/** A mapping of a Resource with the other Resources the User sees that carry the same identity (FR-RC-09). */
export interface Related extends Pick<Mapping, 'field' | 'kind' | 'relationType' | 'identity' | 'inDomainModel'> {
  resources: { id: string; displayName: string; level: number; field: string }[];
}

/** A model in the lineage around a Resource (DEC-AR-06). */
export interface LineageNode {
  uniqueId: string;
  name: string;
  resourceType: string;
  layer: string;
  projectId: string;
  projectName: string | null;
  distance: number;
}

export interface LineageSide {
  nodes: LineageNode[];
  edges: { parentId: string; childId: string }[];
  truncated: boolean;
}

/** The lineage around a Resource, with the Resources on it the User sees (TR-SR-11). */
export interface ResourceLineage {
  nodeId: string;
  upstream: LineageSide | null;
  downstream: LineageSide | null;
  resources: { nodeId: string; id: string; displayName: string; level: number }[];
}

/** An entry of a Log: its Log ID and parameters; the page builds its text in the language of the reader. */
export interface LogEntry {
  logId: string;
  params: Record<string, string>;
  at: string;
}

/** A Group of Data Hub, as the Owner Unit of a Collection (TR-CO-03): named, without an address (FR-UM-12). */
export interface OwnerUnit {
  id: string;
  name: string;
  /** Left over from the groups of Google: null now, and never shown. */
  email?: string | null;
}

/** A Collection as the Group that is its Owner Unit shows it (FR-UM-18). */
export interface OwnedCollection {
  id: string;
  name: string;
  icon: string | null;
  visibility: 'private' | 'public';
}

/** A Resource as its Collection lists it, in the panel. */
export interface CollectionItem {
  id: string;
  /** Its full name in BigQuery, by which a query names it (DEC-UX-73). */
  key: string;
  displayName: string;
  level: number;
  published: boolean;
  deprecated: boolean;
  withdrawn: boolean;
  /** The folder it sits in, or null at the top of its Collection (FR-CO-38). */
  folderId: string | null;
}

/** A folder of a Collection (FR-CO-38, TR-CO-07). */
export interface Folder {
  id: string;
  name: string;
  /** Plain text under its name, empty when it has none (FR-CO-42). */
  description: string;
  /** The folder it sits in, or null at the top of its Collection. */
  parentId: string | null;
  /** The name of whoever made it, and when. */
  createdBy: string;
  createdAt: string;
}

/** What moves between the folders of a Collection (FR-CO-40). */
export type MovableKind = 'resource' | 'lens' | 'folder';

/** A Collection as the User sees it (TR-CO-02): with the Resources in it they see, and its last change. */
export interface Collection {
  id: string;
  name: string;
  description: string;
  /** What its Owner Unit tells about it, in Markdown; empty when there is none (FR-CO-41). */
  intro: string;
  icon: string | null;
  ownerUnit: OwnerUnit;
  visibility: 'private' | 'public';
  /** When Clearance started for it, told to everyone; null while it works as before; left out by an older catalogue (DEC-PL-35, FR-CO-47). */
  clearanceStartedAt?: string | null;
  createdAt: string;
  createdBy: string;
  /** The User may change it (`collections.manage`, within its reach). */
  canManage: boolean;
  /** Its Owner Unit is one of the groups of the User; left out by an older catalogue. */
  owned?: boolean;
  resources: CollectionItem[];
  /** Its folders, by name (FR-CO-38). */
  folders: Folder[];
  /** The folder of each of its Lenses that sits in one, by the ID of the Lens. */
  lensFolders: Record<string, string>;
  lastChange: LogEntry | null;
}

/** A Resource as the page of its Collection lists it, with the latest entry of its Log (FR-CO-27). */
/** A Resource that dbt withdrew, as the tool Withdrawn of Admin lists it (FR-SR-55, DEC-UX-213). */
export interface WithdrawnResource {
  id: string;
  displayName: string;
  /** Its full name in BigQuery. */
  key: string;
  /** Its dbt project. */
  project: string;
  collection: { id: string; name: string } | null;
  level: number;
  withdrawnAt: string;
  /** The run of dbt that withdrew it; null when its Log does not say. */
  run: string | null;
}

export interface CollectionResource extends Resource {
  lastChange: LogEntry | null;
}

/** What a User sends to make a Collection, or what they change of one. */
export interface CollectionFields {
  name: string;
  description: string;
  icon: string;
  ownerUnit: string;
  visibility: 'private' | 'public';
  /** In Markdown (FR-CO-41); a new Collection may be made without. */
  intro?: string;
}

/** The calls of the page to catalogue, with the Access Token of the User. */
/** A Collection that shares words with a question, its name and description with them marked (DEC-UX-127). */
export interface FoundCollection {
  id: string;
  name: Marked[];
  description: Marked[];
  icon: string | null;
  /** How many of its Resources the User sees. */
  resources: number;
  shared: number;
}

/** A Resource that shares words with a question: its name and its description, the Business Description first. */
export interface FoundResource {
  id: string;
  displayName: Marked[];
  description: Marked[];
  collectionId: string;
  collectionName: string;
  level: number;
  shared: number;
}

/** What Profile shows of Slack (FR-LN-07). */
export interface SlackState {
  /** Whether the Slack app of Data Hub is set up here; without it there is no tile (OP-UX-78). */
  on: boolean;
  /** The address of the User's Google account. */
  google: string;
  /** The address Data Hub finds them by in Slack. */
  address: string;
  /** When they confirmed another address; null while it is the Google address. */
  confirmedAt: string | null;
  /** The name of the Slack account of that address; null when no one has it. */
  name: string | null;
}

export function createCatalogue(config: Config, session: Pick<Session, 'accessToken'>, request?: typeof fetch) {
  const call = createCall('catalogue', config.catalogueUrl, session, request);
  const resource = (id: string) => `/resources/${encodeURIComponent(id)}`;
  const collection = (id: string) => `/collections/${encodeURIComponent(id)}`;

  return {
    /** The Slack account Data Hub finds the User by, or that it finds none; `on` is false without the Slack app (FR-LN-07). */
    async slack(): Promise<SlackState> {
      return (await (await call('/me/slack')).json()) as SlackState;
    },
    /** The name of the Slack account that has this address; null when no one has it. */
    async slackLookup(email: string): Promise<string | null> {
      try {
        return ((await (await call('/me/slack/lookup', { method: 'POST', body: { email } })).json()) as { name: string }).name;
      } catch (error) {
        if (error instanceof NotFound) return null;
        throw error;
      }
    },
    /** Sends a code to that Slack account, in the language of the User (OP-LN-08). */
    async slackCode(email: string, language: 'nl' | 'en'): Promise<{ name: string; expiresAt: string }> {
      return (await (await call('/me/slack/code', { method: 'POST', body: { email, language } })).json()) as { name: string; expiresAt: string };
    },
    /** Takes the address once the code is right: the new state, or how many tries are left, or that the code ended. */
    async slackConfirm(code: string): Promise<SlackState | { wrong: number } | 'expired'> {
      try {
        return (await (await call('/me/slack/confirm', { method: 'POST', body: { code } })).json()) as SlackState;
      } catch (error) {
        if (error instanceof Refused && error.code === 'wrong_code') return { wrong: Number((error.body as { triesLeft?: number }).triesLeft ?? 0) };
        if (error instanceof Refused && (error.code === 'expired' || error.code === 'no_code')) return 'expired';
        throw error;
      }
    },
    /** Back to the address of the Google account. */
    async slackReset(): Promise<SlackState> {
      return (await (await call('/me/slack', { method: 'DELETE' })).json()) as SlackState;
    },
    /** The Resources that wait for a Collection: only the Data Team may ask (FR-SR-35). */
    /** Every Resource that dbt withdrew, for the tool Withdrawn of Admin (FR-SR-55). */
    async withdrawn(): Promise<WithdrawnResource[]> {
      return ((await (await call('/withdrawn')).json()) as { resources: WithdrawnResource[] }).resources;
    },
    async waiting(): Promise<Resource[]> {
      return ((await (await call('/resources?collection=none')).json()) as { resources: Resource[] }).resources;
    },
    /** The Resources whose model type misses a field it asks for, or that have none yet: only a Data Admin may ask (FR-CO-45). */
    async toComplete(): Promise<ToComplete[]> {
      return ((await (await call('/resources/to-complete')).json()) as { resources: ToComplete[] }).resources;
    },
    async resource(id: string): Promise<ResourceDetail> {
      return ((await (await call(resource(id))).json()) as { resource: ResourceDetail }).resource;
    },
    /**
     * What the User gets of a Resource, for the line of its Source CTE in a query (FR-SR-79, FR-SR-80): its fields with
     * their types, their own Sight, and the looks of its Classifications; null when they do not see it.
     */
    async source(id: string): Promise<ResourceSource | null> {
      try {
        return ((await (await call(`${resource(id)}/source`)).json()) as { source: ResourceSource }).source;
      } catch (error) {
        if (error instanceof NotFound) return null;
        throw error;
      }
    },
    async log(id: string): Promise<LogEntry[]> {
      return ((await (await call(`${resource(id)}/log`)).json()) as { entries: LogEntry[] }).entries;
    },
    /** Its Notes that pass the filters of the Notes table, in its order, with how many of each type pass the others (FR-RC-42). */
    async notes(id: string, filter: NoteFilter = {}): Promise<{ notes: Note[]; counts: Record<NoteType, number> }> {
      const query = new URLSearchParams();
      if (filter.q) query.set('q', filter.q);
      if (filter.types) query.set('types', filter.types.join(','));
      if (filter.show) query.set('show', filter.show);
      if (filter.field) query.set('field', filter.field);
      if (filter.from) query.set('from', filter.from);
      const search = query.toString();
      return (await (await call(`${resource(id)}/notes${search ? `?${search}` : ''}`)).json()) as { notes: Note[]; counts: Record<NoteType, number> };
    },
    /** A Note by its Note Code, in any case, as it is now (FR-RC-42); NotFound when it does not exist or the User may not see it. */
    async note(code: string): Promise<OpenedNote> {
      return (await (await call(`/notes/${encodeURIComponent(code)}`)).json()) as OpenedNote;
    },
    /** Adds a Note, which starts open, an Observation without a status (FR-RC-41). */
    async addNote(id: string, input: NoteInput): Promise<Note> {
      return ((await (await call(`${resource(id)}/notes`, { method: 'POST', body: input })).json()) as { note: Note }).note;
    },
    /** Changes its title, body or scope (FR-RC-41). */
    async changeNote(id: string, code: string, change: NoteChange): Promise<Note> {
      return ((await (await call(`${resource(id)}/notes/${encodeURIComponent(code)}`, { method: 'PATCH', body: change })).json()) as { note: Note }).note;
    },
    /** Takes a step of its status: Mark fixed, Won't fix, Close it or Open again (FR-RC-43). */
    async stepNote(id: string, code: string, step: NoteStep): Promise<Note> {
      return ((await (await call(`${resource(id)}/notes/${encodeURIComponent(code)}/status`, { method: 'POST', body: { step } })).json()) as { note: Note }).note;
    },
    /** Removes it: it stays in the history, its code taken for good (FR-RC-44). */
    async removeNote(id: string, code: string): Promise<Note> {
      return ((await (await call(`${resource(id)}/notes/${encodeURIComponent(code)}`, { method: 'DELETE' })).json()) as { note: Note }).note;
    },
    /** Changes what is sent of the Resource Card; catalogue logs every change (FR-RC-15). */
    async editResource(id: string, changes: CardChanges): Promise<ResourceDetail> {
      return ((await (await call(resource(id), { method: 'PATCH', body: changes })).json()) as { resource: ResourceDetail }).resource;
    },
    /**
     * Hides fields from colleagues and shows others again, in one go (FR-RC-55); a Key Field only with `dropKeyFields`,
     * which takes it out of the Key Fields too (FR-RC-58). Refused with `locked` for a field it stands on (DEC-RC-47).
     */
    async hideFields(id: string, change: HiddenFieldsChange): Promise<ResourceDetail> {
      return ((await (await call(`${resource(id)}/hidden-fields`, { method: 'PUT', body: change })).json()) as { resource: ResourceDetail }).resource;
    },
    /** Writes the Business Descriptions of fields; an empty one removes it (FR-RC-16). */
    async describeFields(id: string, fields: readonly { name: string; businessDescription: string }[]): Promise<ResourceDetail> {
      return ((await (await call(`${resource(id)}/fields`, { method: 'PUT', body: { fields } })).json()) as { resource: ResourceDetail }).resource;
    },
    /** Records the model type and its fields, the grain, storage and mappings again, from Edit relations: only a Data Admin may (DEC-UX-107, DEC-CO-27). */
    async relate(id: string, details: Record<string, unknown>): Promise<ResourceDetail> {
      return ((await (await call(`${resource(id)}/details`, { method: 'PUT', body: details })).json()) as { resource: ResourceDetail }).resource;
    },
    /** Publishes it, its first Confirmation, with the declaration the Owner ticked: only its Owner may (FR-SR-49, DEC-MR-17). */
    async publish(id: string, declaration: string): Promise<ResourceDetail> {
      return ((await (await call(`${resource(id)}/publication`, { method: 'POST', body: { declaration } })).json()) as { resource: ResourceDetail }).resource;
    },
    /** Keeps what the User said in a step of the Owner Journey, such as nothing to add to its pitfalls (DEC-MR-16). */
    async recordStep(id: string, step: JourneyStepId, answer: JourneyAnswer): Promise<Journey> {
      return ((await (await call(`${resource(id)}/journey/${step}`, { method: 'POST', body: { answer } })).json()) as { journey: Journey }).journey;
    },
    /** Marks the changes since its last Confirmation seen (FR-MR-12). */
    async markSeen(id: string): Promise<ResourceDetail> {
      return ((await (await call(`${resource(id)}/changes/seen`, { method: 'POST' })).json()) as { resource: ResourceDetail }).resource;
    },
    /** Marks it deprecated, with why and what to use instead, or takes that away (FR-SR-50). */
    async deprecate(id: string, reason: string, insteadOf: string | null): Promise<ResourceDetail> {
      return ((await (await call(`${resource(id)}/deprecation`, { method: 'PUT', body: { reason, insteadOf } })).json()) as { resource: ResourceDetail }).resource;
    },
    async undeprecate(id: string): Promise<ResourceDetail> {
      return ((await (await call(`${resource(id)}/deprecation`, { method: 'DELETE' })).json()) as { resource: ResourceDetail }).resource;
    },
    async related(id: string): Promise<Related[]> {
      return ((await (await call(`${resource(id)}/related`)).json()) as { related: Related[] }).related;
    },
    async lineage(id: string): Promise<ResourceLineage> {
      return (await call(`${resource(id)}/lineage`)).json() as Promise<ResourceLineage>;
    },
    /** The Collections and Resources the User sees that share words with a question (FR-CO-37, DEC-UX-127). */
    async search(question: string): Promise<{ collections: FoundCollection[]; resources: FoundResource[] }> {
      return (await (await call(`/search?${new URLSearchParams({ question })}`)).json()) as { collections: FoundCollection[]; resources: FoundResource[] };
    },
    /** Every Collection the User sees, by name (FR-CO-17, FR-CO-18). */
    async collections(): Promise<Collection[]> {
      return ((await (await call('/collections')).json()) as { collections: Collection[] }).collections;
    },
    /** The Collections of an Owner Unit the User may see, for the Group opened on Groups (FR-UM-18). */
    async ownerUnitCollections(groupId: string): Promise<OwnedCollection[]> {
      return ((await (await call(`/owner-units/${encodeURIComponent(groupId)}/collections`)).json()) as { collections: OwnedCollection[] }).collections;
    },
    /** What the members of a Group get through the Clearances it holds, for who is in it or manages it (FR-PL-34). */
    async groupClearance(groupId: string): Promise<GroupClearance> {
      return (await (await call(`/groups/${encodeURIComponent(groupId)}/clearance`)).json()) as GroupClearance;
    },
    /** What being in a Group changes for colleagues, by their address, for who manages it (FR-PL-34). */
    async groupChanges(groupId: string, emails: readonly string[]): Promise<PersonChanges[]> {
      return ((await (await call(`/groups/${encodeURIComponent(groupId)}/clearance/changes`, { method: 'POST', body: { emails } })).json()) as { people: PersonChanges[] }).people;
    },
    async collection(id: string): Promise<Collection> {
      return (await call(collection(id))).json() as Promise<Collection>;
    },
    async collectionResources(id: string): Promise<CollectionResource[]> {
      return ((await (await call(`${collection(id)}/resources`)).json()) as { resources: CollectionResource[] }).resources;
    },
    async collectionLog(id: string): Promise<LogEntry[]> {
      return ((await (await call(`${collection(id)}/log`)).json()) as { entries: LogEntry[] }).entries;
    },
    async createCollection(fields: CollectionFields): Promise<Collection> {
      return (await call('/collections', { method: 'POST', body: fields })).json() as Promise<Collection>;
    },
    /** Changes what is sent; catalogue logs every change (FR-CO-11). */
    async changeCollection(id: string, changes: Partial<CollectionFields>): Promise<Collection> {
      return (await call(collection(id), { method: 'PATCH', body: changes })).json() as Promise<Collection>;
    },
    /** Dissolves an empty Collection (FR-CO-10). */
    async dissolveCollection(id: string): Promise<void> {
      await call(collection(id), { method: 'DELETE' });
    },
    /**
     * Adds Resources without a Collection to it, all of them or none (FR-CO-31): only the Data Team may.
     * Each by its ID, or with what the Data Admin recorded for it (FR-CO-33, FR-CO-34).
     */
    async addResources(id: string, resources: readonly (string | ({ id: string } & Record<string, unknown>))[]): Promise<CollectionResource[]> {
      return ((await (await call(`${collection(id)}/resources`, { method: 'POST', body: { resources } })).json()) as { resources: CollectionResource[] }).resources;
    },
    /** Makes a folder at the top of a Collection, or in one of its folders (FR-CO-39). */
    async makeFolder(id: string, name: string, parentId: string | null): Promise<Folder> {
      return (await call(`${collection(id)}/folders`, { method: 'POST', body: { name, parentId } })).json() as Promise<Folder>;
    },
    /** Its name, its description or both (FR-CO-39, FR-CO-42). */
    async changeFolder(id: string, folderId: string, changes: { name?: string; description?: string }): Promise<Folder> {
      return (await call(`${collection(id)}/folders/${encodeURIComponent(folderId)}`, { method: 'PATCH', body: changes })).json() as Promise<Folder>;
    },
    /** Deletes an empty folder; one that holds something is refused with not_empty (FR-CO-39). */
    async deleteFolder(id: string, folderId: string): Promise<void> {
      await call(`${collection(id)}/folders/${encodeURIComponent(folderId)}`, { method: 'DELETE' });
    },
    /** Puts a Resource, Lens or folder of a Collection in one of its folders, or at its top with null (FR-CO-40). */
    async move(id: string, kind: MovableKind, itemId: string, folderId: string | null): Promise<void> {
      await call(`${collection(id)}/places/${kind}/${encodeURIComponent(itemId)}`, { method: 'PUT', body: { folderId } });
    },
    /** Takes a Resource out of its Collection: only the Data Team may (FR-CO-14). */
    async removeResource(id: string): Promise<void> {
      await call(`${resource(id)}/collection`, { method: 'DELETE' });
    },
    /** Who sees a Collection: its Clearances, Classifications and the labels of its fields (FR-PL-25, TR-PL-14). */
    async clearanceState(id: string): Promise<ClearanceState> {
      return (await (await call(`${collection(id)}/clearance`)).json()) as ClearanceState;
    },
    /** A new Clearance (FR-PL-28); refused with `problems` when its lines break the rules of a Clearance (TR-PL-12). */
    async createClearance(id: string, input: NewClearance): Promise<ClearanceView> {
      return ((await (await call(`${collection(id)}/clearances`, { method: 'POST', body: input })).json()) as { clearance: ClearanceView }).clearance;
    },
    /** Changes its name, description, holders or lines (FR-PL-26); catalogue logs every change. */
    async changeClearance(id: string, clearanceId: string, change: ClearanceChange): Promise<ClearanceView> {
      return ((await (await call(`${collection(id)}/clearances/${encodeURIComponent(clearanceId)}`, { method: 'PATCH', body: change })).json()) as { clearance: ClearanceView }).clearance;
    },
    async removeClearance(id: string, clearanceId: string): Promise<void> {
      await call(`${collection(id)}/clearances/${encodeURIComponent(clearanceId)}`, { method: 'DELETE' });
    },
    /** A new Classification, empty (FR-PL-31). */
    async createClassification(id: string, input: NewClassification): Promise<ClassificationView> {
      return ((await (await call(`${collection(id)}/classifications`, { method: 'POST', body: input })).json()) as { classification: ClassificationView }).classification;
    },
    async changeClassification(id: string, name: string, change: Partial<NewClassification>): Promise<ClassificationView> {
      return ((await (await call(`${collection(id)}/classifications/${encodeURIComponent(name)}`, { method: 'PATCH', body: change })).json()) as { classification: ClassificationView })
        .classification;
    },
    /** Deletes an empty Classification that is not fixed (FR-PL-20). */
    async removeClassification(id: string, name: string): Promise<void> {
      await call(`${collection(id)}/classifications/${encodeURIComponent(name)}`, { method: 'DELETE' });
    },
    /** Gives fields of a Resource their Classification, null for Not Offered (FR-PL-32). */
    async labelFields(id: string, labels: readonly { field: string; classification: string | null }[]): Promise<{ resource: ResourceLabels; started: boolean }> {
      return (await (await call(`${resource(id)}/classifications`, { method: 'PUT', body: { labels } })).json()) as { resource: ResourceLabels; started: boolean };
    },
    /** Its Owner confirms the Classifications of a Resource, the suggestions of Data Hub among them (DEC-PL-25). */
    async confirmFields(id: string): Promise<{ resource: ResourceLabels; started: boolean }> {
      return (await (await call(`${resource(id)}/classifications/confirm`, { method: 'POST' })).json()) as { resource: ResourceLabels; started: boolean };
    },
    /** The History of one Clearance, or of one Classification by its name, from the Log of the Collection (DEC-PL-35). */
    async clearanceHistory(id: string, of: { clearance: string } | { classification: string }): Promise<LogEntry[]> {
      const path = 'clearance' in of ? `clearances/${encodeURIComponent(of.clearance)}` : `classifications/${encodeURIComponent(of.classification)}`;
      return ((await (await call(`${collection(id)}/${path}/history`)).json()) as { entries: LogEntry[] }).entries;
    },
    /** Who joined or left the Groups that hold the Clearances of a Collection, and the new Users of All Users (FR-PL-30). */
    async clearanceMovements(id: string): Promise<Movements> {
      return (await (await call(`${collection(id)}/clearance/movements`)).json()) as Movements;
    },
    /** What someone sees of a Collection, with a change to one Clearance not saved yet (FR-PL-29). */
    async testClearance(id: string, runner: TestRunner, changed?: { id: string; holders?: unknown; lines?: unknown }): Promise<TestResult> {
      return (await (await call(`${collection(id)}/clearance/test`, { method: 'POST', body: changed ? { runner, changed } : { runner } })).json()) as TestResult;
    },
  };
}

export type Catalogue = ReturnType<typeof createCatalogue>;
