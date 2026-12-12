import type { Sight } from '@datahub/contracts/clearance';
import { describe, expect, it } from 'vitest';
import {
  assemble,
  clashes,
  convert,
  derive,
  inUserLines,
  notChosen,
  numbered,
  newSource,
  parseSources,
  RECENT_DAYS,
  recentFilter,
  type ResourceSource,
  shapeCte,
  sourceTemplate,
  sourcesRead,
  WRITTEN_BY_DATA_HUB,
  withoutHidden,
  writeSources,
  YOUR_SQL,
} from './sources.js';

const LEADS = { id: '11111111-1111-4111-8111-111111111111', key: 'proj.marts.leads', fields: ['lead_id', 'agency', 'created_on', 'email'], partition: 'created_on' };
const VISITS = { id: '22222222-2222-4222-8222-222222222222', key: 'proj.marts.visits', fields: ['visit_id', 'lead_id', 'visited_on'], partition: null };

/** Every field as it is, on every row: what a colleague sees before Clearance (DEC-SR-56). */
const sightOf = (resource: string, fields: string[], form: 'view' | 'masked' = 'view'): Sight => ({
  resource,
  fields: fields.map((field) => ({ field, classification: field === 'email' ? 'personal-data' : 'common', rules: [{ kind: 'grant', rows: [], form: field === 'email' ? form : 'view', by: 'x.y' }] })),
  totals: [],
});

const factsOf = (resource: typeof LEADS, form: 'view' | 'masked' = 'view'): ResourceSource => ({
  resource: resource.id,
  key: resource.key,
  fullName: resource.key.replace('leads', 'Leads'),
  collectionId: 'c1',
  started: form !== 'view',
  fields: resource.fields.map((name) => ({ name, type: name.endsWith('_on') ? 'DATE' : 'STRING' })),
  sight: sightOf(resource.id, resource.fields, form),
  hidden: [],
  classifications: [{ name: 'personal-data', mask: 'firstLetterAndDomain', hash: 'own' }],
});

describe('turning a query of before into one that reads Source CTEs (DEC-SR-55)', () => {
  it('reads the Source CTE in the place of the table, with the fields the SQL reads, each as it is', () => {
    const { sql, sources } = convert('select lead_id, agency\nfrom `proj.marts.leads`\nwhere created_on >= date_sub(current_date(), interval 28 day)\n', [LEADS], 'proj');
    expect(sql).toBe('select lead_id, agency\nfrom leads\nwhere created_on >= date_sub(current_date(), interval 28 day)\n');
    expect(sources).toEqual([
      {
        name: 'leads',
        resource: LEADS.id,
        rows: [],
        fields: [
          { field: 'lead_id', form: 'view' },
          { field: 'agency', form: 'view' },
          { field: 'created_on', form: 'view' },
        ],
      },
    ]);
  });

  it('keeps a CTE Data Hub wrote in the SQL, reading the Source CTE under a name of its own, with the alias of the table', () => {
    const before = 'with\n\nleads as (\n    select\n        lead_id\n    from\n        `proj.marts.leads`\n)\n\nselect l.lead_id from leads l join marts.visits using (lead_id)';
    const { sql, sources } = convert(before, [LEADS, VISITS], 'proj');
    expect(sql).toContain('from\n        leads_2 leads\n)');
    expect(sql).toContain('join visits using (lead_id)');
    expect(sources.map((source) => source.name)).toEqual(['leads_2', 'visits']);
    // `lead_id` is named, and each Source CTE reads at least one field.
    expect(sources[1]?.fields).toEqual([{ field: 'lead_id', form: 'view' }]);
  });

  it('reads every field where the SQL selects *, and at least the partition column', () => {
    expect(convert('select * from proj.marts.leads', [LEADS], 'proj').sources[0]?.fields.map((field) => field.field)).toEqual(LEADS.fields);
    expect(convert('select count(*) from proj.marts.leads', [LEADS], 'proj').sources[0]?.fields.map((field) => field.field)).toEqual(['created_on']);
  });
});

describe('the Source CTEs after the SQL changed', () => {
  it('follows the fields the SQL reads, keeping the form a field asked', () => {
    const sources = [{ name: 'leads', resource: LEADS.id, rows: [], fields: [{ field: 'email', form: 'hashed' as const }] }];
    const derived = derive('select email, agency from leads', sources, (id) => (id === LEADS.id ? LEADS : undefined));
    expect(derived[0]?.fields).toEqual([
      { field: 'agency', form: 'view' },
      { field: 'email', form: 'hashed' },
    ]);
    // One of a Resource the User no longer sees stays as it was.
    expect(derive('select 1 from leads', sources, () => undefined)).toEqual(sources);
  });

  it('keeps the fields its User chose, whatever the SQL reads (DEC-SR-57)', () => {
    const chosen = [{ name: 'leads', resource: LEADS.id, rows: [], fields: [{ field: 'lead_id', form: 'view' as const }], chosen: true as const }];
    expect(derive('select email, agency from leads', chosen, (id) => (id === LEADS.id ? LEADS : undefined))).toEqual(chosen);
    expect(derive('select * from leads', chosen, (id) => (id === LEADS.id ? LEADS : undefined))).toEqual(chosen);
  });

  it('knows which Source CTEs the SQL reads, and a CTE of its own named as one', () => {
    const sources = [
      { name: 'leads', resource: LEADS.id, rows: [], fields: [{ field: 'lead_id', form: 'view' as const }] },
      { name: 'visits', resource: VISITS.id, rows: [], fields: [{ field: 'visit_id', form: 'view' as const }] },
    ];
    expect(sourcesRead('select * from LEADS', sources).map((source) => source.name)).toEqual(['leads']);
    expect(clashes('with visits as (select 1) select * from visits', sources)).toEqual(['visits']);
  });
});

describe('the SQL BigQuery gets (FR-SR-79, FR-SR-85, FR-SR-86)', () => {
  const ctes = [
    { name: 'leads', sql: 'leads as (\n  select\n    lead_id\n  from `proj.marts.Leads`\n)' },
    { name: 'visits', sql: 'visits as (\n  select\n    visit_id\n  from `proj.marts.visits`\n)' },
  ];

  it('writes the Source CTEs first, then the SQL of the User on lines of its own', () => {
    const assembled = assemble('select *\nfrom leads', ctes);
    expect(assembled.sql.split('\n')).toEqual([
      WRITTEN_BY_DATA_HUB,
      'with leads as (',
      '  select',
      '    lead_id',
      '  from `proj.marts.Leads`',
      '),',
      'visits as (',
      '  select',
      '    visit_id',
      '  from `proj.marts.visits`',
      ')',
      YOUR_SQL,
      'select *',
      'from leads',
    ]);
    expect(assembled.offset).toBe(12);
    expect(assembled.ctes).toEqual([
      { name: 'leads', from: 2, to: 6 },
      { name: 'visits', from: 7, to: 11 },
    ]);
    expect(numbered(assembled).slice(11)).toEqual([
      { bigQuery: 12, yours: null, text: YOUR_SQL },
      { bigQuery: 13, yours: 1, text: 'select *' },
      { bigQuery: 14, yours: 2, text: 'from leads' },
    ]);
  });

  it('goes on in the `with` of SQL that starts with its own, every word of the User where it was', () => {
    const user = '-- mine\nWITH RECURSIVE\n  x as (select 1 as n)\nselect * from x';
    const assembled = assemble(user, ctes.slice(0, 1));
    const lines = assembled.sql.split('\n');
    expect(lines[1]).toBe('with recursive leads as (');
    expect(lines.slice(assembled.offset)).toEqual(['-- mine', '              ', '  x as (select 1 as n)', 'select * from x']);
    expect(lines[assembled.offset - 2]).toBe('),');
    expect(assemble(user, [])).toEqual({ sql: user, offset: 0, ctes: [] });
  });

  it('says the place of an error on the line of the User, or in which Source CTE it is', () => {
    const assembled = assemble('select lead_idd\nfrom leads', ctes);
    expect(inUserLines('Unrecognized name: lead_idd; Did you mean lead_id? at [13:8]', assembled)).toBe('Unrecognized name: lead_idd; Did you mean lead_id? at [1:8]');
    expect(inUserLines('Unrecognized name: lead_id at [4:5]', assembled)).toBe('Unrecognized name: lead_id in the Source CTE leads');
  });
});

describe('writing the Source CTEs for whoever runs (FR-SR-83)', () => {
  const ask = { name: 'leads', resource: LEADS.id, rows: [], fields: [{ field: 'lead_id', form: 'view' as const }, { field: 'email', form: 'view' as const }] };

  it('writes what the Sight gives, from the table in its own case', () => {
    const written = writeSources([ask], (id) => (id === LEADS.id ? factsOf(LEADS) : undefined));
    expect(written.problems).toEqual([]);
    expect(written.ctes).toEqual([{ name: 'leads', sql: 'leads as (\n  select\n    lead_id,\n    email\n  from `proj.marts.Leads`\n)' }]);
    expect(written.hashes).toBe(false);
  });

  it('writes nothing for a Source CTE that asks more than its runner gets, and says the field and the form they get', () => {
    const written = writeSources([ask], () => factsOf(LEADS, 'masked'));
    expect(written.ctes).toEqual([]);
    expect(written.problems).toEqual([{ source: ask, problems: [{ problem: 'field', field: 'email', asked: 'view', gets: 'masked' }] }]);
    // Lowered to masked, it runs, masked as its Classification says, a hash with the key that never shows.
    const lowered = writeSources([{ ...ask, fields: [{ field: 'email', form: 'masked' }] }], () => factsOf(LEADS, 'masked'));
    expect(lowered.ctes[0]?.sql).toContain("concat(left(cast(email as string), 1), '••'");
    const hashed = writeSources([{ ...ask, fields: [{ field: 'email', form: 'hashed' }] }], () => factsOf(LEADS, 'masked'));
    expect(hashed.hashes).toBe(true);
    expect(hashed.parameters.map((parameter) => parameter.name)).toEqual(['_dh1_collection']);
    expect(hashed.ctes[0]?.sql).toContain('@clearance_hash_key');
  });

  it('writes the shape of a Source CTE for a check without a runner', () => {
    expect(shapeCte({ ...ask, fields: [{ field: 'lead_id', form: 'view' }, { field: 'email', form: 'hashed' }] }, 'proj.marts.Leads').sql).toBe(
      'leads as (\n  select\n    lead_id,\n    cast(email as string) as email\n  from `proj.marts.Leads`\n)',
    );
    expect(shapeCte({ ...ask, totals: { groupBy: [{ field: 'agency' }], measures: [{ field: 'lead_id', measure: 'countDistinct', as: 'leads' }] } }, 'p.d.t').sql).toBe(
      'leads as (\n  select\n    agency,\n    count(distinct lead_id) as leads\n  from `p.d.t`\n  group by 1\n)',
    );
  });

  it('reads the pseudo-columns of the partitioning of its table the SQL names, as they are (DEC-SR-59 (3))', () => {
    const loaded = { ...factsOf(LEADS, 'masked'), pseudo: ['_PARTITIONTIME', '_PARTITIONDATE'] };
    const masked = { ...ask, fields: [{ field: 'lead_id', form: 'view' as const }, { field: 'email', form: 'masked' as const }] };
    const sql = 'select lead_id, email, _partitiontime as loaded_at\nfrom leads\nwhere _PARTITIONTIME >= timestamp_sub(current_timestamp(), interval 7 day)';
    const written = writeSources([masked], () => loaded, sql);
    expect(written.problems).toEqual([]);
    expect(written.ctes[0]?.sql).toMatch(/ as email,\n {4}_PARTITIONTIME\n {2}from `proj\.marts\.Leads`\n\)$/);
    // One the SQL does not name it leaves out, as `select *` would otherwise give a column BigQuery refuses.
    expect(writeSources([masked], () => loaded, 'select * from leads').ctes[0]?.sql).not.toContain('_PARTITION');
    expect(shapeCte(masked, 'proj.marts.Leads', ['_PARTITIONTIME', 'email', 'phone']).sql).toBe(
      'leads as (\n  select\n    lead_id,\n    cast(email as string) as email,\n    _PARTITIONTIME\n  from `proj.marts.Leads`\n)',
    );
  });

  it('writes the shape of totals that count rows and group a date per week (DEC-SR-58)', () => {
    const totals = {
      groupBy: [{ field: 'agency' }, { field: 'created_at', per: 'week' as const, as: 'week' }, { field: 'email', form: 'hashed' as const }],
      measures: [{ measure: 'countRows' as const, as: 'leads' }],
    };
    expect(shapeCte({ ...ask, totals }, 'p.d.t').sql).toBe(
      'leads as (\n  select\n    agency,\n    date_trunc(cast(created_at as date), week(monday)) as week,\n    cast(email as string) as email,\n    count(*) as leads\n  from `p.d.t`\n  group by 1, 2, 3\n)',
    );
  });
});

describe('the Source CTEs in a request', () => {
  it('takes what fits', () => {
    const sources = [{ name: 'leads', resource: LEADS.id, fields: [{ field: 'email', form: 'masked' }] }];
    expect(parseSources(sources)).toEqual([{ name: 'leads', resource: LEADS.id, rows: [], fields: [{ field: 'email', form: 'masked' }] }]);
    // Whether its User chose its fields is kept with it, and only when they did (DEC-SR-57).
    expect(parseSources([{ ...sources[0], chosen: true }])).toEqual([{ name: 'leads', resource: LEADS.id, rows: [], fields: [{ field: 'email', form: 'masked' }], chosen: true }]);
    expect(parseSources([{ ...sources[0], chosen: false }])).toEqual(parseSources(sources));
    expect(parseSources([{ ...sources[0], chosen: 'yes' }])).toMatch(/chosen is true or false/);
  });

  it('takes a Filter that compares with a Parameter or a day counted from today, and refuses another value (DEC-SR-62)', () => {
    const rows = [
      { field: 'region', operator: 'eq', values: [{ parameter: 'region' }] },
      { field: 'created_at', operator: 'ge', values: [{ daysAgo: 90 }] },
    ];
    expect(parseSources([{ name: 'leads', resource: LEADS.id, rows, fields: [{ field: 'email', form: 'masked' }] }])).toEqual([{ name: 'leads', resource: LEADS.id, rows, fields: [{ field: 'email', form: 'masked' }] }]);
    expect(parseSources([{ name: 'leads', resource: LEADS.id, rows: [{ field: 'created_at', operator: 'ge', values: [{ daysAgo: -1 }] }], fields: [] }])).toMatch(/0 to 36500 days ago/);
  });

  it('takes totals that count rows and group a date per day, week or month (DEC-SR-58)', () => {
    const totals = {
      groupBy: [{ field: 'agency', form: 'view' }, { field: 'created_at', per: 'week', as: 'week' }, { field: 'email', form: 'hashed' }, { field: 'region', as: 'region' }],
      measures: [{ measure: 'countRows', as: 'leads' }, { field: 'lead_id', measure: 'countDistinct', as: 'people' }],
    };
    expect(parseSources([{ name: 'leads', resource: LEADS.id, fields: [{ field: 'agency', form: 'view' }], totals }])).toEqual([
      {
        name: 'leads',
        resource: LEADS.id,
        rows: [],
        fields: [{ field: 'agency', form: 'view' }],
        // As is and a name that is the field's own are left out, so one totals has one way to be written.
        totals: {
          groupBy: [{ field: 'agency' }, { field: 'created_at', per: 'week', as: 'week' }, { field: 'email', form: 'hashed' }, { field: 'region' }],
          measures: [{ measure: 'countRows', as: 'leads' }, { field: 'lead_id', measure: 'countDistinct', as: 'people' }],
        },
      },
    ]);
    // Totals with groups and no measure yet are a step on the way, as the page draws it.
    expect(parseSources([{ name: 'leads', resource: LEADS.id, fields: [], totals: { groupBy: [{ field: 'agency' }], measures: [] } }])).toEqual([
      { name: 'leads', resource: LEADS.id, rows: [], fields: [], totals: { groupBy: [{ field: 'agency' }], measures: [] } },
    ]);
  });

  it('refuses what does not', () => {
    expect(parseSources({})).toMatch(/at most 10/);
    expect(parseSources([{ name: '1x', resource: LEADS.id, fields: [] }])).toMatch(/SQL name/);
    expect(parseSources([{ name: 'a', resource: 'leads', fields: [] }])).toMatch(/by its ID/);
    expect(parseSources([{ name: 'a', resource: LEADS.id, fields: [] }])).toMatch(/at least one field/);
    expect(parseSources([{ name: 'a', resource: LEADS.id, fields: [{ field: 'email', form: 'totals' }] }])).toMatch(/form one of/);
    expect(parseSources([{ name: 'a', resource: LEADS.id, fields: [{ field: 'x', form: 'view' }] }, { name: 'A', resource: LEADS.id, fields: [{ field: 'x', form: 'view' }] }])).toMatch(/taken/);
    expect(parseSources([{ name: 'a', resource: LEADS.id, fields: [], totals: { groupBy: [], measures: [{ field: 'x', measure: 'median', as: 'm' }] } }])).toMatch(/measure one of/);
    expect(parseSources([{ name: 'a', resource: LEADS.id, fields: [], totals: { groupBy: [], measures: [] } }])).toMatch(/group by a field or measure one/);
    expect(parseSources([{ name: 'a', resource: LEADS.id, fields: [], totals: { groupBy: ['agency'], measures: [] } }])).toMatch(/each group is/);
    expect(parseSources([{ name: 'a', resource: LEADS.id, fields: [], totals: { groupBy: [{ field: 'x', per: 'year' }], measures: [] } }])).toMatch(/each group is/);
    expect(parseSources([{ name: 'a', resource: LEADS.id, fields: [], totals: { groupBy: [{ field: 'x', per: 'week', form: 'masked' }], measures: [] } }])).toMatch(/grouped as it is/);
    expect(parseSources([{ name: 'a', resource: LEADS.id, fields: [], totals: { groupBy: [{ field: 'x' }, { field: 'x' }], measures: [] } }])).toMatch(/grouped by twice/);
    expect(parseSources([{ name: 'a', resource: LEADS.id, fields: [], totals: { groupBy: [], measures: [{ measure: 'countRows', as: 'n' }, { measure: 'countRows', as: 'm' }] } }])).toMatch(/count rows once/);
    expect(parseSources([{ name: 'a', resource: LEADS.id, fields: [], totals: { groupBy: [{ field: 'x', as: 'N' }], measures: [{ measure: 'countRows', as: 'n' }] } }])).toMatch(/name n is there twice/);
    expect(parseSources([{ name: 'a', resource: LEADS.id, fields: [], extra: 1 }])).toMatch(/no field extra/);
  });
});

describe('the Source of a Resource for a Lens', () => {
  it('leaves out its Hidden Fields, whoever runs it (DEC-RC-50)', () => {
    const source = { ...factsOf(LEADS), hidden: ['email'] };
    const lens = withoutHidden(source);
    expect(lens.fields.map((field) => field.name)).not.toContain('email');
    expect(lens.sight.fields.map((field) => field.field)).not.toContain('email');
    expect(lens.hidden).toEqual([]);
    expect(withoutHidden(factsOf(LEADS))).toEqual(factsOf(LEADS));
  });
});

describe('a field the SQL reads that the line of its Resource does not choose (FR-SR-86, DEC-SR-57)', () => {
  const sql = 'select l.lead_id,\n       l.email, v.visited_on\nfrom leads l\njoin visits v using (lead_id)';
  const leads = { name: 'leads', resource: LEADS.id, rows: [], fields: [{ field: 'lead_id', form: 'view' as const }], chosen: true as const };
  const visits = { name: 'visits', resource: VISITS.id, rows: [], fields: [{ field: 'visit_id', form: 'view' as const }], chosen: true as const };
  const facts = (id: string) => (id === LEADS.id ? factsOf(LEADS) : id === VISITS.id ? { ...factsOf(LEADS), resource: VISITS.id, fields: VISITS.fields.map((name) => ({ name, type: 'STRING' })) } : undefined);

  it('names the line that could read it, and where it stands on the line of the User BigQuery names', () => {
    const found = notChosen('Unrecognized name: email at [2:10]', sql, [leads, visits], facts);
    expect(found).toEqual({ source: leads, field: 'email', line: 2, start: sql.indexOf('email'), end: sql.indexOf('email') + 5 });
    // BigQuery names the alias it looked in: only the line read by that alias.
    expect(notChosen('Name visited_on not found inside v at [2:24]', sql, [leads, visits], facts)).toMatchObject({ source: visits, field: 'visited_on', line: 2 });
    expect(notChosen('Name visited_on not found inside l at [2:24]', sql, [leads, visits], facts)).toBeNull();
  });

  it('is nothing for a line that follows the SQL, a field its Resource does not offer, or another refusal', () => {
    const { chosen: _chosen, ...following } = leads;
    expect(notChosen('Unrecognized name: email at [2:10]', sql, [following, visits], facts)).toBeNull();
    expect(notChosen('Unrecognized name: phone at [2:10]', sql, [leads, visits], facts)).toBeNull();
    expect(notChosen('Syntax error: Unexpected keyword FROM at [3:1]', sql, [leads, visits], facts)).toBeNull();
  });
});

describe('the recent partitions of a new Source CTE (DEC-SR-62)', () => {
  const fields = [
    { name: 'created_at', dataType: 'TIMESTAMP' },
    { name: 'region', dataType: 'STRING' },
  ];

  it('starts its Filter on or after 90 days ago, where its partition column is a date the User sees', () => {
    expect(RECENT_DAYS).toBe(90);
    const recent = recentFilter({ field: 'created_at' }, fields);
    expect(recent).toEqual({ field: 'created_at', operator: 'ge', values: [{ daysAgo: 90 }] });
    const taken = new Set<string>();
    const ask = newSource('select *', { id: LEADS.id, key: 'p.d.leads', fields: ['created_at', 'region'], partition: 'created_at', recent }, taken);
    expect(ask.rows).toEqual([recent]);
    // The SQL of the new query then filters on nothing itself.
    expect(sourceTemplate({ name: ask.name, fields, partition: null }, false)).toBe('select created_at,\n       region\nfrom leads\n');
  });

  it('leaves its Filter empty for a pseudo-column, a field that is no date or one the User does not see: its SQL filters as before', () => {
    expect(recentFilter({ field: '_PARTITIONTIME' }, fields)).toBeNull();
    expect(recentFilter({ field: 'region' }, fields)).toBeNull();
    expect(recentFilter({ field: 'loaded_at' }, fields)).toBeNull();
    expect(recentFilter(null, fields)).toBeNull();
    expect(newSource('select *', { id: LEADS.id, key: 'p.d.leads', fields: ['region'], partition: '_PARTITIONTIME' }, new Set()).rows).toEqual([]);
  });
});
