import type { Sight } from '@datahub/contracts/clearance';
import type { SourceAsk } from '@datahub/contracts/source-cte';
import { addTexts, setLanguage } from '@datahub/ui/foundations/texts.svelte.js';
import { fireEvent, render, screen } from '@testing-library/svelte';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { Parameter, QueryResource } from '../lib/query.js';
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

/**
 * What a User gets of Credit lead funnel: every field, the personal one as is, or at most masked under a ceiling; a field
 * not cleared for them has no grant.
 */
function sourceOf(capped: boolean, uncleared: string | null = null): ResourceSource {
  const sight: Sight = {
    resource: 'r1',
    fields: FIELDS.map((field) => ({
      field,
      classification: field === 'customer_email' ? 'personal-data' : 'common',
      rules:
        field === uncleared ? [] : field === 'customer_email' && capped ? [grant('credit-leads.sales-be'), ceiling('credit-leads.externals')] : [grant('credit-leads.sales-be')],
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

function show(props: { capped?: boolean; open?: boolean; editable?: boolean; ask?: SourceAsk; uncleared?: string; source?: ResourceSource; parameters?: Parameter[] }) {
  const onform = vi.fn();
  const onrows = vi.fn();
  const onfields = vi.fn();
  const onchange = vi.fn();
  render(SourceLine, {
    ask: props.ask ?? ASK,
    resource: RESOURCE,
    parameters: props.parameters ?? [],
    source: props.source ?? sourceOf(props.capped ?? false, props.uncleared ?? null),
    collection: 'Credit leads',
    open: props.open ?? false,
    editable: props.editable ?? true,
    removable: true,
    lowered: () => undefined,
    ontoggle: vi.fn(),
    onremove: vi.fn(),
    onform,
    onfields,
    onrows,
    onchange,
    onexplain: vi.fn(),
  });
  return { onform, onrows, onfields, onchange };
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

  it('opens every field offered to tick or untick, one not cleared greyed with why, a tick in the most open form (FR-SR-80, DEC-SR-57)', async () => {
    const ask = { ...ASK, fields: [{ field: 'lead_id', form: 'view' as const }, { field: 'customer_email', form: 'masked' as const }] };
    const { onfields } = show({ open: true, ask, uncleared: 'opted_in' });
    await fireEvent.click(screen.getByRole('button', { name: 'The fields of Credit lead funnel: tick or untick' }));
    const items = screen.getAllByRole('menuitemcheckbox');
    expect(items.map((item) => [item.textContent?.trim().split(/\s+/)[0], item.getAttribute('aria-checked')])).toEqual([
      ['lead_id', 'true'],
      ['region', 'false'],
      ['customer_email', 'true'],
      ['opted_in', 'false'],
    ]);
    const greyed = screen.getByRole('menuitemcheckbox', { name: /opted_in/ });
    expect(greyed.getAttribute('aria-disabled')).toBe('true');
    expect(greyed.textContent).toContain('none of your Clearances gives it');
    await fireEvent.click(greyed);
    expect(onfields).not.toHaveBeenCalled();
    // Ticked, a field comes in the order of its Resource; unticked, it is left out.
    await fireEvent.click(screen.getByRole('menuitemcheckbox', { name: /region/ }));
    expect(onfields).toHaveBeenLastCalledWith([
      { field: 'lead_id', form: 'view' },
      { field: 'region', form: 'view' },
      { field: 'customer_email', form: 'masked' },
    ]);
    await fireEvent.click(screen.getByRole('menuitemcheckbox', { name: /lead_id/ }));
    expect(onfields).toHaveBeenLastCalledWith([{ field: 'customer_email', form: 'masked' }]);
  });

  it('leaves a personal field out from the list of its form, but never the last field of the line', async () => {
    const { onfields } = show({ open: true });
    await fireEvent.click(screen.getByRole('button', { name: 'The form of customer_email: as is' }));
    await fireEvent.click(screen.getByRole('menuitem', { name: 'Leave it out' }));
    expect(onfields).toHaveBeenCalledWith([
      { field: 'lead_id', form: 'view' },
      { field: 'region', form: 'view' },
    ]);
  });

  it('keeps the last field of a line', async () => {
    const { onfields } = show({ open: true, ask: { ...ASK, fields: [{ field: 'customer_email', form: 'view' }] } });
    await fireEvent.click(screen.getByRole('button', { name: 'The form of customer_email: as is' }));
    const leave = screen.getByRole('menuitem', { name: 'Leave it out' });
    expect(leave.getAttribute('aria-disabled')).toBe('true');
    expect(leave.getAttribute('title')).toBe('A line reads at least one field.');
    await fireEvent.click(leave);
    expect(onfields).not.toHaveBeenCalled();
  });

  it('offers no ticking to who may not change the query', () => {
    show({ open: true, editable: false });
    expect(screen.queryByRole('button', { name: 'The fields of Credit lead funnel: tick or untick' })).toBeNull();
  });
});

describe('a Filter that compares with a Parameter or a day counted from today (DEC-SR-62, DEC-UX-445)', () => {
  /** Credit lead funnel with the day each lead came in, its partition column. */
  const dated = (): ResourceSource => {
    const source = sourceOf(false);
    return {
      ...source,
      fields: [...source.fields, { name: 'created_at', type: 'TIMESTAMP' }],
      sight: { ...source.sight, fields: [...source.sight.fields, { field: 'created_at', classification: 'common', rules: [grant('credit-leads.sales-be')] }] },
    };
  };
  const recent = { field: 'created_at', operator: 'ge' as const, values: [{ daysAgo: 90 }] };
  const byRegion = { field: 'region', operator: 'eq' as const, values: [{ parameter: 'region' }] };
  const region: Parameter = { name: 'region', kind: 'choice', value: 'Flanders', list: ['Flanders', 'Wallonia'] };

  it('shows the recent partitions a new query starts with, and a Parameter, as tokens without an arrow, removable as any condition', async () => {
    const { onrows } = show({ open: true, ask: { ...ASK, rows: [recent, byRegion] }, source: dated(), parameters: [region] });
    const days = screen.getByRole('img', { name: 'A day counted from today: 90 days ago' });
    expect(days.textContent).toBe('90 days ago');
    expect(days.querySelector('.icon')).toBeTruthy();
    const parameter = screen.getByRole('img', { name: 'The Parameter @region' });
    expect(parameter.textContent).toBe('@region');
    expect(parameter.classList.contains('par')).toBe(true);
    // Shown, not picked here: no list opens from them (DEC-UX-463).
    expect(days.closest('button')).toBeNull();
    expect(parameter.closest('button')).toBeNull();
    // It reads 2 conditions, and runs with the value @region holds now.
    expect(screen.getByText('rows · 3 of 5 fields · filtered on 2')).toBeTruthy();
    expect(screen.queryByText(/no longer a Parameter/)).toBeNull();

    // Removed as any condition: what is left goes out as it came.
    const [, second] = screen.getAllByRole('button', { name: 'Remove this condition' });
    await fireEvent.click(second!);
    await vi.waitFor(() => expect(onrows).toHaveBeenCalledWith([recent]), { timeout: 3000 });
  });

  it('reads them back in words for who may not change the query', () => {
    show({ open: true, editable: false, ask: { ...ASK, rows: [recent, byRegion] }, source: dated(), parameters: [region] });
    expect(document.body.textContent).toContain('90 days ago');
    expect(document.body.textContent).toContain('@region');
  });

  it('says a condition on a Parameter that is no longer there as an error of the line, unfolded (DEC-SR-62)', () => {
    show({ open: false, ask: { ...ASK, rows: [byRegion] }, source: dated(), parameters: [] });
    expect(screen.getByText('region is compared with @region, which is no longer a Parameter of this query.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Fold the line of Credit lead funnel' }).getAttribute('aria-expanded')).toBe('true');
  });
});

describe('the Aggregate of a line, changed where it stands (DEC-UX-453, DEC-SR-58)', () => {
  it('turns the fields into its Group by from the word rows, with a note that the SQL reads them as before', async () => {
    const { onchange } = show({ open: true });
    await fireEvent.click(screen.getByRole('button', { name: 'The Aggregate of Credit lead funnel: rows' }));
    await fireEvent.click(screen.getByRole('menuitemradio', { name: /^totals/ }));
    expect(onchange).toHaveBeenCalledWith({ ...ASK, totals: { groupBy: [{ field: 'lead_id' }, { field: 'region' }, { field: 'customer_email' }], measures: [] } });
  });

  it('shows totals of rows the User reads: every group, Measures none yet, and the way back to rows', async () => {
    const ask = { ...ASK, totals: { groupBy: [{ field: 'lead_id' }, { field: 'region' }, { field: 'customer_email' }], measures: [] } };
    const { onchange } = show({ open: true, ask });
    expect(screen.getByText('grouped by 3 · filtered on 1')).toBeTruthy();
    expect(screen.getByText('every group, whatever its size, as you read its rows')).toBeTruthy();
    expect(screen.getByText('none yet')).toBeTruthy();
    expect(document.body.textContent).toContain('Your 3 fields became its Group by, so the SQL below reads them as before; back to rows, they are its fields again.');
    // A personal field it groups by keeps its form.
    expect(screen.getByRole('button', { name: 'The form of customer_email: as is' })).toBeTruthy();
    await fireEvent.click(screen.getByRole('button', { name: 'Group by another field' }));
    await fireEvent.click(screen.getByRole('menuitemcheckbox', { name: /opted_in/ }));
    expect(onchange).toHaveBeenLastCalledWith({ ...ask, totals: { ...ask.totals, groupBy: [...ask.totals.groupBy, { field: 'opted_in' }] } });
    await fireEvent.click(screen.getByRole('button', { name: 'The Aggregate of Credit lead funnel: totals' }));
    await fireEvent.click(screen.getByRole('menuitemradio', { name: /^rows/ }));
    expect(onchange).toHaveBeenLastCalledWith(ASK);
  });

  // Sofie sees Credit lead funnel only in totals, through the line of Marketing, which lists created_at to group by.
  const SOFIE_FIELDS = ['lead_id', 'region', 'channel', 'created_at', 'customer_email', 'requested_amount'];
  const TYPES: Record<string, string> = { created_at: 'TIMESTAMP', requested_amount: 'NUMERIC' };
  const sofie: ResourceSource = {
    ...sourceOf(false),
    fields: SOFIE_FIELDS.map((name) => ({ name, type: TYPES[name] ?? 'STRING' })),
    sight: {
      resource: 'r1',
      fields: SOFIE_FIELDS.map((field) => ({
        field,
        classification: field === 'customer_email' ? 'personal-data' : 'common',
        rules: [{ kind: 'ceiling' as const, rows: [], form: 'totals' as const, by: 'credit-leads.marketing' }],
      })),
      totals: [
        {
          rows: [],
          k: 5,
          groupBy: ['region', 'channel', 'created_at'],
          measures: [
            { field: 'customer_email', measure: 'countDistinct' },
            { field: 'requested_amount', measure: 'sum' },
            { field: 'requested_amount', measure: 'average' },
          ],
          filterOn: ['region', 'channel', 'created_at'],
          by: 'credit-leads.marketing',
        },
      ],
    },
  };
  const SOFIE_ASK: SourceAsk = {
    name: 'credit_lead_funnel',
    resource: 'r1',
    rows: [],
    fields: [{ field: 'region', form: 'view' }],
    totals: {
      groupBy: [{ field: 'region' }, { field: 'created_at', per: 'week', as: 'week' }],
      measures: [
        { measure: 'countRows', as: 'leads' },
        { field: 'customer_email', measure: 'countDistinct', as: 'people' },
      ],
    },
  };

  it('greys rows for a User who sees it only in totals, and says the smallest group', async () => {
    show({ open: true, ask: SOFIE_ASK, source: sofie });
    expect(screen.getByText('Totals · smallest group 5')).toBeTruthy();
    await fireEvent.click(screen.getByRole('button', { name: 'The Aggregate of Credit lead funnel: totals' }));
    const rows = screen.getByRole('menuitemradio', { name: /^rows/ });
    expect(rows.getAttribute('aria-disabled')).toBe('true');
    expect(rows.textContent).toContain('only totals for you, through credit-leads.marketing');
  });

  it('offers the fields her line lets her group by, a date per day, week or month, none greyed (DEC-UX-457)', async () => {
    const { onchange } = show({ open: true, ask: SOFIE_ASK, source: sofie });
    expect(screen.getByRole('button', { name: 'The period of created_at: per week' })).toBeTruthy();
    expect(screen.getByText('as week')).toBeTruthy();
    await fireEvent.click(screen.getByRole('button', { name: 'Group by: the fields your line in totals lets you group by' }));
    expect(screen.getAllByRole('menuitemcheckbox').map((item) => item.textContent?.trim().split(/\s+/)[0])).toEqual(['region', 'channel', 'created_at']);
    const periods = screen.getAllByRole('radio').filter((one) => /^per /.test(one.textContent ?? ''));
    expect(periods.map((one) => [one.textContent, (one as HTMLButtonElement).disabled])).toEqual([
      ['per day', false],
      ['per week', false],
      ['per month', false],
    ]);
    expect(document.body.textContent).not.toContain('finer');
    expect(document.body.textContent).toContain('its line lets you group by these three. Anything else is not possible.');
    await fireEvent.click(screen.getByRole('radio', { name: 'per day' }));
    expect(onchange).toHaveBeenLastCalledWith({ ...SOFIE_ASK, totals: { ...SOFIE_ASK.totals, groupBy: [{ field: 'region' }, { field: 'created_at', per: 'day', as: 'day' }] } });
    // The period ticked again groups the date as it is.
    await fireEvent.click(screen.getByRole('radio', { name: 'per week' }));
    expect(onchange).toHaveBeenLastCalledWith({ ...SOFIE_ASK, totals: { ...SOFIE_ASK.totals, groupBy: [{ field: 'region' }, { field: 'created_at' }] } });
  });

  it('picks a measure her line allows, named after the measure and its field', async () => {
    const { onchange } = show({ open: true, ask: SOFIE_ASK, source: sofie });
    await fireEvent.click(screen.getByRole('button', { name: 'Measures: pick a field and how to count it, or count rows' }));
    expect(screen.getByRole('menuitem', { name: /count rows/ }).textContent).toContain('in use, as leads');
    expect(screen.getByRole('menuitem', { name: /customer_email/ }).textContent).toContain('count distinct · in use, as people');
    await fireEvent.click(screen.getByRole('menuitem', { name: /requested_amount/ }));
    const name = screen.getByRole('textbox', { name: 'Its name in the SQL' }) as HTMLInputElement;
    expect(name.value).toBe('sum_requested_amount');
    expect((screen.getByRole('radio', { name: 'count' }) as HTMLButtonElement).disabled).toBe(true);
    await fireEvent.click(screen.getByRole('radio', { name: 'average' }));
    expect(name.value).toBe('average_requested_amount');
    await fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(onchange).toHaveBeenLastCalledWith({
      ...SOFIE_ASK,
      totals: { ...SOFIE_ASK.totals, measures: [...(SOFIE_ASK.totals?.measures ?? []), { field: 'requested_amount', measure: 'average', as: 'average_requested_amount' }] },
    });
  });

  it('takes a measure out', async () => {
    const { onchange } = show({ open: true, ask: SOFIE_ASK, source: sofie });
    await fireEvent.click(screen.getByRole('button', { name: 'Take people out of Measures' }));
    expect(onchange).toHaveBeenLastCalledWith({ ...SOFIE_ASK, totals: { ...SOFIE_ASK.totals, measures: [{ measure: 'countRows', as: 'leads' }] } });
  });

  it('changes nothing for who may not change the query', () => {
    show({ open: true, ask: SOFIE_ASK, source: sofie, editable: false });
    expect(screen.queryByRole('button', { name: /The Aggregate of/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Measures: pick/ })).toBeNull();
    expect(document.body.textContent).toContain('count distinct');
    expect(document.body.textContent).toContain('per week');
  });
});
