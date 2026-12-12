<script lang="ts">
  import RunButton from '@datahub/ui/components/RunButton.svelte';
  import SqlEditor from '@datahub/ui/components/SqlEditor.svelte';
  import { NO_PASSWORD_MANAGER } from '@datahub/ui/foundations/fields.js';
  import Icon from '@datahub/ui/foundations/Icon.svelte';
  import { t } from '@datahub/ui/foundations/texts.svelte.js';
  import KindIcon from '@datahub/ui/marks/KindIcon.svelte';
  import MaturityIcon from '@datahub/ui/marks/MaturityIcon.svelte';
  import Button from '@datahub/ui/primitives/Button.svelte';
  import Gauge from '@datahub/ui/primitives/Gauge.svelte';
  import type { Collection } from '../lib/catalogue.js';
  import type { Problem, Warning } from '../lib/query.js';
  import type { QueryPart } from '../lib/queryPart.svelte.js';
  import { resourcePath } from '../lib/routes.js';
  import FieldExplain from './FieldExplain.svelte';
  import OutsideTableWindow from './OutsideTableWindow.svelte';
  import ParameterWindow from './ParameterWindow.svelte';
  import QueryParameters from './QueryParameters.svelte';
  import ResourceSummaryWindow, { type SummaryData } from './ResourceSummaryWindow.svelte';
  import SourceLine from './SourceLine.svelte';
  import SourcePick from './SourcePick.svelte';
  import type { At, Suggestion } from '@datahub/ui/components/SqlEditor.svelte';
  import { fieldLines, filtersOf, formSaid, isPersonalField, loweringOf, personalSaid, seenNow, withRows } from '../lib/sources.js';

  /**
   * The query of the query and its result (DEC-UX-421), as the Query page and the query sheet both show it: on top of
   * its frame "Reads only" and its Resources; the SQL in an editor that takes the height that is left, with its
   * Parameters to its right, or under it (DEC-UX-147), each box folding; at the foot of the frame, staying in view, the
   * Pre-flight and Run, or above 1 GB a Request to the Data Team (DEC-UX-116). The windows that Info and its Parameters
   * open hang on it. Another set of Resources starts a new query, which the Query page offers (`sets`); the query sheet
   * does not, as what belongs to the query as a thing stays on the Query page.
   */
  let {
    part,
    nonce,
    collections,
    layout = 'horizontal',
    sets = false,
    summaryOf,
    finds = false,
    hidden = false,
    onfold,
  }: {
    part: QueryPart;
    /** The nonce of the page, for the styles of the editor. */
    nonce: string | undefined;
    collections: readonly Collection[] | undefined;
    /** Its Parameters to the right of the editor, or under it, as next to the result or in the query sheet (DEC-UX-147). */
    layout?: 'horizontal' | 'sideBySide';
    /** Whether another set of Resources can start a new query from here: × on a Resource, +, and the Resources the editor suggests. */
    sets?: boolean;
    /** The Summary of a Resource, for Info on its name in the SQL (DEC-UX-372). */
    summaryOf?: (id: string) => Promise<SummaryData>;
    /** For a power user, with `queries.outside`: find a table Data Hub knows (FR-SR-58). */
    finds?: boolean;
    /** Folded away by the Query page, which shows a slim bar in its place; it stays, so that its SQL keeps its state (DEC-UX-430). */
    hidden?: boolean;
    /** On the Query page: the « at the end of the line of its Resources folds the whole query away (DEC-UX-429). */
    onfold?: () => void;
  } = $props();

  const query = $derived(part.query);
  let parametersOpen = $state(true);
  // Under the editor, the Parameters start folded to their line of chips, so the editor keeps the room (DEC-UX-147).
  $effect.pre(() => {
    parametersOpen = layout !== 'sideBySide';
  });
  const collectionName = (collectionId: string | null) => collections?.find((collection) => collection.id === collectionId)?.name ?? '';
  /** What the editor suggests after `from`: other Resources only where they can start a new query. */
  const tables = $derived(sets ? part.tables : part.tables.filter((table) => !table.other));

  /**
   * Its Resources as special lines at the top of the SQL (DEC-UX-443), once it reads them through Source CTEs: "Reads
   * only" goes, and Fold the query moves into the row of the title, which the Query page shows.
   */
  const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
  const lined = $derived(part.sources !== null && !part.preview);
  const changeable = $derived(part.editable && !part.preview);
  /** A power user, with `queries.outside`: Add a Resource opens a list with Find a table and the tables outside Data Hub (DEC-UX-454). */
  const outsiders = $derived(finds && query?.kind === 'query');
  /** Where Data Hub knows a table outside it from: its layer and dbt project, or not in dbt for one only BigQuery knows. */
  function whereKnown(table: { layer: string | null; projectName?: string | null }): string {
    if (table.layer && table.projectName) return t('query.add.outside.dbt', { layer: table.layer, project: table.projectName });
    if (table.layer) return t('query.add.outside.layer', { layer: table.layer });
    if (table.projectName) return t('query.add.outside.project', { project: table.projectName });
    return t('query.known.notInDbt');
  }

  /** The details of a field on a hover in the lines, as Info shows them in the SQL (DEC-UX-450). */
  function explainField(resourceId: string, field: string | null, at?: At): void {
    if (field === null || !at) {
      part.fieldExplained = null;
      return;
    }
    const resource = query?.resources.find((one) => one.id === resourceId);
    const name = resource?.displayName ?? '';
    const known = part.suggestions.filter((one) => one.name === field && one.resource === name);
    const type = part.sourceFacts[resourceId]?.fields.find((one) => one.name === field)?.type ?? null;
    const fields: Suggestion[] = known.length > 0 ? known : [{ name: field, type, resource: name, role: null, description: '', businessDescription: '' }];
    part.fieldExplained = { fields, at };
  }

  /** For a personal field, its Classification and the form the User gets, and through which Clearance (DEC-UX-450). */
  const personalOf = (field: string) =>
    (part.sources ?? []).flatMap((ask) => {
      const facts = part.sourceFacts[ask.resource];
      if (!facts || ask.totals || !isPersonalField(facts, field)) return [];
      return fieldLines(seenNow(ask, facts, part.parameters).ask, facts).filter((one) => one.field === field);
    });
</script>

{#snippet personal()}
  {@const field = part.fieldExplained?.fields[0]?.name ?? ''}
  {#each personalOf(field).slice(0, 1) as one (one.field)}
    <span class="personal"
      ><Icon name="fingerprint-simple" />{one.gets.by
        ? t('query.source.field.personal.by', { what: capital(personalSaid(one.classification)), form: formSaid(one.gets.form), by: one.gets.by })
        : t('query.source.field.personal', { what: capital(personalSaid(one.classification)), form: formSaid(one.gets.form) })}</span
    >
  {/each}
{/snippet}

{#if query}
  <section class="frame card" class:side={layout === 'sideBySide'} {hidden} aria-label={query.name}>
    {#if !lined}
    <!-- With the lines of its Resources, no row of its own stands above them: its Lenses are in the row of the title,
         Find a table and the tables outside Data Hub under Add a Resource (DEC-UX-454). -->
    <div class="scope">
      <span class="label">{t('query.readsOnly')}</span>
      <span class="chips">
        {#each query.resources as resource (resource.id)}
          <span class="chip" class:gone={!resource.visible}>
            {#if resource.visible && summaryOf}
              <!-- A click opens its Summary over the query, as Info on its name does; "Open the Resource" is in it (DEC-UX-259). -->
              <button type="button" class="open" title={t('query.chip.summary')} onclick={() => part.openTable({ id: resource.id, name: resource.displayName, fullName: resource.fullName ?? resource.key })}>
                <KindIcon kind="resource" />{resource.displayName}{#if collectionName(resource.collectionId)}<span class="meta">· {collectionName(resource.collectionId)}</span>{/if}
                <MaturityIcon level={resource.level} small />
              </button>
            {:else if resource.visible}
              <a href={resourcePath(resource.id)}>
                <KindIcon kind="resource" />{resource.displayName}{#if collectionName(resource.collectionId)}<span class="meta">· {collectionName(resource.collectionId)}</span>{/if}
                <MaturityIcon level={resource.level} small />
              </a>
            {:else}
              <span title={t('query.problem.notVisible', { name: resource.displayName })}><Icon name="lock-simple" />{resource.displayName}</span>
            {/if}
            {#if sets && part.editable && !part.preview && query.resources.length > 1}
              <button type="button" class="x" aria-label={t('query.remove', { name: resource.displayName })} onclick={() => (part.newSet = { mode: 'remove', resource: resource.id })}><Icon name="x" /></button>
            {/if}
          </span>
        {/each}
        {#each part.known as table (table.key)}
          <!-- A table outside Data Hub: quiet, dashed, without Level, Owner or Publication (DEC-UX-220). -->
          <!-- Only its name; its layer and that it is no Resource on a hover (DEC-UX-243). -->
          <!-- A click opens its window, as Info on its name does (DEC-UX-259). -->
          <!-- A table only BigQuery knows: the same chip, a database for the cube of a dbt model (DEC-UX-368). -->
          <button
            type="button"
            class="chip known"
            title={table.layer === null ? t('query.known.bigquery') : t('query.known.title', { layer: table.layer })}
            onclick={() => part.openTable({ id: table.key, name: table.name, fullName: table.fullName, outside: true })}><Icon name={table.layer === null ? 'database' : 'cube'} /><span class="mono">{table.name}</span></button
          >
        {/each}
        {#each part.outside as table (table.name)}
          <span class="chip outside">
            <Icon name="warning-fill" />{t('query.problem.outside', { name: table.name })}
            {#if sets && table.resource && part.editable}
              {@const add = table.resource}
              <button type="button" class="text-link" onclick={() => (part.newSet = { mode: 'add', resource: add })}>{t('query.startWith')}</button>
            {/if}
          </span>
        {/each}
      </span>
      <!-- On one line: the chips scroll sideways, these stay in view, as icons with their name on a hover (DEC-UX-249). -->
      {#if sets && part.editable && !part.preview && query.resources.length < 10}
        <button type="button" class="add" aria-label={t('query.resources.add')} title={t('query.resources.add')} onclick={() => (part.newSet = { mode: 'add', resource: null })}><Icon name="plus" /></button>
      {/if}
      {#if sets && part.editable && !part.preview && query.kind === 'query' && finds}
        <!-- A power user also finds tables Data Hub knows outside its Resources (DEC-UX-224). -->
        <button type="button" class="add" aria-label={t('find.button')} title={`${t('find.button')}\n${t('find.button.hint')}`} onclick={() => (part.finding = true)}><Icon name="magnifying-glass" /></button>
      {/if}
      {#if onfold}
        <!-- At its top right, as the panel has its own: the query folds to a slim bar and the result takes the room (DEC-UX-430). -->
        <button type="button" class="fold" aria-label={t('query.pane.fold')} title={t('query.pane.fold.hint')} onclick={onfold}><Icon name={layout === 'sideBySide' ? 'caret-double-left' : 'caret-double-up'} /></button>
      {/if}
    </div>
    {/if}

    <!-- The editor takes the height that is left; its Parameters stand to its right, or under it (DEC-UX-147). -->
    <div class="body">
      <!-- No head: the SQL is always open, and only gets smaller while the Parameters are open (DEC-UX-431). Fold all and
           Format the SQL are in the quick window (DEC-UX-248). -->
      <div class="box editor-box">
        <div class="sql" class:lined>
          {#if lined && part.sources}
            <!-- The special lines of its Resources, part of the editor: they scroll away with the query (DEC-UX-443). -->
            <div class="lines" role="group" aria-label={t('query.sources')}>
              {#each part.sources as ask (ask.name)}
                {@const resource = query.resources.find((one) => one.id === ask.resource)}
                <SourceLine
                  {ask}
                  {resource}
                  parameters={part.parameters}
                  source={part.sourceFacts[ask.resource]}
                  collection={collectionName(resource?.visible ? resource.collectionId : null)}
                  open={part.unfolded[ask.name] ?? false}
                  editable={changeable}
                  removable={sets && changeable && query.resources.length > 1}
                  lowered={(field) => part.lowered[`${ask.name}.${field}`]}
                  failed={part.sourcesFailed}
                  ontoggle={() => (part.unfolded = { ...part.unfolded, [ask.name]: !(part.unfolded[ask.name] ?? false) })}
                  onremove={() => (part.newSet = { mode: 'remove', resource: ask.resource })}
                  onform={(field, form) => void part.lower(ask.name, field, form)}
                  onfields={(fields) => void part.chooseFields(ask.name, fields)}
                  onrows={(rows) => void part.changeSources(withRows(part.sources ?? [], ask.name, rows))}
                  onchange={(next) => void part.changeSources((part.sources ?? []).map((one) => (one.name === ask.name ? next : one)))}
                  onexplain={(field, at) => explainField(ask.resource, field, at)}
                />
              {/each}
              {#if sets && changeable && outsiders}
                <!-- For a power user, Add a Resource opens a list: A Resource, Find a table, and the tables outside Data
                     Hub the query reads, each a click from what dbt and BigQuery know of it (DEC-UX-454, OP-UX-182). -->
                <div class="add-line">
                  <span></span><span></span>
                  <SourcePick kind="add" label={t('query.add.of')} width={380}>
                    {#snippet trigger()}<Icon name="plus" />{t('query.source.add')}<span class="caret"><Icon name="caret-down" /></span>{/snippet}
                    {#snippet children(close)}
                      {@const full = query.resources.length >= 10}
                      <p class="add-head">{t('query.add.head')}</p>
                      <button
                        type="button"
                        role="menuitem"
                        class="add-item"
                        class:off={full}
                        tabindex="-1"
                        aria-disabled={full}
                        title={full ? t('query.add.full') : undefined}
                        onclick={() => {
                          if (full) return;
                          close(false);
                          part.newSet = { mode: 'add', resource: null };
                        }}><Icon name="table" /><span>{t('query.add.resource')}</span><span class="add-hint">{full ? t('query.add.full') : t('query.add.resource.hint')}</span></button
                      >
                      <button
                        type="button"
                        role="menuitem"
                        class="add-item"
                        tabindex="-1"
                        onclick={() => {
                          close(false);
                          part.finding = true;
                        }}><Icon name="magnifying-glass" /><span>{t('query.add.find')}</span><span class="add-hint">{t('query.add.find.hint')}</span></button
                      >
                      {#if part.known.length > 0}
                        <p class="add-head sub">{t('query.add.outside')}</p>
                        {#each part.known as table (table.key)}
                          <button
                            type="button"
                            role="menuitem"
                            class="add-item"
                            tabindex="-1"
                            title={t('query.add.outside.open', { name: table.name })}
                            onclick={() => {
                              close(false);
                              part.openTable({ id: table.key, name: table.name, fullName: table.fullName, outside: true });
                            }}><span class="known mono">{table.name}</span><span class="add-hint">{whereKnown(table)}</span></button
                          >
                        {/each}
                      {/if}
                      <p class="add-note">{t('query.add.note')}</p>
                    {/snippet}
                  </SourcePick>
                </div>
              {:else if sets && changeable && query.resources.length < 10}
                <!-- Without queries.outside, A Resource is the only choice: the sheet opens at once (OP-UX-182). -->
                <div class="add-line">
                  <span></span><span></span>
                  <button type="button" class="add-resource" onclick={() => (part.newSet = { mode: 'add', resource: null })}><Icon name="plus" />{t('query.source.add')}</button>
                </div>
              {/if}
            </div>
          {/if}
          {#if part.preview}
            {#key part.preview.run.number}
              <SqlEditor value={part.preview.run.sql} suggestions={part.suggestions} label={t('history.run', { number: part.preview.run.number })} readonly {nonce} />
            {/key}
          {:else}
            <SqlEditor
              bind:this={part.editor}
              bind:value={part.sql}
              suggestions={part.suggestions}
              parameters={part.parameterSuggestions}
              {tables}
              outsideFields={part.outsideFields}
              onnewtable={sets && part.editable && query.resources.length < 10 ? () => (part.newSet = { mode: 'add', resource: null }) : undefined}
              onothertable={sets ? (table) => (part.newSet = { mode: 'add', resource: table.id }) : undefined}
              marks={part.marks}
              onmark={(mark) => {
                const entry = part.missing.find((candidate) => part.sql.slice(mark.from, mark.to) === `@${candidate.name}`);
                if (entry) part.openParameter(null, entry);
              }}
              onrun={part.runFromKeys}
              onexplain={(what) => part.explain(what, summaryOf !== undefined)}
              oncursor={(word) => (part.atCursor = word)}
              label={t('query.sql', { name: query.name })}
              readonly={!part.editable}
              {nonce}
            />
          {/if}
        </div>
      </div>

      <div class="params">
        <QueryParameters
          parameters={part.shownParameters}
          sql={part.shownSql}
          unused={part.preview ? [] : (part.current?.unused ?? [])}
          missing={part.preview ? [] : part.missing}
          filters={part.preview ? {} : filtersOf(part.sources ?? [], part.shownParameters)}
          bind:open={parametersOpen}
          readonly={!part.editable || !!part.preview}
          onedit={(name) => part.openParameter(part.shownParameters.find((parameter) => parameter.name === name) ?? null)}
          ondefine={(entry) => part.openParameter(null, entry)}
          onadd={() => part.openParameter(null)}
        />
      </div>
    </div>

    {#if part.editable && !part.preview}
      {@const current = part.current}
      {@const flight = part.flight}
      {@const fault = part.fault}
      <div class="run-bar" bind:this={part.runBar}>
        {#snippet fixOf(note: Problem | Warning)}
          {#if (note.kind === 'filterRequired' || note.kind === 'noPartitionFilter') && note.fix}
            {@const fix = note.fix}
            <button type="button" class="text-link" onclick={() => part.write(fix)}>{t('query.addFilter')}</button>
          {:else if note.kind === 'clearance' && note.reason === 'field' && note.field}
            {@const lowering = loweringOf(note, note.field)}
            {#if lowering}
              <button type="button" class="text-link" onclick={() => void part.lower(lowering.source, lowering.field, lowering.form)}>{t('query.lower', { form: formSaid(lowering.form) })}</button>
            {/if}
          {:else if note.kind === 'undefinedParameter'}
            {@const entry = part.missing.find((candidate) => candidate.name === note.name)}
            {#if entry}<button type="button" class="text-link" onclick={() => part.openParameter(null, entry)}>{t('query.defineIt')}</button>{/if}
          {:else if note.kind === 'outside' && sets && part.editable}
            <!-- A table that is no Resource of this query, but one the User may see: a new query starts with it. -->
            {@const add = part.outside.find((one) => one.name === note.name)?.resource}
            {#if add}<button type="button" class="text-link" onclick={() => (part.newSet = { mode: 'add', resource: add })}>{t('query.startWith')}</button>{/if}
          {:else if note.kind === 'notChosen'}
            <!-- A field the SQL reads that the line of its Resource does not choose: in one click, then BigQuery's words (FR-SR-86, DEC-UX-447). -->
            {#if part.addable(note.source, note.field)}
              <button type="button" class="text-link" onclick={() => void part.addToLine(note.source, note.field)}>{t('query.addToLine')}</button>
            {/if}
            <span class="bq" title={note.line === null ? undefined : t('query.bigquerySays', { line: note.line })}>{note.message}</span>
          {/if}
        {/snippet}
        <!-- One line of a fixed height: the Pre-flight, or what stops the query; the one fades out a
             little quicker than the other fades in, so the query never changes height (DEC-UX-154). -->
        <div class="status" class:stale={!current} aria-busy={part.checking} aria-live="polite">
          <span class="layer flight" class:shown={!part.failing} aria-hidden={part.failing} inert={part.failing}>
            <span class="meta">Pre-flight</span>
            {#if part.checkFailed && !current}
              <!-- What was written could not be checked: no gauge of before, and Run checks again (DEC-UX-280). -->
              <span class="meta">{t('query.checkFailed')}</span>
            {:else if flight?.bytes !== null && flight?.bytes !== undefined}
              <Gauge bytes={flight.bytes} approve={flight.thresholds.approve} request={flight.thresholds.request} />
              <span class="meta reads"
                >{[
                  flight.partitions !== null ? t('query.partitions', { count: flight.partitions }) : t('query.reads', { bytes: part.bytes(flight.bytes) }),
                  part.partitioned.length === 1 && part.partitioned[0]?.partition ? t('query.through', { column: part.partitioned[0].partition.field }) : '',
                ]
                  .filter(Boolean)
                  .join(' ')}</span
              >
              {#if flight.thresholds.above === 'approve' && flight.bytes > flight.thresholds.request}
                <!-- No limit for who approves any run (DEC-PL-12), but a warning above the second threshold -->
                <span class="warning large-run" title={t('query.large', { request: part.bytes(flight.thresholds.request) })}
                  ><Icon name="warning-fill" /><span class="said">{t('query.large', { request: part.bytes(flight.thresholds.request) })}</span></span
                >
              {/if}
              {#each flight.warnings.slice(0, 1) as warning, index (index)}
                <span class="warning" title={part.said(warning)}><Icon name="warning-fill" /><span class="said">{part.said(warning)}</span>{@render fixOf(warning)}</span>
              {/each}
            {:else if part.empty}
              <span class="meta">{t('query.empty.run')}</span>
            {:else}
              <span class="meta">{t(part.checking ? 'query.checking' : 'query.notChecked')}</span>
            {/if}
          </span>
          <span class="layer fault" class:shown={part.failing} aria-hidden={!part.failing} inert={!part.failing}>
            {#if fault[0]}
              {@const first = fault[0]}
              <Icon name="warning-fill" />
              <span class="said" title={fault.map((one) => part.said(one)).join('\n')}>{part.said(first)}</span>
              {@render fixOf(first)}
              {#if fault.length > 1}<span class="more" title={fault.slice(1).map((one) => part.said(one)).join('\n')}>+{fault.length - 1}</span>{/if}
            {/if}
          </span>
        </div>
        {#if current?.range === 'request' && query.request?.state === 'waiting'}
          <span class="waiting"><Icon name="hourglass-medium-fill" />{t('query.request.waiting', { time: part.since(query.request.sentAt) })}</span>
        {:else if current?.range === 'request' && !current.problems.some((problem) => problem.kind === 'tooLarge') && query.request?.state !== 'accepted'}
          <RunButton
            bytes={current.bytes}
            approve
            icon="paper-plane-tilt"
            label={t('query.request.send')}
            disabled={!current.runnable || part.checking}
            title={!current.runnable ? t('query.cannotRun') : undefined}
            open={part.requestOpen}
            onclick={() => (part.requestOpen = !part.requestOpen)}
          >
            {#snippet popout()}
              <span class="request">
                <span><b>{t('query.request.large')}</b> {t('query.request.why', { request: part.bytes(part.current?.thresholds.request ?? 0) })}</span>
                <label class="word"
                  ><span>{t('query.request.word')}</span><textarea {...NO_PASSWORD_MANAGER} bind:this={part.requestField} rows="2" maxlength="500" bind:value={part.requestText}></textarea></label
                >
                <Button wide disabled={part.sending} onclick={part.send}><Icon name="paper-plane-tilt" />{t('query.request.sendIt')}</Button>
                <span class="after" class:failed={part.requestFailed} role={part.requestFailed ? 'alert' : undefined}>{t(part.requestFailed ? 'query.request.failed' : 'query.request.after')}</span>
              </span>
            {/snippet}
          </RunButton>
        {:else}
          <!-- What the run reads, on rest over Run: given only once the Pre-flight knows it; else the pop-out showed empty (DEC-UX-280). -->
          {#snippet explainRun()}
            {@const now = part.current}
            {#if now && now.bytes !== null}
              {@const words = { bytes: part.bytes(now.bytes), approve: part.bytes(now.thresholds.approve), request: part.bytes(now.thresholds.request) }}
              {@const own = now.thresholds.above === 'approve'}
              {#if own && now.range === 'approve' && now.bytes > now.thresholds.request}
                <!-- Without a limit, with a warning: above the second threshold the User approves it themselves (DEC-PL-12) -->
                <b>{t('query.explain.large', words)}</b>
              {:else}
                <b
                  >{now.range === 'request'
                    ? t('query.explain.accepted', words)
                    : now.range === 'approve'
                      ? t(own ? 'query.explain.approve.own' : 'query.explain.approve', words)
                      : t(own ? 'query.explain.free.own' : 'query.explain.free', words)}</b
                >
              {/if}
              {t('query.explain.atMost')}
              {#if part.partitioned.length > 0}
                {t('query.explain.less', { columns: part.partitioned.map((resource) => resource.partition?.field).join(', ') })}
              {/if}
            {/if}
          {/snippet}
          <RunButton
            bytes={current?.bytes ?? null}
            approve={current?.range === 'approve' || current?.range === 'request'}
            disabled={(current !== null && !current.runnable) || part.broken !== null || part.empty}
            busy={part.running}
            title={part.empty ? t('query.empty.run') : part.broken !== null ? t('query.broken.run') : current && !current.runnable ? t('query.cannotRun') : undefined}
            onclick={part.start}
            explain={current && current.bytes !== null ? explainRun : undefined}
          />
        {/if}
      </div>
    {/if}
  </section>

  {#if part.summaryWindow && summaryOf}
    {#key part.summaryWindow.id}
      <ResourceSummaryWindow table={part.summaryWindow} load={summaryOf} onclose={() => (part.summaryWindow = null)} />
    {/key}
  {/if}
  {#if part.outsideWindow}
    {#key part.outsideWindow.id}
      <OutsideTableWindow table={part.outsideWindow} load={part.outsideTable} onclose={() => (part.outsideWindow = null)} />
    {/key}
  {/if}
  {#if part.fieldExplained}
    <FieldExplain
      fields={part.fieldExplained.fields}
      at={part.fieldExplained.at}
      onclose={() => (part.fieldExplained = null)}
      more={personalOf(part.fieldExplained.fields[0]?.name ?? '').length > 0 ? personal : undefined}
    />
  {/if}

  {#if part.parameterWindow}
    {#key part.parameterWindow.key}
      <ParameterWindow
        queryName={query.name}
        parameter={part.parameterWindow.parameter}
        defines={part.parameterWindow.defines}
        others={part.parameters}
        sql={part.shownSql}
        readonly={!part.editable || !!part.preview}
        onsave={part.saveParameter}
        onremove={part.removeParameter}
        onclose={() => (part.parameterWindow = null)}
      />
    {/key}
  {/if}
{/if}

<style>
  .frame { min-height: 0; overflow: auto; border-radius: var(--radius-xl); padding: 14px 14px 0; display: flex; flex-direction: column; gap: 10px; }
  /* The editor takes the height that is left, scrolling in itself; its Parameters stand to its right, or, next to
     the result, under it (DEC-UX-147). */
  .body { flex: 1 1 auto; min-height: 140px; display: grid; grid-template-columns: minmax(0, 1fr) minmax(250px, 32%); gap: 10px; align-items: stretch; }
  .side .body { display: flex; flex-direction: column; }
  .editor-box { min-height: 0; display: flex; flex-direction: column; }
  .side .editor-box { flex: 1 1 auto; }
  .sql { flex: 1 1 auto; min-height: 80px; display: flex; flex-direction: column; }
  .sql > :global(.editor) { flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; }
  .sql > :global(.editor .cm-editor) { flex: 1 1 auto; min-height: 0; }
  /* With the lines of its Resources, the lines and the SQL scroll as one: the lines scroll away with the query (DEC-UX-443). */
  .sql.lined { display: block; flex: 1 1 0; overflow: auto; }
  .sql.lined > :global(.editor) { display: block; }
  .sql.lined > :global(.editor .cm-editor) { min-height: 60px; }
  .lines { display: flex; flex-direction: column; gap: 6px; margin-bottom: 8px; }
  .add-line { display: grid; grid-template-columns: 35px 22px minmax(0, 1fr); }
  .add-resource { all: unset; justify-self: start; display: inline-flex; align-items: center; gap: 6px; margin: 1px 0 1px 12px; padding: 2px 8px; border-radius: var(--radius-pill);
    font-size: var(--text-meta); color: var(--text-muted); cursor: pointer; }
  .add-resource:hover { color: var(--text-primary); background: var(--tint-hover); }
  .add-resource:focus-visible { outline: 2px solid var(--text-secondary); }
  /* The list under Add a Resource, for a power user (DEC-UX-454) */
  .add-head { margin: 0; padding: 8px 8px 6px; font-size: var(--text-meta); color: var(--text-muted); }
  .add-head.sub { padding-top: 10px; }
  .add-item { all: unset; box-sizing: border-box; display: flex; align-items: center; gap: 8px; width: 100%; padding: 7px 8px; border-radius: var(--radius-sm); font-size: var(--text-small);
    color: var(--text-primary); cursor: pointer; }
  .add-item:hover:not(.off), .add-item:focus-visible { background: var(--tint-hover); }
  .add-item:focus-visible { outline: 2px solid var(--text-secondary); outline-offset: -2px; }
  .add-item.off { color: var(--text-muted); cursor: not-allowed; }
  .add-item > :global(.icon) { color: var(--text-secondary); font-size: 13px; }
  .add-hint { margin-left: auto; padding-left: 14px; font-size: var(--text-meta); color: var(--text-muted); text-align: right; }
  .known { display: inline-block; padding: 1px 9px; border-radius: var(--radius-pill); outline: 1.5px dashed var(--text-muted); outline-offset: -1.5px; font-size: var(--text-meta);
    color: var(--text-secondary); }
  .add-note { margin: 4px 0 0; padding: 8px 8px 4px; border-top: 1px solid var(--tint-hover); font-size: var(--text-meta); line-height: 1.5; color: var(--text-secondary); }
  .personal { display: flex; align-items: flex-start; gap: 6px; color: var(--text-secondary); }
  .params { min-height: 0; overflow: auto; }
  .side .params { flex: none; max-height: 40%; }
  .scope { display: flex; align-items: center; gap: 8px; padding: 2px 2px 0; }
  .scope > .label { flex: none; line-height: 26px; margin: 0; }
  /* One line: what does not fit scrolls sideways (DEC-UX-249). */
  .chips { flex: 0 1 auto; min-width: 0; display: flex; align-items: center; gap: 6px; overflow-x: auto; scrollbar-width: thin; }
  .chips > * { flex: none; }
  .scope > .fold { flex: none; margin-left: auto; width: 28px; height: 28px; border: 0; border-radius: 50%; background: none; color: var(--text-muted); display: inline-flex; align-items: center; justify-content: center; font-size: 14px; cursor: pointer; }
  .scope > .fold:hover { background: var(--tint-active); color: var(--text-primary); }
  .scope > .fold:focus-visible { outline: 2px solid var(--text-secondary); }
  .frame[hidden] { display: none; }
  .chip { display: inline-flex; align-items: center; gap: 5px; white-space: nowrap; font-size: var(--text-meta); color: var(--text-primary); background: var(--surface-sub); padding: 4px 6px 4px 10px; border-radius: var(--radius-pill); }
  .chip > a, .chip > span, .chip > .open { display: inline-flex; align-items: center; gap: 5px; color: inherit; text-decoration: none; padding-right: 4px; }
  .chip > .open { font: inherit; border: 0; background: none; padding: 0 4px 0 0; cursor: pointer; }
  button.chip { font: inherit; border: 0; padding: 4px 10px; cursor: pointer; }
  .chip:hover { background: var(--tint-active); }
  .chip .meta { white-space: nowrap; }
  .chip.gone { color: var(--text-muted); }
  .chip.known { color: var(--text-secondary); background: transparent; outline: 1.5px dashed var(--text-muted); outline-offset: -1.5px; padding-right: 10px; }
  .chip.known:hover { background: transparent; }
  .chip.outside { color: var(--signal-warn); background: color-mix(in srgb, var(--signal-warn) 12%, var(--surface-solid)); padding-right: 10px; }
  .chip.outside .text-link { color: var(--signal-warn); font-weight: var(--weight-medium); }
  .x { width: 20px; height: 20px; border: 0; border-radius: 50%; background: none; color: var(--text-muted); display: inline-flex; align-items: center; justify-content: center; cursor: pointer; font-size: 11px; }
  .x:hover { background: var(--tint-active); color: var(--text-primary); }
  .add { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 28px; height: 28px; box-sizing: border-box; font-size: 13px; color: var(--text-secondary); background: none; border: 1px dashed var(--tint-active); border-radius: 50%; cursor: pointer; }
  .add:focus-visible { outline: 2px solid var(--text-secondary); outline-offset: 2px; }
  .add:hover { color: var(--text-primary); }
  /* No head: the SQL is always open (DEC-UX-431). */
  .box { border-radius: var(--radius-lg); background: var(--surface-sub); padding: 14px; }
  .run-bar { position: sticky; bottom: 0; z-index: 4; display: flex; align-items: center; gap: 12px; flex-wrap: nowrap; margin: 2px -14px 0; padding: 12px 14px;
    border-top: 1px solid var(--tint-hover); border-radius: 0 0 var(--radius-xl) var(--radius-xl); background: var(--card); }
  .frame:not(:has(.run-bar)) { padding-bottom: 14px; }
  /* The line at the foot: a fixed height, the Pre-flight and what stops the query in one place,
     cross-fading, the old one a little quicker; while what is written is checked again, softer (DEC-UX-154). */
  .status { flex: 1 1 auto; min-width: 0; height: 48px; display: grid; align-items: center; }
  .layer { grid-area: 1 / 1; min-width: 0; display: flex; align-items: center; flex-wrap: wrap; gap: 2px 10px; overflow: hidden; max-height: 48px;
    opacity: 0; transition: opacity var(--motion-status-out); }
  .layer.shown { opacity: 1; transition: opacity var(--motion-status-in); }
  .status.stale .layer.shown { opacity: .6; }
  .reads { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
  .warning { flex: 1 1 100%; min-width: 0; display: flex; align-items: center; gap: 6px; font-size: var(--text-meta); color: var(--signal-warn); white-space: nowrap; }
  .warning .said { overflow: hidden; text-overflow: ellipsis; min-width: 0; }
  .warning .text-link, .fault .text-link { color: var(--signal-warn); font-weight: var(--weight-medium); flex: none; }
  .fault { flex-wrap: nowrap; gap: 6px; font-size: var(--text-small); color: var(--signal-warn); }
  .fault .said { min-width: 0; line-height: 1.4; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; overflow-wrap: anywhere; }
  .fault .more { flex: none; font-size: var(--text-meta); color: var(--text-muted); }
  .fault .bq { min-width: 0; margin-left: 6px; font: 11.5px var(--font-mono); color: var(--text-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .text-link { all: unset; cursor: pointer; text-decoration: underline; text-underline-offset: 3px; }
  .text-link:focus-visible { outline: 2px solid var(--text-secondary); }
  .waiting { display: inline-flex; align-items: center; gap: 6px; font-size: var(--text-small); color: var(--text-secondary); }
  .request { display: flex; flex-direction: column; gap: 10px; }
  .word { display: flex; flex-direction: column; gap: 4px; font-size: var(--text-meta); color: var(--text-muted); }
  .word textarea { box-sizing: border-box; width: 100%; resize: vertical; font: var(--text-small) var(--font-family); color: var(--text-primary); background: var(--surface-sub); border: 0; border-radius: var(--radius-field); padding: 7px 9px; }
  .word textarea:focus-visible { outline: 2px solid var(--text-secondary); }
  .after { font-size: var(--text-meta); color: var(--text-muted); }
  .after.failed { color: var(--signal-urgent); }
</style>
