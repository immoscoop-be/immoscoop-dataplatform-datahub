import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CHART_TOKENS, chartTheme, type ChartTokens } from '../foundations/chartTheme.js';
import { tokenValues } from '../foundations/testing.js';
import { type ChartOption, init, localeOf } from './echarts.js';

// The charts drawn with ECharts, drawn in Node as SVG, as ECharts draws on a server (`ssr: true`, `renderToSVGString()`),
// rather than on a canvas in jsdom (OP-PF-22 (7)): the parts registered draw, in the theme of the tokens.

const themeOf = (theme: 'light' | 'dark') => {
  const values = tokenValues(theme);
  return chartTheme(Object.fromEntries(CHART_TOKENS.map((name) => [name, values[name] as string])) as ChartTokens);
};
const DAY = tokenValues('light');
const NIGHT = tokenValues('dark');
const at = (day: number) => Date.UTC(2026, 10, day);

/** Draws an option in a theme, 600 by 300, and gives the SVG and the option as ECharts holds it. */
function draw(option: ChartOption, theme: 'light' | 'dark' = 'light') {
  const chart = init(null, themeOf(theme), { renderer: 'svg', ssr: true, width: 600, height: 300 });
  chart.setOption({ animation: false, ...option });
  const drawn = { svg: chart.renderToSVGString(), held: chart.getOption() };
  chart.dispose();
  return drawn;
}

/**
 * A line over time with every part registered: tooltip, zoom, brush and marks, and over it a lane drawn by a custom
 * series with its title, as the lane of Notes (DEC-UX-420).
 */
const EVERY_PART: ChartOption = {
  aria: { enabled: true, label: { description: 'Rows a day' } },
  title: [{ text: 'Notes on a period', left: 40, top: 4 }],
  grid: [{ left: 40, right: 10, top: 80, bottom: 70 }, { left: 40, right: 10, top: 24, height: 30 }],
  xAxis: [{ type: 'time', gridIndex: 0 }, { type: 'time', gridIndex: 1, show: false }],
  yAxis: [{ type: 'value', gridIndex: 0 }, { type: 'value', gridIndex: 1, min: -0.5, max: 0.5, show: false }],
  tooltip: { trigger: 'axis' },
  dataZoom: [{ type: 'slider', xAxisIndex: [0, 1] }, { type: 'inside' }],
  brush: { xAxisIndex: 0, brushType: 'lineX', brushMode: 'single', toolbox: [] },
  series: [
    {
      id: 'rows',
      type: 'line',
      data: [[at(2), 31], [at(3), 38], [at(4), 104], [at(5), 36]],
      markLine: { data: [{ xAxis: at(4) }] },
      markArea: { data: [[{ xAxis: at(3) }, { xAxis: at(4) }]] },
      markPoint: { data: [{ name: 'most', type: 'max' }] },
    },
    {
      id: 'lane',
      type: 'custom',
      xAxisIndex: 1,
      yAxisIndex: 1,
      data: [[at(3), at(5), 0]],
      renderItem: (_params, api) => {
        const [x0, y] = api.coord([api.value(0), api.value(2)]) as number[];
        const [x1] = api.coord([api.value(1), api.value(2)]) as number[];
        return { type: 'rect', shape: { x: x0 ?? 0, y: (y ?? 0) - 5, width: (x1 ?? 0) - (x0 ?? 0), height: 10 } };
      },
    },
  ],
};

describe('drawing a chart with ECharts in Node (OP-PF-22)', () => {
  let errors: ReturnType<typeof vi.spyOn>;
  let warnings: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    errors = vi.spyOn(console, 'error');
    warnings = vi.spyOn(console, 'warn');
  });
  afterEach(() => vi.restoreAllMocks());

  it('draws every part it registers, none missing', () => {
    const { svg } = draw(EVERY_PART);
    expect(svg.startsWith('<svg')).toBe(true);
    expect(svg).toContain('Notes on a period');
    expect(svg).toContain('<path');
    expect(errors).not.toHaveBeenCalled();
    expect(warnings).not.toHaveBeenCalled();
  });

  it('draws a line and bars in the colours and the font of the tokens by day', () => {
    const { svg } = draw({
      xAxis: { type: 'category', data: ['Mon', 'Tue', 'Wed'] },
      yAxis: { type: 'value' },
      series: [{ type: 'bar', data: [3, 5, 4] }, { type: 'line', data: [2, 4, 3] }],
    });
    expect(svg).toContain(`fill="${DAY['--col-olive']}"`);
    expect(svg).toContain(`stroke="${DAY['--col-olive']}"`);
    expect(svg).toContain(`fill="${DAY['--text-muted']}"`);
    expect(svg).toContain(`stroke="${DAY['--tint-hover']}"`);
    expect(svg).toContain('Poppins');
  });

  it('draws in the tokens of the night in the dark theme', () => {
    const { svg } = draw({ xAxis: { type: 'category', data: ['Mon', 'Tue'] }, yAxis: { type: 'value' }, series: [{ type: 'bar', data: [3, 5] }] }, 'dark');
    expect(svg).toContain(`fill="${NIGHT['--text-muted']}"`);
    expect(svg).toContain(`stroke="${NIGHT['--tint-hover']}"`);
    expect(svg).not.toContain(`stroke="${DAY['--tint-hover']}"`);
  });

  it('turns a drawn chart to the other theme', () => {
    const chart = init(null, themeOf('light'), { renderer: 'svg', ssr: true, width: 600, height: 300 });
    chart.setOption({ animation: false, xAxis: { type: 'category', data: ['Mon', 'Tue'] }, yAxis: { type: 'value' }, series: [{ type: 'bar', data: [3, 5] }] });
    chart.setTheme(themeOf('dark'));
    const svg = chart.renderToSVGString();
    chart.dispose();
    expect(svg).toContain(`fill="${NIGHT['--text-muted']}"`);
    expect(svg).not.toContain(`fill="${DAY['--text-muted']}"`);
  });

  it('writes its own words in Dutch or in English, as the page speaks (OP-PF-22)', () => {
    expect(localeOf('nl')).toBe('NL');
    expect(localeOf('en')).toBe('EN');
    const months = (locale: 'NL' | 'EN') => {
      const chart = init(null, themeOf('light'), { renderer: 'svg', ssr: true, width: 600, height: 300, locale });
      chart.setOption({ animation: false, xAxis: { type: 'time', min: Date.UTC(2026, 0, 1), max: Date.UTC(2026, 11, 31) }, yAxis: { type: 'value' }, series: [{ type: 'line', data: [[Date.UTC(2026, 2, 1), 3]] }] });
      const svg = chart.renderToSVGString();
      chart.dispose();
      return svg;
    };
    expect(months('NL')).toMatch(/>mrt</);
    expect(months('EN')).toMatch(/>Mar</);
  });

  it('keeps the toolbox a brush adds hidden', () => {
    const { held } = draw(EVERY_PART);
    expect(held.toolbox).toMatchObject([{ show: false }]);
  });
});
