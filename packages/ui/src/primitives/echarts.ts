// Apache ECharts for the interactive charts of the web app (DEC-PF-35): only the parts they use, imported from
// `echarts/core` and registered once, when this module first loads (OP-PF-22 (2)). Only the chart (Chart.svelte) imports
// it, and only when it is shown, so that ECharts loads only on the screens that show a chart; a chart that needs another
// part adds it here. Drawn as SVG (OP-PF-22 (3)): in the page, and in Node with `ssr: true` and `renderToSVGString()`.
// Its Dutch locale is registered here too, as `NL`: a chart is drawn in the language of the page (Chart.svelte).
// The types of the Dutch locale are declared beside this module, for every project that compiles it.
/// <reference path="./echarts-i18n.d.ts" />
import type { BarSeriesOption, CustomSeriesOption, LineSeriesOption, TreemapSeriesOption } from 'echarts/charts';
import { BarChart, CustomChart, LineChart, TreemapChart } from 'echarts/charts';
import type {
  AriaComponentOption,
  BrushComponentOption,
  DataZoomComponentOption,
  GridComponentOption,
  MarkAreaComponentOption,
  MarkLineComponentOption,
  MarkPointComponentOption,
  TitleComponentOption,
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
  TitleComponent,
  ToolboxComponent,
  TooltipComponent,
} from 'echarts/components';
import type { ComposeOption, ECElementEvent, EChartsType } from 'echarts/core';
import { init, registerLocale, use } from 'echarts/core';
// The Dutch words of ECharts, such as the months on a time axis and the days of the week (OP-PF-22); English is its own.
import localeNL from 'echarts/i18n/langNL-obj.js';
import { SVGRenderer } from 'echarts/renderers';
import type { Language } from '@datahub/contracts/messages';

// A brush adds the toolbox of ECharts to the option of its chart, so the toolbox is registered with it; the theme keeps
// it hidden (chartTheme). The custom series and the titles draw the lane of Notes over a chart (DEC-UX-420).
use([
  LineChart,
  BarChart,
  TreemapChart,
  CustomChart,
  GridComponent,
  TitleComponent,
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

registerLocale('NL', localeNL);

export { init };

/** The locale of ECharts for the language of the page: its own words, such as the months, in Dutch or in English. */
export const localeOf = (language: Language): 'NL' | 'EN' => (language === 'nl' ? 'NL' : 'EN');

/** What a chart draws: the option of ECharts, with the parts registered here. */
export type ChartOption = ComposeOption<
  | LineSeriesOption
  | BarSeriesOption
  | TreemapSeriesOption
  | CustomSeriesOption
  | GridComponentOption
  | TitleComponentOption
  | TooltipComponentOption
  | DataZoomComponentOption
  | BrushComponentOption
  | ToolboxComponentOption
  | MarkLineComponentOption
  | MarkAreaComponentOption
  | MarkPointComponentOption
  | AriaComponentOption
>;

/** What a custom series draws each of its items with, such as a Note in the lane of Notes (DEC-UX-420). */
export type { CustomSeriesRenderItemAPI, CustomSeriesRenderItemParams, CustomSeriesRenderItemReturn } from 'echarts';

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
