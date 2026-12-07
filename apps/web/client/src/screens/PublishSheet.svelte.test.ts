import { addTexts, setLanguage } from '@datahub/ui/foundations/texts.svelte.js';
import { fireEvent, render, screen } from '@testing-library/svelte';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { Collection, Field, ResourceDetail } from '../lib/catalogue.js';
import { TEXTS } from '../texts/index.js';
import PublishSheet from './PublishSheet.svelte';

beforeAll(() => {
  addTexts(TEXTS);
  setLanguage('en');
});

const HIDDEN = { by: 'u-owner', at: '2026-12-07T10:00:00Z' };
const field = (name: string, more: Partial<Field> = {}): Field => ({ name, position: 0, dataType: 'STRING', description: `${name} from dbt`, businessDescription: '', hidden: null, locked: [], ...more });

function weekly(canHideFields: boolean): ResourceDetail {
  return {
    id: 'r-weekly',
    displayName: 'Weekly lead volume',
    description: 'One row per week and lead source.',
    level: 2,
    fields: [field('week_start'), field('lead_source'), field('lead_count'), field('is_partner_feed', { hidden: HIDDEN }), field('_loaded_at', { hidden: { by: null, at: HIDDEN.at } })],
    details: { partition: null, clusterBy: [], partitionFilter: 'none', grain: [], grainSentence: '', modelType: null, origins: {}, release: null, mappings: [] },
    card: { businessDescription: 'The credit leads we send to KBC each week.', intendedUse: '', pitfalls: '', notes: [], reliableSince: null, dateField: null, keyFields: ['week_start', 'lead_count'] },
    canHideFields,
  } as unknown as ResourceDetail;
}

const CREDIT = { id: 'c-credit', name: 'Credit leads', visibility: 'public', ownerUnit: { id: 'g-credit', name: 'the credit team' } } as unknown as Collection;

function publish(canHideFields: boolean) {
  const onfields = vi.fn();
  render(PublishSheet, { resource: weekly(canHideFields), collection: CREDIT, onpublish: async () => true, onfields, onpart: () => {}, onclose: () => {} });
  return onfields;
}

describe('the publication says which fields colleagues see (FR-RC-63, DEC-UX-432)', () => {
  it('counts them under Who will see it, names the Hidden Fields with Choose on Columns, and reads back the visible fields', async () => {
    const onfields = publish(true);
    const line = screen.getByText('Visible to colleagues: 3 of 5 fields.').closest('p') as HTMLElement;
    expect(line.textContent?.replace(/\s+/g, ' ').trim()).toBe(
      'Visible to colleagues: 3 of 5 fields. The Key Fields, the fields it stands on and the fields you showed. Hidden: is_partner_feed, _loaded_at. Choose on Columns',
    );
    await fireEvent.click(screen.getByRole('button', { name: 'Choose on Columns' }));
    expect(onfields).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'And the 3 fields colleagues see, each with a description' })).toBeTruthy();
  });

  it('says nothing of it to who may not hide fields', () => {
    publish(false);
    expect(screen.queryByText(/Visible to colleagues/)).toBeNull();
    expect(screen.getByRole('button', { name: 'And its 5 fields, 5 of them with a description' })).toBeTruthy();
  });
});
