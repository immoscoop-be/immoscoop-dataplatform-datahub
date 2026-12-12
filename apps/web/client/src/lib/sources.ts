import { type Form, FORMS, type GrantForm, PERSONAL_DATA, type Seen, type Sight, type TotalsSight } from '@datahub/contracts/clearance';
import type { FilterField } from '@datahub/contracts/row-filter';
import { type AskProblem, checkAsk, type ClassificationLook, type FieldAsk, formOnEveryRow, type SourceAsk } from '@datahub/contracts/source-cte';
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

/** The fields a Source CTE reads, each with the form it asks and the form the User gets now. */
export function fieldLines(ask: SourceAsk, source: ResourceSource): FieldLine[] {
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

/** The Source CTEs with one field of one of them asked in another form, as lowering it does (DEC-SR-53). */
export function withForm(sources: readonly SourceAsk[], name: string, field: string, form: GrantForm): SourceAsk[] {
  return sources.map((ask) => (ask.name === name ? { ...ask, fields: ask.fields.map((one) => (one.field === field ? { ...one, form } : one)) } : ask));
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
export function clearedForm(ask: SourceAsk, source: ResourceSource, field: string): GrantForm | null {
  const sight = source.sight.fields.find((one) => one.field === field);
  if (!sight) return null;
  const gets = formOnEveryRow(sight, ask.rows, source.sight).form;
  return isGrant(gets) ? gets : null;
}

/**
 * Every field the User is offered of a Resource, in its order, as the word field opens them to tick or untick
 * (DEC-UX-444, FR-SR-80): a field Not Offered is not there; one not cleared for them is there, greyed with why.
 */
export function fieldChoices(ask: SourceAsk, source: ResourceSource): FieldChoice[] {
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
export function withTicked(ask: SourceAsk, source: ResourceSource, field: string, on: boolean): FieldAsk[] | null {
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
  if (!ask.totals) return undefined;
  const { groupBy, measures } = ask.totals;
  return sight.totals.find(
    (line) =>
      groupBy.every((field) => line.groupBy.includes(field)) &&
      measures.every((measure) => line.measures.some((allowed) => allowed.field === measure.field && allowed.measure === measure.measure)) &&
      ask.rows.every((condition) => line.filterOn.includes(condition.field) || line.groupBy.includes(condition.field)),
  );
}

/** Whether the User sees the Resource only in totals: no field is granted to them row by row (FR-SR-82). */
export const onlyTotals = (sight: Sight): boolean => sight.totals.length > 0 && sight.fields.every((field) => field.rules.every((rule) => rule.kind !== 'grant'));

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
  /** What keeps it from running for the User now, besides a field asked above what they get. */
  errors: AskProblem[];
  /** Whether it runs for the User now (FR-SR-83). */
  runs: boolean;
}

export function summaryOf(ask: SourceAsk, source: ResourceSource): LineSummary {
  const check = checkAsk(ask, source.sight);
  const lines = ask.totals ? [] : fieldLines(ask, source);
  return {
    kind: ask.totals ? 'totals' : 'rows',
    fields: ask.fields.length,
    of: source.fields.length,
    groups: ask.totals?.groupBy.length ?? 0,
    measures: ask.totals?.measures.length ?? 0,
    filtered: ask.rows.length,
    k: check.k ?? totalsLine(ask, source.sight)?.k ?? null,
    personal: lines.filter((line) => line.personal),
    errors: check.problems.filter((problem) => problem.problem !== 'field'),
    runs: check.runs,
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
