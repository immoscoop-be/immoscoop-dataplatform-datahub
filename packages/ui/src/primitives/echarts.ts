// Apache ECharts for the interactive charts of the web app (DEC-PF-35): only the parts they use, imported from
// `echarts/core` and registered once, when this module first loads (OP-PF-22 (2)). Only the chart (Chart.svelte) imports
// it, and only when it is shown, so that ECharts loads only on the screens that show a chart; a chart that needs another
// part adds it here. Drawn as SVG (OP-PF-22 (3)): in the page, and in Node with `ssr: true` and `renderToSVGString()`.
import type { BarSeriesOption, LineSeriesOption } from 'echarts/charts';
import { BarChart, LineChart } from 'echarts/charts';
import type {
  AriaComponentOption,
  BrushComponentOption,
  DataZoomComponentOption,
  GridComponentOption,
  MarkAreaComponentOption,
  MarkLineComponentOption,
  MarkPointComponentOption,
  ToolboxComponentOption,
  TooltipComponentOption,
} from 'echarts/components';
import {
  AriaComponent,
  BrushComponent,
  DataZoomComponent,
  GridComponent,
  MarkAreaComponent,
  MarkLineComponent,
  MarkPointComponent,
  ToolboxComponent,
  TooltipComponent,
} from 'echarts/components';
import type { ComposeOption, ECElementEvent, EChartsType } from 'echarts/core';
import { init, use } from 'echarts/core';
import { SVGRenderer } from 'echarts/renderers';

// A brush adds the toolbox of ECharts to the option of its chart, so the toolbox is registered with it; the theme keeps
// it hidden (chartTheme).
use([
  LineChart,
  BarChart,
  GridComponent,
  TooltipComponent,
  DataZoomComponent,
  BrushComponent,
  ToolboxComponent,
  MarkLineComponent,
  MarkAreaComponent,
  MarkPointComponent,
  AriaComponent,
  SVGRenderer,
]);

export { init };

/** What a chart draws: the option of ECharts, with the parts registered here. */
export type ChartOption = ComposeOption<
  | LineSeriesOption
  | BarSeriesOption
  | GridComponentOption
  | TooltipComponentOption
  | DataZoomComponentOption
  | BrushComponentOption
  | ToolboxComponentOption
  | MarkLineComponentOption
  | MarkAreaComponentOption
  | MarkPointComponentOption
  | AriaComponentOption
>;

/** A chart that is drawn, to act on it beyond its option, such as `dispatchAction` for a brush or a zoom. */
export type ChartInstance = EChartsType;

/** A part of a chart clicked, pointed at or left: its series, its data and its value. */
export type ChartElementEvent = ECElementEvent;

/** An area of a brush: its kind and its range in the values of its axes (`coordRange`), or in pixels (`range`). */
export interface BrushArea {
  readonly brushType: 'lineX' | 'lineY' | 'rect' | 'polygon';
  readonly coordRange?: readonly number[] | readonly (readonly number[])[];
  readonly range?: readonly number[] | readonly (readonly number[])[];
  readonly xAxisIndex?: number;
  readonly yAxisIndex?: number;
}

/** A brush let go: the areas it holds. */
export interface BrushEndEvent {
  readonly type: string;
  readonly areas: readonly BrushArea[];
}

/** What the brush holds and selects, told whenever the chart is drawn, also while it is dragged. */
export interface BrushSelectedEvent {
  readonly type: string;
  readonly batch: readonly {
    readonly areas: readonly BrushArea[];
    readonly selected: readonly { readonly seriesId?: string; readonly seriesIndex: number; readonly dataIndex: readonly number[] }[];
  }[];
}

/** A zoom moved: its window in percent of the axis, or in its values, itself or per zoom in `batch`. */
export interface DataZoomWindow {
  readonly dataZoomId?: string;
  readonly start?: number;
  readonly end?: number;
  readonly startValue?: number;
  readonly endValue?: number;
}

export interface DataZoomEvent extends DataZoomWindow {
  readonly type: string;
  readonly batch?: readonly DataZoomWindow[];
}
