<script lang="ts">
  import type { Snippet } from 'svelte';
  import Breadcrumb, { type Step } from '@datahub/ui/components/Breadcrumb.svelte';
  import Icon from '@datahub/ui/foundations/Icon.svelte';
  import type { IconName } from '@datahub/ui/foundations/icons.js';

  /**
   * A secondary page (DEC-UX-434), such as a tool of Admin: the title in a panel of its own, in the secondary colour
   * (DEC-UX-435), with the big outline icon of the page (DEC-UX-436) and the breadcrumb, the title, its line and the
   * chips beside it, the actions on the right. Under it, the content in a panel of its own, which scrolls while the
   * title stays put. The main area of the App shell gives up its own glass for the two.
   */
  let {
    icon,
    steps,
    title,
    lead,
    chips,
    actions,
    children,
  }: {
    /** The outline icon of the page, the same as where the page is chosen, such as the tool in the panel of Admin. */
    icon: IconName;
    /** Where the page sits. */
    steps: readonly Step[];
    title: string;
    /** The line under the title: what the page is for. */
    lead?: Snippet;
    /** The chips under the line, such as the environment. */
    chips?: Snippet;
    /** What the page does as a whole, on the right of the title. */
    actions?: Snippet;
    children: Snippet;
  } = $props();
</script>

<div class="secondary-page">
  <header class="head">
    <span class="mark"><Icon name={icon} /></span>
    <Breadcrumb {steps} />
    <div class="title">
      <div class="what">
        <h1 class="page-title">{title}</h1>
        {#if lead}<p class="meta lead">{@render lead()}</p>{/if}
      </div>
      {#if actions}<div class="actions">{@render actions()}</div>{/if}
    </div>
    {#if chips}<div class="chips">{@render chips()}</div>{/if}
  </header>
  <div class="body">{@render children()}</div>
</div>

<style>
  .secondary-page { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: var(--space-gap); }
  .head { flex-shrink: 0; display: grid; grid-template-columns: auto minmax(0, 1fr); column-gap: 22px; align-items: center; padding: 18px 30px 20px;
    border-radius: var(--radius-xl); background: var(--secondary-tint); color: var(--text-on-secondary); }
  .head > :not(.mark) { grid-column: 2; }
  .mark { grid-column: 1; grid-row: 1 / span 3; display: inline-flex; font-size: 84px; }
  .head :global(.breadcrumb), .head :global(.breadcrumb a) { color: color-mix(in srgb, var(--text-on-secondary) 85%, transparent); }
  .head :global(.breadcrumb a:hover) { color: var(--text-on-secondary); }
  .title { display: flex; align-items: flex-start; gap: 10px; margin-top: 6px; flex-wrap: wrap; }
  .what { flex: 1; min-width: 280px; }
  .lead { display: block; margin: 4px 0 0; line-height: 1.5; max-width: 760px; color: color-mix(in srgb, var(--text-on-secondary) 90%, transparent); }
  .actions { display: flex; align-items: center; gap: 8px; }
  .chips { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; margin-top: 10px; }
  .head :global(.chip.status) { background: color-mix(in srgb, var(--text-on-secondary) 14%, transparent); color: var(--text-on-secondary);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--text-on-secondary) 55%, transparent); }
  .body { flex: 1; min-height: 0; overflow: auto; padding: 22px 30px 26px; border-radius: var(--radius-xl); background: var(--surface-glass); }
  .body > :global(:first-child) { margin-top: 0; }
  /* Over a picture or a flowing background, the content panel blurs it lightly, as the frames do (DEC-UX-34). */
  :global(.main.blur) > .secondary-page > .body { -webkit-backdrop-filter: var(--blur-frame); backdrop-filter: var(--blur-frame); }
</style>
