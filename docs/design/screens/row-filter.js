/* The Row filter (DEC-RC-44, decided as drawn in DEC-UX-422). Prototype only.
   Which rows, as conditions joined by and, without grouping. Each condition has three parts: a field, chosen from every
   field of the Resource; an operator, of those its data type allows; and the value to match on, which the checks on null
   do without. A condition is kept as { field, op, values }, and always becomes a condition of a query with parameters.
   window.RowFilter.mount(host, { fields, conditions, onChange }) draws it; sentence, chips, sql and stored read it back. */
(() => {
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const MON = { jan: 1, feb: 2, mar: 3, mrt: 3, apr: 4, may: 5, mei: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, okt: 10, nov: 11, dec: 12 };

  // ── Data types: what a field allows ──
  // text, whole numbers, exact decimals, floating numbers, true or false, a day, a moment (compared on its day).
  const kindOf = (type) => {
    const t = String(type || '').toUpperCase();
    return { STRING: 'text', INT64: 'int', NUMERIC: 'decimal', BIGNUMERIC: 'decimal', FLOAT64: 'float', BOOL: 'bool', DATE: 'date', DATETIME: 'moment', TIMESTAMP: 'moment' }[t] || null;
  };
  const family = (k) => (k === 'text' ? 'text' : k === 'bool' ? 'bool' : k === 'date' || k === 'moment' ? 'date' : k ? 'num' : null);
  const whyNot = (type) => (/^ARRAY/i.test(type) ? 'A list of values: it has no one value to compare'
    : /^STRUCT/i.test(type) ? 'A record of fields: it has no one value to compare'
      : /^JSON/i.test(type) ? 'JSON: it has no one value to compare' : 'Its type has no value to compare');

  // ── Operators: the symbol, as written in a query, and the words that read as a sentence, per family ──
  const OPS = {
    eq: { sym: '=', sql: '=', n: 1, keys: ['='], words: { any: 'is', date: 'is on' } },
    ne: { sym: '≠', sql: '!=', n: 1, keys: ['!=', '<>'], words: { any: 'is not', date: 'is not on' }, hint: 'leaves out the rows without a value', nullsOut: true },
    lt: { sym: '<', sql: '<', n: 1, keys: ['<'], words: { num: 'is less than', date: 'is before' } },
    le: { sym: '≤', sql: '<=', n: 1, keys: ['<='], words: { num: 'is at most', date: 'is on or before' } },
    gt: { sym: '>', sql: '>', n: 1, keys: ['>'], words: { num: 'is more than', date: 'is after' } },
    ge: { sym: '≥', sql: '>=', n: 1, keys: ['>='], words: { num: 'is at least', date: 'is on or after' } },
    between: { sym: 'between', n: 2, keys: ['between'], words: { num: 'is between … and …', date: 'is from … until …' }, hint: 'both ends included' },
    in: { sym: 'in', n: 'list', keys: ['in'], words: { any: 'is one of' } },
    notIn: { sym: 'not in', n: 'list', keys: ['not in'], words: { any: 'is none of' }, hint: 'leaves out the rows without a value', nullsOut: true },
    contains: { sym: 'contains', n: 1, keys: ['contains', 'like'], words: { any: 'contains' }, hint: 'upper and lower case alike' },
    isNull: { sym: 'is null', n: 0, keys: ['is null', 'null'], words: { any: 'is null' }, hint: 'has no value' },
    notNull: { sym: 'is not null', n: 0, keys: ['is not null', 'not null'], words: { any: 'is not null' }, hint: 'has a value' },
  };
  const DATE_OPS = ['eq', 'ne', 'lt', 'le', 'gt', 'ge', 'between', 'isNull', 'notNull'];
  const ALLOWED = {
    text: ['eq', 'ne', 'in', 'notIn', 'contains', 'isNull', 'notNull'],
    int: ['eq', 'ne', 'lt', 'le', 'gt', 'ge', 'between', 'in', 'notIn', 'isNull', 'notNull'],
    decimal: ['eq', 'ne', 'lt', 'le', 'gt', 'ge', 'between', 'isNull', 'notNull'],
    float: ['lt', 'le', 'gt', 'ge', 'between', 'isNull', 'notNull'],
    bool: ['eq', 'isNull', 'notNull'],
    date: DATE_OPS,
    moment: DATE_OPS,
  };
  const DEFAULT = { text: 'eq', int: 'eq', decimal: 'eq', float: 'ge', bool: 'eq', date: 'between', moment: 'between' };
  // "is from … until …": the whole phrase in the list of operators; in the row its first words, and the word between the ends.
  const wordsOf = (op, kind) => { const w = OPS[op].words; return w[family(kind)] || w.any || ''; };
  const headOf = (op, kind) => wordsOf(op, kind).split(' … ')[0];
  const joinOf = (op, kind) => (wordsOf(op, kind).split(' … ')[1] || '').replace(/\s*…$/, '');

  // ── Values: typed as a person writes them, kept as the data type has them ──
  const day = (d) => { if (!d) return ''; const [y, m, dd] = d.split('-'); return `${+dd} ${MONTHS[+m - 1]} ${y}`; };
  // A day, read day first as Data Hub's date field does (DEC-UX-399): 2 Mar 2026, 2 maart 2026, 2/3/2026 or 2026-03-02.
  function parseDay(t) {
    t = String(t ?? '').trim().toLowerCase();
    if (!t) return '';
    let x; let y; let m; let d;
    if ((x = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/))) [y, m, d] = [+x[1], +x[2], +x[3]];
    else if ((x = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/))) [d, m, y] = [+x[1], +x[2], +x[3]];
    else if ((x = t.match(/^(\d{1,2})\s+([a-z]{3})[a-z]*\.?\s+(\d{4})$/)) && MON[x[2]]) [d, m, y] = [+x[1], MON[x[2]], +x[3]];
    else return null;
    const dt = new Date(Date.UTC(y, m - 1, d));
    return dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d ? dt.toISOString().slice(0, 10) : null;
  }
  // A number, with a point or a comma as its decimal sign, without a separator of thousands.
  function parseNum(t, kind) {
    t = String(t ?? '').trim();
    if (!t) return '';
    if (!t.includes('.') && (t.match(/,/g) || []).length === 1) t = t.replace(',', '.');
    if (kind === 'int' ? !/^-?\d+$/.test(t) : !/^-?\d+(\.\d+)?$/.test(t)) return null;
    return Number(t);
  }
  const parse = (t, kind) => (family(kind) === 'date' ? parseDay(t) : family(kind) === 'num' ? parseNum(t, kind) : String(t ?? ''));
  const show = (v, kind) => (family(kind) === 'date' ? day(v) : String(v));
  const empty = (v) => v === '' || v === undefined;
  const badText = (kind) => (kind === 'int' ? 'A whole number, such as 12' : family(kind) === 'num' ? 'A number, such as 2.5' : 'A day, such as 2 Mar 2026');
  const fieldOf = (fields, name) => fields.find((f) => f.name === name);

  // What a condition still needs, in one line; '' when it is complete.
  function problem(c, fields) {
    if (!c.field) return 'Choose a field';
    const f = fieldOf(fields, c.field);
    if (!f) return `${c.field} is no longer a field of this Resource`;
    const kind = kindOf(f.type); const op = OPS[c.op];
    if (!kind) return 'This field has no value to compare';
    if (!op || !ALLOWED[kind].includes(c.op)) return 'Choose an operator';
    if (op.n === 0) return '';
    if (kind === 'bool') return typeof c.values[0] === 'boolean' ? '' : 'Choose true or false';
    if (op.n === 'list') {
      const pending = (c._pending || '').trim();
      if (pending) return parse(pending, kind) === null ? badText(kind) : `Press Enter to add ${pending}`;
      return c.values.length ? '' : 'Give at least one value';
    }
    const vs = [0, 1].slice(0, op.n).map((i) => c.values[i]);
    if (vs.some(empty)) return op.n === 2 ? (family(kind) === 'date' ? 'Give the first and the last day' : 'Give both ends') : 'Give a value';
    if (vs.some((v) => v === null)) return badText(kind);
    if (op.n === 2 && vs[0] > vs[1]) return family(kind) === 'date' ? 'The first day comes after the last' : 'The first end is larger than the last';
    return '';
  }
  const complete = (conds, fields) => conds.every((c) => !problem(c, fields));

  // ── Read back: in words, short, as the condition of a query, as kept ──
  function sentence(conds, fields) {
    if (!conds.length) return 'every row';
    return `the rows where ${conds.map((c) => condWords(c, fields)).join(' <b>and</b> ')}`;
  }
  function condWords(c, fields) {
    const f = fieldOf(fields, c.field); const kind = kindOf(f?.type);
    if (!f || !OPS[c.op]) return `<span class="mono">${esc(c.field || '…')}</span> …`;
    const m = (x) => `<span class="mono">${esc(x)}</span>`;
    const val = (v) => (empty(v) || v === null ? '…' : family(kind) === 'date' ? day(v) : m(show(v, kind)));
    const name = kind === 'moment' ? `the day of ${m(c.field)}` : m(c.field);
    const n = OPS[c.op].n; const head = headOf(c.op, kind);
    if (n === 0) return `${name} ${head}`;
    if (n === 2) return `${name} ${head} ${val(c.values[0])} ${joinOf(c.op, kind)} ${val(c.values[1])}`;
    if (n === 'list') return `${name} ${head} ${(c.values.length ? c.values : ['']).map(val).join(', ')}`;
    return `${name} ${head} ${val(c.values[0])}`;
  }
  const range = (a, b) => {
    if (!a || !b) return `${day(a) || '…'} – ${day(b) || '…'}`;
    const [ya, ma, da] = a.split('-'); const [yb, mb, db] = b.split('-');
    if (ya === yb && ma === mb) return `${+da}–${+db} ${MONTHS[+mb - 1]} ${yb}`;
    if (ya === yb) return `${+da} ${MONTHS[+ma - 1]} – ${+db} ${MONTHS[+mb - 1]} ${yb}`;
    return `${day(a)} – ${day(b)}`;
  };
  function chips(conds, fields, { every = 'Every row' } = {}) {
    if (!conds.length) return `<span class="rf-chip">${esc(every)}</span>`;
    return conds.map((c) => {
      const f = fieldOf(fields, c.field); const kind = kindOf(f?.type); const op = OPS[c.op];
      if (!f || !op) return `<span class="rf-chip"><span class="mono">${esc(c.field || '…')}</span></span>`;
      const date = family(kind) === 'date';
      const v = (x) => (date ? day(x) : `<span class="mono">${esc(show(x, kind))}</span>`);
      let rest;
      if (op.n === 0) rest = `<span class="rf-sym">${op.sym}</span>`;
      else if (c.op === 'between') rest = date ? range(c.values[0], c.values[1]) : `${v(c.values[0])}–${v(c.values[1])}`;
      else if (op.n === 'list') rest = `<span class="rf-sym">${op.sym}</span> ${c.values.slice(0, 3).map(v).join(', ')}${c.values.length > 3 ? ` +${c.values.length - 3}` : ''}`;
      else rest = `<span class="rf-sym">${op.sym}</span> ${v(c.values[0])}`;
      return `<span class="rf-chip" title="${esc(condWords(c, fields).replace(/<[^>]+>/g, ''))}">${date ? '<i class="ph ph-calendar-blank" aria-hidden="true"></i>' : ''}<span class="mono">${esc(c.field)}</span> ${rest}</span>`;
    }).join('');
  }
  function sql(conds, fields) {
    const params = [];
    const p = (value, type) => { params.push({ name: `p${params.length + 1}`, type, value }); return `@p${params.length}`; };
    const parts = conds.filter((c) => fieldOf(fields, c.field) && OPS[c.op]).map((c) => {
      const t = fieldOf(fields, c.field).type.toUpperCase(); const kind = kindOf(t);
      const col = t === 'TIMESTAMP' ? `date(${c.field}, 'Europe/Brussels')` : t === 'DATETIME' ? `date(${c.field})` : c.field;
      const pt = family(kind) === 'date' ? 'DATE' : t;
      switch (c.op) {
        case 'isNull': return `${c.field} is null`;
        case 'notNull': return `${c.field} is not null`;
        case 'between': return `${col} between ${p(c.values[0], pt)} and ${p(c.values[1], pt)}`;
        case 'in': return `${col} in unnest(${p(c.values, `ARRAY<${pt}>`)})`;
        case 'notIn': return `${col} not in unnest(${p(c.values, `ARRAY<${pt}>`)})`;
        case 'contains': return `contains_substr(${c.field}, ${p(c.values[0], 'STRING')})`;
        default: return `${col} ${OPS[c.op].sql} ${p(c.values[0], pt)}`;
      }
    });
    return { where: parts.length ? `where ${parts.join('\n  and ')}` : 'where true', params };
  }
  function sqlHtml(conds, fields) {
    const { where, params } = sql(conds, fields);
    const lines = params.map((x) => `<span class="c">-- @${x.name} ${esc(x.type)} = ${esc(Array.isArray(x.value) ? JSON.stringify(x.value) : String(x.value ?? ''))}</span>`);
    return [esc(where), ...lines].join('\n');
  }
  const stored = (conds) => conds.map((c) => ({ field: c.field, op: c.op, values: OPS[c.op]?.n === 0 ? [] : [...(c.values || [])] }));
  const storedText = (conds) => (conds.length ? `[\n${stored(conds).map((c) => `  { "field": ${JSON.stringify(c.field)}, "op": ${JSON.stringify(c.op)}, "values": [${c.values.map((v) => JSON.stringify(v)).join(', ')}] }`).join(',\n')}\n]` : '[]');

  // ── The component: a condition reads as a sentence, on one line ──
  // A word with an arrow opens a list: the field, the operator, true or false. A day keeps the icon of its calendar.
  // A text or a number is typed where it stands, in a field as wide as what it holds.
  function mount(host, opts) {
    const o = { emptyText: 'No condition: every row.', addText: 'A condition', strict: false, today: '2026-12-05', onChange: () => {}, ...opts };
    const { fields } = o; const conds = o.conditions;
    let open = o.open ? { q: '', ...o.open } : null; // { i, menu: 'field' | 'op' | 'bool' | 'cal', side, q, active, month }
    let typed = ''; let typedAt = 0;
    host.classList.add('rf');
    const kindAt = (i) => kindOf(fieldOf(fields, conds[i].field)?.type);
    const prep = (c) => {
      c.values = c.values || [];
      if (!c._raw) { const k = kindOf(fieldOf(fields, c.field)?.type); c._raw = OPS[c.op]?.n === 'list' || k === 'bool' ? [] : c.values.map((v) => (v === null ? '' : show(v, k))); }
      if (c._pending === undefined) c._pending = '';
    };
    conds.forEach(prep);
    if (open?.menu === 'cal' && !open.month) open.month = monthOf(open.i, open.side);
    const isOpen = (i, menu, side) => !!open && open.i === i && open.menu === menu && (side === undefined || open.side === side);
    const shown = (c) => c._touched || o.strict;
    const badAt = (c, side) => { const k = kindOf(fieldOf(fields, c.field)?.type); return shown(c) && family(k) !== 'text' && (c.values[side] === null || (OPS[c.op]?.n === 2 && problem(c, fields).startsWith('The first'))); };
    const missing = (c, part) => shown(c) && !!problem(c, fields) && part;
    const caret = '<i class="ph ph-caret-down caret" aria-hidden="true"></i>';

    function fieldToken(c, i) {
      const f = fieldOf(fields, c.field);
      return `<span class="rf-slot"><button type="button" class="rf-tok rf-tok-field${f ? '' : ' empty'}${!f && missing(c, true) ? ' bad' : ''}" data-i="${i}" data-menu="field" aria-haspopup="listbox" aria-expanded="${isOpen(i, 'field')}" ${f ? `title="${esc(f.name)} · ${esc(f.type)}"` : ''} aria-label="Field${f ? `: ${esc(f.name)}, ${esc(f.type)}` : ''}">`
        + `<span class="rf-t">${f ? esc(f.name) : 'a field'}</span>${caret}</button>${isOpen(i, 'field') ? fieldMenu(c, i) : ''}</span>`;
    }
    function opToken(c, i, kind) {
      if (!kind) return '';
      const ok = OPS[c.op] && ALLOWED[kind].includes(c.op);
      return `<span class="rf-slot"><button type="button" class="rf-tok rf-tok-op${ok ? '' : ' empty'}" data-i="${i}" data-menu="op" aria-haspopup="listbox" aria-expanded="${isOpen(i, 'op')}" aria-label="Operator${ok ? `: ${esc(OPS[c.op].sym)}, ${esc(wordsOf(c.op, kind))}` : ''}">`
        + `<span class="rf-t">${ok ? esc(headOf(c.op, kind)) : 'how'}</span>${caret}</button>${isOpen(i, 'op') ? opMenu(c, i, kind) : ''}</span>`;
    }
    function fieldMenu(c, i) {
      const search = fields.length > 6 ? `<label class="rf-search"><i class="ph ph-magnifying-glass" aria-hidden="true"></i><input data-i="${i}" data-search="1" value="${esc(open.q || '')}" placeholder="Find a field" aria-label="Find a field" autocomplete="off"></label>` : '';
      return `<div class="rf-pop rf-fmenu" role="listbox" aria-label="Fields">${search}<div class="rf-opts">${fieldOptions(c, i)}</div></div>`;
    }
    function fieldOptions(c, i) {
      const q = (open.q || '').toLowerCase();
      const list = fields.filter((f) => !q || f.name.toLowerCase().includes(q) || (f.description || '').toLowerCase().includes(q));
      if (!list.length) return '<p class="rf-none">No field matches</p>';
      return list.map((f, n) => {
        const off = !kindOf(f.type);
        const d = off ? whyNot(f.type) : [f.role === 'date' ? 'The Date Field' : '', f.description || ''].filter(Boolean).join(' · ');
        return `<button type="button" role="option" class="rf-opt rf-fopt${n === open.active ? ' active' : ''}" aria-selected="${f.name === c.field}"${off ? ' aria-disabled="true"' : ''} data-i="${i}" data-pick-field="${esc(f.name)}">`
          + `<span class="rf-name">${f.role === 'date' ? '<i class="ph ph-calendar-blank" aria-hidden="true"></i>' : ''}${esc(f.name)}</span><span class="rf-type">${esc(f.type)}</span>${d ? `<span class="rf-d">${esc(d)}</span>` : ''}</button>`;
      }).join('');
    }
    function opMenu(c, i, kind) {
      const f = fieldOf(fields, c.field);
      return `<div class="rf-pop rf-omenu" role="listbox" aria-label="Operators"><p class="menu-label">What a ${esc(f.type)} allows</p>${ALLOWED[kind].map((k, n) => {
        const op = OPS[k]; const w = wordsOf(k, kind); const same = w === op.sym;
        return `<button type="button" role="option" class="rf-opt rf-oopt${n === open.active ? ' active' : ''}" aria-selected="${k === c.op}" data-i="${i}" data-pick-op="${k}"><span class="rf-sym">${esc(op.sym)}</span><span>${esc(same ? op.hint : w)}</span>${k === c.op ? '<i class="ph ph-check" aria-hidden="true"></i>' : ''}${op.hint && !same ? `<span class="rf-d">${esc(op.hint)}</span>` : ''}</button>`;
      }).join('')}</div>`;
    }
    function boolMenu(c, i) {
      return `<div class="rf-pop rf-omenu" role="listbox" aria-label="The value">${[true, false].map((b, n) => `<button type="button" role="option" class="rf-opt rf-bopt${n === open.active ? ' active' : ''}" aria-selected="${c.values[0] === b}" data-i="${i}" data-bool="${b}"><span class="rf-sym">${b}</span>${c.values[0] === b ? '<i class="ph ph-check" aria-hidden="true"></i>' : ''}</button>`).join('')}</div>`;
    }
    function monthOf(i, side) {
      const c = conds[i]; const v = c.values[side] || c.values[side ? 0 : 1] || o.today;
      return new Date(`${typeof v === 'string' && /^\d{4}-/.test(v) ? v.slice(0, 7) : o.today.slice(0, 7)}-01T00:00:00Z`);
    }
    function calendar(c) {
      const first = open.month; const { side } = open;
      const start = new Date(first); start.setUTCDate(1 - ((first.getUTCDay() + 6) % 7));
      const days = Array.from({ length: 42 }, (_, n) => { const d = new Date(start); d.setUTCDate(start.getUTCDate() + n); return d; });
      const [a, b] = c.op === 'between' ? [c.values[0], c.values[1]] : [null, null];
      return `<div class="cal" role="dialog" aria-label="Choose a day"><div class="cal-head"><button type="button" data-cal="prev" aria-label="The month before"><i class="ph ph-caret-left"></i></button><b>${MONTHS_LONG[first.getUTCMonth()]} ${first.getUTCFullYear()}</b><button type="button" data-cal="next" aria-label="The month after"><i class="ph ph-caret-right"></i></button></div>`
        + `<div class="cal-grid">${['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map((w) => `<span class="wd">${w}</span>`).join('')}${days.map((d) => {
          const v = d.toISOString().slice(0, 10);
          const cls = [d.getUTCMonth() !== first.getUTCMonth() ? 'out' : '', v === o.today ? 'today' : '', v === c.values[side] ? 'on' : '', a && b && v > a && v < b ? 'in' : ''].join(' ').trim();
          return `<button type="button" class="${cls}" data-cal-day="${v}">${d.getUTCDate()}</button>`;
        }).join('')}</div><div class="cal-foot"><button type="button" class="end" data-cal="today">Today</button></div></div>`;
    }
    function valueParts(c, i, kind) {
      const op = kind && OPS[c.op];
      if (!op || !ALLOWED[kind].includes(c.op) || op.n === 0) return '';
      if (kind === 'bool') {
        const set = typeof c.values[0] === 'boolean';
        return `<span class="rf-slot"><button type="button" class="rf-tok rf-tok-val${set ? '' : ' empty'}${!set && missing(c, true) ? ' bad' : ''}" data-i="${i}" data-menu="bool" aria-haspopup="listbox" aria-expanded="${isOpen(i, 'bool')}" aria-label="The value${set ? `: ${c.values[0]}` : ''}"><span class="rf-t">${set ? c.values[0] : 'true or false'}</span>${caret}</button>${isOpen(i, 'bool') ? boolMenu(c, i) : ''}</span>`;
      }
      const fam = family(kind);
      const blank = (side) => missing(c, empty(c.values[side]));
      const one = (side, label) => (fam === 'date'
        ? `<span class="rf-slot rf-day${badAt(c, side) || blank(side) ? ' bad' : ''}" data-side="${side}"><input data-i="${i}" data-side="${side}" value="${esc(c._raw[side] ?? '')}" placeholder="a day" aria-label="${label}" autocomplete="off"${badAt(c, side) ? ' aria-invalid="true"' : ''}><button type="button" class="rf-calbtn" data-i="${i}" data-side="${side}" data-menu="cal" aria-label="Choose the day in a calendar" aria-expanded="${isOpen(i, 'cal', side)}"><i class="ph ph-calendar-blank" aria-hidden="true"></i></button>${isOpen(i, 'cal', side) ? calendar(c) : ''}</span>`
        : `<input class="rf-vin${fam === 'text' ? ' mono' : ''}${badAt(c, side) || blank(side) ? ' bad' : ''}" data-i="${i}" data-side="${side}" value="${esc(c._raw[side] ?? '')}"${fam === 'num' ? ' inputmode="decimal"' : ''} placeholder="${fam === 'num' ? 'a number' : 'a value'}" aria-label="${label}" autocomplete="off"${badAt(c, side) ? ' aria-invalid="true"' : ''}>`);
      if (op.n === 1) return one(0, 'The value');
      if (op.n === 2) return `${one(0, fam === 'date' ? 'The first day' : 'From')}<span class="rf-word">${esc(joinOf(c.op, kind))}</span>${one(1, fam === 'date' ? 'The last day' : 'To')}`;
      const bad = missing(c, !c.values.length || (c._pending.trim() && parse(c._pending, kind) === null));
      return `<span class="rf-chipsin${bad ? ' bad' : ''}" data-i="${i}">${c.values.map((v, k) => `<span class="rf-tag">${esc(show(v, kind))}<button type="button" class="rf-x" data-i="${i}" data-untag="${k}" aria-label="Remove ${esc(show(v, kind))}"><i class="ph ph-x" aria-hidden="true"></i></button></span>`).join('')}`
        + `<input data-i="${i}" data-list="1" value="${esc(c._pending)}" placeholder="${c.values.length ? 'another' : 'values'}" aria-label="Add a value, Enter or a comma after each" autocomplete="off"></span>`;
    }
    function hintOf(c, kind) {
      const op = kind && OPS[c.op];
      if (!op || !ALLOWED[kind].includes(c.op)) return '';
      if (op.nullsOut) return `Rows where ${c.field} is null are left out, as in a query.`;
      if (kind === 'moment' && op.n !== 0) return `Compared on the day of ${c.field}${/TIMESTAMP/i.test(fieldOf(fields, c.field).type) ? ', in Brussels time' : ''}.`;
      return '';
    }
    function row(c, i) {
      const kind = kindAt(i); const msg = shown(c) ? problem(c, fields) : ''; const hint = hintOf(c, kind);
      return `<div class="rf-cond" data-row="${i}"><div class="rf-row">${fieldToken(c, i)}${opToken(c, i, kind)}${valueParts(c, i, kind)}`
        + `${hint ? `<span class="rf-info" tabindex="0" title="${esc(hint)}" aria-label="${esc(hint)}"><i class="ph ph-info" aria-hidden="true"></i></span>` : ''}`
        + `<button type="button" class="rf-x" data-del="${i}" aria-label="Remove this condition"><i class="ph ph-x" aria-hidden="true"></i></button></div>`
        + `<p class="rf-msg" data-msg="${i}"${msg ? '' : ' hidden'}><i class="ph ph-warning-circle" aria-hidden="true"></i><span>${esc(msg)}</span></p></div>`;
    }
    function draw(focus) {
      host.innerHTML = `${conds.length ? conds.map(row).join('') : `<p class="rf-empty">${esc(o.emptyText)}</p>`}<button type="button" class="rf-add" data-add="1"><i class="ph ph-plus" aria-hidden="true"></i>${esc(o.addText)}</button>`;
      if (focus) { const el = host.querySelector(focus); if (el) { el.focus(); if (el.setSelectionRange && el.value) el.setSelectionRange(el.value.length, el.value.length); } }
    }
    // While a value is typed only the marks of its row change, so the field keeps its focus.
    function patch(i) {
      const c = conds[i]; const msg = shown(c) ? problem(c, fields) : '';
      const p = host.querySelector(`[data-msg="${i}"]`);
      if (p) { p.hidden = !msg; p.querySelector('span').textContent = msg; }
      host.querySelectorAll(`[data-row="${i}"] input[data-side]`).forEach((el) => {
        const side = +el.dataset.side; const bad = badAt(c, side) || missing(c, empty(c.values[side]));
        (el.closest('.rf-day') || el).classList.toggle('bad', bad); el.toggleAttribute('aria-invalid', badAt(c, side));
      });
      const list = host.querySelector(`[data-row="${i}"] .rf-chipsin`);
      if (list) list.classList.toggle('bad', missing(c, !c.values.length || (c._pending.trim() && parse(c._pending, kindAt(i)) === null)));
    }
    const changed = () => o.onChange(conds);
    const valueFocus = (i) => `[data-row="${i}"] input[data-side="0"], [data-row="${i}"] input[data-list]`;

    function setField(c, name) {
      const was = kindOf(fieldOf(fields, c.field)?.type); const now = kindOf(fieldOf(fields, name)?.type);
      c.field = name;
      if (!ALLOWED[now].includes(c.op)) c.op = DEFAULT[now];
      if (!was || family(was) !== family(now) || now === 'bool') { c.values = []; c._raw = []; c._pending = ''; }
      else if (OPS[c.op].n === 'list') c.values = c.values.filter((v) => parse(String(v), now) !== null).map((v) => parse(String(v), now));
      else c.values = c._raw.map((r) => parse(r, now));
      c._touched = false;
    }
    function setOp(c, k, kind) {
      const was = OPS[c.op]; const now = OPS[k];
      if (now.n === 'list' && was?.n !== 'list') { c.values = c.values.filter((v) => !empty(v) && v !== null).slice(0, 1); c._pending = ''; }
      else if (now.n !== 'list' && was?.n === 'list') { c._raw = c.values.slice(0, 1).map((v) => show(v, kind)); }
      c.op = k;
      if (kind === 'bool') c.values = k === 'eq' ? c.values.filter((v) => typeof v === 'boolean') : [];
      else if (now.n === 1 || now.n === 2) c.values = c._raw.slice(0, now.n).map((r) => parse(r, kind));
      else if (now.n === 0) c.values = [];
    }
    function addTokens(c, text, kind) {
      const rest = [];
      text.split(',').map((x) => x.trim()).filter(Boolean).forEach((t) => {
        const v = parse(t, kind);
        if (v === null) rest.push(t); else if (!c.values.includes(v)) c.values.push(v);
      });
      c._pending = rest.join(', ');
    }
    function openMenu(i, menu, side) {
      const c = conds[i];
      if (menu === 'field') open = { i, menu, q: '', active: Math.max(0, fields.findIndex((f) => f.name === c.field)) };
      else if (menu === 'op') open = { i, menu, active: Math.max(0, ALLOWED[kindAt(i)].indexOf(c.op)) };
      else if (menu === 'bool') open = { i, menu, active: c.values[0] === false ? 1 : 0 };
      else open = { i, menu, side, month: monthOf(i, side) };
      const at = `[data-row="${i}"]`;
      draw(menu === 'field' ? (fields.length > 6 ? `${at} [data-search]` : `${at} .rf-fopt.active, ${at} .rf-fopt`) : menu === 'cal' ? null : `${at} .rf-opt.active`);
    }
    function close(refocus) {
      if (!open) return;
      const { i, menu, side } = open; open = null; draw(refocus ? `[data-row="${i}"] [data-menu="${menu}"]${menu === 'cal' ? `[data-side="${side}"]` : ''}` : null);
    }
    // After a field, its operators open; after an operator, its value is next.
    function next(i) {
      const c = conds[i]; const kind = kindAt(i); const n = OPS[c.op].n;
      if (n === 0) { open = null; draw(); return; }
      if (kind === 'bool') { openMenu(i, 'bool'); return; }
      open = null; draw(valueFocus(i));
    }

    host.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) { const list = e.target.closest('.rf-chipsin, .rf-day'); if (list && e.target.tagName !== 'INPUT') list.querySelector('input').focus(); return; }
      const i = +b.dataset.i; const c = conds[i];
      if (b.dataset.menu) { if (isOpen(i, b.dataset.menu, b.dataset.menu === 'cal' ? +b.dataset.side : undefined)) close(); else openMenu(i, b.dataset.menu, +b.dataset.side); return; }
      if (b.dataset.pickField !== undefined) { if (b.getAttribute('aria-disabled')) return; setField(c, b.dataset.pickField); changed(); openMenu(i, 'op'); return; }
      if (b.dataset.pickOp) { setOp(c, b.dataset.pickOp, kindAt(i)); changed(); next(i); return; }
      if (b.dataset.bool) { c.values = [b.dataset.bool === 'true']; c._touched = true; open = null; draw(); changed(); return; }
      if (b.dataset.del) { conds.splice(+b.dataset.del, 1); open = null; draw(); changed(); return; }
      if (b.dataset.untag) { c.values.splice(+b.dataset.untag, 1); draw(`[data-row="${i}"] input[data-list]`); changed(); return; }
      if (b.dataset.add) { conds.push({ field: '', op: '', values: [], _raw: [], _pending: '' }); changed(); openMenu(conds.length - 1, 'field'); return; }
      if (b.dataset.calDay || b.dataset.cal === 'today') {
        const { i: at, side } = open; const v = b.dataset.calDay || o.today; const cc = conds[at];
        cc.values[side] = v; cc._raw[side] = show(v, kindAt(at)); open = null;
        draw(OPS[cc.op].n === 2 && side === 0 && empty(cc.values[1]) ? `[data-row="${at}"] input[data-side="1"]` : null); changed(); return;
      }
      if (b.dataset.cal) { open.month.setUTCMonth(open.month.getUTCMonth() + (b.dataset.cal === 'prev' ? -1 : 1)); draw(); }
    });
    host.addEventListener('input', (e) => {
      const t = e.target; const i = +t.dataset.i; const c = conds[i];
      if (t.dataset.search) { open.q = t.value; open.active = 0; host.querySelector(`[data-row="${i}"] .rf-opts`).innerHTML = fieldOptions(c, i); return; }
      const kind = kindAt(i);
      if (t.dataset.list) {
        c._pending = t.value;
        if (t.value.includes(',')) { addTokens(c, t.value, kind); draw(`[data-row="${i}"] input[data-list]`); } else patch(i);
        changed(); return;
      }
      if (t.dataset.side !== undefined) { const s = +t.dataset.side; c._raw[s] = t.value; c.values[s] = parse(t.value, kind); patch(i); changed(); }
    });
    host.addEventListener('focusout', (e) => {
      const t = e.target; if (t.dataset.side === undefined && !t.dataset.list) return;
      const c = conds[+t.dataset.i]; if (!c || c._touched) return;
      c._touched = true; patch(+t.dataset.i);
    });
    host.addEventListener('keydown', (e) => {
      const t = e.target; const i = +t.dataset.i;
      if (e.key === 'Escape' && open) { e.preventDefault(); e.stopPropagation(); close(true); return; }
      if (t.dataset.list) {
        const c = conds[i];
        if (e.key === 'Enter') { e.preventDefault(); addTokens(c, c._pending, kindAt(i)); c._touched = true; draw(`[data-row="${i}"] input[data-list]`); changed(); }
        else if (e.key === 'Backspace' && !t.value && c.values.length) { c.values.pop(); draw(`[data-row="${i}"] input[data-list]`); changed(); }
        return;
      }
      if (t.dataset.side !== undefined && e.key === 'Enter') {
        e.preventDefault(); conds[i]._touched = true; patch(i);
        if (t.dataset.side === '0') host.querySelector(`[data-row="${i}"] input[data-side="1"]`)?.focus();
        return;
      }
      if (!open || open.menu === 'cal') return;
      const opts = [...host.querySelectorAll(`[data-row="${open.i}"] .rf-opt:not([aria-disabled])`)];
      const at = opts.findIndex((x) => x.classList.contains('active'));
      const go = (n) => { opts.forEach((x) => x.classList.remove('active')); const x = opts[(n + opts.length) % opts.length]; if (!x) return; x.classList.add('active'); x.scrollIntoView({ block: 'nearest' }); if (!t.dataset.search) x.focus(); };
      if (e.key === 'ArrowDown') { e.preventDefault(); go(at + 1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); go(at - 1); }
      else if (e.key === 'Enter' && t.dataset.search) { e.preventDefault(); (opts[at] || opts[0])?.click(); }
      else if (open.menu === 'op' && e.key.length === 1) {
        // Typing an operator picks it: =, !=, <=, in, between, null, …
        const now = Date.now(); typed = (now - typedAt < 900 ? typed : '') + e.key.toLowerCase(); typedAt = now;
        const allowed = ALLOWED[kindAt(open.i)];
        const k = allowed.find((x) => OPS[x].keys.some((y) => y === typed)) || allowed.find((x) => OPS[x].keys.some((y) => y.startsWith(typed)));
        if (k) go(opts.findIndex((x) => x.dataset.pickOp === k));
      }
    });
    // A click beside it closes an open list; the path counts, as a click inside may have redrawn its target.
    document.addEventListener('click', (e) => { if (open && !e.composedPath().includes(host)) close(); });
    draw();
    return { redraw: () => draw(), conditions: conds, set strict(v) { o.strict = v; draw(); } };
  }

  window.RowFilter = { mount, sentence, chips, sql, sqlHtml, stored, storedText, problem, complete, kindOf, family, wordsOf, headOf, joinOf, OPS, ALLOWED, day };
})();
