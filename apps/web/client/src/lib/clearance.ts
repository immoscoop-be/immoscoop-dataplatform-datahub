import {
  type Clearance,
  COMMON,
  DEFAULT_K,
  type FieldItem,
  type FieldsPick,
  type HashKind,
  type Holder,
  holdsWide,
  type Line,
  type MaskPattern,
  type MeasureKind,
  parseHolders,
  parseLines,
  PERSONAL_DATA,
  personalGranted,
  type Problem,
  problemsOf,
  type ResourcesPick,
  type Suggestion,
} from '@datahub/contracts/clearance';
import type { LockReason } from '@datahub/contracts/hidden-fields';
import { type Permissions, reach } from '@datahub/contracts/permissions';
import { t } from '@datahub/ui/foundations/texts.svelte.js';
import type { LogEntry } from './catalogue.js';

/**
 * Clearance in the web app (FR-PL-25 to FR-PL-32): the state of Who sees a Collection as catalogue sends it
 * (TR-PL-14), and what its pages say of it. What someone sees is worked out by catalogue, from the one function of
 * `@datahub/contracts/clearance`; nothing here decides it.
 */

/** A Clearance as catalogue sends it. */
export interface ClearanceView {
  id: string;
  /** Its own name, such as `sales-be`. */
  name: string;
  /** With its Collection: `credit-leads.sales-be`. */
  fullName: string;
  automatic: 'owner' | 'datateam' | null;
  forApplications: boolean;
  /** Why it exists, in the words of its Owner (DEC-PL-28). */
  description: string;
  holders: Holder[];
  lines: Line[];
  createdAt: string;
  updatedAt: string;
  updatedByName: string | null;
  problems: Problem[];
}

/** A Classification as catalogue sends it (FR-PL-31). */
export interface ClassificationView {
  name: string;
  fullName: string;
  description: string;
  personal: boolean;
  mask: MaskPattern;
  hash: HashKind;
  /** `common` and `personal-data` (DEC-PL-19). */
  fixed: boolean;
  fields: number;
  /** The full names of the Clearances whose lines name it. */
  namedIn: string[];
}

/** A field of a Resource with its Classification, null while Not Offered (DEC-PL-20). */
export interface FieldLabel {
  field: string;
  classification: string | null;
  /** Someone gave it one, or made it Not Offered on purpose. */
  labelled: boolean;
  /** What Data Hub suggests while its Resource is not confirmed (DEC-PL-25). */
  suggestion: Suggestion | null;
  /** What the Resource stands on: never Not Offered (DEC-RC-47). */
  locked: LockReason[];
}

export interface ResourceLabels {
  id: string;
  displayName: string;
  published: boolean;
  confirmed: { byName: string; at: string } | null;
  fields: FieldLabel[];
}

/** Everything Who sees a Collection reads (FR-PL-25). */
export interface ClearanceState {
  collection: { id: string; name: string; ownerUnitId: string; visibility: string; startedAt: string | null };
  classifications: ClassificationView[];
  clearances: ClearanceView[];
  resources: ResourceLabels[];
}

/** The form a field comes in, as Test shows it; `rows` when it differs per row. */
export type TestForm = 'view' | 'masked' | 'hashed' | 'totals' | 'none' | 'rows';

/** What someone sees of each Resource of the Collection (FR-PL-29). */
export interface TestResult {
  resources: {
    id: string;
    displayName: string;
    fields: { field: string; classification: string | null; form: TestForm; by: string | null }[];
    totals: { k: number; by: string }[];
  }[];
  /** The full names of the Clearances the runner holds. */
  held?: string[];
  /** The Groups of the runner that hold a Clearance of the Collection, `.datateam` among them. */
  through?: string[];
  /** The User Test ran as, when it started from one User by their ID (DEC-PL-35). */
  user?: { id: string; name: string; active: boolean };
}

/**
 * Who Test runs as: a User with their Groups, anyone (no Group: All Users), or an application; or one User by their ID
 * alone, whose Groups catalogue asks identity (DEC-PL-35).
 */
export type TestRunner = { user?: string; groups: string[] } | { user: string } | { application: string };

/** What a Group, or All Users, holds of the Collection: its Clearances, and whether it opens personal data (FR-PL-30). */
export interface MovementHolding {
  clearances: { id: string; fullName: string }[];
  personal: boolean;
}

/** Someone who joined or left a Group that holds a Clearance of the Collection (FR-PL-30). */
export interface Movement extends MovementHolding {
  group: string;
  at: string;
  kind: 'joined' | 'left';
  /** Their fixed Google ID and name once they signed in, else null and their address. */
  person: { id: string | null; name: string };
  /** Who added them or took them off; null for Data Hub itself. */
  by: string | null;
}

/** Movements of a Collection since a moment: who joined or left, and how many came into All Users per day, counted. */
export interface Movements {
  since: string;
  movements: Movement[];
  newUsers: (MovementHolding & { day: string; count: number })[];
}

/** A change to one Clearance not saved yet, which Test shows (DEC-PL-29). */
export interface Unsaved {
  id: string;
  fullName: string;
  holders?: Holder[];
  lines?: Line[];
}

/** A new Clearance, as it is sent. */
export interface NewClearance {
  name: string;
  forApplications: boolean;
  description: string;
  holders: Holder[];
  lines: Line[];
}

export interface ClearanceChange {
  name?: string;
  description?: string;
  holders?: Holder[];
  lines?: Line[];
}

export interface NewClassification {
  name: string;
  description: string;
  personal: boolean;
  mask: MaskPattern;
  hash: HashKind;
}

/**
 * Whether the User may manage the Clearances of a Collection (`clearances.manage`, DEC-PL-27): on every Collection,
 * or on those of their Owner Units. catalogue decides; this only says which pages to offer.
 */
export function mayManageClearances(permissions: Permissions, ownerUnitId: string, groups: readonly string[]): boolean {
  const far = reach(permissions, 'clearances.manage');
  return far === 'every' || (far === 'theirs' && groups.includes(ownerUnitId));
}

// ----------------------------------------------------------------------------------------------------------------
// The list of Clearances

/** Its number of lines, per kind: "1 grant · 1 aggregate line". */
export function lineTally(lines: readonly Line[]): string {
  const count = (kind: Line['kind']) => lines.filter((line) => line.kind === kind).length;
  const parts = [
    count('grant') > 0 ? t('clearance.lines.grants', { count: count('grant') }) : null,
    count('block') > 0 ? t('clearance.lines.blocks', { count: count('block') }) : null,
    count('totals') > 0 ? t('clearance.lines.totals', { count: count('totals') }) : null,
  ].filter((part): part is string => part !== null);
  return parts.length > 0 ? parts.join(' · ') : t('clearance.lines.none');
}

const FORM_WORDS = {
  view: 'clearance.form.view',
  masked: 'clearance.form.masked',
  hashed: 'clearance.form.hashed',
  none: 'clearance.form.none',
  totals: 'clearance.form.totals',
  rows: 'clearance.form.rows',
} as const;

/** The word of a form: view, masked, hashed, not seen, in totals, or per row. */
export const formWord = (form: TestForm): string => t(FORM_WORDS[form]);

/** One field item of a line in words: a field by its name, a Classification, or every personal one. */
export function itemWord(item: FieldItem): string {
  if ('field' in item) return item.field;
  if ('classification' in item) return item.classification;
  return t('clearance.fields.personal');
}

/** The fields of a line in words: every field, every field but some, or the ones it names. */
export function fieldsWords(fields: FieldsPick): string {
  if ('only' in fields) {
    if (fields.only.length === 0) return t('clearance.fields.nothing');
    const named = fields.only.flatMap((item) => ('classification' in item ? [item.classification] : []));
    // Only Classifications: "every common field".
    if (named.length === fields.only.length) return t('clearance.fields.of', { classifications: named.join(', ') });
    return fields.only.map(itemWord).join(', ');
  }
  const except = fields.except ?? [];
  return except.length > 0 ? t('clearance.fields.everyExcept', { except: except.map(itemWord).join(', ') }) : t('clearance.fields.every');
}

/** The Resources of a line in words. */
export function resourcesWords(resources: ResourcesPick, nameOf: (id: string) => string): string {
  if ('resource' in resources) return nameOf(resources.resource);
  const except = resources.except ?? [];
  return except.length > 0 ? t('clearance.resources.everyExcept', { except: except.map(nameOf).join(', ') }) : t('clearance.resources.every');
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const everything = (line: Line) =>
  line.kind === 'grant' && 'every' in line.resources && !(line.resources.except?.length) && line.rows.length === 0 && 'every' in line.fields && !(line.fields.except?.length);

/**
 * How a line on some rows says its rows, after what it gives: "on some rows" unless another way is given, such as its
 * condition on Groups (DEC-UX-461).
 */
export type RowsSaid = (said: string, line: Line) => string;

/** One line in the words of "What it gives". */
function lineGives(line: Line, nameOf: (id: string) => string, rows?: RowsSaid): string {
  if (line.kind === 'totals') return t('clearance.gives.totals', { resource: nameOf(line.resource) });
  const fields = fieldsWords(line.fields);
  let said =
    line.kind === 'grant'
      ? line.form === 'view'
        ? fields
        : t('clearance.gives.formed', { fields, form: formWord(line.form) })
      : line.ceiling === 'none'
        ? t('clearance.gives.never', { fields })
        : t('clearance.gives.atMost', { fields, form: formWord(line.ceiling) });
  if (line.rows.length > 0) said = rows ? rows(said, line) : t('clearance.gives.someRows', { said });
  if ('resource' in line.resources || (line.resources.except?.length ?? 0) > 0) said = t('clearance.gives.where', { said, resources: resourcesWords(line.resources, nameOf) });
  return said;
}

/**
 * What a Clearance gives, in the words of Data Hub, written from its lines (DEC-PL-28): "View on everything", a line
 * per clause; `.datateam` "View on everything, never capped". The rows of a line are "on some rows", unless `rows`
 * says them otherwise.
 */
export function givesOf(clearance: Pick<ClearanceView, 'automatic' | 'lines'>, nameOf: (id: string) => string, rows?: RowsSaid): string {
  if (clearance.automatic === 'datateam') return t('clearance.gives.datateam');
  if (clearance.lines.length === 0) return t('clearance.gives.nothing');
  return capital(givesWords(clearance.lines, nameOf, rows));
}

/** What lines give, as in "What it gives", without its capital: for the middle of a sentence. */
export function givesWords(lines: readonly Line[], nameOf: (id: string) => string, rows?: RowsSaid): string {
  return lines.map((line) => (everything(line) ? t('clearance.gives.everything') : lineGives(line, nameOf, rows))).join('; ');
}

/** The Clearances for people, then those for applications, `.owner` and `.datateam` first, as catalogue orders them. */
export function groupedClearances(clearances: readonly ClearanceView[]): { people: ClearanceView[]; applications: ClearanceView[] } {
  return { people: clearances.filter((one) => !one.forApplications), applications: clearances.filter((one) => one.forApplications) };
}

// ----------------------------------------------------------------------------------------------------------------
// The Classifications of fields

/** The Classification a field has, or would have once confirmed: its own, else what Data Hub suggests. */
export function labelOf(field: FieldLabel): string | null {
  return field.labelled || !field.suggestion ? field.classification : field.suggestion.classification;
}

/** Whether a field shows a suggestion still to confirm. */
export const suggested = (field: FieldLabel): boolean => !field.labelled && field.suggestion !== null;

/** The fields of the confirmed Resources that nobody labelled yet: new fields from dbt, Not Offered (FR-PL-32). */
export function notOfferedYet(state: ClearanceState): { resource: ResourceLabels; field: FieldLabel }[] {
  return state.resources.flatMap((resource) => (resource.confirmed ? resource.fields.filter((field) => !field.labelled).map((field) => ({ resource, field })) : []));
}

/** How many Resources of the Collection are confirmed; Clearance starts once all are (DEC-PL-25). */
export function confirmProgress(state: Pick<ClearanceState, 'resources'>): { confirmed: number; total: number } {
  return { confirmed: state.resources.filter((resource) => resource.confirmed).length, total: state.resources.length };
}

/** The fields of a Resource per Classification they have or would have: common, personal and Not Offered. */
export function labelTally(fields: readonly FieldLabel[], classifications: readonly Pick<ClassificationView, 'name' | 'personal'>[]): { common: number; personal: number; notOffered: number; other: number } {
  const personal = new Set(classifications.filter((one) => one.personal).map((one) => one.name));
  const tally = { common: 0, personal: 0, notOffered: 0, other: 0 };
  for (const field of fields) {
    const label = labelOf(field);
    if (label === null) tally.notOffered += 1;
    else if (label === COMMON) tally.common += 1;
    else if (personal.has(label)) tally.personal += 1;
    else tally.other += 1;
  }
  return tally;
}

/** Why Data Hub suggests what it suggests, in words; null for a plain common. */
export function suggestionWhy(suggestion: Suggestion): string | null {
  switch (suggestion.why) {
    case 'email':
      return t('clearance.label.why.email');
    case 'phone':
      return t('clearance.label.why.phone');
    case 'name':
      return t('clearance.label.why.name');
    case 'hidden':
      return t('clearance.label.why.hidden');
    default:
      return null;
  }
}

/** Whether a Classification is personal data: the fixed `personal-data` always, `common` never. */
export function isPersonal(name: string | null, classifications: readonly Pick<ClassificationView, 'name' | 'personal'>[]): boolean {
  if (name === null) return false;
  if (name === PERSONAL_DATA) return true;
  return classifications.find((one) => one.name === name)?.personal ?? false;
}

/** How a field of a Classification looks masked, as an example (FR-PL-31). */
export const MASK_EXAMPLES: Readonly<Record<MaskPattern, string>> = {
  everything: '••••',
  firstLetter: 'J•••',
  lastTwo: '••12',
  firstLetterAndDomain: 'j••@example.com',
  domainOnly: '•••@example.com',
};

const MASK_WORDS = {
  everything: 'clearance.mask.everything',
  firstLetter: 'clearance.mask.firstLetter',
  lastTwo: 'clearance.mask.lastTwo',
  firstLetterAndDomain: 'clearance.mask.firstLetterAndDomain',
  domainOnly: 'clearance.mask.domainOnly',
} as const;

export const maskWord = (mask: MaskPattern): string => t(MASK_WORDS[mask]);

// ----------------------------------------------------------------------------------------------------------------
// Saving

const holderKey = (holder: Holder): string => JSON.stringify(holder);

/** Whether two lists of holders are the same, in any order. */
export function sameHolders(a: readonly Holder[], b: readonly Holder[]): boolean {
  const left = new Set(a.map(holderKey));
  return a.length === b.length && b.every((holder) => left.has(holderKey(holder)));
}

/** Whether two lists of lines are the same. */
export const sameLines = (a: readonly Line[], b: readonly Line[]): boolean => JSON.stringify(a) === JSON.stringify(b);

/**
 * The personal Classifications that saving opens to All Users or to an application: those a grant gives after and not
 * before, or all it gives once it reaches wide, by the rule catalogue tells the Data Team by (`personalGranted`). Saving
 * them asks first, and the Data Team is told (FR-PL-27, DEC-PL-15).
 */
export function opensPersonalWide(
  before: { holders: readonly Holder[]; lines: readonly Line[] },
  after: { holders: readonly Holder[]; lines: readonly Line[] },
  state: Pick<ClearanceState, 'classifications' | 'resources'>,
): string[] {
  if (!after.holders.some(holdsWide)) return [];
  const personal = state.classifications.filter((one) => one.personal).map((one) => one.name);
  const classificationOf = (resource: string, field: string): string | null => {
    const label = state.resources.find((one) => one.id === resource)?.fields.find((one) => one.field === field);
    return label ? labelOf(label) : null;
  };
  const now = personalGranted(after.lines, personal, classificationOf);
  const was = before.holders.some(holdsWide) ? personalGranted(before.lines, personal, classificationOf) : new Set<string>();
  return [...now].filter((name) => !was.has(name));
}

/** The sentence of what saving a changed Clearance does, for its holders (FR-PL-27). */
export function saveSentence(before: Pick<ClearanceView, 'holders' | 'lines' | 'name' | 'description'>, after: Pick<ClearanceView, 'holders' | 'lines' | 'name' | 'description'>): string {
  const changes = [
    !sameLines(before.lines, after.lines) ? t('clearance.save.lines') : null,
    !sameHolders(before.holders, after.holders) ? t('clearance.save.holders') : null,
    before.name !== after.name ? t('clearance.save.name') : null,
    before.description !== after.description ? t('clearance.save.description') : null,
  ].filter((one): one is string => one !== null);
  return t('clearance.save.sentence', { count: changes.length, what: changes.join(', ') });
}

// ----------------------------------------------------------------------------------------------------------------
// New Clearances

export type Template = 'company' | 'group' | 'empty';

/** What a new Clearance starts from (FR-PL-28): `common` on every Resource, every row, to All Users or a Group; or nothing. */
export function templateLines(template: Template): Line[] {
  if (template === 'empty') return [];
  return [{ kind: 'grant', resources: { every: true }, rows: [], fields: { only: [{ classification: COMMON }] }, form: 'view' }];
}

export function templateHolders(template: Template, group?: string): Holder[] {
  if (template === 'company') return [{ allUsers: true }];
  if (template === 'group' && group) return [{ group }];
  return [];
}

/** A new line of a kind, as the buttons Grant, Block and Aggregate add it. */
export function newLine(kind: Line['kind'], firstResource: string | undefined): Line {
  if (kind === 'grant') return { kind: 'grant', resources: { every: true }, rows: [], fields: { only: [{ classification: COMMON }] }, form: 'view' };
  if (kind === 'block') return { kind: 'block', resources: { every: true }, rows: [], fields: { only: [{ personal: true }] }, ceiling: 'masked' };
  return { kind: 'totals', resource: firstResource ?? '', rows: [], k: 5, groupBy: [], measures: [], filterOn: [] };
}

// ----------------------------------------------------------------------------------------------------------------
// Editing a line (DEC-UX-441)

/** Whether two field items are the same. */
export const sameItem = (a: FieldItem, b: FieldItem): boolean => JSON.stringify(a) === JSON.stringify(b);

/** How a line picks its Resources: every one, every one but some, or one. */
export type ResourcesMode = 'every' | 'except' | 'one';
export const resourcesMode = (resources: ResourcesPick): ResourcesMode => ('resource' in resources ? 'one' : resources.except !== undefined ? 'except' : 'every');

/** How a line picks its fields: every field, every field but some, or only some. */
export type FieldsMode = 'every' | 'except' | 'only';
export const fieldsMode = (fields: FieldsPick): FieldsMode => ('only' in fields ? 'only' : fields.except !== undefined ? 'except' : 'every');

/** The one Resource of a line, or none for a line on Every Resource. */
export const lineResource = (line: Line): string | null => (line.kind === 'totals' ? line.resource : 'resource' in line.resources ? line.resources.resource : null);

/** Fields by their name and a Row filter need one Resource: a line on Every Resource drops them. */
function onEvery(fields: FieldsPick): FieldsPick {
  if ('only' in fields) return { only: fields.only.filter((item) => !('field' in item)) };
  return fields.except === undefined ? fields : { every: true, except: fields.except.filter((item) => !('field' in item)) };
}

/** A block names what it caps: it has no except (TR-PL-12). */
const withoutExcept = <T extends ResourcesPick | FieldsPick>(pick: T): T => ('every' in pick ? ({ every: true } as T) : pick);

/**
 * The line as another kind, as its verb is changed: a grant and a block keep their Resources, rows and fields, a block
 * without except; an aggregate line keeps one Resource and its rows, and gets the fields of a new line when it goes.
 */
export function withKind(line: Line, kind: Line['kind'], firstResource: string | undefined): Line {
  if (line.kind === kind) return line;
  if (kind === 'totals') {
    const one = lineResource(line);
    return { kind: 'totals', resource: one ?? firstResource ?? '', rows: one ? line.rows : [], k: DEFAULT_K, groupBy: [], measures: [], filterOn: [] };
  }
  const fresh = newLine(kind, firstResource) as Exclude<Line, { kind: 'totals' }>;
  const base = line.kind === 'totals' ? { resources: { resource: line.resource }, rows: line.rows, fields: fresh.fields } : { resources: line.resources, rows: line.rows, fields: line.fields };
  if (kind === 'grant') return { kind: 'grant', ...base, form: line.kind === 'block' && line.ceiling !== 'none' ? line.ceiling : 'view' };
  return {
    kind: 'block',
    resources: withoutExcept(base.resources),
    rows: base.rows,
    fields: withoutExcept(base.fields),
    ceiling: line.kind === 'grant' && line.form !== 'view' ? line.form : 'masked',
  };
}

/** The line on other Resources: on Every Resource without its Row filter and its fields by name; an aggregate line starts over on another. */
export function withResources(line: Line, resources: ResourcesPick): Line {
  if (line.kind === 'totals') {
    if (!('resource' in resources) || resources.resource === line.resource) return line;
    return { ...line, resource: resources.resource, rows: [], groupBy: [], measures: [], filterOn: [] };
  }
  const before = lineResource(line);
  if ('resource' in resources) {
    if (before === resources.resource) return line;
    return { ...line, resources, rows: [], fields: before === null ? line.fields : onEvery(line.fields) };
  }
  return { ...line, resources: line.kind === 'block' ? withoutExcept(resources) : resources, rows: [], fields: onEvery(line.fields) };
}

/** The Resource in or out of the except of a line on Every Resource. */
export function toggleExceptResource(resources: ResourcesPick, id: string): ResourcesPick {
  if ('resource' in resources) return resources;
  const except = resources.except ?? [];
  return { every: true, except: except.includes(id) ? except.filter((one) => one !== id) : [...except, id] };
}

/** The fields of a line in another mode: every field, every field except (none yet), or only some, starting with none. */
export function withFieldsMode(fields: FieldsPick, mode: FieldsMode): FieldsPick {
  if (fieldsMode(fields) === mode) return fields;
  if (mode === 'every') return { every: true };
  if (mode === 'except') return { every: true, except: [] };
  return { only: [] };
}

/** One item in or out of the fields of a line: of its only, or of its except; on every field, it becomes the only item. */
export function toggleItem(fields: FieldsPick, item: FieldItem): FieldsPick {
  const flip = (list: readonly FieldItem[]) => (list.some((one) => sameItem(one, item)) ? list.filter((one) => !sameItem(one, item)) : [...list, item]);
  if ('only' in fields) return { only: flip(fields.only) };
  if (fields.except !== undefined) return { every: true, except: flip(fields.except) };
  return { only: [item] };
}

/** Whether the fields of a line name an item, in its only or its except. */
export const namesItem = (fields: FieldsPick, item: FieldItem): boolean => ('only' in fields ? fields.only : (fields.except ?? [])).some((one) => sameItem(one, item));

/** A field in or out of a list of an aggregate line: group by or filter on. */
export const toggleName = (list: readonly string[], name: string): string[] => (list.includes(name) ? list.filter((one) => one !== name) : [...list, name]);

/** The measures of an aggregate line with one changed, added or taken off. */
export function withMeasure(measures: readonly { field: string; measure: MeasureKind }[], at: number, measure: { field: string; measure: MeasureKind } | null): { field: string; measure: MeasureKind }[] {
  if (at >= measures.length) return measure ? [...measures, measure] : [...measures];
  return measure ? measures.map((one, index) => (index === at ? measure : one)) : measures.filter((_, index) => index !== at);
}

/** What the rules of a Clearance say of a draft, worked out as catalogue does it on Save (TR-PL-12). */
export function draftProblems(draft: Pick<ClearanceView, 'holders' | 'lines' | 'automatic'> & { name: string }, state: Pick<ClearanceState, 'resources' | 'classifications'>): Problem[] {
  const clearance: Clearance = { name: draft.name, automatic: draft.automatic, holders: draft.holders, lines: draft.lines };
  return problemsOf(clearance, {
    resources: state.resources.map((resource) => ({ id: resource.id, published: resource.published, fields: resource.fields.map((field) => ({ name: field.field, classification: field.classification })) })),
    classifications: state.classifications.map((one) => ({ name: one.name, personal: one.personal })),
  });
}

// ----------------------------------------------------------------------------------------------------------------
// Test

/** A holder as a column of Test: who it is and how Test runs as them. */
export interface TestColumn {
  key: string;
  kind: 'datateam' | 'owner' | 'allUsers' | 'group' | 'user' | 'application';
  /** The Group, User or application it is, by its ID or name. */
  id: string;
  runner: TestRunner;
}

/** Every holder of a Clearance of the Collection, once: the Data Team, the Owner Unit, All Users, Groups, Users, applications. */
export function testColumns(state: Pick<ClearanceState, 'collection' | 'clearances'>): TestColumn[] {
  const columns: TestColumn[] = [
    { key: 'datateam', kind: 'datateam', id: '.datateam', runner: { groups: ['.datateam'] } },
    { key: `group:${state.collection.ownerUnitId}`, kind: 'owner', id: state.collection.ownerUnitId, runner: { groups: [state.collection.ownerUnitId] } },
  ];
  const seen = new Set(columns.map((column) => column.key));
  const add = (column: TestColumn) => {
    if (!seen.has(column.key)) columns.push(column);
    seen.add(column.key);
  };
  for (const clearance of state.clearances) {
    if (clearance.automatic) continue;
    for (const holder of clearance.holders) {
      if ('allUsers' in holder) add({ key: 'allUsers', kind: 'allUsers', id: '', runner: { groups: [] } });
      else if ('group' in holder) add({ key: `group:${holder.group}`, kind: 'group', id: holder.group, runner: { groups: [holder.group] } });
      else if ('user' in holder) add({ key: `user:${holder.user}`, kind: 'user', id: holder.user, runner: { user: holder.user, groups: [] } });
      else add({ key: `application:${holder.application}`, kind: 'application', id: holder.application, runner: { application: holder.application } });
    }
  }
  const order = { datateam: 0, owner: 1, allUsers: 2, group: 3, user: 4, application: 5 } as const;
  return columns.sort((a, b) => order[a.kind] - order[b.kind]);
}

/** The fields of one Resource of a test, grouped by what they get and through which Clearance, in the order they come. */
export function groupedForms(fields: TestResult['resources'][number]['fields']): { fields: string[]; form: TestForm; by: string | null }[] {
  const groups: { fields: string[]; form: TestForm; by: string | null }[] = [];
  for (const field of fields) {
    const same = groups.find((group) => group.form === field.form && group.by === field.by);
    if (same) same.fields.push(field.field);
    else groups.push({ fields: [field.field], form: field.form, by: field.by });
  }
  return groups;
}

// ----------------------------------------------------------------------------------------------------------------
// One Classification

/** A line in a few words, as Named in lists it: "Grant view · Every Resource · on some rows". */
export function lineWords(line: Line, nameOf: (id: string) => string): string {
  if (line.kind === 'totals') return [lineVerb(line), nameOf(line.resource), ...(line.rows.length > 0 ? [t('clearance.line.someRows')] : [])].join(' · ');
  return [lineVerb(line), capital(resourcesWords(line.resources, nameOf)), ...(line.rows.length > 0 ? [t('clearance.line.someRows')] : [])].join(' · ');
}

/** The verb and form of a line, as on top of its card: "Grant view", "Block at most masked", "Only totals". */
export function lineVerb(line: Line): string {
  if (line.kind === 'totals') return t('clearance.line.totals');
  return line.kind === 'grant' ? t('clearance.line.grant', { form: formWord(line.form) }) : t('clearance.line.block', { form: formWord(line.ceiling) });
}

/** The lines that name a Classification: by its name, or as every personal Classification when it is personal (FR-PL-31). */
export function linesNaming(clearances: readonly ClearanceView[], classification: Pick<ClassificationView, 'name' | 'personal'>): { clearance: ClearanceView; line: Line; personal: boolean }[] {
  const found: { clearance: ClearanceView; line: Line; personal: boolean }[] = [];
  for (const clearance of clearances) {
    for (const line of clearance.lines) {
      if (line.kind === 'totals') continue;
      const items = 'only' in line.fields ? line.fields.only : (line.fields.except ?? []);
      if (items.some((item) => 'classification' in item && item.classification === classification.name)) found.push({ clearance, line, personal: false });
      else if (classification.personal && items.some((item) => 'personal' in item)) found.push({ clearance, line, personal: true });
    }
  }
  return found;
}

// ----------------------------------------------------------------------------------------------------------------
// History (DEC-PL-42)

/**
 * One change of the lines of a Clearance, as its History says it: a line added or taken off, or one aspect of a line
 * that changed, as its card shows them: its verb and form, its Resources, its rows and its fields, and for an aggregate
 * line its smallest group and its lists.
 */
export type LineChange =
  | { change: 'added' | 'removed'; line: Line }
  | { change: 'verb' | 'resources' | 'rows' | 'fields' | 'k' | 'groupBy' | 'measures' | 'filterOn'; before: Line; after: Line };

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);
const aggregate = (line: Line): boolean => line.kind === 'totals';
const placeOf = (line: Line): string => (line.kind === 'totals' ? line.resource : JSON.stringify(line.resources));

/** What changed of one line, aspect by aspect, in the order its card shows them. */
function aspectsOf(before: Line, after: Line): LineChange[] {
  const changes: LineChange['change'][] = [];
  if (before.kind === 'totals' && after.kind === 'totals') {
    if (before.resource !== after.resource) changes.push('resources');
    if (!same(before.rows, after.rows)) changes.push('rows');
    if (before.k !== after.k) changes.push('k');
    if (!same(before.groupBy, after.groupBy)) changes.push('groupBy');
    if (!same(before.measures, after.measures)) changes.push('measures');
    if (!same(before.filterOn, after.filterOn)) changes.push('filterOn');
  } else if (before.kind !== 'totals' && after.kind !== 'totals') {
    const formOf = (line: typeof before) => (line.kind === 'grant' ? line.form : line.ceiling);
    if (before.kind !== after.kind || formOf(before) !== formOf(after)) changes.push('verb');
    if (!same(before.resources, after.resources)) changes.push('resources');
    if (!same(before.rows, after.rows)) changes.push('rows');
    if (!same(before.fields, after.fields)) changes.push('fields');
  } else {
    return [
      { change: 'added', line: after },
      { change: 'removed', line: before },
    ];
  }
  return changes.map((change) => ({ change, before, after }) as LineChange);
}

/**
 * Which lines changed between the lines of a Clearance before and after a save, and how (DEC-PL-42). Lines have no
 * order (DEC-UX-441): a line in both is unchanged, wherever it stands. Of the others, an aggregate line or another on the
 * same Resources is that line changed; then the first one left before is the first one left after of its kind, as a card
 * is changed where it stands. What is left was taken off, or added. Added first, then changed, then taken off.
 */
export function lineChanges(before: readonly Line[], after: readonly Line[]): LineChange[] {
  const left = [...before];
  const right = [...after];
  const pairs: [Line, Line][] = [];
  const pair = (match: (was: Line, is: Line) => boolean) => {
    for (const was of [...left]) {
      const at = right.findIndex((is) => match(was, is));
      if (at < 0) continue;
      const [is] = right.splice(at, 1);
      left.splice(left.indexOf(was), 1);
      if (is && !same(was, is)) pairs.push([was, is]);
    }
  };
  pair(same);
  pair((was, is) => aggregate(was) === aggregate(is) && placeOf(was) === placeOf(is));
  pair((was, is) => aggregate(was) === aggregate(is));
  return [
    ...right.map((line): LineChange => ({ change: 'added', line })),
    ...pairs.flatMap(([was, is]) => aspectsOf(was, is)),
    ...left.map((line): LineChange => ({ change: 'removed', line })),
  ];
}

/** Which holders a save added and took off, each in its own order. */
export function holderChanges(before: readonly Holder[], after: readonly Holder[]): { added: Holder[]; removed: Holder[] } {
  const had = new Set(before.map(holderKey));
  const has = new Set(after.map(holderKey));
  return { added: after.filter((holder) => !had.has(holderKey(holder))), removed: before.filter((holder) => !has.has(holderKey(holder))) };
}

/** How a History names what its entries keep by ID: a Resource of the Collection, undefined once it left; a holder. */
export interface HistoryNames {
  resource: (id: string) => string | undefined;
  holder: (holder: Holder) => string;
}

/** A value the Log keeps as JSON, read back; undefined when it is not there or cannot be read. */
function keptJson(text: string | undefined): unknown {
  if (text === undefined) return undefined;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

function keptLines(text: string | undefined): Line[] | undefined {
  const value = keptJson(text);
  const lines = value === undefined ? undefined : parseLines(value);
  return Array.isArray(lines) ? lines : undefined;
}

function keptHolders(text: string | undefined): Holder[] | undefined {
  const value = keptJson(text);
  const holders = value === undefined ? undefined : parseHolders(value);
  return Array.isArray(holders) ? holders : undefined;
}

/** The Display Names of the Resources the lines named, as they were when the entry was written. */
function keptNames(text: string | undefined): Record<string, string> {
  const value = keptJson(text);
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value).filter((entry): entry is [string, string] => typeof entry[1] === 'string'));
}

const lower = (text: string): string => text.charAt(0).toLowerCase() + text.slice(1);
const listed = (items: readonly string[]): string => (items.length > 0 ? items.join(', ') : t('clearance.history.nothing'));

const MEASURE_WORDS = {
  count: 'clearance.measure.count',
  countDistinct: 'clearance.measure.countDistinct',
  sum: 'clearance.measure.sum',
  average: 'clearance.measure.average',
} as const;

/** One change of the lines in one plain sentence, after the name of who made it: "added the line on Lead response time". */
function lineSentence(change: LineChange, nameOf: (id: string) => string): string {
  const on = (line: Line) => (line.kind === 'totals' ? nameOf(line.resource) : resourcesWords(line.resources, nameOf));
  if ('line' in change) {
    const { line } = change;
    if (line.kind === 'totals') return t(change.change === 'added' ? 'clearance.history.totals.added' : 'clearance.history.totals.removed', { resource: on(line) });
    return t(change.change === 'added' ? 'clearance.history.line.added' : 'clearance.history.line.removed', { resources: on(line) });
  }
  const { before, after } = change;
  switch (change.change) {
    case 'verb':
      return t('clearance.history.line.verb', { resources: on(after), verb: lower(lineVerb(after)) });
    case 'resources':
      return t(after.kind === 'totals' ? 'clearance.history.totals.moved' : 'clearance.history.line.moved', { before: on(before), after: on(after) });
    case 'rows':
      return after.rows.length > 0 ? t('clearance.history.rows.kept', { resource: on(after) }) : t('clearance.history.rows.off', { resource: on(before) });
    case 'fields':
      return t('clearance.history.line.fields', { resources: on(after), fields: after.kind === 'totals' ? '' : fieldsWords(after.fields) });
    default:
      break;
  }
  if (after.kind !== 'totals') return '';
  switch (change.change) {
    case 'k':
      return t('clearance.history.totals.k', { k: after.k, resource: on(after) });
    case 'groupBy':
      return t('clearance.history.totals.groupBy', { resource: on(after), fields: listed(after.groupBy) });
    case 'measures':
      return t('clearance.history.totals.measures', {
        resource: on(after),
        measures: listed(after.measures.map((one) => t('clearance.history.measure', { measure: t(MEASURE_WORDS[one.measure]), field: one.field }))),
      });
    default:
      return t('clearance.history.totals.filterOn', { resource: on(after), fields: listed(after.filterOn) });
  }
}

/**
 * What one entry of the History of a Clearance says, one plain sentence per change after the name of who made it, as
 * the screen collection-clearance draws it (DEC-PL-42, OP-UX-187): made, with
 * what it gives and its holders; each line added, taken off or changed, naming its Resources; each holder added or taken
 * off; renamed; its description written. Null for an entry that keeps the text of the Log: one about something else,
 * and a change of its lines or holders written before the Log kept them before and after.
 */
export function historySentences(entry: Pick<LogEntry, 'logId' | 'params'>, names: HistoryNames): string[] | null {
  const { params } = entry;
  const kept = keptNames(params.resources);
  const nameOf = (id: string) => names.resource(id) ?? kept[id] ?? id;
  switch (entry.logId) {
    case 'COL-016': {
      const lines = keptLines(params.lines);
      const holders = keptHolders(params.holders);
      if (!lines || !holders) return null;
      const made =
        lines.length === 0 && holders.length === 0
          ? t('clearance.history.made.empty')
          : t('clearance.history.made', { gives: lines.length > 0 ? givesWords(lines, nameOf) : lower(t('clearance.gives.nothing')) });
      return [made, ...holders.map((holder) => t('clearance.history.holder.added', { holder: names.holder(holder) }))];
    }
    case 'COL-017': {
      const before = keptLines(params.before);
      const after = keptLines(params.after);
      if (!before || !after) return null;
      const said = lineChanges(before, after).map((change) => lineSentence(change, nameOf));
      return said.length > 0 ? said : null;
    }
    case 'COL-018': {
      const before = keptHolders(params.before);
      const after = keptHolders(params.after);
      if (!before || !after) return null;
      const { added, removed } = holderChanges(before, after);
      const said = [
        ...added.map((holder) => t('clearance.history.holder.added', { holder: names.holder(holder) })),
        ...removed.map((holder) => t('clearance.history.holder.removed', { holder: names.holder(holder) })),
      ];
      return said.length > 0 ? said : null;
    }
    case 'COL-019':
      return params.clearance && params.to ? [t('clearance.history.renamed', { from: ownName(params.clearance), to: ownName(params.to) })] : null;
    case 'COL-020':
      return [t('clearance.history.described')];
    default:
      return null;
  }
}

/** The own name in a full name: `credit-leads.sales-be` gives `sales-be`. */
const ownName = (full: string): string => full.slice(full.lastIndexOf('.') + 1);

/** Every holder the entries of a History name, so that their names can be read before they are shown. */
export function holdersIn(entries: readonly Pick<LogEntry, 'logId' | 'params'>[]): Holder[] {
  const found = entries.flatMap((entry) => {
    if (entry.logId === 'COL-016') return keptHolders(entry.params.holders) ?? [];
    if (entry.logId === 'COL-018') return [...(keptHolders(entry.params.before) ?? []), ...(keptHolders(entry.params.after) ?? [])];
    return [];
  });
  return found.filter((holder, at) => found.findIndex((one) => holderKey(one) === holderKey(holder)) === at);
}
