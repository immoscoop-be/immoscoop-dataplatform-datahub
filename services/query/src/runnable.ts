import { FORMS, type Form, type GrantForm, type Sight } from '@datahub/contracts/clearance';
import { askedForm, checkAsk, type PlainAsk, withFieldForm } from '@datahub/contracts/source-cte';

/** What one member of a Group gets of each Resource asked, in that order, as catalogue works it out (TR-SR-65). */
export interface MemberSources {
  name: string;
  /** Per Resource asked: their Sight of it, or null when they do not see it. */
  sources: ({ started: boolean; sight: Sight } | null)[];
}

/**
 * Why one member cannot run a query, per line of a Resource: they do not see the Resource, they get a field it asks in a
 * more closed form (`none` when not at all), or totals: no line in totals allows its totals (`gets` null), or a line
 * that reads rows of a Resource they see only in totals (`gets` `totals`), said once for the line (OP-UX-195). Never the
 * Clearance behind it, as that would tell which Clearances a colleague holds (DEC-SR-53).
 */
export interface Shortfall {
  source: string;
  resource: { id: string; displayName: string };
  reason: 'notVisible' | 'field' | 'totals';
  field: string | null;
  asked: Form | null;
  gets: Form | null;
}

/** A field of a line asked in a more closed form, as the lowering that lets every member run says it (DEC-SR-53). */
export interface Lowering {
  source: string;
  resource: { id: string; displayName: string };
  field: string;
  form: GrantForm;
}

/** Who of a Group can run a query as it stands, who cannot and why, and the lowering that lets them all (FR-SR-84). */
export interface RunnableBy {
  can: string[];
  cannot: { name: string; shortfalls: Shortfall[] }[];
  /** null when every member runs it already, or when no lowering of its fields alone lets every member run it. */
  lowering: Lowering[] | null;
}

const rank = (form: Form): number => FORMS.indexOf(form);
const isGrant = (form: Form): form is GrantForm => form === 'view' || form === 'masked' || form === 'hashed';

/** A Resource they see only in totals: a line in totals, and no field on any row. */
const onlyTotals = (sight: Sight): boolean => sight.totals.length > 0 && !sight.fields.some((field) => field.rules.some((rule) => rule.kind === 'grant'));

/**
 * What stops one member from running the Source CTEs asked: the one check of a run (checkAsk, DEC-SR-52) on their own
 * Sight. A name that is no SQL name stops everyone alike, and is the query's own to fix: it is left to the Pre-flight.
 */
function shortfallsOf(asks: readonly PlainAsk[], resources: readonly string[], member: MemberSources, named: (id: string) => string): Shortfall[] {
  return asks.flatMap((ask): Shortfall[] => {
    const resource = { id: ask.resource, displayName: named(ask.resource) };
    const seen = member.sources[resources.indexOf(ask.resource)];
    if (!seen) return [{ source: ask.name, resource, reason: 'notVisible', field: null, asked: null, gets: null }];
    const problems = checkAsk(ask, seen.sight).problems;
    // Rows of a Resource they see only in totals: said once for the line, not for each field it reads (OP-UX-195).
    if (!ask.totals && problems.length > 0 && onlyTotals(seen.sight)) return [{ source: ask.name, resource, reason: 'totals', field: null, asked: null, gets: 'totals' }];
    return problems.flatMap((problem): Shortfall[] => {
      if (problem.problem === 'field') return [{ source: ask.name, resource, reason: 'field', field: problem.field, asked: problem.asked, gets: problem.gets }];
      if (problem.problem === 'unknownField') {
        return [{ source: ask.name, resource, reason: 'field', field: problem.field, asked: askedForm(ask, problem.field), gets: 'none' }];
      }
      if (problem.problem === 'totals') return [{ source: ask.name, resource, reason: 'totals', field: null, asked: null, gets: null }];
      return [];
    });
  });
}

/**
 * Runnable by (FR-SR-84, DEC-SR-53): for each member of a Group, whether the Source CTEs the query reads run on their
 * Sight now, with the values its Filters hold now (DEC-SR-62), and if not, what they get of each field that stops them. The lowering asks each such field in the most
 * closed form any of them gets, and is offered only when the same check then lets every member run.
 */
export function runnableBy(asks: readonly PlainAsk[], resources: readonly string[], members: readonly MemberSources[], named: (id: string) => string): RunnableBy {
  const checked = members.map((member) => ({ member, shortfalls: shortfallsOf(asks, resources, member, named) }));
  const cannot = checked.filter((one) => one.shortfalls.length > 0);
  const answer = { can: checked.filter((one) => one.shortfalls.length === 0).map((one) => one.member.name), cannot: cannot.map((one) => ({ name: one.member.name, shortfalls: one.shortfalls })) };
  if (cannot.length === 0) return { ...answer, lowering: null };

  const lowest = new Map<string, Lowering>();
  for (const { shortfalls } of cannot) {
    for (const shortfall of shortfalls) {
      // Only a field asked row by row, or grouped by, that they get in some form lowers; not seeing it, or only in totals, does not.
      if (shortfall.reason !== 'field' || shortfall.field === null || shortfall.gets === null || !isGrant(shortfall.gets) || shortfall.asked === null) {
        return { ...answer, lowering: null };
      }
      const key = `${shortfall.source}.${shortfall.field}`;
      const kept = lowest.get(key);
      if (!kept || rank(shortfall.gets) > rank(kept.form)) lowest.set(key, { source: shortfall.source, resource: shortfall.resource, field: shortfall.field, form: shortfall.gets });
    }
  }
  const lowering = [...lowest.values()];
  const lowered = asks.map((ask) => lowering.filter((one) => one.source === ask.name).reduce((next, one) => withFieldForm(next, one.field, one.form), ask));
  const allRun = members.every((member) => shortfallsOf(lowered, resources, member, named).length === 0);
  return { ...answer, lowering: allRun ? lowering : null };
}
