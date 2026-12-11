import { addTexts, setLanguage } from '@datahub/ui/foundations/texts.svelte.js';
import { fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { openListAsks } from '../lib/messages.js';
import { TEXTS } from '../texts/index.js';
import AskListForm from './AskListForm.svelte';

beforeAll(() => {
  addTexts(TEXTS);
});
afterEach(() => setLanguage('en'));

describe('Ask the Data Team for a list of an Entity (DEC-ED-60, MSG-RES-12)', () => {
  it('says what the EDA needs, fills in its words from the field and its mapping, and sends what the User made of them', async () => {
    setLanguage('en');
    const onsend = vi.fn(async () => 'sent' as const);
    const oncancel = vi.fn();
    render(AskListForm, { field: 'office_id', identity: 'office.officeId', subject: 'Credit leads', owner: 'Credit', onsend, oncancel });
    const form = screen.getByRole('region', { name: 'A list of office is asked for' });
    expect(form.textContent).toContain('Relationships hold matches office_id, mapped to office.officeId, against a list of office');
    expect(form.textContent).toContain('No Resource you may see lists them.');
    expect(form.textContent).toContain('The Data Team gets the Request; Credit, Owner of Credit leads, is told too.');
    expect(form.textContent).toContain('Data Hub closes it itself once a list of office is there for you; office_id then runs with Run again.');
    const words = screen.getByLabelText('Your Request · filled in by Data Hub, change it as you like') as HTMLTextAreaElement;
    expect(words.value).toBe(
      'The EDA of Credit leads needs a list of office to match office_id against: a Resource with one row per office.officeId. I see none. Can one be added to a Collection, or opened to me?',
    );
    // Empty, it cannot be sent; changed, it sends what the User wrote.
    const send = screen.getByRole('button', { name: 'Send to the Data Team' }) as HTMLButtonElement;
    await fireEvent.input(words, { target: { value: '  ' } });
    expect(send.disabled).toBe(true);
    await fireEvent.input(words, { target: { value: 'We need the offices to check office_id.' } });
    await fireEvent.click(send);
    expect(onsend).toHaveBeenCalledWith('We need the offices to check office_id.');
    await fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(oncancel).toHaveBeenCalled();
  });

  it('names the Entity as the row does, in Dutch, and says when a list is there already or sending failed', async () => {
    setLanguage('nl');
    const answers: ('failed' | { listed: string })[] = ['failed', { listed: 'Offices' }];
    const onsend = vi.fn(async () => answers.shift()!);
    render(AskListForm, { field: 'office_id', identity: 'office.officeId', entity: 'de kantoren', subject: 'Credit leads', owner: null, onsend, oncancel: () => {} });
    expect(screen.getByRole('region', { name: 'Een lijst van de kantoren gevraagd' }).textContent).toContain('Het Data Team krijgt de Request.');
    const send = screen.getByRole('button', { name: 'Naar het Data Team sturen' }) as HTMLButtonElement;
    await fireEvent.click(send);
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('De Request kon niet verstuurd worden. Probeer opnieuw.'));
    await fireEvent.click(send);
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('Offices heeft al een lijst van de kantoren, en je ziet ze: office_id loopt mee met Opnieuw uitvoeren.'));
    expect(send.disabled).toBe(true);
  });

  it('finds the open Requests for a list of the User on a Resource, by the identity they ask for', () => {
    const message = (id: string, state: string, identity: string, mine = true, type = 'MSG-RES-12') => ({ id, type, state, mine, params: { identity } });
    expect(
      [...openListAsks([message('a', 'waiting', 'office.officeId'), message('b', 'accepted', 'agent.agentId'), message('c', 'listed', 'lead.leadId'), message('d', 'waiting', 'x.y', false), message('e', 'waiting', 'q.r', true, 'MSG-RES-10')])],
    ).toEqual([
      ['office.officeId', { id: 'a', state: 'waiting' }],
      ['agent.agentId', { id: 'b', state: 'accepted' }],
    ]);
  });
});
