<script lang="ts">
  import type { ProbeKey } from '@datahub/contracts/eda';
  import type { GapScope } from '@datahub/contracts/gaps';
  import Sheet from '@datahub/ui/containers/Sheet.svelte';
  import Icon from '@datahub/ui/foundations/Icon.svelte';
  import { t } from '@datahub/ui/foundations/texts.svelte.js';
  import Button from '@datahub/ui/primitives/Button.svelte';
  import { untrack } from 'svelte';
  import type { Field } from '../lib/catalogue.js';
  import { anyRecorded, type EdaRecorder, PROBE_TEXTS, type Recorded } from '../lib/eda.js';
  import type { Said } from '../lib/edaWords.js';
  import EdaSaid from './EdaSaid.svelte';
  import GapForm from './GapForm.svelte';
  import IssueChip from './IssueChip.svelte';
  import PitfallForm from './PitfallForm.svelte';

  /**
   * The sheet of a reading (DEC-UX-388, DEC-UX-396, DEC-UX-397), opened by Known… or A problem… on the card of a result:
   * what it is about, Known or A problem, the field and the EDA-Probe; the result in a sentence; then a Known Gap and a
   * pitfall, flat, each a box to tick, the one that fits the EDA-Probe ticked, that opens the form of the Resource Card
   * itself, bare, filled in from the result or with what was recorded: the same items as on the Resource Card, so that a
   * change on either side shows on both (DEC-UX-390). For A problem each is marked Issue, and nothing more is asked.
   * One Save and Cancel at its foot: Save waits until each item ticked has its why. Saved, what was recorded keeps its
   * EdaLink, A problem marked as an issue, and A problem sends a Signal to the Data Team on the Resource, in the language
   * of the User, the first time it is recorded (DEC-ED-38). An item recorded before that is no longer ticked is removed,
   * except an issue, which ends only as DEC-ED-40 says. Nothing in the forms is locked: the Owner decides (DEC-UX-389).
   */
  let {
    id,
    resourceName,
    probe,
    subject,
    name,
    reading,
    conclusion,
    fields,
    dateField,
    recorded,
    scope,
    fits,
    fresh,
    recorder,
    onsaved,
    onclose,
  }: {
    /** The Resource. */
    id: string;
    resourceName: string;
    probe: ProbeKey;
    /** The field of the result, or '' for the table as a whole. */
    subject: string;
    /** What the result is about in words: the field, or the fields of the Grain. */
    name: string;
    reading: 'known' | 'problem';
    /** The result in a sentence. */
    conclusion: readonly Said[];
    /** The fields of the Resource, for the scope of a Known Gap. */
    fields: readonly Field[];
    dateField: string | null;
    /** What was recorded from the result before. */
    recorded: Recorded;
    /** The scope the result proposes for a new Known Gap. */
    scope: GapScope | null;
    /** What fits the EDA-Probe, ticked when nothing was recorded. */
    fits: 'gap' | 'pitfall';
    /** The reading was set to this one by the click that opened the sheet. */
    fresh: boolean;
    recorder: EdaRecorder;
    /** After Save: whether the sheet closes, or stays to try the Signal again. */
    onsaved: (close: boolean) => void;
    onclose: () => void;
  } = $props();

  const problem = $derived(reading === 'problem');
  const probeName = $derived(t(PROBE_TEXTS[probe]));
  const gap = $derived(recorded.gaps[0]);
  const pitfall = $derived(recorded.pitfalls[0]);

  // What it holds: the boxes ticked, the one that fits or what was recorded; and what each form holds.
  let ticks = $state(
    untrack(() => (anyRecorded(recorded) ? { gap: recorded.gaps.length > 0, pitfall: recorded.pitfalls.length > 0 } : { gap: fits === 'gap', pitfall: fits === 'pitfall' })),
  );
  let gapNow = $state<{ text: string; scope: GapScope | null; problem: string | null }>(untrack(() => ({ text: recorded.gaps[0]?.text ?? '', scope: recorded.gaps[0]?.scope ?? scope, problem: null })));
  let pitfallNow = $state(untrack(() => recorded.pitfalls[0]?.text ?? ''));
  /** A problem sends its Signal when it is first recorded, or the reading has just become A problem. */
  let signals = $state(untrack(() => reading === 'problem' && (fresh || !anyRecorded(recorded))));

  const empty = $derived((ticks.gap && (gapNow.text === '' || gapNow.problem === 'text')) || (ticks.pitfall && pitfallNow.trim() === ''));
  const blocked = $derived(ticks.gap && gapNow.problem !== null && gapNow.problem !== 'text' ? gapNow.problem : null);
  const ready = $derived((ticks.gap || ticks.pitfall) && !empty && blocked === null);

  let busy = $state(false);
  let failed = $state<string | null>(null);

  async function save(): Promise<void> {
    if (!ready || busy) return;
    busy = true;
    failed = null;
    const from = { eda: { probe, field: subject || null }, issue: problem };
    try {
      if (ticks.gap) {
        if (gap) await recorder.changeGap(id, gap.id, gapNow.text, gapNow.scope);
        else await recorder.addGap(id, gapNow.text, gapNow.scope, from);
      } else if (gap && !gap.issue) await recorder.removeGap(id, gap.id);
      if (ticks.pitfall) {
        if (pitfall) await recorder.changePitfall(id, pitfall.id, pitfallNow.trim());
        else await recorder.addPitfall(id, pitfallNow.trim(), from);
      } else if (pitfall && !pitfall.issue) await recorder.removePitfall(id, pitfall.id);
    } catch (error) {
      console.error(`What follows the reading of ${subject || 'the table'} could not be recorded`, error);
      failed = t('eda.sheet.failed');
      busy = false;
      onsaved(false);
      return;
    }
    if (signals && recorder.signal) {
      const why = [...(ticks.gap ? [gapNow.text] : []), ...(ticks.pitfall ? [pitfallNow.trim()] : [])].join(' ');
      try {
        await recorder.signal(id, t('eda.sheet.signal', { probe: probeName, field: name, why }));
        signals = false;
      } catch (error) {
        console.error('The Signal of the problem could not be sent', error);
        failed = t('eda.sheet.signalFailed');
        busy = false;
        onsaved(false);
        return;
      }
    }
    busy = false;
    onsaved(true);
  }
</script>

<Sheet title={t(problem ? 'eda.sheet.problem' : 'eda.sheet.known')} {onclose}>
  {#snippet top()}
    <p class="kicker">
      {#if problem}<span class="issue"><Icon name="flag-fill" /></span>{:else}<Icon name="bookmark-simple" />{/if}
      <span>{t(problem ? 'eda.yours.problem' : 'eda.yours.known')} · <code>{name}</code> · {probeName}</span>
    </p>
  {/snippet}
  <p class="result"><EdaSaid parts={conclusion} /></p>
  <p class="lead">{problem ? t('eda.sheet.lead.problem', { name: resourceName }) : t('eda.sheet.lead.known')}{#if problem && recorder.signal}{' '}{t('eda.sheet.lead.signal')}{/if}</p>
  <div class="sections">
    <section class="section" aria-label={t('eda.recorded.gap')}>
      <label class="head" title={gap?.issue ? t('recorded.issue.title') : undefined}>
        <input type="checkbox" bind:checked={ticks.gap} disabled={gap?.issue === true} />
        {#if problem}<IssueChip />{/if}<b>{t('eda.recorded.gap')}</b><small>{t('eda.sheet.gap.hint')}</small>
        {#if fits === 'gap'}<span class="fits">{t('eda.sheet.fits')}</span>{/if}
      </label>
      {#if ticks.gap}
        <div class="form">
          <GapForm
            text={gapNow.text}
            scope={gapNow.scope}
            {fields}
            {dateField}
            busy={false}
            label={t('eda.sheet.gapForm')}
            bare
            onchange={(text, scope, problem) => (gapNow = { text, scope, problem })}
          />
        </div>
      {/if}
    </section>
    <section class="section" aria-label={t('eda.recorded.pitfall')}>
      <label class="head" title={pitfall?.issue ? t('recorded.issue.title') : undefined}>
        <input type="checkbox" bind:checked={ticks.pitfall} disabled={pitfall?.issue === true} />
        {#if problem}<IssueChip />{/if}<b>{t('eda.recorded.pitfall')}</b><small>{t('eda.sheet.pitfall.hint')}</small>
        {#if fits === 'pitfall'}<span class="fits">{t('eda.sheet.fits')}</span>{/if}
      </label>
      {#if ticks.pitfall}
        <div class="form"><PitfallForm text={pitfallNow} label={t('eda.sheet.pitfallForm')} bare onchange={(text) => (pitfallNow = text)} /></div>
      {/if}
    </section>
  </div>
  {#snippet foot()}
    <p class="said" role={failed || blocked ? 'alert' : undefined}>
      {#if failed}{failed}{:else if blocked}{blocked}{:else if !ticks.gap && !ticks.pitfall}{t('eda.sheet.tick')}{:else if empty}{t('eda.sheet.write')}{:else}{t('eda.sheet.history', { probe: probeName, field: name })}{/if}
    </p>
    <Button variant="quiet" onclick={onclose}>{t('collection.cancel')}</Button>
    <Button disabled={!ready || busy} onclick={save}>{t('collection.save')}</Button>
  {/snippet}
</Sheet>

<style>
  .kicker { display: flex; align-items: center; gap: 6px; margin: 0 0 4px; font-size: var(--text-meta); color: var(--text-muted); }
  .kicker code { font-family: var(--font-mono); color: var(--text-secondary); }
  .kicker .issue { display: inline-flex; color: var(--signal-urgent); }
  .result { margin: 12px 0 0; padding: 10px 12px; border-radius: var(--radius-md); background: var(--surface-sub); font-size: var(--text-small); line-height: 1.5; color: var(--text-secondary); }
  .lead { margin: 12px 0 0; font-size: var(--text-small); line-height: 1.5; color: var(--text-secondary); }
  .sections { flex: 1; overflow: auto; margin: 6px -22px 0; padding: 0 22px; }
  .section { padding: 14px 0; }
  .section + .section { border-top: 1px solid var(--tint-hover); }
  .head { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; font-size: var(--text-small); cursor: pointer; }
  .head input { margin: 0; accent-color: var(--text-primary); }
  .head b { font-weight: var(--weight-medium); }
  .head small { color: var(--text-muted); font-size: var(--text-meta); }
  .head :global(.issue) { margin-right: 0; }
  .fits { margin-left: auto; font-size: var(--text-meta); color: var(--text-muted); padding: 1px 8px; border-radius: var(--radius-pill); background: var(--tint-hover); }
  .form { margin-top: 10px; padding-left: 24px; }
  .said { flex: 1; margin: 0; font-size: var(--text-meta); line-height: 1.5; color: var(--text-muted); }
</style>
