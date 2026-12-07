// The query sheet (DEC-UX-421): a query opened from a page other than Query, first from the EDA (DEC-ED-80), without
// leaving that page. A sheet over 70% of the window (--sheet-width-query), the page dimmed behind it; in its head the
// name of the query, its question and where it came from, Open in Query, which goes to the query on the Query page, and
// Close. Two real tabs, Result, open, and Query: the same part of a query and its result as on the Query page
// (query-part.js). The click that opens it runs the query, never before (Max, 2026-12-05: "it only runs when you click
// on the query-button so when the slide in opens"); above 100 MB the User approves the run first. Opened again from the
// address, as the back of the browser does after Open in Query, it shows that run without running it again. Run in the
// tab Query runs it and shows Result. Close, a click beside it or Escape closes it. Prototype only.
// QuerySheet.open({ query, run: 'now' | 'shown', n, when, made, jump, onClose, onRan }) opens it; n is the number of the
// run it shows and when when it ran, made says whether Data Hub made the query just now, jump is the address of the query
// on the Query page. Shown before it ever ran, as above 100 MB until approved, it waits for the approval.
(() => {
  const esc = (v) => String(v).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  let current = null;

  function toast(text) {
    const t = document.createElement('div'); t.className = 'qs-toast'; t.setAttribute('role', 'status'); t.textContent = text;
    document.body.append(t); setTimeout(() => t.remove(), 2200);
  }

  function open({ query: q, run = 'now', n = 1, when = '', made = false, jump = 'query.html', onClose = () => {}, onRan = () => {} }) {
    if (current) current.close(true);
    const back = document.activeElement;
    let tab = 'result';
    let no = n;
    const idOf = (k) => `q-20261205-${(0x4c2e1a + k * 7919).toString(16)}`;
    let state = no < 1 ? { state: 'approve' } : { state: 'ok', n: no, when: when || 'Earlier', id: idOf(no) };

    const scrim = document.createElement('div');
    scrim.className = 'sheet-backdrop qs-backdrop';
    const sheet = document.createElement('aside');
    sheet.className = 'sheet qs';
    sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-modal', 'true'); sheet.setAttribute('aria-labelledby', 'qs-title'); sheet.tabIndex = -1;
    document.body.append(scrim, sheet);

    function draw() {
      const body = tab === 'result' ? window.QueryPart.result(q, state) : window.QueryPart.query(q);
      sheet.innerHTML = `<div class="qs-head">
          <div class="qs-titles"><h2 id="qs-title" title="${esc(q.name)}">${esc(q.name)}</h2>
            <p class="qs-question">${esc(q.question)}</p></div>
          <a class="btn-quiet outline sm qs-jump" href="${esc(jump)}" title="The query on the Query page, with its name, its Project, its History and Make it a lens"><i class="ph ph-arrow-square-out"></i>Open in Query</a>
          <button type="button" class="icon-btn qs-close" data-qs-close aria-label="Close" title="Close (Escape)"><i class="ph ph-x"></i></button>
        </div>
        <p class="q-origin from-eda qs-origin"><i class="ph-fill ph-binoculars" aria-hidden="true"></i><span>${esc(q.origin)}${q.ran ? ` <span class="when">as it ran on ${esc(q.ran)}</span>` : ''}</span><span class="dot">·</span><span class="qs-project"><i class="ph ph-folder-simple" aria-hidden="true"></i>${made ? 'Made just now in' : 'In'} the Project ${esc(q.project)}</span></p>
        <div class="tabs qs-tabs" role="tablist" aria-label="Result or query">
          <button type="button" class="tab ${tab === 'result' ? 'on' : ''}" role="tab" aria-selected="${tab === 'result'}" data-qs-tab="result"><i class="ph ph-table" aria-hidden="true"></i>Result</button>
          <button type="button" class="tab ${tab === 'query' ? 'on' : ''}" role="tab" aria-selected="${tab === 'query'}" data-qs-tab="query"><i class="ph ph-terminal-window" aria-hidden="true"></i>Query</button>
        </div>
        <div class="qs-panel" role="tabpanel" aria-label="${tab === 'result' ? 'Result' : 'Query'}"><div class="qs-frame">${body}</div></div>`;
      // Run, or Approve and run above 100 MB: the click is the approval, as on the Query page.
      window.QueryPart.wire(sheet.querySelector('.qs-frame'), q, { onRun: () => runIt(true), onCopied: toast });
    }

    // A run: above 100 MB it waits for the User's approval; else it runs and shows its result.
    function runIt(approved) {
      tab = 'result';
      if (q.reads > 100 && !approved) { state = { state: 'approve' }; draw(); return; }
      state = { state: 'running' }; draw();
      setTimeout(() => {
        if (!sheet.isConnected) return;
        no += 1; state = { state: 'ok', n: no, when: 'Just now', id: idOf(no) }; onRan(no); draw();
      }, 900);
    }

    function close(quiet) {
      document.removeEventListener('keydown', onKey);
      scrim.remove(); sheet.remove(); current = null;
      if (!quiet) { onClose(); if (back && back.focus) back.focus(); }
    }
    function onKey(e) { if (e.key === 'Escape') { e.preventDefault(); close(); } }
    document.addEventListener('keydown', onKey);
    scrim.addEventListener('click', () => close());
    sheet.addEventListener('click', (e) => {
      if (e.target.closest('[data-qs-close]')) { close(); return; }
      const t = e.target.closest('[data-qs-tab]');
      if (t) { tab = t.dataset.qsTab; draw(); sheet.querySelector(`[data-qs-tab="${tab}"]`).focus(); }
    }, true);

    if (run === 'now') { no -= 1; runIt(false); } else draw();
    sheet.focus();
    current = { close };
    return current;
  }

  window.QuerySheet = { open };
})();
