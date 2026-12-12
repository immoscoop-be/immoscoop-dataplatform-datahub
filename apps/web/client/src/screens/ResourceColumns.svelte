<script lang="ts">
  import { tick, untrack } from 'svelte';
  import { NO_PASSWORD_MANAGER } from '@datahub/ui/foundations/fields.js';
  import EditBar from '@datahub/ui/containers/EditBar.svelte';
  import Icon from '@datahub/ui/foundations/Icon.svelte';
  import { portal } from '@datahub/ui/foundations/portal.js';
  import { currentLanguage, t, tParts } from '@datahub/ui/foundations/texts.svelte.js';
  import Button from '@datahub/ui/primitives/Button.svelte';
  import OriginTag from '@datahub/ui/marks/OriginTag.svelte';
  import Segmented from '@datahub/ui/primitives/Segmented.svelte';
  import { type Note, onField } from '@datahub/contracts/notes';
  import NoteCodeChip from '@datahub/ui/components/NoteCodeChip.svelte';
  import { markOf } from '@datahub/ui/components/notes.js';
  import type { Form } from '@datahub/contracts/clearance';
  import type { IconName } from '@datahub/ui/foundations/icons.js';
  import type { Field, ResourceDetail } from '../lib/catalogue.js';
  import { formCounts, maskExample, rowsLines } from '../lib/clearedFields.js';
  import { formWord } from '../lib/clearance.js';
  import { formSaid } from '../lib/sources.js';
  import { fixedLocks, hideAllOf, isKeyField, isRead, lockTitle, lockWord, readersSentence, type Showing, shownUnder, type Visibility } from '../lib/hiddenFields.js';
  import type { Readers } from '../lib/query.js';
  import { lensPath } from '../lib/routes.js';
  import { flowBox, markPlace } from '../lib/flowBox.svelte.js';
  import { noteDesk } from '../lib/notes.svelte.js';
  import LearningRef from './LearningRef.svelte';
  import ReportedLine from './ReportedLine.svelte';
  import SeemsWrong from './SeemsWrong.svelte';
  import type { Reporting } from '../lib/messages.js';

  /**
   * The Columns of a Resource (Columns table): each field with its type, its Business Description next
   * to its description from dbt, its Entity, and what it serves as, the partition, a cluster column with
   * its place, a Parameter. Its Owner Unit and the Data Team edit the Business Descriptions in place
   * (FR-RC-16), from 2 · Described on (DEC-MR-10); a Data Admin opens step 2 of adding with Edit relations
   * (DEC-UX-107). A Key Field carries "Key Field" with a key, first (DEC-UX-266). A field a Note in force is on carries the Note Code chip of each, with its type, status
   * and title on hover, which opens the Note (FR-RC-45, DEC-UX-423).
   *
   * For its Owner Unit and the Data Team, `visibility` adds the Hidden Fields (FR-RC-55, DEC-UX-432): a first column
   * Colleagues with an eye per field, Visible or Hidden, that hides or shows it at a click; a lock with its reason in a
   * word for a field the Resource stands on; a Hidden Field greyed. Above the table, how many fields colleagues see,
   * the filter All, Visible and Hidden, and Show all and Hide all. Hiding a field a Lens or a query of a colleague reads,
   * or a Key Field, asks first in a row under it (FR-RC-58, FR-RC-60). A colleague sees none of it.
   *
   * For whoever may change the Clearances of its Collection, `labelling` adds "Classifications" with the shield next to
   * Edit, the way to the tab Columns in the mode of its Owner, a Classification per field (FR-PL-32, OP-UX-176).
   *
   * For a colleague, once Clearance started for its Collection, catalogue gives only the fields their Clearances give
   * them (`cleared`, TR-PL-22): a first column What you get, each field as is, masked with how a masked value looks, or
   * hashed, a fingerprint at the end of a personal one, and above the table a line that counts them by form, from their
   * Clearances on its Collection (FR-PL-33, DEC-UX-451). A field whose form differs per row, or that comes only in
   * totals, says so in the words of Test, and its hover, on the mouse or on keyboard focus, which rows give which form
   * and through which Clearance (DEC-UX-465). Before Clearance started, the tab stays as it is.
   */
  let {
    resource,
    canEdit,
    relate,
    onsave,
    onrelate,
    reporting,
    visibility,
    labelling,
    collectionName = '',
  }: {
    resource: ResourceDetail;
    canEdit: boolean;
    /** "Seems wrong?" next to the description from dbt of a field, and that it is reported (FR-CV-17). */
    reporting?: Reporting;
    /** Whether the User may change the grain and relations: a Data Admin. */
    relate: boolean;
    onsave: (fields: { name: string; businessDescription: string }[]) => Promise<boolean>;
    onrelate: () => void;
    /** Hiding and showing fields for colleagues, for who may (`canHideFields`); left out, Columns shows none of it. */
    visibility?: Visibility;
    /** Where the Classification of each field is given, for whoever may change the Clearances of its Collection. */
    labelling?: string;
    /** The name of its Collection, for what "Classifications" says on hover. */
    collectionName?: string;
  } = $props();

  const details = $derived(resource.details);
  /** The fields are those the Clearances of a colleague give them, each with its form (FR-PL-33). */
  const cleared = $derived(resource.cleared === true);
  const yours = $derived(cleared ? formCounts(resource.fields) : []);
  const FORM_ICONS: Record<Form | 'rows', IconName> = { view: 'eye', masked: 'asterisk', hashed: 'hash', rows: 'rows', totals: 'chart-bar', none: 'minus' };
  const COUNT_KEYS = {
    view: 'resource.columns.yours.view',
    masked: 'resource.columns.yours.masked',
    hashed: 'resource.columns.yours.hashed',
    rows: 'resource.columns.yours.rows',
    totals: 'resource.columns.yours.totals',
  } as const;
  /** The fields as the Row filter reads them back, for which rows give which form. */
  const filterFields = $derived(resource.fields.map((field) => ({ name: field.name, type: field.dataType ?? 'STRING' })));
  /**
   * The field whose hover shows, and where: under its form, over the scroll of the table, hung on the page itself
   * (DEC-UX-174); above it where the window has no room left under it.
   */
  let tip = $state<{ field: string; left: number; top: number | null; bottom: number | null } | null>(null);
  const TIP_ROOM = 140;
  function showTip(field: string, target: EventTarget | null): void {
    const box = (target as HTMLElement).getBoundingClientRect();
    const left = Math.max(8, Math.min(box.left - 6, window.innerWidth - 400));
    const under = box.bottom + 8 + TIP_ROOM <= window.innerHeight;
    tip = { field, left, top: under ? box.bottom + 8 : null, bottom: under ? null : window.innerHeight - box.top + 8 };
  }
  const hideTip = (field: string) => tip?.field === field && (tip = null);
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

  let showing = $state<Showing>('all');
  const rows = $derived(visibility ? shownUnder(resource.fields, showing) : resource.fields);
  const visibleCount = $derived(resource.fields.filter((field) => !field.hidden).length);
  const hiddenNames = $derived(resource.fields.filter((field) => field.hidden).map((field) => field.name));
  const hideable = $derived(hideAllOf(resource.fields));
  /** The fields that ask before they are hidden, with what reads them (null: nothing known to read it). */
  let asks = $state<Record<string, Readers | null>>({});
  /** The fields being asked about or changed, whose eye waits. */
  let busy = $state<string[]>([]);
  let changeFailed = $state(false);
  const columns = $derived(6 + (visibility ? 1 : 0) + (cleared ? 1 : 0));
  /** How wide the table shows: a row that asks stays within it, also when the table scrolls sideways. */
  let shownWidth = $state(0);

  async function apply(change: Parameters<Visibility['change']>[0]) {
    if (!visibility) return;
    const names = [...change.hide, ...change.show];
    busy = [...busy, ...names];
    changeFailed = !(await visibility.change(change));
    busy = busy.filter((name) => !names.includes(name));
  }

  function dropAsk(name: string) {
    const { [name]: _dropped, ...rest } = asks;
    asks = rest;
  }

  /** The eye: shows a Hidden Field at once; hides a field at once unless a Lens or a query reads it, or it is a Key Field. */
  async function toggle(field: Field) {
    if (!visibility || busy.includes(field.name)) return;
    if (field.hidden) return apply({ hide: [], show: [field.name] });
    if (field.name in asks) return dropAsk(field.name);
    busy = [...busy, field.name];
    const readers = await visibility.readers([field.name]).catch(() => null);
    busy = busy.filter((name) => name !== field.name);
    if (isKeyField(field) || isRead(readers)) {
      asks = { ...asks, [field.name]: readers };
      return;
    }
    return apply({ hide: [field.name], show: [] });
  }

  function confirmHide(field: Field) {
    dropAsk(field.name);
    return apply({ hide: [field.name], show: [], ...(isKeyField(field) ? { dropKeyFields: true } : {}) });
  }

  /** Hide all: the fields nothing reads go at once; one a Lens or a query reads asks in its row. */
  async function hideAll() {
    if (!visibility || hideable.length === 0) return;
    const names = hideable.filter((name) => !(name in asks));
    if (names.length === 0) return;
    const all = await visibility.readers(names).catch(() => null);
    if (!isRead(all)) return apply({ hide: names, show: [] });
    const each = await Promise.all(names.map(async (name) => [name, await visibility.readers([name]).catch(() => null)] as const));
    asks = { ...asks, ...Object.fromEntries(each.filter(([, readers]) => isRead(readers))) };
    const free = each.filter(([, readers]) => !isRead(readers)).map(([name]) => name);
    if (free.length > 0) await apply({ hide: free, show: [] });
  }

  function showAll() {
    if (hiddenNames.length > 0) return apply({ hide: [], show: hiddenNames });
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
    {#each gapsOf.get(field.name) ?? [] as note (note.code)}<NoteCodeChip note={markOf(note)} onopen={() => noteDesk.open(note.code, resource)} />{/each}
  {/if}
  {#if field.gets?.personal}<span class="personal" role="img" title={t('resource.columns.yours.personal')} aria-label={t('resource.columns.yours.personal')}><Icon name="fingerprint-simple" /></span>{/if}
{/snippet}

<!--
  What a colleague gets of a field once Clearance started: as is, masked with how a masked value looks, or hashed
  (FR-PL-33); "differs per row" or "in totals", the words of Test, with which rows give which form on its hover (DEC-UX-465).
-->
{#snippet gets(field: Field)}
  {#if field.gets}
    {@const gets = field.gets}
    {#if gets.form === 'rows' || gets.form === 'totals'}
      {@const id = `columns-tip-${field.name}`}
      <button
        type="button"
        class="has-tip"
        aria-describedby={id}
        aria-expanded={tip?.field === field.name}
        onmouseenter={(event) => showTip(field.name, event.currentTarget)}
        onmouseleave={() => hideTip(field.name)}
        onfocus={(event) => showTip(field.name, event.currentTarget)}
        onblur={() => hideTip(field.name)}
        onclick={(event) => (tip?.field === field.name ? (tip = null) : showTip(field.name, event.currentTarget))}
        onkeydown={(event) => event.key === 'Escape' && hideTip(field.name)}
        ><span class="form"><Icon name={FORM_ICONS[gets.form]} />{formWord(gets.form)}</span></button
      >
      <span class="tip" role="tooltip" {id} hidden={tip?.field !== field.name} style:left="{tip?.left ?? 0}px" style:top={tip?.top != null ? `${tip.top}px` : null} style:bottom={tip?.bottom != null ? `${tip.bottom}px` : null} {@attach portal}>
        {#each rowsLines(gets, filterFields) as line, index (index)}
          <span class="tip-line" class:off={line.form === 'none'}
            ><Icon name={FORM_ICONS[line.form]} /><span
              >{#each line.parts as part, at (at)}{#if 'name' in part}<span class="mono">{part.name}</span>{:else if 'clearance' in part}<b>{part.clearance}</b>{:else if 'strong' in part}<b>{part.strong}</b>{:else if 'symbol' in part}{part.symbol}{:else}{part.text}{/if}{/each}{#if line.example}{' · '}<span class="mono">{line.example}</span>{/if}</span
            ></span
          >
        {/each}
      </span>
    {:else}
      {@const example = maskExample(gets)}
      <span class="form" class:masked={gets.form === 'masked'}><Icon name={FORM_ICONS[gets.form]} />{formSaid(gets.form)}</span>
      {#if example}<span class="example" title={t('resource.columns.yours.example')}>{example}</span>{/if}
    {/if}
  {/if}
{/snippet}

<!-- The eye of a field for colleagues (DEC-UX-432): Visible or Hidden at a click, or a lock with its reason in a word. -->
{#snippet eye(field: Field)}
  {@const fixed = fixedLocks(field)}
  {#if fixed[0]}
    {@const title = lockTitle(field.locked ?? [])}
    <span class="vis-lock" role="img" {title} aria-label={title}><Icon name="lock-simple" />{lockWord(fixed[0])}</span>
  {:else if field.hidden}
    {@const title = t('hidden.eye.show', { field: field.name })}
    <button type="button" class="vis-btn" aria-pressed="false" aria-label={title} {title} aria-busy={busy.includes(field.name)} onclick={() => toggle(field)}><Icon name="eye-slash" />{t('hidden.hidden')}</button>
  {:else}
    {@const title = t('hidden.eye.hide', { field: field.name })}
    <button type="button" class="vis-btn" aria-pressed="true" aria-label={title} {title} aria-busy={busy.includes(field.name)} onclick={() => toggle(field)}
      ><Icon name="eye" />{t('hidden.visible')}{#if isKeyField(field)}<span class="vis-note">· {t('resource.role.keyField')}</span>{/if}</button
    >
  {/if}
{/snippet}

<!-- Hiding a field a Lens or a query of a colleague reads, or a Key Field, asks first in a row under it (FR-RC-58, FR-RC-60). -->
{#snippet ask(field: Field, readers: Readers | null)}
  {@const keyField = isKeyField(field)}
  <tr>
    <td colspan={columns} class="vis-confirm-cell">
      <div class="vis-ask" role="alertdialog" aria-label={t('hidden.ask.label', { field: field.name })} style:max-width={shownWidth > 0 ? `${shownWidth - 20}px` : null}>
        <Icon name="warning-fill" />
        <p>
          <b>{#each tParts('hidden.ask.title', {}, { field: field.name }) as part, index (index)}{#if 'name' in part}<span class="mono">{part.name}</span>{:else}{part.text}{/if}{/each}</b>
          {#if keyField}{t('hidden.ask.keyField')}{/if}
          {#if isRead(readers)}{#each readersSentence(readers) as part, index (index)}{#if 'lens' in part}<a class="text-link" href={lensPath(part.lens.id)}>{part.lens.name}</a>{:else}{part.text}{/if}{/each}{:else}{t('hidden.ask.noReaders')}{/if}
        </p>
        <Button variant="outline" onclick={() => dropAsk(field.name)}>{t('collection.cancel')}</Button>
        <Button onclick={() => confirmHide(field)}>{keyField ? t('hidden.ask.dropKeyField') : t('hidden.ask.anyway')}</Button>
      </div>
    </td>
  </tr>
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
    <p class="meta">{cleared ? t('resource.columns.yours.text') : t('resource.columns.text')}</p>
    {#if relate}<button type="button" class="edit" title={t('resource.editRelations.title')} onclick={onrelate}><Icon name="graph-fill" />{t('resource.editRelations')}</button>{/if}
    {#if labelling}<a class="edit" href={labelling} title={t('resource.classifications.title', { collection: collectionName })}><Icon name="shield-check-fill" />{t('resource.classifications')}</a>{/if}
    {#if editable}<button type="button" class="edit" onclick={start}><Icon name="pencil-simple-fill" />{t('resource.edit')}</button>{/if}
  </div>
  {#if visibility}
    <div class="vis-bar">
      <LearningRef place="hiddenField"
        >{#snippet children(mark)}<span class="vis-count"
            ><Icon name="eye" /><span
              >{#each tParts('hidden.count', {}, { count: t('hidden.countOf', { visible: visibleCount, total: resource.fields.length }) }) as part, index (index)}{#if 'name' in part}<b>{part.name}</b>{:else}{part.text}{/if}{/each}</span
            >{@render mark?.()}</span
          >{/snippet}</LearningRef
      >
      <Segmented
        options={[
          { value: 'all', label: t('hidden.filter.all') },
          { value: 'visible', label: t('hidden.filter.visible') },
          { value: 'hidden', label: t('hidden.filter.hidden') },
        ]}
        bind:value={showing}
        label={t('hidden.filter')}
        surface="sub"
      />
      <span class="vis-all">
        <button type="button" class="text-link" title={t('hidden.showAll.title')} disabled={hiddenNames.length === 0} onclick={showAll}>{t('hidden.showAll')}</button>
        <button type="button" class="text-link" title={t('hidden.hideAll.title')} disabled={hideable.length === 0} onclick={hideAll}>{t('hidden.hideAll')}</button>
      </span>
    </div>
    {#if changeFailed}<p class="failed" role="alert">{t('hidden.failed')}</p>{/if}
  {/if}
  {#if cleared}
    <div class="vis-bar">
      <span class="vis-count"
        ><Icon name="eye" /><span
          ><b>{t('resource.columns.yours.count', { count: resource.fields.length })}</b>
          {yours.length > 0
            ? t('resource.columns.yours.forms', { forms: yours.map((one) => t(COUNT_KEYS[one.form], { count: one.count })).join(', '), collection: collectionName })
            : t('resource.columns.yours.none', { collection: collectionName })}</span
        ></span
      >
    </div>
  {/if}
  <div class="scroll" bind:clientWidth={shownWidth}>
    <table aria-label={t('resource.tab.columns')}>
      <thead>
        <tr>
          {#if visibility}<th class="vis">{t('hidden.column')}</th>{/if}
          {#if cleared}<th class="gets">{t('resource.columns.yours.column')}</th>{/if}
          <th>{t('resource.column.name')}</th>
          <th>{t('resource.column.type')}</th>
          <th>{@render business()} <OriginTag origin="owner" /></th>
          <th>{t('description.dbt')} <LearningRef place="dbt" shape="chip">{#snippet children(mark)}<OriginTag origin="dbt" {mark} />{/snippet}</LearningRef></th>
          <th>{t('resource.column.entity')}</th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        {#each rows as field (field.name)}
          {@const mapping = mapped.get(field.name)}
          <tr class:row-hidden={visibility && field.hidden}>
            {#if visibility}<td class="vis">{@render eye(field)}</td>{/if}
            {#if cleared}<td class="gets">{@render gets(field)}</td>{/if}
            <td class="mono">{field.name}</td>
            <td class="type">{field.dataType ?? ''}</td>
            {#if field.businessDescription}<td>{field.businessDescription}</td>{:else}<td class="none" aria-label={t('resource.noBusiness')}>–</td>{/if}
            <td class="dbt">{field.description || '–'}{#if field.description}<SeemsWrong {reporting} field={field.name} compact />{/if}<ReportedLine {reporting} field={field.name} short /></td>
            <td>{#if mapping}<span class="code">{mapping.identity}</span>{/if}</td>
            <td><span class="roles">{@render pills(field)}</span></td>
          </tr>
          {#if visibility && field.name in asks && !field.hidden}{@render ask(field, asks[field.name] ?? null)}{/if}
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
  /* Hidden Fields (DEC-UX-432), as base.css of the design draws them. */
  .vis-bar { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin: 0 6px 10px; font-size: var(--text-small); color: var(--text-secondary); }
  .vis-count { display: inline-flex; align-items: center; gap: 6px; }
  .vis-count b { color: var(--text-primary); font-weight: var(--weight-medium); }
  .vis-all { margin-left: auto; display: inline-flex; gap: 14px; }
  .text-link { all: unset; color: inherit; text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
  .text-link:disabled { color: var(--text-muted); cursor: default; }
  .text-link:focus-visible { outline: 2px solid var(--text-secondary); }
  th.vis, td.vis { width: 104px; white-space: nowrap; }
  .vis-btn { display: inline-flex; align-items: center; gap: 6px; height: 26px; padding: 0 8px; border: 0; border-radius: var(--radius-pill); background: none; color: var(--text-primary); font: var(--text-meta) var(--font-family); cursor: pointer; }
  .vis-btn :global(.icon) { font-size: 16px; }
  .vis-btn:hover { background: var(--tint-hover); }
  .vis-btn:focus-visible { outline: 2px solid var(--text-secondary); }
  .vis-btn[aria-pressed='false'] { color: var(--text-muted); }
  .vis-btn[aria-busy='true'] { cursor: progress; }
  .vis-note { color: var(--text-muted); }
  .vis-lock { display: inline-flex; align-items: center; gap: 6px; height: 26px; padding: 0 8px; font-size: var(--text-meta); color: var(--text-muted); cursor: help; }
  .vis-lock :global(.icon) { font-size: 14px; }
  tr.row-hidden > td:not(.vis) { opacity: 0.5; }
  /* What a colleague gets of each field (FR-PL-33), as resource-columns-colleague draws it. */
  th.gets, td.gets { min-width: 190px; }
  .form { display: inline-flex; align-items: center; gap: 5px; font-size: var(--text-meta); color: var(--text-secondary); white-space: nowrap; }
  .form :global(.icon) { font-size: 13px; }
  .form.masked { color: var(--text-primary); }
  .example { display: block; margin: 3px 0 0 4px; font: var(--text-meta) var(--font-mono); color: var(--text-muted); }
  .personal { display: inline-flex; color: var(--text-muted); }
  /* A field that differs per row or comes in totals: its words underlined in dots, which rows give which form on its hover (DEC-UX-465). */
  .has-tip { all: unset; display: inline-flex; cursor: help; border-radius: var(--radius-sm); }
  .has-tip .form { color: var(--text-primary); text-decoration: underline dotted color-mix(in srgb, currentColor 50%, transparent); text-decoration-thickness: 1.5px; text-underline-offset: 3px; }
  .has-tip:focus-visible { outline: 2px solid var(--text-secondary); outline-offset: 2px; }
  .tip { position: fixed; z-index: 30; width: 380px; max-width: calc(100vw - 16px); box-sizing: border-box; display: flex; flex-direction: column; gap: 6px; padding: 10px 12px; border-radius: var(--radius-md); background: var(--surface-solid); box-shadow: var(--sheet-shadow); font-size: var(--text-meta); line-height: 1.5; color: var(--text-primary); white-space: normal; }
  .tip[hidden] { display: none; }
  .tip b { font-weight: var(--weight-medium); }
  .tip .mono { font-family: var(--font-mono); }
  .tip-line { display: grid; grid-template-columns: 16px minmax(0, 1fr); gap: 6px; align-items: start; }
  .tip-line > :global(.icon) { font-size: 13px; color: var(--text-secondary); margin-top: 2px; }
  .tip-line.off { color: var(--text-muted); }
  td.vis-confirm-cell { border-top: 0; padding-top: 0; }
  .vis-ask { position: sticky; left: 10px; box-sizing: border-box; display: flex; align-items: center; gap: 12px; padding: 12px 14px; border-radius: var(--radius-md); background: color-mix(in srgb, var(--signal-warn) 12%, var(--card)); font-size: var(--text-small); line-height: 1.5; }
  .vis-ask > :global(.icon) { flex: none; font-size: 18px; color: var(--signal-warn); }
  .vis-ask p { flex: 1; margin: 0; color: var(--text-primary); }
  @media (max-width: 900px) { .row { grid-template-columns: 1fr; gap: 8px; } .headrow { display: none; } }
</style>
