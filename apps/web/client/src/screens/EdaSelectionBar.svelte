<script lang="ts" generics="S extends object = ChartSelection">
  import type { Condition, FilterField } from '@datahub/contracts/row-filter';
  import RowFilterSentence from '@datahub/ui/components/RowFilterSentence.svelte';
  import Icon from '@datahub/ui/foundations/Icon.svelte';
  import { t } from '@datahub/ui/foundations/texts.svelte.js';
  import Button from '@datahub/ui/primitives/Button.svelte';
  import type { Snippet } from 'svelte';
  import { conditionsOf, type ChartSelection } from '../lib/edaV2Results.js';

  /**
   * What is selected on a chart of edaV2, under the chart (DEC-ED-79, DEC-ED-86, DEC-ED-92): the selection as a
   * condition of the Row filter read as a sentence, its days or steps and its rows, never a sum (DEC-ED-81), and what to
   * do next on it: Zoom into this, its query in the query sheet (DEC-ED-80); Dig into it (FR-ED-20); and clear it. A
   * selection of Date range without rows has no Zoom into this, as its query would return nothing (DEC-ED-94 (5)).
   * Before anything is selected, how to select.
   *
   * Write a Note on the selection, its Scope filled in with it (DEC-UX-420): `note` is its button, between Zoom into this
   * and Dig into it, given the selection and its conditions, as the sentence reads them; the cell gives it to whoever may
   * write Notes.
   *
   * A selection is a stretch of days or steps by default (Volume over time, Date range); a chart that selects something
   * else, such as a tile of the treemap of Nulls, says what it selected as conditions and in words itself.
   */
  let {
    field,
    fields,
    selection,
    hint,
    weeks = '',
    conditions,
    counts,
    zoom,
    zoomTitle,
    digHref,
    onclear,
    note,
  }: {
    field: string;
    /** The fields of the Resource, for the sentence of the Row filter. */
    fields: readonly FilterField[];
    selection: S | null;
    /** How to select, before anything is selected. */
    hint: string;
    /** The ISO weeks a selection of weeks covers, such as `w46 – w48 2026`. */
    weeks?: string;
    /** The selection as conditions of the Row filter; by default the day, or between its first and its last day. */
    conditions?: (selection: S) => Condition[];
    /** What the selection holds, in words; by default its days or steps and its rows. */
    counts?: (selection: S) => string;
    /** Opens the query of the selection in the query sheet; left out, there is no Zoom into this. */
    zoom?: () => void;
    /** What the query of Zoom into this holds, as its title; by default its query on what is selected. */
    zoomTitle?: string;
    digHref?: string;
    onclear: () => void;
    /** Write a Note on the selection: its button, given the selection and its conditions. */
    note?: Snippet<[S, Condition[]]>;
  } = $props();

  /** A stretch of days or steps, the selection of a chart over time. */
  const stretchOf = (one: S) => one as unknown as ChartSelection;
  const held = $derived.by(() => {
    if (!selection) return '';
    if (counts) return counts(selection);
    const stretch = stretchOf(selection);
    const steps = t('edaV2.sel.steps', { unit: stretch.unit, count: stretch.count });
    const rows = stretch.rows > 0 ? t('edaV2.sel.rows', { count: stretch.rows }) : t('edaV2.sel.noRows');
    return [`${steps}${weeks ? ` (${weeks})` : ''}`, rows, ...(stretch.current ? [t('edaV2.sel.current', { unit: stretch.unit })] : [])].join(' · ');
  });
  const conditionsNow = $derived(selection ? (conditions ? conditions(selection) : conditionsOf(field, stretchOf(selection))) : []);
</script>

{#if selection}
  <div class="selon" aria-live="polite">
    <div class="selt">
      <b>{t('edaV2.sel.title')}</b>
      <RowFilterSentence conditions={conditionsNow} {fields} />
      <span class="meta">{held}</span>
    </div>
    <div class="acts">
      {#if zoom}
        <Button title={zoomTitle ?? t('edaV2.sel.zoom.title')} onclick={zoom}><Icon name="magnifying-glass-plus" />{t('edaV2.zoom')}</Button>
      {/if}
      {@render note?.(selection, conditionsNow)}
      {#if digHref}
        <Button variant="outline" href={digHref} title={t('edaV2.sel.dig.title')}><Icon name="shovel" />{t('edaV2.sel.dig')}</Button>
      {/if}
      <button type="button" class="clear" aria-label={t('edaV2.sel.clear')} title={t('edaV2.sel.clear')} onclick={onclear}><Icon name="x" /></button>
    </div>
  </div>
{:else}
  <p class="hint"><Icon name="cursor-click" />{hint}</p>
{/if}

<style>
  /* Under the chart, in its frame, as the prototype has it (.c2-sel in edav2-cell.css). */
  .selon { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 16px; padding: 10px 16px 12px; border-top: 1px solid var(--tint-hover); font-size: var(--text-small); }
  .selt { flex: 1 1 320px; min-width: 0; line-height: 1.5; }
  .selt b { font-weight: var(--weight-medium); }
  .selt .meta { display: block; font-size: var(--text-meta); color: var(--text-muted); }
  .acts { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
  .clear { display: inline-grid; place-items: center; width: 32px; height: 32px; border: 0; border-radius: var(--radius-pill); background: none; color: var(--text-secondary); cursor: pointer; }
  .clear:hover { background: var(--tint-hover); }
  .hint { display: flex; align-items: center; gap: 8px; margin: 0; padding: 10px 16px 12px; border-top: 1px solid var(--tint-hover); font-size: var(--text-meta); color: var(--text-muted); }
</style>
