// edaV2, the result of Date range on a date, on the page of its cell, as agreed with Max on 2026-12-05 (DEC-ED-87 to
// DEC-ED-92, FR-ED-18). Three questions on one field: is it still loaded, since when can it be trusted, and what step
// does it take. The dates, not a chart: the first value, the Reliable Since of the Resource Card and today, in the order
// they come, with the period between two of them, its length, its rows and its share of the rows, and Zoom into this on
// it; under them the step the date takes, with its evidence, and a value off that step as a finding of its own. Then the
// last 8 weeks: a bar a step, the limit of the setting and today, what is behind in orange, the current step, not
// complete, dashed; its verdict and the setting Behind when older than at its head, its default following the step. A
// click or a drag selects whole steps, which the page of the cell reads as a condition of the Row filter (DEC-ED-79).
// Drawn with Apache ECharts in the browser as SVG, in the theme of edav2-volume.js (DEC-UX-418). Placeholder data only:
// created_at of Credit leads, its rows per day the same as Volume over time draws (EDAV2.volume.days), and week_start of
// Weekly lead volume, a row per lead source and week, loaded until w45, its rows per week the same as Volume over time
// draws (EDAV2.volume.steps). Prototype: &case=almost puts 3 rows of
// week_start on a Tuesday; &rs=none takes Reliable Since off the Resource Card.
// EDAV2.daterange.has(which, field); .info(which, field) gives what its queries return; .facts(which, field) gives
// { says }; .limitOf(which, field); .mount(element, { which, field, onSelect, onLimit }) draws the result into the
// element and returns { select(range, silent), setNotes(), hint, dispose() }.
(() => {
  const DAY = 86400000; const HOUR = 3600000;
  const Q = new URLSearchParams(location.search);
  const ms = (d) => Date.parse(`${d}T00:00:00Z`);
  const iso = (t) => new Date(t).toISOString().slice(0, 10);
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
  const code = (n) => `<code>${n}</code>`;
  const dayOf = (t) => Math.floor(t / DAY) * DAY;
  const mondayOf = (t) => { const d = dayOf(t); return d - ((new Date(d).getUTCDay() + 6) % 7) * DAY; };
  // The ISO week of a day, as w01.
  const week = (t) => {
    const y = new Date(mondayOf(t) + 3 * DAY).getUTCFullYear();
    return { y, w: Math.round((mondayOf(t) - mondayOf(Date.UTC(y, 0, 4))) / (7 * DAY)) + 1 };
  };
  const wk = (t) => `w${String(week(t).w).padStart(2, '0')}`;
  const wkYear = (t) => `${wk(t)} ${week(t).y}`;
  // How long a period is: in years and months from two years, in months from two months, else in weeks or days.
  const duration = (a, b) => {
    const days = Math.round((b - a) / DAY);
    if (days < 14) return `${days} ${days === 1 ? 'day' : 'days'}`;
    if (days < 61) return `${Math.round(days / 7)} weeks`;
    const months = Math.round(days / 30.44);
    if (months < 24) return `${months} months`;
    const y = Math.floor(months / 12); const m = months % 12;
    return [`${y} years`, m ? `${m} ${m === 1 ? 'month' : 'months'}` : ''].filter(Boolean).join(' ');
  };

  const TODAY = ms('2026-12-05');
  const LIMIT = { 'a day': 1, 'two days': 2, 'a week': 7, 'two weeks': 14, 'a month': 30, 'two months': 61 };
  // The default of Behind when older than follows the step of the date (DEC-ED-90).
  const DEFAULT = { day: 'two days', week: 'two weeks', month: 'two months' };

  // ---- placeholder data, per date
  const cache = {};
  function seriesOf(which, field) {
    const id = `${which}|${field}`;
    if (id in cache) return cache[id];
    let F = null;
    if (id === 'leads|created_at') {
      // A row per credit lead, a datetime: from Monday 4 Dec 2023 08:12 to today 10:42, its rows per day those of
      // Volume over time, 41,866 rows over 1,098 days.
      const steps = window.EDAV2.volume.days(which, field).map((d) => ({ t: ms(d.start), rows: d.rows }));
      F = { field, step: 'day', first: steps[0].t + 8 * HOUR + 12 * 60000, last: TODAY + 10 * HOUR + 42 * 60000, rs: ms('2025-02-01'), steps, off: null };
    } else if (id === 'weekly|week_start') {
      // A row per lead source and week, on the Monday of its week, its rows per week those of Volume over time
      // (EDAV2.volume.steps): 31 sources until partner came in March 2025 (GAP-187), 32 since; nine sources without a
      // row in the week of 26 Oct 2026 (GAP-225), four in the week of Christmas 2025, only 12 in the week of 10 Feb
      // 2025 and none in the weeks of 21 and 28 Jul 2025; loaded until w45, 9,757 rows; the weeks since without rows.
      // &case=almost: the 3 rows of the app, web and phone of the week after Easter Monday 2024 fall on the Tuesday,
      // 2 Apr.
      const steps = window.EDAV2.volume.steps(which, field).map((d) => ({ t: ms(d.start), rows: d.rows }));
      const first = steps[0].t; const last = steps[steps.length - 1].t;
      for (let t = last + 7 * DAY; t <= mondayOf(TODAY); t += 7 * DAY) steps.push({ t, rows: 0 });
      F = { field, step: 'week', first, last, rs: ms('2020-03-01'), steps, off: Q.get('case') === 'almost' ? { t: ms('2024-04-02'), rows: 3 } : null };
    }
    if (F) {
      if (Q.get('rs') === 'none') F.rs = null;
      F.STEP = F.step === 'day' ? DAY : 7 * DAY;
      F.stepOf = (t) => (F.step === 'day' ? dayOf(t) : mondayOf(t));
      F.CUR = F.stepOf(TODAY);
      F.total = F.steps.reduce((x, s) => x + s.rows, 0);
      F.rowsIn = (a, b) => F.steps.filter((s) => s.t >= a && s.t < b).reduce((x, s) => x + s.rows, 0);
      F.W8 = F.step === 'day' ? { from: TODAY - 55 * DAY, to: TODAY + DAY } : { from: F.CUR - 49 * DAY, to: F.CUR + 7 * DAY };
    }
    cache[id] = F;
    return F;
  }

  // The setting of each date, kept while the page of the cell draws itself again (DEC-ED-90).
  const memo = {};
  const stOf = (which, field) => memo[`${which}|${field}`] || (memo[`${which}|${field}`] = { limit: DEFAULT[seriesOf(which, field).step] });

  // Behind when the last value is older than the limit; by how much in the whole steps between the last value and the
  // current step (DEC-ED-90).
  function verdict(F, limit) {
    const lim = TODAY - LIMIT[limit] * DAY;
    const missing = Math.max(0, Math.round((F.CUR - F.stepOf(F.last)) / F.STEP) - 1);
    return { lim, behind: F.last < lim, missing };
  }
  const steps = (F, n) => `${n} ${F.step}${n === 1 ? '' : 's'}`;

  // The sentence: the three answers in one line.
  function facts(which, field) {
    const F = seriesOf(which, field); const v = verdict(F, stOf(which, field).limit);
    const range = F.step === 'day' ? `from ${day(F.first)} to ${F.last >= TODAY ? `today, ${clock(F.last)}` : day(F.last)}` : `from ${wkYear(F.first)} to ${wkYear(F.last)}`;
    const now = v.behind ? `<b>${v.missing ? `${steps(F, v.missing)} behind` : 'behind'}</b>, look at this` : '<b>up to date</b>';
    const step = F.step === 'day' ? 'It takes a step of a day, with a time.' : 'It takes a step of a week, on Mondays.';
    let trust;
    if (!F.rs) trust = 'No Reliable Since is recorded on its Resource Card.';
    else if (F.rs <= F.first) trust = `Reliable Since, ${day(F.rs)}, lies before its first value: all of it can be trusted.`;
    else trust = `Its first ${duration(dayOf(F.first), F.rs)}, ${fmt(F.rowsIn(dayOf(F.first), F.rs))} rows, lie before Reliable Since, ${day(F.rs)}.`;
    const off = F.off ? ` ${F.off.rows} of its rows are not on a Monday: ${wday(F.off.t)}.` : '';
    return { says: `${code(field)} runs ${range}: ${now}. ${step} ${trust}${off}` };
  }

  // What its queries return: the rows per step, the first and the last value, Reliable Since and the value off the step.
  function info(which, field) {
    const F = seriesOf(which, field);
    return { step: F.step, first: F.first, last: F.last, rs: F.rs, off: F.off, total: F.total, today: TODAY,
      steps: F.steps.map((s) => ({ start: iso(s.t), rows: s.rows })) };
  }

  // ---- the theme of the charts of the EDA, from the tokens of the page (edav2-volume.js)
  const probe = document.createElement('i');
  const colour = (v) => { if (!probe.isConnected) { probe.style.display = 'none'; document.body.append(probe); } probe.style.color = `var(${v})`; return getComputedStyle(probe).color; };
  const alpha = (c, a) => c.replace(/^rgb\((.*)\)$/, `rgba($1, ${a})`);

  function mount(el, { which, field, onSelect = () => {}, onLimit = () => {} }) {
    const F = seriesOf(which, field); const st = stOf(which, field);
    const { STEP, CUR, W8 } = F;
    let chart = null; let C = null; let selRange = null;
    const unit = F.step;
    const hint = `Click a ${unit}, or drag over ${unit}s, to select them: then zoom into them in Query, write a Note on them or dig into them.`;

    el.innerHTML = `<section class="dr-box" aria-label="The dates">
        <div class="dr-bhead"><h3>The dates</h3><span class="meta">From the first value to today, with the rows of each period between them.</span></div>
        <div class="dr-dates" data-dr-dates></div>
        <div class="dr-step" data-dr-step></div>
      </section>
      <section class="dr-box" aria-label="The last 8 weeks">
        <div class="dr-bhead">
          <h3>The last 8 weeks</h3><span class="meta">${unit === 'day' ? 'A bar a day; today, not complete, dashed.' : 'A bar a week; this week, not complete, dashed.'}</span>
          <span class="dr-bright">
            <span data-dr-verdict></span>
            <label>Behind when older than
              <select data-dr-limit aria-label="Behind when older than">${Object.keys(LIMIT).map((o) => `<option ${o === st.limit ? 'selected' : ''}>${o}</option>`).join('')}</select>
            </label>
          </span>
        </div>
        <div class="dr-ec" data-ec></div>
        <div class="c2-sel" data-sel></div>
      </section>`;
    const $ = (q) => el.querySelector(q);

    // The dates: the first value, Reliable Since and today in the order they come, the periods between them, each with
    // Zoom into this on its rows (DEC-ED-88).
    function drawDates() {
      const first = unit === 'day'
        ? { at: F.first, label: 'First value', big: day(F.first), sub: clock(F.first) }
        : { at: F.first, label: 'First value', big: wday(F.first), sub: wkYear(F.first) };
      const rs = F.rs && { at: F.rs, label: 'Reliable Since', big: day(F.rs), sub: '<a href="resource-overview.html" class="dr-card" title="Its Owner records Reliable Since on the Resource Card">on the Resource Card <i class="ph ph-arrow-up-right"></i></a>', rs: true };
      const rowsNow = F.steps.find((s) => s.t === CUR)?.rows ?? 0;
      const today = unit === 'day'
        ? { at: TODAY + DAY, label: 'Today', big: day(TODAY), sub: F.last >= TODAY ? `last value ${clock(F.last)} · ${fmt(rowsNow)} rows so far` : `last value ${day(F.last)}, ${clock(F.last)}` }
        : { at: TODAY + DAY, label: 'Today', big: `${wday(TODAY)}, ${wk(TODAY)}`, sub: `last value ${WEEKDAYS[new Date(F.last).getUTCDay()]} ${dm(F.last)}, ${wk(F.last)}` };
      const tiles = [first, rs, today].filter(Boolean).sort((a, b) => a.at - b.at);
      const html = [];
      tiles.forEach((m, i) => {
        html.push(`<div class="dr-tile"><span class="meta">${m.label}</span><b>${m.big}</b><span class="meta">${m.sub}</span></div>`);
        const n = tiles[i + 1];
        if (!n) return;
        const a = m.rs ? F.rs : dayOf(F.first); const b = n.rs ? F.rs : TODAY + DAY;
        let kind; let title; let sub = '';
        if (m.rs && n === first) { kind = 'none'; title = 'nothing before the first value'; }
        else {
          const rows = F.rowsIn(a, b); const pct = Math.round((rows / F.total) * 100);
          title = `${duration(a, b === TODAY + DAY ? TODAY : b)} · ${fmt(rows)} rows`;
          if (n.rs) { kind = 'before'; sub = `before Reliable Since · ${pct}%`; }
          else if (m.rs) { kind = 'from'; sub = `from Reliable Since · ${pct}%`; }
          else if (F.rs) { kind = 'from'; sub = 'all of it from Reliable Since'; }
          else { kind = 'whole'; sub = 'no Reliable Since on its Resource Card'; }
        }
        const zoom = kind === 'none' ? '' : `<button type="button" class="btn-quiet outline sm" data-query="period" data-from="${iso(a)}" data-to="${iso(b - DAY)}" title="The rows of this period, per month, in the query sheet"><i class="ph ph-magnifying-glass-plus"></i>Zoom into this</button>`;
        html.push(`<div class="dr-link" data-kind="${kind}"><span class="dr-link-t${kind === 'none' ? ' none' : ''}">${title}</span><span class="dr-line"></span>${sub ? `<span class="meta">${sub}</span>` : ''}${zoom}</div>`);
      });
      $('[data-dr-dates]').style.gridTemplateColumns = tiles.map(() => 'minmax(0, 1.2fr)').join(' minmax(0, 1fr) ');
      $('[data-dr-dates]').innerHTML = html.join('');
    }

    // The step the date takes, with its evidence, and a value off it as a finding of its own (DEC-ED-91).
    function drawStep() {
      const values = F.steps.filter((s) => s.rows > 0).length;
      let chip; let evidence;
      if (unit === 'day') { chip = 'A day, with a time'; evidence = `a time on 99.8% of its values · on all 7 weekdays · a value on ${fmt(values)} of ${fmt(F.steps.length)} days`; }
      else if (!F.off) { chip = 'A week, on Mondays'; evidence = `all ${fmt(values)} values on a Monday · no time`; }
      else { chip = 'A week, on Mondays'; evidence = `${fmt(values)} of its ${fmt(values + 1)} values on a Monday · no time`; }
      const off = F.off ? `<span class="dr-off"><i class="ph-fill ph-warning"></i>Not on a Monday: ${wday(F.off.t)}, ${F.off.rows} rows <button type="button" class="btn-quiet sm" data-query="off" data-from="${iso(F.off.t)}" data-to="${iso(F.off.t)}" title="The rows of this value, in the query sheet"><i class="ph ph-magnifying-glass-plus"></i>Zoom into this</button></span>` : '';
      $('[data-dr-step]').innerHTML = `<span class="meta">Step</span><span class="dr-chip">${chip}</span><span>${evidence}</span>${off}<span class="meta dr-then">so Behind defaults to ${DEFAULT[unit]}</span>`;
    }

    // The verdict at the head of the chart, against the setting beside it (DEC-ED-90).
    function drawVerdict() {
      const v = verdict(F, st.limit);
      $('[data-dr-verdict]').innerHTML = v.behind
        ? `<span class="tone" data-tone="attention"><i class="ph-fill ph-warning"></i>Behind · ${v.missing ? steps(F, v.missing) : 'older than the limit'} · look at this</span>`
        : '<span class="tone" data-tone="healthy"><i class="ph-fill ph-check-circle"></i>Up to date · expected</span>';
    }

    // ---- the last 8 weeks (DEC-ED-89)
    const bars = () => F.steps.filter((s) => s.t >= W8.from && s.t < W8.to);
    const barWidth = () => { const plot = Math.max(300, $('[data-ec]').clientWidth - 60); return Math.max(3, (plot / ((W8.to - W8.from) / STEP)) * (unit === 'day' ? 0.68 : 0.56)); };
    function tip(ps) {
      const p = ps[0]; if (!p) return '';
      const t = p.value[0] - STEP / 2; const s = F.steps.find((x) => x.t === t); if (!s) return '';
      const cur = t === CUR;
      const head = unit === 'day' ? wday(t) : `${wkYear(t)} · ${span(t, t + 6 * DAY)}`;
      const rows = s.rows ? `${fmt(s.rows)} rows${cur ? ' so far' : ''}` : cur ? 'no rows yet' : 'no rows';
      const behind = !s.rows && !cur && t > F.stepOf(F.last) ? ' · behind' : '';
      return `<b>${head}</b>${cur ? ' · not complete' : ''}<br>${rows}${behind}<br><span style="opacity:.6">A click selects this ${unit}</span>`;
    }
    function option() {
      const v = verdict(F, st.limit); const bs = bars(); const half = STEP / 2;
      // The current step dashed; without rows yet it draws nothing.
      const data = bs.map((s) => ({ value: [s.t + half, s.rows], itemStyle: s.t !== CUR ? undefined
        : s.rows ? { color: C.paper, borderColor: C.olive, borderType: [3, 2], borderWidth: 1 } : { color: 'transparent', borderWidth: 0 } }));
      const lastStep = F.stepOf(F.last);
      const gapFrom = Math.max(W8.from, lastStep + STEP);
      const missing = bs.filter((s) => s.t > lastStep && s.t < CUR).map((s) => wk(s.t));
      const area = v.behind && gapFrom < CUR
        ? [[{ xAxis: gapFrom, name: unit === 'week' && missing.length <= 4 ? `${missing.join(', ')} missing` : `${steps(F, v.missing)} missing` }, { xAxis: CUR }]] : [];
      const ticks = unit === 'day' ? bs.filter((s) => new Date(s.t).getUTCDay() === 1 || s.t === CUR).map((s) => s.t + half) : bs.map((s) => s.t + half);
      const label = (t) => { const s = t - half; if (unit === 'day') return s === CUR ? 'today' : dm(s); return `${wk(s)} · ${dm(s)}`; };
      return {
        aria: { enabled: true, label: { description: `Date range on ${field}: the rows ${unit === 'day' ? 'a day' : 'a week'} over the last 8 weeks, ${v.behind ? 'behind' : 'up to date'}.` } },
        animation: false,
        title: { text: unit === 'day' ? 'Rows a day' : 'Rows a week', left: 44, top: 2 },
        grid: { left: 44, right: 16, top: 40, bottom: 28 },
        xAxis: { type: 'time', min: W8.from, max: W8.to, axisLabel: { customValues: ticks, formatter: label, hideOverlap: true }, axisTick: { customValues: ticks }, axisPointer: { label: { show: false } } },
        yAxis: { type: 'value', min: 0, splitNumber: 3, minInterval: 1 },
        tooltip: { trigger: 'axis', confine: true, axisPointer: { type: 'line', lineStyle: { color: C.muted } }, formatter: tip },
        brush: { xAxisIndex: [0], brushType: 'lineX', brushMode: 'single', transformable: true, removeOnClick: false, throttleType: 'debounce', throttleDelay: 60,
          brushStyle: { color: alpha(C.text, 0.07), borderColor: C.secondary, borderWidth: 1 }, outOfBrush: { colorAlpha: 0.45 }, toolbox: [] },
        toolbox: { show: false },
        series: [{ id: 'rows', type: 'bar', barWidth: barWidth(), itemStyle: { color: C.olive, borderRadius: [2, 2, 0, 0] }, emphasis: { disabled: true }, data,
          markLine: { symbol: 'none', silent: true, animation: false, data: [
            { xAxis: v.lim, lineStyle: { color: C.warn, type: [4, 3], width: 1 }, label: { show: true, position: 'end', formatter: `the limit: older than ${st.limit} is behind`, color: C.warn, fontSize: 11, fontWeight: 500, align: 'right', padding: [0, 6, 0, 0] } },
            { xAxis: TODAY, lineStyle: { color: C.text, type: 'solid', width: 1.5 }, label: { show: true, position: 'end', formatter: 'today', color: C.text, fontSize: 11, fontWeight: 500, align: 'left', padding: [0, 0, 0, 6] } },
          ] },
          markArea: { silent: true, itemStyle: { color: alpha(C.warn, 0.14) }, label: { show: true, position: 'insideTop', distance: 18, color: C.warn, fontSize: 11.5, fontWeight: 500 }, data: area } }],
      };
    }

    // A selection snaps to whole steps, so that what is selected is what its query returns, and is read by the page of
    // the cell as a condition of the Row filter (DEC-ED-79, DEC-ED-92). Silent, it only draws the brush.
    function select(range, silent) {
      if (!range) { selRange = null; chart.dispatchAction({ type: 'brush', areas: [] }); if (!silent) onSelect(null); return; }
      const inside = bars().filter((s) => s.t + STEP > range[0] && s.t < range[1]);
      if (!inside.length) return;
      const from = inside[0].t; const to = inside[inside.length - 1].t;
      selRange = [from, to + STEP];
      chart.dispatchAction({ type: 'brush', areas: [{ brushType: 'lineX', xAxisIndex: 0, coordRange: selRange }] });
      const n = inside.length;
      const sel = { range: selRange, from: iso(from), to: iso(to), unit, steps: n,
        weeks: unit === 'week' ? (n === 1 ? wkYear(from) : `${wk(from)} – ${wkYear(to)}`) : '',
        conds: [from === to ? { field, op: 'eq', values: [iso(from)] } : { field, op: 'between', values: [iso(from), iso(to)] }],
        rows: inside.reduce((x, s) => x + s.rows, 0), current: to === CUR };
      if (!silent) onSelect(sel);
    }

    function drawChart() {
      if (chart) chart.dispose();
      const th = window.EDAV2.chartTheme(); C = { ...th.C, warn: colour('--signal-warn') };
      chart = window.echarts.init($('[data-ec]'), th.name, { renderer: 'svg' });
      chart.setOption(option());
      chart.dispatchAction({ type: 'takeGlobalCursor', key: 'brush', brushOption: { brushType: 'lineX', brushMode: 'single' } });
      chart.on('brushEnd', (e) => { const a = e.areas && e.areas[0]; if (a && a.coordRange && a.coordRange[1] - a.coordRange[0] > STEP / 3) select(a.coordRange); });
      chart.getZr().on('click', (e) => {
        const p = [e.offsetX, e.offsetY];
        if (!chart.containPixel({ gridIndex: 0 }, p)) return;
        const t = F.stepOf(chart.convertFromPixel({ xAxisIndex: 0 }, p[0]));
        if (t >= W8.from && t < W8.to) select([t, t + 1]);
      });
      if (selRange) select(selRange, true);
    }

    // The setting changes the verdict at once, from the result as it is, without a run.
    $('[data-dr-limit]').addEventListener('change', (e) => { st.limit = e.target.value; drawVerdict(); drawChart(); onLimit(st.limit); });

    drawDates(); drawStep(); drawVerdict(); drawChart();
    const ro = new ResizeObserver(() => { if (!chart) return; chart.resize(); chart.setOption({ series: [{ id: 'rows', barWidth: barWidth() }] }); });
    ro.observe($('[data-ec]'));
    return {
      select, hint,
      // No lane of Notes on this chart: the Notes table under the result lists them.
      setNotes() {},
      dispose: () => { ro.disconnect(); chart.dispose(); },
    };
  }

  window.EDAV2.daterange = {
    has: (which, field) => Boolean(seriesOf(which, field)),
    limitOf: (which, field) => stOf(which, field).limit,
    info, facts, mount,
  };
})();
