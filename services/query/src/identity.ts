/** identity did not tell how the User stands to a Group; query answers 503 rather than guess. */
export class IdentityUnavailable extends Error {}

/**
 * How the User stands to a Group, as identity tells it from their own Access Token (DEC-UX-462): whether they are in it,
 * and whether they manage it, being in the Group that manages it, as Groups tags it "You manage it" (FR-UM-18).
 */
export interface GroupStanding {
  id: string;
  name: string;
  isMember: boolean;
  manages: boolean;
}

/** One Group as the User stands to it; undefined when there is no such Group. */
export type GroupOf = (groupId: string, authorization: string) => Promise<GroupStanding | undefined>;

/**
 * A Group from `GET /groups/{id}` of identity, asked with the Access Token of the User, as catalogue asks it for What
 * members get (TR-PL-25): for Runnable by on a Group they manage without being in it (DEC-UX-462).
 */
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
    const { group } = (await response.json()) as { group: { id: string; name: string; isMember: boolean; managedBy: { isMember: boolean } } };
    return { id: group.id, name: group.name, isMember: group.isMember === true, manages: group.managedBy?.isMember === true };
  };
}
