<script lang="ts" module>
  import type { IconName } from '@datahub/ui/foundations/icons.js';

  /** A heading in the menu of a choice, or one of its items: one of a kind, or one of several. */
  export type PickItem =
    | { section: string }
    | { key: string; label: string; icon?: IconName; hint?: string; mono?: boolean; several?: boolean; on: boolean; run: () => void };
</script>

<script lang="ts">
  import Icon from '@datahub/ui/foundations/Icon.svelte';
  import type { Snippet } from 'svelte';
  import { tick } from 'svelte';

  /**
   * A choice on a line card (DEC-UX-441): a pill that opens its menu on a click. An item of one kind does it and closes
   * the menu; an item of several, a Classification of the fields, stays open to choose more. Escape, Tab or a click
   * beside it closes it, as the Menu button does (DEC-UX-294). Read-only, it is the words alone.
   */
  let {
    label,
    items,
    note,
    readonly = false,
    children,
  }: {
    /** What it chooses, for a screen reader: "Fields". */
    label: string;
    items: readonly PickItem[];
    /** A line under the menu, such as why fields by name need one Resource. */
    note?: string;
    readonly?: boolean;
    children: Snippet;
  } = $props();

  let open = $state(false);
  let root: HTMLSpanElement | undefined = $state();
  let button: HTMLButtonElement | undefined = $state();
  let menu: HTMLDivElement | undefined = $state();
  const id = `pick-${Math.random().toString(36).slice(2, 9)}`;

  const entries = (): HTMLButtonElement[] => [...(menu?.querySelectorAll<HTMLButtonElement>('button') ?? [])];

  async function show(): Promise<void> {
    open = true;
    await tick();
    (entries().find((one) => one.getAttribute('aria-checked') === 'true') ?? entries()[0])?.focus();
  }

  function close(back = true): void {
    open = false;
    if (back) button?.focus();
  }

  function choose(item: Extract<PickItem, { key: string }>): void {
    if (!item.several) close();
    item.run();
  }

  function onmenukey(event: KeyboardEvent): void {
    const list = entries();
    const at = list.indexOf(document.activeElement as HTMLButtonElement);
    const go = (to: number) => {
      event.preventDefault();
      list[(to + list.length) % list.length]?.focus();
    };
    if (event.key === 'ArrowDown') go(at + 1);
    else if (event.key === 'ArrowUp') go(at - 1);
    else if (event.key === 'Home') go(0);
    else if (event.key === 'End') go(list.length - 1);
    else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close();
    } else if (event.key === 'Tab') close(false);
  }

  function onwindowclick(event: MouseEvent): void {
    if (open && root && !root.contains(event.target as Node)) close(false);
  }
</script>

<svelte:window onclick={onwindowclick} />

{#if readonly}
  <span class="pick ro">{@render children()}</span>
{:else}
  <span class="wrap" bind:this={root}>
    <button
      bind:this={button}
      type="button"
      class="pick"
      class:open
      aria-haspopup="menu"
      aria-expanded={open}
      aria-controls={id}
      title={label}
      onclick={() => (open ? close() : void show())}
      onkeydown={(event) => {
        if (event.key === 'ArrowDown') {
          event.preventDefault();
          void show();
        }
      }}
    >
      {@render children()}<span class="caret"><Icon name="caret-down" /></span>
    </button>
    {#if open}
      <div bind:this={menu} {id} class="menu" role="menu" aria-label={label} tabindex="-1" onkeydown={onmenukey}>
        {#each items as item, index (index)}
          {#if 'section' in item}
            <p class="section">{item.section}</p>
          {:else}
            <button type="button" role={item.several ? 'menuitemcheckbox' : 'menuitemradio'} aria-checked={item.on} tabindex="-1" class:on={item.on} onclick={() => choose(item)}>
              {#if item.icon}<Icon name={item.icon} />{/if}<span class:mono={item.mono}>{item.label}</span>{#if item.on}<span class="check"><Icon name="check" /></span>{/if}{#if item.hint}<span class="hint">{item.hint}</span>{/if}
            </button>
          {/if}
        {/each}
        {#if note}<p class="note">{note}</p>{/if}
      </div>
    {/if}
  </span>
{/if}

<style>
  .wrap { position: relative; display: inline-block; }
  .pick { display: inline-flex; align-items: center; flex-wrap: wrap; gap: 5px; padding: 4px 8px 4px 10px; border: 0; border-radius: var(--radius-pill); background: var(--surface-solid);
    box-shadow: 0 0 0 1px var(--tint-active); font: var(--text-small) var(--font-family); color: var(--text-primary); cursor: pointer; text-align: left; }
  .pick:hover { background: var(--tint-active); }
  .pick.open { outline: 2px solid var(--text-secondary); outline-offset: 1px; }
  .pick:focus-visible { outline: 2px solid var(--text-secondary); outline-offset: 1px; }
  .pick.ro { background: none; box-shadow: none; padding-left: 0; cursor: default; }
  .pick :global(.icon) { color: var(--text-secondary); }
  .caret { display: inline-flex; font-size: 10px; }
  .caret :global(.icon) { color: var(--text-muted); }
  .menu { position: absolute; z-index: 30; top: calc(100% + 6px); left: 0; width: max-content; min-width: 260px; max-width: 420px; max-height: 360px; overflow: auto; padding: 6px;
    border-radius: var(--radius-md); background: var(--surface-solid); outline: 1px solid var(--tint-active); box-shadow: var(--sheet-shadow); }
  .section { margin: 0; padding: 8px 8px 4px; font-size: var(--text-meta); color: var(--text-muted); }
  .section:not(:first-child) { margin-top: 4px; border-top: 1px solid var(--tint-hover); }
  .menu button { all: unset; box-sizing: border-box; display: flex; align-items: center; gap: 8px; width: 100%; padding: 7px 8px; border-radius: var(--radius-sm);
    font-size: var(--text-small); color: var(--text-primary); cursor: pointer; }
  .menu button:hover, .menu button:focus-visible { background: var(--tint-hover); }
  .menu button:focus-visible { outline: 2px solid var(--text-secondary); outline-offset: -2px; }
  .menu button.on { font-weight: var(--weight-medium); }
  .check { display: inline-flex; }
  .hint { margin-left: auto; padding-left: 14px; font-size: var(--text-meta); color: var(--text-muted); font-weight: var(--weight-regular); }
  .mono { font-family: var(--font-mono); font-size: var(--text-meta); }
  .note { margin: 4px 0 0; padding: 8px 8px 4px; border-top: 1px solid var(--tint-hover); font-size: var(--text-meta); color: var(--text-muted); max-width: 380px; }
</style>
