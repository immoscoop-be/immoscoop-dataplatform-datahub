import { describe, expect, it } from 'vitest';
import { chartTip, escapeHtml, standardTip } from './chartTip.js';

// The content of a tooltip, written without inline styles, which the Content-Security-Policy of the page refuses
// (OP-PF-22): elements with a class only, every word escaped.

describe('the content of a tooltip without inline styles (OP-PF-22)', () => {
  it('escapes every word it writes', () => {
    expect(escapeHtml(`<b class="x">Tom & 'Jerry'</b>`)).toBe('&lt;b class=&quot;x&quot;&gt;Tom &amp; &#39;Jerry&#39;&lt;/b&gt;');
  });

  it('writes its head, a note, its lines and a hint, by class', () => {
    expect(chartTip({ head: 'Sat 5 Dec 2026', note: 'not complete', lines: ['14 rows'], hint: 'A click selects this day' })).toBe(
      '<div class="dh-tip"><b class="dh-tip-head">Sat 5 Dec 2026</b><span class="dh-tip-note"> · not complete</span><span class="dh-tip-line">14 rows</span><span class="dh-tip-hint">A click selects this day</span></div>',
    );
    expect(chartTip({ head: '<script>' })).toBe('<div class="dh-tip"><b class="dh-tip-head">&lt;script&gt;</b></div>');
  });

  it('gives the standard content: the value of the axis, and a line per series with its value', () => {
    const html = standardTip(
      [
        { seriesName: 'Rows', axisValueLabel: '2026-11-03', value: [1, 41866] },
        { seriesName: 'Behind', axisValueLabel: '2026-11-03', value: 'none' },
      ],
      'en-GB',
    );
    expect(html).toBe('<div class="dh-tip"><b class="dh-tip-head">2026-11-03</b><span class="dh-tip-line">Rows: 41,866</span><span class="dh-tip-line">Behind: none</span></div>');
    expect(standardTip({ name: 'a', value: 3 }, 'en-GB')).toBe('<div class="dh-tip"><b class="dh-tip-head">a</b><span class="dh-tip-line">3</span></div>');
    expect(standardTip([])).toBe('');
    expect(html).not.toMatch(/style=/);
  });
});
