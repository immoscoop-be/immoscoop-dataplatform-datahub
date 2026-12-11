<script lang="ts">
  import { addDays, type Selection, stepAfter, type StrangeCase, volumeBlocksOf, type VolumeV2 } from '@datahub/contracts/eda';
  import type { Note, NoteType } from '@datahub/contracts/notes';
  import type { Condition, FilterField } from '@datahub/contracts/row-filter';
  import { NOTE_LOOK } from '@datahub/ui/components/notes.js';
  import { withOpacity } from '@datahub/ui/foundations/chartTheme.js';
  import Icon from '@datahub/ui/foundations/Icon.svelte';
  import { currentLanguage, t } from '@datahub/ui/foundations/texts.svelte.js';
  import { token } from '@datahub/ui/foundations/tokens.js';
  import Button from '@datahub/ui/primitives/Button.svelte';
  import Chart from '@datahub/ui/primitives/Chart.svelte';
  import { chartTip } from '@datahub/ui/primitives/chartTip.js';
  import type {
    BrushEndEvent,
    ChartElementEvent,
    ChartInstance,
    ChartOption,
    CustomSeriesRenderItemAPI,
    CustomSeriesRenderItemParams,
    CustomSeriesRenderItemReturn,
  } from '@datahub/ui/primitives/echarts.js';
  import { onMount, type Snippet, tick, untrack } from 'svelte';
  import {
    type CaseFilter,
    casesOf,
    caseWindow,
    type ChartSelection,
    DAY_MS,
    dayAt,
    dayWords,
    drawnBlocks,
    type DrawnSize,
    firstWindow,
    lastDayOf,
    laneOf,
    monthWords,
    msOf,
    noteOn,
    pairWords,
    periodStartOf,
    selectionOf,
    shownDays,
    spanWords,
    type Stretch,
    volumeSelection,
    weekdayName,
    weekdayOf,
    weekdayWords,
    wholePeriods,
    windowDays,
  } from '../lib/edaV2Results.js';
  import type { EdaPart } from '../lib/routes.js';
  import EdaSelectionBar from './EdaSelectionBar.svelte';

  /**
   * The result of Volume over time on a date, on the page of its cell (DEC-ED-81 to DEC-ED-86, FR-ED-09), as drawn in
   * docs/design/screens/edav2-volume.js: what Data Hub says; the chart of the rows per day, drawn per 7 to 28 days if
   * chosen, at most 365 points at a time with the zoom chart of the whole history under it; Zoom into this on what the
   * chart shows; a click or a drag selects whole blocks, read as a condition of the Row filter with what to do next
   * (DEC-ED-79); under it two halves, the common numbers per block size and the strange cases, each with Zoom in. The
   * figures are eda's (TR-ED-20). Given the Notes the Notes table under it lists, it draws them in a lane over the chart
   * (DEC-UX-420), each over its days: pointed at, its days light up on the chart, and a click opens it; a strange case a
   * Note of this EDA-Probe on this date holds on shows its code.
   *
   * A date whose rows come once a week or once a month is counted per that period (DEC-ED-120, DEC-ED-123), as drawn at
   * `?resource=weekly&cell=volume.week_start`: the step line at the top of the chart frame, drawn per 1 to 4 periods, its
   * texts in weeks or months, a last block that is not a whole one dashed, the Notes of the lane and a selection on whole
   * periods, and Zoom into this on selected periods counted per period and per group. A date counted per day is drawn as
   * before.
   */
  let {
    result,
    field,
    fields,
    groups = [],
    part,
    digHref,
    onzoom,
    note,
    notes,
    onopennote,
  }: {
    result: VolumeV2;
    field: string;
    /** The fields of the Resource, for the sentence of the Row filter. */
    fields: readonly FilterField[];
    /** The fields the Resource is grouped by, which Zoom into this on selected weeks or months counts per (DEC-ED-123 (5)). */
    groups?: readonly string[];
    /** The part of the result the address names, shown again as the page opens: what the chart showed, or a selection. */
    part?: EdaPart;
    digHref?: (selection: Selection) => string;
    /** Opens the query of a part of the result in the query sheet: on a click it runs, from the address it shows its last run. */
    onzoom?: (finding: { label: string; selection: Selection; perGroup?: true }, part: EdaPart, run: boolean) => void;
    /** Write a Note on what is selected, in the selection bar. */
    note?: Snippet<[ChartSelection, Condition[]]>;
    /** The Notes the Notes table lists, drawn in the lane over the chart (DEC-UX-420); without them, no lane. */
    notes?: readonly Note[];
    /** Opens a Note of the lane, by its code. */
    onopennote?: (code: string) => void;
  } = $props();

  const language = $derived(currentLanguage());
  const LOCALE = { nl: 'nl-BE', en: 'en-GB' } as const;
  const fmt = (value: number, digits = 0) => new Intl.NumberFormat(LOCALE[language], { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value);

  // What it counts per (DEC-ED-120): a day, or a week or a month, its texts then those of a period.
  const unit = $derived(result.unit);
  const periodic = $derived(unit !== 'day');
  /** The unit of a period as its texts select on it. */
  const per = $derived(unit === 'month' ? 'month' : 'week');
  /** The length of a period on the time axis: a day, a week, or a month as long as January. */
  const stepMs = $derived(unit === 'month' ? 31 * DAY_MS : unit === 'week' ? 7 * DAY_MS : DAY_MS);

  // How it is drawn: per day or per block, the filter of the strange cases, the case zoomed into, what the chart shows,
  // and what is selected on it.
  let size = $state<DrawnSize>(1);
  let filter = $state<CaseFilter>('all');
  let zoomedOn = $state<number | null>(null);
  /** The window the chart opens on, when it is drawn anew; a zoom afterwards is the chart's own (`shown`). */
  let windowAt = $state<Stretch | null>(null);
  let shown = $state<Stretch | null>(null);
  let selected = $state<ChartSelection | null>(null);
  let chart: ChartInstance | undefined;

  const days = $derived(shownDays(result));
  const firstDay = $derived(days[0]?.start ?? result.today);
  /** The last day shown, or per week or per month the start of the last period. */
  const lastDay = $derived(days.at(-1)?.start ?? result.today);
  /** The last day the chart covers: per week or per month the last day of its last period, today at the most. */
  const endDay = $derived(lastDayOf(result));
  /** Per week or per month, whether its last period holds today, not complete yet. */
  const open = $derived(periodic && stepAfter(unit, lastDay) > result.today);
  const blocks = $derived(drawnBlocks(result, size));
  /**
   * What the chart shows, as days: per week or per month its whole blocks, to the last day of the last, today at the most,
   * as the drawing reads it (edav2-volume.js); per day as it is.
   */
  const shownOf = (stretch: Stretch | null): Stretch | null => (stretch && periodic ? windowDays(blocks, msOf(stretch.from), msOf(stretch.to), endDay) : stretch);
  const view = $derived(shown ?? shownOf(windowAt ?? firstWindow(blocks)));

  // What Data Hub says: the days, those without rows, how many rows a day usually has and how many strange cases.
  const empty = $derived(result.empty.filter((one) => one <= result.today));
  const emptyList = $derived.by(() => {
    const named = empty.slice(0, 5).map((one) => dayWords(one, language)).join(', ');
    return empty.length > 5 ? t('edaV2.vt.says.more', { list: named, count: empty.length - 5 }) : named;
  });

  // ----------------------------------------------------------------------------------------------------------------
  // Weeks and months in words (DEC-ED-120, DEC-ED-123), as the drawing writes them.

  /** A period by its first day: the day of a week, or its month. */
  const periodWords = (start: string) => (unit === 'month' ? monthWords(start, language) : dayWords(start, language));
  /** The usual rows between two numbers, as one number when they round to the same. */
  const between = (low: number, high: number) => (fmt(low) === fmt(high) ? fmt(low) : t('edaV2.vt.p.between', { low: fmt(low), high: fmt(high) }));
  /** Periods from one to another, both counted: two weeks as a pair, 21 and 28 Jul 2025; months from the one to the other. */
  function periodsSpan(from: string, to: string, count: number): string {
    if (unit === 'month') return from === to ? monthWords(from, language) : `${monthWords(from, language)} – ${monthWords(to, language)}`;
    return count === 2 ? pairWords(from, to, language, t('edaV2.vt.p.and')) : spanWords(from, to, language);
  }
  /** The periods without rows, named: two weeks as a pair, else a list, the first five and how many more. */
  const periodsEmpty = $derived.by(() => {
    const first = empty[0];
    const second = empty[1];
    if (empty.length === 2 && unit === 'week' && first && second) return periodsSpan(first, second, 2);
    const named = empty.slice(0, 5).map(periodWords);
    if (empty.length > 5) return t('edaV2.vt.says.more', { list: named.join(', '), count: empty.length - 5 });
    return named.length < 2 ? named.join('') : `${named.slice(0, -1).join(', ')} ${t('edaV2.vt.p.and')} ${named.at(-1)}`;
  });
  /** Selected periods as a finding names them: the week of 10 Feb 2025, the weeks of 21 and 28 Jul 2025, a month or months. */
  const periodsFinding = (from: string, to: string, count: number) => t('edaV2.vt.p.finding', { unit: per, count, from: dayWords(from, language), span: periodsSpan(from, to, count) });
  /**
   * A period as its tooltip or a case names it: the week of a weekday, or its month. The weekday and its day come from Intl
   * as the cell per day writes them, "Mon, 10 Feb 2025", where the drawing writes "Mon 10 Feb 2025"; asked of Max.
   */
  const periodTitle = (start: string) => (unit === 'month' ? monthWords(start, language) : t('edaV2.vt.p.case.week', { count: 1, from: weekdayWords(start, language), span: '' }));

  /** A strange case per week or per month in words: its periods, its rows, and what the periods around it usually have. */
  function periodCaseWords(one: StrangeCase, ratio: string): { title: string; value: string; why: string } {
    const count = one.days;
    const usual = between(one.usual.p25, one.usual.p75);
    const median = fmt(one.usual.median);
    return {
      title: count === 1 ? periodTitle(one.from) : unit === 'month' ? periodsSpan(one.from, one.until, count) : t('edaV2.vt.p.case.week', { count, from: '', span: periodsSpan(one.from, one.until, count) }),
      value: t('edaV2.vt.p.case.value', { many: count > 1 && one.kind !== 'none' ? 'yes' : 'no', perPeriod: fmt(one.rows / count), unit: per, rows: one.rows }),
      why:
        one.kind === 'none'
          ? t('edaV2.vt.p.case.none', { count, unit: per, usual })
          : count === 1
            ? t('edaV2.vt.p.case.one', { unit: per, usual, ratio, median })
            : t('edaV2.vt.p.case.many', { count, unit: per, kind: one.kind, ratio, median }),
    };
  }

  /** A strange case in words: its day or period, its rows, and what the days around it usually have (DEC-ED-93 (3)). */
  function caseWords(one: StrangeCase): { title: string; value: string; why: string } {
    const average = one.rows / one.days;
    const ratio = new Intl.NumberFormat(LOCALE[language], { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(one.usual.median > 0 ? average / one.usual.median : 0);
    if (periodic) return periodCaseWords(one, ratio);
    const usual = { p25: fmt(one.usual.p25), p75: fmt(one.usual.p75), median: fmt(one.usual.median), weekday: weekdayName(one.from, language) };
    return {
      title: one.days === 1 ? weekdayWords(one.from, language) : spanWords(one.from, one.until, language),
      value: t('edaV2.vt.case.value', { days: one.days, rows: one.rows, perDay: fmt(average) }),
      why:
        one.kind === 'none'
          ? t('edaV2.vt.case.none', { days: one.days, ...usual })
          : one.days === 1
            ? t('edaV2.vt.case.one', { ...usual, ratio })
            : t('edaV2.vt.case.many', { days: one.days, kind: one.kind, ratio, median: usual.median }),
    };
  }
  const KIND_ICON = { higher: 'arrow-up', lower: 'arrow-down', none: 'prohibit' } as const;

  // ----------------------------------------------------------------------------------------------------------------
  // The chart (DEC-ED-82): the rows per point, the current one, not complete, dashed; the zoom chart of the whole history.

  /** The values of a point in its tooltip (DEC-ED-86): the day or the block, its rows, and that a click selects it. */
  function tip(params: unknown): string {
    const point = (Array.isArray(params) ? params : [params]).find((one: { seriesId?: string }) => one.seriesId === 'rows' || one.seriesId === 'tail') as { value: [number, number] } | undefined;
    const block = point ? blocks.find((one) => msOf(one.start) === point.value[0]) : undefined;
    if (!block) return '';
    if (periodic) {
      const until = addDays(block.end, -1) < result.today ? addDays(block.end, -1) : result.today;
      return chartTip({
        head: size === 1 ? periodTitle(block.start) : t('edaV2.vt.p.tip.block', { period: spanWords(block.start, until, language), size, unit: per }),
        ...(block.complete ? {} : { note: t('edaV2.vt.tip.notComplete') }),
        lines: [t('edaV2.sel.rows', { count: block.rows })],
        hint: t('edaV2.vt.p.tip.click', { size, unit: per }),
      });
    }
    const head = size === 1 ? weekdayWords(block.start, language) : t('edaV2.vt.tip.block', { period: spanWords(block.start, addDays(block.end, -1) < lastDay ? addDays(block.end, -1) : lastDay, language), days: size });
    return chartTip({
      head,
      ...(block.complete ? {} : { note: t('edaV2.vt.tip.notComplete') }),
      lines: [t('edaV2.sel.rows', { count: block.rows })],
      hint: t('edaV2.vt.tip.click', { days: size }),
    });
  }

  // ----------------------------------------------------------------------------------------------------------------
  // The lane of Notes (DEC-UX-420, edav2-volume.js): the Notes the Notes table lists that hold on a period of this date,
  // each over its days in the colour of its type, on the first of at most three rows where it overlaps no other, with its
  // code inside it where it fits, else beside it where its row leaves room, else only in its tooltip. Per week or per
  // month, widened to the whole periods it holds on, up to the end of the last (DEC-ED-123).

  const lane = $derived(
    periodic ? laneOf(notes ?? [], field, firstDay, addDays(stepAfter(unit, lastDay), -1), (stretch) => wholePeriods(result, stretch)) : laneOf(notes ?? [], field, firstDay, result.today),
  );
  /** The colours of the types and the font, read from the tokens of the page, again when it turns light or dark. */
  let themed = $state(0);
  onMount(() => {
    const observer = new MutationObserver(() => (themed += 1));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => observer.disconnect();
  });
  const look = $derived.by(() => {
    void themed;
    const read = (name: `--${string}`, fallback: string) => (typeof document === 'undefined' ? fallback : token(name) || fallback);
    return {
      font: read('--font-family', 'sans-serif'),
      weight: Number(read('--weight-medium', '500')),
      types: { issue: read(NOTE_LOOK.issue.colour, '#C4432F'), gap: read(NOTE_LOOK.gap.colour, '#4A7698'), observation: read(NOTE_LOOK.observation.colour, '#5E5852') } as Record<NoteType, string>,
    };
  });
  const faint = (colour: string, opacity: number): string => {
    try {
      return withOpacity(colour, opacity);
    } catch {
      return colour;
    }
  };
  /** Its title, the rows of the lane and its data, as the chart takes them: a Note from its first day to the end of its last. */
  const laneParts = $derived({
    title: t('edaV2.vt.lane', { field, drawn: lane.drawn.length > 0 ? 'some' : 'none', other: lane.other }),
    max: Math.max(1.5, lane.rows - 0.5),
    data: lane.drawn.map((one) => [msOf(one.from), msOf(one.to) + DAY_MS, one.row]),
    look,
  });

  /** Where the codes stand in the lane as it is drawn, so that two never overlap. */
  let placed: { row: number; from: number; to: number }[] = [];
  function noteBar(params: CustomSeriesRenderItemParams, api: CustomSeriesRenderItemAPI): CustomSeriesRenderItemReturn {
    const index = params.dataIndex;
    const one = lane.drawn[index];
    if (!one) return null;
    if (index === 0) placed = [];
    const box = params.coordSys as unknown as { x: number; width: number; height: number };
    const [low, high] = [box.x, box.x + box.width];
    const at = (time: number): [number, number] => api.coord([time, one.row]) as [number, number];
    const [start, y] = at(msOf(one.from));
    const [end] = at(msOf(one.to) + DAY_MS);
    if (end < low || start > high) return null;
    let [x0, x1] = [Math.max(low, start), Math.min(high, end)];
    if (x1 - x0 < 6) {
      const middle = (x0 + x1) / 2;
      x0 = Math.max(low, middle - 3);
      x1 = x0 + 6;
    }
    const height = Math.min(11, box.height / lane.rows - 3);
    const colour = look.types[one.note.type];
    const code = one.note.code;
    const width = code.length * 6.4;
    // Its code inside it where it fits, else beside it where its row leaves room, else only in its tooltip.
    const others = lane.drawn.filter((other, place) => place !== index && other.row === one.row);
    const next = Math.min(high, ...others.filter((other) => other.from > one.to).map((other) => Math.max(low, at(msOf(other.from))[0])));
    const previous = Math.max(low, ...others.filter((other) => other.to < one.from).map((other) => Math.min(high, at(msOf(other.to) + DAY_MS)[0])));
    const free = (from: number, to: number) => !placed.some((other) => other.row === one.row && other.from < to && from < other.to);
    let x: number | null = null;
    if (x1 - x0 >= width + 12) x = x0 + 6;
    else if (next - x1 >= width + 10 && free(x1, x1 + width + 10)) x = x1 + 5;
    else if (x0 - previous >= width + 10 && free(x0 - width - 10, x0)) x = x0 - 5 - width;
    if (x !== null) placed.push({ row: one.row, from: x - 4, to: x + width + 4 });
    return {
      type: 'group',
      children: [
        { type: 'rect', shape: { x: x0, y: y - height / 2, width: x1 - x0, height, r: 3 }, style: { fill: faint(colour, 0.18), stroke: colour, lineWidth: 1 } },
        ...(x === null ? [] : [{ type: 'text' as const, silent: true, style: { text: code, x, y, verticalAlign: 'middle' as const, fontSize: 10.5, fontWeight: look.weight, fontFamily: look.font, fill: colour } }]),
      ],
    };
  }

  /** A Note of the lane in its tooltip: its code and title, its days, and that a click opens it. */
  function noteTip(params: unknown): string {
    const one = lane.drawn[(params as { dataIndex: number }).dataIndex];
    if (!one) return '';
    return chartTip({ head: `${one.note.code} · ${one.note.title}`, lines: [spanWords(one.from, one.to, language)], hint: t('edaV2.vt.lane.tip') });
  }

  /** The lane as it is now, into the chart drawn, without drawing the rest again. */
  function drawLane(): void {
    if (!notes) return;
    const parts = laneParts;
    chart?.setOption({ title: [{ id: 'lane', text: parts.title }], yAxis: [{ id: 'lane', max: parts.max }], series: [{ id: 'notes', data: parts.data }] });
  }
  $effect(() => {
    void laneParts;
    untrack(drawLane);
  });

  /** A Note of the lane pointed at lights up its days over the chart; left, they go out. */
  function pointed(event: ChartElementEvent): void {
    if (event.seriesId !== 'notes') return;
    const one = lane.drawn[event.dataIndex];
    if (!one) return;
    const colour = look.types[one.note.type];
    chart?.setOption({ series: [{ id: 'band', markArea: { silent: true, itemStyle: { color: faint(colour, 0.16) }, data: [[{ xAxis: msOf(one.from) }, { xAxis: msOf(one.to) + DAY_MS }]] } }] });
  }
  function left(event: ChartElementEvent): void {
    if (event.seriesId === 'notes') chart?.setOption({ series: [{ id: 'band', markArea: { data: [] } }] });
  }
  function clicked(event: ChartElementEvent): void {
    if (event.seriesId !== 'notes') return;
    const one = lane.drawn[event.dataIndex];
    if (one) onopennote?.(one.note.code);
  }

  const option = $derived.by((): ChartOption => {
    const last = blocks.at(-1);
    const first = blocks[0];
    if (!first || !last) return { series: [] };
    const done = last.complete ? blocks : blocks.slice(0, -1);
    const tail = last.complete ? [] : blocks.slice(-2);
    const opening = untrack(() => windowAt) ?? firstWindow(blocks);
    // The lane of Notes over it, given the Notes: its title and the rows of the chart's own under it, as the prototype.
    const withLane = notes !== undefined;
    const now = untrack(() => laneParts);
    const [min, max] = [msOf(first.start), msOf(last.end)];
    return {
      animation: false,
      ...(withLane
        ? {
            title: [
              { id: 'lane', text: now.title, left: 52, top: 8 },
              { id: 'rows', text: chartTitle, left: 52, top: 74 },
            ],
          }
        : {}),
      grid: withLane ? [{ left: 52, right: 18, top: 94, bottom: 90 }, { left: 52, right: 18, top: 26, height: 36 }] : [{ left: 52, right: 18, top: 16, bottom: 90 }],
      xAxis: [
        { type: 'time', min, max, axisLabel: { hideOverlap: true }, axisPointer: { label: { show: false } } },
        ...(withLane ? [{ type: 'time' as const, gridIndex: 1, min, max, show: false, axisPointer: { show: false } }] : []),
      ],
      yAxis: [{ type: 'value', min: 0, splitNumber: 4 }, ...(withLane ? [{ id: 'lane', type: 'value' as const, gridIndex: 1, min: -0.5, max: now.max, inverse: true, show: false }] : [])],
      tooltip: { trigger: 'axis', confine: true, axisPointer: { type: 'line' }, formatter: tip },
      dataZoom: [
        {
          type: 'slider',
          xAxisIndex: withLane ? [0, 1] : [0],
          bottom: 12,
          height: 40,
          showDetail: true,
          realtime: true,
          labelFormatter: (value: number) => dayWords(dayAt(value), language),
          maxValueSpan: 364 * size * stepMs,
          minValueSpan: 6 * stepMs,
          ...(opening ? { startValue: msOf(opening.from), endValue: msOf(opening.to) } : {}),
        },
      ],
      brush: { xAxisIndex: [0], brushType: 'lineX', brushMode: 'single', transformable: true, removeOnClick: false, throttleType: 'debounce', throttleDelay: 60, toolbox: [] },
      series: [
        { id: 'rows', type: 'line', showSymbol: periodic ? blocks.length <= 120 : size > 7, symbolSize: 4, sampling: 'lttb', lineStyle: { width: 1.5 }, emphasis: { disabled: true }, data: done.map((block) => [msOf(block.start), block.rows]) },
        { id: 'tail', type: 'line', showSymbol: true, symbol: 'emptyCircle', symbolSize: 5, lineStyle: { width: 1.5, type: [2, 3] }, emphasis: { disabled: true }, tooltip: { show: false }, data: tail.map((block) => [msOf(block.start), block.rows]) },
        ...(withLane
          ? [
              { id: 'band', type: 'line' as const, data: [], silent: true, tooltip: { show: false }, markArea: { silent: true, data: [] } },
              // Its zlevel given: a custom series has none of its own, and a Note drawn anew after a zoom would lack one.
              { id: 'notes', type: 'custom' as const, xAxisIndex: 1, yAxisIndex: 1, zlevel: 0, clip: false, renderItem: noteBar, encode: { x: [0, 1], y: 2 }, data: now.data, tooltip: { trigger: 'item' as const, formatter: noteTip } },
            ]
          : []),
      ],
    };
  });
  const chartTitle = $derived(periodic ? t('edaV2.vt.p.chart.title', { size, unit: per }) : t('edaV2.vt.chart.title', { days: size }));
  const description = $derived(
    periodic
      ? t('edaV2.vt.p.chart.label', { field, size, unit: per, first: dayWords(firstDay, language), last: open ? t('edaV2.today') : dayWords(addDays(stepAfter(unit, lastDay), -1), language) })
      : t('edaV2.vt.chart.label', { field, days: size, first: dayWords(firstDay, language), last: lastDay === result.today ? t('edaV2.today') : dayWords(lastDay, language) }),
  );

  /** Selects the whole blocks a range touches, or nothing; the brush shows it. */
  function select(range: readonly [number, number] | null): void {
    if (!range) {
      selected = null;
      chart?.dispatchAction({ type: 'brush', areas: [] });
      return;
    }
    const next = volumeSelection(result, blocks, range[0], range[1]);
    if (!next) return;
    selected = next;
    chart?.dispatchAction({ type: 'brush', areas: [{ brushType: 'lineX', xAxisIndex: 0, coordRange: [...next.range] }] });
  }

  /** Shows a stretch of days on the chart. */
  function showDays(stretch: Stretch): void {
    chart?.dispatchAction({ type: 'dataZoom', startValue: msOf(stretch.from), endValue: msOf(stretch.to) });
    shown = shownOf(stretch);
  }

  function zoomed(): void {
    const zoom = (chart?.getOption() as { dataZoom?: { startValue?: number; endValue?: number }[] } | undefined)?.dataZoom?.[0];
    if (zoom?.startValue === undefined || zoom.endValue === undefined) return;
    shown = windowDays(blocks, zoom.startValue, zoom.endValue, endDay);
  }

  function brushed(event: BrushEndEvent): void {
    const range = event.areas[0]?.coordRange as readonly number[] | undefined;
    const [from, to] = [Number(range?.[0]), Number(range?.[1])];
    if (Number.isFinite(from) && Number.isFinite(to) && to - from > stepMs / 2) select([from, to]);
  }

  /** Each time the chart is drawn, in the language of the page: a drag selects, a click selects a block; what it showed and what was selected come back. */
  let restored = false;
  function ready(drawn: ChartInstance): void {
    chart = drawn;
    drawn.dispatchAction({ type: 'takeGlobalCursor', key: 'brush', brushOption: { brushType: 'lineX', brushMode: 'single' } });
    drawn.getZr().on('click', (event: { offsetX: number; offsetY: number }) => {
      const at = [event.offsetX, event.offsetY];
      if (!drawn.containPixel({ gridIndex: 0 }, at)) return;
      const time = Number(drawn.convertFromPixel({ xAxisIndex: 0 }, event.offsetX));
      const block = blocks.filter((one) => msOf(one.start) <= time + (msOf(one.end) - msOf(one.start)) / 2).at(-1);
      if (block) select([msOf(block.start), msOf(block.start) + 1]);
    });
    if (shown) showDays(shown);
    else shown = shownOf(windowAt ?? firstWindow(blocks));
    if (selected) select(selected.range);
    drawLane();
    if (!restored) {
      restored = true;
      restore();
    }
  }

  /** Back from Query: the part the address names shown again, and its query opened without running it. */
  function restore(): void {
    if (!part || (part.kind !== 'view' && part.kind !== 'sel')) return;
    if (part.kind === 'view') showDays({ from: part.from, to: part.to });
    else {
      if (shown && (part.to < shown.from || part.from > shown.to)) showDays({ from: part.from, to: part.to });
      select([msOf(part.from), msOf(addDays(part.to, 1))]);
    }
    zoomInto(part.kind, { from: part.from, to: part.to }, false);
  }

  /**
   * Zoom into this: the query of what the chart shows, or of what is selected (DEC-ED-86). Selected weeks or months are
   * named as such, and counted per period and per group (DEC-ED-123 (5)).
   */
  function zoomInto(kind: 'view' | 'sel', stretch: Stretch, run = true): void {
    if (periodic && kind === 'sel') {
      // Named by the first days of its periods, its last up to the day before the next (DEC-ED-126 (1)).
      const lastStart = periodStartOf(result, stretch.to);
      const count = days.filter((one) => one.start >= stretch.from && one.start <= lastStart).length;
      const period = periodsFinding(stretch.from, lastStart, count);
      onzoom?.({ label: t('edaV2.finding.sel', { period }), selection: selectionOf(field, stretch), perGroup: true }, { kind, from: stretch.from, to: stretch.to }, run);
      return;
    }
    const period = spanWords(stretch.from, stretch.to, language);
    onzoom?.({ label: t(kind === 'view' ? 'edaV2.finding.view' : 'edaV2.finding.sel', { period }), selection: selectionOf(field, stretch) }, { kind, from: stretch.from, to: stretch.to }, run);
  }

  /** Drawn per another block size: what the chart shows starts again from its last 365 points. */
  function drawPer(next: DrawnSize): void {
    windowAt = null;
    shown = null;
    zoomedOn = null;
    select(null);
    size = next;
  }

  /**
   * Zoom in on a strange case (DEC-ED-85): drawn per day, the case and a quarter of its length around it, the case
   * selected; per week or per month the same in its periods, at least 7 of them on either side (DEC-ED-123 (4)).
   */
  async function zoomIn(index: number): Promise<void> {
    const one = result.strange[index];
    if (!one) return;
    const around = caseWindow(one, firstDay, lastDay, unit);
    if (size !== 1) {
      drawPer(1);
      windowAt = around;
      await tick();
    }
    zoomedOn = index;
    showDays(around);
    select([msOf(one.from), msOf(addDays(one.until, 1))]);
  }

  function back(): void {
    zoomedOn = null;
    const opening = firstWindow(blocks);
    if (opening) showDays(opening);
    select(null);
  }

  // A selection of weeks or months under the chart (DEC-ED-123): its periods and its rows, 0 too, and its query per period
  // and per group.
  const periodCounts = (one: ChartSelection) =>
    [t('edaV2.sel.steps', { unit: one.unit, count: one.count }), t('edaV2.sel.rows', { count: one.rows }), ...(one.current ? [t('edaV2.sel.current', { unit: one.unit })] : [])].join(' · ');
  const groupsWords = $derived(groups.filter((one) => one !== field).join(', '));
</script>

<div class="vt">
  <p class="says">
    {#if periodic}
      <b
        >{t('edaV2.vt.p.says.head', {
          unit: per,
          count: days.length,
          first: periodWords(firstDay),
          last: periodWords(lastDay),
          current: open ? 'yes' : 'no',
          empty: empty.length,
          list: periodsEmpty,
        })}</b
      >
      {#if result.usual}{t('edaV2.vt.p.says.usual', { unit: per, usual: between(result.usual.p25, result.usual.p75) })}{/if}
      {t('edaV2.vt.p.says.cases', { unit: per, count: result.strange.length })}
    {:else}
      <b>{t('edaV2.vt.says.head', { days: days.length, first: dayWords(firstDay, language), last: lastDay === result.today ? t('edaV2.today') : dayWords(lastDay, language), empty: empty.length, list: emptyList })}</b>
      {#if result.usual}{t('edaV2.vt.says.usual', { p25: fmt(result.usual.p25), p75: fmt(result.usual.p75) })}{/if}
      {t('edaV2.vt.says.cases', { count: result.strange.length })}
    {/if}
  </p>

  <div class="box">
    {#if periodic && result.stepFound}
      {@const found = result.stepFound}
      <!-- The step it is counted per, as Date range says its step, with its evidence (DEC-ED-120, DEC-ED-123 (2)). -->
      <div class="step">
        <span class="meta">{t('edaV2.dr.step')}</span>
        <span class="stepchip">{t('edaV2.dr.step.chip', { step: unit, weekdays: t('edaV2.dr.weekdays', { day: weekdayOf(result) }), timed: 'no' })}</span>
        <span>{t('edaV2.vt.step.evidence', { all: found.onStep === found.days ? 'yes' : 'no', on: fmt(found.onStep), days: fmt(found.days), unit: per, day: weekdayOf(result) })}</span>
        <span class="meta then">{t('edaV2.vt.step.then', { unit: per })}</span>
      </div>
    {/if}
    <div class="tools">
      <span class="drawn">
        {t('edaV2.vt.drawn')}
        <span class="segs" role="group" aria-label={t('edaV2.vt.drawn.label')}>
          {#each volumeBlocksOf(unit) as one (one)}
            <button type="button" class="seg" class:on={size === one} aria-pressed={size === one} onclick={() => size !== one && drawPer(one)}
              >{periodic ? t('edaV2.vt.p.per', { size: one, unit: per }) : t('edaV2.vt.per', { days: one })}</button
            >
          {/each}
        </span>
      </span>
      {#if periodic}
        {@const tail = blocks.at(-1)}
        <!-- The dashed tail only when the last block is not complete: this week, or not a whole block (DEC-ED-123 (6)). -->
        <span class="legend"
          ><span><i></i>{t('edaV2.vt.legend.rows')}</span>{#if tail && !tail.complete}<span><i class="dash"></i>{t('edaV2.vt.p.legend.tail', { tail: open ? 'current' : 'part', unit: per })}</span
            >{/if}</span
        >
      {:else}
        <span class="legend"><span><i></i>{t('edaV2.vt.legend.rows')}</span><span><i class="dash"></i>{t('edaV2.vt.legend.today')}</span></span>
      {/if}
      <span class="right">
        {#if zoomedOn !== null}
          <Button variant="outline" onclick={back}
            ><Icon name="arrow-counter-clockwise" />{periodic ? t('edaV2.vt.p.back', { all: days.length <= 365 ? 'yes' : 'no', count: days.length, unit: per }) : t('edaV2.vt.back')}</Button
          >
        {/if}
        {#if onzoom && view}
          {@const at = view}
          <Button title={periodic ? t('edaV2.vt.p.zoom.title', { unit: per }) : t('edaV2.vt.zoom.title')} onclick={() => zoomInto('view', at)}
            ><Icon name="magnifying-glass-plus" />{t('edaV2.vt.zoom', { period: spanWords(at.from, at.to, language) })}</Button
          >
        {/if}
      </span>
    </div>
    {#if notes}
      <Chart {option} {description} height={400} onready={ready} onbrushend={brushed} ondatazoom={zoomed} onclick={clicked} onmouseover={pointed} onmouseout={left} />
    {:else}
      <span class="ctitle">{chartTitle}</span>
      <Chart {option} {description} height={330} onready={ready} onbrushend={brushed} ondatazoom={zoomed} />
    {/if}
    <EdaSelectionBar
      {field}
      {fields}
      selection={selected}
      hint={periodic ? t('edaV2.vt.p.sel.hint', { unit: per, note: note ? 'yes' : 'no' }) : t('edaV2.sel.hint.volume', { note: note ? 'yes' : 'no' })}
      counts={periodic ? periodCounts : undefined}
      zoomTitle={periodic ? t('edaV2.vt.p.sel.zoom.title', { unit: per, grouped: groupsWords ? 'yes' : 'no', groups: groupsWords }) : undefined}
      zoom={onzoom && selected ? () => selected && zoomInto('sel', selected) : undefined}
      digHref={selected && digHref ? digHref(selectionOf(field, selected)) : undefined}
      onclear={() => select(null)}
      {note}
    />
  </div>

  <div class="halves">
    <section class="half" aria-label={t('edaV2.vt.numbers')}>
      <h3>{t('edaV2.vt.numbers')}</h3>
      <span class="meta">{t('edaV2.vt.numbers.about')}</span>
      {#if result.numbers.length > 0}
        <div class="scroll">
          <table>
            <thead>
              <tr>
                <th scope="col">{t('edaV2.vt.numbers.per')}</th>
                <th scope="col">{t('edaV2.vt.numbers.average')}</th>
                <th scope="col">{t('edaV2.vt.numbers.sd')}</th>
                <th scope="col">{t('edaV2.vt.numbers.p25')}</th>
                <th scope="col">{t('edaV2.vt.numbers.median')}</th>
                <th scope="col">{t('edaV2.vt.numbers.p75')}</th>
              </tr>
            </thead>
            <tbody>
              {#each result.numbers as one (one.days)}
                <tr class:on={one.days === size}>
                  <th scope="row">{periodic ? t('edaV2.vt.p.numbers.block', { size: one.days, unit: per }) : t('edaV2.vt.numbers.block', { days: one.days })}</th>
                  <td>{fmt(one.average, 1)}</td>
                  <td>± {fmt(one.sd, 1)} · {fmt(one.average > 0 ? (one.sd / one.average) * 100 : 0)}%</td>
                  <td>{fmt(one.p25)}</td>
                  <td>{fmt(one.median)}</td>
                  <td>{fmt(one.p75)}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {:else}
        <p class="empty">{periodic ? t('edaV2.vt.p.numbers.none', { unit: per }) : t('edaV2.vt.numbers.none')}</p>
      {/if}
    </section>
    <section class="half" aria-label={t('edaV2.vt.cases')}>
      <h3>{t('edaV2.vt.cases')}</h3>
      <span class="meta">{periodic ? t('edaV2.vt.p.cases.about', { unit: per }) : t('edaV2.vt.cases.about')}</span>
      <div class="chips" role="group" aria-label={t('edaV2.vt.cases.show')}>
        {#each ['all', 'higher', 'lower', 'none'] as const as kind (kind)}
          <button type="button" class="chip" class:on={filter === kind} aria-pressed={filter === kind} onclick={() => (filter = kind)}>{t('edaV2.vt.filter', { kind, count: casesOf(result.strange, kind).length })}</button>
        {/each}
      </div>
      <ul class="cases">
        {#each casesOf(result.strange, filter) as one (one.from)}
          {@const index = result.strange.indexOf(one)}
          {@const words = caseWords(one)}
          {@const outside = view !== null && (one.until < view.from || one.from > view.to)}
          {@const looked = noteOn(lane.drawn, wholePeriods(result, { from: one.from, to: one.until }), 'volumeOverTime', field)}
          <li class="case" class:on={zoomedOn === index}>
            <div class="caset">
              <b>{words.title}</b>
              <span>{words.value}</span>
              <span class="pill"><Icon name={KIND_ICON[one.kind]} />{t('edaV2.vt.kind', { kind: one.kind })}</span>
              {#if looked}<span class="pill code" title={looked.title}>{looked.code}</span>{/if}
              <span class="meta">{words.why}{#if outside}{' · '}{t('edaV2.vt.case.outside')}{/if}</span>
            </div>
            <button type="button" class="zoomin" class:on={zoomedOn === index} aria-pressed={zoomedOn === index} onclick={() => zoomIn(index)}><Icon name="magnifying-glass-plus" />{t('edaV2.vt.case.zoom')}</button>
          </li>
        {:else}
          <li class="none">{t('edaV2.vt.cases.empty')}</li>
        {/each}
      </ul>
    </section>
  </div>
</div>

<style>
  /* A container: the halves and the strange cases follow the width of the result, not of the window. */
  .vt { display: grid; gap: 12px; min-width: 0; container-type: inline-size; }
  .says { margin: 0; max-width: 78ch; font-size: var(--text-body, 14px); line-height: 1.55; }
  .says b { font-weight: var(--weight-medium); }
  .box { padding: 10px 12px 0; border-radius: var(--radius-md); background: var(--surface-solid); min-width: 0; }
  .box > :global(.selon), .box > :global(.hint) { margin: 0 -12px; }

  /* The tools of the chart: Drawn per, the legend, and on the right what the chart shows now. */
  .tools { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 18px; padding: 2px 4px 0; font-size: var(--text-small); }
  .drawn { display: inline-flex; align-items: center; gap: 8px; color: var(--text-muted); }
  .segs { display: inline-flex; gap: 2px; padding: 3px; border-radius: var(--radius-pill); background: var(--tint-hover); }
  .seg { font: inherit; font-size: var(--text-small); color: var(--text-secondary); padding: 4px 11px; border: 0; border-radius: var(--radius-pill); background: none; cursor: pointer; }
  .seg.on { color: var(--surface-solid); background: var(--text-primary); font-weight: var(--weight-medium); }
  .legend { display: inline-flex; align-items: center; gap: 14px; color: var(--text-secondary); font-size: var(--text-meta); }
  .legend i { display: inline-block; width: 18px; height: 0; border-top: 2px solid var(--col-olive); vertical-align: middle; margin-right: 6px; }
  .legend i.dash { border-top-style: dashed; }
  .right { display: inline-flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-left: auto; }
  .ctitle { display: block; margin: 10px 0 0 52px; font-size: var(--text-meta); color: var(--text-secondary); }

  /* The step a week or a month is counted per, at the top of the chart frame (edav2-volume.css, .vt-step). */
  .step { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 12px; margin: 0 -12px 10px; padding: 2px 16px 10px; border-bottom: 1px solid var(--tint-hover); font-size: var(--text-small); }
  .step .meta { color: var(--text-muted); font-size: var(--text-meta); }
  .step .then { margin-left: auto; }
  .stepchip { display: inline-flex; align-items: center; gap: 4px; padding: 2px 9px; border-radius: var(--radius-pill); background: var(--tint-hover); color: var(--text-secondary); font-size: var(--text-meta); font-weight: var(--weight-medium); }

  /* Two halves under the chart, one under the other where the result is too narrow for the table of numbers. */
  .halves { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 12px; align-items: start; }
  @container (max-width: 820px) { .halves { grid-template-columns: minmax(0, 1fr); } }
  .half { padding: 14px 16px 12px; border-radius: var(--radius-md); background: var(--surface-solid); min-width: 0; }
  .half h3 { margin: 0; font-size: var(--text-section); font-weight: var(--weight-semibold); }
  .half > .meta { display: block; margin: 2px 0 10px; color: var(--text-muted); font-size: var(--text-meta); }
  .empty { margin: 0; color: var(--text-muted); font-size: var(--text-small); }

  /* The common numbers: a row per block size, the block drawn now marked. */
  .scroll { overflow-x: auto; }
  table { width: 100%; border-collapse: collapse; font-size: var(--text-small); font-variant-numeric: tabular-nums; }
  th, td { padding: 8px 6px; text-align: right; border-bottom: 1px solid var(--tint-hover); white-space: nowrap; }
  thead th { font-weight: var(--weight-medium); font-size: var(--text-meta); color: var(--text-muted); }
  th:first-child { text-align: left; }
  tbody th { font-weight: var(--weight-regular); }
  tbody tr:last-child th, tbody tr:last-child td { border-bottom: 0; }
  tr.on th, tr.on td { background: var(--tint-hover); }
  tr.on th { font-weight: var(--weight-medium); border-radius: var(--radius-chip) 0 0 var(--radius-chip); }
  tr.on td:last-child { border-radius: 0 var(--radius-chip) var(--radius-chip) 0; }

  /* The strange cases: chips to filter on their kind, a list with Zoom in. */
  .chips { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 8px; }
  .chip { font: inherit; font-size: var(--text-meta); padding: 4px 10px; border-radius: var(--radius-pill); border: 1px solid var(--tint-active); background: none; color: var(--text-secondary); cursor: pointer; }
  .chip.on { background: var(--text-primary); border-color: var(--text-primary); color: var(--surface-solid); }
  .cases { list-style: none; margin: 0; padding: 0; }
  .case { display: flex; align-items: center; gap: 12px; padding: 9px 8px; border-bottom: 1px solid var(--tint-hover); border-radius: var(--radius-chip); }
  .case:last-child { border-bottom: 0; }
  .case.on { background: var(--tint-hover); }
  .caset { flex: 1 1 auto; min-width: 0; font-size: var(--text-small); display: flex; flex-wrap: wrap; align-items: center; gap: 2px 8px; }
  .caset b { font-weight: var(--weight-medium); }
  .caset .meta { flex-basis: 100%; color: var(--text-muted); font-size: var(--text-meta); }
  .pill { display: inline-flex; align-items: center; gap: 4px; padding: 1px 8px; border-radius: var(--radius-pill); font-size: var(--text-meta); font-weight: var(--weight-medium); color: var(--signal-warn); background: color-mix(in srgb, var(--signal-warn) 14%, var(--surface-solid)); }
  /* The code of a Note of this EDA-Probe that holds on the case: someone looked at it already. */
  .pill.code { color: var(--text-secondary); background: var(--tint-hover); }
  /* A quiet button, as the prototype's small outline button: no border, its ground on hover. */
  .zoomin { flex: none; display: inline-flex; align-items: center; gap: 6px; font: inherit; font-size: var(--text-small); font-weight: var(--weight-medium); padding: 6px 12px; border-radius: var(--radius-pill); border: 0; background: var(--surface-solid); color: var(--text-primary); cursor: pointer; }
  .zoomin:hover { background: var(--tint-active); }
  .zoomin.on { background: var(--text-primary); color: var(--surface-solid); }
  .none { padding: 10px 8px; font-size: var(--text-small); color: var(--text-muted); }
  @container (max-width: 560px) {
    .right { margin-left: 0; }
    .case { flex-wrap: wrap; }
  }
</style>
