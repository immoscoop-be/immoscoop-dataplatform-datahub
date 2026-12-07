import { describe, expect, it } from 'vitest';
import type { Run } from './edas.js';
import { fieldsOfSubject, paramsKept, paramsShown, selectionShown, shownOf, stateShown, subjectShown } from './hidden.js';

describe('Hidden Fields in the EDA (TR-ED-26)', () => {
  const shown = shownOf({ visible: new Set(['lead_count', 'lead_channel', 'week_start']) });

  it('shows every field of a Resource without Hidden Fields', () => {
    expect(shownOf({ visible: null })('loaded_at')).toBe(true);
    expect(shownOf({})('loaded_at')).toBe(true);
    expect(shown('loaded_at')).toBe(false);
  });

  it('reads the fields of a subject: none for the table, the field, or a segment with the field of its filter', () => {
    expect(fieldsOfSubject('')).toEqual([]);
    expect(fieldsOfSubject('lead_count')).toEqual(['lead_count']);
    expect(fieldsOfSubject('lead_count · loaded_at is empty')).toEqual(['lead_count', 'loaded_at']);
    expect(subjectShown('lead_count · lead_channel is partner', shown)).toBe(true);
    expect(subjectShown('lead_count · loaded_at has a value', shown)).toBe(false);
    expect(subjectShown('', shown)).toBe(true);
  });

  it('gives the settings of an EDA-Probe without those of a Hidden Field, and keeps them through a run on the others', () => {
    const rules = { lead_count: [{ kind: 'notNegative' }], loaded_at: [{ kind: 'notInFuture' }] };
    expect(paramsShown('impossibleValues', { rules }, shown)).toEqual({ rules: { lead_count: [{ kind: 'notNegative' }] } });
    // A run on the fields shown writes their rules anew; the rules of the Hidden Field come back as they were.
    const ran = { rules: { lead_count: [{ kind: 'notBelow', number: 1 }] } };
    expect(paramsKept('impossibleValues', ran, { rules }, shown)).toEqual({ rules: { lead_count: [{ kind: 'notBelow', number: 1 }], loaded_at: [{ kind: 'notInFuture' }] } });
    expect(paramsKept('impossibleValues', ran, undefined, shown)).toBe(ran);

    // One width for every field holds for a Hidden Field too; a width per field keeps that of the Hidden Field.
    expect(paramsKept('distributionOfNumbers', { width: 5 }, { width: { loaded_at: 2 } }, shown)).toEqual({ width: 5 });
    expect(paramsKept('distributionOfNumbers', { width: { lead_count: 5 } }, { width: { lead_count: 3, loaded_at: 2 } }, shown)).toEqual({ width: { loaded_at: 2, lead_count: 5 } });

    // A segment whose field or filter is on a Hidden Field is not given, and stays.
    const kept = { field: 'lead_count', filter: { kind: 'oneOf', field: 'lead_channel', values: ['partner'] } };
    const gone = { field: 'lead_count', filter: { kind: 'empty', field: 'loaded_at' } };
    expect(paramsShown('distributionOfNumbers', { segments: [kept, gone] }, shown)).toEqual({ segments: [kept] });
    expect(paramsKept('distributionOfNumbers', { segments: [kept] }, { segments: [kept, gone] }, shown)).toEqual({ segments: [kept, gone] });

    // Settings on no field, such as the lists of Disguised nulls, are given as they are.
    expect(paramsShown('disguisedNulls', { lists: { text: ['n/a'] } }, shown)).toEqual({ lists: { text: ['n/a'] } });
  });

  it('leaves out a run on rows chosen on a field hidden since, as if it had not run, and keeps it', () => {
    const run = (field: string) =>
      ({
        id: field, probe: 'nullsPerField', fields: ['lead_count'], params: {}, selection: { where: [{ kind: 'equals', field, value: 'partner' }] },
        results: [{ subject: 'lead_count', data: {}, reading: {} }],
      }) as unknown as Run;
    expect(selectionShown({ where: [] }, shown)).toBe(true);
    expect(selectionShown(run('lead_channel').selection, shown)).toBe(true);
    expect(selectionShown(run('loaded_at').selection, shown)).toBe(false);
    const state = { probes: [], lastRuns: [run('lead_channel'), run('loaded_at')], seen: [] };
    expect(stateShown(state, shown).lastRuns.map((one) => one.id)).toEqual(['lead_channel']);
    expect(stateShown(state, () => true).lastRuns.map((one) => one.id)).toEqual(['lead_channel', 'loaded_at']);
  });
});
