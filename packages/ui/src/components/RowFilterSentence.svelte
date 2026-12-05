<script lang="ts">
  import type { Condition, FilterField } from '@datahub/contracts/row-filter';
  import { sentenceParts } from './rowFilter.js';

  /**
   * The Row filter read back in words (point 13 of OP-UX-157), where a scope is read: "the rows where `week_start` is
   * from 2 Mar 2026 until 15 Mar 2026 and `lead_source` is null", or "every row". Names and values in the font of
   * names, a day as Data Hub writes it, the "and" between conditions in bold. It is part of a sentence, such as
   * "Holds on …" of a Note.
   */
  let { conditions, fields }: { conditions: readonly Condition[]; fields: readonly FilterField[] } = $props();

  const parts = $derived(sentenceParts(conditions, fields));
</script>

<span class="rf-sentence">{#each parts as part, index (index)}{#if 'name' in part}<span class="mono">{part.name}</span>{:else if 'strong' in part}<b>{part.strong}</b>{:else if 'symbol' in part}{part.symbol}{:else}{part.text}{/if}{/each}</span>

<style>
  .rf-sentence .mono, .rf-sentence b { color: var(--text-primary); }
  .rf-sentence b { font-weight: var(--weight-medium); }
</style>
