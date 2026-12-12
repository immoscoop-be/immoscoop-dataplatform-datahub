import type { EdaField, EdaResource } from '@datahub/contracts/eda';
import type { Note } from '@datahub/contracts/notes';
import type { ModelType, TypeRole } from '@datahub/contracts/model-types';
import type { IdTokenSource } from '@datahub/google';

/** A Note in force of a Resource, as much of it as the cells of the EDA read (DEC-ED-78). */
export type SourceNote = Pick<Note, 'code' | 'type' | 'status' | 'removed' | 'origin'>;

/** Who requires a filter on the partition column of a table in every query: nobody, Data Hub or BigQuery (DEC-SR-35). */
export type PartitionFilter = 'none' | 'dataHub' | 'bigQuery';

/**
 * A Resource as eda works on it, read from catalogue with the token of the User (TR-ED-01): the Resource as the EDA
 * sees it, and what the SQL of its EDA-Probes needs, its table by its full name and its partitions (TR-ED-03).
 */
export interface EdaSource {
  resource: EdaResource;
  collectionId: string | null;
  /** The full name of its table in its own case, `project.dataset.table`, as BigQuery knows it. */
  fullName: string;
  partition: { field: string; unit: string | null } | null;
  partitionFilter: PartitionFilter;
  /** Whether catalogue keeps that its EDA is Explored (TR-ED-05); null from a catalogue that does not say yet. */
  explored: boolean | null;
  /**
   * The day of the Reliable Since of its Resource Card, `YYYY-MM-DD`, which Date range counts the periods before
   * (DEC-ED-34); null from its first row or while not set.
   */
  reliableSince: string | null;
  /**
   * Its Notes in force, as its Resource Card holds them, for the colour of each cell (DEC-ED-78); null from a catalogue
   * that does not tell them yet.
   */
  notes: SourceNote[] | null;
  /**
   * The fields colleagues see, when it has Hidden Fields (TR-ED-26): eda works on those alone, and what it gives of the
   * EDA leaves out every other field, for everyone; null or absent when it has none, and nothing is left out.
   */
  visible?: ReadonlySet<string> | null;
  /**
   * Every field catalogue gave the User, Hidden Fields included, in the order of the Resource Card, when it gave them
   * Hidden Fields, as it does to its Owner Unit and the Data Team (FR-RC-56): what its EDA reads once Clearance started
   * for its Collection (DEC-SR-65). Null or absent when catalogue gave them no Hidden Field.
   */
  every?: readonly EdaField[] | null;
}

/**
 * A Collection the User sees, as eda reads it (DEC-SR-60, DEC-SR-65): its name, the Google ID of the group of its Owner
 * Unit, who explore its Resources with the Data Team, and whether Clearance started for it.
 */
export interface EdaCollection {
  name: string;
  ownerUnitId: string | null;
  clearanceStarted: boolean;
}

/**
 * A mapping of a Resource with the Resources the User sees that carry its identity (FR-RC-09), as `GET
 * /resources/{id}/related` of catalogue answers it: how each carries it, its model type and Grain, and the cardinality
 * of the relation type, for the lists and the kind of Relationships hold (DEC-ED-50, DEC-ED-62).
 */
export interface RelatedMapping {
  field: string;
  kind: 'is' | 'relation' | 'performedBy';
  relationType: string | null;
  identity: string;
  /** Null for `is` and `performedBy`, or when catalogue could not read it from registry. */
  cardinality: 'one' | 'many' | 'either' | null;
  resources: { id: string; displayName: string; level: number; field: string; kind: 'is' | 'relation' | 'performedBy'; modelType: ModelType | null; grain: string[] }[];
}

export interface Catalogue {
  /** The Resource, if the User may see it; null when they may not, which catalogue answers as not found. */
  resource(id: string, authorization: string): Promise<EdaSource | null>;
  /** The mappings of a Resource with the Resources the User sees that carry their identity; null when they may not see it. */
  related(id: string, authorization: string): Promise<RelatedMapping[] | null>;
  /**
   * A Collection the User sees: its name, the Google ID of the group of its Owner Unit, who explore its Resources with
   * the Data Team (DEC-SR-60), and whether Clearance started for it (DEC-SR-65); null when they may not see it.
   */
  collection(id: string, authorization: string): Promise<EdaCollection | null>;
  /** Tells catalogue, as eda itself, that the EDA of a Resource is Explored (TR-ED-05). */
  explored(resourceId: string): Promise<void>;
}

/** catalogue did not tell what the User may see, or did not take what eda told it; eda answers 503 rather than guess. */
export class CatalogueUnavailable extends Error {}

/** A Resource as `GET /resources/{id}` of catalogue answers it: only what eda reads of it. */
export interface CatalogueResource {
  id: string;
  key: string;
  /** Missing from a catalogue that does not keep it yet: then the Key. */
  fullName?: string;
  displayName: string;
  collectionId: string | null;
  level: number;
  /** Whether catalogue keeps that its EDA is Explored (TR-ED-05). */
  explored?: boolean;
  /**
   * In the order of the Resource Card: for its Owner Unit and the Data Team every field, a Hidden Field with who hid it
   * (FR-RC-56); for everyone else the fields colleagues see.
   */
  fields: { name: string; dataType: string | null; hidden?: unknown }[];
  /** Whether it has fields colleagues do not see, told to everyone who sees it (TR-SR-52). */
  hasHiddenFields?: boolean;
  /** Empty until it is added to a Collection with them. */
  details?: {
    partition?: { field: string; unit: string | null } | null;
    partitionFilter?: PartitionFilter;
    grain?: string[];
    modelType?: ModelType | null;
    typeFields?: { field: string; role: TypeRole }[];
    mappings?: { field: string }[];
  };
  /** Its Reliable Since from its first row, or from a later day (FR-RC-31), null while not set; its Notes in force (DEC-RC-40). */
  card?: { keyFields?: string[]; reliableSince?: { from: string; day?: string | null; why?: string } | null; notes?: SourceNote[] };
}

/** The day of Reliable Since: only from a later day is there one (FR-RC-31). */
function reliableDay(card: CatalogueResource['card']): string | null {
  const reliable = card?.reliableSince;
  return reliable?.from === 'day' && typeof reliable.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(reliable.day) ? reliable.day : null;
}

/**
 * The Resource as the EDA sees it (TR-ED-01): its fields in the order of its Resource Card (DEC-UX-323), each with its
 * type, whether it is a Key Field, the role it holds for the model type, whether it is in the grain and whether it is
 * mapped to an Entity; with its table and partitions for the SQL, and the day of its Reliable Since for Date range. Only
 * the fields colleagues see, for everyone: a Hidden Field is no field of the EDA while it is hidden (TR-ED-26). Every
 * field catalogue gave, Hidden Fields included, is kept beside them as `every`, which the EDA reads once Clearance
 * started for its Collection (DEC-SR-65, `withHiddenFields`).
 */
export function sourceOf(resource: CatalogueResource): EdaSource {
  const details = resource.details ?? {};
  const given = resource.fields.some((field) => !!field.hidden);
  const hides = resource.hasHiddenFields === true || given;
  const keyFields = new Set(resource.card?.keyFields ?? []);
  const grain = new Set(details.grain ?? []);
  const mapped = new Set((details.mappings ?? []).map((mapping) => mapping.field));
  const roles = new Map((details.typeFields ?? []).map((typeField) => [typeField.field, typeField.role]));
  const edaField = (field: CatalogueResource['fields'][number]): EdaField => ({
    name: field.name,
    dataType: field.dataType,
    keyField: keyFields.has(field.name),
    role: roles.get(field.name) ?? null,
    grain: grain.has(field.name),
    mapped: mapped.has(field.name),
  });
  const seen = resource.fields.filter((field) => !field.hidden);
  const fields = seen.map(edaField);
  const partition = details.partition ?? null;
  return {
    resource: { id: resource.id, displayName: resource.displayName, modelType: details.modelType ?? null, level: resource.level, fields },
    collectionId: resource.collectionId,
    fullName: resource.fullName ?? resource.key,
    partition,
    partitionFilter: partition ? (details.partitionFilter ?? 'none') : 'none',
    explored: typeof resource.explored === 'boolean' ? resource.explored : null,
    reliableSince: reliableDay(resource.card),
    notes: Array.isArray(resource.card?.notes) ? resource.card.notes.map(({ code, type, status, removed, origin }) => ({ code, type, status, removed, origin })) : null,
    visible: hides ? new Set(seen.map((field) => field.name)) : null,
    every: given ? resource.fields.map(edaField) : null,
  };
}

/**
 * catalogue, asked with the Access Token of the User, so that it answers for them; told that an EDA is Explored as eda
 * itself, with a Google ID token for catalogue's address (TR-ED-05).
 */
export function createCatalogue(baseUrl: string, request: typeof fetch = fetch, idToken?: IdTokenSource): Catalogue {
  /** A GET as the User: null for what they may not see (404, or 400 for an ID that is none). */
  async function read<T>(path: string, authorization: string, what: string): Promise<T | null> {
    let response: Response;
    try {
      response = await request(new URL(path, baseUrl), { headers: { authorization }, signal: AbortSignal.timeout(10_000) });
    } catch (error) {
      throw new CatalogueUnavailable('catalogue did not answer', { cause: error });
    }
    if (response.status === 404 || response.status === 400) return null;
    if (!response.ok) throw new CatalogueUnavailable(`catalogue answered ${response.status} for ${what}`);
    return (await response.json()) as T;
  }

  return {
    async resource(id, authorization) {
      const body = await read<{ resource: CatalogueResource }>(`/resources/${encodeURIComponent(id)}`, authorization, 'a Resource');
      return body ? sourceOf(body.resource) : null;
    },

    async related(id, authorization) {
      const body = await read<{ related: RelatedMapping[] }>(`/resources/${encodeURIComponent(id)}/related`, authorization, 'the related Resources');
      if (!body) return null;
      // A catalogue that does not tell how a Resource carries an identity yet leaves it a relation: no list then.
      return body.related.map((mapping) => ({
        ...mapping,
        cardinality: mapping.cardinality ?? null,
        resources: mapping.resources.map((resource) => ({ ...resource, kind: resource.kind ?? 'relation', modelType: resource.modelType ?? null, grain: resource.grain ?? [] })),
      }));
    },

    async collection(id, authorization) {
      const body = await read<{ name: string; ownerUnit?: { id: string } | null; clearanceStartedAt?: string | null }>(`/collections/${encodeURIComponent(id)}`, authorization, 'a Collection');
      // A catalogue that does not tell when Clearance started is read as before it.
      return body ? { name: body.name, ownerUnitId: body.ownerUnit?.id ?? null, clearanceStarted: typeof body.clearanceStartedAt === 'string' && body.clearanceStartedAt !== '' } : null;
    },

    async explored(resourceId) {
      const response = await asEda(`/internal/resources/${encodeURIComponent(resourceId)}/eda`, { explored: true });
      if (!response.ok) throw new CatalogueUnavailable(`catalogue answered ${response.status} for an EDA that is Explored`);
    },
  };

  /** A POST as eda itself, with its Google ID token for catalogue's address (TR-ED-05). */
  async function asEda(path: string, body: unknown): Promise<Response> {
    if (!idToken) throw new CatalogueUnavailable('eda has no identity of its own to call catalogue with');
    try {
      return await request(new URL(path, baseUrl), {
        method: 'POST',
        headers: { authorization: `Bearer ${await idToken(baseUrl)}`, 'content-type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(10_000),
      });
    } catch (error) {
      throw new CatalogueUnavailable('catalogue did not answer', { cause: error });
    }
  }
}
