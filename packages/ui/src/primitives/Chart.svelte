<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { CHART_TOKENS, chartTheme, type ChartTokens } from '../foundations/chartTheme.js';
  import { currentLanguage } from '../foundations/texts.svelte.js';
  import { token } from '../foundations/tokens.js';
  import { standardTip } from './chartTip.js';
  import type { BrushEndEvent, BrushSelectedEvent, ChartElementEvent, ChartInstance, ChartOption, DataZoomEvent } from './echarts.js';

  /**
   * A chart drawn with Apache ECharts (DEC-PF-35, DEC-UX-417), as SVG, in the theme made from the tokens (DEC-UX-418). It
   * is as wide as its frame and drawn again when its frame changes size (DEC-UX-424); its height is the chart's own. It
   * takes the theme of the page, and when the page turns light or dark, the chart turns with it. ECharts' own behaviour is
   * the default: its tooltip on hover, its brush, its zoom (DEC-UX-424). A screen reader reads the description, in words;
   * the parts of the chart take no keyboard focus, as the keyboard path to them is the Row filter (DEC-UX-424). ECharts
   * loads with the first chart shown, not with the page (OP-PF-22 (2)).
   *
   * It speaks the language of the page: the words ECharts writes itself, such as the months on a time axis, are Dutch
   * or English, and as ECharts takes its language only when a chart starts, a change of language draws the chart anew
   * and tells `onready` again, with the new chart. Its tooltip writes no inline style, which the Content-Security-Policy
   * refuses (OP-PF-22): a formatter of the chart writes its content with `chartTip`, and a tooltip without one gets
   * `standardTip`; either is styled here, by class, and the tooltip is confined to the chart, which leaves out its arrow.
   *
   * A new option is merged into the chart, as ECharts merges: by `id`. Anything more, such as a brush or a zoom set from
   * outside, the parent does on the chart it gets with `onready`. `onbrushselected` is told whenever the chart is drawn;
   * a selection made by a drag ends with `onbrushend`. With Reduce motion, the chart draws without animation.
   */
  let {
    option,
    description,
    height,
    onready,
    onclick,
    onmouseover,
    onmouseout,
    onbrushselected,
    onbrushend,
    ondatazoom,
  }: {
    option: ChartOption;
    /** What the chart shows, in words, for a screen reader (`aria`). */
    description: string;
    /** In pixels. */
    height: number;
    /** The chart is drawn, with its first option; again when it is drawn anew in another language. */
    onready?: (chart: ChartInstance) => void;
    onclick?: (event: ChartElementEvent) => void;
    onmouseover?: (event: ChartElementEvent) => void;
    onmouseout?: (event: ChartElementEvent) => void;
    onbrushselected?: (event: BrushSelectedEvent) => void;
    onbrushend?: (event: BrushEndEvent) => void;
    ondatazoom?: (event: DataZoomEvent) => void;
  } = $props();

  let host: HTMLDivElement;
  let chart: ChartInstance | undefined = $state.raw();
  /** Whether `onready` was told. */
  let told = false;
  /** Reduce motion: nothing on the page moves, the chart neither. */
  const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  /** The ECharts theme of the page as it is now, read from its tokens. */
  const themeOfPage = () => chartTheme(Object.fromEntries(CHART_TOKENS.map((name) => [name, token(name)])) as ChartTokens);
  /** What the chart needs of ECharts, once it has loaded. */
  let echarts: Pick<typeof import('./echarts.js'), 'init' | 'localeOf'> | undefined = $state.raw();
  const language = $derived(currentLanguage());

  onMount(() => {
    let shown = true;
    const sized = new ResizeObserver(() => chart?.resize());
    // The page turns light or dark by `data-theme` on its root (DEC-UX-172); its tokens follow, and the chart with them.
    const themed = new MutationObserver(() => chart?.setTheme(themeOfPage()));
    void import('./echarts.js').then(({ init, localeOf }) => {
      if (!shown) {
        return;
      }
      sized.observe(host);
      themed.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
      echarts = { init, localeOf };
    });
    return () => {
      shown = false;
      sized.disconnect();
      themed.disconnect();
    };
  });

  // Drawn once ECharts has loaded, in the language of the page, and anew when the language changes.
  $effect(() => {
    if (!echarts) {
      return;
    }
    const locale = echarts.localeOf(language);
    const drawn = untrack(() => echarts?.init(host, themeOfPage(), { renderer: 'svg', locale }));
    if (!drawn) {
      return;
    }
    drawn.on('click', (event) => onclick?.(event));
    drawn.on('mouseover', (event) => onmouseover?.(event));
    drawn.on('mouseout', (event) => onmouseout?.(event));
    drawn.on('brushselected', (event) => onbrushselected?.(event as BrushSelectedEvent));
    drawn.on('brushend', (event) => onbrushend?.(event as BrushEndEvent));
    drawn.on('datazoom', (event) => ondatazoom?.(event as DataZoomEvent));
    told = false;
    chart = drawn;
    return () => {
      drawn.dispose();
      chart = undefined;
    };
  });

  /** Its tooltip confined to the chart, with the standard content of `standardTip` where it gives no formatter. */
  const tooltipOf = (tooltip: ChartOption['tooltip']): ChartOption['tooltip'] => {
    if (!tooltip || Array.isArray(tooltip)) {
      return tooltip;
    }
    const formatter = tooltip.formatter ?? ((params: unknown) => standardTip(params as Parameters<typeof standardTip>[0], language === 'nl' ? 'nl-BE' : 'en-GB'));
    return { confine: true, ...tooltip, formatter } as ChartOption['tooltip'];
  };

  $effect(() => {
    if (!chart) {
      return;
    }
    const tooltip = tooltipOf(option.tooltip);
    chart.setOption({ ...option, ...(tooltip ? { tooltip } : {}), ...(still ? { animation: false } : {}), aria: { enabled: true, label: { description } } });
    if (!told) {
      told = true;
      const drawn = chart;
      untrack(() => onready?.(drawn));
    }
  });
</script>

<div class="chart" style:height="{height}px" bind:this={host}></div>

<style>
  .chart { display: block; width: 100%; min-width: 0; }
  /* The content of its tooltip (chartTip): written by ECharts into the chart, so styled by class from here. */
  .chart :global(.dh-tip) { display: block; max-width: 300px; white-space: normal; line-height: 1.45; }
  .chart :global(.dh-tip-head) { font-weight: var(--weight-medium); }
  .chart :global(.dh-tip-note) { color: var(--text-secondary); }
  .chart :global(.dh-tip-line) { display: block; font-variant-numeric: tabular-nums; }
  .chart :global(.dh-tip-hint) { display: block; margin-top: 2px; color: var(--text-muted); font-size: var(--text-meta); }
  /* A Note that holds on what it points at: a dot in the colour of its type, as the Note Code chip has it (DEC-ED-116). */
  .chart :global(.dh-tip-dot) { display: inline-block; width: 8px; height: 8px; margin-right: 6px; border-radius: 50%; background: var(--text-secondary); }
  .chart :global(.dh-tip-dot.dh-tip-issue) { background: var(--signal-urgent); }
  .chart :global(.dh-tip-dot.dh-tip-gap) { background: var(--col-slate); }
  .chart :global(.dh-tip-code) { font-weight: var(--weight-medium); }
</style>
