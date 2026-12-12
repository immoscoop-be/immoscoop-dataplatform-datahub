<script lang="ts">
  import type { GrantForm, Period } from '@datahub/contracts/clearance';
  import { groupName, type SourceAsk } from '@datahub/contracts/source-cte';
  import Icon from '@datahub/ui/foundations/Icon.svelte';
  import type { IconName } from '@datahub/ui/foundations/icons.js';
  import { t, tParts } from '@datahub/ui/foundations/texts.svelte.js';
  import type { Snippet } from 'svelte';
  import {
    formChoices,
    formSaid,
    type GroupChoice,
    groupChoices,
    groupLines,
    isNumber,
    listLine,
    type NotAllowed,
    onlyTotals,
    type ResourceSource,
    withGroup,
    withPeriod,
  } from '../lib/sources.js';
  import SourceForm from './SourceForm.svelte';
  import SourcePick from './SourcePick.svelte';

  /**
   * The Group by of a line in totals (FR-SR-82, DEC-UX-453): its fields as words, comma after comma, a date per a period
   * with that period as a word that opens the periods and the name it has in the SQL, a personal field with its form for
   * a User who reads the rows (DEC-UX-444). "field" at the end opens the fields the User may group by: for one who sees
   * the Resource only in totals, those their line in totals lists, a date per the periods it allows (DEC-SR-58); for one
   * who reads the rows, every field they are offered. A click ticks or unticks at once and the list stays open.
   */
  let {
    ask,
    source,
    name,
    editable,
    lowered,
    onchange,
    onform,
    word,
  }: {
    ask: SourceAsk;
    source: ResourceSource;
    /** The name of the Resource. */
    name: string;
    editable: boolean;
    /** The form a field asked before the User lowered it while the query is open. */
    lowered: (field: string) => GrantForm | undefined;
    onchange: (next: SourceAsk) => void;
    onform: (field: string, form: GrantForm) => void;
    /** A field as a word, with its details on a hover (DEC-UX-450). */
    word: Snippet<[string]>;
  } = $props();

  const groups = $derived(ask.totals?.groupBy ?? []);
  const line = $derived(listLine(ask, source));
  const totalsOnly = $derived(onlyTotals(source.sight));
  const lines = $derived(totalsOnly ? [] : groupLines(ask, source));
  const choices = $derived(groupChoices(ask, source));
  /** Only one group and no measure: it stays, as totals group by a field or measure one. */
  const last = $derived(groups.length <= 1 && (ask.totals?.measures.length ?? 0) === 0);

  const PER = { day: 'query.source.per.day', week: 'query.source.per.week', month: 'query.source.per.month' } as const;
  const perSaid = (per: Period): string => t(PER[per]);

  function iconOf(choice: { personal: boolean; type: string | null; periods: unknown }): IconName {
    if (choice.personal) return 'fingerprint-simple';
    if (choice.periods) return 'calendar-blank';
    return isNumber(choice.type) ? 'hash' : 'text-aa';
  }

  function notAllowedSaid(off: NotAllowed): string {
    if (off.why === 'notInLine') return t('query.source.group.notInLine');
    if (off.why === 'blocked') return t('query.source.fields.notCleared.blocked', { by: off.by });
    if (off.why === 'notAsIs') return t('query.source.measure.notAsIs', { form: formSaid(off.form) });
    return t(off.why === 'none' ? 'query.source.fields.notCleared.none' : 'query.source.fields.notCleared.someRows');
  }

  /** Why a field cannot be ticked or unticked now; null when it can. */
  const offOf = (choice: GroupChoice): string | null => (choice.group ? (last ? t('query.source.group.last') : null) : choice.off ? notAllowedSaid(choice.off) : null);

  function toggle(choice: GroupChoice): void {
    if (offOf(choice) !== null) return;
    const next = withGroup(ask, choice, choice.group === null);
    if (next) onchange(next);
  }

  /** A period of a date: another one, or the one it has again, which groups it as it is where the line allows. */
  function per(choice: GroupChoice, chosen: Period): void {
    const next = withPeriod(ask, choice, choice.group?.per === chosen ? null : chosen);
    if (next) onchange(next);
  }

  /** The periods finer than the line allows, as the list says them under a date. */
  function finerSaid(choice: GroupChoice): string | null {
    const finer = (choice.periods ?? []).filter((one) => !one.allowed).map((one) => perSaid(one.per));
    if (finer.length === 0) return null;
    return finer.length === 1 ? t('query.source.per.finerOne', { a: finer[0] ?? '' }) : t('query.source.per.finerTwo', { a: finer[0] ?? '', b: finer[1] ?? '' });
  }

  /** Under the list, for a User who sees it only in totals: what their line lets them group by, and nothing else. */
  const note = $derived.by(() => {
    if (!line) return null;
    const period = line.periods?.[0];
    const values = { name, count: line.groupBy.length, per: period ? perSaid(period.per) : '' };
    return period
      ? tParts('query.source.group.notePeriod', values, { by: line.by, field: period.field })
      : tParts('query.source.group.note', values, { by: line.by });
  });
</script>

{#each groups as group, index (group.field)}
  {@const fieldLine = lines.find((one) => one.field === group.field && !group.per)}
  {@const choice = choices.find((one) => one.field === group.field)}
  {#if index > 0}<span class="sep">,</span>{/if}
  {#if group.per && choice}
    <span class="g">
      {@render word(group.field)}
      {#if editable}
        <SourcePick label={t('query.source.per.of', { field: group.field, per: perSaid(group.per) })} width={260}>
          {#snippet trigger()}<span>{perSaid(group.per ?? 'day')}</span><span class="caret"><Icon name="caret-down" /></span>{/snippet}
          {#snippet children(close)}
            {#each choice.periods ?? [] as one (one.per)}
              <button
                type="button"
                role="menuitemradio"
                aria-checked={group.per === one.per}
                aria-disabled={!one.allowed}
                tabindex="-1"
                class:on={group.per === one.per}
                class:off={!one.allowed}
                title={one.allowed ? undefined : t('query.source.per.finer', { field: group.field, per: perSaid(choice.finest ?? 'day') })}
                onclick={() => {
                  if (!one.allowed) return;
                  close();
                  if (group.per !== one.per) per(choice, one.per);
                }}><Icon name="calendar-blank" /><span>{perSaid(one.per)}</span>{#if group.per === one.per}<Icon name="check" />{/if}</button
              >
            {/each}
          {/snippet}
        </SourcePick>
      {:else}
        <span class="per">{perSaid(group.per)}</span>
      {/if}
      <span class="as">{t('query.source.as', { name: groupName(group) })}</span>
    </span>
  {:else if fieldLine?.personal && source}
    {@const before = lowered(group.field)}
    <span class="pd"
      ><Icon name="fingerprint-simple" />{@render word(group.field)}<SourceForm
        line={fieldLine}
        choices={formChoices(fieldLine, source)}
        readonly={!editable}
        onchoose={(form) => onform(group.field, form)}
        onleave={editable && choice ? () => toggle(choice) : undefined}
        leaveOff={last ? t('query.source.group.last') : null}
      />{#if before && before !== fieldLine.asked}<span class="lowered">{t('query.source.lowered', { form: formSaid(before) })}</span>{/if}</span
    >
  {:else}
    <span class="g">
      {#if choice?.personal}<Icon name="fingerprint-simple" />{/if}{@render word(group.field)}{#if group.as}<span class="as">{t('query.source.as', { name: group.as })}</span>{/if}
    </span>
  {/if}
{/each}
{#if editable}
  <SourcePick kind="more" label={t(line ? 'query.source.group.moreLine' : 'query.source.group.more')} width={400}>
    {#snippet trigger()}<Icon name="plus" />{t('query.source.fields.word')}<span class="caret"><Icon name="caret-down" /></span>{/snippet}
    {#snippet children()}
      <p class="head">{t(line ? 'query.source.group.head' : 'query.source.group.headRows')}</p>
      <div class="list">
        {#each choices as choice (choice.field)}
          {@const reason = offOf(choice)}
          <button
            type="button"
            role="menuitemcheckbox"
            aria-checked={choice.group !== null}
            aria-disabled={reason !== null}
            tabindex="-1"
            class:on={choice.group !== null}
            class:off={choice.group === null && choice.off !== null}
            title={reason ?? undefined}
            onclick={() => toggle(choice)}
          >
            <Icon name={iconOf(choice)} /><span class="name">{choice.field}</span>{#if choice.group}<Icon name="check" />{/if}
            <span class="hint">{choice.off ? notAllowedSaid(choice.off) : (choice.type ?? '')}</span>
          </button>
          {#if choice.group && choice.periods}
            {@const finer = finerSaid(choice)}
            <div class="periods" role="radiogroup" aria-label={t('query.source.per.label', { field: choice.field })}>
              <span class="segs">
                {#each choice.periods as one (one.per)}
                  <button
                    type="button"
                    role="radio"
                    class="seg"
                    class:on={choice.group.per === one.per}
                    aria-checked={choice.group.per === one.per}
                    disabled={!one.allowed}
                    title={!one.allowed
                      ? t('query.source.per.finer', { field: choice.field, per: perSaid(choice.finest ?? 'day') })
                      : choice.group.per === one.per && choice.finest === null
                        ? t('query.source.per.again', { field: choice.field })
                        : undefined}
                    onclick={() => per(choice, one.per)}>{perSaid(one.per)}</button
                  >
                {/each}
              </span>
              {#if finer}<span class="hint">{finer}</span>{/if}
            </div>
          {/if}
        {/each}
      </div>
      {#if note}
        <p class="note">{#each note as part, index (index)}{#if 'name' in part}<span class="ref">{part.name}</span>{:else}{part.text}{/if}{/each}</p>
      {/if}
    {/snippet}
  </SourcePick>
{/if}

<style>
  .sep { color: var(--text-muted); margin-right: 7px; }
  .g, .pd { display: inline-flex; align-items: center; white-space: nowrap; }
  .pd { gap: 4px; }
  .g > :global(.icon), .pd > :global(.icon) { color: var(--text-secondary); font-size: 13px; margin-right: 4px; }
  .pd > :global(.icon) { margin-right: 0; }
  .as { font: var(--text-meta) var(--font-family); color: var(--text-secondary); margin: 0 6px; }
  .per { font: var(--text-small) var(--font-family); color: var(--text-secondary); margin-left: 6px; }
  .lowered { font: var(--text-meta) var(--font-family); color: var(--text-muted); margin-left: 4px; }
  .head { margin: 0; padding: 8px 8px 6px; font: var(--text-meta) var(--font-family); color: var(--text-muted); }
  .list { max-height: 340px; overflow-y: auto; }
  button[role^='menuitem'] { all: unset; box-sizing: border-box; display: flex; align-items: center; gap: 8px; width: 100%; padding: 6px 8px; border-radius: var(--radius-sm);
    font: var(--text-small) var(--font-family); color: var(--text-primary); cursor: pointer; }
  button[role^='menuitem']:hover:not([aria-disabled='true']), button[role^='menuitem']:focus-visible { background: var(--tint-hover); }
  button[role^='menuitem']:focus-visible { outline: 2px solid var(--text-secondary); outline-offset: -2px; }
  button[role^='menuitem'][aria-disabled='true'] { cursor: not-allowed; }
  button[role^='menuitem'].on { font-weight: var(--weight-medium); }
  button[role^='menuitem'].off { color: var(--text-muted); }
  button[role^='menuitem'] :global(.icon) { font-size: 12px; color: var(--text-secondary); }
  button[role^='menuitem'].off :global(.icon) { color: var(--text-muted); }
  .name { font: 12.5px var(--font-mono); }
  .hint { margin-left: auto; padding-left: 14px; font: var(--text-meta) var(--font-family); font-weight: var(--weight-regular); color: var(--text-muted); text-align: right; }
  /* The period of a date, under it in the list (DEC-SR-58) */
  .periods { display: flex; align-items: center; gap: 8px; padding: 0 8px 6px 28px; }
  .segs { display: inline-flex; flex: none; gap: 2px; padding: 2px; border-radius: var(--radius-pill); background: var(--tint-hover); }
  .seg { border: 0; padding: 3px 10px; border-radius: var(--radius-pill); background: none; font: var(--text-meta) var(--font-family); color: var(--text-secondary); cursor: pointer; white-space: nowrap; }
  .seg.on { background: var(--surface-solid); color: var(--text-primary); font-weight: var(--weight-medium); }
  .seg:hover:not(:disabled):not(.on) { color: var(--text-primary); }
  .seg:focus-visible { outline: 2px solid var(--text-secondary); outline-offset: 1px; }
  .seg:disabled { cursor: not-allowed; opacity: 0.5; }
  .periods .hint { flex: 1; min-width: 0; margin-left: 0; padding-left: 0; white-space: normal; line-height: 1.35; text-align: left; }
  .note { margin: 4px 0 0; padding: 8px 8px 4px; border-top: 1px solid var(--tint-hover); font: var(--text-meta) var(--font-family); line-height: 1.5; color: var(--text-secondary); }
  .ref { font-family: var(--font-mono); font-size: 11.5px; color: var(--text-primary); }
</style>
