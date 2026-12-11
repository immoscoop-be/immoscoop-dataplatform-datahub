import { addTexts, setLanguage } from '@datahub/ui/foundations/texts.svelte.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { TEXTS } from '../texts/index.js';
import { brokenText, clearanceShort, hiddenMissing, missingText } from './broken.js';

beforeAll(() => {
  addTexts(TEXTS);
  setLanguage('en');
});

describe('a Broken query or Lens that reads a Hidden Field (TR-SR-54)', () => {
  const hidden = { kind: 'column' as const, name: 'channel', since: '2026-12-07T09:00:00.000Z', hidden: { by: 'Sales', at: '2026-12-06T15:30:00.000Z' } };

  it('names the field, who hid it and the day, rather than a column that is gone', () => {
    expect(hiddenMissing(hidden)).toEqual({ name: 'channel', by: 'Sales', at: '2026-12-06' });
    expect(brokenText(hidden)).toBe('Broken: channel is hidden from colleagues');
  });

  it('says Data Hub hid a field that arrived hidden', () => {
    expect(hiddenMissing({ ...hidden, hidden: { by: null, at: '2026-12-01T06:00:00.000Z' } })).toEqual({ name: 'channel', by: 'Data Hub', at: '2026-12-01' });
  });

  it('leaves a column or table that is gone as it was', () => {
    const gone = { kind: 'column' as const, name: 'channel', since: '2026-12-07T09:00:00.000Z' };
    expect(hiddenMissing(gone)).toBeNull();
    expect(hiddenMissing(null)).toBeNull();
    expect(missingText(gone)).toBe('the column channel');
    expect(brokenText(gone)).toBe('Broken: the column channel no longer exists');
  });
});

describe('a query Broken for whoever runs it alone (FR-SR-83)', () => {
  it('names the field, what its Source CTE asks and the form they get now, never the Clearance', () => {
    const short = {
      kind: 'column' as const,
      name: 'lead_source',
      since: '2026-12-11T09:00:00.000Z',
      clearance: { resource: { id: 'r1', displayName: 'Weekly lead volume' }, source: 'weekly_lead_volume', asked: 'view' as const, gets: 'masked' as const },
    };
    expect(clearanceShort(short)).toBe('It asks lead_source of Weekly lead volume (view), and you now get: masked. Ask that in its Source CTE and it runs for you; for colleagues who get what it asks, it runs as it is.');
    expect(clearanceShort({ ...short, clearance: undefined })).toBeNull();
    expect(clearanceShort(null)).toBeNull();
  });
});
