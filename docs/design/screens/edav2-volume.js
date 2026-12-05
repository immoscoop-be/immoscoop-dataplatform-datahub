// edaV2, the result of Volume over time on a date, the first EDA-Probe drawn in the skeleton of a result (Max,
// 2026-12-05: "a to d yes, start with volume"): Data Hub's sentence on top, the chart over the whole width, the numbers
// in a strip under it. The chart is a real chart, drawn with Apache ECharts in the browser as SVG (the chart library
// decision of 2026-12-05), with ECharts' own behaviour where it has one: its tooltip, its brush and the slider of its
// dataZoom as the overview of the whole history. On top of it a lane with the Notes the Notes table under it lists, each
// over the period it holds on. A click on a period, or a stretch dragged over the chart, is a selection: it snaps to the
// periods of the date and becomes a condition of the Row filter, which the page of the cell reads as a sentence with what
// to do next. Placeholder data, in the shape the EDA-Probe returns it: per period of the date, its rows, and for an
// aggregate the sum of the field that adds up.
// EDAV2.volume.has(which, field), .noun(which, field) gives the name of its period, .facts(which, field) gives { says,
// numbers }, and .mount(element, { which, field, fields, onSelect, onOpenNote }) draws the chart and returns
// { setNotes(notes), select(range), dispose() }.
(() => {
  const DAY = 86400000;
  const ms = (d) => Date.parse(`${d}T00:00:00Z`);
  const iso = (t) => new Date(t).toISOString().slice(0, 10);
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const day = (d) => { const [y, m, dd] = d.split('-'); return `${+dd} ${MONTHS[+m - 1]} ${y}`; };
  const fmt = (n) => Math.round(n).toLocaleString('en-GB');
  const TODAY = '2026-12-05';
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const quantile = (sorted, q) => { const p = (sorted.length - 1) * q; const lo = Math.floor(p); return sorted[lo] + (sorted[Math.min(lo + 1, sorted.length - 1)] - sorted[lo]) * (p - lo); };

  // The series of each Resource and date: its unit in days, its first and current period, and per period its rows and
  // the sum of lead_count where the Resource has a field that adds up.
  const SERIES = {};
  {
    // Weekly lead volume, week_start: 308 weeks from Monday 11 Jan 2021 to the current week of 30 Nov 2026, one row per
    // lead source that week; no partner before March 2025 (GAP-187), its week of 13 Oct 2025 loaded twice (ISS-232), nine
    // sources missing in the week of 26 Oct 2026 (GAP-225).
    const values = [];
    seed = 7;
    for (let k = 0; k < 308; k++) {
      const d = iso(ms('2021-01-11') + k * 7 * DAY);
      let rows = d < '2025-03-03' ? 31 : 32;
      const r = rnd(); if (r < 0.1) rows -= 1; else if (r > 0.92) rows += 1; else if (r > 0.985) rows += 2;
      let sum = (520 + k * 0.9) * (0.92 + 0.16 * rnd());
      const md = d.slice(5);
      if (md >= '12-21' && md <= '12-31') sum *= 0.55; else if (md <= '01-07') sum *= 0.8;
      if (d === '2025-10-13') { rows = 33; sum += 412; }
      if (d === '2026-10-26') { rows = 23; sum *= 0.7; }
      if (d === '2026-11-30') sum *= 0.4;
      values.push({ start: d, rows, sum: Math.round(sum) });
    }
    SERIES['weekly|week_start'] = { unit: 7, noun: ['week', 'weeks'], sumOf: 'lead_count', values, current: '2026-11-30', atStart: true };
  }
  {
    // Weekly lead volume, loaded_at: counted per week, as its settings say for an aggregate, from the week of 15 Apr 2024
    // to the week it ran, 2 Dec 2026; nothing loaded in the week of 8 Sep 2025, caught up the week after.
    const values = [];
    seed = 11;
    for (let k = 0, t = ms('2024-04-15'); t <= ms('2026-11-30'); k++, t += 7 * DAY) {
      const d = iso(t);
      let rows = 32 + (rnd() < 0.12 ? -1 : 0);
      let sum = (690 + k * 0.9) * (0.92 + 0.16 * rnd());
      const md = d.slice(5);
      if (md >= '12-28' || md <= '01-04') sum *= 0.6;
      if (d === '2025-09-08') { rows = 0; sum = 0; }
      if (d === '2025-09-15') { rows = 64; sum *= 2; }
      values.push({ start: d, rows, sum: Math.round(sum) });
    }
    SERIES['weekly|loaded_at'] = { unit: 7, noun: ['week', 'weeks'], sumOf: 'lead_count', values, current: '2026-11-30', moment: true };
  }
  {
    // Credit leads, created_at: an event, a row per credit lead, from 2 Jan 2023 to today; fewer on a day of the weekend.
    const values = [];
    seed = 23;
    for (let t = ms('2023-01-02'); t <= ms(TODAY); t += DAY) {
      const d = iso(t);
      const wd = new Date(t).getUTCDay();
      const base = (wd === 0 || wd === 6 ? 14 : 38) + (t - ms('2023-01-02')) / DAY * 0.004;
      let rows = base * (0.8 + 0.4 * rnd());
      if (d === TODAY) rows *= 0.4;
      values.push({ start: d, rows: Math.round(rows) });
    }
    SERIES['leads|created_at'] = { unit: 1, noun: ['day', 'days'], values, current: TODAY, moment: true };
  }
  const seriesOf = (which, field) => SERIES[`${which}|${field}`];
  const endOf = (s, d) => iso(ms(d) + s.unit * DAY);
  const periodName = (s, d) => (s.unit === 7 ? `the week of ${day(d)}` : day(d));

  // What Data Hub says, and the numbers per period of the date. A period without rows is a finding; a dip is for the
  // Owner to judge, so the fewest rows are named, not flagged.
  function facts(which, field) {
    const s = seriesOf(which, field);
    const done = s.values.filter((v) => v.start !== s.current);
    const empty = done.filter((v) => !v.rows);
    const rows = done.filter((v) => v.rows).map((v) => v.rows).sort((a, b) => a - b);
    const lo = Math.round(quantile(rows, 0.05)); const hi = Math.round(quantile(rows, 0.95));
    const fewest = done.filter((v) => v.rows).reduce((a, b) => (b.rows < a.rows ? b : a));
    const [one, many] = s.noun;
    const runs = []; // the periods without rows, joined into stretches
    empty.forEach((v) => { const last = runs[runs.length - 1]; if (last && ms(v.start) - ms(last.to) === s.unit * DAY) last.to = v.start; else runs.push({ from: v.start, to: v.start }); });
    const stretch = (r) => (r.from === r.to ? periodName(s, r.from) : `from ${day(r.from)} to ${day(r.to)}`);
    const first = `${fmt(s.values.length)} ${many} from ${day(s.values[0].start)} to ${one === 'day' ? 'today' : `the current ${one}`}`;
    const low = fewest.rows < lo ? `; ${periodName(s, fewest.start)} has ${fewest.rows}, the fewest` : `, and none has fewer than ${fewest.rows}`;
    const says = `<b>${first}, ${empty.length ? `${empty.length} without rows: ${runs.map(stretch).join(', ')}` : 'none without rows'}.</b> A ${one} ${empty.length ? 'with rows ' : ''}usually has ${lo} to ${hi} rows${low}.`;
    const sums = done.filter((v) => v.rows).map((v) => v.sum).sort((a, b) => a - b);
    const numbers = [
      [many[0].toUpperCase() + many.slice(1), fmt(s.values.length)],
      ['Without rows', fmt(empty.length)],
      [`Rows a ${one}, usually`, `${lo} to ${hi}`],
      ['The fewest rows', `${fewest.rows}, ${day(fewest.start)}`],
      ...(s.sumOf ? [[`Leads a ${one}, median`, fmt(quantile(sums, 0.5))]] : []),
      [`The current ${one}`, 'not complete'],
    ];
    return { says, numbers };
  }

  // The start of the period a moment falls in, and the periods of the date a Note holds on, from its conditions on that
  // date, as [from, to) in milliseconds; none when it has no condition on it.
  const floorOf = (s, t) => { const o = ms(s.values[0].start); return o + Math.floor((t - o) / (s.unit * DAY)) * s.unit * DAY; };
  function periodOfNote(n, field, s) {
    const conds = n.where.filter((c) => c.field === field);
    if (!conds.length) return null;
    const P = s.unit * DAY;
    const ceil = (t) => { const f = floorOf(s, t); return f === t ? t : f + P; };
    let from = ms(s.values[0].start); let to = ms(s.current) + P;
    for (const c of conds) {
      const a = ms(c.values[0]); const b = c.values[1] && ms(c.values[1]);
      if (c.op === 'eq') { from = Math.max(from, ceil(a)); to = Math.min(to, ceil(a) + P); }
      else if (c.op === 'between') { from = Math.max(from, ceil(a)); to = Math.min(to, floorOf(s, b) + P); }
      else if (c.op === 'ge') from = Math.max(from, ceil(a));
      else if (c.op === 'gt') from = Math.max(from, floorOf(s, a) + P);
      else if (c.op === 'le') to = Math.min(to, floorOf(s, a) + P);
      else if (c.op === 'lt') to = Math.min(to, ceil(a));
      else return null;
    }
    return to > from ? [from, to] : null;
  }

  // The theme of the chart from the tokens of the page, light or dark, as ECharts takes it (registerTheme); the web app
  // makes it from tokens.css once, the prototype reads the tokens as the page has them.
  const probe = document.createElement('i');
  const colour = (v) => { if (!probe.isConnected) { probe.style.display = 'none'; document.body.append(probe); } probe.style.color = `var(${v})`; return getComputedStyle(probe).color; };
  const alpha = (c, a) => c.replace(/^rgb\((.*)\)$/, `rgba($1, ${a})`);
  function themeOf() {
    const C = { text: colour('--text-primary'), secondary: colour('--text-secondary'), muted: colour('--text-muted'), olive: colour('--col-olive'),
      slate: colour('--col-slate'), warn: colour('--signal-warn'), urgent: colour('--signal-urgent'), grid: colour('--tint-hover'), axis: colour('--tint-active'),
      paper: colour('--surface-solid'), sub: colour('--surface-sub') };
    const font = 'Poppins, system-ui, sans-serif';
    const name = `datahub-${document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'}`;
    window.echarts.registerTheme(name, {
      color: [C.olive, C.slate], backgroundColor: 'transparent',
      textStyle: { fontFamily: font, color: C.text },
      title: { textStyle: { fontFamily: font, fontSize: 11, fontWeight: 400, color: C.secondary } },
      timeAxis: { axisLine: { lineStyle: { color: C.axis } }, axisTick: { lineStyle: { color: C.axis } }, axisLabel: { color: C.muted, fontSize: 10.5 }, splitLine: { show: false } },
      valueAxis: { axisLine: { show: false }, axisTick: { show: false }, axisLabel: { color: C.muted, fontSize: 10.5 }, splitLine: { lineStyle: { color: C.grid } } },
      tooltip: { backgroundColor: C.paper, borderColor: C.axis, textStyle: { color: C.text, fontSize: 12 }, extraCssText: 'box-shadow: 0 4px 14px rgba(0,0,0,.12); border-radius: 8px;' },
      dataZoom: { backgroundColor: 'transparent', borderColor: C.axis, fillerColor: alpha(C.text, 0.06), handleStyle: { color: C.paper, borderColor: C.secondary },
        moveHandleStyle: { color: C.axis }, dataBackground: { lineStyle: { color: C.olive, opacity: 0.6 }, areaStyle: { color: C.olive, opacity: 0.18 } },
        selectedDataBackground: { lineStyle: { color: C.olive }, areaStyle: { color: C.olive, opacity: 0.3 } }, textStyle: { color: C.muted, fontSize: 10 }, brushSelect: false },
    });
    return { name, C };
  }

  const TYPE = { iss: ['ISS', '--signal-urgent'], gap: ['GAP', '--col-slate'], obs: ['OBS', '--text-secondary'] };

  function mount(el, { which, field, fields, onSelect = () => {}, onOpenNote = () => {} }) {
    const s = seriesOf(which, field);
    const { name, C } = themeOf();
    const chart = window.echarts.init(el, name, { renderer: 'svg' });
    const one = s.noun[0];
    const hasSum = Boolean(s.sumOf);
    const first = ms(s.values[0].start); const last = ms(endOf(s, s.current));
    // The grids from the top: the lane of the Notes, the leads, the rows. The main grid is the first axis, so that the
    // slider of the dataZoom draws its shadow.
    const L = 56; const R = 18;
    const lane = { top: 30, height: 36 };
    const main = { top: 92, height: hasSum ? 132 : 192 };
    const rowsG = hasSum ? { top: 252, height: 44 } : null;
    const grid = [{ left: L, right: R, ...main }, ...(rowsG ? [{ left: L, right: R, ...rowsG }] : []), { left: L, right: R, ...lane }];
    const laneIdx = grid.length - 1;
    const xAxis = grid.map((g, i) => ({ type: 'time', gridIndex: i, min: first, max: last, axisLabel: { show: i === (rowsG ? 1 : 0), hideOverlap: true },
      axisTick: { show: i !== laneIdx }, axisLine: { show: i !== laneIdx }, axisPointer: { show: i !== laneIdx, label: { show: false } } }));
    const yAxis = [
      { type: 'value', gridIndex: 0, splitNumber: 3 },
      ...(rowsG ? [{ type: 'value', gridIndex: 1, splitNumber: 1, min: 0 }] : []),
      { id: 'lane', type: 'value', gridIndex: laneIdx, min: -0.5, max: 1.5, inverse: true, show: false },
    ];
    const done = s.values.filter((v) => v.start !== s.current);
    const tail = s.values.slice(-2);
    const line = (id, gi, key, colorOf, width) => [
      { id, name: id, type: 'line', xAxisIndex: gi, yAxisIndex: gi, showSymbol: false, sampling: 'lttb', lineStyle: { width, color: colorOf }, itemStyle: { color: colorOf },
        emphasis: { disabled: true }, data: done.map((v) => [ms(v.start), v[key]]) },
      { id: `${id}-tail`, name: `${id}, not complete`, type: 'line', xAxisIndex: gi, yAxisIndex: gi, showSymbol: false, lineStyle: { width, color: colorOf, type: [2, 3] },
        emphasis: { disabled: true }, tooltip: { show: false }, data: tail.map((v) => [ms(v.start), v[key]]) },
    ];
    // The periods without rows, in the warning colour: the finding of Volume over time.
    const empties = done.filter((v) => !v.rows).map((v) => [{ xAxis: ms(v.start) }, { xAxis: ms(endOf(s, v.start)) }]);
    const emptyArea = { silent: true, itemStyle: { color: alpha(C.warn, 0.22) }, data: empties };
    const mainKey = hasSum ? 'sum' : 'rows';
    // The Notes drawn in the lane, by the start of their period, and per Note its period and row: [from, to, row, n].
    let drawnNotes = [];
    let laneData = [];
    // A long history at a glance in the strip, the main chart on the last year: a day over years reads as a solid band.
    const many = s.values.length > 400;

    const titles = [
      { text: `Notes on a period of ${field}`, left: L, top: 12 },
      { text: hasSum ? `Leads a ${one}, the sum of ${s.sumOf}` : `Rows a ${one}: the credit leads it holds`, left: L, top: 74 },
      ...(rowsG ? [{ text: `Rows a ${one}, a row per lead source`, left: L, top: 234 }] : []),
    ];
    const option = {
      aria: { enabled: true, label: { description: `Volume over time on ${field}: ${hasSum ? 'the leads and the rows' : 'the rows'} per ${one}, from ${day(s.values[0].start)} to the current ${one}.` } },
      animation: false,
      title: titles,
      grid, xAxis, yAxis,
      axisPointer: { link: [{ xAxisIndex: 'all' }], lineStyle: { color: C.muted, width: 1 } },
      tooltip: { trigger: 'axis', confine: true, axisPointer: { type: 'line' }, formatter: tip },
      dataZoom: [{ type: 'slider', xAxisIndex: grid.map((_, i) => i), bottom: 8, height: 24, labelFormatter: (v) => day(iso(v)), showDetail: true, realtime: true,
        ...(many ? { startValue: ms(s.values[s.values.length - 365].start), endValue: last } : {}) }],
      brush: { xAxisIndex: rowsG ? [0, 1] : [0], brushType: 'lineX', brushMode: 'single', transformable: true, removeOnClick: false, throttleType: 'debounce', throttleDelay: 60,
        brushStyle: { color: alpha(C.text, 0.07), borderColor: C.secondary, borderWidth: 1 }, outOfBrush: { colorAlpha: 0.45 }, toolbox: [] },
      toolbox: { show: false },
      series: [
        ...line('main', 0, mainKey, C.olive, 1.7),
        ...(rowsG ? line('rows', 1, 'rows', C.slate, 1.4) : []),
        { id: 'empties', type: 'line', xAxisIndex: 0, yAxisIndex: 0, data: [], markArea: emptyArea, silent: true, tooltip: { show: false } },
        ...(rowsG ? [{ id: 'empties-rows', type: 'line', xAxisIndex: 1, yAxisIndex: 1, data: [], markArea: emptyArea, silent: true, tooltip: { show: false } }] : []),
        { id: 'band', type: 'line', xAxisIndex: 0, yAxisIndex: 0, data: [], silent: true, tooltip: { show: false }, markArea: { silent: true, data: [] } },
        ...(rowsG ? [{ id: 'band-rows', type: 'line', xAxisIndex: 1, yAxisIndex: 1, data: [], silent: true, tooltip: { show: false }, markArea: { silent: true, data: [] } }] : []),
        { id: 'notes', type: 'custom', xAxisIndex: laneIdx, yAxisIndex: yAxis.length - 1, clip: false, renderItem: noteBar, encode: { x: [0, 1], y: 2 }, data: [], tooltip: { trigger: 'item', formatter: noteTip } },
      ],
    };
    chart.setOption(option);
    chart.dispatchAction({ type: 'takeGlobalCursor', key: 'brush', brushOption: { brushType: 'lineX', brushMode: 'single' } });

    // A Note over the period it holds on: a bar in the colour of its type, at least a few pixels wide, cut to the window of
    // the chart. Its code inside it where it fits, else beside it where the lane leaves room, else only in its tooltip.
    const codeOf = (n) => `${TYPE[n.type][0]}-${n.n}`;
    const textW = (t) => t.length * 6.4;
    // The codes already placed in this drawing, per row, so that two codes never share the room between two bars; ECharts
    // draws the Notes in their order, by the start of their period.
    let placed = [];
    function noteBar(params, api) {
      const i = params.dataIndex; const n = drawnNotes[i]; const [, , row] = laneData[i];
      if (i === 0) placed = [];
      const box = params.coordSys; const lo = box.x; const hi = box.x + box.width;
      const px = (t) => api.coord([t, row]);
      let x0 = px(laneData[i][0])[0]; let x1 = px(laneData[i][1])[0]; const y = px(laneData[i][0])[1];
      if (x1 < lo || x0 > hi) return null;
      x0 = Math.max(lo, x0); x1 = Math.min(hi, x1);
      if (x1 - x0 < 6) { const c = (x0 + x1) / 2; x0 = Math.max(lo, c - 3); x1 = x0 + 6; }
      const h = Math.min(11, box.height / Math.max(1, lanes) - 3);
      const col = colour(TYPE[n.type][1]); const code = codeOf(n); const tw = textW(code);
      // the free room on its row, before and after it
      const same = laneData.map((d, j) => [d, j]).filter(([d, j]) => j !== i && d[2] === row);
      const next = Math.min(hi, ...same.filter(([d]) => d[0] >= laneData[i][1]).map(([d]) => Math.max(lo, px(d[0])[0])));
      const prev = Math.max(lo, ...same.filter(([d]) => d[1] <= laneData[i][0]).map(([d]) => Math.min(hi, px(d[1])[0])));
      const free = (a, b) => !placed.some((q) => q.row === row && q.a < b && a < q.b);
      let tx = null; const fill = col;
      if (x1 - x0 >= tw + 12) tx = x0 + 6;
      else if (next - x1 >= tw + 10 && free(x1, x1 + tw + 10)) tx = x1 + 5;
      else if (x0 - prev >= tw + 10 && free(x0 - tw - 10, x0)) tx = x0 - 5 - tw;
      if (tx !== null) placed.push({ row, a: tx - 4, b: tx + tw + 4 });
      return { type: 'group', children: [
        { type: 'rect', shape: { x: x0, y: y - h / 2, width: x1 - x0, height: h, r: 3 }, style: { fill: alpha(col, 0.18), stroke: col, lineWidth: 1 } },
        ...(tx === null ? [] : [{ type: 'text', silent: true, style: { text: code, x: tx, y, verticalAlign: 'middle', fontSize: 10.5, fontWeight: 500, fontFamily: 'Poppins, system-ui, sans-serif', fill } }]),
      ] };
    }
    function noteTip(p) {
      const n = drawnNotes[p.dataIndex];
      const [f, t] = [p.value[0], p.value[1] - DAY];
      return `<b>${codeOf(n)}</b> · ${n.title}<br><span style="opacity:.7">${f === t ? day(iso(f)) : `${day(iso(f))} – ${day(iso(t))}`} · a click opens the Note</span>`;
    }
    function tip(ps) {
      const p = ps.find((x) => x.seriesId === 'main' || x.seriesId === 'main-tail') || ps[0];
      if (!p) return '';
      const t = p.value[0]; const v = s.values.find((x) => ms(x.start) === t);
      if (!v) return '';
      const over = drawnNotes.filter((n, i) => laneData[i][0] <= t && t < laneData[i][1]);
      return `<b>${periodName(s, v.start)[0].toUpperCase()}${periodName(s, v.start).slice(1)}</b>${v.start === s.current ? ' · not complete' : ''}<br>`
        + `${hasSum ? `${fmt(v.sum)} leads · ` : ''}${fmt(v.rows)} rows${v.rows ? '' : ' · <span style="color:' + C.warn + '">no rows</span>'}`
        + (over.length ? `<br>${over.map(codeOf).join(', ')}` : '')
        + `<br><span style="opacity:.6">A click selects this ${one}</span>`;
    }
    // The Notes the table lists, those that hold on a period of this date, by the start of their period, each on the first
    // row of the lane where it does not overlap another; three rows at most.
    let lanes = 1;
    function setNotes(list) {
      drawnNotes = list.filter((n) => periodOfNote(n, field, s)).sort((a, b) => periodOfNote(a, field, s)[0] - periodOfNote(b, field, s)[0]);
      const ends = [];
      laneData = drawnNotes.map((n) => {
        const [f, t] = periodOfNote(n, field, s);
        let r = ends.findIndex((e) => e <= f);
        if (r < 0) r = Math.min(ends.length, 2);
        ends[r] = Math.max(ends[r] || 0, t);
        return [f, t, r, n.n];
      });
      lanes = Math.max(1, ends.length);
      const others = list.length - drawnNotes.length;
      chart.setOption({
        title: [{ text: `Notes on a period of ${field}${drawnNotes.length ? '' : ': none'}${others ? `  ·  ${others} more listed below hold on no period of it` : ''}` }],
        yAxis: [{ id: 'lane', max: Math.max(1.5, lanes - 0.5) }],
        series: [{ id: 'notes', data: laneData }],
      });
    }

    // A Note pointed at lights up its period over the chart, at least a few pixels wide; a click opens it.
    const bands = rowsG ? ['band', 'band-rows'] : ['band'];
    chart.on('mouseover', { seriesId: 'notes' }, (p) => {
      let [f, t] = laneData[p.dataIndex];
      const [x0, x1] = [chart.convertToPixel({ xAxisIndex: 0 }, f), chart.convertToPixel({ xAxisIndex: 0 }, t)];
      if (x1 - x0 < 6) { const c = (x0 + x1) / 2; f = chart.convertFromPixel({ xAxisIndex: 0 }, c - 3); t = chart.convertFromPixel({ xAxisIndex: 0 }, c + 3); }
      const col = colour(TYPE[drawnNotes[p.dataIndex].type][1]);
      chart.setOption({ series: bands.map((id) => ({ id, markArea: { silent: true, itemStyle: { color: alpha(col, 0.16) }, data: [[{ xAxis: f }, { xAxis: t }]] } })) });
    });
    chart.on('mouseout', { seriesId: 'notes' }, () => chart.setOption({ series: bands.map((id) => ({ id, markArea: { data: [] } })) }));
    chart.on('click', { seriesId: 'notes' }, (p) => onOpenNote(drawnNotes[p.dataIndex].n));

    // A selection: a stretch dragged with the brush, or a click on a period; it snaps to whole periods of the date, so that
    // what is selected is what its query returns, and becomes a condition of the Row filter on the date.
    const snap = (t) => floorOf(s, t);
    function select(range, quiet) {
      if (!range) { chart.dispatchAction({ type: 'brush', areas: [] }); if (!quiet) onSelect(null); return; }
      const a = Math.max(first, snap(range[0])); const b = Math.min(ms(s.current), snap(range[1] - 1));
      chart.dispatchAction({ type: 'brush', areas: [0, ...(rowsG ? [1] : [])].map((i) => ({ brushType: 'lineX', xAxisIndex: i, coordRange: [a, b + s.unit * DAY] })) });
      const inside = s.values.filter((v) => ms(v.start) >= a && ms(v.start) <= b);
      // The date holds the start of its period, as week_start does: the starts themselves; else every day of the periods.
      const lastDay = s.atStart ? b : b + (s.unit - 1) * DAY;
      const cond = a === lastDay ? { field, op: 'eq', values: [iso(a)] } : { field, op: 'between', values: [iso(a), iso(lastDay)] };
      if (!quiet) onSelect({ range: [a, b + s.unit * DAY], conds: [cond], periods: inside.length, noun: s.noun, rows: inside.reduce((x, v) => x + v.rows, 0), sum: hasSum ? inside.reduce((x, v) => x + v.sum, 0) : null, current: inside.some((v) => v.start === s.current) });
    }
    chart.on('brushEnd', (e) => { const area = e.areas && e.areas[0]; if (area && area.coordRange && area.coordRange[1] - area.coordRange[0] > DAY / 2) select(area.coordRange); });
    chart.getZr().on('click', (e) => {
      const at = [e.offsetX, e.offsetY];
      const gi = [0, ...(rowsG ? [1] : [])].find((i) => chart.containPixel({ gridIndex: i }, at));
      if (gi === undefined) return;
      const t = chart.convertFromPixel({ xAxisIndex: gi }, at[0]);
      if (t >= first && t < last) select([t, t + 1]);
    });

    const ro = new ResizeObserver(() => chart.resize());
    ro.observe(el);
    return { setNotes, select: (r) => select(r, true), dispose: () => { ro.disconnect(); chart.dispose(); }, chart };
  }

  window.EDAV2.volume = { has: (which, field) => Boolean(seriesOf(which, field)), noun: (which, field) => seriesOf(which, field).noun, facts, mount };
})();
