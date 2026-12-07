// The result of Nulls in edaV2, on the page of a cell (DEC-ED-95 to DEC-ED-105, DEC-ED-109 to DEC-ED-112, DEC-ED-116):
// what its treemap, its table Per Key Field, its selections and the Notes on its tiles are made of, worked out from the
// result eda gave, without words.
// The words are the screen's own (EdaNullsV2.svelte), from the translation files. The figures, the tiles, their shares
// and shades and how much each box differs, are eda's (services/eda/src/probes/nulls.ts, TR-ED-24): this module only
// draws and selects them, as the prototype does (docs/design/screens/edav2-nulls.js).

import { addDays, type NullsBox, type NullsTile, type RowCondition, type Selection } from '@datahub/contracts/eda';
import { isInForce, type Note, NOTE_TYPES } from '@datahub/contracts/notes';
import { type Condition, type ConditionValue, type FilterField, kindOf, type ValueKind } from '@datahub/contracts/row-filter';

/**
 * The hues of the boxes, by the place of their Key Field among those it groups by, in the order of the Resource Card: the
 * colours of the prototype for Credit leads, the first Key Field magenta.
 */
export const NULLS_HUES = ['--col-magenta', '--col-olive', '--col-slate', '--col-bordeaux', '--col-teal', '--col-ochre'] as const;
export type NullsHue = (typeof NULLS_HUES)[number];

/** The hue of a box: by the place of its Key Field among those the empty rows are grouped by. */
export const hueOf = (by: readonly string[], key: string): NullsHue => NULLS_HUES[Math.max(0, by.indexOf(key)) % NULLS_HUES.length] ?? NULLS_HUES[0];

/** How strongly a tile is coloured: a tenth at least, full from +30 points more than among the filled rows (DEC-ED-96, DEC-ED-97). */
export const opacityOf = (shade: number): number => 0.1 + 0.85 * Math.min(1, Math.max(0, shade));

/** Whether the band of a box is loud enough for white words: more than half its colour. */
export const loudOf = (differ: number): boolean => opacityOf(differ / 0.3) > 0.5;

/** Under this share of the empty rows a tile shows no words, in the overview and zoomed into its Key Field (OP-ED-55). */
export const LABEL_FROM = { overview: 0.14, zoom: 0.02 } as const;

/** The tile its empty rows lean to most (DEC-ED-100). */
export const leanOf = (box: NullsBox): NullsTile | undefined => box.tiles[box.lean] ?? box.tiles[0];

/**
 * The key of a tile in its box, as the address keeps it: `value:<value>`, `empty`, `rest`, `fork:<first day>` or
 * `bin:<lower bound>`, `bin:low` for the bin open below.
 */
export function tileKey(tile: NullsTile): string {
  switch (tile.kind) {
    case 'value':
      return `value:${String(tile.value)}`;
    case 'fork':
      return `fork:${tile.from}`;
    case 'bin':
      return `bin:${tile.from === null ? 'low' : String(tile.from)}`;
    default:
      return tile.kind;
  }
}

/** A tile of a box, by its key. */
export const tileOf = (box: NullsBox | undefined, key: string): NullsTile | undefined => box?.tiles.find((tile) => tileKey(tile) === key);

/**
 * A share as the treemap shows it, in percent: whole from 1%, finer under it, so that a value of one row still shows.
 * The digits it takes, for a number in the language of the page.
 */
export function shareDigits(share: number): number {
  const percent = share * 100;
  return percent >= 0.95 || percent === 0 ? 0 : percent >= 0.095 ? 1 : 2;
}

/** The last day of a fork: the day before the 1st of the month after it. */
export const lastDayOf = (tile: Extract<NullsTile, { kind: 'fork' }>): string => addDays(tile.before, -1);

/** A bound of a bin of a number as the Row filter keeps it: the digits of an `INT64` or a `NUMERIC`, a `FLOAT64` as a number. */
function numberValue(value: number, kind: ValueKind | null): ConditionValue {
  if (kind === 'float') return value;
  const digits = value.toLocaleString('en-US', { useGrouping: false, maximumFractionDigits: 20 });
  return digits === '-0' ? '0' : digits;
}

/** A value of a Key Field, as eda answered it as text, as the Row filter keeps it. */
function filterValue(value: string | boolean, kind: ValueKind | null): ConditionValue {
  if (typeof value === 'boolean' || kind === 'text' || kind === null) return value;
  if (kind === 'bool') return value === 'true';
  if (kind === 'float') return Number(value);
  return value;
}

/**
 * A value of a Key Field as eda compares it: a float a number, true or false, or a text. A whole number or an exact
 * decimal stays the text of its digits eda answered, as the Row filter keeps it, so that an id beyond 2^53 is not
 * rounded on its way to eda and back to BigQuery (DEC-ED-115).
 */
function edaValue(value: string | boolean, kind: ValueKind | null): string | number | boolean {
  if (typeof value === 'boolean') return value;
  if (kind === 'float') return Number(value);
  if (kind === 'bool') return value === 'true';
  return value;
}

/**
 * The conditions of the Row filter for the value of a tile alone, without the field being empty: what a Note on the tile
 * holds on, and what a Note must hold on to mark it (DEC-ED-116). A value is that value, an empty value is empty, a fork
 * is between its first and its last day, a bin from its lower bound and below its upper bound, a bin open at both ends
 * any value, the rest none of the values shown. A float is never equal, a list of exact decimals no list: for them,
 * between the value and itself, and not each value shown.
 */
export function valueConditions(key: string, tile: NullsTile, fields: readonly FilterField[]): Condition[] {
  const type = fields.find((one) => one.name === key)?.type ?? 'STRING';
  const kind = kindOf(type);
  switch (tile.kind) {
    case 'empty':
      return [{ field: key, operator: 'isNull', values: [] }];
    case 'value': {
      const value = filterValue(tile.value, kind);
      return [kind === 'float' ? { field: key, operator: 'between', values: [value, value] } : { field: key, operator: 'eq', values: [value] }];
    }
    case 'rest': {
      const shown = tile.shown.map((one) => filterValue(one, kind));
      if (kind === 'text' || kind === 'int') return [{ field: key, operator: 'notIn', values: shown }];
      return shown.map((one): Condition => ({ field: key, operator: 'ne', values: [one] }));
    }
    case 'fork':
      return [{ field: key, operator: 'between', values: [tile.from, lastDayOf(tile)] }];
    case 'bin':
      // One bin, without a cut: every row with a value.
      if (tile.from === null && tile.before === null) return [{ field: key, operator: 'notNull', values: [] }];
      return [
        ...(tile.from === null ? [] : [{ field: key, operator: 'ge', values: [numberValue(tile.from, kind)] } satisfies Condition]),
        ...(tile.before === null ? [] : [{ field: key, operator: 'lt', values: [numberValue(tile.before, kind)] } satisfies Condition]),
      ];
  }
}

/**
 * The conditions of the Row filter for a tile, read as a sentence under the treemap (DEC-ED-79, DEC-ED-98): the field is
 * empty, and the value of the tile holds. Zoom into this and the selection bar read these, as they show the empty rows
 * themselves (DEC-ED-116).
 */
export const tileConditions = (field: string, key: string, tile: NullsTile, fields: readonly FilterField[]): Condition[] => [
  ...emptyConditions(field),
  ...valueConditions(key, tile, fields),
];

/**
 * The same rows as a selection of eda, for the query of a tile and for Dig into (TR-ED-13, FR-ED-20): the field empty,
 * and the tile: its value, its empty value, the rest with a value and none of those shown, a fork from its first day
 * before the 1st of the month after it, a bin from its lower bound before its upper bound.
 */
export function tileSelection(field: string, key: string, tile: NullsTile, fields: readonly FilterField[]): Selection {
  const kind = kindOf(fields.find((one) => one.name === key)?.type ?? 'STRING');
  const empty: RowCondition = { kind: 'empty', field };
  switch (tile.kind) {
    case 'empty':
      return { where: [empty, { kind: 'empty', field: key }] };
    case 'value':
      return { where: [empty, { kind: 'equals', field: key, value: edaValue(tile.value, kind) }] };
    case 'rest':
      return { where: [empty, { kind: 'hasValue', field: key }, { kind: 'notOneOf', field: key, values: tile.shown.map((one) => edaValue(one, kind)) }] };
    case 'fork':
      return { where: [empty, { kind: 'range', field: key, from: tile.from, before: tile.before }] };
    case 'bin':
      if (tile.from === null && tile.before === null) return { where: [empty, { kind: 'hasValue', field: key }] };
      return { where: [empty, { kind: 'range', field: key, ...(tile.from === null ? {} : { from: tile.from }), ...(tile.before === null ? {} : { before: tile.before }) }] };
  }
}

/** The rows where the field is empty, as a selection of eda: the query of its few empty rows (DEC-ED-102). */
export const emptySelection = (field: string): Selection => ({ where: [{ kind: 'empty', field }] });

/** The conditions of the Row filter for the few empty rows: the field is empty. */
export const emptyConditions = (field: string): Condition[] => [{ field, operator: 'isNull', values: [] }];

// ----------------------------------------------------------------------------------------------------------------
// The sign of a Note on a tile (DEC-ED-113, DEC-ED-116, edav2-nulls.js)

/** A condition as it is compared: its field, its operator and its values as text, a list of values in any order. */
function conditionKey(condition: Condition): string {
  const values = condition.values.map(String);
  return JSON.stringify([condition.field, condition.operator, condition.operator === 'in' || condition.operator === 'notIn' ? values.sort() : values]);
}

/**
 * Whether two Scopes hold on the same rows as they are written: the same conditions, each its field, its operator and its
 * values compared as text, in any order. One condition more or less, and they are not the same.
 */
export function sameScope(a: readonly Condition[], b: readonly Condition[]): boolean {
  if (a.length !== b.length) return false;
  const left = a.map(conditionKey).sort();
  const right = b.map(conditionKey).sort();
  return left.every((key, at) => key === right[at]);
}

/**
 * The Notes that mark a tile (DEC-ED-116): those in force whose Scope is the value of the tile alone, its conditions
 * exactly those of the value, the strongest first, an Issue, then a Gap, then an Observation, each kind in the order
 * given. A fixed Issue, a closed Gap or a removed Note marks none, whatever the Notes table lists (DEC-ED-122).
 */
export function notesOnTile<N extends Pick<Note, 'type' | 'conditions' | 'status' | 'removed'>>(notes: readonly N[], conditions: readonly Condition[]): N[] {
  return notes
    .filter((note) => isInForce(note) && sameScope(note.conditions, conditions))
    .sort((a, b) => NOTE_TYPES.indexOf(a.type) - NOTE_TYPES.indexOf(b.type));
}

/** What is selected on the treemap (DEC-ED-98): a tile of a Key Field, by its key. */
export interface NullsSelection {
  readonly key: string;
  readonly tile: string;
}

/** The months a fork covers, as its first and its last month, `YYYY-MM`. */
export const monthsOf = (tile: Extract<NullsTile, { kind: 'fork' }>): { first: string; last: string } => ({ first: tile.from.slice(0, 7), last: lastDayOf(tile).slice(0, 7) });
