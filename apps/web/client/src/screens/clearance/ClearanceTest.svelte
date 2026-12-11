<script lang="ts">
  import Callout from '@datahub/ui/containers/Callout.svelte';
  import Table from '@datahub/ui/containers/Table.svelte';
  import Icon from '@datahub/ui/foundations/Icon.svelte';
  import { t } from '@datahub/ui/foundations/texts.svelte.js';
  import Loading from '@datahub/ui/primitives/Loading.svelte';
  import Segmented from '@datahub/ui/primitives/Segmented.svelte';
  import type { Catalogue } from '../../lib/catalogue.js';
  import { type ClearanceState, formWord, groupedForms, type TestColumn, testColumns, type TestForm, type TestResult, type Unsaved } from '../../lib/clearance.js';
  import { clearancePath } from '../../lib/routes.js';
  import { type HolderInfo, holderName } from './holders.js';

  /**
   * The tab Test of Who sees a Collection (FR-PL-29, DEC-PL-29): what someone sees of it from all their Clearances
   * together, as catalogue works it out for a query. From a Resource, the Test grid: its fields against every holder,
   * each cell the form it comes in and the Clearance that decided it; a holder zooms in on it. From a Group or an
   * application, per Resource what it gets and through which Clearance. With a change not saved yet, it shows what
   * saving would change, marked, with the way back to it.
   */
  let {
    sees,
    catalogue,
    names,
    ownerUnitName,
    start,
    unsaved,
    go,
  }: {
    sees: ClearanceState;
    catalogue: Pick<Catalogue, 'testClearance'>;
    names: Readonly<Record<string, HolderInfo>>;
    ownerUnitName: string;
    /** The Resource it starts from. */
    start?: string;
    unsaved?: Unsaved;
    go: (path: string) => void;
  } = $props();

  type From = 'resource' | 'group' | 'application';
  let from: From = $state('resource');
  let resourceId: string = $state('');
  let holderKey: string = $state('');
  /** What each holder sees, by the key of its column; with a change not saved yet, also what they see now. */
  let results: Record<string, TestResult> | undefined = $state();
  let before: Record<string, TestResult> | undefined = $state();
  let failed = $state(false);

  /** The holders, with the change not saved yet in place, so that a holder it adds has its column. */
  const columns = $derived(
    testColumns({
      collection: sees.collection,
      clearances: sees.clearances.map((clearance) => (unsaved && clearance.id === unsaved.id && unsaved.holders ? { ...clearance, holders: unsaved.holders } : clearance)),
    }),
  );
  const shownResource = $derived(sees.resources.find((one) => one.id === resourceId) ?? sees.resources[0]);
  const shownColumn = $derived(columns.find((column) => column.key === holderKey));

  $effect(() => {
    resourceId = start ?? sees.resources[0]?.id ?? '';
  });

  async function run(list: readonly TestColumn[], change: Unsaved | undefined): Promise<void> {
    results = undefined;
    before = undefined;
    failed = false;
    const changed = change ? { id: change.id, ...(change.holders ? { holders: change.holders } : {}), ...(change.lines ? { lines: change.lines } : {}) } : undefined;
    try {
      const [now, was] = await Promise.all([
        Promise.all(list.map(async (column) => [column.key, await catalogue.testClearance(sees.collection.id, column.runner, changed)] as const)),
        changed ? Promise.all(list.map(async (column) => [column.key, await catalogue.testClearance(sees.collection.id, column.runner)] as const)) : Promise.resolve(undefined),
      ]);
      results = Object.fromEntries(now);
      before = was ? Object.fromEntries(was) : undefined;
    } catch {
      failed = true;
    }
  }

  $effect(() => {
    void run(columns, unsaved);
  });

  function columnName(column: TestColumn): string {
    if (column.kind === 'datateam') return 'Data Team';
    if (column.kind === 'owner') return ownerUnitName || holderName({ group: column.id }, names);
    if (column.kind === 'allUsers') return 'All Users';
    if (column.kind === 'group') return holderName({ group: column.id }, names);
    if (column.kind === 'user') return holderName({ user: column.id }, names);
    return column.id;
  }

  function columnMeta(column: TestColumn): string {
    if (column.kind === 'datateam') return '.datateam';
    if (column.kind === 'owner') return 'Owner Unit';
    if (column.kind === 'allUsers') return t('clearance.test.anyone');
    if (column.kind === 'group') return 'Group';
    if (column.kind === 'user') return 'User';
    return t('clearance.holder.application');
  }

  function zoom(column: TestColumn): void {
    holderKey = column.key;
    from = column.kind === 'application' ? 'application' : 'group';
  }

  const cellOf = (source: Record<string, TestResult> | undefined, column: string, resource: string, field: string) =>
    source?.[column]?.resources.find((one) => one.id === resource)?.fields.find((one) => one.field === field);
  const changedCell = (column: string, resource: string, field: string) => {
    if (!before) return false;
    const now = cellOf(results, column, resource, field);
    const was = cellOf(before, column, resource, field);
    return now?.form !== was?.form || now?.by !== was?.by;
  };
  const shortForm = (form: TestForm) => (form === 'none' ? '–' : formWord(form));
  const pickable = $derived(columns.filter((column) => (from === 'application' ? column.kind === 'application' : column.kind !== 'application')));

  $effect(() => {
    if (from !== 'resource' && !pickable.some((column) => column.key === holderKey)) holderKey = pickable[0]?.key ?? '';
  });
</script>

<p class="meta intro">{t('clearance.test.intro')}</p>

{#if unsaved}
  <Callout icon="flask">
    {t('clearance.test.unsaved', { clearance: unsaved.fullName })}
    {#snippet action()}<a class="back" href={clearancePath(sees.collection.id, unsaved.id)}>{t('clearance.test.back')}</a>{/snippet}
  </Callout>
{/if}

<div class="tools">
  <Segmented
    options={[
      { value: 'resource', label: 'Resource' },
      { value: 'group', label: 'Group' },
      { value: 'application', label: t('clearance.test.application') },
    ]}
    value={from}
    onchange={(value) => (from = value)}
    label={t('clearance.test.from')}
  />
  {#if from === 'resource'}
    <select bind:value={resourceId} aria-label="Resource">
      {#each sees.resources as one (one.id)}<option value={one.id}>{one.displayName}</option>{/each}
    </select>
  {:else if pickable.length > 0}
    <select bind:value={holderKey} aria-label={from === 'application' ? t('clearance.test.application') : 'Group'}>
      {#each pickable as column (column.key)}<option value={column.key}>{columnName(column)} · {columnMeta(column)}</option>{/each}
    </select>
  {/if}
</div>

{#if failed}
  <p class="meta problem" role="alert">{t('clearance.test.failed')}</p>
{:else if !results}
  <Loading />
{:else if from === 'resource'}
  {#if shownResource}
    <p class="meta">{t('clearance.test.grid', { resource: shownResource.displayName })}</p>
    <div class="grid">
      <Table label={t('clearance.test.grid', { resource: shownResource.displayName })}>
        {#snippet head()}
          <tr>
            <th>{t('clearance.test.field')}</th>
            {#each columns as column (column.key)}
              <th>
                <button type="button" class="zoom" title={t('clearance.test.zoom', { holder: columnName(column) })} onclick={() => zoom(column)}>
                  {columnName(column)}<span class="meta block">{columnMeta(column)}</span>
                </button>
              </th>
            {/each}
          </tr>
        {/snippet}
        {#each shownResource.fields as field (field.field)}
          <tr>
            <td><span class="field">{field.field}</span><span class="meta block">{field.classification ?? t('clearance.test.notOffered')}</span></td>
            {#each columns as column (column.key)}
              {@const cell = cellOf(results, column.key, shownResource.id, field.field)}
              <td class="cell form-{cell?.form ?? 'none'}" class:changed={changedCell(column.key, shownResource.id, field.field)} title={cell?.by ? t('clearance.test.by', { clearance: cell.by }) : t('clearance.test.noLine')}>
                {shortForm(cell?.form ?? 'none')}
                {#if changedCell(column.key, shownResource.id, field.field)}<span class="meta block mark">{t('clearance.test.changed')}</span>{/if}
              </td>
            {/each}
          </tr>
        {/each}
      </Table>
    </div>
    {#if !shownResource.published}<p class="meta note">{t('clearance.test.notPublished')}</p>{/if}
  {/if}
{:else if shownColumn}
  {@const result = results[shownColumn.key]}
  <p class="meta who"><b>{columnName(shownColumn)}</b> · {columnMeta(shownColumn)}</p>
  {#each result?.resources ?? [] as one (one.id)}
    {@const published = sees.resources.find((resource) => resource.id === one.id)?.published ?? false}
    <section class="resource">
      <h3><Icon name="table" />{one.displayName}{#if !published}<span class="meta"> · {t('clearance.test.notPublishedShort')}</span>{/if}</h3>
      <Table label={one.displayName}>
        {#snippet head()}
          <tr><th>{t('clearance.test.fields')}</th><th>{t('clearance.test.gets')}</th><th>{t('clearance.test.decidedBy')}</th></tr>
        {/snippet}
        {#each groupedForms(one.fields) as group, index (index)}
          <tr>
            <td><span class="field">{group.fields.join(' · ')}</span></td>
            <td class="form-{group.form}">{shortForm(group.form)}</td>
            <td class="muted">{group.by ?? t('clearance.test.noLine')}</td>
          </tr>
        {/each}
      </Table>
      {#each one.totals as total, index (index)}<p class="meta">{t('clearance.test.totals', { k: total.k, clearance: total.by })}</p>{/each}
    </section>
  {/each}
{/if}

<style>
  .intro { margin: 0 0 12px; }
  .back { white-space: nowrap; }
  .tools { display: flex; align-items: center; gap: 10px; margin: 14px 0; flex-wrap: wrap; }
  select { font: inherit; font-size: var(--text-small); padding: 6px 10px; border-radius: var(--radius-md); border: 1px solid var(--tint-hover); background: var(--card); color: var(--text-primary); }
  .problem { display: block; margin: 12px 0; }
  .grid { margin-top: 8px; }
  .zoom { all: unset; cursor: pointer; display: block; color: var(--text-primary); font-weight: var(--weight-medium); }
  .zoom:hover { text-decoration: underline; }
  .zoom:focus-visible { outline: 2px solid var(--text-secondary); outline-offset: 2px; }
  .field { font-family: var(--font-mono); font-size: var(--text-meta); }
  .cell { white-space: nowrap; }
  .form-none, .muted { color: var(--text-muted); }
  .form-masked, .form-hashed, .form-totals, .form-rows { color: var(--text-secondary); }
  .changed { box-shadow: inset 3px 0 0 var(--secondary-tint); }
  .mark { color: var(--secondary-tint); }
  .block { display: block; }
  .note { margin-top: 10px; }
  .who { margin: 4px 0 10px; }
  .resource { margin-top: 18px; }
  .resource h3 { display: flex; align-items: center; gap: 6px; margin: 0 0 6px; font-size: var(--text-body); font-weight: var(--weight-medium); }
</style>
