/**
 * The EDA of a Resource (domain 15): one catalogue of its EDA-Probes, what each applies to on a Resource, when a
 * needed one is complete, what the EDA covers, and the shapes of the answers of the service eda. One definition for
 * eda and the web app (TR-ED-02).
 *
 * The EDA-Probes and their level per model type are the table of DEC-ED-11 and DEC-ED-12, with the three of DEC-ED-14,
 * Values without a match taken into Relationships hold (DEC-ED-53), and the clusters of gaps into the Key Fields of
 * Nulls per Key Field (DEC-ED-95);
 * the rows of the table are a fact of the EDA, counted by The grain holds and Nulls per Key Field (DEC-ED-32).
 * An EDA-Probe is set on its fields and gives a result per field, or per pair or group, or for the table as a whole
 * (DEC-ED-17); a needed one is complete once it has run, set on every field it applies to (DEC-ED-21). Data Hub runs
 * four of them in the first build (DEC-ED-26), and since then Date range, Distribution of categories, Disguised nulls,
 * Impossible values and Relationships hold; the others are listed as coming and, needed, still count (OP-ED-09).
 */
import { kindOf, type ModelType, type TypeRole } from './modelTypes.js';
import type { NoteType } from './notes.js';

/** The EDA-Steps, in their order (DEC-ED-11). */
export const EDA_STEPS = ['basis', 'gaps', 'weight', 'correctness', 'relations'] as const;
export type EdaStep = (typeof EDA_STEPS)[number];

/** Where on a table an EDA-Probe looks (DEC-ED-16): its rows, one column, two columns together, another Resource. */
export type EdaPlace = 'rows' | 'column' | 'columns' | 'resource';

/** How much a model type needs an EDA-Probe (DEC-ED-12): Must, Should or Could. Not offered is left out. */
export type ProbeLevel = 'must' | 'should' | 'could';

/** The EDA-Probes, in the order of the table of DEC-ED-11. */
export const PROBE_KEYS = [
  'grainHolds',
  'dateRange',
  'volumeOverTime',
  'settling',
  'howOftenThingsChange',
  'nullsPerKeyField',
  'disguisedNulls',
  'distributionOfNumbers',
  'distributionOfCategories',
  'sharePerSegment',
  'outliers',
  'mode',
  'spread',
  'impossibleValues',
  'storedAsText',
  'variants',
  'relationshipsHold',
  'datesInOrder',
  'addsUpToSource',
  'derivedValuesAgree',
  'differencesBetweenSegments',
  'correlations',
  'chancePerSegment',
] as const;
export type ProbeKey = (typeof PROBE_KEYS)[number];

/** What an EDA-Probe can be set on, so that what it applies to on a Resource follows. */
type Target =
  | 'table' // the table as a whole, its rows
  | 'grain' // the fields of the grain, together
  | 'roleDate' // the date its role names
  | 'updatedAt' // when a state was last updated
  | 'any' // any field
  | 'numbers'
  | 'texts'
  | 'dates'
  | 'unmapped' // a field not mapped to an Entity
  | 'mapped' // a field mapped to an Entity
  | 'createdUpdated' // when a state was created and last updated, together
  | 'pairs'; // two fields or more, together

export interface ProbeSpec {
  key: ProbeKey;
  /** Its name, in English: the web app translates it. */
  name: string;
  step: EdaStep;
  place: EdaPlace;
  target: Target;
  /** Its level per model type; a model type it is not offered for is left out. */
  levels: Partial<Record<ModelType, ProbeLevel>>;
  /** Whether Data Hub runs it yet (DEC-ED-26). */
  runs: boolean;
}

const M = 'must' as const;
const S = 'should' as const;
const C = 'could' as const;
/** The six model types in the order of the columns of the table: event, state, fact, dimension, aggregate, other. */
function levels(...row: (ProbeLevel | null)[]): Partial<Record<ModelType, ProbeLevel>> {
  const types: ModelType[] = ['event', 'state', 'fact', 'dimension', 'aggregate', 'other'];
  return Object.fromEntries(types.flatMap((type, index) => (row[index] ? [[type, row[index]]] : []))) as Partial<Record<ModelType, ProbeLevel>>;
}

/** The EDA-Probes (DEC-ED-11, DEC-ED-12, DEC-ED-14, DEC-ED-32), in order. */
export const PROBES: Readonly<Record<ProbeKey, ProbeSpec>> = {
  grainHolds: { key: 'grainHolds', name: 'The grain holds', step: 'basis', place: 'rows', target: 'grain', levels: levels(M, M, M, M, M, M), runs: true },
  dateRange: { key: 'dateRange', name: 'Date range', step: 'basis', place: 'rows', target: 'roleDate', levels: levels(M, M, M, null, M, null), runs: true },
  volumeOverTime: { key: 'volumeOverTime', name: 'Volume over time, with empty periods', step: 'basis', place: 'rows', target: 'roleDate', levels: levels(M, C, M, null, M, null), runs: true },
  settling: { key: 'settling', name: 'Settling between EDA-Reruns', step: 'basis', place: 'rows', target: 'roleDate', levels: levels(S, null, S, null, C, null), runs: false },
  howOftenThingsChange: { key: 'howOftenThingsChange', name: 'How often things change', step: 'basis', place: 'rows', target: 'updatedAt', levels: levels(null, C, null, null, null, null), runs: false },
  nullsPerKeyField: { key: 'nullsPerKeyField', name: 'Nulls per Key Field', step: 'gaps', place: 'column', target: 'any', levels: levels(M, M, M, M, M, M), runs: true },
  disguisedNulls: { key: 'disguisedNulls', name: 'Disguised nulls', step: 'gaps', place: 'column', target: 'any', levels: levels(M, M, M, M, M, M), runs: true },
  distributionOfNumbers: { key: 'distributionOfNumbers', name: 'Distribution of numbers', step: 'weight', place: 'column', target: 'numbers', levels: levels(M, M, M, M, M, M), runs: true },
  distributionOfCategories: { key: 'distributionOfCategories', name: 'Distribution of categories', step: 'weight', place: 'column', target: 'texts', levels: levels(M, M, M, M, M, M), runs: true },
  sharePerSegment: { key: 'sharePerSegment', name: 'Share per segment', step: 'weight', place: 'column', target: 'texts', levels: levels(S, S, S, S, S, C), runs: false },
  outliers: { key: 'outliers', name: 'Outliers', step: 'weight', place: 'column', target: 'numbers', levels: levels(S, S, S, C, S, C), runs: false },
  mode: { key: 'mode', name: 'The mode', step: 'weight', place: 'column', target: 'any', levels: levels(S, S, S, S, S, S), runs: false },
  spread: { key: 'spread', name: 'Spread', step: 'weight', place: 'column', target: 'numbers', levels: levels(S, S, M, S, M, S), runs: false },
  impossibleValues: { key: 'impossibleValues', name: 'Impossible values', step: 'correctness', place: 'column', target: 'unmapped', levels: levels(M, M, M, M, M, M), runs: true },
  storedAsText: { key: 'storedAsText', name: 'Numbers or dates stored as text', step: 'correctness', place: 'column', target: 'texts', levels: levels(S, S, S, S, S, S), runs: false },
  variants: { key: 'variants', name: 'Variants of one category', step: 'correctness', place: 'column', target: 'texts', levels: levels(S, S, S, M, C, S), runs: false },
  relationshipsHold: { key: 'relationshipsHold', name: 'Relationships hold', step: 'correctness', place: 'resource', target: 'mapped', levels: levels(M, M, M, M, M, M), runs: true },
  datesInOrder: { key: 'datesInOrder', name: 'Dates in order', step: 'correctness', place: 'columns', target: 'createdUpdated', levels: levels(null, M, null, null, null, null), runs: false },
  addsUpToSource: { key: 'addsUpToSource', name: 'The aggregate adds up to its source', step: 'correctness', place: 'resource', target: 'table', levels: levels(null, null, null, null, S, null), runs: false },
  derivedValuesAgree: { key: 'derivedValuesAgree', name: 'Derived values agree', step: 'relations', place: 'columns', target: 'pairs', levels: levels(C, C, C, C, C, C), runs: false },
  differencesBetweenSegments: { key: 'differencesBetweenSegments', name: 'Differences between segments', step: 'relations', place: 'columns', target: 'pairs', levels: levels(S, C, S, C, S, C), runs: false },
  correlations: { key: 'correlations', name: 'Correlations between Key Fields', step: 'relations', place: 'columns', target: 'pairs', levels: levels(C, C, C, C, C, C), runs: false },
  chancePerSegment: { key: 'chancePerSegment', name: 'Chance, per segment', step: 'relations', place: 'columns', target: 'pairs', levels: levels(C, C, C, C, C, C), runs: false },
};

/** The EDA-Probes Data Hub runs now (DEC-ED-26). */
export const RUNNABLE_PROBES: readonly ProbeKey[] = PROBE_KEYS.filter((key) => PROBES[key].runs);

/** The level of an EDA-Probe for a model type, or null where it is not offered. */
export function levelOf(probe: ProbeKey, modelType: ModelType | null): ProbeLevel | null {
  return modelType ? (PROBES[probe].levels[modelType] ?? null) : null;
}

/** The EDA-Probes offered for a model type, in order. */
export function probesFor(modelType: ModelType | null): ProbeKey[] {
  return PROBE_KEYS.filter((key) => levelOf(key, modelType) !== null);
}

// ----------------------------------------------------------------------------------------------------------------
// A Resource as the EDA sees it

/** A field of a Resource, in the order of its Resource Card (DEC-UX-323). */
export interface EdaField {
  name: string;
  /** Its type in BigQuery, such as `TIMESTAMP`. */
  dataType: string | null;
  /** Whether it is a Key Field (DEC-SR-19). */
  keyField: boolean;
  /** The role it holds for the model type of its Resource (FR-CO-44), if any. */
  role: TypeRole | null;
  /** Whether it is one of the fields of the grain. */
  grain: boolean;
  /** Whether it is mapped to an Entity and identifier (FR-RC-08). */
  mapped: boolean;
}

/** A Resource as the EDA works on it. */
export interface EdaResource {
  id: string;
  displayName: string;
  modelType: ModelType | null;
  level: number;
  fields: EdaField[];
}

/** The roles that name the date of the volume of a model type, in the order they are taken (DEC-ED-23). */
const ROLE_DATES: readonly TypeRole[] = ['happenedAt', 'occurredAt', 'period', 'asOf', 'createdAt'];

/** Why an EDA-Probe cannot run on a Resource. */
export type ProbeBlock = 'noGrain' | 'noRoleDate' | 'nothing';

/** What an EDA-Probe applies to on a Resource. */
export interface AppliesTo {
  /** On the table as a whole, its rows. */
  table: boolean;
  /** The fields it is set on by default, in the order of the Resource Card. */
  fields: string[];
  /** The fields a needed one must be set on to be complete: the Key Fields among them, or all for the grain or a date. */
  needs: string[];
  /** Why it cannot run here, if it cannot. */
  block: ProbeBlock | null;
}

function fits(field: EdaField, target: Target): boolean {
  const kind = kindOf(field.dataType);
  switch (target) {
    case 'any':
      return true;
    case 'numbers':
      return kind === 'number';
    case 'texts':
      return kind === 'text';
    case 'dates':
      return kind === 'date';
    case 'unmapped':
      return !field.mapped;
    case 'mapped':
      return field.mapped;
    default:
      return false;
  }
}

/** What an EDA-Probe applies to on a Resource (TR-ED-02). */
export function appliesTo(probe: ProbeKey, resource: EdaResource): AppliesTo {
  const target = PROBES[probe].target;
  const names = (fields: EdaField[]) => fields.map((field) => field.name);
  switch (target) {
    case 'table':
      return { table: true, fields: [], needs: [], block: null };
    case 'grain': {
      const grain = names(resource.fields.filter((field) => field.grain));
      return { table: true, fields: grain, needs: grain, block: grain.length ? null : 'noGrain' };
    }
    case 'roleDate': {
      const date = roleDate(resource);
      return { table: true, fields: date ? [date] : [], needs: date ? [date] : [], block: date ? null : 'noRoleDate' };
    }
    case 'updatedAt': {
      const updated = resource.fields.find((field) => field.role === 'updatedAt');
      return { table: true, fields: updated ? [updated.name] : [], needs: updated ? [updated.name] : [], block: updated ? null : 'noRoleDate' };
    }
    case 'createdUpdated': {
      const pair = resource.fields.filter((field) => field.role === 'createdAt' || field.role === 'updatedAt');
      return { table: false, fields: names(pair), needs: pair.length === 2 ? names(pair) : [], block: pair.length === 2 ? null : 'nothing' };
    }
    case 'pairs':
      return { table: false, fields: [], needs: [], block: null };
    default: {
      const fitting = resource.fields.filter((field) => fits(field, target));
      const keys = fitting.filter((field) => field.keyField);
      return { table: false, fields: names(keys), needs: names(keys), block: fitting.length ? null : 'nothing' };
    }
  }
}

/** The date its role names, which Volume over time is set on (DEC-ED-23). */
export function roleDate(resource: EdaResource): string | null {
  for (const role of ROLE_DATES) {
    const field = resource.fields.find((candidate) => candidate.role === role && kindOf(candidate.dataType) === 'date');
    if (field) return field.name;
  }
  return null;
}

/** Whether an EDA-Probe on a field covers it: the column probes per field, and the grain and a date for their fields. */
function covers(probe: ProbeKey, field: EdaField): boolean {
  const target = PROBES[probe].target;
  if (target === 'pairs') return true;
  if (target === 'table') return false;
  if (target === 'grain') return field.grain;
  if (target === 'roleDate' || target === 'updatedAt' || target === 'createdUpdated') return kindOf(field.dataType) === 'date';
  return fits(field, target);
}

// ----------------------------------------------------------------------------------------------------------------
// What an EDA holds, and what it covers

/** Data Hub's reading of a result (FR-ED-11): as expected, look at this, or for you to judge. */
export type DataHubReading = 'expected' | 'look' | 'judge';
/**
 * Who works on the EDA looked at a result, and when (DEC-ED-78): Seen without a Note says it is fine; what is known about
 * it is written as Notes. The readings Expected, Known and A problem are gone (DEC-RC-45).
 */
export interface Seen {
  by: Who;
  at: string;
}
/**
 * The Notes in force written on a result (DEC-ED-78): from its EDA-Probe on its field, or on the table as a whole. The
 * colour of its cell comes from the strongest of them, an Issue, then a Gap, then an Observation.
 */
export interface CellNotes {
  strongest: NoteType | null;
  inForce: number;
}
/** Where an EDA stands (DEC-ED-20). */
export type EdaStatus = 'inProgress' | 'explored';

/** The fields an EDA-Probe ran on, in its last run, for what it covers. */
export interface RunCover {
  probe: ProbeKey;
  fields: string[];
}

/**
 * Whether a needed EDA-Probe is complete: a run of it is set on every field it needs (DEC-ED-17, DEC-ED-21). One set on
 * a date while no field holds the date its model type names ran on the dates added, and is never complete until a
 * field does (DEC-ED-58).
 */
export function isComplete(probe: ProbeKey, resource: EdaResource, runs: readonly RunCover[]): boolean {
  const applies = appliesTo(probe, resource);
  if (applies.block === 'noRoleDate') return false;
  const needs = applies.needs;
  return runs.some((run) => run.probe === probe && needs.every((field) => run.fields.includes(field)));
}

/** Whether an EDA-Probe counts as needed on a Resource: Must for its model type, and something to apply to. */
export function isNeeded(probe: ProbeKey, resource: EdaResource): boolean {
  if (levelOf(probe, resource.modelType) !== 'must') return false;
  const applies = appliesTo(probe, resource);
  // An EDA-Probe on mapped fields counts only once a Key Field is mapped: a relationship matters when its field is a
  // Key Field (DEC-ED-19, DEC-ED-31).
  if (PROBES[probe].target === 'mapped') return applies.needs.length > 0;
  // A column EDA-Probe with no field it could ever be set on does not apply here; one waiting for the grain or a date
  // still counts, as the Data Team can record it.
  return !(applies.block === 'nothing' && !applies.table);
}

/** How a field stands in an EDA-Step: covered, needed and not covered, not needed, or no EDA-Probe of the step fits. */
export type CoverState = 'covered' | 'needed' | 'free' | 'none';

/** The EDA-Steps a field is shown in, per field (DEC-UX-322): the four on a column. */
export const FIELD_STEPS = ['gaps', 'weight', 'correctness', 'relations'] as const satisfies readonly EdaStep[];
export type FieldStep = (typeof FIELD_STEPS)[number];

export interface FieldCover {
  name: string;
  keyField: boolean;
  steps: Record<FieldStep, CoverState>;
}

/** What an EDA covers in its four places (DEC-ED-16). */
export interface Places {
  /** The needed EDA-Probes on the rows, and how many are complete. */
  rows: { needed: number; complete: number };
  /** The Key Fields, how many are covered in every EDA-Step they need, and how many in some. */
  keyFields: { total: number; complete: number; started: number };
  /** The needed EDA-Probes on two columns together. */
  columns: { needed: number; complete: number };
  /** The needed EDA-Probes on another Resource. */
  resources: { needed: number; complete: number };
}

/** What an EDA covers per field and in its places, from the fields its EDA-Probes last ran on. */
export function coverage(resource: EdaResource, runs: readonly RunCover[]): { fields: FieldCover[]; places: Places } {
  const offered = probesFor(resource.modelType);
  const fields = resource.fields.map((field): FieldCover => {
    const steps = Object.fromEntries(
      FIELD_STEPS.map((step) => {
        const fitting = offered.filter((probe) => PROBES[probe].step === step && covers(probe, field));
        if (!fitting.length) return [step, 'none'];
        if (runs.some((run) => fitting.includes(run.probe) && run.fields.includes(field.name))) return [step, 'covered'];
        const needed = fitting.some((probe) => isNeeded(probe, resource) && appliesTo(probe, resource).needs.includes(field.name));
        return [step, needed ? 'needed' : 'free'];
      }),
    ) as Record<FieldStep, CoverState>;
    return { name: field.name, keyField: field.keyField, steps };
  });
  const place = (where: EdaPlace) => {
    const needed = offered.filter((probe) => PROBES[probe].place === where && isNeeded(probe, resource));
    return { needed: needed.length, complete: needed.filter((probe) => isComplete(probe, resource, runs)).length };
  };
  const keys = fields.filter((field) => field.keyField);
  const keyFields = {
    total: keys.length,
    complete: keys.filter((field) => FIELD_STEPS.every((step) => field.steps[step] !== 'needed')).length,
    started: keys.filter((field) => FIELD_STEPS.some((step) => field.steps[step] === 'covered')).length,
  };
  return { fields, places: { rows: place('rows'), keyFields, columns: place('columns'), resources: place('resource') } };
}

/**
 * The best next step: The grain holds while it is open (DEC-ED-37); else the needed EDA-Probe Data Hub can run that
 * covers the most of what is missing (DEC-ED-16),
 * in the order of the table when they cover as much; null when none is left.
 */
export function bestNext(resource: EdaResource, runs: readonly RunCover[]): ProbeKey | null {
  const open = probesFor(resource.modelType).filter(
    (probe) => PROBES[probe].runs && isNeeded(probe, resource) && !isComplete(probe, resource, runs) && appliesTo(probe, resource).block === null,
  );
  // The grain holds comes first while it is open: every other result leans on what one row is (DEC-ED-37).
  if (open.includes('grainHolds')) return 'grainHolds';
  let best: ProbeKey | null = null;
  let most = -1;
  for (const probe of open) {
    const needs = appliesTo(probe, resource).needs;
    const missing = needs.length ? needs.filter((field) => !runs.some((run) => run.probe === probe && run.fields.includes(field))).length : 1;
    if (missing > most) {
      best = probe;
      most = missing;
    }
  }
  return best;
}

// ----------------------------------------------------------------------------------------------------------------
// The results of the EDA-Probes Data Hub runs (TR-ED-03)

/** The grain holds, for the table as a whole. */
export interface GrainResult {
  rows: number;
  /** The grain values. */
  values: number;
  /** The grain values on more than one row, and the rows they cover. */
  onMoreThanOne: number;
  rowsCovered: number;
  /** The rows with an empty grain field. */
  emptyGrain: number;
  /** How many grain values are on 1, 2, 3, and 4 rows or more. */
  buckets: [number, number, number, number];
  /** Up to 5 grain values on more than one row, most rows first. */
  examples: { values: Record<string, string | null>; rows: number }[];
}

/**
 * Nulls per Key Field, per field. The parts from `by` on are those of edaV2 (DEC-ED-95 to DEC-ED-105, DEC-ED-109 to
 * DEC-ED-112); a result made before 5 Dec 2026 does not have them.
 */
export interface NullsResult {
  rows: number;
  empty: number;
  /** The role the field holds, which makes an empty value look at this (DEC-ED-22). */
  role: TypeRole | null;
  /** The Key Fields it grouped the empty rows by, as set in Group the empty rows by (DEC-ED-101), in the order of the Resource Card. */
  by?: string[];
  /**
   * The boxes of its treemap, a box per Key Field it grouped by, the one whose empty rows differ most first
   * (DEC-ED-97); none without empty rows or under 30 of them (DEC-ED-102).
   */
  boxes?: NullsBox[];
  /** Under 30 empty rows, the rows themselves (DEC-ED-102), the oldest first; null otherwise. */
  few?: NullsRows | null;
  /** Whether Data Hub proposes an Issue on it (DEC-ED-104): it holds a role of its model type, and is empty. */
  issue?: boolean;
}

/** Under this many empty rows, Nulls draws no treemap but the rows themselves (DEC-ED-102, DEC-ED-110). */
export const NULLS_FEW = 30;
/** A box of the treemap of Nulls holds at most this many tiles, everywhere (DEC-ED-99). */
export const NULLS_TILES = 10;
/** A tile glows in full from this difference between its share of the empty rows and of the filled rows (DEC-ED-97). */
export const NULLS_FULL = 0.3;

/**
 * How Nulls cuts a Key Field into tiles (DEC-ED-99): a date in forks of whole months, a number in bins, a text, true or
 * false and an identifier, a number of the Grain or mapped, by their values.
 */
export type NullsCut = 'values' | 'forks' | 'bins';

/** What every tile holds: its rows where the field is empty and filled, their shares and its shade (DEC-ED-96). */
interface NullsTileRows {
  empty: number;
  filled: number;
  /** Its share of the empty rows and of the filled rows of the field, from 0 to 1. */
  emptyShare: number;
  filledShare: number;
  /** How much more its share of the empty rows is, from 0 to 1, full from +30 points (DEC-ED-97); 0 when it is less. */
  shade: number;
}

/**
 * A tile of a box of Nulls (DEC-ED-99): a value of the Key Field; its empty value, a value of its own; the rest of its
 * values beside the 9 shown, how many and which were shown; a fork of a date, from its first day to before the 1st of
 * the month after its last; or a bin of a number, from its lower bound to before its upper bound, open at either end.
 */
export type NullsTile = NullsTileRows &
  (
    | { kind: 'value'; value: string | boolean }
    | { kind: 'empty' }
    | { kind: 'rest'; values: number; shown: (string | boolean)[] }
    | { kind: 'fork'; from: string; before: string }
    | { kind: 'bin'; from: number | null; before: number | null }
  );

/** A box of the treemap of Nulls: a Key Field, how it is cut, how much its empty rows differ, and its tiles (DEC-ED-97). */
export interface NullsBox {
  field: string;
  cut: NullsCut;
  /** The sum of the positive differences of its tiles, from 0, the same mix as the filled rows, to 1. */
  differ: number;
  /** The index of the tile its empty rows lean to most: the largest difference (DEC-ED-100). */
  lean: number;
  /** Forks and bins in their order, the empty value last; values by their empty rows, the most first. */
  tiles: NullsTile[];
}

/** The rows where a field is empty, when they are few: its columns, the Grain, the field and the Key Fields grouped by, and their values as text. */
export interface NullsRows {
  fields: string[];
  rows: (string | null)[][];
}

/** A result of Nulls per Key Field with what edaV2 shows. */
export type NullsV2 = NullsResult & Required<Pick<NullsResult, 'by' | 'boxes' | 'few' | 'issue'>>;

/** Whether a result of Nulls per Key Field holds what edaV2 shows, made on or after 5 Dec 2026. */
export const isNullsV2 = (result: NullsResult): result is NullsV2 => result.by !== undefined && result.boxes !== undefined && result.few !== undefined;

/** Whether a field can be a Key Field Nulls groups by: a text, a number, a date or true or false, which a condition compares. */
export function isGrouping(field: Pick<EdaField, 'dataType'>): boolean {
  const type = (field.dataType ?? '').trim().toUpperCase().replace(/\(.*$/, '');
  return type === 'BOOL' || type === 'BOOLEAN' || kindOf(field.dataType) !== 'other';
}

/** How Nulls cuts a Key Field into tiles (DEC-ED-99). */
export function nullsCutOf(field: Pick<EdaField, 'dataType' | 'grain' | 'mapped'>): NullsCut {
  const kind = kindOf(field.dataType);
  if (kind === 'date') return 'forks';
  return kind === 'number' && !field.grain && !field.mapped ? 'bins' : 'values';
}

/** The Key Fields left out of Group the empty rows by, per field, as its parameters keep them (`{ leftOut }`); anything else left out. */
export function nullsLeftOut(params: Record<string, unknown> | undefined): Record<string, string[]> {
  const leftOut = params?.leftOut;
  if (typeof leftOut !== 'object' || leftOut === null || Array.isArray(leftOut)) return {};
  return Object.fromEntries(
    Object.entries(leftOut).flatMap(([field, names]) =>
      Array.isArray(names) && names.every((name) => typeof name === 'string') && names.length > 0 ? [[field, [...new Set(names as string[])]] as const] : [],
    ),
  );
}

/**
 * The Key Fields Nulls can group the empty rows of a field by (DEC-ED-101): every Key Field of the Resource but the
 * field itself that a condition compares, in the order of the Resource Card.
 */
export function nullsGroupings(resource: Pick<EdaResource, 'fields'>, field: string): string[] {
  return resource.fields.filter((one) => one.keyField && one.name !== field && isGrouping(one)).map((one) => one.name);
}

/**
 * The Key Fields Nulls groups the empty rows of a field by (DEC-ED-101, DEC-ED-112): every one it can, but those left out
 * for that field; a Key Field marked later is not left out, so it is ticked.
 */
export function nullsGroupedBy(resource: Pick<EdaResource, 'fields'>, params: Record<string, unknown> | undefined, field: string): string[] {
  const out = new Set(nullsLeftOut(params)[field] ?? []);
  return nullsGroupings(resource, field).filter((name) => !out.has(name));
}

/** How calm the volume is in one unit (DEC-ED-23), as the current EDA shows it. */
export interface VolumeUnit {
  days: 1 | 7 | 14 | 21 | 28;
  average: number;
  sd: number;
  p25: number;
  median: number;
  p75: number;
  lowest: { value: number; start: string };
  highest: { value: number; start: string };
}

/** The block sizes of Volume over time in days: a day, and 7, 14, 21 and 28 days from a Monday (DEC-ED-82, DEC-ED-83). */
export const VOLUME_BLOCKS = [1, 7, 14, 21, 28] as const;
export type VolumeBlock = (typeof VOLUME_BLOCKS)[number];

/** The block sizes of Volume over time on a date counted per week or per month: 1 to 4 of its periods (DEC-ED-120). */
export const VOLUME_PERIOD_BLOCKS = [1, 2, 3, 4] as const;
export type VolumePeriodBlock = (typeof VOLUME_PERIOD_BLOCKS)[number];

/** The block sizes of Volume over time counted per a step, in that step: days for a day, 1 to 4 weeks or months otherwise. */
export const volumeBlocksOf = (step: DateStep): readonly (VolumeBlock | VolumePeriodBlock)[] => (step === 'day' ? VOLUME_BLOCKS : VOLUME_PERIOD_BLOCKS);

/**
 * The common numbers of the rows per block of one size, over the whole history (DEC-ED-83): only complete blocks whose
 * last period lies before today, a period without rows counted with 0. Per day, blocks of days from a Monday; per week
 * or per month, blocks of 1 to 4 of its periods from its first period (DEC-ED-120). The standard deviation is that of a
 * sample, over n − 1, and the quartiles lie between the two nearest values.
 */
export interface VolumeNumbers {
  /**
   * The size of its blocks, in the unit of its result: 1, 7, 14, 21 or 28 days per day; 1 to 4 weeks or months per week
   * or per month (DEC-ED-120). It keeps the name it had when Volume over time counted per day only, so that a result
   * kept from then reads as it is.
   */
  days: VolumeBlock | VolumePeriodBlock;
  /** How many complete blocks they are of. */
  blocks: number;
  average: number;
  sd: number;
  p25: number;
  median: number;
  p75: number;
}

/** What a strange case of Volume over time is (DEC-ED-84): more rows than the days around it, fewer, or none at all. */
export type StrangeKind = 'higher' | 'lower' | 'none';

/**
 * A strange case of Volume over time (DEC-ED-84, DEC-ED-93): a day, or strange days of one kind in a row, outside
 * P25 − 2 × IQR to P75 + 2 × IQR of the 13 weeks around it, without the 7 days on either side, and at least 3 × the
 * square root of their usual rows from it, with the weekly rhythm taken out (DEC-ED-117 to DEC-ED-119). Per week or per
 * month, a period, or strange periods of one kind in a row, outside the band of the 6 periods before it and the 6 after,
 * without the one on either side, with no weekly rhythm (DEC-ED-120). On an aggregate the band has no smallest width
 * (DEC-ED-123 (1)).
 */
export interface StrangeCase {
  kind: StrangeKind;
  /** Its first and its last period, both counted, by their first day, `YYYY-MM-DD`: a day, or the first day of a week or a month. */
  from: string;
  until: string;
  /**
   * How many periods it holds, in the unit of its result, days, weeks or months, and the rows in them together. It keeps
   * the name it had when Volume over time counted per day only, so that a result kept from then reads as it is.
   */
  days: number;
  rows: number;
  /**
   * What the periods around it usually have, their P25, median and P75, in rows a period: per day, of the 45 days before
   * it and the 45 after it, without the 7 next to it on either side, turned back into rows a day on its own weekdays
   * (DEC-ED-93 (3)); per week or per month, of the 6 periods before it and the 6 after, without the one on either side.
   */
  usual: { p25: number; median: number; p75: number };
  /** How far it lies outside the middle half of the periods around it, in IQRs: the list shows the most strange first. */
  score: number;
}

/**
 * How Volume over time found the step of a date (DEC-ED-120), by the rule of Date range (DEC-ED-94): a month when at
 * least 99% of its days with rows are the 1st of a month, a week when at least 99% fall on one weekday, else a day. What
 * the step line of a week or a month shows.
 */
export interface VolumeStep {
  /** The ISO weekday its weeks run from, 1 for a Monday; null unless it counts per week. */
  weekday: number | null;
  /** Its days with rows, today and after it included, as the rule counts them. */
  days: number;
  /** How many of them lie on its step: on its weekday for a week, the 1st of a month for a month, all of them for a day. */
  onStep: number;
}

/**
 * Volume over time, per date it is set on (DEC-ED-81): the rows per period of the date, never the sum of a field; a day,
 * or the week or the month its rows come once in (DEC-ED-120). The parts from `today` on are those of edaV2 (DEC-ED-83,
 * DEC-ED-84, DEC-ED-93); a result made before 5 Dec 2026 does not have them, nor one kept from before the measure went,
 * which may hold `measure` and a `sum` per period still. `stepFound` came with DEC-ED-120: a result made before it
 * counts per day. `periods`, `empty`, `current`, `usual`, `numbers` and `strange` are in its unit, days, weeks or months.
 */
export interface VolumeResult {
  /**
   * The unit it counts per: a day; since DEC-ED-120 the step of its date, a week from the weekday most of its days fall
   * on, or a month from its 1st. A result made before DEC-ED-81 may count per week from a Monday, for the period of an
   * aggregate, and has no `numbers`.
   */
  unit: DateStep;
  /** Every period from the first with rows to the last with rows, in order, by its first day, with its rows. */
  periods: { start: string; rows: number }[];
  /** The periods without any row between the first and the last, by their first day, the current one not counted. */
  empty: string[];
  /** The current period, by its first day, when the data reaches it: today, or the week or month that holds today; not complete yet. */
  current: string | null;
  /** How calm it is per unit, as the current EDA shows it (DEC-ED-23): per day only, none per week or per month. */
  units: VolumeUnit[];
  /** The day it ran, `YYYY-MM-DD`, in the time zone of Immoscoop. */
  today?: string;
  /** What a complete period with rows usually has: the P25 and the P75 of their rows; null without any. */
  usual?: { p25: number; p75: number } | null;
  /** The common numbers per block size, those without a complete block left out (DEC-ED-83, DEC-ED-120). */
  numbers?: VolumeNumbers[];
  /** The strange cases, the most strange first (DEC-ED-84, DEC-ED-120). */
  strange?: StrangeCase[];
  /** How it found the step it counts per (DEC-ED-120), what the step line of a week or a month shows. */
  stepFound?: VolumeStep;
}

/** Distribution of numbers, per field. */
export interface DistributionResult {
  rows: number;
  low: number;
  p25: number;
  median: number;
  p75: number;
  p95: number;
  high: number;
  mean: number;
  /** The width of a bin, and where the tail starts. */
  width: number;
  tailFrom: number;
  /** The rows per bin from 0 (or the lowest, when below 0) to the tail, and the rows of the tail. */
  start: number;
  bins: number[];
  tail: number;
  /**
   * For a segment, its field and filter (DEC-ED-70): its numbers are those of the rows its filter keeps, on the bins of
   * its field on all rows (DEC-ED-71). Absent for a field on all rows.
   */
  segment?: Segment;
}

/** One value of a text field and what it weighs: the sum of the number it is weighed by, or its rows (DEC-ED-33). */
export interface CategoryWeight {
  value: string;
  weight: number;
  /** Its share of the weight of the whole field, empty values included, from 0 to 1. */
  share: number;
}

/** Distribution of categories, per field (DEC-ED-33). */
export interface CategoriesResult {
  /** The number that adds up it is weighed by, or null for rows. */
  weighedBy: string | null;
  /** The weight of the whole field: the sum of that number, or the rows. */
  total: number;
  /** How many different values the field holds, empty not counted. */
  values: number;
  /** The 10 values that weigh most, the heaviest first. */
  top: CategoryWeight[];
  /** The other values together. */
  others: { values: number; weight: number; share: number };
  /** The rows where the field is empty. */
  empty: { weight: number; share: number };
  /** How many values weigh less than 0.1% each. */
  small: number;
}

/** The step a date takes (DEC-ED-91, DEC-ED-94): a day, a week on one weekday, or a month on its 1st. */
export const DATE_STEPS = ['day', 'week', 'month'] as const;
export type DateStep = (typeof DATE_STEPS)[number];

/**
 * The setting "Behind when older than" of Date range, per field (DEC-ED-90): its values, in the order offered, each
 * with its days; the limit lies that many days before today.
 */
export const BEHIND_LIMITS = { aDay: 1, twoDays: 2, aWeek: 7, twoWeeks: 14, aMonth: 30, twoMonths: 61 } as const;
export type BehindLimit = keyof typeof BEHIND_LIMITS;
export const BEHIND_LIMIT_KEYS = Object.keys(BEHIND_LIMITS) as BehindLimit[];

/** Its default, which follows the step of the date (DEC-ED-90): two days, two weeks or two months. */
export const BEHIND_DEFAULT: Readonly<Record<DateStep, BehindLimit>> = { day: 'twoDays', week: 'twoWeeks', month: 'twoMonths' };

/** Whether a value is a value of the setting Behind when older than. */
export const isBehindLimit = (value: unknown): value is BehindLimit => typeof value === 'string' && Object.hasOwn(BEHIND_LIMITS, value);

/** A day, `YYYY-MM-DD`, that many days later; earlier for a negative number. */
export function addDays(day: string, days: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

/** The ISO weekday of a day, `YYYY-MM-DD`: 1 for a Monday to 7 for a Sunday. */
export function isoWeekday(day: string): number {
  return ((new Date(Date.parse(`${day}T00:00:00Z`)).getUTCDay() + 6) % 7) + 1;
}

/**
 * The step a day falls in: the day itself, the first day of its week, or the 1st of its month. A week runs from a Monday,
 * or from another ISO weekday given, such as the weekday a date of Volume over time falls on (DEC-ED-120).
 */
export function stepStart(step: DateStep, day: string, weekday = 1): string {
  if (step === 'week') return addDays(day, -((isoWeekday(day) - weekday + 7) % 7));
  if (step === 'month') return `${day.slice(0, 8)}01`;
  return day;
}

/** The start of the step that many steps after the start of a step; before it for a negative number. */
export function stepAfter(step: DateStep, start: string, count = 1): string {
  if (step === 'day') return addDays(start, count);
  if (step === 'week') return addDays(start, 7 * count);
  const months = Number(start.slice(0, 4)) * 12 + Number(start.slice(5, 7)) - 1 + count;
  return `${String(Math.floor(months / 12)).padStart(4, '0')}-${String((months % 12) + 1).padStart(2, '0')}-01`;
}

/** How many whole steps lie from one step to another, both the start of a step. */
export function stepsBetween(step: DateStep, from: string, to: string): number {
  if (step === 'month') return (Number(to.slice(0, 4)) - Number(from.slice(0, 4))) * 12 + Number(to.slice(5, 7)) - Number(from.slice(5, 7));
  const days = Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
  return step === 'week' ? Math.round(days / 7) : days;
}

/** The rows of a day, `YYYY-MM-DD`. */
export interface DayRows {
  day: string;
  rows: number;
}

/**
 * Date range, per date it is set on (DEC-ED-34, DEC-ED-87 to DEC-ED-94). The parts from `today` on are those of edaV2;
 * a result made before 5 Dec 2026 does not have them.
 */
export interface DateRangeResult {
  /** The unit of its date as the current EDA counts it: a day, or a week from a Monday for the period of an aggregate. */
  unit: 'day' | 'week';
  /** Its first and last value, as a day; null when it holds no value. */
  first: string | null;
  last: string | null;
  /** The periods from the first to the last, both counted. */
  periods: number;
  /** The current period, today's in the time zone of Immoscoop. */
  current: string;
  /** How many periods the last is behind the current one: 0 when it is the current one. */
  behind: number;
  /** The Reliable Since of the Resource Card, as a day, if it gives one, and how many periods lie before it. */
  reliableSince: string | null;
  beforeReliable: number | null;
  /** The day it ran, `YYYY-MM-DD`, in the time zone of Immoscoop. */
  today?: string;
  /** The step the date takes (DEC-ED-91): a week or a month when at least 99% of its values are on it (DEC-ED-94). */
  step?: DateStep;
  /** Whether it has a time: at least 95% of its rows carry a time other than midnight (DEC-ED-94 (1)). */
  timed?: boolean;
  /**
   * Its first value, and its last value up to today, `YYYY-MM-DDTHH:MM`, a moment in the time zone of Immoscoop and a
   * date at midnight; null without one.
   */
  firstAt?: string | null;
  lastAt?: string | null;
  /** Its rows with a value, and those whose value carries a time other than midnight. */
  rows?: number;
  timedRows?: number;
  /** How many different days it holds, and on how many different weekdays. */
  values?: number;
  weekdays?: number;
  /** The ISO weekday most of its days fall on, 1 for a Monday: that of a week. Null without values. */
  weekday?: number | null;
  /** How many of its days are on its step: all for a day. */
  onStep?: number;
  /** The days off its step (DEC-ED-91): how many, their rows, and the 5 on the most rows. Null for a day. */
  off?: { values: number; rows: number; top: DayRows[] } | null;
  /** The rows whose value lies after today (DEC-ED-94 (4)), which Impossible values holds. */
  after?: number;
  /** The rows before the Reliable Since of the Resource Card; null without one. */
  beforeRows?: number | null;
  /**
   * Its rows per day with rows from `recentFrom` to today, for the last 8 weeks (DEC-ED-89): `recentFrom` is the 1st of
   * the month 55 days before today, so that a step of a week or a month starts in it too.
   */
  recentFrom?: string;
  recent?: DayRows[];
  /** The setting Behind when older than as it ran (DEC-ED-90). */
  limit?: BehindLimit;
}

/** A result of Date range with what edaV2 shows. */
export type DateRangeV2 = DateRangeResult & Required<Pick<DateRangeResult, 'today' | 'step' | 'timed' | 'firstAt' | 'lastAt' | 'rows' | 'timedRows' | 'values' | 'weekdays' | 'weekday' | 'onStep' | 'off' | 'after' | 'beforeRows' | 'recentFrom' | 'recent' | 'limit'>>;

/** Whether a result of Date range holds what edaV2 shows, made on or after 5 Dec 2026. */
export const isDateRangeV2 = (result: DateRangeResult): result is DateRangeV2 => result.step !== undefined && result.recent !== undefined;

/** A result of Volume over time with what edaV2 shows. */
export type VolumeV2 = VolumeResult & Required<Pick<VolumeResult, 'today' | 'usual' | 'numbers' | 'strange'>>;

/**
 * Whether a result of Volume over time holds what edaV2 shows, made on or after 5 Dec 2026: its common numbers and its
 * strange cases, counted per day, or per the step it found (DEC-ED-120). A result per week made before DEC-ED-81 has
 * neither, and no step.
 */
export const isVolumeV2 = (result: VolumeResult): result is VolumeV2 =>
  (result.unit === 'day' || result.stepFound !== undefined) && result.numbers !== undefined && result.strange !== undefined;

/**
 * The verdict of Date range under a setting of Behind when older than (DEC-ED-90): behind when its last value up to
 * today lies before the limit, that many days before today; by how much in the whole steps between the step of its last
 * value and the current step, those two not counted. Without any value up to today it is behind, by no number.
 */
export function dateRangeVerdict(result: Pick<DateRangeV2, 'today' | 'step' | 'lastAt'>, limit: BehindLimit): { behind: boolean; missing: number | null; limitDay: string } {
  const limitDay = addDays(result.today, -BEHIND_LIMITS[limit]);
  if (result.lastAt === null) return { behind: true, missing: null, limitDay };
  const lastDay = result.lastAt.slice(0, 10);
  const missing = Math.max(0, stepsBetween(result.step, stepStart(result.step, lastDay), stepStart(result.step, result.today)) - 1);
  return { behind: lastDay < limitDay, missing, limitDay };
}

/**
 * The values Disguised nulls looks for, per kind of field, kept per EDA as the parameters of the EDA-Probe (DEC-ED-35):
 * Data Hub proposes them, the User takes out a value that is real in this table and adds one it uses. A text also says
 * nothing when it is empty or only spaces, always; a number never when it is zero.
 */
export interface DisguisedLists {
  /** Compared whatever their capitals and the spaces around them. */
  text: string[];
  /** Days, as YYYY-MM-DD. */
  date: string[];
  number: number[];
  /** Whether a number of nines only, such as 999 or 99999, says nothing. */
  ninesOnly: boolean;
}

/** What Data Hub proposes (DEC-ED-35). */
export const DISGUISED_DEFAULTS: DisguisedLists = {
  text: ['n/a', 'na', 'null', 'none', 'unknown', 'onbekend', '-', '?', 'tbd'],
  date: ['1900-01-01', '1970-01-01', '0001-01-01', '9999-12-31'],
  number: [-1],
  ninesOnly: true,
};

/** Disguised nulls, per field (DEC-ED-35). */
/** How the numbers of nines only are named among the values found of Disguised nulls (DEC-ED-35). */
export const DISGUISED_NINES = '999…9';

export interface DisguisedResult {
  rows: number;
  /** The rows that say nothing: no value at all, or a value of the lists. */
  saysNothing: number;
  /** Of those, the rows with no value at all. */
  nulls: number;
  /** The values of the lists found, with their rows, the most first; the empty text as '' and only spaces as ' '. */
  found: { value: string; rows: number }[];
  /** The role the field holds, which makes a value that says nothing look at this (DEC-ED-22). */
  role: TypeRole | null;
}

// ----------------------------------------------------------------------------------------------------------------
// Impossible values (FR-ED-25, TR-ED-15)

/**
 * A condition on another field of the Resource that limits a rule of Impossible values (DEC-ED-49): the rule holds
 * `unless` that field is the value, or `onlyWhen` it is. A row the condition leaves out does not count against the rule.
 */
export interface RuleCondition {
  kind: 'unless' | 'onlyWhen';
  field: string;
  /** A value of the kind of that field: a text, a number, a day as YYYY-MM-DD, or true or false. */
  value: string | number | boolean;
}

/** The kinds of rule of Impossible values (DEC-ED-28, DEC-ED-48, DEC-ED-57): no rule of one's own in SQL for now. */
export const RULE_KINDS = ['notInFuture', 'monday', 'notBefore', 'notNegative', 'notBelow', 'notAbove', 'notZero', 'wholeNumber', 'onlyValues', 'anyValue'] as const;
export type RuleKind = (typeof RULE_KINDS)[number];

/**
 * A rule of Impossible values on a field (FR-ED-25): what a value of it can never be. A row without a value never breaks
 * a rule: an empty value is left to Nulls per Key Field. `by` says who gave it: Data Hub, from the type and the role of
 * the field (DEC-ED-28), or the Owner, in a sentence.
 */
export type ImpossibleRule = {
  by: 'dataHub' | 'owner';
  condition?: RuleCondition;
} & (
  | { kind: 'notInFuture' } // a date: not after today, in the time zone of Immoscoop
  | { kind: 'monday' } // a date: a Monday, as the period of an aggregate starts
  | { kind: 'notBefore'; day: string } // a date: not before this day, YYYY-MM-DD
  | { kind: 'notNegative' } // a number: not below zero
  | { kind: 'notBelow'; number: number }
  | { kind: 'notAbove'; number: number }
  | { kind: 'notZero' }
  | { kind: 'wholeNumber' }
  | { kind: 'onlyValues'; values: string[] } // a text: only these values, compared as they are
  // A text or a field that is neither a date nor a number: no rule limits it, for the why the Owner writes, such as "an
  // identifier from the tracker" (DEC-ED-57). Always the Owner's, never with a condition, and the only rule of its field.
  | { kind: 'anyValue'; by: 'owner'; why: string }
);

/** The parameters of Impossible values: the rules of each field it is set on, kept per EDA (FR-ED-25). */
export interface ImpossibleParams {
  rules: Record<string, ImpossibleRule[]>;
}

/** The kinds of field Impossible values gives rules: a date, a number, a text, and a field that is none of them. */
export type RuleFieldKind = 'date' | 'number' | 'text' | 'other';

/**
 * The rules a field of each kind can have (FR-ED-25): those Data Hub fills in and those the Owner gives. A text and a
 * field that is neither a date nor a number can also hold Any value can be true (DEC-ED-57).
 */
export const RULES_BY_KIND: Readonly<Record<RuleFieldKind, readonly RuleKind[]>> = {
  date: ['notInFuture', 'monday', 'notBefore'],
  number: ['notNegative', 'notBelow', 'notAbove', 'notZero', 'wholeNumber'],
  text: ['onlyValues', 'anyValue'],
  other: ['anyValue'],
};

/** The kind of a field as Impossible values gives it rules. */
export function ruleKindOf(field: Pick<EdaField, 'dataType'>): RuleFieldKind {
  return kindOf(field.dataType);
}

/**
 * The rule Any value can be true of a field, when it holds it (DEC-ED-57): no rule then limits the field, its result
 * says only that, and its values are not read.
 */
export function anyValueOf(rules: readonly ImpossibleRule[]): Extract<ImpossibleRule, { kind: 'anyValue' }> | undefined {
  return rules.find((rule): rule is Extract<ImpossibleRule, { kind: 'anyValue' }> => rule.kind === 'anyValue');
}

/**
 * The rules Data Hub fills in for a field, from its type and its role (DEC-ED-28, FR-ED-25): a date is not in the
 * future; the period of an aggregate also starts on a Monday; a number that adds up, or a unique count, is not
 * negative. Data Hub never invents a highest number or a first date, and knows no rule for a text: the Owner ticks
 * the values it may have.
 */
export function impossibleDefaults(field: Pick<EdaField, 'dataType' | 'role'>): ImpossibleRule[] {
  const kind = ruleKindOf(field);
  if (kind === 'date') return field.role === 'period' ? [{ by: 'dataHub', kind: 'notInFuture' }, { by: 'dataHub', kind: 'monday' }] : [{ by: 'dataHub', kind: 'notInFuture' }];
  if (kind === 'number' && (field.role === 'addsUp' || field.role === 'uniqueCount')) return [{ by: 'dataHub', kind: 'notNegative' }];
  return [];
}

/**
 * How many values of a text a result names, how many breaking values and combinations where they lie, how many periods
 * of a date, the latest, how many values the window of a rule offers (TR-ED-15), and how long the why of Any value can
 * be true may be (DEC-ED-57).
 */
export const IMPOSSIBLE_LIMITS = { found: 20, breaking: 5, where: 5, periods: 2000, values: 50, why: 200 } as const;

/**
 * Where the rows that break a rule of a field lie (TR-ED-15): told by the other Key Fields of the Resource that say
 * where a row lies, those that add up or count left out, and by the date of its time role, unless that is the field.
 */
export interface ImpossibleWhere {
  /** The other Key Fields it tells them by, in the order of the Resource. */
  fields: string[];
  /** The date of the time role of the Resource: its period, when it happened or occurred, or as of when; null without. */
  date: string | null;
  /** The combinations on the most rows, at most 5, the most first: the value, per field its value, the day of `date`. */
  combinations: { value: string; keys: (string | null)[]; day: string | null; rows: number }[];
  /** The first and the last day of `date` on them. */
  first: string | null;
  last: string | null;
  /** The other Key Fields that hold one value on all of them, never empty, with that value. */
  shared: { field: string; value: string }[];
}

/** A value of the data with its rows: a date as its day, YYYY-MM-DD, a number as BigQuery writes it. */
export interface ValueRows {
  value: string;
  rows: number;
}

/** Impossible values, per field (FR-ED-25, TR-ED-15). */
export interface ImpossibleResult {
  /**
   * The kind of the field, which says which of `dates`, `numbers` and `texts` it holds. A field that holds Any value
   * can be true holds none of them, and breaks nothing (DEC-ED-57).
   */
  kind: RuleFieldKind;
  /** The rows it reads, and those with a value. */
  rows: number;
  filled: number;
  /** The rows that break at least one rule. */
  broken: number;
  /** Per rule, in the order of the field's rules, the rows that break it, those its condition leaves out not counted. */
  rules: { rule: ImpossibleRule; broken: number }[];
  /** The values that break a rule on the most rows, at most 5, the most first. */
  breaking: ValueRows[];
  /**
   * A date: its first and last day, and its rows per period, a day, or a week from a Monday for the period of an
   * aggregate, as Volume over time counts them: only the periods with rows, the latest 2000, in order; and how many of
   * them start after the day it ran, a week that has not begun yet.
   */
  dates: { first: string | null; last: string | null; unit: 'day' | 'week'; periods: { start: string; rows: number }[]; after: number } | null;
  /**
   * A number: its lowest, median and highest, and its rows per bin as Distribution of numbers counts them: bins of a
   * round width from 0, or from the lowest when below 0, to the tail, and the rows of the tail.
   */
  numbers: {
    lowest: number | null;
    median: number | null;
    highest: number | null;
    start: number;
    width: number;
    tailFrom: number;
    bins: number[];
    tail: number;
  } | null;
  /** A text: how many values it holds, and the 20 on the most rows, the most first. */
  texts: { values: number; top: ValueRows[] } | null;
  /** Where the rows that break a rule lie; null when no row breaks one. */
  where: ImpossibleWhere | null;
  /** The role the field holds for its model type. */
  role: TypeRole | null;
}

/** The values of a text with their rows, for the rule only these values (POST /resources/{id}/eda/probes/impossibleValues/values). */
export type ValuesAnswer =
  | {
      state: 'ran';
      field: string;
      /** The 50 values on the most rows, the most first. */
      values: ValueRows[];
      /** How many values more it holds. */
      more: number;
      /** The rows with a value. */
      filled: number;
      bytes: number;
    }
  /** It reads more than runs freely: the User approves it, then it runs with `approve`. */
  | { state: 'approve'; bytes: number }
  /** It reads more than the User may approve, or cannot run: why. */
  | { state: 'refused'; bytes: number | null; reason: string };

// ----------------------------------------------------------------------------------------------------------------
// Relationships hold (FR-ED-26, TR-ED-16)

/**
 * The kind of a relationship (DEC-ED-52, DEC-ED-62), from what is recorded: the right side, the list, from the
 * cardinality of the relation type in the Domain Model, `either` counting as many, a field mapped as `is` or
 * `performedBy` pointing at one; the left side one when the field alone is the Grain of the Resource, else many.
 */
export type RelationshipKind = 'manyToOne' | 'oneToMany' | 'oneToOne' | 'manyToMany';

/** The kind of a relationship from its two sides. */
export function relationshipKind(leftOne: boolean, rightMany: boolean): RelationshipKind {
  if (leftOne) return rightMany ? 'oneToMany' : 'oneToOne';
  return rightMany ? 'manyToMany' : 'manyToOne';
}

/**
 * How many values a result names, and how they are grouped (DEC-ED-63, DEC-ED-65): at most 8 values on their own, each
 * on at least 2% of the rows; a group names its first 5; a many to many has at most 6 groups per side.
 */
export const RELATIONSHIP_LIMITS = { top: 8, share: 0.02, first: 5, groups: 6 } as const;

/**
 * The parameters of Relationships hold, kept per EDA (DEC-ED-50, DEC-ED-65): per field the Resource it is matched
 * against, by its ID, which a run fills in with the list Data Hub proposed when none was chosen; and per field and side
 * the lower bounds of the groups of a many to many, the first always 1, as the Owner changed them. Without bounds Data
 * Hub proposes them.
 */
export interface RelationshipsParams {
  lists: Record<string, string>;
  bounds: Record<string, { left?: number[]; right?: number[] }>;
}

/** A list a field can be matched against (DEC-ED-50): a Resource the User sees that carries its identity as `is`. */
export interface RelationshipList {
  id: string;
  displayName: string;
  level: number;
  modelType: ModelType | null;
  /** The fields of its Grain. */
  grain: string[];
  /** Its field that carries the identity. */
  field: string;
  /** Whether that field alone is its Grain: one row per value, proposed first. */
  grainAlone: boolean;
}

/** The lists of a field, for the dropdown Matched against (GET /resources/{id}/eda/probes/relationshipsHold/lists). */
export interface RelationshipFieldLists {
  field: string;
  /** The identity it is mapped to, `entity.identifier`. */
  identity: string;
  /** How it is mapped, and its relation type for a relation. */
  mapping: 'is' | 'relation' | 'performedBy';
  relationType: string | null;
  /** The kind of the relationship as recorded (DEC-ED-62). */
  kind: RelationshipKind;
  /** The lists the User sees, in the order Data Hub proposes them: the Grain alone first, then the highest Level. */
  lists: RelationshipList[];
  /** The one Data Hub proposes: the first; null when the User sees none. */
  proposed: string | null;
  /** The one the EDA keeps for it, if any and the User sees it. */
  chosen: string | null;
  /** Resources the User sees that carry the identity as `is` but only group by it, such as an aggregate: no list. */
  grouped: { id: string; displayName: string; modelType: ModelType | null }[];
}

export interface RelationshipListsAnswer {
  fields: RelationshipFieldLists[];
}

/** A group of a side of a many to many (DEC-ED-56, DEC-ED-65): its members with from `from` to `to` links each. */
export interface LinkGroup {
  from: number;
  to: number;
  /** Its members: the entities of the left side, or the values of the right side. */
  members: number;
  /** Their links, the rows of the Resource: the sum over its members of their links. */
  rows: number;
}

/** A many to many, both sides grouped by how many links each has (DEC-ED-56, DEC-ED-65, DEC-ED-66). */
export interface ManyToManyResult {
  /** The fields that make the entities of the left side: the other fields of the Grain; empty when each row is one. */
  entities: string[];
  /** The lower bounds of the groups per side, and whether Data Hub proposed them or the Owner gave them. */
  bounds: { left: number[]; right: number[]; proposed: { left: boolean; right: boolean } };
  left: LinkGroup[];
  /** The values of the right side that find a row in the list, grouped. */
  right: LinkGroup[];
  /** The links between the groups, by their index: `right` null for the values that find no row in the list. */
  links: { left: number; right: number | null; rows: number }[];
  /**
   * The entities of the left side without any pair (DEC-ED-66): counted in the list of the other field of the Grain,
   * when the Grain has exactly one other field and the User sees a list of it; null otherwise, and then no query.
   */
  unpaired: { list: { id: string; displayName: string; field: string }; values: number } | null;
}

/**
 * Relationships hold, per field (FR-ED-26, TR-ED-16): the field against its list, over the whole history of both, empty
 * values left to Nulls per Key Field (DEC-ED-61). The side whose weight is drawn is the Resource, the left, for a many
 * to one, a one to one and a many to many, and the list, the right, for a one to many: `top`, `tail`, `none` and
 * `twice` count its values and rows, `never` those of the other side.
 */
export interface RelationshipsResult {
  /** As recorded (DEC-ED-62), and as drawn: a one to one for a many to one whose every value occurs once (DEC-ED-64). */
  kind: RelationshipKind;
  drawn: RelationshipKind;
  /** The relation type of the mapping; null for a field mapped as `is` or `performedBy`. */
  relationType: string | null;
  identity: string;
  /** The list it was matched against (DEC-ED-50). */
  list: { id: string; displayName: string; field: string };
  /** The rows with a value and how many values, of the Resource and of the list. */
  left: { rows: number; values: number };
  right: { rows: number; values: number };
  /** The side whose weight is drawn. */
  weight: 'left' | 'right';
  /** The rows of that side whose value finds a row on the other side. */
  found: number;
  /** The values on at least 2% of its rows, at most 8, the most first, each with the rows it finds on the other side. */
  top: { value: string; rows: number; finds: number }[];
  /** The other values that find a row: how many, their rows, the rows they find, and the 5 on the most rows. */
  tail: { values: number; rows: number; finds: number; first: ValueRows[] };
  /** The values that find no row on the other side: how many, their rows, and the 5 on the most rows. */
  none: { values: number; rows: number; most: ValueRows[] };
  /** The values that find two rows or more on the other side: how many, and their rows. */
  twice: { values: number; rows: number };
  /** The values of the other side never pointed at: how many, their rows, and the first 5 by value. */
  never: { values: number; rows: number; first: string[] };
  /** Whether every value of its side occurs on one row only. */
  everyOnce: boolean;
  /** For a many to many, its groups; null otherwise. */
  many: ManyToManyResult | null;
}

/**
 * A finding of Relationships hold (DEC-ED-45, TR-ED-16): a value, the tail, the values that find no row or two, the
 * rows never pointed at, a group of a side of a many to many by its bounds, a band between two groups, the right one
 * null for the values without a row in the list, and the entities without a pair. Its query lists the values or
 * entities it is about, each with its rows.
 */
export type RelationFinding =
  | { kind: 'value'; value: string }
  | { kind: 'tail' | 'none' | 'twice' | 'never' | 'unpaired' }
  | { kind: 'group'; side: 'left' | 'right'; from: number; to: number }
  | { kind: 'band'; left: { from: number; to: number }; right: { from: number; to: number } | null };

/** A whole number of links, from 1. */
const isLinks = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 1;

/** A range of links, `{ from, to }`, from at most to; a string says what does not fit. */
function linkRange(value: unknown, what: string): { from: number; to: number } | string {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return `${what} is { from, to }.`;
  const { from, to, ...rest } = value as Record<string, unknown>;
  if (Object.keys(rest).length > 0 || !isLinks(from) || !isLinks(to) || from > to) return `${what} is { from, to }, whole numbers from 1, from at most to.`;
  return { from, to };
}

/** A finding of Relationships hold by its shape, its keys in one order; a string says what does not fit. */
export function parseRelationFinding(value: unknown): RelationFinding | string {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return 'The relation of a finding is a JSON object.';
  const { kind, ...rest } = value as Record<string, unknown>;
  const keys = Object.keys(rest);
  switch (kind) {
    case 'value': {
      if (keys.some((key) => key !== 'value')) return 'A value of a relation has only its value.';
      const { value: one } = rest;
      if (typeof one !== 'string' || one.length > SELECTION_LIMITS.text || !one.isWellFormed()) return `The value of a relation is a text of at most ${SELECTION_LIMITS.text} characters.`;
      return { kind, value: one };
    }
    case 'tail':
    case 'none':
    case 'twice':
    case 'never':
    case 'unpaired':
      return keys.length === 0 ? { kind } : `The ${kind} of a relation has nothing more.`;
    case 'group': {
      if (keys.some((key) => !['side', 'from', 'to'].includes(key))) return 'A group of a relation is { side, from, to }.';
      const { side, from, to } = rest;
      if (side !== 'left' && side !== 'right') return 'The side of a group is left or right.';
      const range = linkRange({ from, to }, 'A group of a relation');
      return typeof range === 'string' ? range : { kind, side, ...range };
    }
    case 'band': {
      if (keys.some((key) => key !== 'left' && key !== 'right')) return 'A band of a relation is { left, right }.';
      const left = linkRange(rest.left, 'The left of a band');
      if (typeof left === 'string') return left;
      if (rest.right === null) return { kind, left, right: null };
      const right = linkRange(rest.right, 'The right of a band');
      return typeof right === 'string' ? right : { kind, left, right };
    }
    default:
      return 'The kind of a relation is value, tail, none, twice, never, unpaired, group or band.';
  }
}

export type ProbeResult = GrainResult | NullsResult | VolumeResult | DistributionResult | CategoriesResult | DateRangeResult | DisguisedResult | ImpossibleResult | RelationshipsResult;

/**
 * A condition on the rows of a table (OP-ED-12): the field holds no value (empty); says nothing (no value, or one of the
 * lists of Disguised nulls of its EDA); equals a value; or lies in a range, from inclusive and before exclusive; days as
 * YYYY-MM-DD. The filter of a segment adds three (DEC-ED-69): one of several values; none of them, which keeps the rows
 * without a value; and has a value.
 */
export type RowCondition =
  | { kind: 'empty'; field: string }
  | { kind: 'saysNothing'; field: string }
  | { kind: 'equals'; field: string; value: string | number | boolean }
  | { kind: 'range'; field: string; from?: string | number; before?: string | number }
  | { kind: 'oneOf'; field: string; values: (string | number | boolean)[] }
  | { kind: 'notOneOf'; field: string; values: (string | number | boolean)[] }
  | { kind: 'hasValue'; field: string };

/**
 * The rows an EDA-Probe runs on (OP-ED-12): the whole table when it holds no condition, else the rows where every
 * condition holds. Every EDA-Probe runs on a selection, so that what a result found can be looked into further.
 */
export interface Selection {
  where: RowCondition[];
}

/** The whole table. */
export const WHOLE_TABLE: Selection = { where: [] };

/**
 * A selection holds at most this many conditions, a text in one at most this many characters, and a condition on several
 * values at most this many values (TR-ED-11, TR-ED-17).
 */
export const SELECTION_LIMITS = { conditions: 10, text: 1000, values: 100 } as const;

// ----------------------------------------------------------------------------------------------------------------
// Segments of Distribution of numbers (FR-ED-27, DEC-ED-68 to DEC-ED-73, TR-ED-17)

/**
 * The filter of a segment (DEC-ED-68, DEC-ED-69): one condition on another field of the Resource. A text is one of or
 * none of some values, which keeps the rows without a value; a number or a date lies in a range, from counted in and
 * before not; any field is empty or has a value. Says nothing is not offered: it belongs to Disguised nulls.
 */
export type SegmentFilter =
  | { kind: 'oneOf' | 'notOneOf'; field: string; values: string[] }
  | { kind: 'range'; field: string; from?: string | number; before?: string | number }
  | { kind: 'empty' | 'hasValue'; field: string };

/**
 * A segment of Distribution of numbers (DEC-ED-70): a number it is set on already, again, on the rows its filter keeps.
 * The EDA keeps it in the parameters of the EDA-Probe, `segments`, as it last ran.
 */
export interface Segment {
  field: string;
  filter: SegmentFilter;
}

/**
 * At most this many segments per EDA-Probe, values in the filter of one, and characters in its subject, which the
 * Resource Card and Query keep as the field of what came from it (TR-ED-17).
 */
export const SEGMENT_LIMITS = { segments: 20, values: 50, subject: 300 } as const;

/** Values in a sentence: `a`, `a or b`, `a, b or c`. */
function either(values: readonly (string | number)[], word: string): string {
  const all = values.map(String);
  return all.length <= 1 ? (all[0] ?? '') : `${all.slice(0, -1).join(', ')} ${word} ${all.at(-1)}`;
}

/**
 * The filter of a segment in words, as the title of its row says it (DEC-ED-70): `lead_channel is partner`,
 * `lead_channel is web or app`, `lead_channel is not tv`, `lead_channel is none of tv, app`, `week_start from
 * 2026-01-05, before 2026-04-06`, `loaded_at is empty`, `lead_source has a value`. Days as YYYY-MM-DD.
 */
export function filterWords(filter: SegmentFilter): string {
  switch (filter.kind) {
    case 'oneOf':
      return `${filter.field} is ${either(filter.values, 'or')}`;
    case 'notOneOf':
      return filter.values.length === 1 ? `${filter.field} is not ${filter.values[0]}` : `${filter.field} is none of ${filter.values.join(', ')}`;
    case 'range': {
      const parts = [...(filter.from === undefined ? [] : [`from ${filter.from}`]), ...(filter.before === undefined ? [] : [`before ${filter.before}`])];
      return `${filter.field} ${parts.join(', ')}`;
    }
    case 'empty':
      return `${filter.field} is empty`;
    case 'hasValue':
      return `${filter.field} has a value`;
  }
}

/**
 * The subject of the result of a segment, and of its reading (TR-ED-17): its field and its filter in words, such as
 * `lead_count · lead_channel is partner`. A field name holds no space, so no subject of a segment is ever a field.
 * Changed, its filter makes another subject: the segment waits for Run again and for a reading of its own (DEC-ED-72).
 */
export const segmentSubject = (segment: Segment): string => `${segment.field} · ${filterWords(segment.filter)}`;

/** Whether a subject is that of a segment, rather than a field or the table as a whole. */
export const isSegmentSubject = (subject: string): boolean => subject.includes(' · ');

/** Whether a value is a filter of a segment by its shape alone; what it says is checked against the Resource by eda. */
function isFilter(value: unknown): value is SegmentFilter {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const { kind, field, values, from, before } = value as Record<string, unknown>;
  if (typeof field !== 'string' || field === '') return false;
  if (kind === 'oneOf' || kind === 'notOneOf') return Array.isArray(values) && values.length > 0 && values.every((one) => typeof one === 'string');
  if (kind === 'range') return [from, before].every((one) => one === undefined || typeof one === 'string' || typeof one === 'number') && (from !== undefined || before !== undefined);
  return kind === 'empty' || kind === 'hasValue';
}

/** The segments in the parameters of Distribution of numbers, as kept; what does not have their shape is left out. */
export function segmentsOf(params: Readonly<Record<string, unknown>> | undefined): Segment[] {
  const set = params?.segments;
  if (!Array.isArray(set)) return [];
  return set.flatMap((one: unknown) => {
    if (typeof one !== 'object' || one === null) return [];
    const { field, filter } = one as Record<string, unknown>;
    return typeof field === 'string' && isFilter(filter) ? [{ field, filter }] : [];
  });
}

// ----------------------------------------------------------------------------------------------------------------
// Dig into a selection against the rest (DEC-ED-36, FR-ED-20, TR-ED-12)

/** A value of a text among the selected rows and the rest: its rows in both, and how it compares. */
export interface DigValue {
  /** The value; null for no value. */
  value: string | null;
  /** Its rows among the selected rows, and among the rest. */
  selected: number;
  rest: number;
  /** How many times more often it is among the selected rows than among the rest, by share; null when the rest holds none. */
  ratio: number | null;
  /** Whether a difference this large is beyond chance, at a margin of 95% (DEC-ED-14). */
  real: boolean;
}

/** The middle of a number among some rows; null without any value. */
export interface DigMiddle {
  median: number | null;
  mean: number | null;
}

/** An other Key Field set against the selection: per text the values that differ most, per number its middle in both. */
export type DigField =
  | { field: string; kind: 'text'; values: DigValue[] }
  | { field: string; kind: 'number'; selected: DigMiddle; rest: DigMiddle };

/** A period of the date the role names: its first day, its rows selected and all its rows. */
export interface DigPeriod {
  start: string;
  selected: number;
  total: number;
}

/** What a dig found (TR-ED-12). */
export interface DigResult {
  /** The rows selected, and all rows of the table. */
  rows: { selected: number; total: number };
  /**
   * Over time, on the date the role of the model type names: the share of the selection per period, and the first
   * period after the break, when the share on one side is at least twice the other, beyond chance; with whether the
   * selection was more or less of the rows before it. Null without such a date.
   */
  overTime: { field: string; unit: 'day' | 'week' | 'month'; periods: DigPeriod[]; breakAt: string | null; before: 'more' | 'less' | null } | null;
  /** The other Key Fields, in the order of the Resource Card. */
  fields: DigField[];
}

/** What a dig answers (POST /resources/{id}/eda/dig), as a run of an EDA-Probe does. */
export type DigAnswer =
  | { state: 'ran'; selection: Selection; result: DigResult; ranAt: string; bytes: number }
  /** It reads more than runs freely: the User approves it, then it runs with `approve`. */
  | { state: 'approve'; bytes: number }
  /** It reads more than the User may approve, or cannot run: why. */
  | { state: 'refused'; bytes: number | null; reason: string };

/**
 * Whether a result asks to be looked at by who works on the EDA, and so to be marked as seen, the same for the web app
 * and Claude (FR-ED-32): not when there is nothing to read, a field without empty values, one where nothing says nothing, a date that is up to
 * date, or a field where no row breaks a rule of Impossible values (FR-ED-25).
 */
export function asksReading(probe: ProbeKey, result: { reading: DataHubReading }): boolean {
  return !((probe === 'nullsPerKeyField' || probe === 'disguisedNulls' || probe === 'dateRange' || probe === 'impossibleValues') && result.reading === 'expected');
}

/** The share of the weight with a value that the head of a field brings (DEC-ED-33): three quarters. */
export const CATEGORIES_HEAD = 0.75;

/**
 * Where the weight of a field lies, the same for the web app and Claude (DEC-ED-33): the fewest of its heaviest values
 * that together bring three quarters of the weight of its filled values, and their share of the whole, as in "4 of 54
 * lead sources bring 79% of the leads"; null when its 10 heaviest do not, or it holds no value.
 */
export function headOf(result: CategoriesResult): { count: number; share: number } | null {
  const filled = result.total - result.empty.weight;
  if (filled <= 0) return null;
  let weight = 0;
  for (const [index, value] of result.top.entries()) {
    weight += value.weight;
    if (weight >= CATEGORIES_HEAD * filled) return { count: index + 1, share: weight / result.total };
  }
  return null;
}

// ----------------------------------------------------------------------------------------------------------------
// The answers of eda (TR-ED-01)

export interface Who {
  id: string;
  name: string;
}

/** The result of a run for one subject: the table as a whole (an empty subject) or a field. */
export interface ResultView {
  subject: string;
  data: ProbeResult;
  reading: DataHubReading;
  /** Who looked at it and when, once it is marked as seen (DEC-ED-78); null while it is not. */
  seen: Seen | null;
  /** The Notes in force written on it (DEC-ED-78); absent from an eda that does not tell them. */
  notes?: CellNotes;
  /**
   * The run it comes from, in a last run (DEC-ED-77): a run may run on some of the fields of its EDA-Probe only, so the
   * results of a last run can each come from another run. Its `id`, so that a Note written from it names its run
   * (DEC-UX-426), and its `rows`, as `RunView` holds them; both absent from an eda that does not tell them.
   */
  ran?: { id?: string; at: string; by: Who; bytes: number; rows?: number | null };
  /**
   * True when it was made with another value of a setting that holds for every field of its EDA-Probe than the one it is
   * set on now, such as what Distribution of categories weighs by: it is to run again on its field (DEC-ED-77).
   */
  outdated?: boolean;
}

export interface RunView {
  id: string;
  ranAt: string;
  ranBy: Who;
  bytes: number;
  /**
   * The rows it read (DEC-UX-426): those of the table, or of the selection it ran on (OP-ED-12), counted in the same
   * scan; null for a run made before eda counted them, absent from an eda that does not tell them.
   */
  rows?: number | null;
  fields: string[];
  params: Record<string, unknown>;
  /**
   * The rows it ran on (OP-ED-12): eda fills it for every run, `{ where: [] }` for the whole table, which the runs that
   * make an EDA-Probe complete run on.
   */
  selection?: Selection;
  results: ResultView[];
}

/** An EDA-Probe as the tab Steps shows it. */
export interface ProbeView {
  key: ProbeKey;
  level: ProbeLevel;
  /** Whether Data Hub runs it yet. */
  runs: boolean;
  needed: boolean;
  added: boolean;
  complete: boolean;
  applies: AppliesTo;
  /** The fields and parameters it is set on, once added. */
  fields: string[];
  params: Record<string, unknown>;
  lastRun: RunView | null;
}

/** The EDA of a Resource (GET /resources/{id}/eda). */
export interface EdaView {
  resource: EdaResource & { collection: { id: string; name: string } | null };
  status: EdaStatus;
  startedBy: Who;
  startedAt: string;
  exploredAt: string | null;
  needed: { total: number; complete: number };
  probes: ProbeView[];
  coverage: { fields: FieldCover[]; places: Places };
  next: ProbeKey | null;
}

/** What a run of an EDA-Probe answers (POST /resources/{id}/eda/probes/{probe}/runs). */
export type RunAnswer =
  /**
   * It ran. On a selection of rows (OP-ED-12) the EDA is unchanged and `run` is the run itself, which is not the last
   * run of its EDA-Probe; on the whole table there is no `run`, it is the last run in `eda`.
   */
  | { state: 'ran'; eda: EdaView; run?: RunView }
  /** It reads more than runs freely: the User approves it, then it runs with `approve`. */
  | { state: 'approve'; bytes: number }
  /** It reads more than the User may approve, or cannot run: why. */
  | { state: 'refused'; bytes: number | null; reason: string };

/** What eda asks query to run: an EDA-Probe, or a dig into a selection (TR-ED-12). */
export type RunKind = ProbeKey | 'digInto';

/** Every kind of run query takes from eda. */
export const RUN_KINDS: readonly RunKind[] = [...PROBE_KEYS, 'digInto'];

/** What eda asks query to run (POST /resources/{id}/eda/runs on query, TR-ED-04). */
export interface ProbeRunRequest {
  /** The EDA-Probe, or a dig into a selection (TR-ED-12). */
  probe: RunKind;
  sql: string;
  approve?: boolean;
  /**
   * The other Resources its SQL reads besides the Resource of the EDA, by their IDs: the lists of Relationships hold
   * (TR-ED-16), each one the User sees, all in its one Pre-flight.
   */
  resources?: string[];
}

/** What query answers eda. */
export type ProbeRunAnswer =
  | { state: 'ran'; rows: Record<string, unknown>[]; bytes: number; runId: string }
  | { state: 'approve'; bytes: number }
  | { state: 'refused'; bytes: number | null; reason: string };

// ----------------------------------------------------------------------------------------------------------------
// Open in Query from the EDA (DEC-ED-43 to DEC-ED-47)

/** A finding of a result: a part that stands out, named, and the rows it is about (DEC-ED-45). */
export interface Finding {
  /** What it is, in words, such as "the week of 1 Apr 2024". At most 200 characters. */
  label: string;
  /** The rows it is about: the query of the EDA-Probe runs narrowed to them; none for a finding of a relation. */
  selection: Selection;
  /**
   * A finding of Relationships hold, which no selection of rows of the Resource can say, such as the values that find
   * no row in the list (TR-ED-16): its query lists those values. Its selection is then the whole table.
   */
  relation?: RelationFinding;
  /**
   * Zoom into this on selected periods of Volume over time on a date counted per week or per month (DEC-ED-123 (5)): its
   * query counts per period and per group, the fields the Resource is grouped by. Left out otherwise: a finding of a date
   * counted per day opens as the EDA-Probe ran. Not decided: the decision says what the query counts, not how the
   * finding carries it; a flag of its own keeps it apart from a finding of the same periods on what the chart shows, and
   * query hashes it into the key of the query only when set. Asked of Max.
   */
  perGroup?: true;
}

/**
 * Where a query opened from the EDA came from (DEC-ED-44, DEC-ED-47): the Resource, the EDA-Probe, its field or all its
 * fields, a finding, and the run whose settings its SQL holds. Query keeps it and says it under the question, as plain
 * text.
 */
export interface EdaOrigin {
  resource: string;
  probe: ProbeKey;
  /** The field it is about; null for all the fields of the EDA-Probe, or the table as a whole. */
  field: string | null;
  finding: Finding | null;
  /** When the run ran whose settings its SQL holds. */
  ranAt: string;
}

/**
 * What the web app asks eda to open in Query (POST /resources/{id}/eda/probes/{probe}/query): a field, or all its
 * fields; a finding; and again, to take the SQL of the EDA-Probe as it is now into the query there is.
 */
export interface OpenInQueryAsk {
  field?: string | null;
  finding?: Finding | null;
  again?: boolean;
}

/** What opening in Query answers: the query, its Project, and whether it was made now. */
export interface OpenInQueryAnswer {
  queryId: string;
  projectId: string;
  created: boolean;
}

/**
 * What eda asks query to keep (POST /resources/{id}/eda/query, with the Access Token of the User): the query of an
 * EDA-Probe, made once per EDA-Probe, field and finding in the Project of the EDA, or, with again, its SQL taken anew.
 */
export interface EdaQueryRequest {
  origin: EdaOrigin;
  /** Its name, such as "Disguised nulls · lead_source". */
  name: string;
  question: string;
  sql: string;
  again?: boolean;
  /** The other Resources its SQL reads, by their IDs, such as the lists of Relationships hold (TR-ED-16). */
  resources?: string[];
}

/** The rows of the table, a fact of the EDA (DEC-ED-32): how many, which EDA-Probe counted them, and when it ran. */
export interface EdaRows {
  rows: number;
  probe: 'grainHolds' | 'nullsPerKeyField';
  at: string;
}

/**
 * The rows of the table, from the last run that counted them (DEC-ED-32): The grain holds counts them for the table as
 * a whole, Nulls per Key Field with each field; whichever ran last. Null while neither has run.
 */
export function rowsOf(view: Pick<EdaView, 'probes'>): EdaRows | null {
  let found: EdaRows | null = null;
  for (const one of view.probes) {
    if ((one.key !== 'grainHolds' && one.key !== 'nullsPerKeyField') || !one.lastRun) continue;
    const result = one.key === 'grainHolds' ? one.lastRun.results.find((candidate) => candidate.subject === '') : one.lastRun.results[0];
    const rows = (result?.data as GrainResult | NullsResult | undefined)?.rows;
    if (typeof rows !== 'number') continue;
    if (!found || Date.parse(one.lastRun.ranAt) > Date.parse(found.at)) found = { rows, probe: one.key, at: one.lastRun.ranAt };
  }
  return found;
}

/** The needed EDA-Probes of a Resource and how many are complete. */
export function neededOf(resource: EdaResource, runs: readonly RunCover[]): { total: number; complete: number } {
  const needed = probesFor(resource.modelType).filter((probe) => isNeeded(probe, resource));
  return { total: needed.length, complete: needed.filter((probe) => isComplete(probe, resource, runs)).length };
}
