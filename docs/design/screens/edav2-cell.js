// edaV2, the page of one cell: one EDA-Probe on one field of a Resource, opened from its cell in the grid of the EDA tab.
// Used by edav2-resource.html (?cell=probe.field), with edav2-cell.css and the data of edav2-grid.js.
// Placeholder content only. EDAV2.cell(element, 'weekly' | 'leads', 'probe.field') draws it into the element.
(() => {
  const { model, PROBES, STATES, LEVEL, icon, drawing } = window.EDAV2;

  // Who works on the EDA of each Resource, and when; what one run of an EDA-Probe on a field reads.
  const WHO = { weekly: 'An Claes', leads: 'Dirk Vos' };
  const READS = { weekly: '4 MB', leads: '36 MB' };
  const ROWS = { weekly: '9,840', leads: '48,210' };

  // The settings of an EDA-Probe on one field. A select, values as chips, boxes to tick, or the fields of a group.
  const MATCHED = { lead_source: 'Lead sources', office_id: 'Offices', applicant_id: 'Applicants', postal_code: 'Postal codes' };
  function settingsOf(p, f, R) {
    const texts = R.fields.filter((x) => x.kind === 'text' && x.name !== f.name).map((x) => x.name);
    const segment = (label) => ({ label, type: 'select', options: ['None', ...texts], value: 'None' });
    const dates = R.fields.filter((x) => x.kind === 'date' && x.name !== f.name).map((x) => x.name);
    return ({
      grain: [{ label: 'Fields of the Grain', type: 'fields', note: 'The Grain is the Resource\'s own: it changes in Edit Grain and relations.' }],
      daterange: [{ label: 'Behind when the last date is older than', type: 'select', options: ['a day', 'two days', 'a week', 'two weeks'], value: R.type === 'aggregate' ? 'two weeks' : 'two days' }],
      volume: [{ label: 'Count the rows per', type: 'select', options: ['day', 'week', 'month'], value: R.type === 'aggregate' ? 'week' : 'day' }, { label: 'Periods that may be empty', type: 'chips', values: [], add: 'Add a period', empty: 'None' }],
      settling: [{ label: 'Compare with the run of', type: 'select', options: ['yesterday', 'a week ago'], value: 'yesterday' }],
      disguised: [{ label: 'Values that stand for nothing', type: 'chips', values: ['unknown', 'n/a', '-', '(empty text)'], add: 'Add a value' }],
      cluster: [{ label: 'Look where they gather per', type: 'select', options: ['period', 'segment'], value: 'period' }],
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
    'weekly|volume|week_start': {
      ran: 'Ran on 28 Oct 2026', chart: 'weeks',
      numbers: [['Weeks', '98'], ['Rows a week, usually', '30 to 34'], ['Lowest', '21, week of 26 Oct'], ['Empty weeks', '0']],
      says: 'The week of 26 Oct 2026 has 21 rows, against 30 to 34 in the other weeks: 9 sources have no row that week.',
      read: 'The partner feeds were late that week; the Data Team loads it again.', on: '28 Oct 2026',
    },
    'weekly|spread|lead_count': {
      ran: 'Ran just now', chart: 'box',
      numbers: [['Standard deviation', '41.8'], ['Middle half', '2 to 21'], ['Spread against the mean', '1.87']],
      says: 'The values lie far apart: the standard deviation, 41.8, is almost twice the mean, and the middle half runs from 2 to 21 only.',
    },
    'weekly|nulls|lead_count': {
      ran: 'Ran today at 06:40', chart: 'filled',
      numbers: [['Rows', '9,840'], ['Filled', '9,840'], ['Empty', '0']],
      says: 'No row leaves lead_count empty.',
    },
    'weekly|grain': {
      ran: 'Ran on 22 Nov 2026', chart: 'grain',
      numbers: [['Combinations', '9,840'], ['On one row', '9,840'], ['On two rows or more', '0']],
      says: 'Every week and lead source has exactly one row.',
      read: 'One row per week and source, as it should be.', on: '22 Nov 2026',
    },
    'leads|correlations': {
      ran: 'Ran on 3 Dec 2026', chart: 'matrix',
      numbers: [['Rows', '48,210'], ['With all three filled', '31,904'], ['Strongest', 'asking_price and loan_amount, 0.82'], ['Weakest', 'loan_amount and surface_m2, 0.48']],
      says: 'asking_price and loan_amount move closely together, 0.82; surface_m2 follows them less.',
    },
  };
  const resultOf = (key, p, f) => RESULTS[`${key}|${p.id}|${f.name}`] || RESULTS[`${key}|${p.id}`];

  // The pictures of a result: illustrations drawn for the EDA, not charts of semgraph (DEC-UX-325).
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
    weeks() {
      const v = [32, 33, 31, 34, 32, 33, 30, 32, 33, 34, 31, 32, 33, 32, 31, 33, 34, 32, 33, 31, 32, 33, 21, 32, 33, 32];
      const w = 13;
      const bars = v.map((n, i) => { const h = Math.round((n / 36) * 110); return `<rect x="${i * w + 2}" y="${126 - h}" width="${w - 4}" height="${h}" rx="2" class="c2-bar ${n < 25 ? 'urgent' : ''}"/>`; }).join('');
      return `<svg viewBox="0 0 340 168" class="c2-svg" role="img" aria-label="Rows per week over 26 weeks: 30 to 34, and 21 in the week of 26 Oct">${bars}
        <text x="2" y="142" class="c2-ax start">4 May</text><text x="${8 * w + 2}" y="142" class="c2-ax start">29 Jun</text><text x="${16 * w + 2}" y="142" class="c2-ax start">24 Aug</text><text x="${22 * w + 8}" y="142" class="c2-ax">26 Oct</text>
        <text x="0" y="162" class="c2-ax start">rows a week, the last 26 weeks</text></svg>`;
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
    filled() {
      return `<svg viewBox="0 0 340 168" class="c2-svg" role="img" aria-label="Every row of lead_count is filled">
        <rect x="0" y="56" width="330" height="28" rx="6" class="c2-bar"/>
        <text x="0" y="104" class="c2-ax start">filled, 100%</text><text x="330" y="104" class="c2-ax end">empty, 0%</text></svg>`;
    },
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
    daterange: ['A table that stopped three weeks ago looks just like one loaded this morning: every report on it shows a calm last month.', 'It finds the first and the last date of the field, and sets the last against today.', 'From when to when the table runs, and whether its last date is recent, or how far it is behind.'],
    volume: ['A period without rows is almost always a break: tracking that stopped, a load that failed. It looks like a calm period, and every trend over it is wrong.', 'It counts the rows per period, from the first period to this one, and finds the periods that stand out.', 'The rows per period, which periods are empty or low, and how calm the rest is.'],
    settling: ['A figure that still changes after it arrived makes last week\'s report disagree with this week\'s, and nobody knows which one holds.', 'It compares the field between two runs of the table, for the rows both runs hold.', 'How many rows changed since the earlier run, and how far back the changes reach.'],
    changes: ['A state that changes often tells a different story on each day you look at it.', 'It counts how often a row was updated, from the date it was last updated.', 'How many rows change, how often, and how long after they arrived.'],
    nulls: ['An empty field drops out of every average and every filter on it, without a word.', 'It counts the rows that leave the field empty.', 'How many rows are filled and how many empty, as a share of all rows.'],
    disguised: ['An empty value you see as missing; "unknown" counts as a value. It becomes a lead source of its own in every report, and a date in 1900 skews every average.', 'It counts the rows with a value that fills the field but stands for nothing.', 'How many rows say nothing, and which values they hide behind.'],
    cluster: ['Gaps spread evenly hurt little; gaps that gather in one period or segment change what that period or segment shows.', 'It counts the empty values per period or per segment, and finds where they gather.', 'Where the gaps lie, and whether some periods or segments are hit much harder than others.'],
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

  const READINGS = [
    ['expected', 'Expected', 'As it should be.'],
    ['known', 'Known', 'Not as you would wish, but known: say what a reader should know.'],
    ['problem', 'A problem', 'Something is wrong, and needs a fix.'],
  ];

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
    const SETTINGS = settingsOf(p, f, R);
    let state = M.stateOf(p, f);
    let result = ['open', 'needed', 'notrun'].includes(state) ? null : (resultOf(key, p, f) || { generic: true, ran: 'Ran on 25 Nov 2026' });
    let note = result && result.read ? result.read : '';
    let readOn = result && result.on ? result.on : '25 Nov 2026';
    let changed = false;
    let choosing = null;
    let entering = false;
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

    function controls() {
      const rows = SETTINGS.map((st) => {
        let ctl = '';
        if (st.type === 'select') ctl = `<select data-set>${st.options.map((o) => `<option ${o === st.value ? 'selected' : ''}>${o}</option>`).join('')}</select>`;
        if (st.type === 'text') ctl = `<input type="text" data-set placeholder="${st.placeholder}">`;
        if (st.type === 'checks') ctl = st.options.map(([l, on]) => `<label class="c2-check"><input type="checkbox" data-set ${on ? 'checked' : ''}>${l}</label>`).join('');
        if (st.type === 'chips') ctl = `<span class="c2-chips">${st.values.length ? st.values.map((v) => `<span class="code-chip">${v}<button type="button" aria-label="Remove ${v}" data-set>×</button></span>`).join('') : `<span class="meta">${st.empty}</span>`}<button type="button" class="c2-add" data-set><i class="ph ph-plus"></i>${st.add}</button></span>`;
        if (st.type === 'fields') {
          const names = g ? g.fields : [f.name];
          ctl = `<span class="c2-chips">${names.map((n) => `<span class="code-chip ${n === f.name ? 'this' : ''}">${n}</span>`).join('')}${st.add ? `<button type="button" class="c2-add" data-set><i class="ph ph-plus"></i>${st.add}</button>` : ''}</span>${st.note ? `<span class="meta c2-setnote">${st.note}</span>` : ''}`;
        }
        return `<div class="c2-set"><span class="c2-setl">${st.label}</span>${ctl}</div>`;
      }).join('');
      return rows || '<p class="meta c2-none">No settings: it runs on the field as it is.</p>';
    }
    // The settings in one line, as the folded block shows them.
    function inShort() {
      const parts = SETTINGS.map((st) => {
        let v = st.value;
        if (st.type === 'chips') v = st.values.length ? st.values.join(', ') : st.empty;
        if (st.type === 'checks') v = st.options.filter(([, on]) => on).map(([l]) => l).join(', ');
        if (st.type === 'fields') v = (g ? g.fields : [f.name]).join(', ');
        if (st.type === 'text') v = 'not set';
        return `${st.label}: ${v}`;
      });
      return parts.length ? parts.join(' · ') : 'No settings: it runs on the field as it is';
    }

    // The drawing comes in once, row after row: when the page opens on it, when the block unfolds, and on Replay.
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

    // The settings, on the right of the block: Apply and run before it has a result, Run again after.
    function form() {
      const two = second();
      const sub = two ? 'Change a setting, then run it again.' : state === 'notrun' ? `Applied by ${who} on 3 Dec 2026, not run yet.` : 'Its defaults, chosen by Data Hub; change what you need.';
      const button = two ? runAgain() : `<button type="submit" class="btn-primary">${state === 'notrun' ? 'Run' : 'Apply and run'}</button>`;
      return `<form class="c2-form" data-form aria-label="Settings for ${f.name}">
          <div class="c2-formh"><h3>Settings for ${code(f.name)}</h3><span class="meta">${sub}</span></div>
          <div class="c2-sets">${controls()}</div>
          <div class="c2-formf">${button}<span class="meta">Reads about ${READS[key]}, under 100 MB: it runs at once.</span></div>
          <div class="c2-formx"><a class="text-link c2-q" href="query.html"><i class="ph ph-terminal-window"></i>See its query in Query</a>${two ? `<button type="button" class="c2-off" data-off>Take it off ${code(f.name)}</button>` : ''}</div>
        </form>`;
    }

    // One block that folds: the explanation on the left (its drawing with Replay, Why, What and What you get, as in the
    // current EDA, DEC-UX-385), the settings on the right. Open in the first step, folded in the second; folded, it
    // shows the settings in one line.
    const block = () => `<details class="c2-block" ${blockOpen ? 'open' : ''} data-block>
        <summary><i class="ph ph-table c2-abi" aria-hidden="true"></i><span class="c2-abt"><b>About ${p.name} and its settings</b><span class="meta">${inShort()}</span></span><span class="c2-more"><span class="shut">Unfold</span><span class="open">Fold</span><i class="ph ph-caret-down"></i></span></summary>
        <div class="c2-blockbody">
          <div class="c2-explain">
            <figure class="c2-draw">${drawing(p.id, `${p.name}, drawn on a small table`)}<button type="button" class="c2-replay" data-replay><i class="ph ph-arrow-counter-clockwise"></i>Replay</button></figure>
            <div class="c2-wwg"><div><h3>Why</h3><p>${why}</p></div><div><h3>What</h3><p>${what}</p></div><div><h3>What you get</h3><p>${gets}</p></div></div>
          </div>
          ${form()}
        </div>
      </details>`;

    // The reading, under the result.
    function readingBlock() {
      if (state === 'nothing') return `<div class="c2-read nothing">${icon('nothing')}<div><b>Nothing found</b><p class="meta">Data Hub checked it: no reading needed.</p></div></div>`;
      if (state === 'toread' || choosing) {
        const pick = choosing || '';
        const asks = pick === 'known' || pick === 'problem';
        return `<div class="c2-read wait"><div class="c2-readh"><b>Read the result</b><span class="meta">What does it mean for ${code(f.name)}${partners.length ? ` and ${list(partners)}` : ''}?</span></div>
          <div class="c2-choices" role="radiogroup" aria-label="Your reading">${READINGS.map(([k, l, d]) => `<button type="button" class="c2-choice ${pick === k ? 'on' : ''}" role="radio" aria-checked="${pick === k}" data-pick="${k}">${icon(k)}<span><b>${l}</b><span class="meta">${d}</span></span></button>`).join('')}</div>
          <label class="field c2-note"><span>What you read in it${asks ? '' : ', if you like'}</span><textarea rows="2" data-note placeholder="${asks ? 'Say what a reader should know' : 'Optional'}">${choosing ? note : ''}</textarea></label>
          <div class="c2-readf">${choosing && state !== 'toread' ? '<button type="button" class="btn-quiet" data-cancel>Cancel</button>' : ''}<button type="button" class="btn-primary sm" data-save ${pick ? '' : 'disabled'}>Save the reading</button></div></div>`;
      }
      return `<div class="c2-read done">${icon(state)}<div><b>Read as ${STATES[state].label}</b>${note ? `<p>${note}</p>` : ''}<p class="meta">${who} · ${readOn}${partners.length ? ` · for ${code(f.name)}, ${list(partners)}` : ''}</p></div><button type="button" class="btn-quiet sm" data-change>Change</button></div>`;
    }

    // In the head of the result, once its settings changed since it ran: Run again, whether the block is folded or not.
    const staleNote = () => `<span class="c2-stale" ${stale() && state !== 'running' ? '' : 'hidden'}><i class="ph ph-arrow-clockwise"></i>Its settings changed since this run<button type="button" class="btn-primary sm" data-run>Run again</button></span>`;

    // The result over the whole width: its picture and its numbers, Data Hub's sentence under them.
    function resultCard() {
      if (state === 'running') return '<div class="c2-result c2-running"><p><i class="ph ph-spinner-gap c2-spin"></i>Running ' + p.name + ' on ' + code(f.name) + '…</p></div>';
      if (result.generic) {
        return `<div class="c2-result"><div class="c2-rhead"><b>Result</b><span class="meta">${result.ran} by ${who} · read ${READS[key]}</span>${staleNote()}</div>
          <div class="c2-placeholder"><i class="ph ph-image-square"></i><p>The result of ${p.name} on ${code(f.name)}: its picture and numbers are drawn once this EDA-Probe is designed in edaV2.</p></div></div>`;
      }
      const nums = result.numbers.map(([k, v]) => `<tr><th scope="row">${k}</th><td>${v}</td></tr>`).join('');
      return `<div class="c2-result"><div class="c2-rhead"><b>Result</b><span class="meta">${result.ran} by ${who} · read ${READS[key]} · ${ROWS[key]} rows</span>${staleNote()}</div>
        <div class="c2-rbody"><div class="c2-chart">${CHARTS[result.chart]()}</div><table class="c2-nums"><tbody>${nums}</tbody></table></div>
        <p class="c2-says">${result.says}</p></div>`;
    }

    function draw() {
      const whyHere = lvl === 'M' && (f.key || f.grain) ? `Needed for an ${R.type} on its Key Fields, before 4 · Explored.` : `${LEVEL[lvl]} for an ${R.type}.`;
      root.innerHTML = `<div class="c2">
        <div class="c2-head">
          <a class="c2-back" href="${backHref}" title="Overview of the fields" aria-label="Back to the overview of the fields"><i class="ph ph-arrow-left"></i></a>
          <div class="c2-name"><h2>${p.name} <span class="c2-on">on ${code(f.name)}</span><span class="c2-state">${icon(shown(state))}${state === 'running' ? 'Running' : STATES[state].label}</span></h2><p class="meta">${p.step} · ${whyHere}</p></div>
          ${pager()}
        </div>
        ${partners.length ? `<div class="c2-group"><i class="ph ph-link-simple"></i><p>One result with ${partners.map((n) => `<a href="${M.href(p, R.fields.find((x) => x.name === n))}">${code(n)}</a>`).reduce((a, b, i, all) => (i === all.length - 1 ? `${a} and ${b}` : `${a}, ${b}`))}: ${p.name} runs once on the ${['', '', 'two', 'three', 'four', 'five'][partners.length + 1] || partners.length + 1} fields, and its result and reading are the same on each of them.</p></div>` : ''}
        ${block()}
        ${second() ? `<div class="c2-out ${entering ? 'enter' : ''}">${resultCard()}${state === 'running' ? '' : readingBlock()}</div>` : ''}
      </div>`;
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
        result = { ...(resultOf(key, p, f) || { generic: true }), ran: 'Ran just now' };
        state = result.chart === 'filled' ? 'nothing' : 'toread';
        changed = false; choosing = null; note = '';
        entering = true;
        draw();
      }, 1100);
    }

    root.addEventListener('submit', (e) => { e.preventDefault(); run(); });
    root.addEventListener('click', (e) => {
      if (e.target.closest('[data-run]')) { run(); return; }
      if (e.target.closest('[data-replay]')) { playDrawing(); return; }
      const pick = e.target.closest('[data-pick]');
      if (pick) { const ta = root.querySelector('[data-note]'); note = ta ? ta.value : note; choosing = pick.dataset.pick; draw(); return; }
      if (e.target.closest('[data-save]')) { note = root.querySelector('[data-note]').value.trim(); state = choosing; choosing = null; readOn = 'today'; draw(); return; }
      if (e.target.closest('[data-change]')) { choosing = state; draw(); return; }
      if (e.target.closest('[data-cancel]')) { choosing = null; draw(); return; }
      if (e.target.closest('[data-off]')) { result = null; note = ''; choosing = null; changed = false; state = lvl === 'M' && (f.key || f.grain) ? 'needed' : 'open'; blockOpen = true; play = true; draw(); return; }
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
    root.addEventListener('change', (e) => { if (e.target.matches('[data-set]')) settingChanged(); });
    root.addEventListener('input', (e) => { if (e.target.matches('input[type=text][data-set]')) settingChanged(); });

    // Prototype: ?fold=open opens the folded block, to show it unfolded in the second step.
    if (new URLSearchParams(location.search).get('fold') === 'open') { blockOpen = true; play = true; }
    draw();
    return { M, p, f };
  }

  window.EDAV2.cell = cell;
})();
