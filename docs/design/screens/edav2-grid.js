// edaV2, the EDA of a Resource: its data, and the grid of it, a row per field and a column per EDA-Probe that applies,
// grouped by EDA-Step. Used by edav2-resource.html, with edav2-grid.css; edav2-cell.js draws the page of one cell.
// Placeholder content only.
// EDAV2.model('weekly' | 'leads') gives a Resource with what applies where and the state of each cell.
// EDAV2.mount(element, 'weekly' | 'leads') draws the legend and the grid into the element, and returns the Resource and
// the count of each state.
window.EDAV2 = (() => {
  // The catalogue of EDA-Probes, per EDA-Step, with for each model type whether it is Must (M), Should (S), Could (C)
  // or not offered (-), in the order event, state, fact, dimension, aggregate, other; and the fields it applies to.
  // Where gaps cluster is gone: Nulls shows where the empty rows of a field gather (DEC-ED-95).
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
      about: 'How many rows leave the field empty, and what those rows have in common: a source, a period, a product.' },
    { id: 'disguised', name: 'Disguised nulls', step: 'Gaps', level: 'MMMMMM', on: (f) => f.kind !== 'boolean',
      about: 'Values that look filled but stand for nothing, such as unknown, n/a, 0 or an empty text.' },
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

  // The states of a cell, in the three groups of the legend; does not apply is no filter. Since DEC-ED-78 the result of
  // an EDA-Probe on a field is the Notes written on it: a cell that ran takes the state of its strongest Note in force,
  // an Issue, then a Gap, then an Observation; without one it is To read, or Seen once looked at. The icons of the
  // Notes are those of their chip (OP-UX-156); Needed and To read changed icon so that they do not look like a Gap or
  // an Observation.
  const STATES = {
    needed: { icon: 'ph ph-plus-circle', label: 'Needed', title: 'Not applied, needed for 4 · Explored' },
    toread: { icon: 'ph-fill ph-circle', label: 'To read', title: 'Ran, not looked at yet' },
    iss: { icon: 'ph-fill ph-warning', label: 'Issue', title: 'An Issue in force, written on its result' },
    gap: { icon: 'ph ph-circle-dashed', label: 'Gap', title: 'A Gap in force, written on its result' },
    obs: { icon: 'ph-fill ph-eye', label: 'Observation', title: 'An Observation, written on its result' },
    seen: { icon: 'ph-fill ph-check-circle', label: 'Seen', title: 'Looked at, and fine without a Note' },
    nothing: { icon: 'ph ph-check', label: 'Nothing found', title: 'Ran, nothing found: Data Hub\'s check, no reading needed' },
    open: { icon: 'ph ph-circle', label: 'Not applied', title: 'Not applied' },
    changed: { icon: 'ph ph-arrow-clockwise', label: 'Changed since its run', title: 'Its settings changed since it ran on this field: run it again' },
    notrun: { icon: 'ph ph-hourglass-medium', label: 'Not run', title: 'Applied, not run yet' },
    na: { icon: 'ph-fill ph-dot-outline', label: 'Does not apply', title: 'Does not apply to this field' },
  };
  // An open Issue needs you, as A problem did; a Gap and an Observation are written down, as Known was.
  const GROUPS = [['Needs you', ['needed', 'toread', 'iss']], ['Done', ['gap', 'obs', 'seen', 'nothing']], ['Not done yet', ['open', 'changed', 'notrun']]];
  const NOTE_STATES = ['iss', 'gap', 'obs'];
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
      // A cell holds how far it got: needed, open, notrun, changed, or once it ran, toread, seen or nothing. Its Notes
      // in force decide what it shows once it ran.
      cells: {
        week_start: { daterange: 'seen', volume: 'seen', nulls: 'seen', disguised: 'nothing', impossible: 'nothing' },
        loaded_at: { daterange: 'nothing' },
        lead_source: { nulls: 'seen', disguised: 'toread', categories: 'seen', impossible: 'needed', relationships: 'seen' },
        office_id: { nulls: 'notrun', disguised: 'changed', relationships: 'seen' },
        lead_count: { nulls: 'nothing', disguised: 'nothing', numbers: 'seen', impossible: 'seen', spread: 'needed' },
        unique_applicants: { numbers: 'seen' },
      },
      groups: [{ probe: 'grain', fields: ['week_start', 'lead_source'], state: 'seen' }],
      // The Notes of the Resource (DEC-RC-37 to DEC-RC-42); those from an EDA-Probe on a field colour its cell.
      notes: [
        { n: 232, type: 'iss', status: 'open', title: 'The 412 leads of partner in the week of 13 Oct 2025 are loaded twice',
          where: [{ field: 'week_start', op: 'eq', values: ['2025-10-13'] }, { field: 'lead_source', op: 'eq', values: ['partner'] }], about: ['lead_count'],
          origin: { kind: 'eda', probe: 'numbers', field: 'lead_count' }, by: 'An Claes', at: '2026-11-25' },
        { n: 231, type: 'obs', title: 'A few sources bring most of the leads: the mean says little about a week',
          where: [], about: ['lead_count'], origin: { kind: 'eda', probe: 'numbers', field: 'lead_count' }, by: 'An Claes', at: '2026-11-25' },
        { n: 230, type: 'obs', title: 'An applicant counts once a week: over several weeks, the same applicant counts again',
          where: [], about: ['unique_applicants'], origin: { kind: 'eda', probe: 'numbers', field: 'unique_applicants' }, by: 'An Claes', at: '2026-11-25' },
        { n: 229, type: 'gap', status: 'open', title: 'Eleven offices closed in 2024 have no row in Offices',
          where: [{ field: 'week_start', op: 'le', values: ['2024-12-30'] }], about: ['office_id'], origin: { kind: 'eda', probe: 'relationships', field: 'office_id' }, by: 'An Claes', at: '2026-11-24' },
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
          where: [{ field: 'week_start', op: 'eq', values: ['2025-12-22'] }], about: [], origin: { kind: 'eda', probe: 'volume', field: 'week_start' }, by: 'Karel Leys', at: '2025-12-23' },
      ],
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
        created_at: { daterange: 'seen', volume: 'toread', nulls: 'nothing', disguised: 'nothing', impossible: 'seen', settling: 'notrun' },
        updated_at: { daterange: 'nothing' },
        lead_source: { nulls: 'nothing', disguised: 'seen', categories: 'seen', impossible: 'nothing', variants: 'toread', relationships: 'seen' },
        office_id: { relationships: 'seen' },
        applicant_id: { relationships: 'seen' },
        property_type: { nulls: 'seen', disguised: 'nothing', categories: 'nothing' },
        status: { nulls: 'nothing', categories: 'seen', impossible: 'nothing' },
        asking_price: { nulls: 'toread', disguised: 'nothing', numbers: 'seen', outliers: 'seen', spread: 'nothing', impossible: 'seen' },
        loan_amount: { nulls: 'nothing', disguised: 'nothing', impossible: 'seen' },
        surface_m2: { numbers: 'toread' },
      },
      groups: [
        { probe: 'grain', fields: ['lead_id'], state: 'seen' },
        { probe: 'correlations', fields: ['asking_price', 'loan_amount', 'surface_m2'], state: 'seen' },
      ],
      notes: [
        { n: 236, type: 'obs', title: 'The autumn campaign of the bank partners doubled the leads for five days',
          where: [{ field: 'created_at', op: 'between', values: ['2026-10-26', '2026-10-30'] }], about: [], origin: { kind: 'eda', probe: 'volume', field: 'created_at' }, by: 'Dirk Vos', at: '2026-11-03' },
        { n: 235, type: 'gap', status: 'open', title: 'The partner feed was paused for a day',
          where: [{ field: 'created_at', op: 'eq', values: ['2026-06-06'] }], about: [], origin: { kind: 'eda', probe: 'volume', field: 'created_at' }, by: 'Dirk Vos', at: '2026-06-08' },
        { n: 234, type: 'iss', status: 'open', title: 'Twelve leads of March 2026 have a negative asking price',
          where: [{ field: 'created_at', op: 'between', values: ['2026-03-01', '2026-03-31'] }, { field: 'asking_price', op: 'lt', values: ['0'] }], about: ['asking_price'],
          origin: { kind: 'eda', probe: 'impossible', field: 'asking_price' }, by: 'Dirk Vos', at: '2026-12-03' },
        { n: 233, type: 'iss', status: 'open', title: '312 leads point at an applicant that is not in Applicants',
          where: [{ field: 'created_at', op: 'between', values: ['2026-06-01', '2026-06-30'] }], about: ['applicant_id'],
          origin: { kind: 'eda', probe: 'relationships', field: 'applicant_id' }, by: 'Dirk Vos', at: '2026-12-03' },
        { n: 228, type: 'obs', title: 'loan_amount follows asking_price closely: one of them says the other',
          where: [], about: ['loan_amount', 'asking_price'], origin: { kind: 'eda', probe: 'correlations', field: 'loan_amount' }, by: 'Dirk Vos', at: '2026-12-03' },
        { n: 227, type: 'obs', title: 'Asking prices above 5 million are real: castles and estates',
          where: [{ field: 'asking_price', op: 'ge', values: ['5000000'] }], about: ['asking_price'], origin: { kind: 'eda', probe: 'outliers', field: 'asking_price' }, by: 'Dirk Vos', at: '2026-12-03' },
        { n: 226, type: 'obs', title: 'The source other stands for leads entered by hand without a source',
          where: [{ field: 'lead_source', op: 'eq', values: ['other'] }], about: ['lead_source'], origin: { kind: 'eda', probe: 'disguised', field: 'lead_source' }, by: 'Dirk Vos', at: '2026-12-02' },
        { n: 224, type: 'gap', status: 'open', title: 'Leads of the app before 2025 have no office',
          where: [{ field: 'created_at', op: 'le', values: ['2024-12-31'] }, { field: 'lead_source', op: 'eq', values: ['app'] }], about: ['office_id'],
          origin: { kind: 'eda', probe: 'relationships', field: 'office_id' }, by: 'Dirk Vos', at: '2026-12-02' },
        { n: 205, type: 'gap', status: 'open', title: 'loan_amount is empty for leads of the partner feed',
          where: [{ field: 'lead_source', op: 'eq', values: ['partner'] }], about: ['loan_amount'], origin: { kind: 'web' }, by: 'Dirk Vos', at: '2026-11-12' },
      ],
    },
  };

  // Prototype: &notes=nulls gives Credit leads two Notes written from Nulls on asking_price, each holding on one value of
  // a Key Field, to show their sign on the tiles of its treemap (DEC-ED-113). The Gap makes that cell a Gap.
  if (new URLSearchParams(location.search).get('notes') === 'nulls') {
    RESOURCES.leads.notes.unshift(
      { n: 238, type: 'obs', title: 'Leads without a property type are entered by hand, mostly without an asking price',
        where: [{ field: 'property_type', op: 'isNull', values: [] }], about: ['asking_price'], origin: { kind: 'eda', probe: 'nulls', field: 'asking_price' }, by: 'Dirk Vos', at: '2026-12-05' },
      { n: 237, type: 'gap', status: 'open', title: 'The app does not ask for the asking price',
        where: [{ field: 'lead_source', op: 'eq', values: ['app'] }], about: ['asking_price'], origin: { kind: 'eda', probe: 'nulls', field: 'asking_price' }, by: 'Dirk Vos', at: '2026-12-05' },
    );
  }

  // A Resource with what applies where: the level of an EDA-Probe for its model type, the group a cell is part of, and
  // the state of each cell.
  function model(which) {
    const key = RESOURCES[which] ? which : 'weekly';
    const R = RESOURCES[key];
    const levelOf = (p) => p.level[TYPES.indexOf(R.type)];
    const groupOf = (p, f) => R.groups.find((g) => g.probe === p.id && g.fields.includes(f.name));
    const applies = (p, f) => levelOf(p) !== '-' && p.on(f);
    // The Notes in force written on a cell: from this EDA-Probe on this field, or on any field of its group; the
    // strongest first, an Issue, then a Gap, then an Observation (DEC-ED-78).
    const inForce = (n) => n.type === 'obs' || n.status === 'open' || n.status === 'wontfix';
    const RANK = { iss: 0, gap: 1, obs: 2 };
    function notesOf(p, f) {
      const g = groupOf(p, f);
      const on = g ? g.fields : [f.name];
      return (R.notes || []).filter((n) => inForce(n) && n.origin.kind === 'eda' && n.origin.probe === p.id && on.includes(n.origin.field))
        .sort((a, b) => RANK[a.type] - RANK[b.type]);
    }
    // How far the cell got; once it ran, its strongest Note in force decides what it shows.
    function runOf(p, f) {
      const g = groupOf(p, f);
      if (g) return g.state;
      const s = (R.cells[f.name] || {})[p.id];
      if (s) return s;
      return levelOf(p) === 'M' && (f.key || f.grain) ? 'needed' : 'open';
    }
    function stateOf(p, f) {
      if (!applies(p, f)) return 'na';
      const s = runOf(p, f);
      if (!['toread', 'seen', 'nothing', 'changed'].includes(s)) return s;
      const notes = notesOf(p, f);
      return notes.length ? notes[0].type : s;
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
    return { key, R, levelOf, groupOf, applies, stateOf, runOf, notesOf, columns, counts, href };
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
          const notes = NOTE_STATES.includes(s) ? M.notesOf(p, f) : [];
          const codes = notes.length ? ` (${notes.map((n) => `${{ iss: 'ISS', gap: 'GAP', obs: 'OBS' }[n.type]}-${n.n}`).join(', ')})` : '';
          const label = s === 'na' ? `${p.name} does not apply to ${f.name}` : `${p.name} on ${f.name}: ${STATES[s].title}${codes}`;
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

  return { mount, model, RESOURCES, PROBES, STATES, NOTE_STATES, LEVEL, KIND, icon };
})();
