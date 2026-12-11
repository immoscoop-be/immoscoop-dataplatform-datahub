import type {
  CategoriesResult,
  DataHubReading,
  DateRangeResult,
  DisguisedResult,
  DistributionResult,
  EdaStatus,
  EdaStep,
  GrainResult,
  ImpossibleResult,
  ImpossibleRule,
  ImpossibleWhere,
  LinkGroup,
  NullsResult,
  NullsTile,
  ProbeKey,
  ProbeResult,
  ProbeView,
  RelationshipKind,
  RelationshipsResult,
  ResultView,
  StrangeCase,
  VolumeResult,
  VolumeV2,
} from '@datahub/contracts/eda';
import type { TypeRole } from '@datahub/contracts/model-types';
import type { NoteType } from '@datahub/contracts/notes';
import { anyValueOf, asksReading, DISGUISED_NINES, filterWords, headOf, isVolumeV2, PROBES } from '@datahub/contracts/eda';

/**
 * The EDA of a Resource in words (FR-ED-15, FR-ED-16): the result of each EDA-Probe Data Hub runs in a sentence, and its
 * result per field as a row of numbers, built once from the data of the result for Claude and for the MCP App, which
 * draws them as they come. The words are those of Data Hub on the card and the detail of an EDA-Probe
 * (`apps/web/client/src/lib/edaWords.ts` and its texts), in English as everything Claude and the MCP App read, with
 * the names of fields in backticks, never translated.
 */

/** The EDA-Steps by name (DEC-ED-11). */
export const STEP_NAMES: Readonly<Record<EdaStep, string>> = {
  basis: 'Basis',
  gaps: 'Gaps',
  weight: 'Weight',
  correctness: 'Correctness',
  relations: 'Relations between fields',
};

/** Data Hub's reading of a result (FR-ED-11). */
export const READINGS: Readonly<Record<DataHubReading, string>> = { expected: 'As expected', look: 'Look at this', judge: 'For you to judge' };

/** The types of a Note as a cell of the EDA names its strongest Note in force (DEC-ED-78). */
const NOTE_TYPE_NAMES: Readonly<Record<NoteType, string>> = { issue: 'an Issue', gap: 'a Gap', observation: 'an Observation' };

/** The Notes in force written from a result, in words: "2 Notes in force, the strongest an Issue"; '' without one. */
export function notesText(notes: { strongest: NoteType | null; inForce: number } | null | undefined): string {
  if (!notes || notes.inForce === 0 || !notes.strongest) return '';
  return notes.inForce === 1 ? `1 Note in force, ${NOTE_TYPE_NAMES[notes.strongest]}` : `${notes.inForce} Notes in force, the strongest ${NOTE_TYPE_NAMES[notes.strongest]}`;
}

/** Where an EDA stands (DEC-ED-20). */
export const STATUS_NAMES: Readonly<Record<EdaStatus, string>> = { inProgress: 'In progress', explored: 'Explored' };

/** A role of a model type, inside a sentence: "its role, when it happened, needs it on every row". */
const ROLES: Readonly<Record<TypeRole, string>> = {
  happenedAt: 'when it happened',
  about: 'what it is about',
  createdAt: 'created at',
  updatedAt: 'updated at',
  asOf: 'as of when',
  occurredAt: 'when it occurred',
  measure: 'measures',
  describes: 'what it describes',
  groupedBy: 'grouped by',
  period: 'period',
  addsUp: 'counts and sums',
  uniqueCount: 'counts and sums',
};

/** Why the best next step is the next one, as the page of the EDA says it. */
export function nextWhy(probe: ProbeKey, fields: readonly string[]): string {
  switch (probe) {
    case 'grainHolds':
      return `Start with what one row is: is there one row per ${listed(fields)}? Every other result leans on it.`;
    case 'nullsPerKeyField':
      return 'It covers Gaps for every Key Field at once: how much is missing in the fields that matter.';
    case 'volumeOverTime':
      return `It finds a break in the data: a period without any row, counted by ${listed(fields)}.`;
    case 'distributionOfNumbers':
      return 'It shows where the weight of the numbers among the Key Fields lies, and whether their average describes them.';
    case 'dateRange':
      return `It shows whether the table is still loaded: the first and the last ${listed(fields)}, set against today.`;
    case 'distributionOfCategories':
      return 'It shows where the weight of the texts among the Key Fields lies: which few values bring most of it.';
    case 'disguisedNulls':
      return 'It finds the values that fill a field but say nothing, such as n/a or 1900-01-01: Gaps that Nulls per Key Field cannot see.';
    case 'impossibleValues':
      return `It finds the values that cannot be, such as a date in the future or a negative count, by the rules of ${listed(fields)}: such a value is wrong for certain.`;
    case 'relationshipsHold':
      return `It checks that every value of ${listed(fields)} finds exactly one row in the list of its Entity: a value without one points at nothing.`;
    default:
      return '';
  }
}

// ----------------------------------------------------------------------------------------------------------------
// Numbers, as Data Hub writes them in English

const format = (value: number, digits: number) => new Intl.NumberFormat('en-GB', { maximumFractionDigits: digits }).format(value);

/** A number, rounded to what can be read. */
export function number(value: number): string {
  return format(value, Math.abs(value) >= 100 ? 0 : Math.abs(value) >= 10 ? 1 : 2);
}

/** A share of a whole, such as `12%`, `0.1%` or `< 0.1%`. */
export function percent(part: number, whole: number): string {
  if (whole <= 0 || part <= 0) return '0%';
  const share = (part / whole) * 100;
  if (share < 0.1) return '< 0.1%';
  return `${format(share, share < 10 ? 1 : 0)}%`;
}

/** The day a period starts, such as `8 Sept 2025`. */
export function periodDay(start: string): string {
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${start.slice(0, 10)}T00:00:00Z`));
}

/** How many, with the word in the singular or the plural. */
const many = (count: number, one: string, more: string) => `${number(count)} ${count === 1 ? one : more}`;
/** A field by its name, in backticks. */
export const code = (name: string): string => `\`${name}\``;
/** Fields, as `a`, `b` and `c`. */
export function listed(fields: readonly string[]): string {
  const names = fields.map(code);
  return names.length <= 1 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

// ----------------------------------------------------------------------------------------------------------------
// The grain holds (FR-ED-07)

function grainSentence(result: GrainResult, grain: readonly string[]): string {
  if (result.onMoreThanOne === 0 && result.emptyGrain === 0) return `One row per ${listed(grain)}: none twice in ${many(result.rows, 'row', 'rows')}.`;
  const parts: string[] = [];
  if (result.onMoreThanOne > 0) {
    parts.push(
      `${many(result.onMoreThanOne, 'grain value is', 'grain values are')} on more than one row, covering ${number(result.rowsCovered)} of ${many(result.rows, 'row', 'rows')}. Counts and sums over them double up.`,
    );
  }
  if (result.emptyGrain > 0) parts.push(`${many(result.emptyGrain, 'row has', 'rows have')} an empty grain field.`);
  return parts.join(' ');
}

// ----------------------------------------------------------------------------------------------------------------
// Nulls per Key Field (FR-ED-08)

/** Why Data Hub reads a field as it does (DEC-ED-22): always filled, no role needs it, or its role needs it. */
function nullsWhy(result: NullsResult): string {
  if (result.empty === 0) return 'always filled';
  return result.role ? `its role, ${ROLES[result.role]}, needs it on every row` : 'no role needs it';
}

function nullsSentence(results: readonly ResultView[]): string {
  const data = (result: ResultView) => result.data as NullsResult;
  const looks = results.filter((result) => result.reading === 'look' && data(result).empty > 0);
  const judged = results.filter((result) => result.reading !== 'look' && data(result).empty > 0);
  const filled = results.filter((result) => data(result).empty === 0).map((result) => result.subject);
  const parts = [
    ...looks.map((result) => {
      const role = data(result).role;
      return `${code(result.subject)} is empty on ${many(data(result).empty, 'row', 'rows')}${role ? `, though its role, ${ROLES[role]}, needs it on every row` : ''}.`;
    }),
    ...judged.map((result) => `${code(result.subject)} is empty on ${percent(data(result).empty, data(result).rows)} of rows.`),
  ];
  const first = results[0];
  if (parts.length === 0 && first) return `Every field it is set on is always filled: ${many(filled.length, 'field', 'fields')}, ${many(data(first).rows, 'row', 'rows')}.`;
  if (filled.length > 0) parts.push(`${listed(filled)} ${filled.length === 1 ? 'is' : 'are'} always filled.`);
  return parts.join(' ');
}

// ----------------------------------------------------------------------------------------------------------------
// Disguised nulls (DEC-ED-35)

/** A value found that says nothing, inside a sentence: the empty text, nines only, or the value in quotes. */
export function foundName(value: string): string {
  if (value === '') return 'the empty text';
  if (value === DISGUISED_NINES) return `nines only (${DISGUISED_NINES})`;
  return JSON.stringify(value);
}

/** The rows of a field that say nothing, by what they hold: without a value, and each value found. */
export function saysNothingParts(result: DisguisedResult): string {
  const parts = [...(result.nulls > 0 ? [`${number(result.nulls)} without a value`] : []), ...result.found.map((one) => `${foundName(one.value)} on ${number(one.rows)}`)];
  return parts.join(', ');
}

/** Why Data Hub reads a field as it does (DEC-ED-35, as DEC-ED-22): nothing says nothing, no role needs it, or its role does. */
function disguisedWhy(result: DisguisedResult): string {
  if (result.saysNothing === 0) return 'every row says something';
  return result.role ? `its role, ${ROLES[result.role]}, needs a value on every row` : 'whether a value says nothing depends on the table';
}

function disguisedSentence(results: readonly ResultView[]): string {
  const data = (result: ResultView) => result.data as DisguisedResult;
  const some = results.filter((result) => data(result).saysNothing > 0);
  const clean = results.filter((result) => data(result).saysNothing === 0).map((result) => result.subject);
  const parts = some.map((result) => {
    const one = data(result);
    const how = result.reading === 'look' ? many(one.saysNothing, 'row', 'rows') : `${percent(one.saysNothing, one.rows)} of rows`;
    const role = result.reading === 'look' && one.role ? `, though its role, ${ROLES[one.role]}, needs a value on every row` : '';
    return `${code(result.subject)} says nothing on ${how}${role}: ${saysNothingParts(one)}.`;
  });
  const first = results[0];
  if (parts.length === 0 && first) return `No field it is set on says nothing: ${many(clean.length, 'field', 'fields')}, ${many(data(first).rows, 'row', 'rows')}.`;
  if (clean.length > 0) parts.push(`${listed(clean)} never ${clean.length === 1 ? 'says' : 'say'} nothing.`);
  return parts.join(' ');
}

// ----------------------------------------------------------------------------------------------------------------
// Volume over time, with empty periods (FR-ED-09)

/** The calmest block it gives, the smallest, of the rows (DEC-ED-81). */
const smallestOf = (result: VolumeResult) => [...result.units].sort((a, b) => a.days - b.days)[0];

/** The step Volume over time counts per: a day, or a week or a month as one that is complete (DEC-ED-120). */
type Period = 'day' | 'week' | 'month';
const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const;

/** A month by its name and year, such as `Jul 2025`. */
const monthName = (start: string) => new Intl.DateTimeFormat('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${start.slice(0, 10)}T00:00:00Z`));

/** A period by its name: `8 Sept 2025`, `the week of 21 Jul 2025`, or `Jul 2025`. */
const periodWords = (unit: Period, start: string) => (unit === 'day' ? periodDay(start) : unit === 'week' ? `the week of ${periodDay(start)}` : monthName(start));

/**
 * A strange case by its periods: `8 Sept 2025`, `the 3 days from 8 Sept 2025 to 10 Sept 2025`, `the week of 26 Oct 2026`,
 * `the 2 weeks from 21 Jul 2025 to 28 Jul 2025`.
 */
function caseName(unit: Period, one: StrangeCase): string {
  if (one.from === one.until) return periodWords(unit, one.from);
  const from = unit === 'month' ? monthName(one.from) : periodDay(one.from);
  const until = unit === 'month' ? monthName(one.until) : periodDay(one.until);
  return `the ${number(one.days)} ${unit}s from ${from} to ${until}`;
}

/** What a strange case holds, in a few words: its rows, or none. */
const caseRows = (one: StrangeCase) => (one.kind === 'none' ? 'without rows' : `${one.kind}, with ${many(one.rows, 'row', 'rows')}`);

/**
 * The volume of a date in sentences, as the page of the EDA says them: per week or per month why it is counted per period
 * (DEC-ED-120); its periods and those without rows, how many rows a period usually has, and its strange cases with the
 * most strange, per day too (DEC-ED-126 (2)).
 */
function periodSentence(result: VolumeV2, unit: Period): string {
  const parts: string[] = [];
  const step = result.stepFound;
  if (step && unit !== 'day') {
    const on = unit === 'week' ? `a ${WEEKDAYS[(step.weekday ?? 1) - 1]}` : 'the 1st of a month';
    const share =
      step.onStep === step.days
        ? step.days === 1
          ? 'its one day with rows is'
          : `all ${number(step.days)} of its days with rows are`
        : `${number(step.onStep)} of its ${number(step.days)} days with rows ${step.onStep === 1 ? 'is' : 'are'}`;
    parts.push(`Counted per ${unit}, as ${share} ${on}.`);
  }
  const first = result.periods[0]?.start;
  const last = result.periods.at(-1)?.start;
  if (!first || !last) return [...parts, `No ${unit} with rows.`].join(' ');
  const empty = result.empty.length === 0 ? 'none without rows' : `${number(result.empty.length)} without rows, the first ${periodWords(unit, result.empty[0] as string)}`;
  parts.push(`${many(result.periods.length, unit, `${unit}s`)} from ${periodWords(unit, first)} to ${periodWords(unit, last)}; ${empty}.`);
  if (result.usual) {
    const [low, high] = [number(Math.round(result.usual.p25)), number(Math.round(result.usual.p75))];
    parts.push(`A ${unit} usually has ${low === high ? low : `${low} to ${high}`} rows.`);
  }
  const most = result.strange[0];
  parts.push(
    most
      ? `${many(result.strange.length, 'strange case', 'strange cases')}, ${unit}s or runs of ${unit}s outside the ${unit}s around them; the most strange is ${caseName(unit, most)}, ${caseRows(most)}.`
      : `No strange case: no ${unit} lies outside the ${unit}s around it.`,
  );
  return parts.join(' ');
}

/**
 * The volume of one date in a sentence: its periods, usual rows and strange cases, and counted per week or per month its
 * step (DEC-ED-120, DEC-ED-126 (2)); for a result made before edaV2, its empty periods, its average, and a dip worth a look.
 */
export function volumeSentence(result: VolumeResult): string {
  if (isVolumeV2(result)) return periodSentence(result, result.unit);
  const smallest = smallestOf(result);
  const unit = result.unit;
  const first = result.periods[0]?.start;
  const last = result.periods.at(-1)?.start;
  const parts: string[] = [];
  if (result.empty.length > 0) {
    const day = periodDay(result.empty[0] as string);
    const lead = result.empty.length === 1 ? `The period from ${day} has no rows at all` : `${number(result.empty.length)} periods have no rows at all, the first from ${day}`;
    parts.push(smallest ? `${lead}, between periods of about ${number(smallest.average)} per ${unit}.` : `${lead}.`);
  } else if (first && last && smallest) {
    parts.push(`No period without rows from ${periodDay(first)} to ${periodDay(last)}: about ${number(smallest.average)} per ${unit} on average.`);
  } else {
    parts.push('No period without rows.');
  }
  if (smallest && smallest.lowest.value < smallest.average * 0.75) parts.push(`A dip, such as the ${number(smallest.lowest.value)} from ${periodDay(smallest.lowest.start)}, is for you to judge.`);
  return parts.join(' ');
}

function volumeSentences(results: readonly ResultView[]): string {
  const only = results[0];
  if (results.length === 1 && only) return volumeSentence(only.data as VolumeResult);
  const empties = results.reduce((sum, result) => sum + (result.data as VolumeResult).empty.length, 0);
  if (empties === 0) return `No period without rows, by ${listed(results.map((result) => result.subject))}.`;
  // Per date, so that a date without any empty period is not taken for one that has them.
  const some = results.filter((result) => (result.data as VolumeResult).empty.length > 0).map((result) => `${number((result.data as VolumeResult).empty.length)} by ${code(result.subject)}`);
  const none = results.filter((result) => (result.data as VolumeResult).empty.length === 0).map((result) => result.subject);
  const said = some.length <= 1 ? (some[0] ?? '') : `${some.slice(0, -1).join(', ')} and ${some.at(-1)}`;
  return `${many(empties, 'period', 'periods')} without any row: ${said}${none.length > 0 ? `; ${listed(none)} ${none.length === 1 ? 'has' : 'have'} none` : ''}.`;
}

// ----------------------------------------------------------------------------------------------------------------
// Distribution of numbers (FR-ED-10)

/** The shape of a distribution, from how far its mean lies from its median. */
export function shapeOf(result: Pick<DistributionResult, 'mean' | 'median'>): 'right' | 'left' | 'even' {
  const gap = result.mean - result.median;
  const scale = Math.max(Math.abs(result.median), Math.abs(result.mean), 1e-9);
  if (gap / scale > 0.15) return 'right';
  if (gap / scale < -0.15) return 'left';
  return 'even';
}

/** The spread of one field in a sentence, with its tail; `half` says where its middle lies, for a segment against all rows. */
function distributionDetail(result: DistributionResult, half = `Half of the rows have up to ${number(result.median)}`): string {
  const base = Math.abs(result.median) > 1e-9 ? Math.abs(result.median) : 1;
  const apart = `${Math.round((Math.abs(result.mean - result.median) / base) * 100)}%`;
  switch (shapeOf(result)) {
    case 'right':
      return `${half}; the mean is ${number(result.mean)}, ${apart} higher, as a few rows bring much: ${percent(result.tail, result.rows)} of them are ${number(result.tailFrom)} or more, up to ${number(result.high)}.`;
    case 'left':
      return `${half}; the mean is ${number(result.mean)}, ${apart} lower, as a few rows bring little, down to ${number(result.low)}.`;
    default:
      return `${half}; the mean is ${number(result.mean)}, close to it: the values lie evenly around the middle.`;
  }
}

/** Whether the middle of a segment lies close to that of all rows: within 15% of the larger median (DEC-ED-71). */
const closeToAll = (segment: DistributionResult, all: DistributionResult): boolean =>
  Math.abs(segment.median - all.median) / Math.max(Math.abs(all.median), Math.abs(segment.median), 1e-9) <= 0.15;

/** The result of a number on all rows that a segment is said against (DEC-ED-71). */
const allOf = (results: readonly ResultView[], segment: DistributionResult): DistributionResult | undefined =>
  segment.segment ? (results.find((one) => one.subject === segment.segment?.field && !(one.data as DistributionResult).segment)?.data as DistributionResult | undefined) : undefined;

/**
 * A segment of a number in a sentence (FR-ED-27): where its middle lies against all rows, its own shape, and, where
 * it differs, how much of the rows and of the tail it holds.
 */
function segmentDetail(result: DistributionResult, all: DistributionResult | undefined): string {
  const filter = result.segment ? filterWords(result.segment.filter) : '';
  const close = all ? closeToAll(result, all) : true;
  const against = !all ? '' : close ? `, close to the ${number(all.median)} of all rows` : `, against ${number(all.median)} on all rows`;
  const share = all && !close ? ` They are ${percent(result.rows, all.rows)} of the rows${all.tail > 0 ? `, and ${percent(result.tail, all.tail)} of the tail` : ''}.` : '';
  return `${distributionDetail(result, `Half of the rows where ${filter} have up to ${number(result.median)}${against}`)}${share}`;
}

function distributionSentence(results: readonly ResultView[]): string {
  const fields = results.filter((result) => !(result.data as DistributionResult).segment);
  // With segments, the one whose middle lies furthest from all rows (DEC-ED-73).
  const differing = results
    .flatMap((result) => {
      const data = result.data as DistributionResult;
      const all = allOf(results, data);
      if (!data.segment || !all || data.rows === 0 || closeToAll(data, all)) return [];
      return [{ data, all, apart: Math.abs(data.median - all.median) / Math.max(Math.abs(all.median), Math.abs(data.median), 1e-9) }];
    })
    .sort((one, other) => other.apart - one.apart)[0];
  const segments = differing?.data.segment
    ? ` Its segments differ: half of the rows where ${filterWords(differing.data.segment.filter)} have up to ${number(differing.data.median)}, against ${number(differing.all.median)} on all rows${
        differing.all.tail > 0 ? `; ${percent(differing.data.tail, differing.all.tail)} of the tail of ${code(differing.data.segment.field)} lies there.` : '.'
      }`
    : '';
  const only = fields[0];
  if (fields.length !== 1 || !only) {
    const each = fields.map((result) => `${code(result.subject)} median ${number((result.data as DistributionResult).median)}, mean ${number((result.data as DistributionResult).mean)}`);
    return `${many(fields.length, 'number', 'numbers')}, each with a shape of its own: ${each.join('; ')}.${segments}`;
  }
  const result = only.data as DistributionResult;
  const of = `the median of ${code(only.subject)} is ${number(result.median)}, the mean ${number(result.mean)}`;
  switch (shapeOf(result)) {
    case 'right':
      return `Most rows bring little, a few bring much: ${of}.${segments}`;
    case 'left':
      return `Most rows bring much, a few bring little: ${of}.${segments}`;
    default:
      return `The values lie around the middle: ${of}.${segments}`;
  }
}

// ----------------------------------------------------------------------------------------------------------------
// Distribution of categories (FR-ED-17)

/** What a field is weighed by, inside a sentence: the rows, or the sum of the number that adds up (DEC-ED-33). */
export const weighedWord = (result: Pick<CategoriesResult, 'weighedBy'>): string => (result.weighedBy ? `the sum of ${code(result.weighedBy)}` : 'the rows');

/** A share from 0 to 1, as Data Hub writes it. */
const share = (value: number) => percent(value, 1);

/** The share of the weight of its filled values its heaviest values bring together, to be where its weight lies. */
/** The share of the whole its 10 heaviest values bring together. */
const topShare = (result: CategoriesResult) => result.top.reduce((sum, value) => sum + value.share, 0);

/**
 * The weight of one field in a sentence, naming no value, so that it may reach Claude whatever the User's Permission
 * group says: how few values bring most of it, how many weigh less than 0.1% each, and how much is empty.
 */
export function categoriesSentence(field: string, result: CategoriesResult): string {
  if (result.values === 0) return `${code(field)} holds no value.`;
  const of = weighedWord(result);
  const head = headOf(result);
  const lead =
    result.values === 1
      ? `${code(field)} holds one value, which brings ${share(result.top[0]?.share ?? 0)} of ${of}`
      : head
        ? `${number(head.count)} of ${many(result.values, 'value', 'values')} of ${code(field)} ${head.count === 1 ? 'brings' : 'bring'} ${share(head.share)} of ${of}`
        : `The weight of ${code(field)} is spread: its ${number(result.top.length)} heaviest of ${many(result.values, 'value', 'values')} bring ${share(topShare(result))} of ${of}`;
  const parts = [lead];
  if (result.small > 0 && result.values > 1) parts.push(result.small === 1 ? '1 brings less than 0.1%' : `${number(result.small)} bring less than 0.1% each`);
  if (result.empty.weight > 0) parts.push(`${share(result.empty.share)} has no value`);
  return `${parts.join('; ')}.`;
}

function categoriesSentences(results: readonly ResultView[]): string {
  return results.map((result) => categoriesSentence(result.subject, result.data as CategoriesResult)).join(' ');
}

/** A bar of the card: a value, the others together, or the empty ones, with its share. */
export interface ShareBar {
  label: string;
  share: string;
  /** Its share, from 0 to 1, the width of its bar. */
  width: number;
  kind: 'value' | 'others' | 'empty';
}

/** The heaviest values of a field with their share, the others together and the empty ones apart (DEC-ED-33). */
function categoriesBars(result: CategoriesResult): ShareBar[] {
  return [
    ...result.top.map((one): ShareBar => ({ label: one.value, share: share(one.share), width: one.share, kind: 'value' })),
    ...(result.others.values > 0 ? [{ label: `${many(result.others.values, 'other value', 'other values')}`, share: share(result.others.share), width: result.others.share, kind: 'others' as const }] : []),
    ...(result.empty.weight > 0 ? [{ label: 'empty', share: share(result.empty.share), width: result.empty.share, kind: 'empty' as const }] : []),
  ];
}

// ----------------------------------------------------------------------------------------------------------------
// Date range (FR-ED-18)

const DAY = 86_400_000;
/** The Monday of the week a day is in. */
function mondayOf(day: string): string {
  const time = Date.parse(`${day.slice(0, 10)}T00:00:00Z`);
  return new Date(time - ((new Date(time).getUTCDay() + 6) % 7) * DAY).toISOString().slice(0, 10);
}

/** The week of a day as ISO 8601 numbers it, with its year: week 1 holds the first Thursday of the year. */
export function weekOf(day: string): { week: number; year: number } {
  const thursday = Date.parse(`${mondayOf(day)}T00:00:00Z`) + 3 * DAY;
  const year = new Date(thursday).getUTCFullYear();
  return { week: Math.floor((thursday - Date.UTC(year, 0, 1)) / DAY / 7) + 1, year };
}

/** A period by its name: a week as `week 47 of 2026`, a day as `21 Nov 2026`. */
function periodName(unit: DateRangeResult['unit'], day: string): string {
  if (unit === 'day') return periodDay(day);
  const { week, year } = weekOf(day);
  return `week ${week} of ${year}`;
}

/** Periods of a unit, with the word in the singular or the plural. */
const periodsOf = (count: number, unit: DateRangeResult['unit']) => many(count, unit, `${unit}s`);

/** What lies before the Reliable Since of the Resource Card, in a sentence; empty without one as a day. */
function beforeReliable(result: DateRangeResult): string {
  if (result.reliableSince === null || result.beforeReliable === null) return '';
  const since = `its Reliable Since, ${periodDay(result.reliableSince)}`;
  if (result.beforeReliable === 0) return ` None lies before ${since}.`;
  if (result.beforeReliable >= result.periods) return ` ${result.periods === 1 ? 'It lies' : 'All of them lie'} before ${since}.`;
  return ` The first ${result.beforeReliable === 1 ? `${result.unit} lies` : `${number(result.beforeReliable)} ${result.unit}s lie`} before ${since}.`;
}

/** The range of one date in a sentence: up to date, or how far its last period is behind, and what lies before Reliable Since. */
export function dateRangeSentence(result: DateRangeResult): string {
  const { unit, first, last } = result;
  if (first === null || last === null) return `No row has a value, so it has no first or last ${unit}.`;
  const name = (day: string) => periodName(unit, day);
  const lastPeriod = unit === 'day' ? last : mondayOf(last);
  const now = unit === 'day' ? 'today' : 'this week';
  let lead: string;
  if (result.behind === 0 && lastPeriod === result.current) lead = `From ${name(first)} to ${now}, ${name(last)}: ${periodsOf(result.periods, unit)}, up to date.`;
  else if (result.behind === 0) lead = `From ${name(first)} to ${name(last)}, after ${now}: ${periodsOf(result.periods, unit)}. A date in the future is for Impossible values.`;
  else if (result.behind === 1) lead = `From ${name(first)} to ${unit === 'day' ? 'yesterday' : 'last week'}, ${name(last)}: ${periodsOf(result.periods, unit)}, up to date.`;
  else {
    const at = unit === 'day' ? periodDay(last) : `week ${weekOf(last).week}, ${periodDay(lastPeriod)}`;
    lead = `The last ${unit} is ${at}: ${periodsOf(result.behind, unit)} behind ${unit === 'day' ? 'today' : 'this one'}. From ${name(first)}, ${periodsOf(result.periods, unit)}.`;
  }
  return `${lead}${beforeReliable(result)}`;
}

function dateRangeSentences(results: readonly ResultView[]): string {
  const only = results[0];
  if (results.length === 1 && only) return dateRangeSentence(only.data as DateRangeResult);
  return results.map((result) => `${code(result.subject)}: ${dateRangeSentence(result.data as DateRangeResult)}`).join(' ');
}

// ----------------------------------------------------------------------------------------------------------------
// A run, in words and numbers

// ----------------------------------------------------------------------------------------------------------------
// Impossible values (FR-ED-25)

/**
 * A rule in words, as the window of a rule says it. The values of only these values and of a condition are values of
 * the data, ticked from what Data Hub found: they reach Claude only when results may (FR-CL-28).
 */
export function ruleWords(rule: ImpossibleRule, values: boolean): string {
  const what = ((): string => {
    switch (rule.kind) {
      case 'notInFuture':
        return 'not in the future';
      case 'monday':
        return 'a Monday';
      case 'notBefore':
        return `not before ${periodDay(rule.day)}`;
      case 'notNegative':
        return 'not negative';
      case 'notBelow':
        return `not below ${number(rule.number)}`;
      case 'notAbove':
        return `not above ${number(rule.number)}`;
      case 'notZero':
        return 'not zero';
      case 'wholeNumber':
        return 'a whole number';
      case 'onlyValues':
        return values ? `only ${rule.values.map((value) => JSON.stringify(value)).join(', ')}` : `only ${many(rule.values.length, 'value', 'values')} the Owner ticked`;
      case 'anyValue':
        // Its why is the Owner's text, not a value of the data (DEC-ED-57).
        return `any value can be true: ${JSON.stringify(rule.why)}`;
    }
  })();
  if (!rule.condition) return what;
  const { kind, field, value } = rule.condition;
  const shown = values ? (typeof value === 'string' ? JSON.stringify(value) : String(value)) : 'the value the Owner gave';
  return `${what}, ${kind === 'unless' ? 'unless' : 'only when'} ${code(field)} is ${shown}`;
}

/** The rules a field breaks, with the rows that break each: the rules no row breaks left out. */
function brokenRules(result: ImpossibleResult, values: boolean): string {
  return result.rules
    .filter((one) => one.broken > 0)
    .map((one) => `${ruleWords(one.rule, values)} on ${number(one.broken)}`)
    .join('; ');
}

/** The result of a field no rule limits: it holds Any value can be true (DEC-ED-57). */
const isFree = (result: ImpossibleResult): boolean => anyValueOf(result.rules.map((one) => one.rule)) !== undefined;

/**
 * Where the rows that break a rule lie (TR-ED-15): the value another Key Field holds on all of them, named only when
 * values may reach Claude (FR-CL-28), and the days of the date of its time role they fall on.
 */
function whereWords(where: ImpossibleWhere | null, values: boolean): string {
  if (!where) return '';
  const parts: string[] = [];
  if (where.shared.length > 0) parts.push(`all ${where.shared.map((one) => (values ? `${code(one.field)} ${JSON.stringify(one.value)}` : `the same ${code(one.field)}`)).join(', ')}`);
  if (where.date && where.first && where.last) {
    parts.push(where.first === where.last ? `${code(where.date)} ${periodDay(where.first)}` : `${code(where.date)} from ${periodDay(where.first)} to ${periodDay(where.last)}`);
  }
  return parts.length > 0 ? ` They lie in ${parts.join(', ')}.` : '';
}

/** A field of Impossible values in a sentence: no rule limits it, none of its rules broken, or on how many rows, which rules and where. */
function impossibleFieldSentence(field: string, result: ImpossibleResult, values: boolean): string {
  const free = anyValueOf(result.rules.map((one) => one.rule));
  if (free) return `No rule limits ${code(field)}: any value can be true, as the Owner says: ${JSON.stringify(free.why)}.`;
  if (result.broken === 0) return `${code(field)} breaks none of its rules: ${many(result.filled, 'row has', 'rows have')} a value.`;
  return `${code(field)} breaks a rule on ${many(result.broken, 'row', 'rows')} of ${number(result.filled)} with a value: ${brokenRules(result, values)}.${whereWords(result.where, values)}`;
}

function impossibleSentence(results: readonly ResultView[]): string {
  const data = (result: ResultView) => result.data as ImpossibleResult;
  const broken = results.filter((result) => data(result).broken > 0);
  const clean = results.filter((result) => data(result).broken === 0 && !isFree(data(result))).map((result) => result.subject);
  const free = results.filter((result) => isFree(data(result))).map((result) => result.subject);
  const first = results[0];
  const freeSaid = free.length > 0 ? ` No rule limits ${listed(free)}: any value can be true.` : '';
  if (broken.length === 0 && first) return `No field it is set on has an impossible value: ${many(results.length, 'field', 'fields')}, ${many(data(first).rows, 'row', 'rows')}.${freeSaid}`;
  const parts = broken.map((result) => impossibleFieldSentence(result.subject, data(result), false));
  if (clean.length > 0) parts.push(`${listed(clean)} ${clean.length === 1 ? 'breaks' : 'break'} none of ${clean.length === 1 ? 'its' : 'their'} rules.`);
  return `${parts.join(' ')}${freeSaid}`;
}

/** What a field of Impossible values holds, by its kind: its first and last day, its lowest and highest, or how many values. */
function impossibleRange(result: ImpossibleResult): string {
  if (result.dates) return result.dates.first && result.dates.last ? `${periodDay(result.dates.first)} – ${periodDay(result.dates.last)}` : '–';
  if (result.numbers) return result.numbers.lowest !== null && result.numbers.highest !== null ? `${number(result.numbers.lowest)} – ${number(result.numbers.highest)}` : '–';
  if (result.texts) return many(result.texts.values, 'value', 'values');
  return '–';
}

/** The kind of a relationship in words (DEC-ED-62). */
export const RELATIONSHIP_KINDS: Readonly<Record<RelationshipKind, string>> = {
  manyToOne: 'many to one',
  oneToMany: 'one to many',
  oneToOne: 'one to one',
  manyToMany: 'many to many',
};

/** The rows of the side whose weight is drawn: the list for a one to many, else the Resource (DEC-ED-63). */
const weighed = (result: RelationshipsResult) => (result.weight === 'right' ? result.right : result.left);

/** Values with their rows, as `"web" on 12`, only when values may reach Claude (FR-CL-28). */
const valuesOn = (values: readonly { value: string; rows: number }[]) => values.map((one) => `${JSON.stringify(one.value)} on ${number(one.rows)}`).join(', ');

/** The groups of a side of a many to many by their links, such as `1, 2 and 3–5 links`. */
function groupsWords(groups: readonly LinkGroup[]): string {
  const named = groups.map((group) => (group.from === group.to ? `${number(group.from)}` : `${number(group.from)}–${number(group.to)}`));
  return `${named.length > 1 ? `${named.slice(0, -1).join(', ')} and ${named.at(-1)}` : (named[0] ?? '–')} ${groups.length === 1 && groups[0]?.from === 1 && groups[0]?.to === 1 ? 'link' : 'links'}`;
}

/**
 * A field of Relationships hold in a sentence (FR-ED-26): what it was matched against and how, the values that find no
 * row or two, the rows of the list never pointed at, and for a many to many how both sides are grouped. The values of
 * the data are named only when they may reach Claude (FR-CL-28).
 */
function relationshipFieldSentence(field: string, result: RelationshipsResult, values: boolean): string {
  const how = [RELATIONSHIP_KINDS[result.kind], ...(result.relationType ? [result.relationType] : [])].join(', ');
  const side = weighed(result);
  const head = `${code(field)} (${how}) against ${result.list.displayName} on ${code(result.list.field)}: ${many(side.values, 'value', 'values')} on ${many(side.rows, 'row', 'rows')}`;
  const parts: string[] = [];
  if (result.none.values === 0 && result.twice.values === 0) parts.push('every value finds exactly one row');
  if (result.none.values > 0) {
    parts.push(`${many(result.none.values, 'value finds', 'values find')} no row, on ${many(result.none.rows, 'row', 'rows')}${values && result.none.most.length > 0 ? ` (${valuesOn(result.none.most)})` : ''}`);
  }
  if (result.twice.values > 0) parts.push(`${many(result.twice.values, 'value finds', 'values find')} two rows or more, on ${many(result.twice.rows, 'row', 'rows')}`);
  const never =
    result.never.values > 0
      ? ` ${many(result.never.values, 'value', 'values')} of the other side ${result.never.values === 1 ? 'is' : 'are'} never pointed at${values && result.never.first.length > 0 ? `, such as ${result.never.first.map((one) => JSON.stringify(one)).join(', ')}` : ''}.`
      : '';
  // Recorded as many to one, drawn as one to one where every value occurs once (DEC-ED-62, DEC-ED-64).
  const drawn = result.drawn !== result.kind ? ` Recorded as ${RELATIONSHIP_KINDS[result.kind]}; in the data every value occurs once.` : '';
  const many2many = result.many
    ? ` Grouped by their links: here ${groupsWords(result.many.left)}, in ${result.list.displayName} ${groupsWords(result.many.right)}.${
        result.many.unpaired ? ` ${many(result.many.unpaired.values, 'row', 'rows')} of ${result.many.unpaired.list.displayName} ${result.many.unpaired.values === 1 ? 'has' : 'have'} no pair here.` : ''
      }`
    : '';
  return `${head}; ${parts.join('; ')}.${never}${drawn}${many2many}`;
}

function relationshipsSentence(results: readonly ResultView[]): string {
  const data = (result: ResultView) => result.data as RelationshipsResult;
  const holding = results.filter((result) => result.reading === 'expected').map((result) => result.subject);
  const broken = results.filter((result) => result.reading !== 'expected');
  if (broken.length === 0) return `Every value of ${listed(holding)} finds exactly one row in its list.`;
  const parts = broken.map((result) => relationshipFieldSentence(result.subject, data(result), false));
  if (holding.length > 0) parts.push(`Every value of ${listed(holding)} finds exactly one row.`);
  return parts.join(' ');
}

/** The reading of an EDA-Probe as a whole: look at this before for you to judge, before as expected. */
export function overallReading(results: readonly Pick<ResultView, 'reading'>[]): DataHubReading | null {
  if (results.length === 0) return null;
  if (results.some((result) => result.reading === 'look')) return 'look';
  if (results.some((result) => result.reading === 'judge')) return 'judge';
  return 'expected';
}

/** Whether a result asks the User for a reading: a field of Nulls per Key Field without any empty value has nothing to read. */
export { asksReading };

/** The result of the last run of an EDA-Probe in a sentence, with its key numbers: its conclusion. */
export function conclusionOf(probe: ProbeKey, results: readonly ResultView[], grain: readonly string[]): string {
  if (results.length === 0) return 'Not run yet.';
  switch (probe) {
    case 'grainHolds':
      return grainSentence(((results.find((result) => result.subject === '') ?? results[0]) as ResultView).data as GrainResult, grain);
    case 'nullsPerKeyField':
      return nullsSentence(results);
    case 'volumeOverTime':
      return volumeSentences(results);
    case 'distributionOfNumbers':
      return distributionSentence(results);
    case 'dateRange':
      return dateRangeSentences(results);
    case 'distributionOfCategories':
      return categoriesSentences(results);
    case 'disguisedNulls':
      return disguisedSentence(results);
    case 'impossibleValues':
      return impossibleSentence(results);
    case 'relationshipsHold':
      return relationshipsSentence(results);
    default:
      return '';
  }
}

/** The fields a needed EDA-Probe still misses: those it needs that its last run was not set on (DEC-ED-21). */
export function stillMissing(probe: Pick<ProbeView, 'applies' | 'lastRun'>): string[] {
  const ran = probe.lastRun?.fields ?? [];
  return probe.applies.needs.filter((field) => !ran.includes(field));
}

/**
 * A result per subject as a row of the card: its numbers, Data Hub's reading with why, whether the User marked it Seen,
 * and the Notes in force written from it (DEC-ED-78).
 */
export interface ResultRow {
  /** '' for the table as a whole, else the field. */
  subject: string;
  label: string;
  cells: string[];
  /** The share of rows that is empty, for the bar of Nulls per Key Field. */
  empty: number | null;
  /** The heaviest values with their share, for Distribution of categories, only when values may reach Claude. */
  top: ShareBar[] | null;
  reading: DataHubReading;
  readingName: string;
  why: string | null;
  /** The result in a sentence, for Claude. */
  detail: string;
  asks: boolean;
  seen: { by: string; at: string } | null;
  notes: { strongest: NoteType | null; inForce: number } | null;
  /** The Notes in force in words, '' without one. */
  notesText: string;
}

/**
 * The result of a run per subject: the head of its columns, after the subject, and a row per subject (DEC-UX-326). The
 * values of the data, such as the heaviest values of a text, are in it only when they may reach Claude (FR-CL-28).
 */
export function resultTable(probe: ProbeKey, results: readonly ResultView[], grain: readonly string[], values: boolean): { columns: string[]; bar: boolean; rows: ResultRow[] } {
  const row = (result: ResultView, cells: string[], why: string | null, detail: string, empty: number | null = null, top: ShareBar[] | null = null): ResultRow => ({
    subject: result.subject,
    label: result.subject === '' ? 'The table as a whole' : result.subject,
    cells,
    empty,
    top,
    reading: result.reading,
    readingName: READINGS[result.reading],
    why,
    detail,
    asks: asksReading(probe, result),
    seen: result.seen ? { by: result.seen.by.name, at: result.seen.at } : null,
    notes: result.notes ?? null,
    notesText: notesText(result.notes),
  });
  switch (probe) {
    case 'grainHolds':
      return {
        columns: ['', 'Rows', 'Grain values', 'On more than one row', 'Rows they cover', 'An empty grain field'],
        bar: false,
        rows: results.map((result) => {
          const data = result.data as GrainResult;
          return row(result, [number(data.rows), number(data.values), number(data.onMoreThanOne), number(data.rowsCovered), number(data.emptyGrain)], null, grainSentence(data, grain));
        }),
      };
    case 'nullsPerKeyField':
      return {
        columns: ['Field', 'Filled and empty', 'Empty'],
        bar: true,
        rows: results.map((result) => {
          const data = result.data as NullsResult;
          const cell = data.empty === 0 ? '0' : `${number(data.empty)} · ${percent(data.empty, data.rows)}`;
          return row(result, [cell], nullsWhy(data), `${number(data.empty)} of ${many(data.rows, 'row', 'rows')} empty${data.empty > 0 ? ` (${percent(data.empty, data.rows)})` : ''}.`, data.rows > 0 ? data.empty / data.rows : 0);
        }),
      };
    case 'volumeOverTime':
      return {
        columns: ['Date', 'Periods', 'Without rows', 'About'],
        bar: false,
        rows: results.map((result) => {
          const data = result.data as VolumeResult;
          const first = data.periods[0]?.start;
          const last = data.periods.at(-1)?.start;
          // Per week or per month its average is that of a single period (DEC-ED-120), as it has no calm per unit.
          const periodic = data.unit !== 'day' && isVolumeV2(data);
          const average = periodic ? data.numbers?.find((one) => one.days === 1)?.average : smallestOf(data)?.average;
          const without = data.empty.length === 0 ? '0' : `${number(data.empty.length)}, the first from ${periodDay(data.empty[0] as string)}`;
          const about = average !== undefined ? `${number(average)} per ${data.unit}, in rows` : '–';
          const current = data.current ? ` The current ${data.unit}, from ${periodDay(data.current)}, is not complete yet.` : '';
          return row(result, [first && last ? `${periodDay(first)} – ${periodDay(last)}` : '–', without, about], data.empty.length > 0 ? 'a period without rows is almost always a break' : null, `${volumeSentence(data)} It counts rows.${current}`);
        }),
      };
    case 'distributionOfNumbers':
      return {
        columns: ['Field', 'Median', 'Mean', 'Middle half', 'Lowest to highest'],
        bar: false,
        rows: results.map((result) => {
          const data = result.data as DistributionResult;
          const detail = data.segment ? segmentDetail(data, allOf(results, data)) : distributionDetail(data);
          return row(result, [number(data.median), number(data.mean), `${number(data.p25)} – ${number(data.p75)}`, `${number(data.low)} – ${number(data.high)}`], 'a shape is neither right nor wrong', detail);
        }),
      };
    case 'dateRange':
      return {
        columns: ['Date', 'First', 'Last', 'Behind', 'Before Reliable Since'],
        bar: false,
        rows: results.map((result) => {
          const data = result.data as DateRangeResult;
          const name = (day: string | null) => (day === null ? '–' : periodName(data.unit, day));
          const behind = data.last === null ? '–' : data.behind === 0 ? 'none' : periodsOf(data.behind, data.unit);
          const before = data.reliableSince === null || data.beforeReliable === null ? '–' : `${periodsOf(data.beforeReliable, data.unit)}, before ${periodDay(data.reliableSince)}`;
          const why = data.last === null ? 'a date without any value has no range' : data.behind > 1 ? 'up to date is the current period or the one before' : null;
          return row(result, [name(data.first), name(data.last), behind, before], why, dateRangeSentence(data));
        }),
      };
    case 'distributionOfCategories':
      return {
        columns: ['Field', 'Values', 'Where the weight lies', 'Below 0.1% each', 'Empty'],
        bar: false,
        rows: results.map((result) => {
          const data = result.data as CategoriesResult;
          const head = headOf(data);
          const lies = data.values === 0 ? '–' : head ? `${many(head.count, 'value', 'values')} · ${share(head.share)}` : `spread: ${many(data.top.length, 'value', 'values')} · ${share(topShare(data))}`;
          // The values are values of the data: they reach Claude, in words or in the card, only when results may (FR-CL-28).
          const named = values && data.top.length > 0 ? ` The heaviest: ${data.top.map((one) => `${JSON.stringify(one.value)} ${share(one.share)}`).join(', ')}.` : '';
          const others = data.others.values > 0 ? ` The other ${many(data.others.values, 'value brings', 'values bring')} ${share(data.others.share)}.` : '';
          const detail = `${categoriesSentence(result.subject, data)}${named}${others} Weighed by ${weighedWord(data)}: ${number(data.total)} in all.`;
          return row(result, [number(data.values), lies, number(data.small), share(data.empty.share)], 'a spread of values is neither right nor wrong', detail, null, values ? categoriesBars(data) : null);
        }),
      };
    case 'disguisedNulls':
      return {
        columns: ['Field', 'Says nothing', 'Values found'],
        bar: false,
        rows: results.map((result) => {
          const data = result.data as DisguisedResult;
          const cell = data.saysNothing === 0 ? '0' : `${number(data.saysNothing)} · ${percent(data.saysNothing, data.rows)}`;
          const found = data.found.length === 0 ? '–' : data.found.map((one) => `${foundName(one.value)} ${number(one.rows)}`).join(' · ');
          const detail = data.saysNothing === 0 ? `None of ${many(data.rows, 'row', 'rows')} says nothing.` : `${number(data.saysNothing)} of ${many(data.rows, 'row', 'rows')} say nothing (${percent(data.saysNothing, data.rows)}): ${saysNothingParts(data)}.`;
          return row(result, [cell, found], disguisedWhy(data), detail);
        }),
      };
    case 'impossibleValues':
      return {
        columns: ['Field', 'Breaks a rule', 'Its rules', 'Range'],
        bar: false,
        rows: results.map((result) => {
          const data = result.data as ImpossibleResult;
          const cell = data.broken === 0 ? '0' : `${number(data.broken)} · ${percent(data.broken, data.filled)}`;
          const rules = data.rules.map((one) => ruleWords(one.rule, values)).join('; ') || '–';
          // The values that break a rule are values of the data: they reach Claude only when results may (FR-CL-28).
          const named = values && data.breaking.length > 0 ? ` The values that break one most: ${data.breaking.map((one) => `${JSON.stringify(one.value)} on ${number(one.rows)}`).join(', ')}.` : '';
          const detail = `${impossibleFieldSentence(result.subject, data, values)}${named} Its rules: ${rules}.`;
          return row(result, [cell, rules, impossibleRange(data)], data.broken > 0 ? 'a value that breaks a rule is wrong for certain' : null, detail);
        }),
      };
    case 'relationshipsHold':
      return {
        columns: ['Field', 'Kind', 'Against', 'Finds one row', 'Finds none', 'Finds two or more', 'Never pointed at'],
        bar: false,
        rows: results.map((result) => {
          const data = result.data as RelationshipsResult;
          const side = weighed(data);
          const part = (count: number, rows: number) => (count === 0 ? '0' : `${many(count, 'value', 'values')} · ${many(rows, 'row', 'rows')}`);
          const cells = [
            RELATIONSHIP_KINDS[data.kind],
            data.list.displayName,
            `${number(data.found)} · ${percent(data.found, side.rows)}`,
            part(data.none.values, data.none.rows),
            part(data.twice.values, data.twice.rows),
            data.never.values === 0 ? '0' : many(data.never.values, 'value', 'values'),
          ];
          const why = data.none.values > 0 ? 'a value that finds no row points at nothing' : data.twice.values > 0 ? 'a value that finds two rows points at more than one' : null;
          return row(result, cells, why, relationshipFieldSentence(result.subject, data, values));
        }),
      };
    default:
      return { columns: ['Field'], bar: false, rows: [] };
  }
}

/** A tile of Nulls per Key Field without the values of its Key Field: a value without its value, the rest without those it shows. */
function tileWithoutValue(tile: NullsTile): Record<string, unknown> {
  if (tile.kind === 'value') {
    const { value: _value, ...rest } = tile;
    return rest;
  }
  if (tile.kind === 'rest') {
    const { shown: _shown, ...rest } = tile;
    return rest;
  }
  return { ...tile };
}

/**
 * The data of a result as Claude and the MCP App read it: without the long lists a chart draws, such as every period
 * of Volume over time or the bins of a distribution, which stay in Data Hub. The examples of The grain holds and the
 * heaviest values of Distribution of categories, and the values and few empty rows of Nulls per Key Field, are values
 * of the data, so they reach Claude only when results do (FR-CL-28); without them, the weight and share of each of
 * those values stay.
 */
export function compactData(probe: ProbeKey, data: ProbeResult, values: boolean): Record<string, unknown> {
  switch (probe) {
    case 'grainHolds': {
      const { examples, ...rest } = data as GrainResult;
      return values ? { ...rest, examples } : rest;
    }
    case 'volumeOverTime': {
      const { periods, ...rest } = data as VolumeResult;
      return { ...rest, first: periods[0]?.start ?? null, last: periods.at(-1)?.start ?? null, periods: periods.length };
    }
    case 'dateRange': {
      // Its rows per day of the last 8 weeks are drawn by the chart, and stay in Data Hub.
      const { recent, ...rest } = data as DateRangeResult;
      return recent === undefined ? rest : { ...rest, recent: recent.length };
    }
    case 'distributionOfNumbers': {
      const { bins: _bins, start: _start, ...rest } = data as DistributionResult;
      return rest;
    }
    case 'distributionOfCategories': {
      const { top, ...rest } = data as CategoriesResult;
      return { ...rest, top: values ? top : top.map(({ weight, share: part }) => ({ weight, share: part })) };
    }
    case 'impossibleValues': {
      const result = data as ImpossibleResult;
      // The periods of a date and the bins of a number are drawn by the chart, and stay in Data Hub.
      const dates = result.dates ? { first: result.dates.first, last: result.dates.last, unit: result.dates.unit, periods: result.dates.periods.length, after: result.dates.after } : null;
      const numbers = result.numbers ? { lowest: result.numbers.lowest, median: result.numbers.median, highest: result.numbers.highest } : null;
      if (values) return { ...result, dates, numbers };
      // Without values: the rows each value breaks a rule on, the rules in words, how many values a text holds, and
      // where the breaking rows lie by their days and rows, without the values of the other Key Fields.
      const where = result.where
        ? { ...result.where, combinations: result.where.combinations.map(({ day, rows }) => ({ day, rows })), shared: result.where.shared.map(({ field }) => ({ field })) }
        : null;
      return {
        ...result,
        dates,
        numbers,
        rules: result.rules.map(({ rule, broken }) => ({ kind: rule.kind, by: rule.by, rule: ruleWords(rule, false), broken })),
        breaking: result.breaking.map(({ rows }) => ({ rows })),
        texts: result.texts ? { values: result.texts.values, top: result.texts.top.map(({ rows }) => ({ rows })) } : null,
        where,
      };
    }
    case 'nullsPerKeyField': {
      const result = data as NullsResult;
      if (values) return { ...result };
      // Without values: each tile keeps its rows, its shares and its shade, a fork or a bin its bounds; never a value
      // of a Key Field, the values a rest shows, or the few empty rows themselves (DEC-ED-99, DEC-ED-102).
      return {
        ...result,
        ...(result.boxes ? { boxes: result.boxes.map((box) => ({ ...box, tiles: box.tiles.map(tileWithoutValue) })) } : {}),
        ...(result.few ? { few: { fields: result.few.fields, rows: result.few.rows.length } } : {}),
      };
    }
    case 'relationshipsHold': {
      const result = data as RelationshipsResult;
      if (values) return { ...result };
      // Without values: how many values and rows each part holds, never the values themselves.
      return {
        ...result,
        top: result.top.map(({ rows, finds }) => ({ rows, finds })),
        tail: { ...result.tail, first: result.tail.first.map(({ rows }) => ({ rows })) },
        none: { ...result.none, most: result.none.most.map(({ rows }) => ({ rows })) },
        never: { values: result.never.values, rows: result.never.rows },
      };
    }
    default:
      return { ...data };
  }
}

/**
 * An item of a list in Markdown, as Claude reads the Notes one per line: "- " and its first line, every further line
 * indented by two spaces under it, so that a text of several lines, such as the body of a Note, stays one item with its
 * lines nested in it, rather than one item followed by loose ones. `depth` nests it under the item above, as a reply is.
 */
export function listItem(text: string, depth = 0): string {
  const pad = '  '.repeat(depth);
  const [first = '', ...rest] = text.split(/\r?\n/);
  return [`${pad}- ${first}`, ...rest.map((line) => (line.trim() === '' ? '' : `${pad}  ${line}`))].join('\n');
}
