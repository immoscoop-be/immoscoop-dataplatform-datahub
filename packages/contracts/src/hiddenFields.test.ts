import { describe, expect, it } from 'vitest';
import { hideable, lockedFields, parseHiddenFieldsChange } from './hiddenFields.js';

describe('Hidden Fields (DEC-RC-47, TR-SR-52)', () => {
  const facts = {
    partition: 'week_start',
    grain: ['week_start', 'lead_source'],
    dateField: 'week_start',
    typeFields: [{ field: 'lead_count', role: 'addsUp' as const }],
    mappings: [{ field: 'lead_source', identity: 'lead.source' }],
    keyFields: ['lead_count', 'channel'],
  };

  it('locks every field the Resource stands on, with each of its reasons, and its Key Fields', () => {
    const locks = lockedFields(facts);
    expect(locks.get('week_start')).toEqual([{ reason: 'partition' }, { reason: 'grain' }, { reason: 'dateField' }]);
    expect(locks.get('lead_source')).toEqual([{ reason: 'grain' }, { reason: 'mapped', identity: 'lead.source' }]);
    expect(locks.get('lead_count')).toEqual([{ reason: 'role', role: 'addsUp' }, { reason: 'keyField' }]);
    expect(locks.get('channel')).toEqual([{ reason: 'keyField' }]);
    expect(locks.has('language')).toBe(false);
  });

  it('lets a Key Field be hidden only when the Key Fields drop it, and nothing the Resource stands on', () => {
    const locks = lockedFields(facts);
    expect(hideable(locks.get('language'))).toBe(true);
    expect(hideable(locks.get('channel'))).toBe(false);
    expect(hideable(locks.get('channel'), true)).toBe(true);
    expect(hideable(locks.get('lead_count'), true)).toBe(false);
  });

  it('reads a change as two lists of names, and says what is wrong with one', () => {
    expect(parseHiddenFieldsChange({ hide: ['a', 'a'], show: ['b'] })).toEqual({ hide: ['a'], show: ['b'] });
    expect(parseHiddenFieldsChange({ hide: ['a'], dropKeyFields: true })).toEqual({ hide: ['a'], show: [], dropKeyFields: true });
    expect(parseHiddenFieldsChange({})).toMatch(/at least one/);
    expect(parseHiddenFieldsChange({ hide: ['a'], show: ['a'] })).toMatch(/at once/);
    expect(parseHiddenFieldsChange({ hide: 'a' })).toMatch(/list/);
    expect(parseHiddenFieldsChange({ hide: ['a'], other: 1 })).toMatch(/not part/);
  });
});
