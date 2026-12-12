import type { Permissions } from '@datahub/contracts';
import type { IdTokenSource } from '@datahub/google';
import type { People, Person } from './notifications.js';

/** A Group kept in Data Hub (DEC-UM-10), as identity tells it (TR-CO-03); it has no address. */
export interface Group {
  id: string;
  /** The address of a Google group an older Collection kept as its Owner Unit; null for a Group of Data Hub. */
  email?: string | null;
  name: string;
}

/** What catalogue asks identity, always with the Access Token of the User. */
export interface Identity {
  /** The Groups the User is in right now, from `GET /me/groups`, without those they only manage. */
  groups(authorization: string): Promise<Group[]>;
  /** Every Group, from `GET /groups`, for who makes Collections for any Group (FR-CO-35). */
  domainGroups(authorization: string): Promise<Group[]>;
}

/** identity did not tell the groups of the User; catalogue answers 503 rather than guess. */
export class IdentityUnavailable extends Error {}

export function createIdentity(baseUrl: string, request: typeof fetch = fetch): Identity {
  async function groups(path: string, authorization: string): Promise<(Group & { isMember?: boolean })[]> {
    let response: Response;
    try {
      response = await request(new URL(path, baseUrl), { headers: { authorization }, signal: AbortSignal.timeout(10_000) });
    } catch (error) {
      throw new IdentityUnavailable('identity did not answer', { cause: error });
    }
    if (!response.ok) {
      throw new IdentityUnavailable(`identity answered ${response.status} for ${path}`);
    }
    const body = (await response.json()) as { groups?: (Group & { isMember?: boolean })[] };
    return body.groups ?? [];
  }

  return {
    groups: async (authorization) =>
      (await groups('/me/groups', authorization)).filter((group) => group.isMember !== false).map((group) => ({ id: group.id, name: group.name, email: null })),
    domainGroups: async (authorization) => (await groups('/groups', authorization)).map((group) => ({ id: group.id, name: group.name, email: null })),
  };
}

/**
 * Sends identity the Owner Units of the Collections, so that each Google group among them becomes a Group of Data
 * Hub once (FR-UM-20, TR-UM-04), as catalogue, with a Google ID token for identity's address. It repeats at every start.
 */
export function createGroupMoves(baseUrl: string, idToken: IdTokenSource, request: typeof fetch = fetch) {
  return async (owners: { id: string; name: string }[]): Promise<string[]> => {
    const response = await request(new URL('/internal/groups/move', baseUrl), {
      method: 'POST',
      headers: { authorization: `Bearer ${await idToken(baseUrl)}`, 'content-type': 'application/json' },
      body: JSON.stringify({ groups: owners }),
      signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok) throw new IdentityUnavailable(`identity answered ${response.status} for /internal/groups/move`);
    return ((await response.json()) as { moved: string[] }).moved;
  };
}

/**
 * Who catalogue notifies, as identity knows them from their last sign-in (DEC-LN-07): the Users asked for, the
 * members of the Groups asked for, and the Users whose Permission group has the Permissions asked for on, each with
 * which of those they have (TR-PL-08). Asked as catalogue, with a Google ID token for identity's address.
 */
export function createPeople(baseUrl: string, idToken: IdTokenSource, request: typeof fetch = fetch): People {
  return {
    async find(asked) {
      if (asked.users.length + asked.groups.length + asked.permissions.length === 0) return [];
      let response: Response;
      try {
        response = await request(new URL('/internal/people', baseUrl), {
          method: 'POST',
          headers: { authorization: `Bearer ${await idToken(baseUrl)}`, 'content-type': 'application/json' },
          body: JSON.stringify(asked),
          signal: AbortSignal.timeout(10_000),
        });
      } catch (error) {
        throw new IdentityUnavailable('identity did not answer', { cause: error });
      }
      if (!response.ok) {
        throw new IdentityUnavailable(`identity answered ${response.status} for /internal/people`);
      }
      return ((await response.json()) as { people: Person[] }).people;
    },
  };
}

/** One User as identity knows them now, for Test from one User (FR-PL-29, DEC-PL-35). */
export interface TestUser {
  id: string;
  name: string;
  /** False once their account is no longer active: then no Group and no Permission. */
  active: boolean;
  /** The Groups of Data Hub they are in, as their next Access Token carries them. */
  groups: string[];
  /** The Permissions their Permission group has on. */
  permissions: string[];
}

/** One User by their fixed Google ID; undefined when Data Hub does not know them. */
export type TestUsers = (userId: string) => Promise<TestUser | undefined>;

/**
 * Who a User of Test is: their Groups and Permissions now, so that Test runs as them (DEC-PL-35). Asked as catalogue,
 * with a Google ID token for identity's address; catalogue shows only those of their Groups that hold a Clearance.
 */
export function createTestUsers(baseUrl: string, idToken: IdTokenSource, request: typeof fetch = fetch): TestUsers {
  return async (userId) => {
    let response: Response;
    try {
      response = await request(new URL('/internal/users/test', baseUrl), {
        method: 'POST',
        headers: { authorization: `Bearer ${await idToken(baseUrl)}`, 'content-type': 'application/json' },
        body: JSON.stringify({ user: userId }),
        signal: AbortSignal.timeout(10_000),
      });
    } catch (error) {
      throw new IdentityUnavailable('identity did not answer', { cause: error });
    }
    if (response.status === 404) return undefined;
    if (!response.ok) throw new IdentityUnavailable(`identity answered ${response.status} for /internal/users/test`);
    return ((await response.json()) as { user: TestUser }).user;
  };
}

/** Someone who joined or left a Group, as identity keeps it in the log of the Group (FR-PL-30). */
export interface Movement {
  group: string;
  at: string;
  kind: 'joined' | 'left';
  /** Their fixed Google ID and name once they signed in, else null and their address. */
  person: { id: string | null; name: string };
  /** Who added them or took them off; null for Data Hub itself. */
  by: string | null;
}

/** Who joined or left the Groups asked since a moment, and how many Users came into All Users per day. */
export type Movements = (asked: { groups: string[]; since: Date; allUsers: boolean }) => Promise<{ movements: Movement[]; newUsers: { day: string; count: number }[] }>;

/** The movements in Groups, asked as catalogue with a Google ID token for identity's address (FR-PL-30, DEC-PL-30). */
export function createMovements(baseUrl: string, idToken: IdTokenSource, request: typeof fetch = fetch): Movements {
  return async (asked) => {
    let response: Response;
    try {
      response = await request(new URL('/internal/groups/movements', baseUrl), {
        method: 'POST',
        headers: { authorization: `Bearer ${await idToken(baseUrl)}`, 'content-type': 'application/json' },
        body: JSON.stringify({ groups: asked.groups, since: asked.since.toISOString(), allUsers: asked.allUsers }),
        signal: AbortSignal.timeout(10_000),
      });
    } catch (error) {
      throw new IdentityUnavailable('identity did not answer', { cause: error });
    }
    if (!response.ok) throw new IdentityUnavailable(`identity answered ${response.status} for /internal/groups/movements`);
    return (await response.json()) as Awaited<ReturnType<Movements>>;
  };
}

/** One member of a Group as Runnable by works out what they get (FR-SR-84): who they are, their Groups and Permissions. */
export interface GroupRunner {
  /** Their fixed Google ID once they signed in, else null. */
  id: string | null;
  /** Their name once they signed in, else their address. */
  name: string;
  /** The Groups of Data Hub they are in, as their next Access Token carries them. */
  groups: string[];
  /** The Permissions of their Permission group, complete; the default Permission group for who did not sign in yet. */
  permissions: Permissions;
}

/** A Group and its members now; undefined when there is no such Group. */
export type GroupRunners = (groupId: string) => Promise<{ id: string; name: string; members: GroupRunner[] } | undefined>;

/**
 * The members of a Group with their Groups and Permissions, for Runnable by (FR-SR-84, TR-SR-64). Asked as catalogue,
 * with a Google ID token for identity's address; members whose account is no longer active are left out.
 */
export function createGroupRunners(baseUrl: string, idToken: IdTokenSource, request: typeof fetch = fetch): GroupRunners {
  return async (groupId) => {
    let response: Response;
    try {
      response = await request(new URL('/internal/groups/runners', baseUrl), {
        method: 'POST',
        headers: { authorization: `Bearer ${await idToken(baseUrl)}`, 'content-type': 'application/json' },
        body: JSON.stringify({ group: groupId }),
        signal: AbortSignal.timeout(10_000),
      });
    } catch (error) {
      throw new IdentityUnavailable('identity did not answer', { cause: error });
    }
    if (response.status === 404) return undefined;
    if (!response.ok) throw new IdentityUnavailable(`identity answered ${response.status} for /internal/groups/runners`);
    return ((await response.json()) as { group: Awaited<ReturnType<GroupRunners>> }).group;
  };
}

/** How the User stands to a Group, as identity tells it from their own Access Token (FR-PL-34, TR-PL-25). */
export interface GroupStanding {
  id: string;
  name: string;
  /** The User is in it. */
  isMember: boolean;
  /** The User changes it: they are in the Group that manages it, or change every Group (`groups.all.manage`). */
  mayChange: boolean;
  /** The Group that manages it, the Group itself included. */
  managedBy: { id: string; name: string };
  /** The other Groups it manages. */
  manages: { id: string; name: string }[];
}

/** One Group as the User stands to it; undefined when there is no such Group. */
export type GroupOf = (groupId: string, authorization: string) => Promise<GroupStanding | undefined>;

/** A Group from `GET /groups/{id}` of identity, asked with the Access Token of the User (FR-PL-34). */
export function createGroupOf(baseUrl: string, request: typeof fetch = fetch): GroupOf {
  return async (groupId, authorization) => {
    let response: Response;
    try {
      response = await request(new URL(`/groups/${encodeURIComponent(groupId)}`, baseUrl), { headers: { authorization }, signal: AbortSignal.timeout(10_000) });
    } catch (error) {
      throw new IdentityUnavailable('identity did not answer', { cause: error });
    }
    if (response.status === 404) return undefined;
    if (!response.ok) throw new IdentityUnavailable(`identity answered ${response.status} for /groups/{id}`);
    const { group } = (await response.json()) as { group: GroupStanding };
    return { id: group.id, name: group.name, isMember: group.isMember, mayChange: group.mayChange, managedBy: { id: group.managedBy.id, name: group.managedBy.name }, manages: group.manages ?? [] };
  };
}

/** A colleague by their address, with their Groups and Permissions now (FR-PL-34). */
export interface PersonRunner {
  email: string;
  /** Their fixed Google ID once they signed in, else null. */
  id: string | null;
  /** Their name once they signed in, else their address. */
  name: string;
  signedIn: boolean;
  /** False once their account is no longer active, or they are switched off in Admin: then no Group and no Permission. */
  active: boolean;
  groups: string[];
  /** The Permissions of their Permission group, complete; the default Permission group for who did not sign in yet. */
  permissions: Permissions;
}

/** Colleagues by their address, in the order asked. */
export type PeopleRunners = (emails: readonly string[]) => Promise<PersonRunner[]>;

/**
 * Colleagues by their address with their Groups and Permissions, for what a Group changes for them (FR-PL-34, TR-PL-25).
 * Asked as catalogue, with a Google ID token for identity's address.
 */
export function createPeopleRunners(baseUrl: string, idToken: IdTokenSource, request: typeof fetch = fetch): PeopleRunners {
  return async (emails) => {
    let response: Response;
    try {
      response = await request(new URL('/internal/people/runners', baseUrl), {
        method: 'POST',
        headers: { authorization: `Bearer ${await idToken(baseUrl)}`, 'content-type': 'application/json' },
        body: JSON.stringify({ emails }),
        signal: AbortSignal.timeout(10_000),
      });
    } catch (error) {
      throw new IdentityUnavailable('identity did not answer', { cause: error });
    }
    if (!response.ok) throw new IdentityUnavailable(`identity answered ${response.status} for /internal/people/runners`);
    return ((await response.json()) as { people: PersonRunner[] }).people;
  };
}
