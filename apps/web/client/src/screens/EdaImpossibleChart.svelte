<script lang="ts">
  import type { ImpossibleResult } from '@datahub/contracts/eda';
  import { currentLanguage, t } from '@datahub/ui/foundations/texts.svelte.js';
  import { number, onlyValuesOf, percent } from '../lib/eda.js';
  import { breakingName, dayOfDate } from '../lib/edaWords.js';

  /**
   * The chart of a field of Impossible values (FR-ED-25, TR-ED-15), drawn from its result alone, with what cannot be
   * shaded warm: a date as its rows per period, a day or a week, as a line up to today, the periods after today in a band
   * of their own, "not begun yet" for the period of an aggregate, and those before the first day the Owner gave in one
   * too; a number as its rows per bin, as Distribution of numbers counts them, its median marked, with below 0, below
   * and above the numbers the Owner gave, "none" where no value lies there; a text with the share of each value it may
   * have, and the values that are not one of them apart, each with its rows. The values that break a rule are warm, and
   * offer to open them in Query (DEC-ED-45).
   */
  let {
    result,
    field,
    ranAt,
    onfinding,
  }: {
    result: ImpossibleResult;
    field: string;
    /** When it ran: today, for a date. */
    ranAt: string;
    /** A value that breaks a rule chosen, with where it was chosen; without it, a value offers nothing. */
    onfinding?: (value: string, at: { x: number; y: number }) => void;
  } = $props();

  const language = $derived(currentLanguage());
  const W = 470;
  const LEFT = 16;
  const RIGHT = 456;
  const span = RIGHT - LEFT;
  const ruleOf = <K extends ImpossibleResult['rules'][number]['rule']['kind']>(kind: K) => result.rules.find((one) => one.rule.kind === kind);
  const brokenOf = (kind: ImpossibleResult['rules'][number]['rule']['kind']) => ruleOf(kind)?.broken ?? 0;

  function pick(value: string, event: MouseEvent | KeyboardEvent): void {
    if (!onfinding) return;
    const box = (event.currentTarget as Element).getBoundingClientRect();
    onfinding(value, 'clientX' in event ? { x: event.clientX, y: event.clientY } : { x: box.right, y: box.top });
  }
  const onKey = (value: string) => (event: KeyboardEvent) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      pick(value, event);
    }
  };

  // A date: its rows per period, as a line from its first period to today, with the periods after today apart in a band
  // of their own, as many as there are, and, where the Owner gave a first day, the periods before it in a band too.
  const DAY = 86_400_000;
  const dayAt = (day: string) => Date.parse(`${day.slice(0, 10)}T00:00:00Z`);
  const dayAfter = (day: string, days: number) => new Date(dayAt(day) + days * DAY).toISOString().slice(0, 10);
  /** The width of the band of the periods after today, and of those before the first day the Owner gave. */
  const AFTER = 70;
  const BEFORE = 50;
  /** Places days in a band of this width, from its edge: one in its middle, more by how far they lie, the nearest first. */
  function inBand(days: readonly number[]): (distance: number) => number {
    const low = Math.log1p(Math.min(...days));
    const high = Math.log1p(Math.max(...days));
    return (distance) => (days.length <= 1 || high === low ? 0.45 : 0.2 + (0.65 * (Math.log1p(distance) - low)) / (high - low));
  }
  const dates = $derived.by(() => {
    const d = result.dates;
    if (!d || !d.first || !d.last) return null;
    const today = ranAt.slice(0, 10);
    const step = d.unit === 'week' ? 7 : 1;
    const before = ruleOf('notBefore');
    const notBefore = before?.rule.kind === 'notBefore' ? before.rule.day : null;
    const early = notBefore ? d.periods.filter((period) => period.start < notBefore) : [];
    const late = d.periods.filter((period) => period.start > today);
    const past = d.periods.filter((period) => period.start <= today && (!notBefore || period.start >= notBefore));
    const todayX = RIGHT - AFTER;
    const startX = LEFT + (notBefore ? BEFORE : 0);
    const from = dayAt(notBefore ?? past[0]?.start ?? d.first);
    const to = Math.max(dayAt(today), from + DAY);
    const x = (day: string) => startX + ((dayAt(day) - from) / (to - from)) * (todayX - startX);
    const most = Math.max(1, ...d.periods.map((period) => period.rows));
    const y = (rows: number) => 78 - (rows / most) * 44;
    // The line drops to 0 over the periods without rows between two with rows, as Volume over time counts them.
    const points: string[] = [];
    past.forEach((period, index) => {
      const previous = past[index - 1];
      if (previous && (dayAt(period.start) - dayAt(previous.start)) / DAY > step) {
        points.push(`${x(dayAfter(previous.start, step)).toFixed(1)},78`, `${x(dayAfter(period.start, -step)).toFixed(1)},78`);
      }
      points.push(`${x(period.start).toFixed(1)},${y(period.rows).toFixed(1)}`);
    });
    const lateAt = inBand(late.map((period) => (dayAt(period.start) - dayAt(today)) / DAY));
    const earlyAt = inBand(early.map((period) => (dayAt(notBefore ?? period.start) - dayAt(period.start)) / DAY));
    const marks = [
      ...late.map((period) => ({ value: period.start, rows: period.rows, cx: todayX + AFTER * lateAt((dayAt(period.start) - dayAt(today)) / DAY) })),
      ...early.map((period) => ({ value: period.start, rows: period.rows, cx: startX - BEFORE * earlyAt((dayAt(notBefore ?? period.start) - dayAt(period.start)) / DAY) })),
      // A value that breaks another rule, such as a day that is not a Monday, on the line where it lies.
      ...result.breaking
        .filter((one) => one.value.slice(0, 10) <= today && (!notBefore || one.value.slice(0, 10) >= notBefore))
        .map((one) => ({ value: one.value, rows: one.rows, cx: x(one.value) })),
    ].map((mark) => ({ ...mark, cy: Math.min(66, y(mark.rows)) }));
    const top = [...marks].filter((mark) => mark.cx > todayX).sort((a, b) => b.rows - a.rows)[0];
    const years: { x: number; year: number }[] = [];
    const firstYear = new Date(from).getUTCFullYear();
    const lastYear = new Date(to).getUTCFullYear();
    const every = Math.max(1, Math.ceil((lastYear - firstYear + 1) / 7));
    for (let year = firstYear; year <= lastYear; year += every) {
      const at = year === firstYear ? startX : x(`${year}-01-01`);
      if (at <= todayX - 28) years.push({ x: at, year });
    }
    return { today, todayX, startX, notBefore, points: points.join(' '), marks, top, years, late: late.length, early: early.length, future: ruleOf('notInFuture') !== undefined };
  });

  // A number: its rows per bin as Distribution of numbers counts them, the tail in a bar of its own, with the zones a
  // rule forbids shaded: below 0 or a number, above a number; a zone outside its bins is a band of its own, with none.
  const ZONE = 50;
  const numbers = $derived.by(() => {
    const n = result.numbers;
    if (!n || n.lowest === null || n.highest === null) return null;
    const lowest = n.lowest;
    const highest = n.highest;
    const below = ruleOf('notBelow');
    const above = ruleOf('notAbove');
    const lowerRules = [...(ruleOf('notNegative') ? [{ at: 0, kind: 'notNegative' as const }] : []), ...(below?.rule.kind === 'notBelow' ? [{ at: below.rule.number, kind: 'notBelow' as const }] : [])];
    const lower = lowerRules.sort((a, b) => b.at - a.at)[0] ?? null;
    const upper = above?.rule.kind === 'notAbove' ? above.rule.number : null;
    const bins = n.bins;
    const slots = bins.length + (n.tail > 0 ? 1 : 0);
    // A bound outside the bins gets a band of its own: no value lies beyond it.
    const lowBand = lower !== null && lower.at <= n.start;
    const highBand = upper !== null && upper >= highest;
    const barsL = LEFT + (lowBand ? ZONE + 4 : 0);
    const barsR = RIGHT - (highBand ? ZONE + 4 : 0);
    const slot = (barsR - barsL) / Math.max(slots, 1);
    const at = (value: number) => (value >= n.tailFrom ? barsL + bins.length * slot : barsL + ((value - n.start) / n.width) * slot);
    const most = Math.max(1, ...bins, n.tail);
    const bars = [...bins, ...(n.tail > 0 ? [n.tail] : [])].map((rows, index) => {
      const h = rows > 0 ? Math.max(0.7, (rows / most) * 52) : 0;
      return { x: barsL + index * slot + 1, w: Math.max(1, slot - 2), y: 78 - h, h, tail: index >= bins.length };
    });
    return {
      lowest,
      highest,
      median: n.median,
      start: n.start,
      lower: lower === null ? null : { ...lower, from: lowBand ? LEFT : barsL, to: lowBand ? LEFT + ZONE : Math.min(at(lower.at), barsR) },
      upper: upper === null ? null : { at: upper, from: highBand ? RIGHT - ZONE : Math.max(at(upper), barsL), to: RIGHT },
      bars,
      barsL,
      at,
    };
  });

  // A text: the values it may have with their share, then those that are not one of them, apart.
  const texts = $derived.by(() => {
    if (!result.texts) return null;
    const allowed = onlyValuesOf(result.rules.map((one) => one.rule));
    const top = result.texts.top;
    const may = top.filter((one) => allowed.includes(one.value)).slice(0, 5);
    const not = result.breaking.slice(0, 3);
    const most = Math.max(1, ...may.map((one) => one.rows), ...not.map((one) => one.rows));
    const slots = Math.max(may.length + not.length, 1);
    const slot = Math.min(96, (span - (not.length > 0 ? 16 : 0)) / slots);
    const bar = slot * 0.72;
    return { may, not, most, slot, bar, apart: LEFT + may.length * slot + (not.length > 0 ? 8 : 0) };
  });
  const barHeight = (rows: number, most: number) => Math.max(3, (rows / most) * 50);
</script>

{#snippet mark(value: string, label: string, shape: { cx: number; cy: number } | { x: number; y: number; h: number; w: number })}
  {#if onfinding}
    <g class="finding live" role="button" tabindex="0" aria-label={label} onclick={(event) => pick(value, event)} onkeydown={onKey(value)}>
      <title>{label}</title>
      {@render drawn(shape)}
    </g>
  {:else}
    <g class="finding"><title>{label}</title>{@render drawn(shape)}</g>
  {/if}
{/snippet}

{#snippet drawn(shape: { cx: number; cy: number } | { x: number; y: number; h: number; w: number })}
  {#if 'cx' in shape}
    <circle cx={shape.cx} cy={shape.cy} r="5" class="warn" />
  {:else}
    <rect x={shape.x} y={shape.y} width={shape.w} height={shape.h} rx="3" class="warn" />
    <rect x={shape.x} y="30" width={shape.w} height="48" fill="transparent" />
  {/if}
{/snippet}

{#snippet zone(x1: number, x2: number, label: string, none: boolean, anchor: 'start' | 'end')}
  {#if x2 - x1 > 1}
    <rect x={x1} y="6" width={x2 - x1} height="72" rx="4" class="zone" />
    <text x={anchor === 'start' ? x1 + 6 : x2 - 6} y="17" class="zone-label" text-anchor={anchor}>{label}</text>
    {#if none}<text x={(x1 + x2) / 2} y="72" class="none" text-anchor="middle">{t('eda.impossible.chart.none')}</text>{/if}
  {/if}
{/snippet}

{#if result.kind === 'date' && dates}
  {@const d = dates}
  <svg class="mini" viewBox="0 0 {W} 96" role="img" aria-label={t('eda.impossible.chart.date', { field, first: dayOfDate(result.dates?.first ?? d.today, language), last: dayOfDate(result.dates?.last ?? d.today, language) })}>
    {#if d.future}{@render zone(d.todayX, RIGHT, t(result.role === 'period' ? 'eda.impossible.chart.notBegun' : 'eda.impossible.chart.future'), d.late === 0, 'start')}{/if}
    {#if d.notBefore}{@render zone(LEFT, d.startX, t('eda.impossible.chart.before', { day: dayOfDate(d.notBefore, language) }), d.early === 0, 'start')}{/if}
    <polyline points={d.points} class="line" />
    <line x1={d.todayX} y1="6" x2={d.todayX} y2="78" class="today" />
    <text x={d.todayX - 4} y="17" text-anchor="end" class="axis strong">{t('eda.impossible.chart.today')}</text>
    <line x1={LEFT} y1="78.5" x2={RIGHT} y2="78.5" class="base" />
    {#each d.years as year (year.year)}<text x={year.x} y="90" class="axis">{year.year}</text>{/each}
    {#each d.marks as one (one.value)}
      {@render mark(one.value, t('eda.impossible.chart.value', { value: one.value, count: one.rows }), { cx: one.cx, cy: one.cy })}
    {/each}
    {#if d.top}<text x={Math.max(d.todayX + 28, Math.min(d.top.cx, RIGHT - 28))} y={d.top.cy - 10} text-anchor="middle" class="warn-label">{d.top.value}</text>{/if}
  </svg>
{:else if result.kind === 'number' && numbers}
  {@const n = numbers}
  <svg class="mini" viewBox="0 0 {W} 96" role="img" aria-label={t('eda.impossible.chart.number', { field, lowest: number(n.lowest, language), highest: number(n.highest, language) })}>
    {#if n.lower}{@render zone(n.lower.from, n.lower.to, t('eda.impossible.chart.below', { number: number(n.lower.at, language) }), brokenOf(n.lower.kind) === 0, 'start')}{/if}
    {#if n.upper}{@render zone(n.upper.from, n.upper.to, t('eda.impossible.chart.above', { number: number(n.upper.at, language) }), brokenOf('notAbove') === 0, 'start')}{/if}
    {#each n.bars as bar, index (index)}
      {#if bar.h > 0}<rect x={bar.x} y={bar.y} width={bar.w} height={bar.h} rx="2" class="bin" class:tail={bar.tail} />{/if}
    {/each}
    <line x1={LEFT} y1="78.5" x2={RIGHT} y2="78.5" class="base" />
    {#if n.median !== null}
      <line x1={n.at(n.median)} y1="22" x2={n.at(n.median)} y2="78" class="median" />
      <text x={n.at(n.median)} y="19" text-anchor="middle" class="axis strong">{t('eda.impossible.chart.median', { number: number(n.median, language) })}</text>
    {/if}
    <text x={n.barsL} y="90" text-anchor="middle" class="axis">{number(n.start, language)}</text>
    <text x={RIGHT - 6} y="90" text-anchor="end" class="axis">{t('eda.impossible.chart.highest', { number: number(n.highest, language) })}</text>
    {#each result.breaking as one (one.value)}
      {@const value = Number(one.value)}
      {@const cx = Number.isFinite(value) ? Math.max(LEFT + 5, Math.min(value < n.start ? LEFT + 5 : n.at(value), RIGHT - 5)) : LEFT + 5}
      {@render mark(one.value, t('eda.impossible.chart.value', { value: one.value, count: one.rows }), { cx, cy: 70 })}
    {/each}
  </svg>
{:else if result.kind === 'text' && texts}
  {@const c = texts}
  <svg class="mini" viewBox="0 0 {W} 96" role="img" aria-label={t('eda.impossible.chart.text', { field, count: c.not.length })}>
    {#if c.not.length > 0}{@render zone(c.apart - 6, RIGHT, t('eda.impossible.chart.notOne'), false, 'start')}{/if}
    {#each c.may as one, index (one.value)}
      {@const h = barHeight(one.rows, c.most)}
      {@const x = LEFT + index * c.slot + (c.slot - c.bar) / 2}
      <rect {x} y={78 - h} width={c.bar} height={h} rx="3" class="bar" />
      <text x={x + c.bar / 2} y={74 - h} text-anchor="middle" class="axis strong">{percent(one.rows, Math.max(result.filled, 1), language)}</text>
      <text x={x + c.bar / 2} y="90" text-anchor="middle" class="value">{one.value === '' ? '∅' : one.value.slice(0, 14)}</text>
    {/each}
    {#each c.not as one, index (one.value)}
      {@const h = Math.max(3, barHeight(one.rows, c.most))}
      {@const x = c.apart + index * c.slot + (c.slot - c.bar) / 2}
      {@render mark(one.value, t('eda.impossible.chart.value', { value: breakingName(one.value), count: one.rows }), { x, y: 78 - h, w: c.bar, h })}
      <text x={x + c.bar / 2} y={74 - h} text-anchor="middle" class="axis strong">{t('eda.impossible.chart.rows', { count: one.rows })}</text>
      <text x={x + c.bar / 2} y="90" text-anchor="middle" class="value">{one.value.trim() === '' ? breakingName(one.value) : one.value.slice(0, 14)}</text>
    {/each}
    <line x1={LEFT - 4} y1="78.5" x2={RIGHT} y2="78.5" class="base" />
  </svg>
{/if}

<style>
  .mini { width: 100%; height: auto; display: block; overflow: visible; }
  .zone { fill: color-mix(in srgb, var(--signal-warn) 11%, transparent); }
  .zone-label { font: var(--weight-medium) 10px var(--font-family); fill: var(--signal-warn); }
  .none { font: var(--weight-medium) 10px var(--font-family); fill: var(--text-secondary); }
  .line { fill: none; stroke: var(--col-teal); stroke-width: 1.4; }
  .bin { fill: var(--col-slate); }
  .bin.tail { opacity: 0.55; }
  .bar { fill: var(--col-teal); }
  .today { stroke: var(--text-primary); stroke-dasharray: 2 2; }
  .median { stroke: var(--text-primary); stroke-dasharray: 3 2; }
  .base { stroke: color-mix(in srgb, var(--text-muted) 45%, transparent); }
  .axis { font: 10px var(--font-family); fill: var(--text-muted); }
  .axis.strong { fill: var(--text-secondary); }
  .value { font: 10.5px var(--font-mono); fill: var(--text-secondary); }
  .warn { fill: var(--signal-warn); }
  .warn-label { font: 600 10px var(--font-family); fill: var(--signal-warn); }
  .finding { outline: none; }
  .finding.live { cursor: pointer; }
  .finding.live:hover .warn, .finding.live:focus-visible .warn { stroke: var(--text-primary); stroke-width: 1.5; }
</style>
