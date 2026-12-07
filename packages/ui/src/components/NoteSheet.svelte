<script lang="ts">
  import type { ProbeKey } from '@datahub/contracts/eda';
  import {
    firstStatus,
    NOTE_BODY_MAX,
    NOTE_STATUSES,
    NOTE_TITLE_MAX,
    type NoteOrigin,
    type NoteStatus,
    type NoteStep,
    type NoteType,
    scopeProblem,
    stepsOf,
    titleProblem,
  } from '@datahub/contracts/notes';
  import { type Condition, type FilterField, problemOf } from '@datahub/contracts/row-filter';
  import { tick, untrack } from 'svelte';
  import AlertBox from '../containers/AlertBox.svelte';
  import Sheet from '../containers/Sheet.svelte';
  import { NO_PASSWORD_MANAGER } from '../foundations/fields.js';
  import Icon from '../foundations/Icon.svelte';
  import { moveFocus } from '../foundations/roving.js';
  import { currentLanguage, t, tParts } from '../foundations/texts.svelte.js';
  import Button from '../primitives/Button.svelte';
  import Segmented from '../primitives/Segmented.svelte';
  import MarkdownEditor from './MarkdownEditor.svelte';
  import MarkdownText from './MarkdownText.svelte';
  import NoteCodeChip from './NoteCodeChip.svelte';
  import {
    historyOf,
    KIND_ORDER,
    markOf,
    NOTE_LOOK,
    type NoteDraft,
    noteDay,
    type NoteRead,
    SAYS_KEYS,
    STATUS_KEYS,
    statusKey,
    STEP_KEYS,
    TYPE_KEYS,
  } from './notes.js';
  import ScopeBuilder from './ScopeBuilder.svelte';
  import ScopeSentence from './ScopeSentence.svelte';
  import Toast from './Toast.svelte';

  /**
   * The Note sheet (DEC-UX-423, notes-components): one wide sheet from the right (DEC-UX-414) to read, write and change a
   * Note, opened from a row, a chip or Add a Note.
   *
   * Reading: its title, its chip with its type and status, Copy the code; its explanation, with every Note Code in it as
   * its chip; where it holds, as its sentence with the condition of a query folded under it; where it came from; and its
   * history. At its foot Remove, the steps its status takes now and Change, for who may write Notes; anyone else is
   * pointed to a Remark or a Signal. Remove asks first, in the alert box (DEC-UX-386): the Note stays in the history, its
   * code taken for good.
   *
   * Writing: the kind first, as three cards and none chosen, fixed once it is saved; the status only when a Note is
   * changed, as a new one starts open; a title of one line; the explanation in the Markdown editor (DEC-UX-415); where it
   * holds, with the Scope builder and its sentence; where it came from. Save waits for a kind, a title and conditions
   * that are complete, and says what it still waits for; a condition or a field the Note held before stays allowed once
   * its field left the Resource (FR-RC-40), until Data Hub removes a Note with such a condition (DEC-UX-425). A Note
   * Data Hub removed says so in its history, with the fields that left.
   *
   * It takes data and callbacks only: whoever opens it writes the Note and gives it back as it is then.
   */
  let {
    note,
    resourceName,
    fields,
    canWrite,
    editing = false,
    start = {},
    probeName,
    originHref,
    today,
    onsave,
    onstep,
    onremove,
    onclose,
  }: {
    /** The Note as it is now, with its history; null for a new one. */
    note: NoteRead | null;
    /** The Display Name of its Resource. */
    resourceName: string;
    /** Every field of the Resource, in its order. */
    fields: readonly FilterField[];
    /** Whether the User may write the Notes of the Resource. */
    canWrite: boolean;
    /** Opens a Note to change it at once, rather than to read it. */
    editing?: boolean;
    /**
     * What a new Note starts with, such as the field and the EDA-Probe of an EDA cell; its kind and title too where Data
     * Hub proposes the Note, such as the Issue Nulls proposes (DEC-ED-104). Each can still be changed before it is saved.
     */
    start?: { type?: NoteType; title?: string; conditions?: Condition[]; about?: string[]; origin?: NoteOrigin };
    probeName: (probe: ProbeKey) => string;
    /** Where the result of the EDA a Note came from opens; none where it does not. */
    originHref?: (origin: Extract<NoteOrigin, { kind: 'eda' }>) => string | undefined;
    /** Today, as YYYY-MM-DD, for the calendar of the Row filter. */
    today?: string;
    /** Writes the Note, new or changed; answers whether it worked. */
    onsave: (draft: NoteDraft) => Promise<boolean>;
    onstep: (step: NoteStep) => Promise<boolean>;
    onremove: () => Promise<boolean>;
    onclose: () => void;
  } = $props();

  let mode = $state<'read' | 'edit'>('read');
  let kind = $state<NoteType | null>(null);
  /** The status chosen while a Note with a status is changed. */
  let status = $state<NoteStatus>('open');
  let title = $state('');
  let body = $state('');
  let conditions = $state<Condition[]>([]);
  let about = $state<string[]>([]);
  let complete = $state(true);
  let busy = $state(false);
  let failed = $state(false);
  let removing = $state(false);
  let copied = $state(0);
  let saved = $state(0);
  let savedCode = $state('');

  /** Starts writing: a new Note empty, but for what it starts with; a Note as it is. */
  function write() {
    kind = note?.type ?? start.type ?? null;
    status = note?.status ?? 'open';
    title = note?.title ?? start.title ?? '';
    body = note?.body ?? '';
    conditions = structuredClone($state.snapshot(note?.conditions ?? start.conditions ?? []));
    about = [...(note?.about ?? start.about ?? [])];
    complete = true;
    failed = false;
    mode = 'edit';
  }

  // Another Note, or the new one once it is saved: read it, or write it when asked to.
  let shownCode: string | null | undefined;
  $effect.pre(() => {
    const code = note?.code ?? null;
    if (code === shownCode) return;
    shownCode = code;
    untrack(() => {
      failed = false;
      removing = false;
      if (code === null || editing) write();
      else mode = 'read';
    });
  });

  const origin = $derived<NoteOrigin>(note?.origin ?? start.origin ?? { kind: 'web' });
  const removed = $derived(note?.removed != null);
  const steps = $derived(note && canWrite ? stepsOf(note) : []);
  const history = $derived(note ? historyOf(note, note.history) : []);
  /** Where the fields a line of the history names stand in its words, each shown as a name (DEC-UX-425). */
  const FIELDS = '\u0003fields';
  const statusShown = $derived(note ? statusKey(note) : null);

  // ── Writing: what Save waits for ──
  const before = $derived(note ? { conditions: note.conditions, about: note.about } : null);
  const sameCondition = (a: Condition, b: Condition) => JSON.stringify(a) === JSON.stringify(b);
  /** A condition the Note held before on a field that left the Resource: kept until Data Hub removes the Note at the next sync (DEC-UX-425). */
  const kept = (condition: Condition) => problemOf(condition, fields) === 'fieldGone' && (before?.conditions.some((one) => sameCondition(one, condition)) ?? false);
  const rowsReady = $derived(
    scopeProblem(conditions, about, fields, before) === null &&
      (complete || (conditions.some(kept) && conditions.every((condition) => problemOf(condition, fields) === null || kept(condition)))),
  );
  const titleReady = $derived(titleProblem(title) === null);
  const ready = $derived(kind !== null && titleReady && rowsReady);
  const LISTS = { nl: 'nl-BE', en: 'en-GB' } as const;
  const waitsFor = $derived.by(() => {
    const needs = [kind === null ? t('note.edit.needKind') : '', titleReady ? '' : t('note.edit.needTitle'), rowsReady ? '' : t('note.edit.needRows')].filter(Boolean);
    const list = new Intl.ListFormat(LISTS[currentLanguage()], { type: 'conjunction' }).format(needs);
    return t('note.edit.needs', { needs: list.charAt(0).toUpperCase() + list.slice(1) });
  });

  async function save() {
    if (!ready || kind === null || busy) return;
    busy = true;
    failed = false;
    const ok = await onsave({
      type: kind,
      status: note ? (note.status === null ? null : status) : firstStatus(kind),
      title: title.trim(),
      body: body.trim(),
      conditions: $state.snapshot(conditions),
      about: [...about],
      origin: $state.snapshot(origin),
    });
    busy = false;
    if (!ok) {
      failed = true;
      return;
    }
    // A new Note comes back with its code, and opens to be read; a changed one is read again.
    mode = 'read';
    await tick();
    savedCode = note?.code ?? '';
    saved += 1;
  }

  function cancel() {
    if (note) {
      failed = false;
      mode = 'read';
    } else onclose();
  }

  async function step(which: NoteStep) {
    if (busy) return;
    busy = true;
    failed = false;
    failed = !(await onstep(which));
    busy = false;
  }

  async function remove() {
    busy = true;
    failed = false;
    const ok = await onremove();
    busy = false;
    removing = false;
    failed = !ok;
  }

  async function copy() {
    if (!note) return;
    try {
      await navigator.clipboard.writeText(note.code);
      copied += 1;
    } catch {
      // A browser that refuses the clipboard leaves the code to be selected by hand.
    }
  }

  function kindKeys(event: KeyboardEvent) {
    const index = moveFocus(event, '[role="radio"]');
    const chosen = index === undefined ? undefined : KIND_ORDER[index];
    if (chosen) kind = chosen;
  }

  const statusOptions = $derived(kind && note ? NOTE_STATUSES[kind].map((value) => ({ value, label: t(STATUS_KEYS[value]) })) : []);
</script>

{#snippet originLine()}
  <p class="origin">
    {#if origin.kind === 'eda'}
      {@const href = originHref?.(origin)}
      <Icon name="magnifying-glass" /><span
        >{t('note.origin.eda')}
        {#snippet named()}{#if origin.field}{#each tParts('note.from.edaOn', { probe: probeName(origin.probe) }, { field: origin.field }) as part, index (index)}{#if 'name' in part}<span
                class="mono">{part.name}</span
              >{:else}{part.text}{/if}{/each}{:else}{probeName(origin.probe)}{/if}{/snippet}
        {#if href}<a {href}>{@render named()}</a>{:else}{@render named()}{/if}{#if origin.run}{t('note.origin.run', { day: noteDay(origin.run.at, currentLanguage()) })}{/if}</span
      >
    {:else if origin.kind === 'claude'}
      <Icon name="sparkle" /><span>{t('note.origin.claude')}</span>
    {:else}
      <Icon name="pencil-simple-line" /><span>{note ? t('note.origin.web') : t('note.origin.webNew')}</span>
    {/if}
  </p>
{/snippet}

{#snippet crumb()}
  <p class="crumb">{resourceName}<Icon name="caret-right" />{mode === 'read' ? t('note.crumb') : note ? t('note.crumb.change', { code: note.code }) : t('note.crumb.new')}</p>
{/snippet}

{#if mode === 'read' && note}
  <Sheet title={note.title} wide {onclose} top={crumb}>
    {#snippet head()}
      <div class="marks">
        <NoteCodeChip note={markOf(note)} />
        <span>{t(TYPE_KEYS[note.type])}{#if statusShown}{' · '}<span class="status" class:open={note.status === 'open' && !removed}>{t(statusShown)}</span>{/if}</span>
        <button type="button" class="linkish" onclick={copy}>{t('note.copy')}</button>
      </div>
    {/snippet}
    <div class="body">
      {#if note.body}<div class="md"><MarkdownText source={note.body} /></div>{/if}
      <div class="frame">
        <p class="frame-title">{t('note.where')}</p>
        <ScopeSentence conditions={note.conditions} about={note.about} {fields} />
      </div>
      {@render originLine()}
      {#if history.length}
        <div class="part">
          <p class="label">{t('note.history')}</p>
          <ul class="history">
            {#each history as line, index (index)}
              <li>
                <b
                  >{#if line.what.fields}{@const names = line.what.fields}{#each tParts(line.what.key, line.what.values, { fields: FIELDS }) as part, at (at)}{#if 'name' in part}{#each names as field, n (field)}{#if n > 0}{', '}{/if}<span
                          class="mono">{field}</span
                        >{/each}{:else}{part.text}{/if}{/each}{:else}{t(line.what.key, line.what.values)}{/if}</b
                >{#if line.at}{' · '}{noteDay(line.at, currentLanguage())}{/if}{#if line.how}{' · '}{t(line.how.key, line.how.values)}{/if}
              </li>
            {/each}
          </ul>
        </div>
      {/if}
    </div>
    {#snippet foot()}
      {#if failed}<p class="failed" role="alert">{t('note.failed')}</p>{/if}
      {#if !canWrite}
        <p class="meta reader">{t('note.reader')}</p>
      {:else if !removed}
        <span class="remove"><Button variant="quiet" disabled={busy} onclick={() => (removing = true)}>{t('note.remove')}</Button></span>
        <span class="grow"></span>
        {#each steps as one (one)}<Button variant="quiet" disabled={busy} onclick={() => step(one)}>{t(STEP_KEYS[one])}</Button>{/each}
        <Button disabled={busy} onclick={write}>{t('note.change')}</Button>
      {/if}
    {/snippet}
  </Sheet>
{:else}
  <Sheet title={note ? t('note.edit.change') : t('note.edit.new')} wide {onclose} top={crumb}>
    <div class="body">
      <div class="part">
        <p class="label" id="note-kind">{t('note.kind')}</p>
        {#if note}
          <div class="marks"><NoteCodeChip note={markOf(note)} /><span>{t(TYPE_KEYS[note.type])}</span></div>
          <p class="hint after">{t('note.kind.keeps')}</p>
        {:else}
          <p class="hint">{t('note.kind.hint')}</p>
          <div class="kinds" role="radiogroup" aria-labelledby="note-kind" tabindex="-1" onkeydown={kindKeys}>
            {#each KIND_ORDER as type, index (type)}
              <button
                type="button"
                role="radio"
                class="kind {NOTE_LOOK[type].tone}"
                aria-checked={kind === type}
                tabindex={kind === type || (kind === null && index === 0) ? 0 : -1}
                onclick={() => (kind = type)}
                ><Icon name={NOTE_LOOK[type].icon} /><span><b>{t(TYPE_KEYS[type])}</b><span>{t(SAYS_KEYS[type])}</span></span></button
              >
            {/each}
          </div>
        {/if}
      </div>
      {#if note && note.status !== null && statusOptions.length}
        <div class="part">
          <p class="label">{t('note.status')}</p>
          <Segmented options={statusOptions} bind:value={status} label={t('note.status')} surface="sub" />
        </div>
      {/if}
      <div class="part">
        <label class="label" for="note-title">{t('note.title')}</label>
        <p class="hint">{t('note.title.hint')}</p>
        <input {...NO_PASSWORD_MANAGER} id="note-title" class="title" bind:value={title} placeholder={t('note.title.placeholder')} maxlength={NOTE_TITLE_MAX} autocomplete="off" />
      </div>
      <div class="part">
        <p class="label">{t('note.body')} <span class="meta">{t('note.body.optional')}</span></p>
        <MarkdownEditor bind:value={body} label={t('note.body')} placeholder={t('note.body.placeholder')} maxlength={NOTE_BODY_MAX} />
      </div>
      <div class="part">
        <p class="label">{t('note.where')}</p>
        <div class="frame"><ScopeBuilder bind:conditions bind:about bind:complete {fields} {today} /></div>
        <div class="sentence"><ScopeSentence {conditions} {about} {fields} /></div>
      </div>
      {@render originLine()}
    </div>
    {#snippet foot()}
      {#if failed}<p class="failed grow" role="alert">{t('note.failed')}</p>{:else}<p class="meta grow">{ready ? t('note.edit.ready') : waitsFor}</p>{/if}
      <Button variant="quiet" disabled={busy} onclick={cancel}>{t('note.cancel')}</Button>
      <Button disabled={!ready || busy} onclick={save}>{t('note.save')}</Button>
    {/snippet}
  </Sheet>
{/if}

{#if removing && note}
  <AlertBox title={t('note.remove.title', { code: note.code })} action={t('note.remove')} {busy} onaction={remove} oncancel={() => (removing = false)}>
    <p>{t('note.remove.text')}</p>
  </AlertBox>
{/if}
<Toast key={copied}>{t('note.copied', { code: note?.code ?? '' })}</Toast>
<Toast key={saved}>{t('note.saved', { code: savedCode })}</Toast>

<style>
  .crumb { display: flex; align-items: center; gap: 6px; margin: 0 0 6px; font-size: var(--text-meta); color: var(--text-muted); }
  .marks { display: flex; align-items: center; gap: 8px; margin-top: 8px; font-size: var(--text-meta); color: var(--text-muted); }
  .status { color: var(--text-secondary); }
  .status.open { color: var(--text-primary); }
  .linkish { border: 0; background: none; padding: 0; font: inherit; color: var(--text-secondary); text-decoration: underline; text-underline-offset: 2px; cursor: pointer; }
  .linkish:focus-visible { outline: 2px solid var(--text-secondary); }
  .body { flex: 1; min-height: 0; overflow: auto; margin: 14px -8px 0; padding: 0 8px 12px; display: flex; flex-direction: column; gap: 16px; }
  .frame { background: var(--surface-sub); border-radius: var(--radius-lg); padding: 16px 18px; }
  .frame-title { margin: 0 0 10px; font-size: var(--text-meta); color: var(--text-muted); }
  .label { display: block; margin: 0 0 2px; font-size: var(--text-small); font-weight: var(--weight-medium); color: var(--text-primary); }
  .label .meta { font-weight: 400; }
  .hint { margin: 0 0 8px; font-size: var(--text-meta); color: var(--text-muted); }
  .hint.after { margin-top: 6px; }
  .meta { font-size: var(--text-meta); color: var(--text-muted); }
  .kinds { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
  .kind { display: flex; gap: 10px; align-items: flex-start; padding: 12px; border-radius: var(--radius-md); background: var(--surface-sub); cursor: pointer; border: 0; text-align: left;
    font: inherit; color: inherit; outline: 1.5px solid transparent; outline-offset: -1.5px; }
  .kind:hover { background: var(--tint-hover); }
  .kind[aria-checked='true'] { outline-color: var(--text-primary); background: var(--surface-solid); }
  .kind:focus-visible { outline: 2px solid var(--text-secondary); }
  .kind > :global(.icon) { font-size: 18px; margin-top: 1px; color: var(--text-secondary); }
  .kind.iss > :global(.icon) { color: var(--signal-urgent); }
  .kind.gap > :global(.icon) { color: var(--col-slate); }
  .kind b { display: block; font-weight: var(--weight-medium); font-size: var(--text-small); margin-bottom: 2px; }
  .kind span span { font-size: var(--text-meta); color: var(--text-muted); line-height: 1.45; }
  .title { box-sizing: border-box; width: 100%; font: var(--weight-medium) var(--text-body) var(--font-family); color: var(--text-primary); background: var(--surface-solid);
    border: 1px solid var(--tint-active); border-radius: var(--radius-sm); padding: 9px 11px; }
  .title:focus { outline: 2px solid var(--text-secondary); outline-offset: -1px; }
  .sentence { margin-top: 8px; }
  .origin { display: flex; align-items: center; gap: 8px; margin: 0; font-size: var(--text-small); color: var(--text-secondary); line-height: 1.5; }
  .origin > :global(.icon) { color: var(--text-muted); font-size: 15px; }
  .origin a { color: var(--text-primary); text-underline-offset: 2px; }
  .history { list-style: none; margin: 0; padding: 0; font-size: var(--text-meta); color: var(--text-muted); line-height: 1.9; }
  .history b { color: var(--text-secondary); font-weight: 400; }
  .grow { flex: 1; }
  p.grow { margin: 0; }
  .reader { flex: 1; margin: 0; }
  .failed { margin: 0; font-size: var(--text-small); color: var(--signal-urgent); }
  .remove :global(.button) { color: var(--signal-urgent); }
</style>
