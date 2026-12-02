<script lang="ts">
  import {
    asksReading,
    type CategoriesResult,
    type DateRangeResult,
    type DisguisedResult,
    type DistributionResult,
    type EdaResource,
    type Finding,
    type GrainResult,
    type NullsResult,
    type OwnerReading,
    type ProbeKey,
    type ResultView,
    type RowCondition,
    type RunView,
    type Selection,
    type VolumeResult,
  } from '@datahub/contracts/eda';
  import MenuButton from '@datahub/ui/containers/MenuButton.svelte';
  import Icon from '@datahub/ui/foundations/Icon.svelte';
  import Sentence from '@datahub/ui/foundations/Sentence.svelte';
  import { currentLanguage, t } from '@datahub/ui/foundations/texts.svelte.js';
  import { day } from '@datahub/ui/foundations/when.js';
  import Button from '@datahub/ui/primitives/Button.svelte';
  import Segmented from '@datahub/ui/primitives/Segmented.svelte';
  import { digFrom } from '../lib/dig.js';
  import { anyRecorded, BLOCKS, type BlockDays, calmRange, emptyFinding, number, percent, periodDay, type Recorded, waitsForReading } from '../lib/eda.js';
  import { cardConclusion, dayOfDate, isUpToDate, isWordOf, nothingName, nowWord, periodName, periodsOf, saidNothingOf, saidText, selectionSaid, sinceWord, topOf } from '../lib/edaWords.js';
  import { scopeLine } from '../lib/gaps.js';
  import EdaCalmChart from './EdaCalmChart.svelte';
  import EdaCategoriesChart from './EdaCategoriesChart.svelte';
  import EdaDateRangeChart from './EdaDateRangeChart.svelte';
  import EdaDistributionChart from './EdaDistributionChart.svelte';
  import EdaGrainChart from './EdaGrainChart.svelte';
  import EdaReading from './EdaReading.svelte';
  import EdaSaid from './EdaSaid.svelte';
  import EdaVolumeChart from './EdaVolumeChart.svelte';
  import IssueChip from './IssueChip.svelte';
  import LearningRef from './LearningRef.svelte';

  /**
   * The card of a result (DEC-UX-382), the same for every EDA-Probe: the result of one run on one subject, a field or
   * the table as a whole, white on the grey of its row (DEC-UX-385). Its body, the chart on the left, with what a finding
   * offers under it, and its numbers on the right in a table without a head, the names on the left and the numbers
   * aligned right; a line and its conclusion in a sentence; and its foot, on the left what is asked of who works on the
   * EDA or what they did, on the right the three readings (DEC-UX-388); under it what was recorded from it on the
   * Resource Card, each with its link there. It looks the same in every state: its row carries whether it waits.
   * It is drawn from the run alone, so that it can stand anywhere, also on a selection of rows, said above it in words
   * (OP-ED-12). Given where Dig into leads, a finding has Dig into (FR-ED-20): a field with empty values, a field where
   * rows say nothing, a value of a text shown; a period without rows on the chart of Volume over time offers to open it
   * in Query (DEC-ED-45).
   */
  let {
    probe,
    result,
    run,
    resource,
    selection,
    onchoose,
    busy = false,
    failed = false,
    recorded,
    cardHref,
    digHref,
    go,
    onfinding,
  }: {
    probe: ProbeKey;
    result: ResultView;
    run: RunView;
    /** The Resource it ran on, for the roles of its fields. */
    resource: EdaResource;
    /** The rows it ran on, if not those of the run; none, or no condition, is the whole table. */
    selection?: Selection;
    /** A reading chosen in its foot; without it, no reading is asked and it has no foot. */
    onchoose?: (reading: OwnerReading) => void;
    /** While a reading is kept. */
    busy?: boolean;
    /** The reading could not be kept. */
    failed?: boolean;
    /** What was recorded from it on the Resource Card; undefined while that is not known. */
    recorded?: Recorded;
    /** Where the Known Gaps and the pitfalls of the Resource Card are. */
    cardHref?: (part: 'gaps' | 'behaviour') => string;
    /** The address of Dig into a selection of rows (FR-ED-20); without it, no Dig into. */
    digHref?: (selection: Selection) => string;
    /** Goes to an address of the app, for Dig into a value chosen from a menu. */
    go?: (path: string) => void;
    /** Opens a finding in Query (DEC-ED-45); without it, a finding offers nothing. */
    onfinding?: (finding: Finding) => void;
  } = $props();

  const language = $derived(currentLanguage());
  const subject = $derived(result.subject);
  const grain = $derived(resource.fields.filter((field) => field.grain).map((field) => field.name));
  /** The rows it ran on, in words; none for the whole table. */
  const where = $derived(selectionSaid(selection ?? run.selection, language));

  /** Where Dig into leads: the rows it ran on, narrowed by a condition; null where it cannot. */
  const digTo = (condition: RowCondition): string | null => {
    const narrowed = digHref ? digFrom(selection ?? run.selection, condition) : null;
    return narrowed && digHref ? digHref(narrowed) : null;
  };
  const digLabel = (condition: RowCondition) => t('eda.dig.into.of', { where: saidText(selectionSaid({ where: [condition] }, language)) });

  /** Its conclusion in a sentence, for this subject alone. */
  const conclusion = $derived(cardConclusion(probe, result, resource, language));

  // Its foot: what is asked, or what was done, and the readings (DEC-UX-388, DEC-UX-397).
  const asks = $derived(asksReading(probe, result));
  const waiting = $derived(waitsForReading(probe, result, recorded));
  const yours = $derived(result.yours);
  const said = $derived(yours ? { name: yours.by.name, date: day(yours.at, language) } : null);

  // Volume over time: the blocks of days it is drawn in, How calm open or closed (DEC-UX-387), and a finding chosen.
  let days = $state<BlockDays | null>(null);
  let calm = $state(false);
  let finding = $state<{ start: string; x: number; y: number } | null>(null);
  let card: HTMLElement | undefined = $state();
  function choose(start: string, at: { x: number; y: number }): void {
    // Beside the period, within the card.
    const box = card?.getBoundingClientRect();
    const width = box?.width ?? 0;
    finding = { start, x: Math.max(8, Math.min(at.x - (box?.left ?? 0) + 8, width - 308)), y: Math.max(8, at.y - (box?.top ?? 0)) };
  }
</script>

<svelte:window
  onkeydown={(event) => event.key === 'Escape' && finding && (finding = null)}
  onclick={(event) => finding && !(event.target as Element | null)?.closest?.('.finding-pop, .finding') && (finding = null)}
/>

<article class="card" aria-label={subject || grain.join(', ')} bind:this={card}>
  {#if where.length > 0}
    <p class="selection">
      <Icon name="funnel" />
      <span>{t('eda.selection.on')}{#each where as part, index (index)}{' '}{#if index > 0}{t('eda.selection.and')}{' '}{/if}<Sentence key={part.key} values={part.values} names={part.names} />{/each}</span>
    </p>
  {/if}
  <div class="body">
    {#if probe === 'grainHolds'}
      {@const data = result.data as GrainResult}
      <div class="chart">
        <p class="caption"><Sentence key="eda.grain.chart.caption" names={{ grain: grain.join(', ') }} /></p>
        <EdaGrainChart result={data} grain={grain.join(', ')} />
        {#if data.examples.length > 0}
          {@const columns = Object.keys(data.examples[0]?.values ?? {})}
          <div class="examples">
            <span class="meta">{t('eda.grain.examples', { count: data.examples.length, total: data.onMoreThanOne })}</span>
            <table>
              <thead><tr>{#each columns as column (column)}<th class="mono">{column}</th>{/each}<th class="num">{t('eda.grain.examples.rows')}</th></tr></thead>
              <tbody>
                {#each data.examples as example, index (index)}
                  <tr>{#each columns as column (column)}<td class="mono">{example.values[column] ?? '∅'}</td>{/each}<td class="num">{number(example.rows, language)}</td></tr>
                {/each}
              </tbody>
            </table>
          </div>
        {/if}
      </div>
      <table class="numbers">
        <tbody>
          <tr><th>{t('eda.grain.rows')}</th><td>{number(data.rows, language)}</td></tr>
          <tr><th><LearningRef place="grain">{#snippet children(mark)}<span>{t('eda.grain.values')}{@render mark?.()}</span>{/snippet}</LearningRef></th><td>{number(data.values, language)}</td></tr>
          <tr><th>{t('eda.grain.onMore')}</th><td class:warn={data.onMoreThanOne > 0}>{number(data.onMoreThanOne, language)}</td></tr>
          <tr><th>{t('eda.grain.covered')}</th><td class:warn={data.rowsCovered > 0}>{number(data.rowsCovered, language)}</td></tr>
          <tr><th>{t('eda.grain.emptyGrain')}</th><td class:warn={data.emptyGrain > 0}>{number(data.emptyGrain, language)}</td></tr>
        </tbody>
      </table>
    {:else if probe === 'nullsPerKeyField'}
      {@const data = result.data as NullsResult}
      {@const share = data.rows > 0 ? (data.empty / data.rows) * 100 : 0}
      {@const condition = { kind: 'empty', field: subject } as const}
      {@const to = data.empty > 0 ? digTo(condition) : null}
      <div class="chart">
        <span class="bar" role="img" aria-label={t('eda.nulls.bar.label', { share: percent(data.empty, data.rows, language) })}>
          <span class="filled" style:width="{100 - share}%"></span>{#if data.empty > 0}<span class="emptied" style:width="{Math.max(share, 1.2)}%"></span>{/if}
        </span>
        <div class="legend"><span><i class="key filled"></i>{t('eda.nulls.filled')}</span><span><i class="key emptied"></i>{t('eda.nulls.emptied')}</span></div>
        {#if to}<div class="finds"><Button variant="outline" href={to} label={digLabel(condition)}><Icon name="magnifying-glass" />{t('eda.dig.into')}</Button></div>{/if}
      </div>
      <table class="numbers">
        <tbody>
          <tr><th>{t('eda.grain.rows')}</th><td>{number(data.rows, language)}</td></tr>
          <tr><th>{t('eda.nulls.empty')}</th><td class:warn={data.empty > 0}>{number(data.empty, language)}</td></tr>
          <tr><th>{t('eda.nulls.share')}</th><td class:warn={data.empty > 0}>{percent(data.empty, data.rows, language)}</td></tr>
        </tbody>
      </table>
    {:else if probe === 'disguisedNulls'}
      {@const data = result.data as DisguisedResult}
      {@const share = data.rows > 0 ? (data.saysNothing / data.rows) * 100 : 0}
      {@const found = saidNothingOf(data)}
      {@const condition = { kind: 'saysNothing', field: subject } as const}
      {@const to = data.saysNothing > 0 ? digTo(condition) : null}
      <div class="chart">
        <span class="bar" role="img" aria-label={t('eda.disguised.bar.label', { share: percent(data.saysNothing, data.rows, language) })}>
          <span class="filled" style:width="{100 - share}%"></span>{#if data.saysNothing > 0}<span class="emptied" style:width="{Math.max(share, 1.2)}%"></span>{/if}
        </span>
        <span class="values">
          {#each found as one, index (index)}
            {@const name = nothingName(one.value)}
            <span class="value" title={t('eda.disguised.value', { value: name, rows: number(one.rows, language) })}><span class={isWordOf(one.value) ? 'word' : 'mono'}>{name}</span><small>{number(one.rows, language)}</small></span>
          {:else}
            <span class="none">{t('eda.disguised.noneFound')}</span>
          {/each}
        </span>
        <div class="legend"><span><i class="key filled"></i>{t('eda.disguised.says')}</span><span><i class="key emptied"></i>{t('eda.disguised.saysNothing')}</span></div>
        {#if to}<div class="finds"><Button variant="outline" href={to} label={digLabel(condition)}><Icon name="magnifying-glass" />{t('eda.dig.into')}</Button></div>{/if}
      </div>
      <table class="numbers">
        <tbody>
          <tr><th>{t('eda.grain.rows')}</th><td>{number(data.rows, language)}</td></tr>
          <tr><th>{t('eda.disguised.saysNothing')}</th><td class:warn={data.saysNothing > 0}>{number(data.saysNothing, language)}</td></tr>
          <tr><th>{t('eda.disguised.share')}</th><td class:warn={data.saysNothing > 0}>{percent(data.saysNothing, data.rows, language)}</td></tr>
          <tr><th>{t('eda.disguised.nulls')}</th><td>{number(data.nulls, language)}</td></tr>
          <tr><th>{t('eda.disguised.listed')}</th><td>{number(data.saysNothing - data.nulls, language)}</td></tr>
        </tbody>
      </table>
    {:else if probe === 'volumeOverTime'}
      {@const data = result.data as VolumeResult}
      {@const offered = BLOCKS.filter((block) => data.units.some((unit) => unit.days === block))}
      {@const blocks = offered.length > 0 ? offered : ([7] as BlockDays[])}
      {@const chosen = days ?? blocks[0] ?? 7}
      {@const own = data.units.find((unit) => unit.days === (data.unit === 'week' ? 7 : 1)) ?? [...data.units].sort((a, b) => a.days - b.days)[0]}
      {@const range = calmRange(data.units)}
      {@const counted = data.periods.filter((period) => period.start.slice(0, 10) !== data.current?.slice(0, 10) && !data.empty.some((empty) => empty.slice(0, 10) === period.start.slice(0, 10))).map((period) => period.rows).sort((a, b) => a - b)}
      <div class="chart">
        <div class="drawn">
          <span class="meta">{t('eda.volume.per')}</span>
          <Segmented
            label={t('eda.volume.per.label', { field: subject })}
            options={blocks.map((block) => ({ value: String(block), label: t('eda.volume.days', { count: block }) }))}
            value={String(chosen)}
            onchange={(value) => (days = Number(value) as BlockDays)}
          />
        </div>
        <EdaVolumeChart result={data} days={chosen} field={subject} onfinding={onfinding ? choose : undefined} />
        {#if data.units.length > 0}
          <!-- How calm, per unit, opens on a click; closed it gives its range in one line (DEC-UX-387). -->
          <div class="calm">
            <div class="calm-head">
              <button type="button" class="calm-toggle" aria-expanded={calm} onclick={() => (calm = !calm)}><Icon name={calm ? 'caret-down' : 'caret-right'} />{t('eda.volume.calm')}</button>
              {#if calm}
                <span class="meta">{t('eda.volume.calm.about')}</span>
              {:else if range}
                <span class="meta sum">{t(range.from.days === range.to.days ? 'eda.volume.calm.one' : 'eda.volume.calm.line', { from: percent(range.from.swing, 1, language), fromDays: range.from.days, to: percent(range.to.swing, 1, language), toDays: range.to.days })}</span>
              {/if}
            </div>
            {#if calm}
              <EdaCalmChart units={data.units} />
              <div class="calm-key"><span><i class="k-line"></i>{t('eda.volume.calm.range')}</span><span><i class="k-box"></i>{t('eda.volume.calm.middle')}</span><span><i class="k-median"></i>{t('eda.volume.calm.median')}</span><span><i class="k-sd"></i>{t('eda.volume.calm.sd')}</span></div>
            {/if}
          </div>
        {/if}
      </div>
      <!-- Its numbers per the unit of its date, whatever the chart is drawn per (DEC-UX-387). -->
      <table class="numbers">
        <tbody>
          <tr><th>{t('eda.volume.n.periods', { unit: data.unit })}</th><td>{number(data.periods.length, language)}</td></tr>
          <tr><th>{t('eda.volume.n.empty')}</th><td class:warn={data.empty.length > 0}>{number(data.empty.length, language)}</td></tr>
          {#if own}
            <tr><th>{t('eda.volume.n.median', { unit: data.unit })}<small>{data.measure ? t('eda.volume.n.sum', { measure: data.measure }) : t('eda.volume.n.rows')}</small></th><td>{number(own.median, language)}</td></tr>
            <tr><th>{t('eda.volume.n.lowest', { unit: data.unit })}<small>{periodDay(own.lowest.start, language)}</small></th><td>{number(own.lowest.value, language)}</td></tr>
            <tr><th>{t('eda.volume.n.highest', { unit: data.unit })}<small>{periodDay(own.highest.start, language)}</small></th><td>{number(own.highest.value, language)}</td></tr>
          {/if}
          {#if data.measure && counted.length > 0}
            <tr><th>{t('eda.volume.n.rowsMedian', { unit: data.unit })}</th><td>{number(counted[Math.floor((counted.length - 1) / 2)] ?? 0, language)}</td></tr>
          {/if}
          {#if own && own.average > 0}
            <tr><th>{t('eda.volume.n.calm', { unit: data.unit })}</th><td>± {percent(own.sd, own.average, language)}</td></tr>
          {/if}
        </tbody>
      </table>
      {#if finding && onfinding}
        {@const at = finding}
        <div class="finding-pop" role="dialog" aria-label={t('eda.finding.title', { unit: data.unit, day: periodDay(at.start, language) })} style:left="{at.x}px" style:top="{at.y}px">
          <b>{t('eda.finding.title', { unit: data.unit, day: periodDay(at.start, language) })}</b>
          <p>{t('eda.finding.about', { unit: data.unit })}</p>
          <Button
            onclick={() => {
              const start = at.start;
              finding = null;
              onfinding?.(emptyFinding(data.unit, subject, start, language));
            }}><Icon name="terminal-window" />{t('eda.query.open')}</Button
          >
        </div>
      {/if}
    {:else if probe === 'distributionOfNumbers'}
      {@const data = result.data as DistributionResult}
      <div class="chart"><EdaDistributionChart result={data} field={subject} /></div>
      <table class="numbers">
        <tbody>
          <tr><th>{t('eda.distribution.rows')}</th><td>{number(data.rows, language)}</td></tr>
          <tr><th>{t('eda.distribution.low')}</th><td>{number(data.low, language)}</td></tr>
          <tr><th>P25</th><td>{number(data.p25, language)}</td></tr>
          <tr><th>{t('eda.distribution.median')}</th><td>{number(data.median, language)}</td></tr>
          <tr><th>P75</th><td>{number(data.p75, language)}</td></tr>
          <tr><th>{t('eda.distribution.high')}</th><td>{number(data.high, language)}</td></tr>
          <tr><th>{t('eda.distribution.mean')}</th><td>{number(data.mean, language)}</td></tr>
        </tbody>
      </table>
    {:else if probe === 'distributionOfCategories'}
      {@const data = result.data as CategoriesResult}
      {@const top = topOf(data)}
      {@const digs = data.top.flatMap((one) => {
        const to = digTo({ kind: 'equals', field: subject, value: one.value });
        return to && go ? [{ key: one.value, icon: 'tag' as const, label: one.value, hint: percent(one.share, 1, language), run: () => go(to) }] : [];
      })}
      <div class="chart">
        <EdaCategoriesChart result={data} field={subject} />
        <p class="total">
          {#if data.weighedBy}<Sentence key="eda.categories.total.sum" values={{ total: number(data.total, language) }} names={{ field: data.weighedBy }} />{:else}{t('eda.categories.total.rows', { total: number(data.total, language) })}{/if}
        </p>
        {#if digs.length > 0}
          <div class="finds"><MenuButton icon="magnifying-glass" variant="outline" text={t('eda.dig.into')} label={t('eda.dig.into.value', { field: subject })} caption={t('eda.dig.into.caption', { field: subject })} choices={digs} /></div>
        {/if}
      </div>
      <table class="numbers">
        <tbody>
          <tr><th>{t('eda.categories.values')}</th><td>{number(data.values, language)}</td></tr>
          {#if data.values > 0}<tr><th>{t('eda.categories.top', { count: top.count })}</th><td>{percent(top.share, 1, language)}</td></tr>{/if}
          {#if data.small > 0}<tr><th>{t('eda.categories.smallCount')}</th><td>{number(data.small, language)}</td></tr>{/if}
          <tr><th>{t('eda.categories.emptyCount')}</th><td>{percent(data.empty.share, 1, language)}</td></tr>
        </tbody>
      </table>
    {:else if probe === 'dateRange'}
      {@const data = result.data as DateRangeResult}
      {@const late = !isUpToDate(data)}
      {@const before = data.beforeReliable ?? 0}
      <div class="chart">
        {#if data.first !== null && data.last !== null}<EdaDateRangeChart result={data} field={subject} ranAt={run.ranAt} />{/if}
      </div>
      {#if data.first !== null && data.last !== null}
        <table class="numbers">
          <tbody>
            <tr><th>{t('eda.dateRange.first')}</th><td>{periodName(data.unit, data.first, language)}{#if data.unit === 'week'}<small>{dayOfDate(data.first, language)}</small>{/if}</td></tr>
            <tr>
              <th>{t('eda.dateRange.last')}</th>
              <td class:warn={late}>
                {periodName(data.unit, data.last, language)}
                {#if data.unit === 'week'}
                  <small>{late ? dayOfDate(data.last, language) : t('eda.dateRange.last.since', { day: dayOfDate(data.last, language), since: sinceWord(data) })}</small>
                {:else if !late}
                  <small>{sinceWord(data)}</small>
                {/if}
              </td>
            </tr>
            <tr><th>{t('eda.dateRange.behindLabel')}</th><td class:warn={late}>{data.behind === 0 ? t('eda.dateRange.none') : periodsOf(data.unit, data.behind)}<small>{t(data.behind === 0 ? 'eda.dateRange.behind.is' : 'eda.dateRange.behind.against', { now: nowWord(data.unit) })}</small></td></tr>
            <tr><th>{t('eda.dateRange.between', { unit: data.unit })}</th><td>{number(data.periods, language)}<small>{t('eda.dateRange.between.about')}</small></td></tr>
            <tr>
              <th>{t('eda.dateRange.beforeReliable')}</th>
              {#if data.reliableSince}
                <td>{before > 0 ? periodsOf(data.unit, before) : t('eda.dateRange.none')}<small>{t('eda.dateRange.beforeReliable.on', { day: dayOfDate(data.reliableSince, language) })}</small></td>
              {:else}
                <td class="unset">{t('eda.dateRange.beforeReliable.notSet')}<small>{t('eda.dateRange.beforeReliable.notSet.about')}</small></td>
              {/if}
            </tr>
          </tbody>
        </table>
      {/if}
    {/if}
  </div>
  <div class="rule"></div>
  <p class="conclusion"><EdaSaid parts={conclusion} /></p>
  {#if onchoose}
    <div class="foot" class:waiting>
      <div class="ask">
        {#if failed}
          <span class="failed" role="alert"><Icon name="warning-fill" />{t('eda.yours.failed')}</span>
        {:else if !asks}
          <Icon name="check" /><span class="muted">{t('eda.card.nothing')}</span>
        {:else if waiting && yours && yours.reading !== 'expected'}
          <!-- Chosen, but nothing recorded yet: the result still waits (DEC-UX-397). -->
          <Icon name="hand-pointing" /><b>{t(yours.reading === 'known' ? 'eda.yours.known' : 'eda.yours.problem')}</b><span>{t('eda.card.unrecorded', { reading: yours.reading })}</span>
        {:else if waiting}
          <Icon name="hand-pointing" /><b>{t('eda.yours')}</b><span>{t('eda.card.question')}</span>
        {:else if yours?.reading === 'expected' && said}
          <span class="done"><Icon name="check-circle-fill" /></span><b class="done">{t('eda.yours.expected')}</b><span>{t('eda.card.read', said)}</span>
        {:else if yours?.reading === 'known' && said}
          <span class="done"><Icon name="check-circle-fill" /></span><b class="done">{t('eda.yours.known')}</b><span>{t('eda.card.recorded', said)}</span>
        {:else if yours?.reading === 'problem' && said}
          <span class="issue"><Icon name="flag-fill" /></span><b class="issue">{t('eda.yours.problem')}</b><span>{t('eda.card.issue', said)}</span>
        {/if}
      </div>
      {#if asks}<EdaReading chosen={yours?.reading ?? null} {waiting} {busy} label={subject ? t('eda.yours.of', { field: subject }) : t('eda.yours.of.table')} {onchoose} />{/if}
    </div>
    {#if recorded && anyRecorded(recorded)}
      <!-- What was recorded from it, the same items as on the Resource Card (DEC-UX-388). -->
      <ul class="made" aria-label={t('eda.recorded')}>
        {#each recorded.gaps as gap (gap.id)}
          <li>
            {#if gap.issue}<IssueChip />{/if}<span class="badge">{t('eda.recorded.gap')}</span>
            <span class="text">{gap.text}{#if gap.scope}{' '}<small>{scopeLine(gap.scope)}</small>{/if}</span>
            {#if cardHref}<a href={cardHref('gaps')}>{t('eda.recorded.on')}</a>{/if}
          </li>
        {/each}
        {#each recorded.pitfalls as pitfall (pitfall.id)}
          <li>
            {#if pitfall.issue}<IssueChip />{/if}<span class="badge">{t('eda.recorded.pitfall')}</span>
            <span class="text">{pitfall.text}</span>
            {#if cardHref}<a href={cardHref('behaviour')}>{t('eda.recorded.on')}</a>{/if}
          </li>
        {/each}
      </ul>
    {/if}
  {/if}
</article>

<style>
  /* The card of a result: white on the grey of its row, the same in every state (DEC-UX-382, DEC-UX-385). */
  .card { position: relative; min-width: 0; border-radius: var(--radius-md); background: var(--surface-solid); box-shadow: 0 0 0 1px var(--tint-active); container-type: inline-size; }
  .selection { display: flex; gap: 6px; align-items: flex-start; margin: 0; padding: 12px 16px 0; font-size: var(--text-small); line-height: 1.5; color: var(--text-secondary); }
  .selection :global(.icon) { margin-top: 3px; flex: none; color: var(--text-muted); }
  .body { display: grid; grid-template-columns: minmax(0, 1fr) 260px; gap: 28px; align-items: center; padding: 14px 16px; }
  /* A chart never grows beyond the size it is drawn at (DEC-UX-332). */
  .chart { min-width: 0; max-width: 560px; }
  .caption { margin: 0 0 4px; font-size: var(--text-small); font-weight: var(--weight-medium); }
  .numbers { border-collapse: collapse; width: 100%; font-size: var(--text-small); align-self: center; }
  .numbers th { text-align: left; font-weight: var(--weight-regular); color: var(--text-secondary); padding: 4px 0; }
  .numbers td { text-align: right; font-weight: var(--weight-medium); font-variant-numeric: tabular-nums; padding: 4px 0 4px 12px; white-space: nowrap; }
  .numbers tr + tr th, .numbers tr + tr td { border-top: 1px solid var(--tint-hover); }
  .numbers small { display: block; font-size: var(--text-meta); font-weight: var(--weight-regular); color: var(--text-muted); white-space: normal; }
  .numbers td.warn { color: var(--signal-warn); }
  .numbers td.unset { color: var(--text-muted); }
  .rule { height: 1px; margin: 0 16px; background: var(--tint-active); }
  .conclusion { margin: 0; padding: 10px 16px 12px; font-size: var(--text-small); line-height: 1.55; }
  .foot { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; padding: 10px 16px 12px; border-top: 1px solid var(--tint-active); }
  .ask { display: flex; align-items: center; gap: 8px; min-width: 0; flex: 1; font-size: var(--text-small); }
  .ask > :global(.icon), .ask > span > :global(.icon) { font-size: 17px; flex: none; }
  .ask b { font-weight: var(--weight-medium); white-space: nowrap; }
  .ask span { color: var(--text-secondary); }
  .ask .muted, .ask > :global(.icon) { color: var(--text-muted); }
  .waiting .ask > :global(.icon), .waiting .ask b { color: var(--signal-warn); }
  .ask .done { color: var(--col-teal-ink); }
  .ask .issue { color: var(--signal-urgent); }
  .ask .failed { display: inline-flex; gap: 6px; align-items: center; color: var(--signal-warn); }
  @container (max-width: 560px) { .foot { flex-direction: column; align-items: stretch; } }
  @container (max-width: 620px) { .body { grid-template-columns: 1fr; gap: 14px; } }
  .made { list-style: none; margin: 0; padding: 0 16px 14px; display: flex; flex-direction: column; gap: 6px; }
  .made li { display: flex; gap: 8px; align-items: baseline; font-size: var(--text-small); line-height: 1.5; }
  .badge { flex: none; display: inline-flex; align-items: center; font-size: var(--text-meta); font-weight: var(--weight-medium); padding: 0 7px; border-radius: var(--radius-pill); background: var(--tint-active); color: var(--text-secondary); }
  .made :global(.issue) { flex: none; margin-right: 0; }
  .made .text { flex: 1; min-width: 0; }
  .made small { color: var(--text-muted); font-size: var(--text-meta); }
  .made a { flex: none; font-size: var(--text-meta); color: var(--text-secondary); text-underline-offset: 3px; }
  /* The bar of filled and empty, or of what says something and what says nothing. */
  .bar { display: flex; height: 10px; border-radius: var(--radius-pill); overflow: hidden; background: var(--surface-sub); }
  .filled { background: var(--col-teal); }
  .emptied { background: repeating-linear-gradient(135deg, var(--signal-warn) 0 3px, color-mix(in srgb, var(--signal-warn) 35%, transparent) 3px 6px); }
  .values { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 8px; }
  .value { display: inline-flex; align-items: baseline; gap: 5px; padding: 1px 7px; border-radius: var(--radius-pill); outline: 1px dashed var(--signal-warn); outline-offset: -1px; font-size: var(--text-meta); }
  .value small { color: var(--text-muted); font-variant-numeric: tabular-nums; }
  .value .word { font-style: italic; }
  .none { font-size: var(--text-meta); color: var(--text-muted); }
  .legend { display: flex; gap: 12px; margin-top: 8px; font-size: var(--text-meta); color: var(--text-muted); }
  .legend > span { display: inline-flex; gap: 5px; align-items: center; }
  .legend .key { display: inline-block; width: 10px; height: 8px; border-radius: var(--radius-mark); }
  .finds { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 10px; }
  .finds :global(.button) { white-space: nowrap; }
  .examples { margin-top: 10px; }
  .examples table { width: 100%; border-collapse: collapse; margin-top: 4px; font-size: 12px; }
  .examples th { text-align: left; font-weight: var(--weight-regular); color: var(--text-muted); font-size: var(--text-meta); padding: 3px 6px; }
  .examples td { padding: 4px 6px; border-top: 1px solid var(--tint-active); }
  .examples th.num, .examples td.num { text-align: right; }
  .total { margin: 6px 0 0; font-size: var(--text-meta); color: var(--text-muted); }
  .drawn, .calm-head { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; font-size: var(--text-small); }
  .calm { margin-top: 10px; }
  .calm-toggle { display: inline-flex; align-items: center; gap: 6px; border: 0; background: none; padding: 2px 0; cursor: pointer; font: var(--text-small) var(--font-family); color: var(--text-primary); }
  .calm-toggle:hover { text-decoration: underline; text-underline-offset: 3px; }
  .calm .sum { font-variant-numeric: tabular-nums; }
  .calm-key { display: flex; flex-wrap: wrap; gap: 14px; margin-top: 4px; font-size: var(--text-meta); color: var(--text-muted); }
  .calm-key > span { display: inline-flex; gap: 6px; align-items: center; }
  .calm-key i { display: inline-block; }
  .k-line { width: 18px; height: 1.5px; background: var(--col-slate); }
  .k-box { width: 14px; height: 9px; border: 1.2px solid var(--col-slate); border-radius: var(--radius-mark); }
  .k-median { width: 2px; height: 12px; background: var(--text-primary); }
  .k-sd { width: 18px; height: 11px; border-radius: var(--radius-mark); background: color-mix(in srgb, var(--col-teal) 25%, transparent); }
  /* A finding on the chart: Open in Query, narrowed to it (DEC-ED-45). */
  .finding-pop { position: absolute; z-index: 5; width: 300px; box-sizing: border-box; padding: 12px 14px; border-radius: var(--radius-lg); background: var(--surface-solid);
    box-shadow: var(--glass-shadow), 0 0 0 1px var(--tint-active); font-size: var(--text-small); }
  .finding-pop b { font-weight: var(--weight-medium); }
  .finding-pop p { margin: 4px 0 10px; color: var(--text-secondary); line-height: 1.45; }
</style>
