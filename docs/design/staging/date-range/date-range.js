// Staging: the result of Date range on one date field, as agreed with Max on 2026-12-05 (README.md next to this file).
// The dates, not a chart: the first value, Reliable Since and today, with the rows of each period between them, each with
// Zoom into this; under them the step the date takes. Then the last 8 weeks: a bar a step, the limit of the setting and
// today, what is behind in orange; its verdict and its setting at its head, the default of the setting following the
// step; a click or a drag selects whole steps, read as a condition of the Row filter. Placeholder data only.
(() => {
  const DAY = 86400000; const HOUR = 3600000;
  const Q = new URLSearchParams(location.search);
  const ms = (d) => Date.parse(`${d}T00:00:00Z`);
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const day = (t) => { const d = new Date(t); return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`; };
  const dm = (t) => { const d = new Date(t); return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`; };
  const wday = (t) => `${WEEKDAYS[new Date(t).getUTCDay()]} ${day(t)}`;
  const clock = (t) => new Date(t).toISOString().slice(11, 16);
  const span = (a, b) => {
    const [x, y] = [new Date(a), new Date(b)];
    if (x.getUTCFullYear() !== y.getUTCFullYear()) return `${day(a)} – ${day(b)}`;
    if (x.getUTCMonth() !== y.getUTCMonth()) return `${dm(a)} – ${day(b)}`;
    return `${x.getUTCDate()} – ${day(b)}`;
  };
  const fmt = (n) => n.toLocaleString('en-GB');
  const $ = (s) => document.querySelector(s);
  const dayOf = (t) => Math.floor(t / DAY) * DAY;
  const mondayOf = (t) => { const d = dayOf(t); return d - ((new Date(d).getUTCDay() + 6) % 7) * DAY; };
  // the ISO week of a day, as w01
  const week = (t) => {
    const thu = mondayOf(t) + 3 * DAY; const y = new Date(thu).getUTCFullYear();
    const w1 = mondayOf(Date.UTC(y, 0, 4));
    return { y, w: Math.round((mondayOf(t) - w1) / (7 * DAY)) + 1 };
  };
  const wk = (t) => `w${String(week(t).w).padStart(2, '0')}`;
  const wkYear = (t) => `${wk(t)} ${week(t).y}`;
  // how long a period is: in years and months from two years, in months from two months, else in weeks or days
  const duration = (a, b) => {
    const days = Math.round((b - a) / DAY);
    if (days < 14) return `${days} ${days === 1 ? 'day' : 'days'}`;
    if (days < 61) { const w = Math.round(days / 7); return `${w} weeks`; }
    const months = Math.round(days / 30.44);
    if (months < 24) return `${months} months`;
    const y = Math.floor(months / 12); const m = months % 12;
    const ys = y ? `${y} ${y === 1 ? 'year' : 'years'}` : ''; const mss = m ? `${m} ${m === 1 ? 'month' : 'months'}` : '';
    return [ys, mss].filter(Boolean).join(' ');
  };

  // ---- placeholder data: three cases
  const TODAY = ms('2026-12-05');
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const CASE = ['week', 'almost'].includes(Q.get('case')) ? Q.get('case') : 'day';
  let F;
  if (CASE === 'day') {
    // Credit leads, created_at: a row per credit lead, a datetime, from Monday 4 Dec 2023 08:12 to today 10:42
    const first = ms('2023-12-04'); const steps = [];
    for (let t = first; t <= TODAY; t += DAY) { const wd = new Date(t).getUTCDay(); steps.push({ t, rows: Math.max(1, Math.round((wd === 0 || wd === 6 ? 9 : 12) + (rnd() - 0.5) * 6)) }); }
    steps[0].rows = 7; steps[steps.length - 1].rows = 5;
    F = { resource: 'Credit leads', field: 'created_at', step: 'day', first: first + 8 * HOUR + 12 * 60000, last: TODAY + 10 * HOUR + 42 * 60000, rs: ms('2025-02-01'), steps, limit: 'two days', off: null };
  } else {
    // Weekly lead volume, week_start: a row per lead source and week, the Monday of the week, loaded until w45
    const first = ms('2021-01-04'); const last = ms('2026-11-02'); const steps = [];
    for (let t = first; t <= mondayOf(TODAY); t += 7 * DAY) steps.push({ t, rows: t <= last ? 6 : 0 });
    F = { resource: 'Weekly lead volume', field: 'week_start', step: 'week', first, last, rs: ms('2020-03-01'), steps, limit: 'two weeks',
      // one value off the step: three rows of the week after Easter Monday on the Tuesday
      off: CASE === 'almost' ? { t: ms('2024-04-02'), rows: 3 } : null };
  }
  if (Q.get('rs') === 'none') F.rs = null;
  const STEP = F.step === 'day' ? DAY : 7 * DAY;
  const stepOf = (t) => (F.step === 'day' ? dayOf(t) : mondayOf(t));
  const CUR = stepOf(TODAY);
  const TOTAL = F.steps.reduce((x, s) => x + s.rows, 0);
  const rowsIn = (a, b) => F.steps.filter((s) => s.t >= a && s.t < b).reduce((x, s) => x + s.rows, 0);
  const LIMIT = { 'a day': 1, 'two days': 2, 'a week': 7, 'two weeks': 14, 'a month': 30 };
  const state = { limit: F.limit, sel: null };

  // behind when the last value is older than the limit; by how many whole steps between the last and the current one
  function verdict() {
    const lim = TODAY - LIMIT[state.limit] * DAY;
    const missing = Math.max(0, Math.round((CUR - stepOf(F.last)) / STEP) - 1);
    return { lim, behind: F.last < lim, missing };
  }
  const behindBy = (v) => (v.missing ? `${v.missing} ${F.step}${v.missing === 1 ? '' : 's'} behind` : 'behind');

  // ---- the theme from the tokens of the page, light or dark (DEC-UX-418), read as the page has them
  const probe = document.createElement('i');
  const colour = (v) => { if (!probe.isConnected) { probe.style.display = 'none'; document.body.append(probe); } probe.style.color = `var(${v})`; return getComputedStyle(probe).color; };
  const alpha = (c, a) => c.replace(/^rgb\((.*)\)$/, `rgba($1, ${a})`);
  let C;
  function theme() {
    C = { text: colour('--text-primary'), secondary: colour('--text-secondary'), muted: colour('--text-muted'), olive: colour('--col-olive'),
      warn: colour('--signal-warn'), grid: colour('--tint-hover'), axis: colour('--tint-active'), paper: colour('--surface-solid') };
    const font = 'Poppins, system-ui, sans-serif';
    const name = `staging-${document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'}`;
    window.echarts.registerTheme(name, {
      color: [C.olive], backgroundColor: 'transparent', textStyle: { fontFamily: font, color: C.text },
      title: { textStyle: { fontFamily: font, fontSize: 11, fontWeight: 400, color: C.secondary } },
      timeAxis: { axisLine: { lineStyle: { color: C.axis } }, axisTick: { lineStyle: { color: C.axis } }, axisLabel: { color: C.muted, fontSize: 10.5 }, splitLine: { show: false } },
      valueAxis: { axisLine: { show: false }, axisTick: { show: false }, axisLabel: { color: C.muted, fontSize: 10.5 }, splitLine: { lineStyle: { color: C.grid } } },
      tooltip: { backgroundColor: C.paper, borderColor: C.axis, textStyle: { color: C.text, fontSize: 12 }, extraCssText: 'box-shadow: 0 4px 14px rgba(0,0,0,.12); border-radius: 8px;' },
    });
    return name;
  }

  const toast = (text) => { const el = $('#dr-toast'); el.textContent = text; el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => { el.hidden = true; }, 2600); };

  // ---- the sentence: the three answers in one line
  function says() {
    const v = verdict();
    const range = F.step === 'day' ? `from ${day(F.first)} to ${F.last >= TODAY ? `today, ${clock(F.last)}` : day(F.last)}` : `from ${wkYear(F.first)} to ${wkYear(F.last)}`;
    const now = v.behind ? `<b>${behindBy(v)}</b>, look at this` : '<b>up to date</b>';
    const step = F.step === 'day' ? 'It takes a step of a day, with a time.' : 'It takes a step of a week, on Mondays.';
    let trust;
    if (!F.rs) trust = 'No Reliable Since is recorded on its Resource Card.';
    else if (F.rs <= F.first) trust = `Reliable Since, ${day(F.rs)}, lies before its first value: all of it can be trusted.`;
    else trust = `Its first ${duration(F.first, F.rs)}, ${fmt(rowsIn(F.first - DAY, F.rs))} rows, lie before Reliable Since, ${day(F.rs)}.`;
    const off = F.off ? ` ${F.off.rows} of its rows are not on a Monday: ${wday(F.off.t)}.` : '';
    $('#dr-says').innerHTML = `<b>${F.field}</b> runs ${range}: ${now}. ${step} ${trust}${off}`;
  }

  // ---- the dates: the first value, Reliable Since and today in the order they come, the periods between them
  const PERIODS = [];
  function drawDates() {
    const first = F.step === 'day'
      ? { at: F.first, label: 'First value', big: day(F.first), sub: clock(F.first) }
      : { at: F.first, label: 'First value', big: wday(F.first), sub: wk(F.first) };
    const rs = F.rs && { at: F.rs, label: 'Reliable Since', big: day(F.rs), sub: '<a href="#" class="dr-card">from the Resource Card <i class="ph ph-arrow-up-right"></i></a>', rs: true };
    const rowsToday = F.steps.find((s) => s.t === CUR)?.rows ?? 0;
    const today = F.step === 'day'
      ? { at: TODAY + DAY, label: 'Today', big: day(TODAY), sub: F.last >= TODAY ? `last value ${clock(F.last)} · ${fmt(rowsToday)} rows so far` : `last value ${day(F.last)}, ${clock(F.last)}` }
      : { at: TODAY + DAY, label: 'Today', big: `${wday(TODAY)}, ${wk(TODAY)}`, sub: `last value ${WEEKDAYS[new Date(F.last).getUTCDay()]} ${dm(F.last)}, ${wk(F.last)}` };
    const ms3 = [first, rs, today].filter(Boolean).sort((a, b) => a.at - b.at);
    PERIODS.length = 0;
    const html = [];
    ms3.forEach((m, i) => {
      html.push(`<div class="dr-tile"><span class="meta">${m.label}</span><b>${m.big}</b><span class="meta">${m.sub}</span></div>`);
      const n = ms3[i + 1];
      if (!n) return;
      let kind; let title; let sub; let query;
      const a = m.rs ? F.rs : F.first; const b = n.rs ? F.rs : TODAY + DAY;
      if (m.rs && n === first) { kind = 'none'; title = 'nothing before the first value'; sub = ''; }
      else {
        const rows = rowsIn(dayOf(a), b); const pct = Math.round((rows / TOTAL) * 100);
        title = `${duration(dayOf(a), b === TODAY + DAY ? TODAY : b)} · ${fmt(rows)} rows`;
        if (n.rs) { kind = 'before'; sub = `before Reliable Since · ${pct}%`; query = `${F.field} before ${day(F.rs)}`; }
        else if (m.rs) { kind = 'from'; sub = `from Reliable Since · ${pct}%`; query = `${F.field} from ${day(F.rs)}`; }
        else if (F.rs) { kind = 'from'; sub = 'all of it from Reliable Since'; query = `${F.field}, all of it`; }
        else { kind = 'whole'; sub = 'no Reliable Since on its Resource Card'; query = `${F.field}, all of it`; }
      }
      const q = query ? `<button type="button" class="btn-quiet outline sm" data-q="period" data-i="${PERIODS.push(query) - 1}"><i class="ph ph-magnifying-glass-plus"></i> Zoom into this</button>` : '';
      html.push(`<div class="dr-link" data-kind="${kind}"><span class="dr-link-t${kind === 'none' ? ' none' : ''}">${title}</span><span class="dr-line"></span>${sub ? `<span class="meta">${sub}</span>` : ''}${q}</div>`);
    });
    $('#dr-dates').style.gridTemplateColumns = ms3.map(() => 'minmax(0, 1.2fr)').join(' minmax(0, 1fr) ');
    $('#dr-dates').innerHTML = html.join('');
  }

  // ---- the step the date takes, with its evidence, and a value off it as a finding of its own
  function drawStep() {
    const values = F.steps.filter((s) => s.rows > 0).length;
    let chip; let evidence;
    if (F.step === 'day') { chip = 'A day, with a time'; evidence = `a time on 99.8% of its values · on all 7 weekdays · a value on ${fmt(values)} of ${fmt(F.steps.length)} days`; }
    else if (!F.off) { chip = 'A week, on Mondays'; evidence = `all ${fmt(values)} values on a Monday · no time`; }
    else { chip = 'A week, on Mondays'; evidence = `${fmt(values)} of its ${fmt(values + 1)} values on a Monday · no time`; }
    const off = F.off ? `<span class="dr-off"><i class="ph-fill ph-warning"></i>Not on a Monday: ${wday(F.off.t)}, ${F.off.rows} rows <button type="button" class="btn-quiet sm" data-q="off"><i class="ph ph-magnifying-glass-plus"></i> Zoom into this</button></span>` : '';
    $('#dr-step').innerHTML = `<span class="meta">Step</span><span class="dr-chip">${chip}</span><span>${evidence}</span>${off}<span class="meta dr-then">so Behind defaults to ${F.limit}</span>`;
  }

  // ---- the last 8 weeks
  const W8 = F.step === 'day' ? { from: TODAY - 55 * DAY, to: TODAY + DAY } : { from: CUR - 49 * DAY, to: CUR + 7 * DAY };
  const bars = () => F.steps.filter((s) => s.t >= W8.from && s.t < W8.to);
  function drawHead() {
    const v = verdict();
    $('#dr-verdict').innerHTML = v.behind
      ? `<span class="tone" data-tone="attention"><i class="ph-fill ph-warning"></i>Behind · ${v.missing ? `${v.missing} ${F.step}${v.missing === 1 ? '' : 's'}` : 'older than the limit'} · look at this</span>`
      : '<span class="tone" data-tone="healthy"><i class="ph-fill ph-check-circle"></i>Up to date · expected</span>';
    $('#dr-endsub').textContent = F.step === 'day' ? 'A bar a day; today, not complete, dashed.' : 'A bar a week; this week, not complete, dashed.';
    $('#dr-selhint').innerHTML = `<i class="ph ph-cursor-click"></i> Click a ${F.step}, or drag over ${F.step}s, to select them: then zoom into them in Query, write a Note on them or dig into them.`;
  }
  function tip(ps) {
    const p = ps[0]; if (!p) return '';
    const t = p.value[0] - STEP / 2; const s = F.steps.find((x) => x.t === t); if (!s) return '';
    const cur = t === CUR;
    const head = F.step === 'day' ? wday(t) : `${wkYear(t)} · ${span(t, t + 6 * DAY)}`;
    const rows = s.rows ? `${fmt(s.rows)} rows${cur ? ' so far' : ''}` : cur ? 'no rows yet' : 'no rows';
    const behind = !s.rows && !cur && t > stepOf(F.last) ? ' · behind' : '';
    return `<b>${head}</b>${cur ? ' · not complete' : ''}<br>${rows}${behind}<br><span style="opacity:.6">A click selects this ${F.step}</span>`;
  }
  function option() {
    const v = verdict(); const bs = bars(); const half = STEP / 2;
    const plot = Math.max(300, $('#dr-ec').clientWidth - 60);
    const bw = Math.max(3, (plot / ((W8.to - W8.from) / STEP)) * (F.step === 'day' ? 0.68 : 0.56));
    const data = bs.map((s) => ({ value: [s.t + half, s.rows], itemStyle: s.t === CUR ? { color: C.paper, borderColor: C.olive, borderType: [3, 2], borderWidth: 1 } : undefined }));
    const lastStep = stepOf(F.last);
    const gapFrom = Math.max(W8.from, lastStep + STEP);
    const missingWeeks = bs.filter((s) => s.t > lastStep && s.t < CUR).map((s) => wk(s.t));
    const area = v.behind && gapFrom < CUR
      ? [[{ xAxis: gapFrom, name: F.step === 'week' && missingWeeks.length <= 4 ? `${missingWeeks.join(', ')} missing` : `${v.missing} ${F.step}s missing` }, { xAxis: CUR }]] : [];
    const ticks = F.step === 'day' ? bs.filter((s) => new Date(s.t).getUTCDay() === 1 || s.t === CUR).map((s) => s.t + half) : bs.map((s) => s.t + half);
    const label = (t) => { const s = t - half; if (F.step === 'day') return s === CUR ? 'today' : dm(s); return `${wk(s)} · ${dm(s)}`; };
    return {
      aria: { enabled: true, label: { description: `Date range on ${F.field}: the rows ${F.step === 'day' ? 'a day' : 'a week'} over the last 8 weeks, ${v.behind ? behindBy(v) : 'up to date'}.` } },
      animation: false,
      title: { text: F.step === 'day' ? 'Rows a day' : 'Rows a week', left: 44, top: 2 },
      grid: { left: 44, right: 16, top: 40, bottom: 28 },
      xAxis: { type: 'time', min: W8.from, max: W8.to, axisLabel: { customValues: ticks, formatter: label, hideOverlap: true }, axisTick: { customValues: ticks }, axisPointer: { label: { show: false } } },
      yAxis: { type: 'value', min: 0, splitNumber: 3, minInterval: 1 },
      tooltip: { trigger: 'axis', confine: true, axisPointer: { type: 'line', lineStyle: { color: C.muted } }, formatter: tip },
      brush: { xAxisIndex: [0], brushType: 'lineX', brushMode: 'single', transformable: true, removeOnClick: false, throttleType: 'debounce', throttleDelay: 60,
        brushStyle: { color: alpha(C.text, 0.07), borderColor: C.secondary, borderWidth: 1 }, outOfBrush: { colorAlpha: 0.45 }, toolbox: [] },
      toolbox: { show: false },
      series: [{ id: 'rows', type: 'bar', barWidth: bw, itemStyle: { color: C.olive, borderRadius: [2, 2, 0, 0] }, emphasis: { disabled: true }, data,
        markLine: { symbol: 'none', silent: true, animation: false, data: [
          { xAxis: v.lim, lineStyle: { color: C.warn, type: [4, 3], width: 1 }, label: { show: true, position: 'end', formatter: `the limit: older than ${state.limit} is behind`, color: C.warn, fontSize: 11, fontWeight: 500, align: 'right', padding: [0, 6, 0, 0] } },
          { xAxis: TODAY, lineStyle: { color: C.text, type: 'solid', width: 1.5 }, label: { show: true, position: 'end', formatter: 'today', color: C.text, fontSize: 11, fontWeight: 500, align: 'left', padding: [0, 0, 0, 6] } },
        ] },
        markArea: { silent: true, itemStyle: { color: alpha(C.warn, 0.14) }, label: { show: true, position: 'insideTop', distance: 18, color: C.warn, fontSize: 11.5, fontWeight: 500 }, data: area } }],
    };
  }

  // a selection snaps to whole steps, and is read as a condition of the Row filter (DEC-ED-79)
  let chart;
  function drawSelection() {
    const s = state.sel;
    $('#dr-selhint').hidden = Boolean(s); $('#dr-selon').hidden = !s;
    if (!s) return;
    const cond = s.from === s.to ? `<b>${F.field}</b> is ${day(s.from)}` : `<b>${F.field}</b> is from ${day(s.from)} until ${day(s.to)}`;
    const unit = `${s.n} ${F.step}${s.n === 1 ? '' : 's'}${F.step === 'week' ? ` (${s.n === 1 ? wkYear(s.from) : `${wk(s.from)} – ${wkYear(s.to)}`})` : ''}`;
    $('#dr-selt').innerHTML = `<span class="cond">${cond}</span><span class="meta">${unit} · ${s.rows ? `${fmt(s.rows)} rows` : 'no rows'}${s.current ? ` · with ${F.step === 'day' ? 'today' : 'this week'}, not complete` : ''}</span>`;
  }
  function select(range, quiet) {
    if (!range) { state.sel = null; chart.dispatchAction({ type: 'brush', areas: [] }); drawSelection(); return; }
    const inside = bars().filter((s) => s.t + STEP > range[0] && s.t < range[1]);
    if (!inside.length) return;
    const from = inside[0].t; const to = inside[inside.length - 1].t;
    state.sel = { from, to, n: inside.length, rows: inside.reduce((x, s) => x + s.rows, 0), current: to === CUR };
    if (!quiet) chart.dispatchAction({ type: 'brush', areas: [{ brushType: 'lineX', xAxisIndex: 0, coordRange: [from, to + STEP] }] });
    drawSelection();
  }
  function draw() {
    if (chart) chart.dispose();
    chart = window.echarts.init($('#dr-ec'), theme(), { renderer: 'svg' });
    chart.setOption(option());
    chart.dispatchAction({ type: 'takeGlobalCursor', key: 'brush', brushOption: { brushType: 'lineX', brushMode: 'single' } });
    chart.on('brushEnd', (e) => { const a = e.areas && e.areas[0]; if (a && a.coordRange && a.coordRange[1] - a.coordRange[0] > STEP / 3) select(a.coordRange); });
    chart.getZr().on('click', (e) => {
      const p = [e.offsetX, e.offsetY];
      if (!chart.containPixel({ gridIndex: 0 }, p)) return;
      const t = stepOf(chart.convertFromPixel({ xAxisIndex: 0 }, p[0]));
      if (t >= W8.from && t < W8.to) select([t, t + 1]);
    });
    if (state.sel) select([state.sel.from, state.sel.to + 1]);
    drawSelection();
  }
  function all() { says(); drawHead(); draw(); }

  // ---- what the buttons do in this prototype
  document.addEventListener('click', (e) => {
    const q = e.target.closest('[data-q]');
    if (q) {
      const cond = () => [...$('#dr-selt').querySelector('.cond').childNodes].map((n) => n.textContent).join('');
      const what = { probe: `Date range on ${F.field}`, selection: `the selection, ${state.sel ? cond() : ''}`, period: PERIODS[q.dataset.i], off: F.off && `${F.field} on ${wday(F.off.t)}` }[q.dataset.q];
      toast(`Opens the query of ${what} in the query sheet, over this page`); return;
    }
    if (e.target.closest('.dr-card')) { e.preventDefault(); toast('Opens the Resource Card, where its Owner records Reliable Since'); return; }
    if (e.target.closest('#dr-selx')) { select(null); return; }
    if (e.target.closest('#dr-note')) { toast(`Opens the sheet of a Note, its Scope: ${F.field} in the selection`); return; }
    if (e.target.closest('#dr-dig')) { toast('Opens Dig into it on the selection'); return; }
    if (e.target.closest('#dr-seen')) { const b = $('#dr-seen'); b.innerHTML = '<i class="ph-fill ph-check-circle"></i> Seen'; toast('Marked as seen'); }
  });
  $('#dr-limit').addEventListener('change', (e) => { state.limit = e.target.value; all(); });
  let resizeT; addEventListener('resize', () => { clearTimeout(resizeT); resizeT = setTimeout(draw, 120); });

  $('#dr-where').textContent = `${F.resource}, ${F.field}`;
  $('#dr-ran').textContent = `Ran on 5 Dec 2026 by you · read 0.1 MB · ${fmt(TOTAL)} rows`;
  $('#dr-limit').value = state.limit;
  drawDates(); drawStep(); all();
  // ?sel=week: a week selected (the days of 16 to 22 Nov), or for a week the weeks behind
  if (Q.get('sel') === 'week') select(F.step === 'day' ? [ms('2026-11-16'), ms('2026-11-23')] : [ms('2026-11-09'), ms('2026-11-30')]);
})();
