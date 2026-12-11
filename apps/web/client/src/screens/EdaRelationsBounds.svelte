<script lang="ts">
  import { RELATIONSHIP_LIMITS, type ManyToManyResult } from '@datahub/contracts/eda';
  import { NO_PASSWORD_MANAGER } from '@datahub/ui/foundations/fields.js';
  import Icon from '@datahub/ui/foundations/Icon.svelte';
  import Sentence from '@datahub/ui/foundations/Sentence.svelte';
  import { t } from '@datahub/ui/foundations/texts.svelte.js';
  import Button from '@datahub/ui/primitives/Button.svelte';
  import { boundsFrom } from '../lib/edaRelations.js';

  /**
   * The ranges the groups of a many to many are made of, on the grey of its row (DEC-ED-65): per side the lower bounds
   * as chips, proposed by Data Hub or set by the Owner, with Change. Change makes them editable, the first always 1, up
   * to 6 per side; Run again groups by the bounds set, Cancel leaves them as they were.
   */
  let {
    many,
    field,
    resource,
    list,
    busy = false,
    onrun,
  }: {
    many: ManyToManyResult;
    field: string;
    /** The Display Names of the Resource of the EDA and of the list. */
    resource: string;
    list: string;
    busy?: boolean;
    /** Runs it again with these bounds; without it, they cannot be changed here. */
    onrun?: (bounds: { left: number[]; right: number[] }) => void;
  } = $props();

  type Side = 'left' | 'right';
  let editing = $state<Record<Side, string[]> | null>(null);
  /** The bounds as typed, with one empty place to add one, up to the most groups a side has. */
  const places = (typed: string[]) => (typed.length < RELATIONSHIP_LIMITS.groups && typed.at(-1)?.trim() !== '' ? [...typed, ''] : typed);
  function change(): void {
    editing = { left: many.bounds.left.map(String), right: many.bounds.right.map(String) };
  }
  function type(side: Side, index: number, value: string): void {
    if (!editing) return;
    const typed = [...editing[side]];
    typed[index] = value;
    editing = { ...editing, [side]: typed };
  }
  const left = $derived(editing ? boundsFrom(editing.left) : null);
  const right = $derived(editing ? boundsFrom(editing.right) : null);
  function run(): void {
    if (!left || !right || !onrun) return;
    onrun({ left, right });
    editing = null;
  }
  const entities = $derived(many.entities.join(' + '));
</script>

{#snippet side(name: Side)}
  {@const bounds = many.bounds[name]}
  <p class="side">
    <span class="lbl">{t(name === 'left' ? 'eda.rel.bounds.by' : 'eda.rel.bounds.andBy')}</span>
    {#if editing}
      {#each places(editing[name]) as typed, index (index)}
        <input
          {...NO_PASSWORD_MANAGER}
          class="chip"
          type="number"
          min="1"
          step="1"
          inputmode="numeric"
          aria-label={t('eda.rel.bounds.bound', { index: index + 1, side: name })}
          value={index === 0 ? '1' : typed}
          disabled={index === 0}
          oninput={(event) => type(name, index, event.currentTarget.value)}
        />
      {/each}
    {:else}
      {#each bounds as bound (bound)}<span class="chip">{bound}</span>{/each}
    {/if}
    <span class="what">
      {#if name === 'left'}
        {#if entities}<Sentence key="eda.rel.bounds.left" names={{ field, entities }} />{:else}<Sentence key="eda.rel.bounds.left.row" names={{ field }} />{/if}
      {:else}
        {t('eda.rel.bounds.right', { resource, list })}
      {/if}
    </span>
    {#if !editing}<span class="prop">{t(many.bounds.proposed[name] ? 'eda.rel.bounds.proposed' : 'eda.rel.bounds.set')}</span>{/if}
  </p>
{/snippet}

<div class="bounds" class:editing={editing !== null} role="group" aria-label={t('eda.rel.bounds.label', { field })}>
  {@render side('left')}
  {@render side('right')}
  <p class="foot">
    {#if editing}
      <Button disabled={!left || !right || busy} onclick={run}><Icon name="arrows-clockwise" />{t('eda.run.again')}</Button>
      <Button variant="quiet" onclick={() => (editing = null)}>{t('eda.rel.bounds.cancel')}</Button>
      <span class:warn={!left || !right}>{t(!left || !right ? 'eda.rel.bounds.invalid' : 'eda.rel.bounds.editing')}</span>
    {:else}
      {#if onrun}<Button variant="outline" disabled={busy} onclick={change}><Icon name="pencil-simple" />{t('eda.rel.bounds.change')}</Button>{/if}
      <span>{t('eda.rel.bounds.about')}</span>
    {/if}
  </p>
</div>

<style>
  .bounds { margin: 12px 0 0; font-size: var(--text-meta); color: var(--text-muted); }
  .side { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin: 0; }
  .side + .side { margin-top: 6px; }
  .lbl { min-width: 64px; }
  .chip { display: inline-block; box-sizing: border-box; min-width: 22px; padding: 1px 8px; border: 0; border-radius: var(--radius-pill); background: var(--surface-solid); box-shadow: inset 0 0 0 1px var(--tint-active);
    font: 11.5px/18px var(--font-mono); text-align: center; color: var(--text-primary); }
  input.chip { width: 52px; box-shadow: inset 0 0 0 1px var(--text-secondary); -moz-appearance: textfield; appearance: textfield; }
  input.chip::-webkit-inner-spin-button, input.chip::-webkit-outer-spin-button { -webkit-appearance: none; margin: 0; }
  input.chip:disabled { box-shadow: inset 0 0 0 1px var(--tint-active); color: var(--text-muted); }
  input.chip:focus { outline: 2px solid var(--text-primary); outline-offset: 1px; }
  .what { color: var(--text-secondary); }
  .prop { padding: 0 6px; border-radius: var(--radius-pill); font-size: 10.5px; line-height: 16px; outline: 1px dashed var(--text-muted); outline-offset: -1px; }
  .foot { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin: 10px 0 0; line-height: 1.45; }
  .foot :global(.button) { font-size: var(--text-meta); }
  .warn { color: var(--signal-warn); }
</style>
