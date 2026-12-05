// edaV2, the result of Volume over time on a date, on the page of its cell, as agreed with Max on 2026-12-05
// (DEC-ED-81 to DEC-ED-86, FR-ED-09). The volume of the date itself: its rows per day, never the sum of a field, without
// settings. Per day by default; drawn per 7, 14, 21 or 28 days from a Monday only changes the drawing, a block a point on
// its first day on an axis in calendar days. At most 365 points at a time, with the zoom chart of the whole history
// always under it, its window on what the chart shows; Zoom into this for what the chart shows, naming its period. A
// click or a drag selects whole blocks, which the page of the cell reads as a condition of the Row filter with what to do
// next (DEC-ED-79). The Notes the Notes table lists drawn over their periods, in a lane on top (DEC-UX-420). Under the
// chart two halves: the common numbers per block size over the whole history, and the strange cases, the days and
// periods outside the 28 days around them, found on the days whatever the chart is drawn per, never drawn on the chart,
// each with Zoom in. Drawn with Apache ECharts in the browser as SVG, in a theme made from the tokens (DEC-UX-418).
// Placeholder data only: Credit leads, created_at, a row per credit lead. A date whose rows come once a period, such as
// week_start of Weekly lead volume, has no result yet (OP-ED-50): EDAV2.volume.has() says so.
// EDAV2.volume.has(which, field); .days(which, field) gives its rows per day, the numbers its queries return;
// .facts(which, field) gives { says }; .mount(element, { which, field, onSelect, onOpenNote }) draws the result into the
// element and returns { setNotes(notes), select(range, silent), view(), show(from, to), dispose() }.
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
  const esc = (v) => String(v).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

  // ---- placeholder data, as agreed: Credit leads, created_at, from Monday 4 Dec 2023 to today, a little quieter at
  // weekends; a peak, a dip, a day without rows (GAP-235) and a stretch of five busy days (OBS-236).
  const SERIES = {};
  {
    const TODAY = ms('2026-12-05'); const FIRST = ms('2023-12-04');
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
    SERIES['leads|created_at'] = { first: FIRST, today: TODAY, days };
  }
  const seriesOf = (which, field) => SERIES[`${which}|${field}`];

  // ---- what follows from the days, once per series: the blocks, the common numbers and the strange cases
  const SIZES = [1, 7, 14, 21, 28];
  function blocksOf(s, k) {
    const out = [];
    for (let i = 0; i < s.days.length; i += k) {
      const part = s.days.slice(i, i + k);
      out.push({ t: part[0].t, end: part[0].t + k * DAY, rows: part.reduce((a, d) => a + d.rows, 0), complete: part.length === k && part[part.length - 1].t < s.today });
    }
    return out;
  }
  function derived(s) {
    if (s.m) return s.m;
    const done = s.days.slice(0, -1); // every day but today, not complete
    // The common numbers per block size, over the whole history, complete blocks only (DEC-ED-83).
    const numbers = SIZES.map((k) => {
      const v = blocksOf(s, k).filter((b) => b.complete).map((b) => b.rows).sort((a, b) => a - b);
      const avg = v.reduce((a, b) => a + b, 0) / v.length;
      const sd = Math.sqrt(v.reduce((a, b) => a + (b - avg) ** 2, 0) / (v.length - 1));
      return { k, avg, sd, p25: quantile(v, 0.25), p50: quantile(v, 0.5), p75: quantile(v, 0.75) };
    });
    // The strange cases, on the days themselves (DEC-ED-84), with the weekly rhythm taken out first (DEC-ED-93): each
    // day is divided by how busy its weekday usually is over the 13 weeks around it, the average of that weekday against
    // the average of all days, leaving out the most extreme values; data without a rhythm gets 1 and stays as it is.
    // Then a day is strange outside P25 − 1.5 × IQR to P75 + 1.5 × IQR of the 28 days around it, the 14 before and the
    // 14 after; a day without rows always; strange days of one kind in a row join into one period, compared with the 14
    // days before it and the 14 after it. What it says is turned back into rows, per weekday.
    const trimmed = (v, cut) => { const x = v.filter((r) => r > 0).sort((a, b) => a - b); const y = x.length > 2 * cut + 1 ? x.slice(cut, x.length - cut) : x; return y.length ? y.reduce((a, b) => a + b, 0) / y.length : 0; };
    const factor = done.map((_, i) => {
      const same = []; const all = [];
      for (let j = i - 45; j <= i + 45; j++) if (j >= 0 && j < done.length) { all.push(done[j].rows); if ((j - i) % 7 === 0) same.push(done[j].rows); }
      const a = trimmed(all, 3); const w = trimmed(same, 1);
      return a && w ? w / a : 1;
    });
    const adj = done.map((d, i) => d.rows / factor[i]);
    const WEEKDAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    function windowOf(i0, i1) {
      const w = [];
      for (let j = i0 - 14; j <= i1 + 14; j++) if (j >= 0 && j < done.length && (j < i0 || j > i1)) w.push(adj[j]);
      w.sort((a, b) => a - b);
      const p25 = quantile(w, 0.25); const p75 = quantile(w, 0.75); const iqr = p75 - p25;
      return { p25, p50: quantile(w, 0.5), p75, iqr, lo: p25 - 1.5 * iqr, hi: p75 + 1.5 * iqr };
    }
    const kindOf = (i) => { const r = done[i].rows; const w = windowOf(i, i); return r === 0 ? 'none' : adj[i] > w.hi ? 'higher' : adj[i] < w.lo ? 'lower' : null; };
    const cases = [];
    for (let i = 0; i < done.length; i++) {
      const kind = kindOf(i);
      if (!kind) continue;
      const last = cases[cases.length - 1];
      if (last && last.kind === kind && last.i1 === i - 1) last.i1 = i; else cases.push({ kind, i0: i, i1: i });
    }
    cases.forEach((c) => {
      const w = windowOf(c.i0, c.i1);
      const idx = []; for (let j = c.i0; j <= c.i1; j++) idx.push(j);
      const n = idx.length;
      const avg = idx.reduce((a, j) => a + done[j].rows, 0) / n;
      const f = idx.reduce((a, j) => a + factor[j], 0) / n; // the usual level of these days, back in rows
      c.from = done[c.i0].t; c.to = done[c.i1].t; c.n = n;
      c.value = n === 1 ? `${fmt(avg)} rows` : `${fmt(avg)} a day`;
      const ratio = (avg / (w.p50 * f)).toFixed(1);
      const usual = n === 1 ? `a usual ${WEEKDAY[new Date(done[c.i0].t).getDay()]} around then` : 'those days usually';
      c.why = c.kind === 'none' ? `No rows, while ${usual} ${n === 1 ? 'has' : 'have'} ${fmt(w.p25 * f)} to ${fmt(w.p75 * f)}`
        : n === 1 ? `${usual[0].toUpperCase()}${usual.slice(1)} has ${fmt(w.p25 * f)} to ${fmt(w.p75 * f)}; ${ratio} × its median, ${fmt(w.p50 * f)}`
          : `${n} days in a row ${c.kind === 'higher' ? 'above' : 'below'} the days around them; ${ratio} × what ${usual} have, ${fmt(w.p50 * f)} a day`;
      // Most strange first: how far it lies outside the middle half of its window, counted in IQRs (a proposal, OP-ED-47).
      const avgAdj = idx.reduce((a, j) => a + adj[j], 0) / n;
      c.score = c.kind === 'higher' ? (avgAdj - w.p75) / Math.max(1e-9, w.iqr) : (w.p25 - avgAdj) / Math.max(1e-9, w.iqr);
    });
    cases.sort((a, b) => b.score - a.score);
    s.m = { done, numbers, cases };
    return s.m;
  }

  // What Data Hub says: the days, those without rows, the usual range of a day and how many strange cases.
  function facts(which, field) {
    const s = seriesOf(which, field);
    const { done, cases } = derived(s);
    const withRows = done.filter((d) => d.rows).map((d) => d.rows).sort((a, b) => a - b);
    const none = done.filter((d) => !d.rows);
    const says = `<b>${fmt(s.days.length)} days from ${day(s.first)} to today, ${none.length ? `${none.length} without rows: ${none.map((d) => day(d.t)).join(', ')}` : 'none without rows'}.</b> `
      + `A day usually has ${fmt(quantile(withRows, 0.25))} to ${fmt(quantile(withRows, 0.75))} rows. ${cases.length} strange cases: days or periods outside the days around them.`;
    return { says };
  }

  // ---- the theme from the tokens of the page, light or dark (DEC-UX-418), read as the page has them; the web app makes
  // it from tokens.css once.
  const probe = document.createElement('i');
  const colour = (v) => { if (!probe.isConnected) { probe.style.display = 'none'; document.body.append(probe); } probe.style.color = `var(${v})`; return getComputedStyle(probe).color; };
  const alpha = (c, a) => c.replace(/^rgb\((.*)\)$/, `rgba($1, ${a})`);
  function themeOf() {
    const C = { text: colour('--text-primary'), secondary: colour('--text-secondary'), muted: colour('--text-muted'), olive: colour('--col-olive'),
      grid: colour('--tint-hover'), axis: colour('--tint-active'), paper: colour('--surface-solid') };
    const font = 'Poppins, system-ui, sans-serif';
    const name = `datahub-${document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'}`;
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
  const TYPE = { iss: ['ISS', '--signal-urgent'], gap: ['GAP', '--col-slate'], obs: ['OBS', '--text-secondary'] };
  const KIND = { higher: ['Higher', 'ph-arrow-up'], lower: ['Lower', 'ph-arrow-down'], none: ['Without rows', 'ph-prohibit'] };

  // How it is drawn, per date, kept while the page of the cell draws itself again: drawn per, the filter of the strange
  // cases, the case zoomed into and the window of the chart.
  const memo = {};

  function mount(el, { which, field, onSelect = () => {}, onOpenNote = () => {} }) {
    const s = seriesOf(which, field);
    const { cases, numbers } = derived(s);
    const st = memo[`${which}|${field}`] || (memo[`${which}|${field}`] = { k: 1, filter: 'all', zoomedOn: null, window: null });
    const blocks = () => blocksOf(s, st.k);
    let chart = null; let C = null;
    let notes = []; let drawnNotes = []; let laneData = []; let lanes = 1;

    el.innerHTML = `<div class="c2-chartbox vt-box">
        <div class="vt-tools">
          <span class="vt-drawn">Drawn
            <span class="vt-segs" role="group" aria-label="Drawn per">${SIZES.map((k) => `<button type="button" class="vt-seg" data-vt-k="${k}">${k === 1 ? 'Per day' : `${k} days`}</button>`).join('')}</span>
          </span>
          <span class="vt-legend"><span><i></i>Rows</span><span><i class="dash"></i>Today, not complete</span></span>
          <span class="vt-right">
            <button type="button" class="btn-quiet outline sm" data-vt-back hidden><i class="ph ph-arrow-counter-clockwise"></i>Back to 365 days</button>
            <button type="button" class="btn-primary sm" data-query="view" title="The rows per day of what the chart shows, in the query sheet"></button>
          </span>
        </div>
        <div class="vt-ec" data-ec></div>
        <div class="c2-sel" data-sel></div>
      </div>
      <div class="vt-halves">
        <section class="vt-card" aria-label="Common numbers">
          <h3>Common numbers</h3>
          <span class="meta">Rows per block, over the whole history. The block drawn now is marked.</span>
          <div class="vt-scroll"><table class="vt-table">
            <thead><tr><th scope="col">Per</th><th scope="col">Average</th><th scope="col">Std dev</th><th scope="col">P25</th><th scope="col">Median</th><th scope="col">P75</th></tr></thead>
            <tbody data-vt-numbers></tbody>
          </table></div>
        </section>
        <section class="vt-card" aria-label="Strange cases">
          <h3>Strange cases</h3>
          <span class="meta">Days and periods outside the 28 days around them, found on the days themselves. Most strange first.</span>
          <div class="vt-chips" role="group" aria-label="Show" data-vt-chips></div>
          <ul class="vt-cases" data-vt-cases></ul>
        </section>
      </div>`;
    const $ = (q) => el.querySelector(q);

    function drawNumbers() {
      $('[data-vt-numbers]').innerHTML = numbers.map((n) => `<tr class="${n.k === st.k ? 'on' : ''}"><th scope="row">${n.k === 1 ? 'A day' : `${n.k} days`}</th>`
        + `<td>${fmt(n.avg, 1)}</td><td>± ${fmt(n.sd, 1)} · ${fmt((n.sd / n.avg) * 100)}%</td><td>${fmt(n.p25)}</td><td>${fmt(n.p50)}</td><td>${fmt(n.p75)}</td></tr>`).join('');
      el.querySelectorAll('[data-vt-k]').forEach((b) => { const on = +b.dataset.vtK === st.k; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
    }

    // A strange case a Note of this EDA-Probe on this date holds on shows the code of that Note: someone looked at it
    // already. A Note from another EDA-Probe over a longer period, such as a month, says nothing about the case.
    const noteOf = (c) => {
      const i = laneData.findIndex((d, j) => d[0] <= c.to && c.from < d[1] && drawnNotes[j].origin && drawnNotes[j].origin.kind === 'eda'
        && drawnNotes[j].origin.probe === 'volume' && drawnNotes[j].origin.field === field);
      return i < 0 ? null : drawnNotes[i];
    };
    function drawCases() {
      const count = (k) => cases.filter((c) => k === 'all' || c.kind === k).length;
      $('[data-vt-chips]').innerHTML = [['all', 'All'], ['higher', 'Higher'], ['lower', 'Lower'], ['none', 'Without rows']]
        .map(([k, label]) => `<button type="button" class="vt-chip${st.filter === k ? ' on' : ''}" data-vt-filter="${k}" aria-pressed="${st.filter === k}">${label} · ${count(k)}</button>`).join('');
      const [a, b] = windowNow();
      $('[data-vt-cases]').innerHTML = cases.filter((c) => st.filter === 'all' || c.kind === st.filter).map((c) => {
        const i = cases.indexOf(c);
        const on = st.zoomedOn === i;
        const [label, icon] = KIND[c.kind];
        const n = noteOf(c);
        const out = c.to < a || c.from > b;
        return `<li class="vt-case${on ? ' on' : ''}"><div class="vt-case-t"><b>${c.n === 1 ? wday(c.from) : span(c.from, c.to)}</b> <span>${c.value}</span>`
          + `<span class="pill warn"><i class="ph ${icon}"></i>${label}</span>${n ? `<span class="pill" title="${esc(n.title)}">${TYPE[n.type][0]}-${n.n}</span>` : ''}`
          + `<span class="meta">${c.why}${out ? ' · outside what the chart shows now' : ''}</span></div>`
          + `<button type="button" class="btn-quiet outline sm${on ? ' is-on' : ''}" data-vt-case="${i}" aria-pressed="${on}"><i class="ph ph-magnifying-glass-plus"></i>Zoom in</button></li>`;
      }).join('') || '<li class="vt-empty">No strange cases of this kind.</li>';
    }

    // What the chart shows now, as [from, to] of whole blocks, today at most.
    function windowNow() {
      if (!chart) return [s.first, s.today];
      const dz = chart.getOption().dataZoom[0];
      const bs = blocks();
      const lo = dz.startValue ?? bs[0].t; const hi = dz.endValue ?? bs[bs.length - 1].t;
      const inside = bs.filter((b) => b.t >= lo - 1 && b.t <= hi + 1);
      if (!inside.length) return [lo, hi];
      return [inside[0].t, Math.min(s.today, inside[inside.length - 1].end - DAY)];
    }
    function drawView() {
      const [a, b] = windowNow();
      const v = $('[data-query="view"]');
      v.innerHTML = `<i class="ph ph-magnifying-glass-plus"></i>Zoom into this · ${span(a, b)}`;
      v.dataset.from = iso(a); v.dataset.to = iso(b);
      $('[data-vt-back]').hidden = st.zoomedOn === null;
      if (chart) { const dz = chart.getOption().dataZoom[0]; st.window = [dz.startValue, dz.endValue]; }
      drawCases();
    }

    // ---- the Notes in the lane: those the Notes table lists that hold on a period of this date, each over its days, on
    // the first row of the lane where it overlaps no other; three rows at most.
    function periodOfNote(n) {
      const conds = n.where.filter((c) => c.field === field);
      if (!conds.length) return null;
      const floor = (t) => t - (((t % DAY) + DAY) % DAY);
      let from = s.first; let to = s.today + DAY;
      for (const c of conds) {
        const a = ms(c.values[0]); const b = c.values[1] && ms(c.values[1]);
        if (c.op === 'eq') { from = Math.max(from, a); to = Math.min(to, a + DAY); }
        else if (c.op === 'between') { from = Math.max(from, a); to = Math.min(to, floor(b) + DAY); }
        else if (c.op === 'ge') from = Math.max(from, a);
        else if (c.op === 'gt') from = Math.max(from, floor(a) + DAY);
        else if (c.op === 'le') to = Math.min(to, floor(a) + DAY);
        else if (c.op === 'lt') to = Math.min(to, a);
        else return null;
      }
      return to > from ? [from, to] : null;
    }
    function layNotes() {
      drawnNotes = notes.filter((n) => periodOfNote(n)).sort((a, b) => periodOfNote(a)[0] - periodOfNote(b)[0]);
      const ends = [];
      laneData = drawnNotes.map((n) => {
        const [f, t] = periodOfNote(n);
        let r = ends.findIndex((e) => e <= f);
        if (r < 0) r = Math.min(ends.length, 2);
        ends[r] = Math.max(ends[r] || 0, t);
        return [f, t, r, n.n];
      });
      lanes = Math.max(1, ends.length);
    }
    const codeOf = (n) => `${TYPE[n.type][0]}-${n.n}`;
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
      const col = colour(TYPE[n.type][1]); const code = codeOf(n); const tw = code.length * 6.4;
      // Its code inside it where it fits, else beside it where its row leaves room, else only in its tooltip.
      const same = laneData.map((d, j) => [d, j]).filter(([d, j]) => j !== i && d[2] === row);
      const next = Math.min(hi, ...same.filter(([d]) => d[0] >= laneData[i][1]).map(([d]) => Math.max(lo, px(d[0])[0])));
      const prev = Math.max(lo, ...same.filter(([d]) => d[1] <= laneData[i][0]).map(([d]) => Math.min(hi, px(d[1])[0])));
      const free = (a, b) => !placed.some((q) => q.row === row && q.a < b && a < q.b);
      let tx = null;
      if (x1 - x0 >= tw + 12) tx = x0 + 6;
      else if (next - x1 >= tw + 10 && free(x1, x1 + tw + 10)) tx = x1 + 5;
      else if (x0 - prev >= tw + 10 && free(x0 - tw - 10, x0)) tx = x0 - 5 - tw;
      if (tx !== null) placed.push({ row, a: tx - 4, b: tx + tw + 4 });
      return { type: 'group', children: [
        { type: 'rect', shape: { x: x0, y: y - h / 2, width: x1 - x0, height: h, r: 3 }, style: { fill: alpha(col, 0.18), stroke: col, lineWidth: 1 } },
        ...(tx === null ? [] : [{ type: 'text', silent: true, style: { text: code, x: tx, y, verticalAlign: 'middle', fontSize: 10.5, fontWeight: 500, fontFamily: 'Poppins, system-ui, sans-serif', fill: col } }]),
      ] };
    }
    function noteTip(p) {
      const n = drawnNotes[p.dataIndex];
      return `<b>${codeOf(n)}</b> · ${esc(n.title)}<br><span style="opacity:.7">${span(p.value[0], p.value[1] - DAY)} · a click opens the Note</span>`;
    }
    // The values of a point, in the standard tooltip of ECharts (DEC-ED-86): the day or the block, its rows, and that a
    // click selects it.
    function tip(ps) {
      const p = ps.find((x) => x.seriesId === 'rows' || x.seriesId === 'tail');
      if (!p) return '';
      const b = blocks().find((x) => x.t === p.value[0]);
      if (!b) return '';
      const head = st.k === 1 ? wday(b.t) : `${span(b.t, Math.min(s.today, b.end - DAY))} · ${st.k} days`;
      return `<b>${head}</b>${b.complete ? '' : ' · not complete'}<br>${fmt(b.rows)} rows<br><span style="opacity:.6">A click selects ${st.k === 1 ? 'this day' : 'these days'}</span>`;
    }

    function option() {
      const bs = blocks();
      const cur = bs[bs.length - 1];
      const doneB = cur.complete ? bs : bs.slice(0, -1);
      const tail = cur.complete ? [] : bs.slice(-2);
      const L = 52; const R = 18;
      const per = st.k === 1 ? 'a day' : `per ${st.k} days`;
      const win = st.window || [bs[Math.max(0, bs.length - 365)].t, cur.t];
      return {
        aria: { enabled: true, label: { description: `Volume over time on ${field}: the rows ${per}, from ${day(s.first)} to today.` } },
        animation: false,
        title: [{ text: `Notes on a period of ${field}`, left: L, top: 8 }, { text: `Rows ${per}`, left: L, top: 74 }],
        grid: [{ left: L, right: R, top: 94, bottom: 90 }, { left: L, right: R, top: 26, height: 36 }],
        xAxis: [
          { type: 'time', gridIndex: 0, min: s.first, max: cur.end, axisLabel: { hideOverlap: true }, axisPointer: { label: { show: false } } },
          { type: 'time', gridIndex: 1, min: s.first, max: cur.end, show: false, axisPointer: { show: false } },
        ],
        yAxis: [{ type: 'value', gridIndex: 0, min: 0, splitNumber: 4 }, { id: 'lane', type: 'value', gridIndex: 1, min: -0.5, max: Math.max(1.5, lanes - 0.5), inverse: true, show: false }],
        axisPointer: { link: [{ xAxisIndex: 'all' }], lineStyle: { color: C.muted, width: 1 } },
        tooltip: { trigger: 'axis', confine: true, axisPointer: { type: 'line' }, formatter: tip },
        // The zoom chart: always there, the whole history, with the window of what the chart shows, at most 365 points.
        dataZoom: [{ type: 'slider', xAxisIndex: [0, 1], bottom: 12, height: 40, showDetail: true, realtime: true, labelFormatter: (v) => day(v),
          maxValueSpan: 364 * st.k * DAY, minValueSpan: 6 * DAY, startValue: win[0], endValue: win[1] }],
        brush: { xAxisIndex: [0], brushType: 'lineX', brushMode: 'single', transformable: true, removeOnClick: false, throttleType: 'debounce', throttleDelay: 60,
          brushStyle: { color: alpha(C.text, 0.07), borderColor: C.secondary, borderWidth: 1 }, outOfBrush: { colorAlpha: 0.45 }, toolbox: [] },
        toolbox: { show: false },
        series: [
          { id: 'rows', type: 'line', xAxisIndex: 0, yAxisIndex: 0, showSymbol: st.k > 7, symbolSize: 4, sampling: 'lttb', lineStyle: { width: 1.5, color: C.olive }, itemStyle: { color: C.olive },
            emphasis: { disabled: true }, data: doneB.map((b) => [b.t, b.rows]) },
          { id: 'tail', type: 'line', xAxisIndex: 0, yAxisIndex: 0, showSymbol: true, symbol: 'emptyCircle', symbolSize: 5, lineStyle: { width: 1.5, color: C.olive, type: [2, 3] },
            itemStyle: { color: C.olive }, emphasis: { disabled: true }, tooltip: { show: false }, data: tail.map((b) => [b.t, b.rows]) },
          { id: 'band', type: 'line', xAxisIndex: 0, yAxisIndex: 0, data: [], silent: true, tooltip: { show: false }, markArea: { silent: true, data: [] } },
          { id: 'notes', type: 'custom', xAxisIndex: 1, yAxisIndex: 1, clip: false, renderItem: noteBar, encode: { x: [0, 1], y: 2 }, data: laneData, tooltip: { trigger: 'item', formatter: noteTip } },
        ],
      };
    }

    // A selection snaps to whole blocks of the drawing, so that what is selected is what its query returns, and is read
    // by the page of the cell as a condition of the Row filter (DEC-ED-79). Silent, it only draws the brush.
    function select(range, silent) {
      if (!range) { chart.dispatchAction({ type: 'brush', areas: [] }); if (!silent) onSelect(null); return; }
      const bs = blocks();
      const first = bs.filter((b) => b.end > range[0])[0]; const lastB = bs.filter((b) => b.t < range[1]).pop();
      if (!first || !lastB || lastB.t < first.t) return;
      const from = first.t; const to = Math.min(s.today, lastB.end - DAY);
      const inside = s.days.filter((d) => d.t >= from && d.t <= to);
      chart.dispatchAction({ type: 'brush', areas: [{ brushType: 'lineX', xAxisIndex: 0, coordRange: [from, lastB.end] }] });
      const sel = { range: [from, lastB.end], from: iso(from), to: iso(to),
        conds: [from === to ? { field, op: 'eq', values: [iso(from)] } : { field, op: 'between', values: [iso(from), iso(to)] }],
        days: inside.length, rows: inside.reduce((x, d) => x + d.rows, 0), current: to >= s.today };
      if (!silent) onSelect(sel);
    }

    function drawChart() {
      if (chart) chart.dispose();
      const th = themeOf(); C = th.C;
      chart = window.echarts.init($('[data-ec]'), th.name, { renderer: 'svg' });
      chart.setOption(option());
      chart.dispatchAction({ type: 'takeGlobalCursor', key: 'brush', brushOption: { brushType: 'lineX', brushMode: 'single' } });
      chart.on('brushEnd', (e) => { const a = e.areas && e.areas[0]; if (a && a.coordRange && a.coordRange[1] - a.coordRange[0] > DAY / 2) select(a.coordRange); });
      chart.getZr().on('click', (e) => {
        const p = [e.offsetX, e.offsetY];
        if (!chart.containPixel({ gridIndex: 0 }, p)) return;
        const t = chart.convertFromPixel({ xAxisIndex: 0 }, p[0]);
        const b = blocks().filter((x) => x.t <= t + (st.k * DAY) / 2).pop();
        if (b) select([b.t, b.t + 1]);
      });
      // A Note pointed at lights up its days over the chart; a click opens it.
      chart.on('mouseover', { seriesId: 'notes' }, (p) => {
        const col = colour(TYPE[drawnNotes[p.dataIndex].type][1]);
        chart.setOption({ series: [{ id: 'band', markArea: { silent: true, itemStyle: { color: alpha(col, 0.16) }, data: [[{ xAxis: laneData[p.dataIndex][0] }, { xAxis: laneData[p.dataIndex][1] }]] } }] });
      });
      chart.on('mouseout', { seriesId: 'notes' }, () => chart.setOption({ series: [{ id: 'band', markArea: { data: [] } }] }));
      chart.on('click', { seriesId: 'notes' }, (p) => onOpenNote(drawnNotes[p.dataIndex].n));
      chart.on('datazoom', drawView);
      drawView(); drawNumbers();
    }

    // Zoom in on a strange case (DEC-ED-85): drawn per day, the case and a quarter of its length on either side, rounded
    // up to whole days, at least 7, the case selected.
    function zoomIn(i) {
      const c = cases[i];
      if (st.k !== 1) { st.k = 1; st.window = null; drawChart(); }
      const m = Math.max(7, Math.ceil(Math.round((c.to - c.from) / DAY) * 0.25));
      st.zoomedOn = i;
      chart.dispatchAction({ type: 'dataZoom', startValue: Math.max(s.first, c.from - m * DAY), endValue: Math.min(s.today, c.to + m * DAY) });
      select([c.from, c.to + DAY]);
      drawView();
    }
    function back() {
      st.zoomedOn = null;
      const bs = blocks();
      chart.dispatchAction({ type: 'dataZoom', startValue: bs[Math.max(0, bs.length - 365)].t, endValue: bs[bs.length - 1].t });
      select(null);
      drawView();
    }

    el.addEventListener('click', (e) => {
      const seg = e.target.closest('[data-vt-k]');
      if (seg) { if (+seg.dataset.vtK === st.k) return; st.k = +seg.dataset.vtK; st.zoomedOn = null; st.window = null; drawChart(); select(null); return; }
      const chip = e.target.closest('[data-vt-filter]');
      if (chip) { st.filter = chip.dataset.vtFilter; drawCases(); return; }
      const zc = e.target.closest('[data-vt-case]');
      if (zc) { zoomIn(+zc.dataset.vtCase); return; }
      if (e.target.closest('[data-vt-back]')) back();
    });

    drawChart();
    const ro = new ResizeObserver(() => chart && chart.resize());
    ro.observe($('[data-ec]'));
    return {
      setNotes(list) {
        notes = list; layNotes();
        const other = notes.length - drawnNotes.length;
        chart.setOption({ title: [{ text: `Notes on a period of ${field}${drawnNotes.length ? '' : ': none'}${other ? `  ·  ${other} more listed below hold on no period of it` : ''}` }],
          yAxis: [{ id: 'lane', max: Math.max(1.5, lanes - 0.5) }], series: [{ id: 'notes', data: laneData }] });
        drawCases();
      },
      select,
      // What the chart shows, as dates; and showing a period, as the address asks.
      view: () => windowNow().map(iso),
      show(from, to) { st.zoomedOn = null; chart.dispatchAction({ type: 'dataZoom', startValue: ms(from), endValue: ms(to) }); drawView(); },
      dispose: () => { ro.disconnect(); chart.dispose(); },
    };
  }

  // The theme of the charts of the EDA, shared with the other results drawn in ECharts, such as Date range.
  window.EDAV2.chartTheme = themeOf;
  window.EDAV2.volume = {
    has: (which, field) => Boolean(seriesOf(which, field)),
    days: (which, field) => seriesOf(which, field).days.map((d) => ({ start: iso(d.t), rows: d.rows })),
    facts, mount,
  };
})();
