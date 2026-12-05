/**
 * Writing in the Markdown editor in a test (TR-CO-11). jsdom types nothing into a text that edits itself, as Milkdown's
 * does: a test pastes Markdown, as from the clipboard, and puts the cursor where a click would.
 */
import { tick } from 'svelte';

/** Pastes, as from the clipboard: Markdown as plain text, or a part of a web page as HTML with its text. */
export async function paste(box: HTMLElement, data: Readonly<Record<string, string>>): Promise<void> {
  const event = new Event('paste', { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'clipboardData', { value: { getData: (type: string) => data[type] ?? '', types: Object.keys(data) } });
  box.dispatchEvent(event);
  await tick();
}

/** Selects the whole text, as Ctrl+A does. */
export async function selectAll(box: HTMLElement): Promise<void> {
  box.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', ctrlKey: true, bubbles: true, cancelable: true }));
  await tick();
}

/** Writes Markdown in place of the whole text. */
export async function writeIn(box: HTMLElement, markdown: string): Promise<void> {
  await selectAll(box);
  await paste(box, { 'text/plain': markdown });
}

/**
 * Types a text, letter by letter, where the cursor is, as the browser does: it changes the text on the page, and the
 * editor reads the change, through Milkdown's rules for what is typed.
 */
export async function type(text: string): Promise<void> {
  for (const char of text) {
    const selection = document.getSelection()!;
    let node = selection.anchorNode!;
    let offset = selection.anchorOffset;
    if (node.nodeType !== Node.TEXT_NODE) {
      // An empty line: the browser writes a text in it.
      const written = document.createTextNode('');
      node.insertBefore(written, node.childNodes[offset] ?? null);
      node = written;
      offset = 0;
    }
    (node as Text).insertData(offset, char);
    selection.collapse(node, offset + 1);
    await new Promise((read) => setTimeout(read, 0));
  }
}

/** Puts the cursor at the end of the text of a block, as a click does: the browser moves it, and the editor reads it. */
export async function cursorAtEnd(box: HTMLElement, block: Element): Promise<void> {
  box.focus();
  const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
  let last: Node | null = null;
  while (walker.nextNode()) last = walker.currentNode;
  if (last) document.getSelection()?.collapse(last, last.textContent?.length ?? 0);
  document.dispatchEvent(new Event('selectionchange'));
  await tick();
}
