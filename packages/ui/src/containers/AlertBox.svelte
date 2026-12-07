<script lang="ts">
  import type { Snippet } from 'svelte';
  import Icon from '../foundations/Icon.svelte';
  import type { IconName } from '../foundations/icons.js';
  import { portal } from '../foundations/portal.js';
  import { t } from '../foundations/texts.svelte.js';
  import Button from '../primitives/Button.svelte';

  /**
   * The alert box (DEC-UX-386, DEC-UX-400): a short question with one action that cannot be undone, such as Remove on
   * the row of a field or Stop on an Excel key. A small window in the middle of the screen, over the page lightly
   * dimmed, with the glass of the quick window: an icon in a round of its colour, the question as its title, what
   * follows, what goes with it in a grey box, and Cancel and the action on the right, red where it removes. The focus
   * starts on Cancel; Escape, Cancel or a click beside it closes it.
   */
  let {
    title,
    icon = 'trash-fill',
    action,
    urgent = true,
    busy = false,
    onaction,
    oncancel,
    children,
    what,
    after,
  }: {
    /** The question, naming what it is about. */
    title: string;
    icon?: IconName;
    /** The action, such as "Remove". */
    action: string;
    /** Red, as for what removes. */
    urgent?: boolean;
    busy?: boolean;
    onaction: () => void;
    oncancel: () => void;
    /** What follows, in a sentence or two. */
    children?: Snippet;
    /** What goes with it, listed in a grey box, each with its chips. */
    what?: Snippet;
    /** One more sentence where needed, under what goes with it. */
    after?: Snippet;
  } = $props();

  let cancel: HTMLElement | undefined = $state();
  $effect(() => {
    // The focus starts on Cancel, and goes back to where it came from when it closes.
    const before = document.activeElement as HTMLElement | null;
    cancel?.querySelector<HTMLElement>('button')?.focus();
    return () => before?.focus?.();
  });
</script>

<!-- Caught first, so that Escape closes the alert box alone, not a sheet under it. -->
<svelte:window
  onkeydowncapture={(event) => {
    if (event.key !== 'Escape') return;
    event.stopImmediatePropagation();
    oncancel();
  }}
/>

<div class="over" {@attach portal}>
  <div class="backdrop" aria-hidden="true" onclick={oncancel}></div>
  <div class="box" class:urgent role="alertdialog" aria-modal="true" aria-label={title}>
    <span class="round" aria-hidden="true"><Icon name={icon} /></span>
    <h2>{title}</h2>
    {#if children}<div class="text">{@render children()}</div>{/if}
    {#if what}<div class="what">{@render what()}</div>{/if}
    {#if after}<div class="text">{@render after()}</div>{/if}
    <div class="foot">
      <span bind:this={cancel}><Button variant="quiet" onclick={oncancel}>{t('alert.cancel')}</Button></span>
      <Button variant={urgent ? 'danger' : 'primary'} disabled={busy} onclick={onaction}>{action}</Button>
    </div>
  </div>
</div>

<style>
  .backdrop { position: fixed; inset: 0; z-index: 40; background: var(--quick-backdrop); }
  .box { position: fixed; z-index: 41; top: 50%; left: 50%; transform: translate(-50%, -50%); width: min(460px, calc(100vw - 48px)); box-sizing: border-box;
    padding: 22px 22px 18px; border-radius: var(--radius-xl); background: var(--glass-solid); backdrop-filter: var(--blur-glass); -webkit-backdrop-filter: var(--blur-glass);
    outline: 1px solid var(--glass-edge); box-shadow: var(--glass-shadow); color: var(--text-primary); }
  .round { width: 40px; height: 40px; border-radius: var(--radius-pill); display: grid; place-items: center; font-size: 20px; margin-bottom: 12px;
    background: color-mix(in srgb, var(--text-secondary) 12%, transparent); color: var(--text-secondary); }
  .urgent .round { background: color-mix(in srgb, var(--signal-urgent) 12%, transparent); color: var(--signal-urgent); }
  h2 { margin: 0 0 6px; font-size: 17px; font-weight: var(--weight-medium); line-height: 1.35; }
  .text { font-size: var(--text-small); line-height: 1.5; color: var(--text-secondary); }
  .text :global(p) { margin: 0 0 10px; }
  .what { display: flex; flex-direction: column; gap: 6px; margin: 0 0 10px; padding: 10px 12px; border-radius: var(--radius-md); background: var(--surface-sub);
    font-size: var(--text-small); line-height: 1.45; }
  .foot { display: flex; justify-content: flex-end; gap: 8px; margin-top: 16px; }
</style>
