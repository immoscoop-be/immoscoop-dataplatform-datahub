<script lang="ts">
  import type { GrantForm } from '@datahub/contracts/clearance';
  import type { AskProblem, FieldAsk, FilterCondition, FilterParameter, FilterProblem, SourceAsk } from '@datahub/contracts/source-cte';
  import RowFilter from '@datahub/ui/components/RowFilter.svelte';
  import RowFilterSentence from '@datahub/ui/components/RowFilterSentence.svelte';
  import type { At } from '@datahub/ui/components/SqlEditor.svelte';
  import Icon from '@datahub/ui/foundations/Icon.svelte';
  import { levelName } from '@datahub/ui/foundations/levels.js';
  import { t, tParts } from '@datahub/ui/foundations/texts.svelte.js';
  import type { QueryResource } from '../lib/query.js';
  import { fieldChoices, fieldLines, filterSaid, formChoices, formSaid, groupsAreFields, type ResourceSource, seenNow, summaryOf, withTicked } from '../lib/sources.js';
  import SourceAggregate from './SourceAggregate.svelte';
  import SourceFields from './SourceFields.svelte';
  import SourceForm from './SourceForm.svelte';
  import SourceGroups from './SourceGroups.svelte';
  import SourceMeasures from './SourceMeasures.svelte';

  /**
   * The line of one Resource at the top of the SQL (DEC-UX-443): the table in the gutter where a line number stands,
   * the fold arrow as a CTE has it, then its name, the name the SQL reads it by and in quiet words what it reads, with a
   * tag only for what decides who can run it. Unfolded, a slim list: its Fields as words, a personal one with its form
   * (DEC-UX-444) and the word field to tick or untick every field, its Filter as the Row filter (DEC-UX-445), and its
   * Aggregate (DEC-UX-448), rows or totals, changed where it stands: in totals its Group by and Measures, each with a
   * word at its end that opens what the User may add (DEC-UX-453). An error in it unfolds it and is said in one sentence
   * (DEC-UX-447). What the User gets of it is worked out here from their own Sight, on its Filter as it reads now: a
   * Parameter its value in the query, a day counted from today today's (DEC-SR-62). Such a condition shows as drawn, a
   * token without an arrow (DEC-UX-445); picking one is DEC-UX-463, not built.
   */
  let {
    ask,
    resource,
    parameters = [],
    source,
    collection,
    open,
    editable,
    removable,
    lowered,
    failed = false,
    ontoggle,
    onremove,
    onform,
    onfields,
    onrows,
    onchange,
    onexplain,
  }: {
    ask: SourceAsk;
    resource: QueryResource | undefined;
    /** The Parameters of the query, as it holds them now: the values of the Parameters in its Filter (DEC-SR-62). */
    parameters?: readonly FilterParameter[];
    /** What the User gets of it; undefined while it is read, null when they do not see it or it could not be read. */
    source: ResourceSource | null | undefined;
    collection: string;
    open: boolean;
    editable: boolean;
    removable: boolean;
    /** The form a field asked before the User lowered it while the query is open. */
    lowered: (field: string) => GrantForm | undefined;
    failed?: boolean;
    ontoggle: () => void;
    onremove: () => void;
    onform: (field: string, form: GrantForm) => void;
    /** Its fields as the User ticks them, or leaves one out: from then on their choice (FR-SR-80, DEC-SR-57). */
    onfields: (fields: FieldAsk[]) => void;
    onrows: (rows: FilterCondition[]) => void;
    /** Its Aggregate changed: rows or totals, its Group by or its Measures (DEC-UX-453). */
    onchange: (next: SourceAsk) => void;
    /** Shows the details of a field on a hover (DEC-UX-450); null hides them. */
    onexplain: (field: string | null, at?: At) => void;
  } = $props();

  const name = $derived(resource?.displayName ?? ask.name);
  /** The line as it reads now: what the User gets of it is worked out on this (DEC-SR-62). */
  const seen = $derived(source ? seenNow(ask, source, parameters) : null);
  const summary = $derived(source && seen ? summaryOf(seen, source, ask.rows.length) : null);
  const lines = $derived(source && seen && !ask.totals ? fieldLines(seen.ask, source) : []);
  /** A change of its Aggregate keeps its Filter as it is kept, its Parameters and days counted from today. */
  const changed = (next: SourceAsk) => onchange({ ...next, rows: ask.rows });
  /** An error in the line unfolds it (DEC-UX-447). */
  const shown = $derived(open || (summary?.errors.length ?? 0) > 0);
  /** After the switch to totals, while its Group by is still its fields: the SQL reads them as before (DEC-UX-453). */
  const switched = $derived(editable && groupsAreFields(ask) ? tParts('query.source.switched', { count: ask.fields.length }, { rows: t('query.source.word.rows') }) : null);

  const quiet = $derived.by(() => {
    if (!summary) return '';
    const what =
      summary.kind === 'totals'
        ? summary.measures === 0
          ? t('query.source.totals.grouped', { groups: summary.groups })
          : t('query.source.totals', { groups: summary.groups, measures: summary.measures })
        : t('query.source.rows', { fields: summary.fields, of: summary.of });
    return summary.filtered > 0 ? `${what} · ${t('query.source.filtered', { count: summary.filtered })}` : what;
  });
  const title = $derived(resource?.visible ? [name, collection, levelName(resource.level)].filter(Boolean).join(' · ') : name);

  function problemSaid(problem: AskProblem | FilterProblem): string {
    if (problem.problem === 'parameterGone' || problem.problem === 'parameterFunction' || problem.problem === 'parameterValue' || problem.problem === 'parameterList') {
      return filterSaid(problem.problem, problem.field, problem.parameter);
    }
    if (problem.problem === 'notADay') return filterSaid('notADay', problem.field, null);
    if (problem.problem === 'unknownField') return t('query.source.problem.unknownField', { field: problem.field, name });
    if (problem.problem === 'totals') return t('query.source.problem.totals', { name });
    if (problem.problem === 'name') return t('query.source.problem.name', { field: problem.name });
    return '';
  }

  // The Filter as it is filled in: kept once every condition is complete and the User stops typing (FR-SR-81).
  let conditions = $state<FilterCondition[]>([]);
  let complete = $state(true);
  let asked = '';
  $effect.pre(() => {
    const json = JSON.stringify(ask.rows);
    if (json === asked) return;
    asked = json;
    conditions = ask.rows.map((condition) => ({ ...condition, values: [...condition.values] }));
  });
  $effect(() => {
    const json = JSON.stringify(conditions);
    if (!complete || json === asked) return;
    const timer = setTimeout(() => {
      asked = json;
      onrows(JSON.parse(json) as FilterCondition[]);
    }, 700);
    return () => clearTimeout(timer);
  });

  /** Ticks or unticks a field, or leaves a personal one out (FR-SR-80); the last field stays. */
  function tickField(field: string, on: boolean): void {
    const next = source && seen ? withTicked(seen.ask, source, field, on) : null;
    if (next) onfields(next);
  }

  /** The details of a field on a hover, under its word (DEC-UX-450). */
  function hover(event: MouseEvent | FocusEvent, field: string): void {
    const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
    onexplain(field, { left: box.left, right: box.right, top: box.top, bottom: box.bottom });
  }
</script>

{#snippet word(field: string)}
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <span class="fw" tabindex="0" role="note" onmouseenter={(event) => hover(event, field)} onmouseleave={() => onexplain(null)} onfocus={(event) => hover(event, field)} onblur={() => onexplain(null)}
    >{field}</span
  >
{/snippet}

<div class="ln" class:open={shown} class:err={(summary?.errors.length ?? 0) > 0}>
  <span class="gut"><Icon name="table" /></span>
  <button type="button" class="fold" aria-expanded={shown} aria-label={t(shown ? 'query.source.fold' : 'query.source.unfold', { name })} onclick={ontoggle}><Icon name="caret-down" /></button>
  <div class="main">
    <div class="top">
      {#if resource && !resource.visible}
        <span class="name gone" title={t('query.source.notSeen', { name })}><Icon name="lock-simple" />{name}</span>
      {:else}
        <span class="name" {title}>{name}</span>
      {/if}
      <span class="cte" title={t('query.source.cte')}>{ask.name}</span>
      <span class="tags">
        {#if summary}
          <span class="tag plain">{quiet}</span>
          {#if summary.kind === 'totals' && summary.k !== null}<span class="tag"><Icon name="chart-bar" />{t('query.source.totalsTag', { k: summary.k })}</span>{/if}
          {#each summary.personal as one (one.field)}
            {#if one.short}
              <span class="tag warn"><Icon name="warning-fill" />{t('query.source.short', { field: one.field, form: formSaid(one.gets.form) })}</span>
            {:else}
              <span class="tag"><Icon name="fingerprint-simple" />{t('query.source.personal', { field: one.field, form: formSaid(one.asked) })}</span>
            {/if}
          {/each}
          {#if summary.errors.length > 0}<span class="tag err"><Icon name="warning-fill" />{t('query.source.error')}</span>{/if}
        {:else if source === null && resource?.visible}
          <span class="tag plain">{t('query.source.unread', { name })}</span>
        {/if}
      </span>
      {#if removable}
        <button type="button" class="remove" aria-label={t('query.source.remove', { name })} title={t('query.source.remove.hint')} onclick={onremove}><Icon name="x" /></button>
      {/if}
    </div>
    {#if shown && source && seen}
      <div class="body">
        {#if failed}<p class="said urgent" role="alert">{t('query.source.failed')}</p>{/if}
        {#each summary?.errors ?? [] as problem, index (index)}
          <p class="said urgent"><Icon name="warning-fill" />{problemSaid(problem)}</p>
        {/each}
        {#if ask.totals}
          <span class="l">{t('query.source.aggregate')}</span>
          <SourceAggregate ask={seen.ask} {source} {name} k={summary?.k ?? null} runs={summary?.runs ?? false} {editable} onchange={changed} />
          <span class="l">{t('query.source.groupBy')}</span>
          <div class="flow mono">
            <SourceGroups ask={seen.ask} {source} {name} {editable} {lowered} onchange={changed} {onform} {word} />
          </div>
          <span class="l">{t('query.source.measures')}</span>
          <div class="flow mono">
            <SourceMeasures ask={seen.ask} {source} {editable} onchange={changed} {word} />
          </div>
        {:else}
          <span class="l">{t('query.source.fields')}</span>
          <div class="flow mono">
            {#each lines as one, index (one.field)}
              {#if index > 0}<span class="sep">,</span>{/if}
              {#if one.personal}
                {@const before = lowered(one.field)}
                <span class="pd"
                  ><Icon name="fingerprint-simple" />{@render word(one.field)}<SourceForm
                    line={one}
                    choices={formChoices(one, source)}
                    readonly={!editable}
                    onchoose={(form) => onform(one.field, form)}
                    onleave={editable ? () => tickField(one.field, false) : undefined}
                    leaveOff={lines.length <= 1 ? t('query.source.fields.last') : null}
                  />{#if before && before !== one.asked}<span
                      class="lowered">{t('query.source.lowered', { form: formSaid(before) })}</span
                    >{/if}</span
                >
              {:else}
                {@render word(one.field)}
              {/if}
            {/each}
            {#if editable && seen}<SourceFields {name} choices={fieldChoices(seen.ask, source)} ontick={tickField} />{/if}
          </div>
        {/if}
        <span class="l">{t('query.source.filter')}</span>
        <div class="conds">
          {#if editable}
            <RowFilter bind:conditions bind:complete fields={source.fields} label={t('query.source.filter.label', { name })} empty={t('query.source.filter.empty')} />
          {:else if ask.rows.length > 0}
            <span class="sentence"><RowFilterSentence conditions={ask.rows} fields={source.fields} /></span>
          {:else}
            <span class="say">{t('query.source.filter.empty')}</span>
          {/if}
        </div>
        {#if !ask.totals}
          <span class="l">{t('query.source.aggregate')}</span>
          <SourceAggregate ask={seen.ask} {source} {name} k={null} runs={summary?.runs ?? false} {editable} onchange={changed} />
        {/if}
        {#if switched}
          <p class="note">
            <Icon name="arrow-u-up-left" /><span>{#each switched as part, index (index)}{#if 'name' in part}<b>{part.name}</b>{:else}{part.text}{/if}{/each}</span>
          </p>
        {/if}
      </div>
    {/if}
  </div>
</div>

<style>
  .ln { display: grid; grid-template-columns: 35px 22px minmax(0, 1fr); }
  .gut { display: flex; justify-content: center; padding-top: 6px; font-size: 13px; color: var(--text-muted); }
  .fold { all: unset; display: flex; justify-content: center; align-items: flex-start; padding-top: 7px; cursor: pointer; color: var(--text-muted); font-size: 11px; }
  .fold:hover { color: var(--text-primary); }
  .fold:focus-visible { outline: 2px solid var(--text-secondary); border-radius: var(--radius-sm); }
  .ln:not(.open) .fold :global(.icon) { transform: rotate(-90deg); }
  .main { margin: 1px 0 1px 10px; border-radius: var(--radius-md); background: color-mix(in srgb, var(--surface-solid) 82%, transparent); min-width: 0; }
  .ln.err .main { box-shadow: inset 0 0 0 1.5px color-mix(in srgb, var(--signal-urgent) 55%, transparent); }
  .top { display: flex; align-items: center; gap: 8px; padding: 0 2px 0 10px; height: 28px; white-space: nowrap; min-width: 0; }
  .name { flex: none; display: inline-flex; align-items: center; gap: 5px; font-size: var(--text-small); font-weight: var(--weight-medium); color: var(--text-primary); }
  .name.gone { color: var(--text-muted); font-weight: var(--weight-regular); }
  .cte { flex: none; font: var(--text-meta) var(--font-mono); color: var(--text-muted); padding: 1px 7px; border-radius: var(--radius-sm); background: var(--surface-sub); }
  .tags { display: flex; flex-wrap: nowrap; gap: 4px; flex: 1 1 auto; min-width: 0; overflow: hidden; }
  .tag { flex: none; display: inline-flex; align-items: center; gap: 3px; font-size: var(--text-meta); line-height: 1.5; color: var(--text-secondary); padding: 1px 9px; border-radius: var(--radius-pill);
    background: var(--surface-sub); white-space: nowrap; }
  .tag :global(.icon) { font-size: 12px; }
  .tag.plain { flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; display: inline-block; background: none; padding-left: 2px; color: var(--text-muted); }
  .tag.warn { color: var(--text-primary); background: color-mix(in srgb, var(--signal-warn) 22%, var(--surface-solid)); }
  .tag.warn :global(.icon) { color: var(--signal-warn); }
  .tag.err { color: var(--text-primary); background: color-mix(in srgb, var(--signal-urgent) 16%, var(--surface-solid)); }
  .tag.err :global(.icon) { color: var(--signal-urgent); }
  .remove { flex: none; margin-left: auto; width: 24px; height: 24px; border: 0; border-radius: 50%; background: none; color: var(--text-muted); display: inline-flex; align-items: center;
    justify-content: center; cursor: pointer; font-size: 12px; }
  .remove:hover { background: var(--tint-active); color: var(--text-primary); }
  .remove:focus-visible { outline: 2px solid var(--text-secondary); }
  .body { display: grid; grid-template-columns: 74px minmax(0, 1fr); gap: 0 10px; align-items: start; padding: 4px 10px 6px; border-top: 1px solid var(--tint-hover); }
  .l { padding-top: 6px; font-size: var(--text-meta); color: var(--text-muted); }
  .said { grid-column: 1 / -1; display: flex; align-items: flex-start; gap: 6px; margin: 4px 0; font-size: var(--text-small); line-height: 1.5; }
  .said.urgent { color: var(--signal-urgent); }
  .flow { display: flex; flex-wrap: wrap; align-items: center; min-height: 28px; min-width: 0; color: var(--text-primary); }
  .flow.mono { font: 12.5px var(--font-mono); }
  .fw { text-decoration: underline dotted color-mix(in srgb, currentColor 45%, transparent); text-decoration-thickness: 1.5px; text-underline-offset: 3px; cursor: help; }
  .fw:hover, .fw:focus-visible { text-decoration-color: currentColor; outline: 0; }
  .sep { color: var(--text-muted); margin-right: 7px; }
  .pd { display: inline-flex; align-items: center; gap: 4px; }
  .pd > :global(.icon) { color: var(--text-secondary); font-size: 13px; }
  .lowered { font: var(--text-meta) var(--font-family); color: var(--text-muted); margin-left: 4px; }
  .say { margin-left: 10px; font-size: var(--text-meta); color: var(--text-muted); }
  .note { grid-column: 1 / -1; display: flex; gap: 8px; align-items: flex-start; margin: 4px 0 2px; padding: 6px 10px; border-radius: var(--radius-md); background: var(--surface-sub);
    font-size: var(--text-meta); line-height: 1.5; color: var(--text-secondary); }
  .note > :global(.icon) { margin-top: 2px; color: var(--text-muted); }
  .note b { font-weight: var(--weight-medium); color: var(--text-primary); }
  .conds { min-width: 0; padding: 2px 0; font-size: var(--text-small); }
  .conds .say { margin-left: 0; line-height: 28px; }
  .sentence { display: block; line-height: 28px; color: var(--text-secondary); }
</style>
