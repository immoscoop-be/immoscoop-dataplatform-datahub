import type { ServiceCallerVerifier } from '@datahub/auth';
import { PERMISSION_KEYS } from '@datahub/contracts';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { Store } from './store.js';

const MAX = 500;

/**
 * Who catalogue notifies (DEC-LN-03, DEC-LN-07): the Users it names, and the members of the Groups and
 * the Users with the Permissions it names (TR-PL-08) that Data Hub knows, from their last sign-in. And one User with
 * their Groups and Permissions, for Test from one User (FR-PL-29, DEC-PL-35), and who joined or left Groups, for
 * Movements (FR-PL-30). Only catalogue asks, with its Google ID token for identity's own address; the routes are
 * public to Access Tokens.
 */
export async function peopleRoutes(app: FastifyInstance, options: { store: Store; callers: ServiceCallerVerifier }): Promise<void> {
  const { store, callers } = options;

  async function onlyCatalogue(request: FastifyRequest, reply: FastifyReply) {
    const token = /^Bearer (\S+)$/.exec(request.headers.authorization ?? '')?.[1] ?? '';
    try {
      await callers.verify(token);
    } catch (error) {
      request.log.warn({ err: error }, 'a call for people was refused');
      return reply.code(401).send({ error: 'unauthorized', message: 'Only catalogue asks about people.' });
    }
  }

  const names = (value: unknown): string[] | null =>
    value === undefined ? [] : Array.isArray(value) && value.length <= MAX && value.every((item) => typeof item === 'string' && item.length > 0 && item.length <= 200) ? (value as string[]) : null;

  app.post<{ Body: unknown }>('/internal/people', { config: { public: true }, onRequest: onlyCatalogue }, async (request, reply) => {
    const body = (request.body ?? {}) as Record<string, unknown>;
    const [users, groups, permissions] = [names(body.users), names(body.groups), names(body.permissions)];
    if (!users || !groups || !permissions || !permissions.every((key) => (PERMISSION_KEYS as string[]).includes(key))) {
      return reply.code(400).send({ error: 'invalid_request', message: `Users, groups and Permissions are lists of at most ${MAX} IDs or keys.` });
    }
    return { people: await store.people({ users, groups, permissions }) };
  });

  // Who joined or left the Groups that hold the Clearances of a Collection, and how many came into All Users (FR-PL-30).
  app.post<{ Body: unknown }>('/internal/groups/movements', { config: { public: true }, onRequest: onlyCatalogue }, async (request, reply) => {
    const body = (request.body ?? {}) as Record<string, unknown>;
    const groups = names(body.groups);
    const since = typeof body.since === 'string' ? new Date(body.since) : null;
    if (!groups || !since || Number.isNaN(since.getTime()) || (body.allUsers !== undefined && typeof body.allUsers !== 'boolean')) {
      return reply.code(400).send({ error: 'invalid_request', message: `Send { groups, since, allUsers }: at most ${MAX} Group IDs, a moment, and whether All Users counts.` });
    }
    return store.movements({ groups, since, allUsers: body.allUsers === true });
  });

  // One User as Test of Clearance runs as them: catalogue tests what they see, and names only the Groups that matter (DEC-PL-35).
  app.post<{ Body: unknown }>('/internal/users/test', { config: { public: true }, onRequest: onlyCatalogue }, async (request, reply) => {
    const user = ((request.body ?? {}) as Record<string, unknown>).user;
    if (typeof user !== 'string' || user.length === 0 || user.length > 200) {
      return reply.code(400).send({ error: 'invalid_request', message: 'Send { user } with the fixed Google ID of one User.' });
    }
    const found = await store.testUser(user);
    return found ? { user: found } : reply.code(404).send({ error: 'not_found', message: 'Data Hub does not know this User.' });
  });
}
