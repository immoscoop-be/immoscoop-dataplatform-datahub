import type { Sight } from '@datahub/contracts/clearance';
import type { SourceAsk } from '@datahub/contracts/source-cte';
import { addTexts, setLanguage } from '@datahub/ui/foundations/texts.svelte.js';
import { fireEvent, render, screen } from '@testing-library/svelte';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { QueryResource } from '../lib/query.js';
import type { ResourceSource } from '../lib/sources.js';
import { TEXTS } from '../texts/index.js';
import SourceLine from './SourceLine.svelte';

beforeAll(() => {
  addTexts(TEXTS);
  setLanguage('en');
});

const FIELDS = ['lead_id', 'region', 'customer_email', 'opted_in'];
const grant = (by: string) => ({ kind: 'grant' as const, rows: [], form: 'view' as const, by });
const ceiling = (by: string) => ({ kind: 'ceiling' as const, rows: [], form: 'masked' as const, by });

/** What a User gets of Credit lead funnel: every field, the personal one as is, or at most masked under a ceiling. */
function sourceOf(capped: boolean): ResourceSource {
  const sight: Sight = {
    resource: 'r1',
    fields: FIELDS.map((field) => ({
      field,
      classification: field === 'customer_email' ? 'personal-data' : 'common',
      rules: field === 'customer_email' && capped ? [grant('credit-leads.sales-be'), ceiling('credit-leads.externals')] : [grant('credit-leads.sales-be')],
    })),
    totals: [],
  };
  return {
    resource: 'r1',
    key: 'credit_lead_funnel',
    fullName: 'project.dataset.credit_lead_funnel',
    collectionId: 'c1',
    started: true,
    fields: FIELDS.map((name) => ({ name, type: name === 'opted_in' ? 'BOOL' : 'STRING' })),
    sight,
    hidden: [],
    classifications: [
      { name: 'common', mask: 'everything', hash: 'own', personal: false },
      { name: 'personal-data', mask: 'firstLetterAndDomain', hash: 'own', personal: true },
    ],
  };
}

const ASK: SourceAsk = {
  name: 'credit_lead_funnel',
  resource: 'r1',
  rows: [{ field: 'region', operator: 'eq', values: ['Flanders'] }],
  fields: [
    { field: 'lead_id', form: 'view' },
    { field: 'region', form: 'view' },
    { field: 'customer_email', form: 'view' },
  ],
};
const RESOURCE = { visible: true, id: 'r1', displayName: 'Credit lead funnel', collectionId: 'c1', level: 4 } as QueryResource;

function show(props: { capped?: boolean; open?: boolean; editable?: boolean }) {
  const onform = vi.fn();
  const onrows = vi.fn();
  render(SourceLine, {
    ask: ASK,
    resource: RESOURCE,
    source: sourceOf(props.capped ?? false),
    collection: 'Credit leads',
    open: props.open ?? false,
    editable: props.editable ?? true,
    removable: true,
    lowered: () => undefined,
    ontoggle: vi.fn(),
    onremove: vi.fn(),
    onform,
    onrows,
    onexplain: vi.fn(),
  });
  return { onform, onrows };
}

describe('the line of a Resource at the top of the SQL (DEC-UX-443)', () => {
  it('says folded what it reads in quiet words, with a tag for its personal field in the form it asks', () => {
    show({});
    expect(screen.getByText('Credit lead funnel')).toBeTruthy();
    expect(screen.getByText('credit_lead_funnel')).toBeTruthy();
    expect(screen.getByText('rows · 3 of 4 fields · filtered on 1')).toBeTruthy();
    expect(screen.getByText('customer_email as is')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Unfold the line of Credit lead funnel' }).getAttribute('aria-expanded')).toBe('false');
    // Folded, nothing of its Fields, Filter or Aggregate.
    expect(screen.queryByText('Fields')).toBeNull();
  });

  it('unfolded, gives its fields as words and the form of a personal one as a list, the most open the User may see first (DEC-UX-444)', async () => {
    const { onform } = show({ open: true });
    expect(screen.getByText('Fields')).toBeTruthy();
    expect(screen.getByText('every row, each field in its form')).toBeTruthy();
    await fireEvent.click(screen.getByRole('button', { name: 'The form of customer_email: as is' }));
    const menu = screen.getByRole('menu', { name: 'The form of customer_email' });
    expect(menu.textContent).toContain('the most open you may see');
    expect(menu.textContent).toContain('j••@example.com');
    expect(menu.textContent).toContain('As is reaches you through credit-leads.sales-be.');
    await fireEvent.click(screen.getByRole('menuitemradio', { name: /masked/ }));
    expect(onform).toHaveBeenCalledWith('customer_email', 'masked');
  });

  it('marks a personal field asked above what the User gets now, and greys the forms above it (DEC-UX-447)', async () => {
    const { onform } = show({ capped: true, open: true });
    expect(screen.getByText('customer_email: masked for you')).toBeTruthy();
    await fireEvent.click(screen.getByRole('button', { name: 'The form of customer_email: as is' }));
    const above = screen.getByRole('menuitemradio', { name: /as is/ });
    expect(above.getAttribute('aria-disabled')).toBe('true');
    await fireEvent.click(above);
    expect(onform).not.toHaveBeenCalled();
    expect(screen.getByRole('menuitemradio', { name: /masked/ }).textContent).toContain('the most open you may see');
  });

  it('shows its Filter read only to who may not change the query', () => {
    show({ open: true, editable: false });
    expect(screen.queryByRole('button', { name: 'The form of customer_email: as is' })).toBeNull();
    expect(document.body.textContent).toContain('Flanders');
  });
});
