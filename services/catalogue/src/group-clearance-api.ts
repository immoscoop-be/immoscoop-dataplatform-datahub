import type { FastifyInstance, FastifyRequest } from 'fastify';
import { type Clearances, DATA_ADMIN } from './clearances.js';
import type { Collections } from './collections.js';
import { changesFor, getsOf } from './group-effect.js';
import type { GroupOf, PeopleRunners } from './identity.js';
import type { Viewer } from './viewer.js';

export interface GroupClearanceRouteOptions {
  clearances: Clearances;
  collections: Collections;
  viewer: (request: FastifyRequest) => Viewer;
  /** How the User stands to a Group, from identity with their own Access Token. */
  groupOf: GroupOf;
  /** Colleagues by address with their Groups and Permissions; absent, what a Group changes for them is not there. */
  peopleRunners?: PeopleRunners;
}

/** The most colleagues asked at once: the suggestions while typing, or one member. */
export const CHANGES_MAX = 20;

const NO_GROUP = { error: 'not_found', message: 'There is no such Group.' };

/**
 * What the members of a Group get through it (FR-PL-34, TR-PL-25), on Groups. identity keeps the Group and says how
 * the User stands to it; catalogue keeps the Clearances, and works out what they give and what they change for a
 * colleague, by the one function every query uses (DEC-PL-24). Only Collections where Clearance started count.
 */
export async function groupClearanceRoutes(app: FastifyInstance, options: GroupClearanceRouteOptions): Promise<void> {
  const { clearances, collections, viewer, groupOf, peopleRunners } = options;

  // What members get: per Collection whose Clearance the Group holds, for who is in it or manages it.
  app.get<{ Params: { id: string } }>('/groups/:id/clearance', async (request, reply) => {
    const group = await groupOf(request.params.id, request.headers.authorization ?? '');
    if (!group) return reply.code(404).send(NO_GROUP);
    if (!group.isMember && !group.mayChange) {
      return reply.code(403).send({ error: 'forbidden', message: 'Only who is in a Group, or manages it, sees what its members get.' });
    }
    const who = viewer(request);
    const held = await clearances.heldBy(group.id);
    const seen = await Promise.all(held.map(async (one) => (await collections.get(one.collection.id, who)) !== undefined));
    return {
      group: { id: group.id, name: group.name, mayChange: group.mayChange },
      collections: held.map((one, index) => ({ ...getsOf(group.id, one), sees: seen[index] === true })),
    };
  });

  // What being in the Group changes for colleagues, by their address, for who manages it: before adding them, before
  // taking them out, and after either.
  app.post<{ Params: { id: string }; Body: unknown }>('/groups/:id/clearance/changes', async (request, reply) => {
    const emails = ((request.body ?? {}) as Record<string, unknown>).emails;
    if (!Array.isArray(emails) || emails.length === 0 || emails.length > CHANGES_MAX || !emails.every((email) => typeof email === 'string' && email.includes('@') && email.length <= 200)) {
      return reply.code(400).send({ error: 'invalid_request', message: `Send { emails } with 1 to ${CHANGES_MAX} addresses.` });
    }
    if (!peopleRunners) return reply.code(404).send({ error: 'not_found', message: 'What a Group changes for a colleague needs identity.' });
    const group = await groupOf(request.params.id, request.headers.authorization ?? '');
    if (!group) return reply.code(404).send(NO_GROUP);
    if (!group.mayChange) {
      return reply.code(403).send({ error: 'forbidden', message: 'Only who manages a Group sees what it changes for a colleague.', permission: 'groups.manage' });
    }
    const [people, held] = await Promise.all([peopleRunners(emails as string[]), clearances.heldBy(group.id)]);
    return {
      people: people.map((person) => ({
        email: person.email,
        name: person.name,
        signedIn: person.signedIn,
        active: person.active,
        // Someone who can no longer sign in gets nothing, in or out of the Group.
        collections: person.active ? held.map((one) => changesFor(group.id, { id: person.id, groups: person.groups, dataAdmin: person.permissions[DATA_ADMIN]?.on === true }, one)) : [],
      })),
    };
  });
}
