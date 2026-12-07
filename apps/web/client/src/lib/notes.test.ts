import { describe, expect, it } from 'vitest';
import type { ResourceDetail } from './catalogue.js';
import { filterFieldsOf, originPath } from './notes.js';

describe('the fields and places of Notes in the web app', () => {
  it('gives the Row filter every field with its type, its Business Description before its description from dbt, and its Date Field', () => {
    const resource = {
      fields: [
        { name: 'week_start', position: 1, dataType: 'DATE', description: 'Monday of the week', businessDescription: '' },
        { name: 'lead_source', position: 2, dataType: 'STRING', description: 'Where the lead came from', businessDescription: 'The website, the app or a partner.' },
        { name: 'tags', position: 3, dataType: null, description: '', businessDescription: '' },
      ],
      card: { dateField: 'week_start' },
      details: { modelType: null, typeFields: [] },
    } as unknown as Pick<ResourceDetail, 'fields' | 'card' | 'details'>;
    expect(filterFieldsOf(resource)).toEqual([
      { name: 'week_start', type: 'DATE', description: 'Monday of the week', dateField: true },
      { name: 'lead_source', type: 'STRING', description: 'The website, the app or a partner.' },
      { name: 'tags', type: '' },
    ]);
  });

  it('opens the result of the EDA a Note came from: its cell, or the tab EDA for the table as a whole', () => {
    expect(originPath('r2', { kind: 'eda', probe: 'nullsPerKeyField', field: 'lead source', run: null })).toBe('/resources/r2/eda/nullsPerKeyField/lead%20source');
    expect(originPath('r2', { kind: 'eda', probe: 'grainHolds', field: null, run: null })).toBe('/resources/r2/eda');
  });
});
