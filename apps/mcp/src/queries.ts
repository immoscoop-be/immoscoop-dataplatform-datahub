import { z } from 'zod';
import { answer, attempt, levelName, refusal } from './answers.js';
import { rangesOf } from '@datahub/contracts';
import { APP_ONLY, bytes, type Context, READ, SHARE, SHOWS, WRITE } from './context.js';
import { pages, Refused } from './datahub.js';
import { collectionIcon } from './icons.js';
import { type Preflight, tooLarge } from './resources.js';
import { CARD_RULE, cardAnswer, notInClaude, ROWS_IN_CARD, ROWS_NOT_IN_CLAUDE, runShape, shapeOf, shapeText } from './results.js';

/** A Parameter of a query (DEC-UX-71), as query keeps it. */
const parameter = z
  .object({
    name: z.string(),
    kind: z.enum(['date', 'period', 'number', 'decimal', 'text', 'choice', 'several', 'yesno']),
    value: z.union([z.string(), z.boolean(), z.array(z.string())]),
    to: z.string().optional().describe('The end of a period.'),
    list: z.array(z.string()).optional().describe('The values a choice or several offers.'),
  })
  .passthrough();
const parameters = z.array(parameter).optional().describe('The Parameters of the SQL, used in it as @name.');
const id = z.string().min(1).describe('The ID of the query.');
const runRef = z.string().describe('The ref of the run.');
const pageNumber = z.number().int().min(1).describe('The page, from 1.');
/** What makes a query read less, when it is too large for the ranges of its User. */
const NARROWER = 'a filter on the partition column';
/** How the SQL of a query reads its Resources: through their Source CTEs, by name (FR-SR-79, DEC-SR-55). */
const SOURCE_SQL =
  'The SQL. It reads each Resource through its Source CTE, by name: the last part of its Key, such as leads for a Key project.dataset.leads. A Key in backticks is turned into that name when the query is made.';

interface Query {
  id: string;
  name: string;
  question: string;
  sql: string;
  parameters: unknown[];
  resources: { id: string; displayName: string; level?: number; deprecated?: boolean; collectionId?: string | null }[];
  lastRun: Run | null;
  [key: string]: unknown;
}

interface Run {
  ref: string;
  number: number;
  state: string;
  rowCount: number | null;
  processedBytes: number | null;
  [key: string]: unknown;
}

/**
 * Queries through Claude (see docs/requirements/functional/17-claude.md, Queries through the MCP), for a User whose
 * Permission group lets them make queries; their results reach Claude as it says (FR-CL-28, TR-PL-09).
 */
export function queryTools({ server, hub, user, permits }: Context): void {
  // The ranges of one run of this User, from their Permission group (runs.ranges, DEC-SR-29).
  const free = bytes(rangesOf(user.permissions).approve);
  const large = bytes(rangesOf(user.permissions).request);
  const enc = encodeURIComponent;
  const card = permits.results === 'card';
  const none = permits.results === 'none';
  const linked = (query: Query) => ({ ...query, page: hub.page(pages.query(query.id)) });
  /** The one Collection all Resources of a query sit in, with its icon; none when they sit in several (DEC-UX-164). */
  async function oneCollection(query: Query): Promise<{ name: string; icon: string } | null> {
    const ids = new Set(query.resources.map((resource) => resource.collectionId ?? null));
    const [id] = [...ids];
    if (ids.size !== 1 || !id) return null;
    const collection = await hub.get<{ name: string; icon: string | null }>('catalogue', `/collections/${enc(id)}`).catch(() => null);
    return collection ? { name: collection.name, icon: await collectionIcon(collection.icon) } : null;
  }

  /** A query as the MCP App and Claude read its result: its name and question, and its Resources with their Level (FR-CL-21). */
  const headOf = async (query: Query, sql: string, values: unknown[]) => ({
    view: 'query',
    collection: await oneCollection(query),
    query: { id: query.id, name: query.name, question: query.question, page: hub.page(pages.query(query.id)) },
    sql,
    parameters: values,
    resources: query.resources.map((resource) => ({
      id: resource.id,
      displayName: resource.displayName,
      levelName: resource.level === undefined ? null : levelName(resource.level),
      ...(resource.deprecated ? { deprecated: true } : {}),
      page: hub.page(pages.resource(resource.id)),
    })),
  });

  /** The Resources of a result with their Levels, as Claude names them (FR-CL-05). */
  const levelsOf = (head: Awaited<ReturnType<typeof headOf>>): string =>
    head.resources.map((resource) => `${resource.displayName}${resource.levelName ? ` (${resource.levelName})` : ''}`).join(', ');

  /** A result that ran, as Claude reads it in a card only: its head and its shape, without a value (FR-CL-28). */
  const shapeOfRun = (head: Awaited<ReturnType<typeof headOf>>, run: unknown, page: unknown, reads: string | null) => {
    const result = shapeOf(page);
    return cardAnswer(
      { ...head, outcome: 'ran', run: runShape(run), result, reads },
      `The query ran and its result is shown to the User, in the card only: ${shapeText(result, reads)}. The Levels: ${levelsOf(head)}. ${CARD_RULE}`,
    );
  };

  server.registerTool(
    'suggest_lenses',
    {
      title: 'Find a Lens first',
      description:
        'The Lenses that use these Resources and run now: first those on exactly these Resources, then those on these and more, those that share most words with the question first, each with its fields and what each holds. Call it before you write a query, and offer a Lens that answers the question.',
      inputSchema: {
        resources: z.array(z.string()).min(1).max(10).describe('The IDs of the Resources the question needs.'),
        question: z.string().max(500).optional().describe('The question of the User, in their words.'),
      },
      annotations: READ,
    },
    ({ resources, question }) =>
      attempt(async () => {
        const found = await hub.get<{ exact: { id: string }[]; more: { id: string }[] }>(
          'query',
          `/lenses/suggestions?resources=${resources.map(enc).join(',')}${question ? `&question=${enc(question)}` : ''}`,
        );
        const link = (lens: { id: string }) => ({ ...lens, page: hub.page(pages.lens(lens.id)) });
        const nothing = permits.query ? 'No Lens uses these Resources: a query of the User is the way.' : 'No Lens uses these Resources, and the User does not make queries: say so.';
        return answer({ exact: found.exact.map(link), more: found.more.map(link) }, found.exact.length + found.more.length === 0 ? nothing : 'Offer the Lens that answers the question before you write a query; once the User wants it, read its Parameters with get_lens and run it with run_lens.');
      }),
  );

  /** A Lens the suggestions give, with how many words it shares with the question (FR-SR-48). */
  type LensHit = { id: string; name?: string; shared?: number; [key: string]: unknown };
  /** What the User says when, offered a Lens, they want their own query (DEC-CL-24). */
  const ownQuery = z.boolean().optional().describe('True only when the User, offered a Lens that may answer the question, wants their own query instead.');
  /**
   * A Lens first, enforced (DEC-CL-10, DEC-CL-24): before a query of the User is made on Resources, the Lenses on exactly
   * these Resources, or on these and more that share words with the question, come back instead, unless the User wants
   * their own. When the Lenses cannot be read, no query is made: the check is never skipped.
   */
  async function lensFirst(resources: readonly string[], question: string | undefined, own: boolean | undefined) {
    if (resources.length === 0 || own) return null;
    const found = await hub.get<{ exact: LensHit[]; more: LensHit[] }>(
      'query',
      `/lenses/suggestions?resources=${resources.map(enc).join(',')}${question ? `&question=${enc(question)}` : ''}`,
    );
    const link = (lens: LensHit) => ({ ...lens, page: hub.page(pages.lens(lens.id)) });
    const exact = found.exact.map(link);
    const more = found.more.filter((lens) => (lens.shared ?? 0) > 0).map(link);
    if (exact.length + more.length === 0) return null;
    // The MCP App of a tool that shows a result says so too, with each Lens and its link (DEC-CL-24).
    const lenses = [...exact, ...more].map((lens) => ({ id: lens.id, name: lens.name ?? '', page: lens.page }));
    return answer(
      { view: 'lensFirst', outcome: 'lensFirst', exact, more, lenses },
      'No query was made: a Lens may answer this question. Offer it to the User, with what it shows and its link; once they want it, read its Parameters with get_lens and run it with run_lens. Make a query only when the User wants their own: call again with ownQuery true.',
    );
  }

  if (permits.query) {
    server.registerTool(
      'create_query',
      {
        title: 'Make a query',
        description: `${
          permits.outside
            ? 'Makes a query of the User on up to 10 Resources, with a name and their question. Without SQL, Data Hub writes a start that filters on the partition column. To add a Resource later, make a new query with startedFrom. The User is a power user: the query also reads every table Data Hub knows from dbt that is no Resource, and any other table BigQuery has in the project of Data Hub, such as one a CI/CD job just built, and may be made without Resources, on SQL alone (FR-SR-56, DEC-SR-50). Prefer the Resources: a table that is a Resource is read as that Resource, and a query that reads a table outside Data Hub never becomes a Lens.'
            : 'Makes a query of the User on 1 to 10 Resources, with a name and their question; it reads only those Resources, so choose them first. Without SQL, Data Hub writes a start that filters on the partition column. To add a Resource later, make a new query with startedFrom.'
        } With project, it is made in a Project the User is in, at the end of its row; there it may start empty, without Resources, which it gets later (FR-SR-68). A Lens comes first: when one may answer the question, it comes back instead of a query (DEC-CL-24). To make and run a query in one call, use create_and_run_query.`,
        inputSchema: {
          name: z.string().min(1).max(120).describe('A short name, such as "Partner share per week".'),
          question: z.string().max(500).optional().describe('The question of the User, in their words.'),
          // Empty only for a power user's SQL alone, or an empty query in a Project; the handler refuses otherwise.
          resources: z
            .array(z.string())
            .max(10)
            .describe(
              permits.outside
                ? 'The IDs of the Resources it reads; none for SQL alone on tables outside Data Hub, or for an empty query in a Project.'
                : 'The IDs of the Resources it reads, 1 to 10; none only for an empty query in a Project.',
            ),
          sql: z.string().max(100_000).optional().describe(SOURCE_SQL),
          parameters,
          startedFrom: z.string().optional().describe('The ID of the query this one starts from, when it needs another set of Resources.'),
          project: z.string().optional().describe('The ID of a Project the User is in: the query is made in it, at the end of its row.'),
          ownQuery,
        },
        annotations: WRITE,
      },
      ({ ownQuery: own, ...args }) =>
        attempt(async () => {
          if (args.resources.length === 0 && !args.project && !permits.outside) {
            return refusal('A query reads 1 to 10 Resources: name them by their ID. Only an empty query in a Project, made with project, starts without them.');
          }
          const lens = await lensFirst(args.resources, args.question, own);
          if (lens) return lens;
          const { query } = await hub.send<{ query: Query }>('query', 'POST', '/queries', args);
          const inProject = (query.project ?? null) as { id: string; name: string } | null;
          const empty = args.resources.length === 0;
          const note = [
            'The query is in the panel of Query of the User.',
            inProject && `It is in the Project ${inProject.name}, at the end of its row: ${hub.page(pages.project(inProject.id))}.`,
            inProject && empty && 'It has no Resources yet: they come later, added by the User in Data Hub, or with a new query on them, made with startedFrom and project.',
            (!empty || permits.outside) && 'Check its SQL with check_query until it can run.',
          ];
          return answer({ query: linked(query), ...(inProject ? { project: { ...inProject, page: hub.page(pages.project(inProject.id)) } } : {}) }, note.filter(Boolean).join(' '));
        }),
    );

    server.registerTool(
      'check_query',
      {
        title: 'Check a query',
        description:
          'Keeps the SQL and Parameters of a query and gives its Pre-flight: whether it can run, what it reads and in which range, how many partitions, what keeps it from running (a table outside its Resources, the Key of a Resource where its Source CTE is read by name, with the SQL that does, a Source CTE that asks a field in a form the User does not get now, an undefined Parameter, a required partition filter, the words of BigQuery) and what it warns about. Fix what it names and check again until it can run.',
        inputSchema: { id, sql: z.string().max(100_000), parameters },
        annotations: WRITE,
      },
      ({ id: queryId, sql, parameters: given = [] }) =>
        attempt(async () => {
          const checked = await hub.send<{ preflight: Preflight; broken: unknown }>('query', 'POST', `/queries/${enc(queryId)}/preflight`, { sql, parameters: given });
          const { preflight } = checked;
          const big = tooLarge(preflight, NARROWER);
          const note = big
            ? `It cannot run: ${big.forClaude}`
            : !preflight.runnable
            ? 'It cannot run as it is: fix what problems names, and check again.'
            : preflight.range === 'free'
              ? `It can run: it reads ${bytes(preflight.bytes)}.`
              : `It can run, but reads ${bytes(preflight.bytes)}: ${preflight.range === 'request' ? `above ${large}, the Data Team accepts it first` : `above ${free}, the User approves it`}. A filter on the partition column reads less.`;
          // A power user's query that reads a table outside Data Hub: no Level, Owner or Publication, and no Lens (DEC-SR-46);
          // one without layer only BigQuery knows: nothing of it comes from dbt (DEC-SR-50).
          const outside = preflight.tables?.length
            ? ` It reads ${preflight.tables.map((table) => `${table.name} (${table.layer ?? 'not in dbt, or not yet: only BigQuery knows it'})`).join(', ')} outside Data Hub: no Resource, so no Level, Owner or Publication, and this query cannot become a Lens. Say so to the User.`
            : '';
          return answer({ ...checked, reads: bytes(preflight.bytes) }, `${note}${outside}`);
        }),
    );

    /** Runs a query of the User, as Query runs it; Claude never approves, so above 100 MB it waits for the User (FR-CL-20, DEC-CL-07). */
    async function run(queryId: string, given: { sql?: string | undefined; parameters?: unknown[] | undefined }, approve: boolean) {
      const { query } = await hub.get<{ query: Query }>('query', `/queries/${enc(queryId)}`);
      const sql = given.sql ?? query.sql;
      const values = given.parameters ?? query.parameters;
      const head = await headOf(query, sql, values);
      try {
        const ran = await hub.send<{ run: Run; page: Record<string, unknown> }>('query', 'POST', `/queries/${enc(queryId)}/runs`, { sql, parameters: values, approve });
        return { ...head, outcome: 'ran' as const, run: ran.run, page: ran.page, reads: bytes(ran.run.processedBytes) };
      } catch (error) {
        if (!(error instanceof Refused)) throw error;
        const preflight = (error.body.preflight ?? null) as Preflight | null;
        const reads = bytes(preflight?.bytes);
        if (error.code === 'approval_needed') return { ...head, outcome: 'approve' as const, preflight, reads };
        if (error.code === 'request_needed') {
          const { requests } = await hub.get<{ requests: { state: string }[] }>('catalogue', `/requests?subjectKind=query&subjectId=${enc(queryId)}`).catch(() => ({ requests: [] }));
          return { ...head, outcome: 'request' as const, preflight, reads, request: requests[0] ?? null };
        }
        // Too large for the ranges of the User, with no Request to send: the MCP App says so, and offers no Request.
        const big = tooLarge(preflight, NARROWER);
        if (error.status === 409 || error.status === 422) return { ...head, outcome: 'blocked' as const, preflight, reads, problem: big ? big.forUser : error.message };
        throw error;
      }
    }

    const runNote = (shown: Awaited<ReturnType<typeof run>>): string => {
      switch (shown.outcome) {
        case 'ran':
          return `The query ran and its result is shown to the User; its first rows are below. Answer from them, and name the Levels: ${levelsOf(shown)}.`;
        case 'approve':
          return `The query reads ${shown.reads}, more than the ${free} Data Hub runs freely. Only the User approves it, in the window; you cannot. A filter on the partition column reads less.`;
        case 'request':
          return `The query reads ${shown.reads}, more than ${large}: the Data Team accepts it first. Only the User sends that Request, in the window; you cannot.${shown.request?.state === 'waiting' ? ' A Request of theirs is waiting already; do not send another.' : ''}`;
        case 'blocked': {
          const big = tooLarge(shown.preflight, NARROWER);
          if (big) return `The query cannot run: ${big.forClaude}`;
          return `The query cannot run as it is: ${shown.problem}. Check it with check_query and fix what it names.`;
        }
      }
    };

    /** What Claude reads of a run: in a card only its head and shape, never a value; in Claude all of it (FR-CL-28). */
    const runAnswer = (shown: Awaited<ReturnType<typeof run>>) => {
      if (!card) return answer(shown, runNote(shown));
      if (shown.outcome !== 'ran') return cardAnswer(shown, runNote(shown));
      const { run: ran, page, reads, outcome: _outcome, ...head } = shown;
      return shapeOfRun(head, ran, page, reads);
    };

    if (none) {
      // No result in Claude: no MCP App, and no run that nobody would see; the User runs it in Data Hub (FR-CL-28).
      server.registerTool(
        'run_query',
        {
          title: 'Run a query',
          description:
            'The link to run a query of the User in Data Hub, where they see its result: their Permission group does not show results in Claude. It does not run the query here.',
          inputSchema: { id, sql: z.string().max(100_000).optional(), parameters },
          annotations: READ,
        },
        ({ id: queryId }) =>
          attempt(async () => {
            const { query } = await hub.get<{ query: Query }>('query', `/queries/${enc(queryId)}`);
            return notInClaude(`The query ${query.name} did not run here: its result`, { query: { id: query.id, name: query.name }, page: hub.page(pages.query(query.id)) });
          }),
      );
    } else {
      server.registerTool(
        'run_query',
        {
          title: 'Run a query',
          description: card
            ? `Runs a query of the User and shows its result to them in the conversation, in a card only, within the ranges of Query: up to ${free} it runs, and you get its shape (its columns, how many rows, what it read), never its values; above, only the User approves it, or sends a Request to the Data Team above ${large}, in the window. Without SQL, it runs the SQL the query keeps.`
            : `Runs a query of the User and shows its result in the conversation, within the ranges of Query: up to ${free} it runs and you get the first 100 rows; above, only the User approves it, or sends a Request to the Data Team above ${large}, in the window. Without SQL, it runs the SQL the query keeps.`,
          inputSchema: { id, sql: z.string().max(100_000).optional(), parameters },
          annotations: { ...WRITE, idempotentHint: false },
          _meta: SHOWS,
        },
        ({ id: queryId, sql, parameters: given }) => attempt(async () => runAnswer(await run(queryId, { sql, parameters: given }, false))),
      );

      // Made and run in one call, after the Lens check it cannot skip (DEC-CL-24, FR-CL-41): the run goes through the
      // Pre-flight as every run, and above the free range only the User approves it, in the window.
      server.registerTool(
        'create_and_run_query',
        {
          title: 'Make and run a query',
          description: `Makes a query of the User and runs it at once, as create_query and run_query do, in one call. A Lens comes first: when one may answer the question, it comes back instead, and no query is made; call again with ownQuery true only when the User wants their own. The query is in the panel of Query of the User. Up to ${free} it runs${card ? ' and you get the shape of its result, never its values' : ' and you get the first 100 rows'}; above, only the User approves it, or sends a Request to the Data Team above ${large}, in the window. When it cannot run, fix what the Pre-flight names with check_query and run it with run_query.`,
          inputSchema: {
            name: z.string().min(1).max(120).describe('A short name, such as "Partner share per week".'),
            question: z.string().max(500).optional().describe('The question of the User, in their words.'),
            resources: z
              .array(z.string())
              .max(10)
              .describe(permits.outside ? 'The IDs of the Resources it reads, 1 to 10; none for SQL alone on tables outside Data Hub.' : 'The IDs of the Resources it reads, 1 to 10.'),
            sql: z.string().min(1).max(100_000).describe(SOURCE_SQL),
            parameters,
            startedFrom: z.string().optional().describe('The ID of the query this one starts from, when it needs another set of Resources.'),
            project: z.string().optional().describe('The ID of a Project the User is in: the query is made in it, at the end of its row.'),
            ownQuery,
          },
          annotations: { ...WRITE, idempotentHint: false },
          _meta: SHOWS,
        },
        ({ ownQuery: own, ...args }) =>
          attempt(async () => {
            if (args.resources.length === 0 && !permits.outside) return refusal('A query reads 1 to 10 Resources: name them by their ID.');
            const lens = await lensFirst(args.resources, args.question, own);
            if (lens) return lens;
            const { query } = await hub.send<{ query: Query }>('query', 'POST', '/queries', args);
            // The SQL as the query keeps it: a Key in it is read through its Source CTE by name (DEC-SR-55).
            return runAnswer(await run(query.id, { sql: query.sql, parameters: args.parameters ?? [] }, false));
          }),
      );

      server.registerTool(
        'run_query_approved',
        {
          title: 'Approve and run a query',
          description: `The button of the User: runs a query that reads more than ${free}, as they approved it. Only the MCP App calls this.`,
          inputSchema: { id, sql: z.string().max(100_000).optional(), parameters },
          annotations: { ...WRITE, idempotentHint: false },
          _meta: APP_ONLY,
        },
        ({ id: queryId, sql, parameters: given }) => attempt(async () => runAnswer(await run(queryId, { sql, parameters: given }, true))),
      );

      server.registerTool(
        'send_query_request',
        {
          title: 'Send a query to the Data Team',
          description: `The button of the User: sends a Request to the Data Team to run a query above ${large}. Only the MCP App calls this.`,
          inputSchema: { id, sql: z.string().max(100_000), parameters, text: z.string().max(500).optional() },
          annotations: SHARE,
          _meta: APP_ONLY,
        },
        ({ id: queryId, sql, parameters: given = [], text = '' }) =>
          attempt(async () => {
            const sent = await hub.send<Record<string, unknown>>('query', 'POST', `/queries/${enc(queryId)}/requests`, { sql, parameters: given, text });
            return answer({ view: 'sent', ...sent }, 'The User sent the Request to the Data Team; its answer comes in their Message Centre.');
          }),
      );
    }

    server.registerTool(
      'show_query',
      {
        title: 'Show a query',
        description: none
          ? 'The link to a query of the User in Data Hub, where they see the result of its last run: their Permission group does not show results in Claude.'
          : card
            ? 'Shows a query of the User with the result of its last run in the conversation, in a card only, without running it again: you get its shape, never its values.'
            : 'Shows a query of the User with the result of its last run in the conversation, without running it again.',
        inputSchema: { id },
        annotations: READ,
        ...(none ? {} : { _meta: SHOWS }),
      },
      ({ id: queryId }) =>
        attempt(async () => {
          const { query } = await hub.get<{ query: Query }>('query', `/queries/${enc(queryId)}`);
          if (none) return notInClaude(`The result of the query ${query.name}`, { query: { id: query.id, name: query.name }, page: hub.page(pages.query(query.id)) });
          const head = await headOf(query, query.sql, query.parameters);
          const shown = card ? cardAnswer : answer;
          const last = query.lastRun;
          if (!last || last.state !== 'done') return shown({ ...head, outcome: 'notRun' }, 'It has no result to show: run it with run_query.');
          try {
            const { page } = await hub.get<{ page: Record<string, unknown> }>('query', `/runs/${enc(last.ref)}/rows?page=1`);
            if (card) return shapeOfRun(head, last, page, bytes(last.processedBytes));
            return answer({ ...head, outcome: 'ran', run: last, page, reads: bytes(last.processedBytes) }, 'The result of its last run is shown to the User.');
          } catch (error) {
            if (error instanceof Refused && (error.status === 410 || error.status === 404)) return shown({ ...head, outcome: 'expired' }, 'BigQuery no longer keeps its result: offer to run it again, through the Pre-flight like every run.');
            throw error;
          }
        }),
    );

    server.registerTool(
      'update_query',
      {
        title: 'Change a query',
        description: 'Changes the name, question, SQL or Parameters of a query of the User. Its Resources do not change: another set is a new query.',
        inputSchema: { id, name: z.string().min(1).max(120).optional(), question: z.string().max(500).optional(), sql: z.string().max(100_000).optional(), parameters },
        annotations: WRITE,
      },
      ({ id: queryId, ...changes }) =>
        attempt(async () => {
          const given = Object.fromEntries(Object.entries(changes).filter(([, value]) => value !== undefined));
          if (Object.keys(given).length === 0) return refusal('Name at least one thing to change.');
          const { query } = await hub.send<{ query: Query }>('query', 'PATCH', `/queries/${enc(queryId)}`, given);
          return answer({ query: query ? linked(query) : null }, 'Changed.');
        }),
    );
  }

  // The pages of a result, of a query, a Preview or a Lens, which every User may run: for Claude only when results
  // reach Claude (FR-CL-28, FR-CL-36). A User who runs only Lenses gets it only when the rows reach Claude.
  {
    if (permits.query || permits.preview || permits.results === 'claude') server.registerTool(
      'get_result_page',
      {
        title: 'Read another page of a result',
        description:
          permits.results === 'claude'
            ? 'Another page of 100 rows of a run of a query, a Preview or a Lens, read from the same run without querying again. Only who ran it reads it.'
            : `Another page of 100 rows of a run: not for this User, whose Permission group ${card ? 'shows results in a card only' : 'does not show results in Claude'}; it refuses.`,
        inputSchema: { run: runRef, page: pageNumber },
        annotations: READ,
      },
      ({ run: ref, page }) =>
        attempt(async () => {
          if (card) return refusal(ROWS_IN_CARD);
          if (none) return refusal(ROWS_NOT_IN_CLAUDE);
          try {
            return answer(await hub.get<Record<string, unknown>>('query', `/runs/${enc(ref)}/rows?page=${page}`));
          } catch (error) {
            if (error instanceof Refused && error.status === 410) return refusal('BigQuery no longer keeps this result (EC-CL-05). Offer to run the query again, through the Pre-flight like every run.');
            throw error;
          }
        }),
    );

    // In a card only, the MCP App reads the rows itself, through a tool Claude does not see (FR-CL-28, DEC-UX-193).
    if (card) {
      server.registerTool(
        'read_result_rows',
        {
          title: 'Read the rows of a result for the card',
          description: 'A page of 100 rows of a run of a query, a Preview or a Lens, for the card only. Only the MCP App calls this.',
          inputSchema: { run: runRef, page: pageNumber },
          annotations: READ,
          _meta: APP_ONLY,
        },
        ({ run: ref, page }) =>
          attempt(async () => {
            try {
              const rows = await hub.get<{ page: Record<string, unknown> }>('query', `/runs/${enc(ref)}/rows?page=${page}`);
              return { content: [{ type: 'text', text: 'The rows of the result, for the card only.' }], structuredContent: { page: rows.page } };
            } catch (error) {
              if (error instanceof Refused && error.status === 410) return refusal('BigQuery no longer keeps the result of this run.');
              throw error;
            }
          }),
      );
    }
  }

  if (permits.readQueries) {
    server.registerTool(
      'list_queries',
      {
        title: 'Find your queries',
        description: `The queries of the User, newest first, narrowed by a period or words, with what each ran on, its runs and whether it went to the Data Team.${permits.everyQuery ? ' Their Permission group lets them list everyone\'s, with everyone: true.' : ''}`,
        inputSchema: {
          from: z.string().optional().describe('From this moment, such as 2026-10-26T00:00:00Z.'),
          to: z.string().optional().describe('Until this moment.'),
          words: z.string().max(200).optional().describe('Words in its name, question or Resources.'),
          limit: z.number().int().min(1).max(200).optional(),
          everyone: z.boolean().optional().describe('The queries of everyone, with who ran them: only for a User whose Permission group lets them see every query.'),
        },
        annotations: READ,
      },
      ({ from, to, words, limit, everyone }) =>
        attempt(async () => {
          if (everyone && !permits.everyQuery) return refusal('The Permission group of the User does not let them see the queries of everyone.');
          const search = new URLSearchParams();
          if (everyone) search.set('all', 'true');
          if (from) search.set('from', from);
          if (to) search.set('to', to);
          if (words) search.set('q', words);
          search.set('limit', String(limit ?? 50));
          const { queries } = await hub.get<{ queries: Query[] }>('query', `/queries?${search}`);
          return answer({ queries: queries.map(linked) });
        }),
    );

    server.registerTool(
      'get_query',
      {
        title: 'Read a query',
        description: 'A query with its SQL, Resources, Parameters, last runs, Request, whether it is Broken and the Lens made of it.',
        inputSchema: { id },
        annotations: READ,
      },
      ({ id: queryId }) =>
        attempt(async () => {
          const [{ query }, { runs }] = await Promise.all([
            hub.get<{ query: Query }>('query', `/queries/${enc(queryId)}`),
            hub.get<{ runs: Run[] }>('query', `/queries/${enc(queryId)}/runs?limit=5`),
          ]);
          return answer({ query: linked(query), runs });
        }),
    );
  }
}
