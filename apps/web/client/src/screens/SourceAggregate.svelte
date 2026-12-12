<script lang="ts">
  import type { PlainAsk, SourceAsk } from '@datahub/contracts/source-cte';
  import Icon from '@datahub/ui/foundations/Icon.svelte';
  import { t } from '@datahub/ui/foundations/texts.svelte.js';
  import { onlyTotals, type ResourceSource, toRows, toTotals, totalsLine } from '../lib/sources.js';
  import SourcePick from './SourcePick.svelte';

  /**
   * The Aggregate of the line of a Resource (DEC-UX-448, DEC-UX-453): rows or totals, a word that opens a list. For a
   * User who sees the Resource only in totals, rows is greyed with why. Going to totals turns the fields into Group by,
   * so that the SQL reads them as before; back to rows brings them back. After the word, in quiet words, what it gives:
   * every row, or the smallest group of its totals, or every group for a User who reads the rows anyway.
   */
  let {
    ask,
    source,
    name,
    k,
    runs,
    editable,
    onchange,
  }: {
    /** As it reads now, each Parameter and day counted from today in its Filter its value (DEC-SR-62). */
    ask: PlainAsk;
    source: ResourceSource;
    /** The name of the Resource. */
    name: string;
    /** The smallest group of its totals now; null for rows, or totals of rows the User reads. */
    k: number | null;
    runs: boolean;
    editable: boolean;
    onchange: (next: SourceAsk) => void;
  } = $props();

  const totalsOnly = $derived(onlyTotals(source.sight));
  /** The line in totals that allows its totals, else the first of the User: the one the list speaks of. */
  const line = $derived(totalsLine(ask, source.sight) ?? source.sight.totals[0]);
  const word = $derived(t(ask.totals ? 'query.source.word.totals' : 'query.source.word.rows'));
  /** What totals give, in the list: the smallest group of the line, or every group for a User who reads the rows. */
  const totalsSay = $derived(totalsOnly && line ? t('query.source.say.totals', { k: line.k }) : t('query.source.say.asRows'));
  const say = $derived(!ask.totals ? t('query.source.say.rows') : k !== null ? t('query.source.say.totals', { k }) : runs && !totalsOnly ? t('query.source.say.asRows') : '');

  function choose(totals: boolean, close: () => void): void {
    close();
    if (totals === !!ask.totals) return;
    onchange(totals ? toTotals(ask) : toRows(ask));
  }
</script>

<div class="flow">
  {#if editable}
    <SourcePick label={t('query.source.aggregate.of', { name, word })} width={360}>
      {#snippet trigger()}<span class="w">{word}</span><span class="caret"><Icon name="caret-down" /></span>{/snippet}
      {#snippet children(close)}
        <button
          type="button"
          role="menuitemradio"
          aria-checked={!ask.totals}
          aria-disabled={totalsOnly}
          tabindex="-1"
          class:on={!ask.totals}
          class:off={totalsOnly}
          onclick={() => !totalsOnly && choose(false, close)}
        >
          <Icon name="rows" /><span>{t('query.source.word.rows')}</span>{#if !ask.totals}<Icon name="check" />{/if}
          <span class="hint">{totalsOnly && line ? t('query.source.onlyTotals', { by: line.by }) : t('query.source.say.rows')}</span>
        </button>
        <button type="button" role="menuitemradio" aria-checked={!!ask.totals} tabindex="-1" class:on={!!ask.totals} onclick={() => choose(true, close)}>
          <Icon name="chart-bar" /><span>{t('query.source.word.totals')}</span>{#if ask.totals}<Icon name="check" />{/if}
          <span class="hint">{totalsSay}</span>
        </button>
      {/snippet}
    </SourcePick>
  {:else}
    <span class="agg">{word}</span>
  {/if}
  {#if say}<span class="say">{say}</span>{/if}
  {#if !editable && ask.totals && totalsOnly && line}
    <span class="say off">· {t('query.source.word.rows')}: {t('query.source.onlyTotals', { by: line.by })}</span>
  {/if}
</div>

<style>
  .flow { display: flex; flex-wrap: wrap; align-items: center; min-height: 28px; min-width: 0; color: var(--text-primary); }
  .w { font-weight: var(--weight-medium); color: var(--text-primary); }
  .agg { font-size: var(--text-small); font-weight: var(--weight-medium); }
  .say { margin-left: 10px; font-size: var(--text-meta); color: var(--text-muted); }
  .say.off { margin-left: 6px; }
  button[role='menuitemradio'] { all: unset; box-sizing: border-box; display: flex; align-items: center; gap: 8px; width: 100%; padding: 7px 8px; border-radius: var(--radius-sm);
    font-size: var(--text-small); color: var(--text-primary); cursor: pointer; }
  button[role='menuitemradio']:hover:not(.off), button[role='menuitemradio']:focus-visible { background: var(--tint-hover); }
  button[role='menuitemradio']:focus-visible { outline: 2px solid var(--text-secondary); outline-offset: -2px; }
  button.on { font-weight: var(--weight-medium); }
  button.off { color: var(--text-muted); cursor: not-allowed; }
  button :global(.icon) { color: var(--text-secondary); }
  button.off :global(.icon) { color: var(--text-muted); }
  .hint { margin-left: auto; padding-left: 14px; font-size: var(--text-meta); font-weight: var(--weight-regular); color: var(--text-muted); text-align: right; }
</style>
