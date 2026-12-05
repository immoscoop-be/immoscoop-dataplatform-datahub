// edaV2, the EDA of a Resource: its data, and the grid of it, a row per field and a column per EDA-Probe that applies,
// grouped by EDA-Step. Used by edav2-resource.html, with edav2-grid.css; edav2-cell.js draws the page of one cell.
// Placeholder content only.
// EDAV2.model('weekly' | 'leads') gives a Resource with what applies where and the state of each cell.
// EDAV2.mount(element, 'weekly' | 'leads') draws the legend and the grid into the element, and returns the Resource and
// the count of each state.
window.EDAV2 = (() => {
  // The catalogue of EDA-Probes, per EDA-Step, with for each model type whether it is Must (M), Should (S), Could (C)
  // or not offered (-), in the order event, state, fact, dimension, aggregate, other; and the fields it applies to.
  const STEPS = ['Basis', 'Gaps', 'Weight', 'Correctness', 'Relations between fields'];
  const TYPES = ['event', 'state', 'fact', 'dimension', 'aggregate', 'other'];
  const isDate = (f) => f.kind === 'date';
  const isNum = (f) => f.kind === 'number';
  const isText = (f) => f.kind === 'text';
  const PROBES = [
    { id: 'grain', name: 'The Grain holds', step: 'Basis', level: 'MMMMMM', on: (f) => f.grain,
      about: 'Checks that the fields of the Grain point at one row only: no two rows share their values.' },
    { id: 'daterange', name: 'Date range', step: 'Basis', level: 'MMM-M-', on: isDate,
      about: 'The first and the last date of the field, and how far the last one lies behind today.' },
    { id: 'volume', name: 'Volume over time', step: 'Basis', level: 'MCM-M-', on: isDate,
      about: 'How many rows fall in each period of the date, to see gaps, dips and jumps over time.' },
    { id: 'settling', name: 'Settling between reruns', step: 'Basis', level: 'S-S-C-', on: (f) => isDate(f) || f.key,
      about: 'Compares the field between two runs of the table, to see whether rows that arrived still change.' },
    { id: 'changes', name: 'How often things change', step: 'Basis', level: '-C----', on: (f) => f.updated,
      about: 'How often a row changes over its life, from the date it was last updated.' },
    { id: 'nulls', name: 'Nulls', step: 'Gaps', level: 'MMMMMM', on: () => true,
      about: 'How many rows leave the field empty.' },
    { id: 'disguised', name: 'Disguised nulls', step: 'Gaps', level: 'MMMMMM', on: (f) => f.kind !== 'boolean',
      about: 'Values that look filled but stand for nothing, such as unknown, n/a, 0 or an empty text.' },
    { id: 'cluster', name: 'Where gaps cluster', step: 'Gaps', level: 'SSSCSC', on: () => true,
      about: 'Where the empty values of the field gather: in some periods or segments, rather than spread evenly.' },
    { id: 'numbers', name: 'Distribution of numbers', step: 'Weight', level: 'MMMMMM', on: isNum,
      about: 'How the numbers of the field spread: in bins, with the median, the mean and the tail.' },
    { id: 'categories', name: 'Distribution of categories', step: 'Weight', level: 'MMMMMM', on: isText,
      about: 'How often each value of the field occurs, and how few values make up most of the rows.' },
    { id: 'share', name: 'Share per segment', step: 'Weight', level: 'SSSSSC', on: isText,
      about: 'The share of each value of the field per segment, such as per period or per source.' },
    { id: 'outliers', name: 'Outliers', step: 'Weight', level: 'SSSCSC', on: isNum,
      about: 'Values far from the rest, by a rule you choose.' },
    { id: 'mode', name: 'The mode', step: 'Weight', level: 'SSSSSS', on: (f) => isText(f) || isNum(f),
      about: 'The most frequent value of the field, and how much of it that value takes.' },
    { id: 'spread', name: 'Spread', step: 'Weight', level: 'SSMSMS', on: isNum,
      about: 'How far the values lie apart: the standard deviation, the range of the middle half, and the spread against the mean.' },
    { id: 'impossible', name: 'Impossible values', step: 'Correctness', level: 'MMMMMM', on: () => true,
      about: 'Values that cannot be true, by rules you set, such as a negative count or a date in the future.' },
    { id: 'astext', name: 'Numbers or dates as text', step: 'Correctness', level: 'SSSSSS', on: (f) => f.kind === 'text' || f.kind === 'id',
      about: 'Text that holds numbers or dates, which would rather have a type of their own.' },
    { id: 'variants', name: 'Variants of a category', step: 'Correctness', level: 'SSSMCS', on: isText,
      about: 'Values of a category written in different ways that mean the same, such as Antwerp and Antwerpen.' },
    { id: 'relationships', name: 'Relationships hold', step: 'Correctness', level: 'MMMMMM', on: (f) => f.mapped,
      about: 'Whether each value of the field finds its match in the Resource it points to.' },
    { id: 'datesorder', name: 'Dates in order', step: 'Correctness', level: '-M----', on: (f) => f.created || f.updated,
      about: 'Whether the dates of a row come in the order they should, such as created before updated.' },
    { id: 'addsup', name: 'Adds up to its source', step: 'Correctness', level: '----S-', on: isNum,
      about: 'Whether the figure adds up to what it counts in the table it comes from.' },
    { id: 'derived', name: 'Derived values agree', step: 'Relations between fields', level: 'CCCCCC', on: isNum,
      about: 'Whether a value computed from other fields agrees with them.' },
    { id: 'differences', name: 'Differences between segments', step: 'Relations between fields', level: 'SCSCSC', on: isNum,
      about: 'How the field differs between segments, such as per source or per region.' },
    { id: 'correlations', name: 'Correlations', step: 'Relations between fields', level: 'CCCCCC', on: isNum,
      about: 'How strongly numeric fields move together.' },
    { id: 'chance', name: 'Chance per segment', step: 'Relations between fields', level: 'CCCCCC', on: (f) => f.kind === 'boolean',
      about: 'The chance of yes per segment.' },
  ];
  const LEVEL = { M: 'Needed', S: 'Suggested', C: 'On request' };

  // The states of a cell, in the three groups of the legend; does not apply is no filter.
  const STATES = {
    needed: { icon: 'ph ph-circle-dashed', label: 'Needed', title: 'Not applied, needed for 4 · Explored' },
    toread: { icon: 'ph-fill ph-eye', label: 'To read', title: 'Ran, waits for your reading' },
    problem: { icon: 'ph-fill ph-flag', label: 'A problem', title: 'Read as A problem' },
    nothing: { icon: 'ph ph-check', label: 'Nothing found', title: 'Ran, nothing found: Data Hub\'s check, no reading needed' },
    expected: { icon: 'ph-fill ph-check-circle', label: 'Expected', title: 'Read as Expected' },
    known: { icon: 'ph-fill ph-bookmark-simple', label: 'Known', title: 'Read as Known' },
    open: { icon: 'ph ph-circle', label: 'Not applied', title: 'Not applied' },
    changed: { icon: 'ph ph-arrow-clockwise', label: 'Changed since its run', title: 'Its settings changed since it ran on this field: run it again' },
    notrun: { icon: 'ph ph-hourglass-medium', label: 'Not run', title: 'Applied, not run yet' },
    na: { icon: 'ph-fill ph-dot-outline', label: 'Does not apply', title: 'Does not apply to this field' },
  };
  const GROUPS = [['Needs you', ['needed', 'toread', 'problem']], ['Fine', ['nothing', 'expected', 'known']], ['Not done yet', ['open', 'changed', 'notrun']]];
  const icon = (s) => `<i class="st st-${s} ${STATES[s].icon}" aria-hidden="true"></i>`;
  const KIND = { date: 'date', text: 'text', id: 'identifier', number: 'number', boolean: 'yes or no' };

  // Two Resources. A field: its kind, whether it is a Key Field, in the Grain, mapped to an Entity. The states of its
  // cells; a cell without one is not applied, or needed where its model type needs it on a Key Field. A group: one
  // result on several fields.
  const RESOURCES = {
    weekly: {
      title: 'Weekly lead volume', type: 'aggregate', collection: 'Credit leads',
      key: 'immoscoop-dataplatform-398214.dbt_prod_stacks.weekly_lead_volume',
      about: 'Its EDA, started on 21 November by An Claes, its Owner. An aggregate: one row per week and lead source.',
      fields: [
        { name: 'week_start', kind: 'date', key: true, grain: true },
        { name: 'loaded_at', kind: 'date' },
        { name: 'lead_source', kind: 'text', key: true, grain: true, mapped: true },
        { name: 'office_id', kind: 'text', mapped: true },
        { name: 'lead_count', kind: 'number', key: true },
        { name: 'unique_applicants', kind: 'number' },
      ],
      cells: {
        week_start: { daterange: 'expected', volume: 'problem', nulls: 'expected', disguised: 'nothing', impossible: 'nothing' },
        loaded_at: { daterange: 'nothing', volume: 'changed' },
        lead_source: { nulls: 'nothing', disguised: 'toread', categories: 'expected', impossible: 'needed', relationships: 'expected' },
        office_id: { nulls: 'notrun', relationships: 'known' },
        lead_count: { nulls: 'nothing', disguised: 'nothing', numbers: 'toread', impossible: 'expected', spread: 'needed' },
        unique_applicants: { numbers: 'known' },
      },
      groups: [{ probe: 'grain', fields: ['week_start', 'lead_source'], state: 'expected' }],
    },
    leads: {
      title: 'Credit leads', type: 'event', collection: 'Credit leads',
      key: 'immoscoop-dataplatform-398214.dbt_prod_stacks.credit_leads',
      about: 'Its EDA, started on 2 December by Dirk Vos, its Owner. An event: one row per credit lead.',
      fields: [
        { name: 'lead_id', kind: 'id', key: true, grain: true },
        { name: 'created_at', kind: 'date', key: true, created: true },
        { name: 'updated_at', kind: 'date', updated: true },
        { name: 'lead_source', kind: 'text', key: true, mapped: true },
        { name: 'office_id', kind: 'id', mapped: true },
        { name: 'applicant_id', kind: 'id', mapped: true },
        { name: 'property_type', kind: 'text', key: true },
        { name: 'postal_code', kind: 'text', mapped: true },
        { name: 'status', kind: 'text', key: true },
        { name: 'channel', kind: 'text' },
        { name: 'epc_label', kind: 'text' },
        { name: 'asking_price', kind: 'number', key: true },
        { name: 'loan_amount', kind: 'number', key: true },
        { name: 'surface_m2', kind: 'number' },
        { name: 'bedrooms', kind: 'number' },
        { name: 'is_first_home', kind: 'boolean' },
      ],
      cells: {
        lead_id: { nulls: 'nothing', disguised: 'nothing', impossible: 'nothing', settling: 'open' },
        created_at: { daterange: 'expected', volume: 'toread', nulls: 'nothing', disguised: 'nothing', impossible: 'expected', settling: 'notrun' },
        updated_at: { daterange: 'nothing' },
        lead_source: { nulls: 'nothing', disguised: 'known', categories: 'expected', impossible: 'nothing', variants: 'toread', relationships: 'expected' },
        office_id: { relationships: 'known' },
        applicant_id: { relationships: 'problem' },
        property_type: { nulls: 'expected', disguised: 'nothing', categories: 'nothing' },
        status: { nulls: 'nothing', categories: 'expected', impossible: 'nothing' },
        asking_price: { nulls: 'nothing', disguised: 'nothing', numbers: 'expected', outliers: 'known', spread: 'nothing', impossible: 'problem' },
        loan_amount: { nulls: 'nothing', disguised: 'nothing', impossible: 'expected' },
        surface_m2: { numbers: 'toread' },
      },
      groups: [
        { probe: 'grain', fields: ['lead_id'], state: 'expected' },
        { probe: 'correlations', fields: ['asking_price', 'loan_amount', 'surface_m2'], state: 'toread' },
      ],
    },
  };

  // A Resource with what applies where: the level of an EDA-Probe for its model type, the group a cell is part of, and
  // the state of each cell.
  function model(which) {
    const key = RESOURCES[which] ? which : 'weekly';
    const R = RESOURCES[key];
    const levelOf = (p) => p.level[TYPES.indexOf(R.type)];
    const groupOf = (p, f) => R.groups.find((g) => g.probe === p.id && g.fields.includes(f.name));
    const applies = (p, f) => levelOf(p) !== '-' && p.on(f);
    function stateOf(p, f) {
      if (!applies(p, f)) return 'na';
      const g = groupOf(p, f);
      if (g) return g.state;
      const s = (R.cells[f.name] || {})[p.id];
      if (s) return s;
      return levelOf(p) === 'M' && (f.key || f.grain) ? 'needed' : 'open';
    }
    // Only the EDA-Probes that apply to at least one field get a column.
    const columns = PROBES.filter((p) => R.fields.some((f) => applies(p, f)));
    // The count of a state over all columns: a group counts once, as one result.
    function counts() {
      const n = Object.fromEntries(Object.keys(STATES).map((k) => [k, 0]));
      const seen = new Set();
      for (const p of columns) for (const f of R.fields) {
        const s = stateOf(p, f);
        if (s === 'na') continue;
        const g = groupOf(p, f);
        if (g) { if (seen.has(g)) continue; seen.add(g); }
        n[s] += 1;
      }
      return n;
    }
    const href = (p, f) => `?resource=${key}&cell=${p.id}.${f.name}`;
    return { key, R, levelOf, groupOf, applies, stateOf, columns, counts, href };
  }

  function mount(root, which) {
    const M = model(which);
    const { R, stateOf, groupOf, levelOf } = M;
    const cols = M.columns;
    const chosen = new Set();

    root.innerHTML = `<div class="v2-legend" data-v2="legend" role="group" aria-label="The states, each a filter"></div>
      <div class="v2-wrap" data-v2="wrap"><table class="v2-grid" data-v2="grid"></table></div>`;
    const legendEl = root.querySelector('[data-v2=legend]');
    const grid = root.querySelector('[data-v2=grid]');

    function drawLegend() {
      const n = M.counts();
      legendEl.innerHTML = GROUPS.map(([name, list]) => `<span class="v2-group"><b>${name}</b>${list.map((s) => `<button type="button" class="v2-chip" data-state="${s}" aria-pressed="${chosen.has(s)}" title="${STATES[s].title}" ${n[s] || chosen.has(s) ? '' : 'disabled'}>${icon(s)}${STATES[s].label}<span class="n">${n[s]}</span></button>`).join('')}</span>`).join('')
        + `<span class="v2-na">${icon('na')}Does not apply</span>`
        + (chosen.size ? '<button type="button" class="v2-clear" data-clear>Show all</button>' : '');
    }

    function drawGrid() {
      const spans = [];
      for (const p of cols) { const last = spans[spans.length - 1]; if (last && last.step === p.step) last.n += 1; else spans.push({ step: p.step, n: 1 }); }
      // The first column of each EDA-Step has a line on its left.
      const firsts = new Set(cols.filter((p, i) => i === 0 || cols[i - 1].step !== p.step).map((p) => p.id));
      const head = `<thead><tr class="steps"><th class="fcol"></th>${spans.map((s) => `<th colspan="${s.n}" title="${s.step}"><span class="sn">${s.step}</span></th>`).join('')}</tr>
        <tr class="probes"><th class="fcol"><span class="fk"><span>Field</span><span class="ftype">Type</span></span></th>${cols.map((p) => `<th class="${firsts.has(p.id) ? 'first' : ''}" data-col="${p.id}" title="${p.name} · ${p.step} · ${LEVEL[levelOf(p)]} for an ${R.type}"><span class="vt">${p.name}</span></th>`).join('')}</tr></thead>`;
      const rows = R.fields.filter((f) => !chosen.size || cols.some((p) => chosen.has(stateOf(p, f)))).map((f) => {
        const cells = cols.map((p) => {
          const s = stateOf(p, f);
          const g = groupOf(p, f);
          const shared = g && g.fields.length > 1 ? `, one result with ${g.fields.filter((x) => x !== f.name).join(', ')}` : '';
          const fade = chosen.size && !chosen.has(s) ? 'fade' : '';
          const label = s === 'na' ? `${p.name} does not apply to ${f.name}` : `${p.name} on ${f.name}: ${STATES[s].title}`;
          // A cell that applies is a link to its page; one that does not apply is no link.
          const cell = s === 'na'
            ? `<span class="cell na" title="${label}">${icon('na')}</span>`
            : `<a class="cell ${shared ? 'in-group' : ''}" href="${M.href(p, f)}" data-cell="${p.id}|${f.name}" aria-label="${label}${shared}" title="${label}${shared}">${icon(s)}</a>`;
          return `<td class="${firsts.has(p.id) ? 'first' : ''} ${fade}" data-col="${p.id}" data-field="${f.name}">${cell}</td>`;
        }).join('');
        return `<tr><th class="fcol" scope="row"><span class="fk"><span><code>${f.name}</code>${f.key ? '<i class="ph ph-key key" title="Key Field" aria-label="Key Field"></i>' : ''}</span><span class="ftype">${KIND[f.kind]}</span></span></th>${cells}</tr>`;
      });
      const none = `<tr><th class="fcol"></th><td class="v2-none" colspan="${cols.length}">No field has these states.</td></tr>`;
      grid.innerHTML = `${head}<tbody>${rows.length ? rows.join('') : none}</tbody>`;
    }

    function draw() { drawLegend(); drawGrid(); }

    legendEl.addEventListener('click', (e) => {
      const b = e.target.closest('[data-state]');
      if (b) { const s = b.dataset.state; if (chosen.has(s)) chosen.delete(s); else chosen.add(s); draw(); }
      if (e.target.closest('[data-clear]')) { chosen.clear(); draw(); }
    });

    // Hovering a cell lights up that cell and the name of its EDA-Probe; the other cells of the column stay white. A cell
    // of a group also lights up the other fields of that group, which share its result.
    const unlit = () => grid.querySelectorAll('.lit').forEach((el) => el.classList.remove('lit'));
    grid.addEventListener('pointerover', (e) => {
      const b = e.target.closest('[data-cell]');
      unlit();
      if (!b) return;
      const [pid, fname] = b.dataset.cell.split('|');
      const p = PROBES.find((x) => x.id === pid);
      const g = groupOf(p, R.fields.find((x) => x.name === fname));
      b.closest('td').classList.add('lit');
      grid.querySelector(`th[data-col="${p.id}"]`)?.classList.add('lit');
      if (g && g.fields.length > 1) {
        g.fields.forEach((name) => grid.querySelector(`td[data-col="${p.id}"][data-field="${name}"]`)?.classList.add('lit'));
      }
    });
    grid.addEventListener('pointerleave', unlit);

    draw();
    return M;
  }

  return { mount, model, RESOURCES, PROBES, STATES, LEVEL, KIND, icon };
})();
