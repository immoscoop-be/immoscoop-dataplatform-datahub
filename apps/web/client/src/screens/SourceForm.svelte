<script lang="ts">
  import type { GrantForm } from '@datahub/contracts/clearance';
  import Icon from '@datahub/ui/foundations/Icon.svelte';
  import type { IconName } from '@datahub/ui/foundations/icons.js';
  import { portal } from '@datahub/ui/foundations/portal.js';
  import { t } from '@datahub/ui/foundations/texts.svelte.js';
  import { tick } from 'svelte';
  import { type FieldLine, type FormChoice, formSaid, personalSaid } from '../lib/sources.js';

  /**
   * The form of a personal field in the line of its Resource (DEC-UX-444): a word after the field that opens a list, as
   * is, masked and hashed, each with how a value looks in it, the most open the User may see first; a form above what
   * they may see is greyed, with why; or leave it out, which makes the fields the User's choice (DEC-SR-57). Under it,
   * which Clearance gives the most open form. A field asked above what the
   * User gets now carries a warning (DEC-UX-447). Read-only, it is the word alone. The list closes as the Menu button's
   * does (DEC-UX-294); it hangs on the page, so that the lines, which scroll with the SQL, do not cut it off.
   */
  let {
    line,
    choices,
    readonly = false,
    onchoose,
    onleave,
    leaveOff = null,
  }: {
    line: FieldLine;
    choices: readonly FormChoice[];
    readonly?: boolean;
    onchoose: (form: GrantForm) => void;
    /** Leave it out of the line (FR-SR-80); absent, the list does not offer it. */
    onleave?: () => void;
    /** Why it cannot be left out now, as the last field of its line; null when it can. */
    leaveOff?: string | null;
  } = $props();

  const ICONS: Record<GrantForm, IconName> = { view: 'eye', masked: 'asterisk', hashed: 'hash' };

  let open = $state(false);
  let root: HTMLSpanElement | undefined = $state();
  let button: HTMLButtonElement | undefined = $state();
  let menu: HTMLDivElement | undefined = $state();
  const id = `form-${Math.random().toString(36).slice(2, 9)}`;
  const WIDTH = 360;
  /** Where the list hangs: under the word, within the window. */
  let place = $state({ left: 0, top: 0 });
  /** The most open form the User may ask, which the list says. */
  const most = $derived(choices.find((choice) => choice.allowed)?.form ?? null);

  const entries = (): HTMLButtonElement[] => [...(menu?.querySelectorAll<HTMLButtonElement>('button:not([aria-disabled="true"])') ?? [])];

  async function show(): Promise<void> {
    const box = button?.getBoundingClientRect();
    if (box) place = { left: Math.max(12, Math.min(box.left, innerWidth - WIDTH - 12)), top: box.bottom + 6 };
    open = true;
    await tick();
    (entries().find((one) => one.getAttribute('aria-checked') === 'true') ?? entries()[0])?.focus();
  }

  function close(back = true): void {
    open = false;
    if (back) button?.focus();
  }

  function choose(choice: FormChoice): void {
    if (!choice.allowed) return;
    close();
    if (choice.form !== line.asked) onchoose(choice.form);
  }

  function leave(): void {
    if (leaveOff !== null || !onleave) return;
    close();
    onleave();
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

{#if readonly}
  <span class="form ro" class:short={line.short}>{#if line.short}<Icon name="warning" />{:else}<Icon name={ICONS[line.asked]} />{/if}{formSaid(line.asked)}</span>
{:else}
  <span class="wrap" bind:this={root}>
    <button
      bind:this={button}
      type="button"
      class="form"
      class:open
      class:short={line.short}
      aria-haspopup="menu"
      aria-expanded={open}
      aria-controls={id}
      aria-label={t('query.source.form.of', { field: line.field, form: formSaid(line.asked) })}
      onclick={() => (open ? close() : void show())}
      onkeydown={(event) => {
        if (event.key === 'ArrowDown') {
          event.preventDefault();
          void show();
        }
      }}
    >
      {#if line.short}<Icon name="warning" />{:else}<Icon name={ICONS[line.asked]} />{/if}{formSaid(line.asked)}<span class="caret"><Icon name="caret-down" /></span>
    </button>
    {#if open}
      <div
        bind:this={menu}
        {id}
        class="menu"
        role="menu"
        aria-label={t('query.source.form.menu', { field: line.field })}
        tabindex="-1"
        onkeydown={onmenukey}
        {@attach portal}
        style:left="{place.left}px"
        style:top="{place.top}px"
        style:width="{WIDTH}px"
      >
        <p class="head"><span class="mono">{line.field}</span> · {personalSaid(line.classification)}</p>
        {#each choices as choice (choice.form)}
          <button
            type="button"
            role="menuitemradio"
            aria-checked={choice.form === line.asked}
            aria-disabled={!choice.allowed}
            tabindex="-1"
            class:on={choice.form === line.asked}
            class:off={!choice.allowed}
            title={choice.allowed ? undefined : t('query.source.form.above')}
            onclick={() => choose(choice)}
          >
            <Icon name={ICONS[choice.form]} /><span>{formSaid(choice.form)}</span>{#if choice.form === line.asked}<span class="check"><Icon name="check" /></span>{/if}
            <span class="hint" class:mono={choice.example !== null}
              >{choice.form === most ? t('query.source.form.most') : !choice.allowed ? t('query.source.form.above') : (choice.example ?? '')}</span
            >
          </button>
        {/each}
        {#if onleave}
          <button type="button" role="menuitem" tabindex="-1" aria-disabled={leaveOff !== null} class:off={leaveOff !== null} title={leaveOff ?? undefined} onclick={leave}
            ><Icon name="x" /><span>{t('query.source.form.leave')}</span></button
          >
        {/if}
        {#if line.gets.by && most}
          <p class="note">{t('query.source.form.through', { form: formSaid(most).replace(/^./, (first) => first.toUpperCase()), by: line.gets.by })}</p>
        {/if}
      </div>
    {/if}
  </span>
{/if}

<style>
  .wrap { position: relative; display: inline-flex; }
  .form { display: inline-flex; align-items: center; gap: 4px; margin-left: 4px; padding: 1px 6px 1px 7px; border: 0; border-radius: var(--radius-pill); background: var(--surface-sub);
    box-shadow: 0 0 0 1px var(--tint-active); font: var(--weight-medium) var(--text-meta) var(--font-family); color: var(--text-primary); cursor: pointer; white-space: nowrap; }
  .form:hover { background: var(--tint-active); }
  .form.open, .form:focus-visible { outline: 2px solid var(--text-secondary); outline-offset: 1px; }
  .form.ro { cursor: default; box-shadow: none; }
  .form.short { box-shadow: 0 0 0 1.5px var(--signal-warn); }
  .form :global(.icon) { font-size: 12px; color: var(--text-secondary); }
  .form.short :global(.icon) { color: var(--signal-warn); }
  .caret { display: inline-flex; }
  .caret :global(.icon) { font-size: 10px; color: var(--text-muted); }
  .menu { position: fixed; z-index: 40; max-width: calc(100vw - 24px); padding: 6px; border-radius: var(--radius-md); background: var(--surface-solid);
    outline: 1px solid var(--tint-active); box-shadow: var(--sheet-shadow); font-family: var(--font-family); white-space: normal; }
  .head { margin: 0; padding: 8px 8px 6px; font-size: var(--text-meta); color: var(--text-muted); }
  .menu button { all: unset; box-sizing: border-box; display: flex; align-items: center; gap: 8px; width: 100%; padding: 7px 8px; border-radius: var(--radius-sm); font-size: var(--text-small);
    color: var(--text-primary); cursor: pointer; }
  .menu button:hover:not(.off), .menu button:focus-visible { background: var(--tint-hover); }
  .menu button:focus-visible { outline: 2px solid var(--text-secondary); outline-offset: -2px; }
  .menu button.on { font-weight: var(--weight-medium); }
  .menu button.off { color: var(--text-muted); cursor: not-allowed; }
  .menu button :global(.icon) { color: var(--text-secondary); }
  .menu button.off :global(.icon) { color: var(--text-muted); }
  .check { display: inline-flex; }
  .hint { margin-left: auto; padding-left: 14px; font-size: var(--text-meta); color: var(--text-muted); font-weight: var(--weight-regular); }
  .mono { font-family: var(--font-mono); }
  .head .mono { font-size: 11.5px; }
  .note { margin: 4px 0 0; padding: 8px 8px 4px; border-top: 1px solid var(--tint-hover); font-size: var(--text-meta); line-height: 1.5; color: var(--text-secondary); }
</style>
