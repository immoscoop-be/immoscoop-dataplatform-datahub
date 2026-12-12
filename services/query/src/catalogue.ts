/**
 * A field of a Resource, as the editor suggests it: with its type and both its descriptions (DEC-UX-115), and for the
 * Owner Unit and the Data Team whether it is hidden from colleagues (TR-SR-53); every other User gets no Hidden Field.
 */
export interface ResourceField {
  name: string;
  dataType: string | null;
  description: string;
  businessDescription: string;
  /** A Hidden Field (DEC-RC-46): only its Owner Unit and the Data Team get it, marked so. */
  hidden?: boolean;
}

/** A Resource as a query needs it, read from catalogue with the token of the User. */
export interface QueryResource {
  id: string;
  /** Its Key, in lower case: what knows it again, also in the SQL, whatever the case it is written in. */
  key: string;
  /** The full name of its table in its own case: what BigQuery is asked for, as its names are case-sensitive. */
  fullName: string;
  displayName: string;
  collectionId: string | null;
  level: number;
  deprecated: boolean;
  /** Whether its Owner published it: a Lens is made only on published Resources (DEC-LE-22). */
  published: boolean;
  partition: { field: string; unit: string | null } | null;
  clusterBy: string[];
  /** Who requires a filter on its partition column in every query: nobody, Data Hub or BigQuery (DEC-SR-35). */
  partitionFilter: 'none' | 'dataHub' | 'bigQuery';
  fields: ResourceField[];
  /** The fields its Owner marked as its Key Fields; its Preview offers those that sort its rows to choose by (FR-SR-38). */
  keyFields: string[];
  /** The columns of its table that are no field of it, such as an array or a record (DEC-SR-33): never hidden. */
  leftOut: string[];
  /** Whether some of its fields are Hidden Fields (DEC-RC-46), whether or not this User sees them. */
  hasHiddenFields: boolean;
  /** Whether this User may hide its fields and show them again: its Owner Unit and the Data Team (FR-RC-55). */
  canHideFields: boolean;
  /**
   * The columns BigQuery reads it through, as a subquery in the place of its table (TR-SR-53): its visible fields and the
   * columns left out of it, for a User who does not see its Hidden Fields, and for every Lens; null to read the table
   * itself, as the Owner Unit and the Data Team do, and as for a Resource without Hidden Fields.
   */
  through: string[] | null;
}

/** The Hidden Fields of a Resource, as catalogue gives them to query itself (TR-SR-53). */
export interface HiddenFieldsOf {
  key: string;
  fullName: string;
  /** Its partition column, which a subquery keeps even when it is a pseudo-column such as `_PARTITIONTIME`. */
  partition: string | null;
  fields: string[];
  leftOut: string[];
  /** Each Hidden Field, with who hid it (null for Data Hub) and when. */
  hidden: { field: string; by: string | null; at: string }[];
}

/**
 * The columns a Resource is read through when its Hidden Fields are left out (TR-SR-53): its visible fields, the columns
 * left out of it, which are no field and so never hidden, and its partition column, so that a filter on it still
 * reaches the table through the subquery. In the order of its table.
 */
export function visibleColumns(resource: { fields: readonly { name: string; hidden?: boolean }[]; leftOut: readonly string[]; partition: string | null }, hidden: ReadonlySet<string> = new Set()): string[] {
  const columns = [...resource.fields.filter((field) => !field.hidden && !hidden.has(field.name)).map((field) => field.name), ...resource.leftOut];
  if (resource.partition && !columns.some((column) => column.toLowerCase() === resource.partition?.toLowerCase())) columns.push(resource.partition);
  return columns;
}

/** The Resource as every Lens reads it, whoever runs it: through its visible fields when it has Hidden Fields (DEC-RC-50). */
export const asLens = (resource: QueryResource): QueryResource =>
  resource.hasHiddenFields ? { ...resource, through: visibleColumns({ ...resource, partition: resource.partition?.field ?? null }) } : resource;

import type { Sight } from '@datahub/contracts/clearance';
import type { IdTokenSource } from '@datahub/google';
import type { ResourceSource } from './sources.js';
import type { Lens } from './lenses.js';

/** A Request to the Data Team, on a query (MSG-QRY-01) or a Lens (MSG-LEN-01, MSG-LEN-03), as catalogue keeps it. */
export interface QueryRequest {
  id: string;
  type: 'MSG-QRY-01' | 'MSG-LEN-01' | 'MSG-LEN-03';
  subjectId: string;
  /** Who sent it; empty for Data Hub itself (MSG-LEN-03). */
  writerId: string;
  reads: number;
  text: string;
  /** It waits until the Data Team answers it in the Message Centre (DEC-SR-36), or its Lens is deleted (FR-LE-18). */
  state: 'waiting' | 'accepted' | 'refused' | 'withdrawn';
  /** The decision of the Data Team, its reply (MSG-CNV-05). */
  decision: { outcome: 'accepted' | 'refused'; text: string; writerName: string; at: string } | null;
  createdAt: string;
}

/** A Collection the User sees, with the Resources in it they may use (FR-SR-31): who sees a Lens follows from them (DEC-CO-16). */
export interface SeenCollection {
  id: string;
  name: string;
  /** Its Owner Unit, by the fixed Google ID of the group: theirs when it is one of the groups of the User (FR-PL-05). */
  ownerUnitId: string;
  visibility: 'private' | 'public';
  resources: { id: string; displayName: string; level: number }[];
}

export interface Catalogue {
  /** The Resource, if the User may see it; null when they may not, which catalogue answers as not found. */
  resource(id: string, authorization: string): Promise<QueryResource | null>;
  /**
   * What the Source CTE of a Resource is written from for the User who runs (TR-SR-56): their Sight, its fields with their
   * types, its Key and the looks of its Classifications; null when they may not see it.
   */
  source(id: string, authorization: string): Promise<ResourceSource | null>;
  /** The Owner Unit of the Collection, by the fixed Google ID of the group; null when the User may not see it. */
  ownerUnit(collectionId: string, authorization: string): Promise<string | null>;
  /**
   * The Hidden Fields of a Resource, as query itself (TR-SR-53): for a Lens checked without a User, and to name who hid
   * a field a query trips on. Optional: without it, a Lens checked without a User reads its tables as they are.
   */
  hiddenFields?(resourceId: string): Promise<HiddenFieldsOf | null>;
  /**
   * What each member of a Group gets of these Resources, as query itself (FR-SR-84, TR-SR-65): per member, in the order
   * asked, their Sight of each Resource or null where they do not see it; undefined when there is no such Group.
   * Optional: without it, Runnable by is not there. Only query reads these Sights; the web never gets them.
   */
  runners?(group: string, resources: readonly string[]): Promise<GroupRunnersOf | undefined>;
  /** The Requests of the User on queries or Lenses, newest first: on one, or on all; who decides on Requests sees everyone's on one. */
  requests(subjectId: string | null, authorization: string, subjectKind?: 'query' | 'lens'): Promise<QueryRequest[]>;
  /** Sends a Request for the User; one that still waits is given back instead. */
  sendRequest(fields: { queryId: string; name: string; reads: number; threshold: number; text: string }, authorization: string): Promise<QueryRequest>;
  /** Sends the Request to accept a very large Lens for its author (MSG-LEN-01, FR-LE-09). */
  sendLensRequest(fields: { lensId: string; name: string; reads: number; threshold: number; text: string; partitions: number | null }, authorization: string): Promise<QueryRequest>;
  /** The Collections the User sees, with the Resources in them they may use. */
  collections(authorization: string): Promise<SeenCollection[]>;
  /** Tells catalogue what decides who sees the Messages on a Lens, as query itself (DEC-PF-30). */
  keepLens(lens: Lens): Promise<void>;
  /** Sends the Request of Data Hub on a Lens that grew into very large, as query itself (MSG-LEN-03). */
  lensGrew(fields: { lensId: string; reads: number; threshold: number }): Promise<{ id: string }>;
  /** Tells the author of a Lens that grew into large, past 100 MB a run, as query itself; it keeps running (MSG-LEN-02). */
  lensGrewLarge(fields: { lensId: string; reads: number; threshold: number }): Promise<void>;
  /** Records the decision of a User who decides on Requests (`requests.decide`) on a Request on a Lens, as query itself (FR-LE-09). */
  decideLensRequest(requestId: string, decision: { outcome: 'accepted' | 'refused'; text: string; decider: { id: string; name: string } }): Promise<void>;
  /** Tells who made a query, or the Owner Unit of a Lens, that it became Broken, as query itself (MSG-QRY-02, MSG-LEN-05). */
  broken(subject: { kind: 'query'; id: string; name: string; ownerId: string } | { kind: 'lens'; id: string }, fields: BrokenMessage): Promise<void>;
  /** Tells them it works again, in the same Message (MSG-QRY-02, MSG-LEN-05). */
  worksAgain(subject: { kind: 'query' | 'lens'; id: string }): Promise<void>;
  /**
   * A Lens was deleted, as query itself (FR-LE-18): catalogue keeps it as deleted for the Messages on it, takes it out of
   * its folder, withdraws a Request on it that waits, and tells the Users who ran it lately (MSG-LEN-06).
   */
  lensDeleted(lensId: string, fields: { name: string; actor: { id: string; name: string }; reason: string; users: string[] }): Promise<void>;
  /**
   * Tells a colleague, as query itself, that they were added to a Project, taken out of it, or lost it as it was deleted
   * (MSG-QRY-03 to MSG-QRY-05). Optional: a catalogue that leaves it out tells nobody, which the Projects never wait on.
   */
  projectNotice?(notice: ProjectNotice): Promise<void>;
}

/** What query tells catalogue about a Project, for one colleague (MSG-QRY-03 to MSG-QRY-05, OP-UX-101). */
export type ProjectNotice = { recipient: { id: string; name: string }; projectId: string; project: string; actor: string } & (
  | { type: 'MSG-QRY-03'; queries: number; canRun: boolean }
  | { type: 'MSG-QRY-04' }
  | { type: 'MSG-QRY-05'; mine: number; reason?: string }
);

/** What a Message on a Broken query or Lens names: the day it was found and what no longer exists (FR-SR-52). */
export interface BrokenMessage {
  /** `YYYY-MM-DD`. */
  since: string;
  missing: { kind: 'resource' | 'column'; resource: string; column?: string }[];
}

/** The members of a Group and what each gets of the Resources asked, as catalogue gives them to query itself (TR-SR-65). */
export interface GroupRunnersOf {
  group: { id: string; name: string };
  members: { id: string | null; name: string; sources: ({ started: boolean; sight: Sight } | null)[] }[];
}

/** catalogue did not tell what the User may see; query answers 503 rather than guess. */
export class CatalogueUnavailable extends Error {}

interface ResourceBody {
  resource: Omit<QueryResource, 'fullName' | 'partition' | 'clusterBy' | 'partitionFilter' | 'keyFields' | 'fields' | 'leftOut' | 'hasHiddenFields' | 'canHideFields' | 'through'> & {
    /** Missing from a catalogue that does not keep it yet: then the Key. */
    fullName?: string;
    details?: { partition?: QueryResource['partition']; clusterBy?: string[]; partitionFilter?: QueryResource['partitionFilter'] };
    card?: { keyFields?: string[] };
    /**
     * Each with who hid it and when, for the Owner Unit and the Data Team; null when it is visible, and for anyone else.
     * For a colleague once Clearance started, the form they get it in (FR-PL-33).
     */
    fields: (Omit<ResourceField, 'hidden'> & { hidden?: unknown; gets?: { form: string } })[];
    leftOut?: { name: string }[];
    hasHiddenFields?: boolean;
    canHideFields?: boolean;
  };
}

interface RequestBody {
  request: QueryRequest;
}

/**
 * catalogue, asked with the Access Token of the User, so that it answers for them; about the Lenses
 * themselves as query, with a Google ID token for catalogue's address.
 */
export function createCatalogue(baseUrl: string, request: typeof fetch = fetch, idToken?: IdTokenSource, now: () => number = Date.now): Catalogue {
  /** The Hidden Fields of each Resource as catalogue gave them to query itself, kept a minute (TR-SR-53). */
  const hiddenKept = new Map<string, { value: HiddenFieldsOf | null; until: number }>();
  async function asQuery(method: 'GET' | 'PUT' | 'POST', path: string, body?: unknown, notFound = method === 'GET'): Promise<Response> {
    if (!idToken) throw new CatalogueUnavailable('query has no identity of its own to call catalogue with');
    let response: Response;
    try {
      response = await request(new URL(path, baseUrl), {
        method,
        headers: { authorization: `Bearer ${await idToken(baseUrl)}`, ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        signal: AbortSignal.timeout(10_000),
      });
    } catch (error) {
      throw new CatalogueUnavailable('catalogue did not answer', { cause: error });
    }
    if (!response.ok && !(notFound && response.status === 404)) throw new CatalogueUnavailable(`catalogue answered ${response.status} for ${path.split('/').slice(0, 3).join('/')}`);
    return response;
  }

  async function call(path: string, authorization: string, body?: unknown): Promise<Response> {
    let response: Response;
    try {
      response = await request(new URL(path, baseUrl), {
        method: body === undefined ? 'GET' : 'POST',
        headers: { authorization, ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        signal: AbortSignal.timeout(10_000),
      });
    } catch (error) {
      throw new CatalogueUnavailable('catalogue did not answer', { cause: error });
    }
    if (!response.ok) throw new CatalogueUnavailable(`catalogue answered ${response.status} for ${path.split('?')[0]}`);
    return response;
  }
  const requestOf = ({ id, type, subjectId, writerId, reads, text, state, decision, createdAt }: QueryRequest): QueryRequest => ({
    id,
    type,
    subjectId,
    writerId,
    reads,
    text,
    state,
    decision: decision ?? null,
    createdAt,
  });

  return {
    async keepLens(lens) {
      await asQuery('PUT', `/internal/lenses/${lens.id}`, {
        name: lens.name,
        collectionId: lens.collectionId,
        resourceIds: lens.resources.map((resource) => resource.id),
        state: lens.state,
        authorId: lens.authorId,
        authorName: lens.authorName,
      });
    },

    async lensGrew({ lensId, reads, threshold }) {
      return ((await (await asQuery('POST', `/internal/lenses/${lensId}/requests`, { reads, threshold })).json()) as { request: { id: string } }).request;
    },

    async lensGrewLarge({ lensId, reads, threshold }) {
      await asQuery('POST', `/internal/lenses/${lensId}/growth`, { reads, threshold });
    },

    async decideLensRequest(requestId, decision) {
      await asQuery('POST', `/internal/messages/${requestId}/decision`, decision);
    },

    async broken(subject, fields) {
      const body = subject.kind === 'query' ? { ...fields, name: subject.name, ownerId: subject.ownerId } : fields;
      await asQuery('POST', `/internal/${subject.kind === 'query' ? 'queries' : 'lenses'}/${subject.id}/broken`, body);
    },

    async worksAgain(subject) {
      await asQuery('POST', `/internal/${subject.kind === 'query' ? 'queries' : 'lenses'}/${subject.id}/works`, {});
    },

    async lensDeleted(lensId, fields) {
      await asQuery('POST', `/internal/lenses/${lensId}/deleted`, fields);
    },

    async hiddenFields(resourceId) {
      const kept = hiddenKept.get(resourceId);
      if (kept && kept.until > now()) return kept.value;
      const response = await asQuery('GET', `/internal/resources/${encodeURIComponent(resourceId)}/hidden-fields`);
      const value = response.status === 404 ? null : ((await response.json()) as HiddenFieldsOf);
      hiddenKept.set(resourceId, { value, until: now() + 60_000 });
      return value;
    },

    async runners(group, resources) {
      const response = await asQuery('POST', '/internal/sources/runners', { group, resources }, true);
      return response.status === 404 ? undefined : ((await response.json()) as GroupRunnersOf);
    },

    async projectNotice(notice) {
      await asQuery('POST', '/internal/projects/notices', notice);
    },

    async requests(subjectId, authorization, subjectKind = 'query') {
      const query = new URLSearchParams({ subjectKind, ...(subjectId ? { subjectId } : {}) });
      const { requests } = (await (await call(`/requests?${query}`, authorization)).json()) as { requests: QueryRequest[] };
      return requests.map(requestOf);
    },

    async sendRequest({ queryId, name, reads, threshold, text }, authorization) {
      const body = { type: 'MSG-QRY-01', subjectId: queryId, subject: name, reads, threshold, text };
      return requestOf(((await (await call('/requests', authorization, body)).json()) as RequestBody).request);
    },

    async sendLensRequest({ lensId, name, reads, threshold, text, partitions }, authorization) {
      const body = { type: 'MSG-LEN-01', subjectId: lensId, subject: name, reads, threshold, text, ...(partitions === null ? {} : { partitions }) };
      return requestOf(((await (await call('/requests', authorization, body)).json()) as RequestBody).request);
    },

    async collections(authorization) {
      const { collections } = (await (await call('/collections', authorization)).json()) as {
        collections: (Omit<SeenCollection, 'resources' | 'ownerUnitId'> & { ownerUnit: { id: string }; resources: (SeenCollection['resources'][number] & { withdrawn?: boolean })[] })[];
      };
      return collections.map(({ id, name, ownerUnit, visibility, resources }) => ({
        id,
        name,
        ownerUnitId: ownerUnit.id,
        visibility,
        resources: resources.filter((resource) => resource.withdrawn !== true).map(({ id: resourceId, displayName, level }) => ({ id: resourceId, displayName, level })),
      }));
    },

    async source(id, authorization) {
      let response: Response;
      try {
        response = await request(new URL(`/resources/${encodeURIComponent(id)}/source`, baseUrl), { headers: { authorization }, signal: AbortSignal.timeout(10_000) });
      } catch (error) {
        throw new CatalogueUnavailable('catalogue did not answer', { cause: error });
      }
      if (response.status === 404 || response.status === 400) return null;
      if (!response.ok) throw new CatalogueUnavailable(`catalogue answered ${response.status} for the Source CTE of a Resource`);
      const { source } = (await response.json()) as { source: ResourceSource };
      return { ...source, key: source.key.toLowerCase(), hidden: source.hidden ?? [], pseudo: source.pseudo ?? [] };
    },

    async resource(id, authorization) {
      let response: Response;
      try {
        response = await request(new URL(`/resources/${encodeURIComponent(id)}`, baseUrl), { headers: { authorization }, signal: AbortSignal.timeout(10_000) });
      } catch (error) {
        throw new CatalogueUnavailable('catalogue did not answer', { cause: error });
      }
      if (response.status === 404 || response.status === 400) return null;
      if (!response.ok) throw new CatalogueUnavailable(`catalogue answered ${response.status} for a Resource`);
      const { resource } = (await response.json()) as ResourceBody;
      // A field a colleague gets in a form that differs per row, or only in totals, is listed on their tab Columns
      // (DEC-UX-465); a query reads it of no row as a field, so query leaves it out, and whatever names it, as before.
      const rowWise = new Set(resource.fields.filter((field) => field.gets?.form === 'rows' || field.gets?.form === 'totals').map((field) => field.name));
      const kept = (name: string) => !rowWise.has(name);
      const fields = resource.fields
        .filter((field) => kept(field.name))
        .map(({ name, dataType, description, businessDescription, hidden }) => ({
          name,
          dataType,
          description,
          businessDescription,
          hidden: hidden !== null && hidden !== undefined,
        }));
      const given = resource.details?.partition ?? null;
      const partition = given && kept(given.field) ? given : null;
      const leftOut = (resource.leftOut ?? []).map((column) => column.name);
      const hasHiddenFields = resource.hasHiddenFields === true;
      // The Owner Unit and the Data Team get each Hidden Field, marked; anyone else gets none of them, so that a
      // Resource with Hidden Fields of which the card shows none is one this User reads through its visible fields.
      const seesHidden = fields.some((field) => field.hidden);
      return {
        id: resource.id,
        key: resource.key,
        fullName: resource.fullName ?? resource.key,
        displayName: resource.displayName,
        collectionId: resource.collectionId,
        level: resource.level,
        deprecated: resource.deprecated,
        published: resource.published === true,
        partition,
        clusterBy: (resource.details?.clusterBy ?? []).filter(kept),
        partitionFilter: partition ? (resource.details?.partitionFilter ?? 'none') : 'none',
        fields,
        keyFields: (resource.card?.keyFields ?? []).filter(kept),
        leftOut,
        hasHiddenFields,
        canHideFields: resource.canHideFields === true,
        through: hasHiddenFields && !seesHidden ? visibleColumns({ fields, leftOut, partition: partition?.field ?? null }) : null,
      };
    },

    async ownerUnit(collectionId, authorization) {
      let response: Response;
      try {
        response = await request(new URL(`/collections/${encodeURIComponent(collectionId)}`, baseUrl), { headers: { authorization }, signal: AbortSignal.timeout(10_000) });
      } catch (error) {
        throw new CatalogueUnavailable('catalogue did not answer', { cause: error });
      }
      if (response.status === 404 || response.status === 400) return null;
      if (!response.ok) throw new CatalogueUnavailable(`catalogue answered ${response.status} for a Collection`);
      return ((await response.json()) as { ownerUnit: { id: string } }).ownerUnit.id;
    },
  };
}
