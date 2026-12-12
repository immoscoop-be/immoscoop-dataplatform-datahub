import { addTexts, setLanguage } from '@datahub/ui/foundations/texts.svelte.js';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Field, FieldGets } from './catalogue.js';
import { formCounts, maskExample, rowsLines, type TipPart } from './clearedFields.js';
import { TEXTS } from '../texts/index.js';

beforeAll(() => {
  addTexts(TEXTS);
  setLanguage('en');
});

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
    expect(formCounts([field('lead_id', AS_IS), field('customer_phone', { form: 'rows', personal: true, mask: null }), field('region', { form: 'totals', personal: false, mask: null })])).toEqual([
      { form: 'view', count: 1 },
      { form: 'rows', count: 1 },
      { form: 'totals', count: 1 },
    ]);
    expect(formCounts([field('lead_id')])).toEqual([]);
  });

  it('shows how a masked value looks, as its Classification masks it', () => {
    expect(maskExample({ form: 'masked', personal: true, mask: 'firstLetterAndDomain' })).toBe('j••@example.com');
    expect(maskExample({ form: 'masked', personal: true, mask: null })).toBe('••••');
    expect(maskExample({ form: 'hashed', personal: true, mask: null })).toBeNull();
    expect(maskExample(AS_IS)).toBeNull();
  });
});

const said = (parts: TipPart[]) => parts.map((part) => ('clearance' in part ? `[${part.clearance}]` : 'name' in part ? `\`${part.name}\`` : 'strong' in part ? part.strong : 'symbol' in part ? part.symbol : part.text)).join('');
const FIELDS = [
  { name: 'region', type: 'STRING' },
  { name: 'customer_phone', type: 'STRING' },
];
const FLANDERS = [{ field: 'region', operator: 'eq' as const, values: ['Flanders'] }];

describe('which rows give a field which form, on its hover (DEC-UX-465)', () => {
  it('says each part of the rows in words, with its form and its Clearance, and how a masked value looks', () => {
    const gets: FieldGets = {
      form: 'rows',
      personal: true,
      mask: 'lastTwo',
      rows: [
        { on: FLANDERS, form: 'masked', by: 'credit-leads.externals' },
        { on: 'other', form: 'none', by: null },
      ],
    };
    expect(rowsLines(gets, FIELDS).map((line) => [line.form, said(line.parts), line.example])).toEqual([
      ['masked', 'Masked on the rows where `region` is `Flanders`, through [credit-leads.externals]', '••12'],
      ['none', 'Not on every other row', null],
    ]);
  });

  it('names rows it may not name as some rows, and a block that decides as its Clearance', () => {
    const gets: FieldGets = {
      form: 'rows',
      personal: false,
      mask: null,
      rows: [
        { on: 'some', form: 'view', by: 'credit-leads.sales-be' },
        { on: 'other', form: 'none', by: 'credit-leads.company' },
      ],
    };
    expect(rowsLines(gets, FIELDS).map((line) => said(line.parts))).toEqual(['As is on some rows, through [credit-leads.sales-be]', 'Not on every other row, through [credit-leads.company]']);
  });

  it('says a field in totals as Test does, line by line', () => {
    const gets: FieldGets = { form: 'totals', personal: false, mask: null, rows: [{ on: [], form: 'totals', by: 'credit-leads.marketing', k: 5 }] };
    expect(rowsLines(gets, FIELDS).map((line) => [line.form, said(line.parts)])).toEqual([['totals', 'Only in totals of at least 5 rows, through [credit-leads.marketing]']]);
  });
});
