import type { ProbeKey } from '@datahub/contracts/eda';
import type { Note } from '@datahub/contracts/notes';
import type { FilterField } from '@datahub/contracts/row-filter';
import { fireEvent, render, screen, within } from '@testing-library/svelte';
import { describe, expect, it, vi } from 'vitest';
import { setLanguage } from '../foundations/texts.svelte.js';
import NotesTable from './NotesTable.svelte';

// Weekly lead volume, as notes-components.html draws it.
const FIELDS: FilterField[] = [
  { name: 'week_start', type: 'DATE', dateField: true },
  { name: 'lead_source', type: 'STRING' },
  { name: 'lead_channel', type: 'STRING' },
  { name: 'lead_count', type: 'INT64' },
];

const NOTE: Omit<Note, 'code' | 'number' | 'type' | 'status' | 'title' | 'inForce'> = {
  resourceId: 'r2',
  body: '',
  conditions: [],
  about: [],
  origin: { kind: 'web' },
  signal: null,
  addedBy: 'An Claes',
  addedAt: '2026-11-20T10:00:00Z',
  changedBy: null,
  changedAt: null,
  removed: null,
};
const NOTES: Note[] = [
  { ...NOTE, code: 'OBS-2', number: 2, type: 'observation', status: null, title: 'Fairs bring leads in waves.', inForce: true, origin: { kind: 'claude' }, addedBy: 'Dirk Vos' },
  {
    ...NOTE,
    code: 'GAP-1',
    number: 1,
    type: 'gap',
    status: 'open',
    title: 'No partner leads before March 2024.',
    inForce: true,
    conditions: [{ field: 'week_start', operator: 'lt', values: ['2024-03-01'] }],
    about: ['lead_source'],
    origin: { kind: 'eda', probe: 'volumeOverTime', field: 'week_start', run: null },
  },
  { ...NOTE, code: 'ISS-3', number: 3, type: 'issue', status: 'open', title: 'lead_count counted twice in week 12.', inForce: true, about: ['lead_count'] },
  {
    ...NOTE,
    code: 'GAP-4',
    number: 4,
    type: 'gap',
    status: 'closed',
    title: 'lead_channel empty for the app.',
    inForce: false,
    about: ['lead_channel'],
    origin: { kind: 'eda', probe: 'nullsPerKeyField', field: 'lead_channel', run: null },
    addedBy: 'Karel Leys',
  },
  { ...NOTE, code: 'ISS-5', number: 5, type: 'issue', status: 'open', title: 'A test row in week 1.', inForce: false, removed: { by: 'An Claes', at: '2026-11-22T10:00:00Z' } },
];

const PROBES: Partial<Record<ProbeKey, string>> = { volumeOverTime: 'Volume over time', nullsPerKeyField: 'Nulls per Key Field', dateRange: 'Date range' };
const probeName = (probe: ProbeKey) => PROBES[probe] ?? probe;

const codes = () => screen.queryAllByRole('row').slice(1).map((row) => within(row).getAllByRole('button')[0]?.textContent);
const filterButton = () => screen.getByRole('button', { name: /^Filter the Notes/ });
const form = () => within(screen.getByRole('form', { name: 'Filter the Notes' }));

describe('the Notes table (DEC-UX-423)', () => {
  it('starts on every Note in force, Issues first, and folds open the form with everything to filter on', async () => {
    setLanguage('en');
    render(NotesTable, { notes: NOTES, fields: FIELDS, canWrite: true, probeName, onopen: vi.fn(), onnew: vi.fn() });
    // In force counts as no filter: no badge.
    expect(codes()).toEqual(['ISS-3', 'GAP-1', 'OBS-2']);
    expect(screen.getByText('3 Notes in force, Issues first')).toBeTruthy();
    expect(filterButton().getAttribute('aria-label')).toBe('Filter the Notes');
    expect(filterButton().getAttribute('aria-expanded')).toBe('false');
    expect(filterButton().querySelector('.badge')).toBeNull();
    // A row: its code, its title with a chip per condition, what it is about, where it came from, its status.
    const gap = screen.getAllByRole('row')[2]!;
    expect(within(gap).getByText('No partner leads before March 2024.')).toBeTruthy();
    expect(gap.textContent).toContain('lead_source');
    expect(gap.textContent).toContain('Volume over time on week_start');
    expect(gap.textContent).toContain('An Claes · 20 Nov 2026');
    expect(gap.textContent).toContain('Open');
    expect(screen.getAllByRole('row')[3]?.textContent).toContain('–');

    await fireEvent.click(filterButton());
    expect(filterButton().getAttribute('aria-expanded')).toBe('true');
    // The kinds with how many of each pass the other filters.
    expect(form().getAllByRole('checkbox').map((box) => box.closest('label')?.querySelector('.count')?.textContent)).toEqual(['1', '1', '1']);
    await fireEvent.click(form().getByRole('checkbox', { name: /^Issues/ }));
    expect(codes()).toEqual(['GAP-1', 'OBS-2']);
    expect(filterButton().getAttribute('aria-label')).toBe('Filter the Notes: 1 set');
    expect(filterButton().querySelector('.badge')?.textContent).toBe('1');
    // History: what no longer holds, fixed, closed or removed; the kinds still count every kind.
    await fireEvent.click(form().getByRole('radio', { name: /^History/ }));
    expect(codes()).toEqual(['GAP-4']);
    expect(form().getAllByRole('checkbox').map((box) => box.closest('label')?.querySelector('.count')?.textContent)).toEqual(['1', '1', '0']);
    await fireEvent.click(form().getByRole('checkbox', { name: /^Issues/ }));
    expect(codes()).toEqual(['ISS-5', 'GAP-4']);
    expect(screen.getAllByRole('row')[1]?.textContent).toContain('Removed');
    // All, on a field: about it, or holding on its rows.
    await fireEvent.click(form().getByRole('radio', { name: /^All/ }));
    await fireEvent.change(form().getByRole('combobox', { name: 'On a field' }), { target: { value: 'week_start' } });
    expect(codes()).toEqual(['GAP-1']);
    expect(filterButton().getAttribute('aria-label')).toBe('Filter the Notes: 2 set');
    // Where it came from: one EDA-Probe, the EDA, or Claude.
    await fireEvent.change(form().getByRole('combobox', { name: 'On a field' }), { target: { value: '' } });
    const from = form().getByRole('combobox', { name: 'Where it came from' }) as HTMLSelectElement;
    expect([...from.options].map((option) => option.textContent)).toEqual(['Anywhere', 'Any EDA-Probe', 'Volume over time', 'Nulls per Key Field', 'Written here', 'Claude']);
    await fireEvent.change(from, { target: { value: 'probe:nullsPerKeyField' } });
    expect(codes()).toEqual(['GAP-4']);
    await fireEvent.change(from, { target: { value: 'claude' } });
    expect(codes()).toEqual(['OBS-2']);
    // Words or a code.
    await fireEvent.change(from, { target: { value: '' } });
    await fireEvent.input(form().getByRole('searchbox', { name: 'Search the Notes' }), { target: { value: 'gap-4' } });
    expect(codes()).toEqual(['GAP-4']);
    await fireEvent.input(form().getByRole('searchbox', { name: 'Search the Notes' }), { target: { value: 'nothing like it' } });
    expect(screen.getByText('No Notes match')).toBeTruthy();
    expect(form().getByText('0 of 5 Notes')).toBeTruthy();
    // Clear the filters: every Note in force again.
    await fireEvent.click(screen.getAllByRole('button', { name: 'Clear the filters' })[0]!);
    expect(codes()).toEqual(['ISS-3', 'GAP-1', 'OBS-2']);
    expect(filterButton().getAttribute('aria-label')).toBe('Filter the Notes');
    expect((form().getByRole('button', { name: 'Clear the filters' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('opens a Note from its row or its chip, once, and adds one for who may write them', async () => {
    setLanguage('en');
    const onopen = vi.fn();
    const onnew = vi.fn();
    render(NotesTable, { notes: NOTES, fields: FIELDS, canWrite: true, probeName, onopen, onnew });
    await fireEvent.click(screen.getByText('No partner leads before March 2024.'));
    expect(onopen).toHaveBeenLastCalledWith('GAP-1');
    await fireEvent.click(screen.getByRole('button', { name: 'ISS-3' }));
    expect(onopen).toHaveBeenCalledTimes(2);
    expect(onopen).toHaveBeenLastCalledWith('ISS-3');
    await fireEvent.click(screen.getByRole('button', { name: 'Add a Note' }));
    expect(onnew).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/Write a Remark or a Signal/)).toBeNull();
  });

  it('points who may not write Notes to a Remark or a Signal, without Add a Note', () => {
    setLanguage('nl');
    render(NotesTable, { notes: NOTES, fields: FIELDS, canWrite: false, probeName, onopen: vi.fn(), onnew: vi.fn() });
    expect(screen.queryByRole('button', { name: 'Voeg een Note toe' })).toBeNull();
    expect(screen.getByText(/Schrijf een Remark of een Signal op deze Resource/)).toBeTruthy();
  });

  it('starts with filters of its own, as on an EDA cell, and goes back to them (OP-UX-156)', async () => {
    setLanguage('en');
    const { rerender } = render(NotesTable, { notes: NOTES, fields: FIELDS, start: { field: 'week_start', probe: 'volumeOverTime' }, canWrite: true, probeName, onopen: vi.fn(), onnew: vi.fn() });
    expect(codes()).toEqual(['GAP-1']);
    // Where it came from shows only where it differs from the field of the table: the EDA-Probe alone.
    expect(screen.getAllByRole('row')[1]?.textContent).toContain('Volume over time');
    expect(screen.getAllByRole('row')[1]?.textContent).not.toContain('Volume over time on');
    expect(filterButton().getAttribute('aria-label')).toBe('Filter the Notes: 2 set');
    await fireEvent.click(filterButton());
    const back = form().getByRole('button', { name: 'Back to the start' }) as HTMLButtonElement;
    expect(back.disabled).toBe(true);
    await fireEvent.change(form().getByRole('combobox', { name: 'Where it came from' }), { target: { value: '' } });
    expect(codes()).toEqual(['GAP-1']);
    await fireEvent.change(form().getByRole('combobox', { name: 'On a field' }), { target: { value: '' } });
    expect(codes()).toEqual(['ISS-3', 'GAP-1', 'OBS-2']);
    expect(back.disabled).toBe(false);
    await fireEvent.click(back);
    expect(codes()).toEqual(['GAP-1']);
    // Another cell: it starts again, and says what there is not yet.
    await rerender({ start: { field: 'lead_count', probe: 'dateRange' } });
    expect(codes()).toEqual([]);
    expect(document.querySelector('.empty b')?.textContent).toBe('No Notes of Date range on lead_count yet');
    expect(screen.getByText('lead_count', { selector: '.empty .mono' })).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Add a Note' })).toHaveLength(2);
  });

  it('says so when there is no Note in force, with Add a Note', () => {
    setLanguage('en');
    render(NotesTable, { notes: NOTES.filter((note) => !note.inForce), fields: FIELDS, canWrite: true, probeName, onopen: vi.fn(), onnew: vi.fn() });
    expect(screen.getByText('No Notes in force')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Add a Note' })).toHaveLength(2);
  });
});
