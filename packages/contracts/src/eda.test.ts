import { describe, expect, it } from 'vitest';
import {
  anyValueOf,
  appliesTo,
  asksReading,
  bestNext,
  coverage,
  type EdaResource,
  type EdaView,
  impossibleDefaults,
  isComplete,
  isNeeded,
  isNullsV2,
  isVolumeV2,
  levelOf,
  neededOf,
  nullsCutOf,
  nullsGroupedBy,
  nullsGroupings,
  nullsLeftOut,
  PROBE_KEYS,
  stepAfter,
  stepStart,
  type VolumeResult,
  volumeBlocksOf,
  parseRelationFinding,
  PROBES,
  probesFor,
  relationshipKind,
  RULE_KINDS,
  RULES_BY_KIND,
  roleDate,
  rowsOf,
  ruleKindOf,
  RUNNABLE_PROBES,
  type RunCover,
  type RunView,
} from './eda.js';

/** Weekly lead volume, an aggregate: one row per week and lead source, as the screens draw it. */
const weekly: EdaResource = {
  id: 'r1',
  displayName: 'Weekly lead volume',
  modelType: 'aggregate',
  level: 3,
  fields: [
    { name: 'week_start', dataType: 'DATE', keyField: true, role: 'period', grain: true, mapped: false },
    { name: 'lead_source', dataType: 'STRING', keyField: true, role: 'groupedBy', grain: true, mapped: true },
    { name: 'lead_count', dataType: 'INT64', keyField: true, role: 'addsUp', grain: false, mapped: false },
    { name: 'lead_channel', dataType: 'STRING', keyField: true, role: null, grain: false, mapped: false },
    { name: 'lead_origin', dataType: 'STRING', keyField: false, role: null, grain: false, mapped: false },
    { name: 'unique_applicants', dataType: 'INT64', keyField: false, role: 'uniqueCount', grain: false, mapped: false },
    { name: 'loaded_at', dataType: 'TIMESTAMP', keyField: false, role: null, grain: false, mapped: false },
  ],
};

describe('the catalogue of EDA-Probes (TR-ED-02)', () => {
  it('holds the 23 EDA-Probes of the table (DEC-ED-32), Values without a match in Relationships hold (DEC-ED-53) and the clusters of gaps in Nulls per Key Field (DEC-ED-95), nine of which Data Hub runs', () => {
    expect(PROBE_KEYS).toHaveLength(23);
    expect(RUNNABLE_PROBES).toEqual([
      'grainHolds',
      'dateRange',
      'volumeOverTime',
      'nullsPerKeyField',
      'disguisedNulls',
      'distributionOfNumbers',
      'distributionOfCategories',
      'impossibleValues',
      'relationshipsHold',
    ]);
    expect(PROBES.spread.levels).toMatchObject({ fact: 'must', aggregate: 'must', event: 'should' });
  });

  it('offers per model type only what the table offers', () => {
    expect(levelOf('datesInOrder', 'state')).toBe('must');
    expect(levelOf('datesInOrder', 'event')).toBeNull();
    expect(probesFor('other')).not.toContain('dateRange');
    expect(probesFor(null)).toEqual([]);
  });
});

describe('what an EDA-Probe applies to on a Resource', () => {
  it('sets the grain on its grain fields, the volume on the date of its role, the nulls on every Key Field', () => {
    expect(appliesTo('grainHolds', weekly)).toEqual({ table: true, fields: ['week_start', 'lead_source'], needs: ['week_start', 'lead_source'], block: null });
    expect(roleDate(weekly)).toBe('week_start');
    expect(appliesTo('nullsPerKeyField', weekly).needs).toEqual(['week_start', 'lead_source', 'lead_count', 'lead_channel']);
    expect(appliesTo('distributionOfNumbers', weekly).needs).toEqual(['lead_count']);
  });

  it('leaves mapped fields out of Impossible values, and says when the grain is missing', () => {
    expect(appliesTo('impossibleValues', weekly).needs).toEqual(['week_start', 'lead_count', 'lead_channel']);
    const noGrain = { ...weekly, fields: weekly.fields.map((field) => ({ ...field, grain: false })) };
    expect(appliesTo('grainHolds', noGrain).block).toBe('noGrain');
  });
});

describe('needed, complete, covered (DEC-ED-17, DEC-ED-21)', () => {
  it('needs ten EDA-Probes for this aggregate, its mapped Key Field among them, none complete before a run', () => {
    expect(neededOf(weekly, [])).toEqual({ total: 10, complete: 0 });
    // Relationships hold is Must for every model type once a Key Field is mapped (DEC-ED-53).
    expect(isNeeded('relationshipsHold', weekly)).toBe(true);
  });

  it('completes an EDA-Probe only once it is set on every field it needs', () => {
    expect(isComplete('nullsPerKeyField', weekly, [{ probe: 'nullsPerKeyField', fields: ['week_start', 'lead_source', 'lead_count'] }])).toBe(false);
    const runs = [
      { probe: 'grainHolds' as const, fields: ['week_start', 'lead_source'] },
      { probe: 'nullsPerKeyField' as const, fields: ['week_start', 'lead_source', 'lead_count', 'lead_channel'] },
    ];
    expect(neededOf(weekly, runs)).toEqual({ total: 10, complete: 2 });
  });

  it('never completes Date range or Volume over time run on dates added while no field holds the date of its role (DEC-ED-58)', () => {
    const roleless = { ...weekly, fields: weekly.fields.map((field) => (field.role === 'period' ? { ...field, role: null } : field)) };
    expect(appliesTo('dateRange', roleless).block).toBe('noRoleDate');
    expect(isNeeded('volumeOverTime', roleless)).toBe(true);
    expect(isComplete('dateRange', roleless, [{ probe: 'dateRange', fields: ['week_start'] }])).toBe(false);
    expect(isComplete('volumeOverTime', roleless, [{ probe: 'volumeOverTime', fields: ['week_start'] }])).toBe(false);
    expect(isComplete('volumeOverTime', weekly, [{ probe: 'volumeOverTime', fields: ['week_start'] }])).toBe(true);
  });

  it('shows per field what covers it, and what a Key Field still needs', () => {
    const runs = [{ probe: 'nullsPerKeyField' as const, fields: ['week_start', 'lead_source', 'lead_count'] }];
    const { fields, places } = coverage(weekly, runs);
    const field = (name: string) => fields.find((entry) => entry.name === name);
    expect(field('lead_count')?.steps).toMatchObject({ gaps: 'covered', weight: 'needed', correctness: 'needed' });
    expect(field('lead_channel')?.steps.gaps).toBe('needed');
    expect(field('lead_origin')?.steps.gaps).toBe('free');
    expect(places.keyFields).toEqual({ total: 4, complete: 0, started: 3 });
    expect(places.rows).toEqual({ needed: 3, complete: 0 });
  });

  it('proposes The grain holds first while it is open (DEC-ED-37), then what Data Hub runs that covers most of what is missing', () => {
    expect(bestNext(weekly, [])).toBe('grainHolds');
    // Even after a probe that misses more is half done, The grain holds stays first.
    expect(bestNext(weekly, [{ probe: 'nullsPerKeyField', fields: ['week_start'] }])).toBe('grainHolds');
    expect(bestNext(weekly, [{ probe: 'grainHolds', fields: ['week_start', 'lead_source'] }])).toBe('nullsPerKeyField');
    const runs: RunCover[] = [
      { probe: 'nullsPerKeyField', fields: ['week_start', 'lead_source', 'lead_count', 'lead_channel'] },
      { probe: 'grainHolds', fields: ['week_start', 'lead_source'] },
      { probe: 'volumeOverTime', fields: ['week_start'] },
      { probe: 'distributionOfNumbers', fields: ['lead_count'] },
    ];
    expect(bestNext(weekly, runs)).not.toBeNull();
    runs.push({ probe: 'dateRange', fields: ['week_start'] }, { probe: 'distributionOfCategories', fields: ['lead_source', 'lead_channel'] });
    expect(bestNext(weekly, runs)).toBe('disguisedNulls');
    runs.push({ probe: 'disguisedNulls', fields: ['week_start', 'lead_source', 'lead_count', 'lead_channel'] });
    // Impossible values runs too (FR-ED-25): on the Key Fields not mapped to an Entity.
    expect(bestNext(weekly, runs)).toBe('impossibleValues');
    runs.push({ probe: 'impossibleValues', fields: ['week_start', 'lead_count', 'lead_channel'] });
    // Relationships hold runs too (FR-ED-26): on the Key Fields mapped to an Entity.
    expect(bestNext(weekly, runs)).toBe('relationshipsHold');
    runs.push({ probe: 'relationshipsHold', fields: ['lead_source'] });
    expect(bestNext(weekly, runs)).toBeNull();
  });
});

describe('the rows of the table, a fact of the EDA (DEC-ED-32)', () => {
  const run = (ranAt: string, results: RunView['results']): RunView => ({ id: ranAt, ranAt, ranBy: { id: '1', name: 'An' }, bytes: 0, fields: [], params: {}, results });
  const probe = (key: 'grainHolds' | 'nullsPerKeyField' | 'volumeOverTime', lastRun: RunView | null) => ({ key, lastRun }) as EdaView['probes'][number];
  const grain = run('2026-11-21T10:00:00Z', [
    { subject: '', data: { rows: 16224, values: 16224, onMoreThanOne: 0, rowsCovered: 0, emptyGrain: 0, buckets: [16224, 0, 0, 0], examples: [] }, reading: 'expected', seen: null },
  ]);
  const nulls = run('2026-11-21T11:00:00Z', [{ subject: 'week_start', data: { rows: 16300, empty: 0, role: 'period' }, reading: 'expected', seen: null }]);

  it('takes them from the last run of The grain holds or of Nulls per Key Field, whichever ran last', () => {
    expect(rowsOf({ probes: [probe('grainHolds', grain)] })).toEqual({ rows: 16224, probe: 'grainHolds', at: '2026-11-21T10:00:00Z' });
    expect(rowsOf({ probes: [probe('grainHolds', grain), probe('nullsPerKeyField', nulls)] })).toEqual({ rows: 16300, probe: 'nullsPerKeyField', at: '2026-11-21T11:00:00Z' });
    expect(rowsOf({ probes: [probe('grainHolds', { ...grain, ranAt: '2026-11-21T12:00:00Z' }), probe('nullsPerKeyField', nulls)] })).toMatchObject({ rows: 16224, probe: 'grainHolds' });
  });

  it('knows none while neither has run', () => {
    expect(rowsOf({ probes: [probe('grainHolds', null), probe('nullsPerKeyField', null)] })).toBeNull();
    expect(rowsOf({ probes: [probe('volumeOverTime', run('2026-11-21T10:00:00Z', []))] })).toBeNull();
  });
});

describe('the reading of who works on the EDA (FR-ED-11)', () => {
  it('is not asked where there is nothing to read: a field always filled, a date up to date', () => {
    expect(asksReading('nullsPerKeyField', { reading: 'expected' })).toBe(false);
    expect(asksReading('dateRange', { reading: 'expected' })).toBe(false);
    expect(asksReading('disguisedNulls', { reading: 'expected' })).toBe(false);
    expect(asksReading('disguisedNulls', { reading: 'judge' })).toBe(true);
    expect(asksReading('dateRange', { reading: 'look' })).toBe(true);
    expect(asksReading('grainHolds', { reading: 'expected' })).toBe(true);
    // A field where no row breaks a rule of Impossible values (FR-ED-25).
    expect(asksReading('impossibleValues', { reading: 'expected' })).toBe(false);
    expect(asksReading('impossibleValues', { reading: 'look' })).toBe(true);
  });
});

describe('the rules of Impossible values (FR-ED-25, DEC-ED-28)', () => {
  const field = (name: string) => {
    const found = weekly.fields.find((one) => one.name === name);
    if (!found) throw new Error(name);
    return found;
  };

  it('fills in not in the future for any date, a Monday too for a period, not negative for what adds up or counts', () => {
    expect(impossibleDefaults(field('week_start'))).toEqual([
      { by: 'dataHub', kind: 'notInFuture' },
      { by: 'dataHub', kind: 'monday' },
    ]);
    expect(impossibleDefaults(field('loaded_at'))).toEqual([{ by: 'dataHub', kind: 'notInFuture' }]);
    expect(impossibleDefaults(field('lead_count'))).toEqual([{ by: 'dataHub', kind: 'notNegative' }]);
    expect(impossibleDefaults(field('unique_applicants'))).toEqual([{ by: 'dataHub', kind: 'notNegative' }]);
  });

  it('fills in nothing else: a text, a number without such a role, a field that is neither', () => {
    expect(impossibleDefaults(field('lead_channel'))).toEqual([]);
    expect(impossibleDefaults({ dataType: 'FLOAT64', role: null })).toEqual([]);
    expect(impossibleDefaults({ dataType: 'BOOL', role: null })).toEqual([]);
  });

  it('gives each kind of field its own rules, and Any value can be true to a text and a field that is neither a date nor a number (DEC-ED-57)', () => {
    expect(ruleKindOf({ dataType: 'TIMESTAMP' })).toBe('date');
    expect(ruleKindOf({ dataType: 'NUMERIC(10, 2)' })).toBe('number');
    expect(ruleKindOf({ dataType: 'STRING' })).toBe('text');
    expect(ruleKindOf({ dataType: 'BOOL' })).toBe('other');
    expect([...new Set(Object.values(RULES_BY_KIND).flat())].toSorted()).toEqual([...RULE_KINDS].toSorted());
    expect(RULES_BY_KIND.text).toEqual(['onlyValues', 'anyValue']);
    expect(RULES_BY_KIND.other).toEqual(['anyValue']);
    expect(Object.entries(RULES_BY_KIND).filter(([, rules]) => rules.includes('anyValue')).map(([kind]) => kind)).toEqual(['text', 'other']);
  });

  it('finds the rule Any value can be true among the rules of a field, with its why (DEC-ED-57)', () => {
    expect(anyValueOf([{ by: 'owner', kind: 'anyValue', why: 'an identifier from the tracker' }])).toEqual({ by: 'owner', kind: 'anyValue', why: 'an identifier from the tracker' });
    expect(anyValueOf([{ by: 'dataHub', kind: 'notNegative' }])).toBeUndefined();
    expect(anyValueOf([])).toBeUndefined();
  });
});

describe('the relationships of Relationships hold (FR-ED-26, DEC-ED-62)', () => {
  it('takes its kind from the side of the Resource and the cardinality recorded', () => {
    expect(relationshipKind(false, false)).toBe('manyToOne');
    expect(relationshipKind(false, true)).toBe('manyToMany');
    expect(relationshipKind(true, false)).toBe('oneToOne');
    expect(relationshipKind(true, true)).toBe('oneToMany');
  });

  it('takes a finding by its shape: a value, a part, a group of a side or a band between two groups (TR-ED-16)', () => {
    expect(parseRelationFinding({ kind: 'value', value: "web'site" })).toEqual({ kind: 'value', value: "web'site" });
    for (const kind of ['tail', 'none', 'twice', 'never', 'unpaired']) expect(parseRelationFinding({ kind })).toEqual({ kind });
    expect(parseRelationFinding({ kind: 'group', side: 'right', from: 2, to: 4 })).toEqual({ kind: 'group', side: 'right', from: 2, to: 4 });
    expect(parseRelationFinding({ kind: 'band', left: { from: 1, to: 1 }, right: { from: 5, to: 12 } })).toEqual({ kind: 'band', left: { from: 1, to: 1 }, right: { from: 5, to: 12 } });
    // The links of the right side of a band are none: the rows whose value finds no row in the list.
    expect(parseRelationFinding({ kind: 'band', left: { from: 1, to: 3 }, right: null })).toEqual({ kind: 'band', left: { from: 1, to: 3 }, right: null });
  });

  it('says what does not fit', () => {
    expect(parseRelationFinding('none')).toBe('The relation of a finding is a JSON object.');
    expect(parseRelationFinding({ kind: 'all' })).toBe('The kind of a relation is value, tail, none, twice, never, unpaired, group or band.');
    expect(parseRelationFinding({ kind: 'none', value: 'x' })).toBe('The none of a relation has nothing more.');
    expect(parseRelationFinding({ kind: 'value', value: 7 })).toBe('The value of a relation is a text of at most 1000 characters.');
    expect(parseRelationFinding({ kind: 'value', value: 'x'.repeat(1001) })).toBe('The value of a relation is a text of at most 1000 characters.');
    expect(parseRelationFinding({ kind: 'value', value: 'x', sql: 'or true' })).toBe('A value of a relation has only its value.');
    expect(parseRelationFinding({ kind: 'group', side: 'middle', from: 1, to: 2 })).toBe('The side of a group is left or right.');
    expect(parseRelationFinding({ kind: 'group', side: 'left', from: 3, to: 2 })).toBe('A group of a relation is { from, to }, whole numbers from 1, from at most to.');
    expect(parseRelationFinding({ kind: 'group', side: 'left', from: 0, to: 2 })).toBe('A group of a relation is { from, to }, whole numbers from 1, from at most to.');
    expect(parseRelationFinding({ kind: 'group', side: 'left', from: 1.5, to: 2 })).toBe('A group of a relation is { from, to }, whole numbers from 1, from at most to.');
    expect(parseRelationFinding({ kind: 'band', left: { from: 1, to: 2 } })).toBe('The right of a band is { from, to }.');
    expect(parseRelationFinding({ kind: 'band', left: { from: 1, to: '2' }, right: null })).toBe('The left of a band is { from, to }, whole numbers from 1, from at most to.');
  });
});

describe('Nulls of edaV2 (DEC-ED-99, DEC-ED-101, DEC-ED-112)', () => {
  /** Credit leads, as edaV2 draws them: an id, a date, texts, numbers and a list no condition compares. */
  const leads: Pick<EdaResource, 'fields'> = {
    fields: [
      { name: 'lead_id', dataType: 'INT64', keyField: true, role: null, grain: true, mapped: false },
      { name: 'created_at', dataType: 'TIMESTAMP', keyField: true, role: 'happenedAt', grain: false, mapped: false },
      { name: 'lead_source', dataType: 'STRING', keyField: true, role: null, grain: false, mapped: true },
      { name: 'is_first_home', dataType: 'BOOL', keyField: true, role: null, grain: false, mapped: false },
      { name: 'asking_price', dataType: 'NUMERIC(12, 2)', keyField: true, role: null, grain: false, mapped: false },
      { name: 'tags', dataType: 'ARRAY<STRING>', keyField: true, role: null, grain: false, mapped: false },
      { name: 'channel', dataType: 'STRING', keyField: false, role: null, grain: false, mapped: false },
    ],
  };

  it('groups by every Key Field a condition compares, the field itself left out, in the order of the Resource Card', () => {
    expect(nullsGroupings(leads, 'asking_price')).toEqual(['lead_id', 'created_at', 'lead_source', 'is_first_home']);
    expect(nullsGroupings(leads, 'channel')).toEqual(['lead_id', 'created_at', 'lead_source', 'is_first_home', 'asking_price']);
  });

  it('cuts a date in forks, a number in bins, and a text, true or false and an id by their values', () => {
    const cut = (name: string) => nullsCutOf(leads.fields.find((one) => one.name === name) ?? leads.fields[0]!);
    expect(['lead_id', 'created_at', 'lead_source', 'is_first_home', 'asking_price'].map(cut)).toEqual(['values', 'forks', 'values', 'values', 'bins']);
  });

  it('keeps per field the Key Fields left out; one marked later is ticked, as it is not left out', () => {
    const params = { leftOut: { asking_price: ['lead_id', 'lead_id', 'is_first_home'], channel: [], other: 'x' } };
    expect(nullsLeftOut(params)).toEqual({ asking_price: ['lead_id', 'is_first_home'] });
    expect(nullsLeftOut({ leftOut: ['lead_id'] })).toEqual({});
    expect(nullsGroupedBy(leads, params, 'asking_price')).toEqual(['created_at', 'lead_source']);
    expect(nullsGroupedBy(leads, {}, 'asking_price')).toEqual(['lead_id', 'created_at', 'lead_source', 'is_first_home']);
  });

  it('tells a result of edaV2 from one made before it', () => {
    expect(isNullsV2({ rows: 10, empty: 2, role: null })).toBe(false);
    expect(isNullsV2({ rows: 10, empty: 2, role: null, by: [], boxes: [], few: { fields: ['lead_id'], rows: [['1'], ['2']] }, issue: false })).toBe(true);
  });
});

describe('Volume over time per step (DEC-ED-120)', () => {
  const base: Omit<VolumeResult, 'unit'> = { periods: [], empty: [], current: null, units: [], today: '2026-12-05', usual: null };

  it('reads a result per day made since 5 Dec 2026 and one per step with its step found as edaV2, a result per week of before DEC-ED-81 never', () => {
    expect(isVolumeV2({ ...base, unit: 'day', numbers: [], strange: [] })).toBe(true);
    expect(isVolumeV2({ ...base, unit: 'week', numbers: [], strange: [], stepFound: { weekday: 1, days: 313, onStep: 313 } })).toBe(true);
    expect(isVolumeV2({ ...base, unit: 'month', numbers: [], strange: [], stepFound: { weekday: null, days: 36, onStep: 36 } })).toBe(true);
    // A result per week of the period of an aggregate, made before DEC-ED-81, has no numbers, no strange cases and no step.
    expect(isVolumeV2({ unit: 'week', periods: [], empty: [], current: null, units: [] })).toBe(false);
    // Even with numbers and strange cases, a result per week without its step found is none.
    expect(isVolumeV2({ ...base, unit: 'week', numbers: [], strange: [] })).toBe(false);
    expect(isVolumeV2({ unit: 'day', periods: [], empty: [], current: null, units: [] })).toBe(false);
  });

  it('starts a week on the weekday given, a Monday unless said, and steps by days, weeks and months', () => {
    expect(stepStart('week', '2026-12-05')).toBe('2026-11-30');
    expect(stepStart('week', '2026-12-05', 4)).toBe('2026-12-03');
    expect(stepStart('week', '2026-12-02', 4)).toBe('2026-11-26');
    expect(stepStart('week', '2026-12-03', 4)).toBe('2026-12-03');
    expect(stepAfter('day', '2026-12-31')).toBe('2027-01-01');
    expect(stepAfter('week', '2026-12-28', 2)).toBe('2027-01-11');
    expect(stepAfter('month', '2026-11-01', 2)).toBe('2027-01-01');
    expect(stepAfter('month', '2026-01-01', -1)).toBe('2025-12-01');
    expect(stepAfter('month', '2024-01-01', 35)).toBe('2026-12-01');
  });

  it('draws and counts a day per 1, 7, 14, 21 or 28 days, a week or a month per 1 to 4 of them', () => {
    expect(volumeBlocksOf('day')).toEqual([1, 7, 14, 21, 28]);
    expect(volumeBlocksOf('week')).toEqual([1, 2, 3, 4]);
    expect(volumeBlocksOf('month')).toEqual([1, 2, 3, 4]);
  });
});
