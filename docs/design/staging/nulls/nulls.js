// Staging: the result of Nulls on one field, as designed with Max on 2026-12-05 (README.md next to this file).
// What makes the empty rows of this field: a treemap of them over the Key Fields, a box per Key Field, all equally big,
// its values as tiles. The size of a tile is its share of the empty rows (the common), its shade how much more that is
// than its share of the filled rows (the cause); a box differs as much as the positive differences of its values add
// up to. A click zooms into a Key Field; there a click on a value selects it, read as a condition of the Row filter.
// Placeholder data only.
(() => {
  const Q = new URLSearchParams(location.search);
  const $ = (s) => document.querySelector(s);
  const fmt = (n) => n.toLocaleString('en-GB');
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const day = (d) => { const x = new Date(`${d}T00:00:00Z`); return `${x.getUTCDate()} ${MONTHS[x.getUTCMonth()]} ${x.getUTCFullYear()}`; };

  // ---- placeholder data: Orders, a row per order; the field, how often it is empty, and per Key Field its values as
  // [name, share of the empty rows, share of the filled rows] in percent
  const CASE = ['few', 'none', 'role'].includes(Q.get('case')) ? Q.get('case') : 'main';
  const ROWS = 41866;
  const F = {
    resource: 'Orders',
    field: CASE === 'role' ? 'ordered_at' : 'price',
    empty: CASE === 'few' ? 23 : CASE === 'none' ? 0 : 1400,
    role: CASE === 'role' ? 'When it happened' : null,
  };
  const KEYS = [
    { name: 'lead_source', hue: '--col-slate', values: [['website', 90, 40], ['email', 5, 22], ['landing-page', 3, 18], ['google', 1, 12], ['partner', 1, 8]] },
    // a date in at most 10 forks, cut where the empty rows change, rounded to whole months, in the order of time
    { name: 'created_at', hue: '--col-olive', time: true, values: [
      ['Dec 2023 – Feb 2024', 30, 10, '2023-12-01', '2024-02-29'], ['Mar – Jun 2024', 14, 14, '2024-03-01', '2024-06-30'],
      ['Jul – Dec 2024', 18, 22, '2024-07-01', '2024-12-31'], ['Jan – Jun 2025', 16, 22, '2025-01-01', '2025-06-30'],
      ['Jul – Dec 2025', 12, 18, '2025-07-01', '2025-12-31'], ['Jan – Dec 2026', 10, 14, '2026-01-01', '2026-12-05']] },
    // empty in another Key Field is a value of its own
    { name: 'product', hue: '--col-bordeaux', values: [['purchase', 40, 46], ['refinance', 31, 33], ['renovation', 17, 20], ['(empty)', 12, 1]] },
    { name: 'payment_method', hue: '--col-ochre', values: [['cc', 90, 88], ['direct', 10, 12]] },
    { name: 'country', hue: '--col-teal', values: [['Netherlands', 27, 26], ['Belgium', 26, 25], ['France', 24, 25], ['Germany', 23, 24]] },
    // an id with many values: its 9 values with the most empty rows, and the rest
    { name: 'office_id', hue: '--col-magenta', values: [['office-1043', 6, 4], ['office-1007', 5, 5], ['office-1120', 4, 4], ['office-1311', 4, 4], ['office-1002', 3, 3],
      ['office-1218', 3, 3], ['office-1044', 3, 3], ['office-1190', 3, 3], ['office-1093', 2, 3], ['the rest of the 403 values', 67, 68]] },
  ];
  // a box differs as much as the positive differences of its values add up to: 0% the same mix, 100% another one
  KEYS.forEach((k) => { k.diff = k.values.reduce((x, [, e, f]) => x + Math.max(0, e - f), 0); k.on = true; });
  const lean = (k) => [...k.values].sort((a, b) => (b[1] - b[2]) - (a[1] - a[2]))[0];
  const shown = () => KEYS.filter((k) => k.on).sort((a, b) => b.diff - a.diff);
  // the shade: only a positive difference glows, full from 30 points
  const shade = (e, f) => 0.1 + 0.85 * Math.min(1, Math.max(0, e - f) / 30);
  const rowsOf = (share) => Math.round((share / 100) * F.empty);

  const state = { zoom: Q.get('zoom') || null, sel: null };
  if (state.zoom && !KEYS.some((k) => k.name === state.zoom)) state.zoom = null;
  if (state.zoom && Q.get('sel')) state.sel = Q.get('sel');

  // ---- the colours from the tokens of the page, light or dark (DEC-UX-418), read as the page has them
  const probe = document.createElement('i');
  const colour = (v) => { if (!probe.isConnected) { probe.style.display = 'none'; document.body.append(probe); } probe.style.color = `var(${v})`; return getComputedStyle(probe).color; };
  const alpha = (c, a) => c.replace(/^rgb\((.*)\)$/, `rgba($1, ${a})`);
  let C;
  function theme() {
    C = { text: colour('--text-primary'), muted: colour('--text-muted'), axis: colour('--tint-active'), paper: colour('--surface-solid') };
    KEYS.forEach((k) => { k.c = colour(k.hue); });
    const name = `staging-${document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'}`;
    window.echarts.registerTheme(name, {
      backgroundColor: 'transparent', textStyle: { fontFamily: 'Poppins, system-ui, sans-serif', color: C.text },
      tooltip: { backgroundColor: C.paper, borderColor: C.axis, textStyle: { color: C.text, fontSize: 12 }, extraCssText: 'box-shadow: 0 4px 14px rgba(0,0,0,.12); border-radius: 8px;' },
    });
    return name;
  }
  const toast = (text) => { const el = $('#nl-toast'); el.textContent = text; el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => { el.hidden = true; }, 2600); };

  // ---- the sentence
  function says() {
    const f = `<b>${F.field}</b>`;
    if (!F.empty) { $('#nl-says').innerHTML = `${f} is never empty: in none of its ${fmt(ROWS)} rows.`; return; }
    const pct = (F.empty / ROWS) * 100;
    const head = `${f} is empty in ${fmt(F.empty)} of ${fmt(ROWS)} rows (${pct < 0.1 ? pct.toFixed(2) : pct.toFixed(1)}%).`;
    const role = F.role ? ` It holds the role ${F.role} of its model type, so it may never be empty.` : '';
    if (F.empty < 30) { $('#nl-says').innerHTML = `${head}${role} Too few to tell where they gather: here are the rows themselves.`; return; }
    const k = shown()[0];
    if (!k) { $('#nl-says').innerHTML = `${head}${role} Tick a Key Field in the settings to see where its empty rows gather.`; return; }
    const [v, e, fl] = lean(k);
    const what = v === '(empty)' ? `an empty ${k.name}` : v;
    $('#nl-says').innerHTML = `${head}${role} By <b>${k.name}</b> its empty rows differ most from the filled ones, ${k.diff}%: ${what} holds ${e}% of them, against ${fl}% of the filled rows.`;
  }

  // ---- the treemap
  const vid = (k, v) => `${k.name}|${v}`;
  function nodeOf(k, big) {
    return {
      id: `k|${k.name}`, name: k.name, value: 100, key: k.name, diff: k.diff,
      // the band of a box takes the same shade as its tiles, from how much its empty rows differ: the loudest first
      itemStyle: { color: alpha(k.c, 0.06), borderColor: alpha(k.c, Math.max(0.22, shade(k.diff, 0))) },
      // zoomed in, the breadcrumb above the treemap names the Key Field instead of the band
      upperLabel: { show: !big, height: 30, padding: [0, 10], verticalAlign: 'middle', formatter: () => `{f|${k.name}}{m|the empty rows differ ${k.diff}%}`,
        rich: shade(k.diff, 0) > 0.5
          ? { f: { color: '#ffffff', fontWeight: 700, fontSize: 13, padding: [0, 10, 0, 0] }, m: { color: 'rgba(255,255,255,0.88)', fontSize: 11.5 } }
          : { f: { color: C.text, fontWeight: 700, fontSize: 13, padding: [0, 10, 0, 0] }, m: { color: C.muted, fontSize: 11.5 } } },
      children: (k.time ? k.values : [...k.values].sort((a, b) => b[1] - a[1])).map(([v, e, fl]) => {
        const op = shade(e, fl); const selected = state.zoom === k.name && state.sel === v;
        return {
          id: vid(k, v), name: v, value: e, e, fl, key: k.name, isValue: true,
          itemStyle: { color: alpha(k.c, op), borderColor: selected ? C.text : C.paper, borderWidth: selected ? 3 : 1,
            decal: v === '(empty)' ? { symbol: 'rect', symbolSize: 1, dashArrayX: [1, 0], dashArrayY: [3, 5], rotation: -Math.PI / 4, color: alpha(C.paper, 0.6) } : undefined },
          // in the overview a tile too small to read keeps its shade and its tooltip, without a label
          label: { show: big ? e >= 2 : e >= 14, color: op > 0.5 && v !== '(empty)' ? '#ffffff' : C.text,
            ...(v === '(empty)' ? { backgroundColor: alpha(C.paper, 0.92), borderRadius: 4, padding: [5, 8] } : {}), formatter: () => (big ? `{n|${v}}\n{s|${e}% of the empty rows}\n{s|${fl}% of the filled}` : `{n|${v}}\n{s|${e}% · ${fl}% filled}`) },
        };
      }),
    };
  }
  function tip(p) {
    const d = p.data; if (!d) return '';
    if (!d.isValue) return `<b>${d.name}</b><br>its empty rows differ ${d.diff}% from the filled ones<br><span style="opacity:.6">${state.zoom ? '' : 'A click zooms into it'}</span>`;
    const more = d.e - d.fl;
    return `<b>${d.key} · ${d.name}</b><br>${fmt(rowsOf(d.e))} empty rows: ${d.e}% of them<br>${d.fl}% of the filled rows · ${more > 0 ? `+${more} points` : 'no more than among the filled'}<br><span style="opacity:.6">${state.zoom ? 'A click selects it' : 'A click zooms into ' + d.key}</span>`;
  }
  function option() {
    const keys = shown(); const big = Boolean(state.zoom);
    const data = (state.zoom ? keys.filter((k) => k.name === state.zoom) : keys).map((k) => nodeOf(k, big));
    return {
      aria: { enabled: true, label: { description: `Nulls on ${F.field}: where its ${fmt(F.empty)} empty rows gather, over ${keys.length} Key Fields.` } },
      animationDurationUpdate: 450,
      tooltip: { confine: true, formatter: tip },
      series: [{ id: 'tm', type: 'treemap', roam: false, nodeClick: false, breadcrumb: { show: false }, sort: false, left: 0, right: 0, top: 0, bottom: 0, squareRatio: 1.25,
        label: { show: true, position: 'insideTopLeft', padding: [7, 9], overflow: 'truncate', ellipsis: '…',
          rich: { n: { fontSize: big ? 14 : 12.5, fontWeight: 600, lineHeight: big ? 20 : 17 }, s: { fontSize: big ? 12 : 11, lineHeight: 15 } } },
        levels: [{ itemStyle: { color: C.paper, borderColor: C.paper, borderWidth: 0, gapWidth: 8 } }, { itemStyle: { borderWidth: 1.5, gapWidth: 2 } }, { itemStyle: { gapWidth: 0 } }],
        data }],
    };
  }

  // ---- the selection, read as a condition of the Row filter (DEC-ED-79)
  function condition(k, v) {
    const row = k.values.find((x) => x[0] === v);
    if (v === '(empty)') return `<b>${k.name}</b> is empty`;
    if (k.time) return `<b>${k.name}</b> is from ${day(row[3])} until ${day(row[4])}`;
    if (v.startsWith('the rest')) return `<b>${k.name}</b> is none of the ${k.values.length - 1} values shown`;
    return `<b>${k.name}</b> = ${v}`;
  }
  function drawSelection() {
    const k = KEYS.find((x) => x.name === state.zoom);
    const row = k && state.sel && k.values.find((x) => x[0] === state.sel);
    $('#nl-selhint').innerHTML = state.zoom
      ? '<i class="ph ph-cursor-click"></i> A click on a value selects it: then Zoom into this, Write a Note or Dig into it.'
      : '<i class="ph ph-cursor-click"></i> A click on a box, or on a value in it, zooms into that Key Field; there a click on a value selects it.';
    $('#nl-selhint').hidden = Boolean(row); $('#nl-selon').hidden = !row;
    if (!row) return;
    const [, e, fl] = row;
    $('#nl-selt').innerHTML = `<span class="cond"><b>${F.field}</b> is empty and ${condition(k, state.sel)}</span><span class="meta">${fmt(rowsOf(e))} rows · ${e}% of the empty rows, against ${fl}% of the filled rows</span>`;
  }

  // ---- the tools, the table and the form
  function drawTools() {
    const n = shown().length;
    $('#nl-grouped').textContent = `Grouped by ${n === KEYS.length ? `all ${n}` : `${n} of ${KEYS.length}`} Key Fields · in the settings`;
    const k = KEYS.find((x) => x.name === state.zoom);
    $('#nl-back').hidden = !k; $('#nl-crumb').hidden = !k;
    if (k) $('#nl-crumb').innerHTML = `All Key Fields › <b style="color:${k.c}">${k.name}</b> · its empty rows differ ${k.diff}%`;
  }
  function drawTable() {
    $('#nl-tbody').innerHTML = shown().map((k) => {
      const [v, e, fl] = lean(k);
      return `<tr data-key="${k.name}" data-val="${v}" tabindex="0"><td><span class="nl-sw" style="background:${alpha(k.c, shade(e, fl))};border-color:${k.c}"></span><span class="code">${k.name}</span></td><td class="num">${k.diff}%</td><td>${v}</td><td class="num">${e}%</td><td class="num">${fl}%</td></tr>`;
    }).join('');
  }
  function drawForm() {
    $('#nl-form-h').innerHTML = `Settings for <span class="code">${F.field}</span><span class="meta">Nulls</span>`;
    $('#nl-checks').innerHTML = KEYS.map((k) => `<label class="nl-check"><input type="checkbox" data-key="${k.name}" ${k.on ? 'checked' : ''}><span class="code">${k.name}</span></label>`).join(' ');
  }

  // ---- few empty rows: the rows themselves
  function drawFew() {
    const box = $('#nl-chartbox');
    if (!F.empty) { box.hidden = true; $('#nl-tablebox').hidden = true; return; }
    $('#nl-tablebox').hidden = true;
    const pick = (k, i) => { const vs = k.values.filter(([v]) => !v.startsWith('the rest') && v !== '(empty)'); return vs[(i * 7 + k.name.length) % vs.length][0]; };
    const rows = Array.from({ length: 8 }, (_, i) => `<tr><td class="code">${100231 + i * 377}</td><td class="empty">empty</td>${KEYS.map((k) => `<td>${k.time ? day(['2024-01-14', '2024-05-02', '2025-02-19', '2025-08-30', '2026-03-11', '2026-07-21', '2026-10-02', '2026-11-28'][i]) : pick(k, i)}</td>`).join('')}</tr>`).join('');
    box.innerHTML = `<h3>The ${F.empty} rows where <span class="code">${F.field}</span> is empty</h3>
      <table class="nl-rows"><thead><tr><th>order_id</th><th class="code">${F.field}</th>${KEYS.map((k) => `<th class="code">${k.name}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table>
      <div class="nl-more"><span class="meta">The first 8 of ${F.empty} rows; the query holds them all.</span><button type="button" class="btn-primary sm" data-q="few"><i class="ph ph-magnifying-glass-plus"></i> Zoom into this</button></div>`;
  }

  // ---- drawing
  let chart;
  function render() {
    if (!chart) {
      chart = window.echarts.init($('#nl-ec'), theme(), { renderer: 'svg' });
      chart.on('click', (p) => {
        const d = p.data; if (!d) return;
        if (!state.zoom) { zoom(d.key); return; }
        if (d.isValue) { state.sel = state.sel === d.name ? null : d.name; render(); }
      });
    }
    drawTools(); drawSelection(); drawTable(); says();
    const none = !shown().length;
    $('#nl-ec').style.display = none ? 'none' : ''; $('#nl-sel').hidden = none; $('#nl-tablebox').hidden = none;
    chart.setOption(option(), { replaceMerge: ['series'] });
    if (!none) chart.resize();
  }
  function zoom(key, sel = null) { state.zoom = key; state.sel = sel; render(); }

  document.addEventListener('click', (e) => {
    const q = e.target.closest('[data-q]');
    if (q) {
      const what = {
        probe: `Nulls on ${F.field}`,
        selection: state.sel ? [...$('#nl-selt .cond').childNodes].map((n) => n.textContent).join('') : '',
        few: `the ${F.empty} rows where ${F.field} is empty`,
      }[q.dataset.q];
      toast(`Opens the query of ${what} in the query sheet, over this page`); return;
    }
    if (e.target.closest('#nl-back')) { zoom(null); return; }
    if (e.target.closest('#nl-selx')) { state.sel = null; render(); return; }
    if (e.target.closest('#nl-note')) { toast(`Opens the sheet of a Note, its Scope: ${F.field} in the selection`); return; }
    if (e.target.closest('#nl-dig')) { toast('Opens Dig into it on the selection'); return; }
    if (e.target.closest('#nl-issue-yes')) { toast(`Opens the sheet of a Note: an Issue on ${F.field}, filled in as proposed, for you to confirm`); return; }
    if (e.target.closest('#nl-issue-no')) { $('#nl-issue').hidden = true; return; }
    if (e.target.closest('#nl-seen')) { $('#nl-seen').innerHTML = '<i class="ph-fill ph-check-circle"></i> Seen'; toast('Marked as seen'); return; }
    const tr = e.target.closest('#nl-tbody tr');
    if (tr) { zoom(tr.dataset.key, tr.dataset.val); $('#nl-chartbox').scrollIntoView({ behavior: 'smooth', block: 'start' }); }
  });
  document.addEventListener('keydown', (e) => { const tr = e.target.closest && e.target.closest('#nl-tbody tr'); if (tr && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); tr.click(); } });
  document.addEventListener('change', (e) => {
    const box = e.target.closest('#nl-checks input'); if (!box) return;
    KEYS.find((k) => k.name === box.dataset.key).on = box.checked;
    if (state.zoom && !KEYS.find((k) => k.name === state.zoom).on) { state.zoom = null; state.sel = null; }
    render();
  });
  let resizeT; addEventListener('resize', () => { clearTimeout(resizeT); resizeT = setTimeout(() => chart && chart.resize(), 120); });

  $('#nl-where').textContent = `${F.resource}, ${F.field}`;
  $('#nl-ran').textContent = `Ran on 5 Dec 2026 by you · read 6 MB · ${fmt(ROWS)} rows`;
  if (F.role && F.empty) {
    $('#nl-issue').hidden = false;
    $('#nl-issue-t').innerHTML = `Data Hub proposes an Issue on <b>${F.field}</b>: “Empty in ${fmt(F.empty)} rows, while it holds the role ${F.role} of its model type and may never be empty.” It is written only once you confirm it.`;
  }
  drawForm();
  // ECharts measures its labels when it draws: wait for Poppins, so that they are measured in the font they are shown in
  document.fonts.ready.then(() => { if (F.empty < 30) { theme(); says(); drawFew(); $('#nl-formwrap').hidden = !F.empty; } else render(); });
})();
