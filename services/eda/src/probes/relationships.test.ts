import { describe, expect, it } from 'vitest';
import { type CatalogueResource, type RelatedMapping, sourceOf } from '../catalogue.js';
import { WEEKLY } from '../testing.js';
import type { ProbeContext, RelationField } from './probe.js';
import {
  entitiesOf,
  fieldLists,
  groupsOf,
  kindOfMapping,
  listFor,
  listsAmong,
  proposeBounds,
  RelationUnfit,
  relationshipParams,
  relationshipParamsWithout,
  relationshipsHold,
  relationshipsLegend,
  relationshipsResults,
  relationshipsRowsRead,
  relationshipsSettings,
  relationshipsSql,
} from './relationships.js';
import { AnswerMismatch, everyPartition } from './sql.js';

/** Lead sources, the list of the lead sources: one row per code. */
const SOURCES_ANSWER: CatalogueResource = {
  id: 'd18b9c1f-5b8e-4daf-8a97-8c9daebfc0d7',
  key: 'immoscoop-dataplatform.dbt_prod_stacks.lead_sources',
  displayName: 'Lead sources',
  collectionId: null,
  level: 3,
  fields: [
    { name: 'code', dataType: 'STRING' },
    { name: 'label', dataType: 'STRING' },
  ],
  details: {
    partition: null,
    partitionFilter: 'none',
    grain: ['code'],
    modelType: 'dimension',
    mappings: [{ field: 'code' }],
  },
};
/** Credit leads per bank, a Resource of pairs: one row per credit lead and bank it was sent to, partitioned on the day. */
const PER_BANK_ANSWER: CatalogueResource = {
  id: 'e29cad20-6c9f-4eb0-9ba8-9daebfc0d1e8',
  key: 'immoscoop-dataplatform.dbt_prod_stacks.credit_leads_per_bank',
  displayName: 'Credit leads per bank',
  collectionId: null,
  level: 3,
  fields: [
    { name: 'lead_id', dataType: 'STRING' },
    { name: 'bank_id', dataType: 'INT64' },
    { name: 'sent_on', dataType: 'DATE' },
  ],
  details: {
    partition: { field: 'sent_on', unit: 'day' },
    partitionFilter: 'dataHub',
    grain: ['lead_id', 'bank_id'],
    modelType: 'fact',
    mappings: [{ field: 'lead_id' }, { field: 'bank_id' }],
  },
};
const BANKS_ANSWER: CatalogueResource = {
  ...SOURCES_ANSWER,
  id: 'f3adbe31-7da0-4fc1-8cb9-aebfc0d1e2f9',
  key: 'immoscoop-dataplatform.dbt_prod_stacks.banks',
  displayName: 'Banks',
  fields: [{ name: 'bank_id', dataType: 'INT64' }],
  details: {
    ...SOURCES_ANSWER.details,
    grain: ['bank_id'],
    mappings: [{ field: 'bank_id' }],
  },
};
const LEADS_ANSWER: CatalogueResource = {
  ...SOURCES_ANSWER,
  id: '04becf42-8eb1-40d2-9dca-bfc0d1e2f30a',
  key: 'immoscoop-dataplatform.dbt_prod_stacks.credit_leads',
  displayName: 'Credit leads',
  fields: [{ name: 'lead_id', dataType: 'STRING' }],
  details: {
    ...SOURCES_ANSWER.details,
    grain: ['lead_id'],
    mappings: [{ field: 'lead_id' }],
  },
};
const SOURCES = sourceOf(SOURCES_ANSWER);
const PER_BANK = sourceOf(PER_BANK_ANSWER);
const LEADS = sourceOf(LEADS_ANSWER);

/** lead_source of Weekly lead volume, which references a lead source: a many to one. */
const SOURCE: RelationField = {
  field: 'lead_source',
  identity: 'leadSource.code',
  kind: 'manyToOne',
  relationType: 'references',
  list: { source: SOURCES, field: 'code' },
  entities: [],
  other: null,
};
/** bank_id of Credit leads per bank, which relates to banks: a many to many, its credit leads listed in Credit leads. */
const BANK: RelationField = {
  field: 'bank_id',
  identity: 'bank.id',
  kind: 'manyToMany',
  relationType: 'relatesTo',
  list: { source: sourceOf(BANKS_ANSWER), field: 'bank_id' },
  entities: ['lead_id'],
  other: { source: LEADS, field: 'lead_id' },
};

const weeklyContext = (more: Partial<ProbeContext> = {}): ProbeContext => ({
  source: WEEKLY,
  fields: ['lead_source'],
  params: { lists: { lead_source: SOURCES_ANSWER.id }, bounds: {} },
  today: '2026-12-03',
  relations: { lead_source: SOURCE },
  ...more,
});
const bankContext = (more: Partial<ProbeContext> = {}): ProbeContext => ({
  source: PER_BANK,
  fields: ['bank_id'],
  params: { lists: {}, bounds: {} },
  today: '2026-12-03',
  relations: { bank_id: BANK },
  ...more,
});

describe('the lists of a field and its kind (DEC-ED-50, DEC-ED-62)', () => {
  const mapping = (more: Partial<RelatedMapping>): RelatedMapping => ({
    field: 'lead_source',
    kind: 'relation',
    relationType: 'references',
    identity: 'leadSource.code',
    cardinality: 'one',
    resources: [],
    ...more,
  });

  it('takes the kind from what is recorded: one on the left only when the field alone is the Grain, many on the right when the relation type holds many', () => {
    // Weekly lead volume has week_start and lead_source as its Grain.
    expect(kindOfMapping(WEEKLY, mapping({}))).toBe('manyToOne');
    expect(kindOfMapping(WEEKLY, mapping({ cardinality: 'many' }))).toBe('manyToMany');
    // Either counts as many.
    expect(kindOfMapping(WEEKLY, mapping({ cardinality: 'either' }))).toBe('manyToMany');
    // A relation whose cardinality catalogue could not read points at one.
    expect(kindOfMapping(WEEKLY, mapping({ cardinality: null }))).toBe('manyToOne');
    // Credit leads has lead_id alone as its Grain.
    expect(
      kindOfMapping(
        LEADS,
        mapping({
          field: 'lead_id',
          kind: 'is',
          relationType: null,
          cardinality: null,
        }),
      ),
    ).toBe('oneToOne');
    expect(
      kindOfMapping(
        LEADS,
        mapping({
          field: 'lead_id',
          kind: 'performedBy',
          relationType: null,
          cardinality: null,
        }),
      ),
    ).toBe('oneToOne');
    expect(kindOfMapping(LEADS, mapping({ field: 'lead_id', cardinality: 'many' }))).toBe('oneToMany');
    // A field of a Grain of two is one side of a pair.
    expect(
      kindOfMapping(
        PER_BANK,
        mapping({
          field: 'bank_id',
          relationType: 'relatesTo',
          cardinality: 'many',
        }),
      ),
    ).toBe('manyToMany');
  });

  it('offers the Resources that carry the identity as is, the one with it alone as its Grain first, then the highest Level, then by name; an aggregate apart', () => {
    const resource = (id: string, displayName: string, level: number, more: Partial<RelatedMapping['resources'][number]> = {}) => ({
      id,
      displayName,
      level,
      field: 'code',
      kind: 'is' as const,
      modelType: 'dimension' as const,
      grain: ['code'],
      ...more,
    });
    const zeta = resource('a1', 'Zeta sources', 2);
    const wide = resource('b2', 'Sources per day', 5, {
      grain: ['code', 'day'],
      modelType: 'state',
    });
    const alpha = resource('c3', 'Alpha sources', 4);
    const beta = resource('c4', 'Beta sources', 4);
    const weekly = resource('d4', 'Weekly lead volume', 3, {
      modelType: 'aggregate',
      grain: ['week_start', 'code'],
    });
    const leads = resource('e5', 'Leads', 5, {
      kind: 'relation',
      modelType: 'event',
      grain: ['lead_id'],
    });
    const lists = fieldLists(WEEKLY, mapping({ resources: [zeta, wide, beta, alpha, weekly, leads, alpha] }), null);
    expect(lists).toMatchObject({
      field: 'lead_source',
      identity: 'leadSource.code',
      mapping: 'relation',
      relationType: 'references',
      kind: 'manyToOne',
      proposed: 'c3',
      chosen: null,
    });
    expect(lists.lists.map((list) => [list.displayName, list.grainAlone])).toEqual([
      ['Alpha sources', true],
      ['Beta sources', true],
      ['Zeta sources', true],
      ['Sources per day', false],
    ]);
    expect(lists.grouped).toEqual([{ id: 'd4', displayName: 'Weekly lead volume', modelType: 'aggregate' }]);
    // The list kept is chosen only while the User sees it.
    expect(fieldLists(WEEKLY, mapping({ resources: [zeta, alpha] }), 'a1').chosen).toBe('a1');
    expect(fieldLists(WEEKLY, mapping({ resources: [zeta, alpha] }), 'b2').chosen).toBeNull();
    expect(fieldLists(WEEKLY, mapping({ resources: [weekly] }), null)).toMatchObject({ lists: [], proposed: null, chosen: null });
  });

  it('offers only the lists the User explores, when told which, the one proposed and the one kept among them (DEC-SR-65)', () => {
    const list = (id: string, displayName: string, level: number) => ({ id, displayName, level, field: 'code', kind: 'is' as const, modelType: 'dimension' as const, grain: ['code'] });
    const ours = list('a1', 'Lead sources', 3);
    // Of another Owner Unit, and of a higher Level: proposed first to who explores it.
    const theirs = list('b2', 'Lead source names', 4);
    const weekly = { ...list('d4', 'Weekly lead volume', 3), modelType: 'aggregate' as const, grain: ['week_start', 'code'] };
    const both = mapping({ resources: [ours, theirs, weekly] });
    expect(listsAmong(both)).toEqual(['a1', 'b2']);
    expect(listsAmong(mapping({ resources: [weekly, { ...ours, kind: 'relation' }] }))).toEqual([]);
    // Who explores both is offered both; who explores only Lead sources, that one alone.
    expect(fieldLists(WEEKLY, both, null, new Set(['a1', 'b2']))).toMatchObject({ proposed: 'b2', lists: [{ id: 'b2' }, { id: 'a1' }] });
    const one = fieldLists(WEEKLY, both, 'b2', new Set(['a1']));
    expect(one).toMatchObject({ proposed: 'a1', chosen: null, lists: [{ id: 'a1' }] });
    expect(one.lists).toHaveLength(1);
    // The aggregate is named as grouped by it all the same; none explored is no list at all.
    expect(one.grouped).toEqual([{ id: 'd4', displayName: 'Weekly lead volume', modelType: 'aggregate' }]);
    expect(fieldLists(WEEKLY, both, 'a1', new Set())).toMatchObject({ lists: [], proposed: null, chosen: null });
    expect(listFor(one, 'b2')).toBeNull();
  });

  it('matches against the list kept while the User sees it, else, with none kept, the one proposed (DEC-ED-60)', () => {
    const lists = fieldLists(
      WEEKLY,
      mapping({
        resources: [
          {
            id: 'a1',
            displayName: 'Lead sources',
            level: 3,
            field: 'code',
            kind: 'is',
            modelType: 'dimension',
            grain: ['code'],
          },
        ],
      }),
      null,
    );
    expect(listFor(lists, null)?.id).toBe('a1');
    expect(listFor({ ...lists, chosen: 'a1' }, 'a1')?.id).toBe('a1');
    // A list kept that the User no longer sees leaves the field out; the one proposed does not take its place.
    expect(listFor(lists, 'b2')).toBeNull();
    expect(listFor({ ...lists, lists: [], proposed: null }, null)).toBeNull();
  });

  it('takes the other fields of the Grain as the entities of the left side of a many to many', () => {
    expect(entitiesOf(PER_BANK, 'bank_id')).toEqual(['lead_id']);
    expect(entitiesOf(WEEKLY, 'lead_source')).toEqual(['week_start']);
    expect(entitiesOf(LEADS, 'lead_id')).toEqual([]);
  });
});

describe('the parameters of Relationships hold (DEC-ED-50, DEC-ED-65)', () => {
  const kept = {
    lists: { lead_source: SOURCES_ANSWER.id },
    bounds: { lead_source: { left: [1, 2, 5] } },
  };

  it('keeps per field the list chosen and the lower bounds of its groups, over what was kept; null takes either away', () => {
    expect(relationshipParams({}, WEEKLY, ['lead_source'])).toEqual({
      lists: {},
      bounds: {},
    });
    expect(relationshipParams({}, WEEKLY, ['lead_source'], kept)).toEqual(kept);
    expect(relationshipParams({ lists: { lead_source: 'F3ADBE31-7DA0-4FC1-8CB9-AEBFC0D1E2F9' } }, WEEKLY, [], kept)).toEqual({
      lists: { lead_source: 'f3adbe31-7da0-4fc1-8cb9-aebfc0d1e2f9' },
      bounds: kept.bounds,
    });
    expect(relationshipParams({ bounds: { lead_source: { right: [1, 10, 100] } } }, WEEKLY, [], kept)).toEqual({
      lists: kept.lists,
      bounds: { lead_source: { right: [1, 10, 100] } },
    });
    expect(relationshipParams({ lists: { lead_source: null }, bounds: { lead_source: null } }, WEEKLY, [], kept)).toEqual({ lists: {}, bounds: {} });
    expect(relationshipParams({ bounds: { lead_source: { left: null, right: null } } }, WEEKLY, [], kept)).toEqual({ lists: kept.lists, bounds: {} });
  });

  it('says what does not fit', () => {
    const check = (given: Record<string, unknown>) => relationshipParams(given, WEEKLY, []);
    expect(check({ rules: {} })).toBe('Relationships hold has no parameter rules.');
    expect(check({ lists: ['a'] })).toBe('lists holds per field the ID of the Resource it is matched against.');
    expect(check({ lists: { lead_kind: SOURCES_ANSWER.id } })).toBe('lead_kind is no field of this Resource.');
    expect(check({ lists: { lead_source: 'lead_sources' } })).toBe('The list of lead_source is the ID of a Resource.');
    expect(check({ bounds: 'many' })).toBe('bounds holds per field the lower bounds of its groups, left and right.');
    expect(check({ bounds: { lead_source: [1, 2] } })).toBe('The bounds of lead_source are { left, right }.');
    expect(check({ bounds: { lead_source: { left: [1], middle: [1] } } })).toBe('The bounds of lead_source are { left, right }.');
    expect(check({ bounds: { lead_source: { left: [] } } })).toBe('The left bounds of lead_source are 1 to 6 whole numbers of links.');
    expect(check({ bounds: { lead_source: { left: [1, 2, 3, 4, 5, 6, 7] } } })).toBe('The left bounds of lead_source are 1 to 6 whole numbers of links.');
    expect(check({ bounds: { lead_source: { right: [1, 2.5] } } })).toBe('The right bounds of lead_source are 1 to 6 whole numbers of links.');
    expect(check({ bounds: { lead_source: { right: [2, 5] } } })).toBe('The right bounds of lead_source start at 1, each above the one before.');
    expect(check({ bounds: { lead_source: { right: [1, 5, 5] } } })).toBe('The right bounds of lead_source start at 1, each above the one before.');
  });

  it('takes what it holds for one field out with the field (DEC-ED-40)', () => {
    const both = {
      lists: { lead_source: SOURCES_ANSWER.id, lead_channel: BANKS_ANSWER.id },
      bounds: { lead_source: { left: [1, 2] } },
    };
    expect(relationshipParamsWithout(both, 'lead_source')).toEqual({
      lists: { lead_channel: BANKS_ANSWER.id },
      bounds: {},
    });
    expect(relationshipParamsWithout({}, 'lead_source')).toEqual({
      lists: {},
      bounds: {},
    });
    expect(relationshipsHold.mergesKept).toBe(true);
  });
});

describe('the groups of a many to many (DEC-ED-56, DEC-ED-65)', () => {
  /** Credit leads by their number of banks: most went to one bank, a few to ten. */
  const SPREAD = [
    { k: 1, members: 100 },
    { k: 2, members: 50 },
    { k: 3, members: 30 },
    { k: 4, members: 20 },
    { k: 5, members: 10 },
    { k: 6, members: 8 },
    { k: 7, members: 5 },
    { k: 8, members: 4 },
    { k: 9, members: 2 },
    { k: 10, members: 1 },
  ];

  it('proposes each number of links as a group of its own while there are at most 6', () => {
    expect(
      proposeBounds([
        { k: 3, members: 5 },
        { k: 1, members: 50 },
        { k: 2, members: 20 },
      ]),
    ).toEqual([1, 2, 3]);
    // The first group starts at 1, also when no member has one link.
    expect(
      proposeBounds([
        { k: 2, members: 10 },
        { k: 5, members: 3 },
      ]),
    ).toEqual([1, 2, 5]);
    expect(proposeBounds([])).toEqual([1]);
  });

  it('else ranges that hold about as many rows each, at most 6, with round bounds', () => {
    expect(proposeBounds(SPREAD)).toEqual([1, 2, 3, 4, 6, 8]);
    const wide = Array.from({ length: 300 }, (_, index) => ({
      k: index + 1,
      members: 1,
    }));
    expect(proposeBounds(wide)).toEqual([1, 121, 151, 201, 251]);
  });

  it('groups the members of a side by its bounds, each to the highest number of links among its members', () => {
    expect(groupsOf(SPREAD, [1, 2, 3, 4, 6, 8])).toEqual([
      { from: 1, to: 1, members: 100, rows: 100 },
      { from: 2, to: 2, members: 50, rows: 100 },
      { from: 3, to: 3, members: 30, rows: 90 },
      { from: 4, to: 5, members: 30, rows: 130 },
      { from: 6, to: 7, members: 13, rows: 83 },
      { from: 8, to: 10, members: 7, rows: 60 },
    ]);
    // A group without members reaches to the next bound less one, the last to its own bound.
    expect(groupsOf([{ k: 3, members: 2 }], [1, 2, 5])).toEqual([
      { from: 1, to: 1, members: 0, rows: 0 },
      { from: 2, to: 3, members: 2, rows: 6 },
      { from: 5, to: 5, members: 0, rows: 0 },
    ]);
  });
});

describe('the SQL of Relationships hold (TR-ED-03, TR-ED-16)', () => {
  it('reads the field and its list over every partition, empty values left out, and answers aggregates only, one row per field', () => {
    const sql = relationshipsSql(weeklyContext());
    // The Resource once per field, every row of it, so that the same scan counts the rows it reads (DEC-UX-426); its
    // values are those with one.
    expect(sql).toContain(`a0 as (
  select cast(\`lead_source\` as string) as v, count(*) as n
  from \`immoscoop-dataplatform.dbt_prod_stacks.Weekly_Lead_Volume\`
  where ${everyPartition(WEEKLY)}
  group by v
),
l0 as (
  select v, n
  from a0
  where v is not null
)`);
    expect(sql.match(/from `immoscoop-dataplatform.dbt_prod_stacks.Weekly_Lead_Volume`/g)).toHaveLength(1);
    expect(sql).toContain(`r0 as (
  select cast(\`code\` as string) as v, count(*) as n
  from \`immoscoop-dataplatform.dbt_prod_stacks.lead_sources\`
  where \`code\` is not null
  group by v
)`);
    expect(sql).toMatch(/^-- EDA-Probe relationshipsHold on Weekly lead volume: aggregates only \(TR-ED-03\)\nwith\n/);
    // At most 8 values on their own, each on at least 2% of the rows (DEC-ED-63).
    expect(sql).toContain('where w > 0 and o > 0 and w >= 0.02 * total');
    expect(sql).toContain('coalesce(b.found_rank <= 8, false) as top');
    expect(sql).toContain('cast(null as string) as pairs');
    // Every column of its answer is an aggregate of t0, the rows it reads, or a many to many.
    expect(sql).toContain('select agg.*, eda_all.row_count, many.*\n');
    expect(sql).toMatch(/from t0\n\) as agg\ncross join \(\nselect coalesce\(sum\(n\), 0\) as row_count\nfrom a0\n\) as eda_all\ncross join \(\nselect\n {2}cast\(null as string\) as left_counts,/);
  });

  it('never takes a selection: it reads the whole history (DEC-ED-61)', () => {
    const selection = {
      where: [{ kind: 'empty' as const, field: 'lead_channel' }],
    };
    expect(relationshipsSql(weeklyContext({ selection }))).toBe(relationshipsSql(weeklyContext()));
  });

  it('answers a row per field, its index first, each against its own list', () => {
    const channel: RelationField = {
      ...SOURCE,
      field: 'lead_channel',
      identity: 'channel.code',
      list: { source: LEADS, field: 'lead_id' },
    };
    const sql = relationshipsSql(
      weeklyContext({
        fields: ['lead_source', 'lead_channel'],
        relations: { lead_source: SOURCE, lead_channel: channel },
      }),
    );
    expect(sql.split('\nunion all\n')).toHaveLength(2);
    expect(sql).toContain('  1 as field_index,');
    expect(sql).toContain('a1 as (\n  select cast(`lead_channel` as string) as v');
    expect(sql).toContain('l1 as (\n  select v, n\n  from a1\n  where v is not null\n)');
    expect(sql).toContain('r1 as (\n  select cast(`lead_id` as string) as v, count(*) as n\n  from `immoscoop-dataplatform.dbt_prod_stacks.credit_leads`');
  });

  it('weighs the list for a one to many, the Resource otherwise (DEC-ED-63)', () => {
    expect(relationshipsSql(weeklyContext())).toContain('select v, here, there, here as w, there as o\n');
    const flipped = relationshipsSql(
      weeklyContext({
        relations: { lead_source: { ...SOURCE, kind: 'oneToMany' } },
      }),
    );
    expect(flipped).toContain('select v, here, there, there as w, here as o\n');
  });

  it('counts the links of both sides of a many to many, the pairs of their numbers, and the entities of the list without a pair (DEC-ED-56, DEC-ED-66)', () => {
    const sql = relationshipsSql(bankContext());
    expect(sql).toContain(`e0 as (
  select cast(\`lead_id\` as string) as e, cast(\`bank_id\` as string) as v, count(*) as n
  from \`immoscoop-dataplatform.dbt_prod_stacks.credit_leads_per_bank\`
  where ${everyPartition(PER_BANK)}
    and \`bank_id\` is not null
    and \`lead_id\` is not null
  group by e, v
)`);
    expect(sql).toContain('select v, if(r.v is null, 0, vr.k) as kr\n  from vr0 as vr\n  left join r0 as r using (v)');
    expect(sql).toContain('select el.k as kl, vk.kr, sum(x.n) as row_count');
    expect(sql).toContain('o0 as (\n  select cast(`lead_id` as string) as v, count(*) as n\n  from `immoscoop-dataplatform.dbt_prod_stacks.credit_leads`');
    expect(sql).toContain('(select count(*) from o0 as o left join el0 as el on el.e = o.v where el.e is null) as unpaired');
    expect(sql).toContain('order by row_count desc, kl, kr limit 10000)) from p0) as pairs');
    // Without a list of the credit leads, the entities without a pair are not counted.
    expect(relationshipsSql(bankContext({ relations: { bank_id: { ...BANK, other: null } } }))).toContain('cast(null as int64) as unpaired');
  });

  it('takes each row as an entity of its own, with one link, when the field alone makes the Grain', () => {
    const sql = relationshipsSql(
      bankContext({
        relations: { bank_id: { ...BANK, entities: [], other: null } },
      }),
    );
    expect(sql).not.toContain('e0 as (');
    expect(sql).toContain('select 1 as kl, if(r.v is null, 0, l.n) as kr, sum(l.n) as row_count');
    expect(sql).toContain('(select to_json_string([struct(1 as k, sum(n) as members)]) from l0) as left_counts');
  });

  it('counts each side per value, or per pair, before it joins, and joins on the value or the entity only, never all rows on one key', () => {
    // A join of the rows to a table of a few rows on a key that many rows share, or a window over all of them, puts
    // them on one worker: Distribution of numbers timed out on 1.26M rows that way.
    const many = relationshipsSql(bankContext());
    const plain = relationshipsSql(
      weeklyContext({
        fields: ['lead_source', 'lead_channel'],
        relations: {
          lead_source: SOURCE,
          lead_channel: { ...SOURCE, field: 'lead_channel' },
        },
      }),
    );
    for (const sql of [many, plain]) {
      const ctes = [...sql.matchAll(/^(\w+) as \(\n([\s\S]*?)\n\),?$/gm)].map(([, name, body]) => ({ name: name!, body: body! }));
      expect(ctes.length).toBeGreaterThan(5);
      for (const { name, body } of ctes) {
        // Each CTE that reads a table counts what it reads in the same step.
        if (/from `/.test(body)) expect(body, name).toMatch(/\n {2}group by (v|e, v)$/);
        // Joins are on the value or the entity, or cross in a table of one row.
        for (const [join] of body.matchAll(/(?:full |left )?join \w+ as \w+ (?:using \(\w+\)|on [^\n]+)|cross join \w+/g)) {
          expect(join, name).toMatch(/using \((v|e)\)$|on el\.e = o\.v$|cross join s\d$/);
        }
        // The one window ranks the values on at least 2% of the rows, at most 50.
        for (const [window] of body.matchAll(/over \([^)]*\)/g)) {
          expect(window, name).toBe('over (order by w desc, v)');
          expect(body, name).toContain('w >= 0.02 * total');
        }
      }
      // The total of the weighed side is a table of one row.
      expect(sql).toMatch(/^s0 as \(\n {2}select sum\(w\) as total\n {2}from k0\n\)/m);
      expect(sql).not.toMatch(/over \(\)|partition by|field_index\)| not in /);
    }
  });

  it('a field without a list was left out of the run: its SQL cannot be written', () => {
    expect(() => relationshipsSql(weeklyContext({ relations: {} }))).toThrow(AnswerMismatch);
  });
});

describe('the SQL of a finding (TR-ED-16)', () => {
  const finding = (relation: ProbeContext['relation'], more: Partial<ProbeContext> = {}) => relationshipsSql(weeklyContext({ relation, ...more }));

  it('lists the values of a part with their rows here and in the list', () => {
    expect(finding({ kind: 'value', value: "web'site" })).toMatch(/select v as value, here as rows_here, there as rows_in_list\nfrom t0\nwhere v = 'web\\'site'\norder by w desc, v$/);
    expect(finding({ kind: 'tail' })).toMatch(/where w > 0 and o > 0 and not top\norder by w desc, v$/);
    expect(finding({ kind: 'none' })).toMatch(/where w > 0 and o = 0\norder by w desc, v$/);
    expect(finding({ kind: 'twice' })).toMatch(/where w > 0 and o >= 2\norder by w desc, v$/);
    expect(finding({ kind: 'never' })).toMatch(/where w = 0 and o > 0\norder by v$/);
    // Only the common table expressions of its field, not the aggregates.
    expect(finding({ kind: 'none' })).not.toContain('field_index');
  });

  it('lists the entities of a group, the pairs of a band, and the entities without a pair of a many to many', () => {
    const bank = (relation: ProbeContext['relation'], rel: RelationField = BANK) => relationshipsSql(bankContext({ relation, relations: { bank_id: rel } }));
    expect(bank({ kind: 'group', side: 'left', from: 2, to: 4 })).toMatch(/select e as entity, k as links\nfrom el0\nwhere k between 2 and 4\norder by links desc, entity$/);
    expect(bank({ kind: 'group', side: 'right', from: 5, to: 12 })).toMatch(/from vr0 as x\njoin r0 using \(v\)\nwhere x\.k between 5 and 12\norder by links desc, value$/);
    expect(
      bank({
        kind: 'band',
        left: { from: 1, to: 1 },
        right: { from: 5, to: 12 },
      }),
    ).toContain('where el.k between 1 and 1 and vk.kr > 0 and vk.kr between 5 and 12');
    expect(bank({ kind: 'band', left: { from: 1, to: 3 }, right: null })).toContain('where el.k between 1 and 3 and vk.kr = 0');
    expect(bank({ kind: 'unpaired' })).toMatch(/select o\.v as entity\nfrom o0 as o\nleft join el0 as el on el\.e = o\.v\nwhere el\.e is null\norder by entity$/);
    // Without a list of the credit leads, there is nothing to list them from.
    expect(() => bank({ kind: 'unpaired' }, { ...BANK, other: null })).toThrow(RelationUnfit);
  });

  it('refuses a part of a many to many on another kind, and a finding on more than one field', () => {
    expect(() => finding({ kind: 'group', side: 'left', from: 1, to: 1 })).toThrow(RelationUnfit);
    expect(() => finding({ kind: 'band', left: { from: 1, to: 1 }, right: null })).toThrow(RelationUnfit);
    expect(() => finding({ kind: 'unpaired' })).toThrow(RelationUnfit);
    expect(() => finding({ kind: 'none' }, { fields: ['lead_source', 'lead_channel'] })).toThrow(RelationUnfit);
  });
});

describe('the results of Relationships hold (FR-ED-26)', () => {
  const ROW = {
    field_index: '0',
    left_rows: '312',
    left_values: '3',
    right_rows: '3',
    right_values: '3',
    found_rows: '312',
    top_values: '[{"value":"website","row_count":"200","finds":"1"},{"value":"app","row_count":"100","finds":"1"}]',
    tail_values: '1',
    tail_rows: '12',
    tail_finds: '1',
    tail_first: '[{"value":"partner","row_count":12}]',
    none_values: '0',
    none_rows: '0',
    none_most: null,
    twice_values: '0',
    twice_rows: '0',
    never_values: '0',
    never_rows: '0',
    never_first: null,
    every_once: false,
    left_counts: null,
    right_counts: null,
    pairs: null,
    unpaired: null,
  };

  it('gives the rows it read of the Resource, those of its first field with a value or without, not those of the list (DEC-UX-426)', () => {
    const answer = [
      { ...ROW, row_count: '340' },
      { ...ROW, field_index: '1', row_count: '340' },
    ];
    expect(relationshipsRowsRead(answer)).toBe(340);
    expect(relationshipsHold.rowsRead(answer, weeklyContext())).toBe(340);
    // Its results are the same as without it.
    expect(relationshipsResults([answer[0] as typeof ROW], weeklyContext())).toEqual(relationshipsResults([ROW], weeklyContext()));
    // An answer that does not count them does not tell them.
    expect(relationshipsRowsRead([ROW])).toBeNull();
  });

  it('reads a field as expected when every value finds exactly one row, look at this when one finds none or two (DEC-ED-53)', () => {
    const [result] = relationshipsResults([ROW], weeklyContext());
    expect(result).toEqual({
      subject: 'lead_source',
      reading: 'expected',
      data: {
        kind: 'manyToOne',
        drawn: 'manyToOne',
        relationType: 'references',
        identity: 'leadSource.code',
        list: {
          id: SOURCES_ANSWER.id,
          displayName: 'Lead sources',
          field: 'code',
        },
        left: { rows: 312, values: 3 },
        right: { rows: 3, values: 3 },
        weight: 'left',
        found: 312,
        top: [
          { value: 'website', rows: 200, finds: 1 },
          { value: 'app', rows: 100, finds: 1 },
        ],
        tail: {
          values: 1,
          rows: 12,
          finds: 1,
          first: [{ value: 'partner', rows: 12 }],
        },
        none: { values: 0, rows: 0, most: [] },
        twice: { values: 0, rows: 0 },
        never: { values: 0, rows: 0, first: [] },
        everyOnce: false,
        many: null,
      },
    });
    expect(relationshipsResults([{ ...ROW, twice_values: '1', twice_rows: '200' }], weeklyContext())[0]?.reading).toBe('look');
    expect(relationshipsResults([{ ...ROW, none_values: '1', none_rows: '4' }], weeklyContext())[0]?.reading).toBe('look');
    // The rows of the list never pointed at are for the Owner to judge.
    expect(
      relationshipsResults(
        [
          {
            ...ROW,
            never_values: '2',
            never_rows: '2',
            never_first: '["fair","print"]',
          },
        ],
        weeklyContext(),
      )[0]?.reading,
    ).toBe('expected');
  });

  it('draws a many to one in which every value occurs once as a one to one, its kind as recorded (DEC-ED-62, DEC-ED-64)', () => {
    const [result] = relationshipsResults([{ ...ROW, every_once: 'true' }], weeklyContext());
    expect(result?.data).toMatchObject({
      kind: 'manyToOne',
      drawn: 'oneToOne',
      everyOnce: true,
    });
    const [many] = relationshipsResults(
      [
        {
          ...ROW,
          every_once: true,
          left_counts: '[]',
          right_counts: '[]',
          pairs: '[]',
        },
      ],
      bankContext(),
    );
    expect(many?.data).toMatchObject({
      kind: 'manyToMany',
      drawn: 'manyToMany',
    });
  });

  it('groups both sides of a many to many by the bounds Data Hub proposes or those of the Owner, with the links between each pair of groups (DEC-ED-56, DEC-ED-65)', () => {
    // Four credit leads went to one bank, one to two; one bank has four of them, one has one; a fifth bank is no bank of the list.
    const row = {
      ...ROW,
      left_counts: '[{"k":1,"members":4},{"k":2,"members":1}]',
      right_counts: '[{"k":1,"members":1},{"k":4,"members":1}]',
      pairs: '[{"kl":1,"kr":4,"row_count":3},{"kl":2,"kr":4,"row_count":1},{"kl":2,"kr":1,"row_count":1},{"kl":1,"kr":0,"row_count":1}]',
      unpaired: '2',
    };
    const [result] = relationshipsResults([row], bankContext());
    expect(result?.data).toMatchObject({
      kind: 'manyToMany',
      relationType: 'relatesTo',
      list: { displayName: 'Banks', field: 'bank_id' },
    });
    expect((result?.data as { many: unknown }).many).toEqual({
      entities: ['lead_id'],
      bounds: {
        left: [1, 2],
        right: [1, 4],
        proposed: { left: true, right: true },
      },
      left: [
        { from: 1, to: 1, members: 4, rows: 4 },
        { from: 2, to: 2, members: 1, rows: 2 },
      ],
      right: [
        { from: 1, to: 1, members: 1, rows: 1 },
        { from: 4, to: 4, members: 1, rows: 4 },
      ],
      links: [
        { left: 0, right: 1, rows: 3 },
        { left: 0, right: null, rows: 1 },
        { left: 1, right: 0, rows: 1 },
        { left: 1, right: 1, rows: 1 },
      ],
      unpaired: {
        list: {
          id: LEADS_ANSWER.id,
          displayName: 'Credit leads',
          field: 'lead_id',
        },
        values: 2,
      },
    });
    const [owned] = relationshipsResults(
      [row],
      bankContext({
        params: { lists: {}, bounds: { bank_id: { left: [1] } } },
      }),
    );
    expect((owned?.data as { many: { bounds: unknown; left: unknown } }).many).toMatchObject({
      bounds: {
        left: [1],
        right: [1, 4],
        proposed: { left: false, right: true },
      },
      left: [{ from: 1, to: 2, members: 5, rows: 6 }],
    });
  });

  it('refuses an answer without a row for a field, or with lists that are none', () => {
    expect(() => relationshipsResults([], weeklyContext())).toThrow(AnswerMismatch);
    expect(() => relationshipsResults([{ ...ROW, top_values: '{"value":"web"}' }], weeklyContext())).toThrow(AnswerMismatch);
    expect(() => relationshipsResults([{ ...ROW, left_counts: '{"k":1}', right_counts: '[]', pairs: '[]' }], bankContext())).toThrow(AnswerMismatch);
  });
});

describe('Relationships hold in words (DEC-ED-44)', () => {
  it('says what each field was matched against, and what each column of its answer holds', () => {
    expect(relationshipsSettings(weeklyContext())).toBe('lead_source matched against Lead sources on code');
    expect(relationshipsSettings(weeklyContext({ relations: {} }))).toBeNull();
    expect(relationshipsLegend(weeklyContext())[0]).toBe('field_index: 0 for lead_source');
    expect(relationshipsLegend(weeklyContext({ relation: { kind: 'none' } }))[0]).toMatch(/^value: a value of the field/);
    expect(
      relationshipsLegend(
        weeklyContext({
          relations: { lead_source: { ...SOURCE, kind: 'oneToMany' } },
        }),
      ).at(-1),
    ).toMatch(/of the list for a one to many/);
  });
});
