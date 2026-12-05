<script lang="ts">
  import {
    anyValueOf,
    type BehindLimit,
    DISGUISED_DEFAULTS,
    DISGUISED_NINES,
    PROBES,
    ruleKindOf,
    segmentsOf,
    type CategoriesResult,
    type DisguisedLists,
    type DistributionResult,
    type EdaView,
    type ImpossibleResult,
    type ImpossibleRule,
    isDateRangeV2,
    isVolumeV2,
    type DateRangeResult,
    type OpenInQueryAsk,
    type OwnerReading,
    type ProbeKey,
    type RelationshipListsAnswer,
    type RelationshipsResult,
    type Selection,
    type VolumeResult,
  } from '@datahub/contracts/eda';
  import { kindOf } from '@datahub/contracts/model-types';
  import RunButton from '@datahub/ui/components/RunButton.svelte';
  import AlertBox from '@datahub/ui/containers/AlertBox.svelte';
  import { formatBytes } from '@datahub/ui/foundations/bytes.js';
  import { NO_PASSWORD_MANAGER } from '@datahub/ui/foundations/fields.js';
  import Icon from '@datahub/ui/foundations/Icon.svelte';
  import Sentence from '@datahub/ui/foundations/Sentence.svelte';
  import { currentLanguage, t } from '@datahub/ui/foundations/texts.svelte.js';
  import { day } from '@datahub/ui/foundations/when.js';
  import Button from '@datahub/ui/primitives/Button.svelte';
  import Loading from '@datahub/ui/primitives/Loading.svelte';
  import { untrack } from 'svelte';
  import { Refused } from '../lib/api.js';
  import type { Field, ResourceDetail } from '../lib/catalogue.js';
  import {
    disguisedListsOf,
    type EdaClient,
    type EdaRecorder,
    fitsRecord,
    type FoundValues,
    number,
    OWNER_READINGS,
    PROBE_ABOUT,
    PROBE_TEXTS,
    proposedScope,
    type Recorded,
    recordedFrom,
    RULE_TEXTS,
    ruleless,
    rulesStart,
    type RunAsk,
    sameLists,
    sameRules,
    STEP_TEXTS,
    waitsForReading,
    withRule,
  } from '../lib/eda.js';
  import { CELL_LOOK, type CellState, cellState, countsOf, groupOf, needsYou, neededOn, nextOn, pagerOf, probeOf, resultOf, subjectOf } from '../lib/edaV2.js';
  import { cardConclusion } from '../lib/edaWords.js';
  import { when } from '../lib/moment.js';
  import { digPath, type EdaPart, type EdaSheetHow, resourcePath } from '../lib/routes.js';
  import EdaDateRangeV2 from './EdaDateRangeV2.svelte';
  import EdaDisguisedLists from './EdaDisguisedLists.svelte';
  import EdaDrawing from './EdaDrawing.svelte';
  import EdaImpossibleRules from './EdaImpossibleRules.svelte';
  import EdaReadingSheet from './EdaReadingSheet.svelte';
  import EdaRelationsBounds from './EdaRelationsBounds.svelte';
  import EdaRelationsMatch from './EdaRelationsMatch.svelte';
  import EdaResult from './EdaResult.svelte';
  import EdaRuleWindow from './EdaRuleWindow.svelte';
  import EdaVolumeV2 from './EdaVolumeV2.svelte';

  /**
   * edaV2, the page of one cell on the tab EDA of a Resource (docs/design/screens/edav2-resource.html): one EDA-Probe
   * applied to one field, in two steps on one screen, on the same eda and the same rules as the current EDA. One head
   * line: the back arrow to the grid, on the row of this field, its name on the field with the state of the cell, and on
   * the right the EDA-Probe before and after it on this field. The introduction of the current EDA, its drawing with
   * Replay, Why, What and What you get, folds; open in the first step, folded in the second. The first step is the form
   * of its settings for this field; once it ran, the second: the settings in a pane on the left, folded to what was
   * chosen, with Run again and Take it off; the result as the current EDA draws it in the middle (the charts of v1, to be
   * redesigned probe by probe), and under it the next steps: the reading, and where to go.
   *
   * eda keeps an EDA-Probe on the fields of its last run: a run of this cell runs the EDA-Probe on every field it is set
   * on, this one added, with their own settings, so that no other cell loses its result. A reading stays with its field.
   */
  let {
    view,
    probe,
    field: name,
    client,
    onview,
    go,
    onquery,
    part,
    recorder,
    gridHref,
    hrefOf,
  }: {
    view: EdaView;
    probe: ProbeKey;
    /** The name of the field of the cell. */
    field: string;
    client: EdaClient;
    /** The EDA as eda answers it after a run, a reading or a field taken off. */
    onview: (view: EdaView) => void;
    /** Goes to an address of the app, for Dig into a value chosen from a menu. */
    go?: (path: string) => void;
    /**
     * Opens the EDA-Probe in Query as the User's own query (DEC-ED-43 to DEC-ED-45), for a User who may make queries; for
     * a part of a result of edaV2, with that part, for the address, and whether it runs as its sheet opens (DEC-ED-86).
     */
    onquery?: (ask: OpenInQueryAsk, how?: EdaSheetHow) => Promise<void>;
    /** The part of its result the address names, shown again as the page opens (DEC-ED-86, DEC-ED-92). */
    part?: EdaPart;
    /** The Resource Card and Messages, for what follows a reading. */
    recorder?: EdaRecorder;
    /** The grid, on the row of this field. */
    gridHref: string;
    /** The page of another cell. */
    hrefOf: (probe: ProbeKey, field: string) => string;
  } = $props();

  const LEVELS = { must: 'eda.level.must', should: 'eda.level.should', could: 'eda.level.could' } as const;
  const language = $derived(currentLanguage());
  const id = $derived(view.resource.id);
  const spec = $derived(PROBES[probe]);
  const shown = $derived(probeOf(view, probe));
  const probeName = $derived(t(PROBE_TEXTS[probe]));
  const field = $derived(view.resource.fields.find((one) => one.name === name));
  const fieldsByName = $derived(new Map(view.resource.fields.map((one) => [one.name, one] as const)));
  const grain = $derived(view.resource.fields.filter((one) => one.grain).map((one) => one.name));
  const about = $derived(PROBE_ABOUT[probe]);
  const cellNow = $derived<CellState>(field ? cellState(view, probe, field) : 'na');
  const result = $derived(resultOf(view, probe, name));
  const lastRun = $derived(shown?.lastRun ?? null);
  /** The last run as it ran on this field: each field keeps the result of its own last run (DEC-ED-77). */
  const ownRun = $derived(lastRun && result?.ran ? { ...lastRun, ranAt: result.ran.at, ranBy: result.ran.by, bytes: result.ran.bytes } : lastRun);
  const subject = $derived(subjectOf(probe, name));
  /** The fields that share its result: the Grain on The Grain holds. */
  const group = $derived(groupOf(view, probe, name));
  const partners = $derived(group.filter((one) => one !== name));
  const level = $derived(shown?.level ?? spec.levels[view.resource.modelType ?? 'other'] ?? 'could');
  const needed = $derived(neededOn(view, probe, name));

  // ----------------------------------------------------------------------------------------------------------------
  // Where it stands: the EDA-Probe before and after it on this field, what needs the User next, and the count of the tab.
  const pager = $derived(field ? pagerOf(view, probe, field) : null);
  const next = $derived(field ? nextOn(view, probe, field) : null);
  const waitingAll = $derived(needsYou(countsOf(view)));
  const stateOf = (other: ProbeKey): CellState => (field ? cellState(view, other, field) : 'na');

  // ----------------------------------------------------------------------------------------------------------------
  // The fields a run is set on: those the EDA-Probe is set on, this one added; the Grain for The Grain holds. It runs
  // on this field alone, the Grain for The Grain holds: the other fields keep their results (DEC-ED-77).
  const runFields = $derived(probe === 'grainHolds' ? grain : [...new Set([...(shown?.added ? shown.fields : []), name])]);
  const runOn = $derived(probe === 'grainHolds' ? grain : [name]);
  const fresh = $derived(!(shown?.added && (probe === 'grainHolds' || shown.fields.includes(name))));
  /** Date range and Volume over time on a Resource whose model type names no date: they wait, or run on dates added. */
  const blocked = $derived(shown?.applies.block && !(shown.applies.block === 'noRoleDate' && (probe === 'dateRange' || probe === 'volumeOverTime')) ? shown.applies.block : null);

  // The fields that add up, for an aggregate or a fact: what Distribution of categories can weigh by (DEC-ED-33).
  const addingRole = $derived(view.resource.modelType === 'aggregate' ? 'addsUp' : view.resource.modelType === 'fact' ? 'measure' : null);
  const adding = $derived(view.resource.fields.filter((one) => addingRole !== null && one.role === addingRole));

  // Distribution of categories: what it weighs each value by (DEC-ED-33).
  const weighers = $derived.by(() => {
    const names = adding.map((one) => one.name);
    const set = shown?.params.weighedBy;
    return typeof set === 'string' && !names.includes(set) ? [...names, set] : names;
  });
  const weighedNow = $derived.by((): string | null => {
    const set = shown?.params.weighedBy;
    if (typeof set === 'string' || set === null) return set;
    const ran = ((result ?? lastRun?.results[0])?.data as CategoriesResult | undefined)?.weighedBy;
    if (ran !== undefined) return ran;
    return (adding.find((one) => one.keyField) ?? adding[0])?.name ?? null;
  });
  let weighedChoice = $state<string>(untrack(() => weighedNow ?? ''));
  const weighed = $derived(weighedChoice === '' ? null : weighedChoice);

  // Volume over time and Date range of edaV2 (DEC-ED-81 to DEC-ED-94): their results drawn on this page, a result made
  // before them drawn as the current EDA draws it. The fields of the Resource, for the sentence of the Row filter.
  const volumeV2 = $derived.by(() => {
    const data = result?.data as VolumeResult | undefined;
    return probe === 'volumeOverTime' && data && isVolumeV2(data) ? data : null;
  });
  const dateRangeV2 = $derived.by(() => {
    const data = result?.data as DateRangeResult | undefined;
    return probe === 'dateRange' && data && isDateRangeV2(data) ? data : null;
  });
  const filterFields = $derived(view.resource.fields.map((one) => ({ name: one.name, type: one.dataType ?? 'STRING' })));
  /** Date range: Behind when older than as chosen at the head of its chart, until the next run keeps it (DEC-ED-90). */
  let limitChoice = $state<BehindLimit | null>(null);
  const limitRan = $derived(dateRangeV2?.limit ?? null);
  const limitNow = $derived(limitChoice ?? limitRan);
  const limitChanged = $derived(limitChoice !== null && limitChoice !== limitRan);
  /** The setting in words, as the settings pane says it: as it holds once it ran, else that it follows the step. */
  const behindWords = $derived(limitNow ? t('edaV2.dr.limit', { limit: limitNow }) : t('edaV2.set.behind.default'));
  const digOf = (selection: Selection) => digPath(id, selection, probe);
  /** Zoom into this on a part of a result of edaV2: its query in the query sheet, the part kept in the address (DEC-ED-86). */
  const zoomPart = (finding: { label: string; selection: Selection }, at: EdaPart, run: boolean) => void openInQuery({ field: name, finding }, { part: at, run });

  // Disguised nulls: the values it looks for, kept for the EDA as a whole (DEC-ED-35).
  let lists = $state<DisguisedLists>(untrack(() => disguisedListsOf(shown?.params)));
  const kindIn = $derived.by(() => {
    const kind = kindOf(field?.dataType ?? null);
    return kind === 'text' || kind === 'date' || kind === 'number' ? kind : 'other';
  });

  // Distribution of numbers: the bins of this field (DEC-ED-24); its segments stay as the current EDA sets them.
  let bins = $state<{ width?: string; tailFrom?: string }>({});
  const setTo = (part: 'width' | 'tailFrom', one: string): number | undefined => {
    const value = shown?.params[part];
    return typeof value === 'number' ? value : typeof value === 'object' && value !== null ? (value as Record<string, number>)[one] : undefined;
  };
  const ranBins = $derived(result?.data as DistributionResult | undefined);
  const binsNow = $derived({
    width: bins.width ?? String(setTo('width', name) ?? ranBins?.width ?? ''),
    tailFrom: bins.tailFrom ?? String(setTo('tailFrom', name) ?? ranBins?.tailFrom ?? ''),
    start: ranBins?.start ?? 0,
  });
  const segments = $derived(probe === 'distributionOfNumbers' ? segmentsOf(shown?.params).filter((one) => one.field === name) : []);

  // Impossible values: the rules of this field (FR-ED-25), as changed here, else as kept, else Data Hub's (DEC-ED-28).
  const impossible = $derived(probe === 'impossibleValues');
  let ruled = $state<ImpossibleRule[] | null>(null);
  const startOf = (one: string): ImpossibleRule[] => {
    const known = fieldsByName.get(one);
    return known ? rulesStart(known, shown?.params) : [];
  };
  const rulesOf = (one: string): ImpossibleRule[] => (one === name && ruled ? ruled : startOf(one));
  /** A field it runs on without a rule: the run waits for one (DEC-ED-30), as eda waits only for the fields it runs on. */
  const unruled = $derived(impossible ? ruleless(runOn, rulesOf) : []);
  let needsRule = $state<string[]>([]);
  let ruleOpen = $state(false);
  let found = $state<Record<string, FoundValues>>({});
  async function lookUp(one: string, approved = false): Promise<void> {
    found = { ...found, [one]: { state: 'looking' } };
    try {
      const answer = await client.values(id, one, approved);
      found = { ...found, [one]: answer.state === 'refused' ? { state: 'refused', reason: answer.reason || t('eda.run.refused.unknown') } : answer };
    } catch (error) {
      console.error(`The values of ${one} could not be looked up`, error);
      found = { ...found, [one]: { state: 'failed' } };
    }
  }
  $effect(() => {
    if (!impossible || !field) return;
    // A text that holds Any value can be true has no values to tick: they are not read (DEC-ED-57).
    if (ruleKindOf(field) === 'text' && !result && !anyValueOf(rulesOf(name)) && untrack(() => found[name]) === undefined) void untrack(() => lookUp(name));
  });
  /** The values of the texts as Data Hub found them, for the value of a condition. */
  const known = $derived(
    Object.fromEntries(
      view.resource.fields.flatMap((one) => {
        const ran = lastRun?.results.find((candidate) => candidate.subject === one.name)?.data as ImpossibleResult | undefined;
        const lookedUp = found[one.name];
        const values = impossible && ran?.texts ? ran.texts.top.map((value) => value.value) : lookedUp?.state === 'ran' ? lookedUp.values.map((value) => value.value) : [];
        return values.length > 0 ? [[one.name, values] as const] : [];
      }),
    ),
  );

  // Relationships hold: the lists this field can be matched against (DEC-ED-50), and the bounds of a many to many (DEC-ED-65).
  const relations = $derived(probe === 'relationshipsHold');
  let relLists = $state<RelationshipListsAnswer | null | undefined>(undefined);
  function readLists(): void {
    if (!relations) return;
    client.lists(id).then(
      (answer) => (relLists = answer),
      (error: unknown) => {
        console.error(`The lists of the fields of ${id} could not be read`, error);
        relLists = null;
      },
    );
  }
  $effect(() => untrack(readLists));
  let picked = $state<string | null>(null);
  let bounds = $state<{ left: number[]; right: number[] } | null>(null);
  const myLists = $derived(relLists?.fields.find((one) => one.field === name));
  const selected = $derived(picked ?? myLists?.chosen ?? myLists?.proposed ?? null);
  const relation = $derived(relations ? (result?.data as RelationshipsResult | undefined) : undefined);
  const listChanged = $derived(relation !== undefined && selected !== null && selected !== relation.list.id);
  const unlisted = $derived(relations && relLists !== undefined && relLists !== null && myLists?.lists.length === 0);

  /** The parameters of the run, as eda takes them: the kept ones of the other fields, with what changed here. */
  const params = $derived.by((): Record<string, unknown> | undefined => {
    if (probe === 'disguisedNulls') return shown?.params.lists !== undefined || !sameLists(lists, DISGUISED_DEFAULTS) ? { lists: $state.snapshot(lists) } : undefined;
    // Date range: Behind when older than of this field, once chosen at the head of its chart (DEC-ED-90); eda keeps the rest.
    if (probe === 'dateRange') return limitChanged && limitChoice ? { behind: { [name]: limitChoice } } : undefined;
    if (probe === 'distributionOfCategories') return shown?.params.weighedBy !== undefined || weighed !== weighedNow ? { weighedBy: weighed } : undefined;
    if (probe === 'impossibleValues') return { rules: Object.fromEntries(runFields.map((one) => [one, $state.snapshot(rulesOf(one))])) };
    if (probe === 'relationshipsHold') {
      // Only what changed: eda keeps the rest (DEC-ED-50, DEC-ED-65).
      const set = { ...(picked !== null && picked !== myLists?.chosen ? { lists: { [name]: picked } } : {}), ...(bounds ? { bounds: { [name]: $state.snapshot(bounds) } } : {}) };
      return Object.keys(set).length > 0 ? set : undefined;
    }
    if (probe !== 'distributionOfNumbers') return undefined;
    const per = (part: 'width' | 'tailFrom') =>
      Object.fromEntries(
        runFields.flatMap((one) => {
          const typed = one === name ? bins[part] : undefined;
          const text = typed ?? (setTo(part, one) === undefined ? undefined : String(setTo(part, one)));
          const value = text === undefined || text.trim() === '' ? Number.NaN : Number(text);
          return Number.isFinite(value) && (part !== 'width' || value > 0) ? [[one, value] as const] : [];
        }),
      );
    const width = per('width');
    const tailFrom = per('tailFrom');
    const kept = segmentsOf(shown?.params);
    const set = {
      ...(Object.keys(width).length > 0 ? { width } : {}),
      ...(Object.keys(tailFrom).length > 0 ? { tailFrom } : {}),
      ...(shown?.params.segments !== undefined ? { segments: kept } : {}),
    };
    return Object.keys(set).length > 0 ? set : undefined;
  });

  /** Whether a setting changed since its last run: Run again shows the result of the new settings. */
  const changed = $derived.by(() => {
    if (!result) return false;
    if (probe === 'disguisedNulls') return !sameLists(lists, disguisedListsOf(shown?.params));
    if (probe === 'dateRange') return limitChanged;
    if (probe === 'distributionOfCategories') return weighed !== weighedNow;
    if (probe === 'impossibleValues') return ruled !== null && !sameRules(ruled, startOf(name));
    if (probe === 'relationshipsHold') return listChanged || bounds !== null;
    if (probe === 'distributionOfNumbers') return (bins.width !== undefined && bins.width !== String(setTo('width', name) ?? ranBins?.width ?? '')) || (bins.tailFrom !== undefined && bins.tailFrom !== String(setTo('tailFrom', name) ?? ranBins?.tailFrom ?? ''));
    return false;
  });

  /** The settings in one line each, as the folded pane shows them. */
  const summary = $derived.by((): { label: string; value: string }[] => {
    if (probe === 'grainHolds') return [{ label: t('edaV2.set.grain'), value: grain.join(', ') }];
    if (probe === 'dateRange') return [{ label: t('edaV2.dr.behindWhen'), value: behindWords }];
    if (probe === 'distributionOfNumbers')
      return [
        { label: t('eda.params.bins.width'), value: binsNow.width || t('eda.params.bins.auto') },
        { label: t('eda.params.bins.tail'), value: binsNow.tailFrom || t('eda.params.bins.auto') },
      ];
    if (probe === 'distributionOfCategories') return [{ label: t('eda.params.weighedBy'), value: weighed ? t('eda.params.categories.sum', { field: weighed }) : t('eda.params.categories.rows') }];
    if (probe === 'disguisedNulls') {
      const values = kindIn === 'date' ? lists.date : kindIn === 'number' ? [...lists.number.map((one) => number(one, language)), ...(lists.ninesOnly ? [DISGUISED_NINES] : [])] : lists.text;
      return [{ label: t('edaV2.set.disguised'), value: values.length > 0 ? values.join(', ') : t('edaV2.set.empty') }];
    }
    if (probe === 'impossibleValues') {
      const rules = rulesOf(name);
      return [{ label: t('edaV2.set.rules'), value: rules.length > 0 ? rules.map((rule) => t(RULE_TEXTS[rule.kind])).join(', ') : t('edaV2.set.noRule') }];
    }
    if (probe === 'relationshipsHold') return [{ label: t('edaV2.set.matched'), value: myLists?.lists.find((one) => one.id === selected)?.displayName ?? t('edaV2.set.empty') }];
    return [];
  });

  // ----------------------------------------------------------------------------------------------------------------
  // A run: it ran, it waits for the approval of the User, or it does not run, with why.
  let running = $state(false);
  let approve = $state<number | null>(null);
  let refused = $state<string | null>(null);
  let failed = $state(false);
  /** The introduction is open in the first step and folded in the second; its drawing plays when it opens. */
  let aboutOpen = $state(untrack(() => result === null));
  let play = $state(1);
  /** The settings pane of the second step: folded to what was chosen, or open to change them. */
  let paneOpen = $state(false);
  /** Whether the page is in its second step: it ran on this field, or it runs. */
  const second = $derived(result !== null || running);

  async function run(approved = false): Promise<void> {
    if (running) return;
    running = true;
    refused = null;
    failed = false;
    needsRule = [];
    aboutOpen = false;
    const ask: RunAsk = { fields: [...runFields], runOn: [...runOn], ...(params ? { params } : {}), ...(approved ? { approve: true } : {}) };
    try {
      const answer = await client.run(id, probe, ask);
      if (answer.state === 'ran') {
        approve = null;
        ruled = null;
        limitChoice = null;
        picked = null;
        bounds = null;
        bins = {};
        paneOpen = false;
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
      console.error(`${probe} could not run on ${name}`, error);
      failed = true;
    } finally {
      running = false;
    }
  }

  // ----------------------------------------------------------------------------------------------------------------
  // The Resource Card: what was recorded from the result (DEC-ED-38), read when the page opens and after a change.
  let card = $state<ResourceDetail | null | undefined>(undefined);
  function readCard(): void {
    if (!recorder) return;
    recorder.card(id).then(
      (answer) => (card = answer),
      (error: unknown) => {
        console.error(`The Resource Card of ${id} could not be read`, error);
        card = null;
      },
    );
  }
  $effect(() => untrack(readCard));
  const recorded = $derived<Recorded | undefined>(card ? recordedFrom(card.card, probe, subject) : undefined);
  const cardFields = $derived<readonly Field[]>(
    card?.fields ?? view.resource.fields.map((one, position) => ({ name: one.name, position, dataType: one.dataType, description: '', businessDescription: '' })),
  );

  // A reading: Expected is kept at once; Known and A problem are kept, then open the sheet of a reading (DEC-UX-388).
  let reading = $state(false);
  let readFailed = $state(false);
  /** Choosing again, after a reading was given. */
  let changing = $state(false);
  let sheet = $state<{ reading: 'known' | 'problem'; fresh: boolean } | null>(null);
  async function choose(chosen: OwnerReading): Promise<void> {
    if (!result || reading) return;
    const before = result.yours?.reading ?? null;
    let kept = false;
    if (before !== chosen) {
      reading = true;
      readFailed = false;
      try {
        onview(await client.read(id, probe, subject, chosen));
        kept = true;
        readCard();
      } catch (error) {
        console.error(`The reading of ${subject || 'the table'} could not be kept`, error);
        readFailed = true;
        return;
      } finally {
        reading = false;
      }
    }
    changing = false;
    if (chosen !== 'expected' && recorder) sheet = { reading: chosen, fresh: kept };
  }
  const waits = $derived(result ? waitsForReading(probe, result, recorded) : false);
  const recordedItems = $derived([
    ...(recorded?.gaps ?? []).map((gap) => ({ id: gap.id, kind: 'gap' as const, text: gap.text })),
    ...(recorded?.pitfalls ?? []).map((pitfall) => ({ id: pitfall.id, kind: 'pitfall' as const, text: pitfall.text })),
  ]);

  // ----------------------------------------------------------------------------------------------------------------
  // Take it off this field (DEC-UX-386, DEC-ED-40): its result goes, and what was recorded from it; never the Grain,
  // nor a field the EDA-Probe needs where the current EDA keeps it.
  const removable = $derived(
    probe !== 'grainHolds' && shown?.added === true && shown.fields.includes(name) && !(shown.applies.needs.includes(name) && (impossible || relations || probe === 'dateRange' || probe === 'volumeOverTime')),
  );
  let removing = $state(false);
  let removingBusy = $state(false);
  let removeFailed = $state(false);
  async function remove(): Promise<void> {
    if (removingBusy) return;
    removingBusy = true;
    removeFailed = false;
    try {
      onview(await client.removeField(id, probe, name));
      removing = false;
      ruled = null;
      aboutOpen = true;
      readCard();
    } catch (error) {
      console.error(`${name} could not be taken off ${probe}`, error);
      removeFailed = true;
    } finally {
      removingBusy = false;
    }
  }

  // Its query in the query sheet over this page (DEC-ED-80, DEC-UX-421): Investigate in Query on this field, or the whole
  // EDA-Probe for The Grain holds; or a finding. The User's own query in the Project of the EDA (DEC-ED-43, DEC-ED-44).
  let querying = $state(false);
  let queryProblem = $state('');
  async function openInQuery(ask: OpenInQueryAsk, how?: EdaSheetHow): Promise<void> {
    if (!onquery || querying) return;
    querying = true;
    queryProblem = '';
    try {
      await (how ? onquery(ask, how) : onquery(ask));
    } catch (error) {
      console.error('The query could not be opened', error);
      queryProblem = error instanceof Refused && error.detail ? error.detail : t('edaV2.query.failed');
    } finally {
      querying = false;
    }
  }
  const ownQuery = $derived<OpenInQueryAsk>({ field: probe === 'grainHolds' ? null : name });

  const whyHere = $derived(needed ? t('edaV2.why.needed') : t(LEVELS[level]));
  const runs = $derived(spec.runs && shown?.runs !== false && about !== undefined);
</script>

{#snippet stateIcon(one: CellState)}<span class="st st-{one}"><Icon name={CELL_LOOK[one].icon} /></span>{/snippet}

{#snippet pagerLink(other: ProbeKey | null, dir: 'previous' | 'next')}
  {#if other}
    {@const otherState = stateOf(other)}
    <a class="pg to-{dir}" href={hrefOf(other, name)} rel={dir === 'previous' ? 'prev' : 'next'} title={`${t(PROBE_TEXTS[other])}: ${t(CELL_LOOK[otherState].title)}`}>
      <Icon name={dir === 'previous' ? 'caret-left' : 'caret-right'} />
      <span><span class="meta">{t(dir === 'previous' ? 'edaV2.pager.previous' : 'edaV2.pager.next')}</span><b>{@render stateIcon(otherState)}{t(PROBE_TEXTS[other])}</b></span>
    </a>
  {:else}
    <span class="pg to-{dir} off" aria-hidden="true"><Icon name={dir === 'previous' ? 'caret-left' : 'caret-right'} /><span><span class="meta">{t(dir === 'previous' ? 'edaV2.pager.previous' : 'edaV2.pager.next')}</span><b>—</b></span></span>
  {/if}
{/snippet}

{#snippet settings()}
  <div class="sets">
    {#if probe === 'grainHolds'}
      <div class="set">
        <span class="setl">{t('edaV2.set.grain')}</span>
        <span class="chips">{#each grain as one (one)}<code class="chip" class:this={one === name}>{one}</code>{/each}</span>
        <small>{t('edaV2.set.grain.note')}</small>
      </div>
    {:else if probe === 'dateRange'}
      <!-- Its one setting stands at the head of its chart of the last 8 weeks (DEC-ED-90): here, where it is. -->
      <div class="set wide">
        <span class="setl">{t('edaV2.dr.behindWhen')}</span>
        <b>{behindWords}</b>
        <small>{t('edaV2.set.behind.note')}</small>
      </div>
    {:else if probe === 'distributionOfNumbers'}
      <label class="set">
        <span class="setl">{t('eda.params.bins.width')}</span>
        <input {...NO_PASSWORD_MANAGER} type="number" min="0" step="any" aria-label={t('eda.params.bins.widthOf', { field: name })} value={binsNow.width} placeholder={t('eda.params.bins.auto')} oninput={(event) => (bins = { ...bins, width: event.currentTarget.value })} />
      </label>
      <label class="set">
        <span class="setl">{t('eda.params.bins.tail')}</span>
        <input {...NO_PASSWORD_MANAGER} type="number" step="any" aria-label={t('eda.params.bins.tailOf', { field: name })} value={binsNow.tailFrom} placeholder={t('eda.params.bins.auto')} oninput={(event) => (bins = { ...bins, tailFrom: event.currentTarget.value })} />
      </label>
      <small class="wide">{t('eda.params.bins.from', { start: number(binsNow.start, language) })} {t('eda.params.bins.about')}</small>
      {#if segments.length > 0}<small class="wide">{t('edaV2.set.segments', { count: segments.length })}</small>{/if}
    {:else if probe === 'distributionOfCategories'}
      <div class="set">
        <span class="setl">{t('eda.params.weighedBy')}</span>
        {#if weighers.length > 0}
          <select {...NO_PASSWORD_MANAGER} aria-label={t('eda.params.weighedBy')} bind:value={weighedChoice}>
            {#each weighers as one (one)}<option value={one}>{t('eda.params.categories.sum', { field: one })}</option>{/each}
            <option value="">{t('eda.params.categories.rows')}</option>
          </select>
          <small>{t('eda.params.categories.weighedBy')}</small>
        {:else}
          <p>{t('eda.params.categories.rows')}</p>
          <small>{t('eda.params.categories.noSum')}</small>
        {/if}
      </div>
    {:else if probe === 'disguisedNulls'}
      <div class="set wide">
        <EdaDisguisedLists {lists} kind={kindIn} onchange={(changedLists) => (lists = changedLists)} />
        <small>{t('edaV2.set.disguised.all')}</small>
      </div>
    {:else if impossible && field}
      <div class="set wide">
        <EdaImpossibleRules
          {field}
          rules={rulesOf(name)}
          start={startOf(name)}
          result={(result?.data as ImpossibleResult | undefined) ?? null}
          found={found[name]}
          ran={lastRun !== null}
          adding={ruleOpen}
          onchange={(rules) => (ruled = rules)}
          onadd={() => (ruleOpen = !ruleOpen)}
          onapprove={() => lookUp(name, true)}
        />
      </div>
    {:else if relations}
      <div class="set wide">
        {#if myLists}
          <EdaRelationsMatch field={myLists} {selected} changed={listChanged} onselect={(one) => (picked = one)} asked={null} />
        {:else if relLists === undefined}
          <Loading />
        {:else}
          <p>{t('eda.rel.match.failed')}</p>
        {/if}
        {#if relation?.many}
          <EdaRelationsBounds
            many={relation.many}
            field={name}
            resource={view.resource.displayName}
            list={relation.list.displayName}
            busy={running}
            onrun={(set) => {
              bounds = set;
              void run();
            }}
          />
        {/if}
      </div>
    {:else}
      <p class="none">{t('edaV2.set.none')}</p>
    {/if}
  </div>
{/snippet}

{#snippet notes()}
  {#if blocked || approve !== null || refused || failed || needsRule.length > 0 || unruled.length > 0 || unlisted || queryProblem}
    <div class="notes">
      {#if blocked}<p class="note" role="status"><Icon name="warning-circle-fill" />{t(blocked === 'noGrain' ? 'eda.block.noGrain' : blocked === 'noRoleDate' ? 'eda.block.noRoleDate' : 'eda.block.nothing')}</p>{/if}
      {#if unlisted}<p class="note" role="status"><Icon name="warning-circle-fill" />{t('edaV2.run.noList')}</p>{/if}
      {#if approve !== null}<p class="note quiet">{t('eda.run.approve', { bytes: formatBytes(approve, language) })}</p>{/if}
      {#if refused}<p class="note" role="alert"><Icon name="warning-fill" />{t('eda.run.refused', { reason: refused })}</p>{/if}
      {#if failed}<p class="note" role="alert"><Icon name="warning-fill" />{t('eda.run.failed')}</p>{/if}
      {#if needsRule.length > 0}<p class="note" role="alert"><Icon name="warning-fill" /><span><Sentence key="eda.run.needsRule" names={{ fields: needsRule.join(', ') }} /></span></p>{/if}
      {#if unruled.length > 0}<p class="note" role="status"><Icon name="warning-circle-fill" />{t('eda.run.waitsRule')}</p>{/if}
      {#if queryProblem}<p class="note" role="alert"><Icon name="warning-fill" />{queryProblem}</p>{/if}
    </div>
  {/if}
{/snippet}

{#snippet runButton(label: string, primary: boolean)}
  {#if approve !== null}
    <RunButton bytes={approve} approve busy={running} onclick={() => run(true)} />
  {:else}
    <Button variant={primary ? 'primary' : 'outline'} disabled={running || Boolean(blocked) || unruled.length > 0 || unlisted} onclick={() => run()}><Icon name="play-fill" />{label}</Button>
  {/if}
{/snippet}

{#if !field}
  <div class="c2">
    <div class="head"><a class="back" href={gridHref} aria-label={t('edaV2.back')} title={t('edaV2.back')}><Icon name="arrow-left" /></a><div class="name"><h2>{probeName}</h2></div></div>
    <p class="frame quiet">{t('edaV2.noField', { field: name })}</p>
  </div>
{:else}
  <div class="c2">
    <!-- One head line: back to the grid, its name on the field with the state of the cell, and the EDA-Probes around it. -->
    <div class="head">
      <a class="back" href={gridHref} aria-label={t('edaV2.back')} title={t('edaV2.back')}><Icon name="arrow-left" /></a>
      <div class="name">
        <h2>
          {probeName}
          <span class="on">{t('edaV2.on')} <code>{name}</code></span>
          <span class="chip-state">{@render stateIcon(running ? 'notrun' : cellNow)}{running ? t('eda.run.running') : t(CELL_LOOK[cellNow].text)}</span>
        </h2>
        <p class="meta">{t(STEP_TEXTS[spec.step].name)} · {whyHere}</p>
      </div>
      {#if pager && pager.at >= 0}
        <nav class="pager" aria-label={t('edaV2.pager.label', { field: name })}>
          {@render pagerLink(pager.previous, 'previous')}
          <span class="meta pos">{t('edaV2.pager.at', { at: pager.at + 1, of: pager.on.length })} <code>{name}</code></span>
          {@render pagerLink(pager.next, 'next')}
        </nav>
      {/if}
    </div>

    {#if partners.length > 0}
      <!-- A group: one result on several fields, the same on each of them. -->
      <div class="group">
        <Icon name="link-simple" />
        <p>
          {t('edaV2.group.with')}
          {#each partners as one, index (one)}{#if index > 0}{index === partners.length - 1 ? ` ${t('edaV2.and')} ` : ', '}{/if}<a href={hrefOf(probe, one)}><code>{one}</code></a>{/each}:
          {t('edaV2.group.text', { probe: probeName })}
        </p>
      </div>
    {/if}

    {#if cellNow === 'na'}
      <p class="frame quiet">{t('edaV2.notHere', { probe: probeName, field: name })}</p>
    {:else if !runs}
      <!-- Not run by Data Hub yet: as the current EDA says it (DEC-ED-26). -->
      <section class="frame empty">
        <Icon name="lock-simple" />
        <b>{t('edaV2.state.coming')}</b>
        <p>{t('eda.detail.coming.text')}</p>
      </section>
    {:else if about}
      <!-- The introduction, as in the current EDA: its drawing with Replay, Why, What and What you get; it folds. -->
      <details class="about" bind:open={aboutOpen} ontoggle={(event) => event.currentTarget.open && (play += 1)}>
        <summary>
          <span class="abi"><Icon name="table" /></span>
          <span class="abt"><b>{t('edaV2.about', { probe: probeName })}</b><span class="meta">{t(about.gets)}</span></span>
          <span class="more">{t(aboutOpen ? 'edaV2.fold' : 'edaV2.about.more')}<Icon name="caret-down" /></span>
        </summary>
        <div class="intro">
          <figure class="drawing">
            <EdaDrawing {probe} fields={view.resource.fields} setOn={probe === 'grainHolds' ? grain : [name]} {play} label={t('eda.detail.drawing', { name: probeName })} />
            <button type="button" class="replay" onclick={() => (play += 1)}><Icon name="arrow-counter-clockwise" />{t('eda.detail.replay')}</button>
          </figure>
          <div><h3>{t('eda.intro.why')}</h3><p>{t(about.why)}</p></div>
          <div>
            <h3>{t('eda.intro.what')}</h3>
            <p><Sentence key={about.does} names={{ grain: grain.join(', ') }} /></p>
            <p class="quiet">{t(about.setOn)}</p>
          </div>
          <div><h3>{t('eda.intro.gets')}</h3><p>{t(about.gets)}</p></div>
        </div>
      </details>

      {#if !second}
        <!-- The first step: the form of its settings for this field, and Apply and run. -->
        <form
          class="form"
          aria-label={t('edaV2.set.for', { field: name })}
          onsubmit={(event) => {
            event.preventDefault();
            void run();
          }}
        >
          <div class="formh">
            <h3>{t('edaV2.set.title')} <code>{name}</code></h3>
            <span class="meta">{fresh ? t('edaV2.set.defaults') : t('edaV2.set.notRun', { name: lastRun?.ranBy.name ?? view.startedBy.name })}</span>
          </div>
          {@render settings()}
          <div class="formf">
            {@render runButton(t(fresh ? 'edaV2.run.apply' : 'eda.run'), true)}
            <span class="meta">{t('edaV2.run.reads')}</span>
          </div>
          {@render notes()}
        </form>
      {:else}
        <!-- The second step: the settings in a pane on the left, the result and the next steps beside it. -->
        <div class="two">
          <aside class="pane" aria-label={t('edaV2.set.for', { field: name })}>
            <details class="paned" bind:open={paneOpen}>
              <summary><span><b>{t('edaV2.set.title')}</b> <code>{name}</code></span><span class="more">{t(paneOpen ? 'edaV2.fold' : 'edaV2.set.change')}<Icon name="caret-down" /></span></summary>
              <div class="panebody">{@render settings()}</div>
            </details>
            {#if !paneOpen}
              {#if summary.length > 0}
                <ul class="sum">{#each summary as line (line.label)}<li><span>{line.label}</span><b>{line.value}</b></li>{/each}</ul>
              {:else}
                <p class="none">{t('edaV2.set.none')}</p>
              {/if}
            {/if}
            <div class="run">
              {#if changed}<p class="changed"><Icon name="arrow-clockwise" />{t('edaV2.run.changed')}</p>{/if}
              {@render runButton(t('eda.run.again'), changed || cellNow === 'changed')}
              {#if ownRun}<span class="meta">{t('eda.result.ran', { when: when(ownRun.ranAt, language), name: ownRun.ranBy.name, bytes: formatBytes(ownRun.bytes, language) })}</span>{/if}
              {@render notes()}
            </div>
            {#if removable}<button type="button" class="off" onclick={() => ((removeFailed = false), (removing = true))}>{t('edaV2.off')} <code>{name}</code></button>{/if}
          </aside>

          <div class="main">
            {#if running}
              <div class="frame running"><p><Loading inline /> {t('edaV2.running', { probe: probeName, field: name })}</p></div>
            {:else if result && ownRun}
              <div class="frame result">
                <!-- Investigate in Query, in the head of the result (DEC-UX-424): its query, in the query sheet over this page (DEC-ED-80). -->
                <div class="rhead">
                  <b>{t('edaV2.result')}</b>
                  {#if onquery}
                    <Button
                      variant="outline"
                      disabled={querying}
                      title={probe === 'grainHolds' ? t('edaV2.investigate.grain') : t('edaV2.investigate.field', { field: name })}
                      onclick={() => openInQuery(ownQuery)}><Icon name="terminal-window" />{t('edaV2.investigate')}</Button
                    >
                  {/if}
                </div>
                <!-- Write a Note on a selection (phase B) goes in as their `note`, which the selection bar shows beside Zoom into this. -->
                {#if volumeV2}
                  <EdaVolumeV2 result={volumeV2} field={name} fields={filterFields} {part} digHref={digOf} onzoom={onquery ? zoomPart : undefined} />
                {:else if dateRangeV2 && limitNow}
                  <EdaDateRangeV2
                    result={dateRangeV2}
                    field={name}
                    fields={filterFields}
                    limit={limitNow}
                    onlimit={(chosen) => (limitChoice = chosen)}
                    {part}
                    cardHref={resourcePath(id, 'gaps')}
                    impossibleHref={hrefOf('impossibleValues', name)}
                    digHref={digOf}
                    onzoom={onquery ? zoomPart : undefined}
                  />
                {:else}
                  {#if probe === 'volumeOverTime' || probe === 'dateRange'}<p class="old" role="status"><Icon name="info-fill" />{t('edaV2.old')}</p>{/if}
                  <EdaResult
                    {probe}
                    {result}
                    run={ownRun}
                    resource={view.resource}
                    {recorded}
                    cardHref={(at) => resourcePath(id, at)}
                    digHref={digOf}
                    {go}
                    onfinding={onquery && probe !== 'grainHolds' ? (finding) => openInQuery({ field: name, finding }) : undefined}
                    onfield={onquery ? () => openInQuery({ field: name }) : undefined}
                    zoom
                  />
                {/if}
              </div>

              <!-- Under the result, the next steps: the reading first, then where to go. -->
              <section class="next" aria-label={t('edaV2.next')}>
                <h3>{t('edaV2.next')}</h3>
                {#if result.yours && !changing}
                  {@const given = OWNER_READINGS.find((one) => one.reading === result.yours?.reading)}
                  <div class="read done" class:wait={waits}>
                    {@render stateIcon(result.yours.reading)}
                    <div>
                      <b>{t('edaV2.read.as', { reading: given ? t(given.text) : '' })}</b>
                      {#each recordedItems as item (item.id)}<p class="recorded"><span class="badge">{t(item.kind === 'gap' ? 'eda.recorded.gap' : 'eda.recorded.pitfall')}</span>{item.text}</p>{/each}
                      {#if waits}<p class="meta">{t('edaV2.read.record')}</p>{/if}
                      <p class="meta">{t('edaV2.read.by', { name: result.yours.by.name, date: day(result.yours.at, language) })}{#if partners.length > 0}{' '}{t('edaV2.read.group', { fields: group.join(', ') })}{/if}</p>
                    </div>
                    <span class="acts">
                      {#if result.yours.reading !== 'expected' && recorder}
                        <Button variant={waits ? 'primary' : 'outline'} onclick={() => (sheet = { reading: result.yours?.reading === 'problem' ? 'problem' : 'known', fresh: false })}>{t(waits ? 'edaV2.read.recordIt' : 'edaV2.read.recorded')}</Button>
                      {/if}
                      <Button variant="outline" onclick={() => (changing = true)}>{t('edaV2.read.change')}</Button>
                    </span>
                  </div>
                {:else if !waits && !result.yours && !changing}
                  <div class="read nothing">
                    {@render stateIcon('nothing')}
                    <div>
                      <b>{t('edaV2.state.nothing')}</b>
                      <p class="meta">{t('edaV2.read.notNeeded')}</p>
                    </div>
                    <span class="acts"><Button variant="outline" onclick={() => (changing = true)}>{t('edaV2.read.anyway')}</Button></span>
                  </div>
                {:else}
                  <div class="read wait">
                    <div class="readh"><b>{t('edaV2.read.title')}</b><span class="meta">{t('edaV2.read.ask')} <code>{partners.length > 0 ? group.join(', ') : name}</code>?</span></div>
                    <div class="choices" role="group" aria-label={t('edaV2.read.title')}>
                      {#each OWNER_READINGS as one (one.reading)}
                        <button type="button" class="choice" class:on={result.yours?.reading === one.reading} disabled={reading} onclick={() => choose(one.reading)}>
                          {@render stateIcon(one.reading)}
                          <span><b>{t(one.button)}</b><span class="meta">{t(one.means)}</span></span>
                        </button>
                      {/each}
                    </div>
                    {#if readFailed}<p class="note" role="alert"><Icon name="warning-fill" />{t('eda.yours.failed')}</p>{/if}
                    {#if changing}<div class="readf"><Button variant="outline" onclick={() => (changing = false)}>{t('edaV2.read.cancel')}</Button></div>{/if}
                  </div>
                {/if}

                <div class="then">
                  {#if next}
                    <a class="go" href={hrefOf(next.probe, name)}>
                      {@render stateIcon(next.state)}
                      <span><span class="meta">{t('edaV2.next.on')} <code>{name}</code></span><b>{t(PROBE_TEXTS[next.probe])}</b><span class="meta">{t(CELL_LOOK[next.state].text)}</span></span>
                      <Icon name="arrow-right" />
                    </a>
                  {/if}
                  <a class="go" href={gridHref}>
                    <span class="goi"><Icon name="squares-four" /></span>
                    <span><span class="meta">{t('edaV2.next.back')}</span><b>{t('edaV2.next.grid')}</b><span class="meta">{t('edaV2.next.waiting', { count: waitingAll })}</span></span>
                    <Icon name="arrow-right" />
                  </a>
                </div>
              </section>
            {/if}
          </div>
        </div>
      {/if}
    {/if}
  </div>
{/if}

{#if sheet && recorder && result}
  <EdaReadingSheet
    {id}
    resourceName={view.resource.displayName}
    {probe}
    {subject}
    name={probe === 'grainHolds' ? grain.join(' + ') : name}
    reading={sheet.reading}
    conclusion={cardConclusion(probe, result, view.resource, language)}
    fields={cardFields}
    dateField={card?.card.dateField ?? null}
    recorded={recorded ?? { gaps: [], pitfalls: [] }}
    scope={proposedScope(probe, result)}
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

{#if ruleOpen && impossible && field}
  <EdaRuleWindow
    {field}
    rules={rulesOf(name)}
    fields={view.resource.fields}
    {known}
    ran={lastRun !== null}
    probe={probeName}
    onadd={(rule) => {
      ruled = withRule(rulesOf(name), rule);
      ruleOpen = false;
    }}
    onclose={() => (ruleOpen = false)}
  />
{/if}

{#if removing}
  <AlertBox title={t('eda.remove.title', { field: name, probe: probeName })} action={t('eda.remove.action')} busy={removingBusy} onaction={remove} oncancel={() => (removing = false)} what={recordedItems.length > 0 ? goneWhat : undefined} after={removeFailed ? goneAfter : undefined}>
    <p>{t(!result ? 'eda.remove.notRun' : recordedItems.length > 0 ? 'eda.remove.recorded' : 'eda.remove.result')}</p>
  </AlertBox>
{/if}

{#snippet goneWhat()}
  {#each recordedItems as item (item.id)}
    <div class="gone"><span class="badge">{t(item.kind === 'gap' ? 'eda.recorded.gap' : 'eda.recorded.pitfall')}</span><span>{item.text}</span></div>
  {/each}
{/snippet}
{#snippet goneAfter()}
  <p class="failed" role="alert">{t('eda.remove.failed')}</p>
{/snippet}

<style>
  /* The tab stays white; the introduction, the form, the settings, the result and the next steps are grey frames on it
     (Max), and what lies inside a frame is white again: the table of the drawing, a setting, the choices of a reading. */
  .c2 { display: grid; gap: 14px; }
  code { font-family: var(--font-mono); font-size: 0.88em; }
  .meta { font-size: var(--text-meta); color: var(--text-muted); }
  h3 { margin: 0 0 4px; font-size: var(--text-small); font-weight: var(--weight-medium); }
  .frame { margin: 0; padding: 14px 18px; border-radius: var(--radius-surface); background: var(--surface-sub); font-size: var(--text-small); }
  .frame.quiet { color: var(--text-secondary); }

  /* One head line: the back arrow, its name with the state of the cell, and the EDA-Probes before and after it. */
  .head { display: flex; align-items: flex-start; gap: 12px 14px; flex-wrap: wrap; }
  .back { flex: none; display: inline-grid; place-items: center; width: 34px; height: 34px; margin-top: -2px; border-radius: 50%; color: var(--text-secondary); text-decoration: none; background: var(--surface-sub); font-size: 16px; }
  .back:hover { color: var(--text-primary); background: var(--tint-hover); }
  .name { flex: 1; min-width: 280px; }
  .name h2 { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; margin: 0; font-size: 20px; font-weight: var(--weight-medium); letter-spacing: -0.01em; }
  .on { font-weight: 400; color: var(--text-secondary); }
  .name .meta { display: block; margin-top: 3px; }
  .chip-state { display: inline-flex; align-items: center; gap: 6px; flex: none; font-size: var(--text-small); font-weight: 400; letter-spacing: 0; padding: 3px 11px 3px 8px; border-radius: var(--radius-pill); box-shadow: inset 0 0 0 1px var(--tint-active); }
  .pager { display: flex; align-items: center; gap: 4px; margin-left: auto; }
  .pos { padding: 0 6px; white-space: nowrap; }
  .pg { display: inline-flex; align-items: center; gap: 8px; padding: 5px 10px; border-radius: var(--radius-md); color: var(--text-primary); text-decoration: none; font-size: var(--text-small); background: var(--surface-sub); }
  .pg.to-next { flex-direction: row-reverse; text-align: right; }
  .pg > span { display: grid; line-height: 1.3; }
  .pg .meta { font-size: 11px; }
  .pg b { display: inline-flex; align-items: center; gap: 6px; font-weight: var(--weight-medium); white-space: nowrap; }
  .pg.to-next b { justify-content: flex-end; }
  .pg b .st { font-size: 14px; }
  .pg:hover { background: var(--tint-hover); }
  .pg.off { visibility: hidden; }

  /* A group: one result on several fields. */
  .group { display: flex; align-items: flex-start; gap: 10px; padding: 10px 14px; border-radius: var(--radius-md); background: var(--surface-sub); font-size: var(--text-small); line-height: 1.5; }
  .group > :global(.icon) { font-size: 16px; margin-top: 3px; color: var(--text-secondary); }
  .group p { margin: 0; }
  .group a { color: inherit; }

  /* Not run by Data Hub yet. */
  .empty { display: grid; justify-items: center; gap: 6px; padding: 48px 24px; text-align: center; color: var(--text-secondary); }
  .empty > :global(.icon) { font-size: 26px; color: var(--text-muted); }
  .empty p { margin: 0; max-width: 460px; color: var(--text-muted); }

  /* The introduction, as in the current EDA; it folds to one line. */
  .about { border-radius: var(--radius-surface); background: var(--surface-sub); }
  .about > summary { display: flex; align-items: center; gap: 12px; padding: 10px 16px 10px 14px; cursor: pointer; list-style: none; border-radius: var(--radius-surface); }
  .about > summary::-webkit-details-marker { display: none; }
  .about > summary:hover { background: var(--tint-hover); }
  .abi { flex: none; display: inline-flex; font-size: 18px; color: var(--text-secondary); }
  .abt { flex: 1; min-width: 0; display: grid; font-size: var(--text-small); }
  .abt b { font-weight: var(--weight-medium); }
  .abt .meta { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .about[open] > summary .abt .meta { display: none; }
  .more { flex: none; display: inline-flex; align-items: center; gap: 6px; font-size: var(--text-meta); color: var(--text-secondary); }
  .more :global(.icon) { transition: transform var(--motion-fold); }
  details[open] > summary .more :global(.icon) { transform: rotate(180deg); }
  .intro { display: grid; grid-template-columns: 240px repeat(3, minmax(0, 1fr)); gap: 22px; align-items: start; padding: 4px 16px 16px; }
  @media (max-width: 1100px) { .intro { grid-template-columns: 200px 1fr 1fr; } .intro > :last-child { grid-column: 2 / -1; } }
  .intro p { margin: 0; font-size: var(--text-small); line-height: 1.55; color: var(--text-secondary); }
  .intro p.quiet { margin-top: 8px; font-size: var(--text-meta); color: var(--text-muted); }
  .drawing { margin: 0; padding: 26px 8px 8px; border-radius: var(--radius-sm); position: relative; }
  .replay { position: absolute; right: 8px; top: 6px; display: inline-flex; gap: 4px; align-items: center; border: 0; background: none; cursor: pointer; font: inherit; font-size: var(--text-meta); color: var(--text-secondary); padding: 2px 6px; border-radius: var(--radius-chip); }
  .replay:hover { color: var(--text-primary); background: var(--tint-hover); }

  /* The settings, in the form of the first step and in the pane of the second. */
  .sets { display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 14px 22px; font-size: var(--text-small); color: var(--text-secondary); }
  .pane .sets { grid-template-columns: 1fr; }
  .set { display: grid; gap: 6px; align-content: start; min-width: 0; }
  .set.wide, .sets > .wide { grid-column: 1 / -1; }
  .setl { font-size: var(--text-meta); color: var(--text-muted); }
  .set p { margin: 0; line-height: 1.5; font-size: var(--text-meta); color: var(--text-muted); }
  .sets small { display: block; font-size: var(--text-meta); line-height: 1.5; color: var(--text-muted); }
  .set select, .set input[type='number'] { box-sizing: border-box; width: 100%; font: var(--text-small) / 1.5 var(--font-family); color: var(--text-primary); background: var(--surface-solid); border: 0; border-radius: var(--radius-sm); padding: 6px 10px; box-shadow: inset 0 0 0 1px var(--tint-active); }
  .check { display: flex; align-items: center; gap: 8px; font-size: var(--text-small); }
  .chips { display: flex; flex-wrap: wrap; gap: 6px; }
  .chip { padding: 2px 8px; border-radius: var(--radius-chip); background: var(--surface-solid); color: var(--text-secondary); font-size: 12px; }
  .chip.this { color: var(--text-primary); box-shadow: inset 0 0 0 1px var(--text-secondary); }
  .none { margin: 0; font-size: var(--text-small); color: var(--text-muted); }

  /* The first step: the form with its settings under the introduction, Apply and run at its foot. */
  .form { padding: 16px 18px 18px; border-radius: var(--radius-surface); background: var(--surface-sub); }
  .formh { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 12px; margin-bottom: 12px; }
  .formh h3 { margin: 0; }
  .formf { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 14px; margin-top: 18px; padding-top: 14px; border-top: 1px solid var(--tint-active); }
  .notes { display: grid; gap: 6px; margin-top: 10px; }
  .note { display: flex; gap: 6px; align-items: flex-start; margin: 0; font-size: var(--text-small); line-height: 1.5; color: var(--signal-warn); }
  .note.quiet { color: var(--text-secondary); }
  .note :global(.icon) { margin-top: 3px; flex: none; }

  /* The second step: the settings in a pane on the left, the result and the next steps beside it. */
  .two { display: grid; grid-template-columns: 280px minmax(0, 1fr); gap: 16px; align-items: start; }
  @media (max-width: 1100px) { .two { grid-template-columns: 1fr; } }
  .pane { display: grid; gap: 12px; padding: 14px 16px 16px; border-radius: var(--radius-surface); background: var(--surface-sub); font-size: var(--text-small); }
  .paned > summary { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; cursor: pointer; list-style: none; }
  .paned > summary::-webkit-details-marker { display: none; }
  .paned > summary b { font-weight: var(--weight-medium); }
  .panebody { display: grid; gap: 12px; margin-top: 12px; }
  .sum { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; }
  .sum li { display: grid; gap: 1px; }
  .sum span { font-size: var(--text-meta); color: var(--text-muted); }
  .sum b { font-weight: 400; overflow-wrap: anywhere; }
  .run { display: grid; justify-items: start; gap: 6px; padding-top: 12px; border-top: 1px solid var(--tint-active); }
  .changed { display: flex; gap: 6px; margin: 0; color: var(--signal-warn); }
  .changed :global(.icon) { margin-top: 3px; flex: none; }
  .off { justify-self: start; border: 0; background: none; font: inherit; font-size: var(--text-meta); color: var(--text-muted); cursor: pointer; padding: 0; text-decoration: underline; text-underline-offset: 3px; }
  .main { display: grid; gap: 12px; min-width: 0; }
  .result { padding: 14px; }
  .rhead { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin-bottom: 10px; }
  .rhead b { font-weight: var(--weight-medium); }
  .rhead > :global(.button) { margin-left: auto; }
  /* A result of Volume over time or Date range made before edaV2 drew it: run again to see it drawn. */
  .old { display: flex; gap: 6px; align-items: flex-start; margin: 0 0 10px; font-size: var(--text-small); color: var(--text-secondary); }
  .old :global(.icon) { margin-top: 3px; flex: none; }
  .running { display: grid; place-items: center; min-height: 260px; color: var(--text-muted); }
  .running p { margin: 0; }

  /* Under the result, the next steps: the reading first, then where to go. */
  .next { display: grid; gap: 10px; margin-top: 4px; }
  .next > h3 { margin: 6px 0 0; }
  .read { display: flex; align-items: flex-start; gap: 12px; padding: 14px 18px; border-radius: var(--radius-surface); background: var(--surface-sub); font-size: var(--text-small); line-height: 1.5; }
  .read > .st { font-size: 20px; margin-top: 1px; }
  .read > div { flex: 1; min-width: 0; }
  .read p { margin: 2px 0 0; }
  .read b { font-weight: var(--weight-medium); }
  .read .acts { display: flex; flex-wrap: wrap; gap: 6px; flex: none; }
  .read.wait { outline: 1.5px dashed var(--signal-warn); outline-offset: -1.5px; background: color-mix(in srgb, var(--signal-warn) 5%, var(--surface-sub)); }
  .read.wait:not(.done) { display: grid; gap: 12px; }
  .readh { display: flex; flex-wrap: wrap; gap: 4px 10px; align-items: baseline; }
  .choices { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
  @media (max-width: 900px) { .choices { grid-template-columns: 1fr; } }
  .choice { display: flex; align-items: flex-start; gap: 9px; padding: 10px 12px; border: 0; border-radius: var(--radius-md); background: var(--surface-solid); box-shadow: inset 0 0 0 1px var(--tint-active); font: inherit; text-align: left; color: inherit; cursor: pointer; }
  .choice:hover { box-shadow: inset 0 0 0 1px var(--text-secondary); }
  .choice.on { box-shadow: inset 0 0 0 2px var(--text-primary); }
  .choice:disabled { cursor: progress; opacity: 0.7; }
  .choice .st { font-size: 18px; margin-top: 1px; }
  .choice b { display: block; font-weight: var(--weight-medium); }
  .choice .meta { display: block; line-height: 1.4; }
  .readf { display: flex; justify-content: flex-end; }
  .recorded { display: flex; gap: 8px; align-items: baseline; }
  .badge, .gone .badge { flex: none; font-size: var(--text-meta); padding: 0 6px; border-radius: var(--radius-pill); background: var(--tint-hover); color: var(--text-secondary); }
  .gone { display: flex; gap: 8px; align-items: baseline; font-size: var(--text-small); }
  .failed { margin: 0; color: var(--signal-urgent); font-size: var(--text-small); }
  .then { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 8px; }
  .go { display: flex; align-items: center; gap: 10px; padding: 10px 12px; border: 0; border-radius: var(--radius-md); background: var(--surface-sub); color: inherit; text-decoration: none; font: inherit; font-size: var(--text-small); text-align: left; cursor: pointer; }
  .go:hover { background: var(--tint-hover); }
  .go > .st, .goi { display: inline-flex; font-size: 18px; flex: none; }
  .goi { color: var(--text-secondary); }
  .go > span:not(.st):not(.goi) { flex: 1; min-width: 0; display: grid; }
  .go b { font-weight: var(--weight-medium); }
  .go > :global(.icon) { color: var(--text-muted); }

  /* The state of a cell, as in the grid. */
  .st { display: inline-flex; line-height: 1; }
  .st-open, .st-coming { color: color-mix(in srgb, var(--text-muted) 75%, transparent); }
  .st-needed, .st-toread { color: var(--signal-warn); }
  .st-notrun, .st-changed { color: var(--text-secondary); }
  .st-nothing { color: var(--text-muted); }
  .st-expected { color: var(--col-teal-ink); }
  .st-known { color: var(--col-slate); }
  .st-problem { color: var(--signal-urgent); }
  .st-na { color: color-mix(in srgb, var(--text-muted) 55%, transparent); }
</style>
