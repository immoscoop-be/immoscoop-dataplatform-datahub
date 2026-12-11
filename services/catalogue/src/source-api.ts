import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { type Clearances, runnerOf } from './clearances.js';
import type { Collection } from './collections.js';
import type { Resource, ResourceDetail } from './resources.js';
import { offered, sightBefore, type Sources } from './sources.js';
import type { Viewer } from './viewer.js';

export interface SourceRouteOptions {
  clearances: Clearances;
  sources: Sources;
  viewer: (request: FastifyRequest) => Viewer;
  /** The Resource, when the User sees it, with its Collection as they see it (FR-SR-31). */
  seenResource: (request: FastifyRequest, id: string) => Promise<{ resource: Resource; collection: Collection | undefined } | undefined>;
  /** Whether the User sees the Hidden Fields of a Resource of this Collection (DEC-RC-46). */
  seesHidden: (who: Viewer, collection: Collection | undefined) => boolean;
  /** The Resource with its fields, their types filled in from BigQuery where they lack them (DEC-AR-13). */
  detail: (request: FastifyRequest, id: string) => Promise<ResourceDetail | undefined>;
}

const NO_RESOURCE = { error: 'not_found', message: 'No such Resource.' };

/**
 * What query writes the Source CTE of a Resource from, for the User who runs a query or a Lens (FR-SR-79, DEC-SR-56,
 * TR-SR-56): with the token of that User, as a Lens too runs for whoever runs it. Their Sight comes from the one function
 * of Clearance (DEC-PL-24) where Clearance started for its Collection; before, it is what a colleague sees today: every
 * field as it is, its Hidden Fields Not Offered to whoever is outside its Owner Unit and the Data Team. A field Not
 * Offered is left out of both the Sight and the fields, so that its name never reaches query.
 */
export async function sourceRoutes(app: FastifyInstance, options: SourceRouteOptions): Promise<void> {
  const { clearances, sources, viewer, seenResource, seesHidden, detail } = options;

  app.get<{ Params: { id: string } }>('/resources/:id/source', async (request, reply: FastifyReply) => {
    const found = await seenResource(request, request.params.id);
    if (!found) return reply.code(404).send(NO_RESOURCE);
    const resource = await detail(request, found.resource.id);
    if (!resource) return reply.code(404).send(NO_RESOURCE);
    const who = viewer(request);
    const cleared = resource.collectionId ? await clearances.sight(resource.id, runnerOf(who)) : undefined;
    const hidden = seesHidden(who, found.collection);
    const sight = offered(cleared ?? sightBefore(resource.id, resource.fields.filter((field) => hidden || !field.hidden).map((field) => field.name)));
    const inSight = new Set(sight.fields.map((field) => field.field));
    return {
      source: {
        resource: resource.id,
        key: resource.key,
        fullName: resource.fullName ?? resource.key,
        collectionId: resource.collectionId,
        // Whether Clearance started for its Collection; before, the Sight is that of DEC-SR-56.
        started: cleared !== undefined,
        // Its type in BigQuery, empty while Data Hub does not know it: a Filter on it is then not complete.
        fields: resource.fields.filter((field) => inSight.has(field.name)).map((field) => ({ name: field.name, type: field.dataType ?? '' })),
        sight,
        // Before Clearance, the Hidden Fields in its Sight, for its Owner Unit and the Data Team: a Lens reads none of
        // them, whoever runs it (DEC-RC-50).
        hidden: cleared ? [] : resource.fields.filter((field) => field.hidden && inSight.has(field.name)).map((field) => field.name),
        classifications: resource.collectionId ? await sources.looks(resource.collectionId) : [],
      },
    };
  });
}
