import type { EdaDrop, EdaField, EdaIssue, EdaResource, Who } from '@datahub/contracts/eda';
import type { ModelType, TypeRole } from '@datahub/contracts/model-types';
import type { IdTokenSource } from '@datahub/google';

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
}

/** A Resource in a Collection the User sees, as the panel of the section EDA lists it (FR-ED-03). */
export interface SeenResource {
  id: string;
  displayName: string;
  level: number;
  collection: { id: string; name: string };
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
  /** The name of a Collection the User sees; null when they may not see it. */
  collectionName(id: string, authorization: string): Promise<string | null>;
  /** The Resources the User sees in the Collections they see, in the order of catalogue; withdrawn ones left out. */
  seen(authorization: string): Promise<SeenResource[]>;
  /** Tells catalogue, as eda itself, that the EDA of a Resource is Explored (TR-ED-05). */
  explored(resourceId: string): Promise<void>;
  /**
   * Asks catalogue, as eda itself, to drop what was recorded on the Resource Card from a result that the User read as
   * Expected, or whose field they took out of the EDA-Probe (DEC-ED-40): every Known Gap and pitfall of that EDA-Probe
   * and field, issues too. How many of each went.
   */
  drop(resourceId: string, drop: EdaDrop, by: Who): Promise<{ gaps: number; pitfalls: number }>;
  /**
   * Asks catalogue, as eda itself, to mark what was recorded on the Resource Card from a result as an issue, once the
   * User read it as A problem, or no longer, once they read it as Known (DEC-UX-397). How many of each changed.
   */
  issue(resourceId: string, mark: EdaIssue, by: Who): Promise<{ gaps: number; pitfalls: number }>;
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
  /** In the order of the Resource Card. */
  fields: { name: string; dataType: string | null }[];
  /** Empty until it is added to a Collection with them. */
  details?: {
    partition?: { field: string; unit: string | null } | null;
    partitionFilter?: PartitionFilter;
    grain?: string[];
    modelType?: ModelType | null;
    typeFields?: { field: string; role: TypeRole }[];
    mappings?: { field: string }[];
  };
  /** Its Reliable Since from its first row, or from a later day (FR-RC-31); null while not set. */
  card?: { keyFields?: string[]; reliableSince?: { from: string; day?: string | null; why?: string } | null };
}

/** The day of Reliable Since: only from a later day is there one (FR-RC-31). */
function reliableDay(card: CatalogueResource['card']): string | null {
  const reliable = card?.reliableSince;
  return reliable?.from === 'day' && typeof reliable.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(reliable.day) ? reliable.day : null;
}

/**
 * The Resource as the EDA sees it (TR-ED-01): its fields in the order of its Resource Card (DEC-UX-323), each with its
 * type, whether it is a Key Field, the role it holds for the model type, whether it is in the grain and whether it is
 * mapped to an Entity; with its table and partitions for the SQL, and the day of its Reliable Since for Date range.
 */
export function sourceOf(resource: CatalogueResource): EdaSource {
  const details = resource.details ?? {};
  const keyFields = new Set(resource.card?.keyFields ?? []);
  const grain = new Set(details.grain ?? []);
  const mapped = new Set((details.mappings ?? []).map((mapping) => mapping.field));
  const roles = new Map((details.typeFields ?? []).map((typeField) => [typeField.field, typeField.role]));
  const fields = resource.fields.map(
    (field): EdaField => ({
      name: field.name,
      dataType: field.dataType,
      keyField: keyFields.has(field.name),
      role: roles.get(field.name) ?? null,
      grain: grain.has(field.name),
      mapped: mapped.has(field.name),
    }),
  );
  const partition = details.partition ?? null;
  return {
    resource: { id: resource.id, displayName: resource.displayName, modelType: details.modelType ?? null, level: resource.level, fields },
    collectionId: resource.collectionId,
    fullName: resource.fullName ?? resource.key,
    partition,
    partitionFilter: partition ? (details.partitionFilter ?? 'none') : 'none',
    explored: typeof resource.explored === 'boolean' ? resource.explored : null,
    reliableSince: reliableDay(resource.card),
  };
}

/**
 * catalogue, asked with the Access Token of the User, so that it answers for them; told that an EDA is Explored, asked
 * to drop what was recorded from a result read as Expected or a field taken out, and to mark it as an issue or no
 * longer, as eda itself, with a Google ID token for catalogue's address (TR-ED-05, DEC-ED-40, DEC-UX-397).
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

    async collectionName(id, authorization) {
      return (await read<{ name: string }>(`/collections/${encodeURIComponent(id)}`, authorization, 'a Collection'))?.name ?? null;
    },

    async seen(authorization) {
      const body = await read<{ collections: { id: string; name: string; resources: { id: string; displayName: string; level: number; withdrawn?: boolean }[] }[] }>(
        '/collections',
        authorization,
        'the Collections',
      );
      if (!body) throw new CatalogueUnavailable('catalogue did not list the Collections');
      return body.collections.flatMap((collection) =>
        collection.resources
          .filter((resource) => resource.withdrawn !== true)
          .map(({ id, displayName, level }) => ({ id, displayName, level, collection: { id: collection.id, name: collection.name } })),
      );
    },

    async explored(resourceId) {
      const response = await asEda(`/internal/resources/${encodeURIComponent(resourceId)}/eda`, { explored: true });
      if (!response.ok) throw new CatalogueUnavailable(`catalogue answered ${response.status} for an EDA that is Explored`);
    },

    async drop(resourceId, drop, by) {
      // Read as Expected goes without a reason, as catalogue takes it by default.
      const reason = drop.reason === undefined || drop.reason === 'expected' ? {} : { reason: drop.reason };
      const response = await asEda(`/internal/resources/${encodeURIComponent(resourceId)}/eda-drops`, { probe: drop.probe, field: drop.field, ...reason, by: { id: by.id, name: by.name } });
      if (!response.ok) throw new CatalogueUnavailable(`catalogue answered ${response.status} for what to drop from a result of the EDA`);
      const { dropped } = (await response.json()) as { dropped: { gaps: number; pitfalls: number } };
      return dropped;
    },

    async issue(resourceId, mark, by) {
      const response = await asEda(`/internal/resources/${encodeURIComponent(resourceId)}/eda-issues`, { probe: mark.probe, field: mark.field, issue: mark.issue, by: { id: by.id, name: by.name } });
      if (!response.ok) throw new CatalogueUnavailable(`catalogue answered ${response.status} for what to mark as an issue from a result of the EDA`);
      const { changed } = (await response.json()) as { changed: { gaps: number; pitfalls: number } };
      return changed;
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
