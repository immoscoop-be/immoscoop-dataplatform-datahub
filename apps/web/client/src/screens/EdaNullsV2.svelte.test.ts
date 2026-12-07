import type { NullsBox, NullsTile, NullsV2 } from '@datahub/contracts/eda';
import type { Note } from '@datahub/contracts/notes';
import { TOKENS_CSS } from '@datahub/ui/foundations/testing.js';
import { addTexts, setLanguage } from '@datahub/ui/foundations/texts.svelte.js';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { tick } from 'svelte';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { TEXTS } from '../texts/index.js';
import EdaNullsV2 from './EdaNullsV2.svelte';

// The result of Nulls on the page of a cell in edaV2 (DEC-ED-95 to DEC-ED-105), as drawn in
// docs/design/screens/edav2-nulls.js. ECharts is stood in for, as jsdom lays out nothing: the tests read the option the
// treemap is given and play a click on it.

type Handler = (event: unknown) => void;
const { charts, init } = vi.hoisted(() => {
  class StandIn {
    readonly options: Record<string, unknown>[] = [];
    readonly handlers = new Map<string, Handler>();
    setOption(option: Record<string, unknown>) {
      this.options.push(option);
    }
    setTheme() {}
    on(name: string, handler: Handler) {
      this.handlers.set(name, handler);
    }
    getZr() {
      return { on() {} };
    }
    dispatchAction() {}
    resize() {}
    dispose() {}
  }
  const charts: StandIn[] = [];
  return { charts, init: () => charts[charts.push(new StandIn()) - 1] };
});
vi.mock('@datahub/ui/primitives/echarts.js', () => ({ init, localeOf: (language: string) => (language === 'nl' ? 'NL' : 'EN') }));

let style: HTMLStyleElement;
beforeAll(() => addTexts(TEXTS));
beforeEach(() => {
  charts.length = 0;
  setLanguage('en');
  style = document.head.appendChild(document.createElement('style'));
  style.textContent = TOKENS_CSS;
});
afterEach(() => {
  cleanup();
  style.remove();
  setLanguage('en');
});

const text = (element: Element | null) => element?.textContent?.replace(/\s+/g, ' ').trim();
/** A tile with its rows and shares among 1,412 empty and 40,454 filled rows. */
const tile = <T extends object>(kind: T, empty: number, filled: number): NullsTile =>
  ({ ...kind, empty, filled, emptyShare: empty / 1412, filledShare: filled / 40454, shade: Math.min(1, Math.max(0, empty / 1412 - filled / 40454) / 0.3) }) as unknown as NullsTile;
const box = (field: string, cut: NullsBox['cut'], tiles: NullsTile[]): NullsBox => {
  const differs = tiles.map((one) => one.emptyShare - one.filledShare);
  return { field, cut, differ: differs.reduce((sum, one) => sum + Math.max(0, one), 0), lean: differs.indexOf(Math.max(...differs)), tiles };
};
const FIELDS = [
  { name: 'lead_id', type: 'STRING' },
  { name: 'created_at', type: 'TIMESTAMP' },
  { name: 'lead_source', type: 'STRING' },
  { name: 'asking_price', type: 'INT64' },
  { name: 'loan_amount', type: 'INT64' },
];
// asking_price of Credit leads, empty in 1,412 of its 41,866 rows, as the prototype has it.
const SOURCE = box('lead_source', 'values', [tile({ kind: 'value', value: 'app' }, 904, 6076), tile({ kind: 'value', value: 'web' }, 170, 12390), tile({ kind: 'rest', values: 30, shown: ['app', 'web'] }, 338, 21988)]);
const CREATED = box('created_at', 'forks', [tile({ kind: 'fork', from: '2023-12-01', before: '2024-07-01' }, 760, 7240), tile({ kind: 'fork', from: '2024-07-01', before: '2027-01-01' }, 652, 33214)]);
const LOAN = box('loan_amount', 'bins', [tile({ kind: 'bin', from: null, before: null }, 1412, 40454)]);
const RESULT: NullsV2 = { rows: 41866, empty: 1412, role: null, by: ['lead_id', 'created_at', 'lead_source', 'loan_amount'], boxes: [SOURCE, CREATED, LOAN], few: null, issue: false };

/** The treemap drawn, once ECharts has loaded and its first option is set. */
async function drawn() {
  await waitFor(() => expect(charts.at(-1)?.options.length).toBeGreaterThan(0));
  return charts.at(-1)!;
}
type Node = { id: string; name: string; value: number; children?: Node[]; label?: { show: boolean; padding?: number[]; formatter?: () => string } };
const nodesOf = (option: Record<string, unknown>) => (option.series as { data: Node[] }[])[0]!.data;
/** The words of each tile of a box as its label writes them, in the rich text of ECharts; null where it shows none. */
const labelsOf = (node: Node | undefined) => node?.children?.map((one) => (one.label?.show ? (one.label.formatter?.() ?? '') : null));
/** The tooltip of a node of the treemap drawn last. */
const tipOf = (chart: { options: Record<string, unknown>[] }, id: string) => (chart.options.at(-1)!.tooltip as { formatter: (params: unknown) => string }).formatter({ data: { id } });

/** A Note of Credit leads, written from Nulls on asking_price. */
const noteOn = (code: string, type: Note['type'], title: string, conditions: Note['conditions']): Note => ({
  code,
  number: Number(code.slice(4)),
  resourceId: 'r1',
  type,
  status: type === 'observation' ? null : 'open',
  title,
  body: '',
  conditions,
  about: ['asking_price'],
  origin: { kind: 'eda', probe: 'nullsPerKeyField', field: 'asking_price', run: null },
  signal: null,
  addedBy: 'Dirk Vos',
  addedAt: '2026-12-05T10:00:00Z',
  changedBy: null,
  changedAt: null,
  removed: null,
  inForce: true,
});
const APP = [{ field: 'lead_source', operator: 'eq' as const, values: ['app'] }];
// GAP-237 and OBS-238 on the value app, as the drawing has them (edav2-grid.js), an Issue on web, a Note on the first
// fork of created_at, and two that mark no tile: the field being empty besides, and every row.
const NOTES: Note[] = [
  noteOn('OBS-238', 'observation', 'Leads of the app are entered by hand', APP),
  noteOn('GAP-237', 'gap', 'The app does not ask for the asking price', APP),
  noteOn('ISS-240', 'issue', 'Leads of the web <form> lose their price', [{ field: 'lead_source', operator: 'eq', values: ['web'] }]),
  noteOn('OBS-241', 'observation', 'Before July 2024 the app asked no price', [{ field: 'created_at', operator: 'between', values: ['2023-12-01', '2024-06-30'] }]),
  noteOn('GAP-242', 'gap', 'Empty for the app', [{ field: 'asking_price', operator: 'isNull', values: [] }, ...APP]),
  noteOn('OBS-243', 'observation', 'Asked since 2025', []),
];

describe('Nulls on the page of its cell (DEC-ED-95 to DEC-ED-105)', () => {
  it('says how often the field is empty and what its empty rows differ most by, a box per Key Field, the one that differs most first (DEC-ED-96, DEC-ED-97)', async () => {
    const onsettings = vi.fn();
    render(EdaNullsV2, { result: RESULT, field: 'asking_price', fields: FIELDS, groupings: 6, onsettings });
    expect(text(document.querySelector('.says'))).toBe(
      'asking_price is empty in 1,412 of 41,866 rows (3.4%). By lead_source its empty rows differ most from the filled ones, 49%: app holds 64% of them, against 15% of the filled rows.',
    );
    const chart = await drawn();
    const boxes = nodesOf(chart.options.at(-1)!);
    expect(boxes.map((one) => [one.name, one.value])).toEqual([
      ['lead_source', 100],
      ['created_at', 100],
      ['loan_amount', 100],
    ]);
    // Each tile its share of the empty rows; in the overview words only from 14% of them.
    expect(boxes[0]?.children?.map((one) => [one.name, Math.round(one.value), one.label?.show])).toEqual([
      ['app', 64, true],
      ['web', 12, false],
      ['the rest of the 30 values', 24, true],
    ]);
    expect(boxes[1]?.children?.map((one) => one.name.replace(/\s+/g, ' '))).toEqual(['Dec 2023 – Jun 2024', 'Jul 2024 – Dec 2026']);
    // A number without a cut: one bin, any value.
    expect(boxes[2]?.children?.map((one) => one.name)).toEqual(['any value']);
    // What it is grouped by opens the settings.
    await fireEvent.click(screen.getByRole('button', { name: 'Grouped by 4 of 6 Key Fields · in the settings' }));
    expect(onsettings).toHaveBeenCalled();
    // The table Per Key Field: how much each differs, and the value its empty rows lean to most.
    const table = within(screen.getByRole('region', { name: 'Per Key Field' }));
    expect(table.getAllByRole('row').map((row) => [...row.children].map((cell) => text(cell)).join(' | '))).toEqual([
      'Key Field | Its empty rows differ | The value they lean to most | Share of the empty rows | Share of the filled rows',
      'lead_source | 49% | app | 64% | 15%',
      'created_at | 36% | Dec 2023 – Jun 2024 | 54% | 18%',
      'loan_amount | 0% | any value | 100% | 100%',
    ]);
  });

  it('zooms into a Key Field on a click, selects a tile there, read as the Row filter, with Zoom into this and Dig into it (DEC-ED-79, DEC-ED-98)', async () => {
    const onzoom = vi.fn();
    render(EdaNullsV2, { result: RESULT, field: 'asking_price', fields: FIELDS, onzoom, digHref: () => '/dig' });
    const chart = await drawn();
    const click = chart.handlers.get('click')!;
    click({ data: { id: JSON.stringify(['created_at']) } });
    await tick();
    expect(nodesOf(chart.options.at(-1)!).map((one) => one.name)).toEqual(['created_at']);
    expect(screen.getByRole('button', { name: 'All Key Fields' })).toBeTruthy();
    click({ data: { id: JSON.stringify(['created_at', 'fork:2023-12-01']) } });
    await tick();
    const bar = document.querySelector('.selon');
    expect(text(bar)).toContain('Selected: the rows where asking_price is null and the day of created_at is from 1 Dec 2023 until 30 Jun 2024');
    expect(text(bar?.querySelector('.meta') ?? null)).toBe('760 rows · 54% of the empty rows, against 18% of the filled rows');
    expect(screen.getByRole('link', { name: 'Dig into it' }).getAttribute('href')).toBe('/dig');
    await fireEvent.click(screen.getByRole('button', { name: 'Zoom into this' }));
    expect(onzoom).toHaveBeenLastCalledWith(
      {
        label: expect.stringMatching(/^its empty rows with created_at Dec 2023\s–\sJun 2024$/),
        selection: {
          where: [
            { kind: 'empty', field: 'asking_price' },
            { kind: 'range', field: 'created_at', from: '2023-12-01', before: '2024-07-01' },
          ],
        },
      },
      { kind: 'tile', key: 'created_at', tile: 'fork:2023-12-01' },
      true,
    );
    // A row of the table zooms into its Key Field and selects the value its empty rows lean to most.
    await fireEvent.click(screen.getByTitle('Zoom into lead_source and select app'));
    expect(nodesOf(chart.options.at(-1)!).map((one) => one.name)).toEqual(['lead_source']);
    expect(text(document.querySelector('.selon .meta'))).toBe('904 rows · 64% of the empty rows, against 15% of the filled rows');
    await fireEvent.click(screen.getByRole('button', { name: 'All Key Fields' }));
    expect(document.querySelector('.selon')).toBeNull();
  });

  it('shows again the tile the address names, its query opened without running it', async () => {
    const onzoom = vi.fn();
    render(EdaNullsV2, { result: RESULT, field: 'asking_price', fields: FIELDS, onzoom, part: { kind: 'tile', key: 'lead_source', tile: 'rest' } });
    await waitFor(() => expect(onzoom).toHaveBeenCalledWith(expect.objectContaining({ label: 'its empty rows with lead_source the rest of the 30 values' }), { kind: 'tile', key: 'lead_source', tile: 'rest' }, false));
    expect(text(document.querySelector('.selon'))).toContain('Selected: the rows where asking_price is null and lead_source is none of app, web');
  });

  it('shows the rows themselves under 30 empty rows, only the sentence without any, and proposes an Issue on a field that holds a role (DEC-ED-102, DEC-ED-104)', async () => {
    const onzoom = vi.fn();
    const few: NullsV2 = {
      rows: 41866,
      empty: 2,
      role: 'happenedAt',
      by: ['lead_id', 'lead_source'],
      boxes: [],
      few: { fields: ['lead_id', 'created_at', 'lead_source'], rows: [['lead-1', null, 'web'], ['lead-2', null, null]] },
      issue: true,
    };
    render(EdaNullsV2, { result: few, field: 'created_at', fields: FIELDS, onzoom });
    expect(text(document.querySelector('.says'))).toBe(
      'created_at is empty in 2 of 41,866 rows (0.00%). It holds the role When it happened of its model type, so it may never be empty. Too few to tell what they have in common: here are the rows themselves.',
    );
    expect(text(screen.getByRole('status'))).toContain('Data Hub proposes an Issue on created_at: “Empty in 2 rows, while it holds the role When it happened of its model type and may never be empty.”');
    const rows = within(screen.getByRole('region', { name: 'The empty rows' }));
    expect(rows.getAllByRole('row').map((row) => [...row.children].map((cell) => text(cell)).join(' '))).toEqual(['lead_id created_at lead_source', 'lead-1 empty web', 'lead-2 empty empty']);
    await fireEvent.click(rows.getByRole('button', { name: 'Zoom into this' }));
    expect(onzoom).toHaveBeenLastCalledWith({ label: 'its 2 empty rows', selection: { where: [{ kind: 'empty', field: 'created_at' }] } }, { kind: 'few' }, true);
    await fireEvent.click(screen.getByRole('button', { name: 'Not now' }));
    expect(screen.queryByRole('status')).toBeNull();
    expect(charts).toHaveLength(0);
    cleanup();

    render(EdaNullsV2, { result: { ...RESULT, empty: 0, boxes: [] }, field: 'asking_price', fields: FIELDS });
    expect(text(document.querySelector('.nl'))).toBe('asking_price is never empty: in none of its 41,866 rows.');
  });

  it('without a Key Field to group by, points to the Resource Card for who may choose them, and asks to tick one where none is ticked (DEC-ED-115)', () => {
    const none: NullsV2 = { ...RESULT, by: [], boxes: [] };
    render(EdaNullsV2, { result: none, field: 'asking_price', fields: FIELDS, groupings: 0, keyFieldsHref: '/resources/r1/querying' });
    expect(text(document.querySelector('.says'))).toBe(
      'asking_price is empty in 1,412 of 41,866 rows (3.4%). The Resource has no Key Field yet to group the empty rows by. Choose its Key Fields on the Resource Card',
    );
    expect(screen.getByRole('link', { name: 'Choose its Key Fields on the Resource Card' }).getAttribute('href')).toBe('/resources/r1/querying');
    cleanup();

    // Who may not choose them gets the sentence alone.
    render(EdaNullsV2, { result: none, field: 'asking_price', fields: FIELDS, groupings: 0 });
    expect(text(document.querySelector('.says'))).toBe('asking_price is empty in 1,412 of 41,866 rows (3.4%). The Resource has no Key Field yet to group the empty rows by.');
    expect(screen.queryByRole('link')).toBeNull();
    cleanup();

    // Key Fields to group by, none of them ticked: the settings tick them.
    render(EdaNullsV2, { result: none, field: 'asking_price', fields: FIELDS, groupings: 3, keyFieldsHref: '/resources/r1/querying' });
    expect(text(document.querySelector('.says'))).toBe('asking_price is empty in 1,412 of 41,866 rows (3.4%). Tick a Key Field in the settings to see what its empty rows have in common.');
    expect(screen.queryByRole('link')).toBeNull();
    cleanup();

    setLanguage('nl');
    render(EdaNullsV2, { result: none, field: 'asking_price', fields: FIELDS, groupings: 0, keyFieldsHref: '/resources/r1/querying' });
    expect(text(document.querySelector('.says'))).toContain('De Resource heeft nog geen Key Field waarop de lege rijen gegroepeerd kunnen worden. Kies zijn Key Fields op de Resource Card');
  });

  it('keeps every digit of a whole number beyond 2^53, in its tile, its query and its few rows (DEC-ED-115)', async () => {
    // 2^53 + 1, which a number of JavaScript rounds to 2^53.
    const id = '9007199254740993';
    const offices = box('office_id', 'values', [tile({ kind: 'value', value: id }, 1000, 2000), tile({ kind: 'value', value: '7' }, 412, 38454)]);
    const fields = [...FIELDS, { name: 'office_id', type: 'INT64' }];
    const onzoom = vi.fn();
    render(EdaNullsV2, { result: { ...RESULT, by: ['office_id'], boxes: [offices] }, field: 'asking_price', fields, onzoom, part: { kind: 'tile', key: 'office_id', tile: `value:${id}` } });
    await waitFor(() =>
      expect(onzoom).toHaveBeenCalledWith(
        { label: `its empty rows with office_id ${id}`, selection: { where: [{ kind: 'empty', field: 'asking_price' }, { kind: 'equals', field: 'office_id', value: id }] } },
        { kind: 'tile', key: 'office_id', tile: `value:${id}` },
        false,
      ),
    );
    cleanup();

    const few: NullsV2 = { rows: 41866, empty: 1, role: null, by: ['office_id'], boxes: [], few: { fields: ['lead_id', 'asking_price', 'office_id'], rows: [['lead-1', null, id]] }, issue: false };
    render(EdaNullsV2, { result: few, field: 'asking_price', fields });
    const rows = within(screen.getByRole('region', { name: 'The empty rows' }));
    expect(rows.getAllByRole('row').map((row) => [...row.children].map((cell) => text(cell)).join(' '))).toEqual(['lead_id asking_price office_id', 'lead-1 empty 9,007,199,254,740,993']);
  });

  it('marks a tile with the sign of each Note whose Scope is its value alone, the strongest first, the others counted (DEC-ED-116)', async () => {
    render(EdaNullsV2, { result: RESULT, field: 'asking_price', fields: FIELDS, notes: NOTES });
    const chart = await drawn();
    const [source, created, loan] = nodesOf(chart.options.at(-1)!);
    // app: GAP-237 before OBS-238, counted; web, too small to name in the overview, its kind alone; the rest none.
    expect(labelsOf(source)).toEqual(['{gap|GAP-237 +1}  {n|app}\n{s|64% · 15% filled}', '{iss|ISS}', '{n|the rest of the 30 values}\n{s|24% · 54% filled}']);
    expect(source?.children?.[1]?.label?.padding).toEqual([6, 6]);
    expect(labelsOf(created)?.[0]).toMatch(/^\{obs\|OBS-241\} {2}\{n\|Dec 2023\s–\sJun 2024\}/);
    expect(labelsOf(loan)).toEqual(['{n|any value}\n{s|100% · 100% filled}']);
    // The chip on paper, its border and words in the colour of its kind, each kind its own.
    const label = (chart.options.at(-1)!.series as { label: { rich: Record<string, Record<string, unknown>> } }[])[0]!.label;
    const paper = ((chart.options.at(-1)!.series as { levels: { itemStyle: { color: string } }[] }[])[0]!.levels[0]!).itemStyle.color;
    for (const tone of ['iss', 'gap', 'obs']) {
      expect(label.rich[tone]).toMatchObject({ backgroundColor: paper, borderWidth: 1, borderRadius: 4, padding: [2, 5], fontSize: 10.5, fontWeight: 600 });
      expect(label.rich[tone]?.borderColor).toBe(label.rich[tone]?.color);
    }
    expect(new Set(['iss', 'gap', 'obs'].map((tone) => label.rich[tone]?.color)).size).toBe(3);
    // The tooltip names the code and the title of each, after its figures, the strongest first.
    const tip = tipOf(chart, JSON.stringify(['lead_source', 'value:app']));
    expect(tip).toContain('<span class="dh-tip-line"><i class="dh-tip-dot dh-tip-gap"></i><b class="dh-tip-code">GAP-237</b> The app does not ask for the asking price</span><span class="dh-tip-line"><i class="dh-tip-dot dh-tip-observation"></i><b class="dh-tip-code">OBS-238</b> Leads of the app are entered by hand</span><span class="dh-tip-hint">A click zooms into lead_source</span>');
    expect(tip).not.toContain('GAP-242');
    expect(tipOf(chart, JSON.stringify(['lead_source', 'value:web']))).toContain('<b class="dh-tip-code">ISS-240</b> Leads of the web &lt;form&gt; lose their price');
    expect(tipOf(chart, JSON.stringify(['lead_source', 'rest']))).not.toContain('dh-tip-code');
  });

  it('shows the sign in the zoom too, where a click still selects the tile, and draws it anew as the Notes listed change, keeping the zoom and the selection', async () => {
    const view = render(EdaNullsV2, { result: RESULT, field: 'asking_price', fields: FIELDS, notes: NOTES });
    const chart = await drawn();
    const click = chart.handlers.get('click')!;
    click({ data: { id: JSON.stringify(['lead_source']) } });
    await tick();
    // Zoomed in, web is named, and its sign its code.
    expect(labelsOf(nodesOf(chart.options.at(-1)!)[0])?.slice(0, 2)).toEqual([
      '{gap|GAP-237 +1}  {n|app}\n{s|64% of the empty rows}\n{s|15% of the filled}',
      '{iss|ISS-240}  {n|web}\n{s|12% of the empty rows}\n{s|31% of the filled}',
    ]);
    // A click on the tile selects it, the chip no button of its own.
    click({ data: { id: JSON.stringify(['lead_source', 'value:app']) } });
    await tick();
    expect(text(document.querySelector('.selon .meta'))).toBe('904 rows · 64% of the empty rows, against 15% of the filled rows');
    // The Notes table lists others: the signs follow, the zoom and the selection stay.
    await view.rerender({ notes: [NOTES[0]!] });
    const [source] = nodesOf(chart.options.at(-1)!);
    expect(source?.name).toBe('lead_source');
    expect(labelsOf(source)?.slice(0, 2)).toEqual(['{obs|OBS-238}  {n|app}\n{s|64% of the empty rows}\n{s|15% of the filled}', '{n|web}\n{s|12% of the empty rows}\n{s|31% of the filled}']);
    expect(text(document.querySelector('.selon .meta'))).toBe('904 rows · 64% of the empty rows, against 15% of the filled rows');
    // Without the Notes, no sign; a tile too small to name in the overview shows nothing again.
    await view.rerender({ notes: undefined });
    await fireEvent.click(screen.getByRole('button', { name: 'All Key Fields' }));
    expect(labelsOf(nodesOf(chart.options.at(-1)!)[0])).toEqual(['{n|app}\n{s|64% · 15% filled}', null, '{n|the rest of the 30 values}\n{s|24% · 54% filled}']);
  });
});
