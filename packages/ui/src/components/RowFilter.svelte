<script lang="ts">
  import {
    ALLOWED,
    compareValues,
    type Condition,
    type ConditionValue,
    familyOf,
    fieldOf,
    type FilterField,
    FIRST_OPERATOR,
    kindOf,
    OPERATOR,
    type Operator,
    parseNumber,
    type ValueKind,
    whyNotComparable,
  } from '@datahub/contracts/row-filter';
  import { type FilterCondition, type FilterRef, type FilterValue, isRef, valueKey } from '@datahub/contracts/source-cte';
  import { tick } from 'svelte';
  import { NO_PASSWORD_MANAGER } from '../foundations/fields.js';
  import Icon from '../foundations/Icon.svelte';
  import { t } from '../foundations/texts.svelte.js';
  import DateField from '../primitives/DateField.svelte';
  import { type DraftProblem, infoOf, joinWord, operatorHint, operatorPhrase, operatorWords, problemText, refLabel, refText, whyText } from './rowFilter.js';

  /**
   * The Row filter (DEC-RC-44, built as drawn in row-filter.html: DEC-UX-422): which rows, as conditions joined by and,
   * without grouping. A condition reads as a sentence on one line (DEC-UX-413): the field, how, the value, then an ⓘ
   * where there is something to know and a × at its end. A word with an arrow opens a list under it: the field, from
   * every field of the Resource, with a search from seven fields on; how, in words in the line and with its symbol in
   * its list; true or false. A day keeps the calendar of Data Hub's date field; a text or a number is typed where it
   * stands; a list is chips on the line. The parts have no box of their own: the white box shows on hover, while a list
   * is open and while a value is typed in. A new condition is filled in the order it reads: its field, then how, which
   * opens by itself, then the value, which takes the focus. What is missing or wrong is marked on its part, with one
   * line under the condition, once its value was left or at once when `strict`, as at Save.
   *
   * Its value is the conditions as they are kept, incomplete ones too while they are filled in; `complete` says whether
   * every condition is complete, what is typed and not yet a value included, so that what holds them can wait for it.
   * It reads them back in RowFilterSentence, RowFilterChips and RowFilterQuery.
   *
   * The Filter of a Source CTE also holds values that are no value yet (DEC-UX-445, DEC-SR-62): a Parameter of the query,
   * in the colour of Parameters, and a day counted from today with the sign of a function. They show as tokens without
   * an arrow, and go with their condition; picking them, typing @ or "90 days ago" in the list of days, is DEC-UX-463
   * and not built.
   */
  let {
    conditions = $bindable([]),
    fields,
    complete = $bindable(true),
    strict = false,
    label,
    empty,
    today,
    onchange,
  }: {
    conditions?: FilterCondition[];
    /** Every field of the Resource, in its order. */
    fields: readonly FilterField[];
    complete?: boolean;
    /** Marks everything missing or wrong at once, as at Save. */
    strict?: boolean;
    /** What the conditions pick, for a screen reader: "Which rows" unless given. */
    label?: string;
    /** What no condition means where it is used: "No condition: every row." unless given. */
    empty?: string;
    /** Today, as YYYY-MM-DD, for the calendar. */
    today?: string;
    onchange?: (conditions: FilterCondition[]) => void;
  } = $props();

  type Menu = 'field' | 'operator' | 'bool';

  /** A condition while it is filled in: what is typed is kept as typed, so that it can be marked and corrected. */
  interface Draft {
    key: number;
    field: string;
    operator: Operator | '';
    /** Per side, what is typed for a text or a number, or the day as YYYY-MM-DD. */
    raw: string[];
    /** Per side, whether what was typed as a day is no day. */
    badDay: boolean[];
    /** Per side, or for true or false, a Parameter or a day counted from today in place of a value (DEC-SR-62). */
    refs: (FilterRef | null)[];
    list: FilterValue[];
    /** What is typed in a list and not added yet. */
    pending: string;
    bool: boolean | null;
    /** The values as they came, kept for a condition this filter cannot read, such as on a field that is gone. */
    kept: FilterValue[];
    /** Whether its value was left once: from then on what is missing or wrong shows. */
    touched: boolean;
  }

  const uid = $props.id();
  let root: HTMLDivElement | undefined = $state();
  let drafts = $state<Draft[]>([]);
  let open = $state<{ key: number; menu: Menu } | null>(null);
  let query = $state('');
  let active = $state('');
  let counter = 0;
  /** The conditions last taken in or sent out, as JSON, so that only a change from outside starts the drafts again. */
  let synced: string | null = null;
  let typed = '';
  let typedAt = 0;

  const searchable = $derived(fields.length > 6);
  const typeOf = (name: string): string => fieldOf(fields, name)?.type ?? '';
  const kindAt = (draft: Draft): ValueKind | null => {
    const field = fieldOf(fields, draft.field);
    return field ? kindOf(field.type) : null;
  };
  const fits = (draft: Draft): boolean => {
    const kind = kindAt(draft);
    return Boolean(kind && draft.operator && ALLOWED[kind].includes(draft.operator));
  };
  const arityAt = (draft: Draft) => (draft.operator ? OPERATOR[draft.operator].arity : null);

  function draftOf(condition: FilterCondition): Draft {
    const kind = (() => {
      const field = fieldOf(fields, condition.field);
      return field ? kindOf(field.type) : null;
    })();
    const arity = condition.operator ? OPERATOR[condition.operator].arity : null;
    const sides = arity === 1 || arity === 2 ? condition.values.slice(0, arity) : [];
    return {
      key: ++counter,
      field: condition.field,
      operator: condition.operator,
      raw: sides.map((value) => (isRef(value) ? '' : String(value))),
      badDay: [false, false],
      refs: sides.map((value) => (isRef(value) ? value : null)),
      list: arity === 'list' ? [...condition.values] : [],
      pending: '',
      bool: kind === 'bool' && typeof condition.values[0] === 'boolean' ? condition.values[0] : null,
      kept: [...condition.values],
      touched: false,
    };
  }

  /** A side of a value: what it is kept as, '' when nothing is given, null when what was typed is no value of its type. */
  function sideValue(draft: Draft, side: number): FilterValue | '' | null {
    const ref = draft.refs[side];
    if (ref) return ref;
    const kind = kindAt(draft);
    const raw = draft.raw[side] ?? '';
    if (!kind) return null;
    const family = familyOf(kind);
    if (family === 'day') return draft.badDay[side] ? null : raw;
    if (family === 'number') return parseNumber(raw, typeOf(draft.field));
    return raw;
  }

  function conditionOf(draft: Draft): FilterCondition {
    const base = { field: draft.field, operator: draft.operator };
    // A condition on a field that is no longer in the Resource keeps its values as they came, and says so; a Note in
    // force that holds it is removed by Data Hub at the next sync (DEC-UX-425).
    if (!kindAt(draft)) return { ...base, values: [...draft.kept] };
    if (!fits(draft)) return { ...base, values: [] };
    const arity = OPERATOR[draft.operator as Operator].arity;
    if (arity === 0) return { ...base, values: [] };
    const ref = draft.refs[0];
    if (kindAt(draft) === 'bool') return { ...base, values: ref ? [ref] : draft.bool === null ? [] : [draft.bool] };
    if (arity === 'list') return { ...base, values: [...draft.list] };
    const values: FilterValue[] = [];
    for (let side = 0; side < arity; side += 1) {
      const value = sideValue(draft, side);
      if (value === null || value === '') break;
      values.push(value);
    }
    return { ...base, values };
  }

  /** A value typed in a list, as it is kept; null when it is no value of the type. */
  function listValue(text: string, draft: Draft): ConditionValue | null {
    const value = kindAt(draft) === 'int' ? parseNumber(text, typeOf(draft.field)) : text;
    return value === '' ? null : value;
  }

  /** What a condition still needs, the first in the order it reads (point 12 of OP-UX-157); null when it is complete. */
  function problemAt(draft: Draft): DraftProblem | null {
    if (!draft.field) return 'chooseField';
    // A condition on a field that is gone only says so here; a Note in force that holds it is removed by Data Hub (DEC-UX-425).
    if (!fieldOf(fields, draft.field)) return 'fieldGone';
    const kind = kindAt(draft);
    if (!kind) return 'notComparable';
    if (!fits(draft)) return 'chooseOperator';
    const arity = OPERATOR[draft.operator as Operator].arity;
    if (arity === 0) return null;
    if (kind === 'bool') return draft.bool === null && !draft.refs[0] ? 'chooseBool' : null;
    if (arity === 'list') {
      const pending = draft.pending.split(',').map((token) => token.trim()).filter(Boolean);
      if (pending.length) return pending.some((token) => listValue(token, draft) === null) ? 'badValue' : 'pending';
      return draft.list.length ? null : 'giveValues';
    }
    const values = Array.from({ length: arity }, (_, side) => sideValue(draft, side));
    if (values.some((value) => value === '')) return arity === 2 ? 'giveEnds' : 'giveValue';
    if (values.some((value) => value === null)) return 'badValue';
    const [from, to] = values as [FilterValue, FilterValue];
    // A Parameter or a day counted from today has its value only at a run: query says then what does not fit (DEC-SR-62).
    if (isRef(from) || isRef(to)) return null;
    return arity === 2 && compareValues(from, to) > 0 ? 'endsReversed' : null;
  }

  // The conditions from outside start the drafts again; the drafts go out as the conditions they are.
  $effect.pre(() => {
    const json = JSON.stringify(conditions);
    if (json === synced) return;
    synced = json;
    drafts = conditions.map(draftOf);
  });
  const current = $derived(drafts.map(conditionOf));
  $effect(() => {
    const json = JSON.stringify(current);
    if (json === synced) return;
    synced = json;
    // Only a condition that came with a Parameter or a day counted from today holds one: what it held goes out as it came.
    const next = current.map((condition) => ({ ...condition, values: [...condition.values] }));
    conditions = next;
    onchange?.(next);
  });
  const allComplete = $derived(drafts.every((draft) => problemAt(draft) === null));
  $effect(() => {
    complete = allComplete;
  });

  // ── Changing a part: what changing the field or the operator keeps (point 11 of OP-UX-157) ──

  /** The operator changes: what of the value still fits is kept, a list keeping its first value and the other way round. */
  function setOperator(draft: Draft, operator: Operator): void {
    const was = arityAt(draft);
    const now = OPERATOR[operator].arity;
    if (now === 'list' && was !== 'list') {
      const first = sideValue(draft, 0);
      draft.list = first === null || first === '' ? [] : [first];
      draft.pending = '';
      draft.refs = [];
    } else if (now !== 'list' && was === 'list') {
      // A Parameter or a day counted from today stays as the first value, as a plain one does.
      const first = draft.list[0];
      draft.raw = first === undefined || isRef(first) ? [] : [String(first)];
      draft.refs = first !== undefined && isRef(first) ? [first] : [];
      draft.badDay = [false, false];
    }
    draft.operator = operator;
    if (kindAt(draft) === 'bool' && operator !== 'eq') draft.bool = null;
  }

  /**
   * The field changes: the operator stays when the new type allows it, else the first that fits it; the value stays when
   * the type is of the same kind, read again as the new type has it, and is emptied when not.
   */
  function setField(draft: Draft, name: string): void {
    const was = kindAt(draft);
    draft.field = name;
    const now = kindAt(draft) as ValueKind;
    const operator = draft.operator && ALLOWED[now].includes(draft.operator) ? draft.operator : FIRST_OPERATOR[now];
    if (!was || familyOf(was) !== familyOf(now) || now === 'bool') {
      Object.assign(draft, { operator, raw: [], badDay: [false, false], refs: [], list: [], pending: '', bool: null });
    } else {
      setOperator(draft, operator);
      draft.list = draft.list.flatMap((value): FilterValue[] => {
        if (isRef(value)) return [value];
        const again = listValue(String(value), draft);
        return again === null ? [] : [again];
      });
    }
    draft.kept = [];
    draft.touched = false;
  }

  /** What is typed in a list is added, each value before a comma; what is no value of the type stays typed. */
  function addTyped(draft: Draft): void {
    const rest: string[] = [];
    for (const token of draft.pending.split(',').map((one) => one.trim()).filter(Boolean)) {
      const value = listValue(token, draft);
      if (value === null) rest.push(token);
      else if (!draft.list.includes(value)) draft.list.push(value);
    }
    draft.pending = rest.join(', ');
  }

  // ── The lists under a word ──

  const isOpen = (draft: Draft, menu: Menu): boolean => open?.key === draft.key && open.menu === menu;
  const matching = $derived.by(() => {
    const words = query.trim().toLowerCase();
    return fields.filter((field) => !words || field.name.toLowerCase().includes(words) || (field.description ?? '').toLowerCase().includes(words));
  });

  /** The choices of a list the arrows move through: a field that cannot be chosen is passed over. */
  function choicesOf(draft: Draft, menu: Menu): string[] {
    if (menu === 'field') return matching.filter((field) => kindOf(field.type)).map((field) => field.name);
    if (menu === 'operator') {
      const kind = kindAt(draft);
      return kind ? [...ALLOWED[kind]] : [];
    }
    return ['true', 'false'];
  }

  const at = (key: number, part: string): string => `[data-key="${key}"] ${part}`;

  async function focusOn(selector: string): Promise<void> {
    await tick();
    root?.querySelector<HTMLElement>(selector)?.focus();
  }

  /** The active choice in view, and in the focus unless the search keeps it. */
  async function showActive(): Promise<void> {
    await tick();
    const option = root?.querySelector<HTMLElement>('.rf-pop .rf-opt.active');
    option?.scrollIntoView?.({ block: 'nearest' });
    if (!(document.activeElement instanceof HTMLInputElement && document.activeElement.dataset.search !== undefined)) option?.focus();
  }

  async function openMenu(draft: Draft, menu: Menu): Promise<void> {
    query = '';
    open = { key: draft.key, menu };
    const choices = choicesOf(draft, menu);
    if (menu === 'field') active = choices.includes(draft.field) ? draft.field : (choices[0] ?? '');
    else if (menu === 'operator') active = fits(draft) ? draft.operator : (choices[0] ?? '');
    else active = draft.bool === false ? 'false' : 'true';
    if (menu === 'field' && searchable) await focusOn(at(draft.key, '[data-search]'));
    else await showActive();
  }

  async function close(refocus: boolean): Promise<void> {
    const was = open;
    open = null;
    if (refocus && was) await focusOn(at(was.key, `[data-token="${was.menu}"]`));
  }

  function pickField(draft: Draft, name: string): void {
    if (!kindOf(typeOf(name))) return;
    setField(draft, name);
    void openMenu(draft, 'operator');
  }

  /** After how, the value is next: its list for true or false, else its first part takes the focus. */
  async function pickOperator(draft: Draft, operator: Operator): Promise<void> {
    setOperator(draft, operator);
    if (OPERATOR[operator].arity === 0) return close(true);
    if (kindAt(draft) === 'bool') return openMenu(draft, 'bool');
    open = null;
    await focusOn(at(draft.key, '[data-value="0"] input, ' + at(draft.key, 'input[data-value="0"]')));
  }

  function pickBool(draft: Draft, value: boolean): void {
    draft.bool = value;
    draft.touched = true;
    void close(true);
  }

  function pick(draft: Draft, menu: Menu, value: string): void {
    if (menu === 'field') pickField(draft, value);
    else if (menu === 'operator') void pickOperator(draft, value as Operator);
    else pickBool(draft, value === 'true');
  }

  function toggle(draft: Draft, menu: Menu): void {
    if (isOpen(draft, menu)) void close(false);
    else void openMenu(draft, menu);
  }

  function onTokenKey(event: KeyboardEvent, draft: Draft, menu: Menu): void {
    if (event.key === 'ArrowDown' && !isOpen(draft, menu)) {
      event.preventDefault();
      void openMenu(draft, menu);
    }
  }

  /** The keys of a list: the arrows move, Enter picks, Escape closes; in the list of operators, typing one moves to it. */
  function onMenuKey(event: KeyboardEvent, draft: Draft, menu: Menu): void {
    const choices = choicesOf(draft, menu);
    const index = choices.indexOf(active);
    const inSearch = event.target instanceof HTMLInputElement;
    const go = (to: number) => {
      event.preventDefault();
      active = choices[(to + choices.length) % choices.length] ?? active;
      void showActive();
    };
    if (event.key === 'ArrowDown') return go(index + 1);
    if (event.key === 'ArrowUp') return go(index < 0 ? choices.length - 1 : index - 1);
    if (!inSearch && event.key === 'Home') return go(0);
    if (!inSearch && event.key === 'End') return go(choices.length - 1);
    if (event.key === 'Enter') {
      event.preventDefault();
      const chosen = choices.includes(active) ? active : choices[0];
      if (chosen !== undefined) pick(draft, menu, chosen);
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      void close(true);
      return;
    }
    if (event.key === 'Tab') {
      open = null;
      return;
    }
    if (menu === 'operator' && event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      const now = Date.now();
      typed = (now - typedAt < 900 ? typed : '') + event.key.toLowerCase();
      typedAt = now;
      const operators = choices as Operator[];
      const found =
        operators.find((operator) => OPERATOR[operator].typed.includes(typed)) ??
        operators.find((operator) => OPERATOR[operator].typed.some((word) => word.startsWith(typed)));
      if (found) go(operators.indexOf(found));
      else if (event.key === ' ') event.preventDefault();
    }
  }

  // ── Adding, removing and leaving a condition ──

  async function add(): Promise<void> {
    drafts.push({ key: ++counter, field: '', operator: '', raw: [], badDay: [false, false], refs: [], list: [], pending: '', bool: null, kept: [], touched: false });
    const added = drafts.at(-1);
    if (added) await openMenu(added, 'field');
  }

  async function remove(draft: Draft): Promise<void> {
    if (open?.key === draft.key) open = null;
    drafts = drafts.filter((one) => one.key !== draft.key);
    await focusOn('[data-add]');
  }

  /** Enter in a value: it counts as left, and from the first end the second is next. */
  function onValueKey(event: KeyboardEvent, draft: Draft, side: number): void {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    draft.touched = true;
    if (side === 0) void focusOn(`${at(draft.key, '[data-value="1"] input')}, ${at(draft.key, 'input[data-value="1"]')}`);
  }

  function onListKey(event: KeyboardEvent, draft: Draft): void {
    const input = event.currentTarget as HTMLInputElement;
    if (event.key === 'Enter') {
      event.preventDefault();
      addTyped(draft);
      input.value = draft.pending;
      draft.touched = true;
    } else if (event.key === 'Backspace' && input.value === '' && draft.list.length) {
      event.preventDefault();
      draft.list.pop();
    }
  }

  /** A day chosen: kept; the first of two, with the last still empty, leads on to the last, as a typed one does. */
  function onDay(draft: Draft, side: number, value: string): void {
    draft.raw[side] = value;
    draft.badDay[side] = false;
    const holder = root?.querySelector(at(draft.key, `[data-value="${side}"]`));
    if (arityAt(draft) === 2 && side === 0 && !draft.raw[1] && holder?.contains(document.activeElement)) {
      void focusOn(at(draft.key, '[data-value="1"] input'));
    }
  }

  /** A click beside the filter closes an open list; the path counts, as the click may have redrawn its target. */
  function onWindowClick(event: MouseEvent): void {
    if (open && root && !event.composedPath().includes(root)) open = null;
  }

  /** The focus going to another part of the filter closes an open list. */
  function onFocusIn(event: FocusEvent): void {
    if (!open || !(event.target instanceof Element)) return;
    const slot = event.target.closest<HTMLElement>('[data-slot]');
    if (slot?.dataset.slot !== `${open.key}-${open.menu}`) open = null;
  }

  /**
   * Whether the line under a condition shows what it still needs: after Save (strict) or once the condition was left.
   * A field that is gone is said at once, as nothing the User does on the line brings it back (OP-UX-164).
   */
  const shownFor = (draft: Draft): boolean => strict || draft.touched;
</script>

<svelte:window onclick={onWindowClick} />

{#snippet refToken(ref: FilterRef, side: number)}
  <!-- A Parameter or a day counted from today: shown as drawn, not picked here (DEC-UX-445; picking is DEC-UX-463). -->
  <span class="rf-slot"
    ><span
      class="rf-tok rf-tok-val rf-ref"
      class:par={'parameter' in ref}
      role="img"
      data-value={side}
      aria-label={refLabel(ref)}
      title={'parameter' in ref ? t('rowFilter.parameter.hint', { name: ref.parameter }) : t('rowFilter.daysAgo.hint')}
      >{#if !('parameter' in ref)}<Icon name="function" />{/if}<span class="rf-t">{refText(ref)}</span></span
    ></span
  >
{/snippet}

<div class="rf" role="group" aria-label={label ?? t('rowFilter.label')} bind:this={root} onfocusin={onFocusIn}>
  {#each drafts as draft, index (draft.key)}
    {@const field = fieldOf(fields, draft.field)}
    {@const kind = field ? kindOf(field.type) : null}
    {@const family = kind ? familyOf(kind) : null}
    {@const operator = fits(draft) ? (draft.operator as Operator) : null}
    {@const arity = operator ? OPERATOR[operator].arity : null}
    {@const problem = problemAt(draft)}
    {@const shown = problem !== null && (shownFor(draft) || problem === 'fieldGone')}
    {@const message = shown && problem ? problemText(problem, draft, fields, draft.pending.trim()) : ''}
    {@const described = message ? `${uid}-msg-${draft.key}` : undefined}
    {@const info = operator && field ? infoOf(operator, field) : ''}
    {@const values = Array.from({ length: arity === 2 ? 2 : 1 }, (_, side) => sideValue(draft, side))}
    <div class="rf-cond" role="group" aria-label={t('rowFilter.condition', { number: index + 1 })} data-key={draft.key}>
      <div class="rf-row">
        <span class="rf-slot" data-slot="{draft.key}-field">
          <button
            type="button"
            class="rf-tok rf-tok-field"
            class:empty={!draft.field}
            class:bad={shown && (problem === 'chooseField' || problem === 'fieldGone' || problem === 'notComparable')}
            data-token="field"
            aria-haspopup="listbox"
            aria-expanded={isOpen(draft, 'field')}
            aria-label={field ? t('rowFilter.field.named', { name: field.name, type: field.type }) : draft.field ? t('rowFilter.field.only', { name: draft.field }) : t('rowFilter.field')}
            aria-describedby={described}
            title={field ? `${field.name} · ${field.type}` : undefined}
            onclick={() => toggle(draft, 'field')}
            onkeydown={(event) => onTokenKey(event, draft, 'field')}
          >
            <span class="rf-t">{draft.field || t('rowFilter.field.empty')}</span><span class="caret"><Icon name="caret-down" /></span>
          </button>
          {#if isOpen(draft, 'field')}
            {@const activeAt = matching.findIndex((one) => one.name === active)}
            <div class="rf-pop rf-fmenu">
              {#if searchable}
                <label class="rf-search">
                  <Icon name="magnifying-glass" />
                  <input
                    {...NO_PASSWORD_MANAGER}
                    type="text"
                    role="combobox"
                    data-search
                    aria-label={t('rowFilter.fields.find')}
                    aria-expanded="true"
                    aria-autocomplete="list"
                    aria-controls="{uid}-fields"
                    aria-activedescendant={activeAt >= 0 ? `${uid}-field-${activeAt}` : undefined}
                    placeholder={t('rowFilter.fields.find')}
                    autocomplete="off"
                    value={query}
                    oninput={(event) => {
                      query = event.currentTarget.value;
                      active = choicesOf(draft, 'field')[0] ?? '';
                    }}
                    onkeydown={(event) => onMenuKey(event, draft, 'field')}
                  />
                </label>
              {/if}
              {#if matching.length}
                <div class="rf-opts" id="{uid}-fields" role="listbox" tabindex="-1" aria-label={t('rowFilter.fields')} onkeydown={(event) => onMenuKey(event, draft, 'field')}>
                  {#each matching as one, place (one.name)}
                    {@const why = whyNotComparable(one.type)}
                    {@const about = why ? whyText(why) : [one.dateField ? t('rowFilter.fields.dateField') : '', one.description ?? ''].filter(Boolean).join(' · ')}
                    <button
                      type="button"
                      role="option"
                      id="{uid}-field-{place}"
                      class="rf-opt rf-fopt"
                      class:active={one.name === active}
                      aria-selected={one.name === draft.field}
                      aria-disabled={why ? 'true' : undefined}
                      tabindex="-1"
                      onclick={() => pickField(draft, one.name)}
                    >
                      <span class="rf-name">{#if one.dateField}<Icon name="calendar-blank" />{/if}{one.name}</span><span class="rf-type">{one.type}</span>
                      {#if about}<span class="rf-d">{about}</span>{/if}
                    </button>
                  {/each}
                </div>
              {:else}
                <p class="rf-none">{t('rowFilter.fields.none')}</p>
              {/if}
            </div>
          {/if}
        </span>

        {#if kind && family && field}
          <span class="rf-slot" data-slot="{draft.key}-operator">
            <button
              type="button"
              class="rf-tok rf-tok-op"
              class:empty={!operator}
              class:bad={shown && problem === 'chooseOperator'}
              data-token="operator"
              aria-haspopup="listbox"
              aria-expanded={isOpen(draft, 'operator')}
              aria-label={operator ? t('rowFilter.operator.named', { symbol: OPERATOR[operator].symbol, words: operatorPhrase(operator, family) }) : t('rowFilter.operator')}
              aria-describedby={described}
              onclick={() => toggle(draft, 'operator')}
              onkeydown={(event) => onTokenKey(event, draft, 'operator')}
            >
              <span class="rf-t">{operator ? operatorWords(operator, family) : t('rowFilter.operator.empty')}</span><span class="caret"><Icon name="caret-down" /></span>
            </button>
            {#if isOpen(draft, 'operator')}
              <div class="rf-pop rf-omenu">
                <p class="rf-caption">{t('rowFilter.operators.caption', { type: field.type })}</p>
                <div role="listbox" tabindex="-1" aria-label={t('rowFilter.operators')} onkeydown={(event) => onMenuKey(event, draft, 'operator')}>
                  {#each ALLOWED[kind] as one (one)}
                    {@const words = operatorPhrase(one, family)}
                    {@const hint = operatorHint(one)}
                    {@const same = words === OPERATOR[one].symbol}
                    <button type="button" role="option" class="rf-opt rf-oopt" class:active={one === active} aria-selected={one === operator} tabindex="-1" onclick={() => pickOperator(draft, one)}>
                      <span class="rf-sym">{OPERATOR[one].symbol}</span><span>{same ? (hint ?? words) : words}</span>
                      {#if one === operator}<span class="rf-check"><Icon name="check" /></span>{/if}
                      {#if hint && !same}<span class="rf-d">{hint}</span>{/if}
                    </button>
                  {/each}
                </div>
              </div>
            {/if}
          </span>
        {/if}

        {#if operator && family && arity !== 0}
          {#if kind === 'bool' && draft.refs[0]}
            {@render refToken(draft.refs[0], 0)}
          {:else if kind === 'bool'}
            <span class="rf-slot" data-slot="{draft.key}-bool">
              <button
                type="button"
                class="rf-tok rf-tok-val"
                class:empty={draft.bool === null}
                class:bad={shown && problem === 'chooseBool'}
                data-token="bool"
                aria-haspopup="listbox"
                aria-expanded={isOpen(draft, 'bool')}
                aria-label={draft.bool === null ? t('rowFilter.value') : t('rowFilter.value.named', { value: String(draft.bool) })}
                aria-describedby={described}
                onclick={() => toggle(draft, 'bool')}
                onkeydown={(event) => onTokenKey(event, draft, 'bool')}
              >
                <span class="rf-t">{draft.bool === null ? t('rowFilter.bool.empty') : String(draft.bool)}</span><span class="caret"><Icon name="caret-down" /></span>
              </button>
              {#if isOpen(draft, 'bool')}
                <div class="rf-pop rf-omenu">
                  <div role="listbox" tabindex="-1" aria-label={t('rowFilter.value')} onkeydown={(event) => onMenuKey(event, draft, 'bool')}>
                    {#each [true, false] as one (one)}
                      <button type="button" role="option" class="rf-opt rf-bopt" class:active={String(one) === active} aria-selected={draft.bool === one} tabindex="-1" onclick={() => pickBool(draft, one)}>
                        <span class="rf-sym">{String(one)}</span>{#if draft.bool === one}<span class="rf-check"><Icon name="check" /></span>{/if}
                      </button>
                    {/each}
                  </div>
                </div>
              {/if}
            </span>
          {:else if arity === 'list'}
            {@const typedWrong = draft.pending.split(',').some((token) => token.trim() !== '' && listValue(token.trim(), draft) === null)}
            <!-- The label points at its input, so that a click beside the chips types, and never presses the × of a chip. -->
            <label class="rf-chipsin" class:bad={shown && (draft.list.length === 0 || typedWrong)} for="{uid}-list-{draft.key}">
              {#each draft.list as value (valueKey(value))}
                {@const shownAs = isRef(value) ? refText(value) : String(value)}
                <span class="rf-tag" class:rf-ref={isRef(value)} class:par={isRef(value) && 'parameter' in value} title={isRef(value) ? refLabel(value) : undefined}
                  >{#if isRef(value) && !('parameter' in value)}<Icon name="function" />{/if}{shownAs}<button
                    type="button"
                    class="rf-x"
                    aria-label={t('rowFilter.list.remove', { value: shownAs })}
                    onclick={(event) => {
                      event.preventDefault();
                      draft.list = draft.list.filter((one) => one !== value);
                      void focusOn(at(draft.key, 'input[data-value="0"]'));
                    }}><Icon name="x" /></button
                  ></span
                >
              {/each}
              <input
                {...NO_PASSWORD_MANAGER}
                type="text"
                id="{uid}-list-{draft.key}"
                data-value="0"
                value={draft.pending}
                placeholder={draft.list.length ? t('rowFilter.list.another') : t('rowFilter.list.empty')}
                inputmode={kind === 'int' ? 'numeric' : undefined}
                aria-label={t('rowFilter.list.label')}
                aria-invalid={typedWrong}
                aria-describedby={described}
                autocomplete="off"
                oninput={(event) => {
                  draft.pending = event.currentTarget.value;
                  if (draft.pending.includes(',')) {
                    addTyped(draft);
                    event.currentTarget.value = draft.pending;
                  }
                }}
                onkeydown={(event) => onListKey(event, draft)}
                onblur={() => (draft.touched = true)}
              />
            </label>
          {:else}
            {#each values as value, side (side)}
              {@const wrong = value === null}
              {@const marked = shown && (wrong || value === '' || problem === 'endsReversed')}
              {@const ref = draft.refs[side]}
              {#if side === 1}<span class="rf-word">{joinWord(family)}</span>{/if}
              {#if ref}
                {@render refToken(ref, side)}
              {:else if family === 'day'}
                <span class="rf-day" data-value={side}>
                  <DateField
                    inline
                    label={arity === 2 ? t(side === 0 ? 'rowFilter.firstDay' : 'rowFilter.lastDay') : t('rowFilter.value')}
                    empty={t('rowFilter.day.empty')}
                    value={draft.raw[side] ?? ''}
                    bind:invalid={draft.badDay[side]}
                    {marked}
                    describedby={described}
                    between={arity === 2 ? { from: draft.raw[0] ?? '', to: draft.raw[1] ?? '' } : null}
                    {today}
                    onchange={(day) => onDay(draft, side, day)}
                  />
                </span>
              {:else}
                <input
                  {...NO_PASSWORD_MANAGER}
                  type="text"
                  class="rf-vin"
                  class:mono={family === 'text'}
                  class:bad={marked}
                  data-value={side}
                  value={draft.raw[side] ?? ''}
                  inputmode={family === 'number' ? 'decimal' : undefined}
                  placeholder={family === 'number' ? t('rowFilter.number.empty') : t('rowFilter.value.empty')}
                  aria-label={arity === 2 ? t(side === 0 ? 'rowFilter.from' : 'rowFilter.to') : t('rowFilter.value')}
                  aria-invalid={wrong}
                  aria-describedby={described}
                  autocomplete="off"
                  oninput={(event) => (draft.raw[side] = event.currentTarget.value)}
                  onkeydown={(event) => onValueKey(event, draft, side)}
                  onblur={() => (draft.touched = true)}
                />
              {/if}
            {/each}
          {/if}
        {/if}

        {#if info}
          <!-- Focusable, so that the keyboard reaches what there is to know, as a hover does. -->
          <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
          <span class="rf-info" role="img" tabindex="0" aria-label={info} title={info}><Icon name="info" /></span>
        {/if}
        <button type="button" class="rf-x rf-remove" aria-label={t('rowFilter.remove')} title={t('rowFilter.remove')} onclick={() => remove(draft)}><Icon name="x" /></button>
      </div>
      <p class="rf-msg" id="{uid}-msg-{draft.key}" hidden={!message}><Icon name="warning-circle" /><span>{message}</span></p>
    </div>
  {:else}
    <p class="rf-empty">{empty ?? t('rowFilter.empty')}</p>
  {/each}
  <button type="button" class="rf-add" data-add onclick={add}><Icon name="plus" />{t('rowFilter.add')}</button>
</div>

<style>
  /* As drawn in row-filter.css: it sits on grey, as in a frame or a sheet. */
  .rf { display: flex; flex-direction: column; gap: 6px; }
  .rf-cond { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
  .rf-row { display: flex; align-items: center; gap: 4px; flex-wrap: nowrap; min-width: 0; min-height: 32px; }
  .rf-slot { position: relative; display: inline-flex; align-items: center; min-width: 0; flex: 0 1 auto; }

  /* A word that opens a list: the field, how, true or false */
  .rf-tok { display: inline-flex; align-items: center; gap: 4px; max-width: 100%; min-width: 0; height: 28px; box-sizing: border-box; padding: 0 6px 0 8px;
    border: 0; border-radius: var(--radius-chip); background: none; font: var(--text-small) var(--font-family); color: var(--text-primary); cursor: pointer; white-space: nowrap; }
  .rf-tok .rf-t { overflow: hidden; text-overflow: ellipsis; min-width: 0; }
  .caret { display: inline-flex; font-size: 10px; color: var(--text-muted); flex: none; }
  /* The white box only on hover, while its list is open, or while it is typed in */
  .rf-tok:hover, .rf-tok[aria-expanded='true'], .rf-vin:hover, .rf-vin:focus, .rf-chipsin:hover, .rf-chipsin:focus-within { background: var(--surface-solid); }
  .rf-tok[aria-expanded='true'], .rf-tok:focus-visible { outline: 2px solid var(--text-secondary); outline-offset: 1px; }
  .rf-tok-field .rf-t, .rf-tok-val .rf-t { font: 12.5px var(--font-mono); }
  /* How reads as the verb of the sentence: plain words in the colour of the text around them */
  .rf-tok-op { color: var(--text-secondary); padding: 0 4px 0 5px; }
  .rf-tok-op:hover, .rf-tok-op[aria-expanded='true'] { color: var(--text-primary); }
  /* A part still to fill in: a dashed outline, the placeholder in italics */
  .rf-tok.empty .rf-t { font: italic var(--text-small) var(--font-family); color: var(--text-muted); }
  .rf-tok.empty:not([aria-expanded='true']), .rf-vin:placeholder-shown:not(:focus), .rf-chipsin:not(:has(.rf-tag)):not(:focus-within) {
    outline: 1px dashed color-mix(in srgb, var(--text-muted) 45%, transparent); outline-offset: -1px; }

  /* A value typed where it stands, as wide as what it holds */
  .rf-vin { field-sizing: content; min-width: 6ch; max-width: 240px; height: 28px; box-sizing: border-box; padding: 0 8px; border: 0; border-radius: var(--radius-chip);
    background: none; font: var(--text-small) var(--font-family); color: var(--text-primary); flex: 0 1 auto; }
  .rf-vin.mono, .rf-chipsin input { font: 12.5px var(--font-mono); }
  .rf-vin:focus, .rf-chipsin:focus-within { outline: 2px solid var(--text-secondary); outline-offset: 1px; }
  .rf-vin::placeholder, .rf-chipsin input::placeholder { color: var(--text-muted); font: italic var(--text-small) var(--font-family); }
  .rf-day { display: inline-flex; flex: none; }
  /* A list of values, for is one of and is none of: chips on the same line, Enter or a comma after each */
  .rf-chipsin { display: inline-flex; align-items: center; gap: 3px; flex-wrap: nowrap; min-width: 0; max-width: 340px; height: 28px; box-sizing: border-box; padding: 0 3px;
    border-radius: var(--radius-chip); background: none; overflow-x: auto; scrollbar-width: none; cursor: text; flex: 0 1 auto; }
  .rf-chipsin input { field-sizing: content; min-width: 5ch; border: 0; background: none; outline: none; padding: 0 4px; color: var(--text-primary); }
  .rf-tag { flex: none; display: inline-flex; align-items: center; gap: 1px; height: 22px; box-sizing: border-box; padding: 0 1px 0 7px; border-radius: var(--radius-chip);
    background: var(--tint-hover); font: 12px var(--font-mono); color: var(--text-primary); }
  .rf-word { flex: none; font-size: var(--text-small); color: var(--text-secondary); padding: 0 2px; }
  .rf-tok.bad, .rf-vin.bad, .rf-chipsin.bad { box-shadow: inset 0 0 0 1px var(--signal-warn); }
  /* A Parameter in the colour of Parameters, a day counted from today with the sign of a function (DEC-UX-445) */
  .rf-ref { cursor: default; padding-right: 8px; }
  .rf-ref:hover { background: none; }
  .rf-ref :global(.icon) { flex: none; font-size: 12px; color: var(--text-muted); }
  .rf-ref.par .rf-t, .rf-tag.rf-ref.par { color: var(--code-param); }
  .rf-tag.rf-ref { gap: 3px; }

  /* What to know, what is missing, remove and add */
  .rf-info { flex: none; width: 22px; height: 22px; display: grid; place-items: center; border-radius: 50%; color: var(--text-muted); cursor: help; font-size: 14px; }
  .rf-info:hover, .rf-info:focus-visible { color: var(--text-primary); background: var(--tint-hover); outline: none; }
  .rf-x { flex: none; width: 26px; height: 26px; padding: 0; border-radius: 50%; border: 0; background: none; color: var(--text-muted); cursor: pointer; display: grid; place-items: center; }
  .rf-remove { margin-left: auto; }
  .rf-x:hover { background: var(--tint-active); color: var(--text-primary); }
  .rf-tag .rf-x { width: 18px; height: 18px; font-size: 10px; }
  .rf-msg { margin: 0 0 2px 4px; display: flex; align-items: center; gap: 5px; font-size: var(--text-meta); line-height: 1.45; color: var(--signal-warn); }
  .rf-msg[hidden] { display: none; }
  .rf-msg :global(.icon) { font-size: 13px; }
  .rf-empty { margin: 0; font-size: var(--text-small); color: var(--text-muted); }
  .rf-add { align-self: flex-start; display: inline-flex; align-items: center; gap: 6px; border: 0; background: none; padding: 5px 8px; margin-left: -4px; border-radius: var(--radius-pill);
    font: var(--weight-medium) var(--text-small) var(--font-family); color: var(--text-secondary); cursor: pointer; }
  .rf-add:hover { background: var(--tint-active); color: var(--text-primary); }

  /* The lists under a word */
  .rf-pop { position: absolute; top: calc(100% + 6px); left: 0; z-index: 20; width: max-content; min-width: 160px; max-width: 330px; box-sizing: border-box; padding: 6px;
    border-radius: var(--radius-md); background: var(--surface-solid); box-shadow: var(--sheet-shadow); outline: 1px solid var(--tint-active); font-size: var(--text-small); }
  .rf-fmenu { width: 320px; }
  .rf-caption { margin: 0; padding: 8px 8px 4px; font-size: var(--text-meta); color: var(--text-muted); }
  .rf-search { display: flex; align-items: center; gap: 6px; margin: 0 0 4px; padding: 6px 9px; border-radius: var(--radius-chip); background: var(--surface-sub); color: var(--text-muted); }
  .rf-search input { flex: 1; min-width: 0; border: 0; background: none; outline: none; font: var(--text-small) var(--font-family); color: var(--text-primary); }
  .rf-opts { max-height: 392px; overflow: auto; }
  .rf-opt { width: 100%; display: grid; align-items: baseline; gap: 1px 10px; padding: 6px 8px; border: 0; border-radius: var(--radius-chip); background: none; font: inherit; color: inherit;
    text-align: left; cursor: pointer; }
  .rf-opt:hover, .rf-opt.active { background: var(--tint-hover); }
  .rf-opt:focus-visible { outline: 2px solid var(--text-secondary); outline-offset: -2px; }
  .rf-opt[aria-selected='true'] { background: var(--tint-active); }
  .rf-opt[aria-disabled='true'] { cursor: not-allowed; }
  .rf-opt[aria-disabled='true'] > :not(.rf-d) { opacity: 0.5; }
  .rf-d { font-size: var(--text-meta); color: var(--text-muted); line-height: 1.4; }
  .rf-name { font: 12px var(--font-mono); }
  .rf-type { font: 10.5px var(--font-mono); color: var(--text-muted); white-space: nowrap; }
  .rf-sym { font: 13px var(--font-mono); color: var(--text-primary); white-space: nowrap; }
  .rf-fopt { grid-template-columns: minmax(0, 1fr) auto; }
  .rf-fopt .rf-name { display: inline-flex; align-items: center; gap: 5px; overflow: hidden; text-overflow: ellipsis; }
  .rf-fopt .rf-name :global(.icon) { font-size: 12px; color: var(--text-secondary); }
  .rf-fopt .rf-d { grid-column: 1 / -1; }
  .rf-oopt { grid-template-columns: 92px minmax(0, 1fr) 14px; }
  .rf-oopt .rf-d { grid-column: 2 / 3; }
  .rf-check { grid-column: 3; grid-row: 1; display: inline-flex; font-size: 12px; }
  .rf-bopt { grid-template-columns: minmax(0, 1fr) 0 14px; }
  .rf-none { margin: 0; padding: 10px 8px; color: var(--text-muted); font-size: var(--text-small); }
</style>
