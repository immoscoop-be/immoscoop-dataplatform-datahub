import { type Form, FORMS, type GrantForm, type MeasureKind, PERSONAL_DATA, type Seen, type Sight, type TotalsSight } from '@datahub/contracts/clearance';
import { baseType, type FilterField } from '@datahub/contracts/row-filter';
import {
  type AskProblem,
  checkAsk,
  type ClassificationLook,
  COUNT_ROWS,
  cteName,
  type FieldAsk,
  type FilterParameter,
  type FilterProblem,
  formOnEveryRow,
  type GroupAsk,
  groupForm,
  groupName,
  isDate,
  isSqlName,
  lineAllows,
  type MeasureAsk,
  type Period,
  parametersIn,
  PERIODS,
  type PlainAsk,
  resolveAsk,
  type SourceAsk,
  withFieldForm,
} from '@datahub/contracts/source-cte';
import { t } from '@datahub/ui/foundations/texts.svelte.js';
import { MASK_EXAMPLES } from './clearance.js';

/**
 * The lines of the Resources at the top of the SQL of a query (FR-SR-79 to FR-SR-83, DEC-UX-443): what each Source CTE
 * asks, worked out in the browser with the one function of the contracts from the User's own Sight, as query checks it
 * before every run. Only the User's own Sight: Runnable by, for colleagues, is worked out by Data Hub (DEC-SR-53).
 */

/** What catalogue gives of a Resource for its Source CTE, for the User who opens the query (TR-SR-56). */
export interface ResourceSource {
  resource: string;
  key: string;
  fullName: string;
  collectionId: string | null;
  /** Whether Clearance started for its Collection; before, every field is as a colleague sees it today (DEC-SR-56). */
  started: boolean;
  /** The fields offered to the User, with their types; a field Not Offered is not there. */
  fields: FilterField[];
  sight: Sight;
  hidden: string[];
  /** How each Classification masks and hashes, and whether it is personal data; an older answer has no `personal`. */
  classifications: (ClassificationLook & { personal?: boolean })[];
}

const rank = (form: Form): number => FORMS.indexOf(form);
export const GRANT_FORMS: readonly GrantForm[] = ['view', 'masked', 'hashed'];
const isGrant = (form: Form): form is GrantForm => (GRANT_FORMS as readonly Form[]).includes(form);

const FORM_SAID = {
  view: 'query.source.form.view',
  masked: 'query.source.form.masked',
  hashed: 'query.source.form.hashed',
  totals: 'query.source.form.totals',
  none: 'query.source.form.none',
} as const;

/** A form as the line of a Resource says it: as is, masked, hashed, in totals or not seen (DEC-UX-444). */
export const formSaid = (form: Form): string => t(FORM_SAID[form]);

/** What a personal field is, as its form and its details say: its Classification, unless it is the fixed one. */
export const personalSaid = (classification: string | null): string =>
  classification && classification !== PERSONAL_DATA ? t('query.source.form.head', { classification }) : t('query.source.personalData');

/** A hashed value as the list of forms shows it: a hash looks alike whatever the field (FR-PL-31). */
export const HASH_EXAMPLE = '5f2c…e81a';

/** Whether a field is of a personal Classification: the fixed `personal-data`, or one its Owner made personal. */
export function isPersonalField(source: ResourceSource, field: string): boolean {
  const classification = source.sight.fields.find((one) => one.field === field)?.classification ?? null;
  if (classification === null) return false;
  if (classification === PERSONAL_DATA) return true;
  return source.classifications.find((one) => one.name === classification)?.personal === true;
}

/** One field a Source CTE reads, as its line shows it (FR-SR-80). */
export interface FieldLine {
  field: string;
  classification: string | null;
  personal: boolean;
  /** The form it asks. */
  asked: GrantForm;
  /** The form the User gets on every row it reads, and the Clearance that decides it: the most open it may ask. */
  gets: Seen;
  /** It asks more than the User gets now: the query does not run for them (FR-SR-83). */
  short: boolean;
}

/**
 * A Source CTE as it reads now (DEC-SR-62): each Parameter in its Filter the value the query holds, each day counted from
 * today today's day in Europe/Brussels, as query reads them before a check and a run. What the line gives the User is
 * worked out on it; a condition with no value now is left out of it and said in `problems`.
 */
export interface SeenAsk {
  ask: PlainAsk;
  problems: FilterProblem[];
}

export function seenNow(ask: SourceAsk, source: ResourceSource, parameters: readonly FilterParameter[], now: Date = new Date()): SeenAsk {
  return resolveAsk(ask, source.fields, { now, parameters });
}

/**
 * Per Parameter of the query, the first Source CTE whose Filter compares with it (DEC-SR-62), by any of its @names: a
 * period by its start or its end.
 */
export function filtersOf(sources: readonly SourceAsk[], parameters: readonly FilterParameter[]): Record<string, string> {
  const found: Record<string, string> = {};
  for (const ask of sources) {
    const names = parametersIn(ask.rows);
    for (const parameter of parameters) {
      const own = parameter.kind === 'period' ? [`${parameter.name}_from`, `${parameter.name}_to`] : [parameter.name];
      if (!(parameter.name in found) && own.some((name) => names.includes(name))) found[parameter.name] = ask.name;
    }
  }
  return found;
}

/** Why a condition of the Filter has no value now, in a sentence, on its line and in the Pre-flight (DEC-SR-62). */
export function filterSaid(reason: FilterProblem['problem'], field: string, parameter: string | null): string {
  switch (reason) {
    case 'parameterGone':
      return t('query.source.problem.parameterGone', { field, parameter: parameter ?? '' });
    case 'parameterFunction':
      return t('query.source.problem.parameterFunction', { field, parameter: parameter ?? '' });
    case 'parameterValue':
      return t('query.source.problem.parameterValue', { field, parameter: parameter ?? '' });
    case 'parameterList':
      return t('query.source.problem.parameterList', { field, parameter: parameter ?? '' });
    case 'notADay':
      return t('query.source.problem.notADay', { field });
  }
}

/** The fields a Source CTE reads, each with the form it asks and the form the User gets now. */
export function fieldLines(ask: PlainAsk, source: ResourceSource): FieldLine[] {
  return ask.fields.map(({ field, form }) => {
    const sight = source.sight.fields.find((one) => one.field === field);
    const gets: Seen = sight ? formOnEveryRow(sight, ask.rows, source.sight) : { form: 'none', by: null };
    return { field, classification: sight?.classification ?? null, personal: isPersonalField(source, field), asked: form, gets, short: rank(form) < rank(gets.form) };
  });
}

/** One form in the list of the form word of a personal field: allowed, or above what the User may see (DEC-UX-444). */
export interface FormChoice {
  form: GrantForm;
  allowed: boolean;
  /** How a value looks in it: masked as its Classification masks, hashed as a hash; none as it is. */
  example: string | null;
}

/** The forms a personal field may be asked in, the most open the User may see first (DEC-UX-444). */
export function formChoices(line: FieldLine, source: ResourceSource): FormChoice[] {
  const look = source.classifications.find((one) => one.name === line.classification);
  return GRANT_FORMS.map((form) => ({
    form,
    allowed: rank(form) >= rank(line.gets.form),
    example: form === 'masked' ? MASK_EXAMPLES[look?.mask ?? 'everything'] : form === 'hashed' ? HASH_EXAMPLE : null,
  }));
}

/** The most open form the User may ask of a field: what they get, when that is a form a Source CTE asks. */
export const mostOpen = (line: FieldLine): GrantForm | null => (isGrant(line.gets.form) ? line.gets.form : null);

/**
 * The Source CTEs with one field of one of them asked in another form, as lowering it does (DEC-SR-53): a field of its
 * rows, or one its totals group by.
 */
export function withForm<Ask extends SourceAsk>(sources: readonly Ask[], name: string, field: string, form: GrantForm): Ask[] {
  return sources.map((ask) => (ask.name === name ? withFieldForm(ask, field, form) : ask));
}

/** Why a field offered to the User is not cleared for them on the rows a line reads (FR-SR-80). */
export type NotCleared =
  /** No Clearance of theirs gives it. */
  | { why: 'none' }
  /** A Clearance blocks it for them; they may know which. */
  | { why: 'blocked'; by: string }
  /** A Clearance gives it on some of the rows the line reads, not on all of them. */
  | { why: 'someRows' };

/** One field of a Resource in the list that opens from the word field (DEC-UX-444): ticked or not, and cleared or not. */
export interface FieldChoice {
  field: string;
  personal: boolean;
  ticked: boolean;
  /** The form a tick asks: the most open the User gets on every row the line reads; null when it is not cleared for them. */
  form: GrantForm | null;
  /** Why it is greyed: not cleared for the User; null when it is. */
  notCleared: NotCleared | null;
}

/** The most open form the User may ask of a field on the rows a line reads; null when the field is not cleared for them. */
export function clearedForm(ask: PlainAsk, source: ResourceSource, field: string): GrantForm | null {
  const sight = source.sight.fields.find((one) => one.field === field);
  if (!sight) return null;
  const gets = formOnEveryRow(sight, ask.rows, source.sight).form;
  return isGrant(gets) ? gets : null;
}

/**
 * Every field the User is offered of a Resource, in its order, as the word field opens them to tick or untick
 * (DEC-UX-444, FR-SR-80): a field Not Offered is not there; one not cleared for them is there, greyed with why.
 */
export function fieldChoices(ask: PlainAsk, source: ResourceSource): FieldChoice[] {
  const ticked = new Set(ask.fields.map((one) => one.field));
  return source.fields.map(({ name }) => {
    const form = clearedForm(ask, source, name);
    const sight = source.sight.fields.find((one) => one.field === name);
    let notCleared: NotCleared | null = null;
    if (form === null) {
      const seen = sight ? formOnEveryRow(sight, ask.rows, source.sight) : null;
      if (!sight || !sight.rules.some((rule) => rule.kind === 'grant')) notCleared = { why: 'none' };
      else if (seen?.by) notCleared = { why: 'blocked', by: seen.by };
      else notCleared = { why: 'someRows' };
    }
    return { field: name, personal: isPersonalField(source, name), ticked: ticked.has(name), form, notCleared };
  });
}

/**
 * The fields of a line with one ticked or unticked (FR-SR-80, DEC-SR-57): ticked, in the most open form the User gets,
 * in the order of its Resource; unticked, left out. Null where it cannot: a field not cleared for them, or the last one,
 * as a line reads at least one field.
 */
export function withTicked(ask: PlainAsk, source: ResourceSource, field: string, on: boolean): FieldAsk[] | null {
  const has = ask.fields.some((one) => one.field === field);
  if (!on) return has && ask.fields.length > 1 ? ask.fields.filter((one) => one.field !== field) : null;
  if (has) return null;
  const form = clearedForm(ask, source, field);
  if (form === null) return null;
  const order = source.fields.map((one) => one.name);
  const at = (name: string) => (order.includes(name) ? order.indexOf(name) : order.length);
  return [...ask.fields, { field, form }].toSorted((a, b) => at(a.field) - at(b.field));
}

/** The Source CTEs with the fields of one of them as its User chose them: kept as they are from now on (DEC-SR-57). */
export function withFields(sources: readonly SourceAsk[], name: string, fields: readonly FieldAsk[]): SourceAsk[] {
  return sources.map((ask) => (ask.name === name ? { ...ask, fields: [...fields], chosen: true as const } : ask));
}

/** The Source CTEs with the Filter of one of them changed (FR-SR-81). */
export function withRows(sources: readonly SourceAsk[], name: string, rows: SourceAsk['rows']): SourceAsk[] {
  return sources.map((ask) => (ask.name === name ? { ...ask, rows: [...rows] } : ask));
}

/** The line in totals of the User that allows a Source CTE in totals, with its smallest group; undefined when none does. */
export function totalsLine(ask: SourceAsk, sight: Sight): TotalsSight | undefined {
  return ask.totals ? sight.totals.find((line) => lineAllows(line, ask)) : undefined;
}

/** Whether the User sees the Resource only in totals: no field is granted to them row by row (FR-SR-82). */
export const onlyTotals = (sight: Sight): boolean => sight.totals.length > 0 && sight.fields.every((field) => field.rules.every((rule) => rule.kind !== 'grant'));

// ----------------------------------------------------------------------------------------------------------------
// The Aggregate of a line, changed where it stands (DEC-UX-453, DEC-SR-58)

/**
 * The Source CTE in totals: the fields it read become its Group by, each in its form, so that the SQL below reads them
 * as before, and Measures is empty until the User picks one (DEC-UX-453, OP-UX-181). Its fields stay, for the way back.
 */
export function toTotals<Ask extends SourceAsk>(ask: Ask): Ask {
  return { ...ask, totals: { groupBy: ask.fields.map(({ field, form }) => (form === 'view' ? { field } : { field, form })), measures: [] } };
}

/** The Source CTE back to rows: its fields as they were before it went to totals (DEC-UX-453). */
export function toRows<Ask extends SourceAsk>(ask: Ask): Ask {
  const { totals: _totals, ...rows } = ask;
  return rows as Ask;
}

/** Whether its Group by is still the fields it read as rows, each in its form: the note after the switch says so (DEC-UX-453). */
export function groupsAreFields(ask: SourceAsk): boolean {
  if (!ask.totals || ask.totals.groupBy.length !== ask.fields.length) return false;
  return ask.totals.groupBy.every((group, index) => {
    const field = ask.fields[index];
    return field !== undefined && group.field === field.field && !group.per && !group.as && groupForm(group) === field.form;
  });
}

/**
 * The line in totals the lists of Group by and Measures follow (DEC-UX-453): for a User who sees the Resource only in
 * totals, the one that allows its totals now, else their first. Undefined for a User who reads its rows: the lists then
 * offer what they may read row by row.
 */
export function listLine(ask: SourceAsk, source: ResourceSource): TotalsSight | undefined {
  if (!onlyTotals(source.sight)) return undefined;
  return totalsLine(ask, source.sight) ?? source.sight.totals[0];
}

const NUMBERS = ['INT64', 'NUMERIC', 'BIGNUMERIC', 'FLOAT64'];
/** Whether a field of this type is a number, which sum and average take. */
export const isNumber = (type: string | null | undefined): boolean => NUMBERS.includes(baseType(type ?? ''));

/** A name for a group or a measure that its totals do not have yet: the name itself, else with _2, _3 and on. */
export function freeName(ask: SourceAsk, base: string): string {
  const taken = new Set([...(ask.totals?.groupBy.map(groupName) ?? []), ...(ask.totals?.measures.map((one) => one.as) ?? [])].map((name) => name.toLowerCase()));
  if (!taken.has(base.toLowerCase())) return base;
  let count = 2;
  while (taken.has(`${base}_${count}`.toLowerCase())) count += 1;
  return `${base}_${count}`;
}

/** Why a name cannot name a new group or measure: no SQL name, or one its totals have; null when it can. */
export function nameProblem(ask: SourceAsk, name: string): 'sql' | 'taken' | null {
  if (!isSqlName(name)) return 'sql';
  return freeName(ask, name) === name ? null : 'taken';
}

/** Why a field cannot be grouped by or measured: as a field of rows (NotCleared), not in the line in totals, not as is. */
export type NotAllowed = NotCleared | { why: 'notInLine' } | { why: 'notAsIs'; form: Form };

/** One field in the list that "field" at the end of Group by opens (DEC-UX-453). */
export interface GroupChoice {
  field: string;
  type: string | null;
  personal: boolean;
  /** The group it is in now; null when it is not grouped by. */
  group: GroupAsk | null;
  /** Why it cannot be ticked; null when it can. A group in use that is not allowed is there, ticked, to untick. */
  off: NotAllowed | null;
  /** The form a tick groups it in: the most open the User gets on every row; as it is through a line in totals. */
  form: GrantForm;
  /**
   * For a date field: per day, week and month, each allowed wherever the field may be grouped by, as a line in totals
   * names no period (DEC-SR-58, DEC-UX-457); null for any other field.
   */
  periods: readonly Period[] | null;
}

/** Why a field of rows is not cleared for the User, as the list of fields says it (FR-SR-80). */
function notClearedOf(ask: PlainAsk, source: ResourceSource, field: string): NotCleared {
  const sight = source.sight.fields.find((one) => one.field === field);
  if (!sight || !sight.rules.some((rule) => rule.kind === 'grant')) return { why: 'none' };
  const seen = formOnEveryRow(sight, ask.rows, source.sight);
  return seen.by ? { why: 'blocked', by: seen.by } : { why: 'someRows' };
}

/**
 * The fields "field" at the end of Group by opens (DEC-UX-453, DEC-SR-58): for a User who sees the Resource only in
 * totals, those their line in totals lets them group by, a date field also per day, week or month (DEC-UX-457); for one
 * who reads its rows, every field they are offered, one not cleared for them greyed. Each in the order of its Resource.
 */
export function groupChoices(ask: PlainAsk, source: ResourceSource): GroupChoice[] {
  const line = listLine(ask, source);
  const groups = ask.totals?.groupBy ?? [];
  const typeOf = new Map(source.fields.map((field) => [field.name, field.type]));
  const names = line ? source.fields.map((field) => field.name).filter((name) => line.groupBy.includes(name)) : source.fields.map((field) => field.name);
  const stray = groups.map((group) => group.field).filter((field) => !names.includes(field));
  return [...names, ...stray].map((field): GroupChoice => {
    const type = typeOf.get(field) ?? null;
    let off: NotAllowed | null = null;
    let form: GrantForm = 'view';
    if (line) {
      if (!line.groupBy.includes(field)) off = { why: 'notInLine' };
    } else {
      const cleared = typeOf.has(field) ? clearedForm(ask, source, field) : null;
      if (cleared === null) off = notClearedOf(ask, source, field);
      else form = cleared;
    }
    return {
      field,
      type,
      personal: isPersonalField(source, field),
      group: groups.find((group) => group.field === field) ?? null,
      off,
      form,
      periods: isDate(type) ? PERIODS : null,
    };
  });
}

/** Whether its totals keep a group or a measure without this one: totals group by a field or measure one (FR-SR-82). */
const keepsOne = (totals: NonNullable<SourceAsk['totals']>): boolean => totals.groupBy.length + totals.measures.length > 0;

/**
 * Its totals with a field grouped by or no longer (DEC-UX-453): ticked, in the form the list says, a date as it is;
 * unticked, left out. Null where it cannot: a field not allowed, or the last group of totals without a measure.
 */
export function withGroup<Ask extends SourceAsk>(ask: Ask, choice: GroupChoice, on: boolean): Ask | null {
  if (!ask.totals) return null;
  const groupBy = ask.totals.groupBy;
  if (!on) {
    const next = { ...ask.totals, groupBy: groupBy.filter((group) => group.field !== choice.field) };
    return next.groupBy.length < groupBy.length && keepsOne(next) ? { ...ask, totals: next } : null;
  }
  if (choice.off !== null || choice.group !== null) return null;
  const group: GroupAsk = { field: choice.field, ...(choice.form !== 'view' ? { form: choice.form } : {}) };
  return { ...ask, totals: { ...ask.totals, groupBy: [...groupBy, group] } };
}

/**
 * Its totals with a date field grouped per another period, or as it is with null (DEC-SR-58, DEC-UX-457): named after its
 * period, as long as its name is the one it was given for its period before. Null for a field that is no date grouped by.
 */
export function withPeriod<Ask extends SourceAsk>(ask: Ask, choice: GroupChoice, per: Period | null): Ask | null {
  if (!ask.totals || !choice.group || !choice.periods) return null;
  if (per !== null && !choice.periods.includes(per)) return null;
  const { form: _form, as: _as, per: before, ...rest } = choice.group;
  const others = { ...ask, totals: { ...ask.totals, groupBy: ask.totals.groupBy.filter((group) => group.field !== choice.field) } };
  const named = choice.group.as !== undefined && before !== undefined && new RegExp(`^${before}(_\\d+)?$`).test(choice.group.as);
  const as = per === null ? (named ? undefined : choice.group.as) : named || choice.group.as === undefined ? freeName(others, per) : choice.group.as;
  const group: GroupAsk = { ...rest, ...(per ? { per } : {}), ...(as !== undefined ? { as } : {}) };
  return { ...ask, totals: { ...ask.totals, groupBy: ask.totals.groupBy.map((one) => (one.field === choice.field ? group : one)) } };
}

/** The measures of a field, as Measures names them. */
export const MEASURE_KINDS: readonly MeasureKind[] = ['count', 'countDistinct', 'sum', 'average'];

/** One way to measure a field in the list of Measures: allowed or not, with why, and the name it is in use under. */
export interface MeasureKindChoice {
  measure: MeasureKind | typeof COUNT_ROWS;
  /** Why it cannot be picked: the line in totals does not list it, or sum and average of a field that is no number. */
  off: 'notInLine' | 'notNumber' | null;
  /** The name it is in use under in Measures; null when it is not. */
  as: string | null;
}

/** One entry in the list that "measure" at the end of Measures opens (DEC-UX-453): count rows, or a field. */
export interface MeasureChoice {
  /** null for count rows. */
  field: string | null;
  type: string | null;
  personal: boolean;
  /** Why the field cannot be measured at all; null when it can. */
  off: NotAllowed | null;
  kinds: MeasureKindChoice[];
}

/**
 * The list that "measure" at the end of Measures opens (DEC-UX-453, DEC-SR-58): count rows first, always allowed, as
 * the smallest group is counted in rows anyway; then the fields, for a User who sees the Resource only in totals those
 * their line in totals measures, each with the measures it lists; for one who reads its rows, every field they are
 * offered, measured only where they get it as it is on every row, sum and average only of a number.
 */
export function measureChoices(ask: PlainAsk, source: ResourceSource): MeasureChoice[] {
  const line = listLine(ask, source);
  const measures = ask.totals?.measures ?? [];
  const inUse = (measure: MeasureKind | typeof COUNT_ROWS, field: string | null): string | null =>
    measures.find((one) => one.measure === measure && (one.measure === COUNT_ROWS || ('field' in one && one.field === field)))?.as ?? null;
  const rows: MeasureChoice = { field: null, type: null, personal: false, off: null, kinds: [{ measure: COUNT_ROWS, off: null, as: inUse(COUNT_ROWS, null) }] };
  const typeOf = new Map(source.fields.map((field) => [field.name, field.type]));
  const names = line
    ? source.fields.map((field) => field.name).filter((name) => line.measures.some((one) => one.field === name))
    : source.fields.map((field) => field.name);
  return [
    rows,
    ...names.map((field): MeasureChoice => {
      const type = typeOf.get(field) ?? null;
      let off: NotAllowed | null = null;
      if (!line) {
        const sight = source.sight.fields.find((one) => one.field === field);
        const gets = sight ? formOnEveryRow(sight, ask.rows, source.sight).form : 'none';
        if (!isGrant(gets)) off = notClearedOf(ask, source, field);
        else if (gets !== 'view') off = { why: 'notAsIs', form: gets };
      }
      const kinds = MEASURE_KINDS.map(
        (measure): MeasureKindChoice => ({
          measure,
          off: (measure === 'sum' || measure === 'average') && !isNumber(type) ? 'notNumber' : line && !line.measures.some((one) => one.field === field && one.measure === measure) ? 'notInLine' : null,
          as: inUse(measure, field),
        }),
      );
      return { field, type, personal: isPersonalField(source, field), off, kinds };
    }),
  ];
}

const MEASURE_NAMES: Readonly<Record<MeasureKind | typeof COUNT_ROWS, string>> = { countRows: 'count_rows', count: 'count', countDistinct: 'count_distinct', sum: 'sum', average: 'average' };

/** The name a new measure starts with: the measure and its field, as average_requested_amount, free in its totals (OP-UX-181). */
export function measureName(ask: SourceAsk, measure: MeasureKind | typeof COUNT_ROWS, field: string | null): string {
  return freeName(ask, field === null ? MEASURE_NAMES[measure] : `${MEASURE_NAMES[measure]}_${field}`);
}

/**
 * The Source CTE a new query starts with from the Preview of a Resource the User sees in totals only (DEC-UX-466): in
 * totals, without a group yet, counting its rows, which every line in totals allows (DEC-SR-58); the User then groups
 * and measures on the line of its Resource, as far as their line in totals allows.
 */
export function totalsStart(resource: { id: string; key: string }): SourceAsk {
  const ask: SourceAsk = { name: cteName(resource.key), resource: resource.id, rows: [], fields: [], totals: { groupBy: [], measures: [] } };
  return { ...ask, totals: { groupBy: [], measures: [{ measure: COUNT_ROWS, as: measureName(ask, COUNT_ROWS, null) }] } };
}

/** Its totals with one more measure, under its name; null where the name cannot be, or it is in use already. */
export function withMeasure<Ask extends SourceAsk>(ask: Ask, measure: MeasureAsk): Ask | null {
  if (!ask.totals || nameProblem(ask, measure.as) !== null) return null;
  const twice = ask.totals.measures.some((one) => one.measure === measure.measure && ('field' in one ? 'field' in measure && one.field === measure.field : true));
  return twice ? null : { ...ask, totals: { ...ask.totals, measures: [...ask.totals.measures, measure] } };
}

/** Its totals without one measure; null when it is the last of totals without a group. */
export function withoutMeasure<Ask extends SourceAsk>(ask: Ask, as: string): Ask | null {
  if (!ask.totals) return null;
  const next = { ...ask.totals, measures: ask.totals.measures.filter((one) => one.as !== as) };
  return next.measures.length < ask.totals.measures.length && keepsOne(next) ? { ...ask, totals: next } : null;
}

/**
 * The groups of a Source CTE in totals as fields, each with the form it asks and the form the User gets now, as a field
 * of rows has them (FR-SR-80): a personal one shows its form. A date per a period is grouped as it is, and is not here.
 */
export function groupLines(ask: PlainAsk, source: ResourceSource): FieldLine[] {
  return (ask.totals?.groupBy ?? [])
    .filter((group) => !group.per)
    .map((group) => {
      const sight = source.sight.fields.find((one) => one.field === group.field);
      const gets: Seen = sight ? formOnEveryRow(sight, ask.rows, source.sight) : { form: 'none', by: null };
      const asked = groupForm(group);
      return { field: group.field, classification: sight?.classification ?? null, personal: isPersonalField(source, group.field), asked, gets, short: rank(asked) < rank(gets.form) };
    });
}

/** What the folded line of a Resource says in quiet words, and what its tags say (DEC-UX-443). */
export interface LineSummary {
  kind: 'rows' | 'totals';
  /** Rows: how many fields it reads, of how many the User is offered. */
  fields: number;
  of: number;
  /** Totals: how many fields it groups by, and its measures. */
  groups: number;
  measures: number;
  /** How many conditions its Filter has. */
  filtered: number;
  /** The smallest group of its totals, from the line in totals that allows them. */
  k: number | null;
  /** Its personal fields, with the form each asks and gets. */
  personal: FieldLine[];
  /**
   * What keeps it from running for the User now, besides a field asked above what they get: a condition of its Filter
   * with no value now first (DEC-SR-62).
   */
  errors: (AskProblem | FilterProblem)[];
  /** Whether it runs for the User now (FR-SR-83). */
  runs: boolean;
}

/** The line in quiet words, worked out on the Source CTE as it reads now; its Filter counted as it is (DEC-SR-62). */
export function summaryOf(seen: SeenAsk, source: ResourceSource, rows: number = seen.ask.rows.length): LineSummary {
  const { ask } = seen;
  const check = checkAsk(ask, source.sight);
  // In totals, a personal field it groups by has its form as a field of rows has, for a User who reads its rows.
  const lines = ask.totals ? (onlyTotals(source.sight) ? [] : groupLines(ask, source)) : fieldLines(ask, source);
  return {
    kind: ask.totals ? 'totals' : 'rows',
    fields: ask.fields.length,
    of: source.fields.length,
    groups: ask.totals?.groupBy.length ?? 0,
    measures: ask.totals?.measures.length ?? 0,
    filtered: rows,
    k: check.k ?? totalsLine(ask, source.sight)?.k ?? null,
    personal: lines.filter((line) => line.personal),
    errors: [...seen.problems, ...check.problems.filter((problem) => problem.problem !== 'field')],
    runs: check.runs && seen.problems.length === 0,
  };
}

/**
 * The lowering that lets a query run for its User again (FR-SR-83, DEC-UX-447): the field of a Source CTE asked above
 * what they get, and the form they get, when that is a form to ask; null when lowering cannot make it run.
 */
export function loweringOf(clearance: { source: string; asked: GrantForm | null; gets: Form | null } | undefined, field: string): { source: string; field: string; form: GrantForm } | null {
  if (!clearance?.gets || !isGrant(clearance.gets) || clearance.asked === null || rank(clearance.gets) <= rank(clearance.asked)) return null;
  return { source: clearance.source, field, form: clearance.gets };
}
