import {
  appliesTo,
  bestNext,
  coverage,
  type EdaResource,
  type EdaView,
  isComplete,
  isNeeded,
  isNullsV2,
  levelOf,
  neededOf,
  type NullsResult,
  nullsGroupedBy,
  PROBES,
  probesFor,
  type ProbeKey,
  type ProbeView,
  type ResultView,
  type RunCover,
  type RunView,
} from '@datahub/contracts/eda';
import { isInForce, strongestOf, writtenOn } from '@datahub/contracts/notes';
import type { EdaSource, SourceNote } from './catalogue.js';
import type { Eda, EdaState, RanOf, Run, SeenMark } from './edas.js';
import { shownOf, stateShown } from './hidden.js';
import { weighedByOf } from './probes/categories.js';
import { disguisedOf } from './probes/selection.js';

/** How many needed EDA-Probes a Resource has and how many are complete, from the fields its EDA-Probes last ran on. */
export type NeededOf = (resource: EdaResource, runs: readonly RunCover[]) => { total: number; complete: number };

/**
 * How many needed EDA-Probes are complete (FR-ED-05, DEC-ED-21): those Data Hub cannot run yet count as needed too, so
 * that no Resource reaches 4 · Explored before its model type can be fully explored (OP-ED-09).
 */
export const NEEDED: NeededOf = neededOf;

/**
 * What each EDA-Probe last ran on, which is what it covers (DEC-ED-17, DEC-ED-21): each field by its own last run, an
 * outdated result too (DEC-ED-77).
 */
export const coversOf = (state: EdaState): RunCover[] => state.lastRuns.map((run) => ({ probe: run.probe, fields: run.fields }));

/** Whether an EDA in progress is to become Explored: every needed EDA-Probe complete, and at least one needed (FR-ED-12). */
export function explorable(eda: Pick<Eda, 'status'>, needed: { total: number; complete: number }): boolean {
  return eda.status === 'inProgress' && needed.total > 0 && needed.complete === needed.total;
}

/**
 * The settings of an EDA-Probe that hold for every field it is set on, as a run takes them (DEC-ED-77): what
 * Distribution of categories weighs by, and the lists of Disguised nulls. Volume over time has no setting any more
 * (DEC-ED-81). A run on one field changes them for all, so the result of another field made with other values is
 * outdated.
 */
const WIDE: Partial<Record<ProbeKey, (source: EdaSource, params: Record<string, unknown>) => unknown>> = {
  distributionOfCategories: weighedByOf,
  disguisedNulls: (_source, params) => disguisedOf(params),
};

/** A result of a last run, as whether it is outdated is told: its subject and what it found. */
export type Outdated = (ran: RanOf, result: Pick<Run['results'][number], 'subject' | 'data'>) => boolean;

/**
 * Whether a result of Nulls grouped its empty rows by other Key Fields than its field would be grouped by now
 * (DEC-ED-112, DEC-ED-115): a Key Field marked on the Resource Card since its run, ticked by default, or one unmarked
 * since. Compared as sets, as the order of the Resource Card changes no grouping. A result made before Nulls grouped
 * anything has no Key Fields it grouped by, and stays as it is.
 */
function nullsOutdated(source: EdaSource, params: Record<string, unknown>): Outdated {
  return (_ran, { subject, data }) => {
    const result = data as NullsResult;
    if (!isNullsV2(result)) return false;
    const now = new Set(nullsGroupedBy(source.resource, params, subject));
    return result.by.length !== now.size || result.by.some((name) => !now.has(name));
  };
}

/**
 * Whether a result of an EDA-Probe was made with other settings than it would run with now: other values of its
 * settings for every field than it is set on now (DEC-ED-77), or, for Nulls, other Key Fields to group by (DEC-ED-115).
 */
export function outdatedOf(source: EdaSource, probe: ProbeKey, params: Record<string, unknown>): Outdated {
  if (probe === 'nullsPerKeyField') return nullsOutdated(source, params);
  const wide = WIDE[probe];
  if (!wide) return () => false;
  const now = JSON.stringify(wide(source, params));
  return (ran) => JSON.stringify(wide(source, ran.params)) !== now;
}

/**
 * A result as the tab Steps shows it: whether it was marked as seen, by whom and when, and the Notes in force written on
 * it, by the strongest (DEC-ED-78, FR-ED-32, FR-ED-33); in a last run, the run it comes from, by its id, with what it
 * read (DEC-UX-426), and whether it is outdated (DEC-ED-77).
 */
function resultView(run: Run, seen: readonly SeenMark[], notes: readonly SourceNote[] | null, outdated: Outdated): ResultView[] {
  return run.results.map(({ ran, ...result }) => {
    const mark = seen.find((one) => one.probe === run.probe && one.subject === result.subject);
    const written = notes?.filter((note) => isInForce(note) && writtenOn(note, run.probe, result.subject));
    return {
      ...result,
      seen: mark ? { by: mark.by, at: mark.at.toISOString() } : null,
      ...(written ? { notes: { strongest: strongestOf(written), inForce: written.length } } : {}),
      ...(ran ? { ran: { id: ran.runId, at: ran.at.toISOString(), by: ran.by, bytes: ran.bytes, rows: ran.rows } } : {}),
      ...(ran && outdated(ran, result) ? { outdated: true } : {}),
    };
  });
}

/**
 * A run as the tab Steps shows it, with what it read, its bytes and its rows (DEC-UX-426), and the rows it ran on, the
 * whole table too (OP-ED-12). The marks of seen and the Notes given are of the results of the last run on the whole
 * table: a run on a selection is shown without them. Given, `outdated` says of a result of a last run whether it is to
 * run again (DEC-ED-77).
 */
export function runView(run: Run, seen: readonly SeenMark[], notes: readonly SourceNote[] | null = null, outdated: Outdated = () => false): RunView {
  return {
    id: run.id,
    ranAt: run.ranAt.toISOString(),
    ranBy: run.ranBy,
    bytes: run.bytes,
    rows: run.rows,
    fields: run.fields,
    params: run.params,
    selection: run.selection,
    results: resultView(run, run.selection.where.length === 0 ? seen : [], run.selection.where.length === 0 ? notes : null, outdated),
  };
}

/**
 * The EDA as the tab Steps and the Maturity of its Resource show it (FR-ED-04, TR-ED-01): its status, the EDA-Probes
 * of its model type with their level, whether Data Hub runs them, added and complete, their last run with its results,
 * marked as seen or not and with their Notes, what it covers per field and in its four places, and the best next step (DEC-ED-16).
 * Only on the fields colleagues see, for everyone: what it holds on a Hidden Field stays in its tables (TR-ED-26).
 */
export function viewOf(source: EdaSource, collection: { id: string; name: string } | null, eda: Eda, held: EdaState, needed: NeededOf = NEEDED): EdaView {
  const resource = source.resource;
  const state = stateShown(held, shownOf(source));
  const covers = coversOf(state);
  const probes = probesFor(resource.modelType).map((key): ProbeView => {
    const added = state.probes.find((probe) => probe.probe === key);
    const last = state.lastRuns.find((run) => run.probe === key);
    return {
      key,
      level: levelOf(key, resource.modelType) ?? 'could',
      runs: PROBES[key].runs,
      needed: isNeeded(key, resource),
      added: added !== undefined,
      complete: isComplete(key, resource, covers),
      applies: appliesTo(key, resource),
      fields: added?.fields ?? [],
      params: added?.params ?? {},
      lastRun: last ? runView(last, state.seen, source.notes, outdatedOf(source, key, added?.params ?? last.params)) : null,
    };
  });
  return {
    resource: { ...resource, collection },
    status: eda.status,
    startedBy: eda.startedBy,
    startedAt: eda.startedAt.toISOString(),
    exploredAt: eda.exploredAt?.toISOString() ?? null,
    needed: needed(resource, covers),
    probes,
    coverage: coverage(resource, covers),
    next: bestNext(resource, covers),
  };
}
