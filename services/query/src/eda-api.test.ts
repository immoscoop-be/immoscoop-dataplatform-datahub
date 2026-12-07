import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { cut, edaKeyOf, parseEdaQuery, parseProbeRun, reasonOf, recordsOf } from './eda-api.js';

describe('the run of an EDA-Probe, in a request (TR-ED-04)', () => {
  it('names an EDA-Probe by its key, its SQL, and whether the User approves what it reads', () => {
    expect(parseProbeRun({ probe: 'nullsPerKeyField', sql: 'select 1' })).toEqual({ probe: 'nullsPerKeyField', sql: 'select 1', approve: false, resources: [] });
    expect(parseProbeRun({ probe: 'grainHolds', sql: 'select 1', approve: true })).toEqual({ probe: 'grainHolds', sql: 'select 1', approve: true, resources: [] });
    expect(parseProbeRun({ probe: 'everything', sql: 'select 1' })).toMatch(/EDA-Probes/);
    expect(parseProbeRun({ probe: 'DigInto', sql: 'select 1' })).toMatch(/EDA-Probes/);
    expect(parseProbeRun({ probe: 'grainHolds', sql: '' })).toMatch(/SQL/);
    expect(parseProbeRun({ probe: 'grainHolds', sql: 'x'.repeat(100_001) })).toMatch(/SQL/);
    expect(parseProbeRun({ probe: 'grainHolds', sql: 'select 1', approve: 'yes' })).toBe('approve is true or false.');
    expect(parseProbeRun([])).toBe('Send a JSON object.');
  });
});

describe('the run of Relationships hold, in a request (TR-ED-16)', () => {
  const LIST = 'D18B9C1F-5B8E-4DAF-8A97-8C9DAEBFC0D7';

  it('names the lists it reads besides its Resource, by their IDs, at most 9 so that a query reads at most 10', () => {
    expect(parseProbeRun({ probe: 'relationshipsHold', sql: 'select 1', resources: [LIST] })).toEqual({ probe: 'relationshipsHold', sql: 'select 1', approve: false, resources: [LIST.toLowerCase()] });
    expect(parseProbeRun({ probe: 'relationshipsHold', sql: 'select 1' })).toMatchObject({ resources: [] });
    const many = Array.from({ length: 10 }, (_, index) => `d18b9c1f-5b8e-4daf-8a97-8c9daebfc0${index.toString().padStart(2, '0')}`);
    expect(parseProbeRun({ probe: 'relationshipsHold', sql: 'select 1', resources: many.slice(0, 9) })).toMatchObject({ resources: many.slice(0, 9) });
    expect(parseProbeRun({ probe: 'relationshipsHold', sql: 'select 1', resources: many })).toBe('resources names at most 9 other Resources, each by its ID.');
    expect(parseProbeRun({ probe: 'relationshipsHold', sql: 'select 1', resources: [LIST, LIST.toLowerCase()] })).toBe('resources names at most 9 other Resources, each by its ID.');
    expect(parseProbeRun({ probe: 'relationshipsHold', sql: 'select 1', resources: ['lead_sources'] })).toBe('resources names at most 9 other Resources, each by its ID.');
    expect(parseProbeRun({ probe: 'relationshipsHold', sql: 'select 1', resources: LIST })).toBe('resources names at most 9 other Resources, each by its ID.');
    // Only Relationships hold reads other Resources.
    expect(parseProbeRun({ probe: 'grainHolds', sql: 'select 1', resources: [LIST] })).toBe('Only Relationships hold reads other Resources.');
    expect(parseProbeRun({ probe: 'grainHolds', sql: 'select 1', resources: [] })).toMatchObject({ resources: [] });
  });
});

describe('a dig into a selection, in a request (TR-ED-12)', () => {
  it('is a run of its own kind, beside the EDA-Probes, checked as one', () => {
    expect(parseProbeRun({ probe: 'digInto', sql: 'select 1' })).toEqual({ probe: 'digInto', sql: 'select 1', approve: false, resources: [] });
    expect(parseProbeRun({ probe: 'digInto', sql: 'select 1', approve: true })).toEqual({ probe: 'digInto', sql: 'select 1', approve: true, resources: [] });
    expect(parseProbeRun({ probe: 'digInto', sql: ' ' })).toMatch(/SQL/);
    expect(parseProbeRun({ probe: 'digInto', sql: 'select 1', approve: 1 })).toBe('approve is true or false.');
  });
});

describe('the rows of an EDA-Probe, as eda reads them (TR-ED-04)', () => {
  it('are objects by column, values as BigQuery writes them, lists and records as JSON values', () => {
    const columns = [
      { name: 'rows', type: 'INT64' },
      { name: 'quantiles', type: 'ARRAY<FLOAT64>' },
      { name: 'top', type: 'ARRAY<STRUCT>' },
      { name: 'range', type: 'STRUCT' },
      { name: 'first', type: 'DATE' },
    ];
    expect(
      recordsOf({
        columns,
        rows: [
          ['42', '["1.5","2","9"]', '[{"value":"app","rows":"3"}]', '{"low":"1","high":"9"}', '2024-01-08'],
          [null, null, '[]', null, null],
        ],
      }),
    ).toEqual([
      { rows: '42', quantiles: ['1.5', '2', '9'], top: [{ value: 'app', rows: '3' }], range: { low: '1', high: '9' }, first: '2024-01-08' },
      { rows: null, quantiles: null, top: [], range: null, first: null },
    ]);
  });
});

describe('why an EDA-Probe does not run', () => {
  it('says so in a sentence, from the first problem of its Pre-flight', () => {
    expect(reasonOf({ kind: 'tooLarge', bytes: 4_800_000_000, limit: 1_000_000_000 })).toBe('It reads 4.8 GB, more than one run of yours may read (1 GB), so it does not run.');
    expect(reasonOf({ kind: 'outside', name: 'p.d.leads', start: 0, end: 9 })).toMatch(/^It reads p\.d\.leads, which is not the table of this Resource/);
    // With lists, Relationships hold reads those too (TR-ED-16).
    expect(reasonOf({ kind: 'outside', name: 'p.d.leads', start: 0, end: 9 }, true)).toBe(
      'It reads p.d.leads, which is neither the table of this Resource nor of a list it is matched against: Relationships hold reads only those.',
    );
    expect(reasonOf({ kind: 'notVisible', name: 'p.d.leads' } as never, true)).toBe('You may not see this Resource, or a list it is matched against.');
    expect(reasonOf({ kind: 'notSelect', statementType: 'DELETE' })).toMatch(/DELETE/);
    expect(reasonOf({ kind: 'invalid', message: 'Syntax error' })).toBe('BigQuery refused it: Syntax error');
    expect(reasonOf(undefined)).toBe('There is no SQL to run.');
  });
});

describe('the query of an EDA-Probe, opened from the EDA, in a request (TR-ED-13)', () => {
  const RESOURCE = '6f1c2b4e-8a1d-4c3e-9f20-1b2c3d4e5f60';
  const origin = { resource: RESOURCE.toUpperCase(), probe: 'nullsPerKeyField', field: 'lead_source', finding: null, ranAt: '2026-12-02T10:30:00+01:00' };
  const asked = { origin, name: ' Nulls per Key Field · lead_source ', question: 'How many rows leave lead_source empty?', sql: 'select 1' };

  it('says where it came from, its name, question and SQL, and whether again', () => {
    expect(parseEdaQuery(asked)).toEqual({
      origin: { ...origin, resource: RESOURCE, ranAt: '2026-12-02T09:30:00.000Z' },
      name: 'Nulls per Key Field · lead_source',
      question: 'How many rows leave lead_source empty?',
      sql: 'select 1',
      again: false,
      resources: [],
    });
    expect(parseEdaQuery({ ...asked, again: true })).toMatchObject({ again: true });
    expect(parseEdaQuery({ ...asked, origin: { ...origin, field: null } })).toMatchObject({ origin: { field: null } });
    expect(parseEdaQuery({ ...asked, owner: '101' })).toBe('A query from the EDA has no field owner.');
    expect(parseEdaQuery({ ...asked, origin: { ...origin, field: undefined } })).toMatch(/origin.field/);
    expect(parseEdaQuery({ ...asked, origin: { ...origin, probe: 'digInto' } })).toMatch(/origin.probe/);
    expect(parseEdaQuery({ ...asked, origin: { ...origin, finding: { label: 'a gap', selection: { where: [{ kind: 'sql', field: 'x' }] } } } })).toMatch(/Condition 1 of the finding/);
    expect(parseEdaQuery({ ...asked, origin: { ...origin, finding: { label: 'a gap', selection: { where: [{ kind: 'equals', field: 'x', value: 'y', or: 1 }] } } } })).toMatch(/has no or/);
    expect(parseEdaQuery({ ...asked, name: '' })).toBe('The name has 1 to 120 characters.');
    expect(parseEdaQuery({ ...asked, sql: 'x'.repeat(100_001) })).toBe('The SQL has 1 to 100,000 characters.');
    expect(parseEdaQuery([])).toBe('Send a JSON object.');
  });

  it('keeps a whole number of a finding as the text of its digits, as a tile of Nulls sends an id (DEC-ED-115)', () => {
    // 2^53 + 1 and 2^53 + 3, which numbers of JavaScript would round.
    const tile = {
      label: 'lead_count 9007199254740993',
      selection: {
        where: [
          { kind: 'empty', field: 'lead_source' },
          { kind: 'equals', field: 'lead_count', value: '9007199254740993' },
          { kind: 'notOneOf', field: 'unique_applicants', values: ['9007199254740995', '7'] },
        ],
      },
    };
    expect(parseEdaQuery({ ...asked, origin: { ...origin, finding: tile } })).toMatchObject({ origin: { finding: tile } });
  });

  it('is one query per Resource, EDA-Probe, field and finding, whatever the order of the keys of the finding', () => {
    const finding = { label: 'the week of 1 Apr 2024', selection: { where: [{ kind: 'range', field: 'week_start', from: '2024-04-01', before: '2024-04-08' }] } };
    const parsed = (value: unknown) => {
      const result = parseEdaQuery({ ...asked, origin: { ...origin, finding: value } });
      if (typeof result === 'string') throw new Error(result);
      return edaKeyOf(result.origin);
    };
    const key = parsed(finding);
    expect(key).toMatch(new RegExp(`^${RESOURCE}:nullsPerKeyField:lead_source:[0-9a-f]{64}$`));
    expect(parsed({ selection: { where: [{ before: '2024-04-08', from: '2024-04-01', field: 'week_start', kind: 'range' }] }, label: 'another label' })).toBe(key);
    expect(parsed(null)).toBe(`${RESOURCE}:nullsPerKeyField:lead_source:`);
    expect(edaKeyOf({ resource: RESOURCE, probe: 'nullsPerKeyField', field: null, finding: null })).toBe(`${RESOURCE}:nullsPerKeyField::`);
  });

  it('takes a finding of Relationships hold by the part of the relationship it names, and the lists it reads (TR-ED-16)', () => {
    const relation = { ...asked, origin: { ...origin, probe: 'relationshipsHold', finding: { label: 'Without a row', selection: { where: [] }, relation: { kind: 'none' } } }, resources: ['D18B9C1F-5B8E-4DAF-8A97-8C9DAEBFC0D7'] };
    expect(parseEdaQuery(relation)).toMatchObject({
      origin: { probe: 'relationshipsHold', finding: { label: 'Without a row', selection: { where: [] }, relation: { kind: 'none' } } },
      resources: ['d18b9c1f-5b8e-4daf-8a97-8c9daebfc0d7'],
    });
    const finding = (value: unknown) => parseEdaQuery({ ...relation, origin: { ...relation.origin, finding: value } });
    expect(finding({ label: 'Without a row', relation: { kind: 'none' } })).toBe('The selection of a finding of a relation is the whole table, { where: [] }.');
    expect(finding({ label: 'Without a row', selection: { where: [{ kind: 'empty', field: 'x' }] }, relation: { kind: 'none' } })).toBe(
      'The selection of a finding of a relation is the whole table, { where: [] }.',
    );
    expect(finding({ label: 'A group', selection: { where: [] }, relation: { kind: 'group', side: 'left', from: 2, to: 1 } })).toMatch(/^A group of a relation is/);
    expect(parseEdaQuery({ ...asked, resources: ['d18b9c1f-5b8e-4daf-8a97-8c9daebfc0d7'] })).toBe('Only Relationships hold reads other Resources.');

    // One query per part; a finding of another EDA-Probe keeps the key it had.
    const keyOf = (value: unknown) => {
      const parsed = finding(value);
      if (typeof parsed === 'string') throw new Error(parsed);
      return edaKeyOf(parsed.origin);
    };
    const none = keyOf({ label: 'Without a row', selection: { where: [] }, relation: { kind: 'none' } });
    expect(keyOf({ selection: { where: [] }, label: 'None', relation: { kind: 'none' } })).toBe(none);
    expect(keyOf({ label: 'Twice', selection: { where: [] }, relation: { kind: 'twice' } })).not.toBe(none);
    expect(keyOf({ label: 'A band', selection: { where: [] }, relation: { right: null, kind: 'band', left: { to: 3, from: 1 } } })).toBe(
      keyOf({ label: 'A band', selection: { where: [] }, relation: { kind: 'band', left: { from: 1, to: 3 }, right: null } }),
    );
  });

  it('keeps selected periods of Volume over time counted per group, another query than the same periods alone (DEC-ED-123 (5))', () => {
    const weeks = { label: 'the weeks of 21 and 28 Jul 2025', selection: { where: [{ kind: 'range', field: 'week_start', from: '2025-07-21', before: '2025-07-29' }] } };
    const volume = (value: unknown) => parseEdaQuery({ ...asked, origin: { ...origin, probe: 'volumeOverTime', field: 'week_start', finding: value } });
    const keyOf = (value: unknown) => {
      const parsed = volume(value);
      if (typeof parsed === 'string') throw new Error(parsed);
      return edaKeyOf(parsed.origin);
    };
    expect(volume({ ...weeks, perGroup: true })).toMatchObject({ origin: { finding: { ...weeks, perGroup: true } } });
    // Left out, it stays out: a finding made before it keeps its key.
    expect(volume(weeks)).not.toMatchObject({ origin: { finding: { perGroup: expect.anything() } } });
    const alone = keyOf(weeks);
    expect(alone).toBe(`${RESOURCE}:volumeOverTime:week_start:${createHash('sha256').update(JSON.stringify(weeks.selection)).digest('hex')}`);
    expect(keyOf({ ...weeks, perGroup: true })).not.toBe(alone);
    expect(keyOf({ perGroup: true, ...weeks, label: 'another label' })).toBe(keyOf({ ...weeks, perGroup: true }));
    expect(volume({ ...weeks, perGroup: false })).toBe('perGroup is true, on a finding that is no relation, or left out.');
    expect(volume({ label: 'Without a row', selection: { where: [] }, relation: { kind: 'none' }, perGroup: true })).toBe('perGroup is true, on a finding that is no relation, or left out.');
  });

  it('cuts a name to its most, never in the middle of a character', () => {
    expect(cut('EDA · Weekly lead volume', 80)).toBe('EDA · Weekly lead volume');
    expect(cut('abcdef', 4)).toBe('abc…');
    expect(cut('ab😀', 3)).toBe('ab…');
  });
});
