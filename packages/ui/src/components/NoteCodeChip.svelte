<script lang="ts">
  import Icon from '../foundations/Icon.svelte';
  import { t } from '../foundations/texts.svelte.js';
  import { NOTE_LOOK, type NoteMark, statusKey, TYPE_KEYS } from './notes.js';

  /**
   * The Note Code chip (DEC-UX-423, notes-components): the chip of a Note wherever it is named, its type as icon and
   * colour and its code; a Note no longer in force, a fixed Issue, a closed Gap or one removed, muted and struck through.
   * On hover its type, status and title. With `onopen` a click opens the Note; inside a row that opens it too, the click
   * stays the chip's.
   */
  let { note, onopen }: { note: NoteMark; onopen?: (() => void) | undefined } = $props();

  const look = $derived(NOTE_LOOK[note.type]);
  const status = $derived(statusKey(note));
  const title = $derived(`${t(TYPE_KEYS[note.type])}${status ? ` · ${t(status)}` : ''}: ${note.title}`);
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
    }}><Icon name={note.inForce ? look.icon : look.past} /><span class="mono">{note.code}</span></button
  >
{:else}
  <span class="ncode {look.tone}" class:past={!note.inForce} {title}><Icon name={note.inForce ? look.icon : look.past} /><span class="mono">{note.code}</span></span>
{/if}

<style>
  .ncode { display: inline-flex; align-items: center; gap: 5px; padding: 2px 8px 2px 7px; border-radius: var(--radius-pill); border: 0; font: var(--weight-medium) var(--text-meta) var(--font-family);
    white-space: nowrap; line-height: 1.6; vertical-align: baseline; }
  .ncode :global(.icon) { font-size: 12px; }
  .mono { font-size: 11px; letter-spacing: .02em; }
  .obs { color: var(--text-secondary); background: var(--tint-hover); }
  .gap { color: var(--col-slate); background: color-mix(in srgb, var(--col-slate) 12%, var(--surface-solid)); }
  .iss { color: var(--signal-urgent); background: color-mix(in srgb, var(--signal-urgent) 11%, var(--surface-solid)); }
  .past { color: var(--text-muted); background: var(--tint-hover); }
  .past .mono { text-decoration: line-through; text-decoration-thickness: 1px; }
  button { cursor: pointer; }
  button:hover { outline: 1px solid currentColor; outline-offset: -1px; }
  button:focus-visible { outline: 2px solid var(--text-secondary); outline-offset: 1px; }
</style>
