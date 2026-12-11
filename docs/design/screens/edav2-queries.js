// edaV2, the queries of the EDA (DEC-ED-80): what the query sheet opens from the page of a cell. On Date range
// (DEC-ED-92) the query of a period, of a value off its step and of a selection as well; its numbers those of
// EDAV2.daterange.info. On Nulls (DEC-ED-98) its empty and filled rows per value of each Key Field ticked, and the empty
// rows of a selection or its few empty rows; its numbers those of EDAV2.nulls. The query of an EDA-Probe
// on a field, in the head of its result: its SQL with its settings as they are, over the whole history. On the chart of
// Volume over time, Zoom into this (DEC-ED-86): the same count narrowed to what the chart shows, or to what is selected
// on it, one step finer, per lead source, so that the User sees which sources make the rows of those days; on a date
// whose rows come once a period, per week or per month (DEC-ED-120). Each is the User's own query in the Project of the
// EDA, reading only the Resource of the EDA. Placeholder content only: the rows of Volume over time are the days or
// periods of its chart (EDAV2.volume.steps), so that the query and the chart agree; another EDA-Probe, not designed in
// edaV2 yet, counts the values of its field.
// EDAV2.queryOf(which, probe, field, part, { big }) gives a query for QueryPart and QuerySheet; part is null for the query
// of the EDA-Probe, or { kind: 'view' | 'sel' | 'period' | 'off', from, to } for Zoom into this on what the chart shows or on a selection,
// on Nulls { kind: 'sel', key, value } or { kind: 'few' };
// big makes it read 840 MB, to show the approval of a run above 100 MB.
(() => {
  const DAY = 86400000;
  const ms = (d) => Date.parse(`${d}T00:00:00Z`);
  const iso = (t) => new Date(t).toISOString().slice(0, 10);
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const day = (d) => { const [y, m, dd] = d.split('-'); return `${+dd} ${MONTHS[+m - 1]} ${y}`; };
  // A period of days as the chart names it: 26 – 30 Oct 2026, 30 Sep – 6 Oct 2026, or one day.
  const span = (a, b) => {
    if (a === b) return day(a);
    if (a.slice(0, 4) !== b.slice(0, 4)) return `${day(a)} – ${day(b)}`;
    if (a.slice(5, 7) !== b.slice(5, 7)) return `${+a.slice(8)} ${MONTHS[+a.slice(5, 7) - 1]} – ${day(b)}`;
    return `${+a.slice(8)} – ${day(b)}`;
  };
  const rng = (s) => () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };

  const RES = {
    weekly: { project: 'EDA · Weekly lead volume', reads: 4, rows: 9757, ran: '2 Dec 2026' },
    leads: { project: 'EDA · Credit leads', reads: 36, rows: 41866, ran: '5 Dec 2026' },
  };
  const SOURCES = ['web', 'app', 'partner', 'fair', 'phone', 'email', 'office', 'referral', 'newsletter', 'search', 'social', 'display',
    'video', 'podcast', 'radio', 'print', 'event', 'campaign', 'calculator', 'chat', 'callback', 'broker', 'notary', 'bank',
    'insurer', 'developer', 'relocation', 'employer', 'student', 'expat', 'investor', 'other'];

  const TABLE = (R) => `\`${R.key}\``;
  // A date of the Resource as the EDA-Probe counts it: a DATE as it is, a TIMESTAMP on its day in Brussels.
  const dayOf = (field, ts) => (ts ? `date(${field}, 'Europe/Brussels')` : field);
  const resourcesOf = (R) => [{ name: R.title, collection: R.collection, level: 3 }];

  // Volume over time on a date (DEC-ED-81): its rows per day, a day without rows included, never a sum; a date whose
  // rows come once a period per that period, a week from its Monday or a month from its 1st (DEC-ED-120). Over the
  // whole history; on what the chart shows; or on a selection, per lead source, the parts adding up to the rows of each
  // day or period.
  function volume(which, R, p, f, part) {
    if (!window.EDAV2.volume.has(which, f.name)) return null;
    const all = window.EDAV2.volume.steps(which, f.name);
    const unit = window.EDAV2.volume.stepOf(which, f.name);
    const ts = /_at$/.test(f.name);
    const col = ts ? f.name.replace(/_at$/, '_on') : f.name;
    const [a, b] = part ? [part.from, part.to] : [all[0].start, all[all.length - 1].start];
    const inside = all.filter((d) => d.start >= a && d.start <= b);
    // The first and the last period, by their first day: the periods of a week or a month are its Mondays or its 1sts.
    const [pa, pb] = unit === 'day' ? [a, b] : [inside[0].start, inside[inside.length - 1].start];
    const where = !part ? []
      : ts ? [`  where ${f.name} >= timestamp('${a}', 'Europe/Brussels') and ${f.name} < timestamp('${iso(ms(b) + DAY)}', 'Europe/Brussels')`]
        : [`  where ${f.name} between '${a}' and '${b}'`];
    const days = [`with ${unit}s as (`, `  select ${col}`, `  from unnest(generate_date_array('${pa}', '${pb}'${unit === 'day' ? '' : `, interval 1 ${unit}`})) as ${col}`, '),'];
    // The period a row falls in: its day, or the week from a Monday or the month it lies in.
    const periodOf = unit === 'day' ? dayOf(f.name, ts) : `date_trunc(${dayOf(f.name, ts)}, ${unit === 'week' ? 'week(monday)' : 'month'})`;
    const range = unit === 'day' ? span(a, b) : pa === pb ? `the ${unit} of ${day(pa)}`
      : `the ${unit}s of ${span(pa, pb).replace(' – ', inside.length === 2 ? ' and ' : ' – ')}`;
    // A period computed from the date has its own name: grouped by its place, not by a name the table holds as well.
    const by = (n) => (unit === 'day' ? (n === 1 ? col : `${col}, lead_source`) : n === 1 ? '1' : '1, 2');
    const these = unit === 'day' ? 'days' : `${unit}s`;
    if (!part || part.kind === 'view') {
      const sql = [
        part ? `-- ${p.name} on ${f.name}, zoomed into what its chart shows: the rows per ${unit} of ${range}, a ${unit} without rows included.`
          : `-- ${p.name} on ${f.name}: its rows per ${unit}, from its first ${unit} to ${unit === 'day' ? 'today' : 'its last'}, a ${unit} without rows included.`,
        ...days,
        'counted as (',
        '  select',
        `    ${periodOf} as ${col},`,
        '    count(*) as row_count',
        `  from ${TABLE(R)}`,
        ...where,
        `  group by ${by(1)}`,
        ')',
        'select',
        `  ${col},`,
        '  coalesce(counted.row_count, 0) as row_count',
        `from ${unit}s`,
        `left join counted using (${col})`,
        `order by ${col}`,
      ];
      return {
        sql, cols: [{ name: col, type: 'DATE' }, { name: 'row_count', type: 'INT64' }],
        rows: inside.map((d) => [d.start, d.rows]),
        what: span(a, b),
        ...(unit === 'day' ? {} : { question: part ? `The rows per ${unit} of ${f.name}, ${span(a, b)}, as its chart shows them.` : `${p.name} on ${f.name}: its rows per ${unit}.` }),
        partitions: `${inside.length} of ${all.length} ${these} of ${R.title}, through ${f.name}`,
      };
    }
    // A selection: its days or periods per lead source; one without rows stays, without a source.
    const sql = [
      `-- ${p.name} on ${f.name}, zoomed into what is selected on its chart: the rows of ${range},`,
      `-- per ${unit} and per lead source, to see which sources make them. A ${unit} without rows stays, without a source.`,
      ...days,
      'counted as (',
      '  select',
      `    ${periodOf} as ${col},`,
      '    lead_source,',
      '    count(*) as row_count',
      `  from ${TABLE(R)}`,
      ...where,
      `  group by ${by(2)}`,
      ')',
      'select',
      `  ${col},`,
      '  lead_source,',
      '  coalesce(counted.row_count, 0) as row_count',
      `from ${unit}s`,
      `left join counted using (${col})`,
      `order by ${col}, ${unit === 'day' ? 'row_count desc' : 'lead_source'}`,
    ];
    const rows = [];
    inside.forEach((d) => {
      if (!d.rows) { rows.push([d.start, null, 0]); return; }
      // An aggregate holds a row per lead source and week: each source with a row that week counts 1, partner only
      // from March 2025, the sources missing from a week the last of the list.
      if (unit !== 'day') {
        SOURCES.filter((n) => n !== 'partner' || d.start >= '2025-03-03').slice(0, d.rows).sort().forEach((n) => rows.push([d.start, n, 1]));
        return;
      }
      const r = rng(ms(d.start) / DAY + 3);
      const w = SOURCES.slice(0, 12).map((n, i) => [n, (1 / (i + 1.2)) * (0.7 + 0.6 * r())]);
      const tot = w.reduce((x, y) => x + y[1], 0);
      let left = d.rows;
      w.map(([n, x], i) => { const k = i === w.length - 1 ? left : Math.min(left, Math.round((d.rows * x) / tot)); left -= k; return [d.start, n, k]; })
        .filter((x) => x[2] > 0).sort((x, y) => y[2] - x[2]).forEach((x) => rows.push(x));
    });
    return {
      sql, cols: [{ name: col, type: 'DATE' }, { name: 'lead_source', type: 'STRING' }, { name: 'row_count', type: 'INT64' }],
      rows, what: span(a, b),
      ...(unit === 'day' ? {} : { question: `Which lead sources make the rows of ${range} on ${f.name}?` }),
      partitions: `${inside.length} of ${all.length} ${these} of ${R.title}, through ${f.name}`,
    };
  }

  // Date range on a date (DEC-ED-92): its first and last value, its rows before and from Reliable Since and what its
  // values show of its step; Zoom into this on a period, per month; on a value off its step, its rows; on a selection,
  // per step, a step without rows included, and on a day per lead source as Volume over time does.
  function daterange(which, R, p, f, part) {
    const D = window.EDAV2.daterange;
    if (!D.has(which, f.name)) return null;
    const I = D.info(which, f.name);
    const ts = /_at$/.test(f.name);
    const col = ts ? f.name.replace(/_at$/, '_on') : f.name;
    const rs = I.rs && iso(I.rs);
    const stamp = (t) => new Date(t).toISOString().slice(0, 19).replace('T', ' ');
    const lower = (d) => (ts ? `timestamp('${d}', 'Europe/Brussels')` : `'${d}'`);
    const upper = (d) => (ts ? `timestamp('${iso(ms(d) + DAY)}', 'Europe/Brussels')` : `'${d}'`);
    const within = (a, b) => (ts ? `${f.name} >= ${lower(a)} and ${f.name} < ${upper(b)}` : `${f.name} between '${a}' and '${b}'`);
    if (!part) {
      const before = rs ? I.steps.filter((x) => x.start < rs).reduce((x, y) => x + y.rows, 0) : null;
      const values = I.steps.filter((x) => x.rows).length + (I.off ? 1 : 0);
      const sql = [
        `-- ${p.name} on ${f.name}: its first and its last value, its rows${rs ? ` before and from Reliable Since, ${day(rs)},` : ''}`,
        '-- and what its values show of the step it takes.',
        'select',
        `  min(${f.name}) as first_value,`,
        `  max(${f.name}) as last_value,`,
        '  count(*) as row_count,',
        ...(rs ? [`  countif(${f.name} < ${lower(rs)}) as rows_before_reliable_since,`] : []),
        ...(ts ? [`  countif(time(${f.name}, 'Europe/Brussels') != '00:00:00') as rows_with_a_time,`, `  count(distinct extract(dayofweek from ${f.name} at time zone 'Europe/Brussels')) as weekdays`]
          : [`  count(distinct ${f.name}) as value_count,`, `  countif(extract(dayofweek from ${f.name}) = 2) as values_on_a_monday`]),
        `from ${TABLE(R)}`,
      ];
      const cols = [{ name: 'first_value', type: ts ? 'TIMESTAMP' : 'DATE' }, { name: 'last_value', type: ts ? 'TIMESTAMP' : 'DATE' }, { name: 'row_count', type: 'INT64' },
        ...(rs ? [{ name: 'rows_before_reliable_since', type: 'INT64' }] : []),
        ...(ts ? [{ name: 'rows_with_a_time', type: 'INT64' }, { name: 'weekdays', type: 'INT64' }] : [{ name: 'value_count', type: 'INT64' }, { name: 'values_on_a_monday', type: 'INT64' }])];
      const row = [ts ? stamp(I.first) : iso(I.first), ts ? stamp(I.last) : iso(I.last), I.total, ...(rs ? [before] : []),
        ...(ts ? [Math.round(I.total * 0.998), 7] : [values, values - (I.off ? 1 : 0)])];
      return { sql, cols, rows: [row], partitions: `the whole of ${R.title}` };
    }
    const [a, b] = [part.from, part.to];
    const inside = I.steps.filter((x) => x.start >= (I.step === 'week' ? iso(ms(a) - ((new Date(ms(a)).getUTCDay() + 6) % 7) * DAY) : a) && x.start <= b);
    if (part.kind === 'period') {
      const what = rs && b < rs ? 'before Reliable Since' : rs && a >= rs ? 'from Reliable Since' : 'all of it';
      const months = new Map();
      inside.forEach((x) => { const m = `${x.start.slice(0, 7)}-01`; months.set(m, (months.get(m) || 0) + x.rows); });
      return {
        sql: [`-- ${p.name} on ${f.name}, zoomed into a period, ${what}: its rows of ${span(a, b)}, per month.`,
          'select', `  date_trunc(${ts ? dayOf(f.name, ts) : f.name}, month) as month,`, '  count(*) as row_count', `from ${TABLE(R)}`, `where ${within(a, b)}`, 'group by month', 'order by month'],
        cols: [{ name: 'month', type: 'DATE' }, { name: 'row_count', type: 'INT64' }],
        rows: [...months].map(([m, n]) => [m, n]),
        what: `${span(a, b)}, ${what}`, whose: 'a period',
        question: `The rows of ${f.name}, ${span(a, b)}, ${what}, per month.`,
        partitions: `${months.size} months of ${R.title}, through ${f.name}`,
      };
    }
    if (part.kind === 'off') {
      const names = R.fields.map((x) => x.name);
      const sources = [['app', 4, 4, 'office-1043'], ['web', 2, 2, 'office-1078'], ['phone', 1, 1, 'office-1043']];
      return {
        sql: [`-- ${p.name} on ${f.name}, zoomed into a value off its step: its rows of ${day(a)}, which is not a Monday.`,
          'select', ...names.map((n, i) => `  ${n}${i === names.length - 1 ? '' : ','}`), `from ${TABLE(R)}`, `where ${f.name} = '${a}'`, 'order by lead_source'],
        cols: R.fields.map((x) => ({ name: x.name, type: x.kind === 'date' ? (/_at$/.test(x.name) ? 'TIMESTAMP' : 'DATE') : x.kind === 'number' ? 'INT64' : 'STRING' })),
        rows: sources.slice(0, I.off ? I.off.rows : 0).map(([src, leads, uniq, office]) => names.map((n) => ({ week_start: a, loaded_at: `${a} 06:10:00`, lead_source: src, office_id: office, lead_count: leads, unique_applicants: uniq })[n] ?? null)),
        what: day(a), whose: 'a value off its step',
        question: `Which rows of ${f.name} lie on ${day(a)}, off its step?`,
        partitions: `${R.title}, through ${f.name}`,
      };
    }
    // A selection: per step, a step without rows included; on a day per lead source, as Volume over time does.
    if (I.step === 'day' && window.EDAV2.volume.has(which, f.name)) {
      const v = volume(which, R, p, f, part);
      return { ...v, whose: 'the selection', question: `Which lead sources make the rows of ${v.what} on ${f.name}?` };
    }
    const sql = [
      `-- ${p.name} on ${f.name}, zoomed into what is selected on its chart: the rows of the weeks of ${span(a, b)},`,
      '-- per week, a week without rows included.',
      'with weeks as (', `  select ${f.name}`, `  from unnest(generate_date_array('${inside[0].start}', '${inside[inside.length - 1].start}', interval 1 week)) as ${f.name}`, '),',
      'counted as (', '  select', `    ${f.name},`, '    count(*) as row_count', `  from ${TABLE(R)}`, `  where ${f.name} between '${inside[0].start}' and '${inside[inside.length - 1].start}'`, `  group by ${f.name}`, ')',
      'select', `  ${f.name},`, '  coalesce(counted.row_count, 0) as row_count', 'from weeks', `left join counted using (${f.name})`, `order by ${f.name}`,
    ];
    return {
      sql, cols: [{ name: f.name, type: 'DATE' }, { name: 'row_count', type: 'INT64' }],
      rows: inside.map((x) => [x.start, x.rows]),
      what: span(inside[0].start, inside[inside.length - 1].start), whose: 'the selection',
      question: `The rows of ${f.name} per week, the weeks of ${span(inside[0].start, inside[inside.length - 1].start)}.`,
      partitions: `${inside.length} weeks of ${R.title}, through ${f.name}`,
    };
  }

  // Nulls on a field (DEC-ED-98). The query of the EDA-Probe: its empty and its filled rows per value of each Key Field
  // ticked, all groupings in one read (OP-ED-56), a date in its forks and a number in its bins as Data Hub cut them, an
  // id or a text with many values in its 9 values with the most empty rows and the rest. Zoom into this on a selection:
  // its empty rows where the value selected holds; on its few empty rows: the rows themselves. Both give the grain, the
  // field and every Key Field ticked, the oldest first. Its numbers are those of EDAV2.nulls, so that the query and the
  // treemap agree.
  function nulls(which, R, p, f, part) {
    const N = window.EDAV2.nulls;
    if (!N.has(which, f.name)) return null;
    const I = N.info(which, f.name);
    const lit = (x) => (typeof x === 'number' ? String(x) : `'${String(x).replace(/'/g, "\\'")}'`);
    const colOf = (n) => (/_at$/.test(n) ? `date(${n}, 'Europe/Brussels')` : n);
    const cond = (c) => ({
      isNull: () => `${c.field} is null`, eq: () => `${c.field} = ${lit(c.values[0])}`, ge: () => `${c.field} >= ${lit(c.values[0])}`,
      lt: () => `${c.field} < ${lit(c.values[0])}`, between: () => `${colOf(c.field)} between '${c.values[0]}' and '${c.values[1]}'`,
      notIn: () => `${c.field} not in (${c.values.map(lit).join(', ')})`,
    })[c.op]();
    if (!part) {
      if (!I.empty || I.few || !I.boxes.length) {
        return {
          sql: [`-- ${p.name} on ${f.name}: its empty and its filled rows.`, 'select', `  countif(${f.name} is null) as empty_rows,`, `  countif(${f.name} is not null) as filled_rows`, `from ${TABLE(R)}`],
          cols: [{ name: 'empty_rows', type: 'INT64' }, { name: 'filled_rows', type: 'INT64' }],
          rows: [[I.empty, I.total - I.empty]],
          question: `${p.name} on ${f.name}: its empty and its filled rows.`,
          partitions: `the whole of ${R.title}`,
        };
      }
      // The value of each row in a Key Field, as the treemap groups it.
      const valueOf = (k) => {
        const cut = k.values.filter((v) => !v.none);
        if (k.kind === 'date') return [`case when ${k.name} is null then '(empty)'`, ...cut.slice(0, -1).map((v) => `        when ${colOf(k.name)} <= '${v.to}' then '${v.label}'`), `        else '${cut[cut.length - 1].label}' end`].join('\n');
        if (k.kind === 'number') return [`case when ${k.name} is null then '(empty)'`, ...cut.slice(0, -1).map((v) => `        when ${k.name} < ${v.hi} then '${v.label}'`), `        else '${cut[cut.length - 1].label}' end`].join('\n');
        return `coalesce(${k.name}, '(empty)')`;
      };
      const sql = [
        `-- ${p.name} on ${f.name}: its empty and its filled rows per value of each Key Field ticked, all in one read.`,
        '-- A date in forks and a number in bins, as Data Hub cut them; an id or a text with many values keeps its 9 values',
        '-- with the most empty rows, the others counted as the rest.',
        'with grouped as (',
        '  select',
        `    ${f.name} is null as is_empty,`,
        '    [',
        ...I.boxes.map((k, i) => `      struct('${k.name}'${i === 0 ? ' as key_field' : ''}, ${valueOf(k)}${i === 0 ? ' as value' : ''})${i === I.boxes.length - 1 ? '' : ','}`),
        '    ] as key_fields',
        `  from ${TABLE(R)}`,
        '),',
        'counted as (',
        '  select k.key_field, k.value, countif(is_empty) as empty_rows, countif(not is_empty) as filled_rows',
        '  from grouped, unnest(key_fields) as k',
        '  group by 1, 2',
        '),',
        'ranked as (',
        '  select',
        '    *,',
        '    row_number() over (partition by key_field order by empty_rows desc, filled_rows desc) as place,',
        '    count(*) over (partition by key_field) as value_count',
        '  from counted',
        ')',
        'select',
        '  key_field,',
        `  if(value_count <= 10 or place <= 9, value, concat('the rest of the ', format("%'d", value_count - 9), ' values')) as value,`,
        '  sum(empty_rows) as empty_rows,',
        '  sum(filled_rows) as filled_rows',
        'from ranked',
        'group by 1, 2',
        'order by 1, 3 desc',
      ];
      const rows = [...I.boxes].sort((a, b) => a.name.localeCompare(b.name))
        .flatMap((k) => [...k.values].sort((a, b) => b.e - a.e || (b.n - b.e) - (a.n - a.e)).map((v) => [k.name, v.label, v.e, v.n - v.e]));
      return {
        sql, rows,
        cols: [{ name: 'key_field', type: 'STRING' }, { name: 'value', type: 'STRING' }, { name: 'empty_rows', type: 'INT64' }, { name: 'filled_rows', type: 'INT64' }],
        question: `${p.name} on ${f.name}: its empty and its filled rows per value of each Key Field ticked.`,
        partitions: `the whole of ${R.title}`,
      };
    }
    // The empty rows of a selection, or the few empty rows, as the result shows them.
    const { cols, rows } = N.rowsOf(which, f.name, part);
    const box = part.kind === 'sel' ? I.boxes.find((k) => k.name === part.key) : null;
    const v = box && box.values.find((x) => x.label === part.value);
    if (part.kind === 'sel' && !v) return null;
    const by = cols.some((c) => c.name === 'created_at') && f.name !== 'created_at' ? 'created_at' : cols[0].name;
    const is = v && (v.none ? 'is empty as well' : v.rest ? `is one of the other ${v.count.toLocaleString('en-GB')} values` : `is ${v.label}`);
    const sql = [
      v ? `-- ${p.name} on ${f.name}, zoomed into what is selected: its empty rows where ${box.name} ${is},`
        : `-- ${p.name} on ${f.name}: its ${I.empty} empty rows, too few for the treemap, the rows themselves,`,
      '-- with the grain and every Key Field ticked, the oldest first.',
      'select',
      ...cols.map((c, i) => `  ${c.name}${i === cols.length - 1 ? '' : ','}`),
      `from ${TABLE(R)}`,
      `where ${f.name} is null`,
      ...(v ? v.cond.map((c) => `  and ${cond(c)}`) : []),
      `order by ${by}`,
    ];
    return {
      sql, cols, rows,
      what: v ? `${box.name} ${v.label}` : `its ${I.empty} empty rows`,
      whose: v ? 'the selection' : 'its few empty rows',
      question: v ? `Which rows leave ${f.name} empty, where ${box.name} ${is}?` : `The ${I.empty} rows that leave ${f.name} empty.`,
      partitions: `the whole of ${R.title}`,
    };
  }

  // Another EDA-Probe, not designed in edaV2 yet, or one drawn on another field of this prototype: the values of its
  // field counted, as a stand-in for its SQL. A date of the aggregate holds Mondays only, a row per week, its weeks as
  // Date range has them.
  function generic(which, R, p, f) {
    const r = rng(f.name.length * 31 + p.id.length);
    const total = RES[which].rows;
    const weekly = R.type === 'aggregate';
    let sql; let cols; let rows;
    if (f.kind === 'number') {
      sql = ['select', `  div(${f.name}, 10) * 10 as bin_from,`, '  count(*) as row_count', `from ${TABLE(R)}`, `where ${f.name} is not null`, 'group by bin_from', 'order by bin_from'];
      cols = [{ name: 'bin_from', type: 'INT64' }, { name: 'row_count', type: 'INT64' }];
      let left = total;
      rows = Array.from({ length: 42 }, (_, i) => { const k = i === 41 ? left : Math.round(left * (i < 2 ? 0.34 : 0.16) * (0.8 + 0.4 * r())); left -= k; return [i * 10, Math.max(0, k)]; });
    } else if (f.kind === 'date') {
      sql = ['select', `  ${dayOf(f.name, /_at$/.test(f.name))} as on_day,`, '  count(*) as row_count', `from ${TABLE(R)}`, 'group by on_day', 'order by on_day'];
      cols = [{ name: 'on_day', type: 'DATE' }, { name: 'row_count', type: 'INT64' }];
      rows = weekly
        ? window.EDAV2.daterange.info(which, 'week_start').steps.filter((x) => x.rows).slice(-52).map((x) => [x.start, x.rows])
        : Array.from({ length: 365 }, (_, i) => [iso(ms('2025-12-05') + i * DAY), Math.round((total / 1100) * (0.7 + 0.6 * r()))]);
    } else {
      sql = ['select', `  ${f.name},`, '  count(*) as row_count', `from ${TABLE(R)}`, `group by ${f.name}`, 'order by row_count desc'];
      cols = [{ name: f.name, type: 'STRING' }, { name: 'row_count', type: 'INT64' }];
      const names = f.name === 'lead_source' ? SOURCES : Array.from({ length: 240 }, (_, i) => `${f.name.replace(/_id$/, '')}-${String(1000 + i * 7)}`);
      let left = total;
      rows = names.map((n, i) => { const k = i === names.length - 1 ? left : Math.round(left * 0.12 * (0.6 + 0.8 * r())); left -= k; return [n, Math.max(0, k)]; }).sort((x, y) => y[1] - x[1]);
      if (f.kind !== 'id') rows.push([null, Math.round(total * 0.004)]);
    }
    const first = p.id === 'volume'
      ? `-- ${p.name} on ${f.name}: in this prototype drawn on created_at of Credit leads and week_start of Weekly lead volume; here its values counted.`
      : `-- ${p.name} on ${f.name}: its SQL is drawn once this EDA-Probe is designed in edaV2; until then its values counted.`;
    return { sql: [first, ...sql], cols, rows, partitions: `the whole of ${R.title}` };
  }

  function queryOf(which, p, f, part, { big = false } = {}) {
    const R = window.EDAV2.model(which).R;
    const v = p.id === 'volume' ? volume(which, R, p, f, part) : p.id === 'daterange' ? daterange(which, R, p, f, part)
      : p.id === 'nulls' ? nulls(which, R, p, f, part) : null;
    const x = v || generic(which, R, p, f);
    const on = v && part;
    return {
      name: on ? `${p.name} · ${x.what}` : `${p.name} · ${f.name}`,
      question: x.question || (!on ? `${p.name} on ${f.name}${p.id === 'volume' && v ? ': its rows per day.' : p.id === 'daterange' && v ? ': its first and last value, against today.' : ', with its settings as they are.'}`
        : part.kind === 'sel' ? `Which lead sources make the rows of ${x.what} on ${f.name}?`
          : `The rows per day of ${f.name}, ${x.what}, as its chart shows them.`),
      project: RES[which].project,
      origin: `From the EDA: ${p.name} · ${f.name}${on ? `, ${x.whose || (part.kind === 'sel' ? 'the selection' : 'what the chart shows')}, ${x.what}` : ''},`,
      ran: RES[which].ran,
      resources: resourcesOf(R),
      sql: x.sql, cols: x.cols, rows: x.rows,
      reads: big ? 840 : RES[which].reads,
      partitions: big ? `${x.partitions}, with every field read` : x.partitions,
    };
  }

  window.EDAV2.queryOf = queryOf;
})();
