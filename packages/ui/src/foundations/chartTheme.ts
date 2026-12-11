// The theme of the charts drawn with ECharts, made from the tokens (DEC-UX-418): a chart takes its colours and its font
// from the same tokens as the page around it, light or dark as the page is. Every value comes from docs/design/tokens.css
// (DEC-PF-28); what the theme leaves out stays as ECharts has it, as its own behaviour is the default (DEC-UX-417).
// Pure: it takes the values of the tokens it names, so that the page gives those of its theme as they are on screen
// (Chart.svelte) and a test those of tokens.css. It follows themeOf of the prototype (docs/design/screens/edav2-volume.js).

/** The tokens a chart is drawn with, by their names in docs/design/tokens.css. */
export const CHART_TOKENS = [
  '--font-family',
  '--text-small',
  '--text-meta',
  '--weight-regular',
  '--radius-chip',
  '--col-olive',
  '--text-primary',
  '--text-secondary',
  '--text-muted',
  '--tint-hover',
  '--tint-active',
  '--surface-solid',
] as const;

export type ChartToken = (typeof CHART_TOKENS)[number];

/** The value of each token a chart is drawn with, as the page has it in one theme. */
export type ChartTokens = Readonly<Record<ChartToken, string>>;

/** A token in pixels, such as `11px`, as the number ECharts takes. */
function pixels(tokens: ChartTokens, name: ChartToken): number {
  const value = tokens[name].trim();
  if (!/^-?\d+(\.\d+)?px$/.test(value)) {
    throw new Error(`${name} is not in pixels: "${value}"`);
  }
  return Number.parseFloat(value);
}

/** A weight of the font, such as `400`, as the number ECharts takes. */
function weight(tokens: ChartTokens, name: ChartToken): number {
  const value = tokens[name].trim();
  if (!/^\d+$/.test(value)) {
    throw new Error(`${name} is not a weight: "${value}"`);
  }
  return Number(value);
}

/**
 * A colour at an opacity, as `rgba()`: ECharts reads no `color-mix()`. A colour token is a hex colour, or `rgb()` or
 * `rgba()`, whose own opacity gives way to this one.
 */
export function withOpacity(colour: string, opacity: number): string {
  const value = colour.trim();
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(value)?.[1];
  if (hex) {
    const full = hex.length === 3 ? [...hex].map((digit) => digit + digit).join('') : hex;
    const [red, green, blue] = [0, 2, 4].map((at) => Number.parseInt(full.slice(at, at + 2), 16));
    return `rgba(${red}, ${green}, ${blue}, ${opacity})`;
  }
  const rgb = /^rgba?\(\s*(\d+)\s*,?\s*(\d+)\s*,?\s*(\d+)/i.exec(value);
  if (rgb) {
    return `rgba(${rgb[1]}, ${rgb[2]}, ${rgb[3]}, ${opacity})`;
  }
  throw new Error(`Not a colour that can be given an opacity: "${colour}"`);
}

/**
 * The ECharts theme of one theme of the page, from its tokens: the series in olive, the words in the font of the page,
 * the title of a part of a chart, such as the lane of Notes, in its secondary words at the size of a meta line, the axes
 * and grid lines in its tints, the labels muted, the tooltip on the reading surface, and the zoom chart and the
 * brush in the colours of the prototypes. A brush adds the toolbox of ECharts to a chart, which stays hidden: a click or a
 * drag on the chart selects (DEC-UX-424).
 */
export function chartTheme(tokens: ChartTokens) {
  const font = tokens['--font-family'];
  const meta = pixels(tokens, '--text-meta');
  const series = tokens['--col-olive'];
  const text = tokens['--text-primary'];
  const secondary = tokens['--text-secondary'];
  const muted = tokens['--text-muted'];
  const grid = tokens['--tint-hover'];
  const axis = tokens['--tint-active'];
  const paper = tokens['--surface-solid'];
  /** An axis the data lies along, of time or of categories: its line and ticks, no grid lines. */
  const along = () => ({
    axisLine: { lineStyle: { color: axis } },
    axisTick: { lineStyle: { color: axis } },
    axisLabel: { color: muted, fontSize: meta },
    splitLine: { show: false },
  });
  /** An axis of values: no line or ticks, its grid lines. */
  const values = () => ({
    axisLine: { show: false },
    axisTick: { show: false },
    axisLabel: { color: muted, fontSize: meta },
    splitLine: { lineStyle: { color: grid } },
  });
  return {
    color: [series],
    backgroundColor: 'transparent',
    textStyle: { fontFamily: font, color: text },
    title: { textStyle: { fontFamily: font, fontSize: meta, fontWeight: weight(tokens, '--weight-regular'), color: secondary } },
    timeAxis: along(),
    categoryAxis: along(),
    valueAxis: values(),
    logAxis: values(),
    axisPointer: { lineStyle: { color: muted, width: 1 } },
    tooltip: {
      backgroundColor: paper,
      borderColor: axis,
      borderRadius: pixels(tokens, '--radius-chip'),
      textStyle: { fontFamily: font, color: text, fontSize: pixels(tokens, '--text-small') },
      axisPointer: { lineStyle: { color: muted, width: 1 } },
    },
    dataZoom: {
      backgroundColor: 'transparent',
      borderColor: axis,
      fillerColor: withOpacity(text, 0.06),
      handleStyle: { color: paper, borderColor: secondary },
      moveHandleStyle: { color: axis },
      dataBackground: { lineStyle: { color: series, width: 1, opacity: 0.55 }, areaStyle: { color: series, opacity: 0.2 } },
      selectedDataBackground: { lineStyle: { color: series, width: 1, opacity: 0.9 }, areaStyle: { color: series, opacity: 0.38 } },
      textStyle: { color: muted, fontSize: meta },
      brushSelect: false,
    },
    brush: {
      brushStyle: { color: withOpacity(text, 0.07), borderColor: secondary, borderWidth: 1 },
      outOfBrush: { colorAlpha: 0.45 },
    },
    toolbox: { show: false },
  };
}

export type ChartTheme = ReturnType<typeof chartTheme>;
