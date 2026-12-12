<script lang="ts">
  import { portal } from '@datahub/ui/foundations/portal.js';
  import { tick, type Snippet } from 'svelte';

  /**
   * A word in the line of a Resource that opens a list under it (DEC-UX-453, DEC-UX-454): rows or totals, the period of
   * a date, "field" at the end of Group by, "measure" at the end of Measures, and Add a Resource. The list closes as the
   * Menu button's does (DEC-UX-294); it hangs on the page, so that the lines, which scroll with the SQL, do not cut it
   * off. What the list holds is its own: `children` gets the function that closes it.
   */
  let {
    label,
    kind = 'word',
    width = 340,
    open = $bindable(false),
    trigger,
    children,
  }: {
    /** The name of the word and of its list, for a screen reader. */
    label: string;
    /** A word of a sentence, a dashed "+ field" at the end of a list, or Add a Resource. */
    kind?: 'word' | 'more' | 'add';
    width?: number;
    open?: boolean;
    trigger: Snippet;
    /** What the list holds, given the function that closes it; `false` leaves the focus where it went, as a sheet opens. */
    children: Snippet<[(back?: boolean) => void]>;
  } = $props();

  let root: HTMLSpanElement | undefined = $state();
  let button: HTMLButtonElement | undefined = $state();
  let menu: HTMLDivElement | undefined = $state();
  const id = `pick-${Math.random().toString(36).slice(2, 9)}`;
  /** Where the list hangs: under the word, within the window. */
  let place = $state({ left: 0, top: 0 });

  const entries = (): HTMLElement[] => [...(menu?.querySelectorAll<HTMLElement>('[role^="menuitem"]:not([aria-disabled="true"]), [role="radio"]:not([disabled]), input, .pick-go') ?? [])];

  async function show(): Promise<void> {
    const box = button?.getBoundingClientRect();
    if (box) place = { left: Math.max(12, Math.min(box.left, innerWidth - width - 12)), top: box.bottom + 6 };
    open = true;
    await tick();
    (entries().find((one) => one.getAttribute('aria-checked') === 'true') ?? entries()[0])?.focus();
  }

  function close(back = true): void {
    open = false;
    if (back) button?.focus();
  }

  function onmenukey(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close();
      return;
    }
    if (event.key === 'Tab') {
      if (!(event.target instanceof HTMLInputElement) && !(event.target as HTMLElement | null)?.classList.contains('pick-go')) close(false);
      return;
    }
    if (event.target instanceof HTMLInputElement) return;
    const list = entries();
    const at = list.indexOf(document.activeElement as HTMLElement);
    const go = (to: number) => {
      event.preventDefault();
      list[(to + list.length) % list.length]?.focus();
    };
    if (event.key === 'ArrowDown') go(at + 1);
    else if (event.key === 'ArrowUp') go(at - 1);
    else if (event.key === 'Home') go(0);
    else if (event.key === 'End') go(list.length - 1);
  }

  // Hanging on the page, the list closes as what holds its word scrolls.
  $effect(() => {
    if (!open) return;
    const away = (event: Event) => {
      if (!(event.target instanceof Node && menu?.contains(event.target))) close(false);
    };
    document.addEventListener('scroll', away, true);
    return () => document.removeEventListener('scroll', away, true);
  });

  function onwindowclick(event: MouseEvent): void {
    if (open && root && !root.contains(event.target as Node) && !menu?.contains(event.target as Node)) close(false);
  }
</script>

<svelte:window onclick={onwindowclick} onresize={() => open && close(false)} />

<span class="wrap" bind:this={root}>
  <button
    bind:this={button}
    type="button"
    class={kind}
    class:open
    aria-haspopup="menu"
    aria-expanded={open}
    aria-controls={id}
    aria-label={label}
    onclick={() => (open ? close() : void show())}
    onkeydown={(event) => {
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        void show();
      }
    }}
  >
    {@render trigger()}
  </button>
  {#if open}
    <div bind:this={menu} {id} class="menu" role="menu" aria-label={label} tabindex="-1" onkeydown={onmenukey} {@attach portal} style:left="{place.left}px" style:top="{place.top}px" style:width="{width}px">
      {@render children(close)}
    </div>
  {/if}
</span>

<style>
  .wrap { position: relative; display: inline-flex; min-width: 0; }
  button { display: inline-flex; align-items: center; gap: 4px; border: 0; background: none; cursor: pointer; white-space: nowrap; font-family: var(--font-family); }
  button :global(.caret) { display: inline-flex; }
  button :global(.caret .icon) { font-size: 10px; color: var(--text-muted); }
  /* A word of the sentence, as the Row filter has its words: the white box only on hover, or while its list is open */
  .word { height: 26px; padding: 0 4px 0 5px; border-radius: var(--radius-chip); font-size: var(--text-small); color: var(--text-secondary); }
  .word:hover, .word.open { background: var(--surface-solid); color: var(--text-primary); }
  .word.open, .word:focus-visible { outline: 2px solid var(--text-secondary); outline-offset: 1px; }
  /* At the end of a list: "+ field", "+ measure" */
  .more { height: 24px; margin-left: 8px; padding: 0 6px 0 7px; border-radius: var(--radius-pill); box-shadow: 0 0 0 1px var(--tint-active); font-size: var(--text-meta); color: var(--text-muted); }
  .more:hover { background: var(--tint-hover); color: var(--text-primary); }
  .more.open, .more:focus-visible { outline: 2px solid var(--text-secondary); outline-offset: 1px; }
  .more :global(.icon) { font-size: 11px; }
  /* Add a Resource, the last of the lines */
  .add { gap: 6px; margin: 1px 0 1px 12px; padding: 2px 8px; border-radius: var(--radius-pill); font-size: var(--text-meta); color: var(--text-muted); }
  .add:hover, .add.open { color: var(--text-primary); background: var(--tint-hover); }
  .add.open, .add:focus-visible { outline: 2px solid var(--text-secondary); outline-offset: 1px; }
  .menu { position: fixed; z-index: 40; max-width: calc(100vw - 24px); padding: 6px; border-radius: var(--radius-md); background: var(--surface-solid);
    outline: 1px solid var(--tint-active); box-shadow: var(--sheet-shadow); font-family: var(--font-family); white-space: normal; }
</style>
