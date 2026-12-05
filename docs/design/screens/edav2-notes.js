// edaV2, the Notes on the page of a cell: the Notes table of notes-components (OP-UX-156), in the result pane under the
// result of an EDA-Probe on a field. It starts with two filters set, on that field and from that EDA-Probe (Max,
// 2026-12-05), removable as any other filter. Used by edav2-cell.js, with row-filter.js for the rows a Note holds on.
// Placeholder content only. EDAV2.notes(element, { which, fields, field, probe }) draws it into the element.
(() => {
  const RF = window.RowFilter;
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const day = (d) => { const [y, m, dd] = d.split('-'); return `${+dd} ${MONTHS[+m - 1]} ${y}`; };

  // The types and statuses of a Note (DEC-RC-37, DEC-RC-40), as in notes-components.
  const TYPES = {
    obs: { prefix: 'OBS', name: 'Observation', icon: 'ph-fill ph-eye' },
    gap: { prefix: 'GAP', name: 'Gap', icon: 'ph ph-circle-dashed' },
    iss: { prefix: 'ISS', name: 'Issue', icon: 'ph-fill ph-warning' },
  };
  const STATUS = { open: 'Open', closed: 'Closed', fixed: 'Fixed', wontfix: "Won't fix" };
  const RANK = { iss: 0, gap: 1, obs: 2 };
  const inForce = (n) => n.type === 'obs' || n.status === 'open' || n.status === 'wontfix';
  const codeOf = (n) => `${TYPES[n.type].prefix}-${n.n}`;

  // The Notes written on each Resource.
  const DATA = {
    weekly: {
      notes: [
        { n: 232, type: 'iss', status: 'open', title: 'The 412 leads of partner in the week of 13 Oct 2025 are loaded twice',
          where: [{ field: 'week_start', op: 'eq', values: ['2025-10-13'] }, { field: 'lead_source', op: 'eq', values: ['partner'] }], about: ['lead_count'],
          origin: { kind: 'eda', probe: 'numbers', field: 'lead_count' }, by: 'An Claes', at: '2026-11-25' },
        { n: 231, type: 'obs', title: 'A few sources bring most of the leads: the mean says little about a week',
          where: [], about: ['lead_count'], origin: { kind: 'eda', probe: 'numbers', field: 'lead_count' }, by: 'An Claes', at: '2026-11-25' },
        { n: 203, type: 'obs', title: 'Leads from fairs count in the week they were entered',
          where: [{ field: 'lead_source', op: 'eq', values: ['fair'] }], about: ['week_start', 'lead_count'], origin: { kind: 'web' }, by: 'An Claes', at: '2026-11-02' },
        { n: 176, type: 'iss', status: 'fixed', title: 'Duplicate weeks after the reload of 3 August 2026',
          where: [{ field: 'week_start', op: 'between', values: ['2026-07-27', '2026-08-03'] }], about: ['lead_count'], origin: { kind: 'web' }, by: 'Dirk Vos', at: '2026-08-04' },
        { n: 225, type: 'gap', status: 'open', title: 'Nine sources have no row in the week of 26 Oct 2026',
          where: [{ field: 'week_start', op: 'eq', values: ['2026-10-26'] }], about: [], origin: { kind: 'eda', probe: 'volume', field: 'week_start' }, by: 'An Claes', at: '2026-10-28' },
        { n: 212, type: 'iss', status: 'open', title: 'lead_source is empty during the CRM migration',
          where: [{ field: 'week_start', op: 'between', values: ['2026-03-02', '2026-03-15'] }, { field: 'lead_source', op: 'isNull', values: [] }], about: ['lead_source'],
          origin: { kind: 'eda', probe: 'nulls', field: 'lead_source' }, by: 'An Claes', at: '2026-11-21' },
        { n: 187, type: 'gap', status: 'open', title: 'No leads from the source partner before March 2025',
          where: [{ field: 'week_start', op: 'le', values: ['2025-02-28'] }, { field: 'lead_source', op: 'eq', values: ['partner'] }], about: [], origin: { kind: 'web' }, by: 'Dirk Vos', at: '2026-10-14' },
        { n: 214, type: 'obs', title: 'Sources are written in lower case since 2026',
          where: [{ field: 'week_start', op: 'ge', values: ['2026-01-05'] }], about: ['lead_source'], origin: { kind: 'eda', probe: 'categories', field: 'lead_source' }, by: 'An Claes', at: '2026-11-25' },
        { n: 188, type: 'gap', status: 'open', title: 'Offices of the app leads are missing for one week',
          where: [{ field: 'week_start', op: 'between', values: ['2025-09-01', '2025-09-08'] }, { field: 'lead_source', op: 'eq', values: ['app'] }], about: ['office_id'], origin: { kind: 'claude' }, by: 'Karel Leys', at: '2026-10-20' },
        { n: 150, type: 'gap', status: 'closed', title: 'No data for the week of 22 December 2025',
          where: [{ field: 'week_start', op: 'eq', values: ['2025-12-22'] }], about: [], origin: { kind: 'web' }, by: 'Karel Leys', at: '2025-12-23' },
      ],
    },
    leads: {
      notes: [
        { n: 228, type: 'obs', title: 'loan_amount follows asking_price closely: one of them says the other',
          where: [], about: ['loan_amount', 'asking_price'], origin: { kind: 'eda', probe: 'correlations', field: 'loan_amount' }, by: 'Dirk Vos', at: '2026-12-03' },
        { n: 205, type: 'gap', status: 'open', title: 'loan_amount is empty for leads of the partner feed',
          where: [{ field: 'lead_source', op: 'eq', values: ['partner'] }], about: ['loan_amount'], origin: { kind: 'web' }, by: 'Dirk Vos', at: '2026-11-12' },
      ],
    },
  };

  // The data type of a field, for the Row filter.
  const typeOf = (f) => (f.kind === 'date' ? (/_at$/.test(f.name) ? 'TIMESTAMP' : 'DATE') : f.kind === 'number' ? 'INT64' : f.kind === 'boolean' ? 'BOOL' : 'STRING');

  function notes(host, { which, fields, field, probe }) {
    const D = DATA[which] || DATA.weekly;
    const FIELDS = fields.map((f) => ({ name: f.name, type: typeOf(f) }));
    const NOTES = D.notes;
    // The two filters it starts with: on this field, and from this EDA-Probe.
    const F = { types: new Set(['iss', 'gap', 'obs']), status: 'force', field: field.name, origin: 'probe', q: '' };
    const onField = (n, f) => n.about.includes(f) || n.where.some((c) => c.field === f);
    const fromProbe = (n) => n.origin.kind === 'eda' && n.origin.probe === probe.id;
    const ORIGINS = { eda: 'From the EDA', probe: `From ${probe.name}`, web: 'Written here', claude: 'From Claude' };

    function passes(n, skip) {
      if (skip !== 'type' && !F.types.has(n.type)) return false;
      if (F.status === 'force' && !inForce(n)) return false;
      if (F.status === 'history' && inForce(n)) return false;
      if (F.field && !onField(n, F.field)) return false;
      if (F.origin === 'probe' && !fromProbe(n)) return false;
      if (F.origin && F.origin !== 'probe' && n.origin.kind !== F.origin) return false;
      if (F.q && !`${codeOf(n)} ${n.title}`.toLowerCase().includes(F.q.toLowerCase())) return false;
      return true;
    }
    function chip(n) {
      const t = TYPES[n.type]; const past = !inForce(n);
      return `<button type="button" class="ncode t-${n.type}${past ? ' past' : ''}" data-open="${n.n}" title="${esc(`${t.name}${n.status ? ` · ${STATUS[n.status]}` : ''}: ${n.title}`)}"><i class="${past ? t.icon.replace('ph-fill', 'ph') : t.icon}" aria-hidden="true"></i><span class="mono">${codeOf(n)}</span></button>`;
    }
    function originCell(n) {
      const o = n.origin;
      const name = o.kind === 'eda' ? (window.EDAV2.PROBES.find((x) => x.id === o.probe) || {}).name : '';
      const where = o.kind === 'eda' ? `<i class="ph ph-magnifying-glass" aria-hidden="true"></i>${esc(name)}${o.field !== field.name ? ` on <span class="mono">${esc(o.field)}</span>` : ''}` : o.kind === 'claude' ? '<i class="ph ph-sparkle" aria-hidden="true"></i>Claude' : '<i class="ph ph-pencil-simple-line" aria-hidden="true"></i>Written here';
      return `<div class="t-origin">${where}<span class="by">${esc(n.by)} · ${day(n.at)}</span></div>`;
    }
    function toast(text) { const t = document.createElement('div'); t.className = 'c2-toast'; t.textContent = text; document.body.append(t); setTimeout(() => t.remove(), 2200); }

    function draw() {
      const rows = NOTES.filter((n) => passes(n)).sort((a, b) => (inForce(b) - inForce(a)) || (RANK[a.type] - RANK[b.type]) || b.at.localeCompare(a.at));
      const count = (t) => NOTES.filter((n) => n.type === t && passes(n, 'type')).length;
      const active = [];
      if (F.field) active.push(['field', `On <span class="mono">${esc(F.field)}</span>`]);
      if (F.origin) active.push(['origin', esc(ORIGINS[F.origin])]);
      if (F.status !== 'force') active.push(['status', F.status === 'history' ? 'Fixed and closed' : 'In force and history']);
      if (F.q) active.push(['q', `“${esc(F.q)}”`]);
      ['iss', 'gap', 'obs'].forEach((t) => { if (!F.types.has(t)) active.push([`type-${t}`, `No ${TYPES[t].name}s`]); });
      const body = rows.map((n) => `<tr class="${inForce(n) ? '' : 'past'}" data-row="${n.n}">
          <td>${chip(n)}</td>
          <td><div class="t-title">${esc(n.title)}</div><div class="rf-chips">${RF.chips(n.where, FIELDS)}</div></td>
          <td class="t-about">${n.about.length ? n.about.map((a) => `<span class="mono">${esc(a)}</span>`).join('') : '<span class="whole">the rows as a whole</span>'}</td>
          <td>${originCell(n)}</td>
          <td><span class="nstatus ${n.status || 'none'}">${n.status ? STATUS[n.status] : '–'}</span></td></tr>`).join('');
      const startOnly = F.field === field.name && F.origin === 'probe';
      const empty = startOnly
        ? `<div class="nt-empty"><b>No Notes of ${esc(probe.name)} on <span class="mono">${esc(field.name)}</span> yet</b>What you see in its result, write it as a Note: an Observation, a Gap or an Issue. When it is fine, mark it as seen.<br><br><button type="button" class="btn-primary" data-new="1">Add a Note</button></div>`
        : '<div class="nt-empty"><b>No Notes match</b><button type="button" class="linkish" data-clear="1">Clear the filters</button></div>';
      const opt = (v, l, on) => `<option value="${v}"${on ? ' selected' : ''}>${l}</option>`;
      host.innerHTML = `
        <div class="nt-filters">
          <label class="nt-search"><i class="ph ph-magnifying-glass" aria-hidden="true"></i><input type="search" placeholder="Search the Notes or a code" value="${esc(F.q)}" data-f="q" aria-label="Search the Notes"></label>
          ${['iss', 'gap', 'obs'].map((t) => `<button type="button" class="tf t-${t}" aria-pressed="${F.types.has(t)}" data-type="${t}"><i class="${TYPES[t].icon}" aria-hidden="true"></i>${TYPES[t].name}s <span class="cnt">${count(t)}</span></button>`).join('')}
          <span class="segs" role="radiogroup" aria-label="Status"><button type="button" class="seg${F.status === 'force' ? ' on' : ''}" data-status="force">In force</button><button type="button" class="seg${F.status === 'history' ? ' on' : ''}" data-status="history">History</button><button type="button" class="seg${F.status === 'all' ? ' on' : ''}" data-status="all">All</button></span>
          <select data-f="field" aria-label="On a field">${opt('', 'On any field', !F.field)}${FIELDS.map((f) => opt(f.name, f.name, F.field === f.name)).join('')}</select>
          <select data-f="origin" aria-label="Where it came from">${opt('', 'From anywhere', !F.origin)}${Object.entries(ORIGINS).map(([v, l]) => opt(v, l, F.origin === v)).join('')}</select>
          <span class="grow"></span>
          <button type="button" class="btn-primary sm" data-new="1"><i class="ph ph-plus" aria-hidden="true"></i> Add a Note</button>
        </div>
        <div class="nt-active">${active.map(([k, l]) => `<span class="fpill">${l}<button type="button" class="x" data-unset="${k}" aria-label="Remove this filter"><i class="ph ph-x" aria-hidden="true"></i></button></span>`).join('')}${active.length ? `<button type="button" class="linkish" data-clear="1">Clear all</button>` : ''}<span class="nt-n">${rows.length} ${rows.length === 1 ? 'Note' : 'Notes'}${F.status === 'force' ? ' in force' : ''}, Issues first</span></div>
        ${rows.length ? `<table class="nt"><thead><tr><th style="width:96px">Code</th><th>Note and the rows it holds on</th><th style="width:130px">About</th><th style="width:190px">From</th><th style="width:76px">Status</th></tr></thead><tbody>${body}</tbody></table>` : empty}`;
    }

    host.addEventListener('click', (e) => {
      const b = e.target.closest('button, tr[data-row]'); if (!b) return;
      const n = b.dataset.open || b.dataset.row;
      if (n) { const x = NOTES.find((y) => y.n === +n); toast(`${codeOf(x)} opens in the sheet of a Note, as drawn in notes-components`); return; }
      if (b.dataset.new) { toast(`Add a Note: the sheet of a Note, about ${field.name}, from ${probe.name} and this run`); return; }
      if (b.dataset.type) { if (F.types.has(b.dataset.type)) F.types.delete(b.dataset.type); else F.types.add(b.dataset.type); }
      else if (b.dataset.status) F.status = b.dataset.status;
      else if (b.dataset.unset) { const k = b.dataset.unset; if (k === 'status') F.status = 'force'; else if (k.startsWith('type-')) F.types.add(k.slice(5)); else F[k] = ''; }
      else if (b.dataset.clear) { F.types = new Set(['iss', 'gap', 'obs']); F.status = 'force'; F.field = ''; F.origin = ''; F.q = ''; }
      else return;
      draw();
    });
    host.addEventListener('change', (e) => { const k = e.target.dataset.f; if (k && k !== 'q') { F[k] = e.target.value; draw(); } });
    host.addEventListener('input', (e) => { if (e.target.dataset.f === 'q') { F.q = e.target.value; const pos = e.target.selectionStart; draw(); const i = host.querySelector('[data-f="q"]'); i.focus(); i.setSelectionRange(pos, pos); } });
    draw();
    // How many Notes of this EDA-Probe on this field are in force: the cell takes its colour from the strongest.
    return NOTES.filter((n) => inForce(n) && fromProbe(n) && onField(n, field.name));
  }

  window.EDAV2.notes = notes;
})();
