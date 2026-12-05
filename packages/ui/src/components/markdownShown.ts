/**
 * The step of Data Hub's own in the Markdown editor that keeps a text to what the Markdown text of Data Hub shows
 * (DEC-UX-416, TR-CO-12), apart from Milkdown so that it is tested on its own. Milkdown reads a text with remark; this
 * makes what remark read of it into what Data Hub shows of it, when a text is opened and when one is pasted.
 */

/** A node of the tree remark reads a text into (mdast), as far as the step needs it. */
export interface MarkdownNode {
  type: string;
  value?: string;
  url?: string;
  title?: string | null;
  alt?: string | null;
  children?: MarkdownNode[];
  position?: { start: { offset?: number }; end: { offset?: number } };
}

/** What Data Hub shows as the text it was written as: a quote, a rule and HTML. */
const AS_WRITTEN = new Set(['blockquote', 'thematicBreak', 'html']);
/** Where a block stands, so that such a text becomes a paragraph there, and a piece of a line elsewhere. */
const BLOCKS = new Set(['root', 'listItem']);

/** An item of a list and, after it, the items of every list in it: one list. */
function oneList(item: MarkdownNode): MarkdownNode[] {
  const children = item.children ?? [];
  item.children = children.filter((child) => child.type !== 'list');
  return [item, ...children.filter((child) => child.type === 'list').flatMap((list) => (list.children ?? []).flatMap(oneList))];
}

/**
 * Makes a text, as remark read it from `source`, into what Data Hub shows of it: a quote, a rule or HTML the text it was
 * written as, an image an exclamation mark and a link, a list in a list items of the one list, and a line break within a
 * paragraph a space. Headings, paragraphs, lists, bold, italic, code and links stay as they are.
 */
export function asShown(tree: MarkdownNode, source: string): void {
  const written = (node: MarkdownNode) => source.slice(node.position?.start.offset ?? 0, node.position?.end.offset ?? 0).replace(/\s*\n\s*/g, ' ');
  const walk = (node: MarkdownNode) => {
    node.children = node.children?.flatMap((child): MarkdownNode[] => {
      if (AS_WRITTEN.has(child.type) || (child.type === 'image' && !child.alt)) {
        const text = { type: 'text', value: written(child) };
        if (!text.value) return [];
        return BLOCKS.has(node.type) ? [{ type: 'paragraph', children: [text] }] : [text];
      }
      if (child.type === 'image') return [{ type: 'text', value: '!' }, { type: 'link', url: child.url, title: child.title ?? null, children: [{ type: 'text', value: child.alt ?? '' }] }];
      if (child.type === 'break') return [{ type: 'text', value: ' ' }];
      if (child.type === 'text') child.value = child.value?.replace(/[ \t]*\n[ \t]*/g, ' ');
      if (child.type === 'list') child.children = child.children?.flatMap(oneList);
      walk(child);
      return [child];
    });
  };
  walk(tree);
}
