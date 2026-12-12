import type { Condition, FilterField } from '@datahub/contracts/row-filter';
import { fireEvent, render, screen, within } from '@testing-library/svelte';
import { describe, expect, it, vi } from 'vitest';
import { setLanguage } from '../foundations/texts.svelte.js';
import RowFilter from './RowFilter.svelte';
import RowFilterChips from './RowFilterChips.svelte';
import RowFilterQuery from './RowFilterQuery.svelte';
import RowFilterSentence from './RowFilterSentence.svelte';

// The fields of Weekly lead volume, with a few added to show every data type, as row-filter.html draws them.
const FIELDS: FilterField[] = [
  { name: 'week_start', type: 'DATE', dateField: true, description: 'The Monday of the week of the leads' },
  { name: 'lead_source', type: 'STRING', description: 'Where the lead came from, such as app or partner' },
  { name: 'lead_channel', type: 'STRING', description: 'How the lead reached us, such as web or fair' },
  { name: 'lead_count', type: 'INT64', description: 'The number of leads in that week' },
  { name: 'conversion_rate', type: 'FLOAT64', description: 'The share of leads that became a visit' },
  { name: 'loaded_at', type: 'TIMESTAMP', description: 'When the row was loaded' },
  { name: 'is_test', type: 'BOOL', description: 'A test lead, not a real one' },
  { name: 'campaign_tags', type: 'ARRAY<STRING>', description: 'The labels of the campaign' },
];

const where = (field: string, operator: Condition['operator'], values: Condition['values'] = []): Condition => ({ field, operator, values });

/** Lets the focus that follows a choice land: it moves once the list under it is drawn. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
const focused = () => document.activeElement as HTMLElement;
const symbols = (list: HTMLElement) => within(list).getAllByRole('option').map((option) => option.querySelector('.rf-sym')?.textContent);

describe('the Row filter (DEC-RC-44, DEC-UX-422)', () => {
  it('fills a new condition in the order it reads: the field, then how, then the value (points 1 to 3)', async () => {
    setLanguage('en');
    const onchange = vi.fn();
    render(RowFilter, { conditions: [], fields: FIELDS, onchange });
    expect(screen.getByText('No condition: every row.')).toBeTruthy();

    await fireEvent.click(screen.getByRole('button', { name: 'A condition' }));
    await settle();
    // From seven fields on, the list of fields searches by name or description, and has the focus.
    const search = screen.getByRole('combobox', { name: 'Find a field' });
    expect(focused()).toBe(search);
    expect(screen.getAllByRole('option')).toHaveLength(8);
    expect(screen.getByRole('option', { name: /week_start/ }).textContent).toContain('The Date Field · The Monday of the week of the leads');
    await fireEvent.input(search, { target: { value: 'reached us' } });
    expect(screen.getAllByRole('option').map((option) => option.querySelector('.rf-name')?.textContent)).toEqual(['lead_channel']);
    await fireEvent.keyDown(search, { key: 'Enter' });
    await settle();

    // How opens by itself, on the operators a text allows, in words with the symbol in front.
    const operators = screen.getByRole('listbox', { name: 'Operators' });
    expect(screen.getByText('What a STRING allows')).toBeTruthy();
    expect(symbols(operators)).toEqual(['=', '≠', 'in', 'not in', 'contains', 'is null', 'is not null']);
    expect(within(operators).getByRole('option', { name: /^contains/ }).textContent).toContain('upper and lower case alike');
    expect(focused().getAttribute('aria-selected')).toBe('true');
    await fireEvent.keyDown(focused(), { key: 'ArrowDown' });
    expect(focused().textContent).toContain('is not');
    await fireEvent.keyDown(focused(), { key: 'Enter' });
    await settle();

    // The value takes the focus; is not says that it leaves the rows without a value out.
    const value = screen.getByRole('textbox', { name: 'The value' });
    expect(focused()).toBe(value);
    await fireEvent.input(value, { target: { value: 'fair' } });
    expect(onchange).toHaveBeenLastCalledWith([where('lead_channel', 'ne', ['fair'])]);
    expect(screen.getByRole('button', { name: 'Operator: ≠, is not' }).textContent).toBe('is not');
    expect(screen.getByRole('img', { name: 'Rows where lead_channel is null are left out, as in a query.' })).toBeTruthy();
  });

  it('greys a field with no one value to compare, with why, and does not take it (point 3)', async () => {
    setLanguage('en');
    render(RowFilter, { conditions: [], fields: FIELDS });
    await fireEvent.click(screen.getByRole('button', { name: 'A condition' }));
    const tags = screen.getByRole('option', { name: /campaign_tags/ });
    expect(tags.getAttribute('aria-disabled')).toBe('true');
    expect(tags.textContent).toContain('A list of values: it has no one value to compare');
    await fireEvent.click(tags);
    expect(screen.getByRole('listbox', { name: 'Fields' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Field' }).textContent).toBe('a field');
  });

  it('names the operators of a day in its own words, picks one typed, and closes with Escape (points 4 and 5)', async () => {
    setLanguage('en');
    render(RowFilter, { conditions: [where('week_start', 'le', ['2025-02-28'])], fields: FIELDS });
    const how = screen.getByRole('button', { name: 'Operator: ≤, is on or before' });
    expect(how.textContent).toBe('is on or before');
    expect((screen.getByRole('textbox', { name: 'The value' }) as HTMLInputElement).value).toBe('28 Feb 2025');

    await fireEvent.click(how);
    await settle();
    const operators = screen.getByRole('listbox', { name: 'Operators' });
    expect(symbols(operators)).toEqual(['=', '≠', '<', '≤', '>', '≥', 'between', 'is null', 'is not null']);
    expect(within(operators).getByRole('option', { name: /^between/ }).textContent).toContain('is from … until …');
    await fireEvent.keyDown(focused(), { key: '<' });
    expect(focused().querySelector('.rf-sym')?.textContent).toBe('<');
    await fireEvent.keyDown(focused(), { key: '=' });
    expect(focused().querySelector('.rf-sym')?.textContent).toBe('≤');
    await fireEvent.keyDown(focused(), { key: 'Escape' });
    await settle();
    expect(screen.queryByRole('listbox', { name: 'Operators' })).toBeNull();
    expect(focused()).toBe(screen.getByRole('button', { name: 'Operator: ≤, is on or before' }));
  });

  it('gives a FLOAT64 no is, is not or lists, and compares a TIMESTAMP on its day in Brussels time (points 4 and 9)', async () => {
    setLanguage('en');
    render(RowFilter, { conditions: [where('conversion_rate', 'ge', [0.25]), where('loaded_at', 'gt', ['2026-08-03'])], fields: FIELDS });
    await fireEvent.click(screen.getByRole('button', { name: 'Operator: ≥, is at least' }));
    expect(symbols(screen.getByRole('listbox', { name: 'Operators' }))).toEqual(['<', '≤', '>', '≥', 'between', 'is null', 'is not null']);
    expect(screen.getByRole('img', { name: 'Compared on the day of loaded_at, in Brussels time.' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Operator: >, is after' })).toBeTruthy();
  });

  it('keeps the operator and the value a new field allows, and empties a value of another kind (point 11)', async () => {
    setLanguage('en');
    const onchange = vi.fn();
    render(RowFilter, { conditions: [where('lead_count', 'between', ['20', '10'])], fields: FIELDS, strict: true, onchange });
    expect(screen.getByText('The first end is larger than the last')).toBeTruthy();

    await fireEvent.click(screen.getByRole('button', { name: 'Field: lead_count, INT64' }));
    await fireEvent.click(screen.getByRole('option', { name: /conversion_rate/ }));
    await settle();
    expect(onchange).toHaveBeenLastCalledWith([where('conversion_rate', 'between', [20, 10])]);
    expect(screen.getByRole('listbox', { name: 'Operators' })).toBeTruthy();

    await fireEvent.click(screen.getByRole('button', { name: 'Field: conversion_rate, FLOAT64' }));
    await fireEvent.click(screen.getByRole('option', { name: /lead_source/ }));
    await settle();
    expect(onchange).toHaveBeenLastCalledWith([where('lead_source', 'eq')]);
    expect(screen.getByText('Give a value')).toBeTruthy();
  });

  it('marks what is missing or wrong on its part, with one line under it, and is complete only when all are (point 12)', async () => {
    setLanguage('en');
    const props = $state({
      conditions: [where('week_start', 'eq'), where('lead_count', 'between', ['20', '10']), where('', '')],
      fields: FIELDS,
      strict: true,
      complete: true,
    });
    render(RowFilter, props);
    await settle();
    expect(screen.getByText('Give a value')).toBeTruthy();
    expect(screen.getByText('The first end is larger than the last')).toBeTruthy();
    expect(screen.getByText('Choose a field')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Field' }).classList.contains('bad')).toBe(true);
    expect(props.complete).toBe(false);

    // Without Save, a wrong value is marked once it is left.
    const second = within(render(RowFilter, { conditions: [where('conversion_rate', 'ge')], fields: FIELDS }).container);
    const number = second.getByRole('textbox', { name: 'The value' });
    await fireEvent.input(number, { target: { value: 'high' } });
    expect(second.queryByText('A number, such as 2.5')).toBeNull();
    await fireEvent.blur(number);
    expect(second.getByText('A number, such as 2.5')).toBeTruthy();
    expect(number.getAttribute('aria-invalid')).toBe('true');
    expect(number.getAttribute('aria-describedby')).toBe(second.getByText('A number, such as 2.5').parentElement?.id);
  });

  it('takes a list as chips on the line: a comma or Enter after each, Backspace takes the last off (point 10)', async () => {
    setLanguage('en');
    const onchange = vi.fn();
    const props = $state({ conditions: [where('lead_channel', 'in', ['web'])], fields: FIELDS, complete: true, onchange });
    render(RowFilter, props);
    const input = screen.getByRole('textbox', { name: 'Add a value, Enter or a comma after each' }) as HTMLInputElement;
    await fireEvent.input(input, { target: { value: 'app,' } });
    expect(input.value).toBe('');
    expect(onchange).toHaveBeenLastCalledWith([where('lead_channel', 'in', ['web', 'app'])]);
    await fireEvent.input(input, { target: { value: 'fair' } });
    await fireEvent.blur(input);
    expect(screen.getByText('Press Enter to add fair')).toBeTruthy();
    await settle();
    expect(props.complete).toBe(false);
    await fireEvent.keyDown(input, { key: 'Enter' });
    expect(onchange).toHaveBeenLastCalledWith([where('lead_channel', 'in', ['web', 'app', 'fair'])]);
    await settle();
    expect(props.complete).toBe(true);
    await fireEvent.keyDown(input, { key: 'Backspace' });
    await fireEvent.click(screen.getByRole('button', { name: 'Remove web' }));
    expect(onchange).toHaveBeenLastCalledWith([where('lead_channel', 'in', ['app'])]);

    // A whole number is read as one; what is not stays typed, and says why.
    render(RowFilter, { conditions: [where('lead_count', 'in')], fields: FIELDS, strict: true });
    const numbers = screen.getAllByRole('textbox', { name: 'Add a value, Enter or a comma after each' })[1] as HTMLInputElement;
    await fireEvent.input(numbers, { target: { value: '12.5' } });
    await fireEvent.keyDown(numbers, { key: 'Enter' });
    expect(numbers.value).toBe('12.5');
    expect(screen.getByText('A whole number, such as 12')).toBeTruthy();
  });

  it('opens the list of true or false after how, for a BOOL (point 2)', async () => {
    setLanguage('en');
    const onchange = vi.fn();
    render(RowFilter, { conditions: [], fields: FIELDS, onchange });
    await fireEvent.click(screen.getByRole('button', { name: 'A condition' }));
    await settle();
    await fireEvent.input(screen.getByRole('combobox', { name: 'Find a field' }), { target: { value: 'is_test' } });
    await fireEvent.keyDown(screen.getByRole('combobox', { name: 'Find a field' }), { key: 'Enter' });
    await settle();
    expect(symbols(screen.getByRole('listbox', { name: 'Operators' }))).toEqual(['=', 'is null', 'is not null']);
    await fireEvent.keyDown(focused(), { key: 'Enter' });
    await settle();
    expect(screen.getByRole('listbox', { name: 'The value' })).toBeTruthy();
    await fireEvent.keyDown(focused(), { key: 'ArrowDown' });
    await fireEvent.keyDown(focused(), { key: 'Enter' });
    expect(onchange).toHaveBeenLastCalledWith([where('is_test', 'eq', [false])]);
    expect(screen.getByRole('button', { name: 'The value: false' })).toBeTruthy();
  });

  it('types a day, day first, or takes it from the calendar behind its icon (point 10)', async () => {
    setLanguage('en');
    const onchange = vi.fn();
    render(RowFilter, { conditions: [where('week_start', 'between')], fields: FIELDS, today: '2026-12-05', onchange });
    const first = screen.getByRole('textbox', { name: 'The first day' });
    expect(screen.getByText('until')).toBeTruthy();
    first.focus();
    await fireEvent.input(first, { target: { value: '2/3/2026' } });
    await fireEvent.keyDown(first, { key: 'Enter' });
    await settle();
    expect(onchange).toHaveBeenLastCalledWith([where('week_start', 'between', ['2026-03-02'])]);
    expect(focused()).toBe(screen.getByRole('textbox', { name: 'The last day' }));

    await fireEvent.click(screen.getAllByRole('button', { name: 'Choose a day' })[1] as HTMLElement);
    expect(screen.getByText('March 2026')).toBeTruthy();
    await fireEvent.click(screen.getByRole('button', { name: '15 Mar 2026' }));
    expect(onchange).toHaveBeenLastCalledWith([where('week_start', 'between', ['2026-03-02', '2026-03-15'])]);
  });

  it('says so of a condition on a field that is gone, keeps it as it was, and never takes it as complete (OP-UX-164)', async () => {
    setLanguage('en');
    const onchange = vi.fn();
    const props = $state({ conditions: [where('lead_region', 'eq', ['west'])], fields: FIELDS, complete: true, onchange });
    render(RowFilter, props);
    await settle();
    expect(screen.getByText('lead_region is no longer a field of this Resource')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Field: lead_region' }).textContent).toBe('lead_region');
    expect(props.complete).toBe(false);
    expect(onchange).not.toHaveBeenCalled();
    expect(props.conditions).toEqual([where('lead_region', 'eq', ['west'])]);
  });

  it('removes a condition with its ×, and closes a list with a click beside it', async () => {
    setLanguage('en');
    const onchange = vi.fn();
    render(RowFilter, { conditions: [where('lead_source', 'isNull')], fields: FIELDS, onchange });
    await fireEvent.click(screen.getByRole('button', { name: 'Field: lead_source, STRING' }));
    expect(screen.getByRole('listbox', { name: 'Fields' })).toBeTruthy();
    await fireEvent.click(document.body);
    expect(screen.queryByRole('listbox', { name: 'Fields' })).toBeNull();
    await fireEvent.click(screen.getByRole('button', { name: 'Remove this condition' }));
    expect(onchange).toHaveBeenLastCalledWith([]);
    expect(screen.getByText('No condition: every row.')).toBeTruthy();
  });
});

describe('a Parameter and a day counted from today in the Filter of a Source CTE (DEC-UX-445, DEC-SR-62)', () => {
  const recent = { field: 'loaded_at', operator: 'ge' as const, values: [{ daysAgo: 90 }] };
  const channel = { field: 'lead_channel', operator: 'eq' as const, values: [{ parameter: 'channel' }] };

  it('shows them as tokens without an arrow, the Parameter in its colour, the day with the sign of a function, and keeps them as they came', async () => {
    setLanguage('en');
    const onchange = vi.fn();
    render(RowFilter, { conditions: [recent, channel, { field: 'lead_count', operator: 'in', values: ['1', { parameter: 'counts' }] }], fields: FIELDS, onchange });
    const days = screen.getByRole('img', { name: 'A day counted from today: 90 days ago' });
    expect(days.textContent).toBe('90 days ago');
    expect(days.getAttribute('title')).toBe('Counted from today in Brussels, at every run.');
    expect(screen.getByRole('img', { name: 'The Parameter @channel' }).classList.contains('par')).toBe(true);
    // In a list, a chip of its own, removable as any value.
    expect(screen.getByRole('button', { name: 'Remove @counts' })).toBeTruthy();
    // Nothing is missing: a value that comes at a run is complete.
    expect(document.querySelector('.rf-msg:not([hidden])')).toBeNull();

    // How changes: the day stays, as a typed one would.
    await fireEvent.click(screen.getByRole('button', { name: 'Operator: ≥, is on or after' }));
    await settle();
    await fireEvent.click(screen.getByRole('option', { name: /is after/ }));
    expect(onchange).toHaveBeenLastCalledWith([{ ...recent, operator: 'gt' }, channel, { field: 'lead_count', operator: 'in', values: ['1', { parameter: 'counts' }] }]);
    // The field changes to one of another kind: the value goes, as a typed one would.
    await fireEvent.click(screen.getByRole('button', { name: 'Field: lead_channel, STRING' }));
    await settle();
    await fireEvent.click(screen.getByRole('option', { name: /lead_count/ }));
    expect(onchange.mock.lastCall?.[0][1]).toEqual({ field: 'lead_count', operator: 'eq', values: [] });
  });

  it('reads them back in words: the Parameter by its @name, the day as days ago', () => {
    setLanguage('en');
    const { container } = render(RowFilterSentence, { conditions: [recent, channel], fields: FIELDS });
    expect(container.textContent).toBe('the rows where the day of loaded_at is on or after 90 days ago and lead_channel is @channel');
    setLanguage('nl');
    const dutch = render(RowFilterSentence, { conditions: [{ ...recent, values: [{ daysAgo: 1 }] }], fields: FIELDS });
    expect(dutch.container.textContent).toContain('1 dag geleden');
  });
});

describe('the Row filter read back (point 13 of OP-UX-157)', () => {
  const CONDITIONS = [
    where('week_start', 'between', ['2026-03-02', '2026-03-15']),
    where('lead_source', 'isNull'),
    where('lead_channel', 'ne', ['fair']),
    where('lead_count', 'in', ['1', '2', '3', '4']),
    where('loaded_at', 'gt', ['2026-08-03']),
  ];

  it('reads the conditions in words, in English and in Dutch', () => {
    setLanguage('en');
    const { container } = render(RowFilterSentence, { conditions: CONDITIONS, fields: FIELDS });
    expect(container.textContent).toBe(
      'the rows where week_start is from 2 Mar 2026 until 15 Mar 2026 and lead_source is null and lead_channel is not fair and lead_count is one of 1, 2, 3, 4 and the day of loaded_at is after 3 Aug 2026',
    );
    expect(container.querySelector('b')?.textContent).toBe('and');
    setLanguage('nl');
    const dutch = render(RowFilterSentence, { conditions: CONDITIONS.slice(0, 3), fields: FIELDS });
    expect(dutch.container.textContent).toBe('de rijen waar week_start van 2 mrt 2026 tot en met 15 mrt 2026 valt en lead_source leeg is en lead_channel niet fair is');
    const none = render(RowFilterSentence, { conditions: [], fields: FIELDS });
    expect(none.container.textContent).toBe('elke rij');
  });

  it('reads them short, one chip per condition with its symbol, the condition in words on hover', () => {
    setLanguage('en');
    const { container } = render(RowFilterChips, { conditions: CONDITIONS, fields: FIELDS });
    const chips = [...container.querySelectorAll('.rf-chip')];
    expect(chips.map((chip) => chip.textContent?.replace(/\s+/g, ' '))).toEqual([
      expect.stringMatching(/^week_start 2 ?– ?15 Mar 2026$/),
      'lead_source is null',
      'lead_channel ≠ fair',
      'lead_count in 1, 2, 3 +1',
      'loaded_at > 3 Aug 2026',
    ]);
    expect(chips[2]?.getAttribute('title')).toBe('lead_channel is not fair');
    const every = render(RowFilterChips, { conditions: [], fields: FIELDS });
    expect(every.container.textContent?.trim()).toBe('Every row');
  });

  it('reads them as the condition of a query, its values as parameters', () => {
    setLanguage('en');
    const { container } = render(RowFilterQuery, { conditions: [...CONDITIONS.slice(0, 3), where('lead_count', 'ge')], fields: FIELDS });
    expect(container.querySelector('pre')?.textContent).toBe(
      [
        'where week_start between @p1 and @p2',
        '  and lead_source is null',
        '  and lead_channel != @p3',
        '-- @p1 DATE = 2026-03-02',
        '-- @p2 DATE = 2026-03-15',
        '-- @p3 STRING = fair',
      ].join('\n'),
    );
  });
});
