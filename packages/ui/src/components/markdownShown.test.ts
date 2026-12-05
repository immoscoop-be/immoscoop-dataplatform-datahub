import { fromMarkdown } from 'mdast-util-from-markdown';
import { describe, expect, it } from 'vitest';
import { asShown, type MarkdownNode } from './markdownShown.js';

/** A text read as remark reads it for Milkdown, then made into what Data Hub shows of it; without the places read. */
function shown(source: string): unknown {
  const tree = fromMarkdown(source) as unknown as MarkdownNode;
  asShown(tree, source);
  const bare = (node: MarkdownNode): unknown => {
    const { position: _position, ...rest } = node;
    return rest.children ? { ...rest, children: rest.children.map(bare) } : rest;
  };
  return bare(tree);
}

const text = (value: string) => ({ type: 'text', value });
const paragraph = (...children: unknown[]) => ({ type: 'paragraph', children });
const item = (value: string) => ({ type: 'listItem', spread: false, checked: null, children: [paragraph(text(value))] });

describe('a text opened or pasted in the Markdown editor, as Data Hub shows it (DEC-UX-416, TR-CO-12)', () => {
  it('keeps a quote, a rule and HTML as the text they were written as', () => {
    expect(shown('> A quote,\n> written by hand.\n\n---\n\n<div>\nA block\n</div>\n\nSome <b>HTML</b>.')).toEqual({
      type: 'root',
      children: [
        paragraph(text('> A quote, > written by hand.')),
        paragraph(text('---')),
        paragraph(text('<div> A block </div>')),
        paragraph(text('Some '), text('<b>'), text('HTML'), text('</b>'), text('.')),
      ],
    });
  });

  it('makes an image an exclamation mark and a link, and one without words the text it was written as', () => {
    expect(shown('See ![A picture](https://example.org/a.png "A title") and ![](https://example.org/b.png).')).toEqual({
      type: 'root',
      children: [
        paragraph(
          text('See '),
          text('!'),
          { type: 'link', url: 'https://example.org/a.png', title: 'A title', children: [text('A picture')] },
          text(' and '),
          text('![](https://example.org/b.png)'),
          text('.'),
        ),
      ],
    });
  });

  it('makes the items of a list in a list items of the one list, in their order', () => {
    expect(shown('* one\n  * two\n    * three\n  * four\n* five')).toEqual({
      type: 'root',
      children: [{ type: 'list', ordered: false, start: null, spread: false, children: [item('one'), item('two'), item('three'), item('four'), item('five')] }],
    });
  });

  it('makes a line break within a paragraph a space, as Data Hub reads the lines of a paragraph', () => {
    expect(shown('A line break  \nby two spaces, a backslash\\\nand a line\nthat goes on.')).toEqual({
      type: 'root',
      children: [paragraph(text('A line break'), text(' '), text('by two spaces, a backslash'), text(' '), text('and a line that goes on.'))],
    });
  });

  it('leaves headings, bold, italic, code, a block of code and links as they are', () => {
    const source = '### What it counts\n\nThe **credit leads**, _per_ `lead_source`; see [Lead sources](/collections/leads).\n\n```\nselect *\n  from leads\n```';
    const before = fromMarkdown(source) as unknown as MarkdownNode;
    const after = fromMarkdown(source) as unknown as MarkdownNode;
    asShown(after, source);
    expect(after).toEqual(before);
  });
});
