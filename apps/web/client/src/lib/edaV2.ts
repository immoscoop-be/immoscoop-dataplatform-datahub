import { asksReading, PROBES, probesFor, type EdaField, type EdaStep, type EdaView, type ProbeKey, type ProbeView, type ResultView } from '@datahub/contracts/eda';
import { kindOf } from '@datahub/contracts/model-types';
import type { Note } from '@datahub/contracts/notes';
import type { FilterField } from '@datahub/contracts/row-filter';
import type { IconName } from '@datahub/ui/foundations/icons.js';
import { fitsProbe } from './eda.js';
import type { NoteStart } from './notes.svelte.js';

/**
 * edaV2, the EDA of a Resource as a tab of its page (docs/design/screens/edav2-resource.html): a grid with a row per
 * field and a column per EDA-Probe, each cell one EDA-Probe on one field. It is an exercise next to the current EDA: the
 * same eda, the same EDA and the same rules of `@datahub/contracts/eda`, read cell by cell. What the screens read from
 * an EDA is here, so that it can be tested without them.
 */

/**
 * The Notes of a Resource on the page of a cell (DEC-UX-420): every Note of it, which the Notes table filters, the fields
 * as the Row filter takes them, whether the User may write Notes, and the Note sheet over the page, to read a Note or to
 * write a new one, started as the cell starts it.
 */
export interface CellNotes {
  /** Every Note of the Resource, in force or not; undefined while they are read. */
  list: readonly Note[] | undefined;
  fields: readonly FilterField[];
  canWrite: boolean;
  open: (code: string) => void;
  write: (start: NoteStart) => void;
}

/**
 * The state of a cell, in the groups of the legend: Needs you (needed, to read, a problem), Fine (nothing found,
 * Expected, Known) and Not done yet (not applied, changed since its run, not run, and not run by Data Hub yet); a cell of
 * an EDA-Probe that does not apply to its field is no state to filter on.
 */
export const CELL_STATES = ['needed', 'toread', 'problem', 'nothing', 'expected', 'known', 'open', 'changed', 'notrun', 'coming'] as const;
export type CellState = (typeof CELL_STATES)[number] | 'na';

/** The groups of the legend, each with its states, in order. */
export const CELL_GROUPS: readonly { name: string; states: readonly CellState[] }[] = [
  { name: 'edaV2.group.needsYou', states: ['needed', 'toread', 'problem'] },
  { name: 'edaV2.group.fine', states: ['nothing', 'expected', 'known'] },
  { name: 'edaV2.group.notYet', states: ['open', 'changed', 'notrun', 'coming'] },
];

/** Each state: its icon, its name and what it means, said on hover. */
export const CELL_LOOK: Readonly<Record<CellState, { icon: IconName; text: string; title: string }>> = {
  needed: { icon: 'circle-dashed', text: 'edaV2.state.needed', title: 'edaV2.state.needed.title' },
  toread: { icon: 'eye-fill', text: 'edaV2.state.toread', title: 'edaV2.state.toread.title' },
  problem: { icon: 'flag-fill', text: 'edaV2.state.problem', title: 'edaV2.state.problem.title' },
  nothing: { icon: 'check', text: 'edaV2.state.nothing', title: 'edaV2.state.nothing.title' },
  expected: { icon: 'check-circle-fill', text: 'edaV2.state.expected', title: 'edaV2.state.expected.title' },
  known: { icon: 'bookmark-simple-fill', text: 'edaV2.state.known', title: 'edaV2.state.known.title' },
  open: { icon: 'circle', text: 'edaV2.state.open', title: 'edaV2.state.open.title' },
  changed: { icon: 'arrow-clockwise', text: 'edaV2.state.changed', title: 'edaV2.state.changed.title' },
  notrun: { icon: 'hourglass-medium', text: 'edaV2.state.notrun', title: 'edaV2.state.notrun.title' },
  coming: { icon: 'lock-simple', text: 'edaV2.state.coming', title: 'edaV2.state.coming.title' },
  na: { icon: 'dot-outline-fill', text: 'edaV2.state.na', title: 'edaV2.state.na' },
};

/** The states that need the User: what the count of the tab counts. */
export const NEEDS_YOU: readonly CellState[] = ['needed', 'toread', 'problem'];

const isBoolean = (field: Pick<EdaField, 'dataType'>): boolean => /^BOOL/i.test((field.dataType ?? '').trim());

/**
 * Whether an EDA-Probe applies to a field, so that its cell holds a state: as the current EDA lets a field be added to
 * it, the Grain for The Grain holds; an EDA-Probe Data Hub does not run yet by what it is set on, its pairs on numbers
 * and Chance, per segment on a yes or no.
 */
export function fitsCell(probe: ProbeKey, field: EdaField): boolean {
  const spec = PROBES[probe];
  if (spec.target === 'grain') return field.grain;
  if (spec.runs) return fitsProbe(probe, field);
  const kind = kindOf(field.dataType);
  switch (spec.target) {
    case 'roleDate':
      return kind === 'date';
    case 'updatedAt':
      return field.role === 'updatedAt';
    case 'createdUpdated':
      return field.role === 'createdAt' || field.role === 'updatedAt';
    case 'any':
      return true;
    case 'numbers':
    case 'table':
      return kind === 'number';
    case 'texts':
      return kind === 'text';
    case 'pairs':
      return probe === 'chancePerSegment' ? isBoolean(field) : kind === 'number';
    default:
      return false;
  }
}

/** The subject of the result of an EDA-Probe on a field: the field, or the table as a whole for The Grain holds. */
export const subjectOf = (probe: ProbeKey, field: string): string => (probe === 'grainHolds' ? '' : field);

/** An EDA-Probe of the EDA, as eda answers it. */
export const probeOf = (view: Pick<EdaView, 'probes'>, probe: ProbeKey): ProbeView | undefined => view.probes.find((one) => one.key === probe);

/** Whether an EDA-Probe is set on a field: added with it, or, for The Grain holds, added at all. */
export function isSetOn(shown: ProbeView | undefined, field: string): boolean {
  if (!shown?.added) return false;
  return shown.key === 'grainHolds' || shown.fields.includes(field);
}

/** The result of an EDA-Probe on a field in its last run, if that run covered it. */
export function resultOf(view: Pick<EdaView, 'probes'>, probe: ProbeKey, field: string): ResultView | null {
  const run = probeOf(view, probe)?.lastRun;
  if (!run) return null;
  if (probe !== 'grainHolds' && !run.fields.includes(field)) return null;
  const subject = subjectOf(probe, field);
  return run.results.find((one) => one.subject === subject) ?? null;
}

/** Whether an EDA-Probe is needed on a field before 4 · Explored: needed here, and the field among those it needs. */
export function neededOn(view: Pick<EdaView, 'probes'>, probe: ProbeKey, field: string): boolean {
  const shown = probeOf(view, probe);
  return shown?.needed === true && shown.applies.needs.includes(field);
}

/**
 * The state of a cell: one EDA-Probe on one field. A result made with other settings for every field than the EDA-Probe
 * is set on now is changed since its run, before any reading of it: it is to run again (DEC-ED-77).
 */
export function cellState(view: Pick<EdaView, 'probes'>, probe: ProbeKey, field: EdaField): CellState {
  if (!fitsCell(probe, field)) return 'na';
  const shown = probeOf(view, probe);
  if (!PROBES[probe].runs || shown?.runs === false) return 'coming';
  const result = resultOf(view, probe, field.name);
  if (result) {
    if (result.outdated) return 'changed';
    // The colour comes from its strongest Note in force, an Issue as a problem, a Gap or an Observation as known; else
    // Seen as expected (DEC-ED-78).
    const strongest = result.notes?.strongest ?? null;
    if (strongest === 'issue') return 'problem';
    if (strongest) return 'known';
    if (result.seen) return 'expected';
    return asksReading(probe, result) ? 'toread' : 'nothing';
  }
  if (isSetOn(shown, field.name)) return 'notrun';
  return neededOn(view, probe, field.name) ? 'needed' : 'open';
}

/** The fields that share one result with a field on an EDA-Probe: the Grain on The Grain holds; none on the others. */
export function groupOf(view: Pick<EdaView, 'resource'>, probe: ProbeKey, field: string): string[] {
  if (probe !== 'grainHolds') return [];
  const grain = view.resource.fields.filter((one) => one.grain).map((one) => one.name);
  return grain.length > 1 && grain.includes(field) ? grain : [];
}

/** The columns of the grid: the EDA-Probes offered for its model type that apply to at least one of its fields, in order. */
export function columnsOf(view: Pick<EdaView, 'resource'>): ProbeKey[] {
  return probesFor(view.resource.modelType).filter((probe) => view.resource.fields.some((field) => fitsCell(probe, field)));
}

/** The count of each state over the grid: a group counts once, as one result. */
export function countsOf(view: Pick<EdaView, 'resource' | 'probes'>): Record<CellState, number> {
  const counts = Object.fromEntries([...CELL_STATES, 'na'].map((state) => [state, 0])) as Record<CellState, number>;
  for (const probe of columnsOf(view)) {
    let grouped = false;
    for (const field of view.resource.fields) {
      const state = cellState(view, probe, field);
      if (state === 'na') continue;
      if (groupOf(view, probe, field.name).length > 0) {
        if (grouped) continue;
        grouped = true;
      }
      counts[state] += 1;
    }
  }
  return counts;
}

/** The results that need the User: needed, to read and a problem, as the tab counts them. */
export const needsYou = (counts: Readonly<Record<CellState, number>>): number => NEEDS_YOU.reduce((sum, state) => sum + counts[state], 0);

/** The EDA-Steps over the columns, each with the number of its columns, in order. */
export function stepsOf(columns: readonly ProbeKey[]): { step: EdaStep; count: number }[] {
  const spans: { step: EdaStep; count: number }[] = [];
  for (const probe of columns) {
    const last = spans.at(-1);
    if (last && last.step === PROBES[probe].step) last.count += 1;
    else spans.push({ step: PROBES[probe].step, count: 1 });
  }
  return spans;
}

/** The EDA-Probes on a field, in the order of the grid, with the one before and after a given one. */
export function pagerOf(view: Pick<EdaView, 'resource'>, probe: ProbeKey, field: EdaField): { on: ProbeKey[]; at: number; previous: ProbeKey | null; next: ProbeKey | null } {
  const on = columnsOf(view).filter((one) => fitsCell(one, field));
  const at = on.indexOf(probe);
  return { on, at, previous: at > 0 ? (on[at - 1] ?? null) : null, next: at >= 0 ? (on[at + 1] ?? null) : null };
}

