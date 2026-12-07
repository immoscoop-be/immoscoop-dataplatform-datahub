<script lang="ts">
  import { addDays, BEHIND_DEFAULT, BEHIND_LIMIT_KEYS, type BehindLimit, type DateRangeV2, type Selection, stepStart } from '@datahub/contracts/eda';
  import type { Condition, FilterField } from '@datahub/contracts/row-filter';
  import { withOpacity } from '@datahub/ui/foundations/chartTheme.js';
  import { NO_PASSWORD_MANAGER } from '@datahub/ui/foundations/fields.js';
  import Icon from '@datahub/ui/foundations/Icon.svelte';
  import Sentence from '@datahub/ui/foundations/Sentence.svelte';
  import { currentLanguage, t } from '@datahub/ui/foundations/texts.svelte.js';
  import { token } from '@datahub/ui/foundations/tokens.js';
  import Button from '@datahub/ui/primitives/Button.svelte';
  import Chart from '@datahub/ui/primitives/Chart.svelte';
  import { chartTip } from '@datahub/ui/primitives/chartTip.js';
  import type { BrushEndEvent, ChartInstance, ChartOption } from '@datahub/ui/primitives/echarts.js';
  import { onMount, type Snippet } from 'svelte';
  import {
    type ChartSelection,
    DAY_MS,
    type DateLink,
    type DateTile,
    datesOf,
    dayMonthWords,
    daysUpToToday,
    dayWords,
    lengthOf,
    missingSteps,
    monthWords,
    msOf,
    nextStep,
    recentSteps,
    rowsToday,
    selectionOf,
    spanWords,
    type StepBar,
    stepSelection,
    type Stretch,
    verdictOf,
    weekdayMonthWords,
    weekdayWords,
    weekOf,
  } from '../lib/edaV2Results.js';
  import type { EdaPart } from '../lib/routes.js';
  import EdaSelectionBar from './EdaSelectionBar.svelte';

  /**
   * The result of Date range on a date, on the page of its cell (DEC-ED-87 to DEC-ED-94, FR-ED-18), as drawn in
   * docs/design/screens/edav2-daterange.js: three questions on one field, in one sentence and two white frames. Is it
   * still loaded, since when can it be trusted, and what step does it take. The dates: the first value, the Reliable
   * Since of the Resource Card and today in the order they come, the period between two of them with its length, its rows
   * and its share, and Zoom into this on it; under them the step, with its evidence, a value off it as a finding of its
   * own. The last 8 weeks: a bar a step, the limit of the setting and today, what is missing in the colour of a state that
   * needs action, the current step dashed; its verdict and the setting Behind when older than at its head. A click or a
   * drag selects whole steps, read as a condition of the Row filter (DEC-ED-79). The figures are eda's (TR-ED-21); the
   * setting changes the verdict at once, from the result as it is, and is kept with the next run.
   */
  let {
    result,
    field,
    fields,
    limit,
    onlimit,
    part,
    cardHref,
    impossibleHref,
    digHref,
    onzoom,
    note,
  }: {
    result: DateRangeV2;
    field: string;
    /** The fields of the Resource, for the sentence of the Row filter. */
    fields: readonly FilterField[];
    /** The setting Behind when older than as it holds now: as chosen on this page, else as it ran. */
    limit: BehindLimit;
    onlimit?: (limit: BehindLimit) => void;
    /** The part of the result the address names: a selection, a period between two dates, or the value off its step. */
    part?: EdaPart;
    /** The Resource Card, where its Owner records Reliable Since. */
    cardHref?: string;
    /** Impossible values on this field, which holds the values after today (DEC-ED-94 (4)). */
    impossibleHref?: string;
    digHref?: (selection: Selection) => string;
    /** Opens the query of a part of the result in the query sheet: on a click it runs, from the address it shows its last run. */
    onzoom?: (finding: { label: string; selection: Selection }, part: EdaPart, run: boolean) => void;
    /** Write a Note on what is selected, in the selection bar. */
    note?: Snippet<[ChartSelection, Condition[]]>;
  } = $props();

  const language = $derived(currentLanguage());
  const LOCALE = { nl: 'nl-BE', en: 'en-GB' } as const;
  const percent = (share: number, digits = 0) => new Intl.NumberFormat(LOCALE[language], { style: 'percent', maximumFractionDigits: digits }).format(share);
  const count = (value: number) => new Intl.NumberFormat(LOCALE[language]).format(value);

  const step = $derived(result.step);
  const today = $derived(result.today);
  const firstDay = $derived(result.firstAt?.slice(0, 10) ?? null);
  const lastDay = $derived(result.lastAt?.slice(0, 10) ?? null);
  const timeOf = (at: string): string => at.slice(11, 16);
  const verdict = $derived(verdictOf(result, limit));
  const recent = $derived(recentSteps(result));
  const current = $derived(stepStart(step, today));

  // ----------------------------------------------------------------------------------------------------------------
  // Words of its dates: a week as w45, with its year as w45 2026; a period as long as it is.
  const weekWords = (day: string): string => t('edaV2.dr.week', { week: String(weekOf(day).week).padStart(2, '0') });
  const weekYear = (day: string): string => `${weekWords(day)} ${weekOf(day).year}`;
  function lengthWords(days: number): string {
    const length = lengthOf(days);
    if (length.years > 0) return [t('edaV2.dr.length', { unit: 'years', count: length.years }), ...(length.months > 0 ? [t('edaV2.dr.length', { unit: 'months', count: length.months })] : [])].join(' ');
    if (length.months > 0) return t('edaV2.dr.length', { unit: 'months', count: length.months });
    if (length.weeks > 0) return t('edaV2.dr.length', { unit: 'weeks', count: length.weeks });
    return t('edaV2.dr.length', { unit: 'days', count: length.days });
  }
  const limitWords = (one: BehindLimit) => t('edaV2.dr.limit', { limit: one });
  const stepsWords = (steps: number) => t('edaV2.dr.steps', { step, count: steps });
  /** Where the values of its step lie: on the 1st of a month, or on the weekday of its week. */
  const where = $derived(t('edaV2.dr.where', { day: step === 'month' ? 0 : (result.weekday ?? 1) }));
  const weekdaysWord = $derived(t('edaV2.dr.weekdays', { day: result.weekday ?? 1 }));
  const timed = $derived(result.timed ? 'yes' : 'no');

  // ----------------------------------------------------------------------------------------------------------------
  // The sentence: the three answers in one line (DEC-ED-87).
  const range = $derived.by(() => {
    if (!firstDay || !lastDay || !result.lastAt) return '';
    if (step === 'week') return t('edaV2.dr.range', { first: weekYear(firstDay), last: weekYear(lastDay) });
    if (step === 'month') return t('edaV2.dr.range', { first: monthWords(firstDay, language), last: monthWords(lastDay, language) });
    const last = lastDay === today ? (result.timed ? t('edaV2.dr.todayAt', { time: timeOf(result.lastAt) }) : t('edaV2.today')) : dayWords(lastDay, language);
    return t('edaV2.dr.range', { first: dayWords(firstDay, language), last });
  });
  const trust = $derived.by(() => {
    const reliable = result.reliableSince;
    if (!reliable) return t('edaV2.dr.says.trust.none');
    if (!firstDay || reliable <= firstDay) return t('edaV2.dr.says.trust.all', { day: dayWords(reliable, language) });
    return t('edaV2.dr.says.trust.before', { length: lengthWords(Math.round((msOf(reliable) - msOf(firstDay)) / DAY_MS)), rows: result.beforeRows ?? 0, day: dayWords(reliable, language) });
  });
  /** The value off its step with the most rows (DEC-ED-91). */
  const offDay = $derived(result.off && result.off.values > 0 ? (result.off.top[0]?.day ?? null) : null);

  // ----------------------------------------------------------------------------------------------------------------
  // The dates (DEC-ED-88): the tiles and the periods between them.
  const dates = $derived(datesOf(result));
  /** What a tile says: its label, its date, and the line under it. */
  function tileOf(tile: DateTile): { label: string; big: string; sub: string } {
    if (tile === 'reliable') return { label: t('edaV2.dr.tile.reliable'), big: result.reliableSince ? dayWords(result.reliableSince, language) : '', sub: '' };
    if (tile === 'first') {
      const day = firstDay ?? today;
      if (step === 'week') return { label: t('edaV2.dr.tile.first'), big: weekdayWords(day, language), sub: weekYear(day) };
      if (step === 'month') return { label: t('edaV2.dr.tile.first'), big: monthWords(day, language), sub: dayWords(day, language) };
      return { label: t('edaV2.dr.tile.first'), big: dayWords(day, language), sub: result.timed && result.firstAt ? timeOf(result.firstAt) : '' };
    }
    const big = step === 'week' ? `${weekdayWords(today, language)}, ${weekWords(today)}` : dayWords(today, language);
    if (!lastDay || !result.lastAt) return { label: t('edaV2.dr.tile.today'), big, sub: t('edaV2.dr.tile.noValue') };
    if (step === 'week') return { label: t('edaV2.dr.tile.today'), big, sub: t('edaV2.dr.tile.last', { at: `${weekdayMonthWords(lastDay, language)}, ${weekWords(lastDay)}` }) };
    if (step === 'day' && lastDay === today) return { label: t('edaV2.dr.tile.today'), big, sub: t('edaV2.dr.tile.soFar', { time: result.timed ? timeOf(result.lastAt) : t('edaV2.today'), rows: rowsToday(result) }) };
    const at = step === 'day' && result.timed ? `${dayWords(lastDay, language)}, ${timeOf(result.lastAt)}` : dayWords(lastDay, language);
    return { label: t('edaV2.dr.tile.today'), big, sub: t('edaV2.dr.tile.last', { at }) };
  }
  /** What a period between two tiles says under its line. */
  function linkNote(link: DateLink): string {
    if (link.kind === 'before') return t('edaV2.dr.link.before', { share: percent(link.share) });
    if (link.kind === 'whole') return t('edaV2.dr.link.whole');
    return link.allTrusted ? t('edaV2.dr.link.all') : t('edaV2.dr.link.from', { share: percent(link.share) });
  }
  const columns = $derived(dates.tiles.map(() => 'minmax(0, 1.2fr)').join(' minmax(0, 1fr) '));

  // ----------------------------------------------------------------------------------------------------------------
  // The step (DEC-ED-91) and its evidence.
  const evidence = $derived.by(() => {
    if (step === 'day') return t('edaV2.dr.step.day', { timed, share: percent(result.rows > 0 ? result.timedRows / result.rows : 0, 1), weekdays: result.weekdays, values: result.values, days: daysUpToToday(result) });
    if (!result.off || result.off.values === 0) return t('edaV2.dr.step.all', { values: result.values, where, timed });
    return t('edaV2.dr.step.some', { on: count(result.onStep), values: result.values, where, timed });
  });
  const offWords = $derived.by(() => {
    if (!result.off || !offDay) return '';
    const day = weekdayWords(offDay, language);
    return result.off.values === 1 ? t('edaV2.dr.step.off', { where, day, rows: result.off.rows }) : t('edaV2.dr.step.offMany', { where, values: result.off.values, rows: result.off.rows, day });
  });

  // ----------------------------------------------------------------------------------------------------------------
  // The last 8 weeks (DEC-ED-89): a bar a step, the limit and today, what is missing.

  /** The colours the chart draws beyond its theme, read from the tokens of the page, again when it turns light or dark. */
  let themed = $state(0);
  onMount(() => {
    const observer = new MutationObserver(() => (themed += 1));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => observer.disconnect();
  });
  const colours = $derived.by(() => {
    void themed;
    const read = (name: `--${string}`, fallback: string) => (typeof document === 'undefined' ? fallback : token(name) || fallback);
    return { warn: read('--signal-warn', '#B07A28'), text: read('--text-primary', '#1F1F1F'), paper: read('--surface-solid', '#FFFFFF'), olive: read('--col-olive', '#6B7A3A') };
  });
  const faint = (colour: string, opacity: number): string => {
    try {
      return withOpacity(colour, opacity);
    } catch {
      return colour;
    }
  };

  const middle = (bar: StepBar) => (msOf(bar.start) + msOf(bar.end)) / 2;
  const lastStep = $derived(lastDay ? stepStart(step, lastDay) : null);
  const missing = $derived(missingSteps(result, recent.bars));
  /** The words of a bar on its axis: the day, today, or the week with its Monday, or the month. */
  const tickWords = (bar: StepBar): string =>
    step === 'day' ? (bar.start === today ? t('edaV2.today') : dayMonthWords(bar.start, language)) : step === 'week' ? `${weekWords(bar.start)} · ${dayMonthWords(bar.start, language)}` : monthWords(bar.start, language);

  /** The values of a bar in its tooltip: the step, its rows, whether it is behind, and that a click selects it. */
  function tip(params: unknown): string {
    const point = (Array.isArray(params) ? params : [params])[0] as { value?: [number, number] } | undefined;
    const bar = point?.value ? recent.bars.find((one) => middle(one) === point.value?.[0]) : undefined;
    if (!bar) return '';
    const head = step === 'day' ? weekdayWords(bar.start, language) : step === 'week' ? `${weekYear(bar.start)} · ${spanWords(bar.start, addDays(bar.end, -1), language)}` : monthWords(bar.start, language);
    const rows = bar.current ? t('edaV2.dr.tip.soFar', { count: bar.rows }) : bar.rows > 0 ? t('edaV2.sel.rows', { count: bar.rows }) : lastStep === null || bar.start > lastStep ? t('edaV2.dr.tip.behind') : t('edaV2.sel.noRows');
    return chartTip({ head, ...(bar.current ? { note: t('edaV2.vt.tip.notComplete') } : {}), lines: [rows], hint: t('edaV2.dr.tip.click', { step }) });
  }

  const option = $derived.by((): ChartOption => {
    const { warn, text, paper, olive } = colours;
    const bars = recent.bars;
    const from = msOf(recent.from);
    const to = msOf(recent.to);
    const data = bars.map((bar) => ({
      value: [middle(bar), bar.rows],
      ...(bar.current ? { itemStyle: bar.rows > 0 ? { color: paper, borderColor: olive, borderType: [3, 2], borderWidth: 1 } : { color: 'transparent', borderWidth: 0 } } : {}),
    }));
    const ticks = (step === 'day' ? bars.filter((bar) => new Date(msOf(bar.start)).getUTCDay() === 1 || bar.current) : bars).map(middle);
    const limitAt = msOf(verdict.limitDay);
    const gapFrom = Math.max(from, lastStep ? msOf(nextStep(step, lastStep)) : from);
    const gapWords = step === 'week' && missing.length > 0 && missing.length <= 4 ? missing.map((bar) => weekWords(bar.start)).join(', ') : stepsWords(verdict.missing ?? missing.length);
    const area = verdict.behind && gapFrom < msOf(current) ? [[{ xAxis: gapFrom, name: t('edaV2.dr.chart.missing', { list: gapWords }) }, { xAxis: msOf(current) }]] : [];
    const label = { show: true, position: 'end', fontSize: 11, fontWeight: 500 } as const;
    return {
      animation: false,
      // Room on the right for the label of today, at the very end of a step of a day.
      grid: [{ left: 44, right: step === 'day' ? 40 : 16, top: 24, bottom: 28 }],
      xAxis: [
        {
          type: 'time',
          min: from,
          max: to,
          axisLabel: {
            customValues: ticks,
            hideOverlap: true,
            formatter: (value: number) => {
              const bar = bars.find((one) => Math.abs(middle(one) - value) < DAY_MS / 4);
              return bar ? tickWords(bar) : '';
            },
          },
          axisTick: { customValues: ticks },
          axisPointer: { label: { show: false } },
        },
      ],
      yAxis: [{ type: 'value', min: 0, splitNumber: 3, minInterval: 1 }],
      tooltip: { trigger: 'axis', confine: true, axisPointer: { type: 'line' }, formatter: tip },
      brush: { xAxisIndex: [0], brushType: 'lineX', brushMode: 'single', transformable: true, removeOnClick: false, throttleType: 'debounce', throttleDelay: 60, toolbox: [] },
      series: [
        {
          id: 'rows',
          type: 'bar',
          barWidth: step === 'day' ? '68%' : '56%',
          itemStyle: { borderRadius: [2, 2, 0, 0] },
          emphasis: { disabled: true },
          data,
          markLine: {
            symbol: 'none',
            silent: true,
            animation: false,
            data: [
              ...(limitAt >= from && limitAt <= to
                ? [{ xAxis: limitAt, lineStyle: { color: warn, type: [4, 3] as number[], width: 1 }, label: { ...label, formatter: t('edaV2.dr.chart.limit', { limit: limitWords(limit) }), color: warn, align: 'right' as const, padding: [0, 6, 0, 0] } }]
                : []),
              { xAxis: msOf(today), lineStyle: { color: text, type: 'solid' as const, width: 1.5 }, label: { ...label, formatter: t('edaV2.today'), color: text, align: 'left' as const, padding: [0, 0, 0, 6] } },
            ],
          },
          markArea: { silent: true, itemStyle: { color: faint(warn, 0.14) }, label: { show: true, position: 'insideTop', distance: 18, color: warn, fontSize: 11.5, fontWeight: 500 }, data: area },
        },
      ],
    } as ChartOption;
  });
  const description = $derived(t('edaV2.dr.chart.label', { field, step, behind: verdict.behind ? 'yes' : 'no' }));

  // ----------------------------------------------------------------------------------------------------------------
  // A selection of whole steps (DEC-ED-92), and Zoom into this on it, on a period or on the value off its step.
  let selected = $state<ChartSelection | null>(null);
  let chart: ChartInstance | undefined;
  /** A step as the time on the chart, to tell a click from a drag. */
  const STEP_MS = $derived((step === 'day' ? 1 : step === 'week' ? 7 : 28) * DAY_MS);

  function select(range: readonly [number, number] | null): void {
    if (!range) {
      selected = null;
      chart?.dispatchAction({ type: 'brush', areas: [] });
      return;
    }
    const next = stepSelection(result, recent.bars, range[0], range[1]);
    if (!next) return;
    selected = next;
    chart?.dispatchAction({ type: 'brush', areas: [{ brushType: 'lineX', xAxisIndex: 0, coordRange: [...next.range] }] });
  }

  function brushed(event: BrushEndEvent): void {
    const range = event.areas[0]?.coordRange as readonly number[] | undefined;
    const [from, to] = [Number(range?.[0]), Number(range?.[1])];
    if (Number.isFinite(from) && Number.isFinite(to) && to - from > STEP_MS / 3) select([from, to]);
  }

  let restored = false;
  function ready(drawn: ChartInstance): void {
    chart = drawn;
    drawn.dispatchAction({ type: 'takeGlobalCursor', key: 'brush', brushOption: { brushType: 'lineX', brushMode: 'single' } });
    drawn.getZr().on('click', (event: { offsetX: number; offsetY: number }) => {
      const at = [event.offsetX, event.offsetY];
      if (!drawn.containPixel({ gridIndex: 0 }, at)) return;
      const time = Number(drawn.convertFromPixel({ xAxisIndex: 0 }, event.offsetX));
      const bar = recent.bars.find((one) => msOf(one.start) <= time && time < msOf(one.end));
      if (bar) select([msOf(bar.start), msOf(bar.start) + 1]);
    });
    if (selected) select(selected.range);
    if (!restored) {
      restored = true;
      restore();
    }
  }

  /** Back from Query: the part the address names selected again, and its query opened without running it. */
  function restore(): void {
    if (!part) return;
    if (part.kind === 'sel') {
      select([msOf(part.from), msOf(part.to) + 1]);
      zoomInto('sel', { from: part.from, to: part.to }, false);
    } else if (part.kind === 'period' || part.kind === 'off') zoomInto(part.kind, { from: part.from, to: part.to }, false);
  }

  /** Zoom into this: the query of a selection, a period between two dates, or the value off its step. */
  function zoomInto(kind: 'sel' | 'period' | 'off', stretch: Stretch, run = true): void {
    const period = spanWords(stretch.from, stretch.to, language);
    const label = t(kind === 'sel' ? 'edaV2.finding.sel' : kind === 'period' ? 'edaV2.finding.period' : 'edaV2.finding.off', { period });
    onzoom?.({ label, selection: selectionOf(field, stretch) }, { kind, from: stretch.from, to: stretch.to }, run);
  }

  /** The ISO weeks a selection of weeks covers, such as w46 – w48 2026. */
  const weeksOf = (one: ChartSelection): string => (step !== 'week' ? '' : one.from === one.to ? weekYear(one.from) : `${weekWords(one.from)} – ${weekYear(one.to)}`);
</script>

<div class="dr">
  <p class="says">
    {#if range}
      <Sentence key="edaV2.dr.says.runs" values={{ range }} names={{ field }} />
      {#if verdict.behind}<b>{verdict.missing ? t('edaV2.dr.says.behind', { steps: stepsWords(verdict.missing) }) : t('edaV2.dr.says.behindAll')}</b>{t('edaV2.dr.says.look')}{:else}<b>{t('edaV2.dr.says.upToDate')}</b>.{/if}
    {:else}
      <Sentence key="edaV2.dr.says.empty" names={{ field }} />
    {/if}
    {t('edaV2.dr.says.step', { step, weekdays: weekdaysWord, timed })}
    {trust}
    {#if result.off && offDay}{t('edaV2.dr.says.off', { rows: result.off.rows, where, values: result.off.values, day: weekdayWords(offDay, language) })}{/if}
  </p>

  <section class="box" aria-label={t('edaV2.dr.dates')}>
    <div class="bhead"><h3>{t('edaV2.dr.dates')}</h3><span class="meta">{t('edaV2.dr.dates.about')}</span></div>
    <div class="dates" style:grid-template-columns={columns}>
      {#each dates.tiles as tile, index (tile)}
        {@const words = tileOf(tile)}
        <div class="tile">
          <span class="meta">{words.label}</span>
          <b>{words.big}</b>
          {#if tile === 'reliable'}
            {#if cardHref}<a class="tocard" href={cardHref} title={t('edaV2.dr.tile.card.title')}>{t('edaV2.dr.tile.card')} <Icon name="arrow-up-right" /></a>{:else}<span class="meta">{t('edaV2.dr.tile.card')}</span>{/if}
          {:else if words.sub}
            <span class="meta">{words.sub}</span>
          {/if}
          {#if tile === 'today' && result.after > 0}
            <span class="meta after">{t('edaV2.dr.tile.after', { count: result.after })} {#if impossibleHref}<a href={impossibleHref}>{t('edaV2.dr.tile.impossible')}</a>{:else}{t('edaV2.dr.tile.impossible')}{/if}</span>
          {/if}
        </div>
        {#if index < dates.tiles.length - 1}
          {@const link = dates.links[index]}
          {#if link}
            <div class="link" data-kind={link.kind}>
              {#if link.kind === 'none'}
                <span class="lt none">{t('edaV2.dr.link.none')}</span>
                <span class="line"></span>
              {:else}
                <span class="lt">{t('edaV2.dr.link.rows', { length: lengthWords(link.days), rows: link.rows })}</span>
                <span class="line"></span>
                <span class="meta">{linkNote(link)}</span>
                {#if onzoom}
                  <Button variant="outline" title={t('edaV2.dr.link.zoom.title')} onclick={() => zoomInto('period', { from: link.from, to: link.to })}><Icon name="magnifying-glass-plus" />{t('edaV2.zoom')}</Button>
                {/if}
              {/if}
            </div>
          {:else}
            <div class="link" data-kind="none"><span class="line"></span></div>
          {/if}
        {/if}
      {/each}
    </div>
    <div class="step">
      <span class="meta">{t('edaV2.dr.step')}</span>
      <span class="chip">{t('edaV2.dr.step.chip', { step, weekdays: weekdaysWord, timed })}</span>
      <span>{evidence}</span>
      {#if offDay}
        {@const day = offDay}
        <span class="off">
          <Icon name="warning-fill" />{offWords}
          {#if onzoom}
            <button type="button" class="offzoom" title={t('edaV2.dr.step.off.title')} onclick={() => zoomInto('off', { from: day, to: day })}><Icon name="magnifying-glass-plus" />{t('edaV2.zoom')}</button>
          {/if}
        </span>
      {/if}
      <span class="meta then">{t('edaV2.dr.step.default', { limit: limitWords(BEHIND_DEFAULT[step]) })}</span>
    </div>
  </section>

  <section class="box" aria-label={t('edaV2.dr.recent')}>
    <div class="bhead">
      <h3>{t('edaV2.dr.recent')}</h3>
      <span class="meta">{t('edaV2.dr.recent.about', { step })}</span>
      <span class="bright">
        {#if verdict.behind}
          <span class="tone attention"><Icon name="warning-fill" />{verdict.missing ? t('edaV2.dr.verdict.behind', { steps: stepsWords(verdict.missing) }) : t('edaV2.dr.verdict.older')}</span>
        {:else}
          <span class="tone healthy"><Icon name="check-circle-fill" />{t('edaV2.dr.verdict.ok')}</span>
        {/if}
        <label>
          {t('edaV2.dr.behindWhen')}
          <select {...NO_PASSWORD_MANAGER} value={limit} onchange={(event) => onlimit?.(event.currentTarget.value as BehindLimit)}>
            {#each BEHIND_LIMIT_KEYS as one (one)}<option value={one}>{limitWords(one)}</option>{/each}
          </select>
        </label>
      </span>
    </div>
    <span class="ctitle">{t('edaV2.dr.chart.title', { step })}</span>
    <Chart {option} {description} height={270} onready={ready} onbrushend={brushed} />
    <EdaSelectionBar
      {field}
      {fields}
      selection={selected}
      hint={t('edaV2.sel.hint.steps', { unit: step, note: note ? 'yes' : 'no' })}
      weeks={selected ? weeksOf(selected) : ''}
      zoom={onzoom && selected && selected.rows > 0 ? () => selected && zoomInto('sel', selected) : undefined}
      digHref={selected && digHref ? digHref(selectionOf(field, selected)) : undefined}
      onclear={() => select(null)}
      {note}
    />
  </section>
</div>

<style>
  /* A container: the dates follow the width of the result, not of the window. */
  .dr { display: grid; gap: 12px; min-width: 0; container-type: inline-size; }
  .says { margin: 0; max-width: 78ch; font-size: var(--text-body, 14px); line-height: 1.55; }
  .says b { font-weight: var(--weight-medium); }

  /* Two white frames on the grey of the result pane: the dates, and the last 8 weeks. */
  .box { padding: 14px 16px; border-radius: var(--radius-md); background: var(--surface-solid); min-width: 0; }
  .box > :global(.selon), .box > :global(.hint) { margin: 0 -16px -14px; }
  .bhead { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 14px; }
  .bhead h3 { margin: 0; font-size: var(--text-section); font-weight: var(--weight-semibold); }
  .meta { font-size: var(--text-meta); color: var(--text-muted); }
  .bright { display: inline-flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; margin-left: auto; font-size: var(--text-small); }
  .bright label { display: inline-flex; align-items: center; gap: 8px; color: var(--text-muted); }
  .bright select { font: inherit; font-size: var(--text-small); color: var(--text-primary); padding: 4px 8px; border: 1px solid var(--tint-active); border-radius: var(--radius-chip); background: var(--surface-solid); }

  /* The verdict as a tone (base.css .tone): healthy quiet, behind in the colour of a state that needs action. */
  .tone { display: inline-flex; align-items: center; gap: 4px; white-space: nowrap; font-size: var(--text-meta); font-weight: var(--weight-medium); padding: 2px 8px; border-radius: var(--radius-pill); }
  .tone :global(.icon) { font-size: 13px; }
  .healthy { color: var(--text-secondary); background: var(--tint-hover); }
  .attention { color: var(--signal-warn); background: color-mix(in srgb, var(--signal-warn) 14%, var(--surface-solid)); }

  /* The dates: tiles for the dates, links for the periods between them. */
  .dates { display: grid; align-items: center; gap: 0 10px; margin-top: 14px; }
  .tile { padding: 10px 14px 11px; border: 1px solid var(--tint-active); border-radius: var(--radius-md); background: var(--surface-sub); min-width: 0; }
  .tile .meta { display: block; }
  .tile b { display: block; margin: 2px 0 1px; font-size: var(--text-section); font-weight: var(--weight-semibold); }
  .tile a { color: var(--col-slate); text-decoration: none; font-size: var(--text-meta); }
  /* Not `.card`, which the app gives the ground of a card. */
  .tocard { display: inline-flex; align-items: center; gap: 4px; }
  .after { margin-top: 4px; }
  .link { display: flex; flex-direction: column; align-items: center; gap: 4px; min-width: 0; text-align: center; }
  .lt { font-size: var(--text-small); font-weight: var(--weight-medium); }
  .lt.none { color: var(--text-muted); font-weight: var(--weight-regular); }
  .line { align-self: stretch; height: 0; border-top: 3px solid var(--col-olive); }
  .link[data-kind='before'] .line { border-top: 2px dashed var(--text-muted); }
  .link[data-kind='none'] .line { border-top: 1px dotted var(--tint-active); }
  .link > :global(.button) { margin-top: 4px; }

  /* The step, in one line under the dates. */
  .step { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 12px; margin: 14px -16px 0; padding: 10px 16px 0; border-top: 1px solid var(--tint-hover); font-size: var(--text-small); }
  .chip { display: inline-flex; align-items: center; gap: 4px; padding: 2px 9px; border-radius: var(--radius-pill); background: var(--tint-hover); color: var(--text-secondary); font-size: var(--text-meta); font-weight: var(--weight-medium); }
  .off { display: inline-flex; align-items: center; gap: 8px; padding: 2px 4px 2px 10px; border-radius: var(--radius-pill); background: color-mix(in srgb, var(--signal-warn) 12%, var(--surface-solid)); color: var(--signal-warn); font-size: var(--text-meta); font-weight: var(--weight-medium); }
  .offzoom { display: inline-flex; align-items: center; gap: 4px; font: inherit; padding: 3px 10px; border: 0; border-radius: var(--radius-pill); background: var(--tint-hover); color: var(--text-primary); cursor: pointer; }
  .offzoom:hover { background: var(--tint-active); }
  .then { margin-left: auto; }

  /* The last 8 weeks, with the bar of a selection under it in the same frame. */
  .ctitle { display: block; margin: 12px 0 0 44px; font-size: var(--text-meta); color: var(--text-secondary); }
  @container (max-width: 560px) {
    .dates { grid-template-columns: 1fr !important; gap: 8px; }
    .line { display: none; }
  }
</style>
