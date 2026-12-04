// edaV2, the grid of the EDA of a Resource: a row per field, a column per EDA-Probe that applies, grouped by EDA-Step.
// Shared by edav2-overview.html and edav2-resource.html, with edav2-grid.css. Placeholder content only.
// EDAV2.mount(element, 'weekly' | 'leads') draws the filter on the EDA-Step, the legend, the grid and its foot into the
// element, and returns the Resource, the count of each state and a way to hear when it draws again.
window.EDAV2 = (() => {
  // The catalogue of EDA-Probes, per EDA-Step, with for each model type whether it is Must (M), Should (S), Could (C)
  // or not offered (-), in the order event, state, fact, dimension, aggregate, other; and the fields it applies to.
  const STEPS = ['Basis', 'Gaps', 'Weight', 'Correctness', 'Relations between fields'];
  const TYPES = ['event', 'state', 'fact', 'dimension', 'aggregate', 'other'];
  const isDate = (f) => f.kind === 'date';
  const isNum = (f) => f.kind === 'number';
  const isText = (f) => f.kind === 'text';
  const PROBES = [
    { id: 'grain', name: 'The Grain holds', step: 'Basis', level: 'MMMMMM', on: (f) => f.grain },
    { id: 'daterange', name: 'Date range', step: 'Basis', level: 'MMM-M-', on: isDate },
    { id: 'volume', name: 'Volume over time', step: 'Basis', level: 'MCM-M-', on: isDate },
    { id: 'settling', name: 'Settling between reruns', step: 'Basis', level: 'S-S-C-', on: (f) => isDate(f) || f.key },
    { id: 'changes', name: 'How often things change', step: 'Basis', level: '-C----', on: (f) => f.updated },
    { id: 'nulls', name: 'Nulls', step: 'Gaps', level: 'MMMMMM', on: () => true },
    { id: 'disguised', name: 'Disguised nulls', step: 'Gaps', level: 'MMMMMM', on: (f) => f.kind !== 'boolean' },
    { id: 'cluster', name: 'Where gaps cluster', step: 'Gaps', level: 'SSSCSC', on: () => true },
    { id: 'numbers', name: 'Distribution of numbers', step: 'Weight', level: 'MMMMMM', on: isNum },
    { id: 'categories', name: 'Distribution of categories', step: 'Weight', level: 'MMMMMM', on: isText },
    { id: 'share', name: 'Share per segment', step: 'Weight', level: 'SSSSSC', on: isText },
    { id: 'outliers', name: 'Outliers', step: 'Weight', level: 'SSSCSC', on: isNum },
    { id: 'mode', name: 'The mode', step: 'Weight', level: 'SSSSSS', on: (f) => isText(f) || isNum(f) },
    { id: 'spread', name: 'Spread', step: 'Weight', level: 'SSMSMS', on: isNum },
    { id: 'impossible', name: 'Impossible values', step: 'Correctness', level: 'MMMMMM', on: () => true },
    { id: 'astext', name: 'Numbers or dates as text', step: 'Correctness', level: 'SSSSSS', on: (f) => f.kind === 'text' || f.kind === 'id' },
    { id: 'variants', name: 'Variants of a category', step: 'Correctness', level: 'SSSMCS', on: isText },
    { id: 'relationships', name: 'Relationships hold', step: 'Correctness', level: 'MMMMMM', on: (f) => f.mapped },
    { id: 'datesorder', name: 'Dates in order', step: 'Correctness', level: '-M----', on: (f) => f.created || f.updated },
    { id: 'addsup', name: 'Adds up to its source', step: 'Correctness', level: '----S-', on: isNum },
    { id: 'derived', name: 'Derived values agree', step: 'Relations between fields', level: 'CCCCCC', on: isNum },
    { id: 'differences', name: 'Differences between segments', step: 'Relations between fields', level: 'SCSCSC', on: isNum },
    { id: 'correlations', name: 'Correlations', step: 'Relations between fields', level: 'CCCCCC', on: isNum },
    { id: 'chance', name: 'Chance per segment', step: 'Relations between fields', level: 'CCCCCC', on: (f) => f.kind === 'boolean' },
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
    notrun: { icon: 'ph ph-hourglass-medium', label: 'Not run', title: 'Applied, not run yet' },
    na: { icon: 'ph-fill ph-dot-outline', label: 'Does not apply', title: 'Does not apply to this field' },
  };
  const GROUPS = [['Needs you', ['needed', 'toread', 'problem']], ['Fine', ['nothing', 'expected', 'known']], ['Not done yet', ['open', 'notrun']]];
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
        loaded_at: { daterange: 'nothing', volume: 'known' },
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

  // A toast says what a click would open: the page of a cell is not drawn yet.
  function toastEl() {
    let el = document.querySelector('.v2-toast');
    if (!el) {
      el = document.createElement('div');
      el.className = 'v2-toast';
      el.setAttribute('role', 'status');
      el.setAttribute('aria-live', 'polite');
      el.hidden = true;
      document.body.append(el);
    }
    return el;
  }

  function mount(root, which) {
    const R = RESOURCES[which] || RESOURCES.weekly;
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
    const COLUMNS = PROBES.filter((p) => R.fields.some((f) => applies(p, f)));
    let step = 'all';
    const chosen = new Set();
    const shown = () => COLUMNS.filter((p) => step === 'all' || p.step === step);

    // The count of a state over the columns given: a group counts once, as one result.
    function counts(cols) {
      const n = Object.fromEntries(Object.keys(STATES).map((k) => [k, 0]));
      const seen = new Set();
      for (const p of cols) for (const f of R.fields) {
        const s = stateOf(p, f);
        if (s === 'na') continue;
        const g = groupOf(p, f);
        if (g) { if (seen.has(g)) continue; seen.add(g); }
        n[s] += 1;
      }
      return n;
    }

    root.innerHTML = `<div class="v2-bar">
        <span class="lbl">Step</span><div class="v2-steps" data-v2="steps" role="group" aria-label="Show the columns of one EDA-Step"></div>
        <span class="lbl">States</span><div class="v2-legend" data-v2="legend" role="group" aria-label="The states, each a filter"></div>
      </div>
      <div class="v2-wrap" data-v2="wrap"><table class="v2-grid" data-v2="grid"></table></div>
      <div class="v2-foot"><span><span class="dot"></span>A dot in the corner of a cell: one result shared with other fields; hover it to see them.</span><span>Click a cell to open it.</span></div>`;
    const stepsEl = root.querySelector('[data-v2=steps]');
    const legendEl = root.querySelector('[data-v2=legend]');
    const grid = root.querySelector('[data-v2=grid]');
    const listeners = [];

    function drawBar() {
      const steps = ['all', ...STEPS.filter((s) => COLUMNS.some((p) => p.step === s))];
      stepsEl.innerHTML = steps.map((s) => `<button type="button" class="seg ${s === step ? 'on' : ''}" data-step="${s}" aria-pressed="${s === step}">${s === 'all' ? 'All' : s}</button>`).join('');
      const n = counts(shown());
      legendEl.innerHTML = GROUPS.map(([name, list]) => `<span class="v2-group"><b>${name}</b>${list.map((s) => `<button type="button" class="v2-chip" data-state="${s}" aria-pressed="${chosen.has(s)}" title="${STATES[s].title}" ${n[s] || chosen.has(s) ? '' : 'disabled'}>${icon(s)}${STATES[s].label}<span class="n">${n[s]}</span></button>`).join('')}</span>`).join('')
        + `<span class="v2-na">${icon('na')}Does not apply</span>`
        + (chosen.size ? '<button type="button" class="v2-clear" data-clear>Show all</button>' : '');
    }

    function drawGrid() {
      const cols = shown();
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
          const btn = s === 'na'
            ? `<span class="cell na" title="${label}">${icon('na')}</span>`
            : `<button type="button" class="cell t-${s} ${shared ? 'in-group' : ''}" data-cell="${p.id}|${f.name}" aria-label="${label}${shared}" title="${label}${shared}">${icon(s)}</button>`;
          return `<td class="${firsts.has(p.id) ? 'first' : ''} ${fade}" data-col="${p.id}" data-field="${f.name}">${btn}</td>`;
        }).join('');
        return `<tr><th class="fcol" scope="row"><span class="fk"><span><code>${f.name}</code>${f.key ? '<i class="ph ph-key key" title="Key Field" aria-label="Key Field"></i>' : ''}</span><span class="ftype">${KIND[f.kind]}</span></span></th>${cells}</tr>`;
      });
      const none = `<tr><th class="fcol"></th><td class="v2-none" colspan="${cols.length}">No field has these states in these columns.</td></tr>`;
      grid.innerHTML = `${head}<tbody>${rows.length ? rows.join('') : none}</tbody>`;
    }

    function draw() { drawBar(); drawGrid(); listeners.forEach((fn) => fn()); }

    stepsEl.addEventListener('click', (e) => {
      const b = e.target.closest('[data-step]');
      if (b) { step = b.dataset.step; draw(); }
    });
    legendEl.addEventListener('click', (e) => {
      const b = e.target.closest('[data-state]');
      if (b) { const s = b.dataset.state; if (chosen.has(s)) chosen.delete(s); else chosen.add(s); draw(); }
      if (e.target.closest('[data-clear]')) { chosen.clear(); draw(); }
    });

    // Hovering a cell lights up that cell and the name of its EDA-Probe; the other cells of the column stay white. A cell
    // of a group also lights up the other fields of that group, which share its result.
    const unlit = () => grid.querySelectorAll('.lit').forEach((el) => el.classList.remove('lit'));
    const at = (b) => {
      const [pid, fname] = b.dataset.cell.split('|');
      const p = PROBES.find((x) => x.id === pid);
      const f = R.fields.find((x) => x.name === fname);
      return { p, f, s: stateOf(p, f), g: groupOf(p, f) };
    };
    grid.addEventListener('pointerover', (e) => {
      const b = e.target.closest('[data-cell]');
      unlit();
      if (!b) return;
      const { p, g } = at(b);
      b.closest('td').classList.add('lit');
      grid.querySelector(`th[data-col="${p.id}"]`)?.classList.add('lit');
      if (g && g.fields.length > 1) {
        g.fields.forEach((name) => grid.querySelector(`td[data-col="${p.id}"][data-field="${name}"]`)?.classList.add('lit'));
      }
    });
    grid.addEventListener('pointerleave', unlit);

    // A click opens the page of the cell; that page is not drawn yet, so here a click only says what comes.
    const toast = toastEl();
    let hide;
    grid.addEventListener('click', (e) => {
      const b = e.target.closest('[data-cell]');
      if (!b) return;
      const { p, f, s, g } = at(b);
      const shared = g && g.fields.length > 1 ? `, one result with ${g.fields.filter((x) => x !== f.name).map((x) => `<code>${x}</code>`).join(', ')}` : '';
      toast.innerHTML = s === 'open' || s === 'needed'
        ? `<b>${p.name}</b> on <code>${f.name}</code>: here opens its page, with what the EDA-Probe is, its settings for this field and Apply and run. Not drawn yet.`
        : `<b>${p.name}</b> on <code>${f.name}</code>${shared}: here opens its page, with its result and the reading. Not drawn yet.`;
      toast.hidden = false;
      clearTimeout(hide);
      hide = setTimeout(() => { toast.hidden = true; }, 4200);
    });

    draw();
    return { R, columns: COLUMNS, counts: () => counts(COLUMNS), onDraw: (fn) => { listeners.push(fn); fn(); } };
  }

  return { mount, RESOURCES };
})();
