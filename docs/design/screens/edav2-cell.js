// edaV2, the page of one cell: one EDA-Probe on one field of a Resource, opened from its cell in the grid of the EDA tab.
// Used by edav2-resource.html (?cell=probe.field), with edav2-cell.css and the data of edav2-grid.js.
// Placeholder content only. EDAV2.cell(element, 'weekly' | 'leads', 'probe.field') draws it into the element.
(() => {
  const { model, PROBES, STATES, NOTE_STATES, LEVEL, icon, drawing } = window.EDAV2;

  // Who works on the EDA of each Resource, and when; what one run of an EDA-Probe on a field reads.
  const WHO = { weekly: 'An Claes', leads: 'Dirk Vos' };
  const READS = { weekly: '4 MB', leads: '36 MB' };
  const ROWS = { weekly: '9,840', leads: '41,866' };

  // The settings of an EDA-Probe on one field. A select, values as chips, boxes to tick, or the fields of a group.
  const MATCHED = { lead_source: 'Lead sources', office_id: 'Offices', applicant_id: 'Applicants', postal_code: 'Postal codes' };
  function settingsOf(p, f, R, which) {
    // Nulls groups the empty rows of the field by every other Key Field, each ticked by default (DEC-ED-101); the field
    // is never one of its own Key Fields. Whether it is a setting of each field is OP-ED-57.
    const keys = p.id === 'nulls' ? window.EDAV2.nulls.keysOf(which, f.name) : [];
    const texts = R.fields.filter((x) => x.kind === 'text' && x.name !== f.name).map((x) => x.name);
    const segment = (label) => ({ label, type: 'select', options: ['None', ...texts], value: 'None' });
    const dates = R.fields.filter((x) => x.kind === 'date' && x.name !== f.name).map((x) => x.name);
    return ({
      grain: [{ label: 'Fields of the Grain', type: 'fields', note: 'The Grain is the Resource\'s own: it changes in Edit Grain and relations.' }],
      // Date range has one setting, at the head of its chart of the last 8 weeks, its default following the step the date
      // takes (DEC-ED-90): the form only says where it is.
      daterange: [{ label: 'Behind when older than', type: 'elsewhere', note: 'At the head of the chart of the last 8 weeks, beside its verdict. Its default follows the step the date takes: two days for a day, two weeks for a week, two months for a month.' }],
      // Volume over time has no settings: it counts the rows per day of the date (DEC-ED-81).
      volume: [],
      settling: [{ label: 'Compare with the run of', type: 'select', options: ['yesterday', 'a week ago'], value: 'yesterday' }],
      disguised: [{ label: 'Values that stand for nothing', type: 'chips', values: ['unknown', 'n/a', '-', '(empty text)'], add: 'Add a value' }],
      nulls: keys.length ? [{ label: 'Group the empty rows by', type: 'checks', code: true, options: keys, note: 'Every Key Field by default; one left out leaves the treemap and the table.' }] : [],
      numbers: [{ label: 'Bins', type: 'select', options: ['Automatic', 'A width of 10', 'A width of 50'], value: 'Automatic' }, segment('Per segment')],
      categories: [{ label: 'Show', type: 'select', options: ['The 20 most frequent values', 'The 50 most frequent values', 'Every value'], value: 'The 20 most frequent values' }],
      share: [segment('Per segment')],
      outliers: [{ label: 'Far from the rest when', type: 'select', options: ['beyond 1.5 × the middle half', 'beyond 3 standard deviations'], value: 'beyond 1.5 × the middle half' }],
      spread: [{ label: 'Measures', type: 'checks', options: [['Standard deviation', true], ['Range of the middle half', true], ['Spread against the mean', true]] }, segment('Per segment')],
      impossible: [{ label: 'Rules', type: 'chips', values: f.kind === 'number' ? [`${f.name} < 0`] : [], add: 'Add a rule', empty: 'No rule yet' }],
      variants: [{ label: 'Count as the same when they differ in', type: 'select', options: ['case and spaces', 'case, spaces and accents'], value: 'case and spaces' }],
      relationships: [{ label: 'Matched against', type: 'select', options: [MATCHED[f.name] || 'Choose a Resource', 'Choose another Resource'], value: MATCHED[f.name] || 'Choose a Resource' }],
      datesorder: [{ label: 'Comes after', type: 'select', options: dates.length ? dates : ['Choose a date'], value: dates[0] || 'Choose a date' }],
      addsup: [{ label: 'Adds up to', type: 'select', options: ['Choose a table and its field'], value: 'Choose a table and its field' }],
      derived: [{ label: 'Computed as', type: 'text', placeholder: 'such as loan_amount / asking_price' }],
      differences: [segment('Between the segments of')],
      correlations: [{ label: 'Fields in it', type: 'fields', add: 'Add a field' }, { label: 'Method', type: 'select', options: ['on the values (Pearson)', 'on their order (Spearman)'], value: 'on the values (Pearson)' }],
      chance: [segment('Per segment')],
    })[p.id] || [];
  }

  // The results drawn for this draft; every other cell shows the place of its result.
  const RESULTS = {
    'weekly|numbers|lead_count': {
      ran: 'Ran today at 06:40', chart: 'hist',
      numbers: [['Rows', '9,840'], ['Empty', '0'], ['Smallest', '1'], ['Median', '6'], ['Mean', '22.4'], ['95th percentile', '96'], ['Largest', '412']],
      says: 'Most weeks a source brings a handful of leads, and a few bring hundreds: the mean, 22.4, lies far above the median, 6.',
    },
    // Volume over time: its sentence, its chart, its common numbers and its strange cases come from edav2-volume.js. On
    // a date whose rows come once a week, its result waits for a decision (OP-ED-50).
    'leads|volume|created_at': { ran: 'Ran today at 06:40', chart: 'volume' },
    // Date range: its sentence, its dates, its step and its last 8 weeks come from edav2-daterange.js (DEC-ED-87 to
    // DEC-ED-92); drawn on created_at of Credit leads, up to date, and on week_start of Weekly lead volume, behind.
    'leads|daterange|created_at': { ran: 'Ran today at 06:40', chart: 'daterange' },
    'weekly|daterange|week_start': { ran: 'Ran today at 06:40', chart: 'daterange', on: '5 Dec 2026' },
    'leads|daterange|updated_at': { generic: true, elsewhere: 'In this prototype Date range is drawn on created_at of Credit leads and on week_start of Weekly lead volume; on updated_at it is the same, with its own dates.' },
    'weekly|daterange|loaded_at': { generic: true, elsewhere: 'In this prototype Date range is drawn on created_at of Credit leads and on week_start of Weekly lead volume; on loaded_at it is the same, with its own dates.' },
    'weekly|volume|week_start': { ran: 'Ran on 2 Dec 2026', generic: true, on: '2 Dec 2026',
      waits: 'week_start holds Mondays only: its rows come once a week, so counted per day six days in seven would look strange. Its result waits for a decision on such a date.' },
    'weekly|volume|loaded_at': { generic: true,
      waits: 'loaded_at is set once a week, when the week is loaded: its rows come once a week, so counted per day six days in seven would look strange. Its result waits for a decision on such a date.' },
    'weekly|spread|lead_count': {
      ran: 'Ran just now', chart: 'box',
      numbers: [['Standard deviation', '41.8'], ['Middle half', '2 to 21'], ['Spread against the mean', '1.87']],
      says: 'The values lie far apart: the standard deviation, 41.8, is almost twice the mean, and the middle half runs from 2 to 21 only.',
    },
    // Nulls: its sentence, its treemap of the empty rows and its table Per Key Field come from edav2-nulls.js (DEC-ED-95 to
    // DEC-ED-105); drawn on asking_price of Credit leads, and on created_at with &case=role. A field never empty, such as
    // lead_count, shows only the sentence.
    'leads|nulls|asking_price': { ran: 'Ran today at 06:40', chart: 'nulls' },
    'leads|nulls|created_at': { ran: 'Ran today at 06:40', chart: 'nulls' },
    'weekly|nulls|lead_count': { ran: 'Ran today at 06:40', chart: 'nulls' },
    'weekly|grain': {
      ran: 'Ran on 22 Nov 2026', chart: 'grain',
      numbers: [['Combinations', '9,840'], ['On one row', '9,840'], ['On two rows or more', '0']],
      says: 'Every week and lead source has exactly one row.',
      on: '22 Nov 2026',
    },
    'leads|correlations': {
      ran: 'Ran on 3 Dec 2026', chart: 'matrix',
      numbers: [['Rows', '41,866'], ['With all three filled', '31,904'], ['Strongest', 'asking_price and loan_amount, 0.82'], ['Weakest', 'loan_amount and surface_m2, 0.48']],
      says: 'asking_price and loan_amount move closely together, 0.82; surface_m2 follows them less.',
    },
  };
  // Nulls on another field: never empty, it says so; with empty rows, where it is drawn instead.
  const nullsOf = (key, f) => (window.EDAV2.nulls.has(key, f.name) ? { ran: 'Ran today at 06:40', chart: 'nulls' }
    : { generic: true, elsewhere: `In this prototype Nulls is drawn on asking_price of Credit leads; on ${f.name} it is the same, with its own empty rows.` });
  const resultOf = (key, p, f) => RESULTS[`${key}|${p.id}|${f.name}`] || RESULTS[`${key}|${p.id}`] || (p.id === 'nulls' ? nullsOf(key, f) : undefined);

  // The pictures of the results not designed in ECharts yet: illustrations, which give way to real charts once each
  // is designed (DEC-UX-417).
  const CHARTS = {
    hist() {
      const bins = [['1', 2140], ['2–5', 2610], ['6–10', 1520], ['11–25', 1380], ['26–50', 940], ['51–100', 730], ['101–250', 420], ['251+', 100]];
      const w = 44; const max = 2610;
      const bars = bins.map(([l, n], i) => { const h = Math.round((n / max) * 110); return `<rect x="${i * w + 6}" y="${126 - h}" width="${w - 10}" height="${h}" rx="3" class="c2-bar"/><text x="${i * w + w / 2 + 1}" y="142" class="c2-ax">${l}</text>`; }).join('');
      return `<svg viewBox="0 0 352 168" class="c2-svg" role="img" aria-label="The rows per bin of lead_count: most between 1 and 10, a long tail up to 412">${bars}
        <line x1="${2 * w + w / 2}" y1="8" x2="${2 * w + w / 2}" y2="126" class="c2-mark"/><text x="${2 * w + w / 2 + 4}" y="14" class="c2-lab">median 6</text>
        <line x1="${3 * w + w / 2 + 4}" y1="30" x2="${3 * w + w / 2 + 4}" y2="126" class="c2-mark dash"/><text x="${3 * w + w / 2 + 8}" y="36" class="c2-lab">mean 22.4</text>
        <text x="0" y="162" class="c2-ax start">leads a week, per source</text></svg>`;
    },
    box() {
      const x = (v) => 10 + (Math.log10(v) / Math.log10(412)) * 320;
      return `<svg viewBox="0 0 340 168" class="c2-svg" role="img" aria-label="The spread of lead_count: the middle half from 2 to 21, the median 6, up to 412">
        <line x1="${x(1)}" y1="70" x2="${x(96)}" y2="70" class="c2-mark"/>
        <rect x="${x(2)}" y="48" width="${x(21) - x(2)}" height="44" rx="4" class="c2-bar soft"/>
        <line x1="${x(6)}" y1="44" x2="${x(6)}" y2="96" class="c2-mark strong"/>
        ${[130, 160, 210, 290, 412].map((v) => `<circle cx="${x(v)}" cy="70" r="3" class="c2-dot"/>`).join('')}
        ${[[1, '1'], [2, '2'], [6, '6'], [21, '21'], [96, '96'], [412, '412']].map(([v, l]) => `<text x="${x(v)}" y="118" class="c2-ax">${l}</text>`).join('')}
        <text x="${x(6)}" y="36" class="c2-lab mid">median</text><text x="${x(21) + 6}" y="56" class="c2-lab">middle half</text>
        <text x="0" y="162" class="c2-ax start">leads a week, per source, on a log scale</text></svg>`;
    },
    // The bar of Nulls, filled against empty, gave way to the treemap of its empty rows, edav2-nulls.js (DEC-ED-95).
    grain() {
      return `<svg viewBox="0 0 340 168" class="c2-svg" role="img" aria-label="Every combination of the Grain is on one row">
        <rect x="0" y="40" width="330" height="26" rx="6" class="c2-bar"/><text x="0" y="84" class="c2-ax start">on one row, 9,840</text>
        <rect x="0" y="104" width="4" height="26" rx="2" class="c2-bar soft"/><text x="0" y="148" class="c2-ax start">on two rows or more, 0</text></svg>`;
    },
    matrix() {
      const f = ['asking_price', 'loan_amount', 'surface_m2'];
      const r = { '1,0': 0.82, '2,0': 0.61, '2,1': 0.48 };
      const s = 52; const ox = 96; const oy = 8;
      let cells = '';
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
        if (j > i) continue;
        const v = i === j ? 1 : r[`${i},${j}`];
        cells += `<rect x="${ox + j * s}" y="${oy + i * s}" width="${s - 4}" height="${s - 4}" rx="5" class="c2-heat" style="opacity:${i === j ? 0.12 : 0.2 + v * 0.8}"/><text x="${ox + j * s + (s - 4) / 2}" y="${oy + i * s + s / 2 + 2}" class="c2-num ${v > 0.6 && i !== j ? 'on' : ''}">${i === j ? '' : v.toFixed(2)}</text>`;
      }
      const rows = f.map((n, i) => `<text x="${ox - 8}" y="${oy + i * s + s / 2 + 2}" class="c2-ax end">${n}</text>`).join('');
      const colsL = f.map((n, j) => `<text x="${ox + j * s + (s - 4) / 2}" y="${oy + 3 * s + 10}" class="c2-ax">${n.split('_')[0]}</text>`).join('');
      return `<svg viewBox="0 0 340 178" class="c2-svg" role="img" aria-label="Correlations: asking_price and loan_amount 0.82, asking_price and surface_m2 0.61, loan_amount and surface_m2 0.48">${cells}${rows}${colsL}</svg>`;
    },
  };

  // The introduction of each EDA-Probe, as in the current EDA: why it matters, what it does and what you get from it;
  // its drawing is the table of edav2-draw.js.
  const INTRO = {
    grain: ['If a row is not one thing, every count and sum over the table doubles up where it repeats, and nobody sees it in a total.', 'It counts the combinations of the fields of the Grain, and how many of them stand on more than one row.', 'Whether one row is one thing: how many combinations repeat, and on how many rows.'],
    daterange: ['A table that stopped three weeks ago looks just like one loaded this morning: every report on it shows a calm last month. And the months before Reliable Since look as solid as the rest.', 'It finds the first and the last value of the date, counts the rows before and from Reliable Since, finds the step the date takes, a day or a week, and sets its last value against today.', 'Whether the date is still loaded, since when it can be trusted and what step it takes, with its last 8 weeks.'],
    volume: ['A day without rows is almost always a break: tracking that stopped, a load that failed. It looks like a calm day, and every trend over it is wrong; a day far busier than the days around it may count something twice.', 'It counts the rows per day of the date, from its first day to today, and finds the days and periods that fall outside the 28 days around them.', 'The rows per day, drawn per day or per 7 to 28 days, the common numbers per block, and the strange cases: higher, lower or without rows.'],
    settling: ['A figure that still changes after it arrived makes last week\'s report disagree with this week\'s, and nobody knows which one holds.', 'It compares the field between two runs of the table, for the rows both runs hold.', 'How many rows changed since the earlier run, and how far back the changes reach.'],
    changes: ['A state that changes often tells a different story on each day you look at it.', 'It counts how often a row was updated, from the date it was last updated.', 'How many rows change, how often, and how long after they arrived.'],
    nulls: ['An empty field drops out of every average and every filter on it, without a word. When its empty rows share a source, a period or a product, that is where the field goes missing.', 'It counts the rows that leave the field empty, and groups them by the Key Fields: per value, its share of the empty rows against its share of the filled rows.', 'How many rows leave the field empty and what they have in common: the empty rows grouped by the Key Fields, the value they lean to most, and the rows themselves when they are few.'],
    disguised: ['An empty value you see as missing; "unknown" counts as a value. It becomes a lead source of its own in every report, and a date in 1900 skews every average.', 'It counts the rows with a value that fills the field but stands for nothing.', 'How many rows say nothing, and which values they hide behind.'],
    numbers: ['An average alone hides the shape. When a few rows bring very much, the average lies far above what most rows bring.', 'It shows how the values spread: how many rows hold small values and how many large, where the middle lies, how long the tail runs.', 'Where most values lie, the median against the mean, and how long the tail is.'],
    categories: ['When a few values make up most rows, a split over all of them hides that the rest barely counts.', 'It counts the rows per value of the field, the most frequent first.', 'The most frequent values with their share, and how few values make up most of the rows.'],
    share: ['A share that shifts between segments or periods changes every total built on it.', 'It counts the share of each value of the field per segment.', 'Per segment, the share of each value, and where they differ most.'],
    outliers: ['A handful of extreme values can move an average or a total more than all other rows together.', 'It finds the values far from the rest, by the rule you choose.', 'How many values lie far out, how far, and on which rows.'],
    mode: ['A value that takes most of a field is often a default filled in, not a real answer.', 'It finds the most frequent value of the field and its share.', 'The most frequent value, and how much of the field it takes.'],
    spread: ['Two fields with the same average can mean very different things when one lies close together and the other far apart.', 'It measures how far the values lie apart: the standard deviation, the range of the middle half, and the spread against the mean.', 'How wide the values spread, and whether the mean says much about a single row.'],
    impossible: ['A negative count or a date in the future cannot be true, yet it counts along in every figure until someone sees it.', 'It counts the rows that break the rules you set for the field.', 'How many rows break each rule, with examples.'],
    astext: ['Numbers kept as text sort and compare as text: 10 comes before 9, and nothing adds up.', 'It looks for text values that are numbers or dates.', 'How many values look like a number or a date, and which.'],
    variants: ['Antwerp and Antwerpen are counted as two places, and each looks smaller than it is.', 'It groups values that differ only in case, spaces or accents.', 'The groups of values that likely mean the same, with their rows.'],
    relationships: ['A value without its match drops out of every join, and its rows vanish from every report that joins it.', 'It matches each value of the field against the Resource it points to.', 'How many values find their match, and which do not.'],
    datesorder: ['An update before its creation makes every duration negative and every timeline wrong.', 'It compares the dates of each row with the date that should come first.', 'How many rows have their dates out of order, and by how much.'],
    addsup: ['An aggregate that does not add up to its source tells another story than the table it was made from.', 'It sums the figure and sets it against the same count in its source.', 'Per period, the figure against its source, and where they differ.'],
    derived: ['A value computed from others that no longer agrees with them means one of them changed and the other did not.', 'It computes the value again from its fields and compares.', 'How many rows disagree, and by how much.'],
    differences: ['A figure that differs between segments may be the story, or a sign that one segment is counted differently.', 'It compares the field between the segments of another field.', 'Per segment, the middle and the spread of the field, and where they differ most.'],
    correlations: ['Fields that move together may say the same thing twice, or explain one another.', 'It measures how strongly numeric fields move together, two by two.', 'For each pair of fields, how strongly they move together.'],
    chance: ['A yes that is far more likely in one segment than in another often explains a result, or a skew in the data.', 'It counts the share of yes per segment.', 'Per segment, the chance of yes, and where it differs most.'],
  };

  function cell(root, which, at) {
    const M = model(which);
    const { R, key } = M;
    const [pid, fname] = String(at || '').split('.');
    const p = PROBES.find((x) => x.id === pid) || PROBES.find((x) => x.id === 'numbers');
    const f = R.fields.find((x) => x.name === fname) || R.fields.find((x) => M.applies(p, x));
    const g = M.groupOf(p, f);
    const partners = g && g.fields.length > 1 ? g.fields.filter((x) => x !== f.name) : [];
    const lvl = M.levelOf(p);
    const [why, what, gets] = INTRO[p.id] || [p.about, p.about, ''];
    const SETTINGS = settingsOf(p, f, R, key);
    let state = M.stateOf(p, f);
    // Nulls: a case of the prototype shows its own state, never empty, or a field that holds a role, empty.
    if (p.id === 'nulls' && window.EDAV2.nulls.stateOf(key, f.name)) state = window.EDAV2.nulls.stateOf(key, f.name);
    let result = ['open', 'needed', 'notrun'].includes(state) ? null : (resultOf(key, p, f) || { generic: true, ran: 'Ran on 25 Nov 2026' });
    // Seen (DEC-ED-78): the result was looked at; what is known about it is in its Notes. A result read before counts
    // as seen, by who read it and when.
    let seen = result && M.runOf(p, f) === 'seen' ? { by: WHO[key], on: (result && result.on) || '25 Nov 2026' } : null;
    // What the cell shows once it ran: its strongest Note in force, else To read, Seen or Nothing found (DEC-ED-78).
    const ranAs = (run) => { const notes = M.notesOf(p, f); return notes.length ? notes[0].type : run; };
    let changed = false;
    let entering = false;
    // The chart of the result, once drawn, and what is selected on it.
    let chart = null;
    let sel = null;
    const codeOf = (n) => { const x = R.notes.find((y) => y.n === n); return `${{ obs: 'OBS', gap: 'GAP', iss: 'ISS' }[x.type]}-${n}`; };
    function toast(text) { const t = document.createElement('div'); t.className = 'c2-toast'; t.textContent = text; document.body.append(t); setTimeout(() => t.remove(), 2200); }
    // The block of the explanation and the settings is open in the first step and folded in the second; it plays its
    // drawing when it opens.
    let blockOpen = !(state === 'running' || Boolean(result));
    let play = blockOpen;
    const who = WHO[key];
    const code = (n) => `<code>${n}</code>`;
    const list = (names) => names.map(code).reduce((a, b, i, all) => (i === all.length - 1 ? `${a} and ${b}` : `${a}, ${b}`));
    // Back to the overview of the fields, the grid, on the row of this field.
    const backHref = `?resource=${key}&field=${f.name}`;
    const shown = (s) => (s === 'running' ? 'notrun' : s);
    // Before it runs, the page is the first step: the block open, with the settings. Once submitted, the second: the block
    // folded, and its result under it over the whole width.
    const second = () => state === 'running' || Boolean(result);

    // The previous and the next EDA-Probe on this field, in the order of the grid.
    function pager() {
      const on = M.columns.filter((x) => M.applies(x, f));
      const at = on.findIndex((x) => x.id === p.id);
      const go = (x, dir) => {
        if (!x) return `<span class="c2-pg off ${dir}" aria-hidden="true"><i class="ph ph-caret-${dir === 'prev' ? 'left' : 'right'}"></i><span><span class="meta">${dir === 'prev' ? 'Previous' : 'Next'}</span><b>None</b></span></span>`;
        const s = M.stateOf(x, f);
        return `<a class="c2-pg ${dir}" href="${M.href(x, f)}" rel="${dir}" title="${x.name}: ${STATES[s].title}"><i class="ph ph-caret-${dir === 'prev' ? 'left' : 'right'}"></i><span><span class="meta">${dir === 'prev' ? 'Previous' : 'Next'} EDA-Probe</span><b>${icon(s)}${x.name}</b></span></a>`;
      };
      return `<nav class="c2-pager" aria-label="The EDA-Probes on ${f.name}">${go(on[at - 1], 'prev')}<span class="meta c2-pos">${at + 1} of ${on.length} on ${code(f.name)}</span>${go(on[at + 1], 'next')}</nav>`;
    }

    // The setting of Date range, kept at the head of its chart: as chosen there once it ran, else its default to come.
    const elsewhereValue = () => (result && !result.generic && window.EDAV2.daterange.has(key, f.name) ? window.EDAV2.daterange.limitOf(key, f.name) : 'follows the step of the date');
    function controls() {
      const rows = SETTINGS.map((st, si) => {
        let ctl = '';
        if (st.type === 'select') ctl = `<select data-set>${st.options.map((o) => `<option ${o === st.value ? 'selected' : ''}>${o}</option>`).join('')}</select>`;
        if (st.type === 'text') ctl = `<input type="text" data-set placeholder="${st.placeholder}">`;
        if (st.type === 'elsewhere') ctl = `<span class="c2-elsewhere"><b>${elsewhereValue()}</b><span class="meta c2-setnote">${st.note}</span></span>`;
        if (st.type === 'checks') ctl = `${st.options.map(([l, on], i) => `<label class="c2-check"><input type="checkbox" data-set data-i="${i}" ${on ? 'checked' : ''}>${st.code ? code(l) : l}</label>`).join('')}${st.note ? `<span class="meta c2-setnote">${st.note}</span>` : ''}`;
        if (st.type === 'chips') ctl = `<span class="c2-chips">${st.values.length ? st.values.map((v) => `<span class="code-chip">${v}<button type="button" aria-label="Remove ${v}" data-set>×</button></span>`).join('') : `<span class="meta">${st.empty}</span>`}<button type="button" class="c2-add" data-set><i class="ph ph-plus"></i>${st.add}</button></span>`;
        if (st.type === 'fields') {
          const names = g ? g.fields : [f.name];
          ctl = `<span class="c2-chips">${names.map((n) => `<span class="code-chip ${n === f.name ? 'this' : ''}">${n}</span>`).join('')}${st.add ? `<button type="button" class="c2-add" data-set><i class="ph ph-plus"></i>${st.add}</button>` : ''}</span>${st.note ? `<span class="meta c2-setnote">${st.note}</span>` : ''}`;
        }
        return `<div class="c2-set" data-st="${si}"><span class="c2-setl">${st.label}</span>${ctl}</div>`;
      }).join('');
      return rows || '<p class="meta c2-none">No settings: it runs on the field as it is.</p>';
    }
    // The settings in one line, as the folded block shows them.
    function inShort() {
      const parts = SETTINGS.map((st) => {
        let v = st.value;
        if (st.type === 'chips') v = st.values.length ? st.values.join(', ') : st.empty;
        if (st.type === 'checks') v = st.options.filter(([, on]) => on).map(([l]) => l).join(', ') || 'none';
        if (st.type === 'fields') v = (g ? g.fields : [f.name]).join(', ');
        if (st.type === 'text') v = 'not set';
        if (st.type === 'elsewhere') v = elsewhereValue();
        return `${st.label}: ${v}`;
      });
      return parts.length ? parts.join(' · ') : 'No settings: it runs on the field as it is';
    }

    // The drawing comes in once, row after row: when the page opens on it, and when the block unfolds.
    function playDrawing() {
      const svg = root.querySelector('.c2-draw .dw');
      if (!svg) return;
      svg.classList.remove('dw-play');
      void svg.getBoundingClientRect();
      svg.classList.add('dw-play');
    }

    // Run again: the main button once a setting changed since the result, or a setting for every field did.
    const stale = () => changed || state === 'changed';
    const runAgain = () => `<button type="button" class="c2-runb ${stale() ? 'btn-primary' : 'btn-quiet outline'} sm" data-run ${state === 'running' ? 'disabled' : ''}>Run again</button>`;

    // The settings, on the right of the block: Apply and run before it has a result, Run again after. Its query is no
    // longer here: investigating it becomes part of the result pane (Max).
    function form() {
      const two = second();
      const sub = two ? 'Change a setting, then run it again.' : state === 'notrun' ? `Applied by ${who} on 3 Dec 2026, not run yet.` : 'Its defaults, chosen by Data Hub; change what you need.';
      const button = two ? runAgain() : `<button type="submit" class="btn-primary">${state === 'notrun' ? 'Run' : 'Apply and run'}</button>`;
      return `<form class="c2-form" data-form aria-label="Settings for ${f.name}">
          <div class="c2-formh"><h3>Settings for ${code(f.name)}</h3><span class="meta">${sub}</span></div>
          <div class="c2-sets">${controls()}</div>
          <div class="c2-formf">${button}<span class="meta">Reads about ${READS[key]}, under 100 MB: it runs at once.</span></div>
          ${two ? `<div class="c2-formx"><button type="button" class="c2-off" data-off>Take it off ${code(f.name)}</button></div>` : ''}
        </form>`;
    }

    // One block that folds: the explanation on the left (its drawing, Why, What and What you get, as in the current
    // EDA, DEC-UX-385, without Replay and what the drawing says under it: Max), the settings on the right. Open in the first step, folded in the second; folded, it
    // shows the settings in one line.
    const block = () => `<details class="c2-block" ${blockOpen ? 'open' : ''} data-block>
        <summary><i class="ph ph-table c2-abi" aria-hidden="true"></i><span class="c2-abt"><b>About ${p.name} and its settings</b><span class="meta">${inShort()}</span></span><span class="c2-more"><span class="shut">Unfold</span><span class="open">Fold</span><i class="ph ph-caret-down"></i></span></summary>
        <div class="c2-blockbody">
          <div class="c2-explain">
            <figure class="c2-draw">${drawing(p.id, `${p.name}, drawn on a small table`, { says: false })}</figure>
            <div class="c2-wwg"><div><h3>Why</h3><p>${why}</p></div><div><h3>What</h3><p>${what}</p></div><div><h3>What you get</h3><p>${gets}</p></div></div>
          </div>
          ${form()}
        </div>
      </details>`;

    // In the head of the result, once its settings changed since it ran: Run again, whether the block is folded or not.
    const staleNote = () => `<span class="c2-stale" ${stale() && state !== 'running' ? '' : 'hidden'}><i class="ph ph-arrow-clockwise"></i>Its settings changed since this run<button type="button" class="btn-primary sm" data-run>Run again</button></span>`;

    // Seen, in the head of the result pane: the result was looked at. Without a Note it says the result is fine. Nothing
    // found is Data Hub's own check and needs no look.
    const seenBox = () => (seen
      ? `<span class="c2-seen on">${icon('seen')}Seen by ${seen.by} · ${seen.on}<button type="button" class="c2-undo" data-unseen>Undo</button></span>`
      : state === 'nothing' ? '' : '<button type="button" class="btn-quiet outline sm c2-seen" data-seen><i class="ph ph-eye"></i>Mark as seen</button>');

    // The result pane, over the whole width, in two parts (Max, 2026-12-05). On top, what the EDA-Probe found on this
    // field, in the same skeleton for every EDA-Probe (Max, 2026-12-05: "a to d yes"): Data Hub's sentence first, its chart
    // over the whole width, its numbers in a strip under it; for Volume over time two halves under its chart instead, the
    // common numbers and the strange cases (DEC-ED-83). Under it, what is documented on this field: the Notes table, set
    // on this field and from this EDA-Probe, whose Notes the chart draws as well.
    const factsOf = () => (result.chart === 'volume' ? window.EDAV2.volume.facts(key, f.name)
      : result.chart === 'daterange' ? window.EDAV2.daterange.facts(key, f.name)
        : result.chart === 'nulls' ? window.EDAV2.nulls.facts(key, f.name) : result);
    const strip = (numbers) => `<dl class="c2-strip">${numbers.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
    function resultPane() {
      if (state === 'running') return '<section class="c2-result c2-running" aria-label="Result"><p><i class="ph ph-spinner-gap c2-spin"></i>Running ' + p.name + ' on ' + code(f.name) + '…</p></section>';
      const facts = result.generic ? null : factsOf();
      const found = result.generic
        ? `<div class="c2-placeholder"><i class="ph ph-${result.waits ? 'hourglass-medium' : 'image-square'}"></i><p>${result.waits
          ? `The result of ${p.name} on ${code(f.name)}. ${result.waits.replace(f.name, code(f.name))}`
          : result.elsewhere ? `The result of ${p.name} on ${code(f.name)}. ${result.elsewhere.replace(new RegExp(`\\b(created_at|week_start|updated_at|loaded_at|asking_price|${f.name})\\b`, 'g'), (n) => code(n))}`
            : `The result of ${p.name} on ${code(f.name)}: its sentence, chart and numbers are drawn once this EDA-Probe is designed in edaV2.`}</p></div>`
        : result.chart === 'volume'
          ? `<p class="c2-says">${facts.says}</p><div class="vt" data-volume></div>`
          : result.chart === 'daterange'
            ? `<p class="c2-says" data-says>${facts.says}</p><div class="dr" data-daterange></div>`
          : result.chart === 'nulls'
            ? `<p class="c2-says" data-says>${facts.says}</p><div class="nl" data-nulls></div>`
          : `<p class="c2-says">${facts.says}</p>
          <div class="c2-chartbox"><div class="c2-chart">${CHARTS[result.chart]()}</div></div>
          ${strip(facts.numbers)}`;
      return `<section class="c2-result" aria-label="Result">
          <div class="c2-part">
            <div class="c2-rhead"><b>Result</b><span class="meta">${result.ran} by ${who} · read ${READS[key]}${result.generic ? '' : ` · ${ROWS[key]} rows`}</span>${staleNote()}
              <span class="c2-acts"><button type="button" class="btn-quiet outline sm c2-inq" data-query="field" title="Its query, with these settings, on ${f.name}: made in the Project of the EDA, it runs as its sheet opens"><i class="ph ph-terminal-window"></i>Investigate in Query</button>${seenBox()}</span></div>
            ${found}
          </div>
          <div class="c2-part c2-notes" data-notes></div>
        </section>`;
    }

    // What is selected on the chart, as a condition of the Row filter read as a sentence (DEC-ED-79), with its days and
    // rows, never a sum (DEC-ED-81), and what to do next on it: Zoom into this, its query in the query sheet (DEC-ED-86),
    // write a Note on it with its Scope filled in, or dig into it; a selection without rows has no Zoom into this (DEC-ED-94). Before anything is selected, how to select, and how to
    // see another period.
    function selBar() {
      if (!sel) return `<p class="c2-selhint"><i class="ph ph-cursor-click" aria-hidden="true"></i>${chart && chart.hint ? chart.hint : 'Click a day, or drag over a stretch of days, to select it: then zoom into it in Query, write a Note on it or dig into it. Drag the handles of the zoom chart to see a shorter period, or drag its window to move it: at most 365 points at a time.'}</p>`;
      const fields = rfFields();
      const n = (x, w) => `${x.toLocaleString('en-GB')} ${x === 1 ? w[0] : w[1]}`;
      // Volume over time counts days; Date range counts its steps, days or weeks, a week naming its ISO weeks.
      const unit = sel.unit || 'day';
      // Nulls counts the rows of a value, and its shares of the empty and the filled rows.
      const counts = sel.counts || `${n(sel.unit ? sel.steps : sel.days, [unit, `${unit}s`])}${sel.weeks ? ` (${sel.weeks})` : ''} · ${sel.unit && !sel.rows ? 'no rows' : n(sel.rows, ['row', 'rows'])}${sel.current ? ` · with ${unit === 'week' ? 'this week' : 'today'}, not complete` : ''}`;
      return `<div class="c2-selon">
          <div class="c2-selt"><b>Selected:</b> ${window.RowFilter.sentence(sel.conds, fields)}<span class="meta">${counts}</span></div>
          <div class="c2-selacts">
            ${sel.unit && !sel.rows ? '' : `<button type="button" class="btn-primary sm" data-query="sel" title="${sel.title || (sel.unit === 'week' ? 'The rows of what is selected, per week' : 'The rows of what is selected, per day and per lead source')}, in the query sheet"><i class="ph ph-magnifying-glass-plus"></i>Zoom into this</button>`}
            <button type="button" class="btn-quiet outline sm" data-selnote><i class="ph ph-note-pencil"></i>Write a Note</button>
            <a class="btn-quiet outline sm" href="eda-dig.html" title="Dig into the rows selected"><i class="ph ph-shovel"></i>Dig into it</a>
            <button type="button" class="icon-btn c2-selx" data-selclear aria-label="Clear the selection" title="Clear the selection"><i class="ph ph-x"></i></button>
          </div>
        </div>`;
    }
    // The fields of the Resource as the Row filter reads them.
    function rfFields() { return R.fields.map((x) => ({ name: x.name, type: x.kind === 'date' ? (/_at$/.test(x.name) ? 'TIMESTAMP' : 'DATE') : x.kind === 'number' ? 'INT64' : 'STRING' })); }
    const drawSel = () => { const el = root.querySelector('[data-sel]'); if (el) el.innerHTML = selBar(); };

    // Its query in the query sheet (DEC-ED-80, DEC-UX-421): the query of the EDA-Probe on this field, or Zoom into this
    // on what its chart shows or on what is selected on it (DEC-ED-86). Data Hub makes it in the Project of the EDA when
    // its button is clicked, and that click runs it as the sheet opens, never before; the same period opens the same
    // query again, with a run more. The address keeps the sheet open (&query=field, &query=view:<from>~<to> or
    // &query=sel:<from>~<to>), so that the back of the browser, after Open in Query, comes back to it, showing its last
    // run without running it again. Prototype: the queries made and the number
    // of their last run are kept for the session; &big=1 makes the query read 840 MB, to show the approval of a run.
    const QKEY = 'edav2-queries';
    const madeAll = () => { try { return JSON.parse(sessionStorage.getItem(QKEY) || '{}'); } catch { return {}; } };
    const keepAll = (all) => { try { sessionStorage.setItem(QKEY, JSON.stringify(all)); } catch { /* the prototype runs on without it */ } };
    const big = new URLSearchParams(location.search).get('big') === '1';
    function setAddress(v) {
      const u = new URL(location.href);
      if (v) u.searchParams.set('query', v); else u.searchParams.delete('query');
      history.replaceState(history.state, '', u);
    }
    function openQuery(what, how = 'now', at = null) {
      if (what === 'sel' && !sel) return;
      if (what === 'view' && !(chart && chart.view)) return;
      if ((what === 'period' || what === 'off') && !at) return;
      // Nulls: a selection is a value of a Key Field, kept in the address as &zoom= and &sel= (&query=sel); its few empty
      // rows are &query=few.
      const nl = p.id === 'nulls';
      if (what === 'few' && !nl) return;
      let part = null; let tag = 'field'; let id;
      if (nl && what !== 'field') {
        part = what === 'sel' ? { kind: 'sel', key: sel.key, value: sel.value } : { kind: what };
        tag = what;
        id = `${key}.${p.id}.${f.name}.${what === 'sel' ? `sel:${sel.key}=${sel.value}` : what}`;
      } else {
        const [from, to] = what === 'sel' ? [sel.from, sel.to] : what === 'view' ? chart.view() : at || [];
        part = what === 'field' ? null : { kind: what, from, to };
        tag = part ? `${what}:${from}~${to}` : 'field';
        id = `${key}.${p.id}.${f.name}.${tag}`;
      }
      const all = madeAll();
      const was = all[id];
      const made = !was && how === 'now';
      // Prototype: opened from the address in a fresh session, the query is taken to have run once before.
      if (!was) { all[id] = { n: how === 'now' ? 0 : 1, at: '' }; keepAll(all); }
      const last = all[id];
      setAddress(tag);
      window.QuerySheet.open({
        query: window.EDAV2.queryOf(key, p, f, part, { big }),
        run: how, n: how === 'now' ? last.n + 1 : last.n, when: last.at ? `Today at ${last.at}` : 'Earlier today', made,
        jump: `query.html?from=eda&q=${part ? 'gap' : 'field'}`,
        onRan: (n) => { const x = madeAll(); x[id] = { n, at: new Date().toTimeString().slice(0, 5) }; keepAll(x); },
        onClose: () => setAddress(null),
      });
    }

    // The state of the cell after its name: for a Note, its kind and how many Notes are in force on this result.
    function headState() {
      if (state === 'running') return `${icon('notrun')}Running`;
      if (NOTE_STATES.includes(state)) { const n = M.notesOf(p, f).length; return `${icon(state)}${STATES[state].label}${n > 1 ? ` · ${n} Notes` : ''}`; }
      return `${icon(shown(state))}${STATES[state].label}`;
    }

    function draw() {
      const whyHere = lvl === 'M' && (f.key || f.grain) ? `Needed for an ${R.type} on its Key Fields, before 4 · Explored.` : `${LEVEL[lvl]} for an ${R.type}.`;
      root.innerHTML = `<div class="c2">
        <div class="c2-head">
          <a class="c2-back" href="${backHref}" title="Overview of the fields" aria-label="Back to the overview of the fields"><i class="ph ph-arrow-left"></i></a>
          <div class="c2-name"><h2>${p.name} <span class="c2-on">on ${code(f.name)}</span><span class="c2-state">${headState()}</span></h2><p class="meta">${p.step} · ${whyHere}</p></div>
          ${pager()}
        </div>
        ${partners.length ? `<div class="c2-group"><i class="ph ph-link-simple"></i><p>One result with ${partners.map((n) => `<a href="${M.href(p, R.fields.find((x) => x.name === n))}">${code(n)}</a>`).reduce((a, b, i, all) => (i === all.length - 1 ? `${a} and ${b}` : `${a}, ${b}`))}: ${p.name} runs once on the ${['', '', 'two', 'three', 'four', 'five'][partners.length + 1] || partners.length + 1} fields, and its result, its Notes and whether it was seen are the same on each of them.</p></div>` : ''}
        ${block()}
        ${second() ? `<div class="c2-out ${entering ? 'enter' : ''}">${resultPane()}</div>` : ''}
      </div>`;
      // The result of Volume over time, drawn again with the page; it keeps how it was drawn and what was selected.
      if (chart) { chart.dispose(); chart = null; }
      const vt = root.querySelector('[data-volume]');
      if (vt) {
        chart = window.EDAV2.volume.mount(vt, { which: key, field: f.name,
          onSelect: (x) => { sel = x; drawSel(); },
          onOpenNote: (n) => toast(`${codeOf(n)} opens in the sheet of a Note, as drawn in notes-components`) });
        if (sel) chart.select(sel.range, true);
        drawSel();
      }
      // The result of Date range, drawn again with the page; it keeps its setting and what was selected. Its setting
      // changes the sentence and the folded block at once.
      const dr = root.querySelector('[data-daterange]');
      if (dr) {
        chart = window.EDAV2.daterange.mount(dr, { which: key, field: f.name,
          onSelect: (x) => { sel = x; drawSel(); },
          onLimit: () => {
            root.querySelector('[data-says]').innerHTML = factsOf().says;
            root.querySelector('.c2-abt .meta').textContent = inShort();
            const el = root.querySelector('.c2-elsewhere b'); if (el) el.textContent = elsewhereValue();
          } });
        if (sel) chart.select(sel.range, true);
        drawSel();
      }
      // The result of Nulls, drawn again with the page; it keeps where it is zoomed into and what is selected, at first
      // from the address. "Grouped by … · in the settings" unfolds the block with its form.
      const nl = root.querySelector('[data-nulls]');
      if (nl) {
        chart = window.EDAV2.nulls.mount(nl, { which: key, field: f.name,
          onSelect: (x) => { sel = x; drawSel(); },
          onSettings: () => { const b = root.querySelector('[data-block]'); if (b) { b.open = true; b.scrollIntoView({ behavior: 'smooth', block: 'start' }); } } });
        sel = chart.selection();
        drawSel();
      }
      const host = root.querySelector('[data-notes]');
      if (host) window.EDAV2.notes(host, { which: key, fields: R.fields, field: f, probe: p, group: partners.length > 0, onRows: (rows) => chart && chart.setNotes(rows) });
      entering = false;
      if (play && blockOpen) playDrawing();
      play = false;
    }

    function run() {
      entering = !second();
      state = 'running';
      blockOpen = false;
      draw();
      setTimeout(() => {
        if (p.id === 'nulls') {
          const st = SETTINGS.find((x) => x.type === 'checks');
          window.EDAV2.nulls.group(key, f.name, st ? st.options.filter(([, on]) => on).map(([n]) => n) : []);
          window.EDAV2.nulls.reset(key, f.name);
        }
        result = { ...(resultOf(key, p, f) || { generic: true }), ran: 'Ran just now' };
        state = ranAs(result.chart === 'nulls' && window.EDAV2.nulls.never(key, f.name) ? 'nothing' : 'toread');
        changed = false; seen = null; sel = null;
        entering = true;
        draw();
      }, 1100);
    }

    root.addEventListener('submit', (e) => { e.preventDefault(); run(); });
    root.addEventListener('click', (e) => {
      if (e.target.closest('[data-run]')) { run(); return; }
      const qb = e.target.closest('[data-query]');
      if (qb) { openQuery(qb.dataset.query, 'now', qb.dataset.from ? [qb.dataset.from, qb.dataset.to] : null); return; }
      if (e.target.closest('[data-selclear]')) { sel = null; chart && chart.select(null); drawSel(); return; }
      if (e.target.closest('[data-selnote]')) {
        const scope = sel ? window.RowFilter.sentence(sel.conds, rfFields()).replace(/<[^>]+>/g, '') : `what is selected on ${f.name}`;
        toast(`Write a Note: the sheet of a Note, its Scope filled in with ${scope}, from ${p.name}`);
        return;
      }
      if (e.target.closest('[data-seen]')) { seen = { by: who, on: 'today' }; state = ranAs('seen'); draw(); return; }
      if (e.target.closest('[data-unseen]')) { seen = null; state = ranAs('toread'); draw(); return; }
      if (e.target.closest('[data-off]')) { result = null; seen = null; changed = false; state = lvl === 'M' && (f.key || f.grain) ? 'needed' : 'open'; blockOpen = true; play = true; draw(); return; }
      if (e.target.closest('button[data-set]')) settingChanged();
    });
    // Folding: the block keeps how it was left while the page draws again, and plays its drawing when it unfolds.
    root.addEventListener('toggle', (e) => {
      if (e.target.matches('[data-block]')) { if (e.target.open && !blockOpen) playDrawing(); blockOpen = e.target.open; }
    }, true);
    // A changed setting asks to run again, once it has run; the settings themselves stay as chosen, so only Run again
    // and the head of the result are drawn again.
    function settingChanged() {
      if (!result || changed) return;
      changed = true;
      root.querySelector('.c2-runb')?.replaceWith(...new DOMParser().parseFromString(runAgain(), 'text/html').body.childNodes);
      root.querySelector('.c2-stale')?.replaceWith(...new DOMParser().parseFromString(staleNote(), 'text/html').body.childNodes);
    }
    root.addEventListener('change', (e) => {
      if (e.target.matches('input[type=checkbox][data-i]')) { const st = SETTINGS[+e.target.closest('[data-st]').dataset.st]; st.options[+e.target.dataset.i][1] = e.target.checked; }
      if (e.target.matches('[data-set]')) settingChanged();
    });
    root.addEventListener('input', (e) => { if (e.target.matches('input[type=text][data-set]')) settingChanged(); });

    // Prototype: ?fold=open opens the folded block, to show it unfolded in the second step.
    if (new URLSearchParams(location.search).get('fold') === 'open') { blockOpen = true; play = true; }
    draw();
    // Back from Query: the sheet open again on its query, showing its last run; the chart shows that period again first,
    // or selects it again.
    const back = new URLSearchParams(location.search).get('query');
    if (back && result && state !== 'running' && p.id === 'nulls') {
      if ((back === 'sel' && sel) || back === 'few' || back === 'field') openQuery(back, 'shown');
    } else if (back && result && state !== 'running') {
      const [, kind, from, to] = back.match(/^(view|sel|period|off):(\d{4}-\d{2}-\d{2})~(\d{4}-\d{2}-\d{2})$/) || [];
      if ((kind === 'period' || kind === 'off') && chart) openQuery(kind, 'shown', [from, to]);
      else if (kind && chart) {
        if (kind === 'view') chart.show(from, to);
        else {
          if (chart.view) { const [a, b] = chart.view(); if (to < a || from > b) chart.show(from, to); }
          chart.select([Date.parse(`${from}T00:00:00Z`), Date.parse(`${to}T00:00:00Z`) + 86400000]);
        }
        if (kind === 'view' || sel) openQuery(kind, 'shown');
      } else if (back === 'field') openQuery('field', 'shown');
    }
    return { M, p, f };
  }

  window.EDAV2.cell = cell;
})();
