import type { Condition } from './rowFilter.js';

/**
 * Clearance (FR-PL-18 to FR-PL-24, TR-PL-11): who sees which rows and fields of a Collection, and in which form. One
 * pure function works it out for a Resource and whoever runs (DEC-PL-24): the web app, the services and the MCP server
 * all read it from here, so that a Preview, a query, a Lens, an Excel feed, Claude and the test page of a Collection
 * never disagree.
 *
 * A Clearance belongs to one Collection and has lines (DEC-PL-21). A line reaches Resources, rows and fields; a grant
 * gives them a form, a block is a ceiling, and a line in totals shows one Resource only in totals. Per row first, then
 * per field, a field comes in the more closed of the most open grant and the most closed ceiling that hold on that row;
 * without a grant it is not seen (DEC-PL-22). `.datateam` is never capped (DEC-PL-17).
 */

/** The forms a field comes in, from the most open to the most closed. */
export const FORMS = ['view', 'masked', 'hashed', 'totals', 'none'] as const;
export type Form = (typeof FORMS)[number];
/** What a grant gives: view › masked › hashed. */
export type GrantForm = 'view' | 'masked' | 'hashed';
/** What a block lets through at most: masked, hashed, or nothing. */
export type CeilingForm = 'masked' | 'hashed' | 'none';

const rank = (form: Form): number => FORMS.indexOf(form);
/** The more closed of two forms. */
export const moreClosed = (a: Form, b: Form): Form => (rank(a) >= rank(b) ? a : b);

/** The two Classifications every Collection starts with, fixed: not renamed, not deleted (DEC-PL-19). */
export const COMMON = 'common';
export const PERSONAL_DATA = 'personal-data';
/** The smallest group a line in totals shows, unless it says otherwise (DEC-PL-23). */
export const DEFAULT_K = 5;

/** A Classification of a Collection: what a field is, and whether that is personal data (DEC-PL-19). */
export interface Classification {
  name: string;
  personal: boolean;
}

/** The two Classifications a new Collection has: `common` is never personal, `personal-data` always is. */
export const FIXED_CLASSIFICATIONS: readonly Classification[] = [
  { name: COMMON, personal: false },
  { name: PERSONAL_DATA, personal: true },
];

/** A Resource of the Collection, as Clearance needs it. */
export interface ResourceFacts {
  id: string;
  /** Other Clearances than `.owner` and `.datateam` reach it only once it is published (DEC-PL-18). */
  published: boolean;
  /** Each field with its Classification; null while it is Not Offered (DEC-PL-20). */
  fields: readonly { name: string; classification: string | null }[];
}

/** The Resources a line reaches: every one, every one but some, or one. */
export type ResourcesPick = { every: true; except?: readonly string[] } | { resource: string };
/** A field by its name, only on a line of one Resource; a Classification; or every Classification that is personal data. */
export type FieldItem = { field: string } | { classification: string } | { personal: true };
/** The fields a line reaches: every field, every field but some, or only some. */
export type FieldsPick = { every: true; except?: readonly FieldItem[] } | { only: readonly FieldItem[] };

/** A grant: the rows and fields it reaches come in its form, unless a ceiling closes them more. */
export interface GrantLine {
  kind: 'grant';
  resources: ResourcesPick;
  /** The Row filter, its conditions joined by and; none is every row. Only on a line of one Resource. */
  rows: readonly Condition[];
  fields: FieldsPick;
  form: GrantForm;
}

/** A block: the rows and fields it reaches come at most in its form. Without except, as a block names what it caps. */
export interface BlockLine {
  kind: 'block';
  resources: ResourcesPick;
  rows: readonly Condition[];
  fields: FieldsPick;
  ceiling: CeilingForm;
}

export type MeasureKind = 'count' | 'countDistinct' | 'sum' | 'average';
export interface Measure {
  field: string;
  measure: MeasureKind;
}

/**
 * Only in totals, on one named Resource (DEC-PL-23): a ceiling under which the rows it reaches show only in groups of at
 * least k rows. Only the fields it lists can be grouped by, measured or filtered on; every other field is not seen.
 */
export interface TotalsLine {
  kind: 'totals';
  resource: string;
  rows: readonly Condition[];
  k: number;
  groupBy: readonly string[];
  measures: readonly Measure[];
  filterOn: readonly string[];
}

export type Line = GrantLine | BlockLine | TotalsLine;

/** Who holds a Clearance: people (a User, a Group, All Users) or applications, never both (DEC-PL-16). */
export type Holder = { user: string } | { group: string } | { allUsers: true } | { application: string };

export interface Clearance {
  /** Its full name, after its Collection, such as `credit-leads.sales-be` (DEC-PL-16). */
  name: string;
  /** One of the two that every Collection has (DEC-PL-17), or null for one its Owner made. */
  automatic: 'owner' | 'datateam' | null;
  holders: readonly Holder[];
  lines: readonly Line[];
}

/** Who runs: a User with every Group they are in, or an application. */
export type Runner = { user: string; groups: readonly string[] } | { application: string };

/** Whether the runner holds the Clearance: by name, through a Group, or as one of All Users. An application is never one of All Users. */
export function holds(clearance: Clearance, runner: Runner): boolean {
  return clearance.holders.some((holder) => {
    if ('application' in runner) return 'application' in holder && holder.application === runner.application;
    if ('user' in holder) return holder.user === runner.user;
    if ('group' in holder) return runner.groups.includes(holder.group);
    return 'allUsers' in holder;
  });
}

// ----------------------------------------------------------------------------------------------------------------
// What a Clearance may hold

/** What makes a Clearance one that cannot be saved (TR-PL-12). */
export type Problem =
  | { problem: 'mixedHolders' }
  | { problem: 'rowsNeedOneResource'; line: number }
  | { problem: 'fieldNeedsOneResource'; line: number; field: string }
  | { problem: 'exceptOnlyInGrants'; line: number }
  | { problem: 'unknownResource'; line: number; resource: string }
  | { problem: 'unknownField'; line: number; field: string }
  | { problem: 'unknownClassification'; line: number; classification: string }
  | { problem: 'badK'; line: number };

/** What a Clearance is checked against: the Resources and Classifications of its Collection. */
export interface CollectionFacts {
  resources: readonly ResourceFacts[];
  classifications: readonly Classification[];
}

const itemsOf = (fields: FieldsPick): readonly FieldItem[] => ('only' in fields ? fields.only : (fields.except ?? []));
const oneResource = (resources: ResourcesPick): string | null => ('resource' in resources ? resources.resource : null);

/** Every reason the Clearance cannot be saved as it is; none when it can. */
export function problemsOf(clearance: Clearance, collection: CollectionFacts): Problem[] {
  const problems: Problem[] = [];
  const kinds = new Set(clearance.holders.map((holder) => ('application' in holder ? 'application' : 'people')));
  if (kinds.size > 1) problems.push({ problem: 'mixedHolders' });
  const known = new Set(collection.classifications.map((one) => one.name));
  clearance.lines.forEach((line, index) => {
    const resourceId = line.kind === 'totals' ? line.resource : oneResource(line.resources);
    const resource = resourceId === null ? undefined : collection.resources.find((one) => one.id === resourceId);
    if (resourceId !== null && !resource) problems.push({ problem: 'unknownResource', line: index, resource: resourceId });
    const fieldHere = (field: string) => {
      if (resource && !resource.fields.some((one) => one.name === field)) problems.push({ problem: 'unknownField', line: index, field });
    };
    if (line.kind === 'totals') {
      if (!Number.isInteger(line.k) || line.k < 1) problems.push({ problem: 'badK', line: index });
      for (const field of new Set([...line.groupBy, ...line.measures.map((one) => one.field), ...line.filterOn])) fieldHere(field);
      return;
    }
    if (resourceId === null && line.rows.length > 0) problems.push({ problem: 'rowsNeedOneResource', line: index });
    const excepts = ('every' in line.resources && (line.resources.except?.length ?? 0) > 0) || ('every' in line.fields && (line.fields.except?.length ?? 0) > 0);
    if (line.kind === 'block' && excepts) problems.push({ problem: 'exceptOnlyInGrants', line: index });
    for (const item of itemsOf(line.fields)) {
      if ('field' in item) {
        if (resourceId === null) problems.push({ problem: 'fieldNeedsOneResource', line: index, field: item.field });
        else fieldHere(item.field);
      } else if ('classification' in item && !known.has(item.classification)) {
        problems.push({ problem: 'unknownClassification', line: index, classification: item.classification });
      }
    }
  });
  return problems;
}

// ----------------------------------------------------------------------------------------------------------------
// What the runner sees

/** One line as it bears on one field: a grant or a ceiling, on the rows of its Row filter, from its Clearance. */
export interface Rule {
  kind: 'grant' | 'ceiling';
  /** The conditions joined by and; none is every row. */
  rows: readonly Condition[];
  form: Form;
  /** The Clearance it comes from, which names the form it decides (DEC-PL-22). */
  by: string;
}

export interface FieldSight {
  field: string;
  classification: string | null;
  /** In the order of the Clearances and their lines; formOn reads them. */
  rules: readonly Rule[];
}

/** A line in totals that bears on the Resource, with what it allows. */
export interface TotalsSight {
  rows: readonly Condition[];
  k: number;
  groupBy: readonly string[];
  measures: readonly Measure[];
  filterOn: readonly string[];
  by: string;
}

/** What the runner sees of one Resource. */
export interface Sight {
  resource: string;
  fields: readonly FieldSight[];
  totals: readonly TotalsSight[];
}

/** The form of a field on a row, and the Clearance that decided it; null when no line gives it. */
export interface Seen {
  form: Form;
  by: string | null;
}

export interface SightInput {
  resource: ResourceFacts;
  classifications: readonly Classification[];
  /** The Clearances of the Collection of the Resource. */
  clearances: readonly Clearance[];
  runner: Runner;
}

/** Whether a field has what a field item names: its name, its Classification, or a Classification that is personal data. */
function hasItem(item: FieldItem, field: ResourceFacts['fields'][number], personal: ReadonlySet<string>): boolean {
  if ('field' in item) return field.name === item.field;
  if ('classification' in item) return field.classification === item.classification;
  return field.classification !== null && personal.has(field.classification);
}

/**
 * What the runner sees of the Resource (TR-PL-11): per field, the rules of every Clearance they hold that reach it.
 * `.datateam` sees every field on every row, never capped; `.owner` also reaches a Resource not published yet and the
 * fields Not Offered; every other Clearance neither (DEC-PL-17, DEC-PL-18, DEC-PL-20).
 *
 * A line its rules do not allow is read the most closed way (TR-PL-12): a grant with such a problem gives nothing; a
 * block applies to every row, without its except, and a field by its name on every Resource that has it; a line in
 * totals with a k that is not a whole number from 1 takes the default.
 */
export function sightOf({ resource, classifications, clearances, runner }: SightInput): Sight {
  const held = clearances.filter((clearance) => holds(clearance, runner));
  const datateam = held.find((clearance) => clearance.automatic === 'datateam');
  if (datateam) {
    const fields = resource.fields.map((field) => ({ field: field.name, classification: field.classification, rules: [{ kind: 'grant' as const, rows: [], form: 'view' as const, by: datateam.name }] }));
    return { resource: resource.id, fields, totals: [] };
  }
  const personal = new Set(classifications.filter((one) => one.personal).map((one) => one.name));
  const rules = new Map<string, Rule[]>(resource.fields.map((field) => [field.name, []]));
  const add = (field: string, rule: Rule) => rules.get(field)?.push(rule);
  const totals: TotalsSight[] = [];
  for (const clearance of held) {
    const owner = clearance.automatic === 'owner';
    if (!resource.published && !owner) continue;
    const reachable = owner ? resource.fields : resource.fields.filter((field) => field.classification !== null);
    for (const line of clearance.lines) {
      if (line.kind === 'totals') {
        if (line.resource !== resource.id) continue;
        const listed = new Set([...line.groupBy, ...line.measures.map((one) => one.field), ...line.filterOn]);
        const k = Number.isInteger(line.k) && line.k >= 1 ? line.k : DEFAULT_K;
        totals.push({ rows: line.rows, k, groupBy: line.groupBy, measures: line.measures, filterOn: line.filterOn, by: clearance.name });
        for (const field of resource.fields) add(field.name, { kind: 'ceiling', rows: line.rows, form: listed.has(field.name) ? 'totals' : 'none', by: clearance.name });
        continue;
      }
      const one = oneResource(line.resources);
      const reaches = 'resource' in line.resources ? line.resources.resource === resource.id : line.kind === 'block' || !(line.resources.except ?? []).includes(resource.id);
      if (!reaches) continue;
      const items = itemsOf(line.fields);
      if (line.kind === 'grant') {
        // Rows or a field by its name need a line of one Resource (DEC-PL-21): without one, the grant gives nothing.
        if (one === null && (line.rows.length > 0 || items.some((item) => 'field' in item))) continue;
        const picked = reachable.filter((field) => {
          const named = items.some((item) => hasItem(item, field, personal));
          return 'only' in line.fields ? named : !named;
        });
        for (const field of picked) add(field.name, { kind: 'grant', rows: line.rows, form: line.form, by: clearance.name });
      } else {
        // A block caps the most: on every row when it may not name rows, and without its except.
        const rows = one === null ? [] : line.rows;
        const picked = 'only' in line.fields ? resource.fields.filter((field) => items.some((item) => hasItem(item, field, personal))) : resource.fields;
        for (const field of picked) add(field.name, { kind: 'ceiling', rows, form: line.ceiling, by: clearance.name });
      }
    }
  }
  const fields = resource.fields.map((field) => ({ field: field.name, classification: field.classification, rules: rules.get(field.name) ?? [] }));
  return { resource: resource.id, fields, totals };
}

/**
 * The form of a field on a row (DEC-PL-22): the most open grant whose rows hold, capped by the most closed ceiling whose
 * rows hold. `holdsOn` says whether the conditions of a Row filter hold on the row; a rule without conditions always does.
 * Of two grants or two ceilings alike, the first names the form.
 */
export function formOn(field: FieldSight, holdsOn: (rows: readonly Condition[]) => boolean): Seen {
  let grant: Rule | undefined;
  let ceiling: Rule | undefined;
  for (const rule of field.rules) {
    if (rule.rows.length > 0 && !holdsOn(rule.rows)) continue;
    if (rule.kind === 'grant') {
      if (!grant || rank(rule.form) < rank(grant.form)) grant = rule;
    } else if (!ceiling || rank(rule.form) > rank(ceiling.form)) {
      ceiling = rule;
    }
  }
  if (!grant) return { form: 'none', by: null };
  if (ceiling && rank(ceiling.form) > rank(grant.form)) return { form: ceiling.form, by: ceiling.by };
  return { form: grant.form, by: grant.by };
}

/** The one form of a field on every row, when none of its rules has a Row filter; null when it differs per row. */
export function fixedForm(field: FieldSight): Seen | null {
  return field.rules.every((rule) => rule.rows.length === 0) ? formOn(field, () => true) : null;
}

/** Whether a row is seen at all: some field of it comes in a form; a row where none does is left out. */
export function rowSeen(sight: Sight, holdsOn: (rows: readonly Condition[]) => boolean): boolean {
  return sight.fields.some((field) => formOn(field, holdsOn).form !== 'none');
}
