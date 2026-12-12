<script lang="ts">
  import Icon from '@datahub/ui/foundations/Icon.svelte';
  import { t } from '@datahub/ui/foundations/texts.svelte.js';
  import type { ChangeItem } from '../lib/groupGets.js';

  /**
   * What a Group changes for someone, or what its members lose (FR-PL-34, DEC-UX-456): a line per Collection with what
   * they gain, lose or get as before, and the mark personal data. Short, on one line under a suggestion; else a list,
   * under a member, in the hover on the cross, or when the Group is deleted.
   */
  let { items, short = false, lead }: { items: readonly ChangeItem[]; short?: boolean; lead?: string } = $props();

  const ICONS = { gain: 'plus-circle-fill', loss: 'minus-circle-fill', same: 'equals-fill' } as const;
</script>

{#if short}
  <span class="what">
    {#each items as item, index (index)}
      <span><span class="sign {item.kind}"><Icon name={ICONS[item.kind]} /></span>{item.text}{#if item.personal}{" "}{@render personal()}{/if}</span>
    {/each}
  </span>
{:else}
  <ul class="now">
    {#if lead}<li><span>{lead}</span></li>{/if}
    {#each items as item, index (index)}
      <li class={item.kind}><span class="sign"><Icon name={ICONS[item.kind]} /></span><span>{item.text}{#if item.personal}{" "}{@render personal()}{/if}</span></li>
    {/each}
  </ul>
{/if}

{#snippet personal()}
  <span class="pd"><Icon name="fingerprint-simple" />{t('group.gets.personal')}</span>
{/snippet}

<style>
  .what { display: flex; flex-wrap: wrap; gap: 2px 12px; margin-top: 3px; font-size: var(--text-meta); color: var(--text-secondary); }
  .what > span { display: inline-flex; align-items: center; gap: 4px; }
  .now { display: grid; gap: 2px; margin: 4px 0 0; padding: 0; list-style: none; font-size: inherit; line-height: 1.45; }
  .now li { display: flex; align-items: flex-start; gap: 6px; }
  .now .sign { flex: none; margin-top: 2px; font-size: 13px; }
  .sign { display: inline-flex; }
  .gain .sign, .sign.gain { color: var(--col-teal-ink); }
  .loss .sign, .sign.loss { color: var(--signal-warn); }
  .same .sign, .sign.same { color: var(--text-muted); }
  .pd { display: inline-flex; align-items: center; gap: 3px; margin-left: 6px; padding: 0 6px; border-radius: var(--radius-pill); background: var(--tint-hover); font-size: var(--text-meta); color: var(--text-secondary); white-space: nowrap; vertical-align: 1px; }
</style>
