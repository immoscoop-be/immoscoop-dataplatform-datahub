import type { EdaField, EdaView, ProbeView, ResultView } from '@datahub/contracts/eda';
import { describe, expect, it } from 'vitest';
import { cellState, columnsOf, countsOf, fitsCell, groupOf, needsYou, nextOn, pagerOf, resultOf, stepsOf, subjectOf } from './edaV2.js';

/** A field as eda shows it, a Key Field, not in the grain and not mapped by default. */
const field = (name: string, dataType: string, more: Partial<EdaField> = {}): EdaField => ({ name, dataType, keyField: true, role: null, grain: false, mapped: false, ...more });

/** An EDA-Probe as eda shows it, not needed and not added by default. */
function probe(key: ProbeView['key'], more: Partial<ProbeView> = {}): ProbeView {
  return { key, level: 'must', runs: true, needed: false, added: false, complete: false, applies: { table: true, fields: [], needs: [], block: null }, fields: [], params: {}, lastRun: null, ...more };
}

/** A result of a run on a subject, with the reading of Data Hub, and marked Seen or with its strongest Note in force, if any (DEC-ED-78). */
const result = (subject: string, reading: ResultView['reading'], mark: 'seen' | 'gap' | 'issue' | null = null): ResultView =>
  ({
    subject,
    data: {},
    reading,
    seen: mark === 'seen' ? { by: { id: 'u1', name: 'An Claes' }, at: '2026-12-01T10:00:00Z' } : null,
    ...(mark === 'gap' || mark === 'issue' ? { notes: { strongest: mark, inForce: 1 } } : {}),
  }) as unknown as ResultView;

/** The last run of an EDA-Probe on its fields. */
const ran = (fields: string[], results: ResultView[]): ProbeView['lastRun'] =>
  ({ id: 'run-1', ranAt: '2026-12-01T10:00:00Z', ranBy: { id: 'u1', name: 'An Claes' }, bytes: 1_000, fields, params: {}, results }) as ProbeView['lastRun'];

const LEAD_ID = field('lead_id', 'STRING', { grain: true });
const WEEK = field('week_start', 'DATE', { grain: true });
const COUNT = field('lead_count', 'INT64');
const SOURCE = field('lead_source', 'STRING');

const view = {
  resource: { modelType: 'event', fields: [LEAD_ID, WEEK, COUNT, SOURCE] },
  probes: [
    probe('grainHolds', { added: true, lastRun: ran([], [result('', 'look')]) }),
    probe('nullsPerKeyField', {
      added: true,
      needed: true,
      fields: ['lead_id', 'week_start', 'lead_count'],
      applies: { table: false, fields: ['lead_id', 'week_start', 'lead_count', 'lead_source'], needs: ['lead_source'], block: null },
      lastRun: ran(['lead_id', 'week_start', 'lead_count'], [result('lead_id', 'look'), result('week_start', 'expected'), result('lead_count', 'look', 'gap')]),
    }),
    probe('distributionOfNumbers', { added: true, fields: ['lead_count'] }),
    probe('distributionOfCategories', { added: true, fields: ['lead_source'], lastRun: ran(['lead_source'], [result('lead_source', 'judge', 'issue')]) }),
  ],
} as unknown as Pick<EdaView, 'resource' | 'probes'>;

describe('the grid of edaV2: a field per row, an EDA-Probe per column', () => {
  it('has a column per EDA-Probe offered for its model type that applies to one of its fields, in order', () => {
    const columns = columnsOf(view);
    // Offered for an event, but no field is mapped nor a yes or no: Relationships hold and Chance, per segment drop out.
    expect(columns).not.toContain('relationshipsHold');
    expect(columns).not.toContain('chancePerSegment');
    // Not offered for an event.
    expect(columns).not.toContain('howOftenThingsChange');
    expect(columns.slice(0, 5)).toEqual(['grainHolds', 'dateRange', 'volumeOverTime', 'settling', 'nullsPerKeyField']);
    expect(stepsOf(columns)).toEqual([
      { step: 'basis', count: 4 },
      { step: 'gaps', count: 3 },
      { step: 'weight', count: 6 },
      { step: 'correctness', count: 3 },
      { step: 'relations', count: 3 },
    ]);
  });

  it('fills a cell where an EDA-Probe applies to the field, also for one Data Hub does not run yet', () => {
    expect(fitsCell('grainHolds', LEAD_ID)).toBe(true);
    expect(fitsCell('grainHolds', COUNT)).toBe(false);
    expect(fitsCell('dateRange', WEEK)).toBe(true);
    expect(fitsCell('distributionOfNumbers', SOURCE)).toBe(false);
    expect(fitsCell('relationshipsHold', field('channel_id', 'STRING', { mapped: true }))).toBe(true);
    // Not run yet: by what it is set on.
    expect(fitsCell('settling', WEEK)).toBe(true);
    expect(fitsCell('howOftenThingsChange', field('updated_at', 'TIMESTAMP', { role: 'updatedAt' }))).toBe(true);
    expect(fitsCell('howOftenThingsChange', WEEK)).toBe(false);
    expect(fitsCell('chancePerSegment', field('is_new', 'BOOL'))).toBe(true);
    expect(fitsCell('chancePerSegment', COUNT)).toBe(false);
    expect(fitsCell('correlations', COUNT)).toBe(true);
  });

  it('gives each cell its state, from its strongest Note in force, Seen and the last run (DEC-ED-78)', () => {
    expect(cellState(view, 'grainHolds', COUNT)).toBe('na');
    expect(cellState(view, 'settling', WEEK)).toBe('coming');
    expect(cellState(view, 'nullsPerKeyField', LEAD_ID)).toBe('toread');
    // Expected by Data Hub on Nulls per Key Field asks no reading.
    expect(cellState(view, 'nullsPerKeyField', WEEK)).toBe('nothing');
    expect(cellState(view, 'nullsPerKeyField', COUNT)).toBe('known');
    expect(cellState(view, 'nullsPerKeyField', SOURCE)).toBe('needed');
    expect(cellState(view, 'distributionOfNumbers', COUNT)).toBe('notrun');
    expect(cellState(view, 'distributionOfCategories', SOURCE)).toBe('problem');
    expect(cellState(view, 'disguisedNulls', LEAD_ID)).toBe('open');
    // The Grain holds runs on the table as a whole: its result is the same on every field of the grain.
    expect(cellState(view, 'grainHolds', LEAD_ID)).toBe('toread');
    expect(cellState(view, 'grainHolds', WEEK)).toBe('toread');
    // Seen without a Note is fine; a Note in force colours it, also once seen.
    const seen = { ...view, probes: view.probes.map((one) => (one.key === 'grainHolds' ? { ...one, lastRun: ran([], [result('', 'look', 'seen')]) } : one)) } as Pick<EdaView, 'resource' | 'probes'>;
    expect(cellState(seen, 'grainHolds', LEAD_ID)).toBe('expected');
    const both = { ...result('', 'look', 'issue'), seen: { by: { id: 'u1', name: 'An Claes' }, at: '2026-12-01T10:00:00Z' } } as ResultView;
    const marked = { ...view, probes: view.probes.map((one) => (one.key === 'grainHolds' ? { ...one, lastRun: ran([], [both]) } : one)) } as Pick<EdaView, 'resource' | 'probes'>;
    expect(cellState(marked, 'grainHolds', LEAD_ID)).toBe('problem');
  });

  it('says of a result made with other settings for every field than it is set on now that it changed since its run, and does not count it (DEC-ED-77)', () => {
    const outdated = { ...result('lead_source', 'judge', 'issue'), outdated: true } as ResultView;
    const changed = {
      ...view,
      probes: view.probes.map((one) => (one.key === 'distributionOfCategories' ? { ...one, lastRun: ran(['lead_source'], [outdated]) } : one)),
    } as Pick<EdaView, 'resource' | 'probes'>;
    // Before its reading: the result it was read on is no longer one of the settings now.
    expect(cellState(changed, 'distributionOfCategories', SOURCE)).toBe('changed');
    const counts = countsOf(changed);
    expect(counts).toMatchObject({ changed: 1, problem: 0 });
    expect(needsYou(counts)).toBe(needsYou(countsOf(view)) - 1);
  });

  it('reads the result of a field only from a last run that covered it', () => {
    expect(subjectOf('grainHolds', 'lead_id')).toBe('');
    expect(subjectOf('nullsPerKeyField', 'lead_id')).toBe('lead_id');
    expect(resultOf(view, 'nullsPerKeyField', 'lead_id')).toMatchObject({ subject: 'lead_id' });
    expect(resultOf(view, 'nullsPerKeyField', 'lead_source')).toBeNull();
    expect(resultOf(view, 'grainHolds', 'week_start')).toMatchObject({ subject: '' });
  });

  it('groups the fields of the grain on The Grain holds, and counts a group once', () => {
    expect(groupOf(view, 'grainHolds', 'lead_id')).toEqual(['lead_id', 'week_start']);
    expect(groupOf(view, 'grainHolds', 'lead_count')).toEqual([]);
    expect(groupOf(view, 'nullsPerKeyField', 'lead_id')).toEqual([]);
    expect(groupOf({ resource: { fields: [LEAD_ID, COUNT] } } as unknown as Pick<EdaView, 'resource'>, 'grainHolds', 'lead_id')).toEqual([]);
    const counts = countsOf(view);
    expect(counts).toMatchObject({ toread: 2, needed: 1, problem: 1, known: 1, nothing: 1, notrun: 1 });
    expect(needsYou(counts)).toBe(4);
  });

  it('pages through the EDA-Probes on a field, and says what to do next on it', () => {
    expect(pagerOf(view, 'distributionOfNumbers', COUNT)).toMatchObject({ at: 3, previous: 'whereGapsCluster', next: 'outliers' });
    expect(pagerOf(view, 'grainHolds', LEAD_ID)).toMatchObject({ at: 0, previous: null, next: 'nullsPerKeyField' });
    // What needs the User comes first, else the first one not applied yet.
    expect(nextOn(view, 'disguisedNulls', LEAD_ID)).toEqual({ probe: 'grainHolds', state: 'toread' });
    expect(nextOn(view, 'distributionOfNumbers', COUNT)).toEqual({ probe: 'disguisedNulls', state: 'open' });
  });
});
