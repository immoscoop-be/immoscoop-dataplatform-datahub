// edaV2, the page of one cell: one EDA-Probe on one field of a Resource, opened from its cell in the grid of the EDA tab.
// Used by edav2-resource.html (?cell=probe.field), with edav2-cell.css and the data of edav2-grid.js.
// Placeholder content only. EDAV2.cell(element, 'weekly' | 'leads', 'probe.field') draws it into the element.
(() => {
  const { model, PROBES, STATES, LEVEL, KIND, icon } = window.EDAV2;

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

  // What an empty cell shows where its result comes: the same picture, faint, as what it will look like.
  const GHOST = { numbers: 'hist', volume: 'weeks', spread: 'box', nulls: 'filled', grain: 'grain', correlations: 'matrix' };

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
    let state = M.stateOf(p, f);
    let result = ['open', 'needed', 'notrun'].includes(state) ? null : (resultOf(key, p, f) || { generic: true, ran: 'Ran on 25 Nov 2026' });
    let note = result && result.read ? result.read : '';
    let readOn = result && result.on ? result.on : '25 Nov 2026';
    let changed = false;
    let choosing = null;
    const who = WHO[key];
    const code = (n) => `<code>${n}</code>`;
    const list = (names) => names.map(code).reduce((a, b, i, all) => (i === all.length - 1 ? `${a} and ${b}` : `${a}, ${b}`));
    const backHref = `?resource=${key}`;

    // The row of the field, as in the grid: its other EDA-Probes, one click away.
    const strip = () => M.columns.filter((x) => M.applies(x, f)).map((x) => {
      const s = x.id === p.id ? (state === 'running' ? 'notrun' : state) : M.stateOf(x, f);
      return `<a class="cell ${x.id === p.id ? 'here' : ''}" href="${M.href(x, f)}" title="${x.name}: ${STATES[s].title}" aria-label="${x.name}: ${STATES[s].title}"${x.id === p.id ? ' aria-current="page"' : ''}>${icon(s)}</a>`;
    }).join('');

    function settings() {
      const rows = settingsOf(p, f, R).map((st) => {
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
      return rows || '<p class="meta">No settings: it runs on the field as it is.</p>';
    }

    function runBlock() {
      const pre = `<span class="meta c2-pre">Reads about ${READS[key]}, under 100 MB: it runs at once.</span>`;
      if (state === 'open' || state === 'needed') return `<button type="button" class="btn-primary" data-run>Apply and run</button>${pre}`;
      if (state === 'notrun') return `<p class="meta c2-pre">Applied by ${who} on 3 Dec 2026, not run yet.</p><button type="button" class="btn-primary" data-run>Run</button>${pre}`;
      return `${changed ? '<p class="c2-changed"><i class="ph ph-arrow-clockwise"></i>Changed since its last run: run it again to see the result of the new settings.</p>' : ''}<button type="button" class="${changed ? 'btn-primary' : 'btn-quiet outline'}" data-run>Run again</button>${pre}`;
    }

    function resultBlock() {
      if (state === 'running') return '<div class="c2-result c2-empty"><p><i class="ph ph-spinner-gap c2-spin"></i>Running…</p></div>';
      if (!result) {
        const ghost = GHOST[p.id] ? `<div class="c2-ghost" aria-hidden="true">${CHARTS[GHOST[p.id]]()}</div>` : '';
        const text = state === 'notrun' ? 'Applied, not run yet: its result comes here once it runs.' : `Its result comes here once it runs${ghost ? ', drawn as this' : ''}.`;
        return `<div class="c2-result c2-empty">${ghost}<p>${text}</p></div>`;
      }
      if (result.generic) {
        return `<div class="c2-result"><div class="c2-rhead"><b>Result</b><span class="meta">${result.ran} by ${who} · read ${READS[key]}</span></div>
          <div class="c2-placeholder"><i class="ph ph-image-square"></i><p>The result of ${p.name} on ${code(f.name)}: its picture and numbers are drawn once this EDA-Probe is designed in edaV2.</p></div></div>`;
      }
      const nums = result.numbers.map(([k, v]) => `<tr><th scope="row">${k}</th><td>${v}</td></tr>`).join('');
      return `<div class="c2-result"><div class="c2-rhead"><b>Result</b><span class="meta">${result.ran} by ${who} · read ${READS[key]} · ${ROWS[key]} rows</span></div>
        <div class="c2-rbody"><div class="c2-chart">${CHARTS[result.chart]()}</div><table class="c2-nums"><tbody>${nums}</tbody></table></div>
        <p class="c2-says">${result.says}</p></div>`;
    }

    function readingBlock() {
      if (!result || state === 'running') return '';
      if (state === 'nothing') {
        return `<div class="c2-read nothing">${icon('nothing')}<div><b>Nothing found</b><p class="meta">Data Hub checked it: no reading needed.</p></div></div>`;
      }
      if (state === 'toread' || choosing) {
        const pick = choosing || '';
        const asks = pick === 'known' || pick === 'problem';
        return `<div class="c2-read wait"><div class="c2-readh"><b>Your reading</b><span class="meta">What does this result mean for ${code(f.name)}${partners.length ? ` and ${list(partners)}` : ''}?</span></div>
          <div class="c2-choices" role="radiogroup" aria-label="Your reading">${READINGS.map(([k, l, d]) => `<button type="button" class="c2-choice ${pick === k ? 'on' : ''}" role="radio" aria-checked="${pick === k}" data-pick="${k}">${icon(k)}<span><b>${l}</b><span class="meta">${d}</span></span></button>`).join('')}</div>
          <label class="field c2-note"><span>What you read in it${asks ? '' : ', if you like'}</span><textarea rows="2" data-note placeholder="${asks ? 'Say what a reader should know' : 'Optional'}">${choosing ? note : ''}</textarea></label>
          <div class="c2-readf">${choosing && state !== 'toread' ? '<button type="button" class="btn-quiet" data-cancel>Cancel</button>' : ''}<button type="button" class="btn-primary sm" data-save ${pick ? '' : 'disabled'}>Save the reading</button></div></div>`;
      }
      return `<div class="c2-read done">${icon(state)}<div><b>Read as ${STATES[state].label}</b>${note ? `<p>${note}</p>` : ''}<p class="meta">${who} · ${readOn}${partners.length ? ` · for ${code(f.name)}, ${list(partners)}` : ''}</p></div><button type="button" class="btn-quiet sm" data-change>Change</button></div>`;
    }

    function draw() {
      const why = lvl === 'M' && (f.key || f.grain)
        ? `Needed for an ${R.type} on its Key Fields, before 4 · Explored.`
        : `${LEVEL[lvl]} for an ${R.type}.`;
      root.innerHTML = `<div class="c2">
        <div class="c2-top">
          <a class="c2-back" href="${backHref}"><i class="ph ph-arrow-left"></i>EDA</a>
          <div class="c2-strip" aria-label="The EDA-Probes of ${f.name}"><span class="c2-sf">${code(f.name)}${f.key ? '<i class="ph ph-key" title="Key Field"></i>' : ''}<span class="ftype">${KIND[f.kind]}</span></span>${strip()}</div>
        </div>
        <div class="c2-head">
          <div><h2>${p.name} <span class="c2-on">on ${code(f.name)}</span></h2><p class="meta">${p.step} · ${why}</p></div>
          <span class="c2-state">${icon(state === 'running' ? 'notrun' : state)}${state === 'running' ? 'Running' : STATES[state].label}</span>
        </div>
        ${partners.length ? `<div class="c2-group"><i class="ph ph-link-simple"></i><p>One result with ${partners.map((n) => `<a href="${M.href(p, R.fields.find((x) => x.name === n))}">${code(n)}</a>`).reduce((a, b, i, all) => (i === all.length - 1 ? `${a} and ${b}` : `${a}, ${b}`))}: ${p.name} runs once on the ${['', '', 'two', 'three', 'four', 'five'][partners.length + 1] || partners.length + 1} fields, and its result and reading are the same on each of them.</p></div>` : ''}
        <div class="c2-body">
          <aside class="c2-side">
            <h3>What it does</h3>
            <p>${p.about}</p>
            <h3>Settings for ${code(f.name)}</h3>
            ${settings()}
            <div class="c2-run">${runBlock()}</div>
            <div class="c2-links"><a class="text-link" href="query.html"><i class="ph ph-terminal-window"></i>Open its query in Query</a>${['open', 'needed'].includes(state) ? '' : `<button type="button" class="c2-off" data-off>Take it off ${code(f.name)}</button>`}</div>
          </aside>
          <section class="c2-main" aria-label="Its result and reading">${resultBlock()}${readingBlock()}</section>
        </div>
      </div>`;
    }

    function run() {
      state = 'running';
      draw();
      setTimeout(() => {
        result = { ...(resultOf(key, p, f) || { generic: true }), ran: 'Ran just now' };
        state = result.chart === 'filled' ? 'nothing' : 'toread';
        changed = false; choosing = null; note = '';
        draw();
      }, 900);
    }

    root.addEventListener('click', (e) => {
      if (e.target.closest('[data-run]')) { run(); return; }
      const pick = e.target.closest('[data-pick]');
      if (pick) { const ta = root.querySelector('[data-note]'); note = ta ? ta.value : note; choosing = pick.dataset.pick; draw(); return; }
      if (e.target.closest('[data-save]')) {
        note = root.querySelector('[data-note]').value.trim();
        state = choosing; choosing = null; readOn = 'today'; draw(); return;
      }
      if (e.target.closest('[data-change]')) { choosing = state; draw(); return; }
      if (e.target.closest('[data-cancel]')) { choosing = null; draw(); return; }
      if (e.target.closest('[data-off]')) { result = null; note = ''; choosing = null; state = lvl === 'M' && (f.key || f.grain) ? 'needed' : 'open'; draw(); return; }
      if (e.target.closest('button[data-set]')) settingChanged();
    });
    // A changed setting asks to run again, once it has run; the settings themselves stay as chosen.
    function settingChanged() {
      if (!result || changed) return;
      changed = true;
      root.querySelector('.c2-run').innerHTML = runBlock();
    }
    root.addEventListener('change', (e) => { if (e.target.matches('[data-set]')) settingChanged(); });
    root.addEventListener('input', (e) => { if (e.target.matches('input[type=text][data-set]')) settingChanged(); });

    draw();
    return { M, p, f };
  }

  window.EDAV2.cell = cell;
})();
