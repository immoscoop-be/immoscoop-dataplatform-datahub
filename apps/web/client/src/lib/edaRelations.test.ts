import type { RelationshipsResult } from '@datahub/contracts/eda';
import { addTexts, setLanguage } from '@datahub/ui/foundations/texts.svelte.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { TEXTS } from '../texts/index.js';
import { boundsFrom, entityOf, flowOf, listSql, rangeName, relationFinding, valueName } from './edaRelations.js';
import { relationSentence, saidText } from './edaWords.js';

beforeAll(() => {
  addTexts(TEXTS);
  setLanguage('en');
});

const NAMES = { resource: 'Weekly lead volume', list: 'Lead sources', field: 'lead_source' };

/** lead_source against Lead sources: a many to one, two values without a row, eight sources never pointed at. */
const MANY_TO_ONE: RelationshipsResult = {
  kind: 'manyToOne',
  drawn: 'manyToOne',
  relationType: 'comesFrom',
  identity: 'leadSource.code',
  list: { id: 'r8', displayName: 'Lead sources', field: 'source_code' },
  left: { rows: 16224, values: 14 },
  right: { rows: 20, values: 20 },
  weight: 'left',
  found: 16094,
  top: [
    { value: 'web', rows: 9000, finds: 1 },
    { value: 'app', rows: 4000, finds: 1 },
    { value: 'partner', rows: 1239, finds: 1 },
  ],
  tail: { values: 9, rows: 1855, finds: 9, first: [{ value: 'tv', rows: 400 }, { value: 'radio', rows: 300 }] },
  none: { values: 2, rows: 130, most: [{ value: 'unknown', rows: 100 }, { value: 'n/a', rows: 30 }] },
  twice: { values: 0, rows: 0 },
  never: { values: 8, rows: 8, first: ['fax', 'mail', 'phone', 'print', 'shop'] },
  everyOnce: false,
  many: null,
};

/** Recorded as a many to one, but every value occurs once and finds its one row: drawn as a one to one (DEC-ED-64). */
const ONE_TO_ONE: RelationshipsResult = {
  ...MANY_TO_ONE,
  drawn: 'oneToOne',
  left: { rows: 20, values: 20 },
  found: 20,
  top: [],
  tail: { values: 20, rows: 20, finds: 20, first: [{ value: 'web', rows: 1 }] },
  none: { values: 0, rows: 0, most: [] },
  never: { values: 0, rows: 0, first: [] },
  everyOnce: true,
};

/** A many to many: weeks with their sources, grouped per side by their links (DEC-ED-56, DEC-ED-65, DEC-ED-66). */
const MANY_TO_MANY: RelationshipsResult = {
  ...MANY_TO_ONE,
  kind: 'manyToMany',
  drawn: 'manyToMany',
  left: { rows: 190, values: 21 },
  right: { rows: 25, values: 25 },
  found: 180,
  top: [],
  tail: { values: 0, rows: 0, finds: 0, first: [] },
  none: { values: 1, rows: 10, most: [{ value: 'unknown', rows: 10 }] },
  never: { values: 5, rows: 5, first: ['fax', 'mail', 'phone', 'print', 'shop'] },
  many: {
    entities: ['week_start'],
    bounds: { left: [1, 2, 5], right: [1, 10], proposed: { left: true, right: false } },
    left: [
      { from: 1, to: 1, members: 40, rows: 40 },
      { from: 2, to: 4, members: 30, rows: 90 },
      { from: 5, to: 9, members: 10, rows: 60 },
    ],
    right: [
      { from: 1, to: 9, members: 15, rows: 60 },
      { from: 10, to: 30, members: 5, rows: 120 },
    ],
    links: [
      { left: 0, right: 0, rows: 30 },
      { left: 0, right: 1, rows: 10 },
      { left: 1, right: 1, rows: 80 },
      { left: 1, right: null, rows: 10 },
      { left: 2, right: 0, rows: 30 },
      { left: 2, right: 1, rows: 30 },
    ],
    unpaired: { list: { id: 'r7', displayName: 'Weeks', field: 'week' }, values: 3 },
  },
};

describe('the lower bounds of the groups of a many to many, as typed (DEC-ED-65)', () => {
  it('takes whole numbers from 1, each above the one before, at most 6, the empty places left out', () => {
    expect(boundsFrom(['1', '3', '10'])).toEqual([1, 3, 10]);
    expect(boundsFrom(['1', ' ', '5', ''])).toEqual([1, 5]);
    expect(boundsFrom(['1', '2', '3', '4', '5', '6'])).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('refuses a first bound other than 1, a bound not above the one before, a part of a number, none, or more than 6', () => {
    expect(boundsFrom(['2', '5'])).toBeNull();
    expect(boundsFrom(['1', '3', '3'])).toBeNull();
    expect(boundsFrom(['1', '5', '4'])).toBeNull();
    expect(boundsFrom(['1', '2.5'])).toBeNull();
    expect(boundsFrom(['1', 'ten'])).toBeNull();
    expect(boundsFrom(['', ' '])).toBeNull();
    expect(boundsFrom(['1', '2', '3', '4', '5', '6', '7'])).toBeNull();
  });
});

describe('the words around a relationship', () => {
  it('names the Entity of an identity, and a range of links as one number or from–to', () => {
    expect(entityOf('leadSource.code')).toBe('leadSource');
    expect(entityOf('municipality')).toBe('municipality');
    expect(rangeName({ from: 1, to: 1 }, 'en')).toBe('1');
    expect(rangeName({ from: 10, to: 1200 }, 'en')).toBe('10–1,200');
  });

  it('shows an empty value as two quotes and cuts a long one', () => {
    expect(valueName('')).toBe('""');
    expect(valueName('web')).toBe('web');
    expect(valueName('a'.repeat(40))).toBe(`${'a'.repeat(27)}…`);
  });

  it('keeps a finding on the whole table, its label at most 200 characters (TR-ED-16)', () => {
    expect(relationFinding('the values without a row', { kind: 'none' })).toEqual({ label: 'the values without a row', selection: { where: [] }, relation: { kind: 'none' } });
    expect(relationFinding('x'.repeat(250), { kind: 'value', value: 'web' }).label).toHaveLength(200);
  });

  it('prepares a new query on a list: its whole rows, and its rows per identifier, the names between backticks (DEC-ED-50)', () => {
    expect(listSql('immo-prod.mart.lead_sources', 'source_code', 'Lead sources')).toBe(
      [
        '-- Lead sources: its whole rows, and its rows per source_code.',
        'with whole_rows as (',
        '  select *',
        '  from `immo-prod.mart.lead_sources`',
        '),',
        'rows_per_identifier as (',
        '  select `source_code`, count(*) as row_count',
        '  from whole_rows',
        '  group by `source_code`',
        ')',
        'select *',
        'from whole_rows',
      ].join('\n'),
    );
    expect(listSql('p.d.t', 'a`b', 'Two\nlines')).toContain('-- Two lines:');
    expect(listSql('p.d.t', 'a`b', 'x')).toContain('group by `a\\`b`');
  });
});

describe('a relationship in a sentence (FR-ED-26, DEC-ED-53)', () => {
  it('says first the values without a row in the list, then that the others find their one row, then the rows never pointed at', () => {
    const said = relationSentence(MANY_TO_ONE, 'Weekly lead volume', 'en');
    expect(saidText(said)).toBe(
      '2 values find no row in Lead sources, on 130 rows (0.8%). The other 16,094 rows each find their one row, so a join doubles nothing. 8 of the 20 values in Lead sources are never pointed at.',
    );
    // What calls for a look leads, in bold.
    expect(said.findIndex((part) => !part.plain)).toBe(0);
  });

  it('says the values that find two rows or more, which a join counts more than once', () => {
    const twice = { ...MANY_TO_ONE, none: { values: 0, rows: 0, most: [] }, twice: { values: 1, rows: 9000 }, never: { values: 0, rows: 0, first: [] } };
    expect(saidText(relationSentence(twice, 'Weekly lead volume', 'en'))).toBe(
      '1 value finds two rows or more in Lead sources, on 9,000 rows (55%): a join counts them more than once. Every value in Lead sources is pointed at.',
    );
  });

  it('says first that a one to one is recorded as many to one, plain, and that every value finds exactly one row (DEC-ED-64)', () => {
    const said = relationSentence(ONE_TO_ONE, 'Weekly lead volume', 'en');
    expect(saidText(said)).toBe(
      'Recorded as many to one; in the data each row of Lead sources has at most one row of Weekly lead volume. Every value finds exactly one row in Lead sources: 20 rows, so a join loses and doubles nothing. Every value in Lead sources is pointed at.',
    );
    expect(said[0]?.plain).toBe(true);
    expect(said.findIndex((part) => !part.plain)).toBe(1);
  });

  it('never says of a many to many that a join doubles nothing, but how far it multiplies, per entity and per row of the list', () => {
    const text = saidText(relationSentence(MANY_TO_MANY, 'Weekly lead volume', 'en'));
    expect(text).not.toContain('doubles nothing');
    expect(text).toContain('The other 180 rows each find their one row.');
    expect(text).toContain('As a many to many, one week_start has 1 to 9 rows here.');
    expect(text).toContain('One row of Lead sources has 1 to 30 rows here: a join through it multiplies rows by as much.');
    expect(text).toMatch(/never pointed at\.$/);
    const all = { ...MANY_TO_MANY, none: { values: 0, rows: 0, most: [] } };
    expect(saidText(relationSentence(all, 'Weekly lead volume', 'en'))).toContain('Every value finds exactly one row in Lead sources: 180 rows. As a many to many');
  });

  it('weighs the list for a one to many: its values against the rows of the Resource', () => {
    const oneToMany = { ...MANY_TO_ONE, kind: 'oneToMany' as const, drawn: 'oneToMany' as const, weight: 'right' as const, right: { rows: 20, values: 20 }, found: 18, none: { values: 2, rows: 2, most: [] }, never: { values: 1, rows: 4, first: ['x'] } };
    expect(saidText(relationSentence(oneToMany, 'Weekly lead volume', 'en'))).toMatch(/^2 values find no row in Weekly lead volume, on 2 rows \(10%\)\. .* 1 of the 14 values in Weekly lead volume is never pointed at\.$/);
  });
});

describe('the flow of a relationship (DEC-ED-62, DEC-ED-64, DEC-UX-407)', () => {
  it('draws a many to one from the values of the Resource to the list: a part per value on its own, the tail, those without a row and those never pointed at', () => {
    const flow = flowOf(MANY_TO_ONE, NAMES, 'en');
    const keys = flow.parts.map((part) => part.key);
    expect(keys).toEqual(expect.arrayContaining(['v0', 'v1', 'v2', 'tail']));
    expect(keys.some((key) => key.startsWith('u') || key === 'none')).toBe(true);
    expect(keys.some((key) => key.startsWith('n'))).toBe(true);
    expect(flow.legend).toEqual(expect.arrayContaining(['found', 'none', 'never']));
    expect(flow.height).toBeGreaterThan(0);
    // Every part leads to its query, a finding on the whole table.
    for (const part of flow.parts.filter((one) => one.finding)) expect(part.finding?.selection).toEqual({ where: [] });
    expect(flow.parts.find((part) => part.key === 'v0')?.finding?.relation).toEqual({ kind: 'value', value: 'web' });
  });

  it('draws a one to one as all of the Resource, one row each, to the list', () => {
    const flow = flowOf(ONE_TO_ONE, NAMES, 'en');
    expect(flow.parts.map((part) => part.key)).toEqual(['all', 'one', 'list']);
  });

  it('draws a many to many by its groups per side, the bands between them, and choosing a group on the left dims the others (DEC-ED-56)', () => {
    const flow = flowOf(MANY_TO_MANY, NAMES, 'en');
    const groups = flow.parts.filter((part) => part.group !== undefined);
    expect(new Set(groups.map((part) => part.group))).toEqual(new Set([0, 1, 2]));
    expect(flow.parts.filter((part) => part.key.startsWith('r')).map((part) => part.finding?.relation)).toEqual([
      { kind: 'group', side: 'right', from: 1, to: 9 },
      { kind: 'group', side: 'right', from: 10, to: 30 },
    ]);
    // A band per link between two groups, and one into "no row in" for the values without a row in the list.
    expect(flow.parts.filter((part) => part.finding?.relation?.kind === 'band')).toHaveLength(6);
    expect(flow.parts.some((part) => part.finding?.relation?.kind === 'band' && part.finding.relation.right === null)).toBe(true);
    expect(flow.parts.map((part) => part.key)).toEqual(expect.arrayContaining(['never', 'none']));
    // Chosen: the group picked, the others dim, the bands that do not leave it off.
    const chosen = flowOf(MANY_TO_MANY, NAMES, 'en', 1);
    const stateOf = (key: string) => chosen.parts.find((part) => part.key === key)?.state;
    expect([stateOf('l0'), stateOf('l1'), stateOf('l2')]).toEqual(['dim', 'picked', 'dim']);
    expect(chosen.parts.filter((part) => part.state === 'off').map((part) => part.key)).toEqual(['b0-0', 'b0-1', 'b2-0', 'b2-1']);
  });
});
