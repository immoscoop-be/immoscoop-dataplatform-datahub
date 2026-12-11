import { fireEvent, render, screen } from '@testing-library/svelte';
import { describe, expect, it, vi } from 'vitest';
import { setLanguage } from '../foundations/texts.svelte.js';
import MarkdownText from './MarkdownText.svelte';
import NoteCodeChip from './NoteCodeChip.svelte';
import NoteCodeText from './NoteCodeText.svelte';
import { codePieces, codesIn, markOf, type NoteMark, NOTES_KEY, type NotesContext } from './notes.js';

const GAP: NoteMark = { code: 'GAP-1', type: 'gap', status: 'open', title: 'No partner leads before March 2024.', inForce: true, removed: false };
const FIXED: NoteMark = { code: 'ISS-9', type: 'issue', status: 'fixed', title: 'lead_count counted twice in week 12.', inForce: false, removed: false };
const GONE: NoteMark = { code: 'OBS-3', type: 'observation', status: null, title: 'Fairs bring leads in waves.', inForce: false, removed: true };

/** The Notes as the shell of the app gives them: the chips of the codes it knows, opened by their code. */
function notesOf(known: readonly NoteMark[]) {
  return {
    find: (code: string) => known.find((note) => note.code === code),
    want: vi.fn<NotesContext['want']>(),
    open: vi.fn<NotesContext['open']>(),
  } satisfies NotesContext;
}

describe('the Note Code chip (DEC-UX-423)', () => {
  it('shows its code with the icon and colour of its type, and on hover its type, status and title', async () => {
    setLanguage('en');
    const onopen = vi.fn();
    render(NoteCodeChip, { note: GAP, onopen });
    const chip = screen.getByRole('button', { name: 'GAP-1' });
    expect(chip.classList.contains('gap')).toBe(true);
    expect(chip.classList.contains('past')).toBe(false);
    expect(chip.getAttribute('title')).toBe('Gap · Open: No partner leads before March 2024.');
    await fireEvent.click(chip);
    expect(onopen).toHaveBeenCalledTimes(1);
  });

  it('is muted and struck through once no longer in force, fixed or removed (DEC-UX-423)', () => {
    setLanguage('nl');
    render(NoteCodeChip, { note: FIXED });
    render(NoteCodeChip, { note: GONE });
    // Without a way to open it, it is no button.
    expect(screen.queryByRole('button')).toBeNull();
    const fixed = screen.getByTitle('Issue · Opgelost: lead_count counted twice in week 12.');
    expect(fixed.textContent).toBe('ISS-9');
    expect([...fixed.classList]).toEqual(expect.arrayContaining(['iss', 'past']));
    const removed = screen.getByTitle('Observation · Verwijderd: Fairs bring leads in waves.');
    expect([...removed.classList]).toEqual(expect.arrayContaining(['obs', 'past']));
  });

  it('carries the eye-slash after its code when it names a Hidden Field, with why on its hover (EC-RC-03, DEC-UX-433)', async () => {
    setLanguage('en');
    const onopen = vi.fn();
    render(NoteCodeChip, { note: { ...GAP, hiddenField: true }, onopen });
    const eye = screen.getByRole('img', { name: 'Not shown to colleagues: names a hidden field' });
    expect(eye.getAttribute('title')).toBe('Not shown to colleagues: names a hidden field');
    const chip = eye.closest('button') as HTMLElement;
    expect(chip.textContent).toBe('GAP-1');
    expect(chip.querySelector('.mono')?.nextElementSibling).toBe(eye);
    await fireEvent.click(chip);
    expect(onopen).toHaveBeenCalledTimes(1);
    setLanguage('nl');
    render(NoteCodeChip, { note: { ...FIXED, hiddenField: true } });
    // Both chips now say it in Dutch; the one no longer in force is muted, its eye-slash with it.
    const eyes = screen.getAllByRole('img', { name: 'Niet getoond aan collega’s: noemt een verborgen veld' });
    expect(eyes.map((one) => one.closest('.ncode')?.classList.contains('past'))).toEqual([false, true]);
  });

  it('carries no eye-slash on a Note colleagues see, and the mark of a Note keeps whether it names a Hidden Field', () => {
    setLanguage('en');
    render(NoteCodeChip, { note: GAP });
    expect(screen.queryByRole('img')).toBeNull();
    const note = { code: 'GAP-1', type: 'gap', status: 'open', title: 'No partner leads.', inForce: true, removed: null } as const;
    expect(markOf({ ...note, hiddenField: true }).hiddenField).toBe(true);
    expect('hiddenField' in markOf(note)).toBe(false);
  });
});

describe('a Note Code in a text that is read (DEC-UX-416)', () => {
  it('finds the codes in a text, in capitals and whole, each once', () => {
    expect(codesIn('See GAP-1 and ISS-9, and GAP-1 again; not gap-2, XGAP-3 or GAP-0.')).toEqual(['GAP-1', 'ISS-9']);
    expect(codePieces('GAP-1 holds, as OBS-3 said.')).toEqual([{ code: 'GAP-1' }, { text: ' holds, as ' }, { code: 'OBS-3' }, { text: ' said.' }]);
  });

  it('shows a code the User may see as its chip, which opens the Note; any other stays its text', async () => {
    setLanguage('en');
    const notes = notesOf([GAP, FIXED]);
    const { container } = render(NoteCodeText, { props: { text: 'As GAP-1 says, and ISS-9 before it; ISS-404 is not shared.' }, context: new Map([[NOTES_KEY, notes]]) });
    // It asks for the codes it does not know yet, once.
    expect(notes.want).toHaveBeenCalledWith(['GAP-1', 'ISS-9', 'ISS-404']);
    expect(container.textContent).toBe('As GAP-1 says, and ISS-9 before it; ISS-404 is not shared.');
    expect(screen.getAllByRole('button').map((chip) => chip.textContent)).toEqual(['GAP-1', 'ISS-9']);
    expect(screen.getByRole('button', { name: 'ISS-9' }).classList.contains('past')).toBe(true);
    await fireEvent.click(screen.getByRole('button', { name: 'GAP-1' }));
    expect(notes.open).toHaveBeenCalledWith('GAP-1');
  });

  it('stays text where the app gives no Notes, and is the same chip in a text in Markdown', () => {
    setLanguage('en');
    render(NoteCodeText, { text: 'As GAP-1 says.' });
    expect(screen.queryByRole('button')).toBeNull();
    render(MarkdownText, { props: { source: 'Read **GAP-1** first.' }, context: new Map([[NOTES_KEY, notesOf([GAP])]]) });
    expect(screen.getByRole('button', { name: 'GAP-1' }).closest('strong, b')).toBeTruthy();
  });
});
