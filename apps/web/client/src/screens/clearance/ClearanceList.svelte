<script lang="ts">
  import Table from '@datahub/ui/containers/Table.svelte';
  import Icon from '@datahub/ui/foundations/Icon.svelte';
  import { currentLanguage, t } from '@datahub/ui/foundations/texts.svelte.js';
  import { day } from '@datahub/ui/foundations/when.js';
  import Callout from '@datahub/ui/containers/Callout.svelte';
  import Button from '@datahub/ui/primitives/Button.svelte';
  import { type ClearanceState, type ClearanceView, givesOf, groupedClearances, lineTally } from '../../lib/clearance.js';
  import { clearancePath } from '../../lib/routes.js';
  import { rowOf } from '../../lib/rows.js';
  import { type HolderInfo, holderIcon, holderMeta, holderName } from './holders.js';

  /**
   * The tab Clearances of Who sees a Collection (FR-PL-25): one table, those for people apart from those for
   * applications, `.owner` and `.datateam` first (Clearance row). Each with its holders, what it gives in the words of
   * Data Hub, the line its Owner wrote, its number of lines and when it last changed; a row opens it inside the tab.
   */
  let {
    sees,
    names,
    ownerUnitName,
    nameOf,
    go,
  }: {
    sees: ClearanceState;
    names: Readonly<Record<string, HolderInfo>>;
    ownerUnitName: string;
    nameOf: (resourceId: string) => string;
    go: (path: string) => void;
  } = $props();

  const grouped = $derived(groupedClearances(sees.clearances));
  /** Only `.owner` and `.datateam`: nobody else sees the Collection yet (FR-PL-28). */
  const first = $derived(sees.clearances.every((clearance) => clearance.automatic !== null));
  const describe = (clearance: ClearanceView) =>
    clearance.automatic === 'owner' ? t('clearance.owner.description') : clearance.automatic === 'datateam' ? t('clearance.datateam.description') : clearance.description;
</script>

<p class="meta intro">{t('clearance.list.intro')}</p>

{#if first}
  <Callout icon="lock-simple-fill">
    {t('clearance.first', { ownerUnit: ownerUnitName, collection: sees.collection.name })}
    {#snippet action()}<Button onclick={() => go(clearancePath(sees.collection.id, 'new'))}>{t('clearance.first.make')}</Button>{/snippet}
  </Callout>
{/if}

{#snippet row(clearance: ClearanceView)}
  {@const holder = clearance.holders[0]}
  <tr class="row" {...rowOf(clearancePath(sees.collection.id, clearance.id), go)}>
    <td>
      <span class="name">
        <span class="icon"><Icon name={holder ? holderIcon(holder) : clearance.forApplications ? 'plugs-connected-fill' : 'users-three-fill'} /></span>
        <span>
          <a href={clearancePath(sees.collection.id, clearance.id)}><span class="pre">{clearance.fullName.slice(0, clearance.fullName.length - clearance.name.length)}</span>{clearance.name}</a>
          {#if clearance.automatic === 'owner'}<span class="tag"><Icon name="sparkle" />{t('clearance.automatic')}</span>
          {:else if clearance.automatic === 'datateam'}<span class="tag"><Icon name="lock-simple" />{t('clearance.fixed')}</span>{/if}
          {#if describe(clearance)}<span class="meta block">{describe(clearance)}</span>{/if}
        </span>
      </span>
    </td>
    <td>
      {#each clearance.holders as one, index (index)}
        <span class="holder"><Icon name={holderIcon(one)} />{holderName(one, names)}</span>
        <span class="meta block">{holderMeta(one, names, clearance.automatic === 'owner')}</span>
      {:else}
        <span class="muted">{t('clearance.holders.none')}</span>
      {/each}
    </td>
    <td>
      {givesOf(clearance, nameOf)}
      {#if clearance.problems.length > 0}<span class="meta block warn">{t('clearance.problems', { count: clearance.problems.length })}</span>{/if}
    </td>
    <td class="muted nowrap">{lineTally(clearance.lines)}</td>
    <td class="muted nowrap">{day(clearance.updatedAt, currentLanguage())}</td>
  </tr>
{/snippet}

<Table label={t('clearance.list.label', { collection: sees.collection.name })}>
  {#snippet head()}
    <tr>
      <th>Clearance</th>
      <th>{t('clearance.column.heldBy')}</th>
      <th>{t('clearance.column.gives')}</th>
      <th>{t('clearance.column.lines')}</th>
      <th>{t('clearance.column.changed')}</th>
    </tr>
  {/snippet}
  <tr class="group"><td colspan="5">{t('clearance.group.people')}</td></tr>
  {#each grouped.people as clearance (clearance.id)}{@render row(clearance)}{/each}
  {#if grouped.applications.length > 0}
    <tr class="group"><td colspan="5">{t('clearance.group.applications')}</td></tr>
    {#each grouped.applications as clearance (clearance.id)}{@render row(clearance)}{/each}
  {/if}
</Table>
<p class="meta note">{t('clearance.list.note', { collection: sees.collection.name })}</p>

<style>
  .intro { margin: 0 0 12px; }
  .note { margin: 12px 2px 0; }
  .name { display: inline-flex; align-items: flex-start; gap: 8px; }
  .name a { font-weight: var(--weight-medium); color: var(--text-primary); text-decoration: none; }
  .name > .icon { display: inline-flex; padding-top: 2px; color: var(--secondary-tint); }
  .pre { color: var(--text-muted); font-weight: var(--weight-regular); }
  .tag { display: inline-flex; align-items: center; gap: 3px; margin-left: 8px; font-size: var(--text-meta); color: var(--text-muted); }
  .holder { display: inline-flex; align-items: center; gap: 6px; }
  .holder :global(.icon) { color: var(--text-muted); }
  .block { display: block; }
  .warn { color: var(--signal-warn); }
  .muted { color: var(--text-muted); }
  .nowrap { white-space: nowrap; }
  tr.group td { padding-top: 14px; font-size: var(--text-meta); color: var(--text-muted); text-transform: uppercase; letter-spacing: .04em; }
</style>
