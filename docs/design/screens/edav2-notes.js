// edaV2, the Notes on the page of a cell: the shared Notes table (notes-table.js, OP-UX-156), in the result pane under
// the result of an EDA-Probe on a field. It starts with two filters set, on that field and from that EDA-Probe (Max,
// 2026-12-05), so its Filter icon shows 2; each is taken off in the filter form, as any other filter. On a field of a
// group, it starts from that EDA-Probe alone. Used by edav2-cell.js. Placeholder content only.
// EDAV2.notes(element, { which, fields, field, probe, group, onRows }) draws it into the element; onRows(notes) gets
// the Notes it lists, for the chart of the result to draw.
(() => {
  // The data type of a field, for the Row filter.
  const typeOf = (f) => (f.kind === 'date' ? (/_at$/.test(f.name) ? 'TIMESTAMP' : 'DATE') : f.kind === 'number' ? 'INT64' : f.kind === 'boolean' ? 'BOOL' : 'STRING');
  const codeOf = (n) => `${{ obs: 'OBS', gap: 'GAP', iss: 'ISS' }[n.type]}-${n.n}`;
  function toast(text) { const t = document.createElement('div'); t.className = 'c2-toast'; t.textContent = text; document.body.append(t); setTimeout(() => t.remove(), 2200); }

  // The shared Notes table (notes-table.js), with this Resource's Notes, starting on this field and this EDA-Probe.
  // A field in a group shares the result and the Notes of the group, so its table starts on the EDA-Probe alone.
  function notes(host, { which, fields, field, probe, group = false, onRows = () => {} }) {
    // The Notes of the Resource live with its fields and cells, in edav2-grid.js: they colour the cells of the grid.
    const NOTES = (window.EDAV2.RESOURCES[which] || window.EDAV2.RESOURCES.weekly).notes;
    const probes = Object.fromEntries(window.EDAV2.PROBES.map((x) => [x.id, x.name]));
    return window.NotesTable.mount(host, {
      notes: NOTES,
      fields: fields.map((f) => ({ name: f.name, type: typeOf(f) })),
      probes,
      start: group ? { probe: probe.id } : { field: field.name, probe: probe.id },
      title: 'Notes',
      onOpen: (n) => toast(`${codeOf(NOTES.find((x) => x.n === n))} opens in the sheet of a Note, as drawn in notes-components`),
      onNew: () => toast(`Add a Note: the sheet of a Note, about ${field.name}, from ${probe.name} and this run`),
      onChange: onRows,
    });
  }

  window.EDAV2.notes = notes;
})();
