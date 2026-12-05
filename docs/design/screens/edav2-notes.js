// edaV2, the Notes on the page of a cell: the shared Notes table (notes-table.js, OP-UX-156), in the result pane under
// the result of an EDA-Probe on a field. It starts with two filters set, on that field and from that EDA-Probe (Max,
// 2026-12-05), so its Filter icon shows 2; each is taken off in the filter form, as any other filter. Used by
// edav2-cell.js. Placeholder content only. EDAV2.notes(element, { which, fields, field, probe }) draws it into the element.
(() => {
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
  const codeOf = (n) => `${{ obs: 'OBS', gap: 'GAP', iss: 'ISS' }[n.type]}-${n.n}`;
  function toast(text) { const t = document.createElement('div'); t.className = 'c2-toast'; t.textContent = text; document.body.append(t); setTimeout(() => t.remove(), 2200); }

  // The shared Notes table (notes-table.js), with this Resource's Notes, starting on this field and this EDA-Probe.
  function notes(host, { which, fields, field, probe }) {
    const NOTES = (DATA[which] || DATA.weekly).notes;
    const probes = Object.fromEntries(window.EDAV2.PROBES.map((x) => [x.id, x.name]));
    return window.NotesTable.mount(host, {
      notes: NOTES,
      fields: fields.map((f) => ({ name: f.name, type: typeOf(f) })),
      probes,
      start: { field: field.name, probe: probe.id },
      title: 'Notes',
      onOpen: (n) => toast(`${codeOf(NOTES.find((x) => x.n === n))} opens in the sheet of a Note, as drawn in notes-components`),
      onNew: () => toast(`Add a Note: the sheet of a Note, about ${field.name}, from ${probe.name} and this run`),
    });
  }

  window.EDAV2.notes = notes;
})();
