import type { ProbeKey } from '@datahub/contracts/eda';
import type { FilterField } from '@datahub/contracts/row-filter';
import { fireEvent, render, screen, within } from '@testing-library/svelte';
import { describe, expect, it, vi } from 'vitest';
import { setLanguage } from '../foundations/texts.svelte.js';
import { writeIn } from './markdownEditor.testing.js';
import NoteSheet from './NoteSheet.svelte';
import { historyOf, type NoteRead, stepsTo } from './notes.js';

const FIELDS: FilterField[] = [
  { name: 'week_start', type: 'DATE', dateField: true },
  { name: 'lead_source', type: 'STRING' },
  { name: 'lead_channel', type: 'STRING' },
  { name: 'lead_count', type: 'INT64' },
];
const probeName = (probe: ProbeKey) => (probe === 'volumeOverTime' ? 'Volume over time' : probe);

const GAP: NoteRead = {
  code: 'GAP-1',
  number: 1,
  resourceId: 'r2',
  type: 'gap',
  status: 'open',
  title: 'No partner leads before March 2024.',
  body: 'The partner feed started in **March 2024**; see ISS-3.',
  conditions: [{ field: 'week_start', operator: 'lt', values: ['2024-03-01'] }],
  about: ['lead_source'],
  origin: { kind: 'eda', probe: 'volumeOverTime', field: 'week_start', run: { id: 'run-1', at: '2026-11-19T08:00:00Z' } },
  signal: null,
  addedBy: 'An Claes',
  addedAt: '2026-11-20T10:00:00Z',
  changedBy: 'Dirk Vos',
  changedAt: '2026-11-21T10:00:00Z',
  removed: null,
  inForce: true,
  // The newest first, as catalogue gives them.
  history: [
    { logId: 'NTE-002', params: { code: 'GAP-1', actor: 'Dirk Vos', title: 'No partner leads before March 2024.' }, at: '2026-11-21T10:00:00Z' },
    { logId: 'NTE-001', params: { code: 'GAP-1', actor: 'An Claes', title: 'No partner leads before March 2024.', origin: 'eda' }, at: '2026-11-20T10:00:00Z' },
  ],
};

function sheet(props: Partial<Parameters<typeof render<typeof NoteSheet>>[1] & object> = {}) {
  const calls = { onsave: vi.fn(async () => true), onstep: vi.fn(async () => true), onremove: vi.fn(async () => true), onclose: vi.fn() };
  render(NoteSheet, { note: GAP, resourceName: 'Weekly lead volume', fields: FIELDS, canWrite: true, probeName, today: '2026-12-05', ...calls, ...props });
  return calls;
}

describe('the Note sheet (DEC-UX-423)', () => {
  it('writes a new Note: its kind first, none chosen, then a title, its explanation and where it holds', async () => {
    setLanguage('en');
    const { onsave } = sheet({
      note: null,
      start: { conditions: [{ field: 'week_start', operator: 'lt', values: ['2024-03-01'] }], about: ['week_start'], origin: { kind: 'eda', probe: 'volumeOverTime', field: 'week_start', run: null } },
    });
    const dialog = within(screen.getByRole('dialog', { name: 'Add a Note' }));
    expect(dialog.getByText('A new Note', { exact: false })).toBeTruthy();
    // Three cards, from what simply is to what needs fixing, none chosen.
    const kinds = dialog.getAllByRole('radio');
    expect(kinds.map((kind) => kind.querySelector('b')?.textContent)).toEqual(['Observation', 'Gap', 'Issue']);
    expect(kinds.every((kind) => kind.getAttribute('aria-checked') === 'false')).toBe(true);
    // No status: a new Note starts open.
    expect(dialog.queryByRole('radiogroup', { name: 'Status' })).toBeNull();
    const save = dialog.getByRole('button', { name: 'Save' }) as HTMLButtonElement;
    expect(save.disabled).toBe(true);
    expect(dialog.getByText('Its kind and a title: then Save.')).toBeTruthy();
    // Where it holds starts from the EDA cell, and reads as its sentence.
    expect(dialog.getByText(/Holds on/).closest('p')?.textContent).toContain('about week_start');
    expect(dialog.getByText(/From the EDA:/).textContent).toContain('Volume over time on week_start');

    await fireEvent.click(kinds[1]!);
    expect(kinds[1]?.getAttribute('aria-checked')).toBe('true');
    expect(dialog.getByText('A title: then Save.')).toBeTruthy();
    await fireEvent.input(dialog.getByRole('textbox', { name: 'Title' }), { target: { value: '  No partner leads before March 2024.  ' } });
    await writeIn(await dialog.findByRole('textbox', { name: 'Explanation' }), 'The partner feed started in **March 2024**.');
    expect(dialog.getByText('Goes into the history, with your name.')).toBeTruthy();
    expect(save.disabled).toBe(false);
    // Taking the field off: about those rows as a whole.
    await fireEvent.click(dialog.getByRole('button', { name: 'Not about week_start' }));
    await fireEvent.click(save);
    expect(onsave).toHaveBeenCalledWith({
      type: 'gap',
      status: 'open',
      title: 'No partner leads before March 2024.',
      body: 'The partner feed started in **March 2024**.',
      conditions: [{ field: 'week_start', operator: 'lt', values: ['2024-03-01'] }],
      about: [],
      origin: { kind: 'eda', probe: 'volumeOverTime', field: 'week_start', run: null },
    });
  });

  it('starts a Note Data Hub proposes with its kind and title, both still to be changed (DEC-ED-104)', async () => {
    setLanguage('en');
    const { onsave } = sheet({
      note: null,
      start: {
        type: 'issue',
        title: 'Empty in 12 rows, while it holds the role period of its model type and may never be empty.',
        conditions: [{ field: 'week_start', operator: 'isNull', values: [] }],
        about: ['week_start'],
        origin: { kind: 'eda', probe: 'nullsPerKeyField', field: 'week_start', run: null },
      },
    });
    const dialog = within(screen.getByRole('dialog', { name: 'Add a Note' }));
    expect(dialog.getByRole('radio', { name: /^Issue/ }).getAttribute('aria-checked')).toBe('true');
    expect((dialog.getByRole('textbox', { name: 'Title' }) as HTMLInputElement).value).toBe('Empty in 12 rows, while it holds the role period of its model type and may never be empty.');
    await fireEvent.click(dialog.getByRole('button', { name: 'Save' }));
    expect(onsave).toHaveBeenCalledWith(expect.objectContaining({ type: 'issue', status: 'open', conditions: [{ field: 'week_start', operator: 'isNull', values: [] }], about: ['week_start'] }));
  });

  it('writes an Observation without a status, and closes on Cancel', async () => {
    setLanguage('en');
    const { onsave } = sheet({ note: null });
    const dialog = within(screen.getByRole('dialog', { name: 'Add a Note' }));
    expect(dialog.getByText('Written here, by you')).toBeTruthy();
    await fireEvent.click(dialog.getByRole('radio', { name: /^Observation/ }));
    await fireEvent.input(dialog.getByRole('textbox', { name: 'Title' }), { target: { value: 'Fairs bring leads in waves.' } });
    await fireEvent.click(dialog.getByRole('button', { name: 'Save' }));
    expect(onsave).toHaveBeenCalledWith(expect.objectContaining({ type: 'observation', status: null, conditions: [], about: [], origin: { kind: 'web' } }));
    const other = sheet({ note: null });
    await fireEvent.click(within(screen.getAllByRole('dialog', { name: 'Add a Note' })[1]!).getByRole('button', { name: 'Cancel' }));
    expect(other.onclose).toHaveBeenCalledTimes(1);
  });

  it('reads a Note: its chip, type and status, its explanation, where it holds, where it came from and its history', async () => {
    setLanguage('en');
    const { onstep } = sheet();
    const dialog = within(screen.getByRole('dialog', { name: 'No partner leads before March 2024.' }));
    expect(dialog.getByTitle('Gap · Open: No partner leads before March 2024.').textContent).toBe('GAP-1');
    expect(dialog.getByText('Gap', { exact: false, selector: '.marks > span' }).textContent).toBe('Gap · Open');
    expect(dialog.getByText('March 2024', { selector: 'strong' })).toBeTruthy();
    expect(dialog.getByText('Where it holds')).toBeTruthy();
    expect(dialog.getByText(/Holds on/).closest('p')?.textContent).toContain('about lead_source');
    expect(dialog.getByText(/From the EDA:/).textContent).toBe('From the EDA: Volume over time on week_start, its run of 19 Nov 2026');
    expect(dialog.getAllByRole('listitem').map((line) => line.textContent)).toEqual(['Added by An Claes · 20 Nov 2026 · from the EDA', 'Changed by Dirk Vos · 21 Nov 2026']);
    // The steps its status takes now: an open Gap closes.
    expect(dialog.queryByRole('button', { name: 'Mark fixed' })).toBeNull();
    await fireEvent.click(dialog.getByRole('button', { name: 'Close it' }));
    expect(onstep).toHaveBeenCalledWith('close');
  });

  it('changes a Note: its kind stays, its status, title and scope change', async () => {
    setLanguage('en');
    const { onsave } = sheet();
    await fireEvent.click(screen.getByRole('button', { name: 'Change' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Change the Note' }));
    expect(dialog.queryAllByRole('radio', { name: /^Observation/ })).toHaveLength(0);
    expect(dialog.getByText(/A Note keeps its kind/)).toBeTruthy();
    const status = within(dialog.getByRole('radiogroup', { name: 'Status' }));
    expect(status.getAllByRole('radio').map((one) => one.textContent)).toEqual(['Open', 'Closed']);
    expect((dialog.getByRole('textbox', { name: 'Title' }) as HTMLInputElement).value).toBe('No partner leads before March 2024.');
    await fireEvent.click(status.getByRole('radio', { name: 'Closed' }));
    await fireEvent.input(dialog.getByRole('textbox', { name: 'Title' }), { target: { value: 'No partner leads before April 2024.' } });
    await fireEvent.click(dialog.getByRole('button', { name: 'Save' }));
    expect(onsave).toHaveBeenCalledWith({
      type: 'gap',
      status: 'closed',
      title: 'No partner leads before April 2024.',
      body: GAP.body,
      conditions: GAP.conditions,
      about: GAP.about,
      origin: GAP.origin,
    });
    // Saved, it is read again.
    expect(await screen.findByRole('dialog', { name: 'No partner leads before March 2024.' })).toBeTruthy();
  });

  it('says so when a change could not be saved, and stays where it was', async () => {
    setLanguage('en');
    sheet({ onsave: vi.fn(async () => false) });
    await fireEvent.click(screen.getByRole('button', { name: 'Change' }));
    await fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect((await screen.findByRole('alert')).textContent).toBe('It could not be saved. Try again in a moment.');
    expect(screen.getByRole('dialog', { name: 'Change the Note' })).toBeTruthy();
  });

  it('asks first before it removes a Note, in the alert box (DEC-UX-386)', async () => {
    setLanguage('nl');
    const { onremove } = sheet();
    await fireEvent.click(screen.getByRole('button', { name: 'Verwijderen' }));
    const ask = within(screen.getByRole('alertdialog', { name: 'GAP-1 verwijderen?' }));
    expect(onremove).not.toHaveBeenCalled();
    await fireEvent.click(ask.getByRole('button', { name: 'Annuleren' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    await fireEvent.click(screen.getByRole('button', { name: 'Verwijderen' }));
    await fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Verwijderen' }));
    expect(onremove).toHaveBeenCalledTimes(1);
  });

  it('writes only for who may: anyone else is pointed to a Remark or a Signal', () => {
    setLanguage('en');
    sheet({ canWrite: false });
    expect(screen.queryByRole('button', { name: 'Change' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Remove' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Close it' })).toBeNull();
    expect(screen.getByText('Something to add? Write a Remark or a Signal on this Resource.')).toBeTruthy();
  });

  it('shows a removed Note as removed, without its steps', () => {
    setLanguage('en');
    sheet({ note: { ...GAP, removed: { by: 'Karel Leys', at: '2026-11-22T10:00:00Z' }, inForce: false } });
    expect(screen.getByTitle('Gap · Removed: No partner leads before March 2024.').classList.contains('past')).toBe(true);
    expect(screen.queryByRole('button', { name: 'Change' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Open again' })).toBeNull();
  });

  it('says in its history that Data Hub removed a Note, as a field of its conditions left the Resource (DEC-UX-425)', () => {
    const removed = (fields: string): NoteRead => ({
      ...GAP,
      removed: { by: 'Data Hub', at: '2026-12-05T06:00:00Z', goneFields: fields.split(', ') },
      inForce: false,
      history: [{ logId: 'NTE-009', params: { code: 'GAP-1', fields, title: GAP.title }, at: '2026-12-05T06:00:00Z' }, ...GAP.history],
    });
    setLanguage('en');
    sheet({ note: removed('lead_source') });
    const lines = screen.getAllByRole('listitem');
    expect(lines.at(-1)?.textContent).toBe('Removed by Data Hub, as lead_source left the Resource · 5 Dec 2026');
    // The field shows as a name.
    expect(lines.at(-1)?.querySelector('.mono')?.textContent).toBe('lead_source');
    expect(screen.queryByRole('button', { name: 'Remove' })).toBeNull();
    setLanguage('nl');
    sheet({ note: removed('lead_source, lead_channel') });
    const dutch = within(screen.getAllByRole('dialog').at(-1)!).getAllByRole('listitem').at(-1)!;
    expect(dutch.textContent).toBe('Verwijderd door Data Hub, omdat de Resource lead_source, lead_channel verloor · 5 dec 2026');
    expect([...dutch.querySelectorAll('.mono')].map((name) => name.textContent)).toEqual(['lead_source', 'lead_channel']);
  });
});

describe('what the Note sheet works out', () => {
  it('takes the steps from one status to another: Open again first when it is not open', () => {
    expect(stepsTo('issue', 'open', 'fixed')).toEqual(['fix']);
    expect(stepsTo('issue', 'fixed', 'wontfix')).toEqual(['reopen', 'wontFix']);
    expect(stepsTo('issue', 'wontfix', 'open')).toEqual(['reopen']);
    expect(stepsTo('gap', 'closed', 'closed')).toEqual([]);
    expect(stepsTo('gap', 'open', 'fixed')).toEqual([]);
    expect(stepsTo('observation', null, null)).toEqual([]);
  });

  it('reads the history of a Known Gap of before Notes: who added it, then the move to Notes', () => {
    const lines = historyOf({ type: 'gap', addedBy: 'Karel Leys', addedAt: '2025-03-01T10:00:00Z' }, [
      { logId: 'NTE-005', params: { actor: 'An Claes' }, at: '2026-11-22T10:00:00Z' },
      { logId: 'NTE-008', params: { from: 'knownGap' }, at: '2026-11-15T10:00:00Z' },
    ]);
    expect(lines.map((line) => [line.what.key, line.what.values, line.at, line.how?.key ?? null])).toEqual([
      ['note.history.added', { actor: 'Karel Leys' }, '2025-03-01T10:00:00Z', 'note.history.wasBefore'],
      ['note.history.became', { type: 'gap' }, '2026-11-15T10:00:00Z', 'note.history.move'],
      ['note.history.closed', { actor: 'An Claes' }, '2026-11-22T10:00:00Z', null],
    ]);
  });

  it('reads a removal by Data Hub with the fields that left the Resource (DEC-UX-425)', () => {
    const lines = historyOf({ type: 'gap', addedBy: 'An Claes', addedAt: '2026-11-20T10:00:00Z' }, [
      { logId: 'NTE-009', params: { code: 'GAP-1', fields: 'lead_source, lead_channel', title: 'X.' }, at: '2026-12-05T06:00:00Z' },
      { logId: 'NTE-001', params: { code: 'GAP-1', actor: 'An Claes', title: 'X.', origin: 'web' }, at: '2026-11-20T10:00:00Z' },
    ]);
    expect(lines.at(-1)).toEqual({ what: { key: 'note.history.removedByDataHub', values: {}, fields: ['lead_source', 'lead_channel'] }, at: '2026-12-05T06:00:00Z', how: null });
  });
});
