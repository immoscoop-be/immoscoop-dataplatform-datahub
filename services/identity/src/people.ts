import type { ServiceCallerVerifier } from '@datahub/auth';
import { PERMISSION_KEYS } from '@datahub/contracts';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { Store } from './store.js';

const MAX = 500;
/** The most colleagues asked at once for what a Group changes for them: the suggestions of a field, or one member. */
const RUNNERS_MAX = 50;

/**
 * Who catalogue notifies (DEC-LN-03, DEC-LN-07): the Users it names, and the members of the Groups and
 * the Users with the Permissions it names (TR-PL-08) that Data Hub knows, from their last sign-in. And one User with
 * their Groups and Permissions, for Test from one User (FR-PL-29, DEC-PL-35), who joined or left Groups, for
 * Movements (FR-PL-30), the members of a Group with theirs, for Runnable by (FR-SR-84), and colleagues by their
 * address with theirs, for what a Group changes for them (FR-PL-34). Only catalogue asks, with its Google ID token for
 * identity's own address; the routes are public to Access Tokens.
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

  // The members of one Group as Runnable by works out what each gets (FR-SR-84, TR-SR-64): their Groups and Permissions
  // as their next Access Token would carry them. catalogue tells query only whether each can run a query, never more.
  app.post<{ Body: unknown }>('/internal/groups/runners', { config: { public: true }, onRequest: onlyCatalogue }, async (request, reply) => {
    const group = ((request.body ?? {}) as Record<string, unknown>).group;
    if (typeof group !== 'string' || group.length === 0 || group.length > 200) {
      return reply.code(400).send({ error: 'invalid_request', message: 'Send { group } with the ID of one Group.' });
    }
    const found = await store.groupRunners(group);
    return found ? { group: found } : reply.code(404).send({ error: 'not_found', message: 'There is no such Group.' });
  });

  // Colleagues by their address as the manager of a Group sees what it changes for them (FR-PL-34, TR-PL-25): their
  // Groups and Permissions as their next Access Token would carry them. catalogue tells only what changes through it.
  app.post<{ Body: unknown }>('/internal/people/runners', { config: { public: true }, onRequest: onlyCatalogue }, async (request, reply) => {
    const emails = ((request.body ?? {}) as Record<string, unknown>).emails;
    if (!Array.isArray(emails) || emails.length === 0 || emails.length > RUNNERS_MAX || !emails.every((email) => typeof email === 'string' && email.includes('@') && email.length <= 200)) {
      return reply.code(400).send({ error: 'invalid_request', message: `Send { emails } with 1 to ${RUNNERS_MAX} addresses.` });
    }
    return { people: await store.peopleRunners(emails as string[]) };
  });
}
