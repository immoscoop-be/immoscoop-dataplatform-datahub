import { type Clearance, type FieldSight, type Form, formOn, holds, type Line, type ResourcesPick, type Runner, sightOf } from '@datahub/contracts/clearance';
import type { Condition, FilterField } from '@datahub/contracts/row-filter';
import { type HeldCollection, userRunner } from './clearances.js';

/**
 * What the members of a Group get through it (FR-PL-34, TR-PL-25): per Collection where it holds a Clearance, what each
 * of those Clearances gives, and what being in the Group changes for one person, worked out from the Groups they are
 * in now by the one function every query uses (DEC-PL-24). Pure: catalogue reads the Collections, identity the people.
 */

/** A Clearance a Group holds, as What members get shows it. */
export interface HeldClearance {
  id: string;
  /** Its own name, such as `sales-be`. */
  name: string;
  /** With its Collection: `credit-leads.sales-be`. */
  fullName: string;
  automatic: 'owner' | 'datateam' | null;
  /** Its lines as they reach published Resources only (DEC-PL-18); `.owner` reaches every Resource, as it is. */
  lines: Line[];
  /** How many Resources it gives a field of, in some form. */
  resources: number;
  /** It gives nothing, but caps what other Clearances give: a ceiling (DEC-PL-22). */
  ceiling: boolean;
  /** It gives a field of a personal Classification, in some form. */
  personal: boolean;
}

/** What a Group gives its members in one Collection. */
export interface GroupGets {
  id: string;
  name: string;
  /** Who decides what its Clearances give: the Owner Unit of the Collection. */
  ownerUnit: { id: string; name: string };
  clearances: HeldClearance[];
  /** The Display Names of the Resources its lines name, by ID. */
  resourceNames: Record<string, string>;
  /**
   * The fields the Row filters of its lines name, with their data type where it is known, per Resource by ID: a Row
   * filter is said by its condition, "where region is Flanders" (DEC-UX-461).
   */
  rowFields: Record<string, FilterField[]>;
}

/** A Row filter of a line of the Group, on the one Resource of that line. */
export interface RowFilterOn {
  resource: string;
  rows: Condition[];
}

/** One field whose form changes for a person with the Group, compared to without it. */
export interface FieldChange {
  field: string;
  personal: boolean;
  without: Form;
  with: Form;
  /** Not on every row: the change holds only where some Row filter holds, or differs per row. */
  someRows: boolean;
  /**
   * On some rows, the Row filters of the Group's own lines it holds under, on each Resource where it changes, when it
   * holds under them alone and the same under each; else empty, and it is said "on some rows" (DEC-UX-461). A Row
   * filter of another Group's Clearance is never named.
   */
  where: RowFilterOn[];
}

/** What being in a Group changes for one person in one Collection. */
export interface CollectionChange {
  id: string;
  /** They get some field of it, in some form, without the Group. */
  seesWithout: boolean;
  /** They get some field of it, in some form, with the Group. */
  seesWith: boolean;
  /** Without the Group they hold a Clearance of it through another Group that gives something; it is never named. */
  throughOther: boolean;
  /** Each field whose form changes, once per field and change, in the order of the Resources. */
  changes: FieldChange[];
  /** They are a Data Admin, who gets everything of it through `.datateam`: said "as Data Team" (DEC-UX-461). */
  dataTeam: boolean;
}

/** Someone the Group changes something for: their fixed ID once they signed in, their Groups now, and whether they are a Data Admin. */
export interface Person {
  id: string | null;
  groups: readonly string[];
  dataAdmin: boolean;
}

const holdsGroup = (clearance: Clearance, group: string) => clearance.holders.some((holder) => 'group' in holder && holder.group === group);

/** Whether a line reaches a Resource that is published, or names none: lines of one unpublished Resource are left out. */
function published(line: Line, isPublished: (id: string) => boolean): Line | null {
  if (line.kind === 'totals') return isPublished(line.resource) ? line : null;
  if ('resource' in line.resources) return isPublished(line.resources.resource) ? line : null;
  const except = (line.resources.except ?? []).filter(isPublished);
  const resources: ResourcesPick = except.length > 0 ? { every: true, except } : { every: true };
  return { ...line, resources } as Line;
}

/** The Resources a line names by ID. */
const named = (line: Line): readonly string[] => (line.kind === 'totals' ? [line.resource] : 'resource' in line.resources ? [line.resources.resource] : (line.resources.except ?? []));

/** The one Resource of a line, which a Row filter needs (DEC-PL-21); null for a line on every Resource. */
const oneResource = (line: Line): string | null => (line.kind === 'totals' ? line.resource : 'resource' in line.resources ? line.resources.resource : null);

/** The fields the Row filters of the lines name, with their data type where it is known, per Resource. */
function rowFieldsOf(lines: readonly Line[], resources: HeldCollection['resources']): Record<string, FilterField[]> {
  const found: Record<string, FilterField[]> = {};
  for (const line of lines) {
    const id = oneResource(line);
    const resource = id === null ? undefined : resources.find((one) => one.id === id);
    if (!resource || line.rows.length === 0) continue;
    const fields = (found[resource.id] ??= []);
    for (const { field } of line.rows) {
      const type = resource.dataTypes[field];
      if (type !== undefined && !fields.some((one) => one.name === field)) fields.push({ name: field, type });
    }
  }
  return Object.fromEntries(Object.entries(found).filter(([, fields]) => fields.length > 0));
}

/** What a Group gives its members in one Collection where it holds a Clearance (FR-PL-34). */
export function getsOf(groupId: string, held: HeldCollection): GroupGets {
  const personal = new Set(held.classifications.filter((one) => one.personal).map((one) => one.name));
  const isPublished = (id: string) => held.resources.some((resource) => resource.id === id && resource.published);
  const runner: Runner = { user: '', groups: [groupId] };
  const clearances = held.clearances
    .filter(({ clearance }) => holdsGroup(clearance, groupId))
    .map(({ id, name, clearance }): HeldClearance => {
      // What it gives alone: the fields it grants, on every Resource it reaches.
      const sights = held.resources.map((resource) => sightOf({ resource, classifications: held.classifications, clearances: [clearance], runner }));
      const granted = (field: FieldSight) => field.rules.some((rule) => rule.kind === 'grant');
      const resources = sights.filter((sight) => sight.fields.some(granted)).length;
      const lines = clearance.automatic === 'owner' ? [...clearance.lines] : clearance.lines.flatMap((line) => published(line, isPublished) ?? []);
      return {
        id,
        name,
        fullName: clearance.name,
        automatic: clearance.automatic,
        lines,
        resources,
        ceiling: resources === 0 && lines.some((line) => line.kind !== 'grant'),
        personal: sights.some((sight) => sight.fields.some((field) => granted(field) && field.classification !== null && personal.has(field.classification))),
      };
    });
  const resourceNames: Record<string, string> = {};
  for (const id of new Set(clearances.flatMap((one) => one.lines.flatMap(named)))) {
    const resource = held.resources.find((one) => one.id === id);
    if (resource) resourceNames[id] = resource.displayName;
  }
  const rowFields = rowFieldsOf(clearances.flatMap((one) => one.lines), held.resources);
  return { id: held.collection.id, name: held.collection.name, ownerUnit: held.collection.ownerUnit, clearances, resourceNames, rowFields };
}

/** A Row filter that bears on a field, once per set of conditions, and whether a line of the Group's own has it. */
interface Filter {
  key: string;
  rows: readonly Condition[];
  own: boolean;
}

/** The Row filters of the rules of the fields, the first twenty, each marked own when a Clearance the Group holds has it. */
function filtersOf(fields: readonly FieldSight[], own: ReadonlySet<string>): Filter[] {
  const found = new Map<string, Filter>();
  for (const field of fields) {
    for (const rule of field.rules) {
      if (rule.rows.length === 0) continue;
      const key = JSON.stringify(rule.rows);
      const known = found.get(key);
      if (known) known.own ||= own.has(rule.by);
      else found.set(key, { key, rows: rule.rows, own: own.has(rule.by) });
    }
  }
  return [...found.values()].slice(0, 20);
}

/**
 * The rows a form is compared on: every Row filter holding, none holding, and each Row filter alone. A field whose
 * form is the same in all of them is the same on every row; one that changes in some is said "on some rows", or by
 * the Row filters it changes under.
 */
function worldsOf(filters: readonly Filter[]): ((rows: readonly Condition[]) => boolean)[] {
  return [() => true, () => false, ...filters.map(({ key }) => (rows: readonly Condition[]) => JSON.stringify(rows) === key)];
}

/**
 * What being in the Group changes for a person in one Collection (FR-PL-34, TR-PL-25): with the Group against without
 * it, from the Groups they are in now, by the one function (DEC-PL-24). The same with and without: they keep the
 * Group, or are not in it. A Data Admin holds `.datateam` and sees everything either way, which is said "as Data
 * Team" (DEC-UX-461). A change on some rows names the Row filters of the Group's own lines it holds under, when it can.
 */
export function changesFor(groupId: string, person: Person, held: HeldCollection): CollectionChange {
  const others = person.groups.filter((group) => group !== groupId);
  const without = userRunner(person.id ?? '', others, person.dataAdmin);
  const withIt = userRunner(person.id ?? '', [...others, groupId], person.dataAdmin);
  const clearances = held.clearances.map((one) => one.clearance);
  // The Clearances the Group holds, by the name a rule keeps of where it comes from.
  const own = new Set(clearances.filter((clearance) => holdsGroup(clearance, groupId)).map((clearance) => clearance.name));
  const personal = new Set(held.classifications.filter((one) => one.personal).map((one) => one.name));
  // Per field and change: the change, and whether on each Resource it holds it can be said by the Group's Row filters.
  const found = new Map<string, { change: FieldChange; said: boolean }>();
  let [seesWithout, seesWith] = [false, false];
  for (const resource of held.resources) {
    const before = sightOf({ resource, classifications: held.classifications, clearances, runner: without });
    const after = sightOf({ resource, classifications: held.classifications, clearances, runner: withIt });
    before.fields.forEach((field, index) => {
      const next = after.fields[index];
      if (!next) return;
      const filters = filtersOf([field, next], own);
      const pairs = worldsOf(filters).map((world) => [formOn(field, world).form, formOn(next, world).form] as const);
      if (pairs.some(([from]) => from !== 'none')) seesWithout = true;
      if (pairs.some(([, to]) => to !== 'none')) seesWith = true;
      const changed = pairs.filter(([from, to]) => from !== to);
      const first = changed[0];
      if (!first) return;
      const alike = ([from, to]: readonly [Form, Form]) => from === first[0] && to === first[1];
      const someRows = changed.length < pairs.length || !changed.every(alike);
      // Said by its Row filters when it holds under them alone, the same under each, not where none holds, and each
      // is the Group's own: one of another Group is never named.
      const under = filters.filter((_, at) => pairs[at + 2]?.[0] !== pairs[at + 2]?.[1]);
      const noneHolds = pairs[1];
      const said = someRows && under.length > 0 && changed.every(alike) && noneHolds !== undefined && noneHolds[0] === noneHolds[1] && under.every((filter) => filter.own);
      const where = said ? under.map((filter) => ({ resource: resource.id, rows: [...filter.rows] })) : [];
      const key = `${field.field}|${first[0]}|${first[1]}`;
      const known = found.get(key);
      if (known) {
        // The same change on another Resource: said by Row filters only when it is on each.
        known.change.someRows ||= someRows;
        known.said &&= said;
        known.change.where = known.said ? [...known.change.where, ...where] : [];
        return;
      }
      found.set(key, {
        said,
        change: { field: field.field, personal: field.classification !== null && personal.has(field.classification), without: first[0], with: first[1], someRows, where },
      });
    });
  }
  // Another Group they are in, `.datateam` among them, holds a Clearance of it that gives something.
  const groups = 'groups' in without ? without.groups : [];
  const throughOther =
    seesWithout &&
    clearances.some((clearance) => holds(clearance, without) && (clearance.automatic !== null || clearance.lines.some((line) => line.kind === 'grant')) && groups.some((group) => holdsGroup(clearance, group)));
  return { id: held.collection.id, seesWithout, seesWith, throughOther, changes: [...found.values()].map((one) => one.change), dataTeam: person.dataAdmin };
}
