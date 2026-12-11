import type { ServiceCallerVerifier } from '@datahub/auth';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { type DomainModel, DomainModelUnavailable, relationCardinalities } from './domain-model.js';
import type { Direction, NodeSummary, Reading } from './reading.js';
import { SchemasUnavailable, type TableSchemas } from './table-schemas.js';

export interface InternalOptions {
  reading: Pick<Reading, 'lineage'>;
  /** Who may ask: catalogue, by a Google ID token for registry's own address. */
  serviceCallers: ServiceCallerVerifier;
  /** The schema of a table as BigQuery keeps it, for a Resource whose fields lack their types (EC-AR-06, DEC-AR-13). */
  schemas?: TableSchemas;
  /** The Domain Model in use, read from the collector each time (DEC-AR-05): the cardinality of its relation types. */
  domainModel?: () => Promise<DomainModel>;
}

/** How far the lineage around a Resource reaches: as far as registry walks one (TR-AR-06). */
const DEPTH = 50;

/** A model in the lineage around a Resource: what anyone who sees the Resource may read (DEC-AR-06). */
export interface LineageNode {
  uniqueId: string;
  name: string;
  resourceType: string;
  layer: string;
  projectId: string;
  projectName: string | null;
  distance: number;
}

/**
 * The layer of a model: the one Colleciónes tags it with, else the folder it sits in under `models/`,
 * such as `staging`, else its kind, such as `seed`.
 */
export function layerOf(node: Pick<NodeSummary, 'layer' | 'filePath' | 'resourceType'>): string {
  const folder = /^models\/([^/]+)\//.exec(node.filePath ?? '')?.[1];
  return node.layer ?? folder ?? node.resourceType;
}

/**
 * What another service of Data Hub asks registry as itself, for a User it checked: the lineage around a
 * Resource, for its tab Lineage (DEC-AR-06). Only names, layers and projects leave registry this way.
 */
export async function internalRoutes(app: FastifyInstance, options: InternalOptions): Promise<void> {
  /** Only catalogue asks, as itself; a call without its Google ID token is refused. */
  const onlyCatalogue = (what: string) => async (request: FastifyRequest, reply: FastifyReply) => {
    const token = /^Bearer (\S+)$/.exec(request.headers.authorization ?? '')?.[1] ?? '';
    try {
      await options.serviceCallers.verify(token);
    } catch (error) {
      request.log.warn({ err: error }, `a call for ${what} was refused`);
      return reply.code(401).send({ error: 'unauthorized', message: `Only catalogue asks for ${what}.` });
    }
  };

  app.get<{ Params: { id: string }; Querystring: { direction?: string } }>(
    '/internal/nodes/:id/lineage',
    {
      config: { public: true },
      onRequest: onlyCatalogue('the lineage around a Resource'),
    },
    async (request, reply) => {
      const direction = request.query.direction;
      if (direction !== 'upstream' && direction !== 'downstream') {
        return reply.code(400).send({ error: 'invalid_request', message: 'direction is upstream or downstream.' });
      }
      const lineage = await options.reading.lineage(request.params.id, direction as Direction, DEPTH);
      if (!lineage) {
        return reply.code(404).send({ error: 'not_found', message: 'No such Node in the Current Version of a dbt project.' });
      }
      // Exposures are how dbt tells Data Hub what to take, not models: they stay out.
      const nodes: LineageNode[] = lineage.nodes
        .filter((node) => node.resourceType !== 'exposure')
        .map((node) => ({
          uniqueId: node.uniqueId,
          name: node.name,
          resourceType: node.resourceType,
          layer: layerOf(node),
          projectId: node.projectId,
          projectName: node.projectName,
          distance: node.distance,
        }));
      const kept = new Set(nodes.map((node) => node.uniqueId));
      return {
        direction,
        nodes,
        edges: lineage.edges.filter((edge) => kept.has(edge.parentId) && kept.has(edge.childId)),
        truncated: lineage.truncated,
      };
    },
  );

  // The cardinality of every relation type of the Domain Model, inverses too, `either` while it gives both: catalogue
  // asks it for the kind of a relationship that Relationships hold draws (DEC-ED-62, TR-ED-16).
  app.get(
    '/internal/relation-types',
    {
      config: { public: true },
      onRequest: onlyCatalogue('the relation types'),
    },
    async (request, reply) => {
      if (!options.domainModel) {
        return reply.code(404).send({ error: 'not_found', message: 'registry reads no Domain Model here.' });
      }
      try {
        return { relationTypes: relationCardinalities(await options.domainModel()) };
      } catch (error) {
        if (!(error instanceof DomainModelUnavailable)) {
          throw error;
        }
        request.log.warn({ err: error }, 'the collector did not give the Domain Model');
        return reply.code(503).header('retry-after', '30').send({ error: 'domain_model_unavailable', message: 'The collector of Colleciónes did not answer; ask again later.' });
      }
    },
  );

  // The column types of a table, from its schema in BigQuery, never a row: catalogue asks them for a Resource whose
  // fields lack their types, such as one registered before the types came from BigQuery (DEC-AR-13, TR-AR-16).
  app.get<{ Querystring: { project?: string; dataset?: string; table?: string } }>(
    '/internal/tables/columns',
    {
      config: { public: true },
      onRequest: onlyCatalogue('the columns of a table'),
    },
    async (request, reply) => {
      const { project, dataset, table } = request.query;
      if (!project || !dataset || !table) {
        return reply.code(400).send({ error: 'invalid_request', message: 'Name the project, dataset and table.' });
      }
      if (!options.schemas) {
        return reply.code(404).send({ error: 'not_found', message: 'registry reads no schemas here.' });
      }
      try {
        const columns = await options.schemas.columns({ project, dataset, table });
        if (!columns) {
          return reply.code(404).send({ error: 'not_found', message: 'BigQuery has no such table, or may not show it.' });
        }
        return { columns: columns.map(({ name, dataType }) => ({ name, dataType })) };
      } catch (error) {
        if (error instanceof SchemasUnavailable) {
          request.log.warn({ err: error }, 'BigQuery did not give the schema of a table');
          return reply.code(503).send({ error: 'unavailable', message: 'BigQuery did not answer; ask again later.' });
        }
        throw error;
      }
    },
  );
}
