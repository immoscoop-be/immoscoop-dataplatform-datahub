import { fireEvent, render, screen } from '@testing-library/svelte';
import { createRawSnippet } from 'svelte';
import { describe, expect, it, vi } from 'vitest';
import AlertBox from './AlertBox.svelte';

const children = createRawSnippet(() => ({ render: () => '<p>Its result goes with it.</p>' }));
const what = createRawSnippet(() => ({ render: () => '<div>Known Gap: the import writes unknown</div>' }));

describe('the alert box (DEC-UX-386)', () => {
  it('asks its question, says what goes with it, and starts on Cancel', () => {
    render(AlertBox, { title: 'Remove lead_source from Disguised nulls?', action: 'Remove', onaction: () => {}, oncancel: () => {}, children, what });
    expect(screen.getByRole('alertdialog', { name: 'Remove lead_source from Disguised nulls?' })).toBeTruthy();
    expect(screen.getByText('Its result goes with it.')).toBeTruthy();
    expect(screen.getByText('Known Gap: the import writes unknown')).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Annuleren' }));
  });

  it('acts on its action, and closes on Cancel, Escape and a click beside it', async () => {
    const onaction = vi.fn();
    const oncancel = vi.fn();
    render(AlertBox, { title: 'Stop this key?', action: 'Stop', onaction, oncancel });
    await fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
    expect(onaction).toHaveBeenCalledTimes(1);
    await fireEvent.click(screen.getByRole('button', { name: 'Annuleren' }));
    await fireEvent.keyDown(window, { key: 'Escape' });
    await fireEvent.click(document.querySelector('.backdrop')!);
    expect(oncancel).toHaveBeenCalledTimes(3);
  });
});
