<script lang="ts">
  import type { ProbeKey } from '@datahub/contracts/eda';
  import { filterNotes, type Note, type NoteFilter, type NoteFrom, type NoteShow, NOTE_TYPES, type NoteType } from '@datahub/contracts/notes';
  import type { FilterField } from '@datahub/contracts/row-filter';
  import { untrack } from 'svelte';
  import { NO_PASSWORD_MANAGER } from '../foundations/fields.js';
  import Icon from '../foundations/Icon.svelte';
  import { currentLanguage, t, tParts } from '../foundations/texts.svelte.js';
  import Button from '../primitives/Button.svelte';
  import NoteCodeChip from './NoteCodeChip.svelte';
  import { markOf, NOTE_LOOK, noteDay, SAYS_SHORT_KEYS, statusKey, TYPES_KEYS } from './notes.js';
  import RowFilterChips from './RowFilterChips.svelte';

  /**
   * The Notes table (DEC-UX-423, notes-components and notes-table.js): the one table that lists Notes, wherever they are
   * listed. Above it on the right, Add a Note, for who may write them, and Filter, with a badge of how many filters are
   * set; Filter folds open, as the filter of a panel (DEC-UX-150), a form with everything a Note is filtered on: words or
   * a code, its kinds with their counts, In force, History or All, a field, and where it came from, one EDA-Probe among
   * them; at its foot Clear the filters, Back to the start where it started with filters, and how many Notes it shows.
   * In force, where it starts, counts as no filter, and only the badge says that filters are set (OP-UX-156). The table
   * follows each choice at once: its code, the Note with one short chip per condition of its rows, what it is about,
   * where it came from with who and when, and its status; in force first, then Issues, Gaps and Observations, the newest
   * first (FR-RC-42). A row opens the Note. It starts on every Note in force, or with filters of its own, such as on the
   * field and from the EDA-Probe of an EDA cell; given other ones, it starts again.
   */
  let {
    notes,
    fields,
    title,
    start = {},
    canWrite = false,
    probeName,
    onopen,
    onnew,
    onchange,
  }: {
    /** Every Note of the Resource, in force or not; it filters and orders them itself. */
    notes: readonly Note[];
    /** Every field of the Resource, in its order. */
    fields: readonly FilterField[];
    /** What it lists, on the left above it: "Notes" unless given. */
    title?: string;
    /** The filters it starts with: on a field, from an EDA-Probe. */
    start?: { field?: string | undefined; probe?: ProbeKey | undefined };
    /** Add a Note, for who may write them; anyone else is pointed to a Remark or a Signal. */
    canWrite?: boolean;
    /** The name of an EDA-Probe, in the language of the User. */
    probeName: (probe: ProbeKey) => string;
    onopen: (code: string) => void;
    onnew?: () => void;
    /** The Notes it lists after each change, such as for a chart beside it. */
    onchange?: (listed: Note[]) => void;
  } = $props();

  const SHOWS: readonly (readonly [NoteShow, string, string])[] = [
    ['inForce', 'note.table.inForce', 'note.table.inForce.meta'],
    ['history', 'note.table.history', 'note.table.history.meta'],
    ['all', 'note.table.all', 'note.table.all.meta'],
  ];

  const uid = $props.id();
  let open = $state(false);
  let q = $state('');
  let types = $state<NoteType[]>([...NOTE_TYPES]);
  let show = $state<NoteShow>('inForce');
  let field = $state('');
  let from = $state<NoteFrom | ''>('');

  const startFrom = (): NoteFrom | '' => (start.probe ? `probe:${start.probe}` : '');
  function toStart() {
    q = '';
    types = [...NOTE_TYPES];
    show = 'inForce';
    field = start.field ?? '';
    from = startFrom();
  }
  function clear() {
    q = '';
    types = [...NOTE_TYPES];
    show = 'inForce';
    field = '';
    from = '';
  }
  // Other filters to start with, such as another EDA cell: it starts again.
  let startedOn: string | undefined;
  $effect.pre(() => {
    const key = `${start.field ?? ''}|${start.probe ?? ''}`;
    if (key === startedOn) return;
    startedOn = key;
    untrack(toStart);
  });

  const filter = $derived<NoteFilter>({
    q,
    types,
    show,
    ...(field ? { field } : {}),
    ...(from ? { from } : {}),
  });
  const listed = $derived(filterNotes(notes, filter));
  const rows = $derived(listed.notes);
  /** Each part of the form that differs from every Note in force counts as one; In force itself is none. */
  const set = $derived([q.trim(), types.length < NOTE_TYPES.length, show !== 'inForce', field, from].filter(Boolean).length);
  const started = $derived(Boolean(start.field || start.probe));
  const atStart = $derived(q === '' && types.length === NOTE_TYPES.length && show === 'inForce' && field === (start.field ?? '') && from === startFrom());
  const probes = $derived([...new Set([...(start.probe ? [start.probe] : []), ...notes.flatMap((note) => (note.origin.kind === 'eda' ? [note.origin.probe] : []))])]);

  $effect(() => {
    const now = rows;
    untrack(() => onchange?.(now));
  });

  function toggle(type: NoteType) {
    types = NOTE_TYPES.filter((one) => (one === type) !== types.includes(one));
  }

  /** The empty table that started with filters says what there is not yet, as drawn: "No Notes of … on … yet". */
  const noneYet = $derived(
    start.probe && start.field
      ? tParts('note.table.noneOfOn', { probe: probeName(start.probe) }, { field: start.field })
      : start.probe
        ? tParts('note.table.noneOf', { probe: probeName(start.probe) })
        : tParts('note.table.noneOn', {}, { field: start.field ?? '' }),
  );
</script>

<div class="ntab">
  <div class="bar">
    <b>{title ?? t('note.table.title')}</b>
    <span class="meta">{t('note.table.count', { count: rows.length, show, order: rows.length > 1 ? 'yes' : 'no' })}</span>
    <span class="icons">
      {#if canWrite && onnew}<button type="button" class="tool" aria-label={t('note.add')} title={t('note.add')} onclick={onnew}><Icon name="plus" /></button>{/if}
      <button
        type="button"
        class="tool"
        aria-controls="{uid}-form"
        aria-expanded={open}
        aria-label={t('note.table.filter', { count: set })}
        title={t('note.table.filterTitle')}
        onclick={() => (open = !open)}
        ><Icon name="sliders-horizontal" />{#if set > 0}<span class="badge" aria-hidden="true">{set}</span>{/if}</button
      >
    </span>
  </div>

  <form class="form" id="{uid}-form" hidden={!open} aria-label={t('note.table.filterForm')} onsubmit={(event) => event.preventDefault()}>
    <label class="search"><Icon name="magnifying-glass" /><input {...NO_PASSWORD_MANAGER} type="search" bind:value={q} placeholder={t('note.table.search')} aria-label={t('note.table.searchLabel')} /></label>
    <div class="sets">
      <fieldset>
        <legend>{t('note.table.kinds')}</legend>
        {#each NOTE_TYPES as type (type)}
          <label class="option">
            <input type="checkbox" checked={types.includes(type)} onchange={() => toggle(type)} />
            <span class="ti {NOTE_LOOK[type].tone}"><Icon name={NOTE_LOOK[type].icon} /></span>
            <span class="text"><span>{t(TYPES_KEYS[type])}</span><span class="meta">{t(SAYS_SHORT_KEYS[type])}</span></span>
            <span class="count">{listed.counts[type]}</span>
          </label>
        {/each}
      </fieldset>
      <fieldset>
        <legend>{t('note.table.which')}</legend>
        {#each SHOWS as [value, name, meta] (value)}
          <label class="option">
            <input type="radio" name="{uid}-show" checked={show === value} onchange={() => (show = value)} />
            <span class="text"><span>{t(name)}</span><span class="meta">{t(meta)}</span></span>
          </label>
        {/each}
      </fieldset>
      <fieldset>
        <legend>{t('note.table.onField')}</legend>
        <select bind:value={field} aria-label={t('note.table.onField')}>
          <option value="">{t('note.table.anyField')}</option>
          {#each fields as one (one.name)}<option value={one.name}>{one.name}</option>{/each}
          {#if field && !fields.some((one) => one.name === field)}<option value={field}>{field}</option>{/if}
        </select>
        <span class="meta hint">{t('note.table.onField.hint')}</span>
        <span class="legend">{t('note.table.from')}</span>
        <select bind:value={from} aria-label={t('note.table.from')}>
          <option value="">{t('note.table.anywhere')}</option>
          <optgroup label={t('note.table.theEda')}>
            <option value="eda">{t('note.table.anyProbe')}</option>
            {#each probes as probe (probe)}<option value="probe:{probe}">{probeName(probe)}</option>{/each}
          </optgroup>
          <option value="web">{t('note.from.web')}</option>
          <option value="claude">{t('note.from.claude')}</option>
        </select>
      </fieldset>
    </div>
    <div class="foot">
      <button type="button" class="link" disabled={set === 0} onclick={clear}>{t('note.table.clear')}</button>
      {#if started}<button type="button" class="link" disabled={atStart} onclick={toStart}>{t('note.table.toStart')}</button>{/if}
      <span class="meta">{t('note.table.of', { count: rows.length, total: notes.length })}</span>
    </div>
  </form>

  <div class="body">
    {#if rows.length}
      <table>
        <thead>
          <tr>
            <th class="c-code">{t('note.table.col.code')}</th>
            <th>{t('note.table.col.note')}</th>
            <th class="c-about">{t('note.table.col.about')}</th>
            <th class="c-from">{t('note.table.col.from')}</th>
            <th class="c-status">{t('note.table.col.status')}</th>
          </tr>
        </thead>
        <tbody>
          {#each rows as note (note.code)}
            {@const status = statusKey(note)}
            <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
            <tr class:past={!note.inForce} onclick={() => onopen(note.code)}>
              <!-- The chip is the button of the row for the keyboard; a click anywhere on the row opens it too. -->
              <td><NoteCodeChip note={markOf(note)} onopen={() => onopen(note.code)} /></td>
              <td><div class="title">{note.title}</div><RowFilterChips conditions={note.conditions} {fields} /></td>
              <td class="about">{#each note.about as name (name)}<span class="mono">{name}</span>{:else}<span class="whole">{t('note.table.whole')}</span>{/each}</td>
              <td>
                <div class="origin">
                  {#if note.origin.kind === 'eda'}
                    <Icon name="magnifying-glass" />{#if note.origin.field && note.origin.field !== field}{#each tParts('note.from.edaOn', { probe: probeName(note.origin.probe) }, { field: note.origin.field }) as part, index (index)}{#if 'name' in part}<span
                            class="mono">{part.name}</span
                          >{:else}{part.text}{/if}{/each}{:else}{probeName(note.origin.probe)}{/if}
                  {:else if note.origin.kind === 'claude'}
                    <Icon name="sparkle" />{t('note.from.claude')}
                  {:else}
                    <Icon name="pencil-simple-line" />{t('note.from.web')}
                  {/if}
                  {#if note.addedBy}<span class="by">{note.addedBy}{#if note.addedAt}{' · '}{noteDay(note.addedAt, currentLanguage())}{/if}</span>{/if}
                </div>
              </td>
              <td><span class="status" class:open={note.status === 'open' && !note.removed} class:none={!status}>{status ? t(status) : '–'}</span></td>
            </tr>
          {/each}
        </tbody>
      </table>
    {:else if started && atStart}
      <div class="empty">
        <b>{#each noneYet as part, index (index)}{#if 'name' in part}<span class="mono">{part.name}</span>{:else}{part.text}{/if}{/each}</b>
        {t('note.table.noneYet.text')}
        {#if canWrite && onnew}<div class="act"><Button onclick={onnew}>{t('note.add')}</Button></div>{/if}
      </div>
    {:else if set === 0}
      <div class="empty">
        <b>{t('note.table.none')}</b>
        {#if canWrite && onnew}<div class="act"><Button onclick={onnew}>{t('note.add')}</Button></div>{/if}
      </div>
    {:else}
      <div class="empty"><b>{t('note.table.noMatch')}</b><button type="button" class="link" onclick={clear}>{t('note.table.clear')}</button></div>
    {/if}
    {#if !canWrite}<p class="reader">{t('note.table.reader')}</p>{/if}
  </div>
</div>

<style>
  .ntab .mono { font-family: var(--font-mono); }
  .bar { display: flex; align-items: center; gap: 4px 10px; flex-wrap: wrap; min-height: 36px; margin-bottom: 8px; font-size: var(--text-small); }
  .bar > b { font-weight: var(--weight-medium); }
  .meta { color: var(--text-muted); font-size: var(--text-meta); }
  .icons { display: flex; align-items: center; gap: 2px; margin-left: auto; }
  .tool { position: relative; width: 36px; height: 36px; border: 0; border-radius: var(--radius-md); background: none; color: var(--text-secondary); display: inline-flex;
    align-items: center; justify-content: center; font-size: 16px; cursor: pointer; }
  .tool:hover { background: var(--tint-hover); color: var(--text-primary); }
  .tool[aria-expanded='true'] { background: var(--surface-sub); color: var(--text-primary); }
  .tool:focus-visible { outline: 2px solid var(--text-secondary); }
  .badge { position: absolute; top: 2px; right: 2px; min-width: 15px; height: 15px; padding: 0 4px; box-sizing: border-box; border-radius: var(--radius-pill);
    background: var(--text-primary); color: var(--surface-solid); font-size: 10px; line-height: 15px; text-align: center; }

  /* The filter form: folds open under the icons, as the filter of a panel; its fieldsets side by side where there is room. */
  .form { margin: 0 0 12px; padding: 14px 16px 10px; border-radius: var(--radius-md); background: var(--surface-sub); }
  .form[hidden] { display: none; }
  .search { display: flex; align-items: center; gap: 8px; padding: 7px 11px; margin-bottom: 12px; border-radius: var(--radius-field); background: var(--surface-solid); color: var(--text-muted); }
  .search input { flex: 1; min-width: 0; border: 0; background: none; outline: none; font: var(--text-small) var(--font-family); color: var(--text-primary); }
  .search:focus-within { outline: 2px solid var(--text-secondary); }
  .sets { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 10px 22px; }
  fieldset { border: 0; margin: 0; padding: 0; display: grid; gap: 2px; min-width: 0; align-content: start; }
  legend, .legend { padding: 0; margin-bottom: 6px; font-size: var(--text-meta); color: var(--text-muted); }
  .legend { display: block; }
  .option { display: flex; align-items: center; gap: 10px; padding: 6px 4px; border-radius: var(--radius-sm); cursor: pointer; }
  .option:hover { background: var(--tint-hover); }
  .option input { accent-color: var(--text-primary); margin: 0; }
  .text { flex: 1; min-width: 0; display: flex; flex-direction: column; font-size: var(--text-small); }
  .count { font-size: var(--text-meta); color: var(--text-muted); background: var(--tint-hover); padding: 0 6px; border-radius: var(--radius-pill); }
  .ti { display: inline-flex; font-size: 13px; color: var(--text-secondary); }
  .ti.iss { color: var(--signal-urgent); }
  .ti.gap { color: var(--col-slate); }
  select { width: 100%; font: var(--text-small) var(--font-family); color: var(--text-primary); background: var(--surface-solid); border: 1px solid var(--tint-active);
    border-radius: var(--radius-sm); padding: 6px 8px; }
  .hint { display: block; margin: 4px 0 12px; }
  .foot { display: flex; align-items: center; gap: 10px; margin-top: 10px; padding-top: 8px; border-top: 1px solid var(--tint-hover); }
  .foot .meta { margin-left: auto; }
  .link { all: unset; cursor: pointer; font-size: var(--text-meta); color: var(--text-secondary); text-decoration: underline; text-underline-offset: 3px; }
  .link:disabled { cursor: default; color: var(--text-muted); text-decoration: none; }
  .link:focus-visible { outline: 2px solid var(--text-secondary); }

  /* The table. */
  table { width: 100%; border-collapse: collapse; font-size: var(--text-small); }
  th { text-align: left; font: var(--text-meta) var(--font-family); color: var(--text-muted); padding: 6px 10px; border-bottom: 1px solid var(--tint-hover); white-space: nowrap; }
  .c-code { width: 96px; }
  .c-about { width: 130px; }
  .c-from { width: 190px; }
  .c-status { width: 76px; }
  td { padding: 10px; border-bottom: 1px solid var(--tint-hover); vertical-align: top; }
  tr:last-child td { border-bottom: 0; }
  tbody tr { cursor: pointer; }
  tbody tr:hover td { background: var(--tint-hover); }
  tbody tr:hover td:first-child { border-radius: var(--radius-sm) 0 0 var(--radius-sm); }
  tbody tr:hover td:last-child { border-radius: 0 var(--radius-sm) var(--radius-sm) 0; }
  tr.past td { color: var(--text-muted); }
  tr.past .title { color: var(--text-secondary); }
  td :global(.rf-chip) { background: var(--surface-sub); }
  .title { font-weight: var(--weight-medium); margin-bottom: 5px; line-height: 1.4; }
  .about .mono { font-size: 12px; display: block; line-height: 1.6; }
  .whole { font-size: var(--text-meta); color: var(--text-muted); }
  .origin { font-size: var(--text-meta); color: var(--text-secondary); line-height: 1.5; }
  .origin :global(.icon) { font-size: 12px; color: var(--text-muted); margin-right: 3px; vertical-align: -1px; }
  .origin .by { color: var(--text-muted); display: block; }
  .origin .mono { font-size: 11px; }
  .status { font-size: var(--text-meta); color: var(--text-secondary); white-space: nowrap; }
  .status.open { color: var(--text-primary); }
  .status.none { color: var(--text-muted); }
  .empty { padding: 26px 10px; text-align: center; color: var(--text-muted); font-size: var(--text-small); }
  .empty b { display: block; color: var(--text-primary); font-weight: var(--weight-medium); margin-bottom: 4px; }
  .empty .mono { font-size: 12px; }
  .empty .act { margin-top: 14px; }
  .reader { margin: 10px 0 0; font-size: var(--text-meta); color: var(--text-muted); }
</style>
