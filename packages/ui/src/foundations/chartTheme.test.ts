import { describe, expect, it } from 'vitest';
import { CHART_TOKENS, chartTheme, type ChartTokens, withOpacity } from './chartTheme.js';
import { tokenValues } from './testing.js';

// The theme of the charts drawn with ECharts comes from the tokens (DEC-UX-418): each of its values has one place,
// docs/design/tokens.css, by day and by night.

const DAY = tokenValues('light');
const NIGHT = tokenValues('dark');
const tokensOf = (values: Readonly<Record<string, string>>): ChartTokens =>
  Object.fromEntries(CHART_TOKENS.map((name) => [name, values[name] as string])) as ChartTokens;

/** Every text in a theme, however deep. */
function texts(value: unknown): string[] {
  if (typeof value === 'string') {
    return [value];
  }
  return value !== null && typeof value === 'object' ? Object.values(value).flatMap(texts) : [];
}

describe('the theme of the charts, from the tokens (DEC-UX-418)', () => {
  it('reads only tokens that tokens.css has, by day and by night', () => {
    expect(CHART_TOKENS.filter((name) => DAY[name] === undefined || NIGHT[name] === undefined)).toEqual([]);
  });

  it('takes the colours, the font and the sizes of the page by day', () => {
    const theme = chartTheme(tokensOf(DAY));
    expect(theme.color).toEqual([DAY['--col-olive']]);
    expect(theme.textStyle).toEqual({ fontFamily: DAY['--font-family'], color: DAY['--text-primary'] });
    expect(theme.title.textStyle).toEqual({ fontFamily: DAY['--font-family'], fontSize: 11, fontWeight: 400, color: DAY['--text-secondary'] });
    expect(theme.timeAxis.axisLabel).toEqual({ color: DAY['--text-muted'], fontSize: 11 });
    expect(theme.timeAxis.axisLine.lineStyle.color).toBe(DAY['--tint-active']);
    expect(theme.valueAxis.splitLine.lineStyle.color).toBe(DAY['--tint-hover']);
    expect(theme.tooltip).toMatchObject({ backgroundColor: DAY['--surface-solid'], borderRadius: 7, textStyle: { fontSize: 12 } });
  });

  it('turns with the tokens of the night', () => {
    const [day, night] = [chartTheme(tokensOf(DAY)), chartTheme(tokensOf(NIGHT))];
    expect(night.textStyle.color).toBe(NIGHT['--text-primary']);
    expect(night.tooltip.backgroundColor).toBe(NIGHT['--surface-solid']);
    expect(night.textStyle.color).not.toBe(day.textStyle.color);
    expect(night.valueAxis.splitLine.lineStyle.color).not.toBe(day.valueAxis.splitLine.lineStyle.color);
  });

  it.each([['light', DAY], ['dark', NIGHT]] as const)('holds no colour of its own, %s: each is a token, or a token at an opacity', (_theme, values) => {
    const colours = new Set(CHART_TOKENS.map((name) => values[name] as string));
    const opacityOf = (text: string) => Number(/,\s*([\d.]+)\)$/.exec(text)?.[1]);
    const ofToken = (text: string) =>
      colours.has(text) || [...colours].some((colour) => /^#|^rgb/i.test(colour) && withOpacity(colour, opacityOf(text)) === text);
    const found = texts(chartTheme(tokensOf(values))).filter((text) => /^#|^rgba?\(/i.test(text));
    expect(found.length).toBeGreaterThan(5);
    expect(found.filter((text) => !ofToken(text))).toEqual([]);
  });

  it('keeps the toolbox of a brush hidden: a click or a drag on the chart selects (DEC-UX-424)', () => {
    expect(chartTheme(tokensOf(DAY)).toolbox).toEqual({ show: false });
  });

  it('refuses a size that is not in pixels', () => {
    expect(() => chartTheme({ ...tokensOf(DAY), '--text-meta': '0.7rem' })).toThrow('--text-meta is not in pixels');
  });
});

describe('a colour at an opacity', () => {
  it('is rgba() of a hex colour, short or long, or of rgb()', () => {
    expect(withOpacity('#34302C', 0.06)).toBe('rgba(52, 48, 44, 0.06)');
    expect(withOpacity(' #fff ', 0.5)).toBe('rgba(255, 255, 255, 0.5)');
    expect(withOpacity('rgba(255,255,255,.42)', 0.1)).toBe('rgba(255, 255, 255, 0.1)');
    expect(withOpacity('rgb(237 233 228)', 0.2)).toBe('rgba(237, 233, 228, 0.2)');
  });

  it('refuses what it cannot read', () => {
    expect(() => withOpacity('var(--text-primary)', 0.1)).toThrow();
  });
});
