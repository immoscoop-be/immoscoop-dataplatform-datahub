<script lang="ts">
  import Icon from '@datahub/ui/foundations/Icon.svelte';
  import { portal } from '@datahub/ui/foundations/portal.js';
  import { t } from '@datahub/ui/foundations/texts.svelte.js';
  import { tick } from 'svelte';
  import type { FieldChoice, NotCleared } from '../lib/sources.js';

  /**
   * The word field at the end of the fields of a line (DEC-UX-444): it opens every field the User is offered of the
   * Resource, to tick or untick, a field not cleared for them greyed with why; a field Not Offered is not there. A click
   * ticks or unticks at once and the list stays open, as the marks of a Message do (DEC-UX-294). The first tick makes the
   * fields the User's choice, no longer following the SQL (DEC-SR-57). It hangs on the page, so that the lines, which
   * scroll with the SQL, do not cut it off.
   */
  let {
    name,
    choices,
    ontick,
  }: {
    /** The name of the Resource. */
    name: string;
    choices: readonly FieldChoice[];
    ontick: (field: string, on: boolean) => void;
  } = $props();

  let open = $state(false);
  let root: HTMLSpanElement | undefined = $state();
  let button: HTMLButtonElement | undefined = $state();
  let menu: HTMLDivElement | undefined = $state();
  const id = `fields-${Math.random().toString(36).slice(2, 9)}`;
  const WIDTH = 340;
  let place = $state({ left: 0, top: 0 });
  /** Only one field ticked: it stays, as a line reads at least one. */
  const last = $derived(choices.filter((choice) => choice.ticked).length <= 1);

  const why = (notCleared: NotCleared): string =>
    notCleared.why === 'blocked' ? t('query.source.fields.notCleared.blocked', { by: notCleared.by }) : t(notCleared.why === 'none' ? 'query.source.fields.notCleared.none' : 'query.source.fields.notCleared.someRows');
  /** Why a field cannot be ticked or unticked now; null when it can. */
  const off = (choice: FieldChoice): string | null => (choice.ticked ? (last ? t('query.source.fields.last') : null) : choice.notCleared ? why(choice.notCleared) : null);

  const entries = (): HTMLButtonElement[] => [...(menu?.querySelectorAll<HTMLButtonElement>('[role="menuitemcheckbox"]') ?? [])];

  async function show(): Promise<void> {
    const box = button?.getBoundingClientRect();
    if (box) place = { left: Math.max(12, Math.min(box.left, innerWidth - WIDTH - 12)), top: box.bottom + 6 };
    open = true;
    await tick();
    entries()[0]?.focus();
  }

  function close(back = true): void {
    open = false;
    if (back) button?.focus();
  }

  function toggle(choice: FieldChoice): void {
    if (off(choice) !== null) return;
    ontick(choice.field, !choice.ticked);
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
    class="more"
    class:open
    aria-haspopup="menu"
    aria-expanded={open}
    aria-controls={id}
    aria-label={t('query.source.fields.of', { name })}
    onclick={() => (open ? close() : void show())}
    onkeydown={(event) => {
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        void show();
      }
    }}
  >
    <Icon name="plus" />{t('query.source.fields.word')}<span class="caret"><Icon name="caret-down" /></span>
  </button>
  {#if open}
    <div
      bind:this={menu}
      {id}
      class="menu"
      role="menu"
      aria-label={t('query.source.fields.of', { name })}
      tabindex="-1"
      onkeydown={onmenukey}
      {@attach portal}
      style:left="{place.left}px"
      style:top="{place.top}px"
      style:width="{WIDTH}px"
    >
      <p class="head">{t('query.source.fields.head', { name })}</p>
      <div class="list">
        {#each choices as choice (choice.field)}
          {@const reason = off(choice)}
          <button
            type="button"
            role="menuitemcheckbox"
            aria-checked={choice.ticked}
            aria-disabled={reason !== null}
            tabindex="-1"
            class:off={!choice.ticked && choice.notCleared !== null}
            title={reason ?? undefined}
            onclick={() => toggle(choice)}
          >
            <span class="box" aria-hidden="true">{#if choice.ticked}<Icon name="check" />{/if}</span>
            <span class="name">{choice.field}</span>
            {#if choice.personal}<Icon name="fingerprint-simple" />{/if}
            {#if choice.notCleared}<span class="hint">{why(choice.notCleared)}</span>{/if}
          </button>
        {/each}
      </div>
    </div>
  {/if}
</span>

<style>
  .wrap { position: relative; display: inline-flex; }
  .more { display: inline-flex; align-items: center; gap: 4px; height: 24px; margin-left: 8px; padding: 0 6px 0 7px; border: 0; border-radius: var(--radius-pill); background: none;
    box-shadow: 0 0 0 1px var(--tint-active); font: var(--text-meta) var(--font-family); color: var(--text-muted); cursor: pointer; white-space: nowrap; }
  .more:hover { background: var(--tint-hover); color: var(--text-primary); }
  .more.open, .more:focus-visible { outline: 2px solid var(--text-secondary); outline-offset: 1px; }
  .more :global(.icon) { font-size: 11px; }
  .caret { display: inline-flex; }
  .caret :global(.icon) { font-size: 10px; }
  .menu { position: fixed; z-index: 40; max-width: calc(100vw - 24px); padding: 6px; border-radius: var(--radius-md); background: var(--surface-solid);
    outline: 1px solid var(--tint-active); box-shadow: var(--sheet-shadow); font-family: var(--font-family); white-space: normal; }
  .head { margin: 0; padding: 8px 8px 6px; font-size: var(--text-meta); color: var(--text-muted); }
  .list { max-height: 320px; overflow-y: auto; }
  .menu button { all: unset; box-sizing: border-box; display: flex; align-items: center; gap: 8px; width: 100%; padding: 6px 8px; border-radius: var(--radius-sm); font-size: var(--text-small);
    color: var(--text-primary); cursor: pointer; }
  .menu button:hover:not([aria-disabled='true']), .menu button:focus-visible { background: var(--tint-hover); }
  .menu button:focus-visible { outline: 2px solid var(--text-secondary); outline-offset: -2px; }
  .menu button[aria-disabled='true'] { cursor: not-allowed; }
  .menu button.off { color: var(--text-muted); }
  .box { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 14px; height: 14px; border-radius: var(--radius-mark); box-shadow: inset 0 0 0 1.5px var(--text-muted);
    font-size: 10px; color: var(--text-primary); }
  [aria-checked='true'] .box { box-shadow: inset 0 0 0 1.5px var(--text-primary); }
  .name { font: 12.5px var(--font-mono); }
  .menu button > :global(.icon) { font-size: 12px; color: var(--text-secondary); }
  .menu button.off > :global(.icon) { color: var(--text-muted); }
  .hint { margin-left: auto; padding-left: 14px; font-size: var(--text-meta); color: var(--text-muted); text-align: right; }
</style>
