import { fireEvent, render, screen, within } from '@testing-library/svelte';
import { describe, expect, it, vi } from 'vitest';
import { parseMarkdown } from '../foundations/markdown.js';
import MarkdownEditor from './MarkdownEditor.svelte';
import { cursorAtEnd, paste, selectAll, type } from './markdownEditor.testing.js';

/** The editor, with its value bound as a form binds it. */
function write(props: { value: string; maxlength?: number; placeholder?: string; id?: string }) {
  const bound = { value: props.value };
  const shown = render(MarkdownEditor, {
    props: {
      ...props,
      label: 'Business Description',
      note: 'Shown on this page and in the Summary.',
      get value() {
        return bound.value;
      },
      set value(markdown: string) {
        bound.value = markdown;
      },
    },
  });
  return { bound, shown };
}

const text = () => screen.findByRole('textbox', { name: 'Business Description' });

const OLDER = `## An older text
A *star* and __under__ for italic and bold, and a line
that goes on in the next.

* one
* two
  * a list in a list

> A quote, written by hand.

---

![A picture](https://example.org/picture.png) and <b>HTML</b>, for R&D, Fish &amp; chips.

A line break${'  '}
by two spaces, and [a link](https://example.org).`;

describe('the Markdown editor (DEC-UX-415, TR-CO-11)', () => {
  it('shows a text as it will read, with four buttons and no Write and Preview, no link to add and no Markdown to see', async () => {
    write({ value: '### What it counts\nThe **credit leads**, _per_ `lead_source`; see [Lead sources](/collections/leads).\n\n- one\n- two' });
    const box = await text();
    expect(box.querySelector('h3')?.textContent).toBe('What it counts');
    expect(box.querySelector('strong')?.textContent).toBe('credit leads');
    expect(box.querySelector('em')?.textContent).toBe('per');
    expect(box.querySelector('code')?.textContent).toBe('lead_source');
    expect(box.querySelector('a')?.getAttribute('href')).toBe('/collections/leads');
    expect([...box.querySelectorAll('li')].map((item) => item.textContent)).toEqual(['one', 'two']);
    const bar = within(screen.getByRole('toolbar', { name: 'Maak de Business Description op' }));
    expect(bar.getAllByRole('button').map((button) => button.getAttribute('aria-label'))).toEqual(['Kop', 'Vet', 'Cursief', 'Een lijst']);
    expect(screen.queryByRole('button', { name: /Link/ })).toBeNull();
    expect(screen.queryByRole('radio')).toBeNull();
    expect(screen.queryByText(/Markdown/)).toBeNull();
    // Under it only where the text is shown.
    expect(screen.getByText('Shown on this page and in the Summary.')).toBeTruthy();
  });

  it('gives Markdown, never HTML, once the User changes the text, and the buttons call Milkdown’s own commands', async () => {
    const { bound } = write({ value: 'Leads per week' });
    const box = await text();
    expect(bound.value).toBe('Leads per week');
    await selectAll(box);
    await fireEvent.click(screen.getByRole('button', { name: 'Vet' }));
    expect(bound.value).toBe('**Leads per week**');
    await fireEvent.click(screen.getByRole('button', { name: 'Vet' }));
    await fireEvent.click(screen.getByRole('button', { name: 'Cursief' }));
    expect(bound.value).toBe('*Leads per week*');
    await fireEvent.click(screen.getByRole('button', { name: 'Cursief' }));
    // One kind of heading, as the Markdown text shows it; on a heading, back to text.
    await fireEvent.click(screen.getByRole('button', { name: 'Kop' }));
    expect(bound.value).toBe('### Leads per week');
    await fireEvent.click(screen.getByRole('button', { name: 'Kop' }));
    expect(bound.value).toBe('Leads per week');
    // In a list, its item leaves it: the button never makes a list in a list.
    await cursorAtEnd(box, box.querySelector('p')!);
    await fireEvent.click(screen.getByRole('button', { name: 'Een lijst' }));
    expect(bound.value).toBe('* Leads per week');
    await fireEvent.click(screen.getByRole('button', { name: 'Een lijst' }));
    expect(bound.value).toBe('Leads per week');
    expect(document.activeElement).toBe(box);
  });

  it('opens an older text as Data Hub shows it, and Data Hub shows it as before once it is saved (DEC-UX-416, TR-CO-12)', async () => {
    const { bound } = write({ value: OLDER });
    const box = await text();
    // The quote, the rule and the HTML as their text, the image as an exclamation mark and a link, one list, a space.
    expect([...box.children].map((block) => [block.tagName, block.textContent])).toEqual([
      ['H2', 'An older text'],
      ['P', 'A star and under for italic and bold, and a line that goes on in the next.'],
      ['UL', 'onetwoa list in a list'],
      ['P', '> A quote, written by hand.'],
      ['P', '---'],
      ['P', '!A picture and <b>HTML</b>, for R&D, Fish & chips.'],
      ['P', 'A line break by two spaces, and a link.'],
    ]);
    expect(box.querySelector('img, blockquote, hr, br:not(.ProseMirror-trailingBreak), b')).toBeNull();
    // Opened, the text is not written anew: only a change of the User gives Milkdown's way of writing it.
    expect(bound.value).toBe(OLDER);
    await paste(box, { 'text/plain': 'New' });
    expect(bound.value).toContain('R\\&D');
    // Read by the Markdown text, it is the text as Data Hub showed it, with the word pasted and `&amp;` as `&`.
    const before = OLDER.replace('## An older text', '## NewAn older text').replace('&amp;', '&');
    expect(parseMarkdown(bound.value)).toEqual(parseMarkdown(before));
  });

  it('keeps a pasted text to what Data Hub shows: a link keeps only its text, a link already there stays (DEC-UX-416)', async () => {
    const { bound } = write({ value: 'See [Lead sources](/collections/leads).' });
    const box = await text();
    await cursorAtEnd(box, box.querySelector('p')!);
    await paste(box, { 'text/plain': ' Also [the guide](https://example.org/guide), **now**.\n\n> A quote\n\n![A picture](https://example.org/a.png)' });
    // Pasted Markdown is read as a text of its own: the space it starts with goes, as at the start of any paragraph.
    expect(bound.value).toBe('See [Lead sources](/collections/leads).Also the guide, **now**.\n\n\\> A quote\n\n!A picture');
    await selectAll(box);
    await paste(box, { 'text/html': '<p>From a <a href="https://example.org">web page</a></p><ul><li>one<ul><li>two</li></ul></li></ul>', 'text/plain': 'From a web page' });
    expect(box.querySelector('a')).toBeNull();
    expect(bound.value.startsWith('From a web page')).toBe(true);
  });

  it('leaves Tab and Shift+Tab to the browser, which moves the focus, and does nothing with Ctrl+] in a list (DEC-UX-416)', async () => {
    const { bound } = write({ value: '* one\n* two' });
    const box = await text();
    await cursorAtEnd(box, box.querySelectorAll('li')[1]!);
    // Not prevented: the browser moves the focus on, or back, as anywhere.
    expect(await fireEvent.keyDown(box, { key: 'Tab' })).toBe(true);
    expect(await fireEvent.keyDown(box, { key: 'Tab', shiftKey: true })).toBe(true);
    expect(await fireEvent.keyDown(box, { key: ']', ctrlKey: true })).toBe(false);
    expect(box.querySelectorAll('ul').length).toBe(1);
    expect(bound.value).toBe('* one\n* two');
  });

  it('makes no list in a list by Milkdown’s keys for a list or by `- ` typed in one, which there stays text (DEC-UX-416)', async () => {
    const { bound } = write({ value: 'one\n\n* two' });
    const box = await text();
    await cursorAtEnd(box, box.querySelector('li')!);
    await fireEvent.keyDown(box, { key: '8', code: 'Digit8', ctrlKey: true, altKey: true });
    await fireEvent.keyDown(box, { key: '7', code: 'Digit7', ctrlKey: true, altKey: true });
    expect(box.querySelectorAll('ul, ol').length).toBe(1);
    expect(bound.value).toBe('one\n\n* two');
    // A new item, and `- ` typed at its start.
    await fireEvent.keyDown(box, { key: 'Enter' });
    await type('- three');
    expect(box.querySelectorAll('ul, ol').length).toBe(1);
    expect([...box.querySelectorAll('li')].map((item) => item.textContent)).toEqual(['two', '- three']);
    expect(parseMarkdown(bound.value)).toEqual(parseMarkdown('one\n\n* two\n* \\- three'));
    // Out of a list, they make one, as in Milkdown.
    await cursorAtEnd(box, box.querySelector('p')!);
    await fireEvent.keyDown(box, { key: '8', code: 'Digit8', ctrlKey: true, altKey: true });
    expect(bound.value.startsWith('* one')).toBe(true);
  });

  it('pastes a list in a list, from a web page or into an item, as items of the one list, and a line break as a space (DEC-UX-416)', async () => {
    const { bound } = write({ value: '* one\n* two' });
    const box = await text();
    await cursorAtEnd(box, box.querySelectorAll('li')[1]!);
    await fireEvent.keyDown(box, { key: 'Enter' });
    await paste(box, { 'text/plain': '* three\n  * four' });
    expect(box.querySelectorAll('ul').length).toBe(1);
    expect(bound.value).toBe('* one\n* two\n* three\n* four');
    await selectAll(box);
    await paste(box, {
      'text/html': '<ul><li>one<ul><li>two<ol><li>three</li></ol></li></ul></li></ul><p>A line<br>break</p><blockquote><p>A quote</p></blockquote><p><img src="https://example.org/a.png" alt="A picture">An image</p>',
      'text/plain': 'one two three A line break A quote An image',
    });
    expect(box.querySelectorAll('ul, ol').length).toBe(1);
    expect(box.querySelector('img, blockquote, br:not(.ProseMirror-trailingBreak)')).toBeNull();
    expect(bound.value).toBe('* one\n* two\n* three\n\nA line break\n\nA quote\n\nAn image');
  });

  it('draws a heading without an id, so that it never repeats an id of the page', async () => {
    write({ value: '### Leads\n\nText' });
    const box = await text();
    expect(box.querySelector('h3')?.hasAttribute('id')).toBe(false);
    await selectAll(box);
    await paste(box, { 'text/html': '<h2 id="main">Main</h2>', 'text/plain': 'Main' });
    expect(box.querySelector('h2')?.textContent).toBe('Main');
    expect(box.querySelector('[id]')).toBeNull();
  });

  it('counts the Markdown kept against its maximum length, refusing what makes it longer (DEC-UX-415)', async () => {
    const { bound } = write({ value: 'Twelve chars', maxlength: 16 });
    const box = await text();
    await selectAll(box);
    await fireEvent.click(screen.getByRole('button', { name: 'Vet' }));
    expect(bound.value).toBe('**Twelve chars**');
    // Italic would make it 18 characters of Markdown: refused.
    await fireEvent.click(screen.getByRole('button', { name: 'Cursief' }));
    expect(bound.value).toBe('**Twelve chars**');
    await fireEvent.click(screen.getByRole('button', { name: 'Vet' }));
    expect(bound.value).toBe('Twelve chars');
  });

  it('takes a text given from outside, puts the cursor in it from its id, and shows what to write while empty', async () => {
    const { bound, shown } = write({ value: 'Before', id: 'business-description', placeholder: 'What it represents' });
    const box = await text();
    await shown.rerender({ value: 'After **this**' });
    await vi.waitFor(() => expect(box.querySelector('strong')?.textContent).toBe('this'));
    // Given, it is no change of the User: nothing goes back.
    expect(bound.value).toBe('Before');
    document.getElementById('business-description')?.focus();
    expect(document.activeElement).toBe(box);
    expect(box.getAttribute('data-placeholder')).toBe('What it represents');
  });
});
