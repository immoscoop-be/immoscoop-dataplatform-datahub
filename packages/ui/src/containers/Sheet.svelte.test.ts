import { fireEvent, render, screen } from '@testing-library/svelte';
import { createRawSnippet } from 'svelte';
import { describe, expect, it, vi } from 'vitest';
import Sheet from './Sheet.svelte';

const children = createRawSnippet(() => ({ render: () => '<p>Pick Resources</p>' }));
const foot = createRawSnippet(() => ({ render: () => '<p>2 selected</p>' }));

describe('a sheet (Sheet, Lay over)', () => {
  it('is a dialog named for its task, which takes the focus', () => {
    render(Sheet, { title: 'Add Resources to Leads', onclose: () => {}, children, foot });
    const dialog = screen.getByRole('dialog', { name: 'Add Resources to Leads' });
    expect(document.activeElement).toBe(dialog);
    expect(screen.getByText('2 selected')).toBeTruthy();
  });

  it('puts the focus in its search when it opens to find something (DEC-UX-245)', () => {
    const search = createRawSnippet(() => ({ render: () => '<label>Search <input type="search" data-autofocus></label>' }));
    render(Sheet, { title: 'Find a table', onclose: () => {}, children: search, foot });
    expect(document.activeElement).toBe(screen.getByRole('searchbox', { name: 'Search' }));
  });

  it('closes on Close, on Escape and on a click beside it', async () => {
    const onclose = vi.fn();
    render(Sheet, { title: 'Add', onclose, children, foot });
    await fireEvent.click(screen.getByRole('button', { name: 'Sluiten' }));
    await fireEvent.keyDown(window, { key: 'Escape' });
    await fireEvent.click(document.querySelector('.backdrop')!);
    expect(onclose).toHaveBeenCalledTimes(3);
  });

  it('holds a query over 70% of the window as a large sheet, with its own actions beside Close and no foot (DEC-UX-421)', () => {
    const actions = createRawSnippet(() => ({ render: () => '<a href="/query/q1">Open in Query</a>' }));
    render(Sheet, { title: 'Nulls per Key Field · lead_source', large: true, onclose: () => {}, children, actions });
    const dialog = screen.getByRole('dialog', { name: 'Nulls per Key Field · lead_source' });
    expect(dialog.classList.contains('large')).toBe(true);
    expect(screen.getByRole('link', { name: 'Open in Query' })).toBeTruthy();
    expect(dialog.querySelector('.foot')).toBeNull();
  });

  it('leaves Escape to what took it inside it, such as a window over it', async () => {
    const onclose = vi.fn();
    render(Sheet, { title: 'Add', onclose, children, foot });
    const taken = (event: Event) => event.preventDefault();
    document.body.addEventListener('keydown', taken);
    await fireEvent.keyDown(document.body, { key: 'Escape' });
    document.body.removeEventListener('keydown', taken);
    expect(onclose).not.toHaveBeenCalled();
  });

  it('hangs on the page itself, out of any frame where it is written, and leaves with it (DEC-UX-174)', () => {
    const frame = document.createElement('main');
    frame.style.backdropFilter = 'blur(8px)';
    document.body.append(frame);
    const { unmount } = render(Sheet, { target: frame, props: { title: 'Pick a job', onclose: () => {}, children, foot } });
    const dialog = screen.getByRole('dialog', { name: 'Pick a job' });
    expect(frame.contains(dialog)).toBe(false);
    expect(dialog.parentElement?.parentElement).toBe(document.body);
    expect(document.querySelector('.backdrop')?.parentElement).toBe(dialog.parentElement);
    unmount();
    expect(screen.queryByRole('dialog')).toBeNull();
    frame.remove();
  });
});
