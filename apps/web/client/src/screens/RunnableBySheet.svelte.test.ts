import { addTexts, setLanguage } from '@datahub/ui/foundations/texts.svelte.js';
import { fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { Lowering, RunnableBy, Shortfall } from '../lib/query.js';
import { formSaid } from '../lib/sources.js';
import { TEXTS } from '../texts/index.js';
import RunnableBySheet, { type GroupToPick } from './RunnableBySheet.svelte';

beforeAll(() => {
  addTexts(TEXTS);
  setLanguage('en');
});

const FUNNEL = { id: 'r-funnel', displayName: 'Credit lead funnel' };
const GROUPS: GroupToPick[] = [
  { id: 'g-sales', name: 'Sales BE', memberCount: 4, stands: 'in' },
  { id: 'g-marketing', name: 'Marketing', memberCount: 2, stands: 'in' },
];
const RESPONSE = { id: 'r-response', displayName: 'Lead response time' };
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

describe('Runnable by (FR-SR-84, DEC-UX-446, DEC-UX-462)', () => {
  it('works out who of a Group of the User can run the query, who cannot with the field and the form they get, and lowers it for all', async () => {
    let lowered = false;
    const load = vi.fn(async () => ({ kind: 'runnable' as const, runnable: lowered ? LOWERED : SALES }));
    const lower = vi.fn(async (_: Lowering[]) => (lowered = true));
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
    expect(lower).toHaveBeenCalledWith([LOWERING]);
    expect(await screen.findByText('4 of 4 members can run it.')).toBeTruthy();
    expect(document.querySelector('.verdict')?.textContent).toContain('With customer_email masked, every member of Sales BE gets what its lines ask.');
    await fireEvent.click(screen.getByRole('button', { name: 'The 4 who can' }));
    expect([...document.querySelectorAll('.person.can .name')].map((one) => one.textContent)).toEqual(['Piet', 'person.one@example.com', 'Kim', 'Jonas']);
    expect(screen.getByText('Also for a Lens made from it: whoever cannot run the query, cannot run the Lens.')).toBeTruthy();
  });

  it('lowers several fields of its lines at once, in one sentence and one button (DEC-UX-462)', async () => {
    const email = LOWERING;
    const phone: Lowering = { source: 'credit_lead_funnel', resource: FUNNEL, field: 'customer_phone', form: 'hashed' };
    const response: Lowering = { source: 'lead_response_time', resource: RESPONSE, field: 'customer_email', form: 'masked' };
    const several: RunnableBy = { ...SALES, lowering: [email, phone, response] };
    let lowered = false;
    const lower = vi.fn(async (_: Lowering[]) => (lowered = true));
    render(RunnableBySheet, { groups: async () => GROUPS, load: async () => ({ kind: 'runnable' as const, runnable: lowered ? LOWERED : several }), lower, said: () => '', form: formSaid, onclose: vi.fn() });
    expect(await screen.findByText('2 of 4 members can run it.')).toBeTruthy();
    expect(document.querySelector('.fix p')?.textContent).toBe(
      'Lower customer_email to masked and customer_phone to hashed, in the line of Credit lead funnel and customer_email to masked, in the line of Lead response time, and all 4 can. You too get them in those forms in this query.',
    );
    expect([...document.querySelectorAll('.fix p .mono')].map((one) => one.textContent)).toEqual(['customer_email', 'customer_phone', 'customer_email']);

    await fireEvent.click(screen.getByRole('button', { name: 'Lower them' }));
    expect(lower).toHaveBeenCalledWith([email, phone, response]);
    expect(await screen.findByText('4 of 4 members can run it.')).toBeTruthy();
    expect(document.querySelector('.verdict .meta')?.textContent).toBe('With customer_email masked, customer_phone hashed and customer_email masked, every member of Sales BE gets what its lines ask.');
  });

  it('says so when no lowering of its fields lets them all run, without a button (DEC-UX-462)', async () => {
    const totals: Shortfall = { source: 'credit_lead_funnel', resource: FUNNEL, reason: 'totals', field: null, asked: null, gets: 'totals' };
    const notVisible: Shortfall = { source: 'lead_response_time', resource: RESPONSE, reason: 'notVisible', field: null, asked: null, gets: null };
    const none: RunnableBy = { ...SALES, cannot: [{ name: 'Kim', shortfalls: [short('none')] }, { name: 'Ines', shortfalls: [totals, notVisible] }], lowering: null };
    render(RunnableBySheet, { groups: async () => GROUPS, load: async () => ({ kind: 'runnable' as const, runnable: none }), lower: vi.fn(), said: () => '', form: formSaid, onclose: vi.fn() });
    await waitFor(() => expect(document.querySelector('.person')?.textContent).toContain('customer_email not seen'));
    // A Resource seen only in totals is said once, not field by field (OP-UX-195).
    expect(document.querySelectorAll('.person')[1]?.textContent?.replace(/\s+/g, ' ').trim()).toBe('I Ines Credit lead funnel only in totals, does not see Lead response time');
    expect(document.querySelector('.fix')).toBeNull();
    expect(screen.queryByRole('button', { name: /Lower/ })).toBeNull();
    expect(document.querySelector('.note')?.textContent).toContain('No lowering of its fields lets all 4 run it.');
  });

  it('shows who can and who cannot on a query the User does not write, and offers no lowering (DEC-UX-462)', async () => {
    render(RunnableBySheet, { groups: async () => GROUPS, load: async () => ({ kind: 'runnable' as const, runnable: SALES }), said: () => '', form: formSaid, onclose: vi.fn() });
    expect(await screen.findByText('2 of 4 members can run it.')).toBeTruthy();
    expect(document.querySelectorAll('.person')).toHaveLength(2);
    expect(document.querySelector('.fix')).toBeNull();
    expect(screen.queryByRole('button', { name: /Lower/ })).toBeNull();
    expect(document.querySelector('.note')?.textContent).toContain('You read this query: only who writes it changes its lines.');
  });

  it('offers the Groups the User is in and manages, marked, and for the Data Team every Group after theirs (DEC-UX-462)', async () => {
    const load = vi.fn(async () => ({ kind: 'runnable' as const, runnable: SALES }));
    const mine: GroupToPick[] = [...GROUPS, { id: 'g-nl', name: 'Sales NL', memberCount: 9, stands: 'manages' }];
    const { unmount } = render(RunnableBySheet, { groups: async () => mine, load, said: () => '', form: formSaid, onclose: vi.fn() });
    await screen.findByText('2 of 4 members can run it.');
    await fireEvent.click(screen.getByTitle('Group'));
    // Each entry of the menu, its pieces apart: the name of a Group, then its hint.
    const items = () => [...document.querySelectorAll('[role="menu"] > *')].map((one) => [...one.childNodes].map((piece) => piece.textContent?.trim()).filter(Boolean).join(' '));
    expect(items()).toEqual([
      'Sales BE 4 members',
      'Marketing 2 members',
      'Sales NL you manage it · 9 members',
      'The Groups you are in, and those you manage: you already see what their members get.',
    ]);
    await fireEvent.click(screen.getByRole('menuitemradio', { name: /Sales NL/ }));
    expect(load).toHaveBeenLastCalledWith('g-nl');
    unmount();

    const dataTeam: GroupToPick[] = [{ id: 'g-dt', name: 'Data Team', memberCount: 4, stands: 'in' }, { id: 'g-ext', name: 'Externals', memberCount: 3, stands: 'dataTeam' }, { ...GROUPS[0]!, stands: 'dataTeam' }];
    render(RunnableBySheet, { groups: async () => dataTeam, load, said: () => '', form: formSaid, onclose: vi.fn() });
    await waitFor(() => expect(load).toHaveBeenLastCalledWith('g-dt'));
    await screen.findByText('2 of 4 members can run it.');
    await fireEvent.click(screen.getByTitle('Group'));
    expect(items()).toEqual(['Your Groups', 'Data Team 4 members', 'Every Group, as Data Team', 'Externals 3 members', 'Sales BE 4 members']);
  });

  it('says so for a User in no Group', async () => {
    render(RunnableBySheet, { groups: async () => [], load: vi.fn(), said: () => '', form: formSaid, onclose: vi.fn() });
    expect(await screen.findByText('You are in no Group and manage none yet: Runnable by works out a Group you are in or manage.')).toBeTruthy();
  });
});
