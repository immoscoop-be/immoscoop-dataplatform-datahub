<script lang="ts">
  import type { VolumeResult } from '@datahub/contracts/eda';
  import { currentLanguage, t } from '@datahub/ui/foundations/texts.svelte.js';
  import { type BlockDays, niceTicks, number, periodDay, volumeBlocks } from '../lib/eda.js';

  /**
   * The volume of a date over its whole history, drawn per block of 7, 14, 21 or 28 days from a Monday as chosen on the
   * chart (FR-ED-09, DEC-ED-23): the sum of the field that adds up on top when there is one, the rows under it; a block
   * with a period without rows hatched, the current one, not complete yet, dotted; on hover a guide line and a dot on
   * each line at the block, with its first day and its numbers written beside it. A block with a period without rows is
   * a finding: a click on it, or Enter, gives its first period without rows to whoever offers to open it in Query
   * (DEC-ED-45). An illustration drawn for the EDA (DEC-UX-325), never larger than drawn (DEC-UX-332).
   */
  let {
    result,
    days,
    field,
    onfinding,
  }: {
    result: VolumeResult;
    days: BlockDays;
    /** The date it counts by. */
    field: string;
    /** A period without rows chosen on the chart: its first day, and where it was chosen on the screen. */
    onfinding?: (start: string, at: { x: number; y: number }) => void;
  } = $props();

  const language = $derived(currentLanguage());
  const blocks = $derived(volumeBlocks(result, days));
  const measured = $derived(result.measure !== null && result.periods.some((period) => period.sum !== null));

  const LEFT = 40;
  const RIGHT = 508;
  const xOf = (index: number) => LEFT + (blocks.length > 1 ? (index * (RIGHT - LEFT)) / (blocks.length - 1) : (RIGHT - LEFT) / 2);
  const step = $derived(blocks.length > 1 ? (RIGHT - LEFT) / (blocks.length - 1) : RIGHT - LEFT);

  type Panel = { kind: 'sum' | 'rows'; top: number; bottom: number; ticks: number[]; label: string };
  const panels: Panel[] = $derived.by(() => {
    const rowsMax = Math.max(0, ...blocks.map((block) => block.rows));
    const rowsLabel = t('eda.volume.chart.rows', { days });
    if (!measured) {
      return [{ kind: 'rows', top: 22, bottom: 196, ticks: niceTicks(rowsMax, 4), label: rowsLabel }];
    }
    const sumMax = Math.max(0, ...blocks.map((block) => block.sum ?? 0));
    return [
      { kind: 'sum', top: 22, bottom: 132, ticks: niceTicks(sumMax, 3), label: t('eda.volume.chart.sum', { days, measure: result.measure ?? '' }) },
      { kind: 'rows', top: 164.8, bottom: 196, ticks: [0, rowsMax], label: rowsLabel },
    ];
  });
  const valueOf = (panel: Panel, block: (typeof blocks)[number]) => (panel.kind === 'sum' ? (block.sum ?? 0) : block.rows);
  const yOf = (panel: Panel, value: number) => {
    const max = panel.ticks.at(-1) ?? 0;
    return max > 0 ? panel.bottom - (value / max) * (panel.bottom - panel.top) : panel.bottom;
  };

  /** The lines of a panel, broken at every empty block and stopping before the current one. */
  function linesOf(panel: Panel): string[] {
    const lines: string[] = [];
    let points: string[] = [];
    blocks.forEach((block, index) => {
      if (block.empty || block.current) {
        if (points.length > 0) lines.push(points.join(' '));
        points = [];
        return;
      }
      points.push(`${xOf(index).toFixed(1)},${yOf(panel, valueOf(panel, block)).toFixed(1)}`);
    });
    if (points.length > 0) lines.push(points.join(' '));
    return lines;
  }

  /**
   * Where each year starts, under the chart. The year the data starts in is named at its start only when the next year
   * lies far enough on, so that the two never print over each other.
   */
  const years = $derived.by(() => {
    const starts = blocks.flatMap((block, index) => (index === 0 || block.start.slice(0, 4) !== blocks[index - 1]?.start.slice(0, 4) ? [{ index, year: block.start.slice(0, 4) }] : []));
    const [first, next] = starts;
    return first && next && xOf(next.index) - xOf(first.index) < 28 ? starts.slice(1) : starts;
  });
  const empties = $derived(blocks.flatMap((block, index) => (block.empty ? [{ block, index }] : [])));
  const currentAt = $derived(blocks.findIndex((block) => block.current));

  /** The block under the pointer, if any. */
  let at = $state<number | null>(null);
  const pointed = $derived.by(() => {
    const block = at === null ? undefined : blocks[at];
    return at !== null && block ? { block, index: at } : null;
  });
  /** The first period without rows in a block. */
  const emptyIn = (block: (typeof blocks)[number]) => {
    const from = Date.parse(`${block.start}T00:00:00Z`);
    return result.empty.map((start) => start.slice(0, 10)).find((start) => Date.parse(`${start}T00:00:00Z`) >= from && Date.parse(`${start}T00:00:00Z`) < from + days * 86_400_000) ?? block.start;
  };
  function find(block: (typeof blocks)[number], event: MouseEvent | KeyboardEvent): void {
    const target = event.currentTarget as SVGRectElement;
    const box = target.getBoundingClientRect();
    onfinding?.(emptyIn(block), { x: box.right, y: box.top });
  }
  const blockSaid = (block: (typeof blocks)[number]) =>
    t(measured ? 'eda.volume.chart.block.sum' : 'eda.volume.chart.block', { day: periodDay(block.start, language), rows: block.rows, sum: number(block.sum ?? 0, language), measure: result.measure ?? '' });
</script>

<svg class="chart" viewBox="0 0 520 214" role="img" aria-label={t('eda.volume.chart.label', { days, field })}>
  <defs>
    <pattern id="eda-volume-hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <line class="hatch-line" x1="0" y1="0" x2="0" y2="5" />
    </pattern>
  </defs>
  {#each empties as { block, index }, at (block.start)}
    <rect class="gap" x={xOf(index) - 6} y="10" width="12" height="186" rx="2" />
    <rect x={xOf(index) - 6} y="10" width="12" height="186" rx="2" fill="url(#eda-volume-hatch)" />
    {#if at < 3}<text class="gap-text" x={xOf(index) + 8} y={18 + at * 10}>{t('eda.volume.chart.gap', { day: periodDay(block.start, language) })}</text>{/if}
  {/each}
  {#each panels as panel (panel.kind)}
    <!-- One series needs no name: Drawn per above it says what it counts. Two name which is which. -->
    {#if panels.length > 1}<text class="panel-label" x={LEFT} y={panel.top - 10}>{panel.label}</text>{/if}
    {#each panel.ticks as tick (tick)}
      <line class="grid" x1={LEFT} y1={yOf(panel, tick)} x2={RIGHT} y2={yOf(panel, tick)} />
      <text class="tick" x="36" y={yOf(panel, tick) + 3} text-anchor="end">{number(tick, language)}</text>
    {/each}
    {#each linesOf(panel) as points (points)}
      <polyline class={panel.kind === 'sum' ? 'sum' : 'rows'} {points} />
    {/each}
    {#each empties as { index } (index)}
      <circle class="gap-dot" cx={xOf(index)} cy={panel.bottom} r="3" />
    {/each}
    {#if currentAt >= 0}
      {@const block = blocks[currentAt]}
      {#if block}
        {@const y = yOf(panel, valueOf(panel, block))}
        {@const before = blocks[currentAt - 1]}
        {#if before && !before.empty}<line class="current {panel.kind}" x1={xOf(currentAt - 1)} y1={yOf(panel, valueOf(panel, before))} x2={xOf(currentAt)} y2={y} />{/if}
        <circle class="current-dot {panel.kind}" cx={xOf(currentAt)} cy={y} r="2.6" />
        {#if panel.kind === panels[0]?.kind}<text class="tick current-label" x={RIGHT + 2} y={y - 8} text-anchor="end">{t('eda.volume.chart.current')}</text>{/if}
      {/if}
    {/if}
  {/each}
  {#each years as { index, year } (year)}
    <line class="grid" x1={xOf(index)} y1="196" x2={xOf(index)} y2="200" />
    <text class="tick year" x={xOf(index) + 3} y="209">{year}</text>
  {/each}
  {#if pointed}
    {@const { block, index } = pointed}
    {@const x = xOf(index)}
    <g class="pointed">
      <line class="guide" x1={x} y1="16" x2={x} y2="196" />
      {#each panels as panel (panel.kind)}
        <circle class="dot {panel.kind}" cx={x} cy={yOf(panel, valueOf(panel, block))} r="2.8" />
      {/each}
      <text class="said" x={x > (LEFT + RIGHT) / 2 ? x - 5 : x + 5} y="20" text-anchor={x > (LEFT + RIGHT) / 2 ? 'end' : 'start'}>{blockSaid(block)}</text>
    </g>
  {/if}
  {#each blocks as block, index (block.start)}
    <rect class="hover" x={xOf(index) - step / 2} y="10" width={step} height="190" role="presentation" onmouseenter={() => (at = index)} onmouseleave={() => at === index && (at = null)}>
      <title>{blockSaid(block)}</title>
    </rect>
  {/each}
  {#if onfinding}
    {#each empties as { block, index } (block.start)}
      <rect
        class="finding"
        x={xOf(index) - 6}
        y="10"
        width="12"
        height="186"
        rx="2"
        role="button"
        tabindex="0"
        aria-label={t('eda.finding.title', { unit: result.unit, day: periodDay(emptyIn(block), language) })}
        onclick={(event) => find(block, event)}
        onkeydown={(event) => (event.key === 'Enter' || event.key === ' ') && (event.preventDefault(), find(block, event))}
        onmouseenter={() => (at = index)}
        onmouseleave={() => at === index && (at = null)}
      />
    {/each}
  {/if}
</svg>

<style>
  /* Never larger than drawn, so that its words stay the size of the page (DEC-UX-332). */
  .chart { --sk-line: color-mix(in srgb, var(--text-muted) 45%, transparent); width: 100%; max-width: 520px; height: auto; display: block; margin-top: 4px; }
  .hatch-line { stroke: var(--signal-warn); stroke-width: 1.2; opacity: .5; }
  .gap { fill: color-mix(in srgb, var(--signal-warn) 18%, transparent); }
  .gap-text { font-size: 8px; font-weight: var(--weight-semibold); fill: var(--signal-warn); }
  .gap-dot { fill: var(--signal-warn); }
  /* The current period is named over the line it ends, so it keeps a rim of the card around it. */
  .current-label { paint-order: stroke; stroke: var(--surface-solid); stroke-width: 3px; stroke-linejoin: round; }
  .panel-label { font-size: 8.5px; font-weight: var(--weight-medium); fill: var(--text-secondary); }
  .grid { stroke: var(--sk-line); stroke-width: .5; }
  .tick { font-size: 7.5px; fill: var(--text-muted); }
  .year { font-size: 8px; }
  polyline { fill: none; }
  .sum { stroke: var(--col-teal); stroke-width: 1.3; }
  .rows { stroke: var(--col-slate); stroke-width: 1.2; }
  .current { stroke-dasharray: 2 2; }
  .current.sum { stroke: var(--col-teal); stroke-width: 1.3; }
  .current.rows { stroke: var(--col-slate); stroke-width: 1.2; }
  .current-dot { fill: none; stroke-width: 1.2; }
  .current-dot.sum { stroke: var(--col-teal); }
  .current-dot.rows { stroke: var(--col-slate); }
  .hover { fill: transparent; }
  /* A period without rows is a finding: a click offers it in Query (DEC-ED-45). */
  .finding { fill: transparent; cursor: pointer; }
  .finding:hover, .finding:focus-visible { stroke: var(--signal-warn); stroke-width: 1.5; outline: none; }
  .hover:hover { fill: color-mix(in srgb, var(--text-muted) 10%, transparent); }
  .pointed { pointer-events: none; }
  .guide { stroke: var(--text-secondary); stroke-width: .8; stroke-dasharray: 2 2; }
  .dot { fill: var(--surface-solid); stroke-width: 1.4; }
  .dot.sum { stroke: var(--col-teal); }
  .dot.rows { stroke: var(--col-slate); }
  .said { font-size: 8px; font-weight: var(--weight-medium); fill: var(--text-primary); paint-order: stroke; stroke: var(--surface-solid); stroke-width: 3px; stroke-linejoin: round; }
</style>
