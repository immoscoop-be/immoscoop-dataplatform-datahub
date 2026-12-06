// The query and its result (DEC-UX-421): one part, shared by the Query page and the query sheet. The query: what it
// reads only, its SQL in the editor, the Pre-flight and Run; its result: the result of its last run in the data grid,
// with its pages and Copy, or why it did not run. On the Query page the two split its height (DEC-UX-144); in the query
// sheet (query-sheet.js) they are its two tabs. Drawn with the classes of base.css that query.html is drawn with, so
// that both look the same; the build makes it one component of the web app, carved out of the Query page.
// Prototype only, placeholder content.
// QueryPart.query(q) and QueryPart.result(q, run) give the HTML of the two; QueryPart.wire(element, q, { onRun }) makes
// the editor coloured, the pages turn and Copy work. A query q is { name, question, project, origin, resources: [{ name,
// collection, level }], sql: [lines], reads (MB), partitions, cols: [{ name, type }], rows: [[…]] }; a run is { state:
// 'running' | 'ok' | 'approve', n, when, id }.
(() => {
  const esc = (v) => String(v).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const PAGE = 100;
  const mb = (n) => (n >= 1000 ? `${(n / 1000).toFixed(1)} GB` : `${n} MB`);
  const isNum = (c) => ['INT64', 'FLOAT64', 'NUMERIC'].includes(c.type);
  const text = (v, c) => (v === null ? 'null' : c.type === 'FLOAT64' && Number.isInteger(v) ? v.toFixed(1) : typeof v === 'number' ? v.toLocaleString('en-GB') : String(v));

  // The query: its Resources, as "Reads only"; the SQL in the editor, its CTEs at full length; the Pre-flight and Run,
  // red with Approve and run above 100 MB (DEC-UX-28).
  function query(q) {
    const chips = q.resources.map((r) => `<span class="scope-chip"><i class="ph ph-table kind-icon" role="img" aria-label="Resource"></i>${esc(r.name)}<span class="muted">· ${esc(r.collection)}</span><span class="maturity" data-level="${r.level}"></span></span>`).join('');
    const lines = q.sql.map((l, i) => {
      const code = l.startsWith('--') ? `<span class="sql-comment">${esc(l)}</span>` : esc(l).replace(/`([^`]+)`/g, (m) => `<span class="sql-key">${m}</span>`);
      return `<div class="ln"><span class="ln-no">${i + 1}</span><span class="ln-fold"></span><span class="ln-code">${code}</span></div>`;
    }).join('');
    const high = q.reads > 100;
    const fill = Math.min(100, (q.reads / 1000) * 100);
    return `<div class="qp-query">
        <div class="q-scope"><span class="label" style="margin:0">Reads only</span><span class="scope-chips">${chips}</span></div>
        <div class="q-box sql-fold open">
          <div class="q-box-head sql-head"><span class="label" style="margin:0">BigQuery SQL</span><span class="sql-summary meta">${q.sql.length} lines</span></div>
          <div class="sql-editor" aria-label="SQL">${lines}</div>
        </div>
        <div class="run-bar qp-runbar">
          <span class="run-status"><span class="run-pf shown"><span class="meta">Pre-flight</span>
            <span class="run-gauge" aria-hidden="true"><span class="gauge"><span class="gauge-fill" style="width:${Math.max(1.5, fill)}%"></span><span class="gauge-mark" style="left:10%"></span><span class="gauge-mark" style="left:100%"></span></span><span class="gauge-legend"><span>0</span><span style="left:10%">100 MB</span><span style="left:100%">1 GB</span></span></span>
            <span class="meta">${esc(q.partitions)}</span></span></span>
          <span class="run-anchor"><button type="button" class="btn-primary run-btn ${high ? 'high' : ''}" data-qp-run><i class="ph-fill ph-play" style="font-size:14px"></i>${high ? 'Approve and run' : 'Run'}<span class="run-gb">${mb(q.reads)}</span></button></span>
        </div>
      </div>`;
  }

  // The result: of its last run, with when it ran and what it read, Copy in its upper right corner, the grid of 100 rows
  // a page and its foot; while it runs, that it runs; above 100 MB, why it did not run, with Approve and run (DEC-UX-373).
  function result(q, run) {
    if (!run || run.state === 'running') {
      return `<div class="qp-running" role="status"><i class="ph ph-spinner-gap qp-spin" aria-hidden="true"></i>Running · it reads ${mb(q.reads)}…</div>`;
    }
    if (run.state === 'approve') {
      return `<div class="run-outcome"><div class="size-state caution" role="status"><i class="ph-fill ph-play-circle"></i><div>
          <p><b>Not run yet: it reads ${mb(q.reads)}, above 100 MB.</b> You approve a run that large yourself: Approve and run runs it.</p>
          <p class="meta">${esc(q.partitions)}. A narrower filter reads less.</p>
          <p class="acts"><button type="button" class="btn-primary run-btn high" data-qp-run><i class="ph-fill ph-play" style="font-size:14px"></i>Approve and run<span class="run-gb">${mb(q.reads)}</span></button></p>
        </div></div></div>`;
    }
    const total = q.rows.length;
    return `<div class="qp-result" data-page="0">
        <div class="result-head"><b>Result of run ${run.n}</b><span class="meta">${esc(run.when)}, ${total.toLocaleString('en-GB')} rows · read ${mb(q.reads)}</span>
          <span class="result-copy qp-copy"><button class="icon-btn menu-btn" type="button" aria-haspopup="menu" aria-expanded="false" aria-label="Copy the result" title="Copy the result" data-qp-copy><i class="ph ph-copy"></i><i class="ph ph-caret-down" style="font-size:11px"></i></button>
            <span class="rg-menu btn-menu qp-copymenu" role="menu" aria-label="Copy the result" hidden>
              <span class="menu-label">The first 100 of ${total.toLocaleString('en-GB')} rows, with the names of the fields</span>
              <button class="menu-item" type="button" role="menuitem" data-qp-copied="JSON"><i class="ph ph-brackets-curly"></i><span>Copy as JSON</span><span class="meta">an object a row</span></button>
              <button class="menu-item" type="button" role="menuitem" data-qp-copied="CSV"><i class="ph ph-file-csv"></i><span>Copy as CSV</span><span class="meta">a comma, a header row</span></button>
            </span></span></div>
        <div class="rgrid-scroll qp-grid" tabindex="0" aria-label="Rows of the result"><table class="rgrid"><colgroup><col style="width:56px">${q.cols.map((c) => `<col style="width:${isNum(c) ? 120 : 160}px">`).join('')}</colgroup>
          <thead><tr><th class="rn" scope="col">Row</th>${q.cols.map((c) => `<th scope="col"><span class="rh"><span class="rh-text"><span class="rh-name"><span>${esc(c.name)}</span></span><span class="rh-type">${c.type}</span></span></span></th>`).join('')}</tr></thead>
          <tbody></tbody></table></div>
        <div class="result-foot"><span>${total.toLocaleString('en-GB')} rows</span><span class="dot">·</span><span>scanned ${mb(q.reads)}</span><span class="dot">·</span>
          <span class="query-id">Query ID <span class="mono">${esc(run.id)}</span></span>
          <span class="rg-pager"><span>100 rows a page</span><span class="dot">·</span><span class="qp-range"></span>
            <span class="pager"><button class="icon-btn" data-qp-page="first" aria-label="First page" title="First page"><i class="ph ph-caret-double-left"></i></button><button class="icon-btn" data-qp-page="prev" aria-label="Previous page" title="Previous page"><i class="ph ph-caret-left"></i></button><button class="icon-btn" data-qp-page="next" aria-label="Next page" title="Next page"><i class="ph ph-caret-right"></i></button><button class="icon-btn" data-qp-page="last" aria-label="Last page" title="Last page"><i class="ph ph-caret-double-right"></i></button></span></span></div>
      </div>`;
  }

  // The rows of one page into the grid.
  function page(el, q, n) {
    const box = el.querySelector('.qp-result');
    if (!box) return;
    const pages = Math.max(1, Math.ceil(q.rows.length / PAGE));
    n = Math.max(0, Math.min(pages - 1, n));
    box.dataset.page = n;
    box.querySelector('tbody').innerHTML = q.rows.slice(n * PAGE, n * PAGE + PAGE).map((r, i) => `<tr><td class="rn">${n * PAGE + i + 1}</td>${r.map((v, j) =>
      `<td class="${isNum(q.cols[j]) ? 'num' : ''}" title="${esc(text(v, q.cols[j]))}">${v === null ? '<span class="null">null</span>' : esc(text(v, q.cols[j]))}</td>`).join('')}</tr>`).join('');
    box.querySelector('.qp-range').textContent = `${(n * PAGE + 1).toLocaleString('en-GB')} – ${Math.min(q.rows.length, (n + 1) * PAGE).toLocaleString('en-GB')} of ${q.rows.length.toLocaleString('en-GB')}`;
    box.querySelectorAll('[data-qp-page]').forEach((b) => { const k = b.dataset.qpPage; b.disabled = (k === 'first' || k === 'prev') ? n === 0 : n === pages - 1; });
  }

  // The editor coloured as in Query, the pages, Copy and Run. Called again after each drawing of the element.
  function wire(el, q, { onRun = () => {}, onCopied = () => {} } = {}) {
    if (typeof window.colourSql === 'function') window.colourSql(el);
    page(el, q, 0);
    if (el.dataset.qpWired) return;
    el.dataset.qpWired = '1';
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-qp-page]');
      if (b) { const box = el.querySelector('.qp-result'); const n = +box.dataset.page; const pages = Math.ceil(q.rows.length / PAGE);
        page(el, q, { first: 0, prev: n - 1, next: n + 1, last: pages - 1 }[b.dataset.qpPage]); return; }
      const menu = el.querySelector('.qp-copymenu');
      if (e.target.closest('[data-qp-copy]')) { menu.hidden = !menu.hidden; e.target.closest('[data-qp-copy]').setAttribute('aria-expanded', String(!menu.hidden)); return; }
      const c = e.target.closest('[data-qp-copied]');
      if (c) { menu.hidden = true; onCopied(`The first ${Math.min(100, q.rows.length)} rows copied as ${c.dataset.qpCopied}`); return; }
      if (menu && !menu.hidden && !e.target.closest('.qp-copymenu')) menu.hidden = true;
      if (e.target.closest('[data-qp-run]')) onRun();
    });
  }

  window.QueryPart = { query, result, wire };
})();
