<script lang="ts">
  import Table from '@datahub/ui/containers/Table.svelte';
  import Icon from '@datahub/ui/foundations/Icon.svelte';
  import { currentLanguage, t } from '@datahub/ui/foundations/texts.svelte.js';
  import { ago, day } from '@datahub/ui/foundations/when.js';
  import Button from '@datahub/ui/primitives/Button.svelte';
  import Loading from '@datahub/ui/primitives/Loading.svelte';
  import type { ExcelKey, Identity } from '../lib/identity.js';
  import { lensPath } from '../lib/routes.js';

  /**
   * The tab Excel keys of My page (FR-PL-02, DEC-UX-380, DEC-UX-381, DEC-CH-07): every Excel key of the User, for every
   * Lens, with its Lens, its workbook, when it was made, last used and ends, one that ends within a month in the warning
   * colour, and Stop, which asks in the place of its row. Stop all, in its head, asks in a line on top of the list and stops
   * them all, for a lost laptop. A key is made on the page of its Lens, with Open in Excel, not here; a key of before is
   * for every Lens. A stopped key stays, struck through.
   */
  let { identity }: { identity: Pick<Identity, 'excelKeys' | 'revokeExcelKey' | 'stopAllExcelKeys'> } = $props();

  const MONTH = 30 * 24 * 60 * 60 * 1000;
  let keys: ExcelKey[] | null | undefined = $state();
  let busy = $state(false);
  let problem = $state('');
  let stopping: string | undefined = $state();
  let stoppingAll = $state(false);

  async function load() {
    try {
      keys = await identity.excelKeys();
    } catch (error) {
      console.error('The Excel keys could not be read', error);
      keys = null;
    }
  }
  $effect(() => {
    load();
  });

  const working = (key: ExcelKey) => !key.revokedAt && new Date(key.expiresAt).getTime() > Date.now();
  const active = $derived((keys ?? []).filter(working));
  const soon = (key: ExcelKey) => new Date(key.expiresAt).getTime() - Date.now() < MONTH;

  async function stop(key: ExcelKey) {
    busy = true;
    problem = '';
    try {
      await identity.revokeExcelKey(key.id);
      stopping = undefined;
      await load();
    } catch (error) {
      console.error(`The Excel key ${key.name} could not be stopped`, error);
      problem = t('keys.problem.failed');
    }
    busy = false;
  }

  async function stopAll() {
    busy = true;
    problem = '';
    try {
      await identity.stopAllExcelKeys();
      stoppingAll = false;
      await load();
    } catch (error) {
      console.error('The Excel keys could not be stopped', error);
      problem = t('keys.problem.failed');
    }
    busy = false;
  }
</script>

<div class="section-head">
  <h2>{t('keys.title')}</h2>
  {#if active.length > 0 && !stoppingAll}<Button variant="outline" onclick={() => (stoppingAll = true)}><Icon name="x-circle" />{t('keys.stopAll')}</Button>{/if}
</div>
<p class="meta intro">{t('keys.intro')}</p>
{#if problem}<p class="meta problem" role="alert">{problem}</p>{/if}

{#if keys === null}
  <p class="meta">{t('keys.failed')}</p>
{:else if keys && keys.length === 0}
  <p class="meta">{t('keys.none')}</p>
{:else if keys}
  <Table label={t('keys.title')}>
    {#snippet head()}
      <tr>
        <th>{t('keys.column.lens')}</th>
        <th>{t('keys.column.workbook')}</th>
        <th>{t('keys.column.made')}</th>
        <th>{t('keys.column.used')}</th>
        <th>{t('keys.column.ends')}</th>
        <th><span class="hidden">{t('keys.stop')}</span></th>
      </tr>
    {/snippet}
    {#if stoppingAll}
      <tr class="confirm">
        <td colspan="6">
          <span class="confirm-row">
            <span class="sign"><Icon name="warning-fill" /></span>
            <span class="grow"><b>{t('keys.stopAll.title', { count: active.length })}</b> {t('keys.stopAll.text')}</span>
            <Button variant="outline" onclick={() => (stoppingAll = false)}>{t('keys.cancel')}</Button>
            <Button variant="danger" disabled={busy} onclick={stopAll}>{t('keys.stopAll.button', { count: active.length })}</Button>
          </span>
        </td>
      </tr>
    {/if}
    {#each keys as key (key.id)}
      {#if stopping === key.id}
        <tr class="confirm">
          <td colspan="6">
            <span class="confirm-row">
              <span class="sign"><Icon name="warning-fill" /></span>
              <span class="grow"><b>{t('keys.stop.title', { name: key.name })}</b> {t('keys.stop.text')}</span>
              <Button variant="outline" onclick={() => (stopping = undefined)}>{t('keys.cancel')}</Button>
              <Button variant="danger" disabled={busy} onclick={() => stop(key)}>{t('keys.stop')}</Button>
            </span>
          </td>
        </tr>
      {:else}
        <tr class:stopped={key.revokedAt !== null}>
          <td>
            {#if key.lens}
              <a class="name" href={lensPath(key.lens.id)}><Icon name="aperture" /><span class="lens-name">{key.lens.name}</span></a>
            {:else}
              <span class="name older"><Icon name="key" /><span>{t('keys.everyLens')}</span></span>
            {/if}
          </td>
          <td><span class="key-name">{key.name}</span></td>
          <td class="muted nowrap">{day(key.createdAt, currentLanguage())}</td>
          <td class="nowrap" class:muted={!key.lastUsedAt}>{key.lastUsedAt ? ago(key.lastUsedAt, currentLanguage()) : t('keys.notYet')}</td>
          <td class="nowrap">
            {#if key.revokedAt}
              <span class="muted">{t('keys.stoppedOn', { day: day(key.revokedAt, currentLanguage()) })}</span>
            {:else}
              <span class:soon={soon(key)} class:muted={!soon(key)}>{day(key.expiresAt, currentLanguage())}</span>
            {/if}
          </td>
          <td class="end">{#if working(key)}<Button variant="outline" label={`${t('keys.stop')} ${key.name}`} onclick={() => (stopping = key.id)}>{t('keys.stop')}</Button>{/if}</td>
        </tr>
      {/if}
    {/each}
    {#snippet after()}<p class="meta foot">{t('keys.foot')}</p>{/snippet}
  </Table>
{:else}
  <Loading />
{/if}

<style>
  .section-head { display: flex; align-items: center; gap: 12px; margin: 4px 0 8px; }
  .section-head h2 { flex: 1; margin: 0; font-size: var(--text-section); font-weight: var(--weight-medium); }
  .intro { display: block; max-width: 760px; line-height: 1.5; margin: 0 0 12px; }
  .problem { display: block; margin: 0 0 10px; color: var(--signal-urgent); }
  .name { display: inline-flex; align-items: center; gap: 8px; font-weight: var(--weight-medium); color: var(--text-primary); text-decoration: none; }
  a.name:hover .lens-name { text-decoration: underline; }
  .name :global(svg) { color: var(--text-muted); }
  .older { font-weight: var(--weight-regular); color: var(--text-muted); }
  .muted { color: var(--text-muted); }
  .nowrap { white-space: nowrap; }
  .soon { color: var(--signal-warn); }
  .end { text-align: right; width: 1%; }
  .stopped td { color: var(--text-muted); }
  .stopped .key-name, .stopped .lens-name { text-decoration: line-through; }
  .confirm-row { display: flex; align-items: center; gap: 10px; font-size: var(--text-small); line-height: 1.5; }
  .confirm-row .sign { display: inline-flex; color: var(--signal-urgent); font-size: 18px; }
  .grow { flex: 1; }
  .foot { display: block; margin: 8px 10px 2px; line-height: 1.5; }
  .hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
</style>
