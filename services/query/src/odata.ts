import type { ResultColumn } from './database.js';

/**
 * The result of a Lens as an OData feed, for Excel (DEC-CH-07, TR-LE-11): Excel on Windows, on a Mac and on the web opens
 * it with "From OData Feed", where Excel for Mac has no "From Web". The feed has one entity set, `Rows`, the rows of the
 * result, each with two fields of Data Hub, named apart from the columns of the Lens (DEC-CH-08): its number, the key, as
 * in the grid of Data Hub, and when Data Hub ran the Lens for this refresh; then each column with its type from BigQuery,
 * so that a date is a date and a number a number in Excel. Data Hub filters, expands and searches nothing: its description says so, and
 * Excel does those itself; `$select`, `$top`, `$skip`, `$orderby` and `$count` it does, on the at most 10,000 rows.
 */

export const ENTITY_SET = 'Rows';
const NAMESPACE = 'DataHub';
const ENTITY_TYPE = 'Row';

/** The fields Data Hub adds to every row (DEC-CH-08): its number, the key, and when Data Hub ran the Lens for this refresh. */
export const ROW_NUMBER = 'dataHub_meta_Row';
export const LOADED = 'dataHub_meta_loadDateTime';

/**
 * A property of a row: its name in OData, which column of the result it shows, or which field of Data Hub, and its type.
 */
export interface ODataProperty {
  name: string;
  column: number | null;
  meta?: 'row' | 'loaded';
  edm: string;
}

/** The type in OData of a type of BigQuery; what has none, such as a record, a list or a geography, is text. */
export function edmOf(type: string): string {
  switch (type.toUpperCase()) {
    case 'STRING':
      return 'Edm.String';
    case 'INT64':
    case 'INTEGER':
      return 'Edm.Int64';
    case 'FLOAT64':
    case 'FLOAT':
      return 'Edm.Double';
    case 'NUMERIC':
    case 'BIGNUMERIC':
    case 'DECIMAL':
    case 'BIGDECIMAL':
      return 'Edm.Decimal';
    case 'BOOL':
    case 'BOOLEAN':
      return 'Edm.Boolean';
    case 'DATE':
      return 'Edm.Date';
    case 'DATETIME':
    case 'TIMESTAMP':
      return 'Edm.DateTimeOffset';
    case 'TIME':
      return 'Edm.TimeOfDay';
    case 'BYTES':
      return 'Edm.Binary';
    default:
      return 'Edm.String';
  }
}

/** A name OData accepts: letters, digits and underscores, not starting with a digit. */
function simple(name: string): string {
  const cleaned = name.replace(/[^A-Za-z0-9_]/g, '_');
  return /^[A-Za-z_]/.test(cleaned) ? cleaned : `_${cleaned}`;
}

/**
 * The properties of a row: first the fields of Data Hub, always by the same names, so that a workbook can rely on them;
 * then each column of the result, each name once, a column that has the name of a field of Data Hub taking a number.
 */
export function propertiesOf(columns: readonly ResultColumn[]): ODataProperty[] {
  const taken = new Set([ROW_NUMBER.toLowerCase(), LOADED.toLowerCase()]);
  const claim = (wanted: string) => {
    let name = wanted;
    for (let n = 2; taken.has(name.toLowerCase()); n += 1) name = `${wanted}_${n}`;
    taken.add(name.toLowerCase());
    return name;
  };
  return [
    { name: ROW_NUMBER, column: null, meta: 'row', edm: 'Edm.Int32' },
    { name: LOADED, column: null, meta: 'loaded', edm: 'Edm.DateTimeOffset' },
    ...columns.map((column, i) => ({ name: claim(simple(column.name)), column: i, edm: edmOf(column.type) })),
  ];
}

const xml = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** The description of the feed, `$metadata`: one entity type and set, and what Data Hub does not do, so that Excel does it itself. */
export function metadataOf(properties: readonly ODataProperty[]): string {
  const facets = (edm: string) => (edm === 'Edm.Decimal' ? ' Scale="variable"' : edm === 'Edm.DateTimeOffset' || edm === 'Edm.TimeOfDay' ? ' Precision="6"' : '');
  const key = properties.find((property) => property.meta === 'row') ?? properties[0]!;
  const fields = properties.map((property) => `<Property Name="${xml(property.name)}" Type="${property.edm}"${property.meta ? ' Nullable="false"' : ''}${facets(property.edm)}/>`).join('');
  const paths = properties.map((property) => `<PropertyPath>${xml(property.name)}</PropertyPath>`).join('');
  const restricted = (term: string, property: string) => `<Annotation Term="Capabilities.${term}"><Record><PropertyValue Property="${property}" Bool="false"/></Record></Annotation>`;
  return [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<edmx:Edmx Version="4.0" xmlns:edmx="http://docs.oasis-open.org/odata/ns/edmx">',
    '<edmx:Reference Uri="https://oasis-tcs.github.io/odata-vocabularies/vocabularies/Org.OData.Capabilities.V1.xml"><edmx:Include Namespace="Org.OData.Capabilities.V1" Alias="Capabilities"/></edmx:Reference>',
    '<edmx:DataServices>',
    `<Schema Namespace="${NAMESPACE}" xmlns="http://docs.oasis-open.org/odata/ns/edm">`,
    `<EntityType Name="${ENTITY_TYPE}"><Key><PropertyRef Name="${xml(key.name)}"/></Key>${fields}</EntityType>`,
    '<EntityContainer Name="Container">',
    `<EntitySet Name="${ENTITY_SET}" EntityType="${NAMESPACE}.${ENTITY_TYPE}">`,
    `<Annotation Term="Capabilities.FilterRestrictions"><Record><PropertyValue Property="Filterable" Bool="false"/><PropertyValue Property="NonFilterableProperties"><Collection>${paths}</Collection></PropertyValue></Record></Annotation>`,
    restricted('ExpandRestrictions', 'Expandable'),
    restricted('SearchRestrictions', 'Searchable'),
    restricted('InsertRestrictions', 'Insertable'),
    restricted('UpdateRestrictions', 'Updatable'),
    restricted('DeleteRestrictions', 'Deletable'),
    '<Annotation Term="Capabilities.TopSupported" Bool="true"/><Annotation Term="Capabilities.SkipSupported" Bool="true"/>',
    '</EntitySet>',
    '</EntityContainer>',
    '</Schema>',
    '</edmx:DataServices>',
    '</edmx:Edmx>',
  ].join('\n');
}

/** The service document at the address of a key: its one entity set. */
export function serviceDocumentOf(root: string): object {
  return { '@odata.context': `${root}/$metadata`, value: [{ name: ENTITY_SET, kind: 'EntitySet', url: ENTITY_SET }] };
}

/** What Excel asks of the rows. */
export interface ODataOptions {
  select: string[] | null;
  top: number | null;
  skip: number;
  orderby: { name: string; descending: boolean }[];
  count: boolean;
}

/** Options Data Hub does not do: Excel does them itself, as the description of the feed says. */
const REFUSED = ['$filter', '$expand', '$search', '$apply', '$compute', '$levels', '$skiptoken', '$deltatoken', '$index'];
const DONE = ['$select', '$top', '$skip', '$orderby', '$count', '$format'];

/** The options of a request, or why they are refused: 501 for what Data Hub does not do, 400 for what is wrong. */
export function optionsOf(query: Record<string, unknown>, properties: readonly ODataProperty[]): ODataOptions | { status: 400 | 501; message: string } {
  const names = new Map(properties.map((property) => [property.name.toLowerCase(), property.name]));
  const asked = Object.fromEntries(Object.entries(query).map(([name, value]) => [name.toLowerCase(), Array.isArray(value) ? String(value[0]) : String(value ?? '')]));
  const refused = REFUSED.find((option) => option in asked);
  if (refused) return { status: 501, message: `Data Hub does not do ${refused} on a Lens: Excel filters, expands and searches the rows itself.` };
  const unknown = Object.keys(asked).find((option) => option.startsWith('$') && !DONE.includes(option));
  if (unknown) return { status: 400, message: `Data Hub does not know the option ${unknown}.` };
  const format = asked.$format;
  if (format !== undefined && !/^(json|application\/json)(;.*)?$/i.test(format)) return { status: 400, message: 'Data Hub answers in JSON only.' };
  const whole = (name: string) => {
    const value = asked[name];
    if (value === undefined) return null;
    return /^\d{1,9}$/.test(value) ? Number(value) : Number.NaN;
  };
  const top = whole('$top');
  const skip = whole('$skip');
  if (Number.isNaN(top) || Number.isNaN(skip)) return { status: 400, message: '$top and $skip are whole numbers.' };
  let select: string[] | null = null;
  if (asked.$select !== undefined && asked.$select.trim() !== '*') {
    select = [];
    for (const part of asked.$select.split(',')) {
      const name = names.get(part.trim().toLowerCase());
      if (!name) return { status: 400, message: `The rows have no column ${part.trim()}.` };
      select.push(name);
    }
  }
  const orderby: ODataOptions['orderby'] = [];
  if (asked.$orderby !== undefined) {
    for (const part of asked.$orderby.split(',')) {
      const match = /^\s*([A-Za-z_][A-Za-z0-9_]*)(?:\s+(asc|desc))?\s*$/i.exec(part);
      const name = match ? names.get(match[1]!.toLowerCase()) : undefined;
      if (!match || !name) return { status: 400, message: `Data Hub orders by a column, asc or desc: not ${part.trim()}.` };
      orderby.push({ name, descending: (match[2] ?? 'asc').toLowerCase() === 'desc' });
    }
  }
  const count = asked.$count;
  if (count !== undefined && count !== 'true' && count !== 'false') return { status: 400, message: '$count is true or false.' };
  return { select, top, skip: skip ?? 0, orderby, count: count === 'true' };
}

const NUMBER = /^-?\d+(\.\d+)?([eE][+-]?\d+)?$/;

/** A value of the result as JSON of its type in OData; numbers as BigQuery wrote them, so that no digit is lost. */
export function valueOf(value: string | null, edm: string): string {
  if (value === null) return 'null';
  switch (edm) {
    case 'Edm.Int64':
    case 'Edm.Decimal':
      return NUMBER.test(value) ? value : JSON.stringify(value);
    case 'Edm.Double':
      if (NUMBER.test(value)) return value;
      return JSON.stringify(value === 'Infinity' ? 'INF' : value === '-Infinity' ? '-INF' : value);
    case 'Edm.Boolean':
      return value === 'true' ? 'true' : value === 'false' ? 'false' : 'null';
    case 'Edm.DateTimeOffset': {
      // `2026-10-29 08:12:00.5 UTC` from a timestamp, `2026-10-29T08:12:00` from a datetime, which has no zone: as UTC.
      const text = value.replace(' UTC', '').replace(' ', 'T');
      return JSON.stringify(/(Z|[+-]\d{2}:\d{2})$/.test(text) ? text : `${text}Z`);
    }
    case 'Edm.Binary':
      return JSON.stringify(value.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''));
    default:
      return JSON.stringify(value);
  }
}

function compare(a: string | null, b: string | null, edm: string): number {
  if (a === b) return 0;
  if (a === null) return -1;
  if (b === null) return 1;
  if (edm === 'Edm.Int64' || edm === 'Edm.Decimal' || edm === 'Edm.Double' || edm === 'Edm.Int32') return Number(a) - Number(b);
  return a < b ? -1 : 1;
}

/**
 * The rows as JSON of OData: numbered from 1 in the order of the result, each with when Data Hub ran the Lens, `loadedAt`
 * (DEC-CH-08), then ordered, skipped, cut and selected as asked.
 */
export function rowsOf(context: string, properties: readonly ODataProperty[], rows: readonly (readonly (string | null)[])[], options: ODataOptions, loadedAt: string): string {
  const numbered = rows.map((row, i) => ({ row, number: i + 1 }));
  const byName = new Map(properties.map((property) => [property.name, property]));
  const cell = (entry: { row: readonly (string | null)[]; number: number }, property: ODataProperty) =>
    property.meta === 'row' ? String(entry.number) : property.meta === 'loaded' ? loadedAt : property.column === null ? null : (entry.row[property.column] ?? null);
  if (options.orderby.length > 0) {
    numbered.sort((x, y) => {
      for (const { name, descending } of options.orderby) {
        const property = byName.get(name)!;
        const order = property.meta === 'row' ? x.number - y.number : property.meta === 'loaded' ? 0 : compare(cell(x, property), cell(y, property), property.edm);
        if (order !== 0) return descending ? -order : order;
      }
      return x.number - y.number;
    });
  }
  const shown = numbered.slice(options.skip, options.top === null ? undefined : options.skip + options.top);
  const selected = options.select ? properties.filter((property) => options.select!.includes(property.name)) : properties;
  const value = (entry: { row: readonly (string | null)[]; number: number }, property: ODataProperty) =>
    property.meta === 'row' ? String(entry.number) : property.meta === 'loaded' ? JSON.stringify(loadedAt) : valueOf(cell(entry, property), property.edm);
  const items = shown.map((entry) => `{${selected.map((property) => `${JSON.stringify(property.name)}:${value(entry, property)}`).join(',')}}`);
  const count = options.count ? `,"@odata.count":${rows.length}` : '';
  return `{"@odata.context":${JSON.stringify(context)}${count},"value":[${items.join(',')}]}`;
}
