import { WHOLE_TABLE } from '@datahub/contracts/eda';
import { describe, expect, it } from 'vitest';
import type { Eda, EdaState, Run } from './edas.js';
import { CREDIT, WEEKLY } from './testing.js';
import { explorable, outdatedOf, runView, viewOf } from './view.js';

const AN = { id: '101', name: 'An Claes' };
const eda: Eda = {
  id: 'e1',
  resourceId: WEEKLY.resource.id,
  status: 'inProgress',
  startedBy: AN,
  startedAt: new Date('2026-11-21T09:00:00Z'),
  exploredAt: null,
  toldAt: null,
  needed: { total: 0, complete: 0 },
};
const ranAt = new Date('2026-11-21T09:30:00Z');

describe('the EDA as the tab Steps shows it (FR-ED-04, DEC-ED-16)', () => {
  it('lists the EDA-Probes of its model type, what is needed, and the best next step, before anything ran', () => {
    const view = viewOf(WEEKLY, CREDIT, eda, { probes: [], lastRuns: [], seen: [] });
    expect(view.resource).toMatchObject({ id: WEEKLY.resource.id, collection: CREDIT, modelType: 'aggregate' });
    // The grain holds is the best next step while it is open, whatever else misses more (DEC-ED-37).
    expect(view).toMatchObject({ status: 'inProgress', startedBy: AN, startedAt: '2026-11-21T09:00:00.000Z', exploredAt: null, needed: { total: 10, complete: 0 }, next: 'grainHolds' });
    const nulls = view.probes.find((probe) => probe.key === 'nullsPerKeyField');
    expect(nulls).toMatchObject({ level: 'must', runs: true, needed: true, added: false, complete: false, fields: [], params: {}, lastRun: null });
    expect(view.probes.find((probe) => probe.key === 'dateRange')).toMatchObject({ runs: true, needed: true, applies: { fields: ['week_start'] } });
    // One Data Hub does not run yet is needed all the same (OP-ED-09).
    expect(view.probes.find((probe) => probe.key === 'spread')).toMatchObject({ runs: false, needed: true });
    // Impossible values runs, on the Key Fields not mapped to an Entity (FR-ED-25).
    expect(view.probes.find((probe) => probe.key === 'impossibleValues')).toMatchObject({ runs: true, needed: true, applies: { fields: ['week_start', 'lead_count', 'lead_channel'] } });
    // Not offered for an aggregate.
    expect(view.probes.some((probe) => probe.key === 'datesInOrder')).toBe(false);
  });

  it('shows the last run of each with its results, whether each was seen, and the Notes in force written from it, and counts what is complete (FR-ED-32, FR-ED-33)', () => {
    const state: EdaState = {
      probes: [{ probe: 'nullsPerKeyField', fields: ['week_start', 'lead_source', 'lead_count', 'lead_channel'], params: {}, addedBy: AN, addedAt: ranAt }],
      lastRuns: [
        {
          id: 'run-1',
          probe: 'nullsPerKeyField',
          fields: ['week_start', 'lead_source', 'lead_count', 'lead_channel'],
          params: {},
          selection: WHOLE_TABLE,
          ranBy: AN,
          ranAt,
          bytes: 1200,
          rows: 10,
          queryRunId: 'q-20261121-4c2e1a',
          results: [
            { subject: 'week_start', data: { rows: 10, empty: 0, role: 'period' }, reading: 'expected' },
            { subject: 'lead_channel', data: { rows: 10, empty: 2, role: null }, reading: 'judge' },
          ],
        },
      ],
      seen: [{ probe: 'nullsPerKeyField', subject: 'lead_channel', by: AN, at: ranAt }],
    };
    const view = viewOf(WEEKLY, CREDIT, eda, state);
    const nulls = view.probes.find((probe) => probe.key === 'nullsPerKeyField');
    expect(nulls).toMatchObject({ added: true, complete: true, fields: ['week_start', 'lead_source', 'lead_count', 'lead_channel'] });
    expect(nulls?.lastRun).toEqual({
      id: 'run-1',
      ranAt: '2026-11-21T09:30:00.000Z',
      ranBy: AN,
      bytes: 1200,
      // What it read: its bytes, and the rows of the table (DEC-UX-426).
      rows: 10,
      fields: ['week_start', 'lead_source', 'lead_count', 'lead_channel'],
      params: {},
      // Every run says what it ran on, the whole table too (OP-ED-12).
      selection: { where: [] },
      results: [
        { subject: 'week_start', data: { rows: 10, empty: 0, role: 'period' }, reading: 'expected', seen: null, notes: { strongest: null, inForce: 0 } },
        // An Issue and an Observation were written from it: the cell shows the Issue (DEC-ED-78).
        { subject: 'lead_channel', data: { rows: 10, empty: 2, role: null }, reading: 'judge', seen: { by: AN, at: '2026-11-21T09:30:00.000Z' }, notes: { strongest: 'issue', inForce: 2 } },
      ],
    });
    expect(view.needed).toEqual({ total: 10, complete: 1 });
    expect(view.coverage.fields.find((field) => field.name === 'lead_channel')?.steps.gaps).toBe('covered');
    // The grain holds is still open, so it comes first (DEC-ED-37).
    expect(view.next).toBe('grainHolds');
    // Once it is complete, Disguised nulls is still open on all four Key Fields, the most of what is missing (DEC-ED-16).
    const grain: Run = { ...(state.lastRuns[0] as Run), id: 'run-0', probe: 'grainHolds', fields: ['week_start', 'lead_source'], results: [] };
    expect(viewOf(WEEKLY, CREDIT, eda, { ...state, lastRuns: [grain, ...state.lastRuns] }).next).toBe('disguisedNulls');
    // Only the Notes in force count: an Issue fixed leaves the Observation; from a catalogue that does not tell them, no
    // Notes at all.
    const notes = (WEEKLY.notes ?? []).map((note) => (note.type === 'issue' ? { ...note, status: 'fixed' as const } : note));
    const fixed = viewOf({ ...WEEKLY, notes }, CREDIT, eda, state).probes.find((probe) => probe.key === 'nullsPerKeyField');
    expect(fixed?.lastRun?.results[1]?.notes).toEqual({ strongest: 'observation', inForce: 1 });
    const unknown = viewOf({ ...WEEKLY, notes: null }, CREDIT, eda, state).probes.find((probe) => probe.key === 'nullsPerKeyField');
    expect(unknown?.lastRun?.results[1]).not.toHaveProperty('notes');
  });

  it('shows a run on a selection with what it ran on, without the marks of seen or the Notes of the results of the whole table (OP-ED-12)', () => {
    const run: Run = {
      id: 'run-2',
      probe: 'nullsPerKeyField',
      fields: ['lead_source'],
      params: {},
      selection: { where: [{ kind: 'saysNothing', field: 'lead_channel' }] },
      ranBy: AN,
      ranAt,
      bytes: 600,
      rows: 2,
      queryRunId: 'q-20261121-4c2e1b',
      results: [{ subject: 'lead_source', data: { rows: 2, empty: 1, role: 'groupedBy' }, reading: 'look' }],
    };
    const seen = [{ probe: 'nullsPerKeyField' as const, subject: 'lead_source', by: AN, at: ranAt }];
    expect(runView(run, seen, WEEKLY.notes)).toEqual({
      id: 'run-2',
      ranAt: '2026-11-21T09:30:00.000Z',
      ranBy: AN,
      bytes: 600,
      // The rows of its selection, which it read (DEC-UX-426).
      rows: 2,
      fields: ['lead_source'],
      params: {},
      selection: { where: [{ kind: 'saysNothing', field: 'lead_channel' }] },
      results: [{ subject: 'lead_source', data: { rows: 2, empty: 1, role: 'groupedBy' }, reading: 'look', seen: null }],
    });
  });

  it('shows of each result of a last run the run it comes from, by its id with what it read, and whether a setting for every field changed since (DEC-ED-77, DEC-UX-426)', () => {
    const older = new Date('2026-11-20T09:30:00Z');
    const ran = (at: Date, params: Record<string, unknown>, runId = `run-${at.getTime()}`, rows: number | null = 41_866) => ({ runId, at, by: AN, bytes: 900, rows, params });
    const state: EdaState = {
      probes: [{ probe: 'distributionOfCategories', fields: ['lead_source', 'lead_channel'], params: {}, addedBy: AN, addedAt: older }],
      lastRuns: [
        {
          id: 'run-3',
          probe: 'distributionOfCategories',
          fields: ['lead_source', 'lead_channel'],
          params: {},
          selection: WHOLE_TABLE,
          ranBy: AN,
          ranAt,
          bytes: 900,
          rows: 41_866,
          queryRunId: 'q-20261121-4c2e1c',
          results: [
            { subject: 'lead_source', data: { weighedBy: 'lead_count' } as never, reading: 'expected', ran: ran(ranAt, {}, 'run-3') },
            // From an earlier run, made before eda counted the rows it read.
            { subject: 'lead_channel', data: { weighedBy: null } as never, reading: 'expected', ran: ran(older, { weighedBy: null }, 'run-2', null) },
          ],
        },
      ],
      seen: [],
    };
    const categories = viewOf(WEEKLY, CREDIT, eda, state).probes.find((probe) => probe.key === 'distributionOfCategories');
    expect(categories?.complete).toBe(true);
    expect(categories?.lastRun).toMatchObject({ id: 'run-3', bytes: 900, rows: 41_866 });
    expect(categories?.lastRun?.results.map(({ subject, ran, outdated }) => ({ subject, ran, outdated }))).toEqual([
      { subject: 'lead_source', ran: { id: 'run-3', at: '2026-11-21T09:30:00.000Z', by: AN, bytes: 900, rows: 41_866 }, outdated: undefined },
      // Weighed by rows, while Distribution of categories weighs by the field that adds up now; its run read no rows eda knows.
      { subject: 'lead_channel', ran: { id: 'run-2', at: '2026-11-20T09:30:00.000Z', by: AN, bytes: 900, rows: null }, outdated: true },
    ]);
    // The default of a setting is the same setting given: the field that adds up, weighed.
    const at = ranAt;
    const any = { subject: 'lead_source', data: {} as never };
    expect(outdatedOf(WEEKLY, 'distributionOfCategories', {})(ran(at, { weighedBy: 'lead_count' }), any)).toBe(false);
    // Volume over time has no setting any more (DEC-ED-81): the measure a result ran with leaves it as it is.
    expect(outdatedOf(WEEKLY, 'volumeOverTime', {})(ran(at, { measure: null }), any)).toBe(false);
    expect(outdatedOf(WEEKLY, 'distributionOfCategories', { weighedBy: null })(ran(at, {}), any)).toBe(true);
    expect(outdatedOf(WEEKLY, 'disguisedNulls', { lists: { text: ['n/a'] } })(ran(at, { lists: { text: ['n/a'] } }), any)).toBe(false);
    expect(outdatedOf(WEEKLY, 'disguisedNulls', { lists: { text: ['n/a'] } })(ran(at, {}), any)).toBe(true);
    // A setting of one field changes with a run on that field: never outdated.
    expect(outdatedOf(WEEKLY, 'distributionOfNumbers', { width: { lead_count: 5 } })(ran(at, {}), any)).toBe(false);
  });

  it('shows a result of Nulls as outdated once a Key Field it would group by now was marked or unmarked since its run (DEC-ED-112, DEC-ED-115)', () => {
    const ran = { runId: 'run-4', at: ranAt, by: AN, bytes: 900, rows: 40, params: {} };
    /** A result of Nulls on lead_channel, its empty rows grouped by these Key Fields. */
    const grouped = (by: string[]) => ({ subject: 'lead_channel', data: { rows: 40, empty: 2, role: null, by, boxes: [], few: { fields: [], rows: [] }, issue: false } });
    /** Weekly lead volume with these Key Fields marked on its Resource Card. */
    const marked = (keyFields: string[]) => ({ ...WEEKLY, resource: { ...WEEKLY.resource, fields: WEEKLY.resource.fields.map((field) => ({ ...field, keyField: keyFields.includes(field.name) })) } });
    const KEYS = ['lead_count', 'week_start', 'lead_source', 'lead_channel'];
    // As it ran: grouped by every other Key Field, in any order.
    expect(outdatedOf(marked(KEYS), 'nullsPerKeyField', {})(ran, grouped(['week_start', 'lead_source', 'lead_count']))).toBe(false);
    // A Key Field marked since: ticked by default, so it would group by it now.
    expect(outdatedOf(marked([...KEYS, 'lead_origin']), 'nullsPerKeyField', {})(ran, grouped(['week_start', 'lead_source', 'lead_count']))).toBe(true);
    // Unless it is left out of that field, as its settings keep.
    expect(outdatedOf(marked([...KEYS, 'lead_origin']), 'nullsPerKeyField', { leftOut: { lead_channel: ['lead_origin'] } })(ran, grouped(['week_start', 'lead_source', 'lead_count']))).toBe(false);
    // A Key Field unmarked since.
    expect(outdatedOf(marked(['week_start', 'lead_source', 'lead_channel']), 'nullsPerKeyField', {})(ran, grouped(['week_start', 'lead_source', 'lead_count']))).toBe(true);
    // A Key Field left out of this field since, in its settings.
    expect(outdatedOf(marked(KEYS), 'nullsPerKeyField', { leftOut: { lead_channel: ['lead_count'] } })(ran, grouped(['week_start', 'lead_source', 'lead_count']))).toBe(true);
    // A result made before Nulls grouped anything stays as it is.
    expect(outdatedOf(marked([...KEYS, 'lead_origin']), 'nullsPerKeyField', {})(ran, { subject: 'lead_channel', data: { rows: 40, empty: 2, role: null } })).toBe(false);

    // In the view of the EDA, on its last run.
    const state: EdaState = {
      probes: [{ probe: 'nullsPerKeyField', fields: ['lead_channel'], params: {}, addedBy: AN, addedAt: ranAt }],
      lastRuns: [
        {
          id: 'run-4',
          probe: 'nullsPerKeyField',
          fields: ['lead_channel'],
          params: {},
          selection: WHOLE_TABLE,
          ranBy: AN,
          ranAt,
          bytes: 900,
          rows: 40,
          queryRunId: 'q-20261121-4c2e1d',
          results: [{ ...grouped(['week_start', 'lead_source', 'lead_count']), reading: 'judge', ran }],
        },
      ],
      seen: [],
    };
    const resultOf = (source: typeof WEEKLY) => viewOf(source, CREDIT, eda, state).probes.find((probe) => probe.key === 'nullsPerKeyField')?.lastRun?.results[0];
    expect(resultOf(marked(KEYS))?.outdated).toBeUndefined();
    expect(resultOf(marked([...KEYS, 'lead_origin']))?.outdated).toBe(true);
  });

  it('becomes Explored only in progress, with every needed EDA-Probe complete and at least one (FR-ED-12)', () => {
    expect(explorable(eda, { total: 4, complete: 4 })).toBe(true);
    expect(explorable(eda, { total: 4, complete: 3 })).toBe(false);
    expect(explorable(eda, { total: 0, complete: 0 })).toBe(false);
    expect(explorable({ status: 'explored' }, { total: 4, complete: 4 })).toBe(false);
  });
});
