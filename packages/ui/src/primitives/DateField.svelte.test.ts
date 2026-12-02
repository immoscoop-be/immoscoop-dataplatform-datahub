import { fireEvent, render, screen } from '@testing-library/svelte';
import { describe, expect, it, vi } from 'vitest';
import { setLanguage } from '../foundations/texts.svelte.js';
import DateField from './DateField.svelte';

describe('the date field of Data Hub (DEC-UX-393, DEC-UX-399)', () => {
  it('writes the day as Data Hub writes it, and says what an empty field means', () => {
    setLanguage('en');
    render(DateField, { value: '2024-04-01', label: 'Until' });
    expect((screen.getByRole('combobox', { name: 'Until' }) as HTMLInputElement).value).toBe('1 Apr 2024');
    render(DateField, { value: '', label: 'From', empty: 'from the start' });
    expect((screen.getByRole('combobox', { name: 'From' }) as HTMLInputElement).placeholder).toBe('from the start');
  });

  it('opens a calendar from Monday on a click, and takes the day chosen', async () => {
    setLanguage('en');
    const onchange = vi.fn();
    render(DateField, { value: '2024-04-01', label: 'Until', today: '2026-12-02', onchange });
    await fireEvent.click(screen.getByRole('combobox', { name: 'Until' }));
    const calendar = screen.getByRole('dialog', { name: 'Choose a day' });
    expect(calendar.querySelector('.wd')?.textContent).toBe('Mo');
    expect(screen.getByText('April 2024')).toBeTruthy();
    await fireEvent.click(screen.getByRole('button', { name: '7 Apr 2024' }));
    expect(onchange).toHaveBeenCalledWith('2024-04-07');
    expect(screen.queryByRole('dialog', { name: 'Choose a day' })).toBeNull();
  });

  it('reads a day typed day first, and empties a side from the calendar', async () => {
    setLanguage('nl');
    const onchange = vi.fn();
    render(DateField, { value: '', label: 'Van', empty: 'vanaf het begin', clear: 'Vanaf het begin', today: '2026-12-02', onchange });
    const input = screen.getByRole('combobox', { name: 'Van' });
    await fireEvent.input(input, { target: { value: '1/4/2024' } });
    await fireEvent.keyDown(input, { key: 'Enter' });
    expect(onchange).toHaveBeenLastCalledWith('2024-04-01');
    await fireEvent.click(input);
    await fireEvent.click(screen.getByRole('button', { name: 'Vanaf het begin' }));
    expect(onchange).toHaveBeenLastCalledWith('');
  });

  it('marks what is no day, and keeps the day it had', async () => {
    setLanguage('en');
    const onchange = vi.fn();
    render(DateField, { value: '2024-04-01', label: 'Day', onchange });
    const input = screen.getByRole('combobox', { name: 'Day' });
    await fireEvent.input(input, { target: { value: '31/2/2024' } });
    await fireEvent.keyDown(input, { key: 'Enter' });
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(onchange).not.toHaveBeenCalled();
  });
});
