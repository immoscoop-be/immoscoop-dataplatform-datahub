import {
  anyValueOf,
  asksReading,
  DISGUISED_DEFAULTS,
  EDA_STEPS,
  PROBES,
  type DataHubReading,
  type DigAnswer,
  type DisguisedLists,
  type DistributionResult,
  type EdaField,
  type Finding,
  type EdaListItem,
  type EdaStep,
  type EdaView,
  impossibleDefaults,
  type ImpossibleResult,
  type ImpossibleRule,
  type OpenInQueryAnswer,
  type OpenInQueryAsk,
  type OwnerReading,
  type ProbeKey,
  type ProbeView,
  type RelationshipListsAnswer,
  type ResultView,
  RULE_KINDS,
  RULES_BY_KIND,
  ruleKindOf,
  type RuleFieldKind,
  type RuleKind,
  type RunAnswer,
  type SegmentFilter,
  type Selection,
  type ValuesAnswer,
  type VolumeResult,
  type VolumeUnit,
} from '@datahub/contracts/eda';
import type { GapScope } from '@datahub/contracts/gaps';
import { kindOf } from '@datahub/contracts/model-types';
import type { IconName } from '@datahub/ui/foundations/icons.js';
import { t } from '@datahub/ui/foundations/texts.svelte.js';
import { createCall, NotFound, Refused } from './api.js';
import type { Catalogue, Details, KnownGap, Pitfall, ResourceDetail } from './catalogue.js';
import type { Config } from './config.js';
import type { MessagesClient } from './messages.js';
import type { Storage } from './query.js';
import type { Session } from './session.js';

/**
 * The EDA of a Resource in the web app (TR-ED-07): the calls of the page to eda, with the Access Token of the User
 * (TR-ED-01), and what the screens of the section EDA read from its answers. The rules themselves, which EDA-Probes a
 * model type needs and what an EDA covers, are those of `@datahub/contracts/eda`, the same for eda and the page.
 */

/**
 * What a run of an EDA-Probe is asked with: the fields it is set on, those of them it runs on now, its own parameters,
 * and the approval. Without runOn it runs on every field it is set on; with it, the other fields keep the result of
 * their own last run (DEC-ED-77).
 */
export interface RunAsk {
  fields?: readonly string[];
  runOn?: readonly string[];
  params?: Readonly<Record<string, unknown>>;
  approve?: boolean;
}

/**
 * What a run answers on the page: as eda answers it, or, for Impossible values, that it waits for a rule on these
 * fields (DEC-ED-30), which eda answers with 409 needs_rule.
 */
export type RunOutcome = RunAnswer | { state: 'needsRule'; fields: string[] };

/** An answer of eda that is the EDA itself, rather than an acknowledgement. */
function isView(body: unknown): body is EdaView {
  return typeof body === 'object' && body !== null && Array.isArray((body as { probes?: unknown }).probes) && typeof (body as { resource?: unknown }).resource === 'object';
}

/**
 * A Resource ready for an EDA, as eda lists it beside the EDAs (FR-ED-03): at 3 · Confirmed or above, without one.
 * Not in `@datahub/contracts/eda`: eda keeps it as a type of its own (`ReadyItem`).
 */
export interface ReadyItem {
  resource: EdaListItem['resource'];
  level: number;
}

/** What the panel of EDA shows: the EDAs of the Resources the User sees, and those ready for one. */
export interface EdaList {
  edas: EdaListItem[];
  ready: ReadyItem[];
}

export function createEda(config: Config, session: Pick<Session, 'accessToken'>, request?: typeof fetch) {
  const call = createCall('eda', config.edaUrl, session, request);
  const of = (id: string) => `/resources/${encodeURIComponent(id)}/eda`;

  /** The EDA of a Resource, or null when it has none (404). */
  async function get(id: string): Promise<EdaView | null> {
    try {
      return (await (await call(of(id))).json()) as EdaView;
    } catch (error) {
      if (error instanceof NotFound) return null;
      throw error;
    }
  }

  /**
   * What a run or a dig answers: as eda answers it, also when it says with an error status that it waits for an approval
   * or does not run; any other refusal, except a missing Permission, says why as a refusal.
   */
  async function answerOf<A>(ask: () => Promise<Response>): Promise<A> {
    try {
      return (await (await ask()).json()) as A;
    } catch (error) {
      const state = error instanceof Refused ? error.body?.state : undefined;
      if (error instanceof Refused && (state === 'approve' || state === 'refused')) return error.body as unknown as A;
      // A run that waits for a rule names the fields that have none (DEC-ED-30).
      const fields = error instanceof Refused && error.code === 'needs_rule' ? error.body?.fields : undefined;
      if (Array.isArray(fields)) return { state: 'needsRule', fields: fields.filter((field): field is string => typeof field === 'string') } as A;
      if (error instanceof Refused && error.status !== 403 && error.status < 500) {
        return { state: 'refused', bytes: null, reason: error.detail ?? error.code ?? '' } as A;
      }
      throw error;
    }
  }

  /** The EDA as an answer gives it, or as eda gives it again when the answer holds no EDA. */
  async function viewFrom(response: Response, id: string): Promise<EdaView> {
    const body: unknown = await response.json().catch(() => null);
    if (isView(body)) return body;
    const found = await get(id);
    if (!found) throw new NotFound(of(id));
    return found;
  }

  return {
    /** The EDAs of the Resources the User sees, and the Resources ready for one, for the panel (FR-ED-03). */
    async list(): Promise<EdaList> {
      const body = (await (await call('/edas')).json()) as Partial<EdaList>;
      return { edas: body.edas ?? [], ready: body.ready ?? [] };
    },
    get,
    /**
     * Starts the EDA of a Resource at 3 · Confirmed or above (FR-ED-02); one that has an EDA already (409) answers it,
     * as a Resource has at most one.
     */
    async start(id: string): Promise<EdaView> {
      try {
        return await viewFrom(await call(of(id), { method: 'POST' }), id);
      } catch (error) {
        if (error instanceof Refused && error.status === 409) {
          const found = await get(id);
          if (found) return found;
        }
        throw error;
      }
    },
    /**
     * Adds an EDA-Probe if it is not yet and runs it (FR-ED-06): it ran, it waits for the User to approve it, or it
     * cannot run, with why. A refusal that eda answers with an error status says the same; Impossible values waits for a
     * rule on the fields that have none (DEC-ED-30).
     */
    async run(id: string, probe: ProbeKey, ask: RunAsk = {}): Promise<RunOutcome> {
      return answerOf<RunOutcome>(() => call(`${of(id)}/probes/${encodeURIComponent(probe)}/runs`, { method: 'POST', body: ask }));
    },
    /**
     * The values of a text with their rows, the most first, for the rule only these values of Impossible values
     * (FR-ED-25, TR-ED-15): read through query as the User, as a run is, so above what runs freely the User approves it.
     * Nothing of it is kept.
     */
    async values(id: string, field: string, approve = false): Promise<ValuesAnswer> {
      return answerOf<ValuesAnswer>(() => call(`${of(id)}/probes/impossibleValues/values`, { method: 'POST', body: { field, ...(approve ? { approve: true } : {}) } }));
    },
    /**
     * The lists each mapped field can be matched against in Relationships hold (DEC-ED-50, TR-ED-16): those the User
     * sees, in the order Data Hub proposes them, with the one the EDA keeps. It reads no data and changes nothing.
     */
    async lists(id: string): Promise<RelationshipListsAnswer> {
      return (await (await call(`${of(id)}/probes/relationshipsHold/lists`)).json()) as RelationshipListsAnswer;
    },
    /**
     * Digs into a selection of its rows against the rest (FR-ED-20, TR-ED-12), as a run does: it ran, it waits for the
     * User to approve it, or it cannot run, with why. Nothing of it is kept.
     */
    async dig(id: string, selection: Selection, approve = false): Promise<DigAnswer> {
      return answerOf<DigAnswer>(() => call(`${of(id)}/dig`, { method: 'POST', body: { selection, ...(approve ? { approve: true } : {}) } }));
    },
    /**
     * Opens an EDA-Probe in Query (DEC-ED-43 to DEC-ED-45): a field or all its fields, a finding, or again, its SQL as it
     * is now into the query there is. eda makes the User's query in the Project of the EDA, the first time.
     */
    async openInQuery(id: string, probe: ProbeKey, ask: OpenInQueryAsk = {}): Promise<OpenInQueryAnswer> {
      return (await (await call(`${of(id)}/probes/${encodeURIComponent(probe)}/query`, { method: 'POST', body: ask })).json()) as OpenInQueryAnswer;
    },

    /**
     * The reading of who works on the EDA, of one subject of an EDA-Probe (FR-ED-11); answers the EDA as it is now. Kept
     * as Known or A problem, eda marks what was recorded from the result as an issue, or no longer; Expected drops it
     * (DEC-ED-40, DEC-UX-397).
     */
    async read(id: string, probe: ProbeKey, subject: string, reading: OwnerReading): Promise<EdaView> {
      return viewFrom(await call(`${of(id)}/probes/${encodeURIComponent(probe)}/readings`, { method: 'PUT', body: { subject, reading } }), id);
    },
    /**
     * Takes a field out of an EDA-Probe (DEC-ED-40, DEC-UX-386): its result goes, and what was recorded from it drops
     * from the Resource Card, an issue too. Answers the EDA as it is now.
     */
    async removeField(id: string, probe: ProbeKey, field: string): Promise<EdaView> {
      return viewFrom(await call(`${of(id)}/probes/${encodeURIComponent(probe)}/fields/${encodeURIComponent(field)}`, { method: 'DELETE' }), id);
    },
  };
}

export type EdaClient = ReturnType<typeof createEda>;

// ----------------------------------------------------------------------------------------------------------------
// What the screens read from an EDA

/** The name of an EDA-Probe, in the language of the User: its English name is the contract's, its words a sentence. */
/** The term of the dictionary a probe is named after, whose ⓘ its title carries (DEC-UX-340). */
export const PROBE_TERMS: Readonly<Partial<Record<ProbeKey, 'grain' | 'keyField'>>> = {
  grainHolds: 'grain',
  nullsPerKeyField: 'keyField',
  correlations: 'keyField',
};

export const PROBE_TEXTS: Readonly<Record<ProbeKey, string>> = {
  grainHolds: 'eda.probe.grainHolds',
  dateRange: 'eda.probe.dateRange',
  volumeOverTime: 'eda.probe.volumeOverTime',
  settling: 'eda.probe.settling',
  howOftenThingsChange: 'eda.probe.howOftenThingsChange',
  nullsPerKeyField: 'eda.probe.nullsPerKeyField',
  disguisedNulls: 'eda.probe.disguisedNulls',
  whereGapsCluster: 'eda.probe.whereGapsCluster',
  distributionOfNumbers: 'eda.probe.distributionOfNumbers',
  distributionOfCategories: 'eda.probe.distributionOfCategories',
  sharePerSegment: 'eda.probe.sharePerSegment',
  outliers: 'eda.probe.outliers',
  mode: 'eda.probe.mode',
  spread: 'eda.probe.spread',
  impossibleValues: 'eda.probe.impossibleValues',
  storedAsText: 'eda.probe.storedAsText',
  variants: 'eda.probe.variants',
  relationshipsHold: 'eda.probe.relationshipsHold',
  datesInOrder: 'eda.probe.datesInOrder',
  addsUpToSource: 'eda.probe.addsUpToSource',
  derivedValuesAgree: 'eda.probe.derivedValuesAgree',
  differencesBetweenSegments: 'eda.probe.differencesBetweenSegments',
  correlations: 'eda.probe.correlations',
  chancePerSegment: 'eda.probe.chancePerSegment',
};

/**
 * What an EDA-Probe Data Hub runs does, why it matters, what it is set on, what its result will show and what it
 * delivers, as its detail says it in its introduction box (DEC-UX-385) and as the guide of an EDA unfolds it
 * (DEC-UX-327); and what it leaves to other EDA-Probes, where that helps tell them apart.
 */
export const PROBE_ABOUT: Readonly<Partial<Record<ProbeKey, { does: string; why: string; setOn: string; empty: string; gets: string; notHere?: string }>>> = {
  grainHolds: { does: 'eda.about.grainHolds.does', why: 'eda.about.grainHolds.why', setOn: 'eda.about.grainHolds.setOn', empty: 'eda.about.grainHolds.empty', gets: 'eda.about.grainHolds.gets' },
  nullsPerKeyField: {
    does: 'eda.about.nullsPerKeyField.does',
    why: 'eda.about.nullsPerKeyField.why',
    setOn: 'eda.about.nullsPerKeyField.setOn',
    empty: 'eda.about.nullsPerKeyField.empty',
    gets: 'eda.about.nullsPerKeyField.gets',
    notHere: 'eda.params.nulls.not',
  },
  volumeOverTime: { does: 'eda.about.volumeOverTime.does', why: 'eda.about.volumeOverTime.why', setOn: 'eda.about.volumeOverTime.setOn', empty: 'eda.about.volumeOverTime.empty', gets: 'eda.about.volumeOverTime.gets' },
  distributionOfNumbers: {
    does: 'eda.about.distributionOfNumbers.does',
    why: 'eda.about.distributionOfNumbers.why',
    setOn: 'eda.about.distributionOfNumbers.setOn',
    empty: 'eda.about.distributionOfNumbers.empty',
    gets: 'eda.about.distributionOfNumbers.gets',
    notHere: 'eda.params.distribution.not',
  },
  distributionOfCategories: {
    does: 'eda.about.distributionOfCategories.does',
    why: 'eda.about.distributionOfCategories.why',
    setOn: 'eda.about.distributionOfCategories.setOn',
    empty: 'eda.about.distributionOfCategories.empty',
    gets: 'eda.about.distributionOfCategories.gets',
    notHere: 'eda.params.categories.not',
  },
  dateRange: { does: 'eda.about.dateRange.does', why: 'eda.about.dateRange.why', setOn: 'eda.about.dateRange.setOn', empty: 'eda.about.dateRange.empty', gets: 'eda.about.dateRange.gets', notHere: 'eda.params.dateRange.not' },
  disguisedNulls: {
    does: 'eda.about.disguisedNulls.does',
    why: 'eda.about.disguisedNulls.why',
    setOn: 'eda.about.disguisedNulls.setOn',
    empty: 'eda.about.disguisedNulls.empty',
    gets: 'eda.about.disguisedNulls.gets',
    notHere: 'eda.params.disguised.not',
  },
  impossibleValues: {
    does: 'eda.about.impossibleValues.does',
    why: 'eda.about.impossibleValues.why',
    setOn: 'eda.about.impossibleValues.setOn',
    empty: 'eda.about.impossibleValues.empty',
    gets: 'eda.about.impossibleValues.gets',
    notHere: 'eda.params.impossible.not',
  },
  relationshipsHold: {
    does: 'eda.about.relationshipsHold.does',
    why: 'eda.about.relationshipsHold.why',
    setOn: 'eda.about.relationshipsHold.setOn',
    empty: 'eda.about.relationshipsHold.empty',
    gets: 'eda.about.relationshipsHold.gets',
  },
};

/** The name and the line of each EDA-Step (DEC-ED-11). */
export const STEP_TEXTS: Readonly<Record<EdaStep, { name: string; about: string }>> = {
  basis: { name: 'eda.step.basis', about: 'eda.step.basis.about' },
  gaps: { name: 'eda.step.gaps', about: 'eda.step.gaps.about' },
  weight: { name: 'eda.step.weight', about: 'eda.step.weight.about' },
  correctness: { name: 'eda.step.correctness', about: 'eda.step.correctness.about' },
  relations: { name: 'eda.step.relations', about: 'eda.step.relations.about' },
};

/** Data Hub's reading of a result (FR-ED-11): its words, its tone and its icon. */
export const READING_LOOK: Readonly<Record<DataHubReading, { text: string; tone: 'healthy' | 'attention' | 'informative'; icon: IconName }>> = {
  expected: { text: 'eda.reading.expected', tone: 'healthy', icon: 'check-circle-fill' },
  look: { text: 'eda.reading.look', tone: 'attention', icon: 'warning-circle-fill' },
  judge: { text: 'eda.reading.judge', tone: 'informative', icon: 'question-fill' },
};

/**
 * The reading of who works on the EDA (FR-ED-11): its words, its button, what it means, and its icon. Known… and
 * A problem… end in an ellipsis: they open the sheet of a reading (DEC-UX-388).
 */
export const OWNER_READINGS: readonly { reading: OwnerReading; text: string; button: string; means: string; icon: IconName }[] = [
  { reading: 'expected', text: 'eda.yours.expected', button: 'eda.yours.expected', means: 'eda.yours.expected.means', icon: 'check' },
  { reading: 'known', text: 'eda.yours.known', button: 'eda.yours.known.open', means: 'eda.yours.known.means', icon: 'bookmark-simple' },
  { reading: 'problem', text: 'eda.yours.problem', button: 'eda.yours.problem.open', means: 'eda.yours.problem.means', icon: 'flag' },
];

/** The reading of a run as a whole: look at this before for you to judge, before as expected. */
export function overallReading(results: readonly Pick<ResultView, 'reading'>[]): DataHubReading | null {
  if (results.length === 0) return null;
  if (results.some((result) => result.reading === 'look')) return 'look';
  if (results.some((result) => result.reading === 'judge')) return 'judge';
  return 'expected';
}

/**
 * Whether a result asks the User for a reading (DEC-UX-326): a field of Nulls per Key Field without any empty value, a
 * field of Disguised nulls where every row says something (DEC-ED-35), and a date of Date range that is up to date
 * (DEC-ED-34) have nothing to read; every other result has. The rule of the contracts, which Claude follows too.
 */
export { asksReading } from '@datahub/contracts/eda';

/** The kind of a field as the drawings show it in their header (DEC-UX-268): what identifies a row, a date, a link, a number, a text. */
export type FieldMark = 'grain' | 'date' | 'mapped' | 'number' | 'text';

export function markOf(field: Pick<EdaField, 'grain' | 'mapped' | 'dataType'>): FieldMark {
  if (field.grain) return 'grain';
  const kind = kindOf(field.dataType);
  if (kind === 'date') return 'date';
  if (field.mapped) return 'mapped';
  return kind === 'number' ? 'number' : 'text';
}

export const MARK_ICONS: Readonly<Record<FieldMark, IconName>> = {
  grain: 'fingerprint',
  date: 'calendar-blank',
  mapped: 'link',
  number: 'hash',
  text: 'tag',
};

/** How many of the needed EDA-Probes of an EDA-Step are complete. */
export function stepCount(view: Pick<EdaView, 'probes'>, step: EdaStep): { needed: number; complete: number } {
  const needed = view.probes.filter((probe) => PROBES[probe.key].step === step && probe.needed);
  return { needed: needed.length, complete: needed.filter((probe) => probe.complete).length };
}

/** The EDA-Probes of an EDA-Step in the order of the table of DEC-ED-11. */
export function probesOf(view: Pick<EdaView, 'probes'>, step: EdaStep): ProbeView[] {
  return view.probes.filter((probe) => PROBES[probe.key].step === step);
}

/**
 * Whether an EDA-Step has its tile Add probe (FR-ED-04): while it has an EDA-Probe offered that is not added yet,
 * coming ones too, as the list to add an EDA-Probe shows them (FR-ED-13).
 */
export function hasToAdd(view: Pick<EdaView, 'probes'>, step: EdaStep): boolean {
  return probesOf(view, step).some((probe) => !probe.added);
}

/**
 * Where an EDA-Probe stands in the list to add one (DEC-UX-328): added, with Data Hub's reading; added and set on part
 * of what it needs, or not run yet; open, to add it; or coming, while Data Hub does not run it (DEC-ED-27).
 */
export type ListState = 'added' | 'part' | 'open' | 'coming';

export function listStateOf(probe: Pick<ProbeView, 'added' | 'needed' | 'complete' | 'runs' | 'lastRun'>): ListState {
  if (probe.added) return probe.lastRun && (probe.complete || !probe.needed) ? 'added' : 'part';
  return probe.runs ? 'open' : 'coming';
}

/** What the list to add an EDA-Probe shows (DEC-UX-328): all, the needed ones, those Data Hub runs, or those added. */
export type ListFilter = 'all' | 'needed' | 'runs' | 'added';

export function fitsFilter(probe: Pick<ProbeView, 'added' | 'needed' | 'runs'>, filter: ListFilter): boolean {
  if (filter === 'needed') return probe.needed;
  if (filter === 'runs') return probe.runs;
  if (filter === 'added') return probe.added;
  return true;
}

/** How much its model type asks for an EDA-Probe, as the list says it: Needed, Suggested or On request (DEC-UX-328). */
export function askedOf(probe: Pick<ProbeView, 'needed' | 'level'>): Exclude<ProbeStanding, 'added'> {
  if (probe.needed) return 'needed';
  return probe.level === 'could' ? 'onRequest' : 'suggested';
}

/** Where an EDA-Probe stands on the table as a whole (DEC-UX-322): added, needed, suggested or on request. */
export type ProbeStanding = 'added' | 'needed' | 'suggested' | 'onRequest';

export function standingOf(probe: Pick<ProbeView, 'added' | 'needed' | 'level'>): ProbeStanding {
  if (probe.added) return 'added';
  if (probe.needed) return 'needed';
  return probe.level === 'could' ? 'onRequest' : 'suggested';
}

/** The fields a needed EDA-Probe must still be set on to be complete: what its last run left out (DEC-ED-21). */
export function stillMissing(probe: Pick<ProbeView, 'applies' | 'lastRun'>): string[] {
  const ran = probe.lastRun?.fields ?? [];
  return probe.applies.needs.filter((field) => !ran.includes(field));
}

/** The steps in their order, for whoever lists them. */
export { EDA_STEPS };

// ----------------------------------------------------------------------------------------------------------------
// The tab Overview (DEC-UX-391, DEC-UX-401, DEC-UX-403)

/** The short name of an EDA-Probe, in a cell of Per field, its full name on a hover (DEC-UX-401). */
export const PROBE_SHORT: Readonly<Record<ProbeKey, string>> = {
  grainHolds: 'eda.probe.grainHolds.short',
  dateRange: 'eda.probe.dateRange.short',
  volumeOverTime: 'eda.probe.volumeOverTime.short',
  settling: 'eda.probe.settling.short',
  howOftenThingsChange: 'eda.probe.howOftenThingsChange.short',
  nullsPerKeyField: 'eda.probe.nullsPerKeyField.short',
  disguisedNulls: 'eda.probe.disguisedNulls.short',
  whereGapsCluster: 'eda.probe.whereGapsCluster.short',
  distributionOfNumbers: 'eda.probe.distributionOfNumbers.short',
  distributionOfCategories: 'eda.probe.distributionOfCategories.short',
  sharePerSegment: 'eda.probe.sharePerSegment.short',
  outliers: 'eda.probe.outliers.short',
  mode: 'eda.probe.mode.short',
  spread: 'eda.probe.spread.short',
  impossibleValues: 'eda.probe.impossibleValues.short',
  storedAsText: 'eda.probe.storedAsText.short',
  variants: 'eda.probe.variants.short',
  relationshipsHold: 'eda.probe.relationshipsHold.short',
  datesInOrder: 'eda.probe.datesInOrder.short',
  addsUpToSource: 'eda.probe.addsUpToSource.short',
  derivedValuesAgree: 'eda.probe.derivedValuesAgree.short',
  differencesBetweenSegments: 'eda.probe.differencesBetweenSegments.short',
  correlations: 'eda.probe.correlations.short',
  chancePerSegment: 'eda.probe.chancePerSegment.short',
};

/**
 * How an EDA-Probe stands on a field, as its chip on Overview shows it (DEC-UX-401): read as expected, waiting for a
 * reading, read as Known, read as A problem (an issue), needed and not set on the field yet, or coming while Data Hub
 * does not run it.
 */
export type ChipState = 'expected' | 'waiting' | 'known' | 'issue' | 'needed' | 'coming';

/** How a chip says its state, on it in the table as a whole and on a hover in Per field. */
export const CHIP_TEXTS: Readonly<Record<ChipState, string>> = {
  expected: 'eda.overview.chip.expected',
  waiting: 'eda.overview.chip.waiting',
  known: 'eda.overview.chip.known',
  issue: 'eda.overview.chip.issue',
  needed: 'eda.overview.chip.needed',
  coming: 'eda.overview.chip.coming',
};

/** How the result of an EDA-Probe on a subject stands: the User's reading first, else whether it waits for one. */
export function resultState(probe: ProbeKey, result: ResultView): Extract<ChipState, 'expected' | 'waiting' | 'known' | 'issue'> {
  const yours = result.yours?.reading;
  if (yours === 'problem') return 'issue';
  if (yours === 'known') return 'known';
  if (yours === 'expected') return 'expected';
  return asksReading(probe, result) ? 'waiting' : 'expected';
}

/**
 * The EDA-Probes of an EDA-Step on a field, each with how it stands (DEC-UX-401): those whose last run is set on it,
 * by the reading of its result there; then those needed on it that are not, needed or coming.
 */
export function fieldChips(view: Pick<EdaView, 'probes'>, field: string, step: EdaStep): { probe: ProbeKey; state: ChipState }[] {
  const chips: { probe: ProbeKey; state: ChipState }[] = [];
  for (const probe of probesOf(view, step)) {
    const result = probe.lastRun?.fields.includes(field) ? probe.lastRun.results.find((one) => one.subject === field) : undefined;
    if (result) chips.push({ probe: probe.key, state: resultState(probe.key, result) });
    else if (probe.needed && probe.applies.needs.includes(field)) chips.push({ probe: probe.key, state: probe.runs ? 'needed' : 'coming' });
  }
  return chips;
}

/** A result of the last run of an EDA-Probe, with its EDA-Probe. */
export interface ResultOf {
  probe: ProbeKey;
  result: ResultView;
}

/** The results of the last runs, in the order of the EDA-Probes, that stand as asked: waiting for a reading, or issues. */
export function resultsIn(view: Pick<EdaView, 'probes'>, state: 'waiting' | 'issue'): ResultOf[] {
  return view.probes.flatMap((probe) =>
    probe.added && probe.lastRun ? probe.lastRun.results.filter((result) => resultState(probe.key, result) === state).map((result) => ({ probe: probe.key, result })) : [],
  );
}

/** The last time an EDA-Probe of the EDA ran, and who ran it; null before any run. */
export function lastRunOf(view: Pick<EdaView, 'probes'>): { at: string; by: string } | null {
  let last: { at: string; by: string } | null = null;
  for (const probe of view.probes) {
    if (probe.lastRun && (!last || Date.parse(probe.lastRun.ranAt) > Date.parse(last.at))) last = { at: probe.lastRun.ranAt, by: probe.lastRun.ranBy.name };
  }
  return last;
}

// ----------------------------------------------------------------------------------------------------------------
// The lists of Disguised nulls (DEC-ED-35)

/** The kinds of field Disguised nulls keeps a list for. */
export type DisguisedKind = 'text' | 'date' | 'number';

/**
 * The lists Disguised nulls looks for, as its parameters keep them per EDA (`{ lists }`), each part that is not there
 * or not of its shape as Data Hub proposes it.
 */
export function disguisedListsOf(params: Readonly<Record<string, unknown>> | undefined): DisguisedLists {
  const set = params?.lists;
  const lists = (typeof set === 'object' && set !== null ? set : {}) as Partial<Record<keyof DisguisedLists, unknown>>;
  const texts = (value: unknown, proposed: readonly string[]) => (Array.isArray(value) && value.every((one) => typeof one === 'string') ? [...(value as string[])] : [...proposed]);
  const numbers = Array.isArray(lists.number) && lists.number.every((one) => typeof one === 'number') ? [...(lists.number as number[])] : [...DISGUISED_DEFAULTS.number];
  return {
    text: texts(lists.text, DISGUISED_DEFAULTS.text),
    date: texts(lists.date, DISGUISED_DEFAULTS.date),
    number: numbers,
    ninesOnly: typeof lists.ninesOnly === 'boolean' ? lists.ninesOnly : DISGUISED_DEFAULTS.ninesOnly,
  };
}

/** A text as Disguised nulls compares it: whatever its capitals and the spaces around it. */
const textKey = (value: string) => value.trim().toLocaleLowerCase();

/** Whether two sets of lists look for the same values, in any order. */
export function sameLists(a: DisguisedLists, b: DisguisedLists): boolean {
  const same = <T>(one: readonly T[], other: readonly T[]) => one.length === other.length && one.every((value) => other.includes(value));
  return same(a.text.map(textKey), b.text.map(textKey)) && same(a.date, b.date) && same(a.number, b.number) && a.ninesOnly === b.ninesOnly;
}

/**
 * The lists with a value the User adds to one kind: a text trimmed, a day as YYYY-MM-DD, a number. Null when there is
 * nothing to add: nothing typed, not a day or a number, or already in the list; 'zero' for 0, which never says nothing.
 */
export function withValue(lists: DisguisedLists, kind: DisguisedKind, typed: string): DisguisedLists | 'zero' | null {
  const value = typed.trim();
  if (value === '') return null;
  if (kind === 'text') return lists.text.some((one) => textKey(one) === textKey(value)) ? null : { ...lists, text: [...lists.text, value] };
  if (kind === 'date') {
    const day = /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));
    return day && !lists.date.includes(value) ? { ...lists, date: [...lists.date, value] } : null;
  }
  const number = Number(value);
  if (!Number.isFinite(number)) return null;
  if (number === 0) return 'zero';
  return lists.number.includes(number) ? null : { ...lists, number: [...lists.number, number] };
}

/** The lists without a value of one kind. */
export function withoutValue(lists: DisguisedLists, kind: DisguisedKind, value: string | number): DisguisedLists {
  if (kind === 'text') return { ...lists, text: lists.text.filter((one) => one !== value) };
  if (kind === 'date') return { ...lists, date: lists.date.filter((one) => one !== value) };
  return { ...lists, number: lists.number.filter((one) => one !== value) };
}

// ----------------------------------------------------------------------------------------------------------------
// The rules of Impossible values (FR-ED-25)

/** The rules of a field as the parameters of Impossible values keep them per EDA (`{ rules }`); none when it holds none. */
export function keptRules(params: Readonly<Record<string, unknown>> | undefined, field: string): ImpossibleRule[] {
  const rules = params?.rules;
  const list = typeof rules === 'object' && rules !== null ? (rules as Record<string, unknown>)[field] : undefined;
  return Array.isArray(list) ? (list as ImpossibleRule[]) : [];
}

/**
 * The rules a field starts from, as eda gives them when a run leaves them out: those kept with the EDA, else those
 * Data Hub fills in from its type and role (DEC-ED-28).
 */
export function rulesStart(field: Pick<EdaField, 'name' | 'dataType' | 'role'>, params: Readonly<Record<string, unknown>> | undefined): ImpossibleRule[] {
  const kept = keptRules(params, field.name);
  return kept.length > 0 ? kept : impossibleDefaults(field);
}

/**
 * The rule of the Owner a field shows unticked with its blank on the grey of its row, which Data Hub never fills in
 * (DEC-ED-28): not before a day for a date, not above a number for a number; a text has its values to tick instead.
 */
export const BLANK_RULES: Readonly<Record<RuleFieldKind, 'notBefore' | 'notAbove' | null>> = { date: 'notBefore', number: 'notAbove', text: null, other: null };

/** The rules that hold a value: a day or a number. */
export const VALUED: Readonly<Partial<Record<RuleKind, 'day' | 'number'>>> = { notBefore: 'day', notBelow: 'number', notAbove: 'number' };

/** The name of each kind of rule, as its row on the grey and its window say it. */
export const RULE_TEXTS: Readonly<Record<RuleKind, string>> = {
  notInFuture: 'eda.rule.notInFuture',
  monday: 'eda.rule.monday',
  notBefore: 'eda.rule.notBefore',
  notNegative: 'eda.rule.notNegative',
  notBelow: 'eda.rule.notBelow',
  notAbove: 'eda.rule.notAbove',
  notZero: 'eda.rule.notZero',
  wholeNumber: 'eda.rule.wholeNumber',
  onlyValues: 'eda.rule.onlyValues',
  anyValue: 'eda.rule.anyValue',
};

/** The icon of each kind of rule in the window of a rule. */
export const RULE_ICONS: Readonly<Record<RuleKind, IconName>> = {
  notInFuture: 'calendar-blank',
  monday: 'calendar-dots',
  notBefore: 'arrow-line-left',
  notNegative: 'minus',
  notBelow: 'arrow-line-down',
  notAbove: 'arrow-line-up',
  notZero: 'circle',
  wholeNumber: 'number-circle-one',
  onlyValues: 'list-checks',
  anyValue: 'asterisk',
};

/** The rows that break each kind of rule, as the numbers of a result name them. */
export const BREAKS_TEXTS: Readonly<Record<RuleKind, string>> = {
  notInFuture: 'eda.impossible.breaks.notInFuture',
  monday: 'eda.impossible.breaks.monday',
  notBefore: 'eda.impossible.breaks.notBefore',
  notNegative: 'eda.impossible.breaks.notNegative',
  notBelow: 'eda.impossible.breaks.notBelow',
  notAbove: 'eda.impossible.breaks.notAbove',
  notZero: 'eda.impossible.breaks.notZero',
  wholeNumber: 'eda.impossible.breaks.wholeNumber',
  onlyValues: 'eda.impossible.breaks.onlyValues',
  anyValue: 'eda.impossible.breaks.anyValue',
};

/**
 * The kinds of rule a field has in its list on the grey of its row: those it holds, those Data Hub fills in for it,
 * ticked or not, its blank, and for a text only these values. A field that holds Any value can be true has that rule
 * alone (DEC-ED-57).
 */
export function rulesInList(field: Pick<EdaField, 'dataType' | 'role'>, rules: readonly ImpossibleRule[]): RuleKind[] {
  if (anyValueOf(rules)) return ['anyValue'];
  const kind = ruleKindOf(field);
  const blank = BLANK_RULES[kind];
  const listed: RuleKind[] = [...rules.map((rule) => rule.kind), ...impossibleDefaults(field).map((rule) => rule.kind), ...(blank ? [blank] : []), ...(kind === 'text' ? (['onlyValues'] as const) : [])];
  return RULES_BY_KIND[kind].filter((one) => listed.includes(one));
}

/**
 * The kinds of rule the window of a rule can add to a field: those of its kind that are not in its list yet; none
 * beside Any value can be true (DEC-ED-57).
 */
export function rulesToAdd(field: Pick<EdaField, 'dataType' | 'role'>, rules: readonly ImpossibleRule[]): RuleKind[] {
  const listed = rulesInList(field, rules);
  if (listed.includes('anyValue')) return [];
  return RULES_BY_KIND[ruleKindOf(field)].filter((one) => !listed.includes(one));
}

/** Whether a field can take Any value can be true: only as its only rule, so while it holds no other (DEC-ED-57). */
export const anyValueFits = (rules: readonly ImpossibleRule[]): boolean => rules.every((rule) => rule.kind === 'anyValue');

/** A rule as it compares: its parts in a fixed order. */
const ruleKey = (rule: ImpossibleRule): string =>
  JSON.stringify([
    rule.kind,
    rule.by,
    'day' in rule ? rule.day : null,
    'number' in rule ? rule.number : null,
    'values' in rule ? [...rule.values].sort() : null,
    'why' in rule ? rule.why : null,
    rule.condition ? [rule.condition.kind, rule.condition.field, rule.condition.value] : null,
  ]);

/** Whether two rules are the same, with their values and condition. */
export const sameRule = (a: ImpossibleRule, b: ImpossibleRule): boolean => ruleKey(a) === ruleKey(b);

/** Whether two lists of rules hold the same rules, in any order. */
export const sameRules = (a: readonly ImpossibleRule[], b: readonly ImpossibleRule[]): boolean => a.length === b.length && a.every((rule) => b.some((other) => sameRule(rule, other)));

/** The rules of a field with a rule in place of the one of its kind, or added; in the order of the kinds of rule. */
export function withRule(rules: readonly ImpossibleRule[], rule: ImpossibleRule): ImpossibleRule[] {
  return [...rules.filter((one) => one.kind !== rule.kind), rule].sort((a, b) => RULE_KINDS.indexOf(a.kind) - RULE_KINDS.indexOf(b.kind));
}

/** The rules of a field without the rule of a kind. */
export const withoutRule = (rules: readonly ImpossibleRule[], kind: RuleKind): ImpossibleRule[] => rules.filter((one) => one.kind !== kind);

/** The values only these values holds; none without the rule. */
export function onlyValuesOf(rules: readonly ImpossibleRule[]): string[] {
  const rule = rules.find((one) => one.kind === 'onlyValues');
  return rule?.kind === 'onlyValues' ? rule.values : [];
}

/** A value of a text ticked, or no longer: the rule only these values with it, or without it, gone when none is left. */
export function withValueTicked(rules: readonly ImpossibleRule[], value: string, on: boolean): ImpossibleRule[] {
  const rule = rules.find((one) => one.kind === 'onlyValues');
  const before = onlyValuesOf(rules);
  const values = on ? (before.includes(value) ? before : [...before, value]) : before.filter((one) => one !== value);
  if (values.length === 0) return withoutRule(rules, 'onlyValues');
  return withRule(rules, { by: 'owner', ...(rule?.condition ? { condition: rule.condition } : {}), kind: 'onlyValues', values });
}

/**
 * The values Data Hub found in a text, for only these values (FR-ED-25): while it looks, what it found, a read the User
 * approves first, or why it found none.
 */
export type FoundValues =
  | { state: 'looking' }
  | Extract<ValuesAnswer, { state: 'ran' }>
  | { state: 'approve'; bytes: number }
  | { state: 'refused'; reason: string }
  | { state: 'failed' };

/** The values of a text to tick, the most first, with the rows each has; those ticked that were not found, last. */
export function valuesToTick(result: ImpossibleResult | null, found: FoundValues | undefined, ticked: readonly string[]): { values: { value: string; rows: number | null }[]; filled: number; more: number } {
  const texts = result?.texts;
  const source = texts ? { values: texts.top, filled: result.filled, more: Math.max(0, texts.values - texts.top.length) } : found?.state === 'ran' ? found : null;
  const seen = source?.values ?? [];
  const extra = ticked.filter((value) => !seen.some((one) => one.value === value)).map((value) => ({ value, rows: null }));
  return { values: [...seen.map((one) => ({ value: one.value, rows: one.rows })), ...extra], filled: source?.filled ?? 0, more: source?.more ?? 0 };
}

/** The fields a run of Impossible values waits for: those without a rule (DEC-ED-30). */
export const ruleless = (fields: readonly string[], rulesOf: (field: string) => readonly ImpossibleRule[]): string[] => fields.filter((field) => rulesOf(field).length === 0);

/** A number as a rule takes it, from what is typed; null when it is not one. */
export function ruleNumber(typed: string): number | null {
  const text = typed.trim().replace(',', '.');
  if (text === '') return null;
  const value = Number(text);
  return Number.isFinite(value) ? value : null;
}

/** The kind of a field a condition can be on (DEC-ED-49): a text, a number, a date or true or false; null for another. */
export function conditionKindOf(dataType: string | null): 'text' | 'number' | 'date' | 'boolean' | null {
  const base = (dataType ?? '').trim().toUpperCase().replace(/\(.*$/, '');
  if (base === 'BOOL' || base === 'BOOLEAN') return 'boolean';
  const kind = kindOf(dataType);
  return kind === 'other' ? null : kind;
}

/** Why Data Hub fills in a rule of its own for a field, as the grey of its row says under it (DEC-ED-28). */
export function dataHubWhy(kind: RuleKind, field: Pick<EdaField, 'role'>): string {
  if (kind === 'monday') return 'eda.rule.why.period';
  if (kind === 'notInFuture') return 'eda.rule.why.date';
  if (kind === 'notNegative' && field.role === 'addsUp') return 'eda.rule.why.addsUp';
  if (kind === 'notNegative' && field.role === 'uniqueCount') return 'eda.rule.why.uniqueCount';
  return 'eda.rule.why.dataHub';
}

/**
 * A value that breaks a rule as a finding (DEC-ED-45): the rows of the field with that value, a number as a number and
 * a date as its day, opened in Query.
 */
export function breakingFinding(kind: RuleFieldKind, field: string, value: string): Finding {
  const equals = kind === 'number' && Number.isFinite(Number(value)) ? Number(value) : kind === 'date' ? value.slice(0, 10) : value;
  return { label: t('eda.impossible.finding.label', { field, value: value.slice(0, 150) }), selection: { where: [{ kind: 'equals', field, value: equals }] } };
}

/** A value typed for a condition, as eda takes it for the kind of its field; null when it does not fit. */
export function conditionValue(kind: 'text' | 'number' | 'date' | 'boolean', typed: string): string | number | boolean | null {
  if (kind === 'number') return ruleNumber(typed);
  if (kind === 'boolean') return typed === 'true' ? true : typed === 'false' ? false : null;
  if (kind === 'date') return /^\d{4}-\d{2}-\d{2}$/.test(typed) ? typed : null;
  return typed.trim() === '' ? null : typed;
}

// ----------------------------------------------------------------------------------------------------------------
// Numbers

/** About `count` round steps from 0 to above `max`: 1, 2 or 5 times a power of ten. */
export function niceTicks(max: number, count = 4): number[] {
  if (!(max > 0)) return [0];
  const raw = max / count;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = ([1, 2, 2.5, 5, 10].map((factor) => factor * power).find((candidate) => candidate >= raw) ?? 10 * power);
  const ticks: number[] = [];
  for (let value = 0; value <= max + step * 1e-9; value += step) ticks.push(Number(value.toPrecision(12)));
  if ((ticks.at(-1) ?? 0) < max) ticks.push(Number((ticks.length * step).toPrecision(12)));
  return ticks;
}

/** A share as people read it: one decimal under 10%, none above, and "< 0.1%" rather than 0 for a few. */
export function percent(part: number, whole: number, language: 'nl' | 'en'): string {
  if (whole <= 0 || part <= 0) return `${new Intl.NumberFormat(language === 'nl' ? 'nl-BE' : 'en-GB').format(0)}%`;
  const share = (part / whole) * 100;
  const format = (value: number, digits: number) => new Intl.NumberFormat(language === 'nl' ? 'nl-BE' : 'en-GB', { maximumFractionDigits: digits }).format(value);
  if (share < 0.1) return `< ${format(0.1, 1)}%`;
  return `${format(share, share < 10 ? 1 : 0)}%`;
}

/** A number as the language writes it, rounded to what can be read. */
export function number(value: number, language: 'nl' | 'en'): string {
  const digits = Math.abs(value) >= 100 ? 0 : Math.abs(value) >= 10 ? 1 : 2;
  return new Intl.NumberFormat(language === 'nl' ? 'nl-BE' : 'en-GB', { maximumFractionDigits: digits }).format(value);
}

/** The week of a day as ISO 8601 numbers it, with its year and its Monday: week 1 holds the first Thursday of the year. */
export function isoWeek(date: string): { week: number; year: number; monday: string } {
  const time = Date.parse(`${date.slice(0, 10)}T00:00:00Z`);
  const monday = time - ((new Date(time).getUTCDay() + 6) % 7) * 86_400_000;
  const thursday = monday + 3 * 86_400_000;
  const year = new Date(thursday).getUTCFullYear();
  return { week: Math.floor((thursday - Date.UTC(year, 0, 1)) / 86_400_000 / 7) + 1, year, monday: new Date(monday).toISOString().slice(0, 10) };
}

/** A day of a period, such as "1 Apr 2024". */
export function periodDay(start: string, language: 'nl' | 'en'): string {
  return new Intl.DateTimeFormat(language === 'nl' ? 'nl-BE' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${start.slice(0, 10)}T00:00:00Z`));
}

// ----------------------------------------------------------------------------------------------------------------
// Volume over time, per block of days (DEC-ED-23)

/** The blocks of days the chart of Volume over time is drawn in, from a Monday, never a month. */
export const BLOCKS = [7, 14, 21, 28] as const;
export type BlockDays = (typeof BLOCKS)[number];

/** One block of the chart: when it starts, its rows and the sum of its measure, and whether it is empty or current. */
export interface VolumeBlock {
  start: string;
  rows: number;
  sum: number | null;
  /** A period in it has no row at all, between the first and the last. */
  empty: boolean;
  /** It holds the current period, not complete yet. */
  current: boolean;
}

const DAY = 86_400_000;
const dayOf = (start: string) => Date.parse(`${start.slice(0, 10)}T00:00:00Z`);

/**
 * The periods of a result added up per block of `days` days, from the Monday on or before the first period: a day is
 * counted in the block it falls in, a week in the block its Monday falls in. A block with a period without rows is
 * empty; the block of the current period is current.
 */
export function volumeBlocks(result: Pick<VolumeResult, 'periods' | 'empty' | 'current'>, days: BlockDays): VolumeBlock[] {
  const first = result.periods[0];
  if (!first) return [];
  const firstDay = dayOf(first.start);
  // Monday on or before the first period: getUTCDay is 0 on a Sunday.
  const anchor = firstDay - ((new Date(firstDay).getUTCDay() + 6) % 7) * DAY;
  const empty = new Set(result.empty.map((start) => start.slice(0, 10)));
  const current = result.current?.slice(0, 10) ?? null;
  const blocks = new Map<number, VolumeBlock>();
  for (const period of result.periods) {
    const index = Math.floor((dayOf(period.start) - anchor) / (days * DAY));
    const block = blocks.get(index) ?? { start: new Date(anchor + index * days * DAY).toISOString().slice(0, 10), rows: 0, sum: null, empty: false, current: false };
    block.rows += period.rows;
    if (period.sum !== null) block.sum = (block.sum ?? 0) + period.sum;
    const day = period.start.slice(0, 10);
    if (empty.has(day)) block.empty = true;
    if (day === current) block.current = true;
    blocks.set(index, block);
  }
  return [...blocks.entries()].sort(([a], [b]) => a - b).map(([, block]) => block);
}

// ----------------------------------------------------------------------------------------------------------------
// The detail of an EDA-Probe in rows, and the sheet of a reading (DEC-UX-385, DEC-UX-388, DEC-UX-397)

/**
 * Which fields an EDA-Probe can be set on besides those it needs: any field, the dates, the numbers or the texts
 * (DEC-ED-17); for Impossible values a field a rule fits, a date, a number or a text, that is not mapped to an Entity
 * (DEC-ED-31); for Relationships hold a field mapped to an Entity (FR-ED-26).
 */
const FITS: Readonly<Partial<Record<ProbeKey, 'any' | 'date' | 'number' | 'text' | 'rule' | 'mapped'>>> = {
  nullsPerKeyField: 'any',
  disguisedNulls: 'any',
  volumeOverTime: 'date',
  dateRange: 'date',
  distributionOfNumbers: 'number',
  distributionOfCategories: 'text',
  impossibleValues: 'rule',
  relationshipsHold: 'mapped',
};

/** Whether a field fits an EDA-Probe, so that a row of it can be added (DEC-ED-17). */
export function fitsProbe(probe: ProbeKey, field: Pick<EdaField, 'dataType'> & Partial<Pick<EdaField, 'mapped'>>): boolean {
  const kind = FITS[probe];
  // Any field that is not mapped: a field that is neither a date, a number nor a text holds Any value can be true (DEC-ED-57).
  if (kind === 'rule') return !field.mapped;
  if (kind === 'mapped') return field.mapped === true;
  return kind === 'any' || (kind !== undefined && kindOf(field.dataType) === kind);
}

/** The EDA-Probes set on dates, which add a date rather than a field (DEC-UX-385). */
export const onDates = (probe: ProbeKey): boolean => probe === 'volumeOverTime' || probe === 'dateRange';

/**
 * The Messages of the Resource of an EDA, for Ask the Data Team on Relationships hold (DEC-ED-60): the Messages, the
 * kinds the User may write, whether they decide on Requests, the Owner Unit of a Collection by its ID, and what to tell
 * the app once a Message changed.
 */
export interface EdaTalk {
  client: MessagesClient;
  writes: readonly string[];
  decides: boolean;
  ownerOf: (collection: string) => string | null;
  onchanged?: () => void;
}

/**
 * What the detail of an EDA-Probe records from a reading (DEC-ED-38, DEC-UX-388): the Resource Card, read for what was
 * recorded from a result, its Known Gaps and pitfalls added, changed or removed one by one as on the Resource Card, and
 * the Signal of A problem to the Data Team on the Resource, for a User who may write one.
 */
export interface EdaRecorder {
  card: (id: string) => Promise<ResourceDetail>;
  addGap: Catalogue['addGap'];
  changeGap: Catalogue['changeGap'];
  removeGap: Catalogue['removeGap'];
  addPitfall: Catalogue['addPitfall'];
  changePitfall: Catalogue['changePitfall'];
  removePitfall: Catalogue['removePitfall'];
  /** Writes a Signal on the Resource, in the language of the User; absent when they may not write one. */
  signal?: (id: string, text: string) => Promise<void>;
}

/** What was recorded from the result of an EDA-Probe on a subject: the Known Gaps and pitfalls that keep its EdaLink (DEC-ED-38). */
export interface Recorded {
  gaps: KnownGap[];
  pitfalls: Pitfall[];
}

/** What the Resource Card holds from the result of an EDA-Probe on a subject, a field or '' for the table as a whole. */
export function recordedFrom(card: Pick<ResourceDetail['card'], 'knownGaps' | 'pitfalls'>, probe: ProbeKey, subject: string): Recorded {
  const from = (link: { probe: ProbeKey; field: string | null } | null | undefined) => link?.probe === probe && (link.field ?? '') === subject;
  return { gaps: card.knownGaps.filter((gap) => from(gap.eda)), pitfalls: card.pitfalls.filter((pitfall) => from(pitfall.eda)) };
}

/** Whether anything was recorded. */
export const anyRecorded = (recorded: Recorded | undefined): boolean => recorded !== undefined && recorded.gaps.length + recorded.pitfalls.length > 0;

/**
 * Whether a result waits for the reading of who works on the EDA (DEC-UX-385, DEC-UX-397): it asks for one and has none,
 * or Known or A problem was chosen and nothing is recorded from it yet. While the Resource Card is not read, a reading
 * given counts as read.
 */
export function waitsForReading(probe: ProbeKey, result: ResultView, recorded: Recorded | undefined): boolean {
  if (!asksReading(probe, result)) return false;
  const reading = result.yours?.reading;
  if (!reading) return true;
  return reading !== 'expected' && recorded !== undefined && !anyRecorded(recorded);
}

/** What fits an EDA-Probe after Known or A problem (DEC-ED-38): a Known Gap where data is missing, a pitfall where it is easily misread. */
export function fitsRecord(probe: ProbeKey): 'gap' | 'pitfall' {
  return probe === 'grainHolds' || probe === 'distributionOfNumbers' || probe === 'distributionOfCategories' ? 'pitfall' : 'gap';
}

const DAY_MS = 86_400_000;
/** A day some days after another, as YYYY-MM-DD. */
export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date.slice(0, 10)}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

/**
 * The scope a result proposes for its Known Gap, which the Owner changes as they like (DEC-UX-389, DEC-UX-392): the
 * field for Nulls per Key Field and Disguised nulls; the first period without rows for Volume over time and the
 * periods after the last for Date range, on the date it looked at; none for the others.
 */
export function proposedScope(probe: ProbeKey, result: ResultView): GapScope | null {
  const field = result.subject;
  switch (probe) {
    case 'nullsPerKeyField':
    case 'disguisedNulls':
      return field ? { fields: [field] } : null;
    case 'impossibleValues': {
      // The rows with the values that break its rules the most.
      const values = (result.data as ImpossibleResult).breaking.map((one) => one.value).filter((value) => value.trim() !== '' && value.length <= 200);
      return field && values.length > 0 ? { rows: { field, is: 'oneOf', values } } : null;
    }
    case 'volumeOverTime': {
      const data = result.data as VolumeResult;
      const first = data.empty[0];
      if (!first) return null;
      return { period: { from: first.slice(0, 10), to: data.unit === 'week' ? addDays(first, 6) : first.slice(0, 10), dateField: field } };
    }
    case 'dateRange': {
      const data = result.data as { unit: 'day' | 'week'; last: string | null };
      if (!data.last) return null;
      const after = data.unit === 'week' ? addDays(isoWeek(data.last).monday, 7) : addDays(data.last, 1);
      return { period: { from: after, to: null, dateField: field } };
    }
    case 'distributionOfNumbers':
      return segmentScope((result.data as DistributionResult).segment?.filter);
    default:
      return null;
  }
}

/**
 * From a segment of Distribution of numbers, the rows of its filter (DEC-ED-72), where a Known Gap can hold them
 * exactly: the values of a text it is, its empty rows, or the days of a range on a date, before counted out. Is not
 * one of, has a value and a range of a number a Known Gap cannot hold: none is proposed for them.
 */
function segmentScope(filter: SegmentFilter | undefined): GapScope | null {
  if (!filter) return null;
  switch (filter.kind) {
    case 'oneOf':
      return filter.values.length <= 50 && filter.values.every((value) => value.trim() !== '' && value.trim().length <= 200) ? { rows: { field: filter.field, is: 'oneOf', values: [...filter.values] } } : null;
    case 'empty':
      return { rows: { field: filter.field, is: 'empty' } };
    case 'range': {
      const day = (bound: string | number | undefined) => (typeof bound === 'string' && /^\d{4}-\d{2}-\d{2}/.test(bound) ? bound.slice(0, 10) : null);
      const from = day(filter.from);
      const before = day(filter.before);
      // A bound that is not a day is that of a number.
      if ((filter.from !== undefined && from === null) || (filter.before !== undefined && before === null)) return null;
      const to = before === null ? null : addDays(before, -1);
      if (from === null && to === null) return null;
      return from !== null && to !== null && from > to ? null : { period: { from, to, dateField: filter.field } };
    }
    default:
      return null;
  }
}

/**
 * A period without rows of Volume over time as a finding, to open in Query (DEC-ED-45): named in words, such as "the
 * week of 1 Apr 2024", and narrowed to its date from two periods before it to two after it, so that the query shows
 * where it stopped and came back.
 */
export function emptyFinding(unit: VolumeResult['unit'], field: string, start: string, language: 'nl' | 'en'): Finding {
  const period = unit === 'week' ? 7 : 1;
  return {
    label: t('eda.finding.label', { unit, day: periodDay(start, language) }),
    selection: { where: [{ kind: 'range', field, from: addDays(start, -2 * period), before: addDays(start, 3 * period) }] },
  };
}

/**
 * How calm the volume of a date is, closed in one line (DEC-UX-387): its swing around its own average, as a share, per
 * the fewest and the most days of a block, such as ± 11% per 7 days to ± 10% per 28 days.
 */
export function calmRange(units: readonly VolumeUnit[]): { from: { days: number; swing: number }; to: { days: number; swing: number } } | null {
  const blocks = units.filter((unit) => unit.days >= 7 && unit.average > 0).sort((a, b) => a.days - b.days);
  const first = blocks[0];
  const last = blocks.at(-1);
  if (!first || !last) return null;
  return { from: { days: first.days, swing: first.sd / first.average }, to: { days: last.days, swing: last.sd / last.average } };
}

// ----------------------------------------------------------------------------------------------------------------
// The start of a new EDA (DEC-UX-404, DEC-UX-405)

/** Why the best next step helps, in a sentence with the fields of this Resource, on Overview and on the start. */
export const NEXT_TEXTS: Readonly<Partial<Record<ProbeKey, string>>> = {
  grainHolds: 'eda.next.grainHolds',
  nullsPerKeyField: 'eda.next.nullsPerKeyField',
  volumeOverTime: 'eda.next.volumeOverTime',
  distributionOfNumbers: 'eda.next.distributionOfNumbers',
  distributionOfCategories: 'eda.next.distributionOfCategories',
  dateRange: 'eda.next.dateRange',
  disguisedNulls: 'eda.next.disguisedNulls',
  impossibleValues: 'eda.next.impossibleValues',
};

/**
 * What the start of a new EDA says of its table that the EDA does not hold (DEC-UX-405): what BigQuery keeps about it
 * before any run, its rows, its size and its partitions, as the page of the Resource shows them; its partition, as it
 * was recorded; and what each field is, its Business Description, else its description from dbt. A part that could
 * not be read is left out: `storage` null, `partition` and `descriptions` absent.
 */
export interface EdaTable {
  storage: Pick<Storage, 'rows' | 'bytes' | 'partitions'> | null;
  /** Its partition field and unit, null when it has none. */
  partition?: Details['partition'];
  descriptions?: Readonly<Record<string, string>>;
}

/** The table of the start from the Resource as catalogue gives it and its storage as query gives it, each when it came. */
export function tableFrom(detail: Pick<ResourceDetail, 'fields' | 'details'> | null, storage: Storage | null): EdaTable {
  return {
    storage: storage ? { rows: storage.rows, bytes: storage.bytes, partitions: storage.partitions } : null,
    ...(detail
      ? {
          partition: detail.details.partition,
          descriptions: Object.fromEntries(detail.fields.map((field) => [field.name, field.businessDescription.trim() || field.description.trim()])),
        }
      : {}),
  };
}

/** Whether an EDA is new: no EDA-Probe added yet, so that it opens on its start (DEC-UX-405). */
export const isNew = (view: Pick<EdaView, 'probes'>): boolean => !view.probes.some((probe) => probe.added);

/**
 * The EDAs whose start the User led past with "Or see all EDA-Steps first", in this browser session (DEC-UX-405):
 * in the session storage of the browser, else in memory where the browser keeps none.
 */
const passed = new Set<string>();
const passedKey = (id: string) => `datahub.eda.start.passed.${id}`;

export function startPassed(id: string): boolean {
  if (passed.has(id)) return true;
  try {
    return sessionStorage.getItem(passedKey(id)) === '1';
  } catch {
    return false;
  }
}

export function passStart(id: string): void {
  try {
    sessionStorage.setItem(passedKey(id), '1');
  } catch {
    passed.add(id);
  }
}

/**
 * The Learning Card on the EDA, which its start links to (DEC-UX-405): the topic of the plan The EDA gate. As every
 * link to a card, it shows once the card is written (DEC-LR-28).
 */
export const EDA_CARD = 'K3.3';
