import { addTexts, setLanguage } from '@datahub/ui/foundations/texts.svelte.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { TEXTS } from '../texts/index.js';
import { fixedLocks, hideAllOf, isKeyField, isRead, lockTitle, lockWord, readersSentence, shownUnder } from './hiddenFields.js';

beforeAll(() => {
  addTexts(TEXTS);
  setLanguage('en');
});

const text = (parts: ReturnType<typeof readersSentence>) => parts.map((part) => ('lens' in part ? `[${part.lens.name}]` : part.text)).join('');

describe('Hidden Fields on Columns (FR-RC-55, DEC-UX-432)', () => {
  it('locks a field the Resource stands on with its reason in a word, and every reason in full on its hover', () => {
    expect(lockWord({ reason: 'partition' })).toBe('Partition');
    expect(lockWord({ reason: 'grain' })).toBe('Grain');
    expect(lockWord({ reason: 'dateField' })).toBe('Date Field');
    expect(lockWord({ reason: 'role', role: 'happenedAt' })).toBe('When it happened');
    expect(lockWord({ reason: 'mapped', identity: 'leadSource.leadSourceId' })).toBe('Mapped');
    expect(lockTitle([{ reason: 'partition' }, { reason: 'grain' }])).toBe('Always visible: partition column, in the Grain');
    expect(lockTitle([{ reason: 'grain' }, { reason: 'mapped', identity: 'leadSource.leadSourceId' }])).toBe('Always visible: in the Grain, mapped to leadSource.leadSourceId');
  });

  it('leaves a Key Field its eye: being one is the one lock that hiding lifts, after asking (FR-RC-58)', () => {
    const key = { locked: [{ reason: 'keyField' as const }] };
    expect(fixedLocks(key)).toEqual([]);
    expect(isKeyField(key)).toBe(true);
    const partitionAndKey = { locked: [{ reason: 'partition' as const }, { reason: 'keyField' as const }] };
    expect(fixedLocks(partitionAndKey)).toEqual([{ reason: 'partition' }]);
    expect(isKeyField({ locked: [] })).toBe(false);
    expect(isKeyField({})).toBe(false);
  });

  it('asks first only when a Lens or a query of a colleague reads the field (FR-RC-60)', () => {
    expect(isRead(null)).toBe(false);
    expect(isRead({ lenses: [], queries: 0 })).toBe(false);
    expect(isRead({ lenses: [], queries: 1 })).toBe(true);
    expect(isRead({ lenses: [{ id: 'l1', name: 'Leads per week, for KBC' }], queries: 0 })).toBe(true);
  });

  it('names what reads it, each Lens a link, as the design writes it', () => {
    expect(text(readersSentence({ lenses: [{ id: 'l1', name: 'Leads per week, for KBC' }], queries: 3 }))).toBe(
      'The Lens [Leads per week, for KBC] and 3 queries of colleagues read it. Hidden, they stop working until you show it again, and their makers get a Message that says so.',
    );
    expect(text(readersSentence({ lenses: [], queries: 1 }))).toBe(
      '1 query of a colleague reads it. Hidden, it stops working until you show it again, and its maker gets a Message that says so.',
    );
    expect(text(readersSentence({ lenses: [{ id: 'l1', name: 'A' }, { id: 'l2', name: 'B' }, { id: 'l3', name: 'C' }], queries: 0 }))).toBe(
      'The Lenses [A], [B] and [C] read it. Hidden, they stop working until you show it again, and their makers get a Message that says so.',
    );
  });

  it('filters All, Visible and Hidden, and Hide all leaves the locked fields and the Key Fields as they are', () => {
    const fields = [
      { name: 'week_start', hidden: null, locked: [{ reason: 'partition' as const }] },
      { name: 'lead_count', hidden: null, locked: [{ reason: 'keyField' as const }] },
      { name: 'lead_week_label', hidden: null, locked: [] },
      { name: 'kbc_batch_id', hidden: { by: 'u1', at: '2026-12-07T10:00:00Z' }, locked: [] },
    ];
    expect(shownUnder(fields, 'all').map((field) => field.name)).toEqual(['week_start', 'lead_count', 'lead_week_label', 'kbc_batch_id']);
    expect(shownUnder(fields, 'visible').map((field) => field.name)).toEqual(['week_start', 'lead_count', 'lead_week_label']);
    expect(shownUnder(fields, 'hidden').map((field) => field.name)).toEqual(['kbc_batch_id']);
    expect(hideAllOf(fields)).toEqual(['lead_week_label']);
  });
});
