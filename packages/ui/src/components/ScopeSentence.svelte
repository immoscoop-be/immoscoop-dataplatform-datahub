<script lang="ts">
  import type { Condition, FilterField } from '@datahub/contracts/row-filter';
  import Icon from '../foundations/Icon.svelte';
  import { t, tParts } from '../foundations/texts.svelte.js';
  import RowFilterQuery from './RowFilterQuery.svelte';
  import RowFilterSentence from './RowFilterSentence.svelte';

  /**
   * The Scope sentence (DEC-UX-423, notes-components): where a Note holds, as it is read everywhere but its builder,
   * "Holds on the rows where … and …; about `lead_source`.", or "about those rows as a whole" without a field. Folded
   * under it, for everyone who wants to see it, the condition of a query it becomes, each value a named parameter
   * (DEC-RC-38).
   */
  let { conditions, about, fields }: { conditions: readonly Condition[]; about: readonly string[]; fields: readonly FilterField[] } = $props();

  const ROWS = '\u0003rows';
  const ABOUT = '\u0003about';
  const parts = $derived(tParts('note.scope.sentence', {}, { rows: ROWS, about: ABOUT }));
  const aboutParts = $derived(about.length ? tParts('note.scope.about', {}, { fields: ABOUT }) : [{ text: t('note.scope.whole') }]);
</script>

<p class="sentence">
  {#each parts as part, index (index)}{#if 'name' in part && part.name === ROWS}<RowFilterSentence {conditions} {fields} />{:else if 'name' in part}{#each aboutParts as piece, at (at)}{#if 'name' in piece}{#each about as field, n (field)}{#if n > 0}{', '}{/if}<span
              class="mono">{field}</span
            >{/each}{:else}{piece.text}{/if}{/each}{:else}{part.text}{/if}{/each}
</p>
<details class="sql">
  <summary><Icon name="caret-right" />{t('note.scope.query')}</summary>
  <div class="query"><RowFilterQuery {conditions} {fields} /></div>
</details>

<style>
  .sentence { margin: 0; font-size: var(--text-small); line-height: 1.7; color: var(--text-secondary); }
  .sentence .mono { color: var(--text-primary); }
  details { margin-top: 10px; }
  summary { display: inline-flex; align-items: center; gap: 5px; font-size: var(--text-meta); color: var(--text-muted); cursor: pointer; list-style: none; }
  summary::-webkit-details-marker { display: none; }
  summary :global(.icon) { transition: transform var(--motion-fold); }
  details[open] summary :global(.icon) { transform: rotate(90deg); }
  summary:focus-visible { outline: 2px solid var(--text-secondary); border-radius: var(--radius-sm); }
  .query { margin-top: 8px; }
</style>
