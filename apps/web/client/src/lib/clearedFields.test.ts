import { describe, expect, it } from 'vitest';
import type { Field, FieldGets } from './catalogue.js';
import { formCounts, maskExample } from './clearedFields.js';

const field = (name: string, gets?: FieldGets): Field => ({ name, position: null, dataType: 'STRING', description: '', businessDescription: '', ...(gets ? { gets } : {}) });
const AS_IS: FieldGets = { form: 'view', personal: false, mask: null };

describe('the fields a colleague gets, by form (FR-PL-33)', () => {
  it('counts them as is, masked and hashed, leaving out a form none comes in', () => {
    const fields = [field('lead_id', AS_IS), field('region', AS_IS), field('customer_email', { form: 'masked', personal: true, mask: 'firstLetterAndDomain' }), field('customer_phone', { form: 'hashed', personal: true, mask: null })];
    expect(formCounts(fields)).toEqual([
      { form: 'view', count: 2 },
      { form: 'masked', count: 1 },
      { form: 'hashed', count: 1 },
    ]);
    expect(formCounts([field('lead_id', AS_IS)])).toEqual([{ form: 'view', count: 1 }]);
    expect(formCounts([field('lead_id')])).toEqual([]);
  });

  it('shows how a masked value looks, as its Classification masks it', () => {
    expect(maskExample({ form: 'masked', personal: true, mask: 'firstLetterAndDomain' })).toBe('j••@example.com');
    expect(maskExample({ form: 'masked', personal: true, mask: null })).toBe('••••');
    expect(maskExample({ form: 'hashed', personal: true, mask: null })).toBeNull();
    expect(maskExample(AS_IS)).toBeNull();
  });
});
