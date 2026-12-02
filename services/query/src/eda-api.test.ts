import { describe, expect, it } from 'vitest';
import { cut, edaKeyOf, parseEdaQuery, parseProbeRun, reasonOf, recordsOf } from './eda-api.js';

describe('the run of an EDA-Probe, in a request (TR-ED-04)', () => {
  it('names an EDA-Probe by its key, its SQL, and whether the User approves what it reads', () => {
    expect(parseProbeRun({ probe: 'nullsPerKeyField', sql: 'select 1' })).toEqual({ probe: 'nullsPerKeyField', sql: 'select 1', approve: false });
    expect(parseProbeRun({ probe: 'grainHolds', sql: 'select 1', approve: true })).toEqual({ probe: 'grainHolds', sql: 'select 1', approve: true });
    expect(parseProbeRun({ probe: 'everything', sql: 'select 1' })).toMatch(/EDA-Probes/);
    expect(parseProbeRun({ probe: 'DigInto', sql: 'select 1' })).toMatch(/EDA-Probes/);
    expect(parseProbeRun({ probe: 'grainHolds', sql: '' })).toMatch(/SQL/);
    expect(parseProbeRun({ probe: 'grainHolds', sql: 'x'.repeat(100_001) })).toMatch(/SQL/);
    expect(parseProbeRun({ probe: 'grainHolds', sql: 'select 1', approve: 'yes' })).toBe('approve is true or false.');
    expect(parseProbeRun([])).toBe('Send a JSON object.');
  });
});

describe('a dig into a selection, in a request (TR-ED-12)', () => {
  it('is a run of its own kind, beside the EDA-Probes, checked as one', () => {
    expect(parseProbeRun({ probe: 'digInto', sql: 'select 1' })).toEqual({ probe: 'digInto', sql: 'select 1', approve: false });
    expect(parseProbeRun({ probe: 'digInto', sql: 'select 1', approve: true })).toEqual({ probe: 'digInto', sql: 'select 1', approve: true });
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

  it('cuts a name to its most, never in the middle of a character', () => {
    expect(cut('EDA · Weekly lead volume', 80)).toBe('EDA · Weekly lead volume');
    expect(cut('abcdef', 4)).toBe('abc…');
    expect(cut('ab😀', 3)).toBe('ab…');
  });
});
