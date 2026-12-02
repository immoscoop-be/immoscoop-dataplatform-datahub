<script lang="ts">
  import { PITFALL_MAX } from '@datahub/contracts/eda';
  import { untrack } from 'svelte';
  import { NO_PASSWORD_MANAGER } from '@datahub/ui/foundations/fields.js';
  import { t } from '@datahub/ui/foundations/texts.svelte.js';
  import Button from '@datahub/ui/primitives/Button.svelte';

  /**
   * The form of one pitfall (DEC-RC-36, DEC-UX-390): its text alone, how the data is easily misread and what to do
   * instead, in inline Markdown, never which rows (DEC-ED-41); the rule shows on a hover over its label (DEC-UX-394).
   * The same form on the Resource Card and, bare, in the sheet of a reading of the EDA, which has one Save
   * (DEC-UX-388).
   */
  let {
    text = '',
    busy = false,
    label,
    saveLabel = '',
    onsave = () => {},
    oncancel = () => {},
    bare = false,
    onchange,
    id,
  }: {
    text?: string;
    busy?: boolean;
    label: string;
    saveLabel?: string;
    onsave?: (text: string) => void;
    oncancel?: () => void;
    /** Without its frame and buttons, in a sheet that has one Save. */
    bare?: boolean;
    /** Each change of its text, for a form that saves elsewhere. */
    onchange?: (text: string) => void;
    /** The id of its field, for whoever leads to it. */
    id?: string;
  } = $props();

  // The text it starts from; what the User types is its own from then on.
  let value = $state(untrack(() => text));
  $effect(() => {
    onchange?.(value);
  });
  const empty = $derived(value.trim() === '');

  function save(event: SubmitEvent) {
    event.preventDefault();
    if (!empty) onsave(value.trim());
  }
</script>

<form class="form" class:bare aria-label={label} onsubmit={save}>
  <label class="field">
    <span><b class="hint" title={t('pitfalls.rule')}>{t('pitfalls.text')}</b></span>
    <!-- svelte-ignore a11y_autofocus -->
    <textarea
      {...NO_PASSWORD_MANAGER}
      {id}
      bind:value
      rows="3"
      maxlength={PITFALL_MAX}
      autofocus={!bare}
      placeholder={t('pitfalls.text.hint')}
      onkeydown={(event) => event.key === 'Escape' && !bare && oncancel()}
    ></textarea>
    <small class="meta">{t('pitfalls.markdown')}</small>
  </label>
  {#if !bare}
    <div class="foot">
      <span class="meta">{t('gaps.history')}</span>
      <Button variant="quiet" onclick={oncancel}>{t('collection.cancel')}</Button>
      <Button type="submit" disabled={busy || empty}>{saveLabel}</Button>
    </div>
  {/if}
</form>

<style>
  .form { display: flex; flex-direction: column; gap: 12px; padding: 14px 16px; border-radius: var(--radius-md); outline: 1.5px solid var(--text-secondary); outline-offset: -1.5px; background: var(--surface-solid); }
  .form.bare { padding: 0; outline: 0; background: none; }
  .field { display: flex; flex-direction: column; gap: 5px; min-width: 0; }
  .field > span { font-size: var(--text-meta); color: var(--text-muted); }
  .hint { font-weight: var(--weight-regular); cursor: help; text-decoration: underline dotted var(--text-muted); text-underline-offset: 3px; }
  textarea { box-sizing: border-box; width: 100%; resize: vertical; font: var(--text-small) var(--font-family); line-height: 1.5; color: var(--text-primary); background: var(--surface-solid); border: 1px solid var(--tint-active);
    border-radius: var(--radius-field); padding: 7px 10px; }
  textarea:focus { outline: 2px solid var(--text-secondary); outline-offset: 1px; }
  .meta { font-size: var(--text-meta); color: var(--text-muted); }
  .foot { display: flex; align-items: center; gap: 8px; }
  .foot .meta { flex: 1; }
</style>
