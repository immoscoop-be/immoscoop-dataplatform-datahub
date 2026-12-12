import { z } from 'zod';

/**
 * The Permissions of Data Hub (DEC-PL-01, FR-PL-05, TR-PL-03): what a User may do, held by their
 * Permission group. A Permission is yes or no, or always on; its values say how far it goes, each of a
 * kind a Parameter has. Every service, the web app and the MCP server read the keys and values from here.
 */

/** The part of Data Hub a Permission belongs to, in the order of the rail (DEC-UX-186). */
export type PermissionPart = 'collections' | 'groups' | 'query' | 'lenses' | 'eda' | 'messages' | 'claude' | 'excel' | 'admin';

/** The kind of one value of a Permission: those of a Parameter (DEC-UX-71). */
export type ValueSpec =
  | { kind: 'number'; unit: 'MB' | 'GB' | 'keys' | 'days'; min: number; max: number; empty?: true }
  | { kind: 'choice'; options: readonly string[] }
  | { kind: 'several'; options: readonly string[] }
  | { kind: 'yesno' }
  | { kind: 'text'; max: number };

interface PermissionSpec {
  /** Its name, in English: names are never translated (DEC-DH-65). */
  name: string;
  part: PermissionPart;
  /** Always on: it has no yes or no, only its values. */
  always?: true;
  values: Readonly<Record<string, ValueSpec>>;
}

const REACH = { kind: 'choice', options: ['theirs', 'every'] } as const;

export const PERMISSIONS = {
  'catalogue.see': { name: 'What they see', part: 'collections', always: true, values: { see: { kind: 'choice', options: ['theirs', 'public', 'all'] } } },
  'collections.make': { name: 'Make a Collection', part: 'collections', values: { ownerUnit: { kind: 'choice', options: ['theirs', 'any'] } } },
  'collections.manage': { name: 'Manage Collections', part: 'collections', values: { reach: REACH } },
  // Who sees a Collection, its Clearances and Classifications (DEC-PL-27): it takes effect with Clearance (DEC-PL-25).
  'clearances.manage': { name: 'Manage Clearances', part: 'collections', values: { reach: REACH } },
  'resources.assign': { name: 'Manage Resources', part: 'collections', values: {} },
  // Taking a Resource out of its Collection (DEC-PL-08): for their Owner Units only while it is not published.
  'resources.remove': { name: 'Remove Resources from a Collection', part: 'collections', values: { reach: REACH } },
  'resources.describe': {
    name: 'Describe Resources',
    part: 'collections',
    values: {
      reach: REACH,
      attributes: { kind: 'several', options: ['description', 'behaviour', 'pitfalls', 'availableSince', 'gaps', 'keyFields', 'entityMapping'] },
    },
  },
  'resources.publish': { name: 'Publish Resources', part: 'collections', values: {} },
  'resources.deprecate': { name: 'Deprecate Resources', part: 'collections', values: { reach: REACH } },
  // Groups kept in Data Hub (DEC-UX-201): a Group they manage, a User changes anyway.
  'groups.manage': { name: 'Make groups', part: 'groups', values: {} },
  'groups.all.manage': { name: 'Manage every group', part: 'groups', values: {} },
  'resources.preview': { name: 'Preview a Resource', part: 'query', values: {} },
  'queries.make': { name: 'Make and run queries', part: 'query', values: {} },
  // A power user also reads the tables Data Hub knows that are no Resource, and starts a query from SQL (DEC-PL-09, FR-SR-56).
  'queries.outside': { name: 'Query tables outside Data Hub', part: 'query', values: {} },
  'runs.ranges': {
    name: 'How much a run may read',
    part: 'query',
    always: true,
    values: {
      freeMb: { kind: 'number', unit: 'MB', min: 1, max: 1_000_000 },
      approveGb: { kind: 'number', unit: 'GB', min: 0.1, max: 10_000 },
      // Above that: a Request to the Data Team, it cannot run, or they approve it themselves, without a limit (DEC-PL-12).
      above: { kind: 'choice', options: ['request', 'refuse', 'approve'] },
    },
  },
  'queries.seeOthers': { name: 'See the queries of others', part: 'query', values: { reach: REACH } },
  'requests.decide': { name: 'Decide on Requests', part: 'query', values: {} },
  'lenses.make': { name: 'Make Lenses', part: 'lenses', values: {} },
  'lenses.manage': { name: 'Manage Lenses', part: 'lenses', values: { reach: REACH } },
  // The EDA, first for the Data Admins only (DEC-ED-25, DEC-PL-10).
  'eda.use': { name: 'Explore Resources', part: 'eda', values: {} },
  'messages.write': { name: 'Write Messages', part: 'messages', values: { kinds: { kind: 'several', options: ['question', 'remark', 'signal'] } } },
  'messages.reply': { name: 'Reply to the Messages of others', part: 'messages', values: { reach: REACH } },
  'messages.close': { name: 'Close and reopen the Messages of others', part: 'messages', values: { reach: REACH } },
  'messages.dataTeam': { name: 'Get the Messages for the Data Team', part: 'messages', values: {} },
  'claude.use': {
    name: 'Work with Data Hub in Claude',
    part: 'claude',
    values: {
      writes: { kind: 'several', options: ['descriptions', 'messages', 'deprecations', 'changesSeen'] },
      note: { kind: 'text', max: 1000 },
    },
  },
  'claude.results': { name: 'How a result reaches Claude', part: 'claude', always: true, values: { show: { kind: 'choice', options: ['claude', 'card', 'none'] } } },
  'excel.keys': {
    name: 'Use Excel keys',
    part: 'excel',
    values: { most: { kind: 'number', unit: 'keys', min: 1, max: 100, empty: true }, lifetimeDays: { kind: 'number', unit: 'days', min: 1, max: 3650 } },
  },
  'admin.open': { name: 'Open Admin', part: 'admin', values: { tools: { kind: 'several', options: ['webhooks', 'excelKeys', 'users', 'permissionGroups', 'withdrawn'] } } },
} as const satisfies Record<string, PermissionSpec>;

export type PermissionKey = keyof typeof PERMISSIONS;
export const PERMISSION_KEYS = Object.keys(PERMISSIONS) as PermissionKey[];

/** One value of a Permission: a number (or null for no limit), an option, several options, yes or no, or a text. */
export type PermissionValue = number | string | string[] | boolean | null;

/** A Permission as a Permission group holds it: yes or no, and its values, kept also while it is no. */
export interface PermissionSetting {
  on: boolean;
  values: Record<string, PermissionValue>;
}

/** The Permissions of a Permission group, or of a User through it, by key. */
export type Permissions = Record<PermissionKey, PermissionSetting>;

/** The Permission groups to start with (DEC-PL-07). */
export type StartingGroup = 'admin' | 'businessAnalyst' | 'lensUser';

const RANGES = { freeMb: 100, approveGb: 1, above: 'request' };
const ALL_ATTRIBUTES = [...PERMISSIONS['resources.describe'].values.attributes.options];
const ALL_KINDS = [...PERMISSIONS['messages.write'].values.kinds.options];
const ALL_WRITES = [...PERMISSIONS['claude.use'].values.writes.options];
const ALL_TOOLS = [...PERMISSIONS['admin.open'].values.tools.options];
const EXCEL = { most: null, lifetimeDays: 365 };

const on = (values: Record<string, PermissionValue> = {}): PermissionSetting => ({ on: true, values });
const off = (values: Record<string, PermissionValue> = {}): PermissionSetting => ({ on: false, values });

/** Admin: the Data Admins of today, every Permission at its widest, locked (DEC-UX-188). */
const ADMIN: Permissions = {
  'catalogue.see': on({ see: 'all' }),
  'collections.make': on({ ownerUnit: 'any' }),
  'collections.manage': on({ reach: 'every' }),
  'clearances.manage': on({ reach: 'every' }),
  'resources.assign': on(),
  'resources.remove': on({ reach: 'every' }),
  'resources.describe': on({ reach: 'every', attributes: ALL_ATTRIBUTES }),
  'resources.publish': on(),
  'resources.deprecate': on({ reach: 'every' }),
  'groups.manage': on(),
  'groups.all.manage': on(),
  'resources.preview': on(),
  'queries.make': on(),
  'queries.outside': on(),
  // A Data Admin runs freely up to 1 GB (DEC-PL-13), and above it approves the run themselves, without a limit, after
  // its warning (DEC-PL-12).
  'runs.ranges': on({ ...RANGES, freeMb: 1000, above: 'approve' }),
  'queries.seeOthers': on({ reach: 'every' }),
  'requests.decide': on(),
  'lenses.make': on(),
  'lenses.manage': on({ reach: 'every' }),
  'eda.use': on(),
  'messages.write': on({ kinds: ALL_KINDS }),
  'messages.reply': on({ reach: 'every' }),
  'messages.close': on({ reach: 'every' }),
  'messages.dataTeam': on(),
  'claude.use': on({ writes: ALL_WRITES, note: '' }),
  'claude.results': on({ show: 'claude' }),
  'excel.keys': on(EXCEL),
  'admin.open': on({ tools: ALL_TOOLS }),
};

/** Business analyst: what every User who is not of the Data Team could do before Permission groups. */
const BUSINESS_ANALYST: Permissions = {
  'catalogue.see': on({ see: 'public' }),
  'collections.make': on({ ownerUnit: 'theirs' }),
  'collections.manage': on({ reach: 'theirs' }),
  'clearances.manage': on({ reach: 'theirs' }),
  'resources.assign': off(),
  'resources.remove': on({ reach: 'theirs' }),
  'resources.describe': on({ reach: 'theirs', attributes: ALL_ATTRIBUTES.filter((attribute) => attribute !== 'entityMapping') }),
  'resources.publish': on(),
  'resources.deprecate': on({ reach: 'theirs' }),
  'groups.manage': on(),
  'groups.all.manage': off(),
  'resources.preview': on(),
  'queries.make': on(),
  'queries.outside': off(),
  'runs.ranges': on(RANGES),
  'queries.seeOthers': on({ reach: 'theirs' }),
  'requests.decide': off(),
  'lenses.make': on(),
  'lenses.manage': on({ reach: 'theirs' }),
  'eda.use': off(),
  'messages.write': on({ kinds: ALL_KINDS }),
  'messages.reply': on({ reach: 'every' }),
  'messages.close': on({ reach: 'theirs' }),
  'messages.dataTeam': off(),
  'claude.use': on({ writes: ALL_WRITES, note: '' }),
  'claude.results': on({ show: 'claude' }),
  'excel.keys': on(EXCEL),
  'admin.open': off({ tools: [] }),
};

/** Lens user: only Lenses; results of Claude in a card only (DEC-PL-07); the default for new Users. */
const LENS_USER: Permissions = {
  'catalogue.see': on({ see: 'public' }),
  'collections.make': off({ ownerUnit: 'theirs' }),
  'collections.manage': off({ reach: 'theirs' }),
  'clearances.manage': off({ reach: 'theirs' }),
  'resources.assign': off(),
  'resources.remove': off({ reach: 'theirs' }),
  'resources.describe': off({ reach: 'theirs', attributes: [] }),
  'resources.publish': off(),
  'resources.deprecate': off({ reach: 'theirs' }),
  'groups.manage': off(),
  'groups.all.manage': off(),
  'resources.preview': off(),
  'queries.make': off(),
  'queries.outside': off(),
  'runs.ranges': on(RANGES),
  'queries.seeOthers': off({ reach: 'theirs' }),
  'requests.decide': off(),
  'lenses.make': off(),
  'lenses.manage': off({ reach: 'theirs' }),
  'eda.use': off(),
  'messages.write': on({ kinds: ['question', 'signal'] }),
  'messages.reply': off({ reach: 'theirs' }),
  'messages.close': off({ reach: 'theirs' }),
  'messages.dataTeam': off(),
  'claude.use': on({ writes: ['messages'], note: '' }),
  'claude.results': on({ show: 'card' }),
  'excel.keys': on(EXCEL),
  'admin.open': off({ tools: [] }),
};

/** Every Permission no: where a new Permission group can start, and what fills a key a group lacks. */
export const NO_PERMISSIONS: Permissions = Object.fromEntries(
  PERMISSION_KEYS.map((key) => [key, { on: 'always' in PERMISSIONS[key], values: structuredClone(LENS_USER[key].values) }]),
) as Permissions;
// What a User sees, and how a result reaches Claude, are always on; without a group's word, the narrowest.
NO_PERMISSIONS['catalogue.see'].values = { see: 'theirs' };
NO_PERMISSIONS['claude.results'].values = { show: 'none' };
NO_PERMISSIONS['messages.write'].values = { kinds: [] };
NO_PERMISSIONS['claude.use'].values = { writes: [], note: '' };

export const STARTING_GROUPS: Readonly<Record<StartingGroup, { name: string; sentence: string; permissions: Permissions }>> = {
  admin: { name: 'Admin', sentence: 'Everything, Admin included', permissions: ADMIN },
  businessAnalyst: {
    name: 'Business analyst',
    sentence: 'Queries, Lenses and their own Collections; Claude reads the rows',
    permissions: BUSINESS_ANALYST,
  },
  lensUser: { name: 'Lens user', sentence: 'Finds and runs Lenses; results of Claude in a card only', permissions: LENS_USER },
};

/** The Permissions of a starting group, a copy that can be changed. */
export function startingPermissions(group: StartingGroup): Permissions {
  return structuredClone(STARTING_GROUPS[group].permissions);
}

const valueSchema = (spec: ValueSpec): z.ZodType<PermissionValue> => {
  switch (spec.kind) {
    case 'number': {
      const number = z.number().min(spec.min).max(spec.max);
      return spec.empty ? number.nullable() : number;
    }
    case 'choice':
      return z.enum(spec.options as [string, ...string[]]);
    case 'several':
      return z.array(z.enum(spec.options as [string, ...string[]])).transform((list) => [...new Set(list)]);
    case 'yesno':
      return z.boolean();
    case 'text':
      return z.string().max(spec.max);
  }
};

const settingSchema = (key: PermissionKey) => {
  const spec: PermissionSpec = PERMISSIONS[key];
  return z
    .object({
      on: spec.always ? z.literal(true) : z.boolean(),
      values: z.object(Object.fromEntries(Object.entries(spec.values).map(([name, value]) => [name, valueSchema(value)]))).strict(),
    })
    .strict();
};

/** The Permissions of a Permission group as identity accepts them: every key, every value of its kind. */
export const permissionsSchema = z
  .object(Object.fromEntries(PERMISSION_KEYS.map((key) => [key, settingSchema(key)])) as Record<PermissionKey, ReturnType<typeof settingSchema>>)
  .strict() as unknown as z.ZodType<Permissions>;

/**
 * Permissions as they come, from a token or an older group: every key Data Hub knows, a key that is
 * missing or wrong filled with no, so that a Permission added later is never granted by accident.
 */
export function completePermissions(given: unknown): Permissions {
  const source = given && typeof given === 'object' ? (given as Record<string, unknown>) : {};
  const result = structuredClone(NO_PERMISSIONS);
  for (const key of PERMISSION_KEYS) {
    const parsed = settingSchema(key).safeParse(source[key]);
    if (parsed.success) result[key] = parsed.data as PermissionSetting;
  }
  return result;
}

/** Whether a User may do what a Permission allows: always for one always on. */
export function can(permissions: Permissions, key: PermissionKey): boolean {
  return 'always' in PERMISSIONS[key] || permissions[key]?.on === true;
}

/** A value of a Permission. */
export function permissionValue(permissions: Permissions, key: PermissionKey, name: string): PermissionValue | undefined {
  return permissions[key]?.values[name];
}

/** How far a Permission reaches, when it is yes: their Owner Units, or every asset; null when it is no. */
export function reach(permissions: Permissions, key: PermissionKey): 'theirs' | 'every' | null {
  if (!can(permissions, key)) return null;
  return permissionValue(permissions, key, 'reach') === 'every' ? 'every' : 'theirs';
}

/** Whether a Permission is yes and one of its several choices holds an option. */
export function canWith(permissions: Permissions, key: PermissionKey, name: string, option: string): boolean {
  const value = permissionValue(permissions, key, name);
  return can(permissions, key) && Array.isArray(value) && value.includes(option);
}

/** The Permission that makes a Data Admin, of the Data Team: who holds it holds `.datateam` too (DEC-PL-17). */
export const DATA_TEAM_PERMISSION: PermissionKey = 'resources.assign';

/** A User as their Access Token tells them: the Google IDs of their groups, and their Permissions. */
export interface Member {
  groups: readonly string[];
  permissions: Permissions;
}

/**
 * Whether a User is in the Owner Unit of a Collection, or in the Data Team: whom `.owner` and `.datateam` reach
 * (DEC-PL-17). They see the Preview of its Resources on the whole table, every field as it is (DEC-SR-60). Without a
 * Collection, only the Data Team.
 */
export function ownerUnitOrDataTeam(member: Member, ownerUnit: string | null | undefined): boolean {
  return can(member.permissions, DATA_TEAM_PERMISSION) || (typeof ownerUnit === 'string' && ownerUnit.length > 0 && member.groups.includes(ownerUnit));
}

/**
 * Whether a User explores a Resource of a Collection with this Owner Unit: runs its EDA-Probes, on the whole table as it
 * is, and reads what they found (DEC-SR-60). It takes `eda.use`, the gate of the EDA while it is tried (DEC-PL-10,
 * DEC-ED-25), and being in its Owner Unit or the Data Team.
 */
export function explores(member: Member, ownerUnit: string | null | undefined): boolean {
  return can(member.permissions, 'eda.use') && ownerUnitOrDataTeam(member, ownerUnit);
}

/** What a User sees of the catalogue (DEC-PL-02). */
export function sees(permissions: Permissions): 'theirs' | 'public' | 'all' {
  const see = permissionValue(permissions, 'catalogue.see', 'see');
  return see === 'all' || see === 'public' ? see : 'theirs';
}

/** What happens above the ranges: a Request when the value is missing or unknown. */
function aboveOf(value: unknown): 'request' | 'refuse' | 'approve' {
  return value === 'refuse' || value === 'approve' ? value : 'request';
}

/**
 * The ranges of one run of a User, in bytes (DEC-SR-29): free up to, approved up to, and what happens above: a Request
 * to the Data Team, it cannot run, or the User approves it too, without a limit (DEC-PL-12).
 */
export function rangesOf(permissions: Permissions): { approve: number; request: number; above: 'request' | 'refuse' | 'approve' } {
  const free = Number(permissionValue(permissions, 'runs.ranges', 'freeMb') ?? RANGES.freeMb);
  const approve = Number(permissionValue(permissions, 'runs.ranges', 'approveGb') ?? RANGES.approveGb);
  return {
    approve: Math.round(free * 1_000_000),
    request: Math.max(Math.round(approve * 1_000_000_000), Math.round(free * 1_000_000)),
    above: aboveOf(permissionValue(permissions, 'runs.ranges', 'above')),
  };
}
