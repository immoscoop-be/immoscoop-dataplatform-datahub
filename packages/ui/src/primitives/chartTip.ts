// The tooltip of a chart drawn with ECharts, without inline styles (OP-PF-22): ECharts writes the content of its tooltip
// into the page as HTML, and its standard content carries `style` attributes, such as the dot of a series, which the
// Content-Security-Policy of the page refuses (`style-src-attr`). So every tooltip writes its content with this module:
// plain elements with a class, styled by Chart.svelte, every word escaped. ECharts styles the frame of the tooltip itself
// through the CSSOM, which the policy allows; its arrow, an element with a `style` attribute, is left out by confining
// the tooltip to the chart (Chart.svelte). Pure, so that it is tested in Node.

/** Text as HTML: `&`, `<`, `>`, `"` and `'` escaped. */
export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character] ?? character);
}

/** What a tooltip says: its head, a note after it, a line per value, and a hint under them, such as what a click does. */
export interface TipContent {
  readonly head: string;
  readonly note?: string;
  readonly lines?: readonly string[];
  readonly hint?: string;
}

/** The content of a tooltip as HTML with classes only (`dh-tip`), every word escaped. */
export function chartTip(content: TipContent): string {
  const head = `<b class="dh-tip-head">${escapeHtml(content.head)}</b>${content.note ? `<span class="dh-tip-note"> · ${escapeHtml(content.note)}</span>` : ''}`;
  const lines = (content.lines ?? []).map((line) => `<span class="dh-tip-line">${escapeHtml(line)}</span>`).join('');
  const hint = content.hint ? `<span class="dh-tip-hint">${escapeHtml(content.hint)}</span>` : '';
  return `<div class="dh-tip">${head}${lines}${hint}</div>`;
}

/** One value of a point as ECharts gives it to a formatter: of a series, with its name and its value. */
interface TipParam {
  readonly seriesName?: string;
  readonly name?: string;
  readonly value?: unknown;
  readonly axisValueLabel?: string;
}

/** The last value of a point as words: a number in the language of the page, `[x, y]` its y. */
function valueOf(value: unknown, locale: string): string {
  const last = Array.isArray(value) ? value.at(-1) : value;
  if (typeof last === 'number') return last.toLocaleString(locale);
  return last === null || last === undefined ? '' : String(last);
}

/**
 * The standard tooltip of a chart that gives no formatter of its own (DEC-UX-424), without inline styles: the value of
 * the axis, or the name of the point, as its head, and a line per series with its value.
 */
export function standardTip(params: TipParam | readonly TipParam[], locale = 'nl-BE'): string {
  const all = Array.isArray(params) ? (params as readonly TipParam[]) : [params as TipParam];
  const first = all[0];
  if (!first) return '';
  return chartTip({
    head: first.axisValueLabel ?? first.name ?? '',
    lines: all.map((one) => [one.seriesName, valueOf(one.value, locale)].filter(Boolean).join(': ')),
  });
}
