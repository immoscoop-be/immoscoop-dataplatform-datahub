import { z } from 'zod';
import { answer, attempt, firstSentence, levelName, plain, refusal } from './answers.js';
import { rangesOf } from '@datahub/contracts';
import type { FieldOfType, ModelType, TypeField } from '@datahub/contracts/model-types';
import { dateFieldOf, reliableSinceSchema } from '@datahub/contracts/reliable';
import { APP_ONLY, bytes, type Context, READ, SHARE, SHOWS, WRITE } from './context.js';
import { pages, Refused } from './datahub.js';
import { collectionIcon } from './icons.js';
import { CARD_RULE, cardAnswer, notInClaude, runShape, shapeOf, shapeText } from './results.js';
import { type SummaryFacts, summaryParts, summaryText } from './summary.js';
import type { Journey } from '@datahub/contracts/journey';
import { checklist, type JourneyResource, journeyTools } from './journey.js';
import { noteLine, noteTools } from './notes.js';
import type { Note } from '@datahub/contracts/notes';
import type { LockReason } from '@datahub/contracts/hidden-fields';
import { forClaude, lockWords, seesHidden, type Visibility, visibilityOf, visibleCount } from './hidden.js';

/** A Resource as a Collection lists it. */
interface Item {
  id: string;
  key: string;
  displayName: string;
  level: number;
  published: boolean;
  deprecated: boolean;
  withdrawn: boolean;
  description?: string;
}

interface Collection {
  id: string;
  name: string;
  /** The name of its icon in Phosphor, such as `coins` (DEC-CO-19). */
  icon: string | null;
  visibility: 'private' | 'public';
  canManage: boolean;
  ownerUnit: { id: string; name: string };
  resources: Item[];
}

/** A field, and for the Owner Unit and the Data Team whether colleagues see it (TR-SR-54). */
interface Field extends Visibility {
  name: string;
  dataType: string | null;
  description: string;
  businessDescription: string;
}

interface Detail extends Item {
  description: string;
  collectionId: string | null;
  fields: Field[];
  card: Record<string, unknown>;
  /** Who may hide its fields from colleagues: its Owner Unit and the Data Team (FR-RC-55). */
  canHideFields?: boolean;
  deprecation: { at: string; by: string; reason: string; insteadOf: { id: string; displayName: string } | null } | null;
  /** The descriptions from dbt reported as wrong, while the Data Team decides or once it accepted: no field for the table (FR-CV-17). */
  reports?: { field: string | null; state: 'waiting' | 'accepted' }[];
  [key: string]: unknown;
}

const id = z.string().min(1).describe('The ID of the Resource, from list_resources or search.');
/** How many of each a search gives Claude: the best few, not every match (FR-CL-42). */
const SEARCH_RESOURCES = 8;
const SEARCH_LENSES = 5;
const SEARCH_COLLECTIONS = 5;
const WINDOWS = [1, 4, 12] as const;
const window = z
  .union([z.literal(1), z.literal(4), z.literal(12)])
  .optional()
  .describe('How many of its newest partitions a Preview reads: 1, 4 or 12 (DEC-SR-39). 4 when not given.');
const values = z
  .record(z.string(), z.string())
  .optional()
  .describe('The value to filter on, by field, from the choices the Preview offers: its first cluster column and its Key Fields that are text or yes/no.');

/**
 * The tools around Resources (see docs/requirements/functional/17-claude.md, Resources through the MCP): those that
 * write, Preview or publish only when the Permissions of the User allow it (TR-PL-09).
 */
export function resourceTools(context: Context): void {
  const { server, hub, user, permits } = context;
  // The ranges of one run of this User, from their Permission group (runs.ranges, DEC-SR-29).
  const free = bytes(rangesOf(user.permissions).approve);
  const large = bytes(rangesOf(user.permissions).request);
  const enc = encodeURIComponent;

  /** The state of a Resource in one line, for a list (FR-CL-05). */
  const stateOf = (item: Item) => ({
    id: item.id,
    displayName: item.displayName,
    level: levelName(item.level),
    ...(item.published ? {} : { published: false }),
    ...(item.deprecated ? { deprecated: true } : {}),
    ...(item.withdrawn ? { withdrawn: true } : {}),
    ...(item.description ? { description: firstSentence(item.description) } : {}),
    page: hub.page(pages.resource(item.id)),
  });

  server.registerTool(
    'list_resources',
    {
      title: 'List the Resources you see',
      description:
        'Every Resource the User sees, by Collection, with its Level and whether it is deprecated; for its Owner Unit and the Data Team also those not published or withdrawn. Needs no words, unlike search. Narrow it to one Collection to get the first sentence of each description too.',
      inputSchema: { collection: z.string().optional().describe('The ID of one Collection, to list only its Resources.') },
      annotations: READ,
    },
    ({ collection }) =>
      attempt(async () => {
        if (collection) {
          const [found, { resources }] = await Promise.all([
            hub.get<Collection>('catalogue', `/collections/${enc(collection)}`),
            hub.get<{ resources: Item[] }>('catalogue', `/collections/${enc(collection)}/resources`),
          ]);
          return answer({
            collections: [{ id: found.id, name: found.name, owner: found.ownerUnit.name, page: hub.page(pages.collection(found.id)), resources: resources.map(stateOf) }],
          });
        }
        const { collections } = await hub.get<{ collections: Collection[] }>('catalogue', '/collections');
        return answer(
          {
            collections: collections.map((found) => ({
              id: found.id,
              name: found.name,
              owner: found.ownerUnit.name,
              visibility: found.visibility,
              page: hub.page(pages.collection(found.id)),
              resources: found.resources.map(stateOf),
            })),
          },
          'Every Resource you may see, by Collection. Name the Level of a Resource when you use it.',
        );
      }),
  );

  server.registerTool(
    'search',
    {
      title: 'Search Data Hub',
      description:
        'The Resources and Lenses the User sees that best share words with a question, in Dutch or English: at most 8 Resources and 5 Lenses, each with its Level and the first sentence of its description, and the Collections that match. Read the one you need with get_resource. For everything the User sees, use list_resources.',
      inputSchema: { question: z.string().min(1).max(500).describe('The question or the words to search for.') },
      annotations: READ,
    },
    ({ question }) =>
      attempt(async () => {
        const asked = enc(question);
        const [found, lenses] = await Promise.all([
          hub.get<{ collections: { id: string; name: unknown; description: unknown; resources: number; shared?: number }[]; resources: { id: string; displayName: unknown; description: unknown; collectionName: string; level: number; shared?: number }[] }>(
            'catalogue',
            `/search?question=${asked}`,
          ),
          hub.get<{ lenses: { id: string; name: string; question: string; shows: string; level: number | null; state: string }[] }>('query', `/lenses/search?question=${asked}`).catch(() => ({ lenses: [] })),
        ]);
        // The best few, without those that share far fewer words than the best one: a word in common is no match (FR-CL-42).
        const best = Math.max(0, ...found.resources.map((item) => item.shared ?? 0));
        const near = (shared: number | undefined) => best < 2 || (shared ?? 0) * 2 >= best;
        const sentence = (text: unknown) => firstSentence(plain(text));
        return answer({
          resources: found.resources
            .filter((item) => near(item.shared))
            .slice(0, SEARCH_RESOURCES)
            .map((item) => ({
              id: item.id,
              displayName: plain(item.displayName),
              description: sentence(item.description),
              collection: item.collectionName,
              level: levelName(item.level),
              page: hub.page(pages.resource(item.id)),
            })),
          collections: found.collections.slice(0, SEARCH_COLLECTIONS).map((item) => ({ id: item.id, name: plain(item.name), description: sentence(item.description), resources: item.resources, page: hub.page(pages.collection(item.id)) })),
          lenses: lenses.lenses.slice(0, SEARCH_LENSES).map((item) => ({ id: item.id, name: item.name, question: item.question, shows: item.shows, state: item.state, page: hub.page(pages.lens(item.id)) })),
        });
      }),
  );

  /** A Resource as Claude and the MCP App read it: its card, its size, its Collection and what the User may do with it. */
  async function readResource(resourceId: string) {
    const resource = forClaude((await hub.get<{ resource: Detail }>('catalogue', `/resources/${enc(resourceId)}`)).resource);
    const [storage, collection] = await Promise.all([
      hub
        .get<{ storage: Record<string, unknown> | null }>('query', `/resources/${enc(resourceId)}/storage`)
        .then((body) => (body.storage ? { ...body.storage, size: bytes(body.storage.bytes as number) } : null))
        .catch(() => null),
      resource.collectionId ? hub.get<Collection>('catalogue', `/collections/${enc(resource.collectionId)}`).catch(() => null) : Promise.resolve(null),
    ]);
    // Its icon goes with the card, as the MCP App loads nothing from outside (DEC-UX-164).
    const icon = collection ? await collectionIcon(collection.icon) : '';
    // The Date Field Reliable Since is read on: the one chosen, else the one its table type gives (FR-RC-32).
    const details = (resource.details ?? null) as { modelType?: ModelType | null; typeFields?: TypeField[] } | null;
    const dateField = dateFieldOf(
      typeof resource.card.dateField === 'string' ? resource.card.dateField : null,
      details?.modelType ?? null,
      details?.typeFields ?? [],
      resource.fields as FieldOfType[],
    );
    return {
      ...resource,
      dateField,
      levelName: levelName(resource.level),
      storage,
      collection: collection ? { id: collection.id, name: collection.name, icon, owner: collection.ownerUnit.name, visibility: collection.visibility } : null,
      // Who may change it, and who may publish it: its Owner Unit, as far as their Permission group lets them (FR-SR-16, FR-PL-14).
      mayChange: collection?.canManage ?? false,
      mayPublish: permits.publish && collection !== null && user.groups.includes(collection.ownerUnit.id),
      page: hub.page(pages.resource(resource.id)),
      journey: resource.journey as Journey,
    };
  }

  /**
   * A Resource as querying needs it, next to its Summary (FR-CL-42): who it is, its Level and state, and its fields one line
   * each, the Business Description of a field, else its description from dbt.
   */
  function leanOf(resource: Awaited<ReturnType<typeof readResource>>) {
    const raw = resource as unknown as Record<string, unknown>;
    const details = (raw.details ?? null) as { partition?: { field: string } | null; clusterBy?: string[] } | null;
    const partition = details?.partition?.field ?? null;
    const clusterBy = details?.clusterBy ?? [];
    const leftOut = (raw.leftOut ?? []) as { name: string }[];
    // For the Owner Unit and the Data Team, which fields colleagues do not see, and which they always see (TR-SR-54).
    const sees = seesHidden(resource);
    return {
      id: resource.id,
      key: resource.key,
      fullName: raw.fullName as string | undefined,
      displayName: resource.displayName,
      levelName: resource.levelName,
      published: resource.published,
      deprecated: resource.deprecated,
      deprecation: resource.deprecation,
      collection: resource.collection ? { id: resource.collection.id, name: resource.collection.name, owner: resource.collection.owner } : null,
      fields: resource.fields.map((field) => {
        const cluster = clusterBy.indexOf(field.name);
        return {
          name: field.name,
          type: field.dataType,
          ...(field.name === partition ? { role: 'partition' } : cluster >= 0 ? { role: `cluster ${cluster + 1}` } : {}),
          description: field.businessDescription || field.description,
          ...visibilityOf(field, sees),
        };
      }),
      ...visibleCount(resource),
      ...(leftOut.length ? { leftOut: leftOut.filter((field) => !field.name.includes('.')).map((field) => field.name) } : {}),
      // Its Notes in force, one line each with their Note Code, to read before querying it (FR-RC-47).
      notes: (Array.isArray(resource.card.notes) ? (resource.card.notes as Note[]) : []).map(noteLine),
      size: resource.storage?.size ?? null,
      // Whether the User may change or publish it, so that Claude knows what to offer (FR-CL-07).
      mayChange: resource.mayChange,
      mayPublish: resource.mayPublish,
      page: resource.page,
    };
  }

  /**
   * A Resource as the work of an Owner needs it (FR-CL-42): the card as data, with the texts as they are now to pass as
   * before, without what has a tool of its own (the Owner Journey) or serves only the web app (the icon, the mappings).
   */
  function cardOf(resource: Awaited<ReturnType<typeof readResource>>) {
    const raw = resource as unknown as Record<string, unknown>;
    const rest = Object.fromEntries(Object.entries(raw).filter(([key]) => !['journey', 'typeState', 'exposures', 'nodeId'].includes(key)));
    const details = (raw.details ?? null) as Record<string, unknown> | null;
    const changed = (raw.descriptionChanges ?? []) as { field: string | null; at: string }[];
    return {
      ...rest,
      collection: resource.collection ? { id: resource.collection.id, name: resource.collection.name, owner: resource.collection.owner, visibility: resource.collection.visibility } : null,
      details: details ? Object.fromEntries(Object.entries(details).filter(([key]) => key !== 'mappings')) : null,
      descriptionChanges: changed.map(({ field, at }) => ({ field, at })),
    };
  }

  /** What Claude says first about a Resource: its Level, and a deprecation with what to use instead (FR-CL-05). */
  function stateNote(resource: Awaited<ReturnType<typeof readResource>>): string {
    const parts = [`${resource.displayName} is at ${resource.levelName}.`];
    if (resource.deprecated && resource.deprecation) {
      parts.push(
        `It is deprecated: ${resource.deprecation.reason}${resource.deprecation.insteadOf ? ` Use ${resource.deprecation.insteadOf.displayName} instead (${hub.page(pages.resource(resource.deprecation.insteadOf.id))}).` : ''}`,
      );
    }
    if (!resource.published) parts.push('It is not published: only its Owner Unit and the Data Team see it.');
    if (resource.withdrawn) parts.push('It is withdrawn: dbt no longer exposes it.');
    // A description from dbt reported as wrong: say so when you use it (FR-CV-17).
    for (const report of resource.reports ?? []) {
      const which = report.field ? `The description from dbt of the field ${report.field}` : 'Its description from dbt';
      parts.push(`${which} is reported as wrong; ${report.state === 'accepted' ? 'the Data Team will correct it in dbt' : 'the Data Team is looking at it'}. Say so when you use it.`);
    }
    return parts.join(' ');
  }

  /**
   * The Summary of a Resource, as text for Claude and as its parts for the MCP App (FR-CL-25, FR-CL-26): from the card
   * and what it takes besides, the threads, the Log and what it joins, each of which may be missing.
   */
  async function summaryOf(resource: Awaited<ReturnType<typeof readResource>>) {
    const [threads, log, related] = await Promise.all([
      hub.get<{ messages: SummaryFacts['threads'] }>('catalogue', `/messages/on/resource/${enc(resource.id)}`).then((body) => body.messages).catch(() => []),
      hub.get<{ entries: SummaryFacts['log'] }>('catalogue', `/resources/${enc(resource.id)}/log`).then((body) => body.entries).catch(() => []),
      hub.get<{ related: SummaryFacts['related'] }>('catalogue', `/resources/${enc(resource.id)}/related`).then((body) => body.related).catch(() => []),
    ]);
    const facts: SummaryFacts = {
      ...(resource as unknown as SummaryFacts),
      levelName: resource.levelName,
      page: resource.page,
      collection: resource.collection ? { name: resource.collection.name, owner: resource.collection.owner } : null,
      storage: resource.storage as SummaryFacts['storage'],
      threads,
      log,
      related,
    };
    return { text: summaryText(facts), parts: summaryParts(facts) };
  }

  server.registerTool(
    'get_resource',
    {
      title: 'Read a Resource',
      description:
        'The Summary of a Resource, the general instruction on it, first: everything Data Hub knows about it in the order to read it, each part with its weight (Read first, Before you query, When interpreting results, Context), among them the Q&A of its Owner and the Data Team. Then its fields, one line each: name, type, partition or cluster column, and its description. Its Notes in force are in the Summary, one line each with their Note Code: read them before you query, and read one in full with get_note. Read it before you query the Resource, and follow its weights. With describe true, for the work of an Owner, also the Resource Card as data: the texts as they are now, to pass as before, its Notes in force, and the description from dbt next to the Business Description of every field. For its Owner Unit and the Data Team, a field colleagues do not see carries hidden, with who hid it and when, and one that cannot be hidden carries locked, with why; visibleToColleagues counts the fields colleagues see. Never tell a colleague about fields they do not see.',
      inputSchema: {
        id,
        describe: z.boolean().optional().describe('True when you will change what Data Hub keeps about it: adds the Resource Card as data.'),
      },
      annotations: READ,
    },
    ({ id: resourceId, describe }) =>
      attempt(async () => {
        const resource = await readResource(resourceId);
        const summary = await summaryOf(resource);
        // The Summary first, as Markdown, so that Claude reads it as written (FR-CL-25, DEC-CL-16); then what querying needs,
        // or with describe the card as data for the work of an Owner (FR-CL-42).
        const data = describe ? cardOf(resource) : leanOf(resource);
        return {
          content: [{ type: 'text', text: `${stateNote(resource)}\n\n${summary.text}` }, { type: 'text', text: JSON.stringify(data) }],
          structuredContent: { summary: summary.text, ...data },
        };
      }),
  );

  server.registerTool(
    'show_resource',
    {
      title: 'Show a Resource',
      description:
        'Shows the Resource to the User in the conversation, as a window that opens on its Summary, with its Columns, when they ask to see it. You get the same as from get_resource: the Summary first, read it and follow its weights, then the Resource Card as data.',
      inputSchema: { id },
      annotations: READ,
      _meta: SHOWS,
    },
    ({ id: resourceId }) =>
      attempt(async () => {
        const resource = await readResource(resourceId);
        const summary = await summaryOf(resource);
        // Claude reads the Summary first, as from get_resource; the MCP App draws its parts (FR-CL-26, DEC-CL-16).
        return {
          content: [
            { type: 'text', text: `${stateNote(resource)} The Resource is shown to the User in the conversation, on its Summary.\n\n${summary.text}` },
            { type: 'text', text: JSON.stringify(resource) },
          ],
          structuredContent: { summary: summary.text, view: 'resource', parts: summary.parts, resource },
        };
      }),
  );

  server.registerTool(
    'get_resource_lineage',
    {
      title: 'Where a Resource comes from',
      description: 'The models up- and downstream of a Resource, with their layers and projects, and which of them are Resources the User sees.',
      inputSchema: { id },
      annotations: READ,
    },
    ({ id: resourceId }) => attempt(async () => answer({ ...(await hub.get<Record<string, unknown>>('catalogue', `/resources/${enc(resourceId)}/lineage`)), page: hub.page(pages.resource(resourceId)) })),
  );

  server.registerTool(
    'get_related_resources',
    {
      title: 'What a Resource joins with',
      description: 'For each mapped field of a Resource, the other Resources the User sees that carry the same identity, with the field that carries it: what to join on.',
      inputSchema: { id },
      annotations: READ,
    },
    ({ id: resourceId }) =>
      attempt(async () => {
        const { related } = await hub.get<{ related: { resources: { level: number }[] }[] }>('catalogue', `/resources/${enc(resourceId)}/related`);
        return answer({ related: related.map((mapping) => ({ ...mapping, resources: mapping.resources.map((other) => ({ ...other, level: levelName(other.level) })) })) });
      }),
  );

  server.registerTool(
    'get_resource_log',
    {
      title: 'What happened to a Resource',
      description: 'The Log of a Resource, newest first: its changes, Level, Publication, deprecation and Messages.',
      inputSchema: { id },
      annotations: READ,
    },
    ({ id: resourceId }) => attempt(async () => answer(await hub.get<Record<string, unknown>>('catalogue', `/resources/${enc(resourceId)}/log`))),
  );

  // The queries of others on a Resource, for a User whose Permission group lets them see those (queries.seeOthers).
  if (permits.queriesOnResource) {
    server.registerTool(
      'get_resource_queries',
      {
        title: 'The queries on a Resource',
        description: 'The queries and Lenses that read a Resource in the last month, with who ran them, as far as the User may see the queries of others.',
        inputSchema: { id },
        annotations: READ,
      },
      ({ id: resourceId }) => attempt(async () => answer(await hub.get<Record<string, unknown>>('query', `/resources/${enc(resourceId)}/queries`))),
    );
  }

  // What changes about a Resource is shown to the User first and written once they agree; `before` is what
  // Claude showed, so a change by a colleague meanwhile is not overwritten unseen (FR-CL-10, EC-CL-03).
  const card = {
    businessDescription: z.string().max(4000).optional().describe('The Business Description of the table, next to the one from dbt, in Markdown.'),
    intendedUse: z.string().max(2000).optional().describe('What it is meant for, in Markdown (FR-RC-23).'),
    pitfalls: z
      .string()
      .max(4000)
      .optional()
      .describe(
        'Its pitfalls, one text in Markdown (DEC-RC-45): where it trips people up when they read it without knowing, each a way it is misread and what to do instead, such as a list. A pitfall stays true even when every row is right; what holds for some rows or fields only is a Note, written with add_note. An empty text removes them.',
      ),
    reliableSince: reliableSinceSchema
      .nullable()
      .optional()
      .describe(
        'Reliable since: from which day the whole table can be relied on, read on its Date Field: {"from":"day","day":"YYYY-MM-DD","why":"why not earlier"}, or {"from":"firstRow"} when it can be relied on as far back as it goes; null clears it. Never set it without the Owner choosing one of the two.',
      ),
    dateField: z
      .string()
      .min(1)
      .nullable()
      .optional()
      .describe('The Date Field Reliable since is read on: one of its fields of type DATE, DATETIME or TIMESTAMP; null takes the one its table type gives (dateField.typeField of get_resource).'),
    keyFields: z.array(z.string()).max(50).optional().describe('The few fields a colleague starts from; its Preview offers those that are text or yes/no, and no identifier, to filter on.'),
  };
  const CARD_NAMES: Record<keyof typeof card, string> = {
    businessDescription: 'the Business Description',
    intendedUse: 'intended use',
    pitfalls: 'the pitfalls',
    reliableSince: 'Reliable since',
    dateField: 'its Date Field',
    keyFields: 'key fields',
  };
  /**
   * A value of the card as it is compared with what Claude showed: Reliable Since without who set it and when, and
   * From its first row with no day nor why, as the catalogue compares it (FR-RC-31).
   */
  const comparable = (key: string, value: unknown): unknown => {
    if (key !== 'reliableSince' || value === null || typeof value !== 'object') return value ?? null;
    const given = value as { from?: unknown; day?: unknown; why?: unknown };
    return given.from === 'firstRow' ? { from: 'firstRow', day: null, why: '' } : { from: given.from, day: given.day ?? null, why: typeof given.why === 'string' ? given.why.trim() : '' };
  };
  const RELIABLE =
    'Reliable since is the day from which the whole table can be relied on, read on its Date Field, with why not earlier; or from its first row. The Date Field comes from its table type: happened at of an event, occurred at of a fact, the period of an aggregate, created at or updated at of a state; another one is unusual, so say so. Show what the data says, ask the Owner for one of the two answers, and never set it by default.';
  // Only the parts of the card the Permission group lets Claude write for the User (claude.use, resources.describe).
  const writable = Object.fromEntries(permits.card.map((key) => [key, card[key]])) as typeof card;

  if (permits.card.length > 0) {
    server.registerTool(
      'update_resource_card',
      {
        title: 'Describe a Resource',
        description: `Writes what Data Hub keeps about a Resource the User may describe: ${permits.card.map((key) => CARD_NAMES[key]).join(', ')}. Write it in English, whatever language the User speaks (FR-CL-43). Read the Resource with get_resource and describe true for the values as they are. Show the User what you will write first, and call this only once they agree. Pass in before the values you showed as they were.${permits.card.includes('reliableSince') ? ` ${RELIABLE}` : ''}`,
        inputSchema: {
          id,
          ...writable,
          before: z.record(z.string(), z.unknown()).optional().describe('The values as you showed them to the User, by the same names, before the change.'),
        },
        annotations: WRITE,
      },
      ({ id: resourceId, before, ...changes }) =>
        attempt(async () => {
          const given = Object.fromEntries(Object.entries(changes).filter(([, value]) => value !== undefined));
          if (Object.keys(given).length === 0) return refusal('Name at least one thing to change.');
          if (before) {
            const { resource } = await hub.get<{ resource: Detail }>('catalogue', `/resources/${enc(resourceId)}`);
            const now = (key: string) => resource.card[key];
            // Only what this tool writes is compared: Notes have tools of their own (DEC-RC-41).
            const moved = Object.entries(before).filter(([key, value]) => key in writable && JSON.stringify(comparable(key, now(key))) !== JSON.stringify(comparable(key, value)));
            if (moved.length > 0) {
              return refusal(
                `Changed since you showed it, by someone else: ${moved.map(([key]) => `${key} is now ${JSON.stringify(now(key) ?? null)}`).join('; ')}. Show the User the new text, and ask again before you write.`,
              );
            }
          }
          const { resource } = await hub.send<{ resource: Detail }>('catalogue', 'PATCH', `/resources/${enc(resourceId)}`, given);
          return answer({ changed: Object.keys(given), card: resource.card, page: hub.page(pages.resource(resourceId)) }, 'Written.');
        }),
    );
  }

  // The Notes of a Resource, one at a time: listed and read by whoever sees it, written for its Owner Unit and the Data Team (DEC-RC-41).
  noteTools(context);

  // The Business Descriptions of fields, and whether colleagues see them, for who may write either (FR-RC-16, FR-RC-62).
  const mayHideAny = permits.card.includes('keyFields');
  if (permits.fields || mayHideAny) {
    server.registerTool(
      'describe_fields',
      {
        title: 'Describe the fields of a Resource',
        description: [
          'Writes the Business Description of fields of a Resource the User may describe, next to their description from dbt, in English (FR-CL-43); an empty text removes one. Read the Resource with get_resource and describe true for the descriptions as they are. Show the User what you will write first, and call this only once they agree. Pass in before the texts you showed as they were.',
          'For its Owner Unit and the Data Team, hidden true hides a field from every colleague outside them, and hidden false shows it again (FR-RC-55). Propose to hide a field only with why, such as a field empty in every row or a technical one, and never one get_resource marks locked: what the Resource stands on stays visible. A Key Field is hidden only with dropKeyFields, which takes it out of the Key Fields as well: say so to the User first.',
        ].join(' '),
        inputSchema: {
          id,
          fields: z
            .array(
              z.object({
                name: z.string(),
                businessDescription: z.string().max(2000).optional(),
                hidden: z.boolean().optional().describe('True hides the field from colleagues, false shows it again; left out, it stays as it is.'),
              }),
            )
            .min(1)
            .max(1000),
          dropKeyFields: z.boolean().optional().describe('True when a Key Field is hidden, which then stops being one.'),
          before: z
            .array(z.object({ name: z.string(), businessDescription: z.string().optional(), hidden: z.boolean().optional() }))
            .optional()
            .describe('The Business Descriptions, and whether each was hidden, as you showed them, before the change.'),
        },
        annotations: WRITE,
      },
      ({ id: resourceId, fields, dropKeyFields, before }) =>
        attempt(async () => {
          const texts = fields.filter((field): field is typeof field & { businessDescription: string } => field.businessDescription !== undefined);
          const visibility = fields.filter((field) => field.hidden !== undefined);
          if (texts.length + visibility.length === 0) return refusal('Give each field a businessDescription, hidden, or both.');
          if (texts.length > 0 && !permits.fields) return refusal('Your Permission group does not let you write the descriptions of fields.');
          const needsRead = !!before || visibility.length > 0;
          const resource = needsRead ? (await hub.get<{ resource: Detail }>('catalogue', `/resources/${enc(resourceId)}`)).resource : null;
          if (resource && visibility.length > 0 && !(resource.canHideFields === true && seesHidden(resource))) {
            return refusal('Your Permission group does not let you hide the fields of this Resource from colleagues.');
          }
          if (before && resource) {
            const now = new Map(resource.fields.map((field) => [field.name, field]));
            const moved = before.filter(
              (field) =>
                (field.businessDescription !== undefined && (now.get(field.name)?.businessDescription ?? '') !== field.businessDescription) ||
                (field.hidden !== undefined && !!now.get(field.name)?.hidden !== field.hidden),
            );
            if (moved.length > 0) {
              const words = (name: string) => {
                const field = now.get(name);
                return `${name} is now ${JSON.stringify(field?.businessDescription ?? '')}${field ? `, ${field.hidden ? 'hidden from' : 'visible to'} colleagues` : ''}`;
              };
              return refusal(`Changed since you showed it, by someone else: ${moved.map((field) => words(field.name)).join('; ')}. Show the User what it is now, and ask again before you write.`);
            }
          }
          if (texts.length > 0) {
            await hub.send('catalogue', 'PUT', `/resources/${enc(resourceId)}/fields`, { fields: texts.map(({ name, businessDescription }) => ({ name, businessDescription })) });
          }
          const hide = visibility.filter((field) => field.hidden).map((field) => field.name);
          const show = visibility.filter((field) => !field.hidden).map((field) => field.name);
          const written = { described: texts.map((field) => field.name), hidden: [] as string[], shown: [] as string[], page: hub.page(pages.resource(resourceId)) };
          if (hide.length + show.length > 0) {
            try {
              await hub.send('catalogue', 'PUT', `/resources/${enc(resourceId)}/hidden-fields`, { hide, show, ...(dropKeyFields ? { dropKeyFields: true } : {}) });
              Object.assign(written, { hidden: hide, shown: show });
            } catch (error) {
              // Nothing of the visibility is written when one field cannot be hidden: say which and why (DEC-RC-47).
              if (!(error instanceof Refused) || error.code !== 'locked') throw error;
              const locked = (error.body.fields ?? []) as { field: string; locked: LockReason[] }[];
              const why = locked.map((one) => `${one.field} (${one.locked.map(lockWords).join(', ')})`).join('; ');
              return answer(
                { ...written, notHidden: locked.map((one) => one.field) },
                `${texts.length > 0 ? 'The descriptions are written. ' : ''}Nothing was hidden or shown: always visible, ${why}.${locked.some((one) => one.locked.every((lock) => lock.reason === 'keyField')) ? ' A Key Field is hidden only with dropKeyFields, which takes it out of the Key Fields: ask the User first.' : ''}`,
              );
            }
          }
          return answer(written, 'Written.');
        }),
    );
  }

  if (permits.changesSeen) {
    server.registerTool(
      'mark_changes_seen',
      {
        title: 'Mark the changes of a Resource seen',
        description: 'Marks the changes since the last Confirmation of a Resource the User may describe seen. Ask the User first.',
        inputSchema: { id },
        annotations: WRITE,
      },
      ({ id: resourceId }) =>
        attempt(async () => {
          await hub.send('catalogue', 'POST', `/resources/${enc(resourceId)}/changes/seen`);
          return answer({ seen: true, page: hub.page(pages.resource(resourceId)) }, 'The changes are marked seen.');
        }),
    );
  }

  if (permits.deprecate) {
    server.registerTool(
      'deprecate_resource',
      {
        title: 'Deprecate a Resource',
        description:
          'Marks a published Resource the User may deprecate deprecated: everyone who sees it is told why, and what to use instead. It still works. Show the User the reason first, and call this only once they agree.',
        inputSchema: {
          id,
          reason: z.string().min(1).max(500).describe('Why its use is discouraged, in the words of the User.'),
          insteadOf: z.string().optional().describe('The ID of the Resource to use instead, if any.'),
        },
        annotations: SHARE,
      },
      ({ id: resourceId, reason, insteadOf }) =>
        attempt(async () => {
          await hub.send('catalogue', 'PUT', `/resources/${enc(resourceId)}/deprecation`, { reason, insteadOf: insteadOf ?? null });
          return answer({ deprecated: true, page: hub.page(pages.resource(resourceId)) }, 'It is deprecated now; everyone who sees it is told.');
        }),
    );

    server.registerTool(
      'undeprecate_resource',
      {
        title: 'Take a deprecation away',
        description: 'Takes the deprecation of a Resource the User may deprecate away. Ask the User first.',
        inputSchema: { id },
        annotations: SHARE,
      },
      ({ id: resourceId }) =>
        attempt(async () => {
          await hub.send('catalogue', 'DELETE', `/resources/${enc(resourceId)}/deprecation`);
          return answer({ deprecated: false, page: hub.page(pages.resource(resourceId)) }, 'The deprecation is taken away.');
        }),
    );
  }

  // Publishing cannot be undone, so only the User publishes, in the MCP App (FR-CL-12, DEC-CL-07).
  if (permits.publish) {
    server.registerTool(
      'publish_resource',
      {
        title: 'Open the publication of a Resource',
        description:
          'Opens the publication of a Resource for the User, in the conversation: who will see it, what Data Hub checked, the whole card read back, and the declaration. Only the User publishes, by ticking the declaration there: you cannot. Call guide_owner_journey first, and this only once it says the Resource is ready; only for a member of its Owner Unit (mayPublish). For anyone else, say who publishes it.',
        inputSchema: { id },
        annotations: READ,
        _meta: SHOWS,
      },
      ({ id: resourceId }) =>
        attempt(async () => {
          const resource = await readResource(resourceId);
          // The one rule of Data Hub: Described, and every step required to publish done (DEC-MR-15).
          const checks = checklist(resource.journey);
          const ready = resource.level >= 2 && checks.ready;
          const note = resource.published
            ? `${resource.displayName} is published already; a Publication cannot be undone.`
            : !resource.mayPublish
              ? `Only a member of the Owner Unit of ${resource.collection?.name ?? 'its Collection'}${resource.collection ? `, ${resource.collection.owner},` : ''} publishes it. Say so to the User, and offer a Message on the Resource.`
              : resource.level < 2
                ? `It cannot be published yet: it is at ${resource.levelName}, and is published from 2 · Described, once dbt describes the table and at least one field.`
                : !ready
                  ? `It is not ready to publish: still open, ${checks.open.map((step) => `${step.name} (${step.what})`).join('; ')}. Do not ask the User to publish: take them through these steps with guide_owner_journey first (DEC-CL-17).`
                  : `The publication is shown to the User, with the whole card read back. Only they can publish it, by ticking the declaration in the window; you cannot. If they see no window, they publish it on its page: ${resource.page}`;
          // The pitfalls read back as one text, the Notes in force one line each, with their Note Code (DEC-RC-45).
          const pitfalls = typeof resource.card.pitfalls === 'string' ? resource.card.pitfalls : '';
          const notes = (Array.isArray(resource.card.notes) ? (resource.card.notes as Note[]) : []).map(noteLine);
          return answer({ view: 'publish', resource, ready, checks, readBack: { pitfalls, notes } }, note);
        }),
    );

    server.registerTool(
      'confirm_publication',
      {
        title: 'Publish and confirm',
        description: 'The button of the User in the publication: publishes the Resource and confirms it. Only the MCP App calls this.',
        inputSchema: { id, declaration: z.string().max(500).optional().describe('The declaration the User ticked, as the window showed it.') },
        annotations: SHARE,
        _meta: APP_ONLY,
      },
      ({ id: resourceId, declaration }) =>
        attempt(async () => {
          await hub.send('catalogue', 'POST', `/resources/${enc(resourceId)}/publication`, declaration ? { declaration } : {});
          const resource = await readResource(resourceId);
          return answer({ view: 'publish', resource, ready: true }, `Published by the User: ${resource.displayName} is now at ${resource.levelName}. Call guide_owner_journey for what comes after.`);
        }),
    );
  }

  // The Owner Journey (OP-CL-12, DEC-CL-17): it reads the Resource as the other tools do.
  journeyTools(context, (resourceId) => readResource(resourceId) as Promise<JourneyResource>, context.environment);

  if (permits.preview) previewTools();

  /**
   * A Preview in the conversation: up to 100 MB it runs, above only the User approves or sends a Request (FR-CL-09).
   * Its result reaches Claude as the Permission group of the User says (FR-CL-28): in Claude, its rows and choices; in a
   * card only, its head, while the MCP App reads its rows and choices through tools only it calls; not in Claude, the
   * link to the Resource in Data Hub.
   */
  function previewTools(): void {
    const card = permits.results === 'card';
    const NARROWER = 'a narrower window or a choice';

    if (permits.results === 'none') {
      server.registerTool(
        'preview_resource',
        {
          title: 'Preview a Resource',
          description: 'The link to a Resource in Data Hub, where the User previews it: their Permission group does not show results in Claude.',
          inputSchema: { id, window, values },
          annotations: READ,
        },
        ({ id: resourceId }) =>
          attempt(async () => {
            const { resource } = await hub.get<{ resource: Detail }>('catalogue', `/resources/${enc(resourceId)}`);
            const shown = { id: resource.id, displayName: resource.displayName, levelName: levelName(resource.level) };
            return notInClaude(`The Preview of ${shown.displayName} (${shown.levelName})`, { resource: shown, page: hub.page(pages.resource(resource.id)) });
          }),
      );
      return;
    }

    interface PreviewArgs {
      id: string;
      window?: (typeof WINDOWS)[number] | undefined;
      values?: Record<string, string> | undefined;
    }

    async function preview({ id: resourceId, window: size = 4, values: chosen = {} }: PreviewArgs, approve: boolean) {
      const path = `/resources/${enc(resourceId)}/preview`;
      const body = { window: size, values: chosen };
      // In a card only, the values of its choices are no head for Claude: the MCP App reads them itself.
      const [{ resource }, choices, checked] = await Promise.all([
        hub.get<{ resource: Detail }>('catalogue', `/resources/${enc(resourceId)}`),
        card ? Promise.resolve(null) : hub.send<Record<string, unknown>>('query', 'POST', `${path}/choices`, { window: size }),
        hub.send<{ preflight: Preflight; request: { state: string } | null }>('query', 'POST', `${path}/preflight`, body),
      ]);
      // The Collection of the Resource, with its icon, for the head of the Preview (DEC-UX-164).
      const collection = resource.collectionId ? await hub.get<Collection>('catalogue', `/collections/${enc(resource.collectionId)}`).catch(() => null) : null;
      const head = {
        view: 'preview',
        collection: collection ? { name: collection.name, icon: await collectionIcon(collection.icon) } : null,
        resource: { id: resource.id, displayName: resource.displayName, level: resource.level, levelName: levelName(resource.level), page: hub.page(pages.resource(resource.id)) },
        window: size,
        values: chosen,
        choices,
        preflight: checked.preflight,
        reads: bytes(checked.preflight.bytes),
        request: checked.request,
      };
      const range = checked.preflight.range;
      const big = tooLarge(checked.preflight, NARROWER);
      if (!checked.preflight.runnable) return { ...head, outcome: 'blocked' as const, ...(big ? { problem: big.forUser } : {}) };
      if (range !== 'free' && !approve) {
        return { ...head, outcome: range === 'request' && checked.request?.state !== 'accepted' ? ('request' as const) : ('approve' as const) };
      }
      try {
        const ran = await hub.send<{ run: Record<string, unknown>; page: Record<string, unknown> }>('query', 'POST', `${path}/runs`, { ...body, approve });
        return { ...head, outcome: 'ran' as const, run: ran.run, page: ran.page };
      } catch (error) {
        if (error instanceof Refused && (error.status === 409 || error.status === 422)) return { ...head, outcome: 'blocked' as const, problem: error.message };
        throw error;
      }
    }

    const previewNote = (shown: Awaited<ReturnType<typeof preview>>): string => {
      const name = `${shown.resource.displayName} (${shown.resource.levelName})`;
      switch (shown.outcome) {
        case 'ran':
          return `The Preview of ${name} ran and is shown to the User; its first rows are below. Answer from them, and name the Level.`;
        case 'approve':
          return `The Preview of ${name} reads ${shown.reads}, more than the ${free} Data Hub runs freely. Only the User approves it, in the window; you cannot. A narrower window or a choice reads less.`;
        case 'request':
          return `The Preview of ${name} reads ${shown.reads}, more than ${large}: the Data Team accepts it first. Only the User sends that Request, in the window; you cannot.${shown.request?.state === 'waiting' ? ' A Request of theirs is waiting already.' : ''}`;
        case 'blocked': {
          const big = tooLarge(shown.preflight, NARROWER);
          if (big) return `The Preview of ${name} cannot run: ${big.forClaude}`;
          return `The Preview of ${name} cannot run as it is: ${'problem' in shown && shown.problem ? shown.problem : JSON.stringify(shown.preflight.problems)}`;
        }
      }
    };

    /** What Claude reads of a Preview: in a card only its head, its shape without a value; else all of it (FR-CL-28). */
    const previewAnswer = (shown: Awaited<ReturnType<typeof preview>>) => {
      if (!card) return answer(shown, previewNote(shown));
      if (shown.outcome !== 'ran') return cardAnswer(shown, previewNote(shown));
      const { page, run, ...head } = shown;
      const result = shapeOf(page);
      const name = `${shown.resource.displayName} (${shown.resource.levelName})`;
      return cardAnswer(
        { ...head, run: runShape(run), result },
        `The Preview of ${name} ran and is shown to the User, in the card only: ${shapeText(result, shown.reads)}. ${CARD_RULE}`,
      );
    };

    server.registerTool(
      'preview_resource',
      {
        title: 'Preview a Resource',
        description: card
          ? `Shows the first rows of a Resource to the User in the conversation, in a card only, filtered by the choices it offers, through the Pre-flight: up to ${free} it runs, and you get its shape (its columns, how many rows, what it read), never its values; above, only the User approves it, or sends a Request to the Data Team above ${large}, in the window.`
          : `Shows the first rows of a Resource to the User in the conversation, filtered by the choices it offers, through the Pre-flight: up to ${free} it runs and you get the rows too; above, only the User approves it, or sends a Request to the Data Team above ${large}, in the window.`,
        inputSchema: { id, window, values },
        annotations: READ,
        _meta: SHOWS,
      },
      (args) => attempt(async () => previewAnswer(await preview(args, false))),
    );

    server.registerTool(
      'run_preview_approved',
      {
        title: 'Approve and run a Preview',
        description: `The button of the User: runs a Preview that reads more than ${free}, as they approved it. Only the MCP App calls this.`,
        inputSchema: { id, window, values },
        annotations: READ,
        _meta: APP_ONLY,
      },
      (args) => attempt(async () => previewAnswer(await preview(args, true))),
    );

    server.registerTool(
      'send_preview_request',
      {
        title: 'Send a Preview to the Data Team',
        description: `The button of the User: sends a Request to the Data Team to run a Preview above ${large}. Only the MCP App calls this.`,
        inputSchema: { id, window, values, text: z.string().max(500).optional().describe('A word for the Data Team.') },
        annotations: SHARE,
        _meta: APP_ONLY,
      },
      ({ id: resourceId, window: size = 4, values: chosen = {}, text = '' }) =>
        attempt(async () => {
          const sent = await hub.send<Record<string, unknown>>('query', 'POST', `/resources/${enc(resourceId)}/preview/requests`, { window: size, values: chosen, text });
          return answer({ view: 'sent', ...sent }, 'The User sent the Request to the Data Team; its answer comes in their Message Centre.');
        }),
    );

    // In a card only, the MCP App reads the values of the choices of a Preview itself, so that they stay out of what Claude reads (FR-CL-28).
    if (card) {
      server.registerTool(
        'read_preview_choices',
        {
          title: 'Read the choices of a Preview',
          description: 'The values each choice of a Preview offers, for the card only. Only the MCP App calls this.',
          inputSchema: { id, window },
          annotations: READ,
          _meta: APP_ONLY,
        },
        ({ id: resourceId, window: size = 4 }) =>
          attempt(async () => {
            const choices = await hub.send<Record<string, unknown>>('query', 'POST', `/resources/${enc(resourceId)}/preview/choices`, { window: size });
            return { content: [{ type: 'text', text: 'The choices of the Preview, for the card only.' }], structuredContent: { choices } };
          }),
      );
    }
  }
}

/** The Pre-flight of a query or a Preview, as query gives it (FR-SR-36). */
export interface Preflight {
  runnable: boolean;
  bytes: number | null;
  range: 'free' | 'approve' | 'request' | null;
  partitions: number | null;
  problems: Record<string, unknown>[];
  warnings: Record<string, unknown>[];
  /** The tables outside Data Hub a power user's query reads (FR-SR-56); without layer, a table only BigQuery knows (DEC-SR-50). */
  tables?: { key: string; name: string; layer: string | null }[];
}

/**
 * A run above the ranges of a User whose Permission group sends nothing to the Data Team (runs.ranges, above:
 * refuse): it cannot run, and no Request can be sent. What the MCP App shows the User, and what Claude is told: to
 * help narrow it, never to offer a Request. `narrower` names what reads less, such as a filter on the partition column.
 */
export function tooLarge(preflight: Preflight | null | undefined, narrower: string): { forUser: string; forClaude: string } | null {
  const found = preflight?.problems?.find((problem) => problem.kind === 'tooLarge');
  if (!found) return null;
  const reads = bytes(typeof found.bytes === 'number' ? found.bytes : null) ?? 'more';
  const limit = bytes(typeof found.limit === 'number' ? found.limit : null) ?? 'less';
  return {
    forUser: `Too large for your Permission group: it reads ${reads}, and at most ${limit} runs. Narrow it: ${narrower} reads less.`,
    forClaude: `It reads ${reads}, more than the Permission group of the User runs, at most ${limit}: it cannot run, and no Request can be sent to the Data Team, so do not offer one. Help them narrow it: ${narrower} reads less.`,
  };
}
