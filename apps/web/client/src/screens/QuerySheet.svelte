<script lang="ts">
  import { untrack } from 'svelte';
  import Icon from '@datahub/ui/foundations/Icon.svelte';
  import { currentLanguage, t } from '@datahub/ui/foundations/texts.svelte.js';
  import Button from '@datahub/ui/primitives/Button.svelte';
  import Loading from '@datahub/ui/primitives/Loading.svelte';
  import Callout from '@datahub/ui/containers/Callout.svelte';
  import Sheet from '@datahub/ui/containers/Sheet.svelte';
  import Tabs from '@datahub/ui/containers/Tabs.svelte';
  import { clearanceShort, missingOfQuery } from '../lib/broken.js';
  import type { Collection } from '../lib/catalogue.js';
  import type { ResourceSource } from '../lib/sources.js';
  import { formatDay } from '../lib/parameters.js';
  import type { QueryClient } from '../lib/query.js';
  import { fromEdaSaid, type Pane, QueryPart } from '../lib/queryPart.svelte.js';
  import { queryPath } from '../lib/routes.js';
  import NotFound from './NotFound.svelte';
  import QueryPartQuery from './QueryPartQuery.svelte';
  import QueryPartResult from './QueryPartResult.svelte';
  import type { SummaryData } from './ResourceSummaryWindow.svelte';

  /**
   * The query sheet (DEC-UX-421): a query opened from a page other than Query, first from the EDA (DEC-ED-80), without
   * leaving that page. Over 70% of the window, the whole width on a narrow screen; in its head the name of the query,
   * its question, Open in Query, which goes to the query on the Query page, and Close; under it where it came from and
   * its Project. Two tabs, Result, open, and Query: the same query and its result as on the Query page, one part they
   * share. The click that opened it runs it as it opens, never before; above 100 MB the User approves the run, in the
   * result. Opened again from the address, as the back of the browser does after Open in Query, it shows its last run
   * without running it. What belongs to the query as a thing, its name, its Project, its History and Make it a lens,
   * stays on the Query page.
   */
  let {
    id,
    client,
    collections,
    nonce,
    summaryOf,
    sourceOf,
    run = false,
    made = false,
    onrun,
    onran,
    onclose,
  }: {
    /** The ID of the query. */
    id: string;
    client: QueryClient;
    collections: readonly Collection[] | undefined;
    /** The nonce of the page, for the styles of the editor. */
    nonce: string | undefined;
    /** The Summary of a Resource, for Info on its name in the SQL (DEC-UX-372). */
    summaryOf?: (id: string) => Promise<SummaryData>;
    /** What the User gets of a Resource, for the line of its Source CTE at the top of the SQL (FR-SR-79). */
    sourceOf?: (id: string) => Promise<ResourceSource | null>;
    /** It opens from the click that asked for it, and runs as it opens (DEC-ED-80); read as it opens. */
    run?: boolean;
    /** Data Hub made the query just now, for that click; read as it opens. */
    made?: boolean;
    /** The run it opened for starts: the click is used up, and opened again it shows that run. */
    onrun?: () => void;
    /** A run ended, or a Request was sent: the panel of Query shows it. */
    onran: () => void;
    onclose: () => void;
  } = $props();

  let tab = $state<Pane>('result');
  /** The query and its result, as on the Query page (DEC-UX-421): Run and Approve and run show Result, Go to line Query. */
  const part = new QueryPart({
    id: () => id,
    client: () => client,
    collections: () => collections,
    onran: () => onran(),
    reveal: (pane) => (tab = pane),
    source: (resource: string) => sourceOf?.(resource) ?? Promise.resolve(null),
  });
  const query = $derived(part.query);
  const madeNow = untrack(() => made);

  // The click that opened it runs it, once it is read, as the sheet opens; never before (DEC-ED-80).
  const runs = untrack(() => run);
  $effect(() => {
    if (!runs) return;
    untrack(() => {
      onrun?.();
      void part.ready().then((found) => {
        if (found) void part.runNow();
      });
    });
  });
</script>

<Sheet title={query?.name ?? t('querySheet.title')} large {onclose}>
  {#snippet head()}
    {#if query?.question}<p class="question">{query.question}</p>{/if}
  {/snippet}
  {#snippet actions()}
    <!-- The query on the Query page, with what belongs to it as a thing (DEC-UX-421). -->
    <Button variant="outline" href={queryPath(id)} title={t('querySheet.open.title')}><Icon name="arrow-square-out" />{t('querySheet.open')}</Button>
  {/snippet}

  {#if query === null}
    <NotFound />
  {:else if query}
    <p class="meta origin">
      {#if query.fromEda}
        <!-- Where it came from, as plain text, as on the Query page (DEC-ED-47). -->
        <Icon name="binoculars-fill" /><span>{fromEdaSaid(query.fromEda)}</span>
        {#if query.project}<span class="dot">·</span>{/if}
      {/if}
      {#if query.project}
        <span class="project"><Icon name="folders-fill" />{t(madeNow ? 'querySheet.made' : 'querySheet.in', { name: query.project.name })}</span>
      {/if}
    </p>

    {#if part.broken}
      <!-- A Broken query: Run is off and this names what it misses, and since when (FR-SR-53, DEC-UX-160). -->
      <div class="broken">
        <Callout icon="link-break-fill" tone="urgent">
          <b>{t('query.broken.title')}</b>
          {clearanceShort(part.broken) ??
            t('query.broken.text', { missing: missingOfQuery(part.broken, query.resources) ?? '', date: formatDay(part.broken.since.slice(0, 10), currentLanguage()) })}
        </Callout>
      </div>
    {/if}

    <!-- Two tabs on a grey frame, the query and its result white in them; both stay made, so that the editor keeps its place. -->
    <div class="tabbed">
      <Tabs
        label={t('querySheet.tabs')}
        current={tab}
        top="14px"
        tabs={[
          { id: 'result', label: t('querySheet.result'), icon: 'table' },
          { id: 'query', label: t('querySheet.query'), icon: 'terminal-window' },
        ]}
        onselect={(chosen) => (tab = chosen === 'query' ? 'query' : 'result')}
      >
        <div class="pane" hidden={tab !== 'result'}>
          <QueryPartResult {part} approveHere />
        </div>
        <div class="pane" hidden={tab !== 'query'}>
          <QueryPartQuery {part} {nonce} {collections} layout="sideBySide" {summaryOf} />
        </div>
      </Tabs>
    </div>
  {:else}
    <Loading />
  {/if}
</Sheet>

<style>
  .question { margin: 4px 0 0; font-size: var(--text-small); color: var(--text-secondary); }
  .origin { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; margin: 8px 0 0; }
  .origin > :global(.icon) { font-size: 13px; }
  .dot { color: var(--tint-active); }
  .project { display: inline-flex; align-items: center; gap: 5px; }
  .broken { margin-top: 10px; }
  /* The tabs open into a grey frame; the query and its result in it are white again (DEC-UX-421). */
  .tabbed { --card: var(--surface-sub); flex: 1; min-height: 0; display: flex; flex-direction: column; }
  .tabbed > :global(.tabs) { padding: 0 18px; }
  .tabbed > :global(.content) { flex: 1; min-height: 0; display: flex; flex-direction: column; padding: 12px; }
  .pane { --card: var(--surface-solid); flex: 1; min-height: 0; display: flex; flex-direction: column; }
  .pane[hidden] { display: none; }
  .pane > :global(section) { flex: 1 1 auto; }
  @media (max-width: 760px) {
    .tabbed > :global(.tabs) { padding: 0 10px; }
    .tabbed > :global(.content) { padding: 8px; }
  }
</style>
