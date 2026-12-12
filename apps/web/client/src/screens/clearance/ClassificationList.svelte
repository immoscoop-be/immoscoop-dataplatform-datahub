<script lang="ts">
  import Table from '@datahub/ui/containers/Table.svelte';
  import Icon from '@datahub/ui/foundations/Icon.svelte';
  import { t } from '@datahub/ui/foundations/texts.svelte.js';
  import Button from '@datahub/ui/primitives/Button.svelte';
  import type { Catalogue } from '../../lib/catalogue.js';
  import { type ClassificationView, type ClearanceState, MASK_EXAMPLES, maskWord, notOfferedYet } from '../../lib/clearance.js';
  import { classificationPath, clearancePath } from '../../lib/routes.js';
  import { rowOf } from '../../lib/rows.js';
  import ClassificationMenu from './ClassificationMenu.svelte';

  /**
   * The tab Classifications of Who sees a Collection (FR-PL-31): one table, `common` and `personal-data` first and
   * marked fixed, each with whether it is personal data, how its fields look masked and hashed, its fields and the
   * Clearances whose lines name it; a row opens it inside the tab. Under it, every field Not Offered yet, each with the
   * Classification menu that labels it (FR-PL-32).
   */
  let {
    sees,
    catalogue,
    ownerUnitName,
    go,
    onlabelled,
  }: {
    sees: ClearanceState;
    catalogue: Pick<Catalogue, 'labelFields'>;
    ownerUnitName: string;
    go: (path: string) => void;
    onlabelled: () => Promise<void> | void;
  } = $props();

  const waiting = $derived(notOfferedYet(sees));
  const owner = $derived(sees.clearances.find((clearance) => clearance.automatic === 'owner'));
  const clearanceOf = (fullName: string) => sees.clearances.find((clearance) => clearance.fullName === fullName);
  let busy: string | undefined = $state();
  let failed = $state(false);

  async function label(resourceId: string, field: string, classification: string | null): Promise<void> {
    busy = `${resourceId}:${field}`;
    failed = false;
    try {
      await catalogue.labelFields(resourceId, [{ field, classification }]);
      await onlabelled();
    } catch {
      failed = true;
    } finally {
      busy = undefined;
    }
  }

  const fieldsOf = (classification: ClassificationView) =>
    sees.resources.flatMap((resource) => resource.fields.filter((field) => field.labelled && field.classification === classification.name).map((field) => ({ field: field.field, resource: resource.displayName })));
</script>

<div class="intro-row">
  <p class="meta intro">{t('classification.list.intro')}</p>
  <Button variant="outline" onclick={() => go(classificationPath(sees.collection.id, null))}><Icon name="plus" />{t('classification.new')}</Button>
</div>

<Table label={t('classification.list.label', { collection: sees.collection.name })}>
  {#snippet head()}
    <tr>
      <th>Classification</th>
      <th>{t('classification.column.personal')}</th>
      <th>{t('classification.column.masked')}</th>
      <th>{t('classification.column.hashed')}</th>
      <th>{t('classification.column.fields')}</th>
      <th>{t('classification.column.namedIn')}</th>
    </tr>
  {/snippet}
  {#each sees.classifications as classification (classification.name)}
    {@const fields = fieldsOf(classification)}
    <tr class="row" {...rowOf(classificationPath(sees.collection.id, classification.name), go)}>
      <td>
        <span class="name">
          <a href={classificationPath(sees.collection.id, classification.name)}>
            <Icon name={classification.personal ? 'fingerprint-simple' : 'tag'} />{classification.name}
          </a>
          {#if classification.fixed}<span class="tag" title={t('classification.fixed.title')}><Icon name="lock-simple" />{t('clearance.fixed')}</span>{/if}
        </span>
        <span class="meta block">{classification.fullName}</span>
      </td>
      <td>
        {#if classification.personal}<span class="personal"><Icon name="fingerprint-simple" />{t('classification.personal.yes')}</span>{:else}<span class="muted">{t('classification.personal.no')}</span>{/if}
        {#if classification.fixed}<span class="meta block">{classification.personal ? t('classification.personal.always') : t('classification.personal.never')}</span>{/if}
      </td>
      <td><span class="example">{MASK_EXAMPLES[classification.mask]}</span><span class="meta block">{maskWord(classification.mask)}</span></td>
      <td>
        {classification.hash}
        <span class="meta block">{classification.hash === 'own' ? t('classification.hash.own', { collection: sees.collection.name }) : t('classification.hash.linkable')}</span>
      </td>
      <td>
        <b>{t('classification.fields', { count: classification.fields })}</b>
        {#if fields.length > 0}
          <span class="meta block">
            {fields.slice(0, 3).map((one) => t('classification.fieldIn', { field: one.field, resource: one.resource })).join(', ')}{fields.length > 3 ? ` ${t('classification.more', { count: fields.length - 3 })}` : ''}
          </span>
        {/if}
      </td>
      <td>
        {#each classification.namedIn as named (named)}
          {@const clearance = clearanceOf(named)}
          {#if clearance}<a class="ref" href={clearancePath(sees.collection.id, clearance.id)}>{named}</a>{:else}<span class="ref">{named}</span>{/if}
        {:else}
          <span class="muted">{t('classification.namedIn.none')}</span><span class="meta block">{t('classification.namedIn.noneWhy')}</span>
        {/each}
      </td>
    </tr>
  {/each}
</Table>
<p class="meta note">{t('classification.list.note', { collection: sees.collection.name })}</p>

<h2 class="section-head" id="not-offered">{t('classification.notOffered.title')}</h2>
<p class="meta intro">
  {t('classification.notOffered.intro', { ownerUnit: ownerUnitName, owner: owner?.fullName ?? '' })}
</p>
{#if failed}<p class="meta problem" role="alert">{t('classification.notOffered.failed')}</p>{/if}
{#if waiting.length > 0}
  <Table label={t('classification.notOffered.title')}>
    {#snippet head()}
      <tr>
        <th>{t('classification.notOffered.field')}</th>
        <th>Resource</th>
        <th>{t('classification.notOffered.label')}</th>
      </tr>
    {/snippet}
    {#each waiting as { resource, field } (`${resource.id}:${field.field}`)}
      <tr>
        <td><span class="field">{field.field}</span></td>
        <td><span class="resource"><Icon name="table" />{resource.displayName}</span></td>
        <td>
          <ClassificationMenu
            {field}
            classifications={sees.classifications}
            busy={busy === `${resource.id}:${field.field}`}
            onpick={(classification) => void label(resource.id, field.field, classification)}
            onnew={() => go(classificationPath(sees.collection.id, null))}
          />
        </td>
      </tr>
    {/each}
  </Table>
{:else}
  <p class="meta none">{t('classification.notOffered.none')}</p>
{/if}

<style>
  .intro-row { display: flex; align-items: flex-start; gap: 16px; margin-bottom: 12px; }
  .intro-row .intro { flex: 1; margin: 0; }
  .intro { margin: 0 0 12px; }
  .note { margin: 12px 2px 0; }
  .section-head { margin: 28px 0 6px; font-size: var(--text-body); font-weight: var(--weight-medium); }
  .name { display: inline-flex; align-items: center; gap: 8px; }
  .name a { display: inline-flex; align-items: center; gap: 5px; font-weight: var(--weight-medium); color: var(--text-primary); text-decoration: none; }
  .tag { display: inline-flex; align-items: center; gap: 3px; font-size: var(--text-meta); color: var(--text-muted); }
  .personal { display: inline-flex; align-items: center; gap: 4px; }
  .example, .field { font-family: var(--font-mono); font-size: var(--text-meta); }
  .resource { display: inline-flex; align-items: center; gap: 6px; }
  .resource :global(.icon) { color: var(--text-muted); }
  .ref { display: block; color: var(--text-primary); }
  .block { display: block; }
  .muted { color: var(--text-muted); }
  .problem, .none { display: block; margin: 8px 0; }
</style>
