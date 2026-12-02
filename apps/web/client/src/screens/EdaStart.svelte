<script lang="ts">
  import { type EdaField, type EdaView, PROBES, type ProbeKey } from '@datahub/contracts/eda';
  import { kindOf } from '@datahub/contracts/model-types';
  import { formatBytes } from '@datahub/ui/foundations/bytes.js';
  import { NO_PASSWORD_MANAGER } from '@datahub/ui/foundations/fields.js';
  import Icon from '@datahub/ui/foundations/Icon.svelte';
  import type { IconName } from '@datahub/ui/foundations/icons.js';
  import { levelName } from '@datahub/ui/foundations/levels.js';
  import Sentence from '@datahub/ui/foundations/Sentence.svelte';
  import { currentLanguage, t, tParts } from '@datahub/ui/foundations/texts.svelte.js';
  import Button from '@datahub/ui/primitives/Button.svelte';
  import Loading from '@datahub/ui/primitives/Loading.svelte';
  import { EDA_CARD, EDA_STEPS, type EdaTable, NEXT_TEXTS, PROBE_TEXTS, stepCount, STEP_TEXTS } from '../lib/eda.js';
  import { useLearning } from '../lib/learning-context.js';
  import { learningPath, resourcePath } from '../lib/routes.js';
  import { roleWords, shortOf } from '../lib/typeFields.js';
  import EdaDrawing from './EdaDrawing.svelte';

  /**
   * The start of a new EDA (DEC-UX-404, DEC-UX-405), as drawn in eda-start: on the page of the EDA in place of its tabs,
   * while no EDA-Probe is added, in two steps. First, what an EDA is and why, with the Learning Card on the EDA once it
   * is written; a cell per EDA-Step in its order, with what it asks and how many of its EDA-Probes this table needs;
   * the box Set up the guide, ticked, with how the guide stays beside every screen; and Next. Then the table in short:
   * its model type in a sentence; its rows and size from what BigQuery keeps about it before any run, its fields and
   * Key Fields, what one row is and its partition, each left out when it cannot be told; its Key Fields with their role
   * and Business Description; and the invitation to start on the first EDA-Probe, the best next step of the EDA, with
   * its drawing, why it comes first and what it reads; Start runs it on its detail, and "Or see all EDA-Steps first"
   * leads past the start to Steps.
   */
  let {
    view,
    table,
    onnext,
    onstart,
    onpass,
  }: {
    view: EdaView;
    /** What the EDA does not hold of its table, its storage, partition and descriptions, read as the start opens. */
    table?: (id: string) => Promise<EdaTable>;
    /** Next: the table, with whether the box Set up the guide is ticked. */
    onnext: (guide: boolean) => void;
    /** Start with the first EDA-Probe: its detail, where it runs at once. */
    onstart: (probe: ProbeKey) => void;
    /** "Or see all EDA-Steps first": past the start, to Steps. */
    onpass: () => void;
  } = $props();

  const language = $derived(currentLanguage());
  const learning = useLearning();
  const resource = $derived(view.resource);
  const name = $derived(resource.displayName);

  let step = $state<'intro' | 'table'>('intro');
  let guide = $state(true);

  /** The table: undefined while it is read, null when it could not be. */
  let facts = $state<EdaTable | null | undefined>(undefined);
  $effect(() => {
    const id = resource.id;
    if (!table) {
      facts = null;
      return;
    }
    table(id).then(
      (found) => resource.id === id && (facts = found),
      (error: unknown) => {
        console.error(`The table of ${id} could not be read for the start of its EDA`, error);
        if (resource.id === id) facts = null;
      },
    );
  });

  function next(): void {
    step = 'table';
    onnext(guide);
  }

  const grain = $derived(resource.fields.filter((field) => field.grain).map((field) => field.name));
  const keys = $derived(resource.fields.filter((field) => field.keyField));
  const others = $derived(resource.fields.filter((field) => !field.keyField));
  const first = $derived(view.next);
  const firstProbe = $derived(view.probes.find((probe) => probe.key === first));
  /** The date Volume over time and Date range are set on, for the sentence of a best next step that names it. */
  const date = $derived(view.probes.find((probe) => probe.key === 'volumeOverTime' || probe.key === 'dateRange')?.applies.fields[0] ?? '');
  const bytes = $derived(facts?.storage?.bytes ?? null);

  /** The kind of the type of a field, by its icon and in words. */
  const KIND_ICONS: Record<ReturnType<typeof kindOf>, IconName> = { date: 'calendar-blank', number: 'hash', text: 'tag', other: 'circle-dashed' };
  const KIND_TEXTS = { date: 'eda.begin.kind.date', number: 'eda.begin.kind.number', text: 'eda.begin.kind.text' } as const;
  /** What a Key Field is, after its name: its role, and the kind of its type. */
  function whatOf(field: EdaField): string {
    const kind = kindOf(field.dataType);
    const type = kind === 'other' ? t('eda.begin.kind.other', { type: field.dataType ?? '?' }) : t(KIND_TEXTS[kind]);
    return field.role ? `${roleWords(field.role)} · ${type}` : type;
  }
  const UNIT_KEYS = { hour: 'grain.unit.hour', day: 'grain.unit.day', month: 'grain.unit.month', year: 'grain.unit.year' } as const;
</script>

{#snippet strong(key: string, values: Record<string, string | number>, names: Record<string, string>)}
  {#each tParts(key, values, names) as part, index (index)}{#if 'name' in part}<b>{part.name}</b>{:else}{part.text}{/if}{/each}
{/snippet}

{#snippet kicker(at: 1 | 2)}
  <p class="kicker"><span class="dots" aria-hidden="true"><span class="on"></span><span class:on={at === 2}></span></span>{t('eda.begin.kicker', { step: at })}</p>
{/snippet}

<section class="card start" aria-label={t('eda.begin.label')}>
  {#if step === 'intro'}
    {@render kicker(1)}
    <h2>{t('eda.begin.what.title')}</h2>
    <p class="lead">{@render strong('eda.begin.what', {}, { eda: 'EDA', probe: 'EDA-Probe' })}</p>
    <p class="lead">
      {@render strong('eda.begin.why', { name }, { expected: t('eda.yours.expected'), known: t('eda.yours.known'), problem: t('eda.yours.problem'), explored: levelName(4) })}
    </p>
    {#if learning?.shown.has(EDA_CARD)}
      <a class="card-link" href={learningPath(EDA_CARD)}><Icon name="graduation-cap-fill" />{t('eda.begin.card')}</a>
    {/if}
    <ol class="domains" aria-label={t('eda.begin.steps')}>
      {#each EDA_STEPS as one, index (one)}
        {@const needed = stepCount(view, one).needed}
        <li class="domain">
          <span class="n" aria-hidden="true">{index + 1}</span>
          <b>{t(STEP_TEXTS[one].name)}</b>
          <p>{t(STEP_TEXTS[one].about)}</p>
          <small>{needed > 0 ? t('eda.begin.step.needed', { count: needed }) : t('eda.begin.step.none')}</small>
        </li>
      {/each}
    </ol>
    <label class="guide-pick">
      <input {...NO_PASSWORD_MANAGER} type="checkbox" bind:checked={guide} />
      <span>
        <b><Icon name="signpost-fill" />{t('eda.begin.guide')}</b>
        <span class="explain">{t('eda.begin.guide.text')}</span>
      </span>
    </label>
    <div class="foot">
      <span class="meta">{t('eda.begin.nothingRuns')}</span>
      <Button onclick={next}>{t('eda.begin.next')}<Icon name="arrow-right" /></Button>
    </div>
  {:else}
    {@render kicker(2)}
    <h2>{t('eda.begin.table.title', { name })}</h2>
    {#if resource.modelType}
      <p class="lead">{@render strong('eda.begin.type', { short: shortOf(resource.modelType) }, { type: resource.modelType })}</p>
    {/if}
    <div class="facts">
      {#if facts === undefined || facts?.storage?.rows != null}
        <div class="fact">
          <span class="meta"><Icon name="rows" />{t('eda.begin.rows')}</span>
          {#if facts?.storage?.rows != null}
            <b>{new Intl.NumberFormat(language === 'nl' ? 'nl-BE' : 'en-GB').format(facts.storage.rows)}</b>
            {#if bytes !== null}<p>{t('eda.begin.rows.size', { bytes: formatBytes(bytes, language) })}</p>{/if}
          {:else}<Loading inline />{/if}
        </div>
      {/if}
      <div class="fact">
        <span class="meta"><Icon name="columns" />{t('eda.begin.fields')}</span>
        <b>{resource.fields.length}</b>
        <p>{t('eda.begin.fields.keys', { count: keys.length })}</p>
      </div>
      {#if grain.length > 0}
        <div class="fact">
          <span class="meta"><Icon name="fingerprint" />{t('eda.begin.grain')}</span>
          <b class="names">{#each grain as field, index (field)}{#if index > 0}{', '}{/if}<span class="mono">{field}</span>{/each}</b>
          <p>{t('eda.begin.grain.text', { count: grain.length })}</p>
        </div>
      {/if}
      {#if facts === undefined || facts?.partition !== undefined}
        <div class="fact">
          <span class="meta"><Icon name="calendar-blank" />{t('eda.begin.partition')}</span>
          {#if facts === undefined}
            <Loading inline />
          {:else if facts?.partition}
            {@const partition = facts.partition}
            <b class="names"><span class="mono">{partition.field}</span>{#if partition.unit}{', '}{t(UNIT_KEYS[partition.unit])}{/if}</b>
            <p>{facts.storage?.partitions ? t('eda.begin.partition.count', { count: facts.storage.partitions }) : t('eda.begin.partition.text')}</p>
          {:else}
            <b class="names">{t('eda.begin.partition.none')}</b>
            <p>{t('eda.begin.partition.noneText')}</p>
          {/if}
        </div>
      {/if}
    </div>

    <p class="label">{t('eda.begin.keyFields')}</p>
    {#if keys.length > 0}
      <ul class="keys">
        {#each keys as field (field.name)}
          {@const about = facts?.descriptions?.[field.name] ?? ''}
          <li>
            <Icon name="key-fill" label={t('resource.role.keyField')} />
            <span class="kind" title={field.dataType ?? ''}><Icon name={KIND_ICONS[kindOf(field.dataType)]} /></span>
            <span class="name"><span class="mono">{field.name}</span><small>{whatOf(field)}</small></span>
            <span class="what" class:none={!about}>{about || (facts === undefined ? '' : t('eda.begin.noDescription'))}</span>
          </li>
        {/each}
      </ul>
    {:else}
      <p class="meta block">{t('eda.begin.keyFields.none')}</p>
    {/if}
    <p class="meta block more">
      {#if others.length > 0}{t('eda.begin.more', { count: others.length })}{' '}{#each others as field, index (field.name)}{#if index > 0}{', '}{/if}<span class="mono">{field.name}</span>{/each}.{' '}{/if}<a href={resourcePath(resource.id, 'columns')}>{t('eda.begin.allFields')}</a>
    </p>

    {#if first && firstProbe}
      {@const why = NEXT_TEXTS[first]}
      <div class="first">
        <div class="draw"><EdaDrawing probe={first} fields={resource.fields} setOn={firstProbe.applies.fields} label={t(PROBE_TEXTS[first])} /></div>
        <div class="invite">
          <span class="meta">{t('eda.begin.first', { step: t(STEP_TEXTS[PROBES[first].step].name) })}</span>
          <b>{t(PROBE_TEXTS[first])}</b>
          <p>
            {#if why}<Sentence key={why} names={{ grain: grain.join(', '), date }} />{/if}
            {#if bytes !== null}{' '}{t('eda.begin.reads', { bytes: formatBytes(bytes, language) })}{/if}
          </p>
        </div>
        <div class="actions">
          <Button onclick={() => onstart(first)}><Icon name="play-fill" />{t('eda.begin.start', { probe: t(PROBE_TEXTS[first]) })}</Button>
          <button type="button" class="pass" onclick={onpass}>{t('eda.begin.pass')}</button>
        </div>
      </div>
    {:else}
      <div class="first none">
        <p>{t('eda.begin.noFirst')}</p>
        <div class="actions"><Button onclick={onpass}>{t('eda.begin.allSteps')}<Icon name="arrow-right" /></Button></div>
      </div>
    {/if}
    <div class="foot">
      <Button variant="outline" onclick={() => (step = 'intro')}><Icon name="arrow-left" />{t('eda.begin.back')}</Button>
    </div>
  {/if}
</section>

<style>
  /* The start of a new EDA (DEC-UX-404): a reading surface in place of the tabs, as wide as a page reads well. */
  .start { max-width: 1060px; margin-top: 14px; padding: 16px 16px 20px; border-radius: var(--radius-surface); box-sizing: border-box; }
  .kicker { display: flex; gap: 8px; align-items: center; margin: 0 0 6px; font-size: var(--text-meta); color: var(--text-muted); }
  .dots { display: inline-flex; gap: 4px; }
  .dots span { width: 18px; height: 4px; border-radius: var(--radius-mark); background: color-mix(in srgb, var(--text-muted) 25%, transparent); }
  .dots span.on { background: var(--text-primary); }
  h2 { font-size: 22px; font-weight: var(--weight-medium); margin: 0 0 12px; letter-spacing: -0.01em; }
  .lead { font-size: 15px; line-height: 1.65; color: var(--text-secondary); max-width: 78ch; margin: 0 0 10px; }
  .lead :global(b) { color: var(--text-primary); font-weight: var(--weight-medium); }
  .card-link { display: inline-flex; gap: 6px; align-items: center; margin-top: 2px; font-size: var(--text-small); color: var(--text-secondary); text-decoration: none; }
  .card-link:hover { text-decoration: underline; text-underline-offset: 3px; }

  /* The five EDA-Steps, a cell each, in their order; they wrap where the page is narrow. */
  .domains { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 10px; margin: 26px 0; padding: 0; list-style: none; }
  .domain { display: flex; flex-direction: column; gap: 6px; padding: 14px 14px 12px; border-radius: var(--radius-md); background: var(--surface-sub); }
  .n { width: 22px; height: 22px; border-radius: 50%; display: grid; place-items: center; font-size: 11px; font-weight: var(--weight-medium); background: var(--surface-solid); color: var(--text-secondary); }
  .domain b { font-size: 14px; font-weight: var(--weight-medium); }
  .domain p { margin: 0; font-size: var(--text-small); line-height: 1.5; color: var(--text-secondary); }
  .domain small { margin-top: auto; padding-top: 6px; font-size: var(--text-meta); color: var(--text-muted); }

  /* The guide to set up, ticked by default. */
  .guide-pick { display: grid; grid-template-columns: 22px minmax(0, 1fr); gap: 10px; align-items: start; padding: 14px 16px; border-radius: var(--radius-md); outline: 1px solid var(--tint-active); outline-offset: -1px; cursor: pointer; }
  .guide-pick input { width: 18px; height: 18px; margin: 2px 0 0; accent-color: var(--text-primary); cursor: pointer; }
  .guide-pick b { display: flex; gap: 6px; align-items: center; font-size: 14px; font-weight: var(--weight-medium); }
  .explain { display: block; margin: 4px 0 0; max-width: 80ch; font-size: var(--text-small); line-height: 1.55; color: var(--text-secondary); }
  .foot { display: flex; align-items: center; gap: 12px; margin-top: 22px; }
  .foot .meta { flex: 1; }

  /* The table in short. */
  .facts { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; margin: 18px 0 14px; }
  .fact { display: flex; flex-direction: column; gap: 3px; padding: 12px 14px; border-radius: var(--radius-md); background: var(--surface-sub); min-width: 0; }
  .fact .meta { display: flex; gap: 6px; align-items: center; }
  .fact b { font-size: 20px; font-weight: var(--weight-medium); }
  .fact b.names { font-size: 16px; line-height: 1.35; padding-top: 3px; overflow-wrap: anywhere; }
  .fact p { margin: 0; font-size: var(--text-small); line-height: 1.45; color: var(--text-secondary); }
  .label { margin: 18px 0 6px; font-size: var(--text-meta); color: var(--text-muted); }
  .block { display: block; }
  .keys { margin: 0 0 8px; padding: 0; list-style: none; border-top: 1px solid var(--tint-active); }
  .keys li { display: grid; grid-template-columns: 16px 18px 180px minmax(0, 1fr); gap: 8px; align-items: baseline; padding: 9px 2px; border-bottom: 1px solid var(--tint-active); font-size: var(--text-small); }
  .keys li > :global(.icon) { font-size: 12px; color: var(--text-primary); }
  .kind { display: inline-flex; color: var(--text-muted); }
  .name { min-width: 0; }
  .name .mono { display: block; font-weight: var(--weight-medium); overflow: hidden; text-overflow: ellipsis; }
  .name small { display: block; font-size: var(--text-meta); color: var(--text-muted); }
  .what { color: var(--text-secondary); line-height: 1.45; }
  .what.none { color: var(--text-muted); }
  .more a { color: inherit; }

  /* The invitation to start on the first EDA-Probe. */
  .first { display: grid; grid-template-columns: 150px minmax(0, 1fr) auto; gap: 18px; align-items: center; margin-top: 22px; padding: 16px 18px; border-radius: var(--radius-lg);
    background: var(--surface-solid); outline: 1.5px solid var(--text-secondary); outline-offset: -1.5px; }
  .first.none { grid-template-columns: minmax(0, 1fr) auto; }
  .first.none p { margin: 0; font-size: var(--text-small); color: var(--text-secondary); line-height: 1.5; }
  .draw { padding: 8px; border-radius: var(--radius-md); background: var(--surface-sub); }
  .draw :global(svg) { display: block; width: 100%; height: auto; }
  .invite .meta { display: block; margin-bottom: 2px; }
  .invite b { font-size: 16px; font-weight: var(--weight-medium); }
  .invite p { margin: 4px 0 0; font-size: var(--text-small); color: var(--text-secondary); line-height: 1.5; }
  .actions { display: flex; flex-direction: column; gap: 8px; align-items: flex-end; }
  .pass { padding: 0; border: 0; background: none; font: inherit; font-size: var(--text-meta); color: var(--text-secondary); text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
  .pass:hover { color: var(--text-primary); }

  @media (max-width: 1100px) {
    .domains { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    .facts { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .first { grid-template-columns: 120px minmax(0, 1fr); }
    .first .actions { grid-column: 1 / -1; flex-direction: row; align-items: center; }
  }
  @media (max-width: 720px) {
    .domains { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .keys li { grid-template-columns: 16px 18px minmax(0, 1fr); }
    .keys .what { grid-column: 3; }
    .first { grid-template-columns: minmax(0, 1fr); }
    .draw { max-width: 180px; }
  }
</style>
