import { describe, expect, it } from 'vitest';
import { edmOf, metadataOf, optionsOf, propertiesOf, rowsOf, serviceDocumentOf, valueOf } from './odata.js';

const COLUMNS = [
  { name: 'lead_source', type: 'STRING' },
  { name: 'leadCount', type: 'INT64' },
  { name: 'share', type: 'FLOAT64' },
  { name: 'week_start', type: 'DATE' },
  { name: 'last_seen', type: 'TIMESTAMP' },
  { name: 'amount', type: 'NUMERIC' },
  { name: 'is_partner', type: 'BOOL' },
  { name: 'tags', type: 'ARRAY<STRING>' },
];
const ROWS = [
  ['website', '120', '0.5', '2026-11-02', '2026-11-02 08:12:00.5 UTC', '12345678901234567890.12', 'false', '["a"]'],
  ['partner', '30', '0.125', '2026-11-09', null, '1.5', 'true', '[]'],
  ['app', '7', 'NaN', '2026-11-16', '2026-11-16 00:00:00 UTC', '0', null, null],
];
const all = { select: null, top: null, skip: 0, orderby: [], count: false };

describe('a Lens as an OData feed (DEC-CH-07, TR-LE-11)', () => {
  it('describes its rows with the fields of Data Hub first, their number as key, and each column with its type, and says what Data Hub does not do', () => {
    const properties = propertiesOf(COLUMNS);
    expect(properties.map((property) => [property.name, property.edm])).toEqual([
      ['dataHub_meta_Row', 'Edm.Int32'],
      ['dataHub_meta_loadDateTime', 'Edm.DateTimeOffset'],
      ['lead_source', 'Edm.String'],
      ['leadCount', 'Edm.Int64'],
      ['share', 'Edm.Double'],
      ['week_start', 'Edm.Date'],
      ['last_seen', 'Edm.DateTimeOffset'],
      ['amount', 'Edm.Decimal'],
      ['is_partner', 'Edm.Boolean'],
      ['tags', 'Edm.String'],
    ]);
    const metadata = metadataOf(properties);
    expect(metadata).toContain('<Key><PropertyRef Name="dataHub_meta_Row"/></Key>');
    expect(metadata).toContain('<Property Name="dataHub_meta_loadDateTime" Type="Edm.DateTimeOffset" Nullable="false" Precision="6"/>');
    expect(metadata).toContain('<Property Name="amount" Type="Edm.Decimal" Scale="variable"/>');
    expect(metadata).toContain('<EntitySet Name="Rows" EntityType="DataHub.Row">');
    // Excel filters itself: nothing is filterable here.
    expect(metadata).toContain('<PropertyValue Property="Filterable" Bool="false"/>');
    expect(metadata).toContain('<PropertyPath>lead_source</PropertyPath>');
    expect(serviceDocumentOf('https://q.test/odata/k/9b2e41d7c35a')).toEqual({
      '@odata.context': 'https://q.test/odata/k/9b2e41d7c35a/$metadata',
      value: [{ name: 'Rows', kind: 'EntitySet', url: 'Rows' }],
    });
  });

  it('gives each column a name OData accepts, once, and keeps the names of the fields of Data Hub, a column with one taking a number (DEC-CH-08)', () => {
    const named = [{ name: 'Row', type: 'INT64' }, { name: 'dataHub_meta_Row', type: 'STRING' }, { name: '2 weeks', type: 'STRING' }, { name: 'a-b', type: 'STRING' }, { name: 'a_b', type: 'STRING' }];
    expect(propertiesOf(named).map((property) => property.name)).toEqual([
      'dataHub_meta_Row',
      'dataHub_meta_loadDateTime',
      'Row',
      'dataHub_meta_Row_2',
      '_2_weeks',
      'a_b',
      'a_b_2',
    ]);
    expect(edmOf('INTEGER')).toBe('Edm.Int64');
    expect(edmOf('GEOGRAPHY')).toBe('Edm.String');
  });

  it('writes each value in its type, numbers as BigQuery wrote them, so that no digit is lost', () => {
    expect(valueOf('12345678901234567890.12', 'Edm.Decimal')).toBe('12345678901234567890.12');
    expect(valueOf('NaN', 'Edm.Double')).toBe('"NaN"');
    expect(valueOf('-Infinity', 'Edm.Double')).toBe('"-INF"');
    expect(valueOf('2026-11-02 08:12:00.5 UTC', 'Edm.DateTimeOffset')).toBe('"2026-11-02T08:12:00.5Z"');
    expect(valueOf('2026-11-02T08:12:00', 'Edm.DateTimeOffset')).toBe('"2026-11-02T08:12:00Z"');
    expect(valueOf('true', 'Edm.Boolean')).toBe('true');
    expect(valueOf('a+b/c=', 'Edm.Binary')).toBe('"a-b_c"');
    expect(valueOf(null, 'Edm.String')).toBe('null');
    expect(valueOf('say "hi"', 'Edm.String')).toBe('"say \\"hi\\""');
  });

  it('gives the rows numbered in the order of the result, each with when Data Hub ran the Lens, ordered, skipped, cut and selected as Excel asks, with their count', () => {
    const properties = propertiesOf(COLUMNS);
    const loaded = '2026-12-02T12:30:05.123Z';
    const body = JSON.parse(rowsOf('https://q.test/odata/k/x/$metadata#Rows', properties, ROWS, all, loaded)) as { value: Record<string, unknown>[] };
    expect(body.value[0]).toMatchObject({ dataHub_meta_Row: 1, dataHub_meta_loadDateTime: loaded, lead_source: 'website', leadCount: 120, week_start: '2026-11-02', is_partner: false });
    expect(Object.keys(body.value[0]!).slice(0, 2)).toEqual(['dataHub_meta_Row', 'dataHub_meta_loadDateTime']);
    expect(body.value[2]).toMatchObject({ dataHub_meta_Row: 3, dataHub_meta_loadDateTime: loaded, share: 'NaN', is_partner: null, tags: null });
    const options = optionsOf({ $orderby: 'leadCount desc', $top: '2', $skip: '1', $select: 'dataHub_meta_Row,lead_source', $count: 'true' }, properties);
    if ('status' in options) throw new Error(options.message);
    const page = JSON.parse(rowsOf('ctx', properties, ROWS, options, loaded));
    expect(page['@odata.count']).toBe(3);
    expect(page.value).toEqual([
      { dataHub_meta_Row: 2, lead_source: 'partner' },
      { dataHub_meta_Row: 3, lead_source: 'app' },
    ]);
  });

  it('refuses what Data Hub does not do, so that Excel never gets rows it thinks it filtered', () => {
    const properties = propertiesOf(COLUMNS);
    expect(optionsOf({ $filter: "lead_source eq 'app'" }, properties)).toMatchObject({ status: 501 });
    expect(optionsOf({ $expand: 'x' }, properties)).toMatchObject({ status: 501 });
    expect(optionsOf({ $top: '-1' }, properties)).toMatchObject({ status: 400 });
    expect(optionsOf({ $select: 'nothing' }, properties)).toMatchObject({ status: 400 });
    expect(optionsOf({ $orderby: 'leadCount sideways' }, properties)).toMatchObject({ status: 400 });
    expect(optionsOf({ $whatever: '1' }, properties)).toMatchObject({ status: 400 });
    expect(optionsOf({ $format: 'json', other: 'kept' }, properties)).toMatchObject({ select: null, top: null, skip: 0, count: false });
  });
});
