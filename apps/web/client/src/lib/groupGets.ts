import { type Form, FORMS, type Line } from '@datahub/contracts/clearance';
import { t } from '@datahub/ui/foundations/texts.svelte.js';
import { givesOf, givesWords } from './clearance.js';

/**
 * What the members of a Group get through it, on Groups (FR-PL-34, TR-PL-25): per Collection, what each Clearance the
 * Group holds there gives, and what being in the Group changes for a colleague, as catalogue works them out. Here they
 * become the words of the screen; nothing here decides what anyone sees. Another Group is never named (DEC-UX-456).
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
  /** The User sees the Collection: its name links to it. */
  sees: boolean;
}

/** What members get, for who is in the Group or manages it. */
export interface GroupClearance {
  group: { id: string; name: string; mayChange: boolean };
  collections: GroupGets[];
}

/** One field whose form changes for someone with the Group, compared to without it. */
export interface FieldChange {
  field: string;
  personal: boolean;
  without: Form;
  with: Form;
  /** Not on every row. */
  someRows: boolean;
}

/** What being in the Group changes for someone in one Collection. */
export interface CollectionChange {
  id: string;
  seesWithout: boolean;
  seesWith: boolean;
  /** Without the Group, another Group of theirs already gives them something here; it is never named. */
  throughOther: boolean;
  changes: FieldChange[];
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

/** What a Clearance gives, on its card: in how many Resources, or that it is a ceiling. */
export function cardOf(clearance: HeldClearance, gets: GroupGets): string {
  const gives = givesOf(clearance, namesOf(gets));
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

/** Fields that go from one form to another, in words: "customer_email", "visitor_email hashed, not as is". */
function changeSaid(fields: readonly string[], from: Form, to: Form, someRows: boolean): string {
  const named = fieldsSaid(fields);
  const said =
    from === 'none'
      ? to === 'view'
        ? named
        : t('group.gets.change.new', { fields: named, form: t(FORM_WORDS[to]) })
      : to === 'none'
        ? t('group.gets.change.gone', { fields: named })
        : t('group.gets.change.from', { fields: named, form: t(FORM_WORDS[to]), was: t(FORM_WORDS[from]) });
  return someRows ? t('group.gets.someRows', { said }) : said;
}

/** Field changes in words, one phrase per change of form, in the order they come. */
function changesSaid(changes: readonly FieldChange[], way: Way): string {
  const phrases = new Map<string, { from: Form; to: Form; someRows: boolean; fields: string[] }>();
  for (const change of changes) {
    const [from, to] = way === 'add' ? [change.without, change.with] : [change.with, change.without];
    const key = `${from}|${to}|${change.someRows}`;
    const phrase = phrases.get(key) ?? { from, to, someRows: change.someRows, fields: [] };
    phrase.fields.push(change.field);
    phrases.set(key, phrase);
  }
  return [...phrases.values()].map((one) => changeSaid(one.fields, one.from, one.to, one.someRows)).join('; ');
}

/**
 * What adding someone to the Group, or taking them out, changes for them, per Collection: what they gain or lose,
 * and, where it changes nothing, that they already get it, through another Group when that is so. A Collection new
 * to them, or gone for them, is said in the words of what the Group gives there; else field by field. What they lose
 * comes first, then what they gain, then what stays. Short, for the suggestions: "Credit leads, customer_email"; else
 * "Credit leads: customer_email", saying when the Group caps it.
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
      const gives = givers.map((one) => givesWords(one.lines, namesOf(gets))).join('; ');
      item(way === 'add' ? 'gain' : 'loss', gets.name, gives, givers.some((one) => one.personal));
      continue;
    }
    const isGain = (one: FieldChange) => (way === 'add' ? rank(one.with) < rank(one.without) : rank(one.without) < rank(one.with));
    const gains = change.changes.filter(isGain);
    const losses = change.changes.filter((one) => !isGain(one));
    if (losses.length > 0) {
      const said = changesSaid(losses, way);
      // Only a ceiling of the Group takes something away when someone is added.
      item('loss', gets.name, short || way === 'remove' ? said : t('group.gets.caps', { said, group }), losses.some((one) => one.personal));
    }
    if (gains.length > 0) {
      const said = changesSaid(gains, way);
      // Only a ceiling of the Group gone gives something when someone is taken out.
      item('gain', gets.name, short || way === 'add' ? said : t('group.gets.capsNoMore', { said, group }), gains.some((one) => one.personal));
    }
    if (change.changes.length === 0 && change.seesWith && givesSomething(gets)) {
      const same = short
        ? way === 'add'
          ? 'group.gets.same.short'
          : 'group.gets.same.shortRemove'
        : way === 'add'
          ? change.throughOther
            ? 'group.gets.same.addOther'
            : 'group.gets.same.add'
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
        text: t('group.gets.item', { collection: gets.name, what: t('group.gets.inResources', { gives: givesWords(one.lines, namesOf(gets)), count: one.resources }) }),
        personal: one.personal,
      })),
  );
}

/** Whether deleting the Group takes something from its members: it gives something somewhere. */
export const deleteTakes = (held: readonly GroupGets[]): boolean => held.some(givesSomething);
