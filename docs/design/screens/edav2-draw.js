// edaV2, the drawing of an EDA-Probe in its introduction, after the drawing of the current EDA (EdaDrawing.svelte,
// DEC-UX-268): one schematic table with fine lines, the kind of each field as an icon in its header, named by its kind,
// never by the fields of the Resource (DEC-UX-330), and in its cells what the EDA-Probe looks at and what a finding
// looks like; under the table what it says. It comes in once, row after row, then the finding, then what it says, and
// again on Replay; it stands still for whoever asks for reduced motion (DEC-UX-324). Drawn for the EDA, not by
// semgraph (DEC-UX-325). The nine EDA-Probes of the current EDA are drawn as there; the others are new in edaV2.
// Used by edav2-cell.js, styled in edav2-cell.css. Placeholder content only. EDAV2.drawing(probeId, label) gives the SVG.
(() => {
  // The icons of the kinds, from Phosphor (regular), as the current EDA draws them in the header of its table.
  const ICON = {
    id: '<path d="M72,128a134.63,134.63,0,0,1-14.16,60.47,8,8,0,1,1-14.32-7.12A118.8,118.8,0,0,0,56,128,71.73,71.73,0,0,1,83,71.8,8,8,0,1,1,93,84.29,55.76,55.76,0,0,0,72,128Zm56-8a8,8,0,0,0-8,8,184.12,184.12,0,0,1-23,89.1,8,8,0,0,0,14,7.76A200.19,200.19,0,0,0,136,128,8,8,0,0,0,128,120Zm0-32a40,40,0,0,0-40,40,8,8,0,0,0,16,0,24,24,0,0,1,48,0,214.09,214.09,0,0,1-20.51,92A8,8,0,1,0,146,226.83,230,230,0,0,0,168,128,40,40,0,0,0,128,88Zm0-64A104.11,104.11,0,0,0,24,128a87.76,87.76,0,0,1-5,29.33,8,8,0,0,0,15.09,5.33A103.9,103.9,0,0,0,40,128a88,88,0,0,1,176,0,282.24,282.24,0,0,1-5.29,54.45,8,8,0,0,0,6.3,9.4,8.22,8.22,0,0,0,1.55.15,8,8,0,0,0,7.84-6.45A298.37,298.37,0,0,0,232,128,104.12,104.12,0,0,0,128,24ZM94.4,152.17A8,8,0,0,0,85,158.42a151,151,0,0,1-17.21,45.44,8,8,0,0,0,13.86,8,166.67,166.67,0,0,0,19-50.25A8,8,0,0,0,94.4,152.17ZM128,56a72.85,72.85,0,0,0-9,.56,8,8,0,0,0,2,15.87A56.08,56.08,0,0,1,184,128a252.12,252.12,0,0,1-1.92,31A8,8,0,0,0,189,168a8.39,8.39,0,0,0,1,.06,8,8,0,0,0,7.92-7,266.48,266.48,0,0,0,2-33A72.08,72.08,0,0,0,128,56Zm57.93,128.25a8,8,0,0,0-9.75,5.75c-1.46,5.69-3.15,11.4-5,17a8,8,0,0,0,5,10.13,7.88,7.88,0,0,0,2.55.42,8,8,0,0,0,7.58-5.46c2-5.92,3.79-12,5.35-18.05A8,8,0,0,0,185.94,184.26Z"/>',
    date: '<path d="M208,32H184V24a8,8,0,0,0-16,0v8H88V24a8,8,0,0,0-16,0v8H48A16,16,0,0,0,32,48V208a16,16,0,0,0,16,16H208a16,16,0,0,0,16-16V48A16,16,0,0,0,208,32ZM72,48v8a8,8,0,0,0,16,0V48h80v8a8,8,0,0,0,16,0V48h24V80H48V48ZM208,208H48V96H208V208Z"/>',
    link: '<path d="M240,88.23a54.43,54.43,0,0,1-16,37L189.25,160a54.27,54.27,0,0,1-38.63,16h-.05A54.63,54.63,0,0,1,96,119.84a8,8,0,0,1,16,.45A38.62,38.62,0,0,0,150.58,160h0a38.39,38.39,0,0,0,27.31-11.31l34.75-34.75a38.63,38.63,0,0,0-54.63-54.63l-11,11A8,8,0,0,1,135.7,59l11-11A54.65,54.65,0,0,1,224,48,54.86,54.86,0,0,1,240,88.23ZM109,185.66l-11,11A38.41,38.41,0,0,1,70.6,208h0a38.63,38.63,0,0,1-27.29-65.94L78,107.31A38.63,38.63,0,0,1,144,135.71a8,8,0,0,0,16,.45A54.86,54.86,0,0,0,144,96a54.65,54.65,0,0,0-77.27,0L32,130.75A54.62,54.62,0,0,0,70.56,224h0a54.28,54.28,0,0,0,38.64-16l11-11A8,8,0,0,0,109,185.66Z"/>',
    number: '<path d="M224,88H175.4l8.47-46.57a8,8,0,0,0-15.74-2.86l-9,49.43H111.4l8.47-46.57a8,8,0,0,0-15.74-2.86L95.14,88H48a8,8,0,0,0,0,16H92.23L83.5,152H32a8,8,0,0,0,0,16H80.6l-8.47,46.57a8,8,0,0,0,6.44,9.3A7.79,7.79,0,0,0,80,224a8,8,0,0,0,7.86-6.57l9-49.43H144.6l-8.47,46.57a8,8,0,0,0,6.44,9.3A7.79,7.79,0,0,0,144,224a8,8,0,0,0,7.86-6.57l9-49.43H208a8,8,0,0,0,0-16H163.77l8.73-48H224a8,8,0,0,0,0-16Zm-76.5,64H99.77l8.73-48h47.73Z"/>',
    text: '<path d="M243.31,136,144,36.69A15.86,15.86,0,0,0,132.69,32H40a8,8,0,0,0-8,8v92.69A15.86,15.86,0,0,0,36.69,144L136,243.31a16,16,0,0,0,22.63,0l84.68-84.68a16,16,0,0,0,0-22.63Zm-96,96L48,132.69V48h84.69L232,147.31ZM96,84A12,12,0,1,1,84,72,12,12,0,0,1,96,84Z"/>',
    yesno: '<path d="M176,56H80a72,72,0,0,0,0,144h96a72,72,0,0,0,0-144Zm0,128H80A56,56,0,0,1,80,72h96a56,56,0,0,1,0,112ZM80,88a40,40,0,1,0,40,40A40,40,0,0,0,80,88Zm0,64a24,24,0,1,1,24-24A24,24,0,0,1,80,152Z"/>',
  };
  // A column is named by its kind: id, date, link, count, number, text or yes/no; its icon follows the kind.
  const WORD = { id: 'id', date: 'date', link: 'link', count: 'count', number: 'number', text: 'text', yesno: 'yes/no' };
  const ICON_OF = { id: 'id', date: 'date', link: 'link', count: 'number', number: 'number', text: 'text', yesno: 'yesno' };

  // The geometry of the schematic table, as in the current EDA: four columns, six rows.
  const LEFT = 14; const WIDTH = 224; const COL = WIDTH / 4;
  const ROWS = [0, 1, 2, 3, 4, 5];
  const cx = (i) => LEFT + COL * i + COL / 2;
  const top = (r) => 58 + 18 * r;

  // The parts of a cell.
  const ink = (i, r) => `<rect class="dw-ink" x="${cx(i) - 13}" y="${top(r)}" width="26" height="6" rx="3"/>`;
  const pill = (i, r, c, w = 26) => `<rect class="dw-c-${c}" x="${cx(i) - w / 2}" y="${top(r)}" width="${w}" height="6" rx="3"/>`;
  const bar = (i, r, c, w) => `<rect class="dw-c-${c}" x="${cx(i) - 23}" y="${top(r)}" width="${w}" height="6" rx="2"/>`;
  const txt = (i, r, s, cls = 'dw-written') => `<text class="${cls}" x="${cx(i)}" y="${top(r) + 5.6}" text-anchor="middle">${s}</text>`;
  const box = (i, r, cls = 'dw-finding', w = 50) => `<rect class="${cls}" x="${cx(i) - w / 2}" y="${top(r) - 4}" width="${w}" height="14" rx="4"/>`;
  const empty = (i, r) => `<rect class="dw-empty" x="${cx(i) - 20}" y="${top(r) - 2}" width="40" height="10" rx="3"/>`;
  const bracket = (r1, r2) => `<path class="dw-finding" d="M${LEFT + 4} ${top(r1) + 3} h-5 v${top(r2) - top(r1)} h5"/>`;
  const on2 = (i) => (i % 2 === 0 ? 'teal' : 'magenta');

  // Per EDA-Probe: its four columns by kind, the ones it looks at, what stands in a cell (else a faint line), the
  // finding drawn over the table, and what it says, with its tone: warn, fine or judge.
  const PERIOD = (r) => `w${11 + r}`;
  const DRAWN = {
    grain: { cols: ['id', 'date', 'count', 'text'], on: [0, 1],
      cell: (r, i) => (i < 2 ? pill(i, r, (i === 0 ? ['magenta', 'teal', 'slate', 'teal', 'olive', 'bordeaux'] : ['ochre', 'slate', 'olive', 'slate', 'magenta', 'teal'])[r], 44) : null),
      after: () => [1, 3].map((r) => box(0, r) + box(1, r)).join('') + bracket(1, 3),
      says: ['two rows, one Grain value', 'warn'] },
    daterange: { cols: ['id', 'date', 'count', 'text'], on: [1],
      cell: (r, i) => (i === 1 ? (r === 0 || r === 5 ? txt(1, r, r === 0 ? 'w44 2020' : 'w45 2026', 'dw-period strong') : pill(1, r, 'teal', 22)) : null),
      says: ['the first, the last and its step, against today', 'fine'] },
    volume: { cols: ['id', 'date', 'count', 'text'], on: [1], gap: 3,
      cell: (r, i) => (i === 1 ? txt(1, r, PERIOD(r), 'dw-period') : null),
      says: ['a period without rows: a break', 'warn'] },
    settling: { cols: ['id', 'date', 'count', 'text'], on: [2],
      cell: (r, i) => (i === 1 ? txt(1, r, PERIOD(r), 'dw-period') : i === 2 ? txt(2, r, ['41', '38', '40', '37', '35 → 39', '12 → 31'][r], r > 3 ? 'dw-written warn small' : 'dw-written') : null),
      after: () => box(2, 4) + box(2, 5),
      says: ['the last periods still change between runs', 'warn'] },
    changes: { cols: ['id', 'date', 'text', 'count'], on: [1],
      cell: (r, i) => (i === 1 ? txt(1, r, ['2 Nov', '4 Nov', '9 Nov', '3 Dec', '3 Dec', '4 Dec'][r], r > 2 ? 'dw-written warn small' : 'dw-written small') : i === 2 ? pill(2, r, ['slate', 'olive', 'slate', 'magenta', 'teal', 'magenta'][r]) : null),
      after: () => bracket(3, 5),
      says: ['when each row last changed, and how often', 'judge'] },
    nulls: { cols: ['id', 'date', 'number', 'text'], on: [2, 3], empties: ['3:2', '1:3', '4:3'],
      cell: (r, i) => (i >= 2 ? pill(i, r, on2(i)) : null),
      says: ['empty cells, counted per field', 'warn'] },
    disguised: { cols: ['id', 'date', 'number', 'text'], on: [1, 3],
      cells: { '1:3': 'n/a', '3:1': '9999-12-31', '4:3': 'unknown' },
      cell: (r, i) => (i === 1 || i === 3 ? pill(i, r, on2(i)) : null),
      says: ['filled, but with nothing in it', 'warn'] },
    cluster: { cols: ['id', 'date', 'number', 'text'], on: [2, 3], empties: ['2:2', '3:2', '2:3', '3:3'],
      cell: (r, i) => (i === 1 ? txt(1, r, PERIOD(r), 'dw-period') : i >= 2 ? pill(i, r, on2(i)) : null),
      after: () => bracket(2, 3),
      says: ['the gaps gather in one period', 'warn'] },
    numbers: { cols: ['id', 'date', 'number', 'text'], on: [2],
      cell: (r, i) => (i === 2 ? bar(2, r, r === 3 ? 'bordeaux' : 'slate', [10, 14, 8, 44, 12, 18][r]) : null),
      after: () => `<line class="dw-median" x1="${cx(2) - 10}" y1="52" x2="${cx(2) - 10}" y2="160"/><line class="dw-mean" x1="${cx(2) - 6}" y1="52" x2="${cx(2) - 6}" y2="160"/>`,
      says: ['most small, one large: the median and the mean apart', 'judge'] },
    categories: { cols: ['id', 'date', 'number', 'text'], on: [3],
      cell: (r, i) => (i === 3 ? pill(3, r, ['magenta', 'teal', 'magenta', 'slate', 'magenta', 'teal'][r]) : null),
      says: ['each value counted, the most first', 'fine'] },
    share: { cols: ['id', 'date', 'text', 'text'], on: [3],
      cell: (r, i) => (i === 2 ? pill(2, r, r < 3 ? 'slate' : 'olive', 18) : i === 3 ? pill(3, r, ['magenta', 'magenta', 'teal', 'teal', 'teal', 'magenta'][r]) : null),
      after: () => `<line class="dw-split" x1="${LEFT}" y1="106" x2="${LEFT + WIDTH}" y2="106"/>`,
      says: ['the share of each value, per segment', 'judge'] },
    outliers: { cols: ['id', 'date', 'number', 'text'], on: [2],
      cell: (r, i) => (i === 2 ? bar(2, r, r === 4 ? 'warn' : 'slate', [12, 9, 14, 10, 48, 11][r]) : null),
      after: () => box(2, 4),
      says: ['one value far from the rest', 'warn'] },
    mode: { cols: ['id', 'date', 'number', 'text'], on: [3],
      cell: (r, i) => (i === 3 ? txt(3, r, ['web', 'web', 'app', 'web', 'tv', 'web'][r], [2, 4].includes(r) ? 'dw-written' : 'dw-written fine') : null),
      after: () => [0, 1, 3, 5].map((r) => box(3, r, 'dw-found')).join(''),
      says: ['one value on most rows', 'judge'] },
    spread: { cols: ['id', 'date', 'number', 'text'], on: [2],
      cell: (r, i) => (i === 2 ? bar(2, r, 'slate', [6, 20, 10, 46, 14, 28][r]) : null),
      after: () => `<rect class="dw-band" x="${cx(2) - 23 + 9}" y="52" width="20" height="108"/>`,
      says: ['how far the values lie apart', 'judge'] },
    impossible: { cols: ['id', 'date', 'number', 'text'], on: [1, 2, 3],
      cell: (r, i) => (i === 1 ? txt(1, r, ['2026-11-02', '2026-11-09', '2026-11-16', '2026-12-07', '2026-11-16', '2026-11-09'][r], r === 3 ? 'dw-written warn small' : 'dw-written small')
        : i === 2 ? txt(2, r, ['41', '38', '−3', '12', '40', '35'][r], r === 2 ? 'dw-written warn' : 'dw-written')
          : i === 3 ? txt(3, r, ['web', 'app', 'web', 'partner', 'tv', 'web'][r], r === 4 ? 'dw-written warn' : 'dw-written') : null),
      after: () => box(1, 3) + box(2, 2) + box(3, 4),
      says: ['a week to come · fewer than 0 · no such channel', 'warn'] },
    astext: { cols: ['id', 'date', 'text', 'number'], on: [2],
      cell: (r, i) => (i === 2 ? txt(2, r, ['web', '12', 'app', '2024-03-01', '7', 'web'][r], [1, 3, 4].includes(r) ? `dw-written warn${r === 3 ? ' small' : ''}` : 'dw-written') : null),
      after: () => [1, 3, 4].map((r) => box(2, r)).join(''),
      says: ['numbers and dates kept as text', 'warn'] },
    variants: { cols: ['id', 'date', 'number', 'text'], on: [3],
      cell: (r, i) => (i === 3 ? txt(3, r, ['Antwerp', 'antwerp', 'Gent', 'Antwerp_', 'Brugge', 'Antwerpen'][r].replace('_', '&#160;'), [1, 3, 5].includes(r) ? 'dw-written warn small' : 'dw-written small') : null),
      after: () => [1, 3, 5].map((r) => box(3, r, 'dw-disguised')).join(''),
      says: ['one value, written in three ways', 'warn'] },
    relationships: { flow: true, says: ['one points nowhere, one doubles in a join', 'warn'] },
    datesorder: { cols: ['id', 'date', 'date', 'text'], on: [1, 2],
      cell: (r, i) => (i === 1 ? txt(1, r, ['2 Nov', '5 Nov', '9 Nov', '12 Nov', '16 Nov', '20 Nov'][r], 'dw-written small')
        : i === 2 ? txt(2, r, ['3 Nov', '5 Nov', '11 Nov', '8 Nov', '17 Nov', '22 Nov'][r], r === 3 ? 'dw-written warn small' : 'dw-written small') : null),
      after: () => box(1, 3) + box(2, 3),
      says: ['changed before it was made', 'warn'] },
    addsup: { cols: ['date', 'text', 'count', 'text'], on: [2], total: true,
      cell: (r, i) => (r === 5 ? (i === 2 ? txt(2, r, 'Σ 195', 'dw-written strong') : i === 3 ? txt(3, r, 'source 201', 'dw-written warn small') : '') : i === 0 ? txt(0, r, PERIOD(r), 'dw-period') : i === 2 ? txt(2, r, ['41', '38', '40', '37', '39'][r]) : null),
      after: () => `<line class="dw-head" x1="${LEFT}" y1="142" x2="${LEFT + WIDTH}" y2="142"/>${box(3, 5)}`,
      says: ['its sum against the same sum in its source', 'warn'] },
    derived: { cols: ['id', 'number', 'number', 'number'], on: [1, 2, 3],
      cell: (r, i) => (i === 1 ? txt(1, r, ['300', '250', '410', '180', '520', '90'][r]) : i === 2 ? txt(2, r, ['240', '200', '328', '144', '416', '72'][r])
        : i === 3 ? txt(3, r, r === 4 ? '0.65' : '0.80', r === 4 ? 'dw-written warn' : 'dw-written') : null),
      after: () => box(3, 4),
      says: ['computed again, one row disagrees', 'warn'] },
    differences: { cols: ['id', 'text', 'number', 'date'], on: [2],
      cell: (r, i) => (i === 1 ? pill(1, r, r < 3 ? 'slate' : 'olive', 18) : i === 2 ? bar(2, r, r < 3 ? 'slate' : 'olive', [10, 13, 9, 34, 40, 31][r]) : null),
      after: () => `<line class="dw-split" x1="${LEFT}" y1="106" x2="${LEFT + WIDTH}" y2="106"/>${bracket(3, 5)}`,
      says: ['one segment lies higher than the other', 'judge'] },
    correlations: { cols: ['id', 'number', 'number', 'text'], on: [1, 2],
      cell: (r, i) => (i === 1 ? bar(1, r, 'slate', [10, 30, 18, 44, 14, 24][r]) : i === 2 ? bar(2, r, 'teal', [12, 28, 20, 46, 12, 26][r]) : null),
      says: ['two fields that move together', 'judge'] },
    chance: { cols: ['id', 'text', 'yesno', 'date'], on: [2],
      cell: (r, i) => (i === 1 ? pill(1, r, r < 3 ? 'slate' : 'olive', 18) : i === 2 ? txt(2, r, ['yes', 'no', 'no', 'yes', 'yes', 'yes'][r], [1, 2].includes(r) ? 'dw-written' : 'dw-written fine') : null),
      after: () => `<line class="dw-split" x1="${LEFT}" y1="106" x2="${LEFT + WIDTH}" y2="106"/>${bracket(3, 5)}`,
      says: ['yes far more often in one segment', 'judge'] },
  };

  // Relationships hold: not a table but a flow, as the current EDA draws it. Three values of a field flow to the rows of
  // the list they point to: one finds its one row, one finds none, one finds two.
  const flow = () => `<g transform="translate(0,9)">
      <text class="dw-side" x="78" y="18" text-anchor="end">this Resource</text><text class="dw-side" x="172" y="18">the list</text>
      <line class="dw-line thin" x1="${LEFT}" y1="24" x2="${LEFT + WIDTH}" y2="24"/>
      <g class="dw-a" style="--o:1"><rect class="dw-c-teal" x="70" y="32" width="8" height="34" rx="1.5"/><rect class="dw-c-warn" x="70" y="80" width="8" height="10" rx="1.5"/><rect class="dw-c-warn" x="70" y="106" width="8" height="20" rx="1.5"/>
        <text class="dw-value" x="64" y="47" text-anchor="end">website</text><text class="dw-value" x="64" y="86.5" text-anchor="end">kbc_live_v2</text><text class="dw-value" x="64" y="114" text-anchor="end">partner</text></g>
      <g class="dw-a" style="--o:2"><rect class="dw-c-teal" x="164" y="32" width="8" height="34" rx="1.5"/><rect class="dw-c-teal" x="164" y="104" width="8" height="20" rx="1.5"/><rect class="dw-c-teal" x="164" y="128" width="8" height="20" rx="1.5"/>
        <text class="dw-value other" x="177" y="51.5">website</text><text class="dw-value other" x="177" y="116.5">partner, 2023</text><text class="dw-value other" x="177" y="140.5">partner, 2025</text></g>
      <g class="dw-a" style="--o:3"><path class="dw-flow" d="M78,32 C121,32 121,32 164,32 L164,66 C121,66 121,66 78,66 Z"/></g>
      <g class="dw-a" style="--o:4"><path class="dw-flow warn" d="M78,80 C121,80 121,80 164,80 L164,90 C121,90 121,90 78,90 Z"/><rect class="dw-nowhere" x="164" y="77" width="8" height="16" rx="1.5"/><text class="dw-norow" x="177" y="87.5">no row</text></g>
      <g class="dw-a" style="--o:5"><path class="dw-flow warn" d="M78,106 C121,106 121,104 164,104 L164,124 C121,124 121,126 78,126 Z"/><path class="dw-flow warn" d="M78,106 C121,106 121,128 164,128 L164,148 C121,148 121,126 78,126 Z"/></g>
      <g class="dw-a" style="--o:6"><text class="dw-finds" x="64" y="55" text-anchor="end">finds one row</text><text class="dw-finds warn" x="64" y="94.5" text-anchor="end">finds none</text><text class="dw-finds warn" x="64" y="122" text-anchor="end">finds two</text></g>
    </g>`;

  function table(d, pid) {
    const head = `<rect class="dw-paper" x="${LEFT}" y="28" width="${WIDTH}" height="132"/>
      ${[1, 2, 3].map((k) => `<line class="dw-line" x1="${LEFT + COL * k}" y1="28" x2="${LEFT + COL * k}" y2="160"/>`).join('')}
      <line class="dw-head" x1="${LEFT}" y1="52" x2="${LEFT + WIDTH}" y2="52"/>
      ${[70, 88, 106, 124, 142].map((y) => `<line class="dw-line thin" x1="${LEFT}" y1="${y}" x2="${LEFT + WIDTH}" y2="${y}"/>`).join('')}
      ${d.cols.map((k, i) => `<svg class="dw-kind ${d.on.includes(i) ? 'on' : ''}" x="${cx(i) - 6.5}" y="33.5" width="13" height="13" viewBox="0 0 256 256">${ICON[ICON_OF[k]]}</svg><text class="dw-name ${d.on.includes(i) ? 'on' : ''}" x="${cx(i)}" y="24" text-anchor="middle">${WORD[k]}</text>`).join('')}`;
    const empties = new Set(d.empties || []);
    const cells = d.cells || {};
    const rows = ROWS.map((r) => {
      if (d.gap === r) return `<g class="dw-a" style="--o:8"><rect x="${LEFT + 1}" y="107" width="${WIDTH - 2}" height="16" fill="url(#dw-hatch-${pid})"/><text class="dw-gap" x="126" y="118" text-anchor="middle">w14 · no rows</text></g>`;
      const inner = d.cols.map((_, i) => {
        if (empties.has(`${r}:${i}`)) return '';
        if (cells[`${r}:${i}`] !== undefined) return txt(i, r, cells[`${r}:${i}`], 'dw-said');
        const own = d.cell ? d.cell(r, i) : null;
        return own === null || own === undefined ? ink(i, r) : own;
      }).join('');
      return `<g class="dw-a" style="--o:${r + 1}">${inner}</g>`;
    }).join('');
    const found = [...empties].map((c) => { const [r, i] = c.split(':').map(Number); return empty(i, r); }).join('')
      + Object.keys(cells).map((c) => { const [r, i] = c.split(':').map(Number); return box(i, r, 'dw-disguised'); }).join('')
      + (d.after ? d.after() : '');
    return `<g>${head}</g>${rows}${found ? `<g class="dw-a" style="--o:8">${found}</g>` : ''}`;
  }

  // What it says, on lines that fit inside the drawing, at most 52 characters each.
  function says([text, tone]) {
    const lines = [];
    text.split(' ').forEach((w) => { const last = lines[lines.length - 1]; if (last !== undefined && `${last} ${w}`.length <= 52) lines[lines.length - 1] = `${last} ${w}`; else lines.push(w); });
    const width = Math.min(240, Math.max(...lines.map((l) => l.length)) * 4.3 + 18);
    return { lines: lines.length, svg: `<g class="dw-a" style="--o:10"><rect class="dw-pill ${tone}" x="${126 - width / 2}" y="166" width="${width}" height="${15 + (lines.length - 1) * 10}" rx="7.5"/>
      <text class="dw-pilltext ${tone}" x="126" y="176.5" text-anchor="middle">${lines.map((l, i) => `<tspan x="126" dy="${i ? 10 : 0}">${l}</tspan>`).join('')}</text></g>` };
  }

  // With { says: false } the drawing is the table alone, without what it says under it (the page of a cell, Max).
  function drawing(pid, label, { says: withSays = true } = {}) {
    const d = DRAWN[pid] || DRAWN.categories;
    const s = withSays ? says(d.says) : { lines: 0, svg: '' };
    const height = withSays ? 190 + Math.max(0, s.lines - 1) * 10 : 162;
    return `<svg class="dw" viewBox="0 0 252 ${height}" role="img" aria-label="${label}">
      <defs><pattern id="dw-hatch-${pid}" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line class="dw-hatch" x1="0" y1="0" x2="0" y2="5"/></pattern></defs>
      ${d.flow ? flow() : table(d, pid)}${s.svg}</svg>`;
  }

  window.EDAV2.drawing = drawing;
})();
