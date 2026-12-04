<script lang="ts">
  import {
    DISGUISED_DEFAULTS,
    PROBES,
    SEGMENT_LIMITS,
    anyValueOf,
    isSegmentSubject,
    ruleKindOf,
    segmentSubject,
    segmentsOf,
    type CategoriesResult,
    type DisguisedLists,
    type DistributionResult,
    type EdaView,
    type ImpossibleResult,
    type ImpossibleRule,
    type OpenInQueryAsk,
    type OwnerReading,
    type ProbeKey,
    type RelationshipList,
    type RelationshipListsAnswer,
    type RelationshipsResult,
    type ResultView,
    type SegmentFilter,
  } from '@datahub/contracts/eda';
  import { kindOf } from '@datahub/contracts/model-types';
  import RunButton from '@datahub/ui/components/RunButton.svelte';
  import AlertBox from '@datahub/ui/containers/AlertBox.svelte';
  import { formatBytes } from '@datahub/ui/foundations/bytes.js';
  import { NO_PASSWORD_MANAGER } from '@datahub/ui/foundations/fields.js';
  import Icon from '@datahub/ui/foundations/Icon.svelte';
  import Sentence from '@datahub/ui/foundations/Sentence.svelte';
  import { currentLanguage, t } from '@datahub/ui/foundations/texts.svelte.js';
  import Button from '@datahub/ui/primitives/Button.svelte';
  import IconButton from '@datahub/ui/primitives/IconButton.svelte';
  import Loading from '@datahub/ui/primitives/Loading.svelte';
  import { untrack } from 'svelte';
  import { Refused } from '../lib/api.js';
  import type { Field, ResourceDetail } from '../lib/catalogue.js';
  import {
    disguisedListsOf,
    type EdaClient,
    type EdaRecorder,
    type EdaTalk,
    fitsProbe,
    fitsRecord,
    type FoundValues,
    number,
    onDates,
    overallReading,
    PROBE_ABOUT,
    PROBE_TERMS,
    PROBE_TEXTS,
    proposedScope,
    type Recorded,
    recordedFrom,
    ruleless,
    rulesStart,
    type RunAsk,
    sameLists,
    sameRules,
    STEP_TEXTS,
    waitsForReading,
    withRule,
  } from '../lib/eda.js';
  import { entityOf } from '../lib/edaRelations.js';
  import { cardConclusion, criteriaSaid, filterSaid, runConclusion, segmentSaid } from '../lib/edaWords.js';
  import { type Conversation, LIST_ASKED, openListAsks, REPORT, SUBJECT_TITLES } from '../lib/messages.js';
  import { when } from '../lib/moment.js';
  import { digPath, edaPath, resourcePath } from '../lib/routes.js';
  import { roleWords } from '../lib/typeFields.js';
  import EdaDisguisedLists from './EdaDisguisedLists.svelte';
  import EdaDrawing from './EdaDrawing.svelte';
  import EdaImpossibleRules from './EdaImpossibleRules.svelte';
  import EdaReadingSheet from './EdaReadingSheet.svelte';
  import EdaRelationsBounds from './EdaRelationsBounds.svelte';
  import EdaRelationsKind from './EdaRelationsKind.svelte';
  import EdaRelationsMatch from './EdaRelationsMatch.svelte';
  import EdaResult from './EdaResult.svelte';
  import EdaRuleWindow from './EdaRuleWindow.svelte';
  import EdaSaid from './EdaSaid.svelte';
  import EdaSegmentWindow from './EdaSegmentWindow.svelte';
  import EdaTone from './EdaTone.svelte';
  import IssueChip from './IssueChip.svelte';
  import LearningRef from './LearningRef.svelte';
  import MessagesSheet from './MessagesSheet.svelte';
  import ResourceSummaryWindow, { type SummaryData } from './ResourceSummaryWindow.svelte';

  /**
   * The detail of an EDA-Probe (DEC-UX-385, DEC-UX-397, FR-ED-06), in the tab Steps in place of its rows; the state of
   * the EDA-Setup belongs to those rows and is not repeated. One column, from top to bottom: its name, with the term it
   * rests on; the introduction box, in four columns: its drawing, which comes in once and again on Replay, Why, What and
   * What you get; the line of the run, with Data Hub's reading, the conclusion over all fields, what waits for a reading,
   * when it ran, by whom and what it read, Open in Query for the whole EDA-Probe (DEC-ED-45) and Run again, or before a
   * first run Not run yet, what it will read and Run; then a row per field, or one row for the table as a whole, as for
   * The Grain holds. A row is grey: its field and what it is as its title, with Open in Query for that field and Remove,
   * which asks in the alert box what goes with it (DEC-UX-386, DEC-UX-400); a needed date says that its role names it in
   * place of Remove, and The Grain holds has none. On the grey the settings of that field where the EDA-Probe has them;
   * on the right the card of its result (DEC-UX-382), or, not run yet, a text in its middle. A row that waits for a
   * reading has the dashed edge and the warm colour around it. Under the rows Add a field, or Add a date, adds a row
   * whose field is chosen in its title, its settings at their defaults, which waits for Run again. Expected is read at
   * once; Known… and A problem… select the reading and open the sheet of a reading (DEC-UX-388). A run reads through
   * query as the User: above what runs freely the User approves it, and above what they may approve it does not run.
   * Opened by Start on the start of a new EDA, it runs at once with its defaults, as Run would (DEC-UX-405).
   * Relationships hold says on the grey what each field is matched against (DEC-ED-50), and for a field without a list
   * offers Ask the Data Team (DEC-ED-60); its card names the kind of relationship, also before a run (DEC-UX-407).
   * Distribution of numbers takes a number again as a segment of it (FR-ED-27): a row of its own under the rows of that
   * number, titled by the number and its filter, its filter on the grey and set in a window of its own (DEC-ED-68 to
   * DEC-ED-70), its card against all rows (DEC-ED-71).
   */
  let {
    view,
    probe,
    client,
    onview,
    go,
    onquery,
    recorder,
    runNow = false,
    onarrived,
    summaryOf,
    onlistquery,
    talk,
  }: {
    view: EdaView;
    probe: ProbeKey;
    client: EdaClient;
    /** The EDA as eda answers it after a run, a reading or a field taken out. */
    onview: (view: EdaView) => void;
    /** Goes to an address of the app, for Dig into a value chosen from a menu. */
    go?: (path: string) => void;
    /**
     * Opens the EDA-Probe in Query as the User's own query, in the Project of the EDA (DEC-ED-43 to DEC-ED-45), for a
     * User who may make queries: a field, all its fields, or a finding; it goes there once the query is made.
     */
    onquery?: (ask: OpenInQueryAsk) => Promise<void>;
    /** The Resource Card and Messages, for what follows a reading; without it, Known… and A problem… only keep the reading. */
    recorder?: EdaRecorder;
    /** Runs it once as it opens, with its defaults, as Run would: Start on the start of a new EDA (DEC-UX-405). */
    runNow?: boolean;
    /** Told once it took the run on arrival, so that it is not asked again. */
    onarrived?: () => void;
    /** The Summary of a Resource, for Details of what a field is matched against (DEC-ED-50). */
    summaryOf?: (id: string) => Promise<SummaryData>;
    /** A new query on a list, in the Project of the EDA, for a User who may make queries (DEC-ED-50, DEC-UX-408). */
    onlistquery?: (list: { id: string; displayName: string; field: string }) => Promise<void>;
    /** The Messages of the Resource, for Ask the Data Team for a list (DEC-ED-60). */
    talk?: EdaTalk;
  } = $props();

  /** While Open in Query makes the query, and why it could not. */
  let querying = $state(false);
  let queryProblem = $state('');
  async function opening(open: () => Promise<void>): Promise<void> {
    if (querying) return;
    querying = true;
    queryProblem = '';
    try {
      await open();
    } catch (error) {
      console.error('The query could not be opened', error);
      queryProblem = error instanceof Refused && error.detail ? error.detail : t('eda.query.failed');
    } finally {
      querying = false;
    }
  }
  const openInQuery = (ask: OpenInQueryAsk): Promise<void> => (onquery ? opening(() => onquery(ask)) : Promise.resolve());
  /** A new query on the list a field is matched against (DEC-ED-50, DEC-UX-408). */
  const openList = (list: { id: string; displayName: string; field: string }): Promise<void> => (onlistquery ? opening(() => onlistquery(list)) : Promise.resolve());

  const language = $derived(currentLanguage());
  const id = $derived(view.resource.id);
  const spec = $derived(PROBES[probe]);
  const shown = $derived(view.probes.find((one) => one.key === probe));
  const name = $derived(t(PROBE_TEXTS[probe]));
  const lastRun = $derived(shown?.lastRun ?? null);
  const fieldsByName = $derived(new Map(view.resource.fields.map((field) => [field.name, field] as const)));
  const grain = $derived(view.resource.fields.filter((field) => field.grain).map((field) => field.name));
  const about = $derived(PROBE_ABOUT[probe]);
  /** The term of the dictionary its name holds, whose ⓘ its title carries (DEC-UX-340). */
  const term = $derived(PROBE_TERMS[probe]);
  const dates = $derived(onDates(probe));
  /** Its drawing comes in once, and again on Replay. */
  let play = $state(1);

  // The rows: the fields it is set on, as added, else as it applies to this Resource; a row added here waits for a run,
  // its field chosen in its title (DEC-UX-397). The Grain holds has one row, its Grain, set by the Resource itself.
  let fields = $state<string[]>(untrack(() => [...(shown?.added && shown.fields.length > 0 ? shown.fields : (shown?.applies.fields ?? []))]));
  let added = $state<string[]>([]);
  const needs = $derived(shown?.applies.needs ?? []);
  const setOn = $derived(probe === 'grainHolds' ? grain : fields);
  /** The fields that fit and have no row yet, in the order of the Resource Card. */
  const addable = $derived(view.resource.fields.filter((field) => fitsProbe(probe, field) && !fields.includes(field.name)));

  // The segments of Distribution of numbers (FR-ED-27): a number set again, with a filter of one condition, as a row of
  // its own right under the rows of that number (DEC-ED-68, DEC-ED-70). As the EDA keeps them, else added here; its
  // origin is the subject eda keeps it under, null for one added here, which Remove takes out at once.
  interface LocalSegment {
    key: number;
    field: string;
    filter: SegmentFilter | null;
    origin: string | null;
  }
  const numbers = $derived(probe === 'distributionOfNumbers');
  let segmentKeys = 0;
  let segments = $state<LocalSegment[]>(
    untrack(() => (probe === 'distributionOfNumbers' ? segmentsOf(shown?.params).map((one) => ({ key: segmentKeys++, field: one.field, filter: one.filter, origin: segmentSubject(one) })) : [])),
  );
  /** The subject of a segment, that of its result and its reading; one without its filter has none to match. */
  const subjectOf = (segment: LocalSegment): string => (segment.filter ? segmentSubject({ field: segment.field, filter: segment.filter }) : `${segment.field} ·`);
  /** Whether Add a field can add a segment, of the first number, once every number has its row (DEC-ED-70). */
  const segmentable = $derived(numbers && fields.length > 0 && segments.length < SEGMENT_LIMITS.segments);

  interface Row {
    /** What tells the row apart: its field, or its segment. */
    key: string;
    /** The field, a segment, or '' for the table as a whole. */
    subject: string;
    /** Its title: the field, or the fields of the Grain. */
    title: string[];
    /** Its result in the last run, if it ran on it. */
    result: ResultView | null;
    /** The segment it is, on Distribution of numbers. */
    segment?: LocalSegment;
  }
  const resultOf = (subject: string): ResultView | null => lastRun?.results.find((result) => result.subject === subject) ?? null;
  /** The result of a number on all rows, which its segments are drawn and said against (DEC-ED-71). */
  const allOf = (field: string): DistributionResult | undefined => (lastRun?.fields.includes(field) ? (resultOf(field)?.data as DistributionResult | undefined) : undefined);
  const rows = $derived.by((): Row[] => {
    if (probe === 'grainHolds') return [{ key: '', subject: '', title: grain, result: resultOf('') }];
    return fields.flatMap((field): Row[] => [
      { key: `field:${field}`, subject: field, title: [field], result: lastRun?.fields.includes(field) ? resultOf(field) : null },
      ...segments
        .filter((segment) => segment.field === field)
        .map((segment) => ({ key: `segment:${segment.key}`, subject: subjectOf(segment), title: [field], result: segment.filter ? resultOf(subjectOf(segment)) : null, segment })),
    ]);
  });
  /** The name of a row in words: its field, or its field and filter, in the language of the User. */
  function nameOf(row: Row): string {
    if (!row.segment) return row.title.join(', ');
    return row.segment.filter ? segmentSaid({ field: row.segment.field, filter: row.segment.filter }, language) : `${row.segment.field} · ${t('eda.segment.toGive')}`;
  }
  /** Add a field: the next field that fits and has no row, else a segment of the first number (DEC-ED-70). */
  function addRow(): void {
    const next = addable[0];
    if (next) {
      fields = [...fields, next.name];
      added = [...added, next.name];
    } else if (segmentable && fields[0]) {
      segments = [...segments, { key: segmentKeys++, field: fields[0], filter: null, origin: null }];
    }
  }
  /** A segment on another number: its filter stays, unless it is on that number. */
  const onNumber = (segment: LocalSegment, field: string): LocalSegment => ({ ...segment, field, filter: segment.filter?.field === field ? null : segment.filter });
  /** The field of a row added here, chosen in its title; a number set already makes it a segment of that number. */
  function pick(before: string, after: string): void {
    segments = segments.map((segment) => (segment.field === before ? onNumber(segment, after) : segment));
    if (numbers && fields.includes(after)) {
      fields = fields.filter((field) => field !== before);
      added = added.filter((field) => field !== before);
      segments = [...segments, { key: segmentKeys++, field: after, filter: null, origin: null }];
      return;
    }
    fields = fields.map((field) => (field === before ? after : field));
    added = added.map((field) => (field === before ? after : field));
  }
  /** The number of a segment added here, chosen in its title; a number not set yet makes it the row of that number. */
  function pickSegment(key: number, after: string): void {
    if (fields.includes(after)) {
      segments = segments.map((segment) => (segment.key === key ? onNumber(segment, after) : segment));
      return;
    }
    segments = segments.filter((segment) => segment.key !== key);
    if (filterFor === key) filterFor = null;
    fields = [...fields, after];
    added = [...added, after];
  }
  /** The segment whose window of a filter is open (DEC-ED-69). */
  let filterFor = $state<number | null>(null);

  // The bins of Distribution of numbers, which the User may change per field (DEC-ED-24): what was typed, else what
  // the EDA-Probe was set on, else what Data Hub chose in its last run. eda takes them as a number per field.
  let bins = $state<Record<string, { width?: string; tailFrom?: string }>>({});
  /** A parameter as the EDA-Probe was set on it: one number for every field, or one per field. */
  const setTo = (part: 'width' | 'tailFrom', field: string): number | undefined => {
    const value = shown?.params[part];
    return typeof value === 'number' ? value : typeof value === 'object' && value !== null ? (value as Record<string, number>)[field] : undefined;
  };
  const binsOf = (field: string) => {
    const data = lastRun?.results.find((result) => result.subject === field)?.data as DistributionResult | undefined;
    const known = (part: 'width' | 'tailFrom') => bins[field]?.[part] ?? String(setTo(part, field) ?? data?.[part] ?? '');
    return { width: known('width'), tailFrom: known('tailFrom'), start: data?.start ?? 0 };
  };
  function setBin(field: string, part: 'width' | 'tailFrom', value: string): void {
    bins = { ...bins, [field]: { ...bins[field], [part]: value } };
  }

  // Volume over time: the field whose sum is the volume, for an aggregate or a fact; one setting for the EDA-Probe,
  // shown on each date it applies to. A weekend without rows counts as empty like any other day (DEC-ED-59).
  const addingRole = $derived(view.resource.modelType === 'aggregate' ? 'addsUp' : view.resource.modelType === 'fact' ? 'measure' : null);
  const adding = $derived(view.resource.fields.filter((field) => addingRole !== null && field.role === addingRole));
  /** The field that adds up, as eda takes it: the one set, or the first Key Field that adds up, else the first. */
  const measure = $derived(typeof shown?.params.measure === 'string' ? shown.params.measure : ((adding.find((field) => field.keyField) ?? adding[0])?.name ?? null));
  let summed = $state(untrack(() => shown?.params.measure !== null));
  /** The unit of a date: the week from a Monday for the period of an aggregate, a day otherwise (DEC-ED-23). */
  const weekly = (field: string | undefined) => (field ? fieldsByName.get(field)?.role === 'period' : false);

  // Distribution of categories: what it weighs each value by, a number that adds up, its role first, or rows (DEC-ED-33).
  // eda takes it as the name of a field, or null for rows; left out, eda starts from the number that adds up.
  const weighers = $derived.by(() => {
    const names = adding.map((field) => field.name);
    const set = shown?.params.weighedBy;
    return typeof set === 'string' && !names.includes(set) ? [...names, set] : names;
  });
  /** What it is weighed by now: as it was set, else as its last run weighed it, else the first Key Field that adds up. */
  const weighedNow = $derived.by((): string | null => {
    const set = shown?.params.weighedBy;
    if (typeof set === 'string' || set === null) return set;
    const ran = (lastRun?.results[0]?.data as CategoriesResult | undefined)?.weighedBy;
    if (ran !== undefined) return ran;
    return (adding.find((field) => field.keyField) ?? adding[0])?.name ?? null;
  });
  let weighedChoice = $state<string>(untrack(() => weighedNow ?? ''));
  const weighed = $derived(weighedChoice === '' ? null : weighedChoice);
  const unique = $derived(view.resource.fields.find((field) => field.role === 'uniqueCount')?.name ?? null);

  // Disguised nulls: the values it looks for, kept per EDA as its parameters (DEC-ED-35): as it was set, else Data Hub's.
  let lists = $state<DisguisedLists>(untrack(() => disguisedListsOf(shown?.params)));

  // Impossible values: the rules of each field (FR-ED-25), as changed here, else as kept with the EDA, else those Data
  // Hub fills in (DEC-ED-28). A run waits while a field has none (DEC-ED-30); what changed runs with the next run.
  const impossible = $derived(probe === 'impossibleValues');
  let ruled = $state<Record<string, ImpossibleRule[]>>({});
  const startOf = (name: string): ImpossibleRule[] => {
    const field = fieldsByName.get(name);
    return field ? rulesStart(field, shown?.params) : [];
  };
  const rulesOf = (name: string): ImpossibleRule[] => ruled[name] ?? startOf(name);
  /** The fields Run waits for: without a rule, here or as eda answered a run. */
  const unruled = $derived(impossible ? ruleless(setOn, rulesOf) : []);
  let needsRule = $state<string[]>([]);
  /** The fields that ran whose rules changed here since: they run with Run again. */
  const rulesChanged = $derived(impossible && lastRun ? setOn.filter((name) => lastRun.fields.includes(name) && ruled[name] !== undefined && !sameRules(ruled[name], startOf(name))) : []);
  /** The field whose window of a rule is open. */
  let ruleFor = $state<string | null>(null);
  // The values of each text, for only these values, looked up while it has no result that gives them.
  let found = $state<Record<string, FoundValues>>({});
  async function lookUp(name: string, approved = false): Promise<void> {
    found = { ...found, [name]: { state: 'looking' } };
    try {
      const answer = await client.values(id, name, approved);
      found = { ...found, [name]: answer.state === 'refused' ? { state: 'refused', reason: answer.reason || t('eda.run.refused.unknown') } : answer };
    } catch (error) {
      console.error(`The values of ${name} could not be looked up`, error);
      found = { ...found, [name]: { state: 'failed' } };
    }
  }
  $effect(() => {
    if (!impossible) return;
    for (const name of setOn) {
      const field = fieldsByName.get(name);
      const result = lastRun?.fields.includes(name) ? lastRun.results.find((one) => one.subject === name) : undefined;
      // A text that holds Any value can be true has no values to tick: they are not read (DEC-ED-57).
      const free = anyValueOf(rulesOf(name));
      if (field && ruleKindOf(field) === 'text' && !result && !free && untrack(() => found[name]) === undefined) void untrack(() => lookUp(name));
    }
  });
  /** The values of the texts as Data Hub found them, for the value of a condition. */
  const known = $derived(
    Object.fromEntries(
      view.resource.fields.flatMap((field) => {
        const result = lastRun?.results.find((one) => one.subject === field.name)?.data as ImpossibleResult | undefined;
        const lookedUp = found[field.name];
        const values = impossible && result?.texts ? result.texts.top.map((one) => one.value) : lookedUp?.state === 'ran' ? lookedUp.values.map((one) => one.value) : [];
        return values.length > 0 ? [[field.name, values] as const] : [];
      }),
    ),
  );

  // Relationships hold: per field the lists it can be matched against, as Data Hub proposes them and the EDA keeps one
  // (DEC-ED-50), the one chosen here, which runs with the next run, and the bounds of a many to many set here (DEC-ED-65).
  const relations = $derived(probe === 'relationshipsHold');
  let relLists = $state<RelationshipListsAnswer | null | undefined>(undefined);
  function readLists(): void {
    if (!relations) return;
    client.lists(id).then(
      (found) => (relLists = found),
      (error: unknown) => {
        console.error(`The lists of the fields of ${id} could not be read`, error);
        relLists = null;
      },
    );
  }
  $effect(() => untrack(readLists));
  let picked = $state<Record<string, string>>({});
  let boundsSet = $state<Record<string, { left: number[]; right: number[] }>>({});
  const listsOf = (field: string) => relLists?.fields.find((one) => one.field === field);
  /** The list a field is matched against now: chosen here, else as the EDA keeps it, else as Data Hub proposes it. */
  const selectedOf = (field: string): string | null => {
    const lists = listsOf(field);
    return picked[field] ?? lists?.chosen ?? lists?.proposed ?? null;
  };
  const relationOf = (field: string): RelationshipsResult | undefined =>
    relations && lastRun?.fields.includes(field) ? (lastRun.results.find((result) => result.subject === field)?.data as RelationshipsResult | undefined) : undefined;
  /** Whether the list chosen is not the one its last run was matched against: it runs with Run again. */
  const changedOf = (field: string): boolean => {
    const ran = relationOf(field);
    const now = selectedOf(field);
    return ran !== undefined && now !== null && now !== ran.list.id;
  };
  /** The fields without a list the User may see: a run leaves them out, not covered (DEC-ED-60). */
  const unlisted = $derived(relations && relLists ? setOn.filter((field) => listsOf(field)?.lists.length === 0) : []);
  const runnable = $derived(setOn.filter((field) => !unlisted.includes(field)));
  /** The lists the fields that run are matched against, by their names, each once. */
  const against = $derived([...new Set(runnable.flatMap((field) => listsOf(field)?.lists.find((one) => one.id === selectedOf(field))?.displayName ?? []))]);
  function runBounds(field: string, bounds: { left: number[]; right: number[] }): void {
    boundsSet = { ...boundsSet, [field]: bounds };
    void run();
  }
  /** The Details of a list, its Summary in a floating window (DEC-ED-50). */
  let details = $state<{ field: string; list: RelationshipList } | null>(null);

  // The Messages of the Resource: the Requests for a list this User sent (DEC-ED-60), and the sheet that asks one.
  let threads = $state<Conversation[] | undefined>(undefined);
  function readThreads(): void {
    if (!relations || !talk) return;
    talk.client.on('resource', id).then(
      (found) => (threads = found.messages.filter((message) => ['question', 'remark', 'signal'].includes(message.kind) || message.type === REPORT || message.type === LIST_ASKED)),
      (error: unknown) => {
        console.error(`The Messages of ${id} could not be read`, error);
        threads = [];
      },
    );
  }
  $effect(() => untrack(readThreads));
  const listAsks = $derived(openListAsks(threads ?? []));
  /** The sheet of the Messages, open on the form of a Request for a list, or on the Request sent. */
  let talking = $state<{ ask: { field: string; identity: string; entity: string } | null } | null>(null);

  /** The parameters of the run: what the User changed, as eda takes them. */
  const params = $derived.by((): Record<string, unknown> | undefined => {
    if (probe === 'disguisedNulls') return shown?.params.lists !== undefined || !sameLists(lists, DISGUISED_DEFAULTS) ? { lists: $state.snapshot(lists) } : undefined;
    if (probe === 'volumeOverTime') {
      const set = { ...(measure && !summed ? { measure: null } : {}), ...(measure && summed && shown?.params.measure !== undefined ? { measure } : {}) };
      return Object.keys(set).length > 0 ? set : undefined;
    }
    if (probe === 'distributionOfCategories') return shown?.params.weighedBy !== undefined || weighed !== weighedNow ? { weighedBy: weighed } : undefined;
    if (probe === 'impossibleValues') return { rules: Object.fromEntries(setOn.map((name) => [name, $state.snapshot(rulesOf(name))])) };
    if (probe === 'relationshipsHold') {
      // Only what changed: eda keeps the rest (DEC-ED-50, DEC-ED-65).
      const lists = Object.fromEntries(setOn.flatMap((field) => (picked[field] !== undefined && picked[field] !== listsOf(field)?.chosen ? [[field, picked[field]] as const] : [])));
      const bounds = Object.fromEntries(Object.entries($state.snapshot(boundsSet)).filter(([field]) => setOn.includes(field)));
      const set = { ...(Object.keys(lists).length > 0 ? { lists } : {}), ...(Object.keys(bounds).length > 0 ? { bounds } : {}) };
      return Object.keys(set).length > 0 ? set : undefined;
    }
    if (probe !== 'distributionOfNumbers') return undefined;
    const per = (part: 'width' | 'tailFrom') =>
      Object.fromEntries(
        fields.flatMap((field) => {
          const typed = bins[field]?.[part] ?? (setTo(part, field) === undefined ? undefined : String(setTo(part, field)));
          const value = typed === undefined || typed.trim() === '' ? Number.NaN : Number(typed);
          return Number.isFinite(value) && (part !== 'width' || value > 0) ? [[field, value] as const] : [];
        }),
      );
    const width = per('width');
    const tailFrom = per('tailFrom');
    // The segments with a filter, each once: one without its filter is left out (DEC-ED-70). Sent whole, as eda keeps
    // the parameters of the run.
    const subjects = new Set<string>();
    const kept = segments.flatMap((segment) => {
      if (!segment.filter || !fields.includes(segment.field) || subjects.has(subjectOf(segment))) return [];
      subjects.add(subjectOf(segment));
      return [{ field: segment.field, filter: $state.snapshot(segment.filter) as SegmentFilter }];
    });
    const set = {
      ...(Object.keys(width).length > 0 ? { width } : {}),
      ...(Object.keys(tailFrom).length > 0 ? { tailFrom } : {}),
      ...(kept.length > 0 || shown?.params.segments !== undefined ? { segments: kept } : {}),
    };
    return Object.keys(set).length > 0 ? set : undefined;
  });

  // A run: it ran, it waits for the approval of the User, or it does not run, with why.
  let running = $state(false);
  let approve = $state<number | null>(null);
  let refused = $state<string | null>(null);
  let failed = $state(false);

  async function run(approved = false): Promise<void> {
    running = true;
    refused = null;
    failed = false;
    needsRule = [];
    const ask: RunAsk = { fields: [...setOn], ...(params ? { params } : {}), ...(approved ? { approve: true } : {}) };
    try {
      const answer = await client.run(id, probe, ask);
      if (answer.state === 'ran') {
        approve = null;
        added = [];
        ruled = {};
        boundsSet = {};
        // A segment that ran is kept by eda under its subject now.
        segments = segments.map((segment) => (segment.filter ? { ...segment, origin: subjectOf(segment) } : segment));
        onview(answer.eda);
        readLists();
      } else if (answer.state === 'needsRule') {
        approve = null;
        needsRule = answer.fields;
      } else if (answer.state === 'approve') {
        approve = answer.bytes;
      } else {
        approve = null;
        refused = answer.reason || t('eda.run.refused.unknown');
      }
    } catch (error) {
      console.error(`${probe} could not run`, error);
      failed = true;
    } finally {
      running = false;
    }
  }

  // The Resource Card: what was recorded from each result (DEC-ED-38), read when the detail opens and after a change.
  let card = $state<ResourceDetail | null | undefined>(undefined);
  function readCard(): void {
    if (!recorder) return;
    recorder.card(id).then(
      (found) => (card = found),
      (error: unknown) => {
        console.error(`The Resource Card of ${id} could not be read`, error);
        card = null;
      },
    );
  }
  $effect(() => untrack(readCard));
  const recordedOf = (subject: string): Recorded | undefined => (card ? recordedFrom(card.card, probe, subject) : undefined);
  /** The fields of the Resource as the form of a Known Gap takes them: from its Resource Card, else as the EDA knows them. */
  const cardFields = $derived<readonly Field[]>(
    card?.fields ?? view.resource.fields.map((field, position) => ({ name: field.name, position, dataType: field.dataType, description: '', businessDescription: '' })),
  );

  // A reading: Expected is kept at once; Known… and A problem… keep the reading if it is not chosen yet, then open the
  // sheet; chosen already, they only open it (DEC-UX-388). eda marks what was recorded as an issue, or no longer.
  let reading = $state<string | null>(null);
  let readFailed = $state<string | null>(null);
  let sheet = $state<{ subject: string; reading: 'known' | 'problem'; fresh: boolean } | null>(null);
  async function choose(row: Row, chosen: OwnerReading): Promise<void> {
    if (!row.result || reading !== null) return;
    const before = row.result.yours?.reading ?? null;
    let fresh = false;
    if (before !== chosen) {
      reading = row.subject;
      readFailed = null;
      try {
        onview(await client.read(id, probe, row.subject, chosen));
        fresh = true;
        readCard();
      } catch (error) {
        console.error(`The reading of ${row.subject || 'the table'} could not be kept`, error);
        readFailed = row.subject;
        return;
      } finally {
        reading = null;
      }
    }
    if (chosen !== 'expected' && recorder) sheet = { subject: row.subject, reading: chosen, fresh };
  }

  // Remove: a field kept with the EDA-Probe asks in the alert box what goes with it (DEC-UX-386, DEC-ED-40); a row
  // added here and not run yet goes at once, as nothing goes with it.
  let removing = $state<string | null>(null);
  /** The segment Remove asks for, by its key; null for a field. */
  let removingSegment = $state<number | null>(null);
  let removingBusy = $state(false);
  let removeFailed = $state(false);
  function askRemove(field: string): void {
    if (!(shown?.added && shown.fields.includes(field))) {
      fields = fields.filter((one) => one !== field);
      added = added.filter((one) => one !== field);
      segments = segments.filter((segment) => segment.field !== field);
      forget(field);
      return;
    }
    removeFailed = false;
    removingSegment = null;
    removing = field;
  }
  /** Remove on a segment: one added here goes at once; one the EDA keeps asks in the alert box, as a field does. */
  function askRemoveSegment(segment: LocalSegment): void {
    if (filterFor === segment.key) filterFor = null;
    if (segment.origin === null) {
      segments = segments.filter((one) => one.key !== segment.key);
      return;
    }
    removeFailed = false;
    removingSegment = segment.key;
    removing = segment.origin;
  }
  /** The segments the EDA keeps, by their subjects. */
  const keptSegments = $derived(numbers ? segmentsOf(shown?.params) : []);
  /** What Remove takes out, in words: a field, or a segment as the EDA keeps it. */
  const removingName = $derived.by(() => {
    if (removing === null || !isSegmentSubject(removing)) return removing ?? '';
    const kept = keptSegments.find((one) => segmentSubject(one) === removing);
    return kept ? segmentSaid(kept, language) : removing;
  });
  /** Whether what Remove takes out ran. */
  const removingRan = $derived(removing !== null && (isSegmentSubject(removing) ? resultOf(removing) !== null : (lastRun?.fields.includes(removing) ?? false)));
  /** The rules of a field taken out go with it (DEC-ED-40): named again, it starts from those Data Hub fills in. */
  function forget(field: string): void {
    const { [field]: _gone, ...rest } = ruled;
    ruled = rest;
    if (ruleFor === field) ruleFor = null;
  }
  /** What goes with the field taken out: what was recorded from it, and from its segments, issues marked (DEC-UX-386). */
  const goneItems = $derived.by(() => {
    if (!removing) return [];
    const going = [removing, ...(isSegmentSubject(removing) ? [] : keptSegments.filter((one) => one.field === removing).map(segmentSubject))];
    return going.flatMap((subject) => {
      const gone = recordedOf(subject);
      return [
        ...(gone?.gaps ?? []).map((gap) => ({ id: gap.id, kind: 'gap' as const, text: gap.text, issue: gap.issue === true })),
        ...(gone?.pitfalls ?? []).map((pitfall) => ({ id: pitfall.id, kind: 'pitfall' as const, text: pitfall.text, issue: pitfall.issue === true })),
      ];
    });
  });
  async function remove(): Promise<void> {
    const field = removing;
    const segment = removingSegment;
    if (!field || removingBusy) return;
    removingBusy = true;
    removeFailed = false;
    try {
      onview(await client.removeField(id, probe, field));
      if (segment !== null) {
        segments = segments.filter((one) => one.key !== segment);
      } else {
        fields = fields.filter((one) => one !== field);
        segments = segments.filter((one) => one.field !== field);
        forget(field);
      }
      removing = null;
      removingSegment = null;
      readCard();
    } catch (error) {
      console.error(`${field} could not be taken out of ${probe}`, error);
      removeFailed = true;
    } finally {
      removingBusy = false;
    }
  }

  // The line of the run (DEC-UX-397).
  const ran = $derived(rows.filter((row): row is Row & { result: ResultView } => row.result !== null));
  const tone = $derived(overallReading(ran.map((row) => row.result)));
  const conclusion = $derived(runConclusion(probe, ran.map((row) => row.result), view.resource, language));
  const waiting = $derived(ran.filter((row) => waitsForReading(probe, row.result, recordedOf(row.subject))).length);
  const issues = $derived(ran.filter((row) => row.result.yours?.reading === 'problem').length);
  /** The fields its last run did not cover that a run can: a field without a list is not one (DEC-ED-60). */
  const notRun = $derived(lastRun ? rows.filter((row) => !row.segment && row.result === null && !unlisted.includes(row.subject)).length : 0);
  /** The segments with a filter its last run did not cover: they run with Run again (DEC-ED-72). */
  const notRunSegments = $derived(lastRun ? rows.filter((row) => row.segment?.filter && row.result === null).length : 0);
  /** Whether a segment waits for its filter: a run leaves it out (DEC-ED-70). */
  const noFilter = $derived(segments.some((segment) => segment.filter === null));
  /** What a first run reads: its fields, and its segments with a filter. */
  const willRead = $derived(numbers ? rows.filter((row) => !row.segment || row.segment.filter).map(nameOf) : runnable);
  /** The fields the filters of the segments read besides the numbers (DEC-ED-73). */
  const filterFields = $derived([...new Set(segments.flatMap((segment) => (segment.filter && !fields.includes(segment.filter.field) ? [segment.filter.field] : [])))]);

  const BLOCK_TEXTS: Readonly<Record<string, string>> = { noGrain: 'eda.block.noGrain', noRoleDate: 'eda.block.noRoleDate', nothing: 'eda.block.nothing' };
  /**
   * Date range and Volume over time on a Resource whose model type names no date yet: they run on the dates added, and
   * stay incomplete until a field holds that date (DEC-ED-58); with none added, they wait.
   */
  const roleless = $derived(dates && shown?.applies.block === 'noRoleDate');
  const blocked = $derived(roleless && setOn.length > 0 ? null : (shown?.applies.block ?? null));

  // Opened to run: it runs once, as it opens, where Run could (DEC-UX-405).
  const runOnArrival = untrack(() => runNow);
  $effect(() =>
    untrack(() => {
      if (!runOnArrival) return;
      onarrived?.();
      if (shown?.runs && about && !blocked && runnable.length > 0 && unruled.length === 0) void run();
    }),
  );

  const PLACE_TEXTS = { rows: 'eda.placeWord.rows', column: 'eda.placeWord.column', columns: 'eda.placeWord.columns', resource: 'eda.placeWord.resource' } as const;
  const LEVEL_TEXTS = { must: 'eda.level.must', should: 'eda.level.should', could: 'eda.level.could' } as const;

  /** What a field is, after its name in the title of its row: its role, the unit of a date, and whether it was added. */
  function whatOf(row: Row): string {
    if (probe === 'grainHolds') return t('eda.row.grain');
    if (row.segment) return t('eda.segment.word');
    const field = fieldsByName.get(row.subject);
    if (impossible) return [t('eda.rule.kindWord', { kind: (field && ruleKindOf(field)) ?? 'other' }), ...(field?.role ? [roleWords(field.role)] : []), ...(needs.includes(row.subject) ? [] : [t('eda.block.added')])].join(' · ');
    if (relations) {
      // How it is mapped and to what: its relation type, else `is` or `performedBy`, and its identity (DEC-ED-62).
      const lists = listsOf(row.subject);
      return [lists ? `${lists.relationType ?? lists.mapping} · ${lists.identity}` : t('eda.field.mapped'), ...(needs.includes(row.subject) ? [] : [t('eda.block.added')])].join(' · ');
    }
    const parts = [field?.role ? roleWords(field.role) : t('eda.block.noRole')];
    if (dates) parts.push(t(weekly(row.subject) ? 'eda.dateRange.unit.week' : 'eda.dateRange.unit.day'));
    if (field?.mapped) parts.push(t('eda.field.mapped'));
    if (dates && !needs.includes(row.subject)) parts.push(t('eda.block.added'));
    return parts.join(' · ');
  }
  /** Whether the EDA-Probe has settings per field, on the grey of its row (DEC-UX-385). */
  const settled = $derived(
    probe === 'volumeOverTime' || probe === 'distributionOfNumbers' || probe === 'distributionOfCategories' || probe === 'disguisedNulls' || probe === 'impossibleValues' || probe === 'relationshipsHold',
  );
  /** What stands where Remove would for a field the EDA-Probe needs: a date its role names, or a Key Field. */
  const neededOf = (subject: string): string | null => (!needs.includes(subject) ? null : impossible || relations ? 'eda.row.needed.keyField' : dates ? 'eda.row.needed' : null);
  const kindIn = (field: string) => {
    const kind = kindOf(fieldsByName.get(field)?.dataType ?? null);
    return kind === 'text' || kind === 'date' || kind === 'number' ? kind : 'other';
  };
  const unitOf = $derived(weekly(fields.find((field) => needs.includes(field)) ?? fields[0]) ? 'week' : 'day');
</script>

{#snippet goneWhat()}
  {#each goneItems as item (item.id)}
    <div class="gone">{#if item.issue}<IssueChip />{/if}<span class="badge">{t(item.kind === 'gap' ? 'eda.recorded.gap' : 'eda.recorded.pitfall')}</span><span>{item.text}</span></div>
  {/each}
{/snippet}
{#snippet kindLine(subject: string)}
  <!-- The kind of relationship, known from what is recorded, also before a run (DEC-ED-62, DEC-UX-407). -->
  {@const lists = listsOf(subject)}
  {#if lists}
    <EdaRelationsKind
      kind={lists.kind}
      relationType={lists.relationType}
      resource={view.resource.displayName}
      list={lists.lists.find((one) => one.id === selectedOf(subject))?.displayName ?? null}
      entity={entityOf(lists.identity)}
    />
  {/if}
{/snippet}
{#snippet numberOptions(own: string | null)}
  <!-- The numbers: those set already, chosen again, make a segment; those not set yet, a row of their own (DEC-ED-70). -->
  {@const set = view.resource.fields.filter((one) => one.name !== own && fields.includes(one.name))}
  {@const free = view.resource.fields.filter((one) => one.name === own || addable.includes(one))}
  {#if set.length > 0}
    <optgroup label={t('eda.segment.optSet')}>{#each set as one (one.name)}<option value={one.name}>{one.name}</option>{/each}</optgroup>
  {/if}
  {#if free.length > 0}
    <optgroup label={t('eda.segment.optNotSet')}>{#each free as one (one.name)}<option value={one.name}>{one.name}</option>{/each}</optgroup>
  {/if}
{/snippet}
{#snippet goneAfter()}
  {#if goneItems.some((item) => item.issue)}<p>{t('eda.remove.issue')}</p>{/if}
  {#if removeFailed}<p class="failed" role="alert">{t('eda.remove.failed')}</p>{/if}
{/snippet}

<a class="back" href={edaPath(id)}><Icon name="arrow-left" /><span>{t('eda.detail.back')}</span></a>
<header class="head">
  <span class="meta">{t(STEP_TEXTS[spec.step].name)} · {t(PLACE_TEXTS[spec.place])} · {t(shown?.needed ? 'eda.level.needed' : shown ? LEVEL_TEXTS[shown.level] : 'eda.level.could')}</span>
  {#if term}
    <h2><LearningRef place={term}>{#snippet children(mark)}<span>{name}{@render mark?.()}</span>{/snippet}</LearningRef></h2>
  {:else}<h2>{name}</h2>{/if}
</header>

{#if !shown || !about || !shown.runs}
  <section class="empty">
    <Icon name="hourglass-medium" />
    <b>{t('eda.detail.coming')}</b>
    <p>{t('eda.detail.coming.text')}</p>
  </section>
{:else}
  <!-- The introduction box: its drawing, Why, What and What you get (DEC-UX-385). -->
  <section class="intro" aria-label={t('eda.intro.label')}>
    <figure class="drawing">
      <EdaDrawing {probe} fields={view.resource.fields} {setOn} {play} label={t('eda.detail.drawing', { name })} />
      <button type="button" class="replay" onclick={() => (play += 1)}><Icon name="arrow-counter-clockwise" />{t('eda.detail.replay')}</button>
    </figure>
    <div><h3>{t('eda.intro.why')}</h3><p>{t(about.why)}</p></div>
    <div>
      <h3>{t('eda.intro.what')}</h3>
      <p><Sentence key={about.does} names={{ grain: grain.join(', ') }} /></p>
      <p class="quiet">{t(about.setOn)}</p>
      {#if about.notHere}<p class="quiet">{t('eda.intro.notHere')} {t(about.notHere, { unit: unitOf })}</p>{/if}
    </div>
    <div><h3>{t('eda.intro.gets')}</h3><p>{t(about.gets)}</p></div>
  </section>

  <!-- The line of the run (DEC-UX-397). -->
  <div class="runline">
    <div class="said">
      {#if !lastRun}<span class="not-run">{t('eda.line.notRun')}</span>{:else if tone}<EdaTone reading={tone} />{/if}
      <p class="conclusion">
        {#if lastRun && ran.length > 0}
          <EdaSaid parts={conclusion} />
        {:else if relations && setOn.length > 0 && runnable.length === 0}
          {t('eda.rel.line.noneCovered')}
        {:else if setOn.length > 0}
          <Sentence key={probe === 'grainHolds' ? 'eda.line.willRead.grain' : 'eda.line.willRead'} names={{ fields: willRead.join(', ') }} />
        {:else if !blocked}
          {t('eda.line.noField', { what: dates ? 'date' : 'field' })}
        {/if}
      </p>
      <p class="waiting">
        {#if !lastRun && relations}
          {#if runnable.length > 0}<Sentence key="eda.rel.line.approve" values={{ count: runnable.length, lists: against.join(', ') }} names={{ fields: runnable.join(', ') }} />{/if}
          {#if unlisted.length > 0}{' '}<b><Sentence key="eda.rel.line.leftOut" values={{ count: unlisted.length }} names={{ fields: unlisted.join(', ') }} /></b>{/if}
        {:else if !lastRun}
          {t('eda.line.approve')}
          {#if filterFields.length > 0}{' '}<Sentence key="eda.line.filterFields" names={{ fields: filterFields.join(', ') }} />{/if}
          {#if noFilter}{' '}{t('eda.line.noFilter')}{/if}
        {:else}
          {#if waiting > 0}<b>{t('eda.line.waiting', { count: waiting })}</b>{:else if ran.length > 0}{t('eda.line.allRead')}{/if}
          {#if issues > 0}{' '}{t('eda.line.issues', { count: issues })}{/if}
          {#if notRun > 0}{' '}{t('eda.line.notRunFields', { count: notRun })}{/if}
          {#if notRunSegments > 0}{' '}{t('eda.line.notRunSegments', { count: notRunSegments, probe: name })}{/if}
          {#if noFilter}{' '}{t('eda.line.noFilter')}{/if}
          {#if rulesChanged.length > 0}{' '}<Sentence key="eda.line.rulesChanged" names={{ fields: rulesChanged.join(', ') }} />{/if}
          {#if unlisted.length > 0}{' '}<Sentence key="eda.rel.line.notCovered" values={{ count: unlisted.length }} names={{ fields: unlisted.join(', ') }} />{/if}
        {/if}
        {#if unlisted.some((field) => listAsks.has(listsOf(field)?.identity ?? ''))}{' '}{t('eda.rel.line.asked')}{/if}
        {#if unruled.length > 0}{' '}<b><Sentence key="eda.line.waitsRule" names={{ fields: unruled.join(', ') }} /></b>{/if}
      </p>
    </div>
    <div class="run">
      {#if blocked}
        <Button disabled><Icon name="play-fill" />{t('eda.run')}</Button>
      {:else if approve !== null}
        <RunButton bytes={approve} approve busy={running} onclick={() => run(true)} />
      {:else}
        {#if running}
          <span class="meta">{t('eda.run.running')} <Loading inline /></span>
        {:else if unruled.length > 0}
          <span class="meta">{t('eda.run.waitsRule')}</span>
        {:else if lastRun}
          <span class="meta">{t('eda.result.ran', { when: when(lastRun.ranAt, language), name: lastRun.ranBy.name, bytes: formatBytes(lastRun.bytes, language) })}</span>
        {/if}
        {#if onquery && lastRun && !running}
          <!-- Open in Query, for the whole EDA-Probe: one query over all its fields, the User's own (DEC-ED-45). -->
          <Button variant="outline" disabled={querying} title={t('eda.query.title')} onclick={() => openInQuery({ field: null })}><Icon name="terminal-window" />{t('eda.query.open')}</Button>
        {/if}
        <Button disabled={running || runnable.length === 0 || unruled.length > 0} onclick={() => run()}><Icon name="play-fill" />{t(lastRun ? 'eda.run.again' : 'eda.run')}</Button>
      {/if}
    </div>
  </div>
  {#if blocked || roleless || approve !== null || queryProblem || refused || failed || needsRule.length > 0}
    <div class="notes">
      {#if blocked}<p class="note" role="status"><Icon name="warning-circle-fill" />{t(blocked === 'noRoleDate' && dates ? 'eda.block.noRoleDate.none' : (BLOCK_TEXTS[blocked] ?? 'eda.block.nothing'))}</p>
      {:else if roleless}<p class="note" role="status"><Icon name="warning-circle-fill" /><span><Sentence key="eda.block.noRoleDate.added" names={{ fields: setOn.join(', ') }} /></span></p>{/if}
      {#if approve !== null}<p class="note quiet">{t('eda.run.approve', { bytes: formatBytes(approve, language) })}</p>{/if}
      {#if queryProblem}<p class="note" role="alert"><Icon name="warning-fill" />{queryProblem}</p>{/if}
      {#if refused}<p class="note" role="alert"><Icon name="warning-fill" />{t('eda.run.refused', { reason: refused })}</p>{/if}
      {#if failed}<p class="note" role="alert"><Icon name="warning-fill" />{t('eda.run.failed')}</p>{/if}
      {#if needsRule.length > 0}<p class="note" role="alert"><Icon name="warning-fill" /><span><Sentence key="eda.run.needsRule" names={{ fields: needsRule.join(', ') }} /></span></p>{/if}
    </div>
  {/if}

  <!-- A row per field, or one for the table as a whole (DEC-UX-385). -->
  <div class="rows">
    {#each rows as row (row.key)}
      {@const field = fieldsByName.get(row.subject)}
      {@const recorded = row.result ? recordedOf(row.subject) : undefined}
      {@const waits = row.result ? waitsForReading(probe, row.result, recorded) : false}
      {@const fresh = !row.segment && added.includes(row.subject)}
      {@const segment = row.segment}
      <section class="row" class:open={waits} class:settled class:ruled={impossible} class:seg={segment !== undefined} aria-label={nameOf(row)}>
        <div class="row-head">
          {#if segment}
            <!-- A segment: its number, chosen in its title while it is added here, and its filter (DEC-ED-70). -->
            {#if segment.origin === null}
              <select {...NO_PASSWORD_MANAGER} class="pick" aria-label={t('eda.row.pick')} value={segment.field} onchange={(event) => pickSegment(segment.key, event.currentTarget.value)}>
                {@render numberOptions(null)}
              </select>
            {:else}
              <span class="title"><code>{segment.field}</code></span>
            {/if}
            {#if segment.filter}
              <span class="seg-name">· <code>{segment.filter.field}</code> {criteriaSaid(segment.filter, language)}</span>
            {:else}
              <span class="seg-name to-give">· {t('eda.segment.toGive')}</span>
            {/if}
          {:else if fresh && numbers}
            <select {...NO_PASSWORD_MANAGER} class="pick" aria-label={t('eda.row.pick')} value={row.subject} onchange={(event) => pick(row.subject, event.currentTarget.value)}>
              {@render numberOptions(row.subject)}
            </select>
          {:else if fresh}
            <select {...NO_PASSWORD_MANAGER} class="pick" aria-label={t('eda.row.pick')} value={row.subject} onchange={(event) => pick(row.subject, event.currentTarget.value)}>
              {#each view.resource.fields.filter((one) => one.name === row.subject || addable.includes(one)) as one (one.name)}<option value={one.name}>{one.name}</option>{/each}
            </select>
          {:else}
            {#if field?.keyField}<Icon name="key" label={t('resource.role.keyField')} />{/if}
            <span class="title">{#each row.title as part, index (part)}{#if index > 0}<span class="plus">+</span>{/if}<code>{part}</code>{/each}</span>
          {/if}
          <small>{whatOf(row)}</small>
          {#if row.result}<EdaTone reading={row.result.reading} />{/if}
          <span class="tools">
            {#if probe !== 'grainHolds' && !segment && neededOf(row.subject)}<span class="needed">{t(neededOf(row.subject) ?? '')}</span>{/if}
            {#if onquery && row.result && probe !== 'grainHolds'}
              <!-- Open in Query, for this row: a segment opens narrowed to the rows of its filter (DEC-ED-73). -->
              <IconButton
                icon="terminal-window"
                label={segment?.filter ? t('eda.segment.query', { field: segment.field, filter: filterSaid(segment.filter, language) }) : t('eda.row.query', { field: row.subject })}
                disabled={querying}
                onclick={() => openInQuery({ field: row.subject })}
              />
            {/if}
            {#if segment}
              <IconButton icon="x" label={t('eda.row.remove', { field: nameOf(row) })} onclick={() => askRemoveSegment(segment)} />
            {:else if probe !== 'grainHolds' && !neededOf(row.subject)}
              <IconButton icon="x" label={t('eda.row.remove', { field: row.subject })} onclick={() => askRemove(row.subject)} />
            {/if}
          </span>
        </div>
        <div class="row-body">
          {#if settled}
            <div class="settings">
              {#if probe === 'volumeOverTime'}
                <span class="label">{t('eda.params.counted')}</span>
                <p>{t(weekly(row.subject) ? 'eda.params.volume.week' : 'eda.params.volume.day')}</p>
                <span class="label">{t('eda.params.counts')}</span>
                <span class="check"><Icon name="check-square-fill" /><span>{t(weekly(row.subject) ? 'eda.params.volume.rows.week' : 'eda.params.volume.rows.day')}</span></span>
                {#if measure}
                  <label class="check"><input type="checkbox" bind:checked={summed} /><span><Sentence key="eda.params.volume.sum" names={{ field: measure }} /></span></label>
                {/if}
              {:else if numbers && segment}
                <!-- A segment takes the bins of its number on all rows (DEC-ED-71); its filter under Only rows where (DEC-ED-70). -->
                {@const all = allOf(segment.field)}
                {@const runWord = lastRun ? 'again' : 'first'}
                <div class="bins-same">
                  <span class="label">{t('eda.segment.bins')}</span>
                  <p class="plain">
                    {#if all}
                      <Sentence key="eda.segment.binsOf" values={{ width: number(all.width, language), start: number(all.start, language), tail: number(all.tailFrom, language) }} names={{ field: segment.field }} />
                    {:else}
                      <Sentence key="eda.segment.binsOf.notRun" names={{ field: segment.field }} />
                    {/if}
                  </p>
                  <small>{t('eda.segment.binsSame')}</small>
                </div>
                <div class="seg-block">
                  <span class="label">{t('eda.segment.onlyRows')}</span>
                  {#if segment.filter}
                    <button type="button" class="segf" class:new={!row.result} class:on={filterFor === segment.key} title={t('eda.segment.change')} aria-haspopup="dialog" onclick={() => (filterFor = segment.key)}>
                      <Icon name="funnel" /><span><code>{segment.filter.field}</code> {criteriaSaid(segment.filter, language)}</span><Icon name="pencil-simple" />
                    </button>
                    {#if !row.result}<small>{t('eda.segment.added', { run: runWord })}</small>{/if}
                  {:else}
                    <button type="button" class="add-rule" class:on={filterFor === segment.key} aria-haspopup="dialog" onclick={() => (filterFor = segment.key)}><Icon name="plus" />{t('eda.segment.addFilter')}</button>
                    <p class="needs"><Icon name="warning-circle-fill" /><span>{t('eda.segment.needs', { run: runWord })}</span></p>
                  {/if}
                </div>
              {:else if probe === 'distributionOfNumbers'}
                {@const now = binsOf(row.subject)}
                <label class="field">
                  <span class="label">{t('eda.params.bins.width')}</span>
                  <input {...NO_PASSWORD_MANAGER} type="number" min="0" step="any" aria-label={t('eda.params.bins.widthOf', { field: row.subject })} value={now.width} placeholder={t('eda.params.bins.auto')} oninput={(event) => setBin(row.subject, 'width', event.currentTarget.value)} />
                </label>
                <label class="field">
                  <span class="label">{t('eda.params.bins.tail')}</span>
                  <input {...NO_PASSWORD_MANAGER} type="number" step="any" aria-label={t('eda.params.bins.tailOf', { field: row.subject })} value={now.tailFrom} placeholder={t('eda.params.bins.auto')} oninput={(event) => setBin(row.subject, 'tailFrom', event.currentTarget.value)} />
                </label>
                <small>{t('eda.params.bins.from', { start: number(now.start, language) })} {t('eda.params.bins.about')}</small>
                <!-- The row of a number on all rows takes no filter: it counts for complete (DEC-ED-70). -->
                <div class="seg-block">
                  <span class="label">{t('eda.segment.onlyRows')}</span>
                  <p><Sentence key="eda.segment.allRows" names={{ field: row.subject }} /></p>
                </div>
              {:else if probe === 'distributionOfCategories'}
                <span class="label">{t('eda.params.weighedBy')}</span>
                {#if weighers.length > 0}
                  <select {...NO_PASSWORD_MANAGER} aria-label={t('eda.params.weighedBy')} bind:value={weighedChoice}>
                    {#each weighers as one (one)}<option value={one}>{t('eda.params.categories.sum', { field: one })}</option>{/each}
                    <option value="">{t('eda.params.categories.rows')}</option>
                  </select>
                  <small>
                    {t('eda.params.categories.weighedBy')}{#if addingRole}{' '}{t('eda.params.categories.rowsAlike')}{/if}{#if unique}{' '}<Sentence key="eda.params.categories.unique" names={{ field: unique }} />{/if}
                  </small>
                {:else}
                  <p>{t('eda.params.categories.rows')}</p>
                  <small>{t('eda.params.categories.noSum')}</small>
                {/if}
                <small>{t('eda.params.categories.shows')}</small>
              {:else if probe === 'disguisedNulls'}
                <EdaDisguisedLists {lists} kind={kindIn(row.subject)} onchange={(next) => (lists = next)} />
              {:else if relations}
                {@const lists = listsOf(row.subject)}
                {@const relation = relationOf(row.subject)}
                {#if lists}
                  <EdaRelationsMatch
                    field={lists}
                    selected={selectedOf(row.subject)}
                    changed={changedOf(row.subject)}
                    onselect={(one) => (picked = { ...picked, [row.subject]: one })}
                    ondetails={summaryOf ? (list) => (details = { field: row.subject, list }) : undefined}
                    onlistquery={onlistquery ? (list) => openList(list) : undefined}
                    asked={listAsks.get(lists.identity) ?? null}
                    onask={talk ? () => (talking = { ask: { field: row.subject, identity: lists.identity, entity: entityOf(lists.identity) } }) : undefined}
                    onrequest={talk ? () => (talking = { ask: null }) : undefined}
                  />
                {:else if relLists === undefined}
                  <Loading />
                {:else}
                  <p>{t('eda.rel.match.failed')}</p>
                {/if}
                {#if relation?.many}
                  <EdaRelationsBounds many={relation.many} field={row.subject} resource={view.resource.displayName} list={relation.list.displayName} busy={running} onrun={(bounds) => runBounds(row.subject, bounds)} />
                {/if}
              {:else if impossible && field}
                <EdaImpossibleRules
                  {field}
                  rules={rulesOf(row.subject)}
                  start={startOf(row.subject)}
                  result={(row.result?.data as ImpossibleResult | undefined) ?? null}
                  found={found[row.subject]}
                  ran={lastRun !== null}
                  adding={ruleFor === row.subject}
                  onchange={(next) => (ruled = { ...ruled, [row.subject]: next })}
                  onadd={() => (ruleFor = ruleFor === row.subject ? null : row.subject)}
                  onapprove={() => lookUp(row.subject, true)}
                />
              {/if}
            </div>
          {/if}
          {#if row.result && lastRun}
            <EdaResult
              {probe}
              result={row.result}
              run={lastRun}
              all={segment ? allOf(segment.field) : undefined}
              title={segment ? nameOf(row) : undefined}
              resource={view.resource}
              onchoose={(chosen) => choose(row, chosen)}
              busy={reading === row.subject}
              failed={readFailed === row.subject}
              {recorded}
              cardHref={(part) => resourcePath(id, part)}
              digHref={(selection) => digPath(id, selection, probe)}
              {go}
              onfinding={onquery ? (finding) => openInQuery({ field: row.subject, finding }) : undefined}
              onfield={onquery ? () => openInQuery({ field: row.subject }) : undefined}
              onlist={onlistquery && relations ? () => { const ran = relationOf(row.subject); if (ran) void openList(ran.list); } : undefined}
            />
          {:else if relations && unlisted.includes(row.subject)}
            <!-- A field without a list: not covered, and why, without naming what the User may not see (DEC-ED-60). -->
            {@const lists = listsOf(row.subject)}
            <section class="rel-card" aria-label={t('eda.rel.nolist.label', { field: row.subject })}>
              {@render kindLine(row.subject)}
              <div class="middle">
                <Icon name="link-break" />
                <p><Sentence key="eda.rel.nolist.text" names={{ entity: entityOf(lists?.identity ?? '') }} /></p>
                <p class="quiet">{t('eda.rel.nolist.after')}{#if listAsks.has(lists?.identity ?? '')}{' '}{t('eda.rel.nolist.asked')}{/if}</p>
              </div>
            </section>
          {:else if relations}
            <section class="rel-card" aria-label={t('eda.row.notRun.label', { field: row.title.join(', ') })}>
              {@render kindLine(row.subject)}
              <div class="middle"><p class="quiet">{t('eda.rel.notRun')}</p></div>
            </section>
          {:else}
            <!-- A field not run yet: a text in the middle of its card, nothing else (DEC-UX-385). -->
            <section class="not-run-card" aria-label={t('eda.row.notRun.label', { field: nameOf(row) })}><p>{t(segment && !segment.filter ? 'eda.segment.notRun' : 'eda.row.notRun')}</p></section>
          {/if}
        </div>
      </section>
    {/each}
  </div>
  {#if probe !== 'grainHolds' && (addable.length > 0 || segmentable)}
    <button type="button" class="add-row" onclick={addRow}><Icon name="plus" />{t(dates ? 'eda.params.addDate' : 'eda.params.addField')}</button>
  {/if}

  {#if sheet && recorder}
    {@const open = rows.find((row) => row.subject === sheet?.subject)}
    {#if open?.result}
      <EdaReadingSheet
        {id}
        resourceName={view.resource.displayName}
        {probe}
        subject={open.subject}
        name={open.segment ? nameOf(open) : open.title.join(' + ')}
        reading={sheet.reading}
        conclusion={cardConclusion(probe, open.result, view.resource, language, open.segment ? allOf(open.segment.field) : undefined)}
        fields={cardFields}
        dateField={card?.card.dateField ?? null}
        recorded={recordedOf(open.subject) ?? { gaps: [], pitfalls: [] }}
        scope={proposedScope(probe, open.result)}
        fits={fitsRecord(probe)}
        fresh={sheet.fresh}
        {recorder}
        onsaved={(close) => {
          readCard();
          if (close) sheet = null;
        }}
        onclose={() => (sheet = null)}
      />
    {/if}
  {/if}

  {#if ruleFor && impossible}
    {@const field = fieldsByName.get(ruleFor)}
    {#if field}
      <EdaRuleWindow
        {field}
        rules={rulesOf(field.name)}
        fields={view.resource.fields}
        {known}
        ran={lastRun !== null}
        probe={name}
        onadd={(rule) => {
          ruled = { ...ruled, [field.name]: withRule(rulesOf(field.name), rule) };
          ruleFor = null;
        }}
        onclose={() => (ruleFor = null)}
      />
    {/if}
  {/if}

  {#if filterFor !== null && numbers}
    {@const editing = segments.find((one) => one.key === filterFor)}
    {#if editing}
      <EdaSegmentWindow
        field={editing.field}
        filter={editing.filter}
        fields={view.resource.fields}
        probe={name}
        ran={lastRun !== null}
        {found}
        taken={segments.filter((one) => one.key !== editing.key && one.field === editing.field && one.filter).map(subjectOf)}
        onlook={(field, approved) => void lookUp(field, approved)}
        onsave={(filter) => {
          segments = segments.map((one) => (one.key === editing.key ? { ...one, filter } : one));
          filterFor = null;
        }}
        onclose={() => (filterFor = null)}
      />
    {/if}
  {/if}

  {#if details && summaryOf}
    <ResourceSummaryWindow
      table={{ id: details.list.id, name: details.list.displayName, fullName: '', other: true }}
      load={summaryOf}
      meta={t('eda.rel.details.meta', { field: details.field })}
      stays={t('eda.rel.details.stays')}
      onclose={() => (details = null)}
    />
  {/if}

  {#if talking && talk}
    <!-- The Messages of the Resource, on the form of a Request for a list or on the Request sent (DEC-ED-60). -->
    <MessagesSheet
      writes={talk.writes}
      subject={{ kind: 'resource', id, name: view.resource.displayName }}
      meta={`${SUBJECT_TITLES.resource}${view.resource.collection ? ` · ${view.resource.collection.name}` : ''}`}
      owner={view.resource.collection ? talk.ownerOf(view.resource.collection.id) : null}
      messages={threads}
      client={talk.client}
      onchanged={() => {
        readThreads();
        talk?.onchanged?.();
      }}
      onclose={() => (talking = null)}
      ask={talking.ask}
      onasked={() => {
        if (talking) talking = { ask: null };
        readThreads();
        readLists();
      }}
      decides={talk.decides}
    />
  {/if}

  {#if removing}
    <AlertBox
      title={t('eda.remove.title', { field: removingName, probe: name })}
      action={t('eda.remove.action')}
      busy={removingBusy}
      onaction={remove}
      oncancel={() => {
        removing = null;
        removingSegment = null;
      }}
      what={goneItems.length > 0 ? goneWhat : undefined}
      after={goneItems.some((item) => item.issue) || removeFailed ? goneAfter : undefined}
    >
      <p>{t(!removingRan ? 'eda.remove.notRun' : goneItems.length > 0 ? 'eda.remove.recorded' : 'eda.remove.result')}</p>
    </AlertBox>
  {/if}
{/if}

<style>
  .back { display: inline-flex; align-items: center; gap: 5px; margin-bottom: 10px; font-size: var(--text-small); color: var(--text-secondary); text-decoration: none; }
  .back:hover span { text-decoration: underline; text-underline-offset: 3px; }
  .head { display: flex; flex-direction: column; gap: 2px; margin-bottom: 14px; }
  .head h2 { font-size: 20px; font-weight: var(--weight-medium); margin: 0; }
  /* The introduction box: the drawing of its card, then Why, What and What you get (DEC-UX-385). */
  .intro { display: grid; grid-template-columns: 240px repeat(3, minmax(0, 1fr)); gap: 22px; align-items: start; padding: 16px; border-radius: var(--radius-md); box-shadow: inset 0 0 0 1px var(--tint-active); }
  .intro h3 { font-size: var(--text-small); font-weight: var(--weight-medium); margin: 0 0 4px; }
  .intro p { margin: 0; font-size: var(--text-small); line-height: 1.55; color: var(--text-secondary); }
  .intro p.quiet { margin-top: 8px; font-size: var(--text-meta); color: var(--text-muted); }
  /* Replay stands in a strip of its own above the drawing, clear of the names of its columns. */
  .drawing { margin: 0; padding: 26px 8px 8px; border-radius: var(--radius-sm); background: var(--surface-sub); position: relative; }
  .replay { position: absolute; right: 8px; top: 6px; display: inline-flex; gap: 4px; align-items: center; border: 0; background: none; cursor: pointer;
    font: var(--text-meta) var(--font-family); color: var(--text-muted); padding: 2px 6px; border-radius: var(--radius-pill); }
  .replay:hover { color: var(--text-primary); background: var(--tint-hover); }
  /* The line of the run (DEC-UX-397). */
  .runline { display: flex; align-items: flex-start; gap: 16px; margin: 18px 0 12px; }
  .runline .said { flex: 1; min-width: 0; }
  .not-run { display: inline-flex; align-items: center; font-size: var(--text-meta); font-weight: var(--weight-medium); padding: 2px 9px; border-radius: var(--radius-pill); outline: 1.5px dashed var(--text-muted); outline-offset: -1.5px; color: var(--text-secondary); }
  .conclusion { font-size: 15px; line-height: 1.5; margin: 8px 0 2px; }
  .waiting { margin: 0; font-size: var(--text-small); color: var(--text-secondary); }
  .waiting b { color: var(--signal-warn); font-weight: var(--weight-medium); }
  .run { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; justify-content: flex-end; flex: none; max-width: 60%; }
  .notes { display: grid; gap: 6px; margin: -4px 0 12px; }
  .note { display: flex; gap: 6px; align-items: flex-start; margin: 0; font-size: var(--text-small); line-height: 1.5; color: var(--signal-warn); }
  .note.quiet { color: var(--text-secondary); }
  .note :global(.icon) { margin-top: 3px; flex: none; }
  /* A row per field: grey, its title the field and what it is, with its tools in the top right corner. */
  .rows { display: flex; flex-direction: column; gap: 10px; }
  .row { padding: 10px 12px 12px; border-radius: var(--radius-md); background: var(--surface-sub); }
  /* A row that waits for a reading: the dashed edge and the warm colour go around the whole row (DEC-UX-385). */
  .row.open { background: color-mix(in srgb, var(--signal-warn) 7%, var(--surface-sub)); outline: 1.5px dashed var(--signal-warn); outline-offset: -1.5px; }
  .row-head { display: flex; align-items: center; gap: 8px; min-height: 32px; padding: 0 0 8px 4px; }
  .row-head > :global(.icon) { color: var(--text-muted); }
  .row-head code { font-family: var(--font-mono); font-size: 14px; font-weight: var(--weight-medium); }
  .row-head .plus { margin: 0 6px; color: var(--text-muted); font-size: var(--text-small); }
  .row-head small { font-size: var(--text-meta); color: var(--text-muted); white-space: nowrap; }
  /* A segment: a row of its own, under the rows of its number, tied to it by a line (DEC-ED-70). */
  .row.seg { margin-left: 30px; position: relative; }
  .row.seg::before { content: ''; position: absolute; left: -20px; top: -10px; width: 14px; height: 35px; border-bottom-left-radius: 8px;
    border-left: 1.5px solid color-mix(in srgb, var(--text-muted) 55%, transparent); border-bottom: 1.5px solid color-mix(in srgb, var(--text-muted) 55%, transparent); }
  .seg-name { font-size: 14px; font-weight: var(--weight-medium); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
  .seg-name.to-give { font-weight: var(--weight-regular); color: var(--text-muted); }
  .tools { margin-left: auto; display: inline-flex; align-items: center; gap: 2px; }
  .needed { font-size: var(--text-meta); color: var(--text-muted); padding-right: 6px; }
  .pick { font: var(--weight-medium) 14px var(--font-mono); padding: 4px 8px; border: 0; border-radius: var(--radius-sm); background: var(--surface-solid); box-shadow: inset 0 0 0 1px var(--tint-active); color: var(--text-primary); }
  .row-body { display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; align-items: start; }
  .settled .row-body { grid-template-columns: 260px minmax(0, 1fr); }
  /* The rules of Impossible values need a little more room (FR-ED-25). */
  .settled.ruled .row-body { grid-template-columns: 280px minmax(0, 1fr); }
  /* The settings of a field, on the grey of its row. */
  .settings { padding: 2px 4px; font-size: var(--text-small); color: var(--text-secondary); min-width: 0; }
  .settings .label { display: block; margin: 10px 0 4px; font-size: var(--text-meta); color: var(--text-muted); }
  .settings .label:first-child, .settings .field:first-child .label { margin-top: 0; }
  .settings p { margin: 0; line-height: 1.5; font-size: var(--text-meta); color: var(--text-muted); }
  .settings small { display: block; margin-top: 6px; font-size: var(--text-meta); line-height: 1.5; color: var(--text-muted); }
  .settings .field { display: block; }
  .settings input[type='number'], .settings select { box-sizing: border-box; width: 100%; padding: 6px 10px; border: 0; border-radius: var(--radius-sm); background: var(--surface-solid);
    box-shadow: inset 0 0 0 1px var(--tint-active); font: var(--text-small) var(--font-family); color: var(--text-primary); }
  /* The bins of a segment, those of its number, and the filter of a row under them (DEC-ED-70, DEC-ED-71). */
  .bins-same p.plain { font-size: var(--text-small); line-height: 1.45; color: var(--text-secondary); }
  .seg-block { margin-top: 14px; padding-top: 12px; border-top: 1px solid var(--tint-active); }
  .seg-block .label { margin-top: 0; }
  .settings code, .seg-block :global(.mono), .bins-same :global(.mono) { font-family: var(--font-mono); font-size: 11.5px; color: var(--text-secondary); }
  .segf { all: unset; box-sizing: border-box; cursor: pointer; display: flex; align-items: flex-start; gap: 8px; width: 100%; padding: 7px 9px; border-radius: var(--radius-sm); background: var(--surface-solid);
    box-shadow: inset 0 0 0 1px var(--tint-active); font-size: var(--text-small); line-height: 1.45; color: var(--text-primary); }
  .segf > span { flex: 1; min-width: 0; }
  .segf > :global(.icon) { margin-top: 3px; color: var(--text-muted); flex: none; }
  .segf:hover, .segf.on { box-shadow: inset 0 0 0 1.5px var(--text-secondary); }
  .segf:focus-visible { outline: 2px solid var(--text-secondary); outline-offset: 2px; }
  .segf.new { background: color-mix(in srgb, var(--col-teal) 10%, var(--surface-solid)); }
  .segf code { font-size: 12px; color: var(--text-primary); }
  .needs { display: flex; gap: 6px; align-items: flex-start; margin: 10px 0 0; font-size: var(--text-meta); line-height: 1.45; color: var(--signal-warn); }
  .needs :global(.icon) { margin-top: 2px; flex: none; }
  .add-rule { all: unset; box-sizing: border-box; cursor: pointer; display: inline-flex; gap: 6px; align-items: center; margin: 0 0 0 -8px; padding: 4px 8px; border-radius: var(--radius-pill);
    font-size: var(--text-meta); color: var(--text-secondary); }
  .add-rule:hover, .add-rule.on { background: var(--tint-hover); color: var(--text-primary); }
  .add-rule:focus-visible { outline: 2px solid var(--text-secondary); }
  .check { display: flex; gap: 8px; align-items: flex-start; padding: 2px 0; }
  .check :global(.icon) { margin-top: 3px; color: var(--text-primary); }
  .check input { margin: 3px 0 0; accent-color: var(--text-primary); }
  label.check { cursor: pointer; }
  .not-run-card { display: flex; align-items: center; justify-content: center; min-height: 180px; padding: 16px; text-align: center; border-radius: var(--radius-md);
    background: var(--surface-solid); box-shadow: 0 0 0 1px var(--tint-active); }
  .not-run-card p { margin: 0; font-size: var(--text-small); color: var(--text-muted); }
  /* Relationships hold, not run or without a list: its kind on the first line, a text in the middle (DEC-UX-407). */
  .rel-card { min-width: 0; border-radius: var(--radius-md); background: var(--surface-solid); box-shadow: 0 0 0 1px var(--tint-active); }
  .rel-card .middle { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; min-height: 150px; padding: 16px 24px; text-align: center; }
  .rel-card .middle > :global(.icon) { font-size: 20px; color: var(--text-muted); }
  .rel-card .middle p { margin: 0; max-width: 440px; font-size: var(--text-small); line-height: 1.5; color: var(--text-secondary); }
  .rel-card .middle p.quiet { font-size: var(--text-meta); color: var(--text-muted); }
  .add-row { display: flex; align-items: center; justify-content: center; gap: 8px; width: 100%; margin-top: 12px; padding: 14px; border-radius: var(--radius-md); background: none; cursor: pointer;
    border: 1.5px dashed color-mix(in srgb, var(--text-muted) 55%, transparent); color: var(--text-secondary); font: var(--weight-medium) var(--text-small) var(--font-family); }
  .add-row:hover { background: var(--tint-hover); }
  .add-row:focus-visible { outline: 2px solid var(--text-secondary); outline-offset: 2px; }
  .gone { display: flex; gap: 8px; align-items: baseline; }
  .gone :global(.issue) { margin-right: 0; flex: none; }
  .badge { flex: none; display: inline-flex; align-items: center; font-size: var(--text-meta); font-weight: var(--weight-medium); padding: 0 7px; border-radius: var(--radius-pill); background: var(--tint-active); color: var(--text-secondary); }
  .failed { color: var(--signal-warn); }
  .empty { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; min-height: 420px; padding: 24px; text-align: center;
    border-radius: var(--radius-md); border: 1.5px dashed color-mix(in srgb, var(--text-muted) 45%, transparent); color: var(--text-secondary); }
  .empty > :global(.icon) { font-size: 30px; color: var(--text-muted); }
  .empty b { font-weight: var(--weight-medium); color: var(--text-primary); }
  .empty p { margin: 0; max-width: 40ch; font-size: var(--text-small); line-height: 1.5; }
  @media (max-width: 1100px) {
    .intro { grid-template-columns: 200px 1fr 1fr; }
    .intro > :last-child { grid-column: 2 / -1; }
  }
  @media (max-width: 1000px) {
    .settled .row-body { grid-template-columns: 1fr; }
    .runline { flex-direction: column; }
    .run { max-width: none; justify-content: flex-start; }
  }
</style>
