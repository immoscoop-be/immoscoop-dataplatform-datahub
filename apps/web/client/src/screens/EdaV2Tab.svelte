<script lang="ts">
  import type { EdaView, OpenInQueryAsk, ProbeKey } from '@datahub/contracts/eda';
  import Icon from '@datahub/ui/foundations/Icon.svelte';
  import { currentLanguage, t } from '@datahub/ui/foundations/texts.svelte.js';
  import { day } from '@datahub/ui/foundations/when.js';
  import Button from '@datahub/ui/primitives/Button.svelte';
  import Loading from '@datahub/ui/primitives/Loading.svelte';
  import type { EdaClient } from '../lib/eda.js';
  import { type CellNotes, columnsOf } from '../lib/edaV2.js';
  import { type DigAt, edaCellPath, type EdaCell, type EdaSheetHow, edaTabPath } from '../lib/routes.js';
  import EdaDig from './EdaDig.svelte';
  import EdaV2Cell from './EdaV2Cell.svelte';
  import EdaV2Grid from './EdaV2Grid.svelte';

  /**
   * edaV2, the tab EDA of a Resource (docs/design/screens/edav2-resource.html): the EDA of the Resource, since the screens
   * of the first EDA are turned off (DEC-ED-114). Its head says who started it and what it still needs before
   * 4 · Explored; under it the grid of its fields and EDA-Probes, the page of one cell, or Dig into a selection of its
   * rows, which leads back to the cell it started from (FR-ED-20). Without an EDA yet, it starts one here.
   */
  let {
    id,
    view,
    cell,
    dig,
    mark,
    client,
    onview,
    onstart,
    go,
    onquery,
    canQuery = false,
    notes,
    choosesKeyFields = false,
  }: {
    /** The ID of the Resource. */
    id: string;
    /** Its EDA: undefined while it is read, null when it has none. */
    view: EdaView | null | undefined;
    /** The cell opened, from the address. */
    cell?: EdaCell;
    /** Dig into a selection of its rows, from the address (FR-ED-20). */
    dig?: DigAt;
    /** The field whose row the grid marks, back from a cell of it. */
    mark?: string;
    client: EdaClient;
    onview: (view: EdaView) => void;
    /** Starts its EDA; whether it started. */
    onstart: () => Promise<boolean>;
    go?: (path: string) => void;
    onquery?: (probe: ProbeKey, ask: OpenInQueryAsk, how?: EdaSheetHow) => Promise<void>;
    /** Whether the User may make a query (`queries.make`), for Query these rows of Dig into. */
    canQuery?: boolean;
    /** The Notes of the Resource, for the page of a cell (DEC-UX-420). */
    notes?: CellNotes;
    /** Whether the User may choose the Key Fields of the Resource on its Resource Card, for the page of a cell (DEC-ED-115). */
    choosesKeyFields?: boolean;
  } = $props();

  const language = $derived(currentLanguage());
  let starting = $state(false);
  let failed = $state(false);
  async function start(): Promise<void> {
    if (starting) return;
    starting = true;
    failed = !(await onstart());
    starting = false;
  }
  const hrefOf = (probe: ProbeKey, field: string): string => edaCellPath(id, probe, field);
</script>

{#if view === undefined}
  <Loading />
{:else if view === null}
  <section class="start">
    <Icon name="binoculars" />
    <b>{t('edaV2.start.title')}</b>
    <p>{t('edaV2.start.text')}</p>
    <Button disabled={starting} onclick={start}><Icon name="play-fill" />{t('edaV2.start.action')}</Button>
    {#if failed}<p class="failed" role="alert">{t('edaV2.start.failed')}</p>{/if}
  </section>
{:else if dig}
  <!-- Dig into runs as it opens, and again for another selection (TR-ED-12). -->
  {#key JSON.stringify(dig.selection)}
    <EdaDig {view} {dig} {client} go={go ?? (() => {})} {canQuery} />
  {/key}
{:else if cell}
  {#key `${cell.probe}:${cell.field}`}
    <EdaV2Cell
      {view}
      probe={cell.probe}
      field={cell.field}
      {client}
      {onview}
      {go}
      onquery={onquery ? (ask, how) => (how ? onquery(cell.probe, ask, how) : onquery(cell.probe, ask)) : undefined}
      part={cell.part}
      gridHref={edaTabPath(id, cell.field)}
      {hrefOf}
      {notes}
      {choosesKeyFields}
    />
  {/key}
{:else}
  <div class="head">
    <p class="meta">
      {t('edaV2.head.started', { date: day(view.startedAt, language), name: view.startedBy.name })}
      {#if view.status === 'explored' && view.exploredAt}{' '}{t('edaV2.head.explored', { date: day(view.exploredAt, language) })}{/if}
    </p>
    <div class="facts">
      {#if view.needed.total > view.needed.complete}
        <span class="fact need"><Icon name="circle-dashed" />{t('edaV2.head.needed', { count: view.needed.total - view.needed.complete, total: view.needed.total })}</span>
      {:else}
        <span class="fact"><Icon name="check-circle-fill" />{t('edaV2.head.allNeeded')}</span>
      {/if}
      <span class="fact"><Icon name="columns" />{t('edaV2.head.size', { fields: view.resource.fields.length, probes: columnsOf(view).length })}</span>
      <span class="tag" title={t('edaV2.head.tag.title')}>{t('edaV2.head.tag')}</span>
    </div>
  </div>
  {#if view.resource.modelType === null}
    <p class="quiet">{t('edaV2.noType')}</p>
  {:else}
    <EdaV2Grid {view} {mark} {hrefOf} />
  {/if}
{/if}

<style>
  .head { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 14px; padding: 2px 2px 14px; }
  .meta { flex: 1 1 320px; margin: 0; line-height: 1.5; font-size: var(--text-small); color: var(--text-secondary); }
  .facts { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
  .fact { display: inline-flex; align-items: center; gap: 6px; padding: 3px 10px; border-radius: var(--radius-pill); background: var(--surface-sub); font-size: var(--text-meta); color: var(--text-secondary); text-decoration: none; }
  .fact.need { color: var(--signal-warn); }
  .tag { display: inline-flex; align-items: center; margin-left: 4px; font-size: var(--text-meta); font-weight: var(--weight-medium); padding: 1px 8px; border-radius: var(--radius-pill); color: var(--text-secondary); outline: 1.5px dashed var(--text-muted); outline-offset: -1.5px; }
  .quiet { margin: 0; font-size: var(--text-small); color: var(--text-muted); }
  .start { display: grid; justify-items: center; gap: 8px; padding: 56px 24px; text-align: center; }
  .start > :global(.icon) { font-size: 28px; color: var(--text-muted); }
  .start p { margin: 0; max-width: 480px; font-size: var(--text-small); color: var(--text-secondary); }
  .failed { color: var(--signal-urgent); }
</style>
