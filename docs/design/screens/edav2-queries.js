// edaV2, the queries of the EDA (DEC-ED-80): what the query sheet opens from the page of a cell. The query of an EDA-Probe
// on a field, in the head of its result: its SQL with its settings as they are, over the whole history. On the chart of
// Volume over time, Zoom into this (DEC-ED-86): the same count narrowed to what the chart shows, or to what is selected
// on it, one step finer, per lead source, so that the User sees which sources make the rows of those days. Each is the
// User's own query in the Project of the EDA, reading only the Resource of the EDA. Placeholder content only: the rows of
// Volume over time are the days of its chart (EDAV2.volume.days), so that the query and the chart agree; another
// EDA-Probe, not designed in edaV2 yet, counts the values of its field.
// EDAV2.queryOf(which, probe, field, part, { big }) gives a query for QueryPart and QuerySheet; part is null for the query
// of the EDA-Probe, or { kind: 'view' | 'sel', from, to } for Zoom into this on what the chart shows or on a selection;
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
    weekly: { project: 'EDA · Weekly lead volume', reads: 4, rows: 9840, ran: '2 Dec 2026' },
    leads: { project: 'EDA · Credit leads', reads: 36, rows: 41866, ran: '5 Dec 2026' },
  };
  const SOURCES = ['web', 'app', 'partner', 'fair', 'phone', 'email', 'office', 'referral', 'newsletter', 'search', 'social', 'display',
    'video', 'podcast', 'radio', 'print', 'event', 'campaign', 'calculator', 'chat', 'callback', 'broker', 'notary', 'bank',
    'insurer', 'developer', 'relocation', 'employer', 'student', 'expat', 'investor', 'other'];

  const TABLE = (R) => `\`${R.key}\``;
  // A date of the Resource as the EDA-Probe counts it: a DATE as it is, a TIMESTAMP on its day in Brussels.
  const dayOf = (field, ts) => (ts ? `date(${field}, 'Europe/Brussels')` : field);
  const resourcesOf = (R) => [{ name: R.title, collection: R.collection, level: 3 }];

  // Volume over time on a date (DEC-ED-81): its rows per day, a day without rows included, never a sum. Over the whole
  // history; on what the chart shows; or on a selection, per lead source, the parts adding up to the rows of each day.
  function volume(which, R, p, f, part) {
    if (!window.EDAV2.volume.has(which, f.name)) return null;
    const all = window.EDAV2.volume.days(which, f.name);
    const ts = /_at$/.test(f.name);
    const col = ts ? f.name.replace(/_at$/, '_on') : f.name;
    const [a, b] = part ? [part.from, part.to] : [all[0].start, all[all.length - 1].start];
    const inside = all.filter((d) => d.start >= a && d.start <= b);
    const where = !part ? []
      : ts ? [`  where ${f.name} >= timestamp('${a}', 'Europe/Brussels') and ${f.name} < timestamp('${iso(ms(b) + DAY)}', 'Europe/Brussels')`]
        : [`  where ${f.name} between '${a}' and '${b}'`];
    const days = ['with days as (', `  select ${col}`, `  from unnest(generate_date_array('${a}', '${b}')) as ${col}`, '),'];
    if (!part || part.kind === 'view') {
      const sql = [
        part ? `-- ${p.name} on ${f.name}, zoomed into what its chart shows: the rows per day of ${span(a, b)}, a day without rows included.`
          : `-- ${p.name} on ${f.name}: its rows per day, from its first day to today, a day without rows included.`,
        ...days,
        'counted as (',
        '  select',
        `    ${dayOf(f.name, ts)} as ${col},`,
        '    count(*) as row_count',
        `  from ${TABLE(R)}`,
        ...where,
        `  group by ${col}`,
        ')',
        'select',
        `  ${col},`,
        '  coalesce(counted.row_count, 0) as row_count',
        'from days',
        `left join counted using (${col})`,
        `order by ${col}`,
      ];
      return {
        sql, cols: [{ name: col, type: 'DATE' }, { name: 'row_count', type: 'INT64' }],
        rows: inside.map((d) => [d.start, d.rows]),
        what: span(a, b),
        partitions: `${inside.length} of ${all.length} days of ${R.title}, through ${f.name}`,
      };
    }
    // A selection: its days per lead source; a day without rows stays, without a source.
    const sql = [
      `-- ${p.name} on ${f.name}, zoomed into what is selected on its chart: the rows of ${span(a, b)},`,
      '-- per day and per lead source, to see which sources make them. A day without rows stays, without a source.',
      ...days,
      'counted as (',
      '  select',
      `    ${dayOf(f.name, ts)} as ${col},`,
      '    lead_source,',
      '    count(*) as row_count',
      `  from ${TABLE(R)}`,
      ...where,
      `  group by ${col}, lead_source`,
      ')',
      'select',
      `  ${col},`,
      '  lead_source,',
      '  coalesce(counted.row_count, 0) as row_count',
      'from days',
      `left join counted using (${col})`,
      `order by ${col}, row_count desc`,
    ];
    const rows = [];
    inside.forEach((d) => {
      if (!d.rows) { rows.push([d.start, null, 0]); return; }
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
      partitions: `${inside.length} of ${all.length} days of ${R.title}, through ${f.name}`,
    };
  }

  // Another EDA-Probe, not designed in edaV2 yet: the values of its field counted, as a stand-in for its SQL. A date of
  // the aggregate holds Mondays only, a row per week; Volume over time on it waits for a decision (OP-ED-50).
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
        ? Array.from({ length: 52 }, (_, i) => [iso(ms('2025-12-08') + i * 7 * DAY), 32 - (r() < 0.12 ? 1 : 0)])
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
      ? `-- ${p.name} on ${f.name}: its rows come once a week, and its result waits for a decision on such a date; until then its rows counted per day.`
      : `-- ${p.name} on ${f.name}: its SQL is drawn once this EDA-Probe is designed in edaV2; until then its values counted.`;
    return { sql: [first, ...sql], cols, rows, partitions: `the whole of ${R.title}` };
  }

  function queryOf(which, p, f, part, { big = false } = {}) {
    const R = window.EDAV2.model(which).R;
    const v = p.id === 'volume' ? volume(which, R, p, f, part) : null;
    const x = v || generic(which, R, p, f);
    const on = v && part;
    return {
      name: on ? `${p.name} · ${x.what}` : `${p.name} · ${f.name}`,
      question: !on ? `${p.name} on ${f.name}${v ? ': its rows per day.' : ', with its settings as they are.'}`
        : part.kind === 'sel' ? `Which lead sources make the rows of ${x.what} on ${f.name}?`
          : `The rows per day of ${f.name}, ${x.what}, as its chart shows them.`,
      project: RES[which].project,
      origin: `From the EDA: ${p.name} · ${f.name}${on ? `, ${part.kind === 'sel' ? 'the selection' : 'what the chart shows'}, ${x.what}` : ''},`,
      ran: RES[which].ran,
      resources: resourcesOf(R),
      sql: x.sql, cols: x.cols, rows: x.rows,
      reads: big ? 840 : RES[which].reads,
      partitions: big ? `${x.partitions}, with every field read` : x.partitions,
    };
  }

  window.EDAV2.queryOf = queryOf;
})();
