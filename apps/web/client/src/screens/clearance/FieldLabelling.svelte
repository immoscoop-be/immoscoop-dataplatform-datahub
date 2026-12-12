<script lang="ts">
  import Callout from '@datahub/ui/containers/Callout.svelte';
  import Icon from '@datahub/ui/foundations/Icon.svelte';
  import { currentLanguage, t } from '@datahub/ui/foundations/texts.svelte.js';
  import { day } from '@datahub/ui/foundations/when.js';
  import OriginTag from '@datahub/ui/marks/OriginTag.svelte';
  import Button from '@datahub/ui/primitives/Button.svelte';
  import Loading from '@datahub/ui/primitives/Loading.svelte';
  import Segmented from '@datahub/ui/primitives/Segmented.svelte';
  import { Refused } from '../../lib/api.js';
  import type { Catalogue, Collection, ResourceDetail } from '../../lib/catalogue.js';
  import { type ClearanceState, confirmProgress, type FieldLabel, isPersonal, labelOf, labelTally, type ResourceLabels, suggested } from '../../lib/clearance.js';
  import { classificationPath, clearanceTestPath } from '../../lib/routes.js';
  import ClassificationMenu from './ClassificationMenu.svelte';

  /**
   * The tab Columns of a Resource in the mode of its Owner (FR-PL-32, DEC-UX-442): each field with its Classification
   * in the place of the column Colleagues, from the Classification menu. Before the Resource is confirmed, each field
   * shows what Data Hub suggests, with why; Confirm takes them all in one go, and the page says how many Resources of
   * the Collection are confirmed. After, a new field from dbt is Not Offered until it is labelled. For whoever may
   * manage the Clearances of its Collection; what a colleague sees on Columns does not change (OP-UX-174).
   *
   * A Resource published in another Collection before it came into this one says so in the notice: until it is
   * confirmed here only the Owner Unit and the Data Team see it, and Confirm opens it to colleagues and brings its Level
   * back (DEC-PL-36). `onconfirmed` then reads the Resource again, with its Level.
   */
  let {
    resource,
    collection,
    catalogue,
    go,
    onconfirmed,
  }: {
    resource: ResourceDetail;
    collection: Pick<Collection, 'id' | 'name'>;
    catalogue: Pick<Catalogue, 'clearanceState' | 'labelFields' | 'confirmFields'>;
    go: (path: string) => void;
    onconfirmed?: () => void;
  } = $props();

  let sees: ClearanceState | undefined = $state();
  let labels: ResourceLabels | undefined = $state();
  let problem: 'failed' | 'notHere' | 'locked' | 'labelFailed' | undefined = $state();
  let busy: string | undefined = $state();
  let started = $state(false);
  type Shown = 'all' | 'personal' | 'notOffered';
  let shown: Shown = $state('all');

  async function load(): Promise<void> {
    try {
      const read = await catalogue.clearanceState(collection.id);
      sees = read;
      labels = read.resources.find((one) => one.id === resource.id);
      problem = labels ? undefined : 'notHere';
    } catch {
      problem = 'failed';
    }
  }

  // Read again for another Resource or Collection only, not when the same Resource is read again after a change.
  const resourceId = $derived(resource.id);
  const collectionId = $derived(collection.id);
  $effect(() => {
    void resourceId;
    void collectionId;
    sees = undefined;
    labels = undefined;
    started = false;
    void load();
  });

  async function label(field: string, classification: string | null): Promise<void> {
    busy = field;
    problem = undefined;
    try {
      labels = (await catalogue.labelFields(resource.id, [{ field, classification }])).resource;
    } catch (error) {
      problem = error instanceof Refused && error.code === 'locked' ? 'locked' : 'labelFailed';
    } finally {
      busy = undefined;
    }
  }

  async function confirm(): Promise<void> {
    busy = 'confirm';
    problem = undefined;
    const moved = labels?.awaitingConfirmation === true;
    try {
      const answer = await catalogue.confirmFields(resource.id);
      started = answer.started;
      await load();
      if (moved) onconfirmed?.();
    } catch {
      problem = 'labelFailed';
    } finally {
      busy = undefined;
    }
  }

  const classifications = $derived(sees?.classifications ?? []);
  const tally = $derived(labels ? labelTally(labels.fields, classifications) : undefined);
  const progress = $derived(sees ? confirmProgress(sees) : undefined);
  const toConfirm = $derived(labels ? labels.fields.filter(suggested).length : 0);
  const byName = $derived(new Map((labels?.fields ?? []).map((field) => [field.field, field])));
  const listed = $derived(
    resource.fields.filter((field) => {
      const one = byName.get(field.name);
      if (!one) return false;
      if (shown === 'personal') return isPersonal(labelOf(one), classifications);
      if (shown === 'notOffered') return labelOf(one) === null;
      return true;
    }),
  );
  /** A field nobody labelled after its Resource was confirmed: new from dbt, Not Offered. */
  const isNew = (field: FieldLabel) => labels?.confirmed !== null && !field.labelled;
</script>

{#if problem === 'failed'}
  <p class="meta problem" role="alert">{t('labelling.failed')}</p>
{:else if problem === 'notHere'}
  <p class="meta problem" role="alert">{t('labelling.notHere')}</p>
{:else if !sees || !labels || !tally || !progress}
  <Loading />
{:else}
  <p class="meta">{t('labelling.intro')}</p>
  {#if started}
    <Callout icon="shield-check-fill" tone="fine">{t('labelling.started', { collection: collection.name })}</Callout>
  {:else if !labels.confirmed}
    <Callout icon="sparkle">
      {labels.awaitingConfirmation
        ? t('labelling.moved', { collection: collection.name, resource: resource.displayName })
        : t('labelling.notice', { collection: collection.name, resource: resource.displayName, confirmed: progress.confirmed, total: progress.total })}
      {#snippet action()}
        <Button onclick={() => void confirm()} disabled={busy !== undefined}>{t('labelling.confirm', { count: labels?.fields.length ?? 0 })}</Button>
      {/snippet}
    </Callout>
  {/if}

  <div class="bar">
    {#if labels.confirmed}
      <span class="sum"
        ><Icon name="check-circle" />{t('labelling.done', { count: labels.fields.length, common: tally.common, personal: tally.personal + tally.other, notOffered: tally.notOffered })} · {t(
          'labelling.confirmedBy',
          { name: labels.confirmed.byName, date: day(labels.confirmed.at, currentLanguage()) },
        )}</span
      >
      <Segmented
        options={[
          { value: 'all', label: t('labelling.show.all') },
          { value: 'personal', label: t('labelling.show.personal') },
          { value: 'notOffered', label: 'Not Offered' },
        ]}
        value={shown}
        onchange={(value) => (shown = value)}
        label={t('labelling.show')}
      />
    {:else}
      <span class="sum"><Icon name="sparkle" />{t('labelling.toConfirm', { count: toConfirm, common: tally.common, personal: tally.personal + tally.other, notOffered: tally.notOffered })}</span>
    {/if}
    <a class="test" href={clearanceTestPath(collection.id, resource.id)}><Icon name="shield-check" />{t('labelling.test')}<Icon name="arrow-right" /></a>
  </div>
  {#if problem === 'locked'}<p class="meta problem" role="alert">{t('labelling.locked')}</p>{/if}
  {#if problem === 'labelFailed'}<p class="meta problem" role="alert">{t('labelling.labelFailed')}</p>{/if}

  <div class="table card">
    <table aria-label={t('labelling.label', { resource: resource.displayName })}>
      <thead>
        <tr>
          <th>Classification</th>
          <th>{t('resource.column.name')}</th>
          <th>{t('resource.column.type')}</th>
          <th>{t('description.business')} <OriginTag origin="owner" /></th>
          <th>{t('description.dbt')} <OriginTag origin="dbt" /></th>
        </tr>
      </thead>
      <tbody>
        {#each listed as field (field.name)}
          {@const one = byName.get(field.name)}
          {#if one}
            <tr>
              <td class="pick">
                <ClassificationMenu
                  field={one}
                  {classifications}
                  busy={busy === field.name}
                  onpick={(classification) => void label(field.name, classification)}
                  onnew={() => go(classificationPath(collection.id, null))}
                />
                {#if isNew(one)}<span class="meta block">{t('labelling.new')}</span>{/if}
              </td>
              <td class="name">{field.name}</td>
              <td class="muted">{field.dataType ?? ''}</td>
              <td>{field.businessDescription || '–'}</td>
              <td class="muted">{field.description || '–'}</td>
            </tr>
          {/if}
        {:else}
          <tr><td colspan="5" class="muted">{t('labelling.none')}</td></tr>
        {/each}
      </tbody>
    </table>
  </div>
{/if}

<style>
  .problem { display: block; margin: 12px 0; }
  .bar { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; margin: 14px 0 10px; }
  .sum { display: inline-flex; align-items: center; gap: 6px; font-size: var(--text-small); flex: 1; min-width: 240px; }
  .test { display: inline-flex; align-items: center; gap: 5px; font-size: var(--text-small); white-space: nowrap; }
  .table { border-radius: var(--radius-lg); padding: 6px 12px 8px; overflow-x: auto; }
  table { width: 100%; border-collapse: collapse; font-size: var(--text-small); }
  th { font-size: var(--text-meta); color: var(--text-muted); font-weight: var(--weight-regular); text-align: left; padding: 8px 10px; white-space: nowrap; }
  td { padding: 10px; border-top: 1px solid var(--tint-hover); vertical-align: top; }
  .pick { min-width: 220px; }
  .name { font-family: var(--font-mono); font-size: var(--text-meta); }
  .muted { color: var(--text-muted); }
  .block { display: block; margin-top: 4px; }
</style>
