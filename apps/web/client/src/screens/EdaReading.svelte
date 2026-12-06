<script lang="ts">
  import Icon from '@datahub/ui/foundations/Icon.svelte';
  import { t } from '@datahub/ui/foundations/texts.svelte.js';
  import { OWNER_READINGS, type OwnerReading } from '../lib/eda.js';

  /**
   * The mark of who works on the EDA, in the foot of the card of a result (FR-ED-32, DEC-UX-382, DEC-ED-78): Seen,
   * shown as chosen once given; chosen again, whoever shows it takes the mark away. The readings Expected, Known and A
   * problem are gone (DEC-RC-45).
   */
  let {
    chosen,
    waiting = false,
    busy = false,
    label,
    onchoose,
  }: {
    /** The mark given, if any. */
    chosen: OwnerReading | null;
    /** Whether the result waits to be seen. */
    waiting?: boolean;
    busy?: boolean;
    /** What is read, for a screen reader, such as the field. */
    label: string;
    onchoose: (reading: OwnerReading) => void;
  } = $props();
</script>

<div class="readings" class:waiting role="group" aria-label={label}>
  {#each OWNER_READINGS as option (option.reading)}
    <button
      type="button"
      class="reading"
      class:on={chosen === option.reading}
      aria-pressed={chosen === option.reading}
      title={t(option.means)}
      disabled={busy}
      onclick={() => onchoose(option.reading)}><Icon name={option.icon} />{t(option.button)}</button
    >
  {/each}
</div>

<style>
  .readings { display: flex; flex-wrap: wrap; gap: 6px; flex: none; }
  .reading { display: inline-flex; align-items: center; gap: 6px; padding: 6px 13px; border: 0; border-radius: var(--radius-pill); cursor: pointer;
    font: var(--weight-medium) var(--text-small) var(--font-family); color: var(--text-primary); background: var(--surface-solid); box-shadow: 0 0 0 1px var(--tint-active); }
  .reading:hover { box-shadow: 0 0 0 1.5px var(--text-secondary); }
  .reading:focus-visible { outline: 2px solid var(--text-secondary); outline-offset: 2px; }
  .reading.on { background: var(--text-primary); color: var(--surface-solid); box-shadow: none; }
  .readings:not(.waiting) .reading:not(.on) { color: var(--text-muted); box-shadow: 0 0 0 1px var(--tint-hover); }
  .reading:disabled { cursor: progress; }
  /* On a narrow card the readings go under the question, each under the other (DEC-UX-382). */
  @container (max-width: 560px) {
    .readings { flex-direction: column; width: 100%; }
    .reading { justify-content: center; }
  }
</style>
