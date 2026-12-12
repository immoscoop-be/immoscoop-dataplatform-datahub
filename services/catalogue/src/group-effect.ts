import { type Clearance, type FieldSight, type Form, formOn, holds, type Line, type ResourcesPick, type Runner, sightOf } from '@datahub/contracts/clearance';
import type { Condition } from '@datahub/contracts/row-filter';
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
}

/** One field whose form changes for a person with the Group, compared to without it. */
export interface FieldChange {
  field: string;
  personal: boolean;
  without: Form;
  with: Form;
  /** Not on every row: the change holds only where some Row filter holds, or differs per row. */
  someRows: boolean;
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
  return { id: held.collection.id, name: held.collection.name, ownerUnit: held.collection.ownerUnit, clearances, resourceNames };
}

/**
 * The rows a form is compared on: every Row filter holding, none holding, and each Row filter alone. A field whose
 * form is the same in all of them is the same on every row; one that changes in some is said "on some rows".
 */
function worldsOf(fields: readonly FieldSight[]): ((rows: readonly Condition[]) => boolean)[] {
  const keys = new Set<string>();
  for (const field of fields) for (const rule of field.rules) if (rule.rows.length > 0) keys.add(JSON.stringify(rule.rows));
  return [() => true, () => false, ...[...keys].slice(0, 20).map((key) => (rows: readonly Condition[]) => JSON.stringify(rows) === key)];
}

/**
 * What being in the Group changes for a person in one Collection (FR-PL-34, TR-PL-25): with the Group against without
 * it, from the Groups they are in now, by the one function (DEC-PL-24). The same with and without: they keep the
 * Group, or are not in it. A Data Admin holds `.datateam` and sees everything either way.
 */
export function changesFor(groupId: string, person: Person, held: HeldCollection): CollectionChange {
  const others = person.groups.filter((group) => group !== groupId);
  const without = userRunner(person.id ?? '', others, person.dataAdmin);
  const withIt = userRunner(person.id ?? '', [...others, groupId], person.dataAdmin);
  const clearances = held.clearances.map((one) => one.clearance);
  const personal = new Set(held.classifications.filter((one) => one.personal).map((one) => one.name));
  const found = new Map<string, FieldChange>();
  let [seesWithout, seesWith] = [false, false];
  for (const resource of held.resources) {
    const before = sightOf({ resource, classifications: held.classifications, clearances, runner: without });
    const after = sightOf({ resource, classifications: held.classifications, clearances, runner: withIt });
    before.fields.forEach((field, index) => {
      const next = after.fields[index];
      if (!next) return;
      const worlds = worldsOf([field, next]);
      const pairs = worlds.map((world) => [formOn(field, world).form, formOn(next, world).form] as const);
      if (pairs.some(([from]) => from !== 'none')) seesWithout = true;
      if (pairs.some(([, to]) => to !== 'none')) seesWith = true;
      const changed = pairs.filter(([from, to]) => from !== to);
      const first = changed[0];
      if (!first) return;
      const someRows = changed.length < pairs.length || changed.some(([from, to]) => from !== first[0] || to !== first[1]);
      const key = `${field.field}|${first[0]}|${first[1]}`;
      const known = found.get(key);
      if (known) {
        known.someRows ||= someRows;
        return;
      }
      found.set(key, { field: field.field, personal: field.classification !== null && personal.has(field.classification), without: first[0], with: first[1], someRows });
    });
  }
  // Another Group they are in, `.datateam` among them, holds a Clearance of it that gives something.
  const groups = 'groups' in without ? without.groups : [];
  const throughOther =
    seesWithout &&
    clearances.some((clearance) => holds(clearance, without) && (clearance.automatic !== null || clearance.lines.some((line) => line.kind === 'grant')) && groups.some((group) => holdsGroup(clearance, group)));
  return { id: held.collection.id, seesWithout, seesWith, throughOther, changes: [...found.values()] };
}
