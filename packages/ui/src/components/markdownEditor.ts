/**
 * The Markdown editor's Milkdown (DEC-UX-415, TR-CO-11): its core with the commonmark preset, history and clipboard, and
 * only the parts of what the Markdown text of Data Hub shows; no part to add a link. The steps of Data Hub's own that keep
 * a text to what Data Hub shows (DEC-UX-416, TR-CO-12) are marked below. MarkdownEditor.svelte draws it.
 */
import { type CmdKey, commandsCtx, defaultValueCtx, Editor, editorViewCtx, editorViewOptionsCtx, rootCtx, serializerCtx } from '@milkdown/core';
import type { Ctx, MilkdownPlugin } from '@milkdown/ctx';
import { clipboard } from '@milkdown/plugin-clipboard';
import { history } from '@milkdown/plugin-history';
import * as cm from '@milkdown/preset-commonmark';
import type { Node as ProseNode } from '@milkdown/prose/model';
import { type EditorState, Plugin, TextSelection } from '@milkdown/prose/state';
import { liftTarget } from '@milkdown/prose/transform';
import { $prose, $remark, $useKeymap, replaceAll } from '@milkdown/utils';
import { asShown, type MarkdownNode } from './markdownShown.js';

/** Milkdown's parts for what the Markdown text of Data Hub does not show, and for adding a link. */
const LEFT_OUT = new Set<MilkdownPlugin>(
  [
    cm.blockquoteAttr, cm.blockquoteSchema, cm.blockquoteKeymap, cm.wrapInBlockquoteCommand, cm.wrapInBlockquoteInputRule,
    cm.hrAttr, cm.hrSchema, cm.insertHrCommand, cm.insertHrInputRule,
    cm.imageAttr, cm.imageSchema, cm.insertImageCommand, cm.updateImageCommand, cm.insertImageInputRule,
    cm.htmlAttr, cm.htmlSchema, cm.remarkHtmlTransformer,
    cm.hardbreakAttr, cm.hardbreakSchema, cm.hardbreakKeymap, cm.insertHardbreakCommand,
    cm.hardbreakClearMarkPlugin, cm.hardbreakFilterNodes, cm.hardbreakFilterPlugin, cm.remarkLineBreak,
    // An empty line, which Milkdown keeps as the HTML `<br />`: Data Hub would show it as that text.
    cm.remarkPreserveEmptyLinePlugin,
    cm.toggleLinkCommand, cm.updateLinkCommand,
    // The id Milkdown gives a heading, which may be an id of the page as well.
    cm.syncHeadingIdPlugin,
  ].flat(),
);
// A heading drawn without an id, so that it never repeats an id of the page.
const heading = cm.headingSchema.extendSchema((before) => (ctx) => ({
  ...before(ctx),
  toDOM: (node) => [`h${node.attrs['level']}`, ctx.get(cm.headingAttr.key)(node), 0],
}));
const SHOWN = cm.commonmark
  .filter((plugin) => !LEFT_OUT.has(plugin))
  .map((plugin) => (plugin === cm.headingSchema.ctx ? heading.ctx : plugin === cm.headingSchema.node ? heading.node : plugin));

/** Whether the cursor, or the start of what is selected, stands in a node of that kind; all selected counts from its first text. */
function isIn(state: EditorState, name: string): boolean {
  const { $from } = TextSelection.between(state.selection.$from, state.selection.$to);
  for (let depth = $from.depth; depth >= 0; depth--) if ($from.node(depth).type.name === name) return true;
  return false;
}

// The step of Data Hub's own, 1: a text opened or pasted becomes what Data Hub shows of it (markdownShown.ts).
const opened = $remark('dataHubAsShown', () => () => (tree, file) => asShown(tree as unknown as MarkdownNode, String(file)));
// 2: a pasted link keeps only its text, as no link can be added; a link already in the text stays.
const pasted = $prose(() => {
  let pasting = false;
  return new Plugin({
    props: {
      handleDOMEvents: {
        paste: () => {
          pasting = true;
          queueMicrotask(() => (pasting = false));
          return false;
        },
      },
    },
    appendTransaction: (transactions, before, after) => {
      const link = after.schema.marks['link'];
      if (!pasting || !link || !transactions.some((tr) => tr.docChanged)) return null;
      pasting = false;
      return after.tr.removeMark(Math.min(before.selection.from, after.selection.from), after.selection.to, link);
    },
  });
});
// 3: no list in a list, as Data Hub shows none. Tab and Shift+Tab are left to the browser, which moves the focus:
// Milkdown's keys for them are taken off below. Ctrl+] does nothing in a list. Milkdown's keys for a list and `- ` typed
// make none in an item, as an item starts with its text.
const unnested = $useKeymap('dataHubUnnested', { Unnested: { shortcuts: ['Mod-]'], priority: 100, command: () => (state) => isIn(state, 'list_item') } });
// 4: whatever else brings a list in a list, a paste in a list or of a web page, or dragging, its items become items of
// the one list, as Data Hub shows them.
const oneList = $prose(
  () =>
    new Plugin({
      appendTransaction: (transactions, _before, state) => {
        if (!transactions.some((tr) => tr.docChanged)) return null;
        const tr = state.tr;
        for (let nested = nestedList(tr.doc); nested !== undefined; nested = nestedList(tr.doc)) {
          const range = tr.doc.resolve(nested + 1).blockRange(tr.doc.resolve(nested + tr.doc.nodeAt(nested)!.nodeSize - 1));
          const target = range && liftTarget(range);
          if (!range || target === null || target === undefined) break;
          tr.lift(range, target);
        }
        return tr.docChanged ? tr : null;
      },
    }),
);

/** Where the first list in a list item is, if there is one. */
function nestedList(doc: ProseNode): number | undefined {
  let found: number | undefined;
  doc.descendants((node, pos, parent) => {
    if (found !== undefined) return false;
    if (parent?.type.name === 'list_item' && node.type.name.endsWith('_list')) found = pos;
    return found === undefined;
  });
  return found;
}

/** The four buttons, each Milkdown's own command. */
export type Format = 'heading' | 'bold' | 'italic' | 'list';

export interface WrittenText {
  /** Puts the cursor in the text, at once or as soon as it is there. */
  focus(): void;
  /** Formats what is selected, as its button does. */
  format(what: Format): void;
  /** Puts in a text given from outside, which is no change of the User. */
  replace(markdown: string): void;
  destroy(): void;
}

/**
 * Writes a text in Markdown in `root`. `onchange` is given the Markdown at each change of the User, as Milkdown writes it,
 * without white space at its ends, as it is saved; a text opened is given back only once it changes. A maximum length
 * counts that Markdown: what would make it longer than `maxlength()` is refused, as a text area does.
 */
export function writeMarkdown(
  root: HTMLElement,
  options: {
    value: string;
    label: string;
    placeholder: string;
    maxlength: () => number | undefined;
    onchange: (markdown: string) => void;
    onkeydown: (event: KeyboardEvent) => void;
    autofocus: boolean;
  },
): WrittenText {
  let kept = options.value;
  let syncing = false;
  let ready: Editor | undefined;
  let wanted = options.autofocus;
  let gone = false;

  let last: { doc: ProseNode; markdown: string } | undefined;
  const markdownOf = (ctx: Ctx, doc: ProseNode): string => {
    if (last?.doc !== doc) last = { doc, markdown: ctx.get(serializerCtx)(doc).trim() };
    return last.markdown;
  };
  const keeping = $prose(
    (ctx) =>
      new Plugin({
        filterTransaction: (tr) => {
          const max = options.maxlength();
          if (syncing || max === undefined || !tr.docChanged) return true;
          const length = markdownOf(ctx, tr.doc).length;
          return length <= max || length < kept.length;
        },
        view: () => ({
          update: (view, before) => {
            if (syncing || view.state.doc.eq(before.doc)) return;
            kept = markdownOf(ctx, view.state.doc);
            options.onchange(kept);
          },
        }),
      }),
  );

  const editor = Editor.make()
    .config((ctx) => {
      ctx.set(rootCtx, root);
      ctx.set(defaultValueCtx, options.value);
      ctx.update(cm.listItemKeymap.key, (keys) => ({
        ...keys,
        SinkListItem: { ...keys.SinkListItem, shortcuts: [] },
        LiftListItem: { ...keys.LiftListItem, shortcuts: ['Mod-['] },
      }));
      ctx.update(editorViewOptionsCtx, (before) => ({
        ...before,
        // A line break of a web page pasted is a space, as Data Hub reads one.
        transformPastedHTML: (html) => html.replace(/<br\b[^>]*>/gi, ' '),
        attributes: { class: 'doc', role: 'textbox', 'aria-multiline': 'true', 'aria-label': options.label, 'data-placeholder': options.placeholder, spellcheck: 'true' },
        handleKeyDown: (_view, event) => {
          options.onkeydown(event);
          return false;
        },
      }));
    })
    .use([SHOWN, opened, pasted, unnested, oneList, keeping, history, clipboard].flat());

  const focus = () => {
    if (ready) ready.action((ctx) => ctx.get(editorViewCtx).focus());
    else wanted = true;
  };
  const put = (markdown: string) => {
    syncing = true;
    ready?.action(replaceAll(markdown));
    syncing = false;
  };
  void editor.create().then(() => {
    if (gone) return;
    ready = editor;
    // A text given while it was being made.
    if (kept !== options.value) put(kept);
    if (wanted) focus();
  });

  const run = <T>(key: CmdKey<T>, payload?: T) => {
    ready?.action((ctx) => ctx.get(commandsCtx).call(key, payload));
    focus();
  };
  const within = (name: string) => ready?.action((ctx) => isIn(ctx.get(editorViewCtx).state, name)) ?? false;
  const FORMATS: Record<Format, () => void> = {
    // A heading as the Markdown text shows it, one kind of heading; on a heading, back to text.
    heading: () => run(cm.wrapInHeadingCommand.key, within('heading') ? 0 : 3),
    bold: () => run(cm.toggleStrongCommand.key),
    italic: () => run(cm.toggleEmphasisCommand.key),
    // In a list, its item leaves it, so that the button never makes a list in a list.
    list: () => run(within('list_item') ? cm.liftListItemCommand.key : cm.wrapInBulletListCommand.key),
  };

  return {
    focus,
    format: (what) => FORMATS[what](),
    replace: (markdown) => {
      if (markdown === kept) return;
      kept = markdown;
      put(markdown);
    },
    destroy: () => {
      gone = true;
      ready = undefined;
      void editor.destroy();
    },
  };
}
