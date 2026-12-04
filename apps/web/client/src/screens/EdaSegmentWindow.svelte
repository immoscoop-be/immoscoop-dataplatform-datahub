<script lang="ts">
  import { SEGMENT_LIMITS, segmentSubject, type EdaField, type SegmentFilter } from '@datahub/contracts/eda';
  import FloatingWindow from '@datahub/ui/containers/FloatingWindow.svelte';
  import RunButton from '@datahub/ui/components/RunButton.svelte';
  import { formatBytes } from '@datahub/ui/foundations/bytes.js';
  import { NO_PASSWORD_MANAGER } from '@datahub/ui/foundations/fields.js';
  import Icon from '@datahub/ui/foundations/Icon.svelte';
  import { currentLanguage, t } from '@datahub/ui/foundations/texts.svelte.js';
  import Button from '@datahub/ui/primitives/Button.svelte';
  import DateField from '@datahub/ui/primitives/DateField.svelte';
  import Loading from '@datahub/ui/primitives/Loading.svelte';
  import { untrack } from 'svelte';
  import { conditionKindOf, type FoundValues, percent, ruleNumber } from '../lib/eda.js';
  import { filterSaid, nothingName } from '../lib/edaWords.js';
  import { roleWords } from '../lib/typeFields.js';

  /**
   * The window of the filter of a segment of Distribution of numbers (DEC-ED-68, DEC-ED-69), a floating window built
   * as the window of a rule of Impossible values (DEC-ED-49): the number it is a segment of; Only rows where, one field
   * of the Resource but that number, and its criteria by the kind of that field. A text is one of or is not one of
   * values, ticked from those Data Hub found, most first with their shares, or typed where it found none; is not one of
   * keeps the empty rows. A number or a date is between, is from or is before, from counted in and before not; a date
   * is chosen in the date field of Data Hub. Any field is empty or has a value. One condition per segment. It reads, in
   * a line, with how many rows it keeps where Data Hub knows the values; a segment runs with Run again and counts as the
   * row of its field does (DEC-ED-72).
   */
  let {
    field,
    filter,
    fields,
    probe,
    ran,
    found,
    taken = [],
    onlook,
    onsave,
    onclose,
  }: {
    /** The number it is a segment of. */
    field: string;
    /** Its filter now; null for a new one. */
    filter: SegmentFilter | null;
    /** The fields of the Resource, its own number among them. */
    fields: readonly EdaField[];
    /** The name of the EDA-Probe, for the head of the window. */
    probe: string;
    /** Whether the EDA-Probe ran before: it runs with Run again, else with Run. */
    ran: boolean;
    /** The values of each text as Data Hub looked them up. */
    found: Readonly<Record<string, FoundValues>>;
    /** The subjects of the other segments of that number: the same segment twice is not saved. */
    taken?: readonly string[];
    /** Looks up the values of a text, approved where its reading asks for that. */
    onlook: (field: string, approved?: boolean) => void;
    onsave: (filter: SegmentFilter) => void;
    onclose: () => void;
  } = $props();

  type Op = 'oneOf' | 'notOneOf' | 'between' | 'from' | 'before' | 'empty' | 'hasValue';
  const OP_TEXTS: Readonly<Record<Op, string>> = {
    oneOf: 'eda.segWin.op.oneOf',
    notOneOf: 'eda.segWin.op.notOneOf',
    between: 'eda.segWin.op.between',
    from: 'eda.segWin.op.from',
    before: 'eda.segWin.op.before',
    empty: 'eda.segWin.op.empty',
    hasValue: 'eda.segWin.op.hasValue',
  };
  const uid = $props.id();
  const language = $derived(currentLanguage());

  /** Every field of the Resource but the number it is a segment of (DEC-ED-69). */
  const others = $derived(fields.filter((one) => one.name !== field));
  const kindOf = (one: EdaField | undefined) => (one ? conditionKindOf(one.dataType) : null);
  /** The criteria of a field, by its kind. */
  const opsOf = (kind: ReturnType<typeof kindOf>): Op[] =>
    kind === 'text' ? ['oneOf', 'notOneOf', 'empty', 'hasValue'] : kind === 'number' || kind === 'date' ? ['between', 'from', 'before', 'empty', 'hasValue'] : ['empty', 'hasValue'];

  // The draft: as the filter is, else the first other field with its first criteria.
  const start = untrack(() => filter);
  let on = $state(untrack(() => start?.field ?? others[0]?.name ?? ''));
  let op = $state<Op>(
    untrack(() => {
      if (!start) return opsOf(kindOf(others.find((one) => one.name === on)))[0] ?? 'empty';
      if (start.kind !== 'range') return start.kind;
      return start.from !== undefined && start.before !== undefined ? 'between' : start.from !== undefined ? 'from' : 'before';
    }),
  );
  let values = $state<string[]>(untrack(() => (start && (start.kind === 'oneOf' || start.kind === 'notOneOf') ? [...start.values] : [])));
  let from = $state(untrack(() => (start?.kind === 'range' && start.from !== undefined ? String(start.from) : '')));
  let before = $state(untrack(() => (start?.kind === 'range' && start.before !== undefined ? String(start.before) : '')));
  let typed = $state('');

  const onField = $derived(others.find((one) => one.name === on));
  const kind = $derived(kindOf(onField));
  const ops = $derived(opsOf(kind));

  /** Another field, or criteria of another kind, start afresh. */
  function chooseField(name: string): void {
    on = name;
    op = opsOf(kindOf(others.find((one) => one.name === name)))[0] ?? 'empty';
    values = [];
    from = '';
    before = '';
  }
  function chooseOp(next: Op): void {
    op = next;
    if (next !== 'oneOf' && next !== 'notOneOf') values = [];
  }

  // The values of a text: looked up once it is chosen, as the rule only these values does (DEC-ED-69).
  const lookedUp = $derived(kind === 'text' ? found[on] : undefined);
  $effect(() => {
    if (kind === 'text' && (op === 'oneOf' || op === 'notOneOf') && untrack(() => found[on]) === undefined) untrack(() => onlook(on));
  });
  const offered = $derived.by(() => {
    const seen = lookedUp?.state === 'ran' ? lookedUp.values : [];
    const extra = values.filter((value) => !seen.some((one) => one.value === value)).map((value) => ({ value, rows: null as number | null }));
    return [...seen.map((one) => ({ value: one.value, rows: one.rows as number | null })), ...extra];
  });
  const listed = $derived(lookedUp?.state === 'ran' && lookedUp.values.length > 0);
  function tick(value: string, on: boolean): void {
    values = on ? [...values.filter((one) => one !== value), value] : values.filter((one) => one !== value);
  }
  function type(): void {
    const value = typed.trim();
    if (value === '' || values.includes(value) || values.length >= SEGMENT_LIMITS.values) return;
    values = [...values, value];
    typed = '';
  }

  /** A bound of a range as eda takes it: a day for a date, a number for a number; null while it misses one. */
  const boundOf = (typedBound: string): string | number | null => (kind === 'date' ? (/^\d{4}-\d{2}-\d{2}$/.test(typedBound) ? typedBound : null) : ruleNumber(typedBound));

  /** The filter as it stands in the window; null while it misses a value or a bound. */
  const draft = $derived.by((): SegmentFilter | null => {
    if (!onField) return null;
    switch (op) {
      case 'oneOf':
      case 'notOneOf':
        return values.length > 0 && values.length <= SEGMENT_LIMITS.values ? { kind: op, field: on, values: [...values] } : null;
      case 'between': {
        const low = boundOf(from);
        const high = boundOf(before);
        return low !== null && high !== null ? { kind: 'range', field: on, from: low, before: high } : null;
      }
      case 'from': {
        const low = boundOf(from);
        return low !== null ? { kind: 'range', field: on, from: low } : null;
      }
      case 'before': {
        const high = boundOf(before);
        return high !== null ? { kind: 'range', field: on, before: high } : null;
      }
      default:
        return { kind: op, field: on };
    }
  });
  const reads = $derived(draft ? `${field} · ${filterSaid(draft, language)}` : `${field} · ${on} …`);
  const twice = $derived(draft !== null && taken.includes(segmentSubject({ field, filter: draft })));
  const unchanged = $derived(draft !== null && filter !== null && JSON.stringify(draft) === JSON.stringify(filter));

  /** How many rows it keeps, where Data Hub knows the shares of the values of a text. */
  const share = $derived.by((): string | null => {
    if (lookedUp?.state !== 'ran' || lookedUp.filled <= 0 || (op !== 'oneOf' && op !== 'notOneOf') || values.length === 0) return null;
    const ticked = lookedUp.values.filter((one) => values.includes(one.value)).reduce((sum, one) => sum + one.rows, 0);
    return percent(op === 'oneOf' ? ticked : lookedUp.filled - ticked, lookedUp.filled, language);
  });
  /** What a field is, under the choice of it: its role, or its kind, whether it is mapped, and a Key Field. */
  const whatOf = (one: EdaField | undefined): string =>
    one ? [one.role ? roleWords(one.role) : t('eda.segWin.kind', { kind: kindOf(one) ?? 'other' }), ...(one.mapped ? [t('eda.field.mapped')] : []), ...(one.keyField ? [t('eda.segWin.keyField')] : [])].join(' · ') : '';
  const valueName = (value: string) => (value.trim() === '' ? nothingName(value) : value);
</script>

<FloatingWindow title={t(filter ? 'eda.segWin.its' : 'eda.segWin.new')} meta={t('eda.segWin.of', { field, probe })} icon="funnel" wide {onclose}>
  <div class="form">
    <div class="row">
      <span class="label">{t('eda.segWin.field')}</span>
      <div>
        <span class="chip"><Icon name="hash" />{field}</span>
        <p class="hint">{t('eda.segWin.field.hint')}</p>
      </div>
    </div>
    <div class="row">
      <span class="label">{t('eda.segWin.where')}</span>
      <div>
        <div class="line">
          <select {...NO_PASSWORD_MANAGER} class="mono" aria-label={t('eda.segWin.on')} value={on} onchange={(event) => chooseField(event.currentTarget.value)}>
            {#each others as one (one.name)}<option value={one.name}>{one.name}</option>{/each}
          </select>
          <select {...NO_PASSWORD_MANAGER} aria-label={t('eda.segWin.criteria')} value={op} onchange={(event) => chooseOp(event.currentTarget.value as Op)}>
            {#each ops as one (one)}<option value={one}>{t(OP_TEXTS[one])}</option>{/each}
          </select>
        </div>
        <p class="hint">{whatOf(onField)}</p>
        {#if op === 'oneOf' || op === 'notOneOf'}
          {#if listed}
            <div class="vals">
              {#each offered as one (one.value)}
                {@const ticked = values.includes(one.value)}
                <label class="val" class:on={ticked}>
                  <input type="checkbox" checked={ticked} onchange={(event) => tick(one.value, event.currentTarget.checked)} />
                  <span class:mono={one.value.trim() !== ''} class:word={one.value.trim() === ''}>{valueName(one.value)}</span>
                  {#if one.rows !== null && lookedUp?.state === 'ran'}<small>{percent(one.rows, lookedUp.filled, language)}</small>{/if}
                </label>
              {/each}
            </div>
            <p class="hint">{t(op === 'oneOf' ? 'eda.segWin.found.oneOf' : 'eda.segWin.found.notOneOf')}</p>
          {:else if lookedUp?.state === 'looking'}
            <p class="looking">{t('eda.rule.onlyValues.looking')} <Loading inline /></p>
          {:else}
            {#if lookedUp?.state === 'approve'}
              <p class="hint">{t('eda.rule.onlyValues.approve', { bytes: formatBytes(lookedUp.bytes, language) })}</p>
              <div class="approve"><RunButton bytes={lookedUp.bytes} approve onclick={() => onlook(on, true)} /></div>
            {:else if lookedUp?.state === 'refused'}
              <p class="hint warn">{t('eda.rule.onlyValues.refused', { reason: lookedUp.reason })}</p>
            {:else if lookedUp?.state === 'failed'}
              <p class="hint warn">{t('eda.rule.onlyValues.failed')}</p>
            {/if}
            <div class="chips">
              {#each values as value (value)}
                <span class="typed">{value}<button type="button" aria-label={t('eda.segWin.removeValue', { value })} onclick={() => tick(value, false)}>×</button></span>
              {/each}
              <input
                {...NO_PASSWORD_MANAGER}
                class="input mono"
                type="text"
                aria-label={t('eda.segWin.type')}
                placeholder={t('eda.segWin.type')}
                bind:value={typed}
                onkeydown={(event) => {
                  if (event.key !== 'Enter') return;
                  event.preventDefault();
                  type();
                }}
              />
            </div>
            <p class="hint">{t(op === 'oneOf' ? 'eda.segWin.typed.oneOf' : 'eda.segWin.typed.notOneOf')}</p>
          {/if}
        {:else if op === 'between' || op === 'from' || op === 'before'}
          <div class="range">
            {#if op !== 'before'}
              <label>
                <span>{t('eda.segWin.from')}</span>
                {#if kind === 'date'}
                  <DateField label={t('eda.segWin.from')} empty={t('eda.rule.blank.day')} value={from} onchange={(next) => (from = next)} />
                {:else}
                  <input {...NO_PASSWORD_MANAGER} id="{uid}-from" class="input bound" type="text" inputmode="decimal" placeholder={t('eda.rule.blank.number')} bind:value={from} />
                {/if}
              </label>
            {/if}
            {#if op !== 'from'}
              <label>
                <span>{t('eda.segWin.before')}</span>
                {#if kind === 'date'}
                  <DateField label={t('eda.segWin.before')} empty={t('eda.rule.blank.day')} value={before} onchange={(next) => (before = next)} />
                {:else}
                  <input {...NO_PASSWORD_MANAGER} id="{uid}-before" class="input bound" type="text" inputmode="decimal" placeholder={t('eda.rule.blank.number')} bind:value={before} />
                {/if}
              </label>
            {/if}
          </div>
          <p class="hint">{t('eda.segWin.range', { kind: kind === 'date' ? 'date' : 'number' })}</p>
        {/if}
        <p class="hint one">{t('eda.segWin.one')}</p>
      </div>
    </div>
    <div class="row">
      <span class="label">{t('eda.segWin.reads')}</span>
      <div>
        <p class="reads">{reads}</p>
        <p class="hint">{#if share}{t('eda.segWin.share', { share, field: on })}{' '}{/if}{t('eda.segWin.runs', { run: ran ? 'again' : 'first', probe })}</p>
      </div>
    </div>
  </div>

  {#snippet foot()}
    <span class="grow"></span>
    <Button variant="quiet" onclick={onclose}>{t('eda.segWin.cancel')}</Button>
    <Button variant="primary" disabled={!draft || twice || unchanged} onclick={() => draft && onsave(draft)}>{t(filter ? 'eda.segWin.save' : 'eda.segWin.add')}</Button>
  {/snippet}
</FloatingWindow>

<style>
  /* As the window of a rule: a label on the left, its field on the right (DEC-ED-49). */
  .form { display: flex; flex-direction: column; gap: 12px; padding: 12px 3px 3px 0; min-width: 0; }
  .row { display: grid; grid-template-columns: 84px minmax(0, 1fr); gap: 10px; align-items: start; }
  .label { font-size: var(--text-meta); color: var(--text-muted); }
  .row > .label { padding-top: 7px; }
  .hint { margin: 5px 0 0; font-size: var(--text-meta); line-height: 1.45; color: var(--text-muted); }
  .hint.warn { color: var(--signal-warn); }
  .hint.one { margin-top: 10px; }
  .chip { display: inline-flex; gap: 5px; align-items: center; padding: 2px 8px; border-radius: var(--radius-chip); background: var(--surface-sub); font: 12px var(--font-mono); color: var(--text-primary); }
  .chip :global(.icon) { color: var(--text-muted); }
  .line { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
  .line select { font: var(--text-small) var(--font-family); color: var(--text-primary); background: var(--surface-sub); border: 0; border-radius: var(--radius-field); padding: 6px 8px; }
  .line select.mono { font-family: var(--font-mono); font-size: 12px; }
  .vals { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px; }
  .val { display: inline-flex; align-items: center; gap: 5px; padding: 3px 9px; border-radius: var(--radius-pill); background: var(--surface-solid); box-shadow: inset 0 0 0 1px var(--tint-active); font-size: 12px; cursor: pointer; }
  .val input { margin: 0; accent-color: var(--text-primary); cursor: pointer; }
  .val .mono { font-family: var(--font-mono); }
  .val .word { font-style: italic; }
  .val small { font-size: 10.5px; color: var(--text-muted); }
  .chips { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; margin-top: 10px; }
  .typed { display: inline-flex; align-items: center; gap: 2px; padding: 2px 4px 2px 8px; border-radius: var(--radius-chip); background: var(--surface-sub); font: var(--text-meta) var(--font-mono); }
  .typed button { all: unset; cursor: pointer; padding: 0 4px; color: var(--text-muted); }
  .typed button:hover { color: var(--text-primary); }
  .input { box-sizing: border-box; font: var(--text-small) var(--font-family); color: var(--text-primary); background: var(--surface-sub); border: 0; border-radius: var(--radius-field); padding: 6px 8px; }
  .input:focus-visible { outline: 2px solid var(--text-secondary); outline-offset: 0; }
  .input.mono { font-family: var(--font-mono); font-size: 12px; min-width: 180px; flex: 1; }
  .input.bound { width: 120px; }
  .range { display: flex; flex-wrap: wrap; gap: 12px; margin-top: 10px; }
  .range label { display: inline-flex; gap: 6px; align-items: center; font-size: var(--text-small); color: var(--text-secondary); }
  .looking { display: inline-flex; align-items: center; gap: 6px; margin: 10px 0 0; font-size: var(--text-meta); color: var(--text-muted); }
  .approve { margin-top: 6px; }
  .reads { margin: 0; padding-top: 5px; font-size: var(--text-small); font-weight: var(--weight-medium); overflow-wrap: anywhere; }
  .grow { flex: 1; }
</style>
