<script lang="ts">
  import { anyValueOf, impossibleDefaults, ruleKindOf, type EdaField, type ImpossibleResult, type ImpossibleRule, type RuleKind } from '@datahub/contracts/eda';
  import RunButton from '@datahub/ui/components/RunButton.svelte';
  import { formatBytes } from '@datahub/ui/foundations/bytes.js';
  import { NO_PASSWORD_MANAGER } from '@datahub/ui/foundations/fields.js';
  import Icon from '@datahub/ui/foundations/Icon.svelte';
  import Sentence from '@datahub/ui/foundations/Sentence.svelte';
  import { currentLanguage, t, tParts } from '@datahub/ui/foundations/texts.svelte.js';
  import DateField from '@datahub/ui/primitives/DateField.svelte';
  import Loading from '@datahub/ui/primitives/Loading.svelte';
  import {
    BLANK_RULES,
    dataHubWhy,
    type FoundValues,
    number,
    onlyValuesOf,
    percent,
    RULE_TEXTS,
    ruleNumber,
    rulesInList,
    rulesToAdd,
    sameRule,
    valuesToTick,
    withoutRule,
    withRule,
    withValueTicked,
  } from '../lib/eda.js';
  import { conditionName, dayOfDate, nothingName, ruleText } from '../lib/edaWords.js';

  /**
   * The rules of a field of Impossible values, on the grey of its row (FR-ED-25, DEC-UX-385), as Disguised nulls edits
   * its lists there: under "Its rules", the rules Data Hub fills in from its type and role, ticked, each saying why; the
   * rule only the Owner gives, a first day or a highest number, unticked with its blank, as Data Hub never invents it
   * (DEC-ED-28); a rule added, with its condition (DEC-ED-49) and its bin; for a text, only these values, the values
   * Data Hub found, the most first, to tick; and Add a rule, which opens the window of a rule. A field that holds Any
   * value can be true shows that rule alone, with the why of the Owner (DEC-ED-57). A field without a rule says that Run
   * waits for it (DEC-ED-30). What changes goes with the next run.
   */
  let {
    field,
    rules,
    start,
    result,
    found,
    ran,
    adding = false,
    onchange,
    onadd,
    onapprove,
  }: {
    field: EdaField;
    /** Its rules now, as the next run takes them. */
    rules: readonly ImpossibleRule[];
    /** Its rules as kept with the EDA, else as Data Hub fills them in: what was not among them is new. */
    start: readonly ImpossibleRule[];
    /** Its result in the last run, for the first day and the highest number now, and the values of a text. */
    result: ImpossibleResult | null;
    /** The values of a text, as Data Hub looked them up, before a run gives them. */
    found?: FoundValues;
    /** Whether the EDA-Probe ran before: what changes runs with Run again, else with Run. */
    ran: boolean;
    /** Whether the window of a rule is open for this field. */
    adding?: boolean;
    onchange: (rules: ImpossibleRule[]) => void;
    onadd: () => void;
    /** Approves the read of the values of a text, above what runs freely. */
    onapprove?: () => void;
  } = $props();

  const language = $derived(currentLanguage());
  const uid = $props.id();
  const kind = $derived(ruleKindOf(field));
  const defaults = $derived(impossibleDefaults(field).map((rule) => rule.kind));
  const blank = $derived(BLANK_RULES[kind]);
  const free = $derived(anyValueOf(rules));
  const listed = $derived(rulesInList(field, rules).filter((one) => one !== 'onlyValues'));
  const addable = $derived(rulesToAdd(field, rules).length > 0);
  const ruleOf = (one: RuleKind) => rules.find((rule) => rule.kind === one);
  const isNew = (rule: ImpossibleRule) => !start.some((before) => sameRule(before, rule));

  /** What is typed in the blank of a rule, kept while it is unticked. */
  let drafts = $state<Partial<Record<RuleKind, string>>>({});
  const draftOf = (one: RuleKind): string => {
    const rule = ruleOf(one);
    if (drafts[one] !== undefined) return drafts[one] as string;
    if (rule?.kind === 'notBefore') return rule.day;
    if (rule?.kind === 'notBelow' || rule?.kind === 'notAbove') return String(rule.number);
    return '';
  };
  /** The rule a blank gives with what is typed in it; null while nothing fits. */
  function ruleFromDraft(one: RuleKind, typed: string): ImpossibleRule | null {
    const condition = ruleOf(one)?.condition;
    const by = { by: 'owner' as const, ...(condition ? { condition } : {}) };
    if (one === 'notBefore') return /^\d{4}-\d{2}-\d{2}$/.test(typed) ? { ...by, kind: 'notBefore', day: typed } : null;
    const value = ruleNumber(typed);
    if (value === null) return null;
    return one === 'notBelow' ? { ...by, kind: 'notBelow', number: value } : { ...by, kind: 'notAbove', number: value };
  }
  function typeIn(one: RuleKind, typed: string): void {
    drafts = { ...drafts, [one]: typed };
    const rule = ruleFromDraft(one, typed);
    onchange(rule ? withRule(rules, rule) : withoutRule(rules, one));
  }
  function tick(one: RuleKind, on: boolean): void {
    if (!on) {
      drafts = { ...drafts, [one]: draftOf(one) };
      onchange(withoutRule(rules, one));
      return;
    }
    if (defaults.includes(one)) {
      onchange(withRule(rules, { by: 'dataHub', kind: one } as ImpossibleRule));
      return;
    }
    const rule = ruleFromDraft(one, draftOf(one));
    if (rule) onchange(withRule(rules, rule));
  }

  /** Why a rule stands in the list: filled in by Data Hub, the blank of the Owner, given before, or added now. */
  function whyOf(one: RuleKind): { key: string; values?: Record<string, string | number> } {
    const rule = ruleOf(one);
    if (rule?.by === 'owner') return isNew(rule) ? { key: 'eda.rule.why.added', values: { run: ran ? 'again' : 'first' } } : { key: 'eda.rule.why.owner' };
    if (defaults.includes(one)) return { key: dataHubWhy(one, field) };
    const first = result?.dates?.first;
    const highest = result?.numbers?.highest;
    if (one === 'notBefore' && first) return { key: 'eda.rule.why.optional.first', values: { unit: field.role === 'period' ? 'week' : 'day', day: dayOfDate(first, language) } };
    if (one === 'notAbove' && highest !== null && highest !== undefined) return { key: 'eda.rule.why.optional.highest', values: { number: number(highest, language) } };
    return { key: 'eda.rule.why.optional' };
  }

  // Only these values: the values Data Hub found, the most first, and those ticked it did not find.
  const ticked = $derived(onlyValuesOf(rules));
  const toTick = $derived(valuesToTick(result, found, ticked));
  const shareOf = (rows: number | null): string => {
    if (rows === null || toTick.filled <= 0) return '';
    return rows / toTick.filled >= 0.01 ? percent(rows, toTick.filled, language) : t('eda.rule.onlyValues.rows', { count: rows });
  };
</script>

{#snippet conditionLine(rule: ImpossibleRule)}
  {#if rule.condition}
    <span class="cond">
      <Icon name="arrow-bend-down-right" />
      <span class="cond-word">{t('eda.rule.conditionWord', { kind: rule.condition.kind })}</span>
      {#each tParts('eda.rule.conditionIs', {}, { field: rule.condition.field, value: conditionName(rule.condition.value) }) as part, index (index)}
        {#if 'name' in part}<span class="filled">{part.name}</span>{:else}<span>{part.text.trim()}</span>{/if}
      {/each}
    </span>
  {/if}
{/snippet}

<div class="rules">
  <span class="label">{t('eda.rule.its')}</span>
  {#each listed as one (one)}
    {@const rule = ruleOf(one)}
    {@const why = whyOf(one)}
    {#if rule?.by === 'owner' && one !== blank}
      <!-- A rule of the Owner: ticked, with its condition, taken out with its bin. -->
      <div class="rule given" class:new={isNew(rule)}>
        <Icon name="check-square-fill" />
        <span>
          {ruleText(rule, language)}
          {@render conditionLine(rule)}
          {#if rule.kind === 'anyValue'}
            <!-- Its why, as the Owner wrote it (DEC-ED-57). -->
            <small class="why">{rule.why}</small>
            {#if isNew(rule)}<small>{t('eda.rule.why.added', { run: ran ? 'again' : 'first' })}</small>{/if}
          {:else}
            <small>{t(why.key, why.values)}</small>
          {/if}
        </span>
        <button type="button" class="rule-x" aria-label={t('eda.rule.remove', { rule: ruleText(rule, language) })} title={t('eda.rule.remove', { rule: ruleText(rule, language) })} onclick={() => onchange(withoutRule(rules, one))}><Icon name="trash" /></button>
      </div>
    {:else}
      {@const valued = one === 'notBefore' || one === 'notBelow' || one === 'notAbove'}
      {@const id = `${uid}-${one}`}
      <div class="rule" class:off={!rule} class:new={rule?.by === 'owner' && isNew(rule)}>
        <input id={id} type="checkbox" checked={rule !== undefined} disabled={!rule && valued && ruleFromDraft(one, draftOf(one)) === null} onchange={(event) => tick(one, event.currentTarget.checked)} />
        <span>
          <label for={id}>{t(RULE_TEXTS[one])}</label>
          {#if one === 'notBefore'}
            <span class="blank date">
              <DateField label={t('eda.rule.blank.dayOf', { rule: t(RULE_TEXTS[one]) })} empty={t('eda.rule.blank.day')} value={draftOf(one)} onchange={(value) => typeIn(one, value)} />
            </span>
          {:else if valued}
            <input {...NO_PASSWORD_MANAGER} class="blank" type="text" inputmode="decimal" aria-label={t('eda.rule.blank.numberOf', { rule: t(RULE_TEXTS[one]) })} placeholder={t('eda.rule.blank.number')} value={draftOf(one)} oninput={(event) => typeIn(one, event.currentTarget.value)} />
          {/if}
          {#if rule}{@render conditionLine(rule)}{/if}
          <small>{t(why.key, why.values)}</small>
        </span>
      </div>
    {/if}
  {/each}

  {#if kind === 'text' && !free}
    <!-- Only these values: the values Data Hub found, the most first, to tick (FR-ED-25). -->
    {@const rule = ruleOf('onlyValues')}
    <div class="values">
      <span class="name">{t(RULE_TEXTS.onlyValues)}</span>
      {#if rule}{@render conditionLine(rule)}{/if}
      <small>{t('eda.rule.onlyValues.about')}</small>
      {#if toTick.values.length > 0}
        <div class="vals">
          {#each toTick.values as one (one.value)}
            {@const on = ticked.includes(one.value)}
            <label class="val" class:on>
              <input type="checkbox" checked={on} onchange={(event) => onchange(withValueTicked(rules, one.value, event.currentTarget.checked))} />
              <span class:mono={one.value.trim() !== ''} class:word={one.value.trim() === ''}>{one.value.trim() === '' ? nothingName(one.value) : one.value}</span>
              {#if one.rows !== null}<small>{shareOf(one.rows)}</small>{/if}
            </label>
          {/each}
        </div>
        {#if toTick.more > 0}<small>{t('eda.rule.onlyValues.more', { count: toTick.more })}</small>{/if}
      {:else if !result && found?.state === 'looking'}
        <span class="looking">{t('eda.rule.onlyValues.looking')} <Loading inline /></span>
      {:else if !result && found?.state === 'approve'}
        <p class="note">{t('eda.rule.onlyValues.approve', { bytes: formatBytes(found.bytes, language) })}</p>
        {#if onapprove}<div class="approve"><RunButton bytes={found.bytes} approve onclick={onapprove} /></div>{/if}
      {:else if !result && found?.state === 'refused'}
        <p class="note warn">{t('eda.rule.onlyValues.refused', { reason: found.reason })}</p>
      {:else if !result && found?.state === 'failed'}
        <p class="note warn">{t('eda.rule.onlyValues.failed')}</p>
      {:else}
        <small>{t('eda.rule.onlyValues.none')}</small>
      {/if}
    </div>
  {/if}

  {#if rules.length === 0}
    <p class="needs"><Icon name="warning-circle-fill" /><span><Sentence key={kind === 'text' ? 'eda.rule.needs.text' : 'eda.rule.needs'} names={{ field: field.name }} /></span></p>
  {/if}
  {#if addable}
    <button type="button" class="add-rule" class:on={adding} aria-expanded={adding} onclick={onadd}><Icon name="plus" />{t('eda.rule.add')}</button>
  {/if}
</div>

<style>
  /* The rules of a field on the grey of its row (FR-ED-25). */
  .rules { font-size: var(--text-small); }
  .label { display: block; margin: 0 0 4px; font-size: var(--text-meta); color: var(--text-muted); }
  .rule { display: grid; grid-template-columns: 18px minmax(0, 1fr); gap: 6px; padding: 4px 0; line-height: 1.4; color: var(--text-primary); }
  .rule.off > span, .rule.off label { color: var(--text-secondary); }
  .rule input[type='checkbox'] { margin: 2px 0 0; accent-color: var(--text-primary); cursor: pointer; }
  .rule input[type='checkbox']:disabled { cursor: default; }
  .rule label { cursor: pointer; }
  .rule > :global(.icon) { font-size: 16px; margin-top: 1px; color: var(--text-primary); }
  .rule small, .values small { display: block; font-size: var(--text-meta); line-height: 1.45; color: var(--text-muted); }
  .rule.given { grid-template-columns: 18px minmax(0, 1fr) 24px; }
  /* A rule added since the last run, waiting for it. */
  .rule.new { background: color-mix(in srgb, var(--col-teal) 10%, var(--surface-solid)); border-radius: var(--radius-sm); padding: 6px; margin: 4px -6px; }
  .blank { display: inline-flex; margin: 2px 0 2px 4px; vertical-align: middle; }
  input.blank { width: 96px; box-sizing: border-box; padding: 2px 8px; border: 0; border-radius: var(--radius-field); background: var(--surface-solid); box-shadow: inset 0 0 0 1px var(--tint-active);
    font: var(--text-meta) var(--font-family); color: var(--text-primary); }
  input.blank::placeholder { color: var(--text-muted); font-style: italic; }
  .blank.date :global(.date-field) { min-width: 0; }
  .blank.date :global(.date-field input) { width: 96px; padding: 2px 0 2px 8px; font-size: var(--text-meta); }
  .cond { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-top: 4px; font-size: var(--text-meta); color: var(--text-secondary); }
  .cond > :global(.icon) { color: var(--text-muted); }
  .cond-word { font-style: italic; }
  .filled { display: inline-block; padding: 0 8px; border-radius: var(--radius-field); background: var(--surface-solid); box-shadow: inset 0 0 0 1px var(--tint-active); color: var(--text-primary);
    font-family: var(--font-mono); font-size: 11.5px; }
  .rule-x { all: unset; cursor: pointer; display: inline-grid; place-items: center; width: 22px; height: 22px; border-radius: var(--radius-pill); color: var(--text-muted); }
  .rule-x:hover { color: var(--text-primary); background: var(--tint-hover); }
  .rule-x:focus-visible { outline: 2px solid var(--text-secondary); }
  .values { margin-top: 2px; }
  .values .name { display: block; color: var(--text-primary); }
  .values > small { margin: 2px 0 8px; }
  .vals { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 6px; }
  .val { display: inline-flex; align-items: center; gap: 5px; padding: 3px 9px; border-radius: var(--radius-pill); background: var(--surface-solid); box-shadow: inset 0 0 0 1px var(--tint-active);
    font-size: 12px; cursor: pointer; }
  .val input { margin: 0; accent-color: var(--text-primary); cursor: pointer; }
  .val .mono { font-family: var(--font-mono); }
  .val .word { font-style: italic; }
  .val small { display: inline; font-size: 10.5px; color: var(--text-muted); }
  .looking { display: inline-flex; align-items: center; gap: 6px; font-size: var(--text-meta); color: var(--text-muted); }
  .note { margin: 0 0 6px; font-size: var(--text-meta); line-height: 1.45; color: var(--text-secondary); }
  .note.warn { color: var(--signal-warn); }
  .approve { margin-bottom: 6px; }
  .needs { display: flex; gap: 6px; align-items: flex-start; margin: 10px 0 0; font-size: var(--text-meta); line-height: 1.45; color: var(--signal-warn); }
  .needs :global(.icon) { margin-top: 2px; flex: none; }
  .add-rule { all: unset; box-sizing: border-box; cursor: pointer; display: inline-flex; gap: 6px; align-items: center; margin: 8px 0 0 -8px; padding: 4px 8px; border-radius: var(--radius-pill);
    font-size: var(--text-meta); color: var(--text-secondary); }
  .add-rule:hover, .add-rule.on { background: var(--tint-hover); color: var(--text-primary); }
  .add-rule:focus-visible { outline: 2px solid var(--text-secondary); }
</style>
