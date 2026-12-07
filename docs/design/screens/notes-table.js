/* The Notes table: one component of its own, the same wherever Notes are listed (DEC-RC-42), proposed in OP-UX-156.
   Prototype only. The table as drawn in notes-components; above it, on the right, two icons: Add a Note and Filter
   (Max, 2026-12-05). Filter shows in a badge how many filters are set, and folds open a form with everything a Note can
   be filtered on: words or a code, its kinds, in force or history, a field, and where it came from, an EDA-Probe among
   them. It works as the filter of a panel does (DEC-UX-150): the form folds open under the icons and the table follows
   each choice at once. Uses row-filter.js for the rows a Note holds on.

   window.NotesTable.mount(host, { notes, fields, probes, start, title, canWrite, onOpen, onNew, onChange }) draws it:
   notes as in notes-components; fields [{ name, type }]; probes { key: name }; start { field, probe }, the filters it
   starts with, such as on the page of an EDA cell; onChange(notes) gets the Notes it lists after each change, so that a
   chart beside it can draw the same Notes. It returns { redraw }. */
(() => {
  const RF = window.RowFilter;
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const day = (d) => { const [y, m, dd] = d.split('-'); return `${+dd} ${MONTHS[+m - 1]} ${y}`; };

  // The types and statuses of a Note (DEC-RC-37, DEC-RC-40).
  const TYPES = {
    iss: { prefix: 'ISS', name: 'Issue', names: 'Issues', icon: 'ph-fill ph-warning', says: 'wrong, to be fixed' },
    gap: { prefix: 'GAP', name: 'Gap', names: 'Gaps', icon: 'ph ph-circle-dashed', says: 'missing or incomplete' },
    obs: { prefix: 'OBS', name: 'Observation', names: 'Observations', icon: 'ph-fill ph-eye', says: 'how the data is' },
  };
  const STATUS = { open: 'Open', closed: 'Closed', fixed: 'Fixed', wontfix: "Won't fix" };
  const RANK = { iss: 0, gap: 1, obs: 2 };
  const inForce = (n) => n.type === 'obs' || n.status === 'open' || n.status === 'wontfix';
  const codeOf = (n) => `${TYPES[n.type].prefix}-${n.n}`;
  const onField = (n, f) => n.about.includes(f) || n.where.some((c) => c.field === f);

  // The chip of a Note: its type as icon and colour, and its code; muted and struck through once no longer in force.
  function chip(n) {
    const t = TYPES[n.type]; const past = !inForce(n);
    return `<button type="button" class="ncode t-${n.type}${past ? ' past' : ''}" data-open="${n.n}" title="${esc(`${t.name}${n.status ? ` · ${STATUS[n.status]}` : ''}: ${n.title}`)}"><i class="${past ? t.icon.replace('ph-fill', 'ph') : t.icon}" aria-hidden="true"></i><span class="mono">${codeOf(n)}</span></button>`;
  }

  let uid = 0;
  function mount(host, { notes, fields, probes = {}, start = {}, title = 'Notes', canWrite = true, onOpen = () => {}, onNew = () => {}, onChange = () => {} }) {
    const id = `ntab-${++uid}`;
    const probeName = (k) => probes[k] || k;
    // The filters: the words, the kinds, in force or history, a field, and where it came from (anywhere, the EDA,
    // one EDA-Probe, written here, Claude).
    const startF = () => ({ q: '', types: new Set(['iss', 'gap', 'obs']), status: 'force', field: start.field || '', from: start.probe ? `probe:${start.probe}` : '' });
    let F = startF();
    let open = new URLSearchParams(location.search).get('filter') === 'open';

    function passes(n, skip) {
      if (skip !== 'type' && !F.types.has(n.type)) return false;
      if (F.status === 'force' && !inForce(n)) return false;
      if (F.status === 'history' && inForce(n)) return false;
      if (F.field && !onField(n, F.field)) return false;
      if (F.from === 'eda' && n.origin.kind !== 'eda') return false;
      if (F.from.startsWith('probe:') && !(n.origin.kind === 'eda' && n.origin.probe === F.from.slice(6))) return false;
      if ((F.from === 'web' || F.from === 'claude') && n.origin.kind !== F.from) return false;
      if (F.q && !`${codeOf(n)} ${n.title} ${n.body || ''}`.toLowerCase().includes(F.q.toLowerCase())) return false;
      return true;
    }
    // How many filters are set: each field of the form that differs from every Note in force counts as one; In force
    // itself is no filter. The badge alone says it: no line of the filters set under the icons (Max, 2026-12-05).
    const setCount = () => [F.q, F.types.size < 3, F.status !== 'force', F.field, F.from].filter(Boolean).length;
    const atStart = () => { const s = startF(); return F.q === s.q && F.types.size === 3 && F.status === s.status && F.field === s.field && F.from === s.from; };

    function originCell(n) {
      const o = n.origin;
      const where = o.kind === 'eda' ? `<i class="ph ph-magnifying-glass" aria-hidden="true"></i>${esc(probeName(o.probe))}${o.field && o.field !== F.field ? ` on <span class="mono">${esc(o.field)}</span>` : ''}`
        : o.kind === 'claude' ? '<i class="ph ph-sparkle" aria-hidden="true"></i>Claude' : '<i class="ph ph-pencil-simple-line" aria-hidden="true"></i>Written here';
      return `<div class="t-origin">${where}<span class="by">${esc(n.by)} · ${day(n.at)}</span></div>`;
    }

    // The form: everything a Note can be filtered on.
    function form() {
      const count = (t) => notes.filter((n) => n.type === t && passes(n, 'type')).length;
      const probeKeys = [...new Set([...(start.probe ? [start.probe] : []), ...notes.filter((n) => n.origin.kind === 'eda').map((n) => n.origin.probe)])];
      const opt = (v, l) => `<option value="${esc(v)}"${F.from === v ? ' selected' : ''}>${esc(l)}</option>`;
      const radio = (v, l, m) => `<label class="q-option"><input type="radio" name="${id}-status" value="${v}" data-f="status"${F.status === v ? ' checked' : ''}><span class="q-option-text"><span>${l}</span><span class="meta">${m}</span></span></label>`;
      return `<form class="q-filter ntab-form" id="${id}-form" aria-label="Filter the Notes"${open ? '' : ' hidden'}>
          <label class="ntab-search"><i class="ph ph-magnifying-glass" aria-hidden="true"></i><input type="search" data-f="q" value="${esc(F.q)}" placeholder="Words of a Note, or its code such as GAP-187" aria-label="Search the Notes"></label>
          <div class="ntab-sets">
            <fieldset><legend>Kinds</legend>${Object.entries(TYPES).map(([k, t]) => `<label class="q-option"><input type="checkbox" data-type="${k}"${F.types.has(k) ? ' checked' : ''}><i class="${t.icon} ntab-ti t-${k}" aria-hidden="true"></i><span class="q-option-text"><span>${t.names}</span><span class="meta">${t.says}</span></span><span class="count">${count(k)}</span></label>`).join('')}</fieldset>
            <fieldset><legend>Which Notes</legend>${radio('force', 'In force', 'what holds now')}${radio('history', 'History', 'fixed Issues, closed Gaps and removed Notes')}${radio('all', 'All', 'both')}</fieldset>
            <fieldset><legend>On a field</legend><select data-f="field" aria-label="On a field"><option value="">Any field</option>${fields.map((f) => `<option${F.field === f.name ? ' selected' : ''}>${esc(f.name)}</option>`).join('')}</select>
              <span class="meta ntab-hint">About the field, or holding on its rows</span>
              <span class="ntab-legend">Where it came from</span><select data-f="from" aria-label="Where it came from">${opt('', 'Anywhere')}<optgroup label="The EDA">${opt('eda', 'Any EDA-Probe')}${probeKeys.map((k) => opt(`probe:${k}`, probeName(k))).join('')}</optgroup>${opt('web', 'Written here')}${opt('claude', 'Claude')}</select></fieldset>
          </div>
          <div class="q-filter-foot"><button type="button" class="text-link" data-clear${setCount() ? '' : ' disabled'}>Clear the filters</button>${start.field || start.probe ? `<button type="button" class="text-link" data-start${atStart() ? ' disabled' : ''}>Back to the start</button>` : ''}<span class="meta">${notes.filter((n) => passes(n)).length} of ${notes.length} Notes</span></div>
        </form>`;
    }

    function draw() {
      const rows = notes.filter((n) => passes(n)).sort((a, b) => (inForce(b) - inForce(a)) || (RANK[a.type] - RANK[b.type]) || b.at.localeCompare(a.at));
      const n = setCount();
      const body = rows.map((x) => `<tr class="${inForce(x) ? '' : 'past'}" data-row="${x.n}">
          <td>${chip(x)}</td>
          <td><div class="t-title">${esc(x.title)}</div><div class="rf-chips">${RF.chips(x.where, fields)}</div></td>
          <td class="t-about">${x.about.length ? x.about.map((a) => `<span class="mono">${esc(a)}</span>`).join('') : '<span class="whole">the rows as a whole</span>'}</td>
          <td>${originCell(x)}</td>
          <td><span class="nstatus ${x.status || 'none'}">${x.status ? STATUS[x.status] : '–'}</span></td></tr>`).join('');
      const fresh = (start.field || start.probe) && atStart();
      const empty = fresh
        ? `<div class="nt-empty"><b>No Notes ${start.probe ? `of ${esc(probeName(start.probe))} ` : ''}${start.field ? `on <span class="mono">${esc(start.field)}</span> ` : ''}yet</b>What you see in its result, write it as a Note: an Observation, a Gap or an Issue.${canWrite ? '<br><br><button type="button" class="btn-primary" data-new>Add a Note</button>' : ''}</div>`
        : '<div class="nt-empty"><b>No Notes match</b><button type="button" class="linkish" data-clear>Clear the filters</button></div>';
      const what = `${rows.length} ${rows.length === 1 ? 'Note' : 'Notes'}${F.status === 'force' ? ' in force' : F.status === 'history' ? ' in the history' : ''}`;
      host.innerHTML = `<div class="ntab">
        <div class="ntab-bar"><b>${esc(title)}</b><span class="meta">${what}${rows.length > 1 ? ', Issues first' : ''}</span>
          <span class="ntab-icons">${canWrite ? '<button type="button" class="icon-btn" data-new aria-label="Add a Note" title="Add a Note"><i class="ph ph-plus"></i></button>' : ''}<button type="button" class="icon-btn q-filter-toggle ntab-filter" aria-controls="${id}-form" aria-expanded="${open}" aria-label="Filter the Notes${n ? `: ${n} set` : ''}" title="Filter"><i class="ph ph-sliders-horizontal"></i>${n ? `<span class="q-filter-count">${n}</span>` : ''}</button></span></div>
        ${form()}
        <div class="ntab-body">${rows.length ? `<table class="nt"><thead><tr><th style="width:96px">Code</th><th>Note and the rows it holds on</th><th style="width:130px">About</th><th style="width:190px">From</th><th style="width:76px">Status</th></tr></thead><tbody>${body}</tbody></table>` : empty}
        ${canWrite ? '' : '<p class="nt-foot">Something to add or correct? Write a Remark or a Signal on this Resource: its Owner can turn it into a Note.</p>'}</div>
      </div>`;
      onChange(rows);
    }

    host.addEventListener('click', (e) => {
      const b = e.target.closest('button, tr[data-row]'); if (!b || b.disabled) return;
      if (b.dataset.open || b.dataset.row) { onOpen(+(b.dataset.open || b.dataset.row)); return; }
      if (b.hasAttribute('data-new')) { onNew(); return; }
      if (b.classList.contains('ntab-filter')) open = !open;
      else if (b.hasAttribute('data-clear')) F = { q: '', types: new Set(['iss', 'gap', 'obs']), status: 'force', field: '', from: '' };
      else if (b.hasAttribute('data-start')) F = startF();
      else return;
      draw();
    });
    host.addEventListener('change', (e) => {
      const t = e.target;
      if (t.dataset.type) { if (t.checked) F.types.add(t.dataset.type); else F.types.delete(t.dataset.type); }
      else if (t.dataset.f === 'status') F.status = t.value;
      else if (t.dataset.f === 'field' || t.dataset.f === 'from') F[t.dataset.f] = t.value;
      else return;
      draw();
    });
    host.addEventListener('input', (e) => {
      if (e.target.dataset.f !== 'q') return;
      F.q = e.target.value; const pos = e.target.selectionStart; draw();
      const i = host.querySelector('[data-f="q"]'); i.focus(); i.setSelectionRange(pos, pos);
    });
    host.addEventListener('submit', (e) => e.preventDefault());
    draw();
    return { redraw: draw };
  }

  window.NotesTable = { mount, chip, TYPES, STATUS, inForce, codeOf };
})();
