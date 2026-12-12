import { type Form, FORMS, type Line } from '@datahub/contracts/clearance';
import { type Condition, fieldOf, type FilterField } from '@datahub/contracts/row-filter';
import { conditionParts, plainText } from '@datahub/ui/components/rowFilter.js';
import { t } from '@datahub/ui/foundations/texts.svelte.js';
import { givesOf, givesWords, type RowsSaid } from './clearance.js';

/**
 * What the members of a Group get through it, on Groups (FR-PL-34, TR-PL-25): per Collection, what each Clearance the
 * Group holds there gives, and what being in the Group changes for a colleague, as catalogue works them out. Here they
 * become the words of the screen; nothing here decides what anyone sees. Another Group is never named (DEC-UX-456). A
 * Row filter is said by its condition, in the words of the Row filter, "where region is Flanders" (DEC-UX-461).
 */

/** A Clearance a Group holds, as catalogue sends it for What members get. */
export interface HeldClearance {
  id: string;
  /** Its own name, such as `sales-be`. */
  name: string;
  /** With its Collection: `credit-leads.sales-be`. */
  fullName: string;
  automatic: 'owner' | 'datateam' | null;
  /** Its lines as they reach published Resources only; `.owner` as it is. */
  lines: Line[];
  /** How many Resources it gives a field of. */
  resources: number;
  /** It gives nothing, but caps what other Clearances give: a ceiling. */
  ceiling: boolean;
  /** It gives a field of a personal Classification. */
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
  /** The fields its Row filters name, with their data type where it is known, per Resource by ID. */
  rowFields: Record<string, FilterField[]>;
  /** The User sees the Collection: its name links to it. */
  sees: boolean;
}

/** What members get, for who is in the Group or manages it. */
export interface GroupClearance {
  group: { id: string; name: string; mayChange: boolean };
  collections: GroupGets[];
}

/** What a Group holds, as the list of Groups says it: in how many Collections, and how many Clearances (DEC-UX-461). */
export interface Holding {
  collections: number;
  clearances: number;
}

export const holdingOf = (gets: Pick<GroupClearance, 'collections'>): Holding => ({
  collections: gets.collections.length,
  clearances: gets.collections.reduce((count, one) => count + one.clearances.length, 0),
});

/** One field whose form changes for someone with the Group, compared to without it. */
export interface FieldChange {
  field: string;
  personal: boolean;
  without: Form;
  with: Form;
  /** Not on every row. */
  someRows: boolean;
  /** On some rows: the Row filters of the Group's own lines it holds under, each on its Resource; empty when it cannot be said so. */
  where: RowFilterOn[];
}

/** A Row filter of a line of the Group, on the one Resource of that line. */
export interface RowFilterOn {
  resource: string;
  rows: Condition[];
}

/** What being in the Group changes for someone in one Collection. */
export interface CollectionChange {
  id: string;
  seesWithout: boolean;
  seesWith: boolean;
  /** Without the Group, another Group of theirs already gives them something here; it is never named. */
  throughOther: boolean;
  changes: FieldChange[];
  /** They are a Data Admin, who gets everything through `.datateam`: said "as Data Team" (DEC-UX-461). */
  dataTeam: boolean;
}

/** A colleague by their address, with what the Group changes for them. */
export interface PersonChanges {
  email: string;
  name: string;
  signedIn: boolean;
  /** False once they can no longer sign in: then nothing changes. */
  active: boolean;
  collections: CollectionChange[];
}

/** One line of what changes for someone: something they gain, lose, or get as before. */
export interface ChangeItem {
  kind: 'gain' | 'loss' | 'same';
  text: string;
  /** It is about a field of a personal Classification: the line carries the mark personal data. */
  personal: boolean;
}

/** Adding someone to the Group, or taking them out. */
export type Way = 'add' | 'remove';

/** The fields a change names before "and N more". */
const SHOWN_FIELDS = 3;

const rank = (form: Form): number => FORMS.indexOf(form);
const namesOf = (gets: GroupGets) => (id: string) => gets.resourceNames[id] ?? id;
/** The Clearances that give something in the Collection, not the ceilings. */
const giving = (gets: GroupGets): HeldClearance[] => gets.clearances.filter((one) => !one.ceiling && one.lines.length > 0);

/**
 * Conditions in the words of the Row filter, joined by and: "region is Flanders and visit_day is on or after 1 Jan
 * 2026". A field whose data type is not known reads as a text.
 */
export function conditionsSaid(rows: readonly Condition[], fields: readonly FilterField[]): string {
  const known = rows.map((condition) => fieldOf(fields, condition.field) ?? { name: condition.field, type: 'STRING' });
  return rows.map((condition) => plainText(conditionParts(condition, known))).join(` ${t('rowFilter.read.and')} `);
}

/** The one Resource of a line, which a Row filter needs. */
const oneResource = (line: Line): string | null => (line.kind === 'totals' ? line.resource : 'resource' in line.resources ? line.resources.resource : null);

/** How a line of the Group says its rows: by its condition, "customer_email, where region is Flanders" (DEC-UX-461). */
const rowsOf =
  (gets: GroupGets): RowsSaid =>
  (said, line) =>
    t('group.gets.where', { said, rows: conditionsSaid(line.rows, gets.rowFields[oneResource(line) ?? ''] ?? []) });

/** The Row filters a change holds under: the first by its condition, then how many more. */
function whereSaid(where: readonly RowFilterOn[], gets: GroupGets): string {
  const [first, ...more] = where;
  if (!first) return '';
  const rows = conditionsSaid(first.rows, gets.rowFields[first.resource] ?? []);
  return more.length > 0 ? t('group.gets.whereMore', { rows, count: more.length }) : rows;
}

/** What a Clearance gives, on its card: in how many Resources, or that it is a ceiling. */
export function cardOf(clearance: HeldClearance, gets: GroupGets): string {
  const gives = givesOf(clearance, namesOf(gets), rowsOf(gets));
  if (clearance.lines.length === 0) return gives;
  if (clearance.ceiling) return t('group.gets.ceiling', { gives });
  return clearance.resources === 0 ? t('group.gets.noResource', { gives }) : t('group.gets.inResources', { gives, count: clearance.resources });
}

/** Whether the Group gives something in the Collection that reaches a published Resource. */
const givesSomething = (gets: GroupGets): boolean => giving(gets).some((one) => one.resources > 0);

const FORM_WORDS = {
  view: 'group.gets.form.view',
  masked: 'group.gets.form.masked',
  hashed: 'group.gets.form.hashed',
  totals: 'group.gets.form.totals',
  none: 'group.gets.form.none',
} as const;

/** Fields by their name, the first three and how many more. */
function fieldsSaid(fields: readonly string[]): string {
  const unique = [...new Set(fields)];
  if (unique.length <= SHOWN_FIELDS) return unique.join(', ');
  return t('group.gets.fieldsMore', { fields: unique.slice(0, SHOWN_FIELDS).join(', '), count: unique.length - SHOWN_FIELDS });
}

/**
 * Fields that go from one form to another, in words: "customer_email", "visitor_email hashed, not as is"; on some
 * rows, by the Row filters they change under, "customer_email, where region is Flanders", where they can be named.
 */
function changeSaid(fields: readonly string[], from: Form, to: Form, someRows: boolean, where: string): string {
  const named = fieldsSaid(fields);
  const said =
    from === 'none'
      ? to === 'view'
        ? named
        : t('group.gets.change.new', { fields: named, form: t(FORM_WORDS[to]) })
      : to === 'none'
        ? t('group.gets.change.gone', { fields: named })
        : t('group.gets.change.from', { fields: named, form: t(FORM_WORDS[to]), was: t(FORM_WORDS[from]) });
  if (!someRows) return said;
  return where ? t('group.gets.where', { said, rows: where }) : t('group.gets.someRows', { said });
}

/** Field changes in words, one phrase per change of form and its rows, in the order they come. */
function changesSaid(changes: readonly FieldChange[], way: Way, gets: GroupGets): string {
  const phrases = new Map<string, { from: Form; to: Form; someRows: boolean; where: string; fields: string[] }>();
  for (const change of changes) {
    const [from, to] = way === 'add' ? [change.without, change.with] : [change.with, change.without];
    const where = change.someRows ? whereSaid(change.where, gets) : '';
    const key = `${from}|${to}|${change.someRows}|${where}`;
    const phrase = phrases.get(key) ?? { from, to, someRows: change.someRows, where, fields: [] };
    phrase.fields.push(change.field);
    phrases.set(key, phrase);
  }
  return [...phrases.values()].map((one) => changeSaid(one.fields, one.from, one.to, one.someRows, one.where)).join('; ');
}

/**
 * What adding someone to the Group, or taking them out, changes for them, per Collection: what they gain or lose,
 * and, where it changes nothing, that they already get it, as Data Team for a Data Admin, or through another Group
 * when that is so (DEC-UX-461). A Collection new to them, or gone for them, is said in the words of what the Group
 * gives there; else field by field. What they lose comes first, then what they gain, then what stays. Short, for the
 * suggestions: "Credit leads, customer_email"; else "Credit leads: customer_email", saying when the Group caps it.
 */
export function changeItems(person: PersonChanges, held: readonly GroupGets[], way: Way, group: string, short = false): ChangeItem[] {
  if (!person.active) return [];
  const items: ChangeItem[] = [];
  const item = (kind: ChangeItem['kind'], collection: string, what: string, personal: boolean) =>
    items.push({ kind, text: t(short ? 'group.gets.itemShort' : 'group.gets.item', { collection, what }), personal });
  for (const gets of held) {
    const change = person.collections.find((one) => one.id === gets.id);
    if (!change) continue;
    const [before, after] = way === 'add' ? [change.seesWithout, change.seesWith] : [change.seesWith, change.seesWithout];
    const givers = giving(gets);
    const whole = way === 'add' ? !before && after : before && !after;
    if (whole && givers.length > 0) {
      // New to them, or gone for them: what the Group gives there.
      const gives = givers.map((one) => givesWords(one.lines, namesOf(gets), rowsOf(gets))).join('; ');
      item(way === 'add' ? 'gain' : 'loss', gets.name, gives, givers.some((one) => one.personal));
      continue;
    }
    const isGain = (one: FieldChange) => (way === 'add' ? rank(one.with) < rank(one.without) : rank(one.without) < rank(one.with));
    const gains = change.changes.filter(isGain);
    const losses = change.changes.filter((one) => !isGain(one));
    if (losses.length > 0) {
      const said = changesSaid(losses, way, gets);
      // Only a ceiling of the Group takes something away when someone is added.
      item('loss', gets.name, short || way === 'remove' ? said : t('group.gets.caps', { said, group }), losses.some((one) => one.personal));
    }
    if (gains.length > 0) {
      const said = changesSaid(gains, way, gets);
      // Only a ceiling of the Group gone gives something when someone is taken out.
      item('gain', gets.name, short || way === 'add' ? said : t('group.gets.capsNoMore', { said, group }), gains.some((one) => one.personal));
    }
    if (change.changes.length === 0 && change.seesWith && givesSomething(gets)) {
      const same = short
        ? way === 'add'
          ? 'group.gets.same.short'
          : 'group.gets.same.shortRemove'
        : way === 'add'
          ? change.dataTeam
            ? 'group.gets.same.addDataTeam'
            : change.throughOther
              ? 'group.gets.same.addOther'
              : 'group.gets.same.add'
          : change.dataTeam
            ? 'group.gets.same.removeDataTeam'
            : change.throughOther
              ? 'group.gets.same.removeOther'
              : 'group.gets.same.remove';
      item('same', gets.name, t(same), false);
    }
  }
  // What they lose first, then what they gain, then what stays as it was; each in the order of the Collections.
  const order = { loss: 0, gain: 1, same: 2 } as const;
  return items.sort((a, b) => order[a.kind] - order[b.kind]);
}

/** What the members lose when the Group is deleted, unless another Group gives it: what each Clearance gives, in how many Resources. */
export function deleteItems(held: readonly GroupGets[]): ChangeItem[] {
  return held.flatMap((gets) =>
    giving(gets)
      .filter((one) => one.resources > 0)
      .map((one) => ({
        kind: 'loss' as const,
        text: t('group.gets.item', { collection: gets.name, what: t('group.gets.inResources', { gives: givesWords(one.lines, namesOf(gets), rowsOf(gets)), count: one.resources }) }),
        personal: one.personal,
      })),
  );
}

/** Whether deleting the Group takes something from its members: it gives something somewhere. */
export const deleteTakes = (held: readonly GroupGets[]): boolean => held.some(givesSomething);
