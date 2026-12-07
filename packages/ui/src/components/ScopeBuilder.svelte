<script lang="ts">
  import type { Condition, FilterField } from '@datahub/contracts/row-filter';
  import Icon from '../foundations/Icon.svelte';
  import { t } from '../foundations/texts.svelte.js';
  import RowFilter from './RowFilter.svelte';

  /**
   * The Scope builder (DEC-UX-423, notes-components): which rows a Note holds on, with the Row filter (DEC-UX-422), and
   * which fields it is about, as chips with a × and "+ a field"; without a field, those rows as a whole, such as rows
   * that are missing. A field it was about that left the Resource stays, until it is taken off (FR-RC-40).
   */
  let {
    conditions = $bindable([]),
    about = $bindable([]),
    fields,
    complete = $bindable(true),
    strict = false,
    today,
  }: {
    conditions?: Condition[];
    about?: string[];
    /** Every field of the Resource, in its order. */
    fields: readonly FilterField[];
    /** Whether every condition is complete, as the Row filter says. */
    complete?: boolean;
    /** Marks everything missing or wrong at once, as at Save. */
    strict?: boolean;
    today?: string;
  } = $props();

  const uid = $props.id();
  const left = $derived(fields.filter((field) => !about.includes(field.name)));
</script>

<div class="scope">
  <div class="part">
    <p class="label">{t('rowFilter.label')}</p>
    <p class="hint">{t('note.scope.rowsHint')}</p>
    <RowFilter bind:conditions bind:complete {fields} {strict} {today} label={t('rowFilter.label')} empty={t('note.scope.every')} />
  </div>
  <div class="part">
    <p class="label" id="{uid}-about">{t('note.scope.aboutLabel')}</p>
    <p class="hint">{t('note.scope.aboutHint')}</p>
    <div class="about" role="group" aria-labelledby="{uid}-about">
      {#each about as name (name)}
        <span class="fchip"
          >{name}<button type="button" class="x" aria-label={t('note.scope.notAbout', { field: name })} title={t('note.scope.notAbout', { field: name })} onclick={() => (about = about.filter((one) => one !== name))}
            ><Icon name="x" /></button
          ></span
        >
      {:else}
        <span class="whole">{t('note.scope.wholeLabel')}</span>
      {/each}
      {#if left.length}
        <select
          aria-label={t('note.scope.addField')}
          value=""
          onchange={(event) => {
            const name = event.currentTarget.value;
            event.currentTarget.value = '';
            if (name && !about.includes(name)) about = [...about, name];
          }}
        >
          <option value="">{t('note.scope.addFieldOption')}</option>
          {#each left as field (field.name)}<option value={field.name}>{field.name}</option>{/each}
        </select>
      {/if}
    </div>
  </div>
</div>

<style>
  .scope { display: flex; flex-direction: column; gap: 14px; }
  .label { margin: 0 0 2px; font-size: var(--text-small); font-weight: var(--weight-medium); color: var(--text-primary); }
  .hint { margin: 0 0 8px; font-size: var(--text-meta); color: var(--text-muted); }
  .about { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
  .fchip { display: inline-flex; align-items: center; gap: 4px; padding: 3px 4px 3px 10px; border-radius: var(--radius-pill); background: var(--surface-solid); font: 12px var(--font-mono);
    color: var(--text-primary); }
  .x { width: 20px; height: 20px; border-radius: 50%; border: 0; background: none; color: var(--text-muted); cursor: pointer; display: grid; place-items: center; font-size: 11px; }
  .x:hover { background: var(--tint-active); color: var(--text-primary); }
  .x:focus-visible { outline: 2px solid var(--text-secondary); }
  .whole { margin: 0 6px 0 0; font-size: var(--text-small); color: var(--text-muted); }
  select { font: 12px var(--font-mono); color: var(--text-primary); background: var(--surface-solid); border: 1px solid var(--tint-active); border-radius: var(--radius-sm); padding: 4px 8px; }
</style>
