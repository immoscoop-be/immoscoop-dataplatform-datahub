<script lang="ts">
  import { type EdaView, type OpenInQueryAsk, type ProbeKey, rowsOf } from '@datahub/contracts/eda';
  import Breadcrumb from '@datahub/ui/components/Breadcrumb.svelte';
  import Tabs from '@datahub/ui/containers/Tabs.svelte';
  import Icon from '@datahub/ui/foundations/Icon.svelte';
  import { levelName } from '@datahub/ui/foundations/levels.js';
  import { currentLanguage, t } from '@datahub/ui/foundations/texts.svelte.js';
  import { day } from '@datahub/ui/foundations/when.js';
  import MaturityIcon from '@datahub/ui/marks/MaturityIcon.svelte';
  import Button from '@datahub/ui/primitives/Button.svelte';
  import Chip from '@datahub/ui/primitives/Chip.svelte';
  import Loading from '@datahub/ui/primitives/Loading.svelte';
  import { untrack } from 'svelte';
  import { type EdaClient, type EdaRecorder, type EdaTable, type EdaTalk, isNew, passStart, PROBE_TEXTS, startPassed } from '../lib/eda.js';
  import { projectPath } from '../lib/projects.js';
  import { type DigAt, edaPath, type EdaTab, probePath, resourcePath } from '../lib/routes.js';
  import { shortOf } from '../lib/typeFields.js';
  import EdaDig from './EdaDig.svelte';
  import EdaOverview from './EdaOverview.svelte';
  import EdaProbeDetail from './EdaProbeDetail.svelte';
  import EdaStart from './EdaStart.svelte';
  import EdaStatus from './EdaStatus.svelte';
  import EdaSteps from './EdaSteps.svelte';
  import NotFound from './NotFound.svelte';
  import type { SummaryData } from './ResourceSummaryWindow.svelte';

  /**
   * The page of the EDA of a Resource (DEC-UX-321, FR-ED-04): a guiding page, whose picture is the progress of its
   * EDA-Setup and the quality of the EDA. Its status beside the title, In progress until the EDA-Setup is complete, then
   * Explored; its Level; the rows of its table, from the last run that counted them (DEC-ED-32); the tabs Overview,
   * with where the EDA stands and what waits for the User (DEC-UX-391, DEC-UX-403), Steps, over the whole width
   * (DEC-UX-402), and Profile, greyed until the EDA-Setup is complete, saying what will come there. On Steps, the detail of an EDA-Probe opens in place of the rows, in rows of its own (DEC-UX-385), and so does Dig into (FR-ED-20).
   * While it is in progress, Guide me beside its title brings back its guide in the Flow Box once it is closed (FR-ED-14).
   * A new EDA, without an EDA-Probe added, opens on its start in place of its tabs (DEC-UX-404, DEC-UX-405), until the
   * User leads past it in this browser session; Guide me waits until then, as the box of the start sets up the guide.
   */
  let {
    id,
    tab,
    probe,
    dig = null,
    client,
    onchanged,
    onview,
    guided = false,
    onguide,
    go = () => {},
    canQuery = false,
    onquery,
    queries = null,
    recorder,
    table,
    summaryOf,
    onlistquery,
    talk,
  }: {
    /** The Resource whose EDA it is. */
    id: string;
    tab: EdaTab;
    /** The EDA-Probe whose detail is open on Steps. */
    probe: ProbeKey | null;
    /** The selection of rows Dig into is open on, on Steps (FR-ED-20). */
    dig?: DigAt | null;
    client: EdaClient;
    /** After a run or a reading: the panel reads the EDAs again. */
    onchanged: () => void;
    /** The EDA as the page has it, each time it reads it and after a run or a reading: its guide follows it (TR-ED-09). */
    onview?: (view: EdaView) => void;
    /** Whether its guide is open in the Flow Box, minimized or not. */
    guided?: boolean;
    /** Opens its guide in the Flow Box, for a User who may explore Resources (FR-ED-14). */
    onguide?: (from?: 'start') => void;
    /** Goes to an address of the app: Dig into, from a menu. */
    go?: (path: string) => void;
    /** Whether the User may make a query (`queries.make`), for Query these rows of Dig into. */
    canQuery?: boolean;
    /** Opens an EDA-Probe in Query as the User's own query, for a User who may make queries (DEC-ED-45). */
    onquery?: (probe: ProbeKey, ask: OpenInQueryAsk) => Promise<void>;
    /** The Project of the queries behind the EDA and how many it holds, once there is one (DEC-ED-43, DEC-ED-45). */
    queries?: { id: string; count: number } | null;
    /** The Resource Card and Messages, for what follows a reading on the detail of an EDA-Probe (DEC-ED-38, DEC-UX-388). */
    recorder?: EdaRecorder;
    /** What the start of a new EDA says of its table besides the EDA: its storage, partition and descriptions (DEC-UX-405). */
    table?: (id: string) => Promise<EdaTable>;
    /** The Summary of a Resource, for Details of what a field is matched against in Relationships hold (DEC-ED-50). */
    summaryOf?: (id: string) => Promise<SummaryData>;
    /** A new query on a list of Relationships hold, in the Project of the EDA (DEC-ED-50, DEC-UX-408). */
    onlistquery?: (list: { id: string; displayName: string; field: string }) => Promise<void>;
    /** The Messages of the Resource, for Ask the Data Team for a list on Relationships hold (DEC-ED-60). */
    talk?: EdaTalk;
  } = $props();

  /** The EDA: undefined while it comes, null when the Resource has none or may not be seen. */
  let view: EdaView | null | undefined = $state();
  let failed = $state(false);

  $effect(() => {
    const asked = id;
    view = undefined;
    failed = false;
    client.get(asked).then(
      (found) => {
        if (asked !== id) return;
        view = found;
        if (found) onview?.(found);
      },
      (error: unknown) => {
        console.error(`The EDA of ${asked} could not be read`, error);
        if (asked === id) failed = true;
      },
    );
  });

  /** The EDA as it is after a run or a reading. */
  function changed(next: EdaView): void {
    view = next;
    onview?.(next);
    onchanged();
  }

  const language = $derived(currentLanguage());

  // The start of a new EDA (DEC-UX-405): at the address of the EDA, while no EDA-Probe is added and the User did not
  // lead past it in this browser session. Start goes to the detail of the first EDA-Probe, which runs it on arrival.
  let passed = $state(untrack(() => startPassed(id)));
  const starting = $derived(view != null && isNew(view) && !passed && tab === 'steps' && !probe && !dig);
  /** The EDA-Probe whose detail runs on arrival, from Start, until the page goes elsewhere. */
  let arriving = $state<ProbeKey | null>(null);
  $effect(() => {
    const at = probe;
    untrack(() => {
      if (arriving !== null && at !== arriving) arriving = null;
    });
  });
  /** Next on the start: with its box ticked, the guide of the EDA opens in the Flow Box, as Guide me opens it. */
  function setUp(guide: boolean): void {
    if (guide && !guided) onguide?.('start');
  }
  function pass(): void {
    passStart(id);
    passed = true;
  }
  function start(first: ProbeKey): void {
    arriving = first;
    go(probePath(id, first));
  }
  const ran = $derived(view?.probes.some((one) => one.lastRun !== null) ?? false);
  const tabs = $derived([
    { id: 'overview', label: t('eda.tab.overview'), href: edaPath(id, 'overview') },
    { id: 'steps', label: t('eda.tab.steps'), href: edaPath(id) },
    {
      id: 'profile',
      label: t('eda.tab.profile'),
      href: edaPath(id, 'profile'),
      ...(view?.status === 'explored' ? {} : { muted: true, title: t('eda.tab.profile.soon') }),
    },
  ]);
</script>

{#if failed}
  <p class="meta failed" role="alert"><Icon name="warning-fill" />{t('eda.page.failed')}</p>
{:else if view === undefined}
  <Loading />
{:else if view === null}
  <NotFound />
{:else}
  {@const eda = view}
  {@const resource = eda.resource}
  {@const counted = rowsOf(eda)}
  <Breadcrumb
    steps={[
      { label: 'EDA', href: '/eda' },
      ...(resource.collection ? [{ label: resource.collection.name }] : []),
      ...(probe || dig ? [{ label: resource.displayName, href: edaPath(id) }] : []),
    ]}
  />
  <div class="head">
    <div class="title">
      <h1 class="page-title">{resource.displayName}</h1>
      <p class="meta about">
        {t('eda.page.started', { date: day(eda.startedAt, language), name: eda.startedBy.name })}{#if resource.modelType}{' '}{shortOf(resource.modelType)}{/if}
      </p>
    </div>
    {#if onguide && !guided && eda.status === 'inProgress' && !starting}
      <Button variant="outline" onclick={() => onguide?.()}><Icon name="signpost-fill" />{t('eda.page.guide')}</Button>
    {/if}
    {#if queries}
      <!-- Its queries: the Project of the EDA in Query, from the first query on (DEC-ED-45). -->
      <Button variant="outline" href={projectPath(queries.id)} title={t('eda.page.queries.title')}><Icon name="folders-fill" />{t('eda.page.queries', { count: queries.count })}</Button>
    {/if}
    <Button variant="outline" href={resourcePath(id, 'maturity')}><Icon name="arrow-square-out" />{t('eda.page.openResource')}</Button>
  </div>
  <div class="facts">
    <EdaStatus status={eda.status} />
    <Chip><MaturityIcon level={resource.level} tooltip={false} />{levelName(resource.level)}</Chip>
    {#if counted}
      <Chip title={t('eda.page.rows.counted', { probe: t(PROBE_TEXTS[counted.probe]), date: day(counted.at, language) })}>
        <Icon name="rows" />{t('eda.page.rows', { count: counted.rows })}
      </Chip>
    {/if}
    {#if !probe && !dig}
      <Chip><Icon name={ran ? 'check-circle-fill' : 'play-circle'} />{t(ran ? 'eda.page.ran' : 'eda.page.noRun')}</Chip>
    {/if}
  </div>
  {#if starting}
    <EdaStart view={eda} {table} onnext={setUp} onstart={start} onpass={pass} />
  {:else}
    <Tabs {tabs} current={tab} label={t('eda.tabs')}>
      {#if tab === 'steps'}
        {#if dig}
          {#key JSON.stringify(dig.selection)}
            <EdaDig view={eda} {dig} {client} {go} {canQuery} />
          {/key}
        {:else if probe}
          {#key probe}
            <EdaProbeDetail view={eda} {probe} {client} onview={changed} {go} onquery={onquery && canQuery ? (ask) => onquery(probe as ProbeKey, ask) : undefined} {recorder} runNow={arriving === probe} onarrived={() => (arriving = null)} {summaryOf} onlistquery={onlistquery && canQuery ? onlistquery : undefined} {talk} />
          {/key}
        {:else}
          <EdaSteps view={eda} />
        {/if}
      {:else if tab === 'overview'}
        <EdaOverview view={eda} />
      {:else}
        <div class="soon">
          <Icon name="chart-line" />
          {#if eda.status === 'explored'}
            <h3>{t('eda.profile.title.explored')}</h3>
            <p>{t('eda.profile.text.explored', { name: resource.displayName })}</p>
          {:else}
            <h3>{t('eda.profile.title')}</h3>
            <p>{t('eda.profile.text', { name: resource.displayName })}</p>
          {/if}
        </div>
      {/if}
    </Tabs>
  {/if}
{/if}

<style>
  .head { display: flex; align-items: flex-end; gap: 12px; flex-wrap: wrap; margin-top: 8px; }
  .title { flex: 1; min-width: 280px; }
  .about { display: block; margin: 4px 0 0; line-height: 1.5; }
  .facts { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 14px; }
  .soon { padding: 40px 20px; text-align: center; color: var(--text-secondary); }
  .soon > :global(.icon) { font-size: 34px; color: var(--text-muted); }
  .soon h3 { font-size: 17px; font-weight: var(--weight-medium); margin: 10px 0 6px; color: var(--text-primary); }
  .soon p { max-width: 560px; margin: 0 auto; line-height: 1.55; font-size: var(--text-small); }
  .failed { display: flex; gap: 6px; align-items: center; margin-top: 20px; color: var(--signal-warn); }
</style>
