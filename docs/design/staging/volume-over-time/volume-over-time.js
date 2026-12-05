// Staging: the result of Volume over time on a date, as agreed with Max on 2026-12-05 (README.md next to this file).
// The volume of the date itself: how many rows a day it holds, never the sum of a field. Per day by default; 7, 14, 21 or
// 28 days from a Monday only change the drawing. At most 365 points at a time, with the zoom chart of the whole history
// always under it, its window on what the chart shows. Zoom into this for what the chart shows, and for a selection. Under the chart the common numbers per block
// size on the left, and the strange cases on the right: days and periods outside the moving window of the days around
// them, found on the days themselves, never drawn on the chart, each with Zoom in. Placeholder data only.
(() => {
  const DAY = 86400000;
  const ms = (d) => Date.parse(`${d}T00:00:00Z`);
  const iso = (t) => new Date(t).toISOString().slice(0, 10);
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const day = (t) => { const d = new Date(t); return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`; };
  const wday = (t) => `${WEEKDAYS[new Date(t).getUTCDay()]} ${day(t)}`;
  const span = (a, b) => {
    if (a === b) return day(a);
    const [x, y] = [new Date(a), new Date(b)];
    if (x.getUTCFullYear() !== y.getUTCFullYear()) return `${day(a)} – ${day(b)}`;
    if (x.getUTCMonth() !== y.getUTCMonth()) return `${x.getUTCDate()} ${MONTHS[x.getUTCMonth()]} – ${day(b)}`;
    return `${x.getUTCDate()} – ${day(b)}`;
  };
  const fmt = (n, digits = 0) => n.toLocaleString('en-GB', { minimumFractionDigits: digits, maximumFractionDigits: digits });
  const quantile = (sorted, q) => { const p = (sorted.length - 1) * q; const lo = Math.floor(p); return sorted[lo] + (sorted[Math.min(lo + 1, sorted.length - 1)] - sorted[lo]) * (p - lo); };
  const $ = (s) => document.querySelector(s);

  // ---- placeholder data: Credit leads, created_at, a row per credit lead, from Monday 4 Dec 2023 to today
  const FIELD = 'created_at';
  const TODAY = ms('2026-12-05');
  const FIRST = ms('2023-12-04');
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const days = [];
  for (let t = FIRST; t <= TODAY; t += DAY) {
    const wd = new Date(t).getUTCDay();
    days.push({ t, rows: Math.max(1, Math.round((wd === 0 || wd === 6 ? 36 : 38.5) + (rnd() - 0.5) * 12)) });
  }
  const at = (d) => days.findIndex((x) => x.t === ms(d));
  const set = (d, rows) => { days[at(d)].rows = rows; };
  set('2025-06-18', 104);
  set('2026-01-21', 37); set('2026-01-22', 9); set('2026-01-23', 39);
  set('2026-03-09', 37); set('2026-03-10', 81); set('2026-03-11', 35);
  set('2026-06-05', 33); set('2026-06-06', 0); set('2026-06-07', 31);
  set('2026-09-14', 131);
  for (let i = at('2026-10-26'); i <= at('2026-10-30'); i++) days[i].rows = 74 + Math.round(rnd() * 10);
  days[days.length - 1].rows = 14; // today, not complete
  const done = days.slice(0, -1); // every day but today

  // The Notes the Notes table under the result lists, drawn over the period they hold on (DEC-UX-420).
  const NOTES = [
    { code: 'GAP-31', type: 'gap', title: 'The partner feed was paused for a day', from: ms('2026-06-06'), to: ms('2026-06-06') },
    { code: 'OBS-12', type: 'obs', title: 'The spring campaign of the bank partners', from: ms('2026-10-26'), to: ms('2026-10-30') },
  ];

  // ---- the blocks a day, or of 7, 14, 21 or 28 days from a Monday: each a point on its first day
  function blocks(k) {
    const out = [];
    for (let i = 0; i < days.length; i += k) {
      const part = days.slice(i, i + k);
      out.push({ t: part[0].t, end: part[0].t + k * DAY, rows: part.reduce((a, d) => a + d.rows, 0), complete: part.length === k && part[part.length - 1].t < TODAY });
    }
    return out;
  }
  const unitWord = (k) => (k === 1 ? 'a day' : `per ${k} days`);

  // ---- the common numbers per block size, over the whole history, complete blocks only
  const SIZES = [1, 7, 14, 21, 28];
  const numbers = SIZES.map((k) => {
    const v = blocks(k).filter((b) => b.complete).map((b) => b.rows).sort((a, b) => a - b);
    const avg = v.reduce((a, b) => a + b, 0) / v.length;
    const sd = Math.sqrt(v.reduce((a, b) => a + (b - avg) ** 2, 0) / (v.length - 1));
    return { k, avg, sd, p25: quantile(v, 0.25), p50: quantile(v, 0.5), p75: quantile(v, 0.75) };
  });

  // ---- the strange cases, on the days themselves: outside P25 − 1.5 × IQR to P75 + 1.5 × IQR of the 28 days around
  // them, the 14 before and the 14 after; a day without rows always; strange days of one kind in a row join into one
  // period, compared with the 14 days before it and the 14 after it.
  function windowOf(i0, i1) {
    const w = [];
    for (let j = i0 - 14; j <= i1 + 14; j++) if (j >= 0 && j < done.length && (j < i0 || j > i1)) w.push(done[j].rows);
    w.sort((a, b) => a - b);
    const p25 = quantile(w, 0.25); const p75 = quantile(w, 0.75); const iqr = p75 - p25;
    return { p25, p50: quantile(w, 0.5), p75, iqr, lo: p25 - 1.5 * iqr, hi: p75 + 1.5 * iqr };
  }
  const kindOf = (i) => { const r = done[i].rows; const w = windowOf(i, i); return r === 0 ? 'none' : r > w.hi ? 'higher' : r < w.lo ? 'lower' : null; };
  const cases = [];
  for (let i = 0; i < done.length; i++) {
    const kind = kindOf(i);
    if (!kind) continue;
    const last = cases[cases.length - 1];
    if (last && last.kind === kind && last.i1 === i - 1) last.i1 = i; else cases.push({ kind, i0: i, i1: i });
  }
  cases.forEach((c) => {
    const w = windowOf(c.i0, c.i1);
    const part = done.slice(c.i0, c.i1 + 1); const n = part.length;
    const avg = part.reduce((a, d) => a + d.rows, 0) / n;
    c.from = done[c.i0].t; c.to = done[c.i1].t; c.n = n;
    c.value = n === 1 ? `${fmt(avg)} rows` : `${fmt(avg)} a day`;
    const ratio = (avg / w.p50).toFixed(1);
    c.why = c.kind === 'none' ? `No rows, while the days around it usually have ${fmt(w.p25)} to ${fmt(w.p75)}`
      : n === 1 ? `${ratio} × the median of the 28 days around it, ${fmt(w.p50)}`
        : `${n} days in a row ${c.kind === 'higher' ? 'above' : 'below'} the days around them; ${ratio} × their median, ${fmt(w.p50)}`;
    c.score = c.kind === 'higher' ? (avg - w.p75) / Math.max(1, w.iqr) : (w.p25 - avg) / Math.max(1, w.iqr);
    c.note = NOTES.find((nt) => nt.from <= c.to && c.from <= nt.to) || null;
  });
  cases.sort((a, b) => b.score - a.score);
  const KIND = { higher: ['Higher', 'ph-arrow-up'], lower: ['Lower', 'ph-arrow-down'], none: ['Without rows', 'ph-prohibit'] };

  // ---- the theme from the tokens of the page, light or dark (DEC-UX-418), read as the page has them
  const probe = document.createElement('i');
  const colour = (v) => { if (!probe.isConnected) { probe.style.display = 'none'; document.body.append(probe); } probe.style.color = `var(${v})`; return getComputedStyle(probe).color; };
  const alpha = (c, a) => c.replace(/^rgb\((.*)\)$/, `rgba($1, ${a})`);
  function theme() {
    const C = { text: colour('--text-primary'), secondary: colour('--text-secondary'), muted: colour('--text-muted'), olive: colour('--col-olive'), slate: colour('--col-slate'),
      warn: colour('--signal-warn'), grid: colour('--tint-hover'), axis: colour('--tint-active'), paper: colour('--surface-solid') };
    const font = 'Poppins, system-ui, sans-serif';
    const name = `staging-${document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'}`;
    window.echarts.registerTheme(name, {
      color: [C.olive], backgroundColor: 'transparent', textStyle: { fontFamily: font, color: C.text },
      title: { textStyle: { fontFamily: font, fontSize: 11, fontWeight: 400, color: C.secondary } },
      timeAxis: { axisLine: { lineStyle: { color: C.axis } }, axisTick: { lineStyle: { color: C.axis } }, axisLabel: { color: C.muted, fontSize: 10.5 }, splitLine: { show: false } },
      valueAxis: { axisLine: { show: false }, axisTick: { show: false }, axisLabel: { color: C.muted, fontSize: 10.5 }, splitLine: { lineStyle: { color: C.grid } } },
      tooltip: { backgroundColor: C.paper, borderColor: C.axis, textStyle: { color: C.text, fontSize: 12 }, extraCssText: 'box-shadow: 0 4px 14px rgba(0,0,0,.12); border-radius: 8px;' },
      dataZoom: { backgroundColor: 'transparent', borderColor: C.axis, fillerColor: alpha(C.text, 0.06), handleStyle: { color: C.paper, borderColor: C.secondary },
        moveHandleStyle: { color: C.axis }, dataBackground: { lineStyle: { color: C.olive, width: 1, opacity: 0.55 }, areaStyle: { color: C.olive, opacity: 0.2 } },
        selectedDataBackground: { lineStyle: { color: C.olive, width: 1, opacity: 0.9 }, areaStyle: { color: C.olive, opacity: 0.38 } }, textStyle: { color: C.muted, fontSize: 10 }, brushSelect: false },
    });
    return { name, C };
  }

  // ---- the page
  const state = { k: 1, selection: null, zoomedOn: null, filter: 'all' };
  let chart; let C;
  const toast = (text) => { const el = $('#vs-toast'); el.textContent = text; el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => { el.hidden = true; }, 2600); };

  function says() {
    const withRows = done.filter((d) => d.rows).map((d) => d.rows).sort((a, b) => a - b);
    const none = done.filter((d) => !d.rows);
    $('#vs-says').innerHTML = `<b>${fmt(days.length)} days from ${day(FIRST)} to today, ${none.length ? `${none.length} without rows: ${none.map((d) => day(d.t)).join(', ')}` : 'none without rows'}.</b> `
      + `A day usually has ${fmt(quantile(withRows, 0.25))} to ${fmt(quantile(withRows, 0.75))} rows. ${cases.length} strange cases: days or periods outside the days around them.`;
  }

  function drawNumbers() {
    $('#vs-numbers tbody').innerHTML = numbers.map((n) => `<tr class="${n.k === state.k ? 'on' : ''}"><th scope="row">${n.k === 1 ? 'A day' : `${n.k} days`}</th>`
      + `<td>${fmt(n.avg, 1)}</td><td>± ${fmt(n.sd, 1)} · ${fmt((n.sd / n.avg) * 100)}%</td><td>${fmt(n.p25)}</td><td>${fmt(n.p50)}</td><td>${fmt(n.p75)}</td></tr>`).join('');
  }

  function drawCases() {
    const count = (k) => cases.filter((c) => k === 'all' || c.kind === k).length;
    $('#vs-chips').innerHTML = [['all', 'All'], ['higher', 'Higher'], ['lower', 'Lower'], ['none', 'Without rows']]
      .map(([k, label]) => `<button type="button" class="vs-chip${state.filter === k ? ' on' : ''}" data-filter="${k}" aria-pressed="${state.filter === k}">${label} · ${count(k)}</button>`).join('');
    const list = cases.filter((c) => state.filter === 'all' || c.kind === state.filter);
    $('#vs-cases').innerHTML = list.map((c) => {
      const on = state.zoomedOn === c;
      const [label, icon] = KIND[c.kind];
      const out = c.to < windowNow()[0] || c.from > windowNow()[1];
      return `<li class="vs-case${on ? ' on' : ''}"><div class="vs-case-t"><b>${c.n === 1 ? wday(c.from) : span(c.from, c.to)}</b> <span>${c.value}</span>`
        + `<span class="pill warn"><i class="ph ${icon}"></i> ${label}</span>${c.note ? `<span class="pill" title="${c.note.title}">${c.note.code}</span>` : ''}`
        + `<span class="meta">${c.why}${out ? ' · outside what the chart shows now' : ''}</span></div>`
        + `<button type="button" class="btn-quiet outline sm${on ? ' is-on' : ''}" data-case="${cases.indexOf(c)}"><i class="ph ph-magnifying-glass-plus"></i> Zoom in</button></li>`;
    }).join('') || '<li class="vs-empty">No strange cases of this kind.</li>';
  }

  // what the chart shows now, as [from, to] of whole blocks
  function windowNow() {
    if (!chart) return [FIRST, TODAY];
    const dz = chart.getOption().dataZoom[0];
    const bs = blocks(state.k);
    const lo = dz.startValue ?? bs[0].t; const hi = dz.endValue ?? bs[bs.length - 1].t;
    const inside = bs.filter((b) => b.t >= lo - 1 && b.t <= hi + 1);
    if (!inside.length) return [lo, hi];
    return [inside[0].t, Math.min(TODAY, inside[inside.length - 1].end - DAY)];
  }
  function drawView() {
    const [a, b] = windowNow();
    $('#vs-view').innerHTML = `<i class="ph ph-magnifying-glass-plus"></i> Zoom into this · ${span(a, b)}`;
    $('#vs-back').hidden = !state.zoomedOn;
    drawCases();
  }

  function drawSelection() {
    const s = state.selection;
    $('#vs-selhint').hidden = Boolean(s);
    $('#vs-selon').hidden = !s;
    if (!s) return;
    const cond = s.from === s.to ? `<b>${FIELD}</b> is ${day(s.from)}` : `<b>${FIELD}</b> is from ${day(s.from)} until ${day(s.to)}`;
    const n = Math.round((s.to - s.from) / DAY) + 1;
    $('#vs-selt').innerHTML = `${cond}<span class="meta">${fmt(n)} ${n === 1 ? 'day' : 'days'} · ${fmt(s.rows)} rows${s.current ? ' · with today, not complete' : ''}</span>`;
  }

  // a selection snaps to whole blocks of the drawing, and is read as a condition of the Row filter (DEC-ED-79)
  function select(range, quiet) {
    if (!range) { state.selection = null; chart.dispatchAction({ type: 'brush', areas: [] }); drawSelection(); return; }
    const bs = blocks(state.k);
    const first = bs.filter((b) => b.end > range[0])[0]; const lastB = bs.filter((b) => b.t < range[1]).pop();
    if (!first || !lastB || lastB.t < first.t) return;
    const from = first.t; const to = Math.min(TODAY, lastB.end - DAY);
    const rows = days.filter((d) => d.t >= from && d.t <= to).reduce((x, d) => x + d.rows, 0);
    state.selection = { from, to, rows, current: to >= TODAY };
    if (!quiet) chart.dispatchAction({ type: 'brush', areas: [{ brushType: 'lineX', xAxisIndex: 0, coordRange: [from, lastB.end] }] });
    drawSelection();
  }

  function option() {
    const bs = blocks(state.k);
    const many = bs.length > 365;
    const cur = bs[bs.length - 1];
    const doneB = cur.complete ? bs : bs.slice(0, -1);
    const tail = cur.complete ? [] : bs.slice(-2);
    const lane = { top: 30, height: 22 };
    const main = { top: 84, bottom: 90 };
    const L = 52; const R = 18;
    return {
      aria: { enabled: true, label: { description: `Volume over time on ${FIELD}: the rows ${unitWord(state.k)}, from ${day(FIRST)} to today.` } },
      animation: false,
      title: [{ text: `Notes on a period of ${FIELD}`, left: L, top: 10 }, { text: `Rows ${unitWord(state.k)}`, left: L, top: 64 }],
      grid: [{ left: L, right: R, ...main }, { left: L, right: R, ...lane }],
      xAxis: [
        { type: 'time', gridIndex: 0, min: FIRST, max: cur.end, axisLabel: { hideOverlap: true }, axisPointer: { label: { show: false } } },
        { type: 'time', gridIndex: 1, min: FIRST, max: cur.end, show: false, axisPointer: { show: false } },
      ],
      yAxis: [{ type: 'value', gridIndex: 0, min: 0, splitNumber: 4 }, { type: 'value', gridIndex: 1, min: -0.5, max: 0.5, show: false }],
      axisPointer: { link: [{ xAxisIndex: 'all' }], lineStyle: { color: C.muted, width: 1 } },
      tooltip: { trigger: 'axis', confine: true, axisPointer: { type: 'line' }, formatter: tip },
      // the zoom chart: always there, the whole history, with the window of what the chart shows (at most 365 points)
      dataZoom: [{ type: 'slider', xAxisIndex: [0, 1], bottom: 12, height: 40, showDetail: true, realtime: true, labelFormatter: (v) => day(v),
        maxValueSpan: 364 * state.k * DAY, minValueSpan: 6 * DAY,
        ...(many ? { startValue: bs[bs.length - 365].t, endValue: cur.t } : { startValue: FIRST, endValue: cur.t }) }],
      brush: { xAxisIndex: [0], brushType: 'lineX', brushMode: 'single', transformable: true, removeOnClick: false, throttleType: 'debounce', throttleDelay: 60,
        brushStyle: { color: alpha(C.text, 0.07), borderColor: C.secondary, borderWidth: 1 }, outOfBrush: { colorAlpha: 0.45 }, toolbox: [] },
      toolbox: { show: false },
      series: [
        { id: 'rows', type: 'line', xAxisIndex: 0, yAxisIndex: 0, showSymbol: state.k > 7, symbolSize: 4, sampling: 'lttb', lineStyle: { width: 1.5, color: C.olive }, itemStyle: { color: C.olive },
          emphasis: { disabled: true }, data: doneB.map((b) => [b.t, b.rows]) },
        { id: 'tail', type: 'line', xAxisIndex: 0, yAxisIndex: 0, showSymbol: true, symbol: 'emptyCircle', symbolSize: 5, lineStyle: { width: 1.5, color: C.olive, type: [2, 3] },
          itemStyle: { color: C.olive }, emphasis: { disabled: true }, tooltip: { show: false }, data: tail.map((b) => [b.t, b.rows]) },
        { id: 'notes', type: 'custom', xAxisIndex: 1, yAxisIndex: 1, clip: true, renderItem: noteBar, encode: { x: [0, 1], y: 2 }, data: laneData(),
          tooltip: { trigger: 'item', formatter: (p) => `<b>${NOTES[p.dataIndex].code}</b> · ${NOTES[p.dataIndex].title}<br><span style="opacity:.7">${span(NOTES[p.dataIndex].from, NOTES[p.dataIndex].to)} · a click opens the Note</span>` } },
      ],
    };
  }
  function noteBar(params, api) {
    const [f, t, row, code] = laneData()[params.dataIndex];
    const box = params.coordSys; let x0 = api.coord([f, row])[0]; let x1 = api.coord([t, row])[0]; const y = api.coord([f, row])[1];
    if (x1 < box.x || x0 > box.x + box.width) return null;
    x0 = Math.max(box.x, x0); x1 = Math.min(box.x + box.width, x1);
    if (x1 - x0 < 6) { const c = (x0 + x1) / 2; x0 = c - 3; x1 = c + 3; }
    const col = colour(NOTES[params.dataIndex].type === 'gap' ? '--col-slate' : '--text-secondary');
    return { type: 'group', children: [
      { type: 'rect', shape: { x: x0, y: y - 6, width: x1 - x0, height: 12, r: 3 }, style: { fill: alpha(col, 0.18), stroke: col, lineWidth: 1 } },
      // its code after it, or before it where the lane ends too soon
      { type: 'text', silent: true, style: { text: code, x: x1 + 5 + code.length * 6.6 > box.x + box.width ? x0 - 5 : x1 + 5, align: x1 + 5 + code.length * 6.6 > box.x + box.width ? 'right' : 'left', y, verticalAlign: 'middle', fontSize: 10.5, fontWeight: 500, fontFamily: 'Poppins, system-ui, sans-serif', fill: col } },
    ] };
  }
  const laneData = () => NOTES.map((n) => [n.from, n.to + DAY, 0, n.code]);
  function tip(ps) {
    const p = ps.find((x) => x.seriesId === 'rows' || x.seriesId === 'tail');
    if (!p) return '';
    const b = blocks(state.k).find((x) => x.t === p.value[0]);
    if (!b) return '';
    const head = state.k === 1 ? wday(b.t) : `${span(b.t, Math.min(TODAY, b.end - DAY))} · ${state.k} days`;
    return `<b>${head}</b>${b.complete ? '' : ' · not complete'}<br>${fmt(b.rows)} rows<br><span style="opacity:.6">A click selects ${state.k === 1 ? 'this day' : 'these days'}</span>`;
  }

  function draw() {
    if (chart) chart.dispose();
    const th = theme(); C = th.C;
    chart = window.echarts.init($('#vs-ec'), th.name, { renderer: 'svg' });
    chart.setOption(option());
    chart.dispatchAction({ type: 'takeGlobalCursor', key: 'brush', brushOption: { brushType: 'lineX', brushMode: 'single' } });
    chart.on('brushEnd', (e) => { const a = e.areas && e.areas[0]; if (a && a.coordRange && a.coordRange[1] - a.coordRange[0] > DAY / 2) select(a.coordRange); });
    chart.getZr().on('click', (e) => {
      const p = [e.offsetX, e.offsetY];
      if (!chart.containPixel({ gridIndex: 0 }, p)) return;
      const t = chart.convertFromPixel({ xAxisIndex: 0 }, p[0]);
      const b = blocks(state.k).filter((x) => x.t <= t + (state.k * DAY) / 2).pop();
      if (b) select([b.t, b.t + 1]);
    });
    chart.on('click', { seriesId: 'notes' }, (p) => toast(`Opens the Note ${NOTES[p.dataIndex].code}, as the Notes table does`));
    chart.on('datazoom', drawView);
    drawView(); drawSelection(); drawNumbers();
  }

  // Zoom in on a strange case: drawn per day, the case and a quarter of its length on either side, at least 7 days,
  // the case selected
  function zoomIn(c) {
    if (state.k !== 1) { state.k = 1; document.querySelectorAll('.vs-seg').forEach((b) => b.classList.toggle('on', b.dataset.k === '1')); draw(); }
    const m = Math.max(7, Math.ceil((Math.round((c.to - c.from) / DAY) * 0.25)));
    state.zoomedOn = c;
    chart.dispatchAction({ type: 'dataZoom', startValue: Math.max(FIRST, c.from - m * DAY), endValue: Math.min(TODAY, c.to + m * DAY) });
    select([c.from, c.to + DAY]);
    drawView();
  }
  function back() {
    state.zoomedOn = null;
    const bs = blocks(state.k);
    chart.dispatchAction({ type: 'dataZoom', startValue: bs[Math.max(0, bs.length - 365)].t, endValue: bs[bs.length - 1].t });
    select(null);
    drawView();
  }

  document.addEventListener('click', (e) => {
    const seg = e.target.closest('.vs-seg');
    if (seg) { state.k = +seg.dataset.k; state.selection = null; state.zoomedOn = null; document.querySelectorAll('.vs-seg').forEach((b) => b.classList.toggle('on', b === seg)); draw(); return; }
    const chip = e.target.closest('.vs-chip');
    if (chip) { state.filter = chip.dataset.filter; drawCases(); return; }
    const zc = e.target.closest('[data-case]');
    if (zc) { zoomIn(cases[+zc.dataset.case]); return; }
    if (e.target.closest('#vs-back')) { back(); return; }
    if (e.target.closest('#vs-selx')) { select(null); return; }
    if (e.target.closest('#vs-note')) { toast(`Opens the sheet of a Note, its Scope: ${FIELD} in the selection`); return; }
    if (e.target.closest('#vs-dig')) { toast('Opens Dig into it on the selection'); return; }
    // a query of the EDA opens in the query sheet over this page (DEC-ED-80); the sheet itself is in screens/
    const q = e.target.closest('[data-q]');
    if (q) {
      const what = { probe: `Volume over time on ${FIELD}`, view: `${FIELD} ${span(...windowNow())}`, selection: `the selection, ${[...$('#vs-selt').childNodes].filter((n) => !n.classList?.contains('meta')).map((n) => n.textContent).join('')}` }[q.dataset.q];
      toast(`Opens the query of ${what} in the query sheet, over this page`); return;
    }
    if (e.target.closest('#vs-seen')) { e.target.closest('#vs-seen').outerHTML = '<span class="meta"><i class="ph ph-check-circle"></i> Seen by you, just now</span>'; }
  });
  window.addEventListener('resize', () => chart && chart.resize());

  says(); draw(); drawCases();
  const q = new URLSearchParams(location.search);
  if (q.get('zoom') === 'period') zoomIn(cases.find((c) => c.n > 1));
  if (q.get('drawn')) { const b = document.querySelector(`.vs-seg[data-k="${q.get('drawn')}"]`); if (b) b.click(); }
})();
