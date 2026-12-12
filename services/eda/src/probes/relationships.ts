import {
  type LinkGroup,
  type ManyToManyResult,
  RELATIONSHIP_LIMITS,
  type RelationFinding,
  type RelationshipFieldLists,
  type RelationshipKind,
  type RelationshipList,
  type RelationshipsParams,
  type RelationshipsResult,
  relationshipKind,
  type ValueRows,
} from '@datahub/contracts/eda';
import type { EdaSource, RelatedMapping } from '../catalogue.js';
import { indexed, listed, type ListSource, type Outcome, type ProbeContext, type RelationField, type RunnableProbe } from './probe.js';
import { AnswerMismatch, countOf, heading, jsonOf, numberLiteral, quote, textLiteral, whereOf } from './sql.js';

/**
 * Relationships hold (FR-ED-26, TR-ED-16): each mapped field against a list of its Entity, a Resource the User sees that
 * carries its identity as the rows it is about (DEC-ED-50), over the whole history of both, empty values left to Nulls
 * per Key Field (DEC-ED-61). Its kind comes from what is recorded (DEC-ED-62); a many to many groups both sides by how
 * many links each has (DEC-ED-56, DEC-ED-65).
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** How many link counts a side and pairs of them an answer holds at most: more is cut, the most rows kept. */
export const MANY_LIMITS = { counts: 5000, pairs: 10_000 } as const;

// ----------------------------------------------------------------------------------------------------------------
// The lists of a field and its kind (DEC-ED-50, DEC-ED-62)

/** The fields of the Grain of a Resource, in the order of its Resource Card. */
const grainOf = (source: EdaSource) => source.resource.fields.filter((field) => field.grain).map((field) => field.name);

/**
 * The kind of a relationship as recorded (DEC-ED-62): the left side one when the field alone is the Grain of the
 * Resource; the right side many when its relation type holds many, or both (`either`). A field mapped as `is` or
 * `performedBy` points at one; so does a relation whose cardinality catalogue could not tell.
 */
export function kindOfMapping(source: EdaSource, mapping: Pick<RelatedMapping, 'field' | 'kind' | 'cardinality'>): RelationshipKind {
  const grain = grainOf(source);
  const leftOne = grain.length === 1 && grain[0] === mapping.field;
  const rightMany = mapping.kind === 'relation' && (mapping.cardinality === 'many' || mapping.cardinality === 'either');
  return relationshipKind(leftOne, rightMany);
}

/** The Resources of a mapping that could be a list of its field: those that carry its identity as `is` and are no aggregate (DEC-ED-50). */
export function listsAmong(mapping: Pick<RelatedMapping, 'resources'>): string[] {
  return [...new Set(mapping.resources.filter((resource) => resource.kind === 'is' && resource.modelType !== 'aggregate').map((resource) => resource.id))];
}

/**
 * The lists of a field (DEC-ED-50): the Resources the User sees that carry its identity as `is`, the rows they are
 * about, those that only group by it, an aggregate, apart; in the order Data Hub proposes them, the one whose Grain is
 * that identity alone first, then the highest Level, then by name. Given `explored`, the IDs of the Resources the User
 * explores, only those are lists, as Relationships hold reads a list whole (DEC-SR-65); an aggregate is named as
 * grouped by it all the same. `kept` is the list the EDA keeps for it, chosen only while it is one of its lists.
 */
export function fieldLists(source: EdaSource, mapping: RelatedMapping, kept: string | null, explored?: ReadonlySet<string>): RelationshipFieldLists {
  const seen = new Set<string>();
  const carriers = mapping.resources.filter((resource) => resource.kind === 'is' && !seen.has(resource.id) && seen.add(resource.id));
  const lists: RelationshipList[] = carriers
    .filter((resource) => resource.modelType !== 'aggregate' && (explored === undefined || explored.has(resource.id)))
    .map((resource) => ({
      ...resource,
      grainAlone: resource.grain.length === 1 && resource.grain[0] === resource.field,
    }))
    .map(({ id, displayName, level, modelType, grain, field, grainAlone }) => ({
      id,
      displayName,
      level,
      modelType,
      grain,
      field,
      grainAlone,
    }))
    .sort((a, b) => Number(b.grainAlone) - Number(a.grainAlone) || b.level - a.level || a.displayName.localeCompare(b.displayName));
  return {
    field: mapping.field,
    identity: mapping.identity,
    mapping: mapping.kind,
    relationType: mapping.relationType,
    kind: kindOfMapping(source, mapping),
    lists,
    proposed: lists[0]?.id ?? null,
    chosen: kept !== null && lists.some((list) => list.id === kept) ? kept : null,
    grouped: carriers
      .filter((resource) => resource.modelType === 'aggregate')
      .map(({ id, displayName, modelType }) => ({
        id,
        displayName,
        modelType,
      })),
  };
}

/**
 * The list a field is matched against in a run: the one the EDA keeps for it, only while the User sees it, else, when
 * none is kept, the one Data Hub proposes; null without one (DEC-ED-60).
 */
export function listFor(lists: RelationshipFieldLists, kept: string | null): RelationshipList | null {
  const id = kept !== null ? lists.chosen : lists.proposed;
  return lists.lists.find((list) => list.id === id) ?? null;
}

/** The other fields of the Grain, which make the entities of the left side of a many to many (DEC-ED-56). */
export function entitiesOf(source: EdaSource, field: string): string[] {
  return grainOf(source).filter((name) => name !== field);
}

// ----------------------------------------------------------------------------------------------------------------
// Its parameters (DEC-ED-50, DEC-ED-65)

/** The parameters as kept, or none yet. */
export function relationshipParamsOf(params: Record<string, unknown> | undefined): RelationshipsParams {
  const lists = params?.lists;
  const bounds = params?.bounds;
  return {
    lists: typeof lists === 'object' && lists !== null && !Array.isArray(lists) ? (lists as Record<string, string>) : {},
    bounds: typeof bounds === 'object' && bounds !== null && !Array.isArray(bounds) ? (bounds as RelationshipsParams['bounds']) : {},
  };
}

/** Lower bounds of groups: 1 to 6 whole numbers, the first 1, each above the one before; a string says what does not fit. */
function boundsIn(value: unknown, what: string): number[] | string {
  if (
    !Array.isArray(value) ||
    value.length === 0 ||
    value.length > RELATIONSHIP_LIMITS.groups ||
    !value.every((bound) => typeof bound === 'number' && Number.isSafeInteger(bound) && bound >= 1 && bound <= 1_000_000_000)
  ) {
    return `${what} are 1 to ${RELATIONSHIP_LIMITS.groups} whole numbers of links.`;
  }
  if (value[0] !== 1 || value.some((bound, index) => index > 0 && bound <= value[index - 1])) return `${what} start at 1, each above the one before.`;
  return value as number[];
}

/**
 * The parameters of a run from a request (DEC-ED-50, DEC-ED-65), over those kept: per field the list it is matched
 * against, by its ID, null taking the choice away; per field the lower bounds of its groups per side, null taking them
 * away so that Data Hub proposes them. Every field named is a field of the Resource.
 */
export function relationshipParams(given: Record<string, unknown>, source: EdaSource, _fields: string[], kept?: Record<string, unknown>): Record<string, unknown> | string {
  const unknown = Object.keys(given).find((key) => key !== 'lists' && key !== 'bounds');
  if (unknown !== undefined) return `Relationships hold has no parameter ${unknown}.`;
  const names = new Set(source.resource.fields.map((field) => field.name));
  const params = relationshipParamsOf(kept);
  const lists = { ...params.lists };
  const bounds = { ...params.bounds };
  if (given.lists !== undefined) {
    if (typeof given.lists !== 'object' || given.lists === null || Array.isArray(given.lists)) return 'lists holds per field the ID of the Resource it is matched against.';
    for (const [field, id] of Object.entries(given.lists)) {
      if (!names.has(field)) return `${field} is no field of this Resource.`;
      if (id === null) delete lists[field];
      else if (typeof id !== 'string' || !UUID.test(id)) return `The list of ${field} is the ID of a Resource.`;
      else lists[field] = id.toLowerCase();
    }
  }
  if (given.bounds !== undefined) {
    if (typeof given.bounds !== 'object' || given.bounds === null || Array.isArray(given.bounds)) return 'bounds holds per field the lower bounds of its groups, left and right.';
    for (const [field, sides] of Object.entries(given.bounds)) {
      if (!names.has(field)) return `${field} is no field of this Resource.`;
      if (sides === null) {
        delete bounds[field];
        continue;
      }
      if (typeof sides !== 'object' || Array.isArray(sides)) return `The bounds of ${field} are { left, right }.`;
      const { left, right, ...rest } = sides as Record<string, unknown>;
      if (Object.keys(rest).length > 0) return `The bounds of ${field} are { left, right }.`;
      const kept: { left?: number[]; right?: number[] } = {};
      for (const [side, value] of [
        ['left', left],
        ['right', right],
      ] as const) {
        if (value === undefined || value === null) continue;
        const valid = boundsIn(value, `The ${side} bounds of ${field}`);
        if (typeof valid === 'string') return valid;
        kept[side] = valid;
      }
      if (kept.left || kept.right) bounds[field] = kept;
      else delete bounds[field];
    }
  }
  return { lists, bounds };
}

/** Its parameters without what they hold for one field (DEC-ED-40). */
export function relationshipParamsWithout(params: Record<string, unknown>, field: string): Record<string, unknown> {
  const { lists, bounds } = relationshipParamsOf(params);
  const { [field]: _list, ...otherLists } = lists;
  const { [field]: _bounds, ...otherBounds } = bounds;
  return { lists: otherLists, bounds: otherBounds };
}

// ----------------------------------------------------------------------------------------------------------------
// Its SQL (TR-ED-03, TR-ED-16)

/** The side whose weight is drawn: the list for a one to many, else the Resource (FR-ED-26). */
const weightOf = (kind: RelationshipKind): 'left' | 'right' => (kind === 'oneToMany' ? 'right' : 'left');

/** A value as text, so that a field and its list compare whatever their types. */
const asText = (column: string) => `cast(${quote(column)} as string)`;

/** The rows of a list, or of the Resource, with a value of one field: the whole history, every partition. */
function valuesFrom(name: string, from: ListSource): string {
  return `${name} as (
  select ${asText(from.field)} as v, count(*) as n
  from ${quote(from.source.fullName)}${whereOf({ source: from.source }, [`${quote(from.field)} is not null`], '  ')}
  group by v
)`;
}

/**
 * The common table expressions of a field, by its index: its values here and in the list, joined; the side whose
 * weight is drawn as `w`, the other as `o`; and whether a value is one of the at most 8 on at least 2% of the rows of
 * that side that find a row (DEC-ED-63). For a many to many also the pairs of entity and value of the left side, the
 * links of each entity and of each value, and the pairs by how many links each side has.
 *
 * The rows of the Resource are counted per value in `a`, its values with one in `l`.
 *
 * Every side is counted per value, or per pair, before it is joined, and joins are on the value or the entity only:
 * a join of the rows to a table of a few rows on a key that many rows share, or a window over all of them, puts them
 * all on one worker and times out on a big Resource. The total of the weighed side is a table of one row, crossed in;
 * only the values on at least 2% of its rows, at most 50, are ranked.
 */
function ctesOf(index: number, rel: RelationField, source: EdaSource): string[] {
  const [w, o] = weightOf(rel.kind) === 'right' ? ['there', 'here'] : ['here', 'there'];
  const ctes = [
    // The rows of the Resource per value, the empty one among them, so that the scan that finds its values counts
    // every row it reads too (DEC-UX-426); its values are those with one.
    `a${index} as (
  select ${asText(rel.field)} as v, count(*) as n
  from ${quote(source.fullName)}${whereOf({ source }, [], '  ')}
  group by v
)`,
    `l${index} as (
  select v, n
  from a${index}
  where v is not null
)`,
    valuesFrom(`r${index}`, rel.list),
    `j${index} as (
  select v, coalesce(l.n, 0) as here, coalesce(r.n, 0) as there
  from l${index} as l
  full join r${index} as r using (v)
)`,
    `k${index} as (
  select v, here, there, ${w} as w, ${o} as o
  from j${index}
)`,
    `s${index} as (
  select sum(w) as total
  from k${index}
)`,
    `b${index} as (
  select v, row_number() over (order by w desc, v) as found_rank
  from k${index}
  cross join s${index}
  where w > 0 and o > 0 and w >= ${RELATIONSHIP_LIMITS.share} * total
)`,
    `t${index} as (
  select k.*, coalesce(b.found_rank <= ${RELATIONSHIP_LIMITS.top}, false) as top
  from k${index} as k
  left join b${index} as b using (v)
)`,
  ];
  if (rel.kind !== 'manyToMany') return ctes;
  if (rel.entities.length === 0) {
    // Each row is an entity of its own, with one link.
    ctes.push(`p${index} as (
  select 1 as kl, if(r.v is null, 0, l.n) as kr, sum(l.n) as row_count
  from l${index} as l
  left join r${index} as r using (v)
  group by kl, kr
)`);
    return ctes;
  }
  const entity = rel.entities.length === 1 ? asText(rel.entities[0]!) : `to_json_string([${rel.entities.map(asText).join(', ')}])`;
  const filled = [rel.field, ...rel.entities].map((name) => `${quote(name)} is not null`);
  ctes.push(
    `e${index} as (
  select ${entity} as e, ${asText(rel.field)} as v, count(*) as n
  from ${quote(source.fullName)}${whereOf({ source }, filled, '  ')}
  group by e, v
)`,
    `el${index} as (
  select e, sum(n) as k
  from e${index}
  group by e
)`,
    `vr${index} as (
  select v, sum(n) as k
  from e${index}
  group by v
)`,
    // The links of a value that finds a row in the list, 0 for one that finds none.
    `vk${index} as (
  select v, if(r.v is null, 0, vr.k) as kr
  from vr${index} as vr
  left join r${index} as r using (v)
)`,
    `p${index} as (
  select el.k as kl, vk.kr, sum(x.n) as row_count
  from e${index} as x
  join el${index} as el using (e)
  join vk${index} as vk using (v)
  group by kl, kr
)`,
  );
  if (rel.other) ctes.push(valuesFrom(`o${index}`, rel.other));
  return ctes;
}

/** The columns of a many to many, or nulls of their types for another kind, so that every field answers alike. */
function manyColumns(index: number, rel: RelationField): string[] {
  if (rel.kind !== 'manyToMany') {
    return ['cast(null as string) as left_counts', 'cast(null as string) as right_counts', 'cast(null as string) as pairs', 'cast(null as int64) as unpaired'];
  }
  const left =
    rel.entities.length === 0
      ? `(select to_json_string([struct(1 as k, sum(n) as members)]) from l${index})`
      : `(select to_json_string(array_agg(struct(k, members) order by k limit ${MANY_LIMITS.counts})) from (select k, count(*) as members from el${index} group by k))`;
  const values = rel.entities.length === 0 ? `(select v, n as k from l${index})` : `vr${index}`;
  const right = `(select to_json_string(array_agg(struct(k, members) order by k limit ${MANY_LIMITS.counts})) from (select x.k, count(*) as members from ${values} as x join r${index} using (v) group by k))`;
  const pairs = `(select to_json_string(array_agg(struct(kl, kr, row_count) order by row_count desc, kl, kr limit ${MANY_LIMITS.pairs})) from p${index})`;
  const unpaired = rel.other && rel.entities.length === 1 ? `(select count(*) from o${index} as o left join el${index} as el on el.e = o.v where el.e is null)` : 'cast(null as int64)';
  return [`${left} as left_counts`, `${right} as right_counts`, `${pairs} as pairs`, `${unpaired} as unpaired`];
}

/** The aggregates of a field, one row (TR-ED-16). */
function aggregatesOf(index: number, rel: RelationField): string {
  const found = 'w > 0 and o > 0';
  const tail = `${found} and not top`;
  const pick = (condition: string, value: string, order: string, limit: number) => `to_json_string(array_agg(if(${condition}, ${value}, null) ignore nulls order by ${order} limit ${limit}))`;
  return `select agg.*, eda_all.row_count, many.*
from (
select
  ${index} as field_index,
  sum(here) as left_rows,
  countif(here > 0) as left_values,
  sum(there) as right_rows,
  countif(there > 0) as right_values,
  sum(if(${found}, w, 0)) as found_rows,
  ${pick('top', 'struct(v as value, w as row_count, o as finds)', 'w desc, v', RELATIONSHIP_LIMITS.top)} as top_values,
  countif(${tail}) as tail_values,
  sum(if(${tail}, w, 0)) as tail_rows,
  sum(if(${tail}, o, 0)) as tail_finds,
  ${pick(tail, 'struct(v as value, w as row_count)', 'w desc, v', RELATIONSHIP_LIMITS.first)} as tail_first,
  countif(w > 0 and o = 0) as none_values,
  sum(if(w > 0 and o = 0, w, 0)) as none_rows,
  ${pick('w > 0 and o = 0', 'struct(v as value, w as row_count)', 'w desc, v', RELATIONSHIP_LIMITS.first)} as none_most,
  countif(w > 0 and o >= 2) as twice_values,
  sum(if(w > 0 and o >= 2, w, 0)) as twice_rows,
  countif(w = 0 and o > 0) as never_values,
  sum(if(w = 0 and o > 0, o, 0)) as never_rows,
  ${pick('w = 0 and o > 0', 'v', 'v', RELATIONSHIP_LIMITS.first)} as never_first,
  coalesce(max(w), 0) <= 1 as every_once
from t${index}
) as agg
cross join (
select coalesce(sum(n), 0) as row_count
from a${index}
) as eda_all
cross join (
select
  ${manyColumns(index, rel).join(',\n  ')}
) as many`;
}

/** Whole numbers of links between two bounds, as SQL. */
const between = (column: string, range: { from: number; to: number }) => `${column} between ${numberLiteral(range.from)} and ${numberLiteral(range.to)}`;

/**
 * What a finding lists, from the common table expressions of its field (TR-ED-16): the values with their rows here and
 * in the list; for a many to many the entities or values of a group with their links, the pairs of a band, and the
 * entities without a pair, from the list of the other field of the Grain.
 */
function findingOf(rel: RelationField, finding: RelationFinding): string {
  const values = (condition: string, order = 'w desc, v') => `select v as value, here as rows_here, there as rows_in_list
from t0
where ${condition}
order by ${order}`;
  switch (finding.kind) {
    case 'value':
      return values(`v = ${textLiteral(finding.value)}`);
    case 'tail':
      return values('w > 0 and o > 0 and not top');
    case 'none':
      return values('w > 0 and o = 0');
    case 'twice':
      return values('w > 0 and o >= 2');
    case 'never':
      return values('w = 0 and o > 0', 'v');
    case 'unpaired':
      manyOnly(rel, finding.kind);
      if (!rel.other || rel.entities.length !== 1) throw new RelationUnfit(`The entities of ${rel.field} without a pair are counted only in a list of the other field of its Grain.`);
      return `select o.v as entity
from o0 as o
left join el0 as el on el.e = o.v
where el.e is null
order by entity`;
    case 'group': {
      manyOnly(rel, finding.kind);
      // Each row an entity of its own has one link: a group on the left is every row, or none.
      if (finding.side === 'left' && rel.entities.length === 0) return values(`here > 0 and ${between('1', finding)}`);
      if (finding.side === 'left') {
        return `select e as entity, k as links
from el0
where ${between('k', finding)}
order by links desc, entity`;
      }
      return `select x.v as value, x.k as links
from ${rel.entities.length === 0 ? '(select v, n as k from l0)' : 'vr0'} as x
join r0 using (v)
where ${between('x.k', finding)}
order by links desc, value`;
    }
    case 'band': {
      manyOnly(rel, finding.kind);
      if (rel.entities.length === 0) {
        return `select l.v as value, l.n as row_count
from l0 as l
left join r0 as r using (v)
where ${between('1', finding.left)} and ${finding.right ? `r.v is not null and ${between('l.n', finding.right)}` : 'r.v is null'}
order by row_count desc, value`;
      }
      return `select x.e as entity, x.v as value, x.n as row_count
from e0 as x
join el0 as el using (e)
join vk0 as vk using (v)
where ${between('el.k', finding.left)} and ${finding.right ? `vk.kr > 0 and ${between('vk.kr', finding.right)}` : 'vk.kr = 0'}
order by entity, value`;
    }
  }
}

/** A group, a band and the entities without a pair are parts of a many to many only. */
function manyOnly(rel: RelationField, kind: string): void {
  if (rel.kind !== 'manyToMany') throw new RelationUnfit(`A ${kind} is a part of a many to many; ${rel.field} is no many to many.`);
}

/** A finding that does not fit the field it is opened on, such as a group of a field that is no many to many. */
export class RelationUnfit extends Error {}

/** What a field is matched against, from the context; a field without it was left out of the run (DEC-ED-60). */
function relationOf(context: ProbeContext, field: string): RelationField {
  const rel = context.relations?.[field];
  if (!rel) throw new AnswerMismatch(`${field} has no list to be matched against`);
  return rel;
}

/**
 * One `SELECT` over the Resource and the lists of its fields, aggregates only (TR-ED-03, TR-ED-16): per field one row,
 * its index first. A finding opened in Query lists what it is about instead, for its one field.
 */
export function relationshipsSql(context: ProbeContext): string {
  const { source, fields, relation } = context;
  if (relation) {
    const field = fields[0];
    if (fields.length !== 1 || field === undefined) throw new RelationUnfit('A finding of Relationships hold is about one field.');
    const rel = relationOf(context, field);
    return `${heading('relationshipsHold', source)}
with
${ctesOf(0, rel, source).join(',\n')}
${findingOf(rel, relation)}`;
  }
  const ctes = fields.flatMap((field, index) => ctesOf(index, relationOf(context, field), source));
  const selects = fields.map((field, index) => aggregatesOf(index, relationOf(context, field)));
  return `${heading('relationshipsHold', source)}
with
${ctes.join(',\n')}
${selects.join('\nunion all\n')}`;
}

// ----------------------------------------------------------------------------------------------------------------
// The groups of a many to many (DEC-ED-56, DEC-ED-65)

/** How many members have a number of links. */
export interface LinkCount {
  k: number;
  members: number;
}

/** Round lower bounds of a range of links: up to 10 each number, then 11, 13, 16, 21, 26, 31, 41, 51, 61, 81, 101, … */
function roundDown(links: number): number {
  if (links <= 10) return links;
  let best = 10;
  for (let power = 10; power <= links; power *= 10) {
    for (const step of [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8]) {
      const bound = Math.round(step * power) + 1;
      if (bound <= links && bound > best) best = bound;
    }
  }
  return best;
}

/**
 * The lower bounds Data Hub proposes for a side (DEC-ED-65): each number of links its own group while there are at
 * most 6, else ranges with round bounds that hold about as many rows each.
 */
export function proposeBounds(counts: readonly LinkCount[]): number[] {
  const sorted = [...counts].filter((count) => count.members > 0).sort((a, b) => a.k - b.k);
  if (sorted.length === 0) return [1];
  if (sorted.length <= RELATIONSHIP_LIMITS.groups) return [1, ...sorted.map((count) => count.k).filter((k) => k > 1)].filter((k, index, all) => all.indexOf(k) === index);
  const total = sorted.reduce((sum, count) => sum + count.k * count.members, 0);
  const bounds = [1];
  let before = 0;
  for (const count of sorted) {
    if (bounds.length < RELATIONSHIP_LIMITS.groups && before >= (total * bounds.length) / RELATIONSHIP_LIMITS.groups) {
      const bound = roundDown(count.k);
      if (bound > bounds[bounds.length - 1]!) bounds.push(bound);
    }
    before += count.k * count.members;
  }
  return bounds;
}

/** The index of the group of a number of links, by the lower bounds. */
function groupIndex(bounds: readonly number[], k: number): number {
  let index = 0;
  while (index + 1 < bounds.length && k >= bounds[index + 1]!) index += 1;
  return index;
}

/**
 * The groups of a side by their lower bounds: each from its bound to the highest number of links among its members,
 * or to the next bound less one, or its own bound, when it has none.
 */
export function groupsOf(counts: readonly LinkCount[], bounds: readonly number[]): LinkGroup[] {
  const groups: LinkGroup[] = bounds.map((from, index) => ({
    from,
    to: index + 1 < bounds.length ? bounds[index + 1]! - 1 : from,
    members: 0,
    rows: 0,
  }));
  const highest = bounds.map(() => 0);
  for (const count of counts) {
    const index = groupIndex(bounds, count.k);
    const group = groups[index]!;
    group.members += count.members;
    group.rows += count.k * count.members;
    highest[index] = Math.max(highest[index]!, count.k);
  }
  return groups.map((group, index) => (group.members > 0 ? { ...group, to: Math.max(group.from, highest[index]!) } : group));
}

/** The counts of links of a side, as the answer holds them. */
function countsIn(value: unknown, what: string): LinkCount[] {
  const parsed = jsonOf(value) ?? [];
  if (!Array.isArray(parsed)) throw new AnswerMismatch(`the ${what} are no list`);
  return parsed.map((one: { k?: unknown; members?: unknown }) => ({
    k: countOf(one.k),
    members: countOf(one.members),
  }));
}

/** A many to many, its sides grouped by the bounds the Owner gave, or those Data Hub proposes (DEC-ED-56, DEC-ED-65). */
function manyOf(row: Record<string, unknown>, rel: RelationField, given: { left?: number[]; right?: number[] } | undefined): ManyToManyResult {
  const leftCounts = countsIn(row.left_counts, 'counts of the left side');
  const rightCounts = countsIn(row.right_counts, 'counts of the right side');
  const pairs = jsonOf(row.pairs) ?? [];
  if (!Array.isArray(pairs)) throw new AnswerMismatch('the pairs are no list');
  const leftBounds = given?.left ?? proposeBounds(leftCounts);
  const rightBounds = given?.right ?? proposeBounds(rightCounts);
  const links = new Map<string, { left: number; right: number | null; rows: number }>();
  for (const pair of pairs as {
    kl?: unknown;
    kr?: unknown;
    row_count?: unknown;
  }[]) {
    const left = groupIndex(leftBounds, countOf(pair.kl));
    const kr = countOf(pair.kr);
    const right = kr === 0 ? null : groupIndex(rightBounds, kr);
    const key = `${left}:${right}`;
    const link = links.get(key) ?? { left, right, rows: 0 };
    link.rows += countOf(pair.row_count);
    links.set(key, link);
  }
  const unpaired = row.unpaired === null || row.unpaired === undefined || !rel.other ? null : countOf(row.unpaired);
  return {
    entities: rel.entities,
    bounds: {
      left: leftBounds,
      right: rightBounds,
      proposed: { left: !given?.left, right: !given?.right },
    },
    left: groupsOf(leftCounts, leftBounds),
    right: groupsOf(rightCounts, rightBounds),
    links: [...links.values()].sort((a, b) => a.left - b.left || (a.right ?? Number.MAX_SAFE_INTEGER) - (b.right ?? Number.MAX_SAFE_INTEGER)),
    unpaired:
      unpaired === null || !rel.other
        ? null
        : {
            list: {
              id: rel.other.source.resource.id,
              displayName: rel.other.source.resource.displayName,
              field: rel.other.field,
            },
            values: unpaired,
          },
  };
}

// ----------------------------------------------------------------------------------------------------------------
// Its answer as results

/** Values with their rows, as the answer holds them. */
function valueRowsIn(value: unknown, what: string): ValueRows[] {
  const parsed = jsonOf(value) ?? [];
  if (!Array.isArray(parsed)) throw new AnswerMismatch(`the ${what} are no list`);
  return parsed.map((one: { value?: unknown; row_count?: unknown }) => ({
    value: String(one.value ?? ''),
    rows: countOf(one.row_count),
  }));
}

/** True or false as BigQuery writes it. */
const truth = (value: unknown) => value === true || value === 'true';

/**
 * Its answer, a row per field, as the result of each field (FR-ED-26): expected when every value finds exactly one row,
 * look at this when a value finds none or two; the rows never pointed at are for the Owner to judge (DEC-ED-53).
 */
export function relationshipsResults(rows: readonly Record<string, unknown>[], context: ProbeContext): Outcome[] {
  const params = relationshipParamsOf(context.params);
  const byIndex = new Map(rows.map((row) => [countOf(row.field_index), row]));
  return context.fields.map((field, index) => {
    const row = byIndex.get(index);
    if (!row) throw new AnswerMismatch(`the answer has no row for ${field}`);
    const rel = relationOf(context, field);
    const top = jsonOf(row.top_values) ?? [];
    if (!Array.isArray(top)) throw new AnswerMismatch('the top values are no list');
    const never = jsonOf(row.never_first) ?? [];
    if (!Array.isArray(never)) throw new AnswerMismatch('the values never pointed at are no list');
    const everyOnce = truth(row.every_once);
    const data: RelationshipsResult = {
      kind: rel.kind,
      drawn: rel.kind === 'manyToOne' && everyOnce ? 'oneToOne' : rel.kind,
      relationType: rel.relationType,
      identity: rel.identity,
      list: {
        id: rel.list.source.resource.id,
        displayName: rel.list.source.resource.displayName,
        field: rel.list.field,
      },
      left: { rows: countOf(row.left_rows), values: countOf(row.left_values) },
      right: {
        rows: countOf(row.right_rows),
        values: countOf(row.right_values),
      },
      weight: weightOf(rel.kind),
      found: countOf(row.found_rows),
      top: top.map((one: { value?: unknown; row_count?: unknown; finds?: unknown }) => ({
        value: String(one.value ?? ''),
        rows: countOf(one.row_count),
        finds: countOf(one.finds),
      })),
      tail: {
        values: countOf(row.tail_values),
        rows: countOf(row.tail_rows),
        finds: countOf(row.tail_finds),
        first: valueRowsIn(row.tail_first, 'first values of the tail'),
      },
      none: {
        values: countOf(row.none_values),
        rows: countOf(row.none_rows),
        most: valueRowsIn(row.none_most, 'values without a row'),
      },
      twice: {
        values: countOf(row.twice_values),
        rows: countOf(row.twice_rows),
      },
      never: {
        values: countOf(row.never_values),
        rows: countOf(row.never_rows),
        first: never.map((value) => String(value)),
      },
      everyOnce,
      many: rel.kind === 'manyToMany' ? manyOf(row, rel, params.bounds[field]) : null,
    };
    return {
      subject: field,
      data,
      reading: data.none.values === 0 && data.twice.values === 0 ? 'expected' : 'look',
    };
  });
}

/**
 * The rows it read of the Resource (DEC-UX-426): those of its first field, with a value or without, the same for every
 * field; the lists it reads are not counted. Null when its answer does not tell them.
 */
export function relationshipsRowsRead(rows: readonly Record<string, unknown>[]): number | null {
  const first = rows.find((row) => countOf(row.field_index) === 0);
  return first && first.row_count !== undefined && first.row_count !== null ? countOf(first.row_count) : null;
}

/** Its settings in words (DEC-ED-44): what each field was matched against. */
export function relationshipsSettings(context: ProbeContext): string | null {
  const matched = context.fields.flatMap((field) => {
    const rel = context.relations?.[field];
    return rel ? [`${field} matched against ${rel.list.source.resource.displayName} on ${rel.list.field}`] : [];
  });
  return matched.length ? listed(matched) : null;
}

/** What each column of its answer holds (DEC-ED-44). */
export function relationshipsLegend(context: ProbeContext): string[] {
  if (context.relation) {
    return [
      'value: a value of the field, as text, or entity: the other fields of the Grain together',
      'rows_here, rows_in_list: its rows in this Resource and in the list',
      'links: how many links it has, in a many to many',
      'row_count: the rows of a value or a pair of a band, in a many to many',
    ];
  }
  const sides = context.fields.some((field) => context.relations?.[field]?.kind === 'oneToMany')
    ? ['the counts of values, tail, none and twice are of the list for a one to many, else of this Resource']
    : [];
  return [
    `field_index: ${indexed(context.fields)}`,
    'left_rows, left_values: the rows of this Resource with a value, and how many values',
    'row_count: the rows of this Resource it reads, with a value or without',
    'right_rows, right_values: the rows of the list with a value, and how many values',
    'found_rows: the rows whose value finds a row on the other side',
    `top_values: the values on at least ${RELATIONSHIP_LIMITS.share * 100}% of the rows, at most ${RELATIONSHIP_LIMITS.top}, with the rows they find, as JSON`,
    'tail_values, tail_rows, tail_finds, tail_first: the other values that find a row, and the 5 on the most rows',
    'none_values, none_rows, none_most: the values that find no row on the other side',
    'twice_values, twice_rows: the values that find two rows or more',
    'never_values, never_rows, never_first: the values of the other side never pointed at',
    'every_once: whether every value occurs on one row only',
    'left_counts, right_counts, pairs, unpaired: for a many to many, how many links each side has, and the entities without a pair',
    ...sides,
  ];
}

export const relationshipsHold: RunnableProbe = {
  key: 'relationshipsHold',
  params: relationshipParams,
  mergesKept: true,
  paramsWithout: relationshipParamsWithout,
  sql: relationshipsSql,
  results: relationshipsResults,
  rowsRead: relationshipsRowsRead,
  settings: relationshipsSettings,
  legend: relationshipsLegend,
};
