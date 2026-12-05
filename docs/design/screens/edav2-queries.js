// edaV2, the queries of the EDA (DEC-ED-80): what the query sheet opens from the page of a cell. The query of an EDA-Probe
// on a field, in the head of its result: its SQL with its settings as they are, over the whole history; and the query of a
// selection on its chart, a finding: the same count narrowed to what is selected, one step finer, per lead source, so
// that the User sees which sources make the difference. Each is the User's own query in the Project of the EDA, reading
// only the Resource of the EDA. Placeholder content only: the rows of Volume over time follow the same placeholder
// numbers as its chart in edav2-volume.js, so that the query and the chart agree; another EDA-Probe, not designed in
// edaV2 yet, counts the values of its field.
// EDAV2.queryOf(which, probe, field, selection, { big }) gives a query for QueryPart and QuerySheet; big makes it read
// 840 MB, to show the approval of a run above 100 MB. EDAV2.selectionOf(which, field, from, to) gives the selection of
// the chart from the condition it was read as, so that the page of a cell, opened again from its address, selects it
// again; null where there is no chart.
(() => {
  const DAY = 86400000;
  const ms = (d) => Date.parse(`${d}T00:00:00Z`);
  const iso = (t) => new Date(t).toISOString().slice(0, 10);
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const day = (d) => { const [y, m, dd] = d.split('-'); return `${+dd} ${MONTHS[+m - 1]} ${y}`; };
  const rng = (s) => () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };

  const RES = {
    weekly: { project: 'EDA · Weekly lead volume', reads: 4, rows: 9840, ran: '2 Dec 2026' },
    leads: { project: 'EDA · Credit leads', reads: 36, rows: 48210, ran: '5 Dec 2026' },
  };
  const SOURCES = ['web', 'app', 'partner', 'fair', 'phone', 'email', 'office', 'referral', 'newsletter', 'search', 'social', 'display',
    'video', 'podcast', 'radio', 'print', 'event', 'campaign', 'calculator', 'chat', 'callback', 'broker', 'notary', 'bank',
    'insurer', 'developer', 'relocation', 'employer', 'student', 'expat', 'investor', 'other'];

  // The same placeholder numbers as the chart of Volume over time (edav2-volume.js): per period its rows, and for the
  // aggregate the sum of lead_count.
  const SERIES = {};
  {
    const r = rng(7); const values = [];
    for (let k = 0; k < 308; k++) {
      const d = iso(ms('2021-01-11') + k * 7 * DAY);
      let rows = d < '2025-03-03' ? 31 : 32;
      const x = r(); if (x < 0.1) rows -= 1; else if (x > 0.92) rows += 1;
      let sum = (520 + k * 0.9) * (0.92 + 0.16 * r());
      const md = d.slice(5);
      if (md >= '12-21' && md <= '12-31') sum *= 0.55; else if (md <= '01-07') sum *= 0.8;
      if (d === '2025-10-13') { rows = 33; sum += 412; }
      if (d === '2026-10-26') { rows = 23; sum *= 0.7; }
      if (d === '2026-11-30') sum *= 0.4;
      values.push({ start: d, rows, sum: Math.round(sum) });
    }
    SERIES['weekly|week_start'] = { unit: 7, values, first: '2021-01-11', last: '2026-11-30' };
  }
  {
    const r = rng(11); const values = [];
    for (let k = 0, t = ms('2024-04-15'); t <= ms('2026-11-30'); k++, t += 7 * DAY) {
      const d = iso(t);
      let rows = 32 + (r() < 0.12 ? -1 : 0);
      let sum = (690 + k * 0.9) * (0.92 + 0.16 * r());
      const md = d.slice(5);
      if (md >= '12-28' || md <= '01-04') sum *= 0.6;
      if (d === '2025-09-08') { rows = 0; sum = 0; }
      if (d === '2025-09-15') { rows = 64; sum *= 2; }
      values.push({ start: d, rows, sum: Math.round(sum) });
    }
    SERIES['weekly|loaded_at'] = { unit: 7, values, first: '2024-04-15', last: '2026-11-30' };
  }
  {
    const r = rng(23); const values = [];
    for (let t = ms('2023-01-02'); t <= ms('2026-12-05'); t += DAY) {
      const d = iso(t);
      const wd = new Date(t).getUTCDay();
      let rows = ((wd === 0 || wd === 6 ? 14 : 38) + (t - ms('2023-01-02')) / DAY * 0.004) * (0.8 + 0.4 * r());
      if (d === '2026-12-05') rows *= 0.4;
      values.push({ start: d, rows: Math.round(rows) });
    }
    SERIES['leads|created_at'] = { unit: 1, values, first: '2023-01-02', last: '2026-12-05' };
  }

  const TABLE = (R) => `\`${R.key}\``;
  // A date of the Resource as the probe counts it: a DATE as it is, a TIMESTAMP on its day in Brussels; a week starts on
  // Monday.
  const periodOf = (field, ts, unit) => {
    const d = ts ? `date(${field}, 'Europe/Brussels')` : field;
    return unit === 7 && ts ? `date_trunc(${d}, week(monday))` : d;
  };
  const resourcesOf = (R) => [{ name: R.title, collection: R.collection, level: 3 }];

  // Volume over time on a date: its rows per period over the whole history, a period without rows included.
  function volume(which, R, p, f, sel) {
    const s = SERIES[`${which}|${f.name}`];
    if (!s) return null;
    const ts = /_at$/.test(f.name);
    const unit = s.unit === 7 ? 'week' : 'day';
    const col = unit === 'week' ? (ts ? 'loaded_week' : 'week') : 'created_on';
    const sum = which === 'weekly';
    if (!sel) {
      const sql = [
        `-- ${p.name} on ${f.name}, as its settings are: the rows per ${unit}, a ${unit} without rows included.`,
        `-- Count the rows per: ${unit} · Periods that may be empty: none`,
        'with periods as (',
        `  select ${col}`,
        `  from unnest(generate_date_array('${s.first}', '${s.last}', interval 1 ${unit})) as ${col}`,
        '),',
        'counted as (',
        '  select',
        `    ${periodOf(f.name, ts, s.unit)} as ${col},`,
        `    count(*) as row_count${sum ? ',' : ''}`,
        ...(sum ? ['    sum(lead_count) as lead_count'] : []),
        `  from ${TABLE(R)}`,
        `  group by ${col}`,
        ')',
        'select',
        `  ${col},`,
        `  coalesce(counted.row_count, 0) as row_count${sum ? ',' : ''}`,
        ...(sum ? ['  coalesce(counted.lead_count, 0) as lead_count'] : []),
        'from periods',
        `left join counted using (${col})`,
        `order by ${col}`,
      ];
      return {
        sql, cols: [{ name: col, type: 'DATE' }, { name: 'row_count', type: 'INT64' }, ...(sum ? [{ name: 'lead_count', type: 'INT64' }] : [])],
        rows: s.values.map((v) => [v.start, v.rows, ...(sum ? [v.sum] : [])]),
        partitions: `${s.values.length} of ${s.values.length} ${unit}s of ${R.title}, through ${f.name}`,
      };
    }
    // A selection: the same count, narrowed to it and per lead source, a source split of the rows of each period.
    const [c] = sel.conds;
    const [a, b] = c.op === 'eq' ? [c.values[0], c.values[0]] : c.values;
    const inside = s.values.filter((v) => v.start >= a && v.start <= (s.unit === 7 && ts ? iso(ms(b) - 6 * DAY) : b));
    const what = inside.length === 1 ? `the ${unit} of ${day(inside[0].start)}` : `the ${unit}s of ${day(inside[0].start)} to ${day(inside[inside.length - 1].start)}`;
    const where = ts
      ? `where ${f.name} >= timestamp('${a}', 'Europe/Brussels') and ${f.name} < timestamp('${iso(ms(b) + DAY)}', 'Europe/Brussels')`
      : c.op === 'eq' ? `where ${f.name} = '${a}'` : `where ${f.name} between '${a}' and '${b}'`;
    const sql = [
      `-- ${p.name} on ${f.name}, narrowed to what is selected on its chart: ${what},`,
      '-- per lead source, to see which sources make the difference.',
      'select',
      `  ${periodOf(f.name, ts, s.unit)} as ${col},`,
      '  lead_source,',
      `  count(*) as row_count${sum ? ',' : ''}`,
      ...(sum ? ['  sum(lead_count) as lead_count'] : []),
      `from ${TABLE(R)}`,
      where,
      `group by ${col}, lead_source`,
      `order by ${col}, row_count desc`,
    ];
    const rows = [];
    inside.forEach((v) => {
      const r = rng(ms(v.start) / DAY + 3);
      if (sum) {
        // The aggregate holds a row per lead source a week: its sources, their leads adding up to the week's.
        const names = SOURCES.slice(0, Math.min(SOURCES.length, v.rows)).filter((n) => v.start >= '2025-03-03' || n !== 'partner');
        while (names.length < v.rows) names.push(`partner${names.length - SOURCES.length + 2}`);
        const w = names.map((n, i) => 1 / (i + 1.4) * (0.7 + 0.6 * r()));
        const tot = w.reduce((x, y) => x + y, 0);
        let left = v.sum;
        const parts = w.map((x, i) => { const n = i === w.length - 1 ? left : Math.round(v.sum * x / tot); left -= n; return Math.max(0, n); });
        names.map((n, i) => [v.start, n, n === 'partner' && v.start === '2025-10-13' ? 2 : 1, parts[i]]).sort((x, y) => y[3] - x[3]).forEach((x) => rows.push(x));
      } else {
        // The event holds a row per credit lead: the leads of a day, per source.
        const w = SOURCES.slice(0, 12).map((n, i) => [n, 1 / (i + 1.2) * (0.7 + 0.6 * r())]);
        const tot = w.reduce((x, y) => x + y[1], 0);
        let left = v.rows;
        w.map(([n, x], i) => { const k = i === w.length - 1 ? left : Math.round(v.rows * x / tot); left -= k; return [v.start, n, Math.max(0, k)]; })
          .filter((x) => x[2] > 0).sort((x, y) => y[2] - x[2]).forEach((x) => rows.push(x));
      }
    });
    return {
      sql, cols: [{ name: col, type: 'DATE' }, { name: 'lead_source', type: 'STRING' }, { name: 'row_count', type: 'INT64' }, ...(sum ? [{ name: 'lead_count', type: 'INT64' }] : [])],
      rows, what,
      partitions: `${inside.length} of ${s.values.length} ${unit}s of ${R.title}, through ${f.name}`,
    };
  }

  // Another EDA-Probe, not designed in edaV2 yet: the values of its field counted, as a stand-in for its SQL.
  function generic(which, R, p, f) {
    const r = rng(f.name.length * 31 + p.id.length);
    const total = RES[which].rows;
    let sql; let cols; let rows;
    if (f.kind === 'number') {
      sql = ['select', `  div(${f.name}, 10) * 10 as bin_from,`, '  count(*) as row_count', `from ${TABLE(R)}`, `where ${f.name} is not null`, 'group by bin_from', 'order by bin_from'];
      cols = [{ name: 'bin_from', type: 'INT64' }, { name: 'row_count', type: 'INT64' }];
      let left = total;
      rows = Array.from({ length: 42 }, (_, i) => { const k = i === 41 ? left : Math.round(left * (i < 2 ? 0.34 : 0.16) * (0.8 + 0.4 * r())); left -= k; return [i * 10, Math.max(0, k)]; });
    } else if (f.kind === 'date') {
      sql = ['select', `  ${periodOf(f.name, /_at$/.test(f.name), 1)} as on_day,`, '  count(*) as row_count', `from ${TABLE(R)}`, 'group by on_day', 'order by on_day'];
      cols = [{ name: 'on_day', type: 'DATE' }, { name: 'row_count', type: 'INT64' }];
      rows = Array.from({ length: 365 }, (_, i) => [iso(ms('2025-12-05') + i * DAY), Math.round(total / 1400 * (0.7 + 0.6 * r()))]);
    } else {
      sql = ['select', `  ${f.name},`, '  count(*) as row_count', `from ${TABLE(R)}`, `group by ${f.name}`, 'order by row_count desc'];
      cols = [{ name: f.name, type: 'STRING' }, { name: 'row_count', type: 'INT64' }];
      const names = f.name === 'lead_source' ? SOURCES : Array.from({ length: 240 }, (_, i) => `${f.name.replace(/_id$/, '')}-${String(1000 + i * 7)}`);
      let left = total;
      rows = names.map((n, i) => { const k = i === names.length - 1 ? left : Math.round(left * 0.12 * (0.6 + 0.8 * r())); left -= k; return [n, Math.max(0, k)]; }).sort((x, y) => y[1] - x[1]);
      if (f.kind !== 'id') rows.push([null, Math.round(total * 0.004)]);
    }
    return {
      sql: [`-- ${p.name} on ${f.name}: its SQL is drawn once this EDA-Probe is designed in edaV2; until then its values counted.`, ...sql],
      cols, rows, partitions: `the whole of ${R.title}`,
    };
  }

  function queryOf(which, p, f, sel, { big = false } = {}) {
    const R = window.EDAV2.model(which).R;
    const x = (p.id === 'volume' && volume(which, R, p, f, sel)) || generic(which, R, p, f);
    const name = sel ? `${p.name} · ${x.what}` : `${p.name} · ${f.name}`;
    return {
      name,
      question: sel ? `Which lead sources make ${x.what} on ${f.name}?` : `${p.name} on ${f.name}, with its settings as they are.`,
      project: RES[which].project,
      origin: `From the EDA: ${p.name} · ${f.name}${sel ? `, ${x.what}` : ''},`,
      ran: RES[which].ran,
      resources: resourcesOf(R),
      sql: x.sql, cols: x.cols, rows: x.rows,
      reads: big ? 840 : RES[which].reads,
      partitions: big ? `${x.partitions}, with every field read` : x.partitions,
    };
  }

  // A selection as the chart gives it: its range, its condition, and its periods, rows and leads.
  function selectionOf(which, field, from, to) {
    const s = SERIES[`${which}|${field}`];
    if (!s) return null;
    const inside = s.values.filter((v) => v.start >= from && v.start <= to);
    if (!inside.length) return null;
    return {
      range: [ms(from), ms(to) + DAY],
      conds: [from === to ? { field, op: 'eq', values: [from] } : { field, op: 'between', values: [from, to] }],
      periods: inside.length, noun: s.unit === 7 ? ['week', 'weeks'] : ['day', 'days'],
      rows: inside.reduce((x, v) => x + v.rows, 0), sum: which === 'weekly' ? inside.reduce((x, v) => x + v.sum, 0) : null,
      current: inside.some((v) => v.start === s.last),
    };
  }

  window.EDAV2.queryOf = queryOf;
  window.EDAV2.selectionOf = selectionOf;
})();
