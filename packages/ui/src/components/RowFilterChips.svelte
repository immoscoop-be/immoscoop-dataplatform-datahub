<script lang="ts">
  import type { Condition, FilterField } from '@datahub/contracts/row-filter';
  import Icon from '../foundations/Icon.svelte';
  import { t } from '../foundations/texts.svelte.js';
  import { chipOf } from './rowFilter.js';

  /**
   * The Row filter read back short, for a row of a table (point 13 of OP-UX-157): one chip per condition, its field and
   * the rest with the symbol of its operator, `lead_count ≥ 10`; a day with its calendar and a period as short as the
   * language writes it, `week_start 2–15 Mar 2026`; a list with its first three values and how many more. On hover, the
   * condition in words. Without a condition, one chip: every row.
   */
  let {
    conditions,
    fields,
    every,
  }: {
    conditions: readonly Condition[];
    fields: readonly FilterField[];
    /** What no condition means where it is used: "Every row" unless given. */
    every?: string;
  } = $props();

  const chips = $derived(conditions.map((condition) => chipOf(condition, fields)));
</script>

<span class="rf-chips">
  {#each chips as chip, index (index)}
    <span class="rf-chip" title={chip.title}
      >{#if chip.day}<Icon name="calendar-blank" />{/if}<span class="mono">{chip.field}</span>{#if chip.rest.length}{' '}{#each chip.rest as part, at (at)}{#if 'name' in part}<span
              class="mono">{part.name}</span
            >{:else if 'symbol' in part}<span class="sym">{part.symbol}</span>{:else if 'strong' in part}{part.strong}{:else}{part.text}{/if}{/each}{/if}</span
    >
  {:else}
    <span class="rf-chip">{every ?? t('rowFilter.chips.every')}</span>
  {/each}
</span>

<style>
  .rf-chips { display: flex; flex-wrap: wrap; gap: 5px; }
  .rf-chip { display: inline-flex; align-items: center; gap: 5px; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; padding: 2px 9px;
    border-radius: var(--radius-pill); background: var(--surface-solid); font-size: var(--text-meta); color: var(--text-secondary); }
  .rf-chip .mono { font-size: 11px; color: var(--text-primary); }
  .rf-chip .sym { font: 11.5px var(--font-mono); color: var(--text-muted); }
  .rf-chip :global(.icon) { font-size: 11px; color: var(--text-muted); }
</style>
