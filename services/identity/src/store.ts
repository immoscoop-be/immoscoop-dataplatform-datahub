import { createHash, randomBytes } from 'node:crypto';
import { completePermissions, type Permissions } from '@datahub/contracts';
import { type Kysely, sql, type SqlBool } from 'kysely';
import type { IdentityDatabase } from './database.js';
import { createGroups } from './groups.js';
import type { GoogleIdentity } from './google-sign-in.js';
import type { TokenSubject } from './tokens.js';

/** A random value of 256 bits, as base64url: for state, nonce, verifiers, codes and Refresh Tokens. */
export function randomToken(): string {
  return randomBytes(32).toString('base64url');
}

/** Codes and Refresh Tokens are stored as their SHA-256 hash only: a copy of the database signs no one in. */
export function hash(token: string): string {
  return createHash('sha256').update(token).digest('base64url');
}

export interface AuthorizationRequest {
  id: string;
  clientId: string;
  redirectUri: string;
  codeChallenge: string;
  clientState: string | null;
  nonce: string;
  googleCodeVerifier: string;
}

export interface Session {
  id: string;
  googleId: string;
  clientId: string;
  expiresAt: Date;
}

/** A User as catalogue asks for them, to notify them (DEC-LN-07). */
export interface Person {
  /** Their fixed Google ID; null for a member of a Group who has not signed in yet (FR-UM-15). */
  id: string | null;
  email: string;
  name: string;
  language: 'nl' | 'en';
  /** Which of the Groups and Permissions asked for they hold (TR-PL-08). */
  groups: string[];
  permissions: string[];
}

/** One User as Test of Clearance runs as them (FR-PL-29, DEC-PL-35). */
export interface TestUser {
  id: string;
  name: string;
  /** False once the directory said the account is no longer active (DEC-UM-12): then no Group and no Permission. */
  active: boolean;
  /** The Groups of Data Hub they are in now, as their next Access Token carries them (TR-UM-03). */
  groups: string[];
  /** The Permissions their Permission group has on (TR-PL-05). */
  permissions: string[];
}

/**
 * One member of a Group as Runnable by works out what they get (FR-SR-84): as their next Access Token would carry them,
 * their Groups now and the Permissions of their Permission group, complete; a member who has not signed in yet with the
 * default Permission group, which they get at their first sign-in (FR-PL-04).
 */
export interface GroupRunner {
  /** Their fixed Google ID; null for a member who has not signed in yet. */
  id: string | null;
  /** Their name once they signed in; their address until then. */
  name: string;
  groups: string[];
  permissions: Permissions;
}

/**
 * A colleague by their address, as the manager of a Group sees what it changes for them (FR-PL-34, TR-PL-25): as their
 * next Access Token would carry them, their Groups now and the Permissions of their Permission group, complete.
 */
export interface PersonRunner {
  /** Their address, in small letters, as it was asked. */
  email: string;
  /** Their fixed Google ID; null for a colleague who has not signed in yet. */
  id: string | null;
  /** Their name once they signed in; their address until then. */
  name: string;
  signedIn: boolean;
  /** False once their account is no longer active, or they are switched off in Admin: then no Group and no Permission. */
  active: boolean;
  groups: string[];
  permissions: Permissions;
}

/** Someone who joined or left a Group of Data Hub, from its log (FR-PL-30, DEC-PL-30). */
export interface Movement {
  group: string;
  at: Date;
  kind: 'joined' | 'left';
  /** Who joined or left: their fixed Google ID and name once they signed in, else null and their address. */
  person: { id: string | null; name: string };
  /** Who added them or took them off; null for Data Hub itself. */
  by: string | null;
}

/** How many Users came into Data Hub at their first sign-in on a day (UTC), and so into All Users. */
export interface NewUsers {
  day: string;
  count: number;
}

/** The most movements told at once. */
const MOVEMENTS_MAX = 500;

/** Why a Refresh Token gives no new Access Token. */
export type RefreshRefusal = 'unknown' | 'other-client' | 'ended' | 'expired' | 'used-just-now' | 'reused';

/** Everything identity keeps about signing in, in its own schema (TR-PF-08). */
export function createStore(db: Kysely<IdentityDatabase>, now: () => Date = () => new Date()) {
  const groups = createGroups(db, now);
  const inSeconds = (seconds: number) => new Date(now().getTime() + seconds * 1000);

  return {
    async registerClient(client: { name: string; redirectUris: string[] }): Promise<string> {
      const clientId = randomToken();
      await db
        .insertInto('clients')
        .values({ clientId, name: client.name, redirectUris: JSON.stringify(client.redirectUris) })
        .execute();
      return clientId;
    },

    async client(clientId: string): Promise<{ clientId: string; name: string; redirectUris: string[] } | undefined> {
      return db.selectFrom('clients').select(['clientId', 'name', 'redirectUris']).where('clientId', '=', clientId).executeTakeFirst();
    },

    /** A sign-in at Google under way, valid for 10 minutes. */
    async startAuthorization(request: Omit<AuthorizationRequest, 'id'>): Promise<AuthorizationRequest> {
      const stored = { ...request, id: randomToken() };
      await db.insertInto('authorizationRequests').values({ ...stored, expiresAt: inSeconds(600) }).execute();
      return stored;
    },

    /** Takes a sign-in under way, once: Google's answer cannot be replayed. */
    async takeAuthorization(id: string): Promise<AuthorizationRequest | undefined> {
      const request = await db.deleteFrom('authorizationRequests').where('id', '=', id).returningAll().executeTakeFirst();
      if (!request || request.expiresAt < now()) {
        return undefined;
      }
      return request;
    },

    /**
     * Creates the User at the first login, in the default Permission group (FR-PL-04), and recognises them
     * after that (FR-UM-03); says whether they are new.
     */
    async saveUser(identity: GoogleIdentity): Promise<{ created: boolean }> {
      const known = await db.selectFrom('users').select('googleId').where('googleId', '=', identity.sub).executeTakeFirst();
      await db
        .insertInto('users')
        .values({
          googleId: identity.sub,
          email: identity.email,
          name: identity.name,
          permissionGroupId: sql<string>`(select id from permission_groups where is_default)`,
        })
        .onConflict((conflict) =>
          conflict.column('googleId').doUpdateSet({ email: identity.email, name: identity.name, lastLoginAt: now(), active: true }),
        )
        .execute();
      return { created: !known };
    },

    /** The Groups kept in Data Hub (TR-UM-01), on the same database. */
    dataHubGroups: groups,

    /** The Groups of Data Hub an address is in, for the claim `groups` (TR-UM-03). */
    groupsOf: groups.groupsOf,

    /** Keeps the Groups of a User as they went into their Access Token, at a sign-in or a renewal. */
    async saveGroups(googleId: string, list: string[]): Promise<void> {
      await db.updateTable('users').set({ groups: list }).where('googleId', '=', googleId).execute();
    },

    /**
     * One User by their fixed Google ID, with the Groups and the Permissions their next Access Token would carry, for
     * Test from one User (FR-PL-29, DEC-PL-35); undefined when Data Hub does not know them.
     */
    async testUser(googleId: string): Promise<TestUser | undefined> {
      const row = await db
        .selectFrom('users')
        .innerJoin('permissionGroups', 'permissionGroups.id', 'users.permissionGroupId')
        .select(['users.googleId', 'users.email', 'users.name', 'users.active', 'permissionGroups.permissions'])
        .where('users.googleId', '=', googleId)
        .executeTakeFirst();
      if (!row) return undefined;
      if (!row.active) return { id: row.googleId, name: row.name, active: false, groups: [], permissions: [] };
      const permissions = row.permissions as unknown as Record<string, { on?: unknown } | undefined>;
      return {
        id: row.googleId,
        name: row.name,
        active: true,
        groups: await groups.groupsOf(row.email),
        permissions: Object.keys(permissions)
          .filter((key) => permissions[key]?.on === true)
          .sort(),
      };
    },

    /**
     * The members of a Group as Runnable by works out what they get (FR-SR-84, TR-SR-64), by name; undefined for a Group
     * that does not exist. A member whose account is no longer active, or who is switched off in Admin, runs nothing and
     * is left out.
     */
    async groupRunners(groupId: string): Promise<{ id: string; name: string; members: GroupRunner[] } | undefined> {
      const group = await db.selectFrom('groups').select(['id', 'name']).where('id', '=', groupId).where('deletedAt', 'is', null).executeTakeFirst();
      if (!group) return undefined;
      const rows = await db
        .selectFrom('groupMembers as member')
        .leftJoin('users', (join) => join.on(sql<SqlBool>`lower(users.email) = member.email`))
        .leftJoin('permissionGroups', (join) =>
          join.on(sql<SqlBool>`permission_groups.id = coalesce(users.permission_group_id, (select id from permission_groups where is_default limit 1))`),
        )
        .select([
          'member.email',
          'users.googleId',
          'users.name',
          'users.active',
          'users.deactivatedAt',
          'permissionGroups.permissions',
          sql<string[]>`coalesce((select array_agg(other.group_id order by other.group_id) from group_members other
            join groups on groups.id = other.group_id and groups.deleted_at is null where other.email = member.email), '{}')`.as('inGroups'),
        ])
        .where('member.groupId', '=', groupId)
        .orderBy(sql`lower(coalesce(users.name, member.email))`)
        .execute();
      return {
        id: group.id,
        name: group.name,
        members: rows
          .filter((row) => row.active !== false && !row.deactivatedAt)
          .map((row) => ({ id: row.googleId, name: row.name ?? row.email, groups: row.inGroups, permissions: completePermissions(row.permissions) })),
      };
    },

    /**
     * Colleagues by their address, for what a Group changes for them (FR-PL-34, TR-PL-25), in the order asked: one who
     * has not signed in yet with the default Permission group, which they get at their first sign-in (FR-PL-04), and
     * the Groups their address is in already; one whose account is no longer active, or who is switched off in Admin,
     * with no Group and no Permission.
     */
    async peopleRunners(emails: readonly string[]): Promise<PersonRunner[]> {
      const asked = [...new Set(emails.map((email) => email.trim().toLowerCase()).filter((email) => email.length > 0))];
      if (asked.length === 0) return [];
      const [users, memberships, fallback] = await Promise.all([
        db
          .selectFrom('users')
          .leftJoin('permissionGroups', 'permissionGroups.id', 'users.permissionGroupId')
          .select(['users.googleId', 'users.email', 'users.name', 'users.active', 'users.deactivatedAt', 'permissionGroups.permissions'])
          .where(sql<string>`lower(users.email)`, 'in', asked)
          .execute(),
        db
          .selectFrom('groupMembers')
          .innerJoin('groups', 'groups.id', 'groupMembers.groupId')
          .select(['groupMembers.email', 'groupMembers.groupId'])
          .where('groupMembers.email', 'in', asked)
          .where('groups.deletedAt', 'is', null)
          .orderBy('groupMembers.groupId')
          .execute(),
        db.selectFrom('permissionGroups').select('permissions').where('isDefault', '=', true).executeTakeFirst(),
      ]);
      return asked.map((email) => {
        const user = users.find((one) => one.email.toLowerCase() === email);
        if (user && (!user.active || user.deactivatedAt)) {
          return { email, id: user.googleId, name: user.name, signedIn: true, active: false, groups: [], permissions: completePermissions({}) };
        }
        return {
          email,
          id: user?.googleId ?? null,
          name: user?.name ?? email,
          signedIn: user !== undefined,
          active: true,
          groups: memberships.filter((one) => one.email === email).map((one) => one.groupId),
          permissions: completePermissions(user ? user.permissions : fallback?.permissions),
        };
      });
    },

    /**
     * Who joined or left the Groups asked since a moment, newest first, from the log of each Group (FR-PL-30); and, for
     * All Users, how many Users came in per day at their first sign-in, counted and never named.
     */
    async movements(asked: { groups: string[]; since: Date; allUsers: boolean }): Promise<{ movements: Movement[]; newUsers: NewUsers[] }> {
      const rows =
        asked.groups.length === 0
          ? []
          : await db
              .selectFrom('groupLog')
              .leftJoin('users', (join) => join.on(sql<SqlBool>`lower(users.email) = group_log.detail ->> 'email'`))
              .select(['groupLog.groupId', 'groupLog.at', 'groupLog.kind', 'groupLog.byName', sql<string>`group_log.detail ->> 'email'`.as('email'), 'users.googleId', 'users.name'])
              .where('groupLog.groupId', 'in', asked.groups)
              .where('groupLog.kind', 'in', ['added', 'removed'])
              .where('groupLog.at', '>=', asked.since)
              .orderBy('groupLog.at', 'desc')
              .limit(MOVEMENTS_MAX)
              .execute();
      const newUsers = asked.allUsers
        ? await db
            .selectFrom('users')
            .select([sql<string>`to_char(created_at at time zone 'UTC', 'YYYY-MM-DD')`.as('day'), sql<string>`count(*)`.as('count')])
            .where('createdAt', '>=', asked.since)
            .groupBy(sql`1`)
            .orderBy(sql`1`, 'desc')
            .execute()
        : [];
      return {
        movements: rows.map((row) => ({
          group: row.groupId,
          at: row.at,
          kind: row.kind === 'added' ? 'joined' : 'left',
          person: row.googleId ? { id: row.googleId, name: row.name ?? row.email } : { id: null, name: row.email },
          by: row.byName,
        })),
        newUsers: newUsers.map((row) => ({ day: row.day, count: Number(row.count) })),
      };
    },

    /** The directory said the account is no longer active (DEC-UM-12): nobody reaches them through a Group any more. */
    async markInactive(googleId: string): Promise<void> {
      await db.updateTable('users').set({ active: false, groups: [] }).where('googleId', '=', googleId).execute();
    },

    /**
     * The people among those asked: Users by their fixed Google ID; the members of the Groups asked, also who
     * has not signed in yet (TR-UM-07); and the Users whose Permission group has a Permission on, such as
     * `messages.dataTeam` (TR-PL-08). Each with their address, their name, the language they read Data Hub in,
     * Dutch unless they chose another (DEC-UX-96), and which of the Groups and Permissions asked they hold.
     * A User whose account is no longer active is found only by their ID.
     */
    async people(asked: { users: string[]; groups: string[]; permissions: string[] }): Promise<Person[]> {
      if (asked.users.length + asked.groups.length + asked.permissions.length === 0) return [];
      const held = (key: string) => sql<SqlBool>`(permission_groups.permissions -> ${key} ->> 'on') = 'true'`;
      const memberOf = sql<string[]>`coalesce((select array_agg(group_members.group_id order by group_members.group_id)
        from group_members join groups on groups.id = group_members.group_id and groups.deleted_at is null
        where group_members.email = lower(users.email) and group_members.group_id = any(${asked.groups}::text[])), '{}')`;
      const rows = await db
        .selectFrom('users')
        .innerJoin('permissionGroups', 'permissionGroups.id', 'users.permissionGroupId')
        .leftJoin('settings', (join) => join.onRef('settings.googleId', '=', 'users.googleId').on('settings.key', '=', 'language'))
        .select(['users.googleId', 'users.email', 'users.name', 'users.active', 'permissionGroups.permissions', 'settings.value as language', memberOf.as('inGroups')])
        .where((where) =>
          where.or([
            ...(asked.users.length ? [where('users.googleId', 'in', asked.users)] : []),
            ...(asked.groups.length ? [sql<SqlBool>`(users.active and cardinality(${memberOf}) > 0)`] : []),
            ...asked.permissions.map((key) => sql<SqlBool>`(${held(key)} and users.active)`),
          ]),
        )
        .orderBy('users.googleId')
        .execute();
      const people: Person[] = rows.map((row) => {
        const permissions = row.permissions as unknown as Record<string, { on?: unknown } | undefined>;
        return {
          id: row.googleId,
          email: row.email,
          name: row.name,
          language: row.language === 'en' ? 'en' : 'nl',
          groups: row.active ? row.inGroups : [],
          permissions: row.active ? asked.permissions.filter((key) => permissions[key]?.on === true) : [],
        };
      });
      if (asked.groups.length) {
        // Members who have not signed in yet: only their address, read in Dutch.
        const pending = await db
          .selectFrom('groupMembers')
          .innerJoin('groups', 'groups.id', 'groupMembers.groupId')
          .select(['groupMembers.email', sql<string[]>`array_agg(group_members.group_id order by group_members.group_id)`.as('inGroups')])
          .where('groupMembers.groupId', 'in', asked.groups)
          .where('groups.deletedAt', 'is', null)
          .where(sql<SqlBool>`not exists (select 1 from users where lower(users.email) = group_members.email)`)
          .groupBy('groupMembers.email')
          .orderBy('groupMembers.email')
          .execute();
        for (const member of pending) people.push({ id: null, email: member.email, name: '', language: 'nl', groups: member.inGroups, permissions: [] });
      }
      return people;
    },

    async user(googleId: string): Promise<{ googleId: string; email: string; name: string } | undefined> {
      return db.selectFrom('users').select(['googleId', 'email', 'name']).where('googleId', '=', googleId).executeTakeFirst();
    },

    /** Whether a User is switched off in Admin (FR-PL-17): then they do not sign in, nor renew a session. */
    async deactivated(googleId: string): Promise<boolean> {
      const row = await db.selectFrom('users').select('deactivatedAt').where('googleId', '=', googleId).executeTakeFirst();
      return Boolean(row?.deactivatedAt);
    },

    /** A one-time code for the client, valid for one minute, with what goes into the first Access Token. */
    async createCode(code: { clientId: string; redirectUri: string; codeChallenge: string; claims: TokenSubject }): Promise<string> {
      const value = randomToken();
      await db
        .insertInto('authorizationCodes')
        .values({
          codeHash: hash(value),
          clientId: code.clientId,
          redirectUri: code.redirectUri,
          codeChallenge: code.codeChallenge,
          googleId: code.claims.sub,
          claims: JSON.stringify(code.claims),
          expiresAt: inSeconds(60),
        })
        .execute();
      return value;
    },

    /** Takes a code, once. */
    async takeCode(value: string) {
      const code = await db.deleteFrom('authorizationCodes').where('codeHash', '=', hash(value)).returningAll().executeTakeFirst();
      if (!code || code.expiresAt < now()) {
        return undefined;
      }
      return code;
    },

    /** Starts a session and returns its first Refresh Token. */
    async startSession(session: { googleId: string; clientId: string; lifetimeSeconds: number }): Promise<{ session: Session; refreshToken: string }> {
      const started = await db
        .insertInto('sessions')
        .values({ googleId: session.googleId, clientId: session.clientId, expiresAt: inSeconds(session.lifetimeSeconds) })
        .returning(['id', 'googleId', 'clientId', 'expiresAt'])
        .executeTakeFirstOrThrow();
      const refreshToken = await this.addRefreshToken(started.id);
      return { session: started, refreshToken };
    },

    async addRefreshToken(sessionId: string): Promise<string> {
      const value = randomToken();
      await db.insertInto('refreshTokens').values({ tokenHash: hash(value), sessionId }).execute();
      return value;
    },

    /**
     * Checks a Refresh Token, which works once (TR-PF-25), without using it yet: the checks at
     * Workspace come first, so a short outage at Google never costs a client its token. A token
     * that was used before has been copied, so the whole session ends; except within a few
     * seconds of its first use, when two tabs of the same browser renewed at the same moment.
     */
    async checkRefreshToken(value: string, clientId: string): Promise<Session | RefreshRefusal> {
      const found = await db
        .selectFrom('refreshTokens')
        .innerJoin('sessions', 'sessions.id', 'refreshTokens.sessionId')
        .select(['sessions.id', 'sessions.googleId', 'sessions.clientId', 'sessions.expiresAt', 'sessions.endedAt', 'refreshTokens.usedAt'])
        .where('refreshTokens.tokenHash', '=', hash(value))
        .executeTakeFirst();
      if (!found) {
        return 'unknown';
      }
      if (found.clientId !== clientId) {
        return 'other-client';
      }
      if (found.endedAt) {
        return 'ended';
      }
      if (found.expiresAt < now()) {
        return 'expired';
      }
      if (found.usedAt) {
        if (now().getTime() - found.usedAt.getTime() < 30_000) {
          return 'used-just-now';
        }
        await this.endSession(found.id, 'refresh-token-reused');
        return 'reused';
      }
      return { id: found.id, googleId: found.googleId, clientId: found.clientId, expiresAt: found.expiresAt };
    },

    /** Uses a checked Refresh Token; false when another request used it in the meantime. */
    async consumeRefreshToken(value: string): Promise<boolean> {
      const marked = await db
        .updateTable('refreshTokens')
        .set({ usedAt: now() })
        .where('tokenHash', '=', hash(value))
        .where('usedAt', 'is', null)
        .executeTakeFirst();
      return marked.numUpdatedRows > 0n;
    },

    /** Moves the end of a session that is renewed as it is used (Claude: 30 days from now). */
    async extendSession(sessionId: string, lifetimeSeconds: number): Promise<void> {
      await db.updateTable('sessions').set({ expiresAt: inSeconds(lifetimeSeconds) }).where('id', '=', sessionId).execute();
    },

    async endSession(sessionId: string, reason: string): Promise<void> {
      await db.updateTable('sessions').set({ endedAt: now(), endReason: reason }).where('id', '=', sessionId).where('endedAt', 'is', null).execute();
    },

    /** Ends every session of a User at once, such as when the account is suspended (TR-PF-26). */
    async endSessionsOf(googleId: string, reason: string): Promise<void> {
      await db.updateTable('sessions').set({ endedAt: now(), endReason: reason }).where('googleId', '=', googleId).where('endedAt', 'is', null).execute();
    },

    /** Ends the session a Refresh Token belongs to (logging out). Unknown tokens are ignored. */
    async endSessionOf(refreshToken: string, reason: string): Promise<void> {
      const found = await db.selectFrom('refreshTokens').select('sessionId').where('tokenHash', '=', hash(refreshToken)).executeTakeFirst();
      if (found) {
        await this.endSession(found.sessionId, reason);
      }
    },

    /** The settings of a User, as keys and values (DEC-UX-96). */
    async settings(googleId: string): Promise<Record<string, unknown>> {
      const rows = await db.selectFrom('settings').select(['key', 'value']).where('googleId', '=', googleId).orderBy('key').execute();
      return Object.fromEntries(rows.map((row) => [row.key, row.value]));
    },

    async saveSetting(googleId: string, key: string, value: unknown): Promise<void> {
      await db
        .insertInto('settings')
        .values({ googleId, key, value: JSON.stringify(value) })
        .onConflict((conflict) => conflict.columns(['googleId', 'key']).doUpdateSet({ value: JSON.stringify(value), updatedAt: now() }))
        .execute();
    },

    async removeSetting(googleId: string, key: string): Promise<void> {
      await db.deleteFrom('settings').where('googleId', '=', googleId).where('key', '=', key).execute();
    },
  };
}

export type Store = ReturnType<typeof createStore>;
