// edaV2, the result of Nulls on one field, on the page of its cell, as agreed with Max on 2026-12-05 (DEC-ED-95 to
// DEC-ED-105, FR-ED-08). Not only how often the field is empty, but what its empty rows have in common: a treemap of
// them over the Key Fields ticked in its setting, a box per Key Field, all equally big, each in its own hue, the box whose
// empty rows differ most from the filled ones first; in each box its values as tiles, at most 10. The size of a tile is
// its share of the empty rows, its shade how much more that is than its share of the filled rows, full from +30 points;
// a box differs as much as the positive differences of its values add up to. A date in forks, a number in bins, an id or
// a text with many values in its 9 values with the most empty rows and the rest, an empty value in another Key Field a
// value of its own, hatched. A click zooms into a Key Field; there a click on a value selects it, which the page of the
// cell reads as a condition of the Row filter (DEC-ED-79). Under it the table Per Key Field. Under 30 empty rows, the
// rows themselves; without any, only the sentence. An empty field that holds a role of its model type: Data Hub proposes
// an Issue, which the Owner confirms or leaves. Drawn with Apache ECharts in the browser as SVG, in the theme of
// edav2-volume.js (DEC-UX-418). Placeholder data only: asking_price of Credit leads, empty in 1,412 of its 41,866 rows,
// its forks of created_at holding the rows of Volume over time (EDAV2.volume.days); a field the grid has as Nothing found
// is never empty. Prototype: &zoom=<Key Field> zooms into it and &sel=<value> selects a value in it, both kept in the
// address; &case=few gives asking_price 23 empty rows and &case=none none; on created_at, &case=role makes it empty in
// 1,400 rows, while it holds the role When it happened.
// EDAV2.nulls.has(which, field); .stateOf(which, field) gives the state a case shows; .facts(which, field) gives { says };
// .info(which, field) what its queries return; .rowsOf(which, field, part) the empty rows of a selection, or the few
// rows; .keysOf(which, field) the Key Fields it may group by, each ticked or not; .group(which, field, names) ticks them;
// .reset(which, field) lets go of the zoom; .mount(element, { which, field, onSelect, onSettings }) draws the result into
// the element and returns { select(range, silent), selection(), setNotes(), hint, dispose() }.
(() => {
  const Q = new URLSearchParams(location.search);
  const CASE = ['few', 'none', 'role'].includes(Q.get('case')) ? Q.get('case') : null;
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const fmt = (n) => n.toLocaleString('en-GB');
  const code = (n) => `<code>${n}</code>`;
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  // A share in percent as shown: whole from 1%, finer under it, so that a value of one row still shows.
  const num = (x) => (x >= 0.95 || x === 0 ? `${Math.round(x)}` : x >= 0.095 ? x.toFixed(1) : x.toFixed(2));
  const pct = (x) => `${num(x)}%`;
  const rng = (s) => () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  const hash = (t) => [...t].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 2147483647, 7) || 1;
  const ROWS = { weekly: 9840, leads: 41866 };
  const LABEL_FROM = { overview: 14, zoom: 2 };

  // The hue of each Key Field, the same wherever it is grouped by. A field is never one of its own Key Fields, so
  // asking_price and created_at, never in one treemap, share theirs.
  // The sign of a Note on a tile (DEC-ED-113): its Note Code as a small chip on paper, in the colour of its kind, so that
  // it reads on the hue of any Key Field; the strongest first when several hold on one value, the others counted. On a
  // tile too small to name, the chip holds its kind alone, and its tooltip the code and the title. A Note marks a tile
  // when its Scope is that value alone: its conditions are those of the tile.
  const KIND = { iss: ['ISS', '--signal-urgent'], gap: ['GAP', '--col-slate'], obs: ['OBS', '--text-secondary'] };
  const RANK = ['iss', 'gap', 'obs'];
  const sameScope = (a, b) => a.length === b.length && a.every((c, i) => c.field === b[i].field && c.op === b[i].op
    && c.values.length === b[i].values.length && c.values.every((x, j) => String(x) === String(b[i].values[j])));
  const HUE = { lead_source: '--col-slate', created_at: '--col-olive', asking_price: '--col-olive', property_type: '--col-bordeaux',
    loan_amount: '--col-ochre', status: '--col-teal', lead_id: '--col-magenta', week_start: '--col-olive' };
  const HUES = ['--col-slate', '--col-olive', '--col-bordeaux', '--col-ochre', '--col-teal', '--col-magenta'];

  // ---- placeholder data: per Key Field its values, each its label, its rows (n), how many of them leave the field
  // empty (e), and its condition of the Row filter
  const val = (key, label, n, e) => ({ key, label, n, e, cond: [{ field: key, op: 'eq', values: [label] }] });
  const none = (key, n, e) => ({ key, label: '(empty)', n, e, none: true, cond: [{ field: key, op: 'isNull', values: [] }] });
  const rest = (key, shown, count, n, e) => ({ key, label: `the rest of the ${fmt(count)} values`, n, e, rest: true, count, shown,
    cond: [{ field: key, op: 'notIn', values: shown }] });
  const fork = (key, from, to, label, n, e) => ({ key, label, n, e, from, to, cond: [{ field: key, op: 'between', values: [from, to] }] });
  const bin = (key, lo, hi, n, e) => ({ key, n, e, lo, hi,
    label: lo == null ? `under ${fmt(hi)}` : hi == null ? `${fmt(lo)} and more` : `${fmt(lo)} – ${fmt(hi)}`,
    cond: [...(lo == null ? [] : [{ field: key, op: 'ge', values: [lo] }]), ...(hi == null ? [] : [{ field: key, op: 'lt', values: [hi] }])] });

  // Credit leads: its 32 lead sources, the 9 largest shown; its property types, one of them empty in 666 rows; its
  // statuses; loan_amount and asking_price in bins with round bounds; created_at in forks rounded to whole months.
  const SOURCES = ['web', 'app', 'partner', 'fair', 'phone', 'email', 'office', 'referral', 'newsletter', 'search', 'social', 'display',
    'video', 'podcast', 'radio', 'print', 'event', 'campaign', 'calculator', 'chat', 'callback', 'broker', 'notary', 'bank',
    'insurer', 'developer', 'relocation', 'employer', 'student', 'expat', 'investor', 'other'];
  const LS = { web: 12560, app: 6980, partner: 4610, fair: 3640, phone: 2980, email: 2470, office: 2090, referral: 1720, newsletter: 1560 };
  const LS_REST = 3256;
  const PT = { house: 21410, apartment: 15320, land: 2640, commercial: 1830 };
  const PT_EMPTY = 666;
  const ST = { new: 3120, contacted: 9870, offer: 6410, closed: 11240, lost: 11226 };
  const LOAN = [[null, 100000, 5210], [100000, 200000, 11480], [200000, 300000, 13920], [300000, 400000, 7630], [400000, null, 3626]];
  const ASK = [[null, 200000, 7840], [200000, 300000, 12310], [300000, 400000, 11060], [400000, 600000, 6920], [600000, null, 2324]];
  const ASK_EMPTY = 1412;
  const FORKS = [['2023-12-01', '2024-06-30', 'Dec 2023 – Jun 2024'], ['2024-07-01', '2024-12-31', 'Jul – Dec 2024'],
    ['2025-01-01', '2025-06-30', 'Jan – Jun 2025'], ['2025-07-01', '2025-12-31', 'Jul – Dec 2025'], ['2026-01-01', '2026-12-05', 'Jan – Dec 2026']];
  const ids = (base, step) => Array.from({ length: 9 }, (_, i) => `lead-${base + i * step}`);

  const leadSource = (e) => [...Object.keys(LS).map((v) => val('lead_source', v, LS[v], e[v])),
    rest('lead_source', Object.keys(LS), SOURCES.length - Object.keys(LS).length, LS_REST, e.rest)];
  const propertyType = (e) => [...Object.keys(PT).map((v) => val('property_type', v, PT[v], e[v])), none('property_type', PT_EMPTY, e.none)];
  const status = (e) => Object.keys(ST).map((v) => val('status', v, ST[v], e[v]));
  const bins = (key, B, e) => B.map(([lo, hi, n], i) => bin(key, lo, hi, n, e[i]));
  // The grain: each lead its own value, so its 9 values with the most empty rows hold one row each.
  const grain = (list, total, e) => [...list.map((x) => val('lead_id', x, 1, 1)), rest('lead_id', list, total - list.length, total - list.length, e - list.length)];
  // The forks of created_at hold the rows of Volume over time, so that both agree.
  function forks(e) {
    const days = window.EDAV2.volume.days('leads', 'created_at');
    return FORKS.map(([a, b, label], i) => fork('created_at', a, b, label, days.filter((d) => d.start >= a && d.start <= b).reduce((x, d) => x + d.rows, 0), e[i]));
  }

  // asking_price, empty in 1,412 rows: most of them leads of the app before July 2024, which did not ask the price yet.
  const MAIN = () => ({
    lead_id: grain(ids(100431, 419), 41866, 1412),
    created_at: forks([760, 196, 141, 155, 160]),
    lead_source: leadSource({ app: 904, web: 170, phone: 127, partner: 85, email: 42, fair: 28, office: 14, referral: 14, newsletter: 14, rest: 14 }),
    property_type: propertyType({ house: 520, apartment: 410, land: 310, commercial: 52, none: 120 }),
    status: status({ new: 180, contacted: 330, offer: 140, closed: 290, lost: 472 }),
    loan_amount: bins('loan_amount', LOAN, [380, 352, 371, 198, 111]),
  });
  // created_at, were it empty in 1,400 rows (&case=role): one batch of the partner feed, loaded without it.
  const ROLE = () => ({
    lead_id: grain(ids(388412, 23), 41866, 1400),
    lead_source: leadSource({ partner: 1120, web: 90, app: 60, phone: 40, fair: 30, email: 20, office: 15, referral: 10, newsletter: 5, rest: 10 }),
    property_type: propertyType({ house: 700, apartment: 520, land: 80, commercial: 60, none: 40 }),
    status: status({ new: 620, contacted: 330, offer: 150, closed: 160, lost: 140 }),
    asking_price: [...bins('asking_price', ASK, [260, 410, 350, 220, 60]), none('asking_price', ASK_EMPTY, 100)],
    loan_amount: bins('loan_amount', LOAN, [150, 380, 470, 270, 130]),
  });

  // The result of a field: its rows, its empty rows, the role it holds, and its Key Fields with their values; a field
  // the grid has as Nothing found is never empty. null: Nulls is not drawn on it in this prototype.
  const cache = {};
  function dataOf(which, field) {
    const id = `${which}|${field}`;
    if (id in cache) return cache[id];
    const M = window.EDAV2.model(which);
    const f = M.R.fields.find((x) => x.name === field);
    const probe = window.EDAV2.PROBES.find((x) => x.id === 'nulls');
    let D = null;
    if (id === 'leads|asking_price' && CASE === 'few') D = { total: 41866, empty: 23, keys: MAIN(), few: true };
    else if (id === 'leads|asking_price' && CASE !== 'none') D = { total: 41866, empty: 1412, keys: MAIN() };
    else if (id === 'leads|created_at' && CASE === 'role') D = { total: 41866, empty: 1400, keys: ROLE(), role: 'When it happened' };
    else if (f && (id === 'leads|asking_price' || M.runOf(probe, f) === 'nothing')) D = { total: ROWS[M.key], empty: 0, keys: {} };
    if (D) {
      D.fields = M.R.fields;
      D.grain = M.R.fields.filter((x) => x.grain).map((x) => x.name);
      // Each Key Field as a box: its values with their share of the empty and of the filled rows, and how much its empty
      // rows differ from the filled ones, the sum of the positive differences.
      const filled = D.total - D.empty;
      D.boxes = M.R.fields.filter((x) => x.key && x.name !== field).map((x, i) => {
        const values = (D.keys[x.name] || []).map((v) => ({ ...v, es: D.empty ? (100 * v.e) / D.empty : 0, fs: (100 * (v.n - v.e)) / filled }));
        return { name: x.name, kind: x.kind, hue: HUE[x.name] || HUES[i % HUES.length], values,
          diff: values.reduce((s, v) => s + Math.max(0, v.es - v.fs), 0) };
      });
    }
    cache[id] = D;
    return D;
  }

  // What the treemap shows of a field: the Key Fields ticked, and where it is zoomed into, kept while the page of the
  // cell draws itself again; at first from the address.
  const memo = {};
  function stOf(which, field) {
    const id = `${which}|${field}`;
    if (memo[id]) return memo[id];
    const D = dataOf(which, field);
    const st = { on: new Set(D ? D.boxes.map((k) => k.name) : []), zoom: null, sel: null, issue: true };
    const k = D && D.boxes.find((x) => x.name === Q.get('zoom'));
    if (k && k.values.length) { st.zoom = k.name; if (k.values.some((v) => v.label === Q.get('sel'))) st.sel = Q.get('sel'); }
    memo[id] = st;
    return st;
  }
  const boxesOf = (which, field) => { const st = stOf(which, field); return dataOf(which, field).boxes.filter((k) => st.on.has(k.name) && k.values.length); };
  // The boxes as the treemap orders them: the one that differs most first.
  const ranked = (which, field) => [...boxesOf(which, field)].sort((a, b) => b.diff - a.diff);
  // The value the empty rows of a box lean to most.
  const lean = (k) => [...k.values].sort((a, b) => (b.es - b.fs) - (a.es - a.fs))[0];
  // Few: under 30 empty rows the treemap says nothing (DEC-ED-102).
  const FEW = 30;
  const FACES = ['400 12px Poppins', '600 12px Poppins'];

  // ---- the sentence
  function facts(which, field) {
    const D = dataOf(which, field);
    if (!D) return { says: '' };
    const f = code(field);
    if (!D.empty) return { says: `${f} is never empty: in none of its ${fmt(D.total)} rows.` };
    const share = (100 * D.empty) / D.total;
    const head = `${f} is empty in ${fmt(D.empty)} of ${fmt(D.total)} rows (${share < 0.1 ? share.toFixed(2) : share.toFixed(1)}%).`;
    const role = D.role ? ` It holds the role ${D.role} of its model type, so it may never be empty.` : '';
    if (D.empty < FEW) return { says: `${head}${role} Too few to tell what they have in common: here are the rows themselves.` };
    const k = ranked(which, field)[0];
    if (!k) return { says: `${head}${role} Tick a Key Field in the settings to see what its empty rows have in common.` };
    const v = lean(k);
    const what = v.none ? `an empty ${code(k.name)}` : esc(v.label);
    return { says: `${head}${role} By ${code(k.name)} its empty rows differ most from the filled ones, ${pct(k.diff)}: ${what} holds ${pct(v.es)} of them, against ${pct(v.fs)} of the filled rows.` };
  }

  // ---- the rows themselves: the grain, the field and every Key Field ticked, as the query of the few rows or of a
  // selection returns them. Made up from the shares of the empty rows, so that each Key Field holds its values about as
  // the treemap shows them; a selected value holds on every row.
  const stamp = (t) => new Date(t).toISOString().slice(0, 19).replace('T', ' ');
  const pick = (values, r) => {
    let x = r() * values.reduce((s, v) => s + v.e, 0);
    for (const v of values) { x -= v.e; if (x < 0) return v; }
    return values[values.length - 1];
  };
  // A lead of its own on every row: the grain repeats no value.
  const leadOf = (i, r) => `lead-${110000 + i * 29 + Math.floor(r() * 20)}`;
  function cellOf(k, v, r, i) {
    if (k.name === 'lead_id' && (!v || v.rest)) return leadOf(i, r);
    if (!v || v.none) return null;
    if (k.kind === 'date') {
      const a = Date.parse(`${v.from}T00:00:00Z`); const b = Math.min(Date.parse(`${v.to}T00:00:00Z`), Date.parse('2026-12-05T00:00:00Z'));
      const from = Math.max(a, Date.parse('2023-12-04T00:00:00Z'));
      return stamp(from + Math.floor(r() * ((b - from) / 86400000 + 1)) * 86400000 + Math.floor((7 + r() * 13) * 3600000) + Math.floor(r() * 3600) * 1000);
    }
    if (k.kind === 'number') {
      const lo = v.lo == null ? Math.max(20000, Math.round(v.hi * 0.3)) : v.lo; const hi = v.hi == null ? v.lo * 2.2 : v.hi;
      return Math.round((lo + r() * (hi - lo)) / 1000) * 1000;
    }
    if (v.rest) return SOURCES[9 + Math.floor(r() * 23)];
    return v.label;
  }
  function rowsOf(which, field, part) {
    const D = dataOf(which, field);
    if (!D || !D.empty) return { cols: [], rows: [] };
    const on = boxesOf(which, field);
    const names = [...D.grain, field, ...on.map((k) => k.name).filter((n) => !D.grain.includes(n))];
    const all = D.boxes;
    const tile = part && part.kind === 'sel' ? (all.find((k) => k.name === part.key) || { values: [] }).values.find((v) => v.label === part.value) : null;
    const count = tile ? tile.e : D.empty;
    const r = rng(hash(`${which}|${field}|${tile ? `${tile.key}=${tile.label}` : 'few'}`));
    const rows = Array.from({ length: count }, (_, i) => names.map((n) => {
      if (n === field) return null;
      const k = all.find((x) => x.name === n);
      if (!k) return null;
      return cellOf(k, tile && tile.key === n ? tile : k.name === 'lead_id' ? null : pick(k.values, r), r, i);
    }));
    // The oldest first, as a query of the rows orders them; without a date, by the grain.
    const by = names.includes('created_at') && field !== 'created_at' ? names.indexOf('created_at') : 0;
    rows.sort((a, b) => String(a[by]).localeCompare(String(b[by])));
    const typeOf = (n) => { const x = D.fields.find((y) => y.name === n); return x.kind === 'date' ? (/_at$/.test(n) ? 'TIMESTAMP' : 'DATE') : x.kind === 'number' ? 'INT64' : 'STRING'; };
    return { cols: names.map((n) => ({ name: n, type: typeOf(n) })), rows };
  }

  // What its queries return: the field, its rows and empty rows, and the boxes ticked in the order of the Resource Card.
  function info(which, field) {
    const D = dataOf(which, field);
    return { field, total: D.total, empty: D.empty, role: D.role, few: D.empty > 0 && D.empty < FEW, grain: D.grain, boxes: boxesOf(which, field) };
  }

  // ---- the theme of the charts of the EDA, from the tokens of the page (edav2-volume.js)
  const probe = document.createElement('i');
  const colour = (v) => { if (!probe.isConnected) { probe.style.display = 'none'; document.body.append(probe); } probe.style.color = `var(${v})`; return getComputedStyle(probe).color; };
  const alpha = (c, a) => c.replace(/^rgb\((.*)\)$/, `rgba($1, ${a})`);
  // The shade of a tile: only a positive difference glows, full from 30 points (DEC-ED-96, DEC-ED-97).
  const shade = (e, f) => 0.1 + 0.85 * Math.min(1, Math.max(0, e - f) / 30);
  function toast(text) { const t = document.createElement('div'); t.className = 'c2-toast'; t.textContent = text; document.body.append(t); setTimeout(() => t.remove(), 2600); }
  function address(st) {
    const u = new URL(location.href);
    if (st.zoom) u.searchParams.set('zoom', st.zoom); else u.searchParams.delete('zoom');
    if (st.zoom && st.sel) u.searchParams.set('sel', st.sel); else u.searchParams.delete('sel');
    history.replaceState(history.state, '', u);
  }

  function mount(el, { which, field, onSelect = () => {}, onSettings = () => {} }) {
    const D = dataOf(which, field); const st = stOf(which, field);
    const stub = { select() {}, selection: () => null, setNotes() {}, hint: '', dispose() {} };
    let chart = null; let C = null; let ro = null;
    // The Notes the Notes table under the result lists (DEC-UX-420): those whose Scope is a value of a Key Field mark it.
    let notes = [];
    const notesOn = (v) => notes.filter((n) => sameScope(n.where, v.cond)).sort((a, b) => RANK.indexOf(a.type) - RANK.indexOf(b.type));
    let faces = !document.fonts || FACES.every((f) => document.fonts.check(f));
    const boxes = () => ranked(which, field);
    const all = D.boxes.filter((k) => k.values.length);

    // Data Hub's proposal of an Issue, for an empty field that holds a role of its model type (DEC-ED-104): written only
    // once the Owner confirms it.
    const issue = () => (D.role && D.empty && st.issue ? `<div class="nl-issue" data-nl-issue>
        <i class="ph-fill ph-warning" aria-hidden="true"></i>
        <p>Data Hub proposes an Issue on ${code(field)}: “Empty in ${fmt(D.empty)} rows, while it holds the role ${D.role} of its model type and may never be empty.” It is written only once you confirm it.</p>
        <span class="nl-issue-acts"><button type="button" class="btn-primary sm" data-nl-issue-yes><i class="ph ph-note-pencil"></i>Write this Issue</button><button type="button" class="btn-quiet outline sm" data-nl-issue-no>Not now</button></span>
      </div>` : '');
    function wire() {
      el.addEventListener('click', (e) => {
        if (e.target.closest('[data-nl-issue-yes]')) { toast(`Write this Issue: the sheet of a Note, as drawn in notes-components, an Issue on ${field} filled in as proposed, for you to confirm`); return; }
        if (e.target.closest('[data-nl-issue-no]')) { st.issue = false; el.querySelector('[data-nl-issue]')?.remove(); return; }
        if (e.target.closest('[data-nl-back]')) { zoom(null); return; }
        if (e.target.closest('[data-nl-settings]')) { onSettings(); return; }
        const tr = e.target.closest('tr[data-key]');
        if (tr) { select({ key: tr.dataset.key, value: tr.dataset.val }); el.querySelector('.nl-box')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }
      });
      el.addEventListener('keydown', (e) => { const tr = e.target.closest && e.target.closest('tr[data-key]'); if (tr && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); tr.click(); } });
    }

    // Never empty: only the sentence (DEC-ED-102).
    if (!D.empty) { el.innerHTML = ''; return stub; }
    // Few empty rows: the rows themselves, the first 8, with Zoom into this on all of them (DEC-ED-102).
    if (D.empty < FEW) {
      const { cols, rows } = rowsOf(which, field, { kind: 'few' });
      const cell = (x, c) => (c.name === field ? '<td class="nl-empty">empty</td>' : x == null ? '<td class="nl-empty">empty</td>'
        : `<td class="${c.type === 'INT64' ? 'num' : ''}">${esc(c.type === 'INT64' ? fmt(x) : c.type === 'TIMESTAMP' ? x.slice(0, 16) : x)}</td>`);
      el.innerHTML = `${issue()}<section class="nl-box" aria-label="The empty rows">
          <div class="nl-bhead"><h3>The ${D.empty} rows where ${code(field)} is empty</h3><span class="meta">With the grain and every Key Field ticked, the oldest first.</span></div>
          <div class="nl-wrap"><table class="nl-rows"><thead><tr>${cols.map((c) => `<th scope="col" class="${c.type === 'INT64' ? 'num' : ''}"><code>${c.name}</code></th>`).join('')}</tr></thead>
            <tbody>${rows.slice(0, 8).map((r) => `<tr>${r.map((x, i) => cell(x, cols[i])).join('')}</tr>`).join('')}</tbody></table></div>
          <div class="nl-more"><span class="meta">The first 8 of ${D.empty} rows; the query holds them all.</span><button type="button" class="btn-primary sm" data-query="few" title="The ${D.empty} rows where ${field} is empty, in the query sheet"><i class="ph ph-magnifying-glass-plus"></i>Zoom into this</button></div>
        </section>`;
      wire();
      return stub;
    }
    // No Key Field ticked: the sentence asks for one; no treemap, no table.
    if (!boxes().length) { el.innerHTML = issue(); wire(); return stub; }

    el.innerHTML = `${issue()}<section class="nl-box" aria-label="What the empty rows have in common">
        <div class="nl-tools">
          <span class="nl-legend"><span class="nl-size" aria-hidden="true"><i></i><i></i></span>Size: the share of the empty rows</span>
          <span class="nl-legend"><span class="nl-ramp" aria-hidden="true"></span>Colour: how much more than its share of the filled rows, full from +30 points</span>
          <span class="nl-right">
            <button type="button" class="btn-quiet outline sm" data-nl-back hidden><i class="ph ph-arrow-left"></i>All Key Fields</button>
            <span class="nl-crumb" data-nl-crumb hidden></span>
            <button type="button" class="nl-grouped" data-nl-settings title="Group the empty rows by: in the settings of this cell"></button>
          </span>
        </div>
        <div class="nl-ec" data-ec></div>
        <div class="c2-sel" data-sel></div>
      </section>
      <section class="nl-box" aria-label="Per Key Field">
        <div class="nl-bhead"><h3>Per Key Field</h3><span class="meta">The value its empty rows lean to most, the Key Field that differs most first; a row zooms into it.</span></div>
        <div class="nl-wrap"><table class="nl-table">
          <thead><tr><th scope="col">Key Field</th><th scope="col" class="num">Its empty rows differ</th><th scope="col">The value they lean to most</th><th scope="col" class="num">Share of the empty rows</th><th scope="col" class="num">Share of the filled rows</th></tr></thead>
          <tbody data-nl-table></tbody>
        </table></div>
      </section>`;
    const $ = (q) => el.querySelector(q);

    // ---- the treemap: a box per Key Field, all equally big, its band as loud as its empty rows differ; its values as
    // tiles, sized by their share of the empty rows and shaded by how much more that is than among the filled rows
    function nodeOf(k, big) {
      const loud = shade(k.diff, 0) > 0.5;
      const ordered = k.kind === 'date' || k.kind === 'number' ? k.values : [...k.values].sort((a, b) => b.es - a.es);
      return {
        id: `k|${k.name}`, name: k.name, value: 100, key: k.name, diff: k.diff,
        itemStyle: { color: alpha(k.c, 0.06), borderColor: alpha(k.c, Math.max(0.22, shade(k.diff, 0))) },
        // Zoomed in, the breadcrumb above the treemap names the Key Field instead of the band.
        upperLabel: { show: !big, height: 30, padding: [0, 10], verticalAlign: 'middle', formatter: () => `{f|${k.name}}{m|the empty rows differ ${pct(k.diff)}}`,
          rich: loud
            ? { f: { color: '#ffffff', fontWeight: 600, fontSize: 13, padding: [0, 10, 0, 0] }, m: { color: 'rgba(255,255,255,0.88)', fontSize: 11.5 } }
            : { f: { color: C.text, fontWeight: 600, fontSize: 13, padding: [0, 10, 0, 0] }, m: { color: C.muted, fontSize: 11.5 } } },
        children: ordered.map((v) => {
          const op = shade(v.es, v.fs); const on = st.zoom === k.name && st.sel === v.label;
          const marks = notesOn(v);
          const sign = marks.length ? `{${marks[0].type}|${KIND[marks[0].type][0]}-${marks[0].n}${marks.length > 1 ? ` +${marks.length - 1}` : ''}}  ` : '';
          const named = v.es >= (big ? LABEL_FROM.zoom : LABEL_FROM.overview);
          return {
            id: `${k.name}|${v.label}`, name: v.label, value: Math.max(v.es, 0.01), es: v.es, fs: v.fs, e: v.e, key: k.name, isValue: true,
            notes: marks.map((n) => ({ code: `${KIND[n.type][0]}-${n.n}`, title: n.title, type: n.type })),
            itemStyle: { color: alpha(k.c, op), borderColor: on ? C.text : C.paper, borderWidth: on ? 3 : 1,
              decal: v.none ? { symbol: 'rect', symbolSize: 1, dashArrayX: [1, 0], dashArrayY: [3, 5], rotation: -Math.PI / 4, color: alpha(C.paper, 0.6) } : undefined },
            // In the overview a tile too small to read keeps its shade and its tooltip, without a label (OP-ED-55); the
            // sign of a Note shows on it all the same, in the overview as in the zoom (DEC-ED-113).
            label: { show: named || Boolean(sign), color: op > 0.5 && !v.none ? '#ffffff' : C.text,
              ...(v.none && named ? { backgroundColor: alpha(C.paper, 0.92), borderRadius: 4, padding: [5, 8] } : {}),
              ...(named ? {} : { padding: [6, 6] }),
              formatter: () => (!named ? (marks.length ? `{${marks[0].type}|${KIND[marks[0].type][0]}}` : '') : big ? `${sign}{n|${v.label}}\n{s|${pct(v.es)} of the empty rows}\n{s|${pct(v.fs)} of the filled}` : `${sign}{n|${v.label}}\n{s|${pct(v.es)} · ${pct(v.fs)} filled}`) },
          };
        }),
      };
    }
    function tip(p) {
      const d = p.data; if (!d) return '';
      if (!d.isValue) return `<b>${d.name}</b><br>its empty rows differ ${pct(d.diff)} from the filled ones<br><span style="opacity:.6">${st.zoom ? '' : 'A click zooms into it'}</span>`;
      const more = d.es - d.fs;
      const said = (d.notes || []).map((n) => `<br><span style="display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:6px;background:${colour(KIND[n.type][1])}"></span><b>${n.code}</b> ${esc(n.title)}`).join('');
      return `<b>${d.key} · ${esc(d.name)}</b><br>${fmt(d.e)} empty ${d.e === 1 ? 'row' : 'rows'}: ${pct(d.es)} of them<br>${pct(d.fs)} of the filled rows · ${more > 0 ? `+${num(more)} points` : 'no more than among the filled'}${said}<br><span style="opacity:.6">${st.zoom ? 'A click selects it' : `A click zooms into ${d.key}`}</span>`;
    }
    function option() {
      const big = Boolean(st.zoom);
      const data = (big ? boxes().filter((k) => k.name === st.zoom) : boxes()).map((k) => nodeOf(k, big));
      return {
        aria: { enabled: true, label: { description: `Nulls on ${field}: what its ${fmt(D.empty)} empty rows have in common, over ${boxes().length} Key Fields.` } },
        animationDurationUpdate: 450,
        tooltip: { confine: true, formatter: tip },
        series: [{ id: 'tm', type: 'treemap', roam: false, nodeClick: false, breadcrumb: { show: false }, sort: false, left: 0, right: 0, top: 0, bottom: 0, squareRatio: 1.25,
          label: { show: true, position: 'insideTopLeft', padding: [7, 9], overflow: 'truncate', ellipsis: '…',
            rich: { n: { fontSize: big ? 14 : 12.5, fontWeight: 600, lineHeight: big ? 20 : 17 }, s: { fontSize: big ? 12 : 11, lineHeight: 15 },
              ...Object.fromEntries(RANK.map((t) => [t, { backgroundColor: C.paper, color: colour(KIND[t][1]), borderColor: colour(KIND[t][1]), borderWidth: 1,
                borderRadius: 4, padding: [2, 5], fontSize: 10.5, fontWeight: 600, lineHeight: 16 }])) } },
          levels: [{ itemStyle: { color: C.paper, borderColor: C.paper, borderWidth: 0, gapWidth: 8 } }, { itemStyle: { borderWidth: 1.5, gapWidth: 2 } }, { itemStyle: { gapWidth: 0 } }],
          data }],
      };
    }

    // ---- the tools above the treemap, and the table Per Key Field under it
    function drawTools() {
      const n = boxes().length;
      $('[data-nl-settings]').textContent = `Grouped by ${n === all.length ? `all ${n}` : `${n} of ${all.length}`} Key Fields · in the settings`;
      const k = boxes().find((x) => x.name === st.zoom);
      $('[data-nl-back]').hidden = !k; $('[data-nl-crumb]').hidden = !k;
      if (k) $('[data-nl-crumb]').innerHTML = `All Key Fields › <b style="color:${k.c}">${k.name}</b> · its empty rows differ ${pct(k.diff)}`;
    }
    function drawTable() {
      $('[data-nl-table]').innerHTML = boxes().map((k) => {
        const v = lean(k);
        return `<tr data-key="${k.name}" data-val="${esc(v.label)}" tabindex="0" class="${st.zoom === k.name ? 'on' : ''}" title="Zoom into ${k.name} and select ${esc(v.label)}">
          <td><span class="nl-sw" style="background:${alpha(k.c, shade(v.es, v.fs))};border-color:${k.c}"></span><code>${k.name}</code></td>
          <td class="num">${pct(k.diff)}</td><td>${v.none ? '<i>(empty)</i>' : esc(v.label)}</td><td class="num">${pct(v.es)}</td><td class="num">${pct(v.fs)}</td></tr>`;
      }).join('');
    }
    function render() {
      drawTools(); drawTable();
      if (faces && chart) chart.setOption(option(), { replaceMerge: ['series'] });
    }

    // ---- the selection, read by the page of the cell as a condition of the Row filter (DEC-ED-79, DEC-ED-98): the field
    // is null, and the value selected holds
    function selection() {
      const k = st.zoom && boxes().find((x) => x.name === st.zoom);
      const v = k && st.sel && k.values.find((x) => x.label === st.sel);
      if (!v) return null;
      return { key: k.name, value: v.label, range: { key: k.name, value: v.label },
        conds: [{ field, op: 'isNull', values: [] }, ...v.cond], rows: v.e,
        counts: `${fmt(v.e)} ${v.e === 1 ? 'row' : 'rows'} · ${pct(v.es)} of the empty rows, against ${pct(v.fs)} of the filled rows`,
        title: 'Its empty rows, with the grain and every Key Field ticked' };
    }
    // Zoom into a Key Field, or back to all of them; a selection goes with it.
    function zoom(key) {
      st.zoom = key && boxes().some((k) => k.name === key) ? key : null; st.sel = null;
      address(st); render(); onSelect(null);
    }
    // Select a value of a Key Field, zooming into it; a click on the value selected lets go of it. Silent, it only draws.
    function select(range, silent) {
      if (!range) { st.sel = null; address(st); render(); if (!silent) onSelect(null); return; }
      const k = boxes().find((x) => x.name === range.key);
      if (!k || !k.values.some((v) => v.label === range.value)) return;
      st.zoom = k.name; st.sel = range.value;
      address(st); render();
      if (!silent) onSelect(selection());
    }

    function drawChart() {
      if (chart) chart.dispose();
      const th = window.EDAV2.chartTheme(); C = th.C;
      D.boxes.forEach((k) => { k.c = colour(k.hue); });
      chart = window.echarts.init($('[data-ec]'), th.name, { renderer: 'svg' });
      // In the overview a click zooms into a Key Field; in the zoom a click on a value selects it (DEC-UX-424).
      chart.on('click', (p) => {
        const d = p.data; if (!d) return;
        if (!st.zoom) { zoom(d.key); return; }
        if (d.isValue) { if (st.sel === d.name) select(null); else select({ key: d.key, value: d.name }); }
      });
      render();
    }
    wire();
    drawChart();
    // ECharts keeps the width of every label it measures, per font, and places the text of a box after its name by it:
    // it draws once the two weights of Poppins it uses are in, or after two seconds without them.
    if (!faces) {
      Promise.race([Promise.all(FACES.map((f) => document.fonts.load(f))), new Promise((ok) => setTimeout(ok, 2000))]).catch(() => {})
        .then(() => { faces = true; if (chart && !chart.isDisposed()) chart.setOption(option(), { replaceMerge: ['series'] }); });
    }
    ro = new ResizeObserver(() => chart && !chart.isDisposed() && chart.resize());
    ro.observe($('[data-ec]'));
    return {
      select, selection,
      get hint() {
        return st.zoom
          ? 'A click on a value selects it: then zoom into its empty rows in Query, write a Note on them or dig into them. All Key Fields goes back to every box.'
          : 'A click on a box, or on a value in it, zooms into that Key Field; there a click on a value selects it. A row of the table zooms into its Key Field and selects the value its empty rows lean to most.';
      },
      // The Notes the Notes table under the result lists: each whose Scope is a value of a Key Field marks its tile.
      setNotes(list) { notes = list || []; render(); },
      dispose: () => { ro.disconnect(); chart.dispose(); },
    };
  }

  window.EDAV2.nulls = {
    has: (which, field) => Boolean(dataOf(which, field)),
    // The state a case shows on the page of its cell: never empty, or a field that holds a role, empty.
    stateOf: (which, field) => (which === 'leads' && field === 'asking_price' && CASE === 'none' ? 'nothing'
      : which === 'leads' && field === 'created_at' && CASE === 'role' ? 'toread' : null),
    never: (which, field) => { const D = dataOf(which, field); return Boolean(D) && !D.empty; },
    keysOf: (which, field) => { const R = window.EDAV2.model(which).R; const st = dataOf(which, field) ? stOf(which, field) : { on: new Set(R.fields.map((x) => x.name)) };
      return R.fields.filter((x) => x.key && x.name !== field).map((x) => [x.name, st.on.has(x.name)]); },
    group: (which, field, names) => { if (!dataOf(which, field)) return; const st = stOf(which, field); st.on = new Set(names); if (st.zoom && !st.on.has(st.zoom)) { st.zoom = null; st.sel = null; address(st); } },
    reset: (which, field) => { if (!dataOf(which, field)) return; const st = stOf(which, field); st.zoom = null; st.sel = null; address(st); },
    facts, info, rowsOf, mount,
  };
})();
