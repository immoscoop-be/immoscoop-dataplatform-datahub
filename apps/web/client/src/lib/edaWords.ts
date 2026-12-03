import {
  anyValueOf,
  headOf,
  roleDate,
  type CategoriesResult,
  type DateRangeResult,
  type DigResult,
  type DisguisedResult,
  type DistributionResult,
  type EdaField,
  type EdaResource,
  type EdaView,
  type GrainResult,
  type ImpossibleResult,
  type ImpossibleRule,
  type ImpossibleWhere,
  type LinkGroup,
  type ManyToManyResult,
  type NullsResult,
  type ProbeKey,
  type ProbeView,
  type RelationshipsResult,
  type ResultView,
  type RowCondition,
  type Segment,
  type SegmentFilter,
  type Selection,
  type VolumeResult,
} from '@datahub/contracts/eda';
import type { Language } from '@datahub/contracts/messages';
import { t } from '@datahub/ui/foundations/texts.svelte.js';
import { day } from '@datahub/ui/foundations/when.js';
import { conditionOfValue, sharesOf, splitAt, strongestIn, strongestOf } from './dig.js';
import { isoWeek, number, percent, periodDay, RULE_TEXTS, stillMissing } from './eda.js';
import { roleWords } from './typeFields.js';

/**
 * The sentences of the results of the EDA-Probes (FR-ED-07 to FR-ED-10): the conclusion on top of a result, the
 * sentence of a block per field, and the line of a card, each with the key numbers in it. A sentence is said in parts,
 * the first one the lead, drawn in bold; field names go in as names, never translated (NFR-LOC-03).
 */

/** A part of a sentence: its key, the words and numbers in it, and the names. */
export interface Said {
  key: string;
  values?: Readonly<Record<string, string | number>>;
  names?: Readonly<Record<string, string>>;
  /** Said in the colour of a state that calls for action, such as a Key Field a needed EDA-Probe still misses. */
  warn?: boolean;
  /** Said before the lead, never as it: the lead is the first part that is not plain. */
  plain?: boolean;
}

/** The fields of a list in one name, such as `week_start, lead_source`. */
const listed = (fields: readonly string[]) => fields.join(', ');

/** The unit of a result as a word: a day, or a week from a Monday. */
const unitWord = (unit: VolumeResult['unit']) => t(unit === 'week' ? 'eda.volume.unit.week' : 'eda.volume.unit.day');

// The grain holds (FR-ED-07)

export function grainConclusion(result: GrainResult, grain: readonly string[]): Said[] {
  const parts: Said[] = [];
  if (result.onMoreThanOne === 0 && result.emptyGrain === 0) {
    parts.push({ key: 'eda.grain.holds', names: { grain: listed(grain) } });
    parts.push({ key: 'eda.grain.holds.rest', values: { rows: result.rows, values: result.values } });
    return parts;
  }
  if (result.onMoreThanOne > 0) {
    parts.push({ key: 'eda.grain.twice', values: { count: result.onMoreThanOne } });
    parts.push({ key: 'eda.grain.twice.rest', values: { covered: result.rowsCovered, rows: result.rows } });
  }
  if (result.emptyGrain > 0) parts.push({ key: 'eda.grain.empty', values: { count: result.emptyGrain } });
  return parts;
}

function grainCard(result: GrainResult, grain: readonly string[]): Said[] {
  if (result.onMoreThanOne === 0 && result.emptyGrain === 0) {
    return [
      { key: 'eda.card.grain.holds', names: { grain: listed(grain) } },
      { key: 'eda.card.grain.holds.rest', values: { rows: result.rows } },
    ];
  }
  return result.onMoreThanOne > 0
    ? [
        { key: 'eda.grain.twice', values: { count: result.onMoreThanOne } },
        { key: 'eda.card.grain.twice.rest', values: { covered: result.rowsCovered, rows: result.rows } },
      ]
    : [{ key: 'eda.grain.empty', values: { count: result.emptyGrain } }];
}

// Nulls per Key Field (FR-ED-08)

/** Why Data Hub reads a field as it does (DEC-ED-22): always filled, no role needs it, or its role needs it. */
export function nullsWhy(result: NullsResult, role: string | null): Said {
  if (result.empty === 0) return { key: 'eda.nulls.why.filled' };
  return role ? { key: 'eda.nulls.why.role', values: { role } } : { key: 'eda.nulls.why.free' };
}

export function nullsConclusion(results: readonly ResultView[], language: Language, roleOf: (result: ResultView) => string | null): Said[] {
  const data = (result: ResultView) => result.data as NullsResult;
  const parts: Said[] = [];
  const looks = results.filter((result) => result.reading === 'look' && data(result).empty > 0);
  const judged = results.filter((result) => result.reading !== 'look' && data(result).empty > 0);
  const filled = results.filter((result) => data(result).empty === 0).map((result) => result.subject);
  for (const result of looks) {
    parts.push({ key: 'eda.nulls.role', values: { count: data(result).empty, role: roleOf(result) ?? '' }, names: { field: result.subject } });
  }
  for (const result of judged) {
    parts.push({ key: 'eda.nulls.some', values: { share: percent(data(result).empty, data(result).rows, language) }, names: { field: result.subject } });
  }
  if (filled.length > 0 && parts.length === 0) {
    parts.push({ key: 'eda.nulls.allFilled' }, { key: 'eda.nulls.allFilled.rest', values: { count: filled.length, rows: data(results[0] as ResultView).rows } });
  } else if (filled.length > 0) {
    parts.push({ key: 'eda.nulls.alwaysFilled', values: { count: filled.length }, names: { fields: listed(filled) } });
  }
  return parts;
}

function nullsCard(probe: ProbeView, language: Language): Said[] {
  const results = probe.lastRun?.results ?? [];
  const empty = results.filter((result) => (result.data as NullsResult).empty > 0);
  const worst = [...empty].sort((a, b) => (b.data as NullsResult).empty / (b.data as NullsResult).rows - (a.data as NullsResult).empty / (a.data as NullsResult).rows)[0];
  const parts: Said[] = worst
    ? [
        { key: 'eda.card.nulls.some', values: { count: empty.length } },
        { key: 'eda.card.nulls.worst', values: { share: percent((worst.data as NullsResult).empty, (worst.data as NullsResult).rows, language) }, names: { field: worst.subject } },
      ]
    : [{ key: 'eda.card.nulls.none' }, { key: 'eda.card.nulls.none.rest', values: { count: results.length } }];
  return parts;
}

// Disguised nulls (DEC-ED-35)

/** A value that says nothing: null for no value at all, else the value as eda found it. */
export interface SaidNothing {
  value: string | null;
  rows: number;
}

/** What says nothing in a field, as its row shows it: no value at all first, then the values found, the most first. */
export function saidNothingOf(result: DisguisedResult): SaidNothing[] {
  return [...(result.nulls > 0 ? [{ value: null, rows: result.nulls }] : []), ...result.found.filter((one) => one.rows > 0)];
}

/** Whether a value that says nothing is named in words, rather than shown as it is: no value, the empty text, only spaces. */
export const isWordOf = (value: string | null): boolean => value === null || value.trim() === '';

/** How a value that says nothing is named: no value, the empty text and only spaces in words; any other as it is, quoted in a sentence. */
export function nothingName(value: string | null, quoted = false): string {
  if (value === null) return t('eda.disguised.null');
  if (value === '') return t('eda.disguised.emptyText');
  if (value.trim() === '') return t('eda.disguised.spaces');
  return quoted ? `"${value}"` : value;
}

/** What says nothing the most in a field, named; null when every row says something. */
function mostOf(result: DisguisedResult): string | null {
  const most = [...saidNothingOf(result)].sort((a, b) => b.rows - a.rows)[0];
  return most ? nothingName(most.value, true) : null;
}

/** Why Data Hub reads a field as it does, as Nulls per Key Field (DEC-ED-22): every row says something, no role needs it, or its role needs it. */
export function disguisedWhy(result: DisguisedResult, role: string | null): Said {
  if (result.saysNothing === 0) return { key: 'eda.disguised.why.none' };
  return role ? { key: 'eda.disguised.why.role', values: { role } } : { key: 'eda.nulls.why.free' };
}

export function disguisedConclusion(results: readonly ResultView[], language: Language, roleOf: (result: ResultView) => string | null): Said[] {
  const data = (result: ResultView) => result.data as DisguisedResult;
  const parts: Said[] = [];
  const looks = results.filter((result) => result.reading === 'look' && data(result).saysNothing > 0);
  const judged = results.filter((result) => result.reading !== 'look' && data(result).saysNothing > 0);
  const saying = results.filter((result) => data(result).saysNothing === 0).map((result) => result.subject);
  for (const result of looks) {
    parts.push({ key: 'eda.disguised.role', values: { count: data(result).saysNothing, role: roleOf(result) ?? '' }, names: { field: result.subject } });
  }
  for (const result of judged) {
    parts.push({ key: 'eda.disguised.some', values: { share: percent(data(result).saysNothing, data(result).rows, language), most: mostOf(data(result)) ?? '' }, names: { field: result.subject } });
  }
  if (saying.length > 0 && parts.length === 0) {
    parts.push({ key: 'eda.disguised.allSay' }, { key: 'eda.disguised.allSay.rest', values: { count: saying.length, rows: data(results[0] as ResultView).rows } });
  } else if (saying.length > 0) {
    parts.push({ key: 'eda.disguised.alwaysSays', values: { count: saying.length }, names: { fields: listed(saying) } });
  }
  return parts;
}

function disguisedCard(probe: ProbeView, language: Language): Said[] {
  const results = probe.lastRun?.results ?? [];
  const share = (result: ResultView) => (result.data as DisguisedResult).saysNothing / Math.max((result.data as DisguisedResult).rows, 1);
  const some = results.filter((result) => (result.data as DisguisedResult).saysNothing > 0);
  const worst = [...some].sort((a, b) => share(b) - share(a))[0];
  return worst
    ? [
        { key: 'eda.card.disguised.some', values: { count: some.length } },
        { key: 'eda.card.disguised.worst', values: { share: percent((worst.data as DisguisedResult).saysNothing, (worst.data as DisguisedResult).rows, language) }, names: { field: worst.subject } },
      ]
    : [{ key: 'eda.card.disguised.none' }, { key: 'eda.card.disguised.none.rest', values: { count: results.length } }];
}

// Volume over time, with empty periods (FR-ED-09)

/** The average of the smallest block a result gives, of the sum where it has a measure, else of the rows. */
function averageOf(result: VolumeResult): { average: number; unit: string } | null {
  const smallest = [...result.units].sort((a, b) => a.days - b.days)[0];
  return smallest ? { average: smallest.average, unit: unitWord(result.unit) } : null;
}

export function volumeSentence(result: VolumeResult, language: Language): Said[] {
  const parts: Said[] = [];
  const average = averageOf(result);
  const first = result.periods[0]?.start;
  const last = result.periods.at(-1)?.start;
  if (result.empty.length > 0) {
    const day = periodDay(result.empty[0] as string, language);
    parts.push(result.empty.length === 1 ? { key: 'eda.volume.empty.one', values: { day } } : { key: 'eda.volume.empty.many', values: { count: result.empty.length, day } });
    if (average) parts.push({ key: 'eda.volume.empty.rest', values: { average: number(average.average, language), unit: average.unit } });
  } else {
    parts.push({ key: 'eda.volume.none' });
    if (first && last && average) {
      parts.push({ key: 'eda.volume.none.rest', values: { first: periodDay(first, language), last: periodDay(last, language), average: number(average.average, language), unit: average.unit } });
    }
  }
  const smallest = [...result.units].sort((a, b) => a.days - b.days)[0];
  if (smallest && smallest.lowest.value < smallest.average * 0.75) {
    parts.push({ key: 'eda.volume.dip', values: { lowest: number(smallest.lowest.value, language), day: periodDay(smallest.lowest.start, language) } });
  }
  return parts;
}

export function volumeConclusion(results: readonly ResultView[], language: Language): Said[] {
  const only = results[0];
  if (results.length === 1 && only) return volumeSentence(only.data as VolumeResult, language);
  const empties = results.reduce((sum, result) => sum + (result.data as VolumeResult).empty.length, 0);
  const dates = results.map((result) => result.subject);
  if (empties === 0) return [{ key: 'eda.volume.summary.none' }, { key: 'eda.volume.summary.dates', names: { fields: listed(dates) } }];
  // Per date, so that a date without any empty period is not taken for one that has them.
  const some = results.filter((result) => (result.data as VolumeResult).empty.length > 0);
  const none = results.filter((result) => (result.data as VolumeResult).empty.length === 0).map((result) => result.subject);
  return [
    { key: 'eda.volume.summary.some', values: { count: empties } },
    ...some.map((result, index): Said => ({ key: index === 0 ? 'eda.volume.summary.by' : 'eda.volume.summary.byMore', values: { count: (result.data as VolumeResult).empty.length }, names: { field: result.subject } })),
    none.length > 0 ? { key: 'eda.volume.summary.without', values: { count: none.length }, names: { fields: listed(none) } } : { key: 'eda.volume.summary.end' },
  ];
}

function volumeCard(probe: ProbeView, language: Language): Said[] {
  const results = (probe.lastRun?.results ?? []).map((result) => result.data as VolumeResult);
  const empties = results.reduce((sum, result) => sum + result.empty.length, 0);
  const first = results[0]?.periods[0]?.start;
  const last = results[0]?.periods.at(-1)?.start;
  const span: Said[] = first && last ? [{ key: 'eda.card.volume.span', values: { first: periodDay(first, language), last: periodDay(last, language) } }] : [];
  return [empties > 0 ? { key: 'eda.card.volume.some', values: { count: empties } } : { key: 'eda.card.volume.none' }, ...span];
}

// Distribution of numbers (FR-ED-10)

/** The shape of a distribution, from how far its mean lies from its median. */
export function shapeOf(result: Pick<DistributionResult, 'mean' | 'median'>): 'right' | 'left' | 'even' {
  const gap = result.mean - result.median;
  const scale = Math.max(Math.abs(result.median), Math.abs(result.mean), 1e-9);
  if (gap / scale > 0.15) return 'right';
  if (gap / scale < -0.15) return 'left';
  return 'even';
}

export function distributionSentence(result: DistributionResult, language: Language): Said[] {
  const shape = shapeOf(result);
  const base = Math.abs(result.median) > 1e-9 ? Math.abs(result.median) : 1;
  const apart = `${Math.round((Math.abs(result.mean - result.median) / base) * 100)}%`;
  const values = {
    median: number(result.median, language),
    mean: number(result.mean, language),
    apart,
    tail: percent(result.tail, result.rows, language),
    tailFrom: number(result.tailFrom, language),
    high: number(result.high, language),
    low: number(result.low, language),
  };
  return [
    { key: 'eda.distribution.half', values },
    { key: shape === 'right' ? 'eda.distribution.right' : shape === 'left' ? 'eda.distribution.left' : 'eda.distribution.even', values },
  ];
}

/** Whether a result of Distribution of numbers is that of a segment (DEC-ED-70). */
const isSegment = (result: ResultView): boolean => (result.data as DistributionResult).segment !== undefined;

/**
 * The conclusion over the rows of Distribution of numbers: the shape of its one number, or how many numbers it read;
 * then, with segments, the one that differs most from all rows (DEC-ED-73), such as "Its segments differ: half of the
 * rows where lead_channel is partner have up to 56, against 25 on all rows; 71% of the tail of lead_count lies there."
 */
export function distributionConclusion(results: readonly ResultView[], language: Language): Said[] {
  const fields = results.filter((result) => !isSegment(result));
  const only = fields[0];
  const base: Said[] =
    fields.length !== 1 || !only
      ? [{ key: 'eda.distribution.several', values: { count: fields.length } }, { key: 'eda.distribution.several.rest' }]
      : (() => {
          const result = only.data as DistributionResult;
          const shape = shapeOf(result);
          const values = { median: number(result.median, language), mean: number(result.mean, language) };
          return shape === 'even'
            ? [{ key: 'eda.distribution.shape.even' }, { key: 'eda.distribution.shape.even.rest', values }]
            : [{ key: shape === 'right' ? 'eda.distribution.shape.right' : 'eda.distribution.shape.left' }, { key: 'eda.distribution.shape.rest', values }];
        })();
  const differing = results
    .flatMap((result) => {
      const data = result.data as DistributionResult;
      const all = data.segment ? (fields.find((one) => one.subject === data.segment?.field)?.data as DistributionResult | undefined) : undefined;
      if (!data.segment || !all || data.rows === 0 || closeToAll(data, all)) return [];
      return [{ data, all, apart: Math.abs(data.median - all.median) / Math.max(Math.abs(all.median), Math.abs(data.median), 1e-9) }];
    })
    .sort((one, other) => other.apart - one.apart)[0];
  if (!differing) return base;
  const { data, all } = differing;
  const values = { median: number(data.median, language), all: number(all.median, language), filter: data.segment ? filterSaid(data.segment.filter, language) : '' };
  return [
    ...base,
    { key: 'eda.distribution.segments.differ', values },
    ...(all.tail > 0 ? [{ key: 'eda.distribution.segments.tail', values: { tail: percent(data.tail, all.tail, language) }, names: { field: data.segment?.field ?? '' } }] : [{ key: 'eda.distribution.segments.end' }]),
  ];
}

function distributionCard(probe: ProbeView, language: Language): Said[] {
  const results = (probe.lastRun?.results ?? []).filter((result) => !isSegment(result));
  const only = results[0];
  if (results.length === 1 && only) {
    const result = only.data as DistributionResult;
    return [{ key: 'eda.card.distribution', values: { median: number(result.median, language), mean: number(result.mean, language) } }, { key: 'eda.card.distribution.of', names: { field: only.subject } }];
  }
  return [{ key: 'eda.distribution.several', values: { count: results.length } }];
}

// Distribution of categories (FR-ED-17)

/**
 * Where the weight of a text lies (DEC-ED-33), by the rule Claude names it by too (`headOf`): the fewest of its heaviest
 * values that together bring three quarters of the weight of its filled values, and their share of the whole field;
 * spread when its 10 heaviest do not, and then those 10 with their share.
 */
export function topOf(result: CategoriesResult): { count: number; share: number; spread: boolean } {
  const head = headOf(result);
  return head ? { ...head, spread: false } : { count: result.top.length, share: result.top.reduce((sum, one) => sum + one.share, 0), spread: true };
}

/** The sentences of where the weight lies, for a block of its own and with the name of its field before it. */
const LEADS = {
  none: { block: 'eda.categories.none', field: 'eda.categories.in.none' },
  one: { block: 'eda.categories.one', field: 'eda.categories.in.one' },
  two: { block: 'eda.categories.two', field: 'eda.categories.in.two' },
  few: { block: 'eda.categories.few', field: 'eda.categories.in.few' },
  spread: { block: 'eda.categories.spread', field: 'eda.categories.in.spread' },
} as const;

/**
 * Where the weight of a text lies, in one sentence: on one value, on two named, on a few of its values, or spread; the
 * values go in as names (NFR-LOC-03), as does the number it is weighed by.
 */
export function categoriesLead(result: CategoriesResult, language: Language, field?: string): Said {
  const top = topOf(result);
  const heaviest = result.top[0];
  const by = { by: result.weighedBy === null ? 'rows' : 'sum', share: percent(top.share, 1, language), count: top.count, values: result.values };
  const names = { weighed: result.weighedBy ?? '', ...(field === undefined ? {} : { field }) };
  const key = (lead: keyof typeof LEADS) => (field === undefined ? LEADS[lead].block : LEADS[lead].field);
  if (!heaviest || result.values === 0 || result.total - result.empty.weight <= 0) return { key: key('none'), names };
  if (top.spread) return { key: key('spread'), values: by, names };
  if (top.count === 1) return { key: key('one'), values: { ...by, share: percent(heaviest.share, 1, language) }, names: { ...names, value: heaviest.value } };
  const second = result.top[1];
  if (top.count === 2 && second) return { key: key('two'), values: by, names: { ...names, first: heaviest.value, second: second.value } };
  return { key: key('few'), values: by, names };
}

/** The sentence of a block of Distribution of categories: where the weight lies, the values that bring almost nothing, and the empty ones. */
export function categoriesSentence(result: CategoriesResult, language: Language): Said[] {
  const parts: Said[] = [categoriesLead(result, language)];
  if (result.values === 0) return parts;
  if (result.small > 0) parts.push({ key: 'eda.categories.small', values: { count: result.small } });
  if (result.empty.share > 0) {
    parts.push({ key: 'eda.categories.emptyShare', values: { share: percent(result.empty.share, 1, language), by: result.weighedBy === null ? 'rows' : 'sum' }, names: { weighed: result.weighedBy ?? '' } });
  }
  return parts;
}

/** The conclusion of Distribution of categories: the sentence of its one field, or where the weight lies in each, three at most. */
export function categoriesConclusion(results: readonly ResultView[], language: Language): Said[] {
  const only = results[0];
  if (results.length === 1 && only) return categoriesSentence(only.data as CategoriesResult, language);
  const said = results.slice(0, 3).map((result) => categoriesLead(result.data as CategoriesResult, language, result.subject));
  return results.length > 3 ? [...said, { key: 'eda.categories.more', values: { count: results.length - 3 } }] : said;
}

function categoriesCard(probe: ProbeView, language: Language): Said[] {
  const results = probe.lastRun?.results ?? [];
  const first = results[0];
  if (!first) return [];
  const lead = categoriesLead(first.data as CategoriesResult, language, first.subject);
  return results.length > 1 ? [lead, { key: 'eda.card.categories.more', values: { count: results.length - 1 } }] : [lead];
}

// Date range (FR-ED-18)

/** A day of a date as the app writes it, such as "16 Nov", or "4 Jan 2021" in another year. */
export const dayOfDate = (date: string, language: Language): string => day(`${date.slice(0, 10)}T12:00:00Z`, language);

/** A day of a date without its year, such as "16 Nov", beside the name of its week. */
export const dayOfMonth = (date: string, language: Language): string =>
  new Intl.DateTimeFormat(language === 'nl' ? 'nl-BE' : 'en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${date.slice(0, 10)}T00:00:00Z`));

/** A period by its name, as Claude names it: a week by its number in ISO 8601, "week 47 of 2026"; a day as the app writes it. */
export function periodName(unit: DateRangeResult['unit'], date: string, language: Language): string {
  if (unit === 'day') return dayOfDate(date, language);
  const { week, year } = isoWeek(date);
  return t('eda.dateRange.week', { week, year: String(year) });
}

/** A week by its number and its Monday, such as "week 44, 26 Oct"; a day as the app writes it. */
export function periodOn(unit: DateRangeResult['unit'], date: string, language: Language): string {
  return unit === 'day' ? dayOfDate(date, language) : t('eda.dateRange.weekOn', { week: isoWeek(date).week, day: dayOfMonth(isoWeek(date).monday, language) });
}

/** A number of periods in words, such as "3 weeks" or "1 day". */
export const periodsOf = (unit: DateRangeResult['unit'], count: number): string => t('eda.dateRange.periods', { unit, count });

/** The current period, and the one before it, in words: this week and last week, or today and yesterday. */
const NOW_WORDS = { week: 'eda.dateRange.now.week', day: 'eda.dateRange.now.day' } as const;
const BEFORE_WORDS = { week: 'eda.dateRange.before.week', day: 'eda.dateRange.before.day' } as const;
const AFTER_WORDS = { week: 'eda.dateRange.after.week', day: 'eda.dateRange.after.day' } as const;
export const nowWord = (unit: DateRangeResult['unit']): string => t(NOW_WORDS[unit]);

/** Whether a date is up to date (DEC-ED-34): its last value is in the current period or the one before. */
export function isUpToDate(result: Pick<DateRangeResult, 'last' | 'behind'>): boolean {
  return result.last !== null && result.behind <= 1;
}

/** Whether the last value of a date lies after the current period, a date in the future: left to Impossible values. */
export function isAfter(result: Pick<DateRangeResult, 'unit' | 'last' | 'current'>): boolean {
  if (result.last === null) return false;
  const last = result.unit === 'week' ? isoWeek(result.last).monday : result.last.slice(0, 10);
  return last > result.current.slice(0, 10);
}

/** Where the last value of a date that is up to date lies: this week or last week, today or yesterday, or after it. */
export function sinceWord(result: Pick<DateRangeResult, 'unit' | 'behind' | 'last' | 'current'>): string {
  if (isAfter(result)) return t(AFTER_WORDS[result.unit]);
  return t(result.behind === 0 ? NOW_WORDS[result.unit] : BEFORE_WORDS[result.unit]);
}

/** From the first to the last value of a date that is up to date, the lead of its sentence and of its card. */
function spanOf(result: DateRangeResult & { first: string; last: string }, language: Language): Said {
  return { key: isAfter(result) ? 'eda.dateRange.span.future' : 'eda.dateRange.span', values: { first: periodName(result.unit, result.first, language), last: periodName(result.unit, result.last, language), since: sinceWord(result) } };
}

/**
 * The sentence of a date of Date range (DEC-ED-34): from its first to its last value, up to date; or how far its last
 * lies behind; and how much lies before the Reliable Since of the Resource Card.
 */
export function dateRangeSentence(result: DateRangeResult, language: Language, field: string): Said[] {
  if (result.first === null || result.last === null) return [{ key: 'eda.dateRange.noValue', names: { field } }];
  const ranged = { ...result, first: result.first, last: result.last };
  const periods = periodsOf(result.unit, result.periods);
  const parts: Said[] = isUpToDate(result)
    ? [spanOf(ranged, language), { key: isAfter(result) ? 'eda.dateRange.span.after' : 'eda.dateRange.span.rest', values: { periods } }]
    : [
        { key: 'eda.dateRange.behind', values: { unit: result.unit, last: periodOn(result.unit, result.last, language), behind: periodsOf(result.unit, result.behind) } },
        { key: 'eda.dateRange.behind.rest', values: { first: periodName(result.unit, result.first, language), periods } },
      ];
  const before = result.beforeReliable ?? 0;
  if (result.reliableSince !== null && before > 0) {
    const values = { count: before, periods: periodsOf(result.unit, before), day: dayOfDate(result.reliableSince, language) };
    parts.push(before >= result.periods ? { key: 'eda.dateRange.reliable.all', values } : { key: 'eda.dateRange.reliable', values });
  }
  return parts;
}

/** The conclusion of Date range: the sentence of its one date, or which of its dates are not up to date. */
export function dateRangeConclusion(results: readonly ResultView[], language: Language): Said[] {
  const only = results[0];
  if (results.length === 1 && only) return dateRangeSentence(only.data as DateRangeResult, language, only.subject);
  const late = results.filter((result) => !isUpToDate(result.data as DateRangeResult)).map((result) => result.subject);
  return late.length > 0
    ? [{ key: 'eda.dateRange.summary.late', values: { count: late.length } }, { key: 'eda.dateRange.summary.dates', names: { fields: listed(late) } }]
    : [{ key: 'eda.dateRange.summary.upToDate' }, { key: 'eda.dateRange.summary.dates', names: { fields: listed(results.map((result) => result.subject)) } }];
}

function dateRangeCard(probe: ProbeView, language: Language): Said[] {
  const results = probe.lastRun?.results ?? [];
  // The date that is not up to date says the most; else the first.
  const shown = results.find((result) => !isUpToDate(result.data as DateRangeResult)) ?? results[0];
  if (!shown) return [];
  const result = shown.data as DateRangeResult;
  if (result.first === null || result.last === null || !isUpToDate(result)) return dateRangeSentence(result, language, shown.subject).slice(0, 1);
  return [spanOf({ ...result, first: result.first, last: result.last }, language), { key: 'eda.card.dateRange.rest', values: { periods: periodsOf(result.unit, result.periods) } }];
}

// Impossible values (FR-ED-25)

/** A rule in words, with its day or its number, such as "Not before 4 Jan 2021" or "Not above 412"; its condition apart. */
export function ruleText(rule: ImpossibleRule, language: Language): string {
  const name = t(RULE_TEXTS[rule.kind]);
  if (rule.kind === 'notBefore') return `${name} ${dayOfDate(rule.day, language)}`;
  if (rule.kind === 'notBelow' || rule.kind === 'notAbove') return `${name} ${number(rule.number, language)}`;
  return name;
}

/** The value of a condition as a name: a day as it is written, a number, true or false. */
export const conditionName = (value: string | number | boolean): string => String(value);

/**
 * A rule in one sentence, as the window of a rule says how it reads (DEC-ED-49): "Not zero, unless lead_source is
 * partner."; the field and the value go in as names.
 */
export function ruleReads(rule: ImpossibleRule, language: Language): Said {
  const condition = rule.condition;
  return { key: 'eda.rule.reads', values: { rule: ruleText(rule, language), kind: condition?.kind ?? 'none' }, names: { field: condition?.field ?? '', value: condition ? conditionName(condition.value) : '' } };
}

/** A value that breaks a rule as a sentence names it: as it is, or the empty text and only spaces in words. */
export const breakingName = (value: string): string => (value.trim() === '' ? nothingName(value) : value);

/** The fields of a Resource, by which a sentence knows whether a date is counted per week. */
type Fields = readonly Pick<EdaField, 'name' | 'role'>[];

/** Whether a date of the Resource is counted per week: the period of an aggregate (DEC-ED-23). */
const isWeekly = (fields: Fields | undefined, name: string | null): boolean => name !== null && fields?.find((field) => field.name === name)?.role === 'period';

/** A month of a year in words, such as "September 2026". */
const monthOf = (date: string, language: Language): string =>
  new Intl.DateTimeFormat(language === 'nl' ? 'nl-BE' : 'en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${date.slice(0, 10)}T00:00:00Z`));

/**
 * The periods the rows that break a rule fall in, by the date of the time role of the Resource (TR-ED-15): "the week
 * of 7 Sep 2026", "weeks of September 2026", or "days from 2 Sep 2026 to 3 Oct 2026"; null without that date.
 */
export function periodsSaid(where: ImpossibleWhere, fields: Fields | undefined, language: Language): { text: string; one: boolean } | null {
  const { first, last } = where;
  if (!where.date || !first || !last) return null;
  const unit = isWeekly(fields, where.date) ? 'week' : 'day';
  if (first === last) return { text: t('eda.impossible.where.one', { unit, day: dayOfDate(first, language) }), one: unit === 'day' };
  if (first.slice(0, 7) === last.slice(0, 7)) return { text: t('eda.impossible.where.month', { unit, month: monthOf(first, language) }), one: false };
  return { text: t('eda.impossible.where.span', { unit, first: dayOfDate(first, language), last: dayOfDate(last, language) }), one: false };
}

/** The rule a field breaks on the most rows: what its conclusion and its question lead with. */
export function leadingRule(result: ImpossibleResult): ImpossibleResult['rules'][number] | undefined {
  return [...result.rules].filter((one) => one.broken > 0).sort((a, b) => b.broken - a.broken)[0];
}

/** Whether a value breaks a rule, its condition aside: to name with a rule only the values that break it. */
function breaksRule(rule: ImpossibleRule, value: string): boolean {
  const amount = Number(value);
  switch (rule.kind) {
    case 'monday':
      return new Date(`${value.slice(0, 10)}T00:00:00Z`).getUTCDay() !== 1;
    case 'notBefore':
      return value.slice(0, 10) < rule.day;
    case 'notNegative':
      return amount < 0;
    case 'notBelow':
      return amount < rule.number;
    case 'notAbove':
      return amount > rule.number;
    case 'notZero':
      return amount === 0;
    case 'wholeNumber':
      return !Number.isInteger(amount);
    default:
      return true;
  }
}

/**
 * The values that break a rule, at most three, the most first: for not in the future, the periods that start after the
 * day it ran, or else the values; for any other rule, the values that break it.
 */
function valuesBreaking(result: ImpossibleResult, rule: ImpossibleRule): string[] {
  if (rule.kind === 'notInFuture' && result.dates && result.dates.after > 0) return result.dates.periods.slice(-result.dates.after).map((period) => period.start).slice(0, 3);
  return result.breaking.filter((one) => breaksRule(rule, one.value)).map((one) => breakingName(one.value)).slice(0, 3);
}

/** How many values break a rule: the periods after today for not in the future, else the values named. */
const breakingCount = (result: ImpossibleResult, rule: ImpossibleRule): number =>
  rule.kind === 'notInFuture' && result.dates && result.dates.after > 0 ? result.dates.after : Math.max(1, valuesBreaking(result, rule).length);

/** What the rows that break a rule are, such as "below 0" or "not on a Monday"; not in the future and only these values lead in words of their own. */
const WHAT_TEXTS: Readonly<Record<ImpossibleRule['kind'], string>> = {
  notInFuture: 'eda.impossible.what.notInFuture',
  monday: 'eda.impossible.what.monday',
  notBefore: 'eda.impossible.what.notBefore',
  notNegative: 'eda.impossible.what.notNegative',
  notBelow: 'eda.impossible.what.notBelow',
  notAbove: 'eda.impossible.what.notAbove',
  notZero: 'eda.impossible.what.notZero',
  wholeNumber: 'eda.impossible.what.wholeNumber',
  onlyValues: 'eda.impossible.what.onlyValues',
  anyValue: 'eda.impossible.what.onlyValues',
};

/** A rule no row breaks, said by name: "Every week starts on a Monday.". Any value can be true is never broken nor kept. */
const KEPT_TEXTS: Readonly<Record<ImpossibleRule['kind'], string>> = {
  notInFuture: 'eda.impossible.kept.notInFuture',
  monday: 'eda.impossible.kept.monday',
  notBefore: 'eda.impossible.kept.notBefore',
  notNegative: 'eda.impossible.kept.notNegative',
  notBelow: 'eda.impossible.kept.notBelow',
  notAbove: 'eda.impossible.kept.notAbove',
  notZero: 'eda.impossible.kept.notZero',
  wholeNumber: 'eda.impossible.kept.wholeNumber',
  onlyValues: 'eda.impossible.kept.onlyValues',
  anyValue: 'eda.impossible.anyValue',
};

/** What a rule a number or a day breaks says of its rows, such as "below 0" or "not on a Monday". */
const whatOf = (rule: ImpossibleRule, language: Language): string =>
  t(WHAT_TEXTS[rule.kind], { day: rule.kind === 'notBefore' ? dayOfDate(rule.day, language) : '', number: rule.kind === 'notBelow' || rule.kind === 'notAbove' ? number(rule.number, language) : '' });

/**
 * Where the rows that break a rule lie, after what precedes it with a colon or a comma: the value another Key Field
 * holds on all of them, and the periods they fall in (TR-ED-15).
 */
function whereParts(result: ImpossibleResult, fields: Fields | undefined, language: Language, colon: boolean): Said[] {
  const where = result.where;
  if (!where) return [];
  const parts: Said[] = [];
  let after = colon ? 'colon' : 'comma';
  if (where.shared.length > 0) {
    parts.push({ key: 'eda.impossible.lies.all', values: { after }, names: { pairs: where.shared.map((one) => `${one.field} ${one.value}`).join(', ') } });
    after = 'comma';
  }
  const periods = periodsSaid(where, fields, language);
  if (periods) parts.push({ key: 'eda.impossible.lies.when', values: { after, one: periods.one ? 'day' : 'other', periods: periods.text } });
  return parts;
}

/** The lead of a field whose rows break a rule, and what it names: the rows, the values and where they lie. */
function brokenLead(result: ImpossibleResult, one: ImpossibleResult['rules'][number], fields: Fields | undefined, language: Language): Said[] {
  const { rule, broken } = one;
  const values = valuesBreaking(result, rule);
  const unit = result.dates?.unit ?? 'day';
  if (rule.kind === 'notInFuture') {
    return [
      { key: 'eda.impossible.lead.notInFuture', values: { unit, count: breakingCount(result, rule) } },
      { key: 'eda.impossible.lead.values', values: { count: broken }, names: { values: values.join(', ') } },
      ...whereParts(result, fields, language, false),
    ];
  }
  if (rule.kind === 'onlyValues') {
    const [only] = values;
    return values.length === 1 && only !== undefined
      ? [{ key: 'eda.impossible.lead.onlyValues.one', values: { count: broken }, names: { value: only } }, { key: 'eda.impossible.lead.notOne' }, ...whereParts(result, fields, language, true)]
      : [{ key: 'eda.impossible.lead.onlyValues', values: { count: broken } }, { key: 'eda.impossible.lead.list', names: { values: values.join(', ') } }, ...whereParts(result, fields, language, false)];
  }
  return [
    { key: 'eda.impossible.lead.rows', values: { count: broken, what: whatOf(rule, language) } },
    ...(values.length > 0 ? [{ key: 'eda.impossible.lead.list', names: { values: values.join(', ') } }] : []),
    ...whereParts(result, fields, language, false),
  ];
}

/** A rule no row breaks, in a sentence of its own, such as "Every week starts on a Monday."; with its condition by name. */
function keptSaid(rule: ImpossibleRule, result: ImpossibleResult, language: Language): Said {
  const condition = rule.condition;
  if (condition) {
    return { key: 'eda.impossible.kept.rule', values: { rule: ruleText(rule, language), kind: condition.kind }, names: { field: condition.field, value: conditionName(condition.value) } };
  }
  const counts = result.role === 'addsUp' || result.role === 'uniqueCount' || result.role === 'measure' ? 'yes' : 'no';
  return {
    key: KEPT_TEXTS[rule.kind],
    values: {
      unit: result.dates?.unit ?? 'day',
      counts,
      day: rule.kind === 'notBefore' ? dayOfDate(rule.day, language) : '',
      number: rule.kind === 'notBelow' || rule.kind === 'notAbove' ? number(rule.number, language) : '',
    },
  };
}

/**
 * The sentence of a field of Impossible values, as the prototype words it: the rule broken on the most rows, with the
 * values that break it, how many rows and where they lie; the other rules broken, with their rows; and each rule no
 * row breaks by name, such as "Every week starts on a Monday.". A field where no row breaks a rule leads with its
 * rules kept, a number with its lowest and highest, and without a highest of its own that only the Owner can say
 * whether its highest can be (DEC-ED-28).
 */
export function impossibleSentence(result: ImpossibleResult, language: Language, fields?: Fields): Said[] {
  // Any value can be true: its result says only that no rule limits it (DEC-ED-57).
  if (isFree(result)) return [{ key: 'eda.impossible.anyValue' }];
  const lead = leadingRule(result);
  const kept = result.rules.filter((one) => one.broken === 0).map((one) => keptSaid(one.rule, result, language));
  if (lead) {
    return [
      ...brokenLead(result, lead, fields, language),
      { key: 'eda.impossible.end' },
      ...result.rules
        .filter((one) => one.broken > 0 && one !== lead)
        .map((one): Said => ({ key: 'eda.impossible.rule.broken', values: { rule: ruleText(one.rule, language), count: one.broken } })),
      ...kept,
    ];
  }
  const parts: Said[] = kept.length > 0 ? [...kept] : [{ key: 'eda.impossible.none' }];
  const numbers = result.numbers;
  if (numbers && numbers.lowest !== null && numbers.highest !== null) {
    const highest = number(numbers.highest, language);
    parts.push({ key: 'eda.impossible.range', values: { lowest: number(numbers.lowest, language), highest } });
    if (!result.rules.some((one) => one.rule.kind === 'notAbove')) parts.push({ key: 'eda.impossible.notAbove', values: { highest } });
  }
  return parts;
}

/**
 * The question a field whose rows break a rule asks of who reads it, specific to what breaks: "A week that has not
 * begun yet. What is it?" or "tv is not one of its values. What is it?"; null where nothing breaks.
 */
export function impossibleAsk(result: ImpossibleResult, language: Language): Said | null {
  const lead = leadingRule(result);
  if (!lead) return null;
  const { rule } = lead;
  if (rule.kind === 'notInFuture') return { key: 'eda.impossible.ask.notInFuture', values: { unit: result.dates?.unit ?? 'day', count: breakingCount(result, rule) } };
  if (rule.kind === 'onlyValues') {
    const values = valuesBreaking(result, rule);
    const [only] = values;
    return values.length === 1 && only !== undefined ? { key: 'eda.impossible.ask.onlyValues.one', names: { value: only } } : { key: 'eda.impossible.ask.onlyValues' };
  }
  return { key: 'eda.impossible.ask.rows', values: { count: lead.broken, what: whatOf(rule, language) } };
}

/** Whether a result is of a field no rule limits: it holds Any value can be true (DEC-ED-57). */
export const isFree = (result: ImpossibleResult): boolean => anyValueOf(result.rules.map((one) => one.rule)) !== undefined;

/** What a field has that is impossible, in a few words with its name, as the conclusion of a run lists it. */
function impossibleIn(result: ResultView, language: Language): Said {
  const data = result.data as ImpossibleResult;
  const lead = leadingRule(data);
  if (!lead) return { key: 'eda.impossible.run.rows', values: { count: data.broken, what: '' }, names: { field: result.subject } };
  const { rule } = lead;
  if (rule.kind === 'notInFuture') return { key: 'eda.impossible.run.notInFuture', values: { unit: data.dates?.unit ?? 'day', count: breakingCount(data, rule) }, names: { field: result.subject } };
  if (rule.kind === 'onlyValues') {
    const values = valuesBreaking(data, rule);
    const [only] = values;
    return values.length === 1 && only !== undefined
      ? { key: 'eda.impossible.run.onlyValues.one', names: { value: only, field: result.subject } }
      : { key: 'eda.impossible.run.onlyValues', values: { count: values.length }, names: { field: result.subject } };
  }
  return { key: 'eda.impossible.run.rows', values: { count: lead.broken, what: whatOf(rule, language) }, names: { field: result.subject } };
}

/**
 * The conclusion over the fields of a run of Impossible values, as the prototype words it: "2 of its 3 fields have
 * impossible values: a week that has not begun yet in week_start, and tv in lead_channel. lead_count is as
 * expected."; the fields no rule limits named apart (DEC-ED-57).
 */
export function impossibleConclusion(results: readonly ResultView[], language: Language): Said[] {
  const data = (result: ResultView) => result.data as ImpossibleResult;
  const broken = results.filter((result) => data(result).broken > 0);
  const kept = results.filter((result) => data(result).broken === 0 && !isFree(data(result))).map((result) => result.subject);
  const free = results.filter((result) => isFree(data(result))).map((result) => result.subject);
  const freeSaid: Said[] = free.length > 0 ? [{ key: 'eda.impossible.run.free', values: { count: free.length }, names: { fields: listed(free) } }] : [];
  if (broken.length === 0) {
    return [{ key: 'eda.impossible.run.none' }, { key: 'eda.impossible.run.none.rest', values: { count: results.length, rows: data(results[0] as ResultView).rows } }, ...freeSaid];
  }
  return [
    { key: 'eda.impossible.run.some', values: { count: broken.length, total: results.length } },
    ...broken.flatMap((result, index): Said[] => [
      { key: 'eda.impossible.run.join', values: { at: index === 0 ? 'first' : index === broken.length - 1 ? 'last' : 'middle' } },
      impossibleIn(result, language),
    ]),
    { key: 'eda.impossible.end' },
    ...(kept.length > 0 ? [{ key: 'eda.impossible.run.kept', values: { count: kept.length }, names: { fields: listed(kept) } }] : []),
    ...freeSaid,
  ];
}

function impossibleCard(probe: ProbeView): Said[] {
  const results = probe.lastRun?.results ?? [];
  const broken = results.filter((result) => (result.data as ImpossibleResult).broken > 0);
  const worst = [...broken].sort((a, b) => (b.data as ImpossibleResult).broken - (a.data as ImpossibleResult).broken)[0];
  return worst
    ? [
        { key: 'eda.card.impossible.some', values: { count: broken.length } },
        { key: 'eda.card.impossible.worst', values: { count: (worst.data as ImpossibleResult).broken }, names: { field: worst.subject } },
      ]
    : [{ key: 'eda.card.impossible.none' }, { key: 'eda.card.impossible.none.rest', values: { count: results.length } }];
}

// Relationships hold (FR-ED-26)

/**
 * A relationship in a sentence (FR-ED-26, DEC-ED-53): first what calls for a look, the values that find no row on the
 * other side or two, else that every value finds exactly one; then the rows never pointed at, for the Owner to judge.
 * Drawn as a one to one, it says first that it is recorded as a many to one (DEC-ED-62, DEC-ED-64). Its sides are named
 * by the Display Names of the Resource and the list: the side whose weight is drawn, and the other.
 */
export function relationSentence(data: RelationshipsResult, resource: string, language: Language): Said[] {
  const right = data.weight === 'right';
  const other = right ? resource : data.list.displayName;
  const rows = right ? data.right.rows : data.left.rows;
  const total = right ? data.left.values : data.right.values;
  const said: Said[] = [];
  // A many to many doubles rows by what it is: its sentence says how far, never that a join doubles nothing.
  const many = data.kind === 'manyToMany' ? data.many : null;
  if (data.kind === 'manyToOne' && data.drawn === 'oneToOne') said.push({ key: 'eda.rel.drawn.oneToOne', values: { list: data.list.displayName, resource }, plain: true });
  const share = (part: number) => percent(part, rows, language);
  if (data.none.values > 0) {
    said.push({ key: 'eda.rel.none.lead', values: { count: data.none.values, other } }, { key: 'eda.rel.none.on', values: { count: data.none.rows, share: share(data.none.rows) } });
    if (data.twice.values > 0) said.push({ key: 'eda.rel.twice.also', values: { count: data.twice.values, rows: data.twice.rows } });
    else said.push({ key: many ? 'eda.rel.found.once.many' : 'eda.rel.found.once', values: { count: data.found } });
  } else if (data.twice.values > 0) {
    said.push({ key: 'eda.rel.twice.lead', values: { count: data.twice.values, other } }, { key: 'eda.rel.twice.on', values: { count: data.twice.rows, share: share(data.twice.rows) } });
  } else {
    said.push({ key: 'eda.rel.found.all', values: { other } }, { key: many ? 'eda.rel.found.all.rest.many' : 'eda.rel.found.all.rest', values: { count: data.found } });
  }
  if (many) said.push(...manySpread(many, data.list.displayName));
  said.push(data.never.values > 0 ? { key: 'eda.rel.never', values: { count: data.never.values, total, other } } : { key: 'eda.rel.never.none', values: { other } });
  return said;
}

/** How far a many to many spreads, from its groups: per entity of the left side, and per row of the list. */
function manySpread(many: ManyToManyResult, list: string): Said[] {
  const reach = (groups: readonly LinkGroup[]) => {
    const kept = groups.filter((group) => group.members > 0);
    return kept.length === 0 ? null : { from: Math.min(...kept.map((group) => group.from)), to: Math.max(...kept.map((group) => group.to)) };
  };
  const left = reach(many.left);
  const right = reach(many.right);
  const said: Said[] = [];
  if (left && many.entities.length > 0) said.push({ key: 'eda.rel.many.spread.left', values: { from: left.from, to: left.to, list }, names: { entity: many.entities.join(' · ') } });
  if (right) said.push({ key: 'eda.rel.many.spread.right', values: { from: right.from, to: right.to, list } });
  return said;
}

/** Whether a relationship holds: no value finds no row on the other side, nor two. */
const holds = (data: RelationshipsResult) => data.none.values === 0 && data.twice.values === 0;

/** What Relationships hold found over the fields of a run (DEC-UX-397): the fields whose values do not all find one row. */
function relationConclusion(results: readonly ResultView[], resource: string, language: Language): Said[] {
  const only = results.length === 1 ? results[0] : undefined;
  if (only) return relationSentence(only.data as RelationshipsResult, resource, language);
  const off = results.filter((result) => !holds(result.data as RelationshipsResult)).map((result) => result.subject);
  if (off.length === 0) return [{ key: 'eda.rel.run.all', values: { count: results.length } }, { key: 'eda.rel.run.all.rest' }];
  const kept = results.filter((result) => holds(result.data as RelationshipsResult)).map((result) => result.subject);
  return [
    { key: 'eda.rel.run.some', values: { count: off.length, total: results.length } },
    { key: 'eda.rel.run.which', names: { fields: listed(off) } },
    ...(kept.length > 0 ? [{ key: 'eda.rel.run.kept', values: { count: kept.length }, names: { fields: listed(kept) } }] : []),
  ];
}

/** Relationships hold on its card (DEC-UX-322): how many fields have values without their one row, the most rows first. */
function relationCard(probe: ProbeView): Said[] {
  const results = probe.lastRun?.results ?? [];
  const off = results.filter((result) => !holds(result.data as RelationshipsResult));
  const rowsOff = (result: ResultView) => (result.data as RelationshipsResult).none.rows + (result.data as RelationshipsResult).twice.rows;
  const worst = [...off].sort((a, b) => rowsOff(b) - rowsOff(a))[0];
  return worst
    ? [{ key: 'eda.card.rel.some', values: { count: off.length, total: results.length } }, { key: 'eda.card.rel.worst', values: { count: rowsOff(worst) }, names: { field: worst.subject } }]
    : [{ key: 'eda.card.rel.none' }, { key: 'eda.card.rel.none.rest', values: { count: results.length } }];
}

// A card (DEC-UX-322)

/** The result of the last run of an EDA-Probe on its card, in a sentence; and what a needed one still misses. */
export function cardSentence(probe: ProbeView, view: Pick<EdaView, 'resource'>, language: Language): Said[] {
  const results = probe.lastRun?.results ?? [];
  if (!probe.lastRun || results.length === 0) return [{ key: 'eda.card.notRun' }];
  const grain = view.resource.fields.filter((field) => field.grain).map((field) => field.name);
  const said = ((key: ProbeKey): Said[] => {
    switch (key) {
      case 'grainHolds':
        return grainCard((results.find((result) => result.subject === '') ?? results[0] as ResultView).data as GrainResult, grain);
      case 'nullsPerKeyField':
        return nullsCard(probe, language);
      case 'volumeOverTime':
        return volumeCard(probe, language);
      case 'distributionOfNumbers':
        return distributionCard(probe, language);
      case 'distributionOfCategories':
        return categoriesCard(probe, language);
      case 'dateRange':
        return dateRangeCard(probe, language);
      case 'disguisedNulls':
        return disguisedCard(probe, language);
      case 'impossibleValues':
        return impossibleCard(probe);
      case 'relationshipsHold':
        return relationCard(probe);
      default:
        return [];
    }
  })(probe.key);
  const missing = probe.needed ? stillMissing(probe) : [];
  return missing.length > 0 ? [...said, { key: 'eda.card.missing', names: { fields: listed(missing) }, warn: true }] : said;
}

// One result on Overview (DEC-UX-403)

/**
 * The result of an EDA-Probe on one subject in a sentence, as the detail of the EDA-Probe concludes it, for a line of
 * For you and what a field holds on Overview. Empty for an EDA-Probe Data Hub does not run.
 */
export function resultSaid(probe: ProbeKey, result: ResultView, view: Pick<EdaView, 'resource'>, language: Language): Said[] {
  const roleOf = (one: ResultView) => {
    const role = (one.data as NullsResult | DisguisedResult).role;
    return role ? roleWords(role) : null;
  };
  switch (probe) {
    case 'grainHolds':
      return grainConclusion(result.data as GrainResult, view.resource.fields.filter((field) => field.grain).map((field) => field.name));
    case 'nullsPerKeyField':
      // One field always filled says so by its name, not as "every field it is set on".
      return (result.data as NullsResult).empty === 0
        ? [{ key: 'eda.nulls.alwaysFilled', values: { count: 1 }, names: { fields: result.subject } }]
        : nullsConclusion([result], language, roleOf);
    case 'volumeOverTime':
      return volumeConclusion([result], language);
    case 'distributionOfNumbers':
      // A segment says where its middle lies (DEC-ED-71); without the result of its field on all rows, on its own.
      return isSegment(result) ? segmentSentence(result.data as DistributionResult, undefined, language) : distributionConclusion([result], language);
    case 'distributionOfCategories':
      return categoriesConclusion([result], language);
    case 'dateRange':
      return dateRangeConclusion([result], language);
    case 'disguisedNulls':
      return (result.data as DisguisedResult).saysNothing === 0
        ? [{ key: 'eda.disguised.alwaysSays', values: { count: 1 }, names: { fields: result.subject } }]
        : disguisedConclusion([result], language, roleOf);
    case 'impossibleValues':
      if (isFree(result.data as ImpossibleResult)) return [{ key: 'eda.impossible.anyValue.field', names: { field: result.subject } }];
      return (result.data as ImpossibleResult).broken === 0 ? [{ key: 'eda.impossible.keeps', names: { field: result.subject } }] : impossibleSentence(result.data as ImpossibleResult, language, view.resource.fields);
    case 'relationshipsHold':
      return relationSentence(result.data as RelationshipsResult, view.resource.displayName, language);
    default:
      return [];
  }
}

/**
 * The conclusion of the card of a result (DEC-UX-382): the result of an EDA-Probe on one subject in a sentence, as its
 * card says it under its body and the sheet of a reading repeats it (DEC-UX-388): the sentence of a field of its own,
 * without its name where the title of its row says it.
 */
export function cardConclusion(
  probe: ProbeKey,
  result: ResultView,
  resource: Pick<EdaResource, 'fields'> & Partial<Pick<EdaResource, 'displayName'>>,
  language: Language,
  /** For a segment of Distribution of numbers, the result of its field on all rows, which it is said against (DEC-ED-71). */
  all?: DistributionResult,
): Said[] {
  const roleOf = (one: ResultView) => {
    const role = (one.data as NullsResult | DisguisedResult).role;
    return role ? roleWords(role) : null;
  };
  switch (probe) {
    case 'grainHolds':
      return grainConclusion(result.data as GrainResult, resource.fields.filter((field) => field.grain).map((field) => field.name));
    case 'nullsPerKeyField':
      return (result.data as NullsResult).empty === 0 ? [{ key: 'eda.nulls.alwaysFilled', values: { count: 1 }, names: { fields: result.subject } }] : nullsConclusion([result], language, roleOf);
    case 'disguisedNulls':
      return (result.data as DisguisedResult).saysNothing === 0 ? [{ key: 'eda.disguised.alwaysSays', values: { count: 1 }, names: { fields: result.subject } }] : disguisedConclusion([result], language, roleOf);
    case 'volumeOverTime':
      return volumeSentence(result.data as VolumeResult, language);
    case 'distributionOfNumbers':
      return (result.data as DistributionResult).segment ? segmentSentence(result.data as DistributionResult, all, language) : distributionSentence(result.data as DistributionResult, language);
    case 'distributionOfCategories':
      return categoriesSentence(result.data as CategoriesResult, language);
    case 'dateRange':
      return dateRangeSentence(result.data as DateRangeResult, language, result.subject);
    case 'impossibleValues':
      return impossibleSentence(result.data as ImpossibleResult, language, resource.fields);
    case 'relationshipsHold':
      return relationSentence(result.data as RelationshipsResult, resource.displayName ?? '', language);
    default:
      return [];
  }
}

/**
 * The conclusion over all the fields of a run, as the line of the run says it (DEC-UX-397): the sentence of its one
 * field, or what its fields found together.
 */
export function runConclusion(probe: ProbeKey, results: readonly ResultView[], resource: Pick<EdaResource, 'fields'> & Partial<Pick<EdaResource, 'displayName'>>, language: Language): Said[] {
  const roleOf = (one: ResultView) => {
    const role = (one.data as NullsResult | DisguisedResult).role;
    return role ? roleWords(role) : null;
  };
  const first = results[0];
  if (!first) return [];
  switch (probe) {
    case 'grainHolds':
      return grainConclusion(first.data as GrainResult, resource.fields.filter((field) => field.grain).map((field) => field.name));
    case 'nullsPerKeyField':
      return nullsConclusion(results, language, roleOf);
    case 'volumeOverTime':
      return volumeConclusion(results, language);
    case 'distributionOfNumbers':
      return distributionConclusion(results, language);
    case 'distributionOfCategories':
      return categoriesConclusion(results, language);
    case 'dateRange':
      return dateRangeConclusion(results, language);
    case 'disguisedNulls':
      return disguisedConclusion(results, language, roleOf);
    case 'impossibleValues':
      return impossibleConclusion(results, language);
    case 'relationshipsHold':
      return relationConclusion(results, resource.displayName ?? '', language);
    default:
      return [];
  }
}

// The rows a run ran on (OP-ED-12)

/** A bound of a range in words: a day as the app writes it, a number as the language writes it, exactly, never rounded. */
const boundOf = (bound: string | number, language: Language): string =>
  typeof bound === 'number' ? new Intl.NumberFormat(language === 'nl' ? 'nl-BE' : 'en-GB', { maximumFractionDigits: 10 }).format(bound) : dayOfDate(bound, language);

/**
 * A condition on the rows in words, its field as a name: it is empty, it says nothing, it is a value, or it lies in a
 * range; null for a range without a bound.
 */
export function conditionSaid(condition: RowCondition, language: Language): Said | null {
  if (condition.kind === 'empty') return { key: 'eda.selection.empty', names: { field: condition.field } };
  if (condition.kind === 'saysNothing') return { key: 'eda.selection.saysNothing', names: { field: condition.field } };
  if (condition.kind === 'equals') return { key: 'eda.selection.equals', names: { field: condition.field, value: String(condition.value) } };
  if (condition.kind === 'hasValue') return { key: 'eda.selection.hasValue', names: { field: condition.field } };
  if (condition.kind === 'oneOf' || condition.kind === 'notOneOf') {
    const values = condition.values.map((value) => (typeof value === 'number' ? number(value, language) : String(value)));
    return { key: condition.kind === 'oneOf' ? 'eda.selection.oneOf' : 'eda.selection.notOneOf', values: { values: eitherOf(values, condition.kind === 'oneOf') }, names: { field: condition.field } };
  }
  const { from, before } = condition;
  const kind = typeof (from ?? before) === 'number' ? 'number' : 'date';
  if (from !== undefined && before !== undefined) return { key: 'eda.selection.range', values: { kind, from: boundOf(from, language), before: boundOf(before, language) }, names: { field: condition.field } };
  if (from !== undefined) return { key: 'eda.selection.from', values: { kind, from: boundOf(from, language) }, names: { field: condition.field } };
  if (before !== undefined) return { key: 'eda.selection.before', values: { kind, before: boundOf(before, language) }, names: { field: condition.field } };
  return null;
}

/** Values in a sentence, the last joined by or, or for none of by and: `a`, `a or b`, `a, b or c`. */
function eitherOf(values: readonly string[], or: boolean): string {
  const word = t(or ? 'eda.segment.or' : 'eda.segment.and');
  return values.length <= 1 ? (values[0] ?? '') : `${values.slice(0, -1).join(', ')} ${word} ${values.at(-1)}`;
}

// Segments of Distribution of numbers (FR-ED-27)

/** A bound of the range of a filter as its title says it: a day as the language writes it, a number with its digits. */
const filterBound = (value: string | number, language: Language): string => (typeof value === 'number' ? number(value, language) : /^\d{4}-\d{2}-\d{2}$/.test(value) ? periodDay(value, language) : value);

/**
 * The criteria of the filter of a segment, as the title of its row says them after the name of the field it is on
 * (DEC-ED-70): `is partner`, `is web or app`, `is not tv`, `is none of tv, app`, `from 5 Jan 2026, before 6 Apr 2026`,
 * `is empty`, `has a value`. The values stay as they are in the data.
 */
export function criteriaSaid(filter: SegmentFilter, language: Language): string {
  switch (filter.kind) {
    case 'oneOf':
      return t('eda.segment.oneOf', { values: eitherOf(filter.values, true) });
    case 'notOneOf':
      return filter.values.length === 1 ? t('eda.segment.notOne', { value: filter.values[0] ?? '' }) : t('eda.segment.noneOf', { values: filter.values.join(', ') });
    case 'range': {
      const from = filter.from === undefined ? null : filterBound(filter.from, language);
      const before = filter.before === undefined ? null : filterBound(filter.before, language);
      return from !== null && before !== null ? t('eda.segment.between', { from, before }) : from !== null ? t('eda.segment.from', { from }) : t('eda.segment.before', { before: before ?? '' });
    }
    case 'empty':
      return t('eda.segment.empty');
    case 'hasValue':
      return t('eda.segment.hasValue');
  }
}

/** The filter of a segment in one line, its field and its criteria: `lead_channel is partner`. */
export const filterSaid = (filter: SegmentFilter, language: Language): string => `${filter.field} ${criteriaSaid(filter, language)}`;

/** A segment in one line, as its row is titled: `lead_count · lead_channel is partner`. */
export const segmentSaid = (segment: Segment, language: Language): string => `${segment.field} · ${filterSaid(segment.filter, language)}`;

/** Whether the median of a segment lies close to that of all rows: within 15%, as a mean close to its median (shapeOf). */
export function closeToAll(segment: Pick<DistributionResult, 'median'>, all: Pick<DistributionResult, 'median'>): boolean {
  const scale = Math.max(Math.abs(all.median), Math.abs(segment.median), 1e-9);
  return Math.abs(segment.median - all.median) / scale <= 0.15;
}

/**
 * The sentence of the card of a segment (DEC-ED-71): where its middle lies against all rows, its own shape, and, where
 * it differs, how much of the rows and of the tail it holds. Such as: "Half of the rows where lead_channel is partner
 * have up to 56, against 25 on all rows; the mean is 98, 75% higher, as a few rows bring much: 28% of them are 120 or
 * more, up to 412. They are 12% of the rows, and 71% of the tail."
 */
export function segmentSentence(result: DistributionResult, all: DistributionResult | undefined, language: Language): Said[] {
  const filter = result.segment ? filterSaid(result.segment.filter, language) : '';
  const own = distributionSentence(result, language);
  const shape = own[1] ?? { key: 'eda.distribution.even' };
  if (!all) return [{ key: 'eda.distribution.segment.half', values: { median: number(result.median, language), filter } }, shape];
  const close = closeToAll(result, all);
  const values = { median: number(result.median, language), all: number(all.median, language), filter };
  const parts: Said[] = [{ key: close ? 'eda.distribution.segment.close' : 'eda.distribution.segment.against', values }, shape];
  if (!close) {
    const rows = percent(result.rows, all.rows, language);
    parts.push(all.tail > 0 ? { key: 'eda.distribution.segment.share', values: { rows, tail: percent(result.tail, all.tail, language) } } : { key: 'eda.distribution.segment.rows', values: { rows } });
  }
  return parts;
}

/** The conditions of a selection in words; none for the whole table. */
export function selectionSaid(selection: Selection | undefined, language: Language): Said[] {
  return (selection?.where ?? []).flatMap((condition) => conditionSaid(condition, language) ?? []);
}

// Dig into what a result found (FR-ED-20)

/** How many times as often, as the language writes it to two digits, such as 3.9 or 0.15. */
export const timesWord = (ratio: number, language: Language): string => new Intl.NumberFormat(language === 'nl' ? 'nl-BE' : 'en-GB', { maximumSignificantDigits: 2 }).format(ratio);

/** The ratio of a value as its row shows it, such as ×3.9 or ×0.15; null when the rest holds none. */
export function ratioWord(ratio: number | null, language: Language): string | null {
  return ratio === null ? null : `×${timesWord(ratio, language)}`;
}

/** A value of a dig as a sentence takes it: as a name, or no value in words. */
const valuePart = (value: string | null): { values?: Record<string, string>; names?: Record<string, string> } =>
  value === null ? { values: { value: t('eda.dig.noValue') } } : { names: { value } };

/**
 * What the selected rows have in common, in one sentence built from what the dig found (FR-ED-20): on top, how many of
 * them lie on the side of the break where they are more, and how many hold the value that sets them most apart; then
 * the share of the rows selected before and after the break, and how many times as often that value is among them.
 * Nothing found that sets them apart is said too.
 */
export function digCommon(result: DigResult, language: Language): Said[] {
  const time = result.overTime;
  const strongest = strongestIn(result);
  const parts: Said[] = [];
  const named = strongest ? valuePart(strongest.value.value) : null;
  const value = strongest && named ? { values: { ...named.values, share: percent(sharesOf(strongest.value, result.rows).selected, 1, language) }, names: { field: strongest.field, ...named.names } } : null;
  if (time?.breakAt && time.before) {
    const { before, after } = splitAt(time.periods, time.breakAt);
    const side = time.before === 'more' ? before : after;
    const when = { when: time.before === 'more' ? 'before' : 'since', day: dayOfDate(time.breakAt, language), time: percent(side.selected, before.selected + after.selected, language) };
    parts.push(value ? { key: 'eda.dig.common.both', values: { ...when, ...value.values }, names: value.names } : { key: 'eda.dig.common.time', values: when });
    parts.push({ key: 'eda.dig.common.break', values: { unit: time.unit, before: percent(before.selected, before.total, language), after: percent(after.selected, after.total, language) } });
  } else if (value) {
    parts.push({ key: 'eda.dig.common.value', ...value });
  }
  if (strongest && named) {
    const names = { field: strongest.field, ...named.names };
    parts.push(
      strongest.value.ratio === null
        ? { key: 'eda.dig.common.only', values: { ...named.values }, names }
        : { key: 'eda.dig.common.ratio', values: { ratio: timesWord(strongest.value.ratio, language), ...named.values }, names },
    );
  }
  return parts.length > 0 ? parts : [{ key: 'eda.dig.common.none' }];
}

/**
 * The text of the Known Gap a dig proposes (FR-ED-20), plain, as the User reads and changes it in the form of the
 * Resource Card: the fields of the selection that are empty or say nothing are not filled, where its other conditions
 * hold and the value its first text sets most apart, before or from the break, as its scope proposes it.
 */
export function digGapText(selection: Selection, result: DigResult, language: Language): string {
  const blank = selection.where.flatMap((condition) => (condition.kind === 'empty' || condition.kind === 'saysNothing' ? [condition.field] : []));
  const fields = [...new Set(blank)];
  const first = result.fields.find((field) => field.kind === 'text');
  const value = first?.kind === 'text' ? strongestOf(first, result.rows) : null;
  const others = selection.where.filter((condition) => condition.kind !== 'empty' && condition.kind !== 'saysNothing');
  const where = [...others, ...(first && value ? [conditionOfValue(first.field, value.value)] : [])].flatMap((condition) => conditionSaid(condition, language) ?? []);
  const time = result.overTime;
  return t('eda.dig.gap.text', {
    subject: fields.length > 0 ? t('eda.dig.gap.notFilled', { fields: fields.join(', '), count: fields.length }) : t('eda.dig.gap.rows'),
    hasWhere: where.length > 0 ? 'yes' : 'no',
    where: where.map((part) => t(part.key, { ...part.values, ...part.names })).join(` ${t('eda.selection.and')} `),
    when: time?.breakAt && time.before ? (time.before === 'more' ? 'before' : 'from') : 'none',
    day: time?.breakAt ? dayOfDate(time.breakAt, language) : '',
  });
}

/** Whether a part of a sentence follows the one before without a space, as one that starts with a comma or a colon. */
export function joins(text: string): boolean {
  return /^[,;:.]/.test(text);
}

/** A sentence said in parts as plain words, such as in the steps of the Flow Box, the names in it as they are. */
export function saidText(parts: readonly Said[]): string {
  return parts.reduce((text, part, index) => {
    const said = t(part.key, { ...part.values, ...part.names });
    return index === 0 ? said : joins(said) ? `${text}${said}` : `${text} ${said}`;
  }, '');
}

// The question each EDA-Probe asks of a Resource (FR-ED-13)

/** The question of each EDA-Probe, and the one it asks where the fields it names are not there. */
const ASKS: Readonly<Record<ProbeKey, { key: string; without?: string }>> = {
  grainHolds: { key: 'eda.ask.grainHolds', without: 'eda.ask.grainHolds.without' },
  dateRange: { key: 'eda.ask.dateRange', without: 'eda.ask.dateRange.without' },
  volumeOverTime: { key: 'eda.ask.volumeOverTime.day' },
  settling: { key: 'eda.ask.settling.day' },
  howOftenThingsChange: { key: 'eda.ask.howOftenThingsChange', without: 'eda.ask.howOftenThingsChange.without' },
  nullsPerKeyField: { key: 'eda.ask.nullsPerKeyField' },
  disguisedNulls: { key: 'eda.ask.disguisedNulls' },
  whereGapsCluster: { key: 'eda.ask.whereGapsCluster' },
  distributionOfNumbers: { key: 'eda.ask.distributionOfNumbers' },
  distributionOfCategories: { key: 'eda.ask.distributionOfCategories' },
  sharePerSegment: { key: 'eda.ask.sharePerSegment' },
  outliers: { key: 'eda.ask.outliers' },
  mode: { key: 'eda.ask.mode' },
  spread: { key: 'eda.ask.spread' },
  impossibleValues: { key: 'eda.ask.impossibleValues' },
  storedAsText: { key: 'eda.ask.storedAsText' },
  variants: { key: 'eda.ask.variants' },
  relationshipsHold: { key: 'eda.ask.relationshipsHold', without: 'eda.ask.relationshipsHold.without' },
  datesInOrder: { key: 'eda.ask.datesInOrder', without: 'eda.ask.datesInOrder.without' },
  addsUpToSource: { key: 'eda.ask.addsUpToSource' },
  derivedValuesAgree: { key: 'eda.ask.derivedValuesAgree' },
  differencesBetweenSegments: { key: 'eda.ask.differencesBetweenSegments' },
  correlations: { key: 'eda.ask.correlations' },
  chancePerSegment: { key: 'eda.ask.chancePerSegment' },
};

/** Counted per week for the period of an aggregate, per day otherwise, as Volume over time counts (DEC-ED-23). */
const WEEKLY_ASKS: Partial<Record<ProbeKey, string>> = { volumeOverTime: 'eda.ask.volumeOverTime.week', settling: 'eda.ask.settling.week' };

/**
 * The question an EDA-Probe asks of this Resource, with the names of its fields filled in where it names them, such as
 * its grain or the date it counts by (FR-ED-13, TR-ED-09).
 */
export function askOf(probe: ProbeKey, resource: EdaResource): Said {
  const ask = ASKS[probe];
  const fields = resource.fields;
  const named = (names: Record<string, string> | null): Said => (names ? { key: ask.key, names } : { key: ask.without ?? ask.key });
  const date = roleDate(resource);
  switch (probe) {
    case 'grainHolds': {
      const grain = fields.filter((field) => field.grain).map((field) => field.name);
      return named(grain.length > 0 ? { grain: listed(grain) } : null);
    }
    case 'dateRange':
      return named(date ? { date } : null);
    case 'volumeOverTime':
    case 'settling': {
      const weekly = date !== null && fields.find((field) => field.name === date)?.role === 'period';
      return { key: weekly ? (WEEKLY_ASKS[probe] as string) : ask.key };
    }
    case 'howOftenThingsChange': {
      const updated = fields.find((field) => field.role === 'updatedAt');
      return named(updated ? { field: updated.name } : null);
    }
    case 'relationshipsHold': {
      const mapped = fields.filter((field) => field.mapped).map((field) => field.name);
      return named(mapped.length > 0 ? { fields: listed(mapped) } : null);
    }
    case 'datesInOrder': {
      const created = fields.find((field) => field.role === 'createdAt');
      const updated = fields.find((field) => field.role === 'updatedAt');
      return named(created && updated ? { created: created.name, updated: updated.name } : null);
    }
    default:
      return { key: ask.key };
  }
}
