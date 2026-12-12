<script lang="ts">
  import type { Snippet } from 'svelte';
  import DataGrid from '@datahub/ui/components/DataGrid.svelte';
  import Pager from '@datahub/ui/components/Pager.svelte';
  import RunButton from '@datahub/ui/components/RunButton.svelte';
  import Toast from '@datahub/ui/components/Toast.svelte';
  import MenuButton from '@datahub/ui/containers/MenuButton.svelte';
  import Icon from '@datahub/ui/foundations/Icon.svelte';
  import { t, tParts } from '@datahub/ui/foundations/texts.svelte.js';
  import { ago } from '@datahub/ui/foundations/when.js';
  import Button from '@datahub/ui/primitives/Button.svelte';
  import CopyButton from '@datahub/ui/primitives/CopyButton.svelte';
  import Loading from '@datahub/ui/primitives/Loading.svelte';
  import type { Page, Problem, Run } from '../lib/query.js';
  import { formSaid } from '../lib/sources.js';
  import type { QueryPart } from '../lib/queryPart.svelte.js';

  /**
   * The result of the query and its result (DEC-UX-421), as the Query page and the query sheet both show it: the result
   * of its last run, a grid of 100 rows a page with its Query ID (FR-SR-51, FR-LN-06), Copy in its upper right corner
   * (DEC-UX-292); a run of its history previewed read only (DEC-UX-99); or why it did not run, with the result of before
   * a click away (DEC-UX-373). Where the query is not beside it, as in the query sheet, a run that waits for the User's
   * approval has Approve and run in the reason itself.
   */
  let {
    part,
    tabs,
    instead,
    approveHere = false,
  }: {
    part: QueryPart;
    /** What stands at the start of its head in place of its title, such as the tabs Result and History of the Query page. */
    tabs?: Snippet;
    /** What shows in place of the result, such as its History; its head then holds only the tabs. */
    instead?: Snippet;
    /** Approve and run in the reason of a run that waits for the approval, where the bar of Run is not in view. */
    approveHere?: boolean;
  } = $props();

  const query = $derived(part.query);
  const editable = $derived(part.editable);
  const shownRun = $derived(part.shownRun);
  const shownPage = $derived(part.shownPage);
  const preview = $derived(part.preview);
  const stopped = $derived(part.stopped);
  /** What its head calls it: why a Run did not run, the run it shows, or the result. */
  const title = $derived(stopped && !preview ? t('query.stopped.tab') : shownRun ? t('query.resultOf', { number: shownRun.number }) : t('query.result'));
</script>

{#if query}
  <section class="result card" aria-label={t('query.result')}>
    <div class="result-head">
      {#if tabs}{@render tabs()}{:else}<b class="title">{title}</b>{/if}
      {#if !instead && shownRun && !(stopped && !preview)}<span class="meta">{ago(shownRun.startedAt, part.language)}{part.valuesOf(shownRun)}</span>{/if}
      {#if !instead && shownRun && shownPage && shownRun.state !== 'failed' && !part.running && !(stopped && !preview)}
        <!-- Copy the result, in its upper right corner: a menu button with its first 100 rows as JSON or CSV (DEC-UX-292, DEC-UX-294) -->
        <span class="copy-result">
          <MenuButton
            icon="copy"
            label={t('query.copy.menu')}
            caption={part.copyCaption}
            choices={[
              { key: 'json', icon: 'brackets-curly', label: t('query.copy.json'), hint: t('query.copy.json.hint'), run: () => void part.copyResult('json') },
              { key: 'csv', icon: 'file-csv', label: t('query.copy.csv'), hint: t('query.copy.csv.hint'), run: () => void part.copyResult('csv') },
            ]}
          />
        </span>
      {/if}
    </div>
    {#if instead}
      {@render instead()}
    {:else if preview}
      {@const shown = preview}
      <div class="preview-bar">
        <Icon name="eye-fill" />
        <p><b>{t('history.previewOf', { number: shown.run.number, when: part.when(shown.run.startedAt) })}</b> {t(shown.expired ? 'history.preview.expired' : 'history.preview.kept')}</p>
        <Button variant="outline" onclick={() => (part.preview = null)}>{t('history.close')}</Button>
        {#if shown.expired && editable}<Button variant="outline" onclick={() => part.runAgain(shown.run)}><Icon name="play-fill" />{t('query.runAgain')}</Button>{/if}
        {#if editable}<Button onclick={() => part.apply(shown.run)}><Icon name="arrow-counter-clockwise" />{t('history.apply')}</Button>{/if}
      </div>
      {#if shown.run.state === 'failed'}
        <p class="empty failed" role="alert"><Icon name="warning-fill" /><span><b>{t('query.failed')}</b> {shown.run.error}</span></p>
      {:else if part.notClearedOf(shown.run)}
        {@render notCleared(part.notClearedOf(shown.run) ?? [])}
      {:else if shown.page}
        {@render grid(shown.run, shown.page)}
      {:else if !editable}
        <p class="empty"><Icon name="info" /><span>{t('query.notYours', { name: shown.run.userName, ref: shown.run.ref })}</span></p>
      {/if}
    {:else if part.running}
      <p class="empty"><Icon name="play-fill" /><span>{t('query.running')}</span><Loading inline /></p>
    {:else if stopped}
      <!-- It did not run: why, in place of the result of before, which stays a click away (DEC-UX-373) -->
      {@const why = part.whyStopped(stopped)}
      {@const waits = approveHere && editable && stopped.preflight.runnable && stopped.preflight.range === 'approve'}
      <div class="outcome">
        <div class={['reason', why.urgent ? 'urgent' : 'caution']} role={why.urgent ? 'alert' : 'status'}>
          <Icon name={why.icon} />
          <div>
            <p><b>{why.title}</b>{#if why.text}{' '}{why.text}{/if}</p>
            {#if why.error}<p class="bq-error">{why.error}</p>{/if}
            {#each why.notes as note (note)}<p>{note}</p>{/each}
            {#if why.at}
              {@const at = why.at}
              {@const unchosen = editable ? stopped.preflight.problems.find((problem) => problem.kind === 'notChosen' && part.addable(problem.source, problem.field)) : undefined}
              <p class="fixes">
                <Button variant="outline" onclick={() => part.goTo(at.line, at.column)}><Icon name="arrow-bend-up-left-fill" />{t('query.stopped.goTo', { line: at.line })}</Button>
                {#if unchosen?.kind === 'notChosen'}
                  <!-- A field the SQL reads that the line of its Resource does not choose, added in one click (FR-SR-86). -->
                  <Button variant="outline" onclick={() => void part.addToLine(unchosen.source, unchosen.field)}><Icon name="plus" />{t('query.addToLine')}</Button>
                {/if}
              </p>
            {/if}
            {#if waits}
              <!-- Where the bar of Run is not in view, the reason holds Approve and run: the click is the approval (DEC-UX-421). -->
              <p class="approve"><RunButton bytes={stopped.preflight.bytes} approve busy={part.running} disabled={part.broken !== null} onclick={part.start} /></p>
            {/if}
          </div>
        </div>
        {#if part.earlier}{@render lastResult(part.earlier)}{/if}
      </div>
    {:else if part.failure}
      <p class="empty failed" role="alert"><Icon name="warning-fill" /><span><b>{t('query.failed')}</b> {part.failure}</span></p>
      {#if part.earlier}{@render lastResult(part.earlier)}{/if}
    {:else if part.expired && part.run}
      <p class="empty">
        <Icon name="info" /><span><b>{t('query.expired')}</b> {t('query.expired.text')}</span>
        {#if editable}<Button variant="outline" disabled={part.current !== null && !part.current.runnable} onclick={part.start}>{t('query.runAgain')}</Button>{/if}
      </p>
    {:else if part.notClearedOf(part.run)}
      {@render notCleared(part.notClearedOf(part.run) ?? [])}
    {:else if part.page && part.run}
      {@render grid(part.run, part.page)}
    {:else if part.run && !editable}
      <p class="empty"><Icon name="info" /><span>{t('query.notYours', { name: part.run.userName, ref: part.run.ref })}</span></p>
    {:else if !part.run}
      <p class="empty"><Icon name="play-fill" /><span><b>{t('query.notRun')}</b> {t('query.notRun.text')}</span></p>
    {/if}
  </section>

  <Toast key={part.copied.key} tone={part.copied.failed ? 'failed' : 'done'}>
    {#if part.copied.failed}{t('query.copied.failed')}
    {:else if part.copied.total > part.copied.count}{t('query.copied.first', { count: part.copied.count, total: part.copied.total, format: part.copied.format.toUpperCase() })}
    {:else}{t('query.copied.all', { count: part.copied.count, format: part.copied.format.toUpperCase() })}{/if}
  </Toast>
{/if}

<!-- A result of before the User may not see now: one line in place of its rows, what the run asked more than they see (DEC-UX-449). -->
{#snippet notCleared(problems: readonly Problem[])}
  {@const first = problems.find((problem) => problem.kind === 'clearance' && problem.field !== null && problem.asked !== null)}
  <p class="empty not-cleared">
    <Icon name="eye-slash" /><span
      >{#if first && first.kind === 'clearance' && first.field && first.asked}{#each tParts('query.notCleared', { form: formSaid(first.asked) }, { field: first.field }) as piece, index (index)}{#if 'name' in piece}<span
              class="mono">{piece.name}</span
            >{:else}{piece.text}{/if}{/each}{:else}{t('query.notCleared.other')}{/if}</span
    >
  </p>
{/snippet}

{#snippet lastResult(of: Run)}
  <p class="last-result">
    <Icon name="clock-counter-clockwise" /><span>{t('query.stopped.last', { number: of.number, when: part.when(of.startedAt) })}</span>
    <button class="show-last" type="button" onclick={() => part.openPreview(of)}>{t('query.stopped.show')}</button>
  </p>
{/snippet}

{#snippet grid(of: Run, rows: Page)}
  <DataGrid columns={rows.columns} rows={rows.rows} first={(rows.number - 1) * rows.size + 1} label={t('query.resultOf', { number: of.number })} fill />
  <div class="foot">
    <span>{t('query.rows', { count: rows.totalRows })}</span>
    {#if of.processedBytes !== null}<span class="dot">·</span><span>{t('query.read', { bytes: part.bytes(of.processedBytes) })}</span>{/if}
    {#if of.partitions !== null}<span class="dot">·</span><span>{t('query.partitions', { count: of.partitions })}</span>{/if}
    <span class="dot">·</span>
    <span class="ref">{t('query.ref')} <span class="mono">{of.ref}</span><CopyButton text={of.ref} label={t('query.copyRef')} /></span>
    <span class="pager"><Pager page={rows.number} size={rows.size} total={rows.totalRows} busy={part.paging} onpage={part.turn} /></span>
  </div>
{/snippet}

<style>
  /* The grid of a result takes all the height of its pane; its head and foot keep theirs (DEC-UX-226). */
  .result { min-height: 0; overflow: auto; border-radius: var(--radius-xl); padding: 16px; display: flex; flex-direction: column; }
  .result > :global(*) { flex: none; }
  .result > :global(.wrap.fill) { flex: 1 1 auto; }
  .result-head { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; margin-bottom: 10px; }
  .title { font-size: var(--text-small); font-weight: var(--weight-medium); }
  /* Copy as JSON and Copy as CSV, in the upper right corner of the result (DEC-UX-292): the line of its tabs keeps them
     there, its facts giving way. */
  .result-head:has(.copy-result) { flex-wrap: nowrap; }
  .result-head:has(.copy-result) > .meta { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .copy-result { margin-left: auto; display: inline-flex; gap: 4px; flex-shrink: 0; }
  .preview-bar { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin: 0 0 10px; padding: 12px 14px; border-radius: var(--radius-md);
    background: color-mix(in srgb, var(--signal-warn) 10%, var(--surface-solid)); font-size: var(--text-small); line-height: 1.5; }
  .preview-bar > :global(.icon) { font-size: 18px; color: var(--signal-warn); }
  .preview-bar p { flex: 1; min-width: 240px; margin: 0; }
  .preview-bar b { font-weight: var(--weight-medium); }
  .empty { display: flex; gap: 12px; align-items: flex-start; flex-wrap: wrap; margin: 0; padding: 28px 22px; border-radius: var(--radius-md); background: var(--surface-sub); font-size: var(--text-small); line-height: 1.5; }
  .empty > :global(.icon) { font-size: 22px; color: var(--text-secondary); flex: none; }
  .empty > span { flex: 1; min-width: 200px; }
  .empty b { font-weight: var(--weight-medium); }
  .not-cleared { color: var(--text-secondary); }
  .not-cleared .mono { font-family: var(--font-mono); font-size: 12px; }
  .failed > :global(.icon) { color: var(--signal-urgent); }
  /* Why a Run did not run, in place of the result of before (DEC-UX-373) */
  .outcome { display: flex; flex-direction: column; gap: 8px; }
  .reason { display: flex; gap: 10px; align-items: flex-start; padding: 14px 16px; border-radius: var(--radius-md); font-size: var(--text-small); line-height: 1.5; }
  .reason > :global(.icon) { font-size: 18px; flex: none; margin-top: 1px; }
  .reason > div { display: flex; flex-direction: column; gap: 8px; min-width: 0; }
  .reason p { margin: 0; }
  .reason b { font-weight: var(--weight-medium); }
  .reason .fixes { display: flex; flex-wrap: wrap; gap: 8px; }
  .reason.urgent { background: color-mix(in srgb, var(--signal-urgent) 11%, var(--surface-solid)); }
  .reason.urgent > :global(.icon) { color: var(--signal-urgent); }
  .reason.caution { background: color-mix(in srgb, var(--signal-warn) 13%, var(--surface-solid)); }
  .reason.caution > :global(.icon) { color: var(--signal-warn); }
  .approve { display: flex; }
  .bq-error { font: 12px/1.55 var(--font-mono); color: var(--text-primary); background: var(--surface-solid); border-radius: var(--radius-sm); padding: 8px 10px; overflow-wrap: anywhere; }
  .last-result { display: flex; align-items: center; gap: 6px; margin: 0; padding: 0 4px; color: var(--text-muted); font-size: var(--text-small); }
  .last-result > :global(.icon) { font-size: 15px; }
  .show-last { border: 0; background: none; padding: 0; font: inherit; color: var(--text-secondary); cursor: pointer; text-decoration: underline; text-underline-offset: 3px; }
  .show-last:hover { color: var(--text-primary); }
  .foot { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; margin-top: 6px; padding: 8px 10px 0; font-size: var(--text-meta); color: var(--text-muted); }
  .dot { color: var(--tint-active); }
  .ref { display: inline-flex; align-items: center; gap: 4px; color: var(--text-secondary); }
  .pager { margin-left: auto; }
</style>
