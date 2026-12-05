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
    const view = viewOf(WEEKLY, CREDIT, eda, { probes: [], lastRuns: [], readings: [] });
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

  it('shows the last run of each with its results and the readings given, and counts what is complete', () => {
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
          queryRunId: 'q-20261121-4c2e1a',
          results: [
            { subject: 'week_start', data: { rows: 10, empty: 0, role: 'period' }, reading: 'expected' },
            { subject: 'lead_channel', data: { rows: 10, empty: 2, role: null }, reading: 'judge' },
          ],
        },
      ],
      readings: [{ probe: 'nullsPerKeyField', subject: 'lead_channel', reading: 'known', by: AN, at: ranAt }],
    };
    const view = viewOf(WEEKLY, CREDIT, eda, state);
    const nulls = view.probes.find((probe) => probe.key === 'nullsPerKeyField');
    expect(nulls).toMatchObject({ added: true, complete: true, fields: ['week_start', 'lead_source', 'lead_count', 'lead_channel'] });
    expect(nulls?.lastRun).toEqual({
      id: 'run-1',
      ranAt: '2026-11-21T09:30:00.000Z',
      ranBy: AN,
      bytes: 1200,
      fields: ['week_start', 'lead_source', 'lead_count', 'lead_channel'],
      params: {},
      // Every run says what it ran on, the whole table too (OP-ED-12).
      selection: { where: [] },
      results: [
        { subject: 'week_start', data: { rows: 10, empty: 0, role: 'period' }, reading: 'expected', yours: null },
        { subject: 'lead_channel', data: { rows: 10, empty: 2, role: null }, reading: 'judge', yours: { reading: 'known', by: AN, at: '2026-11-21T09:30:00.000Z' } },
      ],
    });
    expect(view.needed).toEqual({ total: 10, complete: 1 });
    expect(view.coverage.fields.find((field) => field.name === 'lead_channel')?.steps.gaps).toBe('covered');
    // The grain holds is still open, so it comes first (DEC-ED-37).
    expect(view.next).toBe('grainHolds');
    // Once it is complete, Disguised nulls is still open on all four Key Fields, the most of what is missing (DEC-ED-16).
    const grain: Run = { ...(state.lastRuns[0] as Run), id: 'run-0', probe: 'grainHolds', fields: ['week_start', 'lead_source'], results: [] };
    expect(viewOf(WEEKLY, CREDIT, eda, { ...state, lastRuns: [grain, ...state.lastRuns] }).next).toBe('disguisedNulls');
  });

  it('shows a run on a selection with what it ran on, without the readings of the results of the whole table (OP-ED-12)', () => {
    const run: Run = {
      id: 'run-2',
      probe: 'nullsPerKeyField',
      fields: ['lead_source'],
      params: {},
      selection: { where: [{ kind: 'saysNothing', field: 'lead_channel' }] },
      ranBy: AN,
      ranAt,
      bytes: 600,
      queryRunId: 'q-20261121-4c2e1b',
      results: [{ subject: 'lead_source', data: { rows: 2, empty: 1, role: 'groupedBy' }, reading: 'look' }],
    };
    const readings = [{ probe: 'nullsPerKeyField' as const, subject: 'lead_source', reading: 'known' as const, by: AN, at: ranAt }];
    expect(runView(run, readings)).toEqual({
      id: 'run-2',
      ranAt: '2026-11-21T09:30:00.000Z',
      ranBy: AN,
      bytes: 600,
      fields: ['lead_source'],
      params: {},
      selection: { where: [{ kind: 'saysNothing', field: 'lead_channel' }] },
      results: [{ subject: 'lead_source', data: { rows: 2, empty: 1, role: 'groupedBy' }, reading: 'look', yours: null }],
    });
  });

  it('shows of each result of a last run the run it comes from, and whether a setting for every field changed since (DEC-ED-77)', () => {
    const older = new Date('2026-11-20T09:30:00Z');
    const ran = (at: Date, params: Record<string, unknown>) => ({ runId: `run-${at.getTime()}`, at, by: AN, bytes: 900, params });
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
          queryRunId: 'q-20261121-4c2e1c',
          results: [
            { subject: 'lead_source', data: { weighedBy: 'lead_count' } as never, reading: 'expected', ran: ran(ranAt, {}) },
            { subject: 'lead_channel', data: { weighedBy: null } as never, reading: 'expected', ran: ran(older, { weighedBy: null }) },
          ],
        },
      ],
      readings: [],
    };
    const categories = viewOf(WEEKLY, CREDIT, eda, state).probes.find((probe) => probe.key === 'distributionOfCategories');
    expect(categories?.complete).toBe(true);
    expect(categories?.lastRun?.results.map(({ subject, ran, outdated }) => ({ subject, ran, outdated }))).toEqual([
      { subject: 'lead_source', ran: { at: '2026-11-21T09:30:00.000Z', by: AN, bytes: 900 }, outdated: undefined },
      // Weighed by rows, while Distribution of categories weighs by the field that adds up now.
      { subject: 'lead_channel', ran: { at: '2026-11-20T09:30:00.000Z', by: AN, bytes: 900 }, outdated: true },
    ]);
    // The default of a setting is the same setting given: the field that adds up, weighed.
    const at = ranAt;
    expect(outdatedOf(WEEKLY, 'distributionOfCategories', {})(ran(at, { weighedBy: 'lead_count' }))).toBe(false);
    // Volume over time has no setting any more (DEC-ED-81): the measure a result ran with leaves it as it is.
    expect(outdatedOf(WEEKLY, 'volumeOverTime', {})(ran(at, { measure: null }))).toBe(false);
    expect(outdatedOf(WEEKLY, 'distributionOfCategories', { weighedBy: null })(ran(at, {}))).toBe(true);
    expect(outdatedOf(WEEKLY, 'disguisedNulls', { lists: { text: ['n/a'] } })(ran(at, { lists: { text: ['n/a'] } }))).toBe(false);
    expect(outdatedOf(WEEKLY, 'disguisedNulls', { lists: { text: ['n/a'] } })(ran(at, {}))).toBe(true);
    // A setting of one field changes with a run on that field: never outdated.
    expect(outdatedOf(WEEKLY, 'distributionOfNumbers', { width: { lead_count: 5 } })(ran(at, {}))).toBe(false);
  });

  it('becomes Explored only in progress, with every needed EDA-Probe complete and at least one (FR-ED-12)', () => {
    expect(explorable(eda, { total: 4, complete: 4 })).toBe(true);
    expect(explorable(eda, { total: 4, complete: 3 })).toBe(false);
    expect(explorable(eda, { total: 0, complete: 0 })).toBe(false);
    expect(explorable({ status: 'explored' }, { total: 4, complete: 4 })).toBe(false);
  });
});
