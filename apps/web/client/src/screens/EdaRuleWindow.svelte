<script lang="ts">
  import { IMPOSSIBLE_LIMITS, RULES_BY_KIND, ruleKindOf, type EdaField, type ImpossibleRule, type RuleCondition, type RuleKind } from '@datahub/contracts/eda';
  import FloatingWindow from '@datahub/ui/containers/FloatingWindow.svelte';
  import { NO_PASSWORD_MANAGER } from '@datahub/ui/foundations/fields.js';
  import Icon from '@datahub/ui/foundations/Icon.svelte';
  import Sentence from '@datahub/ui/foundations/Sentence.svelte';
  import { currentLanguage, t } from '@datahub/ui/foundations/texts.svelte.js';
  import Button from '@datahub/ui/primitives/Button.svelte';
  import DateField from '@datahub/ui/primitives/DateField.svelte';
  import { anyValueFits, BLANK_RULES, conditionKindOf, conditionValue, RULE_ICONS, RULE_TEXTS, ruleNumber, rulesInList, VALUED } from '../lib/eda.js';
  import { ruleReads } from '../lib/edaWords.js';

  /**
   * The window of a rule of Impossible values (FR-ED-25), a floating window as the window of a Parameter is: the field
   * it is for; the rules its kind can have, those in its list already marked and not to choose; a day or a number where
   * the rule needs one; a condition, none, or unless or only when another field of the Resource is a value (DEC-ED-49);
   * and how the rule reads, in a sentence. A text, or a field that is neither a date nor a number, can take Any value
   * can be true instead, with the why of the Owner and without a condition, as its only rule (DEC-ED-57). A rule of
   * one's own in SQL is not offered (DEC-ED-48). Add the rule puts it on the grey of the row, where it waits for the
   * next run.
   */
  let {
    field,
    rules,
    fields,
    known = {},
    ran,
    probe,
    onadd,
    onclose,
  }: {
    field: EdaField;
    /** The rules of the field now. */
    rules: readonly ImpossibleRule[];
    /** The fields of the Resource, for a condition. */
    fields: readonly EdaField[];
    /** The values of a text that Data Hub found, offered for the value of a condition on it. */
    known?: Readonly<Record<string, readonly string[]>>;
    /** Whether the EDA-Probe ran before: the rule runs with Run again, else with Run. */
    ran: boolean;
    /** The name of the EDA-Probe, for the head of the window. */
    probe: string;
    onadd: (rule: ImpossibleRule) => void;
    onclose: () => void;
  } = $props();

  const uid = $props.id();
  const language = $derived(currentLanguage());
  const kind = $derived(ruleKindOf(field));
  const all = $derived(RULES_BY_KIND[kind]);
  const had = $derived(rulesInList(field, rules));
  /** Any value can be true is the only rule of its field: not beside another (DEC-ED-57). */
  const alone = (one: RuleKind): boolean => one === 'anyValue' && !anyValueFits(rules);
  /** The rule chosen: the first its field can have that is not in its list. */
  let chosen = $state<RuleKind | null>(null);
  const rule = $derived(chosen ?? all.find((one) => !had.includes(one) && !alone(one)) ?? null);
  let day = $state('');
  let typed = $state('');
  let why = $state('');

  // The condition: none, or unless or only when another field is a value.
  const others = $derived(fields.filter((one) => one.name !== field.name && conditionKindOf(one.dataType) !== null));
  let conditioned = $state(false);
  let when = $state<RuleCondition['kind']>('unless');
  let on = $state('');
  let value = $state('');
  const onField = $derived(others.find((one) => one.name === on) ?? others[0]);
  const onKind = $derived(onField ? conditionKindOf(onField.dataType) : null);
  const condition = $derived.by((): RuleCondition | null => {
    if (!conditioned || !onField || !onKind) return null;
    const given = conditionValue(onKind, value);
    return given === null ? null : { kind: when, field: onField.name, value: given };
  });

  /** The rule as it stands in the window; null while it misses a day, a number or the value of its condition. */
  const draft = $derived.by((): ImpossibleRule | null => {
    if (!rule || had.includes(rule) || alone(rule)) return null;
    if (rule === 'anyValue') {
      const said = why.replace(/\s+/g, ' ').trim();
      return said === '' || said.length > IMPOSSIBLE_LIMITS.why ? null : { by: 'owner', kind: 'anyValue', why: said };
    }
    if (conditioned && !condition) return null;
    const by = { by: 'owner' as const, ...(condition ? { condition } : {}) };
    switch (rule) {
      case 'notBefore':
        return /^\d{4}-\d{2}-\d{2}$/.test(day) ? { ...by, kind: rule, day } : null;
      case 'notBelow':
      case 'notAbove': {
        const number = ruleNumber(typed);
        return number === null ? null : { ...by, kind: rule, number };
      }
      case 'onlyValues':
        return null;
      default:
        return { ...by, kind: rule } as ImpossibleRule;
    }
  });
  /** How it reads: the rule as it stands, with … where a part is still missing. */
  const reads = $derived.by(() => {
    if (draft) return ruleReads(draft, language);
    const missing = { key: 'eda.rule.reads', values: { rule: rule ? `${t(RULE_TEXTS[rule])}${rule in VALUED ? ' …' : ''}` : '…', kind: conditioned && rule !== 'anyValue' ? when : 'none' }, names: { field: onField?.name ?? '…', value: value.trim() === '' ? '…' : value } };
    return missing;
  });

  function choose(one: RuleKind): void {
    chosen = one;
    day = '';
    typed = '';
  }
</script>

<FloatingWindow title={t('eda.ruleWin.title')} meta={t('eda.ruleWin.of', { field: field.name, probe })} icon="list-checks" wide {onclose}>
  <div class="form">
    <div class="row">
      <span class="label">{t('eda.ruleWin.field')}</span>
      <div>
        <span class="chip">{#if field.keyField}<Icon name="key" />{/if}{field.name}</span>
        <p class="hint">{t('eda.ruleWin.kinds', { kind: kind ?? 'other' })}</p>
      </div>
    </div>
    <div class="row">
      <span class="label">{t('eda.ruleWin.rule')}</span>
      <div>
        <div class="kinds" role="radiogroup" aria-label={t('eda.ruleWin.rule')}>
          {#each all as one (one)}
            {@const listed = had.includes(one)}
            <button
              type="button"
              class="kind"
              class:on={!listed && rule === one}
              class:had={listed}
              role="radio"
              aria-checked={!listed && rule === one}
              disabled={listed || alone(one)}
              title={listed ? t(BLANK_RULES[kind] === one && !rules.some((given) => given.kind === one) ? 'eda.ruleWin.had.blank' : 'eda.ruleWin.had') : alone(one) ? t('eda.ruleWin.anyValue.alone') : undefined}
              onclick={() => choose(one)}><Icon name={listed ? 'check' : RULE_ICONS[one]} />{t(RULE_TEXTS[one])}{one in VALUED ? ' …' : ''}</button
            >
          {/each}
        </div>
        <p class="hint">{t('eda.ruleWin.ticked')}</p>
      </div>
    </div>
    {#if rule && VALUED[rule] === 'day'}
      <div class="row">
        <span class="label">{t('eda.ruleWin.day')}</span>
        <div><DateField label={t('eda.ruleWin.day')} empty={t('eda.rule.blank.day')} value={day} onchange={(next) => (day = next)} /></div>
      </div>
    {:else if rule && VALUED[rule] === 'number'}
      <div class="row">
        <label class="label" for="{uid}-number">{t('eda.ruleWin.number')}</label>
        <div><input {...NO_PASSWORD_MANAGER} id="{uid}-number" class="input" type="text" inputmode="decimal" placeholder={t('eda.rule.blank.number')} bind:value={typed} /></div>
      </div>
    {:else if rule === 'anyValue'}
      <!-- Any value can be true: the why of the Owner, in place of a condition (DEC-ED-57). -->
      <div class="row">
        <label class="label" for="{uid}-why">{t('eda.ruleWin.why')}</label>
        <div>
          <input {...NO_PASSWORD_MANAGER} id="{uid}-why" class="input why" type="text" maxlength={IMPOSSIBLE_LIMITS.why} placeholder={t('eda.ruleWin.why.example')} bind:value={why} />
          <p class="hint">{t('eda.ruleWin.why.about')}</p>
        </div>
      </div>
    {/if}
    {#if rule !== 'anyValue'}
    <div class="row">
      <span class="label">{t('eda.ruleWin.condition')}</span>
      <div class="opts" role="radiogroup" aria-label={t('eda.ruleWin.condition')}>
        <label class="opt"><input type="radio" name="{uid}-cond" checked={!conditioned} onchange={() => (conditioned = false)} />{t('eda.ruleWin.none')}</label>
        <label class="opt">
          <input type="radio" name="{uid}-cond" checked={conditioned} disabled={others.length === 0} onchange={() => (conditioned = true)} />
          <select {...NO_PASSWORD_MANAGER} aria-label={t('eda.ruleWin.when')} bind:value={when} disabled={others.length === 0} onfocus={() => (conditioned = true)}>
            <option value="unless">{t('eda.rule.conditionWord', { kind: 'unless' })}</option>
            <option value="onlyWhen">{t('eda.rule.conditionWord', { kind: 'onlyWhen' })}</option>
          </select>
          <select
            {...NO_PASSWORD_MANAGER}
            class="mono"
            aria-label={t('eda.ruleWin.onField')}
            value={onField?.name ?? ''}
            disabled={others.length === 0}
            onfocus={() => (conditioned = true)}
            onchange={(event) => {
              on = event.currentTarget.value;
              value = '';
            }}
          >
            {#each others as one (one.name)}<option value={one.name}>{one.name}</option>{/each}
          </select>
          <span>{t('eda.ruleWin.is')}</span>
          {#if onKind === 'boolean'}
            <select {...NO_PASSWORD_MANAGER} class="mono" aria-label={t('eda.ruleWin.value')} bind:value onfocus={() => (conditioned = true)}>
              <option value=""></option>
              <option value="true">true</option>
              <option value="false">false</option>
            </select>
          {:else if onKind === 'date'}
            <DateField label={t('eda.ruleWin.value')} empty={t('eda.rule.blank.day')} {value} onchange={(next) => ((value = next), (conditioned = true))} />
          {:else}
            <input
              {...NO_PASSWORD_MANAGER}
              class="input mono value"
              type="text"
              inputmode={onKind === 'number' ? 'decimal' : undefined}
              list={onKind === 'text' ? `${uid}-values` : undefined}
              aria-label={t('eda.ruleWin.value')}
              placeholder={t(onKind === 'number' ? 'eda.rule.blank.number' : 'eda.ruleWin.aValue')}
              disabled={others.length === 0}
              bind:value
              onfocus={() => (conditioned = true)}
            />
          {/if}
        </label>
        {#if onKind === 'text'}
          <datalist id="{uid}-values">{#each known[onField?.name ?? ''] ?? [] as one (one)}<option value={one}></option>{/each}</datalist>
        {/if}
      </div>
    </div>
    {/if}
    <div class="row">
      <span class="label">{t('eda.ruleWin.reads')}</span>
      <div>
        <p class="reads"><Sentence key={reads.key} values={reads.values} names={reads.names} /></p>
        <p class="hint">{t('eda.ruleWin.runs', { run: ran ? 'again' : 'first', probe })}</p>
      </div>
    </div>
  </div>

  {#snippet foot()}
    <span class="grow"></span>
    <Button variant="quiet" onclick={onclose}>{t('eda.ruleWin.cancel')}</Button>
    <Button variant="primary" disabled={!draft} onclick={() => draft && onadd(draft)}>{t('eda.ruleWin.add')}</Button>
  {/snippet}
</FloatingWindow>

<style>
  /* As the window of a Parameter: a label on the left, its field on the right. */
  .form { display: flex; flex-direction: column; gap: 12px; padding: 12px 3px 3px 0; min-width: 0; }
  .row { display: grid; grid-template-columns: 72px minmax(0, 1fr); gap: 10px; align-items: start; }
  .label { font-size: var(--text-meta); color: var(--text-muted); }
  .row > .label { padding-top: 7px; }
  .hint { margin: 5px 0 0; font-size: var(--text-meta); line-height: 1.45; color: var(--text-muted); }
  .chip { display: inline-flex; gap: 5px; align-items: center; padding: 2px 8px; border-radius: var(--radius-chip); background: var(--surface-sub); font: 12px var(--font-mono); color: var(--text-primary); }
  .chip :global(.icon) { color: var(--text-muted); }
  .kinds { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4px; }
  .kind { all: unset; box-sizing: border-box; display: flex; align-items: center; gap: 7px; padding: 5px 9px; border-radius: var(--radius-field); cursor: pointer; font-size: var(--text-small); }
  .kind:hover { background: var(--tint-hover); }
  .kind:focus-visible { outline: 2px solid var(--text-secondary); }
  .kind.on { background: var(--surface-sub); outline: 1.5px solid var(--text-muted); font-weight: var(--weight-medium); }
  .kind :global(.icon) { font-size: 15px; color: var(--text-secondary); }
  /* In its list already: marked, not to choose. */
  .kind.had { color: var(--text-muted); cursor: default; }
  .kind.had:hover { background: none; }
  .kind.had :global(.icon) { color: var(--text-muted); }
  .input { width: 100%; box-sizing: border-box; font: var(--text-small) var(--font-family); color: var(--text-primary); background: var(--surface-sub); border: 0; border-radius: var(--radius-field); padding: 7px 9px; }
  .input:focus-visible { outline: 2px solid var(--text-secondary); outline-offset: 0; }
  .mono { font-family: var(--font-mono); }
  .opts { display: flex; flex-direction: column; gap: 6px; }
  .opt { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; font-size: var(--text-small); }
  .opt input[type='radio'] { margin: 0; accent-color: var(--text-primary); }
  .opt select { font: var(--text-small) var(--font-family); padding: 4px 6px; border: 0; border-radius: var(--radius-field); background: var(--surface-sub); color: var(--text-primary); }
  .opt select.mono { font-family: var(--font-mono); font-size: 12px; }
  .opt .value { width: 120px; padding: 4px 8px; }
  .reads { margin: 0; padding-top: 5px; font-size: var(--text-small); font-weight: var(--weight-medium); }
  .grow { flex: 1; }
</style>
