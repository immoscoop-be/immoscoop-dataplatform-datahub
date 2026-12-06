import { type ProbeResult, segmentSubject, WHOLE_TABLE } from '@datahub/contracts/eda';
import { describe, expect, it } from 'vitest';
import { type AddedProbe, lastOf, type Run } from './edas.js';

const AN = { id: '101', name: 'An Claes' };
const BERT = { id: '102', name: 'Bert Peeters' };
const at = (minute: number) => new Date(`2026-12-05T09:${String(minute).padStart(2, '0')}:00Z`);
const data = (empty: number): ProbeResult => ({ rows: 10, empty, role: null });

function run(id: string, minute: number, fields: string[], subjects: string[], params: Record<string, unknown> = {}, by = AN): Run {
  return {
    id,
    probe: 'distributionOfNumbers',
    fields,
    params,
    selection: WHOLE_TABLE,
    ranBy: by,
    ranAt: at(minute),
    bytes: minute * 1000,
    // A run made before eda counted the rows it read has none (DEC-UX-426).
    rows: minute < 10 ? null : minute * 100,
    queryRunId: `q-${id}`,
    results: subjects.map((subject, index) => ({ subject, data: data(index + minute), reading: 'expected' })),
  };
}

function added(fields: string[], params: Record<string, unknown> = {}): AddedProbe {
  return { probe: 'distributionOfNumbers', fields, params, addedBy: AN, addedAt: at(0) };
}

describe('the last run of an EDA-Probe, made of the last result of each subject (DEC-ED-77)', () => {
  it('takes per field the result of the newest run on it, with the run it comes from, and the time of the newest of them', () => {
    const newer = run('r2', 20, ['price'], ['price'], { width: { price: 5 } }, BERT);
    const older = run('r1', 10, ['amount', 'price'], ['amount', 'price']);
    const last = lastOf([newer, older], added(['amount', 'price'], { width: { price: 5 } }));
    expect(last).toMatchObject({ id: 'r2', ranAt: at(20), ranBy: BERT, bytes: 20_000, rows: 2000, fields: ['amount', 'price'], params: { width: { price: 5 } } });
    expect(last?.results).toEqual([
      { subject: 'amount', data: data(10), reading: 'expected', ran: { runId: 'r1', at: at(10), by: AN, bytes: 10_000, rows: 1000, params: {} } },
      { subject: 'price', data: data(20), reading: 'expected', ran: { runId: 'r2', at: at(20), by: BERT, bytes: 20_000, rows: 2000, params: { width: { price: 5 } } } },
    ]);
  });

  it('leaves out a field it is no longer set on, and has no last run once none is left (DEC-ED-40)', () => {
    const runs = [run('r2', 20, ['price'], ['price']), run('r1', 10, ['amount', 'price'], ['amount', 'price'])];
    const last = lastOf(runs, added(['amount']));
    expect(last).toMatchObject({ id: 'r1', fields: ['amount'] });
    expect(last?.results.map((result) => result.subject)).toEqual(['amount']);
    expect(lastOf(runs, added([]))).toBeNull();
    expect(lastOf([], added(['amount']))).toBeNull();
  });

  it('keeps the result for the table as a whole of the newest run on a field it is still set on', () => {
    const grain = (id: string, minute: number, fields: string[]) => ({ ...run(id, minute, fields, ['']), probe: 'grainHolds' as const });
    const kept = lastOf([grain('r2', 20, ['week_start']), grain('r1', 10, ['week_start', 'lead_source'])], { ...added(['lead_source']), probe: 'grainHolds' });
    expect(kept).toMatchObject({ id: 'r1', fields: ['lead_source'] });
    expect(kept?.results).toHaveLength(1);
  });

  it('keeps the result of a segment while it is set, after the fields, from the newest run that gave it (DEC-ED-71)', () => {
    const segment = { field: 'price', filter: { kind: 'empty', field: 'amount' } } as const;
    const subject = segmentSubject(segment);
    const runs = [run('r2', 20, ['price'], ['price']), run('r1', 10, ['price', 'amount'], [subject, 'price', 'amount'], { segments: [segment] })];
    const set = lastOf(runs, added(['amount', 'price'], { segments: [segment] }));
    expect(set?.results.map((result) => [result.subject, result.ran?.runId])).toEqual([
      ['amount', 'r1'],
      ['price', 'r2'],
      [subject, 'r1'],
    ]);
    expect(lastOf(runs, added(['amount', 'price']))?.results.map((result) => result.subject)).toEqual(['amount', 'price']);
  });

  it('keeps the newest run as it is for an EDA-Probe that is not added', () => {
    const last = lastOf([run('r2', 20, ['price'], ['price']), run('r1', 10, ['amount'], ['amount'])], undefined);
    expect(last).toMatchObject({ id: 'r2', fields: ['price'] });
    expect(last?.results).toEqual([{ subject: 'price', data: data(20), reading: 'expected', ran: { runId: 'r2', at: at(20), by: AN, bytes: 20_000, rows: 2000, params: {} } }]);
  });

  it('keeps of a result from a run made before eda counted the rows it read no rows, beside one that has them (DEC-UX-426)', () => {
    const before = run('r0', 5, ['amount'], ['amount']);
    const last = lastOf([run('r2', 20, ['price'], ['price']), before], added(['amount', 'price']));
    expect(last).toMatchObject({ id: 'r2', rows: 2000 });
    expect(last?.results.map((result) => [result.subject, result.ran?.runId, result.ran?.rows])).toEqual([
      ['amount', 'r0', null],
      ['price', 'r2', 2000],
    ]);
  });
});
