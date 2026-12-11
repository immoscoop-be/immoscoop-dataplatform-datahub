<script lang="ts">
  import { renderLog } from '@datahub/contracts/log';
  import { currentLanguage, t } from '@datahub/ui/foundations/texts.svelte.js';
  import { day } from '@datahub/ui/foundations/when.js';
  import Loading from '@datahub/ui/primitives/Loading.svelte';
  import type { LogEntry } from '../../lib/catalogue.js';

  /**
   * The History of one Clearance or one Classification (DEC-PL-35): the entries of the Log of its Collection about it,
   * newest first, under every name it had, each with its day and its text in the language of the User.
   */
  let { load, oncount }: { load: () => Promise<LogEntry[]>; oncount?: (count: number) => void } = $props();

  let entries: LogEntry[] | undefined = $state();
  let failed = $state(false);

  $effect(() => {
    const reading = load;
    entries = undefined;
    failed = false;
    Promise.resolve().then(reading).then(
      (read) => {
        if (reading !== load) return;
        entries = read;
        oncount?.(read.length);
      },
      () => {
        if (reading === load) failed = true;
      },
    );
  });
</script>

{#if failed}
  <p class="meta" role="alert">{t('clearance.history.failed')}</p>
{:else if entries === undefined}
  <Loading />
{:else if entries.length === 0}
  <p class="meta">{t('clearance.history.empty')}</p>
{:else}
  <ol class="hists">
    {#each entries as entry, index (index)}
      <li class="hist"><span class="meta">{day(entry.at, currentLanguage())}</span><span>{renderLog(entry.logId, entry.params, currentLanguage())}</span></li>
    {/each}
  </ol>
{/if}

<style>
  .hists { display: flex; flex-direction: column; margin: 10px 0 0; padding: 0; list-style: none; }
  .hist { display: grid; grid-template-columns: 110px minmax(0, 1fr); gap: 12px; padding: 9px 2px; border-bottom: 1px solid var(--tint-hover); font-size: var(--text-small); }
</style>
