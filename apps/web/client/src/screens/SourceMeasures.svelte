<script lang="ts">
  import type { MeasureKind } from '@datahub/contracts/clearance';
  import { COUNT_ROWS, isDate, type MeasureAsk, type PlainAsk, type SourceAsk } from '@datahub/contracts/source-cte';
  import { NO_PASSWORD_MANAGER } from '@datahub/ui/foundations/fields.js';
  import Icon from '@datahub/ui/foundations/Icon.svelte';
  import type { IconName } from '@datahub/ui/foundations/icons.js';
  import { currentLanguage, t, tParts } from '@datahub/ui/foundations/texts.svelte.js';
  import { tick, type Snippet } from 'svelte';
  import {
    formSaid,
    isNumber,
    isPersonalField,
    listLine,
    type MeasureChoice,
    measureChoices,
    measureName,
    nameProblem,
    type NotAllowed,
    type ResourceSource,
    withMeasure,
    withoutMeasure,
  } from '../lib/sources.js';
  import SourcePick from './SourcePick.svelte';

  /**
   * The Measures of a line in totals (FR-SR-82, DEC-UX-453): each measure, its field and the name it has in the SQL,
   * "none yet" until the User picks one. "measure" at the end opens count rows, always allowed (DEC-SR-58), and the
   * fields, each with the measures the User may take of it: for one who sees the Resource only in totals, those their
   * line in totals lists; for one who reads the rows, a field they get as it is. A pick opens how and as under it, the
   * name starting as the measure and its field, then Add. A personal field has no form here: only a number leaves.
   */
  let {
    ask,
    source,
    editable,
    onchange,
    word,
  }: {
    /** As it reads now, each Parameter and day counted from today in its Filter its value (DEC-SR-62). */
    ask: PlainAsk;
    source: ResourceSource;
    editable: boolean;
    onchange: (next: SourceAsk) => void;
    /** A field as a word, with its details on a hover (DEC-UX-450). */
    word: Snippet<[string]>;
  } = $props();

  type Kind = MeasureKind | typeof COUNT_ROWS;
  const WORDS = {
    countRows: 'query.source.measure.countRows',
    count: 'query.source.measure.count',
    countDistinct: 'query.source.measure.countDistinct',
    sum: 'query.source.measure.sum',
    average: 'query.source.measure.average',
  } as const;
  const said = (kind: Kind): string => t(WORDS[kind]);

  const measures = $derived(ask.totals?.measures ?? []);
  const line = $derived(listLine(ask, source));
  const choices = $derived(measureChoices(ask, source));
  /** Only one measure and no group: it stays, as totals group by a field or measure one. */
  const last = $derived(measures.length <= 1 && (ask.totals?.groupBy.length ?? 0) === 0);

  /** The entry picked in the list, by its field, or count rows; with how and its name. */
  let picked = $state<string | null>(null);
  let how = $state<Kind>(COUNT_ROWS);
  let name = $state('');
  let input: HTMLInputElement | undefined = $state();
  const keyOf = (choice: MeasureChoice): string => choice.field ?? COUNT_ROWS;
  const problem = $derived(picked === null ? null : nameProblem(ask, name));

  /** The measures a field may still take: allowed, and not in use yet. */
  const open = (choice: MeasureChoice) => (choice.off ? [] : choice.kinds.filter((kind) => kind.off === null && kind.as === null));

  function iconOf(choice: MeasureChoice): IconName {
    if (choice.field === null) return 'rows';
    if (choice.personal) return 'fingerprint-simple';
    if (isDate(choice.type)) return 'calendar-blank';
    return isNumber(choice.type) ? 'hash' : 'text-aa';
  }

  function notAllowedSaid(off: NotAllowed): string {
    if (off.why === 'notInLine') return t('query.source.group.notInLine');
    if (off.why === 'blocked') return t('query.source.fields.notCleared.blocked', { by: off.by });
    if (off.why === 'notAsIs') return t('query.source.measure.notAsIs', { form: formSaid(off.form) });
    return t(off.why === 'none' ? 'query.source.fields.notCleared.none' : 'query.source.fields.notCleared.someRows');
  }

  /** What an entry says at its right: why not, or the measures it allows, then those in use and their names. */
  function hintOf(choice: MeasureChoice): string {
    if (choice.off) return notAllowedSaid(choice.off);
    const allowed = choice.field === null ? [] : choice.kinds.filter((kind) => kind.off === null).map((kind) => said(kind.measure));
    const used = choice.kinds.filter((kind) => kind.as !== null).map((kind) => t('query.source.measure.inUse', { name: kind.as ?? '' }));
    return [allowed.join(', '), ...used].filter(Boolean).join(' · ');
  }

  async function pick(choice: MeasureChoice): Promise<void> {
    const left = open(choice);
    if (left.length === 0) return;
    const key = keyOf(choice);
    if (picked === key) {
      picked = null;
      return;
    }
    picked = key;
    how = left[0]?.measure ?? COUNT_ROWS;
    name = measureName(ask, how, choice.field);
    await tick();
    input?.focus();
    input?.select();
  }

  /** Another measure of the field: its name follows, as long as it is the name it started as. */
  function choose(choice: MeasureChoice, kind: Kind): void {
    if (name === measureName(ask, how, choice.field)) name = measureName(ask, kind, choice.field);
    how = kind;
  }

  function add(choice: MeasureChoice, close: () => void): void {
    if (problem !== null) return;
    const measure: MeasureAsk = choice.field === null ? { measure: COUNT_ROWS, as: name } : { field: choice.field, measure: how as MeasureKind, as: name };
    const next = withMeasure(ask, measure);
    if (!next) return;
    picked = null;
    close();
    onchange(next);
  }

  function remove(as: string): void {
    const next = withoutMeasure(ask, as);
    if (next) onchange(next);
  }

  /** What the line of the User measures, as the note under the list says it: count rows, then each field. */
  const note = $derived.by(() => {
    if (!line) return null;
    const list = new Intl.ListFormat(currentLanguage(), { type: 'conjunction' });
    const fields = [...new Set(line.measures.map((one) => one.field))].map((field) => {
      const kinds = line.measures.filter((one) => one.field === field).map((one) => said(one.measure));
      return kinds.length === 1 ? t('query.source.measure.one', { measure: kinds[0] ?? '', field }) : t('query.source.measure.more.of', { measures: list.format(kinds), field });
    });
    return tParts('query.source.measure.note', { list: [said(COUNT_ROWS), ...fields].join(', ') }, { by: line.by });
  });
</script>

{#each measures as measure, index (measure.as)}
  {#if index > 0}<span class="sep">,</span>{/if}
  <span class="m">
    {#if measure.measure === COUNT_ROWS}
      <span class="kind">{said(COUNT_ROWS)}</span>
    {:else}
      <span class="kind">{said(measure.measure)}</span>
      {#if isPersonalField(source, measure.field)}<span class="pd"><Icon name="fingerprint-simple" />{@render word(measure.field)}</span>{:else}{@render word(measure.field)}{/if}
    {/if}
    <span class="as">{t('query.source.as', { name: measure.as })}</span>
    {#if editable}
      <button
        type="button"
        class="x"
        aria-label={t('query.source.measure.remove', { name: measure.as })}
        aria-disabled={last}
        title={last ? t('query.source.group.last') : t('query.source.measure.remove', { name: measure.as })}
        onclick={() => !last && remove(measure.as)}><Icon name="x" /></button
      >
    {/if}
  </span>
{/each}
{#if editable}
  <SourcePick kind="more" label={t('query.source.measure.more')} width={420}>
    {#snippet trigger()}<Icon name="plus" />{t('query.source.measure.word')}<span class="caret"><Icon name="caret-down" /></span>{/snippet}
    {#snippet children(close)}
      <p class="head">{t(line ? 'query.source.measure.head' : 'query.source.measure.headRows')}</p>
      <div class="list">
        {#each choices as choice, index (keyOf(choice))}
          {@const left = open(choice)}
          {#if index === 1}<p class="head sub">{t('query.source.measure.ofField')}</p>{/if}
          <button
            type="button"
            role="menuitem"
            tabindex="-1"
            aria-disabled={left.length === 0}
            aria-expanded={left.length > 0 ? picked === keyOf(choice) : undefined}
            class:sel={picked === keyOf(choice)}
            class:off={choice.off !== null}
            onclick={() => void pick(choice)}
          >
            <Icon name={iconOf(choice)} /><span class:name={choice.field !== null}>{choice.field ?? said(COUNT_ROWS)}</span>
            <span class="hint">{hintOf(choice)}</span>{#if left.length > 0 && choice.field !== null}<Icon name="caret-right" />{/if}
          </button>
          {#if picked === keyOf(choice)}
            <div class="pickbox">
              {#if choice.field !== null}
                <div class="row">
                  <span class="l">{t('query.source.measure.how')}</span>
                  <span class="segs" role="radiogroup" aria-label={t('query.source.measure.howOf', { field: choice.field })}>
                    {#each choice.kinds as kind (kind.measure)}
                      <button
                        type="button"
                        role="radio"
                        class="seg"
                        class:on={how === kind.measure}
                        aria-checked={how === kind.measure}
                        disabled={kind.off !== null || kind.as !== null}
                        title={kind.off === 'notInLine'
                          ? t('query.source.measure.notInLine')
                          : kind.off === 'notNumber'
                            ? t('query.source.measure.notNumber')
                            : kind.as !== null
                              ? t('query.source.measure.inUse', { name: kind.as })
                              : undefined}
                        onclick={() => choose(choice, kind.measure)}>{said(kind.measure)}</button
                      >
                    {/each}
                  </span>
                </div>
              {/if}
              <div class="row">
                <span class="l">{t('query.source.measure.as')}</span>
                <input
                  {...NO_PASSWORD_MANAGER}
                  bind:this={input}
                  bind:value={name}
                  class="name-in"
                  class:bad={problem !== null}
                  aria-label={t('query.source.measure.name')}
                  spellcheck="false"
                  autocomplete="off"
                  onkeydown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault();
                      add(choice, close);
                    }
                  }}
                />
                <button
                  type="button"
                  class="pick-go"
                  aria-disabled={problem !== null}
                  title={problem === 'sql' ? t('query.source.measure.nameSql') : problem === 'taken' ? t('query.source.measure.nameTaken') : undefined}
                  onclick={() => add(choice, close)}>{t('query.source.measure.add')}</button
                >
              </div>
            </div>
          {/if}
        {/each}
      </div>
      <p class="note">
        {#if note}{#each note as part, index (index)}{#if 'name' in part}<span class="ref">{part.name}</span>{:else}{part.text}{/if}{/each}{:else}{t('query.source.measure.noteRows')}{/if}
      </p>
    {/snippet}
  </SourcePick>
{/if}
{#if measures.length === 0}<span class="none">{t('query.source.measure.none')}</span>{/if}

<style>
  .sep { color: var(--text-muted); margin-right: 7px; }
  .m { display: inline-flex; align-items: center; white-space: nowrap; }
  .kind { font: var(--text-small) var(--font-family); color: var(--text-primary); margin-right: 6px; }
  .pd { display: inline-flex; align-items: center; gap: 4px; }
  .pd > :global(.icon) { color: var(--text-secondary); font-size: 13px; }
  .as { font: var(--text-meta) var(--font-family); color: var(--text-secondary); margin: 0 6px; }
  .x { display: inline-flex; align-items: center; justify-content: center; width: 18px; height: 18px; margin: 0 2px 0 -2px; padding: 0; border: 0; border-radius: 50%; background: none;
    color: var(--text-muted); cursor: pointer; font-size: 10px; opacity: 0; }
  .m:hover .x, .x:focus-visible { opacity: 1; }
  .x:hover { background: var(--tint-active); color: var(--text-primary); }
  .x[aria-disabled='true'] { cursor: not-allowed; }
  .x:focus-visible { outline: 2px solid var(--text-secondary); }
  .none { margin-left: 10px; font: var(--text-meta) var(--font-family); color: var(--text-muted); }
  .head { margin: 0; padding: 8px 8px 6px; font: var(--text-meta) var(--font-family); color: var(--text-muted); }
  .head.sub { padding-top: 10px; }
  .list { max-height: 380px; overflow-y: auto; }
  button[role='menuitem'] { all: unset; box-sizing: border-box; display: flex; align-items: center; gap: 8px; width: 100%; padding: 6px 8px; border-radius: var(--radius-sm);
    font: var(--text-small) var(--font-family); color: var(--text-primary); cursor: pointer; }
  button[role='menuitem']:hover:not([aria-disabled='true']), button[role='menuitem']:focus-visible, button[role='menuitem'].sel { background: var(--tint-hover); }
  button[role='menuitem']:focus-visible { outline: 2px solid var(--text-secondary); outline-offset: -2px; }
  button[role='menuitem'][aria-disabled='true'] { cursor: default; }
  button[role='menuitem'].off { color: var(--text-muted); }
  button[role='menuitem'] :global(.icon) { font-size: 12px; color: var(--text-secondary); }
  button[role='menuitem'].off :global(.icon) { color: var(--text-muted); }
  .name { font: 12.5px var(--font-mono); }
  .hint { margin-left: auto; padding-left: 14px; font: var(--text-meta) var(--font-family); color: var(--text-muted); text-align: right; }
  /* The pick: how, then as and Add (DEC-UX-453) */
  .pickbox { display: grid; gap: 8px; margin: 4px 4px 6px; padding: 10px 10px 10px 12px; border-radius: var(--radius-md); background: var(--surface-sub); }
  .row { display: flex; align-items: center; gap: 8px; }
  .l { width: 30px; font: var(--text-meta) var(--font-family); color: var(--text-muted); }
  .segs { display: inline-flex; gap: 2px; padding: 2px; border-radius: var(--radius-pill); background: var(--tint-hover); }
  .seg { border: 0; padding: 3px 10px; border-radius: var(--radius-pill); background: none; font: var(--text-meta) var(--font-family); color: var(--text-secondary); cursor: pointer; white-space: nowrap; }
  .seg.on { background: var(--surface-solid); color: var(--text-primary); font-weight: var(--weight-medium); }
  .seg:hover:not(:disabled):not(.on) { color: var(--text-primary); }
  .seg:focus-visible { outline: 2px solid var(--text-secondary); outline-offset: 1px; }
  .seg:disabled { cursor: not-allowed; opacity: 0.5; }
  .name-in { flex: 1; min-width: 0; height: 30px; box-sizing: border-box; padding: 0 10px; border: 0; border-radius: var(--radius-sm); background: var(--surface-solid);
    box-shadow: inset 0 0 0 1px var(--tint-active); font: 12.5px var(--font-mono); color: var(--text-primary); }
  .name-in:focus { outline: 2px solid var(--text-secondary); outline-offset: 1px; }
  .name-in.bad { box-shadow: inset 0 0 0 1px var(--signal-warn); }
  .pick-go { flex: none; height: 30px; padding: 0 12px; border: 0; border-radius: var(--radius-pill); background: none; box-shadow: inset 0 0 0 1px var(--tint-active);
    font: var(--weight-medium) var(--text-small) var(--font-family); color: var(--text-primary); cursor: pointer; }
  .pick-go:hover:not([aria-disabled='true']) { background: var(--tint-hover); }
  .pick-go:focus-visible { outline: 2px solid var(--text-secondary); outline-offset: 1px; }
  .pick-go[aria-disabled='true'] { color: var(--text-muted); cursor: not-allowed; }
  .note { margin: 4px 0 0; padding: 8px 8px 4px; border-top: 1px solid var(--tint-hover); font: var(--text-meta) var(--font-family); line-height: 1.5; color: var(--text-secondary); }
  .ref { font-family: var(--font-mono); font-size: 11.5px; color: var(--text-primary); }
</style>
