import type { NullsBox, NullsTile } from '@datahub/contracts/eda';
import type { Condition, FilterField } from '@datahub/contracts/row-filter';
import { describe, expect, it } from 'vitest';
import type { Note } from '@datahub/contracts/notes';
import {
  emptyConditions,
  emptySelection,
  hueOf,
  leanOf,
  loudOf,
  monthsOf,
  notesOnTile,
  opacityOf,
  sameScope,
  shareDigits,
  tileConditions,
  tileKey,
  tileOf,
  tileSelection,
  valueConditions,
} from './edaNulls.js';

const shares = { empty: 10, filled: 90, emptyShare: 0.1, filledShare: 0.01, shade: 0.3 };
const FIELDS: FilterField[] = [
  { name: 'asking_price', type: 'INT64' },
  { name: 'lead_source', type: 'STRING' },
  { name: 'created_at', type: 'TIMESTAMP' },
  { name: 'loan_amount', type: 'NUMERIC(12, 2)' },
  { name: 'score', type: 'FLOAT64' },
  { name: 'is_first_home', type: 'BOOL' },
  { name: 'office_id', type: 'INT64' },
];

describe('the treemap of Nulls (DEC-ED-96, DEC-ED-97, DEC-ED-99)', () => {
  it('gives each box the hue of its place among the Key Fields it groups by, as the prototype colours Credit leads', () => {
    const by = ['lead_id', 'created_at', 'lead_source', 'property_type', 'status', 'loan_amount', 'channel'];
    expect(by.map((key) => hueOf(by, key))).toEqual(['--col-magenta', '--col-olive', '--col-slate', '--col-bordeaux', '--col-teal', '--col-ochre', '--col-magenta']);
  });

  it('colours a tile a tenth at least and in full from its shade, a band loud from half its colour', () => {
    expect(opacityOf(0)).toBeCloseTo(0.1);
    expect(opacityOf(1)).toBeCloseTo(0.95);
    expect(opacityOf(2)).toBeCloseTo(0.95);
    expect(loudOf(0.1)).toBe(false);
    expect(loudOf(0.2)).toBe(true);
  });

  it('shows a share whole from 1%, finer under it, so that one row still shows', () => {
    expect([0.4, 0.0095, 0.005, 0.00095, 0.0001, 0].map(shareDigits)).toEqual([0, 0, 1, 1, 2, 0]);
  });

  it('keys each tile in its box, for the address, and finds it again', () => {
    const tiles: NullsTile[] = [
      { kind: 'value', value: 'web', ...shares },
      { kind: 'value', value: true, ...shares },
      { kind: 'empty', ...shares },
      { kind: 'rest', values: 23, shown: ['web'], ...shares },
      { kind: 'fork', from: '2023-12-01', before: '2024-07-01', ...shares },
      { kind: 'bin', from: null, before: 200000, ...shares },
      { kind: 'bin', from: 200000, before: null, ...shares },
    ];
    expect(tiles.map(tileKey)).toEqual(['value:web', 'value:true', 'empty', 'rest', 'fork:2023-12-01', 'bin:low', 'bin:200000']);
    const box: NullsBox = { field: 'lead_source', cut: 'values', differ: 0.4, lean: 3, tiles };
    expect(tileOf(box, 'rest')).toBe(tiles[3]);
    expect(tileOf(box, 'value:app')).toBeUndefined();
    expect(leanOf(box)).toBe(tiles[3]);
    expect(monthsOf(tiles[4] as Extract<NullsTile, { kind: 'fork' }>)).toEqual({ first: '2023-12', last: '2024-06' });
  });
});

describe('a selection on the treemap of Nulls (DEC-ED-79, DEC-ED-98)', () => {
  it('reads as conditions of the Row filter: the field empty, and the tile, each value as the Row filter keeps it', () => {
    const empty = { field: 'asking_price', operator: 'isNull', values: [] };
    expect(tileConditions('asking_price', 'lead_source', { kind: 'value', value: 'app', ...shares }, FIELDS)).toEqual([empty, { field: 'lead_source', operator: 'eq', values: ['app'] }]);
    expect(tileConditions('asking_price', 'is_first_home', { kind: 'value', value: true, ...shares }, FIELDS)).toEqual([empty, { field: 'is_first_home', operator: 'eq', values: [true] }]);
    expect(tileConditions('asking_price', 'office_id', { kind: 'value', value: '42', ...shares }, FIELDS)).toEqual([empty, { field: 'office_id', operator: 'eq', values: ['42'] }]);
    // A float is never equal: between the value and itself.
    expect(tileConditions('asking_price', 'score', { kind: 'value', value: '0.5', ...shares }, FIELDS)).toEqual([empty, { field: 'score', operator: 'between', values: [0.5, 0.5] }]);
    expect(tileConditions('asking_price', 'lead_source', { kind: 'empty', ...shares }, FIELDS)).toEqual([empty, { field: 'lead_source', operator: 'isNull', values: [] }]);
    expect(tileConditions('asking_price', 'lead_source', { kind: 'rest', values: 23, shown: ['web', 'app'], ...shares }, FIELDS)).toEqual([
      empty,
      { field: 'lead_source', operator: 'notIn', values: ['web', 'app'] },
    ]);
    // An exact decimal takes no list: not each value shown.
    expect(tileConditions('asking_price', 'loan_amount', { kind: 'rest', values: 4, shown: ['100.5'], ...shares }, FIELDS)).toEqual([empty, { field: 'loan_amount', operator: 'ne', values: ['100.5'] }]);
    expect(tileConditions('asking_price', 'created_at', { kind: 'fork', from: '2023-12-01', before: '2024-07-01', ...shares }, FIELDS)).toEqual([
      empty,
      { field: 'created_at', operator: 'between', values: ['2023-12-01', '2024-06-30'] },
    ]);
    expect(tileConditions('asking_price', 'loan_amount', { kind: 'bin', from: 100000, before: 200000, ...shares }, FIELDS)).toEqual([
      empty,
      { field: 'loan_amount', operator: 'ge', values: ['100000'] },
      { field: 'loan_amount', operator: 'lt', values: ['200000'] },
    ]);
    expect(tileConditions('asking_price', 'loan_amount', { kind: 'bin', from: null, before: 0.05, ...shares }, FIELDS)).toEqual([empty, { field: 'loan_amount', operator: 'lt', values: ['0.05'] }]);
    expect(tileConditions('asking_price', 'score', { kind: 'bin', from: 0.5, before: null, ...shares }, FIELDS)).toEqual([empty, { field: 'score', operator: 'ge', values: [0.5] }]);
    // One bin, as no cut separates the empty rows from the filled ones: any value.
    expect(tileConditions('asking_price', 'loan_amount', { kind: 'bin', from: null, before: null, ...shares }, FIELDS)).toEqual([empty, { field: 'loan_amount', operator: 'notNull', values: [] }]);
    expect(emptyConditions('asking_price')).toEqual([empty]);
  });

  it('is the same rows as a selection of eda, for its query and for Dig into', () => {
    const empty = { kind: 'empty', field: 'asking_price' };
    expect(tileSelection('asking_price', 'lead_source', { kind: 'value', value: 'app', ...shares }, FIELDS)).toEqual({ where: [empty, { kind: 'equals', field: 'lead_source', value: 'app' }] });
    expect(tileSelection('asking_price', 'office_id', { kind: 'value', value: '42', ...shares }, FIELDS)).toEqual({ where: [empty, { kind: 'equals', field: 'office_id', value: '42' }] });
    expect(tileSelection('asking_price', 'is_first_home', { kind: 'value', value: false, ...shares }, FIELDS)).toEqual({ where: [empty, { kind: 'equals', field: 'is_first_home', value: false }] });
    expect(tileSelection('asking_price', 'lead_source', { kind: 'empty', ...shares }, FIELDS)).toEqual({ where: [empty, { kind: 'empty', field: 'lead_source' }] });
    expect(tileSelection('asking_price', 'lead_source', { kind: 'rest', values: 23, shown: ['web'], ...shares }, FIELDS)).toEqual({
      where: [empty, { kind: 'hasValue', field: 'lead_source' }, { kind: 'notOneOf', field: 'lead_source', values: ['web'] }],
    });
    expect(tileSelection('asking_price', 'created_at', { kind: 'fork', from: '2023-12-01', before: '2024-07-01', ...shares }, FIELDS)).toEqual({
      where: [empty, { kind: 'range', field: 'created_at', from: '2023-12-01', before: '2024-07-01' }],
    });
    expect(tileSelection('asking_price', 'loan_amount', { kind: 'bin', from: null, before: 100000, ...shares }, FIELDS)).toEqual({ where: [empty, { kind: 'range', field: 'loan_amount', before: 100000 }] });
    expect(tileSelection('asking_price', 'loan_amount', { kind: 'bin', from: null, before: null, ...shares }, FIELDS)).toEqual({ where: [empty, { kind: 'hasValue', field: 'loan_amount' }] });
    expect(emptySelection('asking_price')).toEqual({ where: [empty] });
  });

  it('keeps a whole number or an exact decimal as the text of its digits, so that an id beyond 2^53 keeps every one (DEC-ED-115)', () => {
    // 2^53 + 1, which a number of JavaScript rounds to 2^53.
    const id = '9007199254740993';
    expect(String(Number(id))).not.toBe(id);
    expect(tileConditions('asking_price', 'office_id', { kind: 'value', value: id, ...shares }, FIELDS)).toEqual([
      { field: 'asking_price', operator: 'isNull', values: [] },
      { field: 'office_id', operator: 'eq', values: [id] },
    ]);
    expect(tileSelection('asking_price', 'office_id', { kind: 'value', value: id, ...shares }, FIELDS)).toEqual({
      where: [
        { kind: 'empty', field: 'asking_price' },
        { kind: 'equals', field: 'office_id', value: id },
      ],
    });
    expect(tileSelection('asking_price', 'office_id', { kind: 'rest', values: 12, shown: [id, '9007199254740995'], ...shares }, FIELDS).where[2]).toEqual({
      kind: 'notOneOf',
      field: 'office_id',
      values: [id, '9007199254740995'],
    });
    // An exact decimal as its digits too; a float as a number, which it is in BigQuery as well.
    expect(tileSelection('asking_price', 'loan_amount', { kind: 'value', value: '12345678901234567.25', ...shares }, FIELDS).where[1]).toEqual({
      kind: 'equals',
      field: 'loan_amount',
      value: '12345678901234567.25',
    });
    expect(tileSelection('asking_price', 'score', { kind: 'value', value: '0.5', ...shares }, FIELDS).where[1]).toEqual({ kind: 'equals', field: 'score', value: 0.5 });
  });
});

describe('the sign of a Note on a tile of Nulls (DEC-ED-116)', () => {
  type Marked = Pick<Note, 'code' | 'type' | 'conditions' | 'status' | 'removed'>;
  const note = (code: string, type: Note['type'], conditions: Note['conditions'], status: Note['status'] = type === 'observation' ? null : 'open', removed: Note['removed'] = null): Marked => ({
    code,
    type,
    conditions,
    status,
    removed,
  });

  it('holds on the value of the tile alone, without the field being empty, which the selection adds', () => {
    const app: NullsTile = { kind: 'value', value: 'app', ...shares };
    expect(valueConditions('lead_source', app, FIELDS)).toEqual([{ field: 'lead_source', operator: 'eq', values: ['app'] }]);
    expect(tileConditions('asking_price', 'lead_source', app, FIELDS)).toEqual([{ field: 'asking_price', operator: 'isNull', values: [] }, ...valueConditions('lead_source', app, FIELDS)]);
    expect(valueConditions('lead_source', { kind: 'empty', ...shares }, FIELDS)).toEqual([{ field: 'lead_source', operator: 'isNull', values: [] }]);
    expect(valueConditions('loan_amount', { kind: 'bin', from: 100000, before: 200000, ...shares }, FIELDS)).toEqual([
      { field: 'loan_amount', operator: 'ge', values: ['100000'] },
      { field: 'loan_amount', operator: 'lt', values: ['200000'] },
    ]);
    expect(valueConditions('loan_amount', { kind: 'rest', values: 4, shown: ['100.5', '7'], ...shares }, FIELDS)).toEqual([
      { field: 'loan_amount', operator: 'ne', values: ['100.5'] },
      { field: 'loan_amount', operator: 'ne', values: ['7'] },
    ]);
  });

  it('compares two Scopes as sets of conditions, each value as text, the order of the conditions and of a list free', () => {
    const from: Condition = { field: 'loan_amount', operator: 'ge', values: ['100000'] };
    const before: Condition = { field: 'loan_amount', operator: 'lt', values: ['200000'] };
    expect(sameScope([from, before], [before, from])).toBe(true);
    // A value as a number or as its digits, true or 'true': the same text.
    expect(sameScope([{ field: 'loan_amount', operator: 'ge', values: [100000] }], [{ field: 'loan_amount', operator: 'ge', values: ['100000'] }])).toBe(true);
    expect(sameScope([{ field: 'is_first_home', operator: 'eq', values: [true] }], [{ field: 'is_first_home', operator: 'eq', values: ['true'] }])).toBe(true);
    expect(sameScope([{ field: 'lead_source', operator: 'notIn', values: ['web', 'app'] }], [{ field: 'lead_source', operator: 'notIn', values: ['app', 'web'] }])).toBe(true);
    // Between keeps its order: from and to.
    expect(sameScope([{ field: 'score', operator: 'between', values: [1, 2] }], [{ field: 'score', operator: 'between', values: [2, 1] }])).toBe(false);
    // Another field, operator or value, or one condition more or less, is another Scope.
    expect(sameScope([{ field: 'lead_source', operator: 'eq', values: ['app'] }], [{ field: 'lead_source', operator: 'eq', values: ['web'] }])).toBe(false);
    expect(sameScope([{ field: 'lead_source', operator: 'eq', values: ['app'] }], [{ field: 'lead_source', operator: 'ne', values: ['app'] }])).toBe(false);
    expect(sameScope([from, before], [from])).toBe(false);
    expect(sameScope([], [])).toBe(true);
  });

  it('marks a tile with the Notes whose Scope is its value alone, the strongest first, each kind in the order given', () => {
    const app = valueConditions('lead_source', { kind: 'value', value: 'app', ...shares }, FIELDS);
    const notes = [
      note('OBS-238', 'observation', [{ field: 'lead_source', operator: 'eq', values: ['app'] }]),
      note('GAP-237', 'gap', [{ field: 'lead_source', operator: 'eq', values: ['app'] }]),
      note('OBS-239', 'observation', [{ field: 'lead_source', operator: 'eq', values: ['app'] }]),
      note('ISS-240', 'issue', [{ field: 'lead_source', operator: 'eq', values: ['app'] }]),
      // The field being empty besides: a condition more, no mark.
      note('GAP-241', 'gap', [
        { field: 'asking_price', operator: 'isNull', values: [] },
        { field: 'lead_source', operator: 'eq', values: ['app'] },
      ]),
      // Another value, or every row.
      note('GAP-242', 'gap', [{ field: 'lead_source', operator: 'eq', values: ['web'] }]),
      note('OBS-243', 'observation', []),
      // No longer in force: a fixed Issue, a closed Gap and a removed Observation mark nothing (DEC-ED-122).
      note('ISS-244', 'issue', [{ field: 'lead_source', operator: 'eq', values: ['app'] }], 'fixed'),
      note('GAP-245', 'gap', [{ field: 'lead_source', operator: 'eq', values: ['app'] }], 'closed'),
      note('OBS-246', 'observation', [{ field: 'lead_source', operator: 'eq', values: ['app'] }], null, { by: 'An Claes', at: '2026-12-01T09:00:00Z' }),
    ];
    expect(notesOnTile(notes, app).map((one) => one.code)).toEqual(['ISS-240', 'GAP-237', 'OBS-238', 'OBS-239']);
    expect(notesOnTile(notes, valueConditions('lead_source', { kind: 'empty', ...shares }, FIELDS))).toEqual([]);
    expect(notesOnTile([], app)).toEqual([]);
  });
});
