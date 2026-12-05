<script lang="ts">
  import type { Condition, FilterField } from '@datahub/contracts/row-filter';
  import { queryLines } from './rowFilter.js';

  /**
   * The Row filter as the condition of a query, for whoever wants to see it (point 13 of OP-UX-157, DEC-RC-38): `where`
   * and its conditions joined by and, each value a named parameter, never in the SQL itself; under it a comment per
   * parameter with its type and value. A condition still to complete has no SQL yet.
   */
  let { conditions, fields }: { conditions: readonly Condition[]; fields: readonly FilterField[] } = $props();

  const lines = $derived(queryLines(conditions, fields));
</script>

<pre class="rf-query">{#each lines as line, index (index)}{#if index > 0}{'\n'}{/if}<span class:comment={line.comment}>{line.text}</span>{/each}</pre>

<style>
  .rf-query { margin: 0; padding: 10px 12px; border-radius: var(--radius-sm); background: var(--surface-solid); font: 12px/1.6 var(--font-mono); color: var(--text-primary);
    white-space: pre-wrap; overflow-wrap: break-word; }
  .comment { color: var(--text-muted); }
</style>
