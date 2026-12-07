<script lang="ts">
  import type { RelationshipFieldLists, RelationshipList } from '@datahub/contracts/eda';
  import { NO_PASSWORD_MANAGER } from '@datahub/ui/foundations/fields.js';
  import Icon from '@datahub/ui/foundations/Icon.svelte';
  import { levelName } from '@datahub/ui/foundations/levels.js';
  import Sentence from '@datahub/ui/foundations/Sentence.svelte';
  import { t } from '@datahub/ui/foundations/texts.svelte.js';
  import MaturityIcon from '@datahub/ui/marks/MaturityIcon.svelte';
  import Button from '@datahub/ui/primitives/Button.svelte';
  import { entityOf } from '../lib/edaRelations.js';
  import { STATE_TEXTS } from '../lib/messages.js';
  import { KIND_NAMES, STATE_ICONS } from './MessageThread.svelte';

  /**
   * What a field is matched against in Relationships hold, on the grey of its row (DEC-ED-50): a dropdown of the lists
   * of its Entity the User sees, the one Data Hub proposes first and marked so; under it the Level, model type and Grain
   * of the chosen one, its Details, the Summary in a floating window as Query shows it, and Open in Query, a new query
   * on it alone. A value is looked up in the chosen list only (DEC-ED-51). A field without a list says so without
   * naming what the User may not see, and offers Ask the Data Team, a Request for one; sent, it says the Request waits,
   * with See the Request (DEC-ED-60).
   */
  let {
    field,
    selected,
    changed,
    onselect,
    ondetails,
    onlistquery,
    asked,
    onask,
    onrequest,
  }: {
    field: RelationshipFieldLists;
    /** The list it is matched against now: chosen here, else as the EDA keeps it, else as Data Hub proposes it. */
    selected: string | null;
    /** The list chosen here is not the one its last run was matched against: it runs with Run again. */
    changed: boolean;
    onselect: (id: string) => void;
    /** Opens the Summary of a list in a floating window. */
    ondetails?: (list: RelationshipList) => void;
    /** A new query on a list, in the Project of the EDA; without it, no Open in Query. */
    onlistquery?: (list: RelationshipList) => void;
    /** The open Request for a list of its Entity this User sent, if any. */
    asked: { id: string; state: 'waiting' | 'accepted' } | null;
    /** Opens the form of a Request for a list; without it, a field without a list offers none. */
    onask?: () => void;
    /** Opens the Request sent. */
    onrequest?: () => void;
  } = $props();

  const list = $derived(field.lists.find((one) => one.id === selected) ?? null);
  const proposed = $derived(field.lists.find((one) => one.id === field.proposed) ?? null);
  const entity = $derived(entityOf(field.identity));
</script>

<div class="match">
  {#if field.lists.length === 0}
    <span class="label">{t('eda.rel.match.label')}</span>
    <p class="none"><Icon name="warning-circle-fill" /><span><Sentence key="eda.rel.match.none" names={{ identity: field.identity }} /></span></p>
    {#if asked}
      <!-- Sent, the row says the Request waits, and opens it again (DEC-ED-60). -->
      <div class="asked">
        <div class="asked-head">
          <span class="kind">{KIND_NAMES.request}</span>
          <span class="state"><Icon name={STATE_ICONS[asked.state] ?? 'hourglass-medium'} />{t(STATE_TEXTS[asked.state] ?? 'messages.state.waiting')}</span>
        </div>
        <Sentence key="eda.rel.match.asked" names={{ entity }} />
        {#if onrequest}<button type="button" class="link" onclick={onrequest}><Icon name="chat-circle-text" /><span>{t('eda.rel.match.see')}</span></button>{/if}
      </div>
      <p class="note"><Sentence key="eda.rel.match.asked.after" names={{ field: field.field }} /></p>
    {:else}
      <p class="note"><Sentence key="eda.rel.match.none.how" names={{ field: field.field }} /></p>
      {#if onask}<div class="tools"><Button variant="outline" onclick={onask}><Icon name="chat-circle-text" />{t('eda.rel.match.ask')}</Button></div>{/if}
    {/if}
  {:else}
    <label class="pick">
      <span class="label">{t('eda.rel.match.label')}</span>
      <select {...NO_PASSWORD_MANAGER} aria-label={t('eda.rel.match.of', { field: field.field })} value={selected ?? ''} onchange={(event) => onselect(event.currentTarget.value)}>
        {#each field.lists as one (one.id)}<option value={one.id}>{one.displayName}{one.id === field.proposed ? t('eda.rel.match.proposedMark') : ''}</option>{/each}
      </select>
    </label>
    {#if list}
      <p class="of">
        <MaturityIcon level={list.level} small />
        <span>{levelName(list.level)}{#if list.modelType}{' · '}<span class="mono">{list.modelType}</span>{/if}{#if list.grain.length > 0}{' · '}<Sentence key="eda.rel.match.grain" names={{ grain: list.grain.join(', ') }} />{/if}</span>
      </p>
      <div class="tools">
        {#if ondetails}<Button variant="outline" title={t('eda.rel.match.details.title')} onclick={() => ondetails(list)}><Icon name="info" />{t('eda.rel.match.details')}</Button>{/if}
        {#if onlistquery}<Button variant="outline" title={t('eda.rel.match.query.title', { list: list.displayName })} onclick={() => onlistquery(list)}><Icon name="terminal-window" />{t('eda.query.open')}</Button>{/if}
      </div>
      {#if list.id === field.proposed}
        <p class="note">{#if list.grainAlone}<Sentence key="eda.rel.match.proposed.alone" names={{ field: list.field }} />{:else}{t('eda.rel.match.proposed.level')}{/if}</p>
      {:else}
        <p class="note">{t('eda.rel.match.chosen', { list: proposed?.displayName ?? '' })}</p>
      {/if}
      {#if changed}<p class="note">{t('eda.rel.match.changed')}</p>{/if}
    {/if}
    {#if field.grouped.length > 0}
      <p class="note">{t('eda.rel.match.grouped', { count: field.grouped.length, resources: field.grouped.map((one) => one.displayName).join(', ') })}</p>
    {/if}
    <p class="note">{t('eda.rel.match.empty')}</p>
  {/if}
</div>

<style>
  .match { min-width: 0; }
  .label { display: block; margin: 0 0 4px; font-size: var(--text-meta); color: var(--text-muted); }
  .pick { display: block; }
  select { box-sizing: border-box; width: 100%; padding: 6px 10px; border: 0; border-radius: var(--radius-sm); background: var(--surface-solid);
    box-shadow: inset 0 0 0 1px var(--tint-active); font: var(--text-small) var(--font-family); color: var(--text-primary); }
  .of { display: flex; align-items: center; gap: 6px; margin: 6px 0 0; font-size: var(--text-meta); line-height: 1.4; color: var(--text-secondary); }
  .of :global(.maturity) { flex: none; }
  .mono { font-family: var(--font-mono); }
  .tools { display: flex; flex-wrap: wrap; gap: 6px; margin: 8px 0 0; }
  .tools :global(.button) { font-size: var(--text-meta); }
  .note { margin: 8px 0 0; font-size: var(--text-meta); line-height: 1.45; color: var(--text-muted); }
  .none { display: flex; gap: 6px; align-items: flex-start; margin: 0; font-size: var(--text-small); line-height: 1.5; color: var(--text-secondary); }
  .none :global(.icon) { flex: none; margin-top: 3px; color: var(--signal-warn); }
  .asked { margin: 10px 0 0; padding: 8px 10px; border-radius: var(--radius-md); background: var(--surface-solid); font-size: var(--text-meta); line-height: 1.5; color: var(--text-secondary); }
  .asked-head { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-bottom: 2px; }
  .kind { font-size: 10px; font-weight: var(--weight-medium); padding: 2px 8px; border-radius: var(--radius-pill); background: var(--tint-active); color: var(--text-primary); }
  .state { display: inline-flex; align-items: center; gap: 4px; color: var(--text-muted); }
  .link { display: flex; gap: 4px; align-items: center; margin-top: 4px; padding: 0; border: 0; background: none; cursor: pointer; font: var(--text-meta) var(--font-family); color: var(--text-primary); }
  .link span { text-decoration: underline; text-underline-offset: 3px; }
</style>
