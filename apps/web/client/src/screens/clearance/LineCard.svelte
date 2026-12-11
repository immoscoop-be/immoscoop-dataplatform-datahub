<script lang="ts">
  import { type CeilingForm, COMMON, type FieldItem, type GrantForm, type Line, type MeasureKind } from '@datahub/contracts/clearance';
  import type { Condition, FilterField } from '@datahub/contracts/row-filter';
  import RowFilter from '@datahub/ui/components/RowFilter.svelte';
  import RowFilterSentence from '@datahub/ui/components/RowFilterSentence.svelte';
  import MenuButton from '@datahub/ui/containers/MenuButton.svelte';
  import Icon from '@datahub/ui/foundations/Icon.svelte';
  import type { IconName } from '@datahub/ui/foundations/icons.js';
  import { NO_PASSWORD_MANAGER } from '@datahub/ui/foundations/fields.js';
  import { t } from '@datahub/ui/foundations/texts.svelte.js';
  import Button from '@datahub/ui/primitives/Button.svelte';
  import Loading from '@datahub/ui/primitives/Loading.svelte';
  import {
    type ClearanceState,
    fieldsMode,
    formWord,
    isPersonal,
    lineResource,
    namesItem,
    resourcesMode,
    toggleExceptResource,
    toggleItem,
    toggleName,
    withFieldsMode,
    withKind,
    withMeasure,
    withResources,
  } from '../../lib/clearance.js';
  import LinePick, { type PickItem } from './LinePick.svelte';

  /**
   * A line of a Clearance as a card (DEC-UX-441): its verb and form on top, Grant view, Block at most masked,
   * Aggregate only totals; Resource, Rows and Fields as labelled rows under it, each a choice that opens on a click. Rows
   * is the Row filter, read as its sentence, only on a line of one Resource; on Every Resource it is a fixed Every row,
   * with why. An aggregate line has its lists in the same card. Read-only for `.datateam`.
   */
  let {
    line,
    sees,
    readonly = false,
    changed = false,
    broken = false,
    fieldsOf,
    onchange,
    onremove,
  }: {
    line: Line;
    sees: Pick<ClearanceState, 'collection' | 'resources' | 'classifications'>;
    readonly?: boolean;
    /** Not saved yet: new or changed. */
    changed?: boolean;
    /** It breaks a rule of a Clearance, as Save would say (TR-PL-12). */
    broken?: boolean;
    /** The fields of a Resource as the Row filter takes them, with their types. */
    fieldsOf: (resourceId: string) => Promise<FilterField[]>;
    onchange: (line: Line) => void;
    onremove: () => void;
  } = $props();

  const FORM_ICONS: Record<GrantForm | CeilingForm, IconName> = { view: 'eye', masked: 'asterisk', hashed: 'hash', none: 'eye-closed' };
  const MEASURE_WORDS = { count: 'clearance.measure.count', countDistinct: 'clearance.measure.countDistinct', sum: 'clearance.measure.sum', average: 'clearance.measure.average' } as const;
  const measureWord = (measure: MeasureKind) => t(MEASURE_WORDS[measure]);

  const nameOf = (id: string) => sees.resources.find((one) => one.id === id)?.displayName ?? id;
  const one = $derived(lineResource(line));
  const oneResource = $derived(one === null ? undefined : sees.resources.find((resource) => resource.id === one));
  const firstResource = $derived(sees.resources[0]?.id);
  /** `common` and `personal-data` first, then the others as they come (DEC-UX-441). */
  const classifications = $derived([...sees.classifications].sort((a, b) => Number(b.fixed) - Number(a.fixed) || (a.name === COMMON ? -1 : b.name === COMMON ? 1 : 0)));
  const personalCount = $derived(sees.classifications.filter((one) => one.personal).length);

  // The Row filter of a line of one Resource, open under the card while it is changed.
  let rowsOpen = $state(false);
  let rowsDraft: Condition[] = $state([]);
  let rowsComplete = $state(true);
  let filterFields: FilterField[] | undefined = $state();

  async function openRows(): Promise<void> {
    if (one === null) return;
    rowsDraft = line.rows.map((condition) => ({ ...condition, values: [...condition.values] }));
    rowsOpen = true;
    filterFields = undefined;
    try {
      filterFields = await fieldsOf(one);
    } catch {
      filterFields = (oneResource?.fields ?? []).map((field) => ({ name: field.field, type: 'STRING' }));
    }
  }

  function applyRows(): void {
    if (!rowsComplete) return;
    onchange({ ...line, rows: rowsDraft });
    rowsOpen = false;
  }

  const verbs = $derived<PickItem[]>(
    (['grant', 'block', 'totals'] as const).map((kind) => ({
      key: kind,
      label: t(kind === 'grant' ? 'clearance.verb.grant' : kind === 'block' ? 'clearance.verb.block' : 'clearance.verb.totals'),
      hint: t(kind === 'grant' ? 'clearance.verb.grant.hint' : kind === 'block' ? 'clearance.verb.block.hint' : 'clearance.verb.totals.hint'),
      on: line.kind === kind,
      run: () => onchange(withKind(line, kind, firstResource)),
    })),
  );

  const forms = $derived<PickItem[]>(
    line.kind === 'grant'
      ? (['view', 'masked', 'hashed'] as const).map((form) => ({ key: form, icon: FORM_ICONS[form], label: formWord(form), on: line.kind === 'grant' && line.form === form, run: () => line.kind === 'grant' && onchange({ ...line, form }) }))
      : line.kind === 'block'
        ? (['masked', 'hashed', 'none'] as const).map((ceiling) => ({ key: ceiling, icon: FORM_ICONS[ceiling], label: formWord(ceiling), on: line.kind === 'block' && line.ceiling === ceiling, run: () => line.kind === 'block' && onchange({ ...line, ceiling }) }))
        : [],
  );

  const resourceItems = $derived.by<PickItem[]>(() => {
    const pick = line.kind === 'totals' ? { resource: line.resource } : line.resources;
    const mode = resourcesMode(pick);
    const items: PickItem[] = [];
    if (line.kind !== 'totals') {
      items.push({ section: t('clearance.resources.of') });
      items.push({ key: 'every', label: t('clearance.resources.everyPick'), hint: t('clearance.resources.count', { count: sees.resources.length }), on: mode === 'every', run: () => onchange(withResources(line, { every: true })) });
      if (line.kind === 'grant') items.push({ key: 'except', label: t('clearance.resources.exceptPick'), on: mode === 'except', run: () => onchange(withResources(line, { every: true, except: [] })) });
    }
    if (mode === 'except' && line.kind === 'grant') {
      items.push({ section: t('clearance.resources.leaveOut') });
      for (const resource of sees.resources) {
        const out = 'every' in line.resources && (line.resources.except ?? []).includes(resource.id);
        items.push({ key: `out:${resource.id}`, icon: 'table', label: resource.displayName, ...(resource.published ? {} : { hint: t('clearance.test.notPublishedShort') }), several: true, on: out, run: () => line.kind === 'grant' && onchange({ ...line, resources: toggleExceptResource(line.resources, resource.id) }) });
      }
    } else {
      items.push({ section: t('clearance.resources.one') });
      for (const resource of sees.resources) {
        items.push({ key: `one:${resource.id}`, icon: 'table', label: resource.displayName, ...(resource.published ? {} : { hint: t('clearance.test.notPublishedShort') }), on: one === resource.id, run: () => onchange(withResources(line, { resource: resource.id })) });
      }
    }
    return items;
  });

  const fieldItems = $derived.by<PickItem[]>(() => {
    const current = line;
    if (current.kind === 'totals') return [];
    const fields = current.fields;
    const mode = fieldsMode(fields);
    const set = (next: typeof fields) => onchange({ ...current, fields: next });
    const flip = (item: FieldItem) => () => set(toggleItem(fields, item));
    const items: PickItem[] = [
      { section: t('clearance.fields.ofLine') },
      { key: 'every', label: t('clearance.fields.everyPick'), on: mode === 'every', run: () => set(withFieldsMode(fields, 'every')) },
    ];
    if (current.kind === 'grant') items.push({ key: 'except', label: t('clearance.fields.exceptPick'), on: mode === 'except', run: () => set(withFieldsMode(fields, 'except')) });
    items.push({ key: 'personal', icon: 'fingerprint-simple', label: t('clearance.fields.personalPick'), hint: t('clearance.fields.classifications', { count: personalCount }), several: true, on: namesItem(fields, { personal: true }), run: flip({ personal: true }) });
    items.push({ section: t('clearance.fields.classificationsOf', { collection: sees.collection.name }) });
    for (const one of classifications) {
      items.push({ key: `c:${one.name}`, icon: one.personal ? 'fingerprint-simple' : 'tag', label: one.name, hint: t('classification.fields', { count: one.fields }), several: true, on: namesItem(fields, { classification: one.name }), run: flip({ classification: one.name }) });
    }
    if (oneResource) {
      items.push({ section: t('clearance.fields.ofResource', { resource: oneResource.displayName }) });
      for (const field of oneResource.fields) {
        items.push({ key: `f:${field.field}`, label: field.field, mono: true, several: true, on: namesItem(fields, { field: field.field }), run: flip({ field: field.field }) });
      }
    }
    return items;
  });

  /** The fields of a list of an aggregate line, each in or out. */
  function listItems(list: readonly string[], set: (next: string[]) => void): PickItem[] {
    return (oneResource?.fields ?? []).map((field) => ({ key: field.field, label: field.field, mono: true, several: true, on: list.includes(field.field), run: () => set(toggleName(list, field.field)) }));
  }

  const itemPersonal = (item: FieldItem) => ('personal' in item ? true : 'classification' in item ? isPersonal(item.classification, sees.classifications) : false);
</script>

{#snippet item(one: FieldItem)}
  {#if 'field' in one}<span class="mono">{one.field}</span>{:else}<span class="class">{#if itemPersonal(one)}<Icon name="fingerprint-simple" />{/if}{'classification' in one ? one.classification : t('clearance.fields.personalPick')}</span>{/if}
{/snippet}

<div class="line" class:changed class:broken data-kind={line.kind}>
  <div class="head">
    <LinePick label={t('clearance.line.verb')} items={verbs} {readonly}>
      <b>{t(line.kind === 'grant' ? 'clearance.verb.grant' : line.kind === 'block' ? 'clearance.verb.block' : 'clearance.verb.totals')}</b>
    </LinePick>
    {#if line.kind === 'grant'}
      <LinePick label={t('clearance.line.form')} items={forms} {readonly}><Icon name={FORM_ICONS[line.form]} />{formWord(line.form)}</LinePick>
    {:else if line.kind === 'block'}
      <span class="word">{t('clearance.line.atMost')}</span>
      <LinePick label={t('clearance.line.ceiling')} items={forms} {readonly}><Icon name={FORM_ICONS[line.ceiling]} />{formWord(line.ceiling)}</LinePick>
    {:else}
      <span class="word">{t('clearance.line.onlyTotals')}</span>
    {/if}
    {#if changed}<span class="mark">{t('clearance.line.changed')}</span>{/if}
    {#if !readonly}
      <span class="menu">
        <MenuButton icon="dots-three" label={t('clearance.line.menu')} choices={[{ key: 'remove', icon: 'trash-fill', label: t('clearance.line.remove'), run: onremove }]} />
      </span>
    {/if}
  </div>
  {#if broken}<p class="problem" role="alert"><Icon name="warning-octagon" />{t('clearance.line.broken')}</p>{/if}

  <div class="body">
    <span class="l">Resource</span>
    <span>
      <LinePick label="Resource" items={resourceItems} note={line.kind === 'totals' ? undefined : t('clearance.resources.note', { collection: sees.collection.name })} {readonly}>
        {#if one !== null}
          <Icon name="table" />{nameOf(one)}
        {:else if line.kind !== 'totals' && 'every' in line.resources && line.resources.except !== undefined}
          {t('clearance.resources.everyPick')} <span class="except">{t('clearance.resources.except')}</span>
          {#each line.resources.except as id (id)}<span class="class"><Icon name="table" />{nameOf(id)}</span>{/each}
        {:else}
          {t('clearance.resources.everyPick')}
        {/if}
      </LinePick>
    </span>

    <span class="l">{t('clearance.line.rows')}</span>
    <span>
      {#if one === null}
        <span class="fixed">{t('clearance.line.everyRow')}</span><span class="why">{t('clearance.line.everyRow.why')}</span>
      {:else if readonly}
        <span class="fixed">{#if line.rows.length > 0}<RowFilterSentence conditions={line.rows} fields={filterFields ?? []} />{:else}{t('clearance.line.everyRow')}{/if}</span>
      {:else}
        <button type="button" class="rows" aria-expanded={rowsOpen} onclick={() => (rowsOpen ? (rowsOpen = false) : void openRows())}>
          {#if line.rows.length > 0}<RowFilterSentence conditions={line.rows} fields={filterFields ?? []} />{:else}{t('clearance.line.everyRow')}{/if}<Icon name="caret-down" />
        </button>
      {/if}
    </span>
    {#if rowsOpen}
      <div class="rowfilter">
        {#if filterFields}
          <RowFilter bind:conditions={rowsDraft} bind:complete={rowsComplete} fields={filterFields} label={t('clearance.line.rows')} empty={t('clearance.line.rows.empty')} />
          <div class="done">
            <Button variant="quiet" onclick={() => (rowsOpen = false)}>{t('clearance.cancel')}</Button>
            <Button variant="outline" disabled={!rowsComplete} onclick={applyRows}>{t('clearance.line.rows.done')}</Button>
          </div>
        {:else}
          <Loading />
        {/if}
      </div>
    {/if}

    {#if line.kind === 'totals'}
      <span class="l top">{t('clearance.line.k')}</span>
      <span>
        <span class="num">
          <input
            {...NO_PASSWORD_MANAGER}
            type="number"
            min="1"
            step="1"
            value={line.k}
            aria-label={t('clearance.line.k')}
            readonly={readonly}
            onchange={(event) => {
              const k = Number(event.currentTarget.value);
              if (line.kind === 'totals' && Number.isInteger(k) && k >= 1) onchange({ ...line, k });
            }}
          />{t('clearance.line.k.rows')}
        </span>
        <span class="hint">{t('clearance.line.k.hint', { k: line.k })}</span>
      </span>
      <span class="l top">{t('clearance.line.groupBy')}</span>
      <span>
        <LinePick label={t('clearance.line.groupBy')} items={listItems(line.groupBy, (groupBy) => line.kind === 'totals' && onchange({ ...line, groupBy }))} {readonly}>
          {#each line.groupBy as name (name)}<span class="mono">{name}</span>{:else}{t('clearance.line.list.none')}{/each}
        </LinePick>
      </span>
      <span class="l top">{t('clearance.line.measures')}</span>
      <span class="list">
        {#each line.measures as measure, index (index)}
          <LinePick
            label={t('clearance.line.measures')}
            {readonly}
            items={[
              ...(['count', 'countDistinct', 'sum', 'average'] as const).map((kind) => ({ key: kind, label: measureWord(kind), on: measure.measure === kind, run: () => line.kind === 'totals' && onchange({ ...line, measures: withMeasure(line.measures, index, { field: measure.field, measure: kind }) }) })),
              { key: 'off', icon: 'x', label: t('clearance.line.measure.off'), on: false, run: () => line.kind === 'totals' && onchange({ ...line, measures: withMeasure(line.measures, index, null) }) },
            ]}
          >
            {measureWord(measure.measure)} <span class="mono">{measure.field}</span>
          </LinePick>
        {/each}
        {#if !readonly}
          <LinePick
            label={t('clearance.line.measure.add')}
            items={(oneResource?.fields ?? []).map((field) => ({ key: field.field, label: field.field, mono: true, on: false, run: () => line.kind === 'totals' && onchange({ ...line, measures: withMeasure(line.measures, line.measures.length, { field: field.field, measure: 'count' }) }) }))}
          >
            <Icon name="plus" />{t('clearance.line.measure.add')}
          </LinePick>
        {:else if line.measures.length === 0}
          <span class="fixed">{t('clearance.line.list.none')}</span>
        {/if}
      </span>
      <span class="l top">{t('clearance.line.filterOn')}</span>
      <span>
        <LinePick label={t('clearance.line.filterOn')} items={listItems(line.filterOn, (filterOn) => line.kind === 'totals' && onchange({ ...line, filterOn }))} {readonly}>
          {#each line.filterOn as name (name)}<span class="mono">{name}</span>{:else}{t('clearance.line.list.none')}{/each}
        </LinePick>
      </span>
      <p class="note">{t('clearance.line.totals.note')}</p>
    {:else}
      <span class="l">{t('clearance.line.fields')}</span>
      <span>
        <LinePick label={t('clearance.line.fields')} items={fieldItems} note={t('clearance.fields.note')} {readonly}>
          {#if 'only' in line.fields}
            {#each line.fields.only as one, index (index)}{@render item(one)}{:else}{t('clearance.fields.nothing')}{/each}
          {:else if line.fields.except !== undefined}
            {t('clearance.fields.everyPick')} <span class="except">{t('clearance.resources.except')}</span>
            {#each line.fields.except as one, index (index)}{@render item(one)}{/each}
          {:else}
            {t('clearance.fields.everyPick')}
          {/if}
        </LinePick>
      </span>
    {/if}
  </div>
</div>

<style>
  .line { padding: 10px 12px 12px; border-radius: var(--radius-md); background: var(--surface-sub); font-size: var(--text-small); }
  .line.changed { outline: 1.5px solid var(--text-muted); }
  .line.broken { outline: 1.5px solid var(--signal-urgent); }
  .head { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
  .head b { font-weight: var(--weight-medium); }
  .word { color: var(--text-secondary); }
  .mark { font-size: var(--text-meta); color: var(--text-muted); }
  .menu { margin-left: auto; }
  .problem { display: flex; align-items: center; gap: 6px; margin: 8px 0 0; font-size: var(--text-meta); color: var(--signal-urgent); }
  .body { display: grid; grid-template-columns: 110px minmax(0, 1fr); gap: 6px 12px; align-items: center; margin-top: 8px; padding-left: 4px; }
  .l { font-size: var(--text-meta); color: var(--text-muted); }
  .l.top { align-self: start; padding-top: 5px; }
  .fixed { color: var(--text-primary); }
  .why { margin-left: 8px; font-size: var(--text-meta); color: var(--text-muted); }
  .except { color: var(--text-muted); }
  .class { display: inline-flex; align-items: center; gap: 4px; }
  .class + .class::before, .mono + .mono::before { content: '·'; color: var(--text-muted); margin-right: 4px; font-family: var(--font-family); }
  .mono { font-family: var(--font-mono); font-size: var(--text-meta); }
  .rows { display: inline-flex; align-items: center; gap: 5px; padding: 4px 8px 4px 10px; border: 0; border-radius: var(--radius-pill); background: var(--surface-solid);
    box-shadow: 0 0 0 1px var(--tint-active); font: var(--text-small) var(--font-family); color: var(--text-primary); cursor: pointer; text-align: left; }
  .rows:hover { background: var(--tint-active); }
  .rows:focus-visible { outline: 2px solid var(--text-secondary); outline-offset: 1px; }
  .rows[aria-expanded='true'] { outline: 2px solid var(--text-secondary); outline-offset: 1px; }
  .rowfilter { grid-column: 1 / -1; padding: 10px 12px; border-radius: var(--radius-md); background: var(--surface-solid); }
  .done { display: flex; justify-content: flex-end; gap: 8px; margin-top: 8px; }
  .num { display: inline-flex; align-items: center; gap: 6px; color: var(--text-secondary); }
  .num input { width: 56px; font: var(--text-small) var(--font-family); color: var(--text-primary); background: var(--surface-solid); border: 0; border-radius: var(--radius-sm); padding: 4px 8px; outline: 1px solid var(--tint-active); }
  .hint { display: block; margin-top: 4px; font-size: var(--text-meta); color: var(--text-muted); }
  .list { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
  .note { grid-column: 1 / -1; margin: 6px 0 0; font-size: var(--text-meta); color: var(--text-muted); }
</style>
