<script lang="ts">
  import { renderLog } from '@datahub/contracts/log';
  import { currentLanguage, t } from '@datahub/ui/foundations/texts.svelte.js';
  import { day } from '@datahub/ui/foundations/when.js';
  import Loading from '@datahub/ui/primitives/Loading.svelte';
  import type { LogEntry } from '../../lib/catalogue.js';

  /**
   * The History of one Clearance or one Classification (DEC-PL-35): the entries of the Log of its Collection about it,
   * newest first, under every name it had, each with its day and its text in the language of the User. With `say`, an
   * entry that says what changed shows one row per change, the name of who made it first, all on its day (DEC-PL-42); an
   * entry it says nothing of keeps the text of the Log.
   */
  let {
    load,
    say,
    onread,
    oncount,
  }: {
    load: () => Promise<LogEntry[]>;
    /** The sentences of an entry after the name of who made it; null to show the text of the Log. */
    say?: (entry: LogEntry) => string[] | null;
    /** The entries once read, for the names they need. */
    onread?: (entries: LogEntry[]) => void;
    /** How many rows it shows. */
    oncount?: (count: number) => void;
  } = $props();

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
        onread?.(read);
      },
      () => {
        if (reading === load) failed = true;
      },
    );
  });

  /** One row of the History: its day, who made the change or null for the text of the Log, and what it says. */
  interface Row {
    at: string;
    actor: string | null;
    text: string;
  }

  const rows: Row[] | undefined = $derived(
    entries?.flatMap((entry): Row[] => {
      const said = say?.(entry) ?? null;
      if (said) return said.map((text) => ({ at: entry.at, actor: entry.params.actor ?? '', text }));
      return [{ at: entry.at, actor: null, text: renderLog(entry.logId, entry.params, currentLanguage()) }];
    }),
  );

  $effect(() => {
    if (rows) oncount?.(rows.length);
  });
</script>

{#if failed}
  <p class="meta" role="alert">{t('clearance.history.failed')}</p>
{:else if rows === undefined}
  <Loading />
{:else if rows.length === 0}
  <p class="meta">{t('clearance.history.empty')}</p>
{:else}
  <ol class="hists">
    {#each rows as row, index (index)}
      <li class="hist"><span class="meta">{day(row.at, currentLanguage())}</span><span>{#if row.actor !== null}<b>{row.actor}</b>{' '}{/if}{row.text}</span></li>
    {/each}
  </ol>
{/if}

<style>
  .hists { display: flex; flex-direction: column; margin: 10px 0 0; padding: 0; list-style: none; }
  .hist { display: grid; grid-template-columns: 110px minmax(0, 1fr); gap: 12px; padding: 9px 2px; border-bottom: 1px solid var(--tint-hover); font-size: var(--text-small); }
  .hist b { font-weight: var(--weight-medium); }
</style>
