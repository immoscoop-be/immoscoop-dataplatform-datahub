<script lang="ts">
  import { NO_PASSWORD_MANAGER } from '../foundations/fields.js';
  import Icon from '../foundations/Icon.svelte';
  import { portal } from '../foundations/portal.js';
  import { currentLanguage, t } from '../foundations/texts.svelte.js';
  import { fullDay, parseDay } from '../foundations/when.js';

  /**
   * The date field of Data Hub, in place of the date field of the browser (DEC-UX-393, DEC-UX-399): the day written as
   * Data Hub writes it, 1 Apr 2024, whatever the language of the browser; empty, what that means, such as "from the
   * start"; a click opens a calendar under it, the days from Monday, today ringed, the chosen day filled and the days of
   * a period between shaded, with in its foot the empty side and Today. A day can be typed too, day first: 1/4/2024 or
   * 1 apr 2024. Escape or a click beside it closes the calendar. Its value is the day as YYYY-MM-DD, or '' when empty.
   * Inline, in a sentence such as a condition of the Row filter (DEC-UX-413, DEC-UX-422), it has no box of its own: the
   * white box shows on hover and while it is typed in, and the calendar opens behind its icon rather than on a click.
   */
  let {
    value = $bindable(''),
    label,
    empty,
    clear,
    between = null,
    today = todayOf(new Date()),
    inline = false,
    invalid = $bindable(false),
    marked = false,
    describedby,
    onchange,
  }: {
    value?: string;
    /** What the day is, for a screen reader, such as "From". */
    label: string;
    /** What an empty field means, shown in it, such as "from the start". */
    empty?: string;
    /** The button in the foot of the calendar that empties the field, such as "From the start". */
    clear?: string;
    /** The period this day is a side of, whose days between are shaded. */
    between?: { from: string; to: string } | null;
    /** Today, as YYYY-MM-DD. */
    today?: string;
    /** In a sentence: no box of its own, and the calendar behind its icon. */
    inline?: boolean;
    /** Whether what was typed is no day; the field keeps the day it had. */
    invalid?: boolean;
    /** Marked from outside as missing or wrong, in the colour of what needs action. */
    marked?: boolean;
    /** The id of what says more about it, such as what it still needs. */
    describedby?: string;
    onchange?: (value: string) => void;
  } = $props();

  function todayOf(now: Date): string {
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  }

  const uid = $props.id();
  const language = $derived(currentLanguage());
  const LOCALES = { nl: 'nl-BE', en: 'en-GB' } as const;

  let field: HTMLElement | undefined = $state();
  let input: HTMLInputElement | undefined = $state();
  let typing = $state<string | null>(null);
  let calendar: HTMLDivElement | undefined = $state();
  let open = $state(false);
  let at = $state({ left: 0, top: 0 });
  /** The first day of the month the calendar shows. */
  let month = $state('');

  const shown = $derived(typing ?? (value ? fullDay(value, language) : ''));

  function show(): void {
    if (open) return;
    const start = value || between?.from || between?.to || today;
    month = `${start.slice(0, 7)}-01`;
    const box = field?.getBoundingClientRect();
    if (box) at = { left: Math.min(box.left, window.innerWidth - 292), top: box.bottom + 6 };
    open = true;
  }
  function choose(day: string): void {
    value = day;
    typing = null;
    invalid = false;
    open = false;
    onchange?.(day);
  }
  /** What was typed, read as a day: kept when it is one, marked when it is not. */
  function commit(): void {
    if (typing === null) return;
    const day = parseDay(typing);
    if (day === null) {
      invalid = true;
      return;
    }
    choose(day);
  }
  function step(months: number): void {
    const first = new Date(`${month}T00:00:00Z`);
    first.setUTCMonth(first.getUTCMonth() + months);
    month = first.toISOString().slice(0, 10);
  }

  /** The six weeks of the month shown, from a Monday. */
  const days = $derived.by(() => {
    if (!month) return [];
    const first = new Date(`${month}T00:00:00Z`);
    const start = new Date(first);
    start.setUTCDate(1 - ((first.getUTCDay() + 6) % 7));
    return Array.from({ length: 42 }, (_, index) => {
      const one = new Date(start);
      one.setUTCDate(start.getUTCDate() + index);
      const iso = one.toISOString().slice(0, 10);
      return { iso, number: one.getUTCDate(), out: one.getUTCMonth() !== first.getUTCMonth() };
    });
  });
  const title = $derived(month ? new Intl.DateTimeFormat(LOCALES[language], { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(Date.parse(`${month}T00:00:00Z`)) : '');
  /** The days of the week, from Monday, in two letters: Mo Tu … or ma di …. */
  const weekdays = $derived(
    Array.from({ length: 7 }, (_, index) =>
      new Intl.DateTimeFormat(LOCALES[language], { weekday: 'short', timeZone: 'UTC' }).format(Date.UTC(2024, 0, 1 + index)).replace('.', '').slice(0, 2),
    ),
  );
  const inside = (iso: string) => Boolean(between?.from && between?.to && iso > between.from && iso < between.to);
</script>

<svelte:window
  onkeydown={(event) => {
    if (event.key === 'Escape' && open) {
      event.stopPropagation();
      open = false;
    }
  }}
  onclick={(event) => {
    // Inline, the calendar is not tied to the focus of the field: a click beside both closes it.
    const path = event.composedPath();
    if (inline && open && !(field && path.includes(field)) && !(calendar && path.includes(calendar))) open = false;
  }}
/>

<span class="date-field" class:inline class:invalid class:marked bind:this={field}>
  <input
    {...NO_PASSWORD_MANAGER}
    bind:this={input}
    type="text"
    role={inline ? undefined : 'combobox'}
    inputmode="numeric"
    autocomplete="off"
    aria-label={label}
    aria-invalid={invalid}
    aria-describedby={describedby}
    aria-haspopup={inline ? undefined : 'dialog'}
    aria-controls={inline ? undefined : `${uid}-cal`}
    aria-expanded={inline ? undefined : open}
    placeholder={empty}
    title={invalid ? t('date.invalid') : undefined}
    value={shown}
    onfocus={inline ? undefined : show}
    onclick={inline ? undefined : show}
    oninput={(event) => {
      typing = event.currentTarget.value;
      invalid = false;
    }}
    onkeydown={(event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        commit();
      }
    }}
    onblur={() => {
      commit();
      if (!inline) open = false;
    }}
  />
  {#if inline}
    <button
      type="button"
      class="cal-button"
      aria-label={t('date.open')}
      aria-haspopup="dialog"
      aria-controls="{uid}-cal"
      aria-expanded={open}
      onclick={() => (open ? (open = false) : show())}
      onblur={(event) => {
        if (!(calendar && event.relatedTarget instanceof Node && calendar.contains(event.relatedTarget))) open = false;
      }}><Icon name="calendar-blank" /></button
    >
  {:else}
    <Icon name="calendar-blank" />
  {/if}
</span>

{#if open}
  <!-- The calendar keeps the focus in the field: a press inside it does not blur it. -->
  <div class="cal" id="{uid}-cal" data-calendar role="dialog" tabindex="-1" aria-label={t('date.open')} bind:this={calendar} style:left="{at.left}px" style:top="{at.top}px" {@attach portal} onmousedown={(event) => event.preventDefault()}>
    <div class="cal-head">
      <button type="button" aria-label={t('date.before')} onclick={() => step(-1)}><Icon name="caret-left" /></button>
      <b>{title}</b>
      <button type="button" aria-label={t('date.after')} onclick={() => step(1)}><Icon name="caret-right" /></button>
    </div>
    <div class="cal-grid">
      {#each weekdays as weekday (weekday)}<span class="wd">{weekday}</span>{/each}
      {#each days as one (one.iso)}
        <button type="button" class:out={one.out} class:today={one.iso === today} class:on={one.iso === value} class:in={inside(one.iso)} aria-pressed={one.iso === value} aria-label={fullDay(one.iso, language)} onclick={() => choose(one.iso)}>{one.number}</button>
      {/each}
    </div>
    <div class="cal-foot">
      {#if clear}<button type="button" onclick={() => choose('')}>{clear}</button>{/if}
      <button type="button" class="end" onclick={() => choose(today)}>{t('date.today')}</button>
    </div>
  </div>
{/if}

<style>
  .date-field { position: relative; display: inline-flex; align-items: center; min-width: 150px; border-radius: var(--radius-field); border: 1px solid var(--tint-active); background: var(--surface-solid); }
  .date-field input { flex: 1; min-width: 0; width: 120px; border: 0; background: none; padding: 7px 0 7px 10px; font: var(--text-small) var(--font-family); color: var(--text-primary); }
  .date-field input::placeholder { color: var(--text-muted); font-style: italic; }
  .date-field input:focus { outline: none; }
  .date-field:focus-within { outline: 2px solid var(--text-secondary); outline-offset: 1px; }
  .date-field.invalid { border-color: var(--signal-warn); }
  .date-field :global(.icon) { margin: 0 10px 0 6px; color: var(--text-muted); pointer-events: none; }
  /* Inline, in a sentence: no box of its own; the white box on hover and while it is typed in; empty, a dashed outline. */
  .date-field.inline { min-width: 0; height: 28px; box-sizing: border-box; padding-right: 2px; border: 0; border-radius: var(--radius-chip); background: none; flex: none; }
  .date-field.inline:hover, .date-field.inline:focus-within { background: var(--surface-solid); }
  .date-field.inline:has(input:placeholder-shown):not(:focus-within) { outline: 1px dashed color-mix(in srgb, var(--text-muted) 45%, transparent); outline-offset: -1px; }
  .date-field.inline input { field-sizing: content; width: auto; min-width: 7ch; max-width: 130px; padding: 0 2px 0 8px; }
  .date-field.inline.invalid, .date-field.marked { box-shadow: inset 0 0 0 1px var(--signal-warn); }
  .cal-button { flex: none; width: 24px; height: 24px; display: grid; place-items: center; padding: 0; border: 0; border-radius: var(--radius-chip); background: none;
    color: var(--text-muted); cursor: pointer; }
  .cal-button:hover, .cal-button[aria-expanded='true'] { color: var(--text-primary); background: var(--tint-hover); }
  .cal-button :global(.icon) { margin: 0; color: inherit; }
  .cal { position: fixed; z-index: 60; width: 272px; padding: 12px; border-radius: var(--radius-lg); background: var(--surface-solid);
    box-shadow: var(--glass-shadow), 0 0 0 1px var(--tint-active); font: var(--text-small) var(--font-family); color: var(--text-primary); }
  .cal button { border: 0; background: none; cursor: pointer; font: inherit; color: inherit; }
  .cal-head { display: flex; align-items: center; gap: 6px; margin-bottom: 8px; }
  .cal-head b { flex: 1; text-align: center; font-weight: var(--weight-medium); }
  .cal-head button { width: 28px; height: 28px; display: grid; place-items: center; border-radius: var(--radius-pill); color: var(--text-secondary); }
  .cal-head button:hover { background: var(--tint-hover); }
  .cal-grid { display: grid; grid-template-columns: repeat(7, 1fr); gap: 2px; text-align: center; }
  .wd { font-size: var(--text-meta); color: var(--text-muted); padding: 4px 0; }
  .cal-grid button { height: 32px; border-radius: var(--radius-pill); font-variant-numeric: tabular-nums; }
  .cal-grid button:hover { background: var(--tint-hover); }
  .cal-grid button.out { color: var(--text-muted); opacity: 0.5; }
  .cal-grid button.today { box-shadow: inset 0 0 0 1px var(--text-muted); }
  .cal-grid button.in { background: var(--tint-hover); border-radius: 0; }
  .cal-grid button.on { background: var(--text-primary); color: var(--surface-solid); font-weight: var(--weight-medium); }
  .cal-foot { display: flex; align-items: center; gap: 8px; margin-top: 10px; padding-top: 10px; border-top: 1px solid var(--tint-hover); }
  .cal-foot button { font-size: var(--text-meta); color: var(--text-secondary); padding: 4px 8px; border-radius: var(--radius-pill); }
  .cal-foot button:hover { background: var(--tint-hover); color: var(--text-primary); }
  .cal-foot .end { margin-left: auto; }
</style>
