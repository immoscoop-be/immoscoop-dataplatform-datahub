<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import type { IconName } from '../foundations/icons.js';
  import { t } from '../foundations/texts.svelte.js';
  import IconButton from '../primitives/IconButton.svelte';
  import type { Format, WrittenText } from './markdownEditor.js';

  /**
   * A text in Markdown being written, shown as it will read (Markdown editor, DEC-UX-415, TR-CO-11), with Milkdown:
   * Markdown formats as it is typed, with Milkdown's keys, and four buttons, a heading, bold, italic and a list; no link
   * can be added, and there is no switch to the Markdown. What it gives is Markdown, and a maximum length counts that
   * Markdown. Under it, only where the text is shown.
   */
  let {
    id,
    value = $bindable(),
    label,
    note,
    placeholder = '',
    maxlength,
    autofocus = false,
    onkeydown,
  }: {
    /** Of the field, for whoever leads to it: focusing it puts the cursor in the text. */
    id?: string;
    value: string;
    label: string;
    /** Where the text is shown. */
    note?: string;
    /** What to write, while it is empty. */
    placeholder?: string;
    maxlength?: number;
    autofocus?: boolean;
    /** Each key pressed in the text, before the editor acts on it. */
    onkeydown?: (event: KeyboardEvent) => void;
  } = $props();

  let host: HTMLDivElement;
  let text: WrittenText | undefined;
  /** The cursor asked for in the text before Milkdown was there. */
  let wanted = false;
  /** The Markdown as the editor last gave it. */
  let given = untrack(() => value);

  const BUTTONS: readonly { icon: IconName; key: string; format: Format }[] = [
    { icon: 'text-h', key: 'markdown.heading', format: 'heading' },
    { icon: 'text-b', key: 'markdown.bold', format: 'bold' },
    { icon: 'text-italic', key: 'markdown.italic', format: 'italic' },
    { icon: 'list-bullets', key: 'markdown.list', format: 'list' },
  ];

  onMount(() => {
    let gone = false;
    // Milkdown loads the first time an editor is shown, in a part of the build of its own (TR-CO-11).
    void import('./markdownEditor.js').then(({ writeMarkdown }) => {
      if (gone) return;
      text = writeMarkdown(host, {
        value: given,
        label,
        placeholder,
        maxlength: () => maxlength,
        autofocus: autofocus || wanted,
        onchange: (markdown) => {
          given = markdown;
          value = markdown;
        },
        onkeydown: (event) => onkeydown?.(event),
      });
    });
    return () => {
      gone = true;
      text?.destroy();
    };
  });

  // A text given from outside, such as a form that starts again, takes the place of what is written.
  $effect(() => {
    const now = value;
    untrack(() => {
      if (now !== given) text?.replace(now);
      given = now;
    });
  });
</script>

<div class="editor">
  <div class="bar" role="toolbar" aria-label={t('markdown.toolbar', { label })}>
    {#each BUTTONS as button (button.key)}
      <IconButton icon={button.icon} label={t(button.key)} onclick={() => text?.format(button.format)} />
    {/each}
  </div>
  <div class="body" {id} bind:this={host} tabindex="-1" onfocus={() => (text ? text.focus() : (wanted = true))}></div>
</div>
{#if note}<p class="note">{note}</p>{/if}

<style>
  .editor { border-radius: var(--radius-field); background: var(--surface-solid); outline: 1px solid var(--tint-active); }
  .editor:focus-within { outline: 1.5px solid var(--text-muted); }
  .bar { display: flex; align-items: center; gap: 2px; padding: 4px 6px; border-bottom: 1px solid var(--tint-hover); }
  .bar :global(.icon-button) { width: 28px; height: 28px; font-size: 15px; }
  .body { min-height: 150px; padding: 10px 12px; box-sizing: border-box; cursor: text; }
  .body:focus { outline: none; }
  /* The text in the look of the Markdown text, every heading one kind of heading. */
  .body :global(.doc) { position: relative; min-height: 128px; outline: none; white-space: pre-wrap; overflow-wrap: anywhere; font-size: var(--text-small); line-height: 1.6;
    color: var(--text-secondary); }
  .body :global(.doc > :first-child) { margin-top: 0; }
  .body :global(.doc :is(h1, h2, h3, h4, h5, h6)) { font-size: var(--text-body); font-weight: var(--weight-medium); color: var(--text-primary); margin: 12px 0 4px; }
  .body :global(.doc p) { margin: 0 0 8px; }
  .body :global(.doc :is(ul, ol)) { margin: 0 0 8px; padding-left: 20px; }
  .body :global(.doc li), .body :global(.doc li > p) { margin: 0; }
  .body :global(.doc a) { color: var(--text-primary); text-underline-offset: 3px; }
  .body :global(.doc strong) { color: var(--text-primary); font-weight: var(--weight-medium); }
  .body :global(.doc em) { font-style: italic; }
  .body :global(.doc code) { font-family: var(--font-mono); font-size: .92em; background: var(--surface-sub); padding: 1px 5px; border-radius: var(--radius-pill); }
  .body :global(.doc pre) { margin: 0 0 8px; padding: 8px 12px; background: var(--surface-sub); border-radius: var(--radius-sm); white-space: pre-wrap; }
  .body :global(.doc pre code) { background: none; padding: 0; border-radius: 0; }
  .body :global(.ProseMirror-hideselection *::selection) { background: transparent; }
  /* Its placeholder, while the text is empty. */
  .body :global(.doc:has(> p:only-child > br.ProseMirror-trailingBreak:only-child)::before) { content: attr(data-placeholder); position: absolute; color: var(--text-muted); font-style: italic;
    pointer-events: none; }
  .note { margin: 6px 0 0; font-size: var(--text-meta); color: var(--text-muted); line-height: 1.6; }
</style>
