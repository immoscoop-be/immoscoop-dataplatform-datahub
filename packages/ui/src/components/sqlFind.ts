import { closeSearchPanel, findNext, findPrevious, getSearchQuery, openSearchPanel, replaceAll, replaceNext, search, SearchQuery, searchPanelOpen, setSearchQuery } from '@codemirror/search';
import { type EditorState, type Extension, StateEffect, StateField } from '@codemirror/state';
import { type EditorView, type KeyBinding, type Panel, runScopeHandlers, type ViewUpdate } from '@codemirror/view';
import { ICONS, type IconName } from '../foundations/icons.js';
import { t } from '../foundations/texts.svelte.js';

/**
 * Find and replace in the SQL of a query (DEC-UX-376, DEC-UX-378): with the cursor in the SQL, Cmd+F (Ctrl+F) opens a bar
 * at the top of the SQL in place of the find of the browser, which stays everywhere else on the page. It is the search of
 * the editor's own library, `@codemirror/search`, with a bar of Data Hub in place of its own. It searches the whole query,
 * also the lines out of view and those folded away, marks every match and the current one more strongly, and says
 * "2 of 5". Enter and Shift+Enter go to the next and the previous match; Escape closes it and puts the cursor back in the
 * SQL. Its caret, or Cmd+Alt+F, shows Replace: Replace and Replace all, each one step of Undo. A query the User only reads
 * has no Replace.
 */

/** At most this many matches are counted; more say "999+" or "More than 999 matches". */
const COUNTED = 999;

const showReplace = StateEffect.define<boolean>();
/** Whether the bar shows Replace. */
const replacing = StateField.define<boolean>({
  create: () => false,
  update(value, transaction) {
    for (const effect of transaction.effects) if (effect.is(showReplace)) value = effect.value;
    return value;
  },
});

/** How many matches the query has, and which one the selection is, from 1; 0 when it is none of them. */
export function matchesOf(state: EditorState, query: SearchQuery): { at: number; of: number; more: boolean } {
  if (!query.valid) return { at: 0, of: 0, more: false };
  const { from, to } = state.selection.main;
  const cursor = query.getCursor(state);
  let of = 0;
  let at = 0;
  for (let next = cursor.next(); !next.done; next = cursor.next()) {
    of += 1;
    if (next.value.from === from && next.value.to === to) at = of;
    if (of >= COUNTED) return { at, of, more: !cursor.next().done };
  }
  return { at, of, more: false };
}

/** What the bar says of the matches: "2 of 5", "5 matches", "No matches", or that a regular expression is not valid. */
export function countText(query: SearchQuery, matches: { at: number; of: number; more: boolean }): string {
  if (!query.search) return '';
  if (query.regexp && !query.valid) return t('editor.find.invalid');
  if (matches.of === 0) return t('editor.find.none');
  if (matches.at > 0) return t('editor.find.count', { at: matches.at, of: matches.more ? `${matches.of}+` : matches.of });
  return matches.more ? t('editor.find.matches.more', { count: COUNTED }) : t('editor.find.matches', { count: matches.of });
}

function onMac(): boolean {
  if (typeof navigator === 'undefined') return false;
  const platform = (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform ?? navigator.platform ?? '';
  return /mac|iphone|ipad/i.test(platform || navigator.userAgent);
}

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, attributes: Record<string, string> = {}): HTMLElementTagNameMap[K] {
  const made = document.createElement(tag);
  made.className = className;
  for (const [name, value] of Object.entries(attributes)) made.setAttribute(name, value);
  return made;
}

function iconButton(icon: IconName, label: string, title: string, run: () => void): HTMLButtonElement {
  const button = element('button', 'cm-find-icon', { type: 'button', 'aria-label': label, title });
  button.innerHTML = ICONS[icon];
  button.addEventListener('click', run);
  return button;
}

/** The bar of Data Hub, in place of the bar of `@codemirror/search` (DEC-UX-378). */
class FindBar implements Panel {
  dom: HTMLElement;
  top = true;
  view: EditorView;
  readonly: boolean;
  query: SearchQuery;
  find: HTMLInputElement;
  replace: HTMLInputElement;
  count: HTMLSpanElement;
  fold: HTMLButtonElement | null = null;
  replaceRow: HTMLElement | null = null;
  options: { caseSensitive: HTMLButtonElement; wholeWord: HTMLButtonElement; regexp: HTMLButtonElement };

  constructor(view: EditorView, readonly: boolean) {
    this.view = view;
    this.readonly = readonly;
    this.query = getSearchQuery(view.state);
    this.dom = element('div', 'cm-find', { role: 'search', 'aria-label': t('editor.find.label') });
    this.dom.addEventListener('keydown', (event) => this.keydown(event));

    const first = element('div', 'cm-find-row');
    if (!readonly) {
      const fold = iconButton('caret-right', t('editor.find.showReplace'), t('editor.find.replace.title', { key: onMac() ? '⌘⌥F' : 'Ctrl+Alt+F' }), () => this.toggleReplace());
      fold.classList.add('cm-find-fold');
      fold.setAttribute('aria-expanded', 'false');
      this.fold = fold;
      first.append(fold);
    }
    const findField = element('label', 'cm-find-field');
    findField.innerHTML = ICONS['magnifying-glass'];
    this.find = element('input', 'cm-find-input', { type: 'text', 'aria-label': t('editor.find.find'), placeholder: t('editor.find.find'), 'main-field': 'true', spellcheck: 'false', autocomplete: 'off' });
    this.find.value = this.query.search;
    this.find.addEventListener('input', () => this.commit());
    this.count = element('span', 'cm-find-count', { 'aria-live': 'polite' });
    findField.append(this.find, this.count);

    const option = (name: 'caseSensitive' | 'wholeWord' | 'regexp', text: string, title: string) => {
      const button = element('button', 'cm-find-option', { type: 'button', title, 'aria-label': title, 'aria-pressed': String(this.query[name]) });
      button.textContent = text;
      button.addEventListener('click', () => {
        button.setAttribute('aria-pressed', String(button.getAttribute('aria-pressed') !== 'true'));
        this.commit();
      });
      return button;
    };
    this.options = {
      caseSensitive: option('caseSensitive', 'Aa', t('editor.find.case')),
      wholeWord: option('wholeWord', 'ab', t('editor.find.word')),
      regexp: option('regexp', '.*', t('editor.find.regexp')),
    };
    const options = element('span', 'cm-find-options', { role: 'group', 'aria-label': t('editor.find.options') });
    options.append(this.options.caseSensitive, this.options.wholeWord, this.options.regexp);

    const spacer = element('span', 'cm-find-spacer');
    first.append(
      findField,
      options,
      iconButton('arrow-up', t('editor.find.previous'), t('editor.find.previous.title'), () => findPrevious(this.view)),
      iconButton('arrow-down', t('editor.find.next'), t('editor.find.next.title'), () => findNext(this.view)),
      spacer,
      iconButton('x', t('editor.find.close'), t('editor.find.close.title'), () => closeSearchPanel(this.view)),
    );
    this.dom.append(first);

    this.replace = element('input', 'cm-find-input', { type: 'text', 'aria-label': t('editor.find.replaceWith'), placeholder: t('editor.find.replaceWith'), spellcheck: 'false', autocomplete: 'off' });
    this.replace.value = this.query.replace;
    this.replace.addEventListener('input', () => this.commit());
    if (!readonly) {
      const row = element('div', 'cm-find-row cm-find-replace');
      const replaceField = element('label', 'cm-find-field');
      replaceField.innerHTML = ICONS['arrows-left-right'];
      replaceField.append(this.replace);
      const button = (text: string, run: () => void) => {
        const made = element('button', 'cm-find-button', { type: 'button' });
        made.textContent = text;
        made.addEventListener('click', run);
        return made;
      };
      row.append(element('span', 'cm-find-gap'), replaceField, button(t('editor.find.replace'), () => replaceNext(this.view)), button(t('editor.find.replaceAll'), () => replaceAll(this.view)));
      this.replaceRow = row;
      this.dom.append(row);
    }
    this.showRows(view.state.field(replacing, false) ?? false);
    this.refresh();
  }

  mount() {
    this.find.focus();
    this.find.select();
  }

  update(update: ViewUpdate) {
    for (const transaction of update.transactions) {
      for (const effect of transaction.effects) {
        if (effect.is(setSearchQuery) && !effect.value.eq(this.query)) this.show(effect.value);
        if (effect.is(showReplace)) this.showRows(effect.value);
      }
    }
    if (update.docChanged || update.selectionSet || update.transactions.some((transaction) => transaction.effects.some((effect) => effect.is(setSearchQuery)))) this.refresh();
  }

  /** A query set from outside, such as Cmd+F on a new selection: the fields follow. */
  show(query: SearchQuery) {
    this.query = query;
    this.find.value = query.search;
    this.replace.value = query.replace;
    this.options.caseSensitive.setAttribute('aria-pressed', String(query.caseSensitive));
    this.options.wholeWord.setAttribute('aria-pressed', String(query.wholeWord));
    this.options.regexp.setAttribute('aria-pressed', String(query.regexp));
  }

  /** What is typed and chosen in the bar becomes the query of the editor. */
  commit() {
    const pressed = (button: HTMLButtonElement) => button.getAttribute('aria-pressed') === 'true';
    const query = new SearchQuery({
      search: this.find.value,
      replace: this.replace.value,
      caseSensitive: pressed(this.options.caseSensitive),
      wholeWord: pressed(this.options.wholeWord),
      regexp: pressed(this.options.regexp),
      literal: true,
    });
    if (query.eq(this.query)) return;
    this.query = query;
    this.view.dispatch({ effects: setSearchQuery.of(query) });
  }

  refresh() {
    const text = countText(this.query, matchesOf(this.view.state, this.query));
    this.count.textContent = text;
    this.find.toggleAttribute('aria-invalid', this.query.regexp && Boolean(this.query.search) && !this.query.valid);
  }

  toggleReplace() {
    this.view.dispatch({ effects: showReplace.of(!this.view.state.field(replacing)) });
  }

  showRows(on: boolean) {
    if (!this.replaceRow || !this.fold) return;
    this.replaceRow.hidden = !on;
    this.fold.setAttribute('aria-expanded', String(on));
    this.fold.setAttribute('aria-label', t(on ? 'editor.find.hideReplace' : 'editor.find.showReplace'));
  }

  keydown(event: KeyboardEvent) {
    // Cmd+F, Cmd+Alt+F and Escape work in the bar as in the SQL.
    if (runScopeHandlers(this.view, event, 'search-panel')) {
      event.preventDefault();
      return;
    }
    if (event.key !== 'Enter' || event.isComposing) return;
    if (event.target === this.find) {
      event.preventDefault();
      if (event.shiftKey) findPrevious(this.view);
      else findNext(this.view);
    } else if (event.target === this.replace) {
      event.preventDefault();
      replaceNext(this.view);
    }
  }
}

/** Opens the bar as it opens the first time, without Replace; open, it goes back to its field with the selected word. */
function openFind(view: EditorView): boolean {
  if (!searchPanelOpen(view.state) && (view.state.field(replacing, false) ?? false)) view.dispatch({ effects: showReplace.of(false) });
  return openSearchPanel(view);
}

/** Opens the bar with Replace, on a query the User may change. */
function openWithReplace(readonly: boolean) {
  return (view: EditorView): boolean => {
    if (!readonly && !(view.state.field(replacing, false) ?? false)) view.dispatch({ effects: showReplace.of(true) });
    openSearchPanel(view);
    return true;
  };
}

/** The search of the editor, its state and its bar (DEC-UX-376, DEC-UX-378). */
export function findAndReplace(readonly: boolean): Extension {
  return [replacing, search({ top: true, literal: true, createPanel: (view) => new FindBar(view, readonly) })];
}

/**
 * Its keys, in the SQL and in the bar: Cmd+F (Ctrl+F) opens it, or goes back to its field with the selected word; Cmd+Alt+F
 * opens it with Replace; Escape closes it. They come after the suggestions, which close theirs with Escape first.
 */
export function findKeymap(readonly: boolean): KeyBinding[] {
  return [
    { key: 'Mod-f', run: openFind, scope: 'editor search-panel', preventDefault: true },
    { key: 'Mod-Alt-f', run: openWithReplace(readonly), scope: 'editor search-panel', preventDefault: true },
    { key: 'Escape', run: (view) => searchPanelOpen(view.state) && closeSearchPanel(view), scope: 'editor search-panel' },
  ];
}
