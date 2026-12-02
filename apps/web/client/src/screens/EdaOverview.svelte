<script lang="ts">
  import { FIELD_STEPS, PROBES, type EdaView, type ProbeKey } from '@datahub/contracts/eda';
  import Icon from '@datahub/ui/foundations/Icon.svelte';
  import type { IconName } from '@datahub/ui/foundations/icons.js';
  import Sentence from '@datahub/ui/foundations/Sentence.svelte';
  import { currentLanguage, t } from '@datahub/ui/foundations/texts.svelte.js';
  import { day } from '@datahub/ui/foundations/when.js';
  import Button from '@datahub/ui/primitives/Button.svelte';
  import {
    CHIP_TEXTS,
    type ChipState,
    EDA_STEPS,
    fieldChips,
    lastRunOf,
    MARK_ICONS,
    markOf,
    PROBE_ABOUT,
    PROBE_SHORT,
    PROBE_TEXTS,
    type ProbeStanding,
    type ResultOf,
    resultsIn,
    resultState,
    standingOf,
    stepCount,
    STEP_TEXTS,
    stillMissing,
  } from '../lib/eda.js';
  import { cardSentence, resultSaid, saidText, type Said } from '../lib/edaWords.js';
  import { edaPath, probePath } from '../lib/routes.js';
  import { roleWords } from '../lib/typeFields.js';
  import EdaSaid from './EdaSaid.svelte';
  import EdaStatus from './EdaStatus.svelte';

  /**
   * The tab Overview of an EDA (DEC-UX-391, DEC-UX-403), as drawn in eda-overview: what the right column of Steps held,
   * with room. On top, where the EDA-Setup stands, how many needed EDA-Probes are complete, per EDA-Step as a bar of its
   * own, what is still needed, the four places the EDA looks at and when it last ran; beside it, For you: the results
   * that wait for a reading and the issues, each a line to its EDA-Probe, and the best next step. Then the table as a
   * whole, a line per EDA-Probe on its rows with its result and reading; and Per field, in the order of the Resource
   * Card, a cell per EDA-Step with its EDA-Probes as chips in the colour of their reading, and what the field holds. A
   * field does not unfold here: its detail opens later in a sheet (DEC-UX-401, OP-UX-150).
   */
  let { view }: { view: EdaView } = $props();

  const language = $derived(currentLanguage());
  const id = $derived(view.resource.id);
  const name = $derived(view.resource.displayName);
  const added = $derived(view.probes.some((probe) => probe.added));
  const missing = $derived(view.probes.find((probe) => probe.needed && probe.added && !probe.complete && stillMissing(probe).length > 0));
  const coming = $derived(view.probes.filter((probe) => probe.needed && !probe.runs).length);
  const grain = $derived(view.resource.fields.filter((field) => field.grain).map((field) => field.name).join(', '));
  const date = $derived(view.probes.find((probe) => probe.key === 'volumeOverTime' || probe.key === 'dateRange')?.applies.fields[0] ?? '');
  const last = $derived(lastRunOf(view));
  const waiting = $derived(resultsIn(view, 'waiting'));
  const issues = $derived(resultsIn(view, 'issue'));

  /** Each EDA-Step, its needed EDA-Probes as the segments of its bar. */
  const steps = $derived(EDA_STEPS.map((step) => ({ step, ...stepCount(view, step) })));

  type Place = { icon: IconName; label: string; value: string; state: 'none' | 'part' | 'done' | 'muted' };
  const placeOf = (needed: number, complete: number): Place['state'] => (needed === 0 ? 'muted' : complete === needed ? 'done' : complete === 0 ? 'none' : 'part');
  const places: Place[] = $derived.by(() => {
    const { rows, keyFields, columns, resources } = view.coverage.places;
    const counted = (place: { needed: number; complete: number }) => (place.needed === 0 ? t('eda.place.noneNeeded') : t('eda.place.needed', { complete: place.complete, needed: place.needed }));
    return [
      { icon: 'rows', label: t('eda.place.rows'), value: counted(rows), state: placeOf(rows.needed, rows.complete) },
      {
        icon: 'columns',
        label: t('eda.place.keyFields'),
        value:
          keyFields.total === 0
            ? t('eda.place.noKeyFields')
            : keyFields.started > keyFields.complete
              ? t('eda.place.started', { started: keyFields.started, complete: keyFields.complete })
              : t('eda.place.complete', { complete: keyFields.complete, total: keyFields.total }),
        state: placeOf(keyFields.total, keyFields.complete),
      },
      { icon: 'arrows-left-right', label: t('eda.place.columns'), value: counted(columns), state: placeOf(columns.needed, columns.complete) },
      { icon: 'link', label: t('eda.place.resources'), value: counted(resources), state: placeOf(resources.needed, resources.complete) },
    ];
  });

  /** Why the best next step helps, in a sentence with the fields of this Resource. */
  const NEXT_TEXTS: Partial<Record<ProbeKey, string>> = {
    grainHolds: 'eda.next.grainHolds',
    nullsPerKeyField: 'eda.next.nullsPerKeyField',
    volumeOverTime: 'eda.next.volumeOverTime',
    distributionOfNumbers: 'eda.next.distributionOfNumbers',
    distributionOfCategories: 'eda.next.distributionOfCategories',
    dateRange: 'eda.next.dateRange',
    disguisedNulls: 'eda.next.disguisedNulls',
  };

  const STANDING_TEXTS: Record<ProbeStanding, string> = {
    added: 'eda.standing.added',
    needed: 'eda.standing.needed',
    suggested: 'eda.standing.suggested',
    onRequest: 'eda.standing.onRequest',
  };
  const table = $derived(view.probes.filter((probe) => PROBES[probe.key].place === 'rows'));

  /** A chip of Per field and of the table as a whole: its icon and what it says on a hover. */
  const CHIP_ICONS: Record<ChipState, IconName> = {
    expected: 'check',
    waiting: 'hand-pointing',
    known: 'bookmark-simple',
    issue: 'flag-fill',
    needed: 'circle-dashed',
    coming: 'hourglass-medium',
  };
  const chipTitle = (probe: ProbeKey, state: ChipState) => t('eda.overview.chip.title', { probe: t(PROBE_TEXTS[probe]), state: t(CHIP_TEXTS[state]) });

  /** The subject of a result as a name: the field, or the table as a whole. */
  const subjectOf = (one: ResultOf) => one.result.subject || t('eda.overview.table');
  /** The first part of what a result says, its lead, for a line of For you. */
  const leadOf = (one: ResultOf): Said[] => resultSaid(one.probe, one.result, view, language).slice(0, 2);

  const fields = $derived(
    view.coverage.fields.map((cover) => {
      const field = view.resource.fields.find((one) => one.name === cover.name);
      // What it holds, from the results of the EDA-Probes on it: the lead of each, in the order of the EDA-Probes.
      const holds = view.probes
        .flatMap((probe) => {
          const result = probe.lastRun?.fields.includes(cover.name) ? probe.lastRun.results.find((one) => one.subject === cover.name) : undefined;
          const said = result ? resultSaid(probe.key, result, view, language)[0] : undefined;
          return said ? [saidText([said])] : [];
        })
        .join('; ');
      return { cover, field, holds };
    }),
  );
</script>

<div class="overview">
  <div class="top">
    <section class="tile setup" aria-label={t('eda.setup')}>
      <div class="head"><h3>{t('eda.setup')}</h3><EdaStatus status={view.status} /></div>
      <p class="big"><b>{t('eda.setup.of', { complete: view.needed.complete, total: view.needed.total })}</b> {t('eda.setup.complete')}</p>
      <div class="bars">
        {#each steps as { step, needed, complete } (step)}
          <div class="bar-of" class:muted={needed === 0}>
            <span class="step-name">{t(STEP_TEXTS[step].name)}</span>
            <div class="bar" role="img" aria-label={needed === 0 ? `${t(STEP_TEXTS[step].name)}: ${t('eda.step.noneNeeded')}` : `${t(STEP_TEXTS[step].name)}: ${t('eda.step.needed', { complete, needed })}`}>
              {#if needed === 0}<span></span>{:else}{#each Array.from({ length: needed }, (_, index) => index < complete) as on, index (index)}<span class:on></span>{/each}{/if}
            </div>
            <small class:done={needed > 0 && complete === needed} class:part={needed > 0 && complete < needed}>{needed === 0 ? t('eda.step.noneNeeded') : t('eda.step.of', { complete, needed })}</small>
          </div>
        {/each}
      </div>
      <p class="meta lead">
        {#if view.status === 'explored'}
          {t('eda.setup.done', { name })}
        {:else}
          {t('eda.setup.todo', { name })}
          {#if !added}{t('eda.setup.none')}{:else if missing}<Sentence key="eda.setup.misses" values={{ probe: t(PROBE_TEXTS[missing.key]) }} names={{ fields: stillMissing(missing).join(', ') }} />{/if}
          {#if coming > 0}{t('eda.setup.coming', { count: coming })}{/if}
        {/if}
      </p>
      <ul class="places">
        {#each places as place (place.label)}
          <li class={place.state}><Icon name={place.icon} /><span>{place.label}</span><b>{place.value}</b></li>
        {/each}
      </ul>
      <p class="meta ran">
        <Icon name="play-circle" />
        <span>
          {last ? t('eda.overview.ran', { date: day(last.at, language), name: last.by }) : t('eda.overview.notRun')}
          {view.status === 'explored' ? t('eda.overview.profile.open') : t('eda.overview.profile.later')}
        </span>
        {#if view.status === 'explored'}<a href={edaPath(id, 'profile')}>{t('eda.tab.profile')}</a>{/if}
      </p>
    </section>

    <section class="tile you" aria-label={t('eda.overview.you')}>
      <h3>{t('eda.overview.you')}</h3>
      {#if waiting.length > 0}
        <p class="meta group">{t('eda.overview.waiting', { count: waiting.length })}</p>
        <ul class="lines">
          {#each waiting as one (`${one.probe}:${one.result.subject}`)}
            <li class="line waiting">
              <Icon name="hand-pointing" />
              <div>
                <b><span class="mono">{subjectOf(one)}</span> · {t(PROBE_TEXTS[one.probe])}</b>
                <p><EdaSaid parts={leadOf(one)} /></p>
              </div>
              <a href={probePath(id, one.probe)} aria-label={t('eda.overview.read.label', { probe: t(PROBE_TEXTS[one.probe]), subject: subjectOf(one) })}>{t('eda.overview.read')}<Icon name="arrow-right" /></a>
            </li>
          {/each}
        </ul>
      {/if}
      {#if issues.length > 0}
        <p class="meta group">{t('eda.overview.issues', { count: issues.length })}</p>
        <ul class="lines">
          {#each issues as one (`${one.probe}:${one.result.subject}`)}
            <li class="line issue">
              <Icon name="flag-fill" />
              <div>
                <b><span class="mono">{subjectOf(one)}</span> · {t(PROBE_TEXTS[one.probe])}</b>
                <p>
                  <EdaSaid parts={leadOf(one)} />
                  {#if one.result.yours}{' '}{t('eda.overview.issue.since', { date: day(one.result.yours.at, language), name: one.result.yours.by.name })}{/if}
                </p>
              </div>
              <a href={probePath(id, one.probe)} aria-label={t('eda.overview.open.label', { probe: t(PROBE_TEXTS[one.probe]), subject: subjectOf(one) })}>{t('eda.overview.open')}<Icon name="arrow-right" /></a>
            </li>
          {/each}
        </ul>
      {/if}
      {#if waiting.length === 0 && issues.length === 0}
        <p class="meta quiet">{added ? t('eda.overview.nothing') : t('eda.overview.nothingYet')}</p>
      {/if}
      <div class="next">
        <span class="meta">{t('eda.next')}</span>
        {#if view.next}
          {@const next = view.next}
          {@const why = NEXT_TEXTS[next]}
          <b>{t(PROBE_TEXTS[next])}</b>
          {#if why}<p><Sentence key={why} names={{ grain, date }} /></p>{/if}
          <Button href={probePath(id, next)}><Icon name="plus" />{t('eda.next.add')}</Button>
        {:else if view.status === 'explored'}
          <p>{t('eda.setup.done', { name })}</p>
        {:else}
          <p>{t('eda.next.coming')}</p>
        {/if}
      </div>
    </section>
  </div>

  <section class="tile" aria-label={t('eda.table')}>
    <div class="head"><h3>{t('eda.table')}</h3><span class="meta">{t('eda.overview.table.about')}</span></div>
    <ul class="table">
      {#each table as probe (probe.key)}
        {@const standing = standingOf(probe)}
        {@const about = PROBE_ABOUT[probe.key]}
        <li class={standing}>
          <Icon name={probe.added ? (probe.complete || !probe.needed ? 'check-circle-fill' : 'circle-half') : 'circle'} />
          {#if probe.runs}<a class="name" href={probePath(id, probe.key)}>{t(PROBE_TEXTS[probe.key])}</a>{:else}<span class="name">{t(PROBE_TEXTS[probe.key])}</span>{/if}
          <p class="said">
            {#if probe.lastRun}<EdaSaid parts={cardSentence(probe, view, language)} />{:else if about}{t(about.does)}{/if}
          </p>
          <span class="chips">
            {#if probe.lastRun}
              {#each probe.lastRun.results as result (result.subject)}
                {@const state = resultState(probe.key, result)}
                <span class="chip {state}" title={chipTitle(probe.key, state)}><Icon name={CHIP_ICONS[state]} />{result.subject ? result.subject : t(CHIP_TEXTS[state])}</span>
              {/each}
            {:else}
              <span class="chip standing">{t(STANDING_TEXTS[standing])}{#if !probe.runs}{' · '}{t('eda.coming')}{/if}</span>
              {#if probe.runs && !probe.added}<Button variant="outline" href={probePath(id, probe.key)} label={t('eda.overview.add.label', { probe: t(PROBE_TEXTS[probe.key]) })}><Icon name="plus" />{t('eda.overview.add')}</Button>{/if}
            {/if}
          </span>
          <small>{probe.lastRun ? day(probe.lastRun.ranAt, language) : ''}</small>
        </li>
      {/each}
    </ul>
  </section>

  <section class="tile" aria-label={t('eda.fields')}>
    <div class="head"><h3>{t('eda.fields')}</h3><span class="meta">{t('eda.fields.about')}</span></div>
    <div class="scroll">
      <table class="fields">
        <thead>
          <tr>
            <th>{t('eda.overview.field')}</th>
            {#each FIELD_STEPS as step (step)}<th>{t(STEP_TEXTS[step].name)}</th>{/each}
            <th>{t('eda.overview.holds')}</th>
          </tr>
        </thead>
        <tbody>
          {#each fields as { cover, field, holds } (cover.name)}
            <tr class:key={cover.keyField}>
              <th scope="row">
                <span class="field">
                  {#if cover.keyField}<span class="mark" title={t('resource.role.keyField')}><Icon name="key-fill" label={t('resource.role.keyField')} /></span>{:else}<span class="mark"></span>{/if}
                  <span class="kind" title={field?.dataType ?? ''}><Icon name={field ? MARK_ICONS[markOf(field)] : 'tag'} /></span>
                  <span class="name"><span class="mono" title={cover.name}>{cover.name}</span>{#if field?.role}<small>{roleWords(field.role)}</small>{:else if field?.mapped}<small>{t('eda.field.mapped')}</small>{/if}</span>
                </span>
              </th>
              {#each FIELD_STEPS as step (step)}
                {@const chips = fieldChips(view, cover.name, step)}
                <td>
                  {#if chips.length > 0}
                    <span class="chips">
                      {#each chips as chip (chip.probe)}
                        <span class="chip {chip.state}" title={chipTitle(chip.probe, chip.state)}>{#if chip.state !== 'needed' && chip.state !== 'coming'}<Icon name={CHIP_ICONS[chip.state]} />{/if}{t(PROBE_SHORT[chip.probe])}{#if chip.state === 'coming'}{' · '}{t('eda.coming')}{/if}</span>
                      {/each}
                    </span>
                  {:else}<span class="none" aria-label={t('eda.overview.nothingHere')}>–</span>{/if}
                </td>
              {/each}
              <td class="holds">{holds || (cover.keyField ? t('eda.overview.holds.notYet') : t('eda.overview.holds.notKey'))}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  </section>
</div>

<style>
  .overview { display: flex; flex-direction: column; gap: 14px; }
  .top { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 14px; align-items: stretch; }
  .tile { padding: 16px 18px; border-radius: var(--radius-md); background: var(--surface-sub); min-width: 0; }
  h3 { font-size: 15px; font-weight: var(--weight-medium); margin: 0; }
  .head { display: flex; align-items: baseline; gap: 12px; flex-wrap: wrap; margin-bottom: 8px; }
  .head h3 { flex: 1; }
  .big { margin: 14px 0 12px; font-size: var(--text-small); color: var(--text-secondary); }
  .big b { font-size: 22px; font-weight: var(--weight-medium); color: var(--text-primary); margin-right: 4px; }
  .bars { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 10px; }
  .bar-of { display: flex; flex-direction: column; gap: 6px; font-size: var(--text-small); min-width: 0; }
  .bar-of small { font-size: var(--text-meta); color: var(--text-muted); }
  .bar-of small.done { color: var(--col-teal-ink); }
  .bar-of small.part { color: var(--signal-warn); }
  .bar { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; gap: 3px; }
  .bar span { height: 7px; border-radius: var(--radius-mark); background: color-mix(in srgb, var(--text-muted) 22%, transparent); }
  .bar span.on { background: var(--col-teal); }
  .muted .step-name { color: var(--text-secondary); }
  .lead { display: block; margin: 12px 0 0; line-height: 1.5; }
  .places { list-style: none; margin: 12px 0 0; padding: 0; display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
  .places li { display: flex; flex-direction: column; gap: 2px; padding: 10px 12px; border-radius: var(--radius-md); background: var(--surface-solid); font-size: var(--text-small); }
  .places li > :global(.icon) { color: var(--text-muted); font-size: 15px; margin-bottom: 2px; }
  .places b { font-weight: var(--weight-regular); font-size: var(--text-meta); }
  .places .part b, .places .none b { color: var(--signal-warn); }
  .places .muted, .places .muted b { color: var(--text-muted); }
  .places .done b { color: var(--col-teal-ink); }
  .ran { display: flex; gap: 8px; align-items: flex-start; margin: 14px 0 0; padding-top: 12px; border-top: 1px solid var(--tint-active); line-height: 1.5; }
  .ran > :global(.icon) { flex: none; margin-top: 3px; }
  .ran span { flex: 1; }
  .ran a { color: var(--text-secondary); white-space: nowrap; }
  .group { display: block; margin: 14px 0 6px; }
  .lines { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
  .line { display: grid; grid-template-columns: 18px minmax(0, 1fr) auto; gap: 8px; align-items: start; padding: 8px 12px; border-radius: var(--radius-md); background: var(--surface-solid); font-size: var(--text-small); }
  .line > :global(.icon) { margin-top: 2px; }
  .line b { font-weight: var(--weight-medium); }
  .line p { margin: 2px 0 0; color: var(--text-secondary); line-height: 1.45; font-size: var(--text-meta); }
  .line p :global(b) { font-weight: var(--weight-regular); }
  .line a { display: inline-flex; gap: 4px; align-items: center; color: var(--text-secondary); font-size: var(--text-meta); text-decoration: none; white-space: nowrap; }
  .line a:hover { color: var(--text-primary); text-decoration: underline; text-underline-offset: 3px; }
  .line.waiting { outline: 1.5px dashed var(--signal-warn); outline-offset: -1.5px; }
  .line.waiting > :global(.icon) { color: var(--signal-warn); }
  .line.issue > :global(.icon) { color: var(--signal-urgent); }
  .quiet { display: block; margin: 14px 0 0; }
  .next { margin-top: 16px; padding-top: 12px; border-top: 1px solid var(--tint-active); font-size: var(--text-small); }
  .next .meta { display: block; margin-bottom: 2px; }
  .next b { font-weight: var(--weight-medium); }
  .next p { margin: 4px 0 10px; color: var(--text-secondary); line-height: 1.5; }
  .table { list-style: none; margin: 0; padding: 0; }
  .table li { display: grid; grid-template-columns: 18px minmax(160px, 1.3fr) minmax(0, 2.2fr) auto 64px; gap: 10px; align-items: center; padding: 9px 0; border-top: 1px solid var(--tint-active); font-size: var(--text-small); }
  .table li > :global(.icon) { color: var(--text-muted); }
  .table .added > :global(.icon) { color: var(--col-teal-ink); }
  .table .needed > :global(.icon) { color: var(--signal-warn); }
  .table a { color: inherit; text-decoration: none; }
  .table a:hover { text-decoration: underline; text-underline-offset: 3px; }
  .table .onRequest .name, .table .suggested .name, .table .onRequest .said, .table .suggested .said { color: var(--text-muted); }
  .said { margin: 0; line-height: 1.45; color: var(--text-secondary); }
  .said :global(b) { font-weight: var(--weight-regular); color: var(--text-primary); }
  .table small { font-size: var(--text-meta); color: var(--text-muted); text-align: right; }
  .chips { display: inline-flex; flex-wrap: wrap; gap: 4px; align-items: center; justify-content: flex-end; }
  td .chips { justify-content: flex-start; }
  .chip { display: inline-flex; align-items: center; gap: 4px; padding: 1px 8px; border-radius: var(--radius-pill); font-size: var(--text-meta); white-space: nowrap; cursor: default; }
  .chip :global(.icon) { font-size: 11px; }
  .chip.expected { color: var(--col-teal-ink); background: color-mix(in srgb, var(--col-teal) 14%, var(--surface-solid)); }
  .chip.waiting { color: var(--signal-warn); outline: 1.5px dashed var(--signal-warn); outline-offset: -1.5px; background: color-mix(in srgb, var(--signal-warn) 8%, var(--surface-solid)); }
  .chip.known { color: var(--col-teal-ink); background: color-mix(in srgb, var(--col-teal) 8%, var(--surface-solid)); outline: 1px solid color-mix(in srgb, var(--col-teal) 35%, transparent); outline-offset: -1px; }
  .chip.issue { color: var(--surface-solid); background: var(--signal-urgent); font-weight: var(--weight-medium); }
  .chip.needed, .chip.coming { color: var(--text-secondary); outline: 1px dashed var(--text-muted); outline-offset: -1px; }
  .chip.coming { color: var(--text-muted); }
  .chip.standing { color: var(--text-muted); background: var(--tint-hover); }
  .scroll { overflow-x: auto; }
  .fields { width: 100%; border-collapse: collapse; font-size: var(--text-small); }
  .fields thead th { text-align: left; font-weight: var(--weight-regular); font-size: var(--text-meta); color: var(--text-muted); padding: 6px 8px; }
  .fields tbody th, .fields td { text-align: left; font-weight: var(--weight-regular); padding: 9px 8px; border-top: 1px solid var(--tint-active); vertical-align: top; }
  .field { display: grid; grid-template-columns: 14px 16px minmax(0, 1fr); gap: 6px; align-items: start; min-width: 180px; }
  .mark { font-size: 12px; color: var(--text-primary); display: inline-flex; margin-top: 3px; }
  .kind { font-size: 14px; color: var(--text-muted); display: inline-flex; margin-top: 2px; }
  tr:not(.key) .kind { opacity: .6; }
  .name { min-width: 0; }
  .name .mono { display: block; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 24ch; }
  .key .name .mono { font-weight: var(--weight-medium); }
  .name small { display: block; font-size: 10.5px; color: var(--text-muted); }
  .none { color: var(--text-muted); }
  .holds { color: var(--text-secondary); line-height: 1.45; min-width: 200px; }
  @media (max-width: 1180px) {
    .top { grid-template-columns: 1fr; }
    .places { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  }
</style>
