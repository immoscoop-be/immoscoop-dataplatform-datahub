import { randomBytes } from 'node:crypto';
import type { ServiceCallerVerifier } from '@datahub/auth';
import { can, canWith, permissionValue } from '@datahub/contracts';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { Kysely, Selectable } from 'kysely';
import type { IdentityDatabase } from './database.js';
import type { PermissionGroups } from './permission-groups.js';
import { hash } from './store.js';
import type { TokenIssuer } from './tokens.js';
import type { Workspace } from './workspace.js';

/** An Excel key starts with this, so that it is recognised when it is pasted where it should not be. */
export const KEY_PREFIX = 'dhx_';
/** A key lasts a year (FR-PL-03). */
const LIFETIME_DAYS = 365;
/** Its User is told once a month, in the first days of the month, of the keys that end before the end of the next (DEC-CH-07). */
const TELL_DAYS = 3;
/** A key is marked used at most once a minute, not at every request of a refresh. */
const TOUCH_SECONDS = 60;
const DAY = 24 * 60 * 60 * 1000;

/** An Excel key as its User and the Data Team see it: never the key itself. */
export interface ExcelKey {
  id: string;
  name: string;
  createdAt: Date;
  lastUsedAt: Date | null;
  expiresAt: Date;
  revokedAt: Date | null;
  /** Who revoked it, by name, and by Google ID. */
  revokedBy: string | null;
  revokedById: string | null;
  /** The Lens it opens, by its name when the key was made; null for a key of before, for every Lens (DEC-CH-07). */
  lens: { id: string; name: string } | null;
  /** The reference of its own address, `/odata/k/{ref}`; null for a key of before. */
  ref: string | null;
}

/** An Excel key with its User, for the Data Team (FR-PL-03). */
export interface KeyOfUser extends ExcelKey {
  user: { id: string; name: string; email: string };
}

/**
 * What catalogue is told, to put a Message to the User of a key: who of the Data Team revoked it (MSG-KEY-02), or, once a
 * month, every key of theirs that ends before the end of the next month, with its Lens and its day (MSG-KEY-03).
 */
export type KeyNotice =
  | { type: 'MSG-KEY-02'; keyId: string; userId: string; name: string; actor: string }
  | { type: 'MSG-KEY-03'; userId: string; userName: string; keys: { name: string; lens: string | null; ends: string }[] };

export interface Notices {
  tell(notice: KeyNotice): Promise<void>;
}

type Row = Selectable<IdentityDatabase['excelKeys']>;

const view = (row: Row): ExcelKey => ({
  id: row.id,
  name: row.name,
  createdAt: row.createdAt,
  lastUsedAt: row.lastUsedAt,
  expiresAt: row.expiresAt,
  revokedAt: row.revokedAt,
  revokedBy: row.revokedByName,
  revokedById: row.revokedBy,
  lens: row.lensId && row.lensName ? { id: row.lensId, name: row.lensName } : null,
  ref: row.ref,
});

/** The reference of the address of a key: twelve hexadecimal characters, public, never the key itself. */
const REF = /^[0-9a-f]{12}$/;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The Excel keys in the schema of identity, by hash only (TR-PF-07). */
export function createExcelKeys(db: Kysely<IdentityDatabase>, now: () => Date = () => new Date()) {
  return {
    async of(googleId: string): Promise<ExcelKey[]> {
      const rows = await db.selectFrom('excelKeys').selectAll().where('googleId', '=', googleId).orderBy('createdAt', 'desc').execute();
      return rows.map(view);
    },

    async all(): Promise<KeyOfUser[]> {
      const rows = await db
        .selectFrom('excelKeys')
        .innerJoin('users', 'users.googleId', 'excelKeys.googleId')
        .selectAll('excelKeys')
        .select(['users.name as userName', 'users.email as userEmail'])
        .orderBy('excelKeys.lastUsedAt', (order) => order.desc().nullsLast())
        .orderBy('excelKeys.createdAt', 'desc')
        .execute();
      return rows.map((row) => ({ ...view(row), user: { id: row.googleId, name: row.userName, email: row.userEmail } }));
    },

    /** Makes a key for a User: the key itself is returned once, and only its hash is kept (FR-PL-01). */
    /** How many keys of a User are neither revoked nor expired. */
    async activeCount(googleId: string): Promise<number> {
      const row = await db
        .selectFrom('excelKeys')
        .select((eb) => eb.fn.countAll<number>().as('count'))
        .where('googleId', '=', googleId)
        .where('revokedAt', 'is', null)
        .where('expiresAt', '>', now())
        .executeTakeFirstOrThrow();
      return Number(row.count);
    },

    /**
     * Makes a key for a User and one of their Lenses, with the reference of its own address (DEC-CH-07): the key itself is
     * returned once, and only its hash is kept (FR-PL-01).
     */
    async make(googleId: string, name: string, lens: { id: string; name: string }, lifetimeDays = LIFETIME_DAYS): Promise<{ key: ExcelKey; secret: string }> {
      const secret = `${KEY_PREFIX}${randomBytes(24).toString('base64url')}`;
      const made = now();
      const row = await db
        .insertInto('excelKeys')
        .values({
          googleId,
          name,
          keyHash: hash(secret),
          createdAt: made,
          expiresAt: new Date(made.getTime() + lifetimeDays * DAY),
          lensId: lens.id,
          lensName: lens.name,
          ref: randomBytes(6).toString('hex'),
        })
        .returningAll()
        .executeTakeFirstOrThrow();
      return { key: view(row), secret };
    },

    /** Stops every key of a User that still works, for a lost laptop (DEC-CH-07); how many. */
    async revokeAll(googleId: string, by: { id: string; name: string }): Promise<number> {
      const revoked = await db
        .updateTable('excelKeys')
        .set({ revokedAt: now(), revokedBy: by.id, revokedByName: by.name })
        .where('googleId', '=', googleId)
        .where('revokedAt', 'is', null)
        .where('expiresAt', '>', now())
        .returning('id')
        .execute();
      return revoked.length;
    },

    /** Stops every key of a Lens that was deleted (DEC-CH-07); how many. */
    async revokeOfLens(lensId: string): Promise<number> {
      if (!UUID.test(lensId)) return 0;
      const revoked = await db
        .updateTable('excelKeys')
        .set({ revokedAt: now(), revokedBy: 'datahub', revokedByName: 'Data Hub' })
        .where('lensId', '=', lensId.toLowerCase())
        .where('revokedAt', 'is', null)
        .returning('id')
        .execute();
      return revoked.length;
    },

    /** Revokes a key at once; only one of `owner` when given. Undefined when there is no such key. */
    async revoke(id: string, by: { id: string; name: string }, owner?: string): Promise<{ key: ExcelKey; userId: string; fresh: boolean } | undefined> {
      if (!UUID.test(id)) return undefined;
      const row = await db
        .selectFrom('excelKeys')
        .selectAll()
        .where('id', '=', id)
        .$if(owner !== undefined, (query) => query.where('googleId', '=', owner!))
        .executeTakeFirst();
      if (!row) return undefined;
      if (row.revokedAt) return { key: view(row), userId: row.googleId, fresh: false };
      const revoked = await db
        .updateTable('excelKeys')
        .set({ revokedAt: now(), revokedBy: by.id, revokedByName: by.name })
        .where('id', '=', id)
        .where('revokedAt', 'is', null)
        .returningAll()
        .executeTakeFirstOrThrow();
      return { key: view(revoked), userId: revoked.googleId, fresh: true };
    },

    /**
     * The key and its User for a key as Excel sends it, if it may be used now: not revoked, not expired, and at its own
     * address. With `ref`, only the key of that address, for its Lens (DEC-CH-07); without, only a key of before, for
     * every Lens, at the address of a Lens (DEC-CH-06).
     */
    async use(secret: string, ref?: string): Promise<{ key: Row; user: { googleId: string; email: string; name: string; deactivated: boolean } } | undefined> {
      if (!secret.startsWith(KEY_PREFIX) || secret.length > 200) return undefined;
      if (ref !== undefined && !REF.test(ref)) return undefined;
      const found = await db
        .selectFrom('excelKeys')
        .innerJoin('users', 'users.googleId', 'excelKeys.googleId')
        .selectAll('excelKeys')
        .select(['users.email', 'users.name as userName', 'users.deactivatedAt'])
        .where('keyHash', '=', hash(secret))
        .executeTakeFirst();
      if (!found || found.revokedAt || found.expiresAt <= now()) return undefined;
      if ((found.ref ?? undefined) !== ref) return undefined;
      if (!found.lastUsedAt || now().getTime() - found.lastUsedAt.getTime() > TOUCH_SECONDS * 1000) {
        await db.updateTable('excelKeys').set({ lastUsedAt: now() }).where('id', '=', found.id).execute();
      }
      return { key: found, user: { googleId: found.googleId, email: found.email, name: found.userName, deactivated: found.deactivatedAt !== null } };
    },

    /**
     * In the first days of a month: the keys that end before the end of the next month and whose User was not told yet,
     * by User, marked told (DEC-CH-07). Later in the month, none: the next month tells of them.
     */
    async ending(): Promise<{ userId: string; userName: string; keys: Row[] }[]> {
      const today = now();
      if (today.getUTCDate() > TELL_DAYS) return [];
      const until = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 2, 1));
      const rows = await db
        .updateTable('excelKeys')
        .set({ warnedAt: today })
        .where('revokedAt', 'is', null)
        .where('warnedAt', 'is', null)
        .where('expiresAt', '>', today)
        .where('expiresAt', '<', until)
        .returningAll()
        .execute();
      if (rows.length === 0) return [];
      const users = await db.selectFrom('users').select(['googleId', 'name']).where('googleId', 'in', [...new Set(rows.map((row) => row.googleId))]).execute();
      const names = new Map(users.map((user) => [user.googleId, user.name]));
      const byUser = new Map<string, Row[]>();
      for (const row of rows) byUser.set(row.googleId, [...(byUser.get(row.googleId) ?? []), row]);
      return [...byUser].map(([userId, keys]) => ({ userId, userName: names.get(userId) ?? '', keys: keys.sort((a, b) => a.expiresAt.getTime() - b.expiresAt.getTime()) }));
    },
  };
}

export type ExcelKeys = ReturnType<typeof createExcelKeys>;

export interface ExcelKeyOptions {
  keys: ExcelKeys;
  workspace: Workspace;
  tokens: TokenIssuer;
  /** The Groups of Data Hub a User is in, for the claim `groups` (TR-UM-03). */
  memberships: { groupsOf(email: string): Promise<string[]> };
  /** query, which exchanges a key for an Access Token (TR-PF-07). */
  exchangers: ServiceCallerVerifier;
  /** Cloud Scheduler, which asks once a day which keys expire within a month. */
  schedulers?: ServiceCallerVerifier;
  /** catalogue, told to put a Message to the User of a key. */
  notices: Notices;
  /** The Permission groups, for excel.keys and the Permissions in the Access Token of a key (TR-PL-05). */
  groups: PermissionGroups;
}

/**
 * The Excel keys (FR-PL-01 to FR-PL-03, TR-PF-07, DEC-CH-07): a User makes one for a Lens and a workbook on the page of
 * the Lens, and lists and stops their own, one or all, on My page;
 * the Data Team lists and revokes anyone's in Admin, and its User is told. query exchanges a key Excel sends
 * for an Access Token of its User, its account checked again in Workspace as at a renewal, so that a key stops at once
 * when its User can no longer sign in.
 */
export async function excelKeyRoutes(app: FastifyInstance, options: ExcelKeyOptions): Promise<void> {
  const { keys, workspace, tokens, memberships, exchangers, schedulers, notices, groups } = options;
  // Every Excel key in Admin, with the tool Excel keys (admin.open, FR-PL-03).
  const admin = (request: FastifyRequest) => (request.user ? canWith(request.user.permissions, 'admin.open', 'tools', 'excelKeys') : false);

  function onlyFrom(callers: ServiceCallerVerifier, who: string) {
    return async (request: FastifyRequest, reply: FastifyReply) => {
      const token = /^Bearer (\S+)$/.exec(request.headers.authorization ?? '')?.[1] ?? '';
      try {
        await callers.verify(token);
      } catch (error) {
        request.log.warn({ err: error }, `a call for ${request.url} was refused`);
        return reply.code(401).send({ error: 'unauthorized', message: `Only ${who} calls this.` });
      }
    };
  }

  app.get('/me/excel-keys', async (request) => ({ keys: await keys.of(request.user?.sub ?? '') }));

  // A key is made for one Lens and one workbook, on the page of the Lens (DEC-CH-07); its name is the workbook.
  app.post<{ Body: unknown }>('/me/excel-keys', async (request, reply) => {
    const body = (request.body ?? {}) as { name?: unknown; lensId?: unknown; lensName?: unknown };
    const trimmed = typeof body.name === 'string' ? body.name.trim() : '';
    if (trimmed.length < 1 || trimmed.length > 80) {
      return reply.code(400).send({ error: 'invalid_request', message: 'The workbook of a key has 1 to 80 characters.' });
    }
    const lensName = typeof body.lensName === 'string' ? body.lensName.trim() : '';
    if (typeof body.lensId !== 'string' || !UUID.test(body.lensId) || lensName.length < 1 || lensName.length > 200) {
      return reply.code(400).send({ error: 'invalid_request', message: 'A key is made for a Lens: its ID and its name.' });
    }
    // Only with excel.keys, below the number of keys and for the life the Permission group gives (EC-PL-04).
    const permissions = request.user!.permissions;
    if (!can(permissions, 'excel.keys')) {
      return reply.code(403).send({ error: 'forbidden', message: 'Your Permission group does not use Excel keys.', permission: 'excel.keys' });
    }
    const most = permissionValue(permissions, 'excel.keys', 'most');
    if (typeof most === 'number' && (await keys.activeCount(request.user!.sub)) >= most) {
      return reply.code(409).send({ error: 'too_many', message: `Your Permission group allows at most ${most} Excel keys: revoke one first.` });
    }
    const days = Number(permissionValue(permissions, 'excel.keys', 'lifetimeDays') ?? 365);
    const made = await keys.make(request.user?.sub ?? '', trimmed, { id: body.lensId.toLowerCase(), name: lensName }, days);
    reply.header('cache-control', 'no-store');
    return reply.code(201).send(made);
  });

  app.delete<{ Params: { id: string } }>('/me/excel-keys/:id', async (request, reply) => {
    const user = request.user;
    const revoked = await keys.revoke(request.params.id, { id: user?.sub ?? '', name: user?.name || user?.email || '' }, user?.sub ?? '');
    return revoked ? reply.code(204).send() : reply.code(404).send({ error: 'not_found', message: 'No such key of yours.' });
  });

  // Stop all, on My page: every key of the User that still works, for a lost laptop (DEC-CH-07).
  app.post('/me/excel-keys/stop-all', async (request) => {
    const user = request.user;
    return { stopped: await keys.revokeAll(user?.sub ?? '', { id: user?.sub ?? '', name: user?.name || user?.email || '' }) };
  });

  app.get('/excel-keys', async (request, reply) => {
    if (!admin(request)) return reply.code(403).send({ error: 'forbidden', message: 'Only who may open Excel keys in Admin sees every key.', permission: 'admin.open' });
    return { keys: await keys.all() };
  });

  // The Data Team revokes any key, and its User gets a Message that says so (FR-PL-03, MSG-KEY-02).
  app.delete<{ Params: { id: string } }>('/excel-keys/:id', async (request, reply) => {
    if (!admin(request)) return reply.code(403).send({ error: 'forbidden', message: 'Only who may open Excel keys in Admin revokes the key of someone else.', permission: 'admin.open' });
    const user = request.user!;
    const actor = user.name || user.email;
    const revoked = await keys.revoke(request.params.id, { id: user.sub, name: actor });
    if (!revoked) return reply.code(404).send({ error: 'not_found', message: 'No such key.' });
    if (revoked.fresh && revoked.userId !== user.sub) {
      try {
        await notices.tell({ type: 'MSG-KEY-02', keyId: revoked.key.id, userId: revoked.userId, name: revoked.key.name, actor });
      } catch (error) {
        // The key is revoked whatever catalogue says; the Message is not worth an error.
        request.log.error({ err: error }, 'catalogue was not told that a key was revoked');
      }
    }
    return reply.code(204).send();
  });

  // query exchanges a key for an Access Token of its User (TR-PF-07); the key travels in the body, never in an address.
  // With `ref`, the reference of the address Excel asked, only the key of that address (DEC-CH-07).
  app.post<{ Body: unknown }>('/internal/excel-keys/exchange', { config: { public: true }, onRequest: onlyFrom(exchangers, 'query') }, async (request, reply) => {
    const { key: secret, ref } = (request.body ?? {}) as { key?: unknown; ref?: unknown };
    const found = typeof secret === 'string' && (ref === undefined || typeof ref === 'string') ? await keys.use(secret, ref) : undefined;
    if (!found) return reply.code(401).send({ error: 'invalid_key', message: 'This Excel key is not known, revoked or expired.' });
    // It stops at once when its User is switched off in Admin, and works again when they are switched on (FR-PL-17).
    if (found.user.deactivated) return reply.code(401).send({ error: 'invalid_key', message: 'The User of this Excel key is switched off in Data Hub.' });
    let claims;
    try {
      // It stops at once when its User can no longer sign in with Google (FR-PL-03).
      if (!(await workspace.isActive(found.user.googleId))) {
        return reply.code(401).send({ error: 'invalid_key', message: 'The User of this Excel key can no longer sign in.' });
      }
      const own = await memberships.groupsOf(found.user.email);
      const granted = await groups.claimsOf(found.user.googleId);
      // Without excel.keys, Excel gets nothing with the keys of its User until they have it again (EC-PL-04).
      if (!can(granted.permissions, 'excel.keys')) {
        return reply.code(401).send({ error: 'invalid_key', message: 'The Permission group of the User of this Excel key does not use Excel keys.' });
      }
      claims = { sub: found.user.googleId, email: found.user.email, name: found.user.name, groups: own, ...granted };
    } catch (error) {
      request.log.error({ err: error }, 'Workspace did not answer for an Excel key');
      return reply.code(503).header('retry-after', '30').send({ error: 'temporarily_unavailable', message: 'Workspace did not answer; try again later.' });
    }
    reply.header('cache-control', 'no-store');
    return { accessToken: await tokens.issue(claims), keyId: found.key.id, lensId: found.key.lensId, ref: found.key.ref };
  });

  // query tells that a Lens was deleted: its keys stop at once (DEC-CH-07).
  app.post<{ Body: unknown }>('/internal/excel-keys/lens-deleted', { config: { public: true }, onRequest: onlyFrom(exchangers, 'query') }, async (request, reply) => {
    const lensId = (request.body as { lensId?: unknown } | null)?.lensId;
    if (typeof lensId !== 'string' || !UUID.test(lensId)) return reply.code(400).send({ error: 'invalid_request', message: 'A deleted Lens is named by its ID.' });
    return { stopped: await keys.revokeOfLens(lensId) };
  });

  // Asked once a day; in the first days of a month, each User whose keys end before the end of the next month gets one
  // Message that lists them, each with its Lens and its day (DEC-CH-07, MSG-KEY-03).
  if (schedulers) {
    app.post('/internal/excel-keys/expiring', { config: { public: true }, onRequest: onlyFrom(schedulers, 'Cloud Scheduler') }, async (request) => {
      const ending = await keys.ending();
      let told = 0;
      for (const { userId, userName, keys: ends } of ending) {
        try {
          const listed = ends.map((key) => ({ name: key.name, lens: key.lensName, ends: key.expiresAt.toISOString().slice(0, 10) }));
          await notices.tell({ type: 'MSG-KEY-03', userId, userName, keys: listed });
          told++;
        } catch (error) {
          request.log.error({ err: error, userId }, 'catalogue was not told which keys of a User end');
        }
      }
      return { expiring: ending.reduce((sum, user) => sum + user.keys.length, 0), told };
    });
  }
}
