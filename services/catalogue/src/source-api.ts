import type { ServiceCallerVerifier } from '@datahub/auth';
import type { Sight } from '@datahub/contracts/clearance';
import { pseudoColumnsOf } from '@datahub/contracts/source-cte';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { type Clearances, runnerOf } from './clearances.js';
import type { Collection } from './collections.js';
import type { GroupRunners } from './identity.js';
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
  /** The Resource, when this Viewer sees it, with its Collection as they see it: seenResource for someone else. */
  seenBy: (who: Viewer, id: string) => Promise<{ resource: Resource; collection: Collection | undefined } | undefined>;
  /** The Resource with its fields as Data Hub keeps them, without asking BigQuery. */
  fieldsOf: (id: string) => Promise<ResourceDetail | undefined>;
  /** Who may ask what the members of a Group get: the service account of query (FR-SR-84). */
  queryCallers: ServiceCallerVerifier;
  /** The members of a Group with their Groups and Permissions, from identity; absent, Runnable by is not there. */
  groupRunners?: GroupRunners;
}

/** What one member of a Group gets of one Resource, for Runnable by: null when they do not see it. */
export interface RunnerSource {
  started: boolean;
  sight: Sight;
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
  const { clearances, sources, viewer, seenResource, seesHidden, detail, seenBy, fieldsOf, queryCallers, groupRunners } = options;

  /** What someone sees of a Resource: their Sight by Clearance once it started, else that of DEC-SR-56. */
  function sightFor(who: Viewer, collection: Collection | undefined, resource: ResourceDetail, cleared: Sight | undefined): RunnerSource {
    const hidden = seesHidden(who, collection);
    return {
      started: cleared !== undefined,
      sight: offered(cleared ?? sightBefore(resource.id, resource.fields.filter((field) => hidden || !field.hidden).map((field) => field.name))),
    };
  }

  app.get<{ Params: { id: string } }>('/resources/:id/source', async (request, reply: FastifyReply) => {
    const found = await seenResource(request, request.params.id);
    if (!found) return reply.code(404).send(NO_RESOURCE);
    const resource = await detail(request, found.resource.id);
    if (!resource) return reply.code(404).send(NO_RESOURCE);
    const who = viewer(request);
    const cleared = resource.collectionId ? await clearances.sight(resource.id, runnerOf(who)) : undefined;
    const { sight } = sightFor(who, found.collection, resource, cleared);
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
        // The pseudo-columns of the partitioning of its table, which its Source CTE passes on as they are, whatever the
        // Clearance (DEC-SR-59 (3)): they name no field.
        pseudo: pseudoColumnsOf(resource.details.partition),
        classifications: resource.collectionId ? await sources.looks(resource.collectionId) : [],
      },
    };
  });

  /**
   * What each member of a Group gets of the Resources a query reads, for Runnable by (FR-SR-84, TR-SR-65): asked by
   * query with its Google ID token, never by the web. Each member is worked out as Data Hub would for their own run,
   * from their Groups and Permissions now: whether they see the Resource, and their Sight of it. query answers the web
   * only who runs and who does not with which field and form, never these Sights.
   */
  app.post<{ Body: unknown }>(
    '/internal/sources/runners',
    {
      config: { public: true },
      onRequest: async (request, reply) => {
        const token = /^Bearer (\S+)$/.exec(request.headers.authorization ?? '')?.[1] ?? '';
        try {
          await queryCallers.verify(token);
        } catch (error) {
          request.log.warn({ err: error }, 'a call for what the members of a Group get was refused');
          return reply.code(401).send({ error: 'unauthorized', message: 'Only query asks what the members of a Group get.' });
        }
      },
    },
    async (request, reply) => {
      const body = (request.body ?? {}) as Record<string, unknown>;
      const { group, resources } = body;
      if (
        typeof group !== 'string' ||
        group.length === 0 ||
        group.length > 200 ||
        !Array.isArray(resources) ||
        resources.length > 10 ||
        !resources.every((id) => typeof id === 'string' && id.length > 0 && id.length <= 200)
      ) {
        return reply.code(400).send({ error: 'invalid_request', message: 'Send { group, resources } with the ID of one Group and of at most 10 Resources.' });
      }
      if (!groupRunners) return reply.code(404).send({ error: 'not_found', message: 'Runnable by is not there.' });
      const found = await groupRunners(group);
      if (!found) return reply.code(404).send({ error: 'not_found', message: 'There is no such Group.' });
      const members = found.members.map((member) => ({ member, who: { id: member.id ?? '', name: member.name, groups: member.groups, permissions: member.permissions } satisfies Viewer }));
      const perResource = await Promise.all(
        (resources as string[]).map(async (id): Promise<(RunnerSource | null)[]> => {
          const resource = await fieldsOf(id);
          if (!resource) return members.map(() => null);
          const seen = await Promise.all(members.map(({ who }) => seenBy(who, id)));
          const cleared = resource.collectionId ? await clearances.sights(resource.id, members.map(({ who }) => runnerOf(who))) : undefined;
          return members.map(({ who }, index) => {
            const found = seen[index];
            return found ? sightFor(who, found.collection, resource, cleared?.[index]) : null;
          });
        }),
      );
      return {
        group: { id: found.id, name: found.name },
        members: members.map(({ member }, index) => ({ id: member.id, name: member.name, sources: perResource.map((sources) => sources[index] ?? null) })),
      };
    },
  );
}
