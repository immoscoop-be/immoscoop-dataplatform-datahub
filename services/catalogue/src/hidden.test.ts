import { describe, expect, it } from 'vitest';
import { forColleague, logShown, markNote } from './hidden.js';
import type { ResourceDetail } from './resources.js';

const field = (name: string, hidden: boolean) => ({
  name,
  position: 1,
  dataType: 'STRING',
  description: '',
  businessDescription: '',
  hidden: hidden ? { by: 'An', at: '2026-12-07T09:00:00.000Z' } : null,
  locked: name === 'offer_id' ? [{ reason: 'keyField' as const }] : [],
});

const note = (code: string, about: string[], conditions: { field: string }[] = []) => ({ code, about, conditions }) as unknown as ResourceDetail['card']['notes'][number];

const detail = {
  fields: [field('offer_id', false), field('price', false), field('seller_phone', true)],
  visibleFields: 2,
  hasHiddenFields: true,
  details: { clusterBy: ['seller_phone', 'price'] },
  card: { keyFields: ['offer_id', 'seller_phone'], notes: [markNote(note('GAP-1', ['seller_phone']), new Set(['seller_phone'])), note('GAP-2', ['price'])] },
  changes: [{ field: 'seller_phone' }, { field: 'price' }],
  descriptionChanges: [{ field: null }, { field: 'seller_phone' }],
  reports: [{ field: 'seller_phone' }, { field: null }],
} as unknown as ResourceDetail;

describe('the Resource as a colleague reads it (FR-RC-56, TR-SR-52)', () => {
  it('leaves out its Hidden Fields and whatever names one, and says nothing of hidden or locked', () => {
    const seen = forColleague(detail);
    expect(seen.fields.map((one) => [one.name, one.hidden, one.locked])).toEqual([
      ['offer_id', null, []],
      ['price', null, []],
    ]);
    expect(seen.details.clusterBy).toEqual(['price']);
    expect(seen.card.keyFields).toEqual(['offer_id']);
    expect(seen.card.notes.map((one) => one.code)).toEqual(['GAP-2']);
    expect(seen.changes).toEqual([{ field: 'price' }]);
    expect(seen.descriptionChanges).toEqual([{ field: null }]);
    expect(seen.reports).toEqual([{ field: null }]);
    // query still learns that it reads the Resource through its visible fields (TR-SR-53).
    expect(seen).toMatchObject({ visibleFields: 2, hasHiddenFields: true });
  });

  it('marks a Note that names a Hidden Field, in what it is about or in a condition (EC-RC-03)', () => {
    const hidden = new Set(['seller_phone']);
    expect(markNote(note('GAP-3', [], [{ field: 'seller_phone' }]), hidden).hiddenField).toBe(true);
    expect(markNote(note('GAP-4', ['price']), hidden).hiddenField).toBeUndefined();
  });

  it('leaves out a Log Entry that names a Hidden Field, alone or in a list, or a Note that names one', () => {
    const hidden = new Set(['seller_phone']);
    const notes = new Set(['GAP-1']);
    expect(logShown({ field: 'seller_phone' }, hidden, notes)).toBe(false);
    expect(logShown({ fields: 'price, seller_phone' }, hidden, notes)).toBe(false);
    expect(logShown({ code: 'GAP-1' }, hidden, notes)).toBe(false);
    expect(logShown({ field: 'price', fields: '2', code: 'GAP-2' }, hidden, notes)).toBe(true);
  });
});
