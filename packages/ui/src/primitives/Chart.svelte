<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { CHART_TOKENS, chartTheme, type ChartTokens } from '../foundations/chartTheme.js';
  import { token } from '../foundations/tokens.js';
  import type { BrushEndEvent, BrushSelectedEvent, ChartElementEvent, ChartInstance, ChartOption, DataZoomEvent } from './echarts.js';

  /**
   * A chart drawn with Apache ECharts (DEC-PF-35, DEC-UX-417), as SVG, in the theme made from the tokens (DEC-UX-418). It
   * is as wide as its frame and drawn again when its frame changes size (DEC-UX-424); its height is the chart's own. It
   * takes the theme of the page, and when the page turns light or dark, the chart turns with it. ECharts' own behaviour is
   * the default: its tooltip on hover, its brush, its zoom (DEC-UX-424). A screen reader reads the description, in words;
   * the parts of the chart take no keyboard focus, as the keyboard path to them is the Row filter (DEC-UX-424). ECharts
   * loads with the first chart shown, not with the page (OP-PF-22 (2)).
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
    /** The chart is drawn, with its first option. */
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

  onMount(() => {
    let shown = true;
    let drawn: ChartInstance | undefined;
    const sized = new ResizeObserver(() => drawn?.resize());
    // The page turns light or dark by `data-theme` on its root (DEC-UX-172); its tokens follow, and the chart with them.
    const themed = new MutationObserver(() => drawn?.setTheme(themeOfPage()));
    void import('./echarts.js').then(({ init }) => {
      if (!shown) {
        return;
      }
      drawn = init(host, themeOfPage(), { renderer: 'svg' });
      drawn.on('click', (event) => onclick?.(event));
      drawn.on('mouseover', (event) => onmouseover?.(event));
      drawn.on('mouseout', (event) => onmouseout?.(event));
      drawn.on('brushselected', (event) => onbrushselected?.(event as BrushSelectedEvent));
      drawn.on('brushend', (event) => onbrushend?.(event as BrushEndEvent));
      drawn.on('datazoom', (event) => ondatazoom?.(event as DataZoomEvent));
      sized.observe(host);
      themed.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
      chart = drawn;
    });
    return () => {
      shown = false;
      sized.disconnect();
      themed.disconnect();
      drawn?.dispose();
      chart = undefined;
    };
  });

  $effect(() => {
    if (!chart) {
      return;
    }
    chart.setOption({ ...option, ...(still ? { animation: false } : {}), aria: { enabled: true, label: { description } } });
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
</style>
