<script module lang="ts">
  /** A column the editor suggests: of a Resource of the query, with its type and its descriptions (DEC-UX-115). */
  export interface Suggestion {
    name: string;
    type: string | null;
    /** The Display Name of its Resource. */
    resource: string;
    /** Partition or cluster column: these come first, marked as such (FR-SR-42). */
    role: { kind: 'partition' } | { kind: 'cluster'; place: number } | null;
    description: string;
    businessDescription: string;
    /** A column of a table outside Data Hub: it has no Owner, so no Business Description (FR-SR-62). */
    outside?: boolean;
    /** Where its description comes from: BigQuery for a table only BigQuery knows (DEC-UX-368); dbt otherwise. */
    from?: 'bigquery';
  }

  /**
   * A Resource the editor suggests after `from` and `join` by its Display Name: one of the query
   * (DEC-UX-148), or another the User may use, which is a new query (DEC-UX-155).
   */
  export interface TableSuggestion {
    id: string;
    name: string;
    /** The full name of its table, in its own case, which the SQL gets, quoted. */
    fullName: string;
    /** Not one of the query's: picking it starts a new query with it (DEC-UX-73). */
    other?: boolean;
    /** A table outside Data Hub that a power user's query reads: Info explains it, never suggested (FR-SR-62). */
    outside?: boolean;
  }

  /** Whether the text before a word asks for a table: it follows `from` or `join` (DEC-UX-148). */
  export const AFTER_TABLE = /\b(?:from|join)\s+$/i;

  /** A Parameter the editor suggests after `@`: its name, its type in BigQuery and its value (DEC-UX-71). */
  export interface ParameterSuggestion {
    name: string;
    type: string;
    value: string;
  }

  /**
   * A stretch of the SQL that stands out as an error: a table outside the Resources of the query, or an
   * `@name` that is not a Parameter, which a click defines.
   */
  export interface ErrorMark {
    from: number;
    to: number;
    message: string;
    kind?: 'outside' | 'undefined';
  }

  /** Where a word stands on the screen, to show what it explains next to it. */
  export interface At {
    left: number;
    right: number;
    top: number;
    bottom: number;
  }

  /**
   * What Info on a selected word of the SQL explains (DEC-UX-372): a Parameter, a Resource the User sees by the
   * name of its table, or a field of the Resources of the query. Each such word has a dotted line (DEC-UX-222).
   */
  export type Explained =
    | { kind: 'parameter'; name: string; at: At }
    | { kind: 'table'; table: TableSuggestion; at: At }
    | { kind: 'field'; name: string; at: At };

  /** The word the cursor is on that Info explains, by its kind and the name it is shown by (DEC-UX-238). */
  export interface AtCursor {
    kind: Explained['kind'];
    name: string;
    /** The name of a table outside Data Hub, which has no Summary (FR-SR-62). */
    outside?: boolean;
  }

  /** Whether a table as written in the SQL is this one: in full, or as `dataset.table` (Keys are in lower case, BigQuery reads names in any). */
  export function writtenAs(written: string, table: Pick<TableSuggestion, 'fullName'>): boolean {
    const name = written.replace(/`/g, '').toLowerCase();
    const full = table.fullName.toLowerCase();
    return name === full || (name.split('.').length === 2 && full.endsWith(`.${name}`));
  }

  /** The CTEs of the SQL: a line that ends in `name as (`. */
  export const CTE_LINE = /\bas\s*\(\s*$/i;

  /**
   * The templates the editor offers among its suggestions (DEC-UX-141): `${}` is where the cursor goes,
   * Tab to the next one.
   */
  export const TEMPLATES: readonly { label: string; template: string }[] = [
    // It ends on `where true`, so that every condition after it starts with `and` (DEC-UX-244).
    { label: 'select … from … where true', template: 'select\n    ${}\nfrom\n    ${}\nwhere\n    true${}' },
    { label: 'where true and', template: 'where\n    true\n    and ${}' },
    { label: 'where false or', template: 'where\n    false\n    or ${}' },
    { label: 'with … as', template: 'with ${} as (\n    ${}\n)\n' },
    { label: 'final as … order by', template: 'final as (\n    ${}\n)\nselect *\nfrom final\norder by ${}' },
  ];

  /**
   * On `count(*`, the template `count(*) as …Count` (DEC-UX-235): it writes `count(*) as rowCount` with `row` selected, so
   * that the User types the name in front of Count, as the Data Team names a count; Tab leaves it.
   */
  export const COUNT_TEMPLATE = { label: 'count(*) as …Count', template: 'count(*) as ${row}Count${}' } as const;

  /** What was typed of `count(*` before the cursor. */
  const COUNTING = /\bcount\s*\(\s*\*?$/i;
</script>

<script lang="ts">
  import { autocompletion, type Completion, type CompletionContext, completionKeymap, snippetCompletion } from '@codemirror/autocomplete';
  import { defaultKeymap, history, historyKeymap, indentWithTab, insertNewlineKeepIndent } from '@codemirror/commands';
  import { SQLDialect } from '@codemirror/lang-sql';
  import { codeFolding, foldedRanges, foldEffect, foldGutter, foldKeymap, foldNodeProp, foldService, HighlightStyle, indentUnit, LanguageSupport, syntaxHighlighting, syntaxTree, unfoldEffect } from '@codemirror/language';
  import { EditorState, type Range, StateEffect, StateField } from '@codemirror/state';
  import { Decoration, type DecorationSet, EditorView, keymap, lineNumbers, type ViewUpdate, ViewPlugin } from '@codemirror/view';
  import { tags } from '@lezer/highlight';
  import { formatBigQuery, INDENT } from './sqlFormat.js';
  import { findAndReplace, findKeymap } from './sqlFind.js';
  import { onMount } from 'svelte';
  import { ICONS } from '../foundations/icons.js';
  import { t } from '../foundations/texts.svelte.js';

  /**
   * The SQL of a query, at the full width of its box (SQL editor, DEC-UX-70): BigQuery SQL, with backtick
   * names, `#` comments and `@` Parameters. It folds every CTE to its first line, with an arrow in the
   * gutter and "⋯ n lines" in its place, and the line numbers keep their count; a folded CTE with an error
   * in it shows it on its "⋯ n lines". It suggests the columns of the Resources of the query, partition
   * and cluster columns first and marked, and beside the list the type and descriptions of the one that
   * is selected (FR-SR-42, DEC-UX-115); after `@`, the Parameters. It formats on request, Shift+Alt+F, in the house
   * layout of the Data Team (DEC-UX-228). What stands out as an error is given by the Pre-flight; a click on
   * an `@name` that is not a Parameter defines it (DEC-UX-71). Cmd+F (Ctrl+F) in it opens its own find and replace, in
   * place of the find of the browser (DEC-UX-376, DEC-UX-378).
   */
  let {
    value = $bindable(),
    suggestions,
    parameters = [],
    tables = [],
    outsideFields = [],
    marks = [],
    onmark,
    onrun,
    onnewtable,
    onothertable,
    onexplain,
    oncursor,
    label,
    readonly = false,
    nonce,
  }: {
    value: string;
    suggestions: readonly Suggestion[];
    parameters?: readonly ParameterSuggestion[];
    /** The Resources of the query, then the others the User may use, suggested after `from` and `join` (DEC-UX-148, DEC-UX-155). */
    tables?: readonly TableSuggestion[];
    /** The columns of the tables outside Data Hub the query reads: a double-click explains them; never suggested (FR-SR-62). */
    outsideFields?: readonly Suggestion[];
    marks?: readonly ErrorMark[];
    /** A click on an `@name` that is not a Parameter. */
    onmark?: (mark: ErrorMark) => void;
    /** Cmd+Enter, or Ctrl+Enter: what the button that runs the query does (DEC-UX-142). */
    onrun?: () => void;
    /** "New Resource…" among the suggestions: another Resource is a new query (DEC-UX-73, DEC-UX-148). */
    onnewtable?: () => void;
    /** Another Resource picked among the suggestions, after its name is written: it starts a new query (DEC-UX-155). */
    onothertable?: (table: TableSuggestion) => void;
    /** Info on a selected word the editor explains: a Parameter, a Resource or a field (DEC-UX-372). */
    onexplain?: (explained: Explained) => void;
    /** The cursor came on, or left, a word Info explains: for "Show info" in the quick window (DEC-UX-238). */
    oncursor?: (word: AtCursor | null) => void;
    label: string;
    readonly?: boolean;
    /** The nonce of the page: CodeMirror adds its own styles, which the Content Security Policy allows by it. */
    nonce?: string;
  } = $props();

  let host: HTMLDivElement;
  let view: EditorView | undefined;
  /** The word under the cursor last told, to tell only a change. */
  let cursorKey = '';

  /** BigQuery as a dialect of SQL: its keywords, functions and types, backtick names, double-quoted strings, `#` comments and `@` Parameters. */
  const BIGQUERY = SQLDialect.define({
    keywords:
      'all and any array as asc assert_rows_modified at between by case cast collate contains create cross cube current default define desc distinct else end enum escape except exclude exists extract false fetch following for from full group grouping groups hash having if ignore in inner intersect interval into is join lateral left like limit lookup merge natural new no not null nulls of offset on or order outer over partition preceding proto qualify range recursive respect right rollup rows select set some struct tablesample then to treat true unbounded union unnest using when where window with within replace pivot unpivot day week isoweek month quarter year isoyear hour minute second millisecond microsecond dayofweek dayofyear',
    builtin:
      'count sum avg min max any_value array_agg string_agg countif logical_and logical_or approx_count_distinct coalesce ifnull nullif if safe_cast safe_divide date_trunc date_add date_sub date_diff timestamp_trunc timestamp_add timestamp_sub timestamp_diff datetime_trunc datetime_add datetime_sub format_date parse_date current_date current_timestamp current_datetime extract lower upper concat length substr trim regexp_contains regexp_extract split round floor ceil abs mod div row_number rank dense_rank lag lead first_value last_value generate_date_array',
    types: 'int64 float64 numeric bignumeric bool string bytes date datetime time timestamp geography json interval',
    identifierQuotes: '`',
    doubleQuotedStrings: true,
    backslashEscapes: true,
    hashComments: true,
    specialVar: '@',
    caseInsensitiveIdentifiers: true,
  });
  // The language folds a whole statement from its first line; here only the CTEs fold.
  const language = new LanguageSupport(BIGQUERY.language.configure({ props: [foldNodeProp.add({ Statement: () => null })] }));

  /** Where the parenthesis that opens at `open` closes, strings and comments skipped; -1 when it does not. */
  function closing(text: string, open: number): number {
    let depth = 0;
    for (let i = open; i < text.length; i += 1) {
      const c = text[i];
      if (c === '-' && text[i + 1] === '-') i = text.indexOf('\n', i) < 0 ? text.length : text.indexOf('\n', i);
      else if (c === "'" || c === '"' || c === '`') {
        const end = text.indexOf(c, i + 1);
        i = end < 0 ? text.length : end;
      } else if (c === '(') depth += 1;
      else if (c === ')') {
        depth -= 1;
        if (depth === 0) return i;
      }
    }
    return -1;
  }

  /** Each CTE folds from its opening parenthesis to its closing one. */
  const ctes = foldService.of((state, from, to) => {
    const line = state.doc.sliceString(from, to);
    if (!CTE_LINE.test(line)) return null;
    const open = from + line.lastIndexOf('(');
    const close = closing(state.doc.toString(), open);
    return close > state.doc.lineAt(open).to ? { from: open + 1, to: close } : null;
  });

  const setMarks = StateEffect.define<readonly ErrorMark[]>();
  const errors = StateField.define<{ marks: readonly ErrorMark[]; decorations: DecorationSet }>({
    create: () => ({ marks: [], decorations: Decoration.none }),
    update(field, transaction) {
      let next = { marks: field.marks, decorations: field.decorations.map(transaction.changes) };
      for (const effect of transaction.effects) {
        if (!effect.is(setMarks)) continue;
        const length = transaction.state.doc.length;
        const ranges: Range<Decoration>[] = effect.value
          .filter((mark) => mark.from < mark.to && mark.to <= length)
          .map((mark) => Decoration.mark({ class: mark.kind === 'undefined' ? 'cm-undefined' : 'cm-outside', attributes: { title: mark.message } }).range(mark.from, mark.to));
        next = { marks: effect.value, decorations: Decoration.set(ranges, true) };
      }
      return next;
    },
    provide: (field) => EditorView.decorations.from(field, (value) => value.decorations),
  });

  /** What a selected word explains, as the props give it: the Parameters, the fields of the Resources of the query, the Resources the User sees. */
  interface Explaining {
    parameters: ReadonlySet<string>;
    fields: ReadonlySet<string>;
    tables: readonly TableSuggestion[];
  }
  const setExplaining = StateEffect.define<Explaining>();
  const explaining = StateField.define<Explaining>({
    create: () => ({ parameters: new Set(), fields: new Set(), tables: [] }),
    update(value, transaction) {
      for (const effect of transaction.effects) if (effect.is(setExplaining)) value = effect.value;
      return value;
    },
  });

  type Item = { from: number; to: number } & ({ kind: 'parameter'; name: string } | { kind: 'table'; table: TableSuggestion } | { kind: 'field'; name: string });
  const TITLES = { parameter: 'editor.explain.parameter', table: 'editor.explain.table', field: 'editor.explain.field' } as const;

  /** The words Data Hub explains, from the syntax of the SQL; never one that stands out as an error. */
  function explainables(state: EditorState): Item[] {
    const { parameters, fields, tables: known } = state.field(explaining);
    const marked = state.field(errors).marks;
    const items: Item[] = [];
    syntaxTree(state).iterate({
      enter(node) {
        const text = state.sliceDoc(node.from, node.to);
        if (node.name === 'SpecialVar') {
          if (parameters.has(text.slice(1))) items.push({ kind: 'parameter', name: text.slice(1), from: node.from, to: node.to });
          return false;
        }
        if (node.name === 'QuotedIdentifier' || node.name === 'CompositeIdentifier') {
          const table = known.find((candidate) => writtenAs(text, candidate));
          if (table) {
            items.push({ kind: 'table', table, from: node.from, to: node.to });
            return false;
          }
          return node.name === 'CompositeIdentifier';
        }
        if (node.name === 'Identifier' && fields.has(text.toLowerCase())) items.push({ kind: 'field', name: text, from: node.from, to: node.to });
        return undefined;
      },
    });
    return items.filter((item) => !marked.some((mark) => mark.from < item.to && mark.to > item.from));
  }

  /** A dotted line under each word Data Hub explains, and on a hover how to open what it names (DEC-UX-222, DEC-UX-372). */
  const explained = ViewPlugin.fromClass(
    class {
      items: Item[] = [];
      decorations: DecorationSet = Decoration.none;
      constructor(view: EditorView) {
        this.build(view.state);
      }
      update(update: ViewUpdate) {
        const changed = update.docChanged || syntaxTree(update.startState) !== syntaxTree(update.state) || update.startState.field(explaining) !== update.state.field(explaining)
          || update.transactions.some((transaction) => transaction.effects.some((effect) => effect.is(setMarks)));
        if (changed) this.build(update.state);
      }
      build(state: EditorState) {
        this.items = explainables(state);
        const title = (item: Item) => t(item.kind === 'table' && item.table.outside ? 'editor.explain.outside' : TITLES[item.kind]);
        this.decorations = Decoration.set(this.items.map((item) => Decoration.mark({ class: 'cm-explain', attributes: { title: title(item) } }).range(item.from, item.to)), true);
      }
    },
    { decorations: (plugin) => plugin.decorations },
  );

  /** A selection that Data Hub explains: one of its words, or an @name that is no Parameter, to define (DEC-UX-372). */
  type Picked = { from: number; to: number } & ({ item: Item } | { mark: ErrorMark });
  const WHAT = { parameter: 'editor.info.parameter', table: 'editor.info.table', field: 'editor.info.field' } as const;

  /** The selection, when it lies within one word Data Hub explains: never across words or lines. */
  function pickedIn(state: EditorState, items: readonly Item[]): Picked | null {
    const { from, to, empty } = state.selection.main;
    if (empty || /\s/.test(state.sliceDoc(from, to))) return null;
    const item = items.find((candidate) => candidate.from <= from && to <= candidate.to);
    if (item) return { from: item.from, to: item.to, item };
    const mark = state.field(errors).marks.find((candidate) => candidate.kind === 'undefined' && candidate.from <= from && to <= candidate.to);
    return mark ? { from: mark.from, to: mark.to, mark } : null;
  }

  /**
   * "Info" for a selected word Data Hub explains (DEC-UX-372): a double-click only selects it, as in any editor; a small
   * button at the end of its line, or at the right edge of the SQL when the line runs further, opens what the word names,
   * and only a click on it does. It keeps the selection, and goes with it, with typing and with Escape.
   */
  const infoButton = ViewPlugin.fromClass(
    class {
      button: HTMLButtonElement;
      picked: Picked | null = null;
      /** The selection the button stands for, to tell when it changes. */
      shownFor = '';
      dismissed = '';
      scrolled = () => this.place();
      view: EditorView;
      constructor(view: EditorView) {
        this.view = view;
        this.button = document.createElement('button');
        this.button.type = 'button';
        this.button.className = 'cm-info';
        this.button.innerHTML = `${ICONS.info}<span>${t('editor.info')}</span>`;
        // A mousedown would move the selection, and the focus: the word stays selected.
        this.button.addEventListener('mousedown', (event) => event.preventDefault());
        this.button.addEventListener('click', () => this.open());
        view.dom.appendChild(this.button);
        view.scrollDOM.addEventListener('scroll', this.scrolled);
        this.refresh(view.state);
      }
      update(update: ViewUpdate) {
        if (update.selectionSet || update.docChanged || update.geometryChanged || update.viewportChanged || update.transactions.some((transaction) => transaction.effects.length > 0)) this.refresh(update.state);
      }
      refresh(state: EditorState) {
        const picked = pickedIn(state, this.view.plugin(explained)?.items ?? []);
        const key = picked ? `${picked.from}:${picked.to}:${state.selection.main.from}:${state.selection.main.to}` : '';
        if (key !== this.shownFor) this.button.setAttribute('aria-pressed', 'false');
        if (key !== this.dismissed) this.dismissed = '';
        this.shownFor = key;
        this.picked = picked;
        if (picked) {
          const name = 'item' in picked && picked.item.kind === 'table' ? picked.item.table.name : state.sliceDoc(picked.from, picked.to);
          const title = t('editor.info.title', { name, what: t(this.what(picked)) });
          this.button.title = title;
          this.button.setAttribute('aria-label', title);
        }
        this.place();
      }
      what(picked: Picked): string {
        if ('mark' in picked) return 'editor.info.undefined';
        return picked.item.kind === 'table' && picked.item.table.outside ? 'editor.info.outside' : WHAT[picked.item.kind];
      }
      place() {
        const shown = this.picked !== null && this.dismissed === '';
        if (!shown) {
          this.button.classList.remove('cm-info-shown');
          return;
        }
        this.view.requestMeasure({
          read: (view) => {
            const picked = this.picked;
            if (!picked) return null;
            const line = view.state.doc.lineAt(picked.from);
            const word = view.coordsAtPos(picked.from, 1);
            const end = view.coordsAtPos(line.to, -1);
            return word && end ? { word, end, scroller: view.scrollDOM.getBoundingClientRect(), editor: view.dom.getBoundingClientRect(), width: this.button.offsetWidth, height: this.button.offsetHeight } : null;
          },
          write: (measured) => {
            // Out of view, up or down: no button.
            if (!measured || measured.word.bottom < measured.scroller.top || measured.word.top > measured.scroller.bottom) {
              this.button.classList.remove('cm-info-shown');
              return;
            }
            const { word, end, scroller, editor, width, height } = measured;
            const left = Math.min(end.right + 14, scroller.right - width - 6);
            this.button.style.left = `${left - editor.left}px`;
            this.button.style.top = `${(word.top + word.bottom) / 2 - height / 2 - editor.top}px`;
            this.button.classList.add('cm-info-shown');
          },
        });
      }
      open() {
        const picked = this.picked;
        if (!picked) return;
        this.button.setAttribute('aria-pressed', 'true');
        if ('item' in picked) explain(this.view, picked.item);
        else onmark?.(picked.mark);
      }
      /** Escape: the button goes, until the selection changes. */
      dismiss(): boolean {
        if (!this.picked || this.dismissed) return false;
        this.dismissed = this.shownFor;
        this.place();
        return true;
      }
      destroy() {
        this.view.scrollDOM.removeEventListener('scroll', this.scrolled);
        this.button.remove();
      }
    },
  );

  /** "⋯ n lines" in the place of a folded CTE, marked when an error is in it. */
  const folding = codeFolding({
    preparePlaceholder(state, range) {
      const lines = state.doc.lineAt(range.to).number - state.doc.lineAt(range.from).number + 1;
      const error = state.field(errors).marks.some((mark) => mark.from < range.to && mark.to > range.from);
      return { lines, error };
    },
    placeholderDOM(_view, onclick, prepared: { lines: number; error: boolean }) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = prepared.error ? 'cm-fold-lines cm-fold-error' : 'cm-fold-lines';
      button.textContent = t('editor.lines', { count: String(prepared.lines) });
      button.setAttribute('aria-label', t('editor.unfold'));
      button.onclick = onclick;
      return button;
    },
  });

  const arrow = (open: boolean) => {
    const span = document.createElement('span');
    span.className = open ? 'cm-fold-arrow' : 'cm-fold-arrow cm-fold-closed';
    span.innerHTML = ICONS['caret-down'];
    span.title = t(open ? 'editor.fold' : 'editor.unfold');
    return span;
  };

  // Coloured by kind of word, as BigQuery colours SQL (DEC-UX-223): names keep the colour of the text.
  const style = HighlightStyle.define([
    { tag: [tags.keyword, tags.typeName, tags.standard(tags.name), tags.bool, tags.null], class: 'cm-kw' },
    { tag: tags.number, class: 'cm-num' },
    { tag: tags.special(tags.string), class: 'cm-key' },
    { tag: tags.special(tags.name), class: 'cm-param' },
    { tag: [tags.lineComment, tags.blockComment], class: 'cm-comment' },
    { tag: tags.string, class: 'cm-string' },
  ]);

  const ROLE_ORDER = (suggestion: Suggestion) => (suggestion.role?.kind === 'partition' ? 0 : suggestion.role?.kind === 'cluster' ? suggestion.role.place : 99);

  /** The beside of a suggestion: its type, its Resource and both its descriptions, each with where it comes from. */
  function info(suggestion: Suggestion): HTMLElement {
    const box = document.createElement('div');
    box.className = 'cm-field-info';
    const head = document.createElement('div');
    head.className = 'cm-field-head';
    const name = document.createElement('span');
    name.className = 'cm-field-name';
    name.textContent = suggestion.name;
    const meta = document.createElement('span');
    meta.className = 'cm-field-meta';
    meta.textContent = [suggestion.type, suggestion.resource].filter(Boolean).join(' · ');
    head.append(name, meta);
    box.append(head);
    const describe = (origin: string, text: string, dbt: boolean) => {
      const paragraph = document.createElement('p');
      if (dbt) paragraph.className = 'cm-field-dbt';
      const tag = document.createElement('span');
      tag.className = 'cm-origin';
      tag.textContent = origin;
      paragraph.append(tag, document.createTextNode(text));
      box.append(paragraph);
    };
    if (suggestion.businessDescription) describe(t('origin.owner'), suggestion.businessDescription, false);
    describe(t(suggestion.from === 'bigquery' ? 'origin.bigquery' : 'origin.dbt'), suggestion.description || '–', true);
    return box;
  }

  type Suggested = Completion & { role: Suggestion['role'] };

  function complete(context: CompletionContext) {
    const parameter = context.matchBefore(/@\w*/);
    if (parameter) {
      const options: Completion[] = parameters.map((suggested) => ({ label: `@${suggested.name}`, detail: suggested.type, info: suggested.value }));
      return options.length ? { from: parameter.from, options, validFor: /^@\w*$/ } : null;
    }
    const counting = context.matchBefore(COUNTING);
    if (counting) {
      const option = snippetCompletion(COUNT_TEMPLATE.template, { label: COUNT_TEMPLATE.label, detail: t('editor.template') });
      return { from: counting.from, options: [option], filter: false, validFor: COUNTING };
    }
    const word = context.matchBefore(/[\w]+/);
    // After `from` or `join`: the Resources of the query, written as BigQuery knows them, then every other
    // the User may use, which starts a new query, and a way to choose one (DEC-UX-148, DEC-UX-155).
    const before = context.state.sliceDoc(context.state.doc.lineAt(context.pos).from, word?.from ?? context.pos);
    const suggested = tables.filter((table) => !table.outside);
    if (AFTER_TABLE.test(before) && (suggested.length > 0 || onnewtable)) {
      const options: Completion[] = suggested.map((table): Completion => {
        const written = `\`${table.fullName}\``;
        if (!table.other) return { label: table.name, detail: t('editor.resource'), apply: written, boost: 50 };
        const picked = onothertable;
        return {
          label: table.name,
          detail: t('editor.otherResource'),
          boost: 0,
          apply: (view, _completion, from, to) => {
            view.dispatch({ changes: { from, to, insert: written }, selection: { anchor: from + written.length } });
            picked?.(table);
          },
        };
      });
      if (onnewtable) {
        const start = onnewtable;
        options.push({ label: t('editor.newResource'), detail: t('editor.newResource.detail'), boost: -50, apply: () => start() });
      }
      return { from: word?.from ?? context.pos, options, filter: true };
    }
    if (!word && !context.explicit) return null;
    const options: Suggested[] = [...suggestions]
      .sort((a, b) => ROLE_ORDER(a) - ROLE_ORDER(b))
      .map((suggestion, index) => ({
        label: suggestion.name,
        detail: suggestion.type ?? undefined,
        boost: 99 - index,
        role: suggestion.role,
        info: () => info(suggestion),
      }));
    const templates = [...TEMPLATES, COUNT_TEMPLATE].map(({ label: name, template }) => snippetCompletion(template, { label: name, detail: t('editor.template'), boost: -1 }));
    return { from: word?.from ?? context.pos, options: [...options, ...templates], validFor: /^\w*$/ };
  }

  /** The word Data Hub explains that the cursor is on, or at the end of. */
  function itemAtCursor(editorView: EditorView): Item | undefined {
    const { head } = editorView.state.selection.main;
    return editorView.plugin(explained)?.items.find((candidate) => candidate.from <= head && head <= candidate.to);
  }

  /** Opens what a word names beside it, as its Info does (DEC-UX-372): its place on screen, or else the editor's. */
  function explain(editorView: EditorView, item: Item, fallback?: At): void {
    if (!onexplain) return;
    const start = editorView.coordsAtPos(item.from, 1);
    const end = editorView.coordsAtPos(item.to, -1);
    const box = editorView.dom.getBoundingClientRect();
    const where: At = start && end ? { left: start.left, right: end.right, top: start.top, bottom: start.bottom } : (fallback ?? { left: box.left, right: box.left, top: box.top, bottom: box.top });
    if (item.kind === 'table') onexplain({ kind: 'table', table: item.table, at: where });
    else onexplain({ kind: item.kind, name: item.name, at: where });
  }

  /** "Show info" in the quick window: opens what the word at the cursor names, as its Info does (DEC-UX-238, DEC-UX-372). */
  export function explainAtCursor(): boolean {
    const item = view && itemAtCursor(view);
    if (!view || !item || !onexplain) return false;
    explain(view, item);
    return true;
  }

  /** Puts the cursor on a line and column, unfolded and in view: where a Run that did not run has its error (DEC-UX-373). */
  export function goTo(line: number, column = 1): void {
    if (!view) return;
    const at = view.state.doc.line(Math.min(Math.max(1, line), view.state.doc.lines));
    const pos = Math.min(at.from + Math.max(0, column - 1), at.to);
    const effects: StateEffect<unknown>[] = [EditorView.scrollIntoView(pos, { y: 'center' })];
    foldedRanges(view.state).between(pos, pos, (from, to) => {
      effects.push(unfoldEffect.of({ from, to }));
    });
    view.dispatch({ selection: { anchor: pos }, effects });
    view.focus();
  }

  /** Writes the SQL in the house layout of the Data Team (DEC-UX-228); SQL it cannot read stays as it is. */
  export function formatSql(): boolean {
    if (!view || readonly) return false;
    try {
      // The house layout of the Data Team for dbt (DEC-UX-228); only the dialect of BigQuery, so that the page carries no other.
      const formatted = formatBigQuery(view.state.doc.toString());
      view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: formatted } });
      return true;
    } catch {
      return false;
    }
  }

  /** Folds every CTE to its first line (Fold all). */
  export function foldAll(): void {
    if (!view) return;
    const { state } = view;
    const folded = foldedRanges(state);
    const effects: StateEffect<{ from: number; to: number }>[] = [];
    for (let number = 1; number <= state.doc.lines; number += 1) {
      const line = state.doc.line(number);
      const range = state.facet(foldService)[0]?.(state, line.from, line.to);
      if (!range) continue;
      let already = false;
      folded.between(range.from, range.to, (from, to) => {
        if (from === range.from && to === range.to) already = true;
      });
      if (!already) effects.push(foldEffect.of(range));
    }
    if (effects.length) view.dispatch({ effects });
  }

  onMount(() => {
    view = new EditorView({
      parent: host,
      state: EditorState.create({
        doc: value,
        extensions: [
          ...(nonce ? [EditorView.cspNonce.of(nonce)] : []),
          lineNumbers(),
          errors,
          explaining,
          explained,
          infoButton,
          folding,
          ctes,
          foldGutter({ markerDOM: arrow }),
          history(),
          findAndReplace(readonly),
          language,
          syntaxHighlighting(style),
          autocompletion({
            override: [complete],
            icons: false,
            addToOptions: [
              {
                render(completion) {
                  const role = (completion as Suggested).role;
                  if (!role) return null;
                  const pill = document.createElement('span');
                  pill.className = 'cm-role';
                  pill.textContent = role.kind === 'partition' ? t('editor.partition') : t('editor.cluster', { place: String(role.place) });
                  return pill;
                },
                position: 85,
              },
            ],
          }),
          // Tab and Shift+Tab move a line by one level of Format, 4 spaces, never 2 (DEC-UX-353)
          indentUnit.of(INDENT),
          keymap.of([
            { key: 'Shift-Alt-f', run: () => formatSql() },
            {
              key: 'Mod-Enter',
              run: () => {
                onrun?.();
                return onrun !== undefined;
              },
            },
            indentWithTab, ...completionKeymap,
            // Escape takes away the Info of a selected word (DEC-UX-372), after the suggestions have closed theirs
            { key: 'Escape', run: (editorView) => editorView.plugin(infoButton)?.dismiss() ?? false },
            // Cmd+F opens the find and replace of the editor, in place of the find of the browser (DEC-UX-376)
            ...findKeymap(readonly),
            // Enter starts the new line at the indent of the line above, never more or less (DEC-UX-234)
            { key: 'Enter', run: insertNewlineKeepIndent },
            ...foldKeymap, ...historyKeymap, ...defaultKeymap]),
          EditorState.readOnly.of(readonly),
          EditorView.editable.of(!readonly),
          EditorView.contentAttributes.of({ 'aria-label': label }),
          EditorView.domEventHandlers({
            click(event, editorView) {
              const at = editorView.posAtCoords({ x: event.clientX, y: event.clientY });
              const mark = at === null ? undefined : editorView.state.field(errors).marks.find((candidate) => candidate.kind === 'undefined' && candidate.from <= at && at <= candidate.to);
              if (!mark || !onmark) return false;
              onmark(mark);
              return true;
            },
          }),
          EditorView.updateListener.of((update) => {
            if (update.docChanged) value = update.state.doc.toString();
            // The word under the cursor, told only when it changes (DEC-UX-238).
            if (oncursor) {
              const item = itemAtCursor(update.view);
              const word: AtCursor | null = item ? (item.kind === 'table' ? { kind: 'table', name: item.table.name, ...(item.table.outside ? { outside: true } : {}) } : { kind: item.kind, name: item.name }) : null;
              const key = word ? `${word.kind}:${word.name}:${item?.from}` : '';
              if (key !== cursorKey) {
                cursorKey = key;
                oncursor(word);
              }
            }
          }),
        ],
      }),
    });
    view.dispatch({ effects: [setMarks.of(marks), setExplaining.of(explainingNow())] });
    return () => view?.destroy();
  });

  // The SQL changed from outside, such as a Parameter defined or a filter added: the editor follows.
  $effect(() => {
    if (view && value !== view.state.doc.toString()) {
      view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: value } });
    }
  });
  $effect(() => {
    view?.dispatch({ effects: setMarks.of(marks) });
  });
  const explainingNow = (): Explaining => ({
    parameters: new Set(parameters.map((parameter) => parameter.name)),
    fields: new Set([...suggestions, ...outsideFields].map((suggestion) => suggestion.name.toLowerCase())),
    tables: [...tables],
  });
  $effect(() => {
    const next = explainingNow();
    view?.dispatch({ effects: setExplaining.of(next) });
  });
</script>

<div class="editor" bind:this={host}></div>

<style>
  .editor { font-size: 12.5px; }
  .editor :global(.cm-editor) { background: none; color: var(--text-primary); }
  .editor :global(.cm-editor.cm-focused) { outline: none; }
  .editor :global(.cm-scroller) { font-family: var(--font-mono); line-height: 1.65; }
  .editor :global(.cm-content) { padding: 0; caret-color: var(--text-primary); }
  .editor :global(.cm-line) { padding-left: 12px; }
  .editor :global(.cm-cursor) { border-left-color: var(--text-primary); }
  .editor :global(.cm-selectionBackground), .editor :global(.cm-focused .cm-selectionBackground) { background: var(--tint-active); }
  .editor :global(.cm-activeLine) { background: none; }
  /* The line numbers stay put while a long line scrolls sideways, so they cover it with the colour of the editor's box (--surface-sub). */
  .editor :global(.cm-gutters) { background: var(--surface-sub); border-right: 1px solid var(--tint-active); color: var(--text-muted); }
  .editor :global(.cm-lineNumbers .cm-gutterElement) { min-width: 26px; padding: 0 8px 0 0; text-align: right; }
  .editor :global(.cm-foldGutter .cm-gutterElement) { width: 22px; display: flex; align-items: center; justify-content: center; }
  .editor :global(.cm-fold-arrow) { display: inline-flex; width: 18px; height: 18px; align-items: center; justify-content: center; border-radius: var(--radius-sm); cursor: pointer; color: var(--text-muted); }
  .editor :global(.cm-fold-arrow:hover) { background: var(--tint-active); color: var(--text-primary); }
  .editor :global(.cm-fold-arrow svg) { width: 12px; height: 12px; fill: currentColor; transition: transform var(--motion-fold) ease; }
  .editor :global(.cm-fold-closed svg) { transform: rotate(-90deg); }
  .editor :global(.cm-fold-lines) { font: var(--text-meta) var(--font-family); color: var(--text-secondary); background: var(--tint-active); border: 0; border-radius: var(--radius-sm); padding: 0 7px; margin: 0 3px; cursor: pointer; vertical-align: 1px; }
  .editor :global(.cm-fold-lines:hover) { color: var(--text-primary); }
  .editor :global(.cm-fold-error) { color: var(--signal-warn); outline: 1.5px solid var(--signal-warn); }
  .editor :global(.cm-kw) { color: var(--code-keyword); }
  .editor :global(.cm-num) { color: var(--code-number); }
  .editor :global(.cm-key) { color: inherit; }
  .editor :global(.cm-param) { color: var(--code-param); }
  .editor :global(.cm-comment) { color: var(--text-muted); }
  .editor :global(.cm-string) { color: var(--code-string); }
  .editor :global(.cm-explain) { text-decoration: underline dotted color-mix(in srgb, currentColor 50%, transparent); text-decoration-thickness: 1.5px; text-underline-offset: 3px; }
  .editor :global(.cm-explain:hover) { text-decoration-color: currentColor; }
  /* Info at the end of the line of a selected word Data Hub explains (DEC-UX-372); hidden, it still has its size to measure */
  .editor :global(.cm-info) { position: absolute; z-index: 5; display: inline-flex; align-items: center; gap: 4px; height: 22px; padding: 0 9px 0 7px; visibility: hidden; pointer-events: none;
    border-radius: var(--radius-pill); border: 1px solid var(--tint-active); background: var(--surface-solid); color: var(--text-secondary);
    font: var(--weight-medium) var(--text-meta) var(--font-family); cursor: pointer; }
  .editor :global(.cm-info.cm-info-shown) { visibility: visible; pointer-events: auto; }
  .editor :global(.cm-info svg) { width: 13px; height: 13px; fill: currentColor; }
  .editor :global(.cm-info:hover), .editor :global(.cm-info:focus-visible), .editor :global(.cm-info[aria-pressed='true']) { color: var(--text-primary); background: var(--surface-float-hover); border-color: var(--text-muted); }
  /* Find and replace at the top of the SQL, in place of the find of the browser (DEC-UX-376, DEC-UX-378) */
  .editor :global(.cm-panels) { background: none; color: inherit; }
  .editor :global(.cm-panels-top) { border: 0; }
  .editor :global(.cm-find) { display: flex; flex-direction: column; gap: 6px; margin: 0 0 8px; padding: 8px 10px; border-radius: var(--radius-md); background: var(--surface-solid);
    border: 1px solid var(--tint-active); font-family: var(--font-family); }
  .editor :global(.cm-find-row) { display: flex; align-items: center; gap: 6px; min-width: 0; }
  .editor :global(.cm-find-row[hidden]) { display: none; }
  .editor :global(.cm-find-gap) { width: 28px; flex: none; }
  .editor :global(.cm-find-field) { display: inline-flex; align-items: center; gap: 6px; flex: 0 1 300px; min-width: 140px; box-sizing: border-box; padding: 4px 10px;
    border-radius: var(--radius-sm); background: var(--surface-sub); border: 1px solid var(--tint-hover); cursor: text; }
  .editor :global(.cm-find-field:focus-within) { border-color: var(--text-muted); }
  .editor :global(.cm-find-field svg) { width: 14px; height: 14px; fill: var(--text-muted); flex: none; }
  .editor :global(.cm-find-input) { flex: 1; min-width: 0; padding: 0; border: 0; background: none; font: 12.5px var(--font-mono); color: var(--text-primary); outline: none; }
  .editor :global(.cm-find-input[aria-invalid]) { color: var(--signal-urgent); }
  .editor :global(.cm-find-count) { white-space: nowrap; font-size: var(--text-meta); color: var(--text-muted); }
  .editor :global(.cm-find-options) { display: inline-flex; gap: 2px; }
  .editor :global(.cm-find-option) { min-width: 26px; height: 26px; padding: 0 5px; border: 0; border-radius: var(--radius-sm); background: none;
    font: var(--weight-medium) 11px var(--font-mono); color: var(--text-muted); cursor: pointer; }
  .editor :global(.cm-find-option:hover) { background: var(--tint-hover); color: var(--text-primary); }
  .editor :global(.cm-find-option[aria-pressed='true']) { background: var(--tint-active); color: var(--text-primary); }
  .editor :global(.cm-find-icon) { display: inline-flex; align-items: center; justify-content: center; width: 28px; height: 28px; flex: none; padding: 0; border: 0;
    border-radius: var(--radius-sm); background: none; color: var(--text-secondary); cursor: pointer; }
  .editor :global(.cm-find-icon:hover) { background: var(--surface-float-hover); color: var(--text-primary); }
  .editor :global(.cm-find-icon svg) { width: 16px; height: 16px; fill: currentColor; }
  .editor :global(.cm-find-fold svg) { transition: transform var(--motion-fold) ease; }
  .editor :global(.cm-find-fold[aria-expanded='true'] svg) { transform: rotate(90deg); }
  .editor :global(.cm-find-spacer) { flex: 1; }
  .editor :global(.cm-find-button) { padding: 5px 12px; border: 0; border-radius: var(--radius-pill); background: var(--card); color: var(--text-primary);
    font: var(--weight-medium) var(--text-small) var(--font-family); white-space: nowrap; cursor: pointer; }
  .editor :global(.cm-find-button:hover) { background: var(--tint-active); }
  .editor :global(.cm-find :focus-visible) { outline: 2px solid var(--text-secondary); outline-offset: 1px; }
  .editor :global(.cm-find-input:focus-visible) { outline: none; }
  /* Every match lightly in the warning colour, the current one more strongly */
  .editor :global(.cm-searchMatch) { background: color-mix(in srgb, var(--signal-warn) 22%, transparent); border-radius: var(--radius-mark); }
  .editor :global(.cm-searchMatch-selected) { background: color-mix(in srgb, var(--signal-warn) 48%, transparent); outline: 1px solid var(--signal-warn); }
  .editor :global(.cm-outside), .editor :global(.cm-undefined) { color: var(--signal-warn); text-decoration: underline wavy var(--signal-warn); text-underline-offset: 3px; background: color-mix(in srgb, var(--signal-warn) 12%, transparent); border-radius: var(--radius-sm); }
  .editor :global(.cm-undefined) { cursor: pointer; }
  .editor :global(.cm-tooltip) { border: 0; background: none; }
  .editor :global(.cm-tooltip-autocomplete) { padding: 5px; border-radius: var(--radius-sm); background: var(--surface-solid); box-shadow: var(--sheet-shadow); outline: 1px solid var(--tint-active); font-family: var(--font-family); font-size: var(--text-small); }
  .editor :global(.cm-tooltip-autocomplete > ul) { font-family: var(--font-family); max-height: 16em; min-width: 300px; }
  .editor :global(.cm-tooltip-autocomplete > ul > li) { display: flex; align-items: center; gap: 8px; padding: 5px 8px; border-radius: var(--radius-sm); color: var(--text-primary); }
  .editor :global(.cm-tooltip-autocomplete > ul > li[aria-selected]) { background: var(--tint-hover); color: var(--text-primary); }
  .editor :global(.cm-completionLabel) { flex: 1; font-family: var(--font-mono); }
  .editor :global(.cm-completionMatchedText) { text-decoration: none; font-weight: var(--weight-medium); }
  .editor :global(.cm-completionDetail) { margin-left: auto; font-style: normal; color: var(--text-muted); font-size: var(--text-meta); }
  .editor :global(.cm-role) { font-size: 10px; color: var(--text-primary); background: var(--tint-active); padding: 2px 7px; border-radius: var(--radius-pill); white-space: nowrap; }
  .editor :global(.cm-completionInfo) { width: 270px; padding: 10px 12px; border-radius: var(--radius-sm); background: var(--surface-solid); box-shadow: var(--sheet-shadow); outline: 1px solid var(--tint-active);
    font-family: var(--font-family); font-size: var(--text-meta); line-height: 1.5; color: var(--text-primary); white-space: normal; }
  .editor :global(.cm-field-head) { display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; }
  .editor :global(.cm-field-name) { font-family: var(--font-mono); }
  .editor :global(.cm-field-meta) { color: var(--text-muted); }
  .editor :global(.cm-field-info p) { margin: 8px 0 0; }
  .editor :global(.cm-field-dbt) { color: var(--text-secondary); }
  .editor :global(.cm-origin) { display: table; margin: 0 0 3px; font-size: 10px; color: var(--text-muted); background: var(--surface-sub); padding: 1px 8px; border-radius: var(--radius-pill); }
</style>
