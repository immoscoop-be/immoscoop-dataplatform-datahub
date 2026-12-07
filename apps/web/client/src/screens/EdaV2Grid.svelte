<script lang="ts">
  import { PROBES, type EdaField, type EdaView, type ProbeKey } from '@datahub/contracts/eda';
  import { kindOf } from '@datahub/contracts/model-types';
  import Icon from '@datahub/ui/foundations/Icon.svelte';
  import { t } from '@datahub/ui/foundations/texts.svelte.js';
  import { tick } from 'svelte';
  import { PROBE_TEXTS, STEP_TEXTS } from '../lib/eda.js';
  import { CELL_GROUPS, CELL_LOOK, type CellState, cellState, columnsOf, countsOf, groupOf, stepsOf } from '../lib/edaV2.js';

  /**
   * edaV2, the grid of the EDA of a Resource on its tab EDA (docs/design/screens/edav2-resource.html): a row per field
   * and a column per EDA-Probe that applies to at least one of them, grouped by EDA-Step; the field and its type stay on
   * the left, the head on top, and the names of the EDA-Probes are turned. A cell is its state as an icon, without a
   * background; one that applies is a link to its page. The legend above it filters on states, in three groups, each
   * with its count. Hovering a cell lights up that cell and the name of its EDA-Probe, and the other fields of its group.
   */
  let { view, mark, hrefOf }: { view: EdaView; /** The field whose row is marked, back from a cell of it. */ mark?: string; hrefOf: (probe: ProbeKey, field: string) => string } = $props();

  const LEVELS = { must: 'eda.level.must', should: 'eda.level.should', could: 'eda.level.could' } as const;
  const columns = $derived(columnsOf(view));
  const steps = $derived(stepsOf(columns));
  /** The first column of each EDA-Step, which has a line on its left. */
  const firsts = $derived(new Set(columns.filter((probe, index) => index === 0 || PROBES[columns[index - 1] as ProbeKey].step !== PROBES[probe].step)));
  const counts = $derived(countsOf(view));
  const states = $derived(new Map(columns.map((probe) => [probe, new Map(view.resource.fields.map((field) => [field.name, cellState(view, probe, field)] as const))] as const)));
  const stateAt = (probe: ProbeKey, field: string): CellState => states.get(probe)?.get(field) ?? 'na';

  let chosen = $state<CellState[]>([]);
  const toggle = (state: CellState) => (chosen = chosen.includes(state) ? chosen.filter((one) => one !== state) : [...chosen, state]);
  const rows = $derived(chosen.length === 0 ? view.resource.fields : view.resource.fields.filter((field) => columns.some((probe) => chosen.includes(stateAt(probe, field.name)))));

  /** The kind of a field, in words, beside its name. */
  function kindWord(field: EdaField): string {
    if (/^BOOL/i.test((field.dataType ?? '').trim())) return t('edaV2.kind.boolean');
    const kind = kindOf(field.dataType);
    return t(kind === 'date' ? 'edaV2.kind.date' : kind === 'number' ? 'edaV2.kind.number' : kind === 'text' ? 'edaV2.kind.text' : 'edaV2.kind.other');
  }

  // Hovering a cell: the cell, the name of its EDA-Probe, and the cells of its group.
  let lit = $state<{ probe: ProbeKey; fields: string[] } | null>(null);
  const isLit = (probe: ProbeKey, field: string) => lit !== null && lit.probe === probe && lit.fields.includes(field);
  function light(probe: ProbeKey, field: string): void {
    const group = groupOf(view, probe, field);
    lit = { probe, fields: group.length > 0 ? group : [field] };
  }

  function labelOf(probe: ProbeKey, field: string, state: CellState): string {
    const name = t(PROBE_TEXTS[probe]);
    if (state === 'na') return t('edaV2.cell.na', { probe: name, field });
    const others = groupOf(view, probe, field).filter((one) => one !== field);
    return `${t('edaV2.cell.label', { probe: name, field, state: t(CELL_LOOK[state].title) })}${others.length > 0 ? t('edaV2.cell.group', { fields: others.join(', ') }) : ''}`;
  }

  // Back from a cell, the row of its field is brought into view.
  let grid = $state<HTMLTableElement>();
  $effect(() => {
    const field = mark;
    if (!field || !grid) return;
    void tick().then(() => grid?.querySelector(`tr[data-field="${CSS.escape(field)}"]`)?.scrollIntoView({ block: 'nearest' }));
  });
</script>

<div class="legend" role="group" aria-label={t('edaV2.legend.label')}>
  {#each CELL_GROUPS as group (group.name)}
    <span class="group">
      <b>{t(group.name)}</b>
      {#each group.states as state (state)}
        <button type="button" class="chip" aria-pressed={chosen.includes(state)} title={t(CELL_LOOK[state].title)} disabled={counts[state] === 0 && !chosen.includes(state)} onclick={() => toggle(state)}>
          <span class="st st-{state}"><Icon name={CELL_LOOK[state].icon} /></span>{t(CELL_LOOK[state].text)}<span class="n">{counts[state]}</span>
        </button>
      {/each}
    </span>
  {/each}
  <span class="na"><span class="st st-na"><Icon name={CELL_LOOK.na.icon} /></span>{t('edaV2.state.na')}</span>
  {#if chosen.length > 0}<button type="button" class="clear" onclick={() => (chosen = [])}>{t('edaV2.legend.all')}</button>{/if}
</div>

<div class="wrap">
  <table class="grid" bind:this={grid} aria-label={t('edaV2.grid.label')} onpointerleave={() => (lit = null)}>
    <thead>
      <tr class="steps">
        <th class="fcol"></th>
        {#each steps as span, index (index)}<th colspan={span.count} title={t(STEP_TEXTS[span.step].name)}><span class="sn">{t(STEP_TEXTS[span.step].name)}</span></th>{/each}
      </tr>
      <tr class="probes">
        <th class="fcol"><span class="fk"><span>{t('edaV2.grid.field')}</span><span class="ftype">{t('edaV2.grid.type')}</span></span></th>
        {#each columns as probe (probe)}
          <th class:first={firsts.has(probe)} class:lit={lit?.probe === probe} title={t('edaV2.probe.title', { probe: t(PROBE_TEXTS[probe]), step: t(STEP_TEXTS[PROBES[probe].step].name), level: t(LEVELS[PROBES[probe].levels[view.resource.modelType ?? 'other'] ?? 'could']) })}>
            <span class="vt">{t(PROBE_TEXTS[probe])}</span>
          </th>
        {/each}
      </tr>
    </thead>
    <tbody>
      {#each rows as field (field.name)}
        <tr data-field={field.name} class:here={field.name === mark}>
          <th class="fcol" scope="row">
            <span class="fk">
              <span><code>{field.name}</code>{#if field.keyField}<span class="key"><Icon name="key" label={t('resource.role.keyField')} /></span>{/if}</span>
              <span class="ftype">{kindWord(field)}</span>
            </span>
          </th>
          {#each columns as probe (probe)}
            {@const state = stateAt(probe, field.name)}
            <td class:first={firsts.has(probe)} class:fade={chosen.length > 0 && !chosen.includes(state)} class:lit={isLit(probe, field.name)}>
              {#if state === 'na'}
                <span class="cell" title={labelOf(probe, field.name, state)}><span class="st st-na"><Icon name={CELL_LOOK.na.icon} /></span></span>
              {:else}
                <a
                  class="cell"
                  class:in-group={groupOf(view, probe, field.name).length > 0}
                  href={hrefOf(probe, field.name)}
                  aria-label={labelOf(probe, field.name, state)}
                  title={labelOf(probe, field.name, state)}
                  onpointerenter={() => light(probe, field.name)}
                  onfocus={() => light(probe, field.name)}><span class="st st-{state}"><Icon name={CELL_LOOK[state].icon} /></span></a
                >
              {/if}
            </td>
          {/each}
        </tr>
      {:else}
        <tr><th class="fcol"></th><td class="none" colspan={columns.length}>{t('edaV2.grid.none')}</td></tr>
      {/each}
    </tbody>
  </table>
</div>

<style>
  /* The legend above the grid, which filters on states. */
  .legend { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 18px; padding-bottom: 12px; }
  .group { display: inline-flex; flex-wrap: wrap; align-items: center; gap: 4px; }
  .group > b { font-size: var(--text-meta); font-weight: var(--weight-medium); color: var(--text-secondary); margin-right: 4px; }
  .chip { display: inline-flex; align-items: center; gap: 5px; font: inherit; font-size: var(--text-small); padding: 3px 10px 3px 8px; border: 0; border-radius: var(--radius-pill); background: none; color: var(--text-secondary); box-shadow: inset 0 0 0 1px var(--tint-active); cursor: pointer; }
  .chip:hover { background: var(--tint-hover); }
  .chip[aria-pressed='true'] { background: var(--text-primary); color: var(--surface-solid); box-shadow: none; }
  .chip[aria-pressed='true'] .st { color: inherit; }
  .chip .n { font-weight: var(--weight-medium); font-variant-numeric: tabular-nums; color: var(--text-primary); }
  .chip[aria-pressed='true'] .n { color: inherit; }
  .chip:disabled { opacity: 0.45; cursor: default; background: none; }
  .na { display: inline-flex; align-items: center; gap: 6px; font-size: var(--text-small); color: var(--text-muted); }
  .clear { font: inherit; font-size: var(--text-small); border: 0; background: none; color: var(--text-secondary); text-decoration: underline; text-underline-offset: 3px; cursor: pointer; padding: 3px 4px; }

  /* The grid: the field and its type stay on the left, its head on top; only the cells scroll. */
  .wrap { overflow: auto; max-height: calc(100vh - 300px); min-height: 260px; border-radius: var(--radius-md); box-shadow: inset 0 0 0 1px var(--tint-hover); background: var(--surface-solid); }
  .grid { width: max-content; border-collapse: separate; border-spacing: 0; font-size: var(--text-small); }
  .grid th, .grid td { padding: 0; border: 0; background: var(--surface-solid); }
  .grid thead th { position: sticky; z-index: 2; font-weight: 400; color: var(--text-secondary); }
  .grid thead tr.steps th { top: 0; height: 26px; font-size: var(--text-meta); font-weight: var(--weight-medium); color: var(--text-primary); text-align: left; padding: 0 10px; border-bottom: 1px solid var(--tint-hover); white-space: nowrap; }
  .grid thead tr.steps th + th { border-left: 1px solid var(--tint-active); }
  .grid thead tr.steps .sn { display: block; width: 0; min-width: 100%; overflow: hidden; text-overflow: ellipsis; }
  /* The names of the EDA-Probes are turned, read from the bottom up, so that a column is as narrow as its cell. */
  .grid thead tr.probes th { top: 26px; height: 132px; width: 44px; min-width: 44px; max-width: 44px; padding: 8px 0; vertical-align: bottom; text-align: center; font-size: var(--text-meta); line-height: 1.25; border-bottom: 1px solid var(--tint-active); }
  .grid thead tr.probes th .vt { display: inline-block; writing-mode: vertical-rl; transform: rotate(180deg); max-height: 120px; text-align: left; white-space: normal; }
  .grid thead tr.probes th.first { border-left: 1px solid var(--tint-active); }
  .grid thead tr.probes th.lit { color: var(--text-primary); background: color-mix(in srgb, var(--text-primary) 7%, var(--surface-solid)); }
  /* The field and its type are one column that stays on the left. */
  .grid .fcol { position: sticky; left: 0; z-index: 1; width: 250px; min-width: 250px; max-width: 250px; padding: 0 14px; text-align: left; box-shadow: 1px 0 0 var(--tint-active), 6px 0 8px -6px color-mix(in srgb, var(--text-primary) 18%, transparent); }
  .grid thead .fcol { z-index: 3; }
  .grid thead tr.probes th.fcol { text-align: left; vertical-align: bottom; padding-bottom: 8px; }
  .fk { display: flex; align-items: center; gap: 8px; }
  .fk > :first-child { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .ftype { flex: none; width: 70px; font-size: var(--text-meta); color: var(--text-muted); }
  .grid tbody th { height: 38px; font-weight: 400; border-bottom: 1px solid var(--tint-hover); }
  .grid tbody tr:last-child th, .grid tbody tr:last-child td { border-bottom: 0; }
  .grid tbody .fcol code { font-family: var(--font-mono, ui-monospace, monospace); font-size: 12.5px; color: var(--text-primary); }
  .key { color: var(--text-muted); font-size: 12px; margin-left: 5px; vertical-align: -1px; }
  .grid tbody tr:hover th { background: color-mix(in srgb, var(--text-primary) 4%, var(--surface-solid)); }
  .grid td { height: 38px; text-align: center; border-bottom: 1px solid var(--tint-hover); }
  .grid td.first { border-left: 1px solid var(--tint-active); }
  .grid td.lit { background: color-mix(in srgb, var(--text-primary) 7%, var(--surface-solid)); }
  .grid td.fade .cell { opacity: 0.22; }
  .grid td.none { height: 64px; text-align: left; padding-left: 14px; color: var(--text-muted); }
  /* Back from the page of a cell: the row of its field is marked. */
  .grid tbody tr.here th.fcol { background: color-mix(in srgb, var(--text-primary) 6%, var(--surface-solid)); box-shadow: inset 3px 0 0 var(--text-primary), 1px 0 0 var(--tint-active), 6px 0 8px -6px color-mix(in srgb, var(--text-primary) 18%, transparent); }

  /* A cell: its state as an icon, in the colour of its group, without a background. */
  .cell { display: inline-grid; place-items: center; width: 34px; height: 28px; border-radius: var(--radius-sm); color: inherit; font-size: 17px; text-decoration: none; }
  a.cell:focus-visible { outline: 2px solid var(--text-primary); outline-offset: 1px; }
  .cell.in-group { position: relative; }
  .cell.in-group::after { content: ''; position: absolute; right: 3px; bottom: 3px; width: 5px; height: 5px; border-radius: 50%; background: currentColor; opacity: 0.5; }
  .st { display: inline-flex; line-height: 1; }
  .st-na { color: color-mix(in srgb, var(--text-muted) 55%, transparent); font-size: 14px; }
  .st-open, .st-coming { color: color-mix(in srgb, var(--text-muted) 75%, transparent); }
  .st-needed, .st-toread { color: var(--signal-warn); }
  .st-notrun, .st-changed { color: var(--text-secondary); }
  .st-nothing { color: var(--text-muted); }
  .st-expected { color: var(--col-teal-ink); }
  .st-known { color: var(--col-slate); }
  .st-problem { color: var(--signal-urgent); }
</style>
