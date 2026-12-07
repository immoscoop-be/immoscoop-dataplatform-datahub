import { canWith, NO_PERMISSIONS, type Permissions, reach } from '@datahub/contracts';
import { MESSAGE_CATALOGUE } from '@datahub/contracts/message-catalogue';
import { MESSAGE_MARKS, type MessageKind, type MessageMark, type MessageType, type SubjectKind } from '@datahub/contracts/messages';
import { topicOf } from '@datahub/learning';
import { type Kysely, type RawBuilder, type Selectable, sql, type SqlBool, type Transaction } from 'kysely';
import type { Collection, Viewer } from './collections.js';
import type { CatalogueDatabase } from './database.js';
import { may, seesAll } from './viewer.js';

/**
 * Conversations (FR-CV-01 to FR-CV-09): every Message is placed on its object and kept once, by its
 * Subject (DEC-CV-02); the Message Centre, the Messages on an object and a Message opened in context all
 * read from here. Who sees a Message follows who sees its object (FR-CV-05), as `catalogue.see` says
 * (DEC-PL-02); a Message keeps its Message ID and parameters, and the words of whoever wrote it (DEC-CV-07).
 * Who replies to the Messages of others, and closes them, follows their Permissions (DEC-PL-04); what was
 * for the Data Team is for whoever gets the Messages for the Data Team (`messages.dataTeam`, FR-PL-15).
 */

const TYPES = new Map<string, MessageType>(MESSAGE_CATALOGUE.map((type) => [type.id, type]));
const idsWhere = (test: (type: MessageType) => boolean) => MESSAGE_CATALOGUE.filter(test).map((type) => type.id);

/** What a User writes on an object, by its Message ID (MSG-CNV-01 to MSG-CNV-03). */
export const WRITTEN = { question: 'MSG-CNV-01', remark: 'MSG-CNV-02', signal: 'MSG-CNV-03' } as const;
export type WrittenKind = keyof typeof WRITTEN;

/**
 * The objects a User writes on from their page, and what each takes: a Signal is about data (FR-CV-07). A
 * Learning Card takes a Question or a Remark, for the Data Team, which writes the cards (FR-LR-06).
 */
export const WRITTEN_ON = {
  collection: ['question', 'remark'],
  resource: ['question', 'remark', 'signal'],
  lens: ['question', 'remark', 'signal'],
  learningCard: ['question', 'remark'],
} as const satisfies Partial<Record<SubjectKind, readonly WrittenKind[]>>;
export type WrittenOn = keyof typeof WRITTEN_ON;

const REPLY = 'MSG-CNV-04';
const DECISION = 'MSG-CNV-05';
/** The closing of a Question or a Signal, under it in its conversation (FR-CV-16). */
const CLOSING = 'MSG-CNV-07';
/** What can be closed and reopened: a Question and a Signal (DEC-CV-13). */
const CLOSABLE: readonly string[] = [WRITTEN.question, WRITTEN.signal];

/** A description from dbt reported as wrong (MSG-RES-10), and the reply of Data Hub once dbt corrected it (MSG-RES-11, FR-CV-17). */
export const REPORT = 'MSG-RES-10';
const CORRECTED = 'MSG-RES-11';

/** A list of an Entity asked for on Relationships hold (MSG-RES-12), and the reply of Data Hub once one is there (MSG-RES-13, DEC-ED-60). */
export const LIST_ASKED = 'MSG-RES-12';
const LISTED = 'MSG-RES-13';
/** A Request for a list stays open while it waits and once accepted, until Data Hub finds a list for its writer. */
const OPEN_LIST = ['waiting', 'accepted'];

/** A colleague who joined a Request about a description from dbt, with their words if they wrote any (FR-CV-17). */
export interface Joiner {
  id: string;
  name: string;
  text?: string;
  should?: string;
  /** When they joined, as an ISO timestamp. */
  at: string;
}

/** Who joined a Request about a description from dbt, as its parameters keep them, in the order they joined. */
export function joinersOf(params: Record<string, string>): Joiner[] {
  try {
    const joins = JSON.parse(params.joins ?? '[]') as unknown;
    return Array.isArray(joins) ? joins.filter((joiner): joiner is Joiner => typeof (joiner as Joiner | null)?.id === 'string') : [];
  } catch {
    return [];
  }
}

/** What a User reports about a description from dbt (FR-CV-17): that of the table, or of one field, with their words. */
export interface DescriptionReport {
  /** The field whose description it is; null for the description of the table. */
  field: string | null;
  /** What is wrong with it. */
  text: string;
  /** What it should say; empty when they left it out. */
  should: string;
}

/** What reporting a description came to: a new Request, joined the one that waits, or nothing new; or why not. */
export type Reported = { outcome: 'sent' | 'joined' | 'already'; conversation: Conversation } | { outcome: 'not_found' } | { outcome: 'no_description' };

/**
 * Closes every Request about a description from dbt that dbt changed (FR-CV-17, DEC-CV-14), waiting or accepted: Data
 * Hub replies that it was corrected (MSG-RES-11), which tells its writer and who joined it, and the line at the
 * description goes. Called while a new Current Version is read, in its transaction.
 */
export async function closeCorrected(trx: Database, resourceId: string, changes: readonly { field: string | null; after: string }[], run: string): Promise<number> {
  let closed = 0;
  for (const change of changes) {
    const rows = await trx
      .selectFrom('messages')
      .select(['id'])
      .where('type', '=', REPORT)
      .where('subjectKind', '=', 'resource')
      .where('subjectId', '=', resourceId)
      .where('parentId', 'is', null)
      .where('state', 'in', ['waiting', 'accepted'])
      .where(sql<SqlBool>`coalesce(params->>'field', '') = ${change.field ?? ''}`)
      .forUpdate()
      .execute();
    for (const row of rows) {
      const now = new Date();
      const params: Record<string, string> = { on: change.field === null ? 'table' : 'field', ...(change.field === null ? {} : { field: change.field }), run, ...(change.after ? { after: change.after } : {}) };
      await trx.insertInto('messages').values({ type: CORRECTED, subjectKind: 'resource', subjectId: resourceId, writerId: null, params, state: null, parentId: row.id }).execute();
      await trx.updateTable('messages').set({ state: 'corrected', lastAt: now, lastWriterId: null, updatedAt: now }).where('id', '=', row.id).execute();
      closed += 1;
    }
  }
  return closed;
}

/** What a User asks the Data Team a list for (DEC-ED-60): the field, what it is mapped to, and their words. */
export interface ListAsk {
  field: string;
  /** As `entity.identifier`, such as `office.officeId`. */
  identity: string;
  text: string;
}

/**
 * What asking a list came to: a new Request, or the one that is open for the same writer, Resource and identity; or why
 * not: no such Resource or field they see, the field is not mapped to that identity, or a list is there for them already.
 */
export type ListAsked = { outcome: 'sent' | 'already'; conversation: Conversation } | { outcome: 'not_found' } | { outcome: 'not_mapped' } | { outcome: 'listed'; list: string };

/** A Resource that lists an Entity: one that carries its identity as `is`, the rows it is about, and is not an aggregate (DEC-ED-50). */
interface Carrier {
  id: string;
  displayName: string;
  identity: string;
}

/**
 * The Resources the viewer sees that list one of these identities, the one whose Grain is that field alone first, then the
 * highest Level, as Relationships hold proposes them (DEC-ED-50).
 */
async function carriersOf(db: Database, sight: Pick<Sight, 'viewer' | 'resources'>, identities: readonly string[]): Promise<Carrier[]> {
  if (identities.length === 0) return [];
  const all = seesAll(sight.viewer);
  if (!all && sight.resources.size === 0) return [];
  return db
    .selectFrom('resourceMappings as m')
    .innerJoin('resources as r', 'r.id', 'm.resourceId')
    .select(['r.id', 'r.displayName', 'm.identity'])
    .where('m.kind', '=', 'is')
    .where('m.identity', 'in', identities)
    .where('r.withdrawnAt', 'is', null)
    .where((where) => where.or([where('r.modelType', 'is', null), where('r.modelType', '<>', 'aggregate')]))
    .$if(!all, (query) => query.where('r.id', 'in', [...sight.resources]))
    .orderBy(sql`r.grain = array[m.field]`, 'desc')
    .orderBy('r.level', 'desc')
    .orderBy(sql`lower(r.display_name)`)
    .execute();
}

/**
 * Closes the Requests for a list of an Entity (MSG-RES-12) of the viewer, its writer, once a list is there for them
 * (DEC-ED-60): waiting or accepted, as soon as a Resource they see, other than the one the Request is on, lists the
 * Entity. Data Hub replies that the list is there (MSG-RES-13), naming the Resource, which tells its writer. It is
 * found with the sight of the writer, so it runs where catalogue has it: when they read their Messages, and when they
 * read the lists of Relationships hold; narrowed to some identities when given. Gives how many it closed.
 */
export async function closeListed(db: Kysely<CatalogueDatabase>, sight: Pick<Sight, 'viewer' | 'resources'>, identities?: readonly string[]): Promise<number> {
  if (!sight.viewer.id) return 0;
  const open = await db
    .selectFrom('messages')
    .select(['id', 'subjectId', 'params'])
    .where('type', '=', LIST_ASKED)
    .where('writerId', '=', sight.viewer.id)
    .where('parentId', 'is', null)
    .where('state', 'in', OPEN_LIST)
    .$if(identities !== undefined, (query) => query.where(sql<SqlBool>`params->>'identity' = any(${[...(identities ?? [])]}::text[])`))
    .execute();
  if (open.length === 0) return 0;
  const carriers = await carriersOf(db, sight, [...new Set(open.map((row) => row.params.identity ?? ''))]);
  let closed = 0;
  for (const request of open) {
    const list = carriers.find((carrier) => carrier.identity === request.params.identity && carrier.id !== request.subjectId);
    if (!list) continue;
    closed += await db.transaction().execute(async (trx) => {
      // Read again under a lock: a second reading of the same writer closes nothing twice.
      const row = await trx.selectFrom('messages').select(['id', 'state']).where('id', '=', request.id).forUpdate().executeTakeFirst();
      if (!row || !OPEN_LIST.includes(row.state ?? '')) return 0;
      const now = new Date();
      const params: Record<string, string> = { field: request.params.field ?? '', identity: request.params.identity ?? '', entity: request.params.entity ?? '', list: list.displayName, listId: list.id };
      await trx.insertInto('messages').values({ type: LISTED, subjectKind: 'resource', subjectId: request.subjectId, writerId: null, params, state: null, parentId: row.id }).execute();
      await trx.updateTable('messages').set({ state: 'listed', lastAt: now, lastWriterId: null, updatedAt: now }).where('id', '=', row.id).execute();
      return 1;
    });
  }
  return closed;
}

/** The Message Centre filters on these kinds and kinds of object (FR-CV-06). */
export const FILTER_KINDS = ['question', 'remark', 'signal', 'request', 'dataHub'] as const;
export type FilterKind = (typeof FILTER_KINDS)[number];
export const FILTER_ON = ['collection', 'resource', 'lens', 'query'] as const;
export type FilterOn = (typeof FILTER_ON)[number];
export const VIEWS = ['forYou', 'unread', 'written', 'everything'] as const;
export type View = (typeof VIEWS)[number];

const KIND_TYPES: Record<FilterKind, string[]> = {
  question: [WRITTEN.question],
  remark: [WRITTEN.remark],
  signal: [WRITTEN.signal],
  request: idsWhere((type) => type.kind === 'request'),
  dataHub: idsWhere((type) => type.kind === 'dataHub'),
};

/** Who a first Message notifies, by the recipients of its type in the Message Catalogue (FR-CV-03). */
const TO_OWNER = idsWhere((type) => type.to.includes('owner'));
const TO_DATA_TEAM = idsWhere((type) => type.to.includes('dataTeam'));
const TO_AUTHOR = idsWhere((type) => type.to.includes('author'));
const TO_LENS_USERS = idsWhere((type) => type.to.includes('lensUsers'));
/** The Requests, which who decides on Requests sees and decides (`requests.decide`, FR-CV-08). */
const REQUESTS = idsWhere((type) => type.kind === 'request');

/** How a writer stands to the object of their Message, shown next to their name. */
export type Standing = 'owner' | 'dataTeam' | null;

export interface MessageSubject {
  kind: SubjectKind;
  id: string;
  /** Its current name (FR-CV-02), or the name it had once it no longer exists (EC-CV-01). */
  name: string;
  /** The Collection a Resource or a Lens is in. */
  collection: { id: string; name: string } | null;
  exists: boolean;
}

export interface MessageView {
  id: string;
  /** Its Message ID in the Message Catalogue. */
  type: string;
  kind: MessageKind;
  subject: MessageSubject;
  /** Whoever wrote it, or null for Data Hub itself. */
  writer: { id: string; name: string; as: Standing } | null;
  /** The values of its parameters, the words of its writer among them as `text`. */
  params: Record<string, string>;
  /** Open or answered, waiting, accepted or refused; null for a Message that asks nothing. */
  state: string | null;
  createdAt: Date;
  /** When its conversation last moved. */
  lastAt: Date;
  replyCount: number;
  unread: boolean;
  mine: boolean;
  /**
   * Whether the viewer may close it, or reopen it once closed: its writer always, others with `messages.close` on the
   * assets in their control or on every asset (FR-CV-16, DEC-PL-04).
   */
  mayClose: boolean;
  /** Whether the viewer may reply in it: its writer always, others with `messages.reply`, likewise (DEC-PL-04). */
  mayReply: boolean;
  /**
   * Whether the viewer may delete it, with its replies (FR-CV-18): its writer, the Owner Unit of its object and the
   * Data Team (DEC-CV-15, DEC-CV-16); never what Data Hub wrote, nor a Request once it is decided.
   */
  mayDelete: boolean;
  /**
   * Whether the viewer may join it: a Request about a description from dbt that waits, which they did not send or join
   * yet, on a Resource they may write Messages on ("Join it", FR-CV-17).
   */
  mayJoin: boolean;
  /** The marks the viewer put on it, theirs alone, in their order (FR-CV-19, DEC-UX-363). */
  marks: MessageMark[];
}

/** A reply, the decision on a Request, or the closing of a Question or a Signal, under the Message it is about. */
export interface ReplyView {
  id: string;
  type: string;
  kind: MessageKind;
  writer: { id: string; name: string; as: Standing } | null;
  params: Record<string, string>;
  createdAt: Date;
  mine: boolean;
  /** Whether the viewer may delete this reply alone: a reply written by a User, by its writer, the Owner Unit or the Data Team. */
  mayDelete: boolean;
}

export interface Conversation extends MessageView {
  replies: ReplyView[];
}

export interface Counts {
  forYou: number;
  unread: number;
  written: number;
  /** Within the view asked for. */
  kinds: Record<FilterKind, number>;
  on: Record<FilterOn, number>;
  /**
   * How many conversations the viewer sees hold each of their marks, whatever the view, the filters and the words: the
   * panel shows a mark only while it holds one (DEC-UX-360).
   */
  marks: Record<MessageMark, number>;
}

/** What a User may see and what their Owner Units own, worked out once per request (FR-CV-05, FR-CV-06). */
export interface Sight {
  viewer: Viewer;
  collections: Set<string>;
  resources: Set<string>;
  lenses: Set<string>;
  ownedCollections: Set<string>;
  ownedResources: Set<string>;
  ownedLenses: Set<string>;
  authoredLenses: Set<string>;
}

/** What query tells about a Lens (DEC-PF-30). */
export interface LensFacts {
  name: string;
  collectionId: string;
  resourceIds: string[];
  state: 'published' | 'waiting' | 'stopped' | 'refused';
  authorId: string;
  authorName: string;
}

export interface Decider {
  id: string;
  name: string;
}

export type Decided = { outcome: 'decided'; conversation: Conversation } | { outcome: 'not_found' } | { outcome: 'not_waiting' } | { outcome: 'not_a_request' };

export interface Messages {
  /** What the viewer may see and owns, from the Collections they see and the Lenses query told about. */
  sight(viewer: Viewer, seen: Collection[]): Promise<Sight>;
  /**
   * The conversations of a view, newest first, at most 200, with the counts of the Message Centre. With a mark, those
   * that hold it instead, read or not (FR-CV-19).
   */
  list(sight: Sight, filter: { view: View; mark?: MessageMark; kind?: FilterKind; on?: FilterOn; search?: string }): Promise<{ messages: MessageView[]; counts: Counts }>;
  /** How many conversations for the viewer moved since they last read them (FR-CV-06). */
  unread(sight: Sight): Promise<number>;
  /** One conversation with its replies, if the viewer sees its object; a reply gives its conversation. */
  conversation(id: string, sight: Sight): Promise<Conversation | undefined>;
  /** The conversations on one object, newest first, with their replies (FR-CV-04, FR-CV-07). */
  on(kind: SubjectKind, id: string, sight: Sight): Promise<Conversation[]>;
  /** Whether the viewer sees the object: a Collection, a Resource or a Lens (FR-CV-05). */
  sees(sight: Sight, kind: SubjectKind, id: string): boolean;
  /** A Question, Remark or Signal on an object the viewer sees; a Signal on a Resource enters its Log (CNV-050). */
  write(sight: Sight, subject: { kind: WrittenOn; id: string }, kind: WrittenKind, text: string): Promise<Conversation>;
  /**
   * A reply in a conversation of a Question, Remark or Signal, by its writer, or by someone else with `messages.reply`
   * on its object (DEC-PL-04).
   */
  reply(id: string, sight: Sight, text: string): Promise<Conversation | 'not_found' | 'no_replies' | 'not_allowed'>;
  read(id: string, sight: Sight): Promise<boolean>;
  /**
   * Sets or takes off a mark of the viewer on a conversation they see, a reply giving its conversation (FR-CV-19): theirs
   * alone, nobody is told. Gives their marks on it, in their order.
   */
  mark(id: string, sight: Sight, mark: MessageMark, on: boolean): Promise<MessageMark[] | 'not_found'>;
  /**
   * Closes an open Question or Signal, by its writer, or by someone else with `messages.close` on its object (DEC-PL-04),
   * with an optional line why: the closing stands under it in its conversation, and tells its writer (FR-CV-16, MSG-CNV-07).
   */
  close(id: string, sight: Sight, text: string): Promise<Conversation | 'not_found' | 'not_closable' | 'not_allowed' | 'not_open'>;
  /**
   * Deletes a Message for everyone (FR-CV-18): a first Message with its whole conversation, a reply alone. By its writer,
   * the Owner Unit of its object or the Data Team (DEC-CV-15, DEC-CV-16); the Log of a Resource keeps who did (CNV-052).
   */
  remove(id: string, sight: Sight): Promise<{ deleted: 'conversation' | 'reply'; conversation: string } | 'not_found' | 'not_allowed' | 'stays'>;
  /** Opens a closed Question or Signal again, by the same people; its closing stays in the conversation (FR-CV-16). */
  reopen(id: string, sight: Sight): Promise<Conversation | 'not_found' | 'not_closable' | 'not_allowed' | 'not_closed'>;
  /**
   * Reports a description from dbt as wrong (FR-CV-17, DEC-CV-14): a Request to the Data Team on the Resource that quotes
   * the description as dbt has it and names its field (MSG-RES-10). While one waits on the same description, the viewer
   * joins it with their words instead; its writer, or who joined it, sending again changes nothing.
   */
  report(sight: Sight, resourceId: string, report: DescriptionReport): Promise<Reported>;
  /** Joins a waiting Request about a description from dbt, without words ("Join it", FR-CV-17). */
  join(id: string, sight: Sight): Promise<Reported | { outcome: 'not_a_report' } | { outcome: 'not_waiting' }>;
  /**
   * Asks the Data Team a list of an Entity for a field of a Resource the viewer sees, mapped to it, that no Resource they
   * see lists (DEC-ED-60, MSG-RES-12): to the Data Team, the Owner told. While one is open for the same writer, Resource
   * and identity, that one is given back.
   */
  askList(sight: Sight, resourceId: string, ask: ListAsk): Promise<ListAsked>;
  /** Closes the Requests for a list of the viewer that a Resource they see now answers (`closeListed`, DEC-ED-60). */
  closeListed(sight: Sight, identities?: readonly string[]): Promise<number>;
  /** The decision on a waiting Request, by someone with `requests.decide`: its reply, which ends it (FR-CV-08, MSG-CNV-05). */
  decide(id: string, outcome: 'accepted' | 'refused', text: string, decider: Decider, sight?: Sight): Promise<Decided>;
  /** The Request Data Hub sends when a Lens grew into very large; one that waits is given back (MSG-LEN-03). */
  grew(lensId: string, fields: { reads: number; threshold: number; partitions?: number }): Promise<{ id: string; sent: boolean }>;
  /** What Data Hub tells the author of a Lens that grew into large, past 100 MB a run; it keeps running (MSG-LEN-02). */
  grewLarge(lensId: string, fields: { reads: number; threshold: number }): Promise<{ id: string }>;
  /**
   * What Data Hub tells when a query or a Lens became Broken (MSG-QRY-02, MSG-LEN-05): who made the query, or the
   * Owner Unit of the Lens, with what no longer exists (FR-SR-52). A query's Message is for its owner only.
   */
  broken(subject: { kind: 'query'; id: string; name: string; ownerId: string } | { kind: 'lens'; id: string }, fields: BrokenFields): Promise<{ id: string }>;
  /** The query or Lens works again: its Message on being Broken says so, and is new again for whom it is for. */
  worksAgain(subject: { kind: 'query' | 'lens'; id: string }): Promise<{ id: string } | null>;
  /** Keeps what query tells about a Lens. */
  keepLens(id: string, facts: LensFacts): Promise<void>;
  /**
   * A Lens query deleted (FR-LE-18): kept as deleted, so that the Messages on it still show; out of its folder; a
   * Request on it that waits withdrawn; and MSG-LEN-06 on it, for the Users who ran it lately.
   */
  lensDeleted(lensId: string, fields: { name: string; actor: { id: string; name: string }; reason: string; users: string[] }): Promise<{ id: string }>;
  /** What identity tells about the Excel key of a User: it expires within a month, or the Data Team revoked it (FR-PL-03). */
  keyNotice(notice: KeyNotice): Promise<{ id: string }>;
  /**
   * What identity tells about a User (FR-PL-12, EC-PL-03): they were moved to another Permission group, or theirs was
   * deleted, a Message only they see; or they got Admin back as no User of Admin could still sign in, a Message for the
   * Data Team.
   */
  userNotice(notice: UserNotice): Promise<{ id: string }>;
  /**
   * What query tells about a Project of Query (FR-SR-65, FR-SR-66): a colleague was added to it, taken out of it, or it
   * was deleted; a personal notice on that colleague, which only they see (MSG-QRY-03 to MSG-QRY-05).
   */
  projectNotice(notice: ProjectNotice): Promise<{ id: string }>;
}

/**
 * What identity tells about the Excel keys of a User: one revoked by the Data Team (MSG-KEY-02), or, once a month, every
 * key that ends soon, with its workbook, its Lens, or none for a key of before, and its last day (MSG-KEY-03, DEC-CH-07).
 * Only that User sees the Message.
 */
export type KeyNotice =
  | { type: 'MSG-KEY-01' | 'MSG-KEY-02'; keyId: string; userId: string; name: string; expires?: string; actor?: string }
  | { type: 'MSG-KEY-03'; userId: string; userName: string; keys: { name: string; lens: string | null; ends: string }[] };

/**
 * What identity tells about a User (MSG-USR-01, MSG-USR-02, MSG-USR-03). A move to another Permission group says who moved
 * them, from which group to which, what they gain and lose, as lines identity writes, and whether their group was
 * deleted; the name of the User, when identity gives it, names the Message's object. A new User comes with their
 * address and the Permission group they got.
 */
export type UserNotice =
  | { type: 'MSG-USR-01'; userId: string; actor: string; from: string; to: string; gains: string[]; losses: string[]; deleted: boolean; name?: string }
  | { type: 'MSG-USR-02'; userId: string; name: string }
  | { type: 'MSG-USR-03'; userId: string; name: string; email: string; group: string };

/**
 * What query tells about a Project (MSG-QRY-03 to MSG-QRY-05): who it is for, the Project by its ID, to open it from the
 * Message, and its name, and who did it; for a colleague added, how many queries it holds and whether they may run them;
 * for a Project deleted, why, and how many of its queries they made.
 */
export interface ProjectNotice {
  type: 'MSG-QRY-03' | 'MSG-QRY-04' | 'MSG-QRY-05';
  recipient: { id: string; name: string };
  projectId: string;
  project: string;
  actor: string;
  queries?: number;
  canRun?: boolean;
  reason?: string;
  mine?: number;
}

/**
 * Who decides on a Request through query, as their decision is shown back to query (FR-LE-09): someone who decides on
 * Requests and answers as the Data Team.
 */
const DECIDING: Permissions = { ...NO_PERMISSIONS, 'requests.decide': { on: true, values: {} }, 'messages.dataTeam': { on: true, values: {} } };

type Row = Selectable<CatalogueDatabase['messages']>;
type Database = Kysely<CatalogueDatabase> | Transaction<CatalogueDatabase>;

const kindOf = (type: string): MessageKind => TYPES.get(type)?.kind ?? 'dataHub';
const LIMIT = 200;
const list = (values: Iterable<string>) => sql`${[...values]}::text[]`;

/** What no longer exists, in a Message about a Broken query or Lens (MSG-QRY-02, MSG-LEN-05). */
export interface BrokenFields {
  /** The day it was found, `YYYY-MM-DD`. */
  since: string;
  missing: { kind: 'resource' | 'column'; resource: string; column?: string }[];
}

export function createMessages(db: Kysely<CatalogueDatabase>): Messages {
  /** Whether the viewer gets the Messages for the Data Team and answers as the Data Team (FR-PL-15). */
  const answersAsDataTeam = (sight: Sight) => may(sight.viewer, 'messages.dataTeam');
  /** Whether the viewer sees the Messages on the queries of others: with `queries.seeOthers` for every query (DEC-CL-12). */
  const othersQueries = (sight: Sight) => reach(sight.viewer.permissions, 'queries.seeOthers') === 'every';

  /** Whether the viewer sees the object of a Message (FR-CV-05, DEC-PL-02). */
  function seesRow(sight: Sight, row: Pick<Row, 'type' | 'subjectKind' | 'subjectId' | 'writerId' | 'params'>): boolean {
    const me = sight.viewer.id;
    // An Excel key is personal: the Messages about it are for its User alone (FR-PL-03).
    if (row.subjectKind === 'excelKey') return row.params.user === me;
    // A User: the Messages about them are theirs; one for the Data Team, also for who gets those (FR-PL-12, EC-PL-03).
    if (row.subjectKind === 'user') return row.params.user === me || (TO_DATA_TEAM.includes(row.type) && answersAsDataTeam(sight));
    // A query: who wrote on it, and who made it, to whom Data Hub writes about it (MSG-QRY-02); who sees the queries
    // of others; and a Request on it, for who decides on Requests and who gets the Messages for the Data Team.
    if (row.subjectKind === 'query') {
      return (
        row.writerId === me ||
        row.params.owner === me ||
        othersQueries(sight) ||
        (REQUESTS.includes(row.type) && may(sight.viewer, 'requests.decide')) ||
        (TO_DATA_TEAM.includes(row.type) && answersAsDataTeam(sight))
      );
    }
    return sees(sight, row.subjectKind, row.subjectId);
  }

  function sees(sight: Sight, kind: SubjectKind, id: string): boolean {
    // Every User may open every Learning Card, and so sees the Messages on it (DEC-LR-03, FR-LR-06).
    if (kind === 'learningCard') return topicOf(id) !== undefined;
    // Who sees all sees every Collection, Resource and Lens, also a Resource without a Collection (DEC-PL-02).
    if (seesAll(sight.viewer) && (kind === 'collection' || kind === 'resource' || kind === 'lens' || kind === 'report')) return true;
    if (kind === 'collection') return sight.collections.has(id);
    if (kind === 'resource') return sight.resources.has(id);
    if (kind === 'lens') return sight.lenses.has(id);
    return false;
  }

  /** The first Messages of conversations on objects the viewer sees (FR-CV-05, DEC-PL-02). */
  function visible(sight: Sight): RawBuilder<SqlBool> {
    const me = sight.viewer.id;
    const onCatalogue = seesAll(sight.viewer)
      ? sql<SqlBool>`m.subject_kind in ('collection', 'resource', 'lens', 'report')`
      : sql<SqlBool>`((m.subject_kind = 'collection' and m.subject_id = any(${list(sight.collections)}))
        or (m.subject_kind = 'resource' and m.subject_id = any(${list(sight.resources)}))
        or (m.subject_kind = 'lens' and m.subject_id = any(${list(sight.lenses)})))`;
    return sql<SqlBool>`(
      (m.subject_kind = 'excelKey' and m.params->>'user' = ${me})
      or (m.subject_kind = 'user' and (m.params->>'user' = ${me} or (${answersAsDataTeam(sight)} and m.type = any(${list(TO_DATA_TEAM)}))))
      or ${onCatalogue}
      or (m.subject_kind = 'query' and (
        m.writer_id = ${me}
        or m.params->>'owner' = ${me}
        or ${othersQueries(sight)}
        or (${may(sight.viewer, 'requests.decide')} and m.type = any(${list(REQUESTS)}))
        or (${answersAsDataTeam(sight)} and m.type = any(${list(TO_DATA_TEAM)}))))
      or m.subject_kind = 'learningCard'
    )`;
  }

  /**
   * The conversations for the viewer (FR-CV-06): those they started or replied in, those whose first
   * Message notifies them, as Owner, as the Data Team (`messages.dataTeam`), as the author of its Lens,
   * or as the User it is about; never a Message of Data Hub about what they did themselves (`actorId`).
   */
  function forYou(sight: Sight): RawBuilder<SqlBool> {
    const me = sight.viewer.id;
    return sql<SqlBool>`(
      m.writer_id = ${me}
      or exists (select 1 from messages r where r.parent_id = m.id and r.writer_id = ${me})
      or ((m.params->>'actorId') is distinct from ${me} and (
      (m.type = any(${list(TO_OWNER)}) and (
        (m.subject_kind = 'collection' and m.subject_id = any(${list(sight.ownedCollections)}))
        or (m.subject_kind = 'resource' and m.subject_id = any(${list(sight.ownedResources)}))
        or (m.subject_kind = 'lens' and m.subject_id = any(${list(sight.ownedLenses)}))))
      or (${answersAsDataTeam(sight)} and m.type = any(${list(TO_DATA_TEAM)}))
      or (${answersAsDataTeam(sight)} and m.type = any(${list(TO_OWNER)}) and m.subject_kind = 'learningCard')
      or (m.type = any(${list(TO_AUTHOR)}) and m.subject_kind = 'lens' and m.subject_id = any(${list(sight.authoredLenses)}))
      or (m.type = any(${list(TO_OWNER)}) and m.subject_kind = 'query' and m.params->>'owner' = ${me})
      or (m.type = any(${list(TO_AUTHOR)}) and m.subject_kind in ('excelKey', 'user') and m.params->>'user' = ${me})
      or (m.type = any(${list(TO_LENS_USERS)}) and ${me} = any(string_to_array(m.params->>'users', ',')))
      or (m.type = ${REPORT} and (m.params->>'joins')::jsonb @> jsonb_build_array(jsonb_build_object('id', ${me}::text)))
      ))
    )`;
  }

  /** A conversation moved by someone else since the viewer last read it. */
  function unreadBy(sight: Sight): RawBuilder<SqlBool> {
    return sql<SqlBool>`(m.last_writer_id is distinct from ${sight.viewer.id}
      and not exists (select 1 from message_reads mr where mr.message_id = m.id and mr.user_id = ${sight.viewer.id} and mr.read_at >= m.last_at))`;
  }

  function inView(sight: Sight, view: View): RawBuilder<SqlBool> {
    if (view === 'forYou') return forYou(sight);
    if (view === 'unread') return sql<SqlBool>`(${forYou(sight)} and ${unreadBy(sight)})`;
    if (view === 'written') return sql<SqlBool>`m.writer_id = ${sight.viewer.id}`;
    return sql<SqlBool>`true`;
  }

  /** The words of a search in the words of a conversation, the names in it and the name of its object. */
  function matching(search: string): RawBuilder<SqlBool> {
    const like = `%${search.replace(/[\\%_]/g, (character) => `\\${character}`)}%`;
    return sql<SqlBool>`(
      m.params::text ilike ${like}
      or exists (select 1 from messages r where r.parent_id = m.id and r.params::text ilike ${like})
      or (m.subject_kind = 'collection' and exists (select 1 from collections c where c.id::text = m.subject_id and c.name ilike ${like}))
      or (m.subject_kind = 'resource' and exists (select 1 from resources s where s.id::text = m.subject_id and s.display_name ilike ${like}))
      or (m.subject_kind = 'lens' and exists (select 1 from lenses l where l.id::text = m.subject_id and l.name ilike ${like}))
    )`;
  }

  /** The objects of Messages, by their current names and Collections, in a few queries (FR-CV-02, EC-CV-01). */
  async function subjects(rows: Pick<Row, 'subjectKind' | 'subjectId' | 'params'>[], from: Database = db): Promise<(row: Pick<Row, 'subjectKind' | 'subjectId' | 'params'>) => MessageSubject> {
    const ids = (kind: SubjectKind) => [...new Set(rows.filter((row) => row.subjectKind === kind).map((row) => row.subjectId))];
    const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const resourceIds = ids('resource').filter((id) => uuid.test(id));
    const lensIds = ids('lens').filter((id) => uuid.test(id));
    const [resources, lenses] = await Promise.all([
      resourceIds.length ? from.selectFrom('resources').select(['id', 'displayName', 'collectionId']).where('id', 'in', resourceIds).execute() : [],
      lensIds.length ? from.selectFrom('lenses').select(['id', 'name', 'collectionId', 'state']).where('id', 'in', lensIds).execute() : [],
    ]);
    const collectionIds = [
      ...new Set([...ids('collection').filter((id) => uuid.test(id)), ...resources.flatMap((row) => (row.collectionId ? [row.collectionId] : [])), ...lenses.map((row) => row.collectionId)]),
    ];
    const collections = new Map(
      (collectionIds.length ? await from.selectFrom('collections').select(['id', 'name', 'dissolvedAt']).where('id', 'in', collectionIds).execute() : []).map((row) => [row.id, row]),
    );
    const resourceMap = new Map(resources.map((row) => [row.id, row]));
    const lensMap = new Map(lenses.map((row) => [row.id, row]));
    const inCollection = (id: string | null) => {
      const collection = id ? collections.get(id) : undefined;
      return collection ? { id: collection.id, name: collection.name } : null;
    };
    return (row) => {
      const fallback = row.params.subject ?? '';
      switch (row.subjectKind) {
        case 'collection': {
          const collection = collections.get(row.subjectId);
          return { kind: 'collection', id: row.subjectId, name: collection?.name ?? fallback, collection: null, exists: !!collection && collection.dissolvedAt === null };
        }
        case 'resource': {
          const resource = resourceMap.get(row.subjectId);
          return { kind: 'resource', id: row.subjectId, name: resource?.displayName ?? fallback, collection: inCollection(resource?.collectionId ?? null), exists: !!resource };
        }
        case 'lens': {
          const lens = lensMap.get(row.subjectId);
          // A deleted Lens keeps its Messages, marked as no longer there (FR-LE-18).
          return { kind: 'lens', id: row.subjectId, name: lens?.name ?? fallback, collection: inCollection(lens?.collectionId ?? null), exists: !!lens && lens.state !== 'deleted' };
        }
        case 'learningCard': {
          // Named by its number and its title, as the plan has them; the Data Team writes it (FR-LR-06).
          const topic = topicOf(row.subjectId);
          return { kind: 'learningCard', id: row.subjectId, name: topic ? `${topic.number} ${topic.title.en}` : fallback, collection: null, exists: !!topic };
        }
        default:
          return { kind: row.subjectKind, id: row.subjectId, name: fallback, collection: null, exists: true };
      }
    };
  }

  const writerOf = (row: Pick<Row, 'writerId' | 'params'>) =>
    row.writerId === null ? null : { id: row.writerId, name: row.params.writer ?? '', as: (row.params.as || null) as Standing };

  /** The marks of the viewer, in their order (DEC-UX-362). */
  const inOrder = (marks: readonly string[] | null | undefined): MessageMark[] => MESSAGE_MARKS.filter((mark) => marks?.includes(mark));

  /** Whether the viewer put a mark on a conversation (FR-CV-19). */
  const markedBy = (sight: Sight, mark: MessageMark) =>
    sql<SqlBool>`exists (select 1 from message_marks mk where mk.message_id = m.id and mk.user_id = ${sight.viewer.id} and mk.mark = ${mark})`;

  function viewOf(row: Row & { replyCount?: number | string; unread?: boolean; marks?: readonly string[] | null }, subject: MessageSubject, sight: Sight): MessageView {
    return {
      id: row.id,
      type: row.type,
      kind: kindOf(row.type),
      subject,
      writer: writerOf(row),
      params: row.params,
      state: row.state,
      createdAt: row.createdAt,
      lastAt: row.lastAt,
      replyCount: Number(row.replyCount ?? 0),
      unread: row.unread ?? false,
      mine: row.writerId === sight.viewer.id,
      mayClose: mayClose(row, sight),
      mayReply: mayReply(row, sight),
      mayDelete: mayDelete(row, sight),
      mayJoin: mayJoin(row, sight),
      marks: inOrder(row.marks),
    };
  }

  /** Whether the viewer may join a Request about a description from dbt (FR-CV-17): one that waits, not theirs yet. */
  function mayJoin(row: Pick<Row, 'type' | 'state' | 'writerId' | 'params'>, sight: Sight): boolean {
    if (row.type !== REPORT || row.state !== 'waiting' || row.writerId === sight.viewer.id) return false;
    if (joinersOf(row.params).some((joiner) => joiner.id === sight.viewer.id)) return false;
    return WRITTEN_ON.resource.some((kind) => canWith(sight.viewer.permissions, 'messages.write', 'kinds', kind));
  }

  /** The viewer joins a waiting Request about a description from dbt, with their words if any; once is enough. */
  async function joining(trx: Database, row: Row, sight: Sight, words: { text?: string; should?: string }): Promise<Reported> {
    const me = sight.viewer.id;
    const joiners = joinersOf(row.params);
    if (row.writerId === me || joiners.some((joiner) => joiner.id === me)) return { outcome: 'already', conversation: (await conversations([row], sight, trx))[0]! };
    const now = new Date();
    const joiner: Joiner = { id: me, name: sight.viewer.name, ...(words.text ? { text: words.text } : {}), ...(words.should ? { should: words.should } : {}), at: now.toISOString() };
    const updated = await trx
      .updateTable('messages')
      .set({ params: { ...row.params, joins: JSON.stringify([...joiners, joiner]) }, lastAt: now, lastWriterId: me, updatedAt: now })
      .where('id', '=', row.id)
      .returningAll()
      .executeTakeFirstOrThrow();
    await markRead(trx, row.id, me);
    return { outcome: 'joined', conversation: (await conversations([updated], sight, trx))[0]! };
  }

  /**
   * Whether an object is in the control of the viewer (DEC-PL-04): a Collection of their Owner Units and the Resources
   * and Lenses in it; a Learning Card for who answers as the Data Team, which writes the cards (FR-LR-06).
   */
  function controls(sight: Sight, kind: SubjectKind, id: string): boolean {
    if (kind === 'learningCard') return answersAsDataTeam(sight);
    const owned = kind === 'collection' ? sight.ownedCollections : kind === 'resource' ? sight.ownedResources : kind === 'lens' ? sight.ownedLenses : undefined;
    return owned?.has(id) === true;
  }

  /** Whether a Permission on the Messages of others reaches an object the viewer sees: on every asset, or on theirs (DEC-PL-04). */
  function reachesObject(sight: Sight, key: 'messages.reply' | 'messages.close', kind: SubjectKind, id: string): boolean {
    const how = reach(sight.viewer.permissions, key);
    return how === 'every' || (how === 'theirs' && controls(sight, kind, id));
  }

  /**
   * Whether the viewer may close or reopen a Question or a Signal (DEC-CV-13, DEC-PL-04): its writer always, someone else
   * with `messages.close` on its object.
   */
  function mayClose(row: Pick<Row, 'type' | 'writerId' | 'subjectKind' | 'subjectId'>, sight: Sight): boolean {
    if (!CLOSABLE.includes(row.type)) return false;
    return row.writerId === sight.viewer.id || reachesObject(sight, 'messages.close', row.subjectKind, row.subjectId);
  }

  /**
   * Whether the viewer may reply in a conversation of a Question, Remark or Signal (DEC-PL-04): its writer always,
   * someone else with `messages.reply` on its object. A Request and what Data Hub writes take no reply (FR-CV-08).
   */
  function mayReply(row: Pick<Row, 'type' | 'writerId' | 'subjectKind' | 'subjectId'>, sight: Sight): boolean {
    if (!(Object.values(WRITTEN) as string[]).includes(row.type)) return false;
    return row.writerId === sight.viewer.id || reachesObject(sight, 'messages.reply', row.subjectKind, row.subjectId);
  }

  /**
   * Whether a Message may be deleted at all (FR-CV-18): what a User wrote, a first Message or a reply; never what Data
   * Hub wrote, a closing or a decision, nor a Request once it is decided, whose decision belongs to its history (DEC-CV-16).
   */
  function deletable(row: Pick<Row, 'type' | 'writerId' | 'parentId' | 'state'>): boolean {
    if (row.writerId === null) return false;
    if (row.parentId !== null) return row.type === REPLY;
    if (REQUESTS.includes(row.type)) return row.state === 'waiting';
    return (Object.values(WRITTEN) as string[]).includes(row.type);
  }

  /** Whether the viewer may delete it: its writer, the Owner Unit of its object, or the Data Team (DEC-CV-15, DEC-CV-16). */
  function mayDelete(row: Pick<Row, 'type' | 'writerId' | 'parentId' | 'state' | 'subjectKind' | 'subjectId'>, sight: Sight): boolean {
    if (!deletable(row)) return false;
    return row.writerId === sight.viewer.id || standing(sight, row.subjectKind, row.subjectId) !== null;
  }

  const replyOf = (row: Row, sight: Sight): ReplyView => ({
    id: row.id,
    type: row.type,
    kind: kindOf(row.type),
    writer: writerOf(row),
    params: row.params,
    createdAt: row.createdAt,
    mine: row.writerId === sight.viewer.id,
    mayDelete: mayDelete(row, sight),
  });

  /** Conversations with their replies, oldest reply first, and whether each is unread for the viewer. */
  async function conversations(rows: Row[], sight: Sight, from: Database = db): Promise<Conversation[]> {
    if (rows.length === 0) return [];
    const ids = rows.map((row) => row.id);
    const [replies, reads, marks, named] = await Promise.all([
      from.selectFrom('messages').selectAll().where('parentId', 'in', ids).orderBy('createdAt').orderBy('id').execute(),
      from.selectFrom('messageReads').select(['messageId', 'readAt']).where('messageId', 'in', ids).where('userId', '=', sight.viewer.id).execute(),
      from.selectFrom('messageMarks').select(['messageId', 'mark']).where('messageId', 'in', ids).where('userId', '=', sight.viewer.id).execute(),
      subjects(rows, from),
    ]);
    const readAt = new Map(reads.map((read) => [read.messageId, read.readAt]));
    return rows.map((row) => {
      const own = replies.filter((reply) => reply.parentId === row.id);
      const read = readAt.get(row.id);
      const unread = row.lastWriterId !== sight.viewer.id && (!read || read < row.lastAt);
      const marked = marks.filter((one) => one.messageId === row.id).map((one) => one.mark);
      return { ...viewOf({ ...row, replyCount: own.length, unread, marks: marked }, named(row), sight), replies: own.map((reply) => replyOf(reply, sight)) };
    });
  }

  /** How the viewer stands to an object: in its Owner Unit, as the Data Team (`messages.dataTeam`), or neither. */
  function standing(sight: Sight, kind: SubjectKind, id: string): Standing {
    const owned = kind === 'collection' ? sight.ownedCollections : kind === 'resource' ? sight.ownedResources : kind === 'lens' ? sight.ownedLenses : new Set<string>();
    if (owned.has(id)) return 'owner';
    return answersAsDataTeam(sight) ? 'dataTeam' : null;
  }

  async function markRead(from: Database, messageId: string, userId: string) {
    await from
      .insertInto('messageReads')
      .values({ messageId, userId, readAt: new Date() })
      .onConflict((conflict) => conflict.columns(['messageId', 'userId']).doUpdateSet({ readAt: new Date() }))
      .execute();
  }

  async function first(id: string, from: Database = db): Promise<Row | undefined> {
    const row = await from.selectFrom('messages').selectAll().where('id', '=', id).executeTakeFirst();
    if (!row || row.parentId === null) return row;
    return from.selectFrom('messages').selectAll().where('id', '=', row.parentId).executeTakeFirst();
  }

  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  return {
    sees,

    async sight(viewer, seen) {
      const collections = new Set(seen.map((collection) => collection.id));
      const resources = new Set(seen.flatMap((collection) => collection.resources.map((resource) => resource.id)));
      const owned = seen.filter((collection) => viewer.groups.includes(collection.ownerUnit.id));
      const ownedCollections = new Set(owned.map((collection) => collection.id));
      const lenses = await db.selectFrom('lenses').select(['id', 'collectionId', 'resourceIds', 'state', 'authorId']).execute();
      // A Lens as query shows it (DEC-CO-16): in a Collection the viewer sees, on Resources they may all use;
      // while it waits for the Data Team or was refused, only its author; who sees all sees every one (FR-LE-09, DEC-PL-02).
      const visibleLenses = lenses.filter(
        (lens) =>
          seesAll(viewer) ||
          (collections.has(lens.collectionId) &&
            ((lens.state !== 'waiting' && lens.state !== 'refused') || lens.authorId === viewer.id) &&
            lens.resourceIds.every((id) => resources.has(id))),
      );
      return {
        viewer,
        collections,
        resources,
        lenses: new Set(visibleLenses.map((lens) => lens.id)),
        ownedCollections,
        ownedResources: new Set(owned.flatMap((collection) => collection.resources.map((resource) => resource.id))),
        ownedLenses: new Set(lenses.filter((lens) => ownedCollections.has(lens.collectionId)).map((lens) => lens.id)),
        authoredLenses: new Set(lenses.filter((lens) => lens.authorId === viewer.id).map((lens) => lens.id)),
      };
    },

    async list(sight, { view, mark, kind, on, search }) {
      const base = sql<SqlBool>`m.parent_id is null and ${visible(sight)}`;
      // A mark opened is a view of its own: what holds it, read or not (DEC-UX-360).
      const chosen = sql<SqlBool>`${base} and ${mark ? markedBy(sight, mark) : inView(sight, view)}`;
      const [totals, breakdown, rows, marked] = await Promise.all([
        sql<{ forYou: string; unread: string; written: string }>`
          select count(*) filter (where ${forYou(sight)}) as for_you,
            count(*) filter (where ${forYou(sight)} and ${unreadBy(sight)}) as unread,
            count(*) filter (where m.writer_id = ${sight.viewer.id}) as written
          from messages m where ${base}`.execute(db),
        sql<{ type: string; subjectKind: string; count: string }>`
          select m.type, m.subject_kind, count(*) as count from messages m where ${chosen} group by m.type, m.subject_kind`.execute(db),
        sql<Row & { replyCount: string; unread: boolean }>`
          select m.*, (select count(*) from messages r where r.parent_id = m.id) as reply_count, ${unreadBy(sight)} as unread,
            array(select mk.mark from message_marks mk where mk.message_id = m.id and mk.user_id = ${sight.viewer.id}) as marks
          from messages m
          where ${chosen}
            and ${kind ? sql`m.type = any(${list(KIND_TYPES[kind])})` : sql`true`}
            and ${on ? sql`m.subject_kind = ${on}` : sql`true`}
            and ${search ? matching(search) : sql`true`}
          order by m.last_at desc, m.id desc
          limit ${LIMIT}`.execute(db),
        // Each mark with how many conversations the viewer sees hold it, whatever is chosen besides (DEC-UX-360).
        sql<{ mark: string; count: string }>`
          select mk.mark, count(*) as count from message_marks mk join messages m on m.id = mk.message_id
          where mk.user_id = ${sight.viewer.id} and ${base} group by mk.mark`.execute(db),
      ]);
      const marks = Object.fromEntries(MESSAGE_MARKS.map((name) => [name, Number(marked.rows.find((row) => row.mark === name)?.count ?? 0)])) as Record<MessageMark, number>;
      const kinds = Object.fromEntries(FILTER_KINDS.map((name) => [name, 0])) as Record<FilterKind, number>;
      const objects = Object.fromEntries(FILTER_ON.map((name) => [name, 0])) as Record<FilterOn, number>;
      for (const row of breakdown.rows) {
        const filter = FILTER_KINDS.find((name) => KIND_TYPES[name].includes(row.type));
        if (filter) kinds[filter] += Number(row.count);
        if ((FILTER_ON as readonly string[]).includes(row.subjectKind)) objects[row.subjectKind as FilterOn] += Number(row.count);
      }
      const total = totals.rows[0];
      const named = await subjects(rows.rows);
      return {
        messages: rows.rows.map((row) => viewOf(row, named(row), sight)),
        counts: { forYou: Number(total?.forYou ?? 0), unread: Number(total?.unread ?? 0), written: Number(total?.written ?? 0), kinds, on: objects, marks },
      };
    },

    async unread(sight) {
      const { rows } = await sql<{ count: string }>`
        select count(*) as count from messages m where m.parent_id is null and ${visible(sight)} and ${forYou(sight)} and ${unreadBy(sight)}`.execute(db);
      return Number(rows[0]?.count ?? 0);
    },

    async conversation(id, sight) {
      if (!UUID.test(id)) return undefined;
      const row = await first(id);
      if (!row || !seesRow(sight, row)) return undefined;
      return (await conversations([row], sight))[0];
    },

    async on(kind, id, sight) {
      if (!sees(sight, kind, id)) return [];
      const rows = await db
        .selectFrom('messages')
        .selectAll()
        .where('subjectKind', '=', kind)
        .where('subjectId', '=', id)
        .where('parentId', 'is', null)
        .orderBy('lastAt', 'desc')
        .orderBy('id', 'desc')
        .limit(LIMIT)
        .execute();
      return conversations(rows, sight);
    },

    async write(sight, subject, kind, text) {
      const viewer = sight.viewer;
      return db.transaction().execute(async (trx) => {
        const as = standing(sight, subject.kind, subject.id);
        const row = await trx
          .insertInto('messages')
          .values({
            type: WRITTEN[kind],
            subjectKind: subject.kind,
            subjectId: subject.id,
            writerId: viewer.id,
            params: { text, writer: viewer.name, ...(as ? { as } : {}) },
            // A Question or a Signal is open until someone answers it (MSG-CNV-01, MSG-CNV-03).
            state: kind === 'remark' ? null : 'open',
            lastWriterId: viewer.id,
          })
          .returningAll()
          .executeTakeFirstOrThrow();
        await markRead(trx, row.id, viewer.id);
        // A Signal on a Resource enters its Log (FR-SR-30).
        if (kind === 'signal' && subject.kind === 'resource') {
          await trx.insertInto('resourceLog').values({ resourceId: subject.id, logId: 'CNV-050', params: { actor: viewer.name, conversation: row.id }, actorId: viewer.id }).execute();
        }
        return (await conversations([row], sight, trx))[0]!;
      });
    },

    async reply(id, sight, text) {
      const viewer = sight.viewer;
      return db.transaction().execute(async (trx) => {
        const row = await first(id, trx);
        if (!row || !seesRow(sight, row)) return 'not_found' as const;
        // A Request is answered by its decision, and what Data Hub writes takes no reply (FR-CV-08).
        if (!(Object.values(WRITTEN) as string[]).includes(row.type)) return 'no_replies' as const;
        // The Messages of others, with `messages.reply` on its object; their own, always (DEC-PL-04).
        if (!mayReply(row, sight)) return 'not_allowed' as const;
        const parent = await trx.selectFrom('messages').selectAll().where('id', '=', row.id).forUpdate().executeTakeFirstOrThrow();
        const as = standing(sight, parent.subjectKind, parent.subjectId);
        const now = new Date();
        await trx
          .insertInto('messages')
          .values({
            type: REPLY,
            subjectKind: parent.subjectKind,
            subjectId: parent.subjectId,
            writerId: viewer.id,
            params: { text, writer: viewer.name, ...(as ? { as } : {}) },
            state: null,
            parentId: parent.id,
            lastWriterId: viewer.id,
          })
          .execute();
        // The first reply of someone else makes a Question or a Signal answered (MSG-CNV-01, MSG-CNV-03).
        const answered = parent.state === 'open' && parent.writerId !== viewer.id;
        const updated = await trx
          .updateTable('messages')
          .set({ lastAt: now, lastWriterId: viewer.id, updatedAt: now, ...(answered ? { state: 'answered' } : {}) })
          .where('id', '=', parent.id)
          .returningAll()
          .executeTakeFirstOrThrow();
        await markRead(trx, parent.id, viewer.id);
        return (await conversations([updated], sight, trx))[0]!;
      });
    },

    async read(id, sight) {
      if (!UUID.test(id)) return false;
      const row = await first(id);
      if (!row || !seesRow(sight, row)) return false;
      await markRead(db, row.id, sight.viewer.id);
      return true;
    },

    async mark(id, sight, mark, on) {
      if (!UUID.test(id)) return 'not_found';
      const row = await first(id);
      if (!row || !seesRow(sight, row)) return 'not_found';
      const me = sight.viewer.id;
      if (on) {
        await db
          .insertInto('messageMarks')
          .values({ messageId: row.id, userId: me, mark })
          .onConflict((conflict) => conflict.columns(['messageId', 'userId', 'mark']).doNothing())
          .execute();
      } else {
        await db.deleteFrom('messageMarks').where('messageId', '=', row.id).where('userId', '=', me).where('mark', '=', mark).execute();
      }
      const marks = await db.selectFrom('messageMarks').select('mark').where('messageId', '=', row.id).where('userId', '=', me).execute();
      return inOrder(marks.map((one) => one.mark));
    },

    async close(id, sight, text) {
      if (!UUID.test(id)) return 'not_found';
      const viewer = sight.viewer;
      return db.transaction().execute(async (trx) => {
        const row = await trx.selectFrom('messages').selectAll().where('id', '=', id).where('parentId', 'is', null).forUpdate().executeTakeFirst();
        if (!row || !seesRow(sight, row)) return 'not_found' as const;
        if (!CLOSABLE.includes(row.type)) return 'not_closable' as const;
        if (!mayClose(row, sight)) return 'not_allowed' as const;
        if (row.state !== 'open') return 'not_open' as const;
        const as = standing(sight, row.subjectKind, row.subjectId);
        const now = new Date();
        await trx
          .insertInto('messages')
          .values({
            type: CLOSING,
            subjectKind: row.subjectKind,
            subjectId: row.subjectId,
            writerId: viewer.id,
            params: { writer: viewer.name, ...(text ? { text } : {}), ...(as ? { as } : {}) },
            state: null,
            parentId: row.id,
            lastWriterId: viewer.id,
          })
          .execute();
        const updated = await trx
          .updateTable('messages')
          .set({ state: 'closed', lastAt: now, lastWriterId: viewer.id, updatedAt: now })
          .where('id', '=', row.id)
          .returningAll()
          .executeTakeFirstOrThrow();
        await markRead(trx, row.id, viewer.id);
        return (await conversations([updated], sight, trx))[0]!;
      });
    },

    async remove(id, sight) {
      if (!UUID.test(id)) return 'not_found';
      const viewer = sight.viewer;
      return db.transaction().execute(async (trx) => {
        const row = await trx.selectFrom('messages').selectAll().where('id', '=', id).forUpdate().executeTakeFirst();
        if (!row || !seesRow(sight, row)) return 'not_found' as const;
        if (!deletable(row)) return 'stays' as const;
        if (!mayDelete(row, sight)) return 'not_allowed' as const;
        // A reply goes alone; a first Message takes its conversation with it, and the marks of who read it.
        const gone = row.parentId === null ? [row.id, ...(await trx.selectFrom('messages').select('id').where('parentId', '=', row.id).execute()).map((reply) => reply.id)] : [row.id];
        await trx.deleteFrom('messageReads').where('messageId', 'in', gone).execute();
        if (row.parentId === null) await trx.deleteFrom('messages').where('parentId', '=', row.id).execute();
        await trx.deleteFrom('messages').where('id', '=', row.id).execute();
        if (row.parentId !== null) {
          const replies = await trx.selectFrom('messages').select((eb) => eb.fn.countAll<string>().as('count')).where('parentId', '=', row.parentId).where('type', '=', REPLY).executeTakeFirstOrThrow();
          // The last reply gone, a Question is open again: nobody answered it.
          if (Number(replies.count) === 0) await trx.updateTable('messages').set({ state: 'open' }).where('id', '=', row.parentId).where('state', '=', 'answered').execute();
        }
        if (row.subjectKind === 'resource') {
          await trx
            .insertInto('resourceLog')
            .values({ resourceId: row.subjectId, logId: 'CNV-052', params: { actor: viewer.name, writer: row.params.writer ?? '', kind: row.parentId === null ? kindOf(row.type) : 'reply' }, actorId: viewer.id })
            .execute();
        }
        return { deleted: row.parentId === null ? ('conversation' as const) : ('reply' as const), conversation: row.parentId ?? row.id };
      });
    },

    async reopen(id, sight) {
      if (!UUID.test(id)) return 'not_found';
      return db.transaction().execute(async (trx) => {
        const row = await trx.selectFrom('messages').selectAll().where('id', '=', id).where('parentId', 'is', null).forUpdate().executeTakeFirst();
        if (!row || !seesRow(sight, row)) return 'not_found' as const;
        if (!CLOSABLE.includes(row.type)) return 'not_closable' as const;
        if (!mayClose(row, sight)) return 'not_allowed' as const;
        if (row.state !== 'closed') return 'not_closed' as const;
        const now = new Date();
        const updated = await trx
          .updateTable('messages')
          .set({ state: 'open', lastAt: now, lastWriterId: sight.viewer.id, updatedAt: now })
          .where('id', '=', row.id)
          .returningAll()
          .executeTakeFirstOrThrow();
        await markRead(trx, row.id, sight.viewer.id);
        return (await conversations([updated], sight, trx))[0]!;
      });
    },

    async report(sight, resourceId, { field, text, should }) {
      if (!UUID.test(resourceId) || !sees(sight, 'resource', resourceId)) return { outcome: 'not_found' };
      const viewer = sight.viewer;
      return db.transaction().execute(async (trx): Promise<Reported> => {
        const resource = await trx.selectFrom('resources').select(['displayName', 'description']).where('id', '=', resourceId).executeTakeFirst();
        if (!resource) return { outcome: 'not_found' };
        const quoted =
          field === null
            ? resource.description
            : (await trx.selectFrom('resourceFields').select('description').where('resourceId', '=', resourceId).where('name', '=', field).executeTakeFirst())?.description;
        if (quoted === undefined) return { outcome: 'not_found' };
        // Only a description dbt has can be wrong in dbt.
        if (!quoted.trim()) return { outcome: 'no_description' };
        const as = standing(sight, 'resource', resourceId);
        const params: Record<string, string> = {
          writer: viewer.name,
          subject: resource.displayName,
          on: field === null ? 'table' : 'field',
          ...(field === null ? {} : { field }),
          quoted,
          text,
          ...(should ? { should } : {}),
          ...(as ? { as } : {}),
        };
        // One Request waits per description (MSG-RES-10): a second one becomes joining the first.
        const row = await trx
          .insertInto('messages')
          .values({ type: REPORT, subjectKind: 'resource', subjectId: resourceId, writerId: viewer.id, params, state: 'waiting', lastWriterId: viewer.id })
          .onConflict((conflict) => conflict.expression(sql`subject_id, (coalesce(params->>'field', ''))`).where('type', '=', REPORT).where('state', '=', 'waiting').doNothing())
          .returningAll()
          .executeTakeFirst();
        if (row) {
          await markRead(trx, row.id, viewer.id);
          return { outcome: 'sent', conversation: (await conversations([row], sight, trx))[0]! };
        }
        const waiting = await trx
          .selectFrom('messages')
          .selectAll()
          .where('type', '=', REPORT)
          .where('subjectKind', '=', 'resource')
          .where('subjectId', '=', resourceId)
          .where('state', '=', 'waiting')
          .where(sql<SqlBool>`coalesce(params->>'field', '') = ${field ?? ''}`)
          .forUpdate()
          .executeTakeFirstOrThrow();
        return joining(trx, waiting, sight, { text, should });
      });
    },

    async join(id, sight) {
      if (!UUID.test(id)) return { outcome: 'not_found' };
      return db.transaction().execute(async (trx) => {
        const row = await trx.selectFrom('messages').selectAll().where('id', '=', id).where('parentId', 'is', null).forUpdate().executeTakeFirst();
        if (!row || !seesRow(sight, row)) return { outcome: 'not_found' as const };
        if (row.type !== REPORT) return { outcome: 'not_a_report' as const };
        if (row.state !== 'waiting') return { outcome: 'not_waiting' as const };
        return joining(trx, row, sight, {});
      });
    },

    closeListed: (sight, identities) => closeListed(db, sight, identities),

    async askList(sight, resourceId, { field, identity, text }) {
      if (!UUID.test(resourceId) || !sees(sight, 'resource', resourceId)) return { outcome: 'not_found' };
      const viewer = sight.viewer;
      const resource = await db.selectFrom('resources').select(['displayName']).where('id', '=', resourceId).executeTakeFirst();
      if (!resource) return { outcome: 'not_found' };
      const known = await db.selectFrom('resourceFields').select('name').where('resourceId', '=', resourceId).where('name', '=', field).executeTakeFirst();
      if (!known) return { outcome: 'not_found' };
      const mapped = await db
        .selectFrom('resourceMappings')
        .select('field')
        .where('resourceId', '=', resourceId)
        .where('field', '=', field)
        .where('identity', '=', identity)
        .executeTakeFirst();
      if (!mapped) return { outcome: 'not_mapped' };
      // A list they see already needs no Request: the field runs with Run again.
      const there = (await carriersOf(db, sight, [identity])).find((carrier) => carrier.id !== resourceId);
      if (there) return { outcome: 'listed', list: there.displayName };
      const as = standing(sight, 'resource', resourceId);
      const params: Record<string, string> = {
        writer: viewer.name,
        subject: resource.displayName,
        field,
        identity,
        entity: identity.split('.')[0]!,
        ...(text ? { text } : {}),
        ...(as ? { as } : {}),
      };
      return db.transaction().execute(async (trx): Promise<ListAsked> => {
        // One stays open per writer, Resource and identity (MSG-RES-12): sending again gives that one back.
        const row = await trx
          .insertInto('messages')
          .values({ type: LIST_ASKED, subjectKind: 'resource', subjectId: resourceId, writerId: viewer.id, params, state: 'waiting', lastWriterId: viewer.id })
          .onConflict((conflict) =>
            conflict
              .expression(sql`subject_id, writer_id, (params->>'identity')`)
              .where('type', '=', LIST_ASKED)
              .where(sql<SqlBool>`state in ('waiting', 'accepted')`)
              .doNothing(),
          )
          .returningAll()
          .executeTakeFirst();
        if (row) {
          await markRead(trx, row.id, viewer.id);
          return { outcome: 'sent', conversation: (await conversations([row], sight, trx))[0]! };
        }
        const open = await trx
          .selectFrom('messages')
          .selectAll()
          .where('type', '=', LIST_ASKED)
          .where('subjectId', '=', resourceId)
          .where('writerId', '=', viewer.id)
          .where('state', 'in', OPEN_LIST)
          .where(sql<SqlBool>`params->>'identity' = ${identity}`)
          .executeTakeFirstOrThrow();
        return { outcome: 'already', conversation: (await conversations([open], sight, trx))[0]! };
      });
    },

    async decide(id, outcome, text, decider, sight) {
      if (!UUID.test(id)) return { outcome: 'not_found' };
      return db.transaction().execute(async (trx): Promise<Decided> => {
        const row = await trx.selectFrom('messages').selectAll().where('id', '=', id).where('parentId', 'is', null).forUpdate().executeTakeFirst();
        if (!row || (sight && !seesRow(sight, row))) return { outcome: 'not_found' };
        if (kindOf(row.type) !== 'request') return { outcome: 'not_a_request' };
        if (row.state !== 'waiting') return { outcome: 'not_waiting' };
        const now = new Date();
        await trx
          .insertInto('messages')
          .values({
            type: DECISION,
            subjectKind: row.subjectKind,
            subjectId: row.subjectId,
            writerId: decider.id,
            // What a Request on a Resource asked, for the words of its decision (MSG-CNV-05).
            params: {
              outcome,
              writer: decider.name,
              as: 'dataTeam',
              ...(text ? { text } : {}),
              ...(row.type === REPORT ? { about: 'description' } : row.type === LIST_ASKED ? { about: 'list' } : {}),
            },
            state: null,
            parentId: row.id,
            lastWriterId: decider.id,
          })
          .execute();
        const updated = await trx
          .updateTable('messages')
          .set({ state: outcome, lastAt: now, lastWriterId: decider.id, updatedAt: now })
          .where('id', '=', row.id)
          .returningAll()
          .executeTakeFirstOrThrow();
        await markRead(trx, row.id, decider.id);
        const who: Sight = sight ?? {
          viewer: { id: decider.id, name: decider.name, groups: [], permissions: DECIDING },
          collections: new Set(),
          resources: new Set(),
          lenses: new Set(),
          ownedCollections: new Set(),
          ownedResources: new Set(),
          ownedLenses: new Set(),
          authoredLenses: new Set(),
        };
        return { outcome: 'decided', conversation: (await conversations([updated], who, trx))[0]! };
      });
    },

    async grew(lensId, { reads, threshold, partitions }) {
      const params: Record<string, string> = { reads: String(reads), threshold: String(threshold), ...(partitions === undefined ? {} : { partitions: String(partitions) }) };
      const row = await db
        .insertInto('messages')
        .values({ type: 'MSG-LEN-03', subjectKind: 'lens', subjectId: lensId, writerId: null, params, state: 'waiting' })
        .onConflict((conflict) => conflict.column('subjectId').where('type', '=', 'MSG-LEN-03').where('state', '=', 'waiting').doNothing())
        .returning('id')
        .executeTakeFirst();
      if (row) return { id: row.id, sent: true };
      const waiting = await db
        .selectFrom('messages')
        .select('id')
        .where('type', '=', 'MSG-LEN-03')
        .where('subjectId', '=', lensId)
        .where('state', '=', 'waiting')
        .executeTakeFirstOrThrow();
      return { id: waiting.id, sent: false };
    },

    async broken(subject, { since, missing }) {
      const params: Record<string, string> = { since, count: String(missing.length), missing: JSON.stringify(missing) };
      const row =
        subject.kind === 'query'
          ? { type: 'MSG-QRY-02', subjectKind: 'query' as const, subjectId: subject.id, params: { ...params, subject: subject.name, owner: subject.ownerId } }
          : { type: 'MSG-LEN-05', subjectKind: 'lens' as const, subjectId: subject.id, params };
      return db.insertInto('messages').values({ ...row, writerId: null, state: 'broken' }).returning('id').executeTakeFirstOrThrow();
    },

    async worksAgain({ kind, id }) {
      const now = new Date();
      const row = await db
        .updateTable('messages')
        .set({ state: 'worksAgain', lastAt: now, updatedAt: now })
        .where('id', '=', (eb) =>
          eb
            .selectFrom('messages')
            .select('id')
            .where('type', '=', kind === 'query' ? 'MSG-QRY-02' : 'MSG-LEN-05')
            .where('subjectKind', '=', kind)
            .where('subjectId', '=', id)
            .where('state', '=', 'broken')
            .orderBy('createdAt', 'desc')
            .limit(1),
        )
        .returning('id')
        .executeTakeFirst();
      return row ?? null;
    },

    async grewLarge(lensId, { reads, threshold }) {
      return db
        .insertInto('messages')
        .values({ type: 'MSG-LEN-02', subjectKind: 'lens', subjectId: lensId, writerId: null, params: { reads: String(reads), threshold: String(threshold) }, state: null })
        .returning('id')
        .executeTakeFirstOrThrow();
    },

    async keyNotice(notice) {
      // The keys that end soon are about the User, as a list: each key once, with its Lens or every Lens (MSG-KEY-03).
      if (notice.type === 'MSG-KEY-03') {
        const keys = notice.keys.map((key) => ({ name: key.name, scope: key.lens ? 'lens' : 'every', ...(key.lens ? { lens: key.lens } : {}), ends: key.ends }));
        return db
          .insertInto('messages')
          .values({ type: notice.type, subjectKind: 'user', subjectId: notice.userId, writerId: null, params: { subject: notice.userName, user: notice.userId, count: String(keys.length), keys: JSON.stringify(keys) }, state: null })
          .returning('id')
          .executeTakeFirstOrThrow();
      }
      const params: Record<string, string> = { subject: notice.name, user: notice.userId };
      if (notice.expires) params.expires = notice.expires;
      if (notice.actor) params.actor = notice.actor;
      return db
        .insertInto('messages')
        .values({ type: notice.type, subjectKind: 'excelKey', subjectId: notice.keyId, writerId: null, params, state: null })
        .returning('id')
        .executeTakeFirstOrThrow();
    },

    async userNotice(notice) {
      // Only the User sees the Messages about them; one for the Data Team, also who gets those (FR-PL-12, EC-PL-03); of
      // a new User, only the Data Team (FR-PL-16).
      const params: Record<string, string> =
        notice.type === 'MSG-USR-01'
          ? {
              subject: notice.name ?? '',
              user: notice.userId,
              actor: notice.actor,
              from: notice.from,
              to: notice.to,
              deleted: notice.deleted ? 'yes' : 'no',
              // Lists are kept as JSON, each line as identity wrote it; a count only when there is something to count.
              gains: JSON.stringify(notice.gains.map((line) => ({ line }))),
              losses: JSON.stringify(notice.losses.map((line) => ({ line }))),
              ...(notice.gains.length > 0 ? { gained: String(notice.gains.length) } : {}),
              ...(notice.losses.length > 0 ? { lost: String(notice.losses.length) } : {}),
            }
          : notice.type === 'MSG-USR-02'
            ? { subject: notice.name, user: notice.userId }
            : // Not named as `user`: the new User does not see it, only who gets the Messages for the Data Team (FR-PL-16).
              { subject: notice.name, email: notice.email, group: notice.group };
      return db
        .insertInto('messages')
        .values({ type: notice.type, subjectKind: 'user', subjectId: notice.userId, writerId: null, params, state: null })
        .returning('id')
        .executeTakeFirstOrThrow();
    },

    async projectNotice(notice) {
      // On the colleague it is for, named as `user`: only they see it, and they get it because it is about them.
      const params: Record<string, string> = { subject: notice.recipient.name, user: notice.recipient.id, projectId: notice.projectId, project: notice.project, actor: notice.actor };
      if (notice.type === 'MSG-QRY-03') {
        params.queries = String(notice.queries ?? 0);
        params.canRun = notice.canRun === false ? 'no' : 'yes';
      }
      if (notice.type === 'MSG-QRY-05') {
        params.mine = String(notice.mine ?? 0);
        if (notice.reason) params.reason = notice.reason;
      }
      return db
        .insertInto('messages')
        .values({ type: notice.type, subjectKind: 'user', subjectId: notice.recipient.id, writerId: null, params, state: null })
        .returning('id')
        .executeTakeFirstOrThrow();
    },

    async lensDeleted(lensId, { name, actor, reason, users }) {
      return db.transaction().execute(async (trx) => {
        const now = new Date();
        await trx.updateTable('lenses').set({ state: 'deleted', updatedAt: now }).where('id', '=', lensId).execute();
        await trx.deleteFrom('folderPlaces').where('kind', '=', 'lens').where('itemId', '=', lensId).execute();
        // A Request on it that still waits has nothing left to decide (DEC-LE-21).
        await trx
          .updateTable('messages')
          .set({ state: 'withdrawn', lastAt: now, updatedAt: now })
          .where('subjectKind', '=', 'lens')
          .where('subjectId', '=', lensId)
          .where('type', 'in', ['MSG-LEN-01', 'MSG-LEN-03'])
          .where('state', '=', 'waiting')
          .execute();
        const params: Record<string, string> = { subject: name, actor: actor.name, actorId: actor.id, reason, users: users.filter((id) => id !== actor.id).join(',') };
        return trx.insertInto('messages').values({ type: 'MSG-LEN-06', subjectKind: 'lens', subjectId: lensId, writerId: null, params, state: null }).returning('id').executeTakeFirstOrThrow();
      });
    },

    async keepLens(id, facts) {
      await db
        .insertInto('lenses')
        .values({ id, ...facts, updatedAt: new Date() })
        .onConflict((conflict) => conflict.column('id').doUpdateSet({ ...facts, updatedAt: new Date() }))
        .execute();
    },
  };
}
