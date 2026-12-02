<script lang="ts">
  import { NO_PASSWORD_MANAGER } from '@datahub/ui/foundations/fields.js';
  import { fieldsOf, type GapScope, hasScope, oneDay } from '@datahub/contracts/gaps';
  import { kindOf } from '@datahub/contracts/model-types';
  import Icon from '@datahub/ui/foundations/Icon.svelte';
  import { currentLanguage, t } from '@datahub/ui/foundations/texts.svelte.js';
  import { fullDay } from '@datahub/ui/foundations/when.js';
  import DateField from '@datahub/ui/primitives/DateField.svelte';
  import Button from '@datahub/ui/primitives/Button.svelte';
  import Segmented from '@datahub/ui/primitives/Segmented.svelte';
  import IconButton from '@datahub/ui/primitives/IconButton.svelte';
  import type { Field } from '../lib/catalogue.js';

  /**
   * Adding or changing a Known Gap (FR-RC-24, DEC-UX-177): its why in plain text, then what narrows it down, each
   * optional and combined: a period, One day or A period with its dates right behind the choice (FR-RC-33, DEC-UX-298),
   * and the date field it holds on, optional, the Date Field of the Resource first (FR-RC-34); fields, empty or
   * unreliable, as Fields says which it concerns (DEC-UX-178); and rows, a field with one of some values, typed, or
   * empty. Each kind is a block of its own, taken away with its ×. A field the gap named that left the Resource since
   * stays to choose, marked so (EC-RC-01).
   * One component wherever a Known Gap is written, the Resource Card and the sheet of a reading of the EDA, configured
   * per use (DEC-UX-390): which kinds apply, which parts are locked, each with why, and bare, without its frame and
   * buttons, where the sheet has one Save and hears what it holds through onchange. By default everything applies and
   * nothing is locked: the Owner decides (DEC-UX-389). Its text asks for the why, its scope holding the what
   * (DEC-UX-392); only what can still be added narrows it down (DEC-UX-398); the blocks say their title alone, what it
   * means on a hover (DEC-UX-394); the dates are the date field of Data Hub (DEC-UX-393); the date field of a period is
   * named by itself, marked when it is the Date Field of the Resource (DEC-UX-395).
   */
  let {
    text: given = '',
    scope: before = null,
    fields,
    dateField = null,
    busy,
    label,
    saveLabel = '',
    onsave = () => {},
    oncancel = () => {},
    applies = ['period', 'fields', 'rows'],
    locked = {},
    bare = false,
    onchange,
  }: {
    text?: string;
    scope?: GapScope | null;
    fields: readonly Field[];
    /** The Date Field of the Resource, which a period follows unless it names another; null while it has none. */
    dateField?: string | null;
    busy: boolean;
    /** What the form is called, such as "A new Known Gap". */
    label: string;
    saveLabel?: string;
    onsave?: (text: string, scope: GapScope | null) => void;
    oncancel?: () => void;
    /** The kinds that narrow it down here; one that does not apply is not offered (DEC-UX-390). */
    applies?: readonly GapKind[];
    /** The parts the User may not change here, each with why; by default none (DEC-UX-389). */
    locked?: Partial<Record<'text' | GapKind, string>>;
    /** Without its frame and buttons, in the sheet of a reading, which has one Save (DEC-UX-388). */
    bare?: boolean;
    /** What it holds, each time it changes: its text, its scope, and what keeps it from being saved. */
    onchange?: (text: string, scope: GapScope | null, problem: string | null) => void;
  } = $props();

  type GapKind = 'period' | 'fields' | 'rows';
  const language = $derived(currentLanguage());

  const MAX = 1000;
  // What is in the form, from the gap as it is.
  // svelte-ignore state_referenced_locally
  let text = $state(given);
  // svelte-ignore state_referenced_locally
  let period = $state(
    before?.period
      ? { when: oneDay(before.period) ? ('day' as const) : ('period' as const), day: oneDay(before.period) ? (before.period.from ?? '') : '', from: before.period.from ?? '', to: before.period.to ?? '', on: before.period.dateField ?? '' }
      : null,
  );
  // svelte-ignore state_referenced_locally
  let chosen: string[] | null = $state(before?.fields ? [...before.fields] : null);
  // svelte-ignore state_referenced_locally
  let rows = $state(before?.rows ? { field: before.rows.field, is: before.rows.is, values: before.rows.is === 'oneOf' ? [...before.rows.values] : [] } : null);
  let value = $state('');

  /** The fields of the Resource, and those the gap named that left it since. */
  const known = $derived(new Set(fields.map((field) => field.name)));
  // svelte-ignore state_referenced_locally
  const gone = fieldsOf(before).filter((name) => !fields.some((field) => field.name === name));
  const names = $derived([...fields.map((field) => field.name), ...gone]);
  const nameOf = (name: string) => (known.has(name) ? name : t('gaps.gone', { name }));

  function addPeriod() {
    period = { when: 'period', day: '', from: '', to: '', on: '' };
  }
  /** The date fields a period may be read on: its date fields, and one it named that left it since. */
  const dateFields = $derived([...fields.filter((field) => kindOf(field.dataType) === 'date').map((field) => field.name), ...gone.filter((name) => name === before?.period?.dateField)]);
  function addRows() {
    rows = { field: names[0] ?? '', is: 'oneOf', values: [] };
  }
  function addValue(event?: KeyboardEvent) {
    if (event && event.key !== 'Enter' && event.key !== ',') return;
    event?.preventDefault();
    const typed = value.trim();
    if (rows && typed && !rows.values.includes(typed)) rows.values = [...rows.values, typed];
    value = '';
  }

  /** The scope as it would be saved, or why it cannot be yet. */
  const scope = $derived.by((): GapScope | null => {
    const made: GapScope = {};
    if (period) {
      const [from, to] = period.when === 'day' ? [period.day || null, period.day || null] : [period.from || null, period.to || null];
      made.period = { from, to, ...(period.on ? { dateField: period.on } : {}) };
    }
    if (chosen && chosen.length > 0) made.fields = [...chosen];
    if (rows) made.rows = rows.is === 'empty' ? { field: rows.field, is: 'empty' } : { field: rows.field, is: 'oneOf', values: [...rows.values] };
    return hasScope(made) ? made : null;
  });
  const problem = $derived.by(() => {
    if (!text.trim()) return 'text';
    if (period && period.when === 'day' && !period.day) return t('gaps.problem.day');
    if (period && period.when === 'period' && !period.from && !period.to) return t('gaps.problem.open');
    if (period && period.when === 'period' && period.from && period.to && period.from > period.to) return t('gaps.problem.order');
    if (rows && rows.is === 'oneOf' && rows.values.length === 0) return t('gaps.problem.values');
    return null;
  });

  // What it holds, for the sheet that saves it (DEC-UX-388).
  $effect(() => {
    onchange?.(text.trim(), scope, problem);
  });
  /** The text asks for the why when the scope holds the what, and for both without a scope (DEC-UX-392). */
  const scoped = $derived(period !== null || chosen !== null || rows !== null);
  /** What can still be added: the kinds that apply here, not locked and not added yet (DEC-UX-398). */
  const offered = $derived(
    (['period', 'fields', 'rows'] as const).filter((kind) => applies.includes(kind) && !locked[kind] && (kind === 'period' ? period === null : kind === 'fields' ? chosen === null : rows === null)),
  );
  const KIND_ICONS = { period: 'calendar-blank', fields: 'columns', rows: 'rows' } as const;
  function addKind(kind: GapKind): void {
    if (kind === 'period') addPeriod();
    else if (kind === 'fields') chosen = [];
    else addRows();
  }
  /** A locked period, said as Data Hub writes it. */
  const periodSaid = $derived.by(() => {
    if (!period) return '';
    const [from, to] = period.when === 'day' ? [period.day, period.day] : [period.from, period.to];
    const on = period.on || dateField || '';
    const days = from && from === to ? fullDay(from, language) : `${from ? fullDay(from, language) : t('gaps.from.emptyText')} – ${to ? fullDay(to, language) : t('gaps.to.emptyText')}`;
    return on ? t('gaps.locked.period', { days, field: on }) : days;
  });

  function save(event: SubmitEvent) {
    event.preventDefault();
    addValue();
    if (!problem) onsave(text.trim(), scope);
  }
</script>

<form class="form" class:bare aria-label={label} onsubmit={save}>
  {#if locked.text}
    <div class="field"><span>{t(scoped ? 'gaps.why' : 'gaps.whatWhy')} <span class="lock"><Icon name="lock-simple" />{locked.text}</span></span><p class="locked-text">{text}</p></div>
  {:else}
    <label class="field">
      <span>{t(scoped ? 'gaps.why' : 'gaps.whatWhy')}</span>
      <!-- svelte-ignore a11y_autofocus -->
      <textarea {...NO_PASSWORD_MANAGER} bind:value={text} rows="2" maxlength={MAX} autofocus placeholder={t(scoped ? 'gaps.why.hint' : 'gaps.whatWhy.hint')} onkeydown={(event) => event.key === 'Escape' && !bare && oncancel()}></textarea>
    </label>
  {/if}
  {#if offered.length > 0}
    <div class="add">
      <span class="meta">{t('gaps.narrow')}</span>
      {#each offered as kind (kind)}<Button variant="outline" onclick={() => addKind(kind)}><Icon name="plus" />{t(`gaps.${kind}`)}</Button>{/each}
    </div>
  {/if}
  {#if period && applies.includes('period')}
    <section class="block" aria-label={t('gaps.period')}>
      <div class="head"><Icon name="calendar-blank" /><b class="hint" title={t('gaps.period.hint')}>{t('gaps.period')}</b>{#if locked.period}<span class="lock"><Icon name="lock-simple" />{locked.period}</span>{:else}<IconButton icon="x" label={t('gaps.remove.period')} onclick={() => (period = null)} />{/if}</div>
      {#if locked.period}
        <p class="locked-text">{periodSaid}</p>
      {:else}
        <!-- One day or a period, the dates right behind the choice (DEC-UX-298), in the date field of Data Hub (DEC-UX-393). -->
        <div class="when">
          <Segmented options={[{ value: 'day', label: t('gaps.oneDay') }, { value: 'period', label: t('gaps.aPeriod') }]} bind:value={period.when} label={t('gaps.when')} />
          {#if period.when === 'day'}
            <DateField bind:value={period.day} label={t('gaps.day')} />
          {:else}
            <DateField bind:value={period.from} label={t('gaps.from')} empty={t('gaps.from.emptyText')} clear={t('gaps.from.clear')} between={{ from: period.from, to: period.to }} />
            <span class="meta">{t('gaps.until')}</span>
            <DateField bind:value={period.to} label={t('gaps.to')} empty={t('gaps.to.emptyText')} clear={t('gaps.to.clear')} between={{ from: period.from, to: period.to }} />
          {/if}
        </div>
        <!-- The date field it holds on, optional, named by itself, the Date Field of the Resource marked (FR-RC-34, DEC-UX-395). -->
        <label class="field on"
          ><span>{t('gaps.onField.label')}</span>
          <span class="pick">
            <select bind:value={period.on}>
              <option value="">{dateField ?? t('gaps.onField.none')}</option>
              {#each dateFields.filter((name) => name !== dateField || period?.on === name) as name (name)}<option value={name}>{nameOf(name)}</option>{/each}
            </select>
            {#if period.on === '' && dateField}<span class="meta">{t('gaps.onField.isDateField')}</span>{/if}
          </span></label
        >
      {/if}
    </section>
  {/if}
  {#if chosen && applies.includes('fields')}
    <section class="block" aria-label={t('gaps.fields')}>
      <div class="head"><Icon name="columns" /><b class="hint" title={t('gaps.fields.hint')}>{t('gaps.fields')}</b>{#if locked.fields}<span class="lock"><Icon name="lock-simple" />{locked.fields}</span>{:else}<IconButton icon="x" label={t('gaps.remove.fields')} onclick={() => (chosen = null)} />{/if}</div>
      {#if locked.fields}
        <p class="locked-text">{#each chosen as name (name)}<span class="code">{name}</span>{/each}</p>
      {:else}
        <div class="values">
          {#each chosen as name (name)}
            <span class="code" class:gone={!known.has(name)}>{name}<button type="button" aria-label={t('gaps.removeValue', { value: name })} onclick={() => (chosen = (chosen ?? []).filter((other) => other !== name))}>×</button></span>
          {/each}
          <select
            aria-label={t('gaps.addField')}
            value=""
            onchange={(event) => {
              const picked = (event.currentTarget as HTMLSelectElement).value;
              if (picked && chosen && !chosen.includes(picked)) chosen = [...chosen, picked];
              (event.currentTarget as HTMLSelectElement).value = '';
            }}
          >
            <option value="">+ {t('gaps.addField')}</option>
            {#each fields.filter((field) => !chosen?.includes(field.name)) as field (field.name)}<option value={field.name}>{field.name}</option>{/each}
          </select>
        </div>
      {/if}
    </section>
  {/if}
  {#if rows && applies.includes('rows')}
    <section class="block" aria-label={t('gaps.rows')}>
      <div class="head"><Icon name="rows" /><b class="hint" title={t('gaps.rows.hint')}>{t('gaps.rows')}</b>{#if locked.rows}<span class="lock"><Icon name="lock-simple" />{locked.rows}</span>{:else}<IconButton icon="x" label={t('gaps.remove.rows')} onclick={() => (rows = null)} />{/if}</div>
      {#if locked.rows}
        <p class="locked-text">{rows.is === 'empty' ? t('gaps.locked.rowsEmpty', { field: rows.field }) : t('gaps.locked.rows', { field: rows.field, values: rows.values.join(', ') })}</p>
      {:else}
        <div class="grid">
          <label class="field"><span>{t('gaps.field')}</span><select bind:value={rows.field}>{#each names as name (name)}<option value={name}>{nameOf(name)}</option>{/each}</select></label>
          <label class="field"><span>{t('gaps.is')}</span><select bind:value={rows.is}><option value="oneOf">{t('gaps.oneOf')}</option><option value="empty">{t('gaps.empty')}</option></select></label>
          {#if rows.is === 'oneOf'}
            <div class="field">
              <span>{t('gaps.values')}</span>
              <div class="values">
                {#each rows.values as one (one)}
                  <span class="code">{one}<button type="button" aria-label={t('gaps.removeValue', { value: one })} onclick={() => rows && (rows.values = rows.values.filter((other) => other !== one))}>×</button></span>
                {/each}
                <input {...NO_PASSWORD_MANAGER} type="text" bind:value aria-label={t('gaps.addValue')} placeholder={t('gaps.addValue')} maxlength="200" onkeydown={addValue} onblur={() => addValue()} />
              </div>
            </div>
          {/if}
        </div>
      {/if}
    </section>
  {/if}
  {#if !bare}
    <div class="foot">
      <span class="meta" role={problem && problem !== 'text' ? 'status' : undefined}>{problem && problem !== 'text' ? problem : t('gaps.history')}</span>
      <Button variant="quiet" onclick={oncancel}>{t('collection.cancel')}</Button>
      <Button type="submit" disabled={busy || problem !== null}>{saveLabel}</Button>
    </div>
  {/if}
</form>

<style>
  .form { display: flex; flex-direction: column; gap: 12px; padding: 14px 16px; border-radius: var(--radius-md); outline: 1.5px solid var(--text-secondary); outline-offset: -1.5px; background: var(--surface-solid); }
  .form.bare { padding: 0; outline: 0; background: none; }
  /* A title whose meaning shows on a hover, marked with a dotted line (DEC-UX-394). */
  .hint { cursor: help; text-decoration: underline dotted var(--text-muted); text-underline-offset: 3px; }
  .lock { display: inline-flex; align-items: center; gap: 4px; font-size: var(--text-meta); color: var(--text-muted); }
  .head .lock { flex: 1; }
  .locked-text { margin: 0; font-size: var(--text-small); line-height: 1.5; color: var(--text-primary); }
  .locked-text .code + .code { margin-left: 4px; }
  .pick { display: flex; align-items: center; gap: 10px; }
  .pick select { width: auto; min-width: 180px; font-family: var(--font-mono); }
  .field { display: flex; flex-direction: column; gap: 5px; min-width: 0; }
  .field > span { font-size: var(--text-meta); color: var(--text-muted); }
  textarea, input, select { box-sizing: border-box; width: 100%; font: var(--text-small) var(--font-family); line-height: 1.5; color: var(--text-primary); background: var(--surface-solid); border: 1px solid var(--tint-active); border-radius: var(--radius-field); padding: 7px 10px; }
  textarea { resize: vertical; }
  textarea:focus, input:focus, select:focus { outline: 2px solid var(--text-secondary); outline-offset: 1px; }
  .add { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
  .add .meta { margin-right: 4px; }
  .meta { font-size: var(--text-meta); color: var(--text-muted); }
  .block { padding: 10px 12px 12px; border-radius: var(--radius-md); background: var(--surface-sub); }
  .head { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; font-size: var(--text-small); }
  .head b { font-weight: var(--weight-medium); }
  .head :global(.icon-button), .head > :global(button) { margin-left: auto; }
  .grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
  .when { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; }
  .on { max-width: 360px; margin-top: 12px; }
  .values { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; padding: 5px 8px; border-radius: var(--radius-field); border: 1px solid var(--tint-active); background: var(--surface-solid); }
  .values input, .values select { flex: 1; width: auto; min-width: 100px; border: 0; padding: 2px 0; background: none; }
  .values input:focus, .values select:focus { outline: none; }
  .code { display: inline-flex; align-items: center; font: var(--text-meta) var(--font-mono); color: var(--text-primary); background: var(--surface-sub); padding: 2px 4px 2px 8px; border-radius: var(--radius-chip); }
  .code.gone { text-decoration: line-through; color: var(--text-muted); }
  .code button { border: 0; background: none; color: var(--text-muted); cursor: pointer; padding: 0 4px; font: inherit; }
  .foot { display: flex; align-items: center; gap: 8px; }
  .foot .meta { flex: 1; }
  @media (max-width: 900px) { .grid { grid-template-columns: minmax(0, 1fr); } }
</style>
