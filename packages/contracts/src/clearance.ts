import { type Condition, parseStored } from './rowFilter.js';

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

/** The periods a date field is grouped per, from the finest to the coarsest (DEC-SR-58). */
export const PERIODS = ['day', 'week', 'month'] as const;
export type Period = (typeof PERIODS)[number];

/**
 * A date field of the Group by of a line in totals that it lets be grouped only per this period or a coarser one, such
 * as `created_at` per week (DEC-SR-58, OP-UX-181). A date field the line groups by without one may be grouped as it
 * is, or per day, week or month, as each is coarser than the field itself.
 */
export interface GroupPeriod {
  field: string;
  per: Period;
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
  /** The date fields of its Group by that it lets be grouped only per a period or coarser; absent or empty, none. */
  periods?: readonly GroupPeriod[];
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
      for (const field of new Set([...line.groupBy, ...(line.periods ?? []).map((one) => one.field), ...line.measures.map((one) => one.field), ...line.filterOn])) fieldHere(field);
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
  /** The date fields of its Group by that it lets be grouped only per a period or coarser (DEC-SR-58). */
  periods?: readonly GroupPeriod[];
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
        const periods = (line.periods ?? []).filter((one) => line.groupBy.includes(one.field));
        totals.push({ rows: line.rows, k, groupBy: line.groupBy, ...(periods.length > 0 ? { periods } : {}), measures: line.measures, filterOn: line.filterOn, by: clearance.name });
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

// ----------------------------------------------------------------------------------------------------------------
// Names, input and suggestions, for the service that keeps Clearances and the pages that change them

/** The names `.owner` and `.datateam` take: no other Clearance has them (DEC-PL-17). */
export const AUTOMATIC_NAMES = ['owner', 'datateam'] as const;

/** The own part of the name of a Clearance or a Classification: small letters and digits, a hyphen between words. */
export const NAME_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const NAME_MAX = 60;
/** The longest description of a Clearance or a Classification, in characters. */
export const DESCRIPTION_MAX = 500;

/** Why an own name cannot be used; null when it can. */
export function nameProblem(name: unknown): string | null {
  if (typeof name !== 'string' || name.length === 0 || name.length > NAME_MAX) return `A name has 1 to ${NAME_MAX} characters.`;
  if (!NAME_PATTERN.test(name)) return 'A name has small letters and digits, with a hyphen between words, such as sales-be.';
  return null;
}

/** The Collection part of a full name, from the name of the Collection: `Credit leads` gives `credit-leads` (DEC-PL-16). */
export function collectionSlug(name: string): string {
  return (
    name
      .normalize('NFKD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'collection'
  );
}

/** The full name, as people read it: `credit-leads.sales-be`. */
export const fullName = (collectionName: string, name: string): string => `${collectionSlug(collectionName)}.${name}`;

/**
 * The personal Classifications the grants of these lines give in some form (FR-PL-27, DEC-PL-15): one a grant names, by
 * its name or as personal, or does not except when it grants every field; and the Classification of a field that a grant
 * of one Resource names, as `classificationOf` tells it. A block and a line in totals open nothing.
 */
export function personalGranted(
  lines: readonly Line[],
  personal: readonly string[],
  classificationOf: (resource: string, field: string) => string | null,
): Set<string> {
  const granted = new Set<string>();
  for (const line of lines) {
    if (line.kind !== 'grant') continue;
    const only = 'only' in line.fields ? line.fields.only : null;
    const except = 'every' in line.fields ? (line.fields.except ?? []) : [];
    const names = (list: readonly FieldItem[], name: string) => list.some((item) => ('classification' in item && item.classification === name) || 'personal' in item);
    for (const name of personal) {
      if (only ? names(only, name) : !names(except, name)) granted.add(name);
    }
    if ('resource' in line.resources) {
      for (const item of only ?? []) {
        if (!('field' in item)) continue;
        const name = classificationOf(line.resources.resource, item.field);
        if (name !== null && personal.includes(name)) granted.add(name);
      }
    }
  }
  return granted;
}

/** Whether a holder reaches wide: All Users, or an application (FR-PL-27). */
export const holdsWide = (holder: Holder): boolean => 'allUsers' in holder || 'application' in holder;

/** What a save opens of personal data, and to whom: the personal Classifications in the order of the Collection. */
export interface PersonalOpening {
  classifications: string[];
  reach: 'allUsers' | 'applications' | 'holders';
  applications: string[];
}

/**
 * What a save of a Clearance opens of personal data (DEC-PL-15, FR-PL-27), null when nothing: the personal
 * Classifications its grants give and did not give before, a new Clearance giving none before; and every one they give
 * once All Users or an application comes to hold it. Whether this reaches All Users or an application is what the save
 * asks to confirm; the Data Team is told of every opening.
 */
export function personalOpening(
  before: Pick<Clearance, 'holders' | 'lines'> | null,
  after: Pick<Clearance, 'holders' | 'lines'>,
  personal: readonly string[],
  classificationOf: (resource: string, field: string) => string | null,
): PersonalOpening | null {
  const now = personalGranted(after.lines, personal, classificationOf);
  if (now.size === 0) return null;
  const was = before ? personalGranted(before.lines, personal, classificationOf) : new Set<string>();
  const held = new Set((before?.holders ?? []).map((holder) => JSON.stringify(holder)));
  const widened = after.holders.some((holder) => holdsWide(holder) && !held.has(JSON.stringify(holder)));
  const classifications = personal.filter((name) => now.has(name) && (widened || !was.has(name)));
  if (classifications.length === 0) return null;
  const applications = after.holders.flatMap((holder) => ('application' in holder ? [holder.application] : []));
  const reach = after.holders.some((holder) => 'allUsers' in holder) ? 'allUsers' : applications.length > 0 ? 'applications' : 'holders';
  return { classifications, reach, applications };
}

const FORM_OF_GRANT: readonly GrantForm[] = ['view', 'masked', 'hashed'];
const CEILINGS: readonly CeilingForm[] = ['masked', 'hashed', 'none'];
const MEASURES: readonly MeasureKind[] = ['count', 'countDistinct', 'sum', 'average'];
const MOST_PERIODS = 100;
const MOST_LINES = 100;

type Input = Record<string, unknown>;
const isObject = (value: unknown): value is Input => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value: unknown): value is string => typeof value === 'string' && value.length > 0 && value.length <= 1024;
const texts = (value: unknown): value is string[] => Array.isArray(value) && value.every(isText);

function extra(input: Input, allowed: readonly string[], what: string): string | null {
  const key = Object.keys(input).find((one) => !allowed.includes(one));
  return key === undefined ? null : `${what} has no ${key}.`;
}

function parseResources(input: unknown): ResourcesPick | string {
  if (!isObject(input)) return 'Its resources are { every: true } with an except, or { resource }.';
  if ('resource' in input) return isText(input.resource) && Object.keys(input).length === 1 ? { resource: input.resource } : 'One Resource is { resource } with its ID.';
  if (input.every !== true) return 'Its resources are { every: true } with an except, or { resource }.';
  const wrong = extra(input, ['every', 'except'], 'Every Resource');
  if (wrong) return wrong;
  if (input.except === undefined) return { every: true };
  return texts(input.except) ? { every: true, except: input.except } : 'Its except lists the IDs of Resources.';
}

function parseItem(input: unknown): FieldItem | string {
  if (!isObject(input) || Object.keys(input).length !== 1) return 'A field item is { field }, { classification } or { personal: true }.';
  if (isText(input.field)) return { field: input.field };
  if (isText(input.classification)) return { classification: input.classification };
  if (input.personal === true) return { personal: true };
  return 'A field item is { field }, { classification } or { personal: true }.';
}

function parseItems(input: unknown): FieldItem[] | string {
  if (!Array.isArray(input)) return 'Its field items are a list.';
  const items: FieldItem[] = [];
  for (const raw of input) {
    const item = parseItem(raw);
    if (typeof item === 'string') return item;
    items.push(item);
  }
  return items;
}

function parseFields(input: unknown): FieldsPick | string {
  if (!isObject(input)) return 'Its fields are { every: true } with an except, or { only }.';
  if ('only' in input) {
    const wrong = extra(input, ['only'], 'Only some fields');
    const only = parseItems(input.only);
    return wrong ?? (typeof only === 'string' ? only : { only });
  }
  if (input.every !== true) return 'Its fields are { every: true } with an except, or { only }.';
  const wrong = extra(input, ['every', 'except'], 'Every field');
  if (wrong) return wrong;
  if (input.except === undefined) return { every: true };
  const except = parseItems(input.except);
  return typeof except === 'string' ? except : { every: true, except };
}

function parseRows(input: unknown): readonly Condition[] | string {
  return input === undefined ? [] : parseStored(input);
}

/** The periods of a line in totals as a request sends them: each date field once, with day, week or month (DEC-SR-58). */
function parsePeriods(input: unknown): GroupPeriod[] | string {
  if (input === undefined) return [];
  const wrong = `Its periods are a list of { field, per }, its per one of ${PERIODS.join(', ')}.`;
  if (!Array.isArray(input) || input.length > MOST_PERIODS) return wrong;
  const periods: GroupPeriod[] = [];
  for (const raw of input as unknown[]) {
    if (!isObject(raw) || !isText(raw.field) || !PERIODS.includes(raw.per as Period) || Object.keys(raw).length !== 2) return wrong;
    if (periods.some((one) => one.field === raw.field)) return `The field ${raw.field} has one period.`;
    periods.push({ field: raw.field, per: raw.per as Period });
  }
  return periods;
}

/** One line as a request sends it; what its rules allow is `problemsOf`. */
export function parseLine(input: unknown): Line | string {
  if (!isObject(input)) return 'A line is an object.';
  const rows = parseRows(input.rows);
  if (typeof rows === 'string') return rows;
  if (input.kind === 'totals') {
    const wrong = extra(input, ['kind', 'resource', 'rows', 'k', 'groupBy', 'periods', 'measures', 'filterOn'], 'A line in totals');
    if (wrong) return wrong;
    if (!isText(input.resource)) return 'A line in totals names one Resource.';
    const k = input.k === undefined ? DEFAULT_K : input.k;
    if (typeof k !== 'number') return 'Its smallest group is a whole number from 1.';
    const groupBy = input.groupBy ?? [];
    const filterOn = input.filterOn ?? [];
    if (!texts(groupBy) || !texts(filterOn)) return 'Group by and filter on list the names of fields.';
    if (!Array.isArray(input.measures ?? [])) return 'Its measures are a list.';
    const measures: Measure[] = [];
    for (const raw of (input.measures ?? []) as unknown[]) {
      if (!isObject(raw) || !isText(raw.field) || !MEASURES.includes(raw.measure as MeasureKind) || Object.keys(raw).length !== 2) {
        return `A measure is { field, measure }, its measure one of ${MEASURES.join(', ')}.`;
      }
      measures.push({ field: raw.field, measure: raw.measure as MeasureKind });
    }
    const periods = parsePeriods(input.periods);
    if (typeof periods === 'string') return periods;
    return { kind: 'totals', resource: input.resource, rows, k, groupBy, ...(periods.length > 0 ? { periods } : {}), measures, filterOn };
  }
  if (input.kind !== 'grant' && input.kind !== 'block') return 'A line is a grant, a block or totals.';
  const resources = parseResources(input.resources);
  if (typeof resources === 'string') return resources;
  const fields = parseFields(input.fields);
  if (typeof fields === 'string') return fields;
  if (input.kind === 'grant') {
    const wrong = extra(input, ['kind', 'resources', 'rows', 'fields', 'form'], 'A grant');
    if (wrong) return wrong;
    if (!FORM_OF_GRANT.includes(input.form as GrantForm)) return `A grant gives one of ${FORM_OF_GRANT.join(', ')}.`;
    return { kind: 'grant', resources, rows, fields, form: input.form as GrantForm };
  }
  const wrong = extra(input, ['kind', 'resources', 'rows', 'fields', 'ceiling'], 'A block');
  if (wrong) return wrong;
  if (!CEILINGS.includes(input.ceiling as CeilingForm)) return `A block lets through at most one of ${CEILINGS.join(', ')}.`;
  return { kind: 'block', resources, rows, fields, ceiling: input.ceiling as CeilingForm };
}

/** The lines of a Clearance as a request sends them, at most 100. */
export function parseLines(input: unknown): Line[] | string {
  if (!Array.isArray(input)) return 'The lines are a list.';
  if (input.length > MOST_LINES) return `A Clearance has at most ${MOST_LINES} lines.`;
  const lines: Line[] = [];
  for (const [index, raw] of input.entries()) {
    const line = parseLine(raw);
    if (typeof line === 'string') return `Line ${index + 1}: ${line}`;
    lines.push(line);
  }
  return lines;
}

/** The holders of a Clearance as a request sends them, each once. */
export function parseHolders(input: unknown): Holder[] | string {
  if (!Array.isArray(input)) return 'The holders are a list.';
  const holders: Holder[] = [];
  const seen = new Set<string>();
  for (const raw of input) {
    if (!isObject(raw) || Object.keys(raw).length !== 1) return 'A holder is { user }, { group }, { allUsers: true } or { application }.';
    let holder: Holder;
    if (isText(raw.user)) holder = { user: raw.user };
    else if (isText(raw.group)) holder = { group: raw.group };
    else if (raw.allUsers === true) holder = { allUsers: true };
    else if (isText(raw.application)) holder = { application: raw.application };
    else return 'A holder is { user }, { group }, { allUsers: true } or { application }.';
    const key = JSON.stringify(holder);
    if (!seen.has(key)) holders.push(holder);
    seen.add(key);
  }
  return holders;
}

/** Why Data Hub suggests a Classification for a field of today (DEC-PL-25). */
export type SuggestionWhy = 'email' | 'phone' | 'name' | 'hidden' | null;
export interface Suggestion {
  /** `personal-data`, `common`, or null for Not Offered. */
  classification: string | null;
  why: SuggestionWhy;
}

const EMAIL = /(^|_)(e_?mail|email_address|mail)(_|$)/;
const PHONE = /(^|_)(phone|telephone|tel|mobile|gsm|phone_number)(_|$)/;
const NAME = /(^|_)(first_?name|last_?name|full_?name|surname|family_?name|given_?name|contact_name|customer_name|person_name)(_|$)/;

/**
 * The Classification Data Hub suggests for a field of today, from its name (DEC-PL-25, FR-PL-21): an email, a phone
 * number or the name of a person `personal-data`, a field hidden today Not Offered, the rest `common`. Its Owner
 * confirms or changes it; reading its values as well comes later.
 */
export function suggestClassification(field: { name: string; hidden: boolean }): Suggestion {
  if (field.hidden) return { classification: null, why: 'hidden' };
  const name = field.name.toLowerCase();
  if (EMAIL.test(name)) return { classification: PERSONAL_DATA, why: 'email' };
  if (PHONE.test(name)) return { classification: PERSONAL_DATA, why: 'phone' };
  if (NAME.test(name)) return { classification: PERSONAL_DATA, why: 'name' };
  return { classification: COMMON, why: null };
}

/** How the fields of a Classification look masked, as its Owner chose (FR-PL-31). */
export const MASK_PATTERNS = ['everything', 'firstLetter', 'lastTwo', 'firstLetterAndDomain', 'domainOnly'] as const;
export type MaskPattern = (typeof MASK_PATTERNS)[number];
/** The hash of a Classification: own, which matches only within its Collection, or linkable, the same everywhere (DEC-PL-19). */
export const HASH_KINDS = ['own', 'linkable'] as const;
export type HashKind = (typeof HASH_KINDS)[number];
