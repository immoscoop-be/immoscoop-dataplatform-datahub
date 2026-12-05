<script lang="ts">
  import { tick, untrack } from 'svelte';
  import { NO_PASSWORD_MANAGER } from '@datahub/ui/foundations/fields.js';
  import EditBar from '@datahub/ui/containers/EditBar.svelte';
  import Icon from '@datahub/ui/foundations/Icon.svelte';
  import { currentLanguage, t } from '@datahub/ui/foundations/texts.svelte.js';
  import OriginTag from '@datahub/ui/marks/OriginTag.svelte';
  import Segmented from '@datahub/ui/primitives/Segmented.svelte';
  import { type Note, onField } from '@datahub/contracts/notes';
  import type { Field, ResourceDetail } from '../lib/catalogue.js';
  import { flowBox, markPlace } from '../lib/flowBox.svelte.js';
  import LearningRef from './LearningRef.svelte';
  import ReportedLine from './ReportedLine.svelte';
  import SeemsWrong from './SeemsWrong.svelte';
  import type { Reporting } from '../lib/messages.js';

  /**
   * The Columns of a Resource (Columns table): each field with its type, its Business Description next
   * to its description from dbt, its Entity, and what it serves as, the partition, a cluster column with
   * its place, a Parameter. Its Owner Unit and the Data Team edit the Business Descriptions in place
   * (FR-RC-16), from 2 · Described on (DEC-MR-10); a Data Admin opens step 2 of adding with Edit relations
   * (DEC-UX-107). A Key Field carries "Key Field" with a key, first (DEC-UX-266). A field a Note in force is on carries "Note", with its code and title on hover and the
   * way to the Notes (FR-RC-45).
   */
  let {
    resource,
    canEdit,
    relate,
    onsave,
    onrelate,
    ongaps,
    reporting,
  }: {
    resource: ResourceDetail;
    canEdit: boolean;
    /** "Seems wrong?" next to the description from dbt of a field, and that it is reported (FR-CV-17). */
    reporting?: Reporting;
    /** Whether the User may change the grain and relations: a Data Admin. */
    relate: boolean;
    onsave: (fields: { name: string; businessDescription: string }[]) => Promise<boolean>;
    onrelate: () => void;
    /** Opens the Notes of its Overview. */
    ongaps: () => void;
  } = $props();

  const details = $derived(resource.details);
  const mapped = $derived(new Map(details.mappings.map((mapping) => [mapping.field, mapping])));
  const editable = $derived(canEdit && resource.level >= 2);
  /** The fields added since the last Confirmation and not seen yet, marked New (FR-MR-12). */
  const added = $derived(new Set(resource.changes.filter((change) => change.change === 'added').map((change) => change.field)));
  /** The descriptions from dbt that changed in the last 30 days, by field, with the text before (FR-RC-17). */
  const changedInDbt = $derived(new Map(resource.descriptionChanges.flatMap((change) => (change.field ? [[change.field, change]] : []))));
  const LOCALES = { nl: 'nl-BE', en: 'en-GB' } as const;
  const day = (value: string) => new Intl.DateTimeFormat(LOCALES[currentLanguage()], { day: 'numeric', month: 'short' }).format(new Date(value));
  /** The Notes in force on a field under Fields, by field: about it, or with a condition on it (DEC-RC-42). */
  const gapsOf = $derived.by(() => {
    const by = new Map<string, Note[]>();
    for (const field of resource.fields) {
      const on = resource.card.notes.filter((note) => onField(note, field.name));
      if (on.length > 0) by.set(field.name, on);
    }
    return by;
  });
  const gapTitle = (notes: readonly Note[]) => notes.map((note) => `${note.code}: ${note.title}`).join('\n');
  let show = $state<'all' | 'changed'>('all');
  const listed = $derived(show === 'changed' ? resource.fields.filter((field) => changedInDbt.has(field.name)) : resource.fields);

  /** What a field serves as, in the order of the design: a Key Field first (DEC-UX-266), the partition, a cluster column. */
  function roles(field: Field): { label: string; strong: boolean; warn?: boolean; key?: boolean }[] {
    const cluster = details.clusterBy.indexOf(field.name);
    return [
      ...(resource.card.keyFields.includes(field.name) ? [{ label: t('resource.role.keyField'), strong: false, key: true }] : []),
      ...(details.partition?.field === field.name ? [{ label: t('resource.role.partition'), strong: true }] : []),
      ...(cluster >= 0 ? [{ label: t('resource.role.cluster', { number: cluster + 1 }), strong: true }] : []),
      ...(added.has(field.name) ? [{ label: t('resource.role.new'), strong: false, warn: true }] : []),
    ];
  }

  let editing = $state(false);
  let saving = $state(false);
  let failed = $state(false);
  let texts: Record<string, string> = $state({});

  function start() {
    texts = Object.fromEntries(resource.fields.map((field) => [field.name, field.businessDescription]));
    failed = false;
    editing = true;
  }

  // The Flow Box led here to describe the Key Fields (DEC-UX-303): Columns opens for editing, the first Key Field
  // without a Business Description in focus and marked.
  $effect(() => {
    if (flowBox.aim?.resource !== resource.id) return;
    untrack(() => {
      if (!flowBox.take(resource.id, ['fields']) || !editable) return;
      if (!editing) start();
      show = 'all';
      const missing = resource.journey?.steps.find((step) => step.id === 'fields')?.fieldsMissing ?? [];
      const first = missing[0] ?? resource.card.keyFields[0] ?? resource.fields[0]?.name;
      void tick().then(() => {
        const field = first ? document.querySelector<HTMLTextAreaElement>(`textarea[data-field="${CSS.escape(first)}"]`) : null;
        field?.focus();
        field?.scrollIntoView({ block: 'center' });
        markPlace(field);
      });
    });
  });

  async function save(event: SubmitEvent) {
    event.preventDefault();
    const changed = resource.fields
      .filter((field) => (texts[field.name] ?? '').trim() !== field.businessDescription)
      .map((field) => ({ name: field.name, businessDescription: (texts[field.name] ?? '').trim() }));
    if (changed.length === 0) {
      editing = false;
      return;
    }
    saving = true;
    const ok = await onsave(changed);
    saving = false;
    failed = !ok;
    editing = !ok;
  }
</script>

<!-- The Business Description is a term of the dictionary: its marker gives its definition first (DEC-UX-279). -->
{#snippet business()}
  <LearningRef place="businessDescription">{#snippet children(mark)}<span>{t('description.business')}{@render mark?.()}</span>{/snippet}</LearningRef>
{/snippet}

{#snippet pills(field: Field)}
  {#each roles(field) as role (role.label)}<span class="pill" class:strong={role.strong} class:warn={role.warn}>{#if role.key}<Icon name="key" />{/if}{role.label}</span>{/each}
  {#if gapsOf.has(field.name)}
    <button type="button" class="pill gap" title={gapTitle(gapsOf.get(field.name) ?? [])} onclick={ongaps}><Icon name="circle-dashed-fill" />{t('notes.marker')}</button>
  {/if}
{/snippet}

{#if editing}
  <form onsubmit={save} novalidate>
    <EditBar text={t('resource.fields.editing')} cancelLabel={t('collection.cancel')} saveLabel={t('collection.save')} {saving} oncancel={() => (editing = false)} />
    {#if failed}<p class="failed" role="alert">{t('resource.saveFailed')}</p>{/if}
    <div class="filter">
      <Segmented
        options={[
          { value: 'all', label: `${t('resource.fields.all')} · ${resource.fields.length}` },
          { value: 'changed', label: `${t('resource.fields.changed')} · ${changedInDbt.size}` },
        ]}
        bind:value={show}
        label={t('resource.fields.show')}
        surface="sub"
      />
    </div>
    <div class="rows">
      <div class="row headrow">
        <span class="label">{t('resource.column.field')}</span>
        <span class="label">{@render business()} <OriginTag origin="owner" /></span>
        <span class="label">{t('description.dbt')} <LearningRef place="dbt" shape="chip">{#snippet children(mark)}<OriginTag origin="dbt" {mark} />{/snippet}</LearningRef></span>
      </div>
      {#each listed as field (field.name)}
        {@const changed = changedInDbt.get(field.name)}
        <div class="row">
          <div>
            <div class="mono name">{field.name}</div>
            <div class="type">{field.dataType ?? ''}</div>
            <div class="roles">{@render pills(field)}</div>
          </div>
          <textarea {...NO_PASSWORD_MANAGER} data-field={field.name} bind:value={texts[field.name]} rows="3" maxlength="2000" aria-label={`${t('description.business')} · ${field.name}`} placeholder={t('resource.fields.placeholder')}></textarea>
          <div>
            {#if changed}<span class="pill warn">{t('resource.changedInDbt', { date: day(changed.at) })}</span>{/if}
            <p class="dbt">{field.description || '–'}</p>
            {#if changed}<p class="before">{t('resource.before', { text: changed.before || '–' })}</p>{/if}
          </div>
        </div>
      {/each}
    </div>
    <p class="note">{t('resource.fields.note')}</p>
  </form>
{:else}
  <div class="top">
    <p class="meta">{t('resource.columns.text')}</p>
    {#if relate}<button type="button" class="edit" title={t('resource.editRelations.title')} onclick={onrelate}><Icon name="graph-fill" />{t('resource.editRelations')}</button>{/if}
    {#if editable}<button type="button" class="edit" onclick={start}><Icon name="pencil-simple-fill" />{t('resource.edit')}</button>{/if}
  </div>
  <div class="scroll">
    <table aria-label={t('resource.tab.columns')}>
      <thead>
        <tr>
          <th>{t('resource.column.name')}</th>
          <th>{t('resource.column.type')}</th>
          <th>{@render business()} <OriginTag origin="owner" /></th>
          <th>{t('description.dbt')} <LearningRef place="dbt" shape="chip">{#snippet children(mark)}<OriginTag origin="dbt" {mark} />{/snippet}</LearningRef></th>
          <th>{t('resource.column.entity')}</th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        {#each resource.fields as field (field.name)}
          {@const mapping = mapped.get(field.name)}
          <tr>
            <td class="mono">{field.name}</td>
            <td class="type">{field.dataType ?? ''}</td>
            {#if field.businessDescription}<td>{field.businessDescription}</td>{:else}<td class="none" aria-label={t('resource.noBusiness')}>–</td>{/if}
            <td class="dbt">{field.description || '–'}{#if field.description}<SeemsWrong {reporting} field={field.name} compact />{/if}<ReportedLine {reporting} field={field.name} short /></td>
            <td>{#if mapping}<span class="code">{mapping.identity}</span>{/if}</td>
            <td><span class="roles">{@render pills(field)}</span></td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
{/if}

<style>
  .top { display: flex; align-items: center; gap: 12px; margin: 0 6px 4px; }
  .top .meta { flex: 1; margin: 0; }
  .edit { all: unset; display: inline-flex; align-items: center; gap: 4px; padding: 2px 6px; border-radius: var(--radius-sm); font-size: var(--text-meta); color: var(--text-muted); cursor: pointer; }
  .edit:hover { color: var(--text-primary); background: var(--tint-hover); }
  .edit:focus-visible { outline: 2px solid var(--text-secondary); }
  .scroll { overflow-x: auto; }
  table { width: 100%; border-collapse: collapse; font-size: var(--text-small); }
  th { font-size: var(--text-meta); color: var(--text-muted); font-weight: var(--weight-regular); text-align: left; padding: 8px 10px; white-space: nowrap; }
  td { padding: 10px; border-top: 1px solid var(--tint-hover); vertical-align: top; line-height: 1.5; }
  .type { color: var(--text-muted); font-size: var(--text-meta); }
  .dbt { color: var(--text-secondary); }
  .none { color: var(--text-muted); }
  .code { display: inline-flex; font: var(--text-meta) var(--font-mono); color: var(--text-secondary); background: var(--surface-sub); padding: 3px 8px; border-radius: var(--radius-chip); }
  .roles { display: inline-flex; flex-wrap: wrap; gap: 4px; }
  .gap { display: inline-flex; align-items: center; gap: 4px; border: 0; font: inherit; cursor: pointer; }
  .gap :global(.icon) { font-size: 12px; color: var(--text-muted); }
  .pill { font-size: 10px; color: var(--text-secondary); background: var(--tint-hover); padding: 2px 7px; border-radius: var(--radius-pill); white-space: nowrap; }
  .pill.strong { color: var(--text-primary); background: var(--tint-active); }
  .pill :global(.icon) { font-size: 11px; margin-right: 3px; vertical-align: -1px; }
  .pill.warn { color: var(--signal-warn); }
  .filter { margin: 12px 6px 0; }
  .before { margin: 6px 0 0; font-size: var(--text-meta); color: var(--text-muted); line-height: 1.5; }
  .row .pill.warn { display: inline-block; margin-bottom: 5px; }
  .rows { margin-top: 8px; }
  .row { display: grid; grid-template-columns: minmax(140px, 0.8fr) minmax(0, 1.6fr) minmax(0, 1.3fr); gap: 18px; padding: 14px 6px; border-top: 1px solid var(--tint-hover); }
  .headrow { border-top: 0; padding-bottom: 6px; }
  .headrow .label { display: inline-flex; align-items: center; gap: 8px; margin: 0; }
  .name { font-size: var(--text-small); }
  .roles:not(:empty) { margin-top: 6px; }
  .row .dbt { margin: 0; font-size: var(--text-small); line-height: 1.5; }
  textarea { width: 100%; box-sizing: border-box; font: var(--text-small) var(--font-family); line-height: 1.5; color: var(--text-primary); background: var(--surface-solid); border: 1px solid var(--tint-active); border-radius: var(--radius-field); padding: 8px 10px; resize: vertical; }
  textarea:focus { outline: 2px solid var(--text-secondary); outline-offset: 1px; }
  .note { margin: 14px 6px 0; font-size: var(--text-meta); color: var(--text-muted); line-height: 1.5; }
  .failed { margin: 8px 0; font-size: var(--text-small); color: var(--signal-urgent); }
  @media (max-width: 900px) { .row { grid-template-columns: 1fr; gap: 8px; } .headrow { display: none; } }
</style>
