/* The Markdown text of Data Hub, for the prototypes: how the app reads a text in Markdown and shows it (Markdown text,
   DEC-UX-158, TR-CO-08). The reading is the parser of the app, packages/ui/src/foundations/markdown.ts, with its types
   taken out by esbuild on 2026-12-05 and nothing else changed; the showing follows MarkdownText.svelte. So a drawing
   shows a text as Data Hub does, never as another reader would. Two proposals, each switched on by its option: with
   notes, a Note Code such as GAP-187 shows as its chip (OP-UX-156); with allEscapes, a backslash before any
   punctuation mark keeps that mark as it is, as CommonMark has it, where the app keeps only some (OP-UX-159).
   window.MarkdownText = { parse, html(source, { notes, allEscapes }) }. */
(() => {
  let ESCAPABLE = /[\\`*_[\]()#+\-.!>]/;
  const WORD = /[\p{L}\p{N}]/u;
  const isWord = (char) => char !== void 0 && WORD.test(char);
  const isSpace = (char) => char === void 0 || /\s/.test(char);
  function safeHref(address) {
    const href = address.trim();
    return /^(https?:\/\/|mailto:)\S+$/i.test(href) || /^\/(?!\/)\S*$/.test(href) ? href : null;
  }
  function closing(text, from, marker) {
    for (let at = from; at <= text.length - marker.length; at++) {
      const char = text[at];
      if (char === "\\") {
        at++;
        continue;
      }
      if (char === "`") {
        const end = text.indexOf("`", at + 1);
        if (end > at) at = end;
        continue;
      }
      if (!text.startsWith(marker, at)) continue;
      if (marker.length === 1 && text[at + 1] === marker) {
        at++;
        continue;
      }
      if (isSpace(text[at - 1])) continue;
      if (marker[0] === "_" && isWord(text[at + marker.length])) continue;
      return at;
    }
    return -1;
  }
  function parseInline(text) {
    const pieces = [];
    let plain = "";
    const flush = () => {
      if (plain) pieces.push({ kind: "text", text: plain });
      plain = "";
    };
    let at = 0;
    while (at < text.length) {
      const char = text[at];
      if (char === "\\" && at + 1 < text.length && ESCAPABLE.test(text[at + 1])) {
        plain += text[at + 1];
        at += 2;
        continue;
      }
      if (char === "`") {
        const end = text.indexOf("`", at + 1);
        if (end > at + 1) {
          flush();
          pieces.push({ kind: "code", text: text.slice(at + 1, end) });
          at = end + 1;
          continue;
        }
      }
      if (char === "*" || char === "_") {
        const double = text[at + 1] === char;
        const marker = double ? char + char : char;
        const inside = at + marker.length;
        const opens = !isSpace(text[inside]) && !(char === "_" && isWord(text[at - 1]));
        const end = opens ? closing(text, inside, marker) : -1;
        if (end > inside) {
          flush();
          const children = parseInline(text.slice(inside, end));
          pieces.push(double ? { kind: "strong", children } : { kind: "em", children });
          at = end + marker.length;
          continue;
        }
        plain += marker;
        at += marker.length;
        continue;
      }
      if (char === "[") {
        const link = /^\[([^\]]+)\]\(((?:[^()\s]|\([^()\s]*\))+)\)/.exec(text.slice(at));
        if (link) {
          flush();
          const href = safeHref(link[2]);
          const children = parseInline(link[1]);
          if (href) {
            pieces.push({ kind: "link", href, children });
          } else {
            pieces.push(...children);
          }
          at += link[0].length;
          continue;
        }
      }
      plain += char;
      at++;
    }
    flush();
    return pieces.reduce((joined, piece) => {
      const last = joined.at(-1);
      if (last?.kind === "text" && piece.kind === "text") {
        joined[joined.length - 1] = { kind: "text", text: last.text + piece.text };
      } else {
        joined.push(piece);
      }
      return joined;
    }, []);
  }
  function parseMarkdown(source) {
    const lines = source.replace(/\r\n?/g, "\n").split("\n");
    const blocks = [];
    let paragraph = [];
    let list = null;
    const endParagraph = () => {
      if (paragraph.length > 0) blocks.push({ kind: "paragraph", content: parseInline(paragraph.join(" ")) });
      paragraph = [];
    };
    const endList = () => {
      if (list) blocks.push({ kind: "list", ordered: list.ordered, items: list.items.map(parseInline) });
      list = null;
    };
    for (let index = 0; index < lines.length; index++) {
      const line = lines[index];
      if (/^\s{0,3}```/.test(line)) {
        endParagraph();
        endList();
        const code = [];
        for (index++; index < lines.length && !/^\s{0,3}```/.test(lines[index]); index++) code.push(lines[index]);
        blocks.push({ kind: "code", text: code.join("\n") });
        continue;
      }
      if (line.trim() === "") {
        endParagraph();
        endList();
        continue;
      }
      const heading = /^\s{0,3}#{1,6}\s+(.*?)(\s+#+)?\s*$/.exec(line);
      if (heading) {
        endParagraph();
        endList();
        blocks.push({ kind: "heading", content: parseInline(heading[1]) });
        continue;
      }
      const item = /^\s{0,3}(?:([-*+])|\d{1,9}[.)])\s+(.*)$/.exec(line);
      if (item) {
        endParagraph();
        const ordered = item[1] === void 0;
        if (list && list.ordered !== ordered) endList();
        list ??= { ordered, items: [] };
        list.items.push(item[2]);
        continue;
      }
      if (list && /^\s/.test(line)) {
        list.items[list.items.length - 1] += ` ${line.trim()}`;
        continue;
      }
      endList();
      paragraph.push(line.trim());
    }
    endParagraph();
    endList();
    return blocks;
  }

  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const TYPES = { OBS: ['t-obs', 'ph-fill ph-eye', 'Observation'], GAP: ['t-gap', 'ph ph-circle-dashed', 'Gap'], ISS: ['t-iss', 'ph-fill ph-warning', 'Issue'] };
  const chips = (text) => esc(text).replace(/\b(OBS|GAP|ISS)-(\d+)\b/g, (code, type) => `<span class="ncode ${TYPES[type][0]}" title="${TYPES[type][2]} ${code}"><i class="${TYPES[type][1]}" aria-hidden="true"></i><span class="mono">${code}</span></span>`);
  function pieces(content, notes) {
    return content.map((piece) => {
      if (piece.kind === 'text') return notes ? chips(piece.text) : esc(piece.text);
      if (piece.kind === 'code') return `<code>${esc(piece.text)}</code>`;
      if (piece.kind === 'strong') return `<strong>${pieces(piece.children, notes)}</strong>`;
      if (piece.kind === 'em') return `<em>${pieces(piece.children, notes)}</em>`;
      return `<a href="${esc(piece.href)}"${/^\//.test(piece.href) ? '' : ' target="_blank" rel="noopener noreferrer"'}>${pieces(piece.children, notes)}</a>`;
    }).join('');
  }
  const ALL = /[!-\/:-@[-`{-~]/; // every ASCII punctuation mark, as CommonMark escapes it
  function html(source, { notes = false, allEscapes = false } = {}) {
    const app = ESCAPABLE;
    if (allEscapes) ESCAPABLE = ALL;
    try { return shown(source, notes); } finally { ESCAPABLE = app; }
  }
  function shown(source, notes) {
    return `<div class="md">${parseMarkdown(source).map((block) => {
      if (block.kind === 'heading') return `<h3>${pieces(block.content, notes)}</h3>`;
      if (block.kind === 'paragraph') return `<p>${pieces(block.content, notes)}</p>`;
      if (block.kind === 'code') return `<pre><code>${esc(block.text)}</code></pre>`;
      const tag = block.ordered ? 'ol' : 'ul';
      return `<${tag}>${block.items.map((item) => `<li>${pieces(item, notes)}</li>`).join('')}</${tag}>`;
    }).join('')}</div>`;
  }
  window.MarkdownText = { parse: parseMarkdown, html };
})();
