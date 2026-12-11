<script lang="ts">
  import Icon from '../foundations/Icon.svelte';
  import { t } from '../foundations/texts.svelte.js';
  import { NOTE_LOOK, type NoteMark, statusKey, TYPE_KEYS } from './notes.js';

  /**
   * The Note Code chip (DEC-UX-423, notes-components): the chip of a Note wherever it is named, its type as icon and
   * colour and its code; a Note no longer in force, a fixed Issue, a closed Gap or one removed, muted and struck through.
   * On hover its type, status and title. With `onopen` a click opens the Note; inside a row that opens it too, the click
   * stays the chip's. A Note that names a Hidden Field carries the eye-slash of Columns after its code, with why on
   * its hover (EC-RC-03, DEC-UX-433); only the Owner Unit and the Data Team get such a Note.
   */
  let { note, onopen }: { note: NoteMark; onopen?: (() => void) | undefined } = $props();

  const look = $derived(NOTE_LOOK[note.type]);
  const status = $derived(statusKey(note));
  const title = $derived(`${t(TYPE_KEYS[note.type])}${status ? ` · ${t(status)}` : ''}: ${note.title}`);
  const hidden = $derived(t('note.hiddenField'));
</script>

{#if onopen}
  <button
    type="button"
    class="ncode {look.tone}"
    class:past={!note.inForce}
    {title}
    onclick={(event) => {
      event.stopPropagation();
      onopen();
    }}><Icon name={note.inForce ? look.icon : look.past} /><span class="mono">{note.code}</span>{#if note.hiddenField}<span class="eye" role="img" title={hidden} aria-label={hidden}><Icon name="eye-slash" /></span>{/if}</button
  >
{:else}
  <span class="ncode {look.tone}" class:past={!note.inForce} {title}
    ><Icon name={note.inForce ? look.icon : look.past} /><span class="mono">{note.code}</span>{#if note.hiddenField}<span class="eye" role="img" title={hidden} aria-label={hidden}><Icon name="eye-slash" /></span>{/if}</span
  >
{/if}

<style>
  .ncode { display: inline-flex; align-items: center; gap: 5px; padding: 2px 8px 2px 7px; border-radius: var(--radius-pill); border: 0; font: var(--weight-medium) var(--text-meta) var(--font-family);
    white-space: nowrap; line-height: 1.6; vertical-align: baseline; }
  .ncode :global(.icon) { font-size: 12px; }
  .mono { font-size: 11px; letter-spacing: .02em; }
  .eye { display: inline-flex; margin-left: 1px; }
  .obs { color: var(--text-secondary); background: var(--tint-hover); }
  .gap { color: var(--col-slate); background: color-mix(in srgb, var(--col-slate) 12%, var(--surface-solid)); }
  .iss { color: var(--signal-urgent); background: color-mix(in srgb, var(--signal-urgent) 11%, var(--surface-solid)); }
  .past { color: var(--text-muted); background: var(--tint-hover); }
  .past .mono { text-decoration: line-through; text-decoration-thickness: 1px; }
  button { cursor: pointer; }
  button:hover { outline: 1px solid currentColor; outline-offset: -1px; }
  button:focus-visible { outline: 2px solid var(--text-secondary); outline-offset: 1px; }
</style>
