import { cleanup, render } from '@testing-library/svelte';
import { tick } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ChartTheme } from '../foundations/chartTheme.js';
import { TOKENS_CSS, tokenValues } from '../foundations/testing.js';
import Chart from './Chart.svelte';
import type { ChartOption } from './echarts.js';

// The chart wraps ECharts (OP-PF-22 (7)): it draws as SVG in the theme of the page and turns with it, follows the size of
// its frame, tells what happens on it, describes itself for a screen reader and is disposed of with its screen. ECharts
// is stood in for here, as jsdom lays out nothing; the drawing itself is tested in Node (echarts.test.ts).

type Handler = (event: unknown) => void;

const { charts, init } = vi.hoisted(() => {
  class StandIn {
    readonly options: Record<string, unknown>[] = [];
    readonly themes: unknown[] = [];
    readonly handlers = new Map<string, Handler>();
    resized = 0;
    disposed = false;
    constructor(
      readonly dom: HTMLElement,
      readonly theme: unknown,
      readonly opts: unknown,
    ) {}
    setOption(option: Record<string, unknown>) {
      this.options.push(option);
    }
    setTheme(theme: unknown) {
      this.themes.push(theme);
    }
    on(name: string, handler: Handler) {
      this.handlers.set(name, handler);
    }
    resize() {
      this.resized += 1;
    }
    dispose() {
      this.disposed = true;
    }
  }
  const charts: StandIn[] = [];
  return { charts, init: (dom: HTMLElement, theme: unknown, opts: unknown) => charts[charts.push(new StandIn(dom, theme, opts)) - 1] };
});
vi.mock('./echarts.js', () => ({ init }));

/** The colours a theme takes from the tokens of the page, by day or by night: those of tokens.css. */
const coloursOf = (theme: unknown) => {
  const { textStyle, tooltip, valueAxis } = theme as ChartTheme;
  return [textStyle.color, tooltip.backgroundColor, valueAxis.splitLine.lineStyle.color];
};
const coloursOfTokens = (theme: 'light' | 'dark') => {
  const values = tokenValues(theme);
  return [values['--text-primary'], values['--surface-solid'], values['--tint-hover']];
};
const OPTION: ChartOption = { xAxis: { type: 'time' }, yAxis: { type: 'value' }, series: [{ id: 'rows', type: 'line', data: [[0, 3]] }] };

/** The chart drawn, once ECharts has loaded and the first option is set. */
async function drawn() {
  await vi.waitFor(() => expect(charts.at(-1)?.options.length).toBeGreaterThan(0));
  return charts.at(-1)!;
}

describe('a chart drawn with ECharts (OP-PF-22, DEC-UX-424)', () => {
  let style: HTMLStyleElement;
  let sizes: ResizeObserverCallback[];
  beforeEach(() => {
    charts.length = 0;
    sizes = [];
    style = document.head.appendChild(document.createElement('style'));
    style.textContent = TOKENS_CSS;
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: ResizeObserverCallback) {
          sizes.push(callback);
        }
        observe() {}
        disconnect() {}
      },
    );
  });
  afterEach(() => {
    cleanup();
    style.remove();
    delete document.documentElement.dataset.theme;
    vi.unstubAllGlobals();
  });

  it('draws as SVG, in the theme of the page by day, as wide as its frame', async () => {
    const { container } = render(Chart, { option: OPTION, description: 'Rows a day', height: 320 });
    const chart = await drawn();
    const host = container.querySelector('.chart') as HTMLElement;
    expect(chart.dom).toBe(host);
    expect(chart.opts).toEqual({ renderer: 'svg' });
    expect(coloursOf(chart.theme)).toEqual(coloursOfTokens('light'));
    expect((chart.theme as ChartTheme).textStyle.fontFamily).toMatch(/^["']?Poppins/);
    expect(host.style.height).toBe('320px');
  });

  it('draws in the theme of the night when the page is dark, and turns when the page turns', async () => {
    document.documentElement.dataset.theme = 'dark';
    render(Chart, { option: OPTION, description: 'Rows a day', height: 320 });
    const chart = await drawn();
    expect(coloursOf(chart.theme)).toEqual(coloursOfTokens('dark'));
    document.documentElement.dataset.theme = 'light';
    await vi.waitFor(() => expect(chart.themes).toHaveLength(1));
    expect(coloursOf(chart.themes[0])).toEqual(coloursOfTokens('light'));
  });

  it('sets its option with the description for a screen reader, and sets it again when either changes', async () => {
    const { rerender } = render(Chart, { option: OPTION, description: 'Rows a day', height: 320 });
    const chart = await drawn();
    expect(chart.options).toEqual([{ ...OPTION, aria: { enabled: true, label: { description: 'Rows a day' } } }]);
    await rerender({ option: OPTION, description: 'Rows per 7 days', height: 320 });
    await tick();
    expect(chart.options.at(-1)).toMatchObject({ aria: { label: { description: 'Rows per 7 days' } } });
    const other: ChartOption = { ...OPTION, series: [{ id: 'rows', type: 'bar', data: [[0, 3]] }] };
    await rerender({ option: other, description: 'Rows per 7 days', height: 320 });
    await tick();
    expect(chart.options.at(-1)).toMatchObject({ series: [{ type: 'bar' }] });
  });

  it('draws without animation with Reduce motion', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(prefers-reduced-motion: reduce)' }));
    render(Chart, { option: OPTION, description: 'Rows a day', height: 320 });
    expect((await drawn()).options[0]).toMatchObject({ animation: false });
  });

  it('is drawn again when its frame changes size', async () => {
    render(Chart, { option: OPTION, description: 'Rows a day', height: 320 });
    const chart = await drawn();
    sizes.forEach((callback) => callback([], {} as ResizeObserver));
    expect(chart.resized).toBe(1);
  });

  it('tells what happens on it: a click, a pointer on a part and off it, a brush and a zoom', async () => {
    const told: [string, unknown][] = [];
    const tell = (name: string) => (event: unknown) => told.push([name, event]);
    render(Chart, {
      option: OPTION,
      description: 'Rows a day',
      height: 320,
      onclick: tell('click'),
      onmouseover: tell('mouseover'),
      onmouseout: tell('mouseout'),
      onbrushselected: tell('brushselected'),
      onbrushend: tell('brushend'),
      ondatazoom: tell('datazoom'),
    });
    const chart = await drawn();
    const names = ['click', 'mouseover', 'mouseout', 'brushselected', 'brushend', 'datazoom'];
    expect([...chart.handlers.keys()]).toEqual(names);
    names.forEach((name) => chart.handlers.get(name)?.({ type: name }));
    expect(told).toEqual(names.map((name) => [name, { type: name }]));
  });

  it('gives the chart once it is drawn with its first option', async () => {
    const ready = vi.fn();
    const { rerender } = render(Chart, { option: OPTION, description: 'Rows a day', height: 320, onready: ready });
    const chart = await drawn();
    expect(ready).toHaveBeenCalledExactlyOnceWith(chart);
    await rerender({ option: { ...OPTION }, description: 'Rows a day', height: 320, onready: ready });
    await tick();
    expect(ready).toHaveBeenCalledTimes(1);
  });

  it('is disposed of with its screen, and no longer turns with the page', async () => {
    const { unmount } = render(Chart, { option: OPTION, description: 'Rows a day', height: 320 });
    const chart = await drawn();
    unmount();
    expect(chart.disposed).toBe(true);
    document.documentElement.dataset.theme = 'dark';
    await tick();
    expect(chart.themes).toEqual([]);
  });

  it('is not drawn when its screen is gone before ECharts has loaded', async () => {
    const { unmount } = render(Chart, { option: OPTION, description: 'Rows a day', height: 320 });
    unmount();
    await import('./echarts.js');
    await tick();
    expect(charts).toEqual([]);
  });
});
