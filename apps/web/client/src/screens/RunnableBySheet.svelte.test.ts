import { addTexts, setLanguage } from '@datahub/ui/foundations/texts.svelte.js';
import { fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { Lowering, RunnableBy } from '../lib/query.js';
import { formSaid } from '../lib/sources.js';
import { TEXTS } from '../texts/index.js';
import RunnableBySheet from './RunnableBySheet.svelte';

beforeAll(() => {
  addTexts(TEXTS);
  setLanguage('en');
});

const FUNNEL = { id: 'r-funnel', displayName: 'Credit lead funnel' };
const GROUPS = [
  { id: 'g-sales', name: 'Sales BE', memberCount: 4 },
  { id: 'g-marketing', name: 'Marketing', memberCount: 2 },
];
const short = (gets: 'masked' | 'none') => ({ source: 'credit_lead_funnel', resource: FUNNEL, reason: 'field' as const, field: 'customer_email', asked: 'view' as const, gets });
const LOWERING: Lowering = { source: 'credit_lead_funnel', resource: FUNNEL, field: 'customer_email', form: 'masked' };
const SALES: RunnableBy = {
  group: { id: 'g-sales', name: 'Sales BE' },
  members: 4,
  can: ['Piet', 'person.one@example.com'],
  cannot: [
    { name: 'Kim', shortfalls: [short('masked')] },
    { name: 'Jonas', shortfalls: [short('masked')] },
  ],
  lowering: [LOWERING],
};
const LOWERED: RunnableBy = { ...SALES, can: ['Piet', 'person.one@example.com', 'Kim', 'Jonas'], cannot: [], lowering: null };

describe('Runnable by (FR-SR-84, DEC-UX-446)', () => {
  it('works out who of a Group of the User can run the query, who cannot with the field and the form they get, and lowers it for all', async () => {
    let lowered = false;
    const load = vi.fn(async () => ({ kind: 'runnable' as const, runnable: lowered ? LOWERED : SALES }));
    const lower = vi.fn(async (_: Lowering) => (lowered = true));
    render(RunnableBySheet, { groups: async () => GROUPS, load, lower, said: () => '', form: formSaid, onclose: vi.fn() });
    expect(await screen.findByText('2 of 4 members can run it.')).toBeTruthy();
    expect(load).toHaveBeenCalledWith('g-sales');
    expect(screen.getByText('2 cannot: their Clearances give less than its lines ask.')).toBeTruthy();
    const people = [...document.querySelectorAll('.person')].map((row) => row.textContent?.replace(/\s+/g, ' ').trim());
    expect(people).toEqual(['K Kim customer_email at most masked', 'J Jonas customer_email at most masked']);
    // Never the Clearance that holds them back: only the field and the form.
    expect(document.body.textContent).not.toMatch(/credit-leads\.|through/);
    expect(document.querySelector('.fix')?.textContent).toContain('Lower customer_email to masked, in the line of Credit lead funnel, and all 4 can. You too get it masked in this query.');

    await fireEvent.click(screen.getByRole('button', { name: 'Lower it to masked' }));
    expect(lower).toHaveBeenCalledWith(LOWERING);
    expect(await screen.findByText('4 of 4 members can run it.')).toBeTruthy();
    expect(document.querySelector('.verdict')?.textContent).toContain('With customer_email masked, every member of Sales BE gets what its lines ask.');
    await fireEvent.click(screen.getByRole('button', { name: 'The 4 who can' }));
    expect([...document.querySelectorAll('.person.can .name')].map((one) => one.textContent)).toEqual(['Piet', 'person.one@example.com', 'Kim', 'Jonas']);
    expect(screen.getByText('Also for a Lens made from it: whoever cannot run the query, cannot run the Lens.')).toBeTruthy();
  });

  it('offers no lowering for a query the User does not write, nor when lowering does not let them all run', async () => {
    const none = { ...SALES, cannot: [{ name: 'Kim', shortfalls: [short('none')] }], lowering: null };
    render(RunnableBySheet, { groups: async () => GROUPS, load: async () => ({ kind: 'runnable' as const, runnable: none }), lower: vi.fn(), said: () => '', form: formSaid, onclose: vi.fn() });
    await waitFor(() => expect(document.querySelector('.person')?.textContent).toContain('customer_email not seen'));
    expect(document.querySelector('.fix')).toBeNull();
  });

  it('says so for a User in no Group', async () => {
    render(RunnableBySheet, { groups: async () => [], load: vi.fn(), said: () => '', form: formSaid, onclose: vi.fn() });
    expect(await screen.findByText('You are in no Group yet: Runnable by works out a Group you are in.')).toBeTruthy();
  });
});
