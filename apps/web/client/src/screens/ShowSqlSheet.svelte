<script lang="ts">
  import Sheet from '@datahub/ui/containers/Sheet.svelte';
  import Icon from '@datahub/ui/foundations/Icon.svelte';
  import { t } from '@datahub/ui/foundations/texts.svelte.js';
  import Button from '@datahub/ui/primitives/Button.svelte';
  import Loading from '@datahub/ui/primitives/Loading.svelte';
  import type { Problem, ShownSql } from '../lib/query.js';

  /**
   * Show SQL (FR-SR-85, DEC-UX-446): a slide-in from the quick window with the SQL Data Hub sends to BigQuery for the
   * User now, read only, the Source CTEs it writes and then their SQL, with two columns of line numbers, BigQuery's and
   * theirs (FR-SR-86). Copy takes it whole. When a Source CTE asks more than they get, it writes none, and says why.
   */
  let {
    load,
    said,
    onclose,
  }: {
    load: () => Promise<{ kind: 'sql'; sql: ShownSql } | { kind: 'refused'; problems: Problem[] }>;
    /** A problem in the words of the query page. */
    said: (problem: Problem) => string;
    onclose: () => void;
  } = $props();

  let shown = $state<{ kind: 'sql'; sql: ShownSql } | { kind: 'refused'; problems: Problem[] } | { kind: 'failed' } | null>(null);
  let copied = $state(false);

  $effect(() => {
    let current = true;
    load().then(
      (found) => {
        if (current) shown = found;
      },
      (error: unknown) => {
        console.error('The SQL Data Hub sends could not be read', error);
        if (current) shown = { kind: 'failed' };
      },
    );
    return () => {
      current = false;
    };
  });

  async function copy(sql: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(sql);
      copied = true;
      setTimeout(() => (copied = false), 1600);
    } catch {
      // A browser that refuses the clipboard leaves the SQL to be selected by hand.
    }
  }
</script>

<Sheet title={t('query.shownSql.title')} wide {onclose}>
  {#snippet top()}<p class="ro meta">{t('query.shownSql.readOnly')}</p>{/snippet}
  {#snippet actions()}
    {#if shown?.kind === 'sql'}
      {@const sql = shown.sql.sql}
      <Button variant="quiet" onclick={() => void copy(sql)}><Icon name={copied ? 'check' : 'copy'} />{t(copied ? 'query.shownSql.copied' : 'query.shownSql.copy')}</Button>
    {/if}
  {/snippet}
  <p class="intro meta">{t('query.shownSql.intro')}</p>
  {#if shown === null}
    <Loading />
  {:else if shown.kind === 'failed'}
    <p class="said" role="alert">{t('query.shownSql.failed')}</p>
  {:else if shown.kind === 'refused'}
    <div class="said" role="alert">
      <p><Icon name="warning-fill" />{t('query.shownSql.refused')}</p>
      <ul>
        {#each shown.problems as problem, index (index)}<li>{said(problem)}</li>{/each}
      </ul>
    </div>
  {:else}
    <div class="code" role="table" aria-label={t('query.shownSql.title')}>
      <div class="row head" role="row">
        <span role="columnheader">{t('query.shownSql.bigQuery')}</span><span role="columnheader">{t('query.shownSql.yours')}</span><span role="columnheader"></span>
      </div>
      {#each shown.sql.lines as line (line.bigQuery)}
        <div class="row" class:yours={line.yours !== null} class:comment={line.text.trimStart().startsWith('--')} role="row">
          <span class="no" role="cell">{line.bigQuery}</span><span class="no" role="cell">{line.yours ?? ''}</span><span class="text" role="cell">{line.text}</span>
        </div>
      {/each}
    </div>
  {/if}
</Sheet>

<style>
  .ro { margin: 0 0 2px; }
  .intro { margin: 0 0 14px; line-height: 1.5; }
  .said { padding: 12px 14px; border-radius: var(--radius-md); background: color-mix(in srgb, var(--signal-urgent) 10%, var(--surface-solid)); font-size: var(--text-small); line-height: 1.5; }
  .said p { display: flex; align-items: center; gap: 6px; margin: 0; font-weight: var(--weight-medium); }
  .said :global(.icon) { color: var(--signal-urgent); }
  .said ul { margin: 6px 0 0; padding-left: 20px; }
  .code { padding: 10px 12px; border-radius: var(--radius-lg); background: var(--surface-sub); font: 12.5px/1.65 var(--font-mono); overflow-x: auto; }
  .row { display: grid; grid-template-columns: 56px 40px minmax(0, 1fr); }
  .row.head { font: var(--text-meta) var(--font-family); color: var(--text-muted); padding-bottom: 4px; }
  .row.yours { background: color-mix(in srgb, var(--surface-solid) 70%, transparent); }
  .no { padding-right: 14px; text-align: right; color: var(--text-muted); user-select: none; }
  .text { padding-left: 10px; white-space: pre-wrap; overflow-wrap: anywhere; color: var(--text-primary); }
  .comment .text { color: var(--text-muted); }
</style>
