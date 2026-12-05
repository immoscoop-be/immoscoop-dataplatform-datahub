/* The Markdown editor of Data Hub, WYSIWYG (DEC-UX-415), for the prototypes: a text is formatted while it is written,
   with Milkdown 7.23.1 (vendor/milkdown-7.23.1.js), so there is no Write and Preview. It takes over what Milkdown
   offers: Markdown formats as it is typed, Milkdown's keys, its clipboard and its history. Four buttons call
   Milkdown's own commands: a heading, bold, italic, a list. No link can be added: no button, no window, no key.
   The parts of Milkdown for what the Markdown text of Data Hub does not show are left out: quotes, rules, images,
   HTML, a line break within a paragraph, and the commands that add a link.

   Left out alone, Milkdown would refuse an older text that holds one of those, and pasting or Tab would still bring
   in what Data Hub does not show. The small step of Data Hub's own that keeps it to what Data Hub shows is drawn as
   a proposal (OP-UX-159), marked "the step of our own" below: what Data Hub does not show becomes what Data Hub
   shows of it, a quote, a rule or HTML the text it was written as, an image an exclamation mark and a link, a list
   in a list items of the one list, a line break within a paragraph a space; a pasted link keeps only its text; Tab
   in a list does nothing. With { asIs: true } the editor is Milkdown as it comes, to compare.

   window.MdEditor.mount(host, { value, label, note, placeholder, onChange, asIs }) returns { markdown(), set(md) }. */
(() => {
  const { core, commonmark: cm, history, listener, clipboard, utils } = window.MilkdownKit;

  // Milkdown's parts for what Data Hub does not show, and for adding a link (DEC-UX-415).
  const LEFT_OUT = new Set([
    cm.blockquoteAttr, cm.blockquoteSchema, cm.blockquoteKeymap, cm.wrapInBlockquoteCommand, cm.wrapInBlockquoteInputRule,
    cm.hrAttr, cm.hrSchema, cm.insertHrCommand, cm.insertHrInputRule,
    cm.imageAttr, cm.imageSchema, cm.insertImageCommand, cm.updateImageCommand, cm.insertImageInputRule,
    cm.htmlAttr, cm.htmlSchema, cm.remarkHtmlTransformer,
    cm.hardbreakAttr, cm.hardbreakSchema, cm.hardbreakKeymap, cm.insertHardbreakCommand,
    cm.hardbreakClearMarkPlugin, cm.hardbreakFilterNodes, cm.hardbreakFilterPlugin, cm.remarkLineBreak,
    cm.toggleLinkCommand, cm.updateLinkCommand,
  ].flat());
  const shown = cm.commonmark.filter((plugin) => !LEFT_OUT.has(plugin));

  // The step of our own (OP-UX-159), 1: what Data Hub does not show becomes what Data Hub shows of it.
  const BLOCK = new Set(['root', 'listItem']);
  const oneList = (item) => {
    const inner = (item.children ?? []).filter((c) => c.type === 'list');
    item.children = (item.children ?? []).filter((c) => c.type !== 'list');
    return [item, ...inner.flatMap((list) => list.children.flatMap(oneList))];
  };
  const asWritten = utils.$remark('dataHubAsWritten', () => () => (tree, file) => {
    const source = String(file ?? '');
    const written = (node) => (node.position ? source.slice(node.position.start.offset, node.position.end.offset) : '');
    const walk = (node) => {
      if (!Array.isArray(node.children)) return;
      node.children = node.children.flatMap((child) => {
        if (['blockquote', 'thematicBreak', 'html'].includes(child.type)) {
          const text = { type: 'text', value: written(child).replace(/\s*\n\s*/g, ' ') };
          return BLOCK.has(node.type) ? [{ type: 'paragraph', children: [text] }] : [text];
        }
        if (child.type === 'image') return [{ type: 'text', value: '!' }, { type: 'link', url: child.url, title: child.title ?? null, children: [{ type: 'text', value: child.alt ?? '' }] }];
        if (child.type === 'list') child.children = child.children.flatMap(oneList);
        if (child.type === 'break') return [{ type: 'text', value: ' ' }];
        if (child.type === 'text') child.value = child.value.replace(/[ \t]*\n[ \t]*/g, ' ');
        walk(child);
        return [child];
      });
    };
    walk(tree);
  });

  // The step of our own, 2: a pasted link keeps only its text; a link already in the text stays.
  let pasting = false;
  const noNewLinks = utils.$prose(() => new window.MilkdownKit.state.Plugin({
    props: { handleDOMEvents: { paste: () => { pasting = true; return false; } } },
    appendTransaction(trs, before, after) {
      if (!pasting || !trs.some((tr) => tr.docChanged)) return null;
      pasting = false;
      const link = after.schema.marks.link;
      const from = Math.min(before.selection.from, after.selection.from);
      return link ? after.tr.removeMark(from, after.selection.to, link) : null;
    },
  }));

  // The step of our own, 3: Tab and Ctrl+] in a list do nothing, as Data Hub shows no list in a list.
  const inList = (state) => { const $from = state.selection.$from; for (let d = $from.depth; d > 0; d--) if ($from.node(d).type.name === 'list_item') return true; return false; };
  const noNesting = utils.$useKeymap('dataHubNoNesting', { NoNesting: { shortcuts: ['Tab', 'Mod-]'], priority: 100, command: () => (state) => inList(state) } });

  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const BUTTONS = [
    { key: 'heading', icon: 'ph-text-h', label: 'Heading' },
    { key: 'bold', icon: 'ph-text-b', label: 'Bold' },
    { key: 'italic', icon: 'ph-text-italic', label: 'Italic' },
    { key: 'list', icon: 'ph-list-bullets', label: 'A list' },
  ];
  const within = (state, name) => { const $from = state.selection.$from; for (let d = $from.depth; d >= 0; d--) if ($from.node(d).type.name === name) return true; return false; };

  async function mount(host, { value = '', label = 'the text', note = '', placeholder = '', onChange, asIs = false } = {}) {
    host.innerHTML = `<div class="mde"><div class="md-bar" role="toolbar" aria-label="Format ${esc(label)}">${BUTTONS.map((b) => `<button type="button" class="icon-btn" data-do="${b.key}" aria-label="${b.label}" title="${b.label}"><i class="ph ${b.icon}" aria-hidden="true"></i></button>`).join('')}</div><div class="mde-body"></div></div>${note ? `<p class="mde-note">${esc(note)}</p>` : ''}`;
    let markdown = value;
    const editor = core.Editor.make()
      .config((ctx) => {
        ctx.set(core.rootCtx, host.querySelector('.mde-body'));
        ctx.set(core.defaultValueCtx, value);
        ctx.update(core.editorViewOptionsCtx, (prev) => ({ ...prev, attributes: { class: 'md mde-doc', role: 'textbox', 'aria-multiline': 'true', 'aria-label': label, 'data-placeholder': placeholder, spellcheck: 'true' } }));
        ctx.get(listener.listenerCtx).markdownUpdated((_ctx, md) => { markdown = md; onChange?.(md); });
      })
      .use(asIs ? cm.commonmark : [...shown, asWritten, noNewLinks, noNesting].flat())
      .use(history.history).use(listener.listener).use(clipboard.clipboard);
    await editor.create();
    markdown = editor.action(utils.getMarkdown()); // as it would be kept, once saved
    const run = (command, payload) => editor.action(utils.callCommand(command.key, payload));
    const state = () => editor.action((ctx) => ctx.get(core.editorViewCtx).state);
    const act = {
      heading: () => run(cm.wrapInHeadingCommand, within(state(), 'heading') ? 0 : 3),
      bold: () => run(cm.toggleStrongCommand),
      italic: () => run(cm.toggleEmphasisCommand),
      list: () => (within(state(), 'bullet_list') ? run(cm.liftListItemCommand) : run(cm.wrapInBulletListCommand)),
    };
    host.querySelectorAll('[data-do]').forEach((button) => {
      button.addEventListener('mousedown', (e) => e.preventDefault()); // keep the selection in the text
      button.addEventListener('click', () => { act[button.dataset.do](); editor.action((ctx) => ctx.get(core.editorViewCtx).focus()); });
    });
    return { markdown: () => markdown, set: (md) => editor.action(utils.replaceAll(md)) };
  }

  window.MdEditor = { mount };
})();
