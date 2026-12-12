import { isSegmentSubject, type ProbeKey, type Selection } from '@datahub/contracts/eda';
import type { EdaSource } from './catalogue.js';
import type { EdaState, Run } from './edas.js';

/**
 * Hidden Fields in the EDA (TR-ED-26, FR-RC-61, DEC-RC-51): before Clearance started for its Collection, eda works on
 * the fields colleagues see, and what it gives of an EDA leaves out, for everyone, what it holds on a Hidden Field. It
 * keeps all of it in its tables: an EDA-Probe stays set on a field hidden later, with its settings and results, and gives
 * them again once the field is shown, or once Clearance started, from when the EDA reads every field (DEC-SR-65).
 */

/**
 * The Resource as its EDA reads it once Clearance started for its Collection (DEC-SR-65): every field catalogue gave the
 * User, Hidden Fields included, which it gives its Owner Unit and the Data Team, the only Users who explore it
 * (DEC-SR-60). Nothing is left out then: an EDA-Probe runs on a Hidden Field, and its results show. Where catalogue gave
 * no Hidden Field, the Resource stays as it is.
 */
export function withHiddenFields(source: EdaSource): EdaSource {
  if (!source.every) return source;
  return { ...source, resource: { ...source.resource, fields: [...source.every] }, visible: null, every: null };
}

/** Whether eda gives what it holds on a field: always, unless the Resource has Hidden Fields and it is not seen. */
export type Shown = (field: string) => boolean;

export const shownOf = (source: Pick<EdaSource, 'visible'>): Shown => {
  const visible = source.visible;
  return visible ? (field) => visible.has(field) : () => true;
};

/**
 * The fields a subject is on: none for the table as a whole, the field itself, or for a segment its field and the field
 * of its filter, which its words start with (`lead_count · lead_channel is partner`, TR-ED-17).
 */
export function fieldsOfSubject(subject: string): string[] {
  if (subject === '') return [];
  if (!isSegmentSubject(subject)) return [subject];
  const [field = '', filter = ''] = subject.split(' · ');
  return [field, filter.split(' ')[0] ?? ''];
}

/** Whether a subject is on fields that are all shown. */
export const subjectShown = (subject: string, shown: Shown): boolean => fieldsOfSubject(subject).every(shown);

/** The parameters of each EDA-Probe that hold a value per field, by its name (DEC-ED-77). */
const PER_FIELD: Partial<Record<ProbeKey, readonly string[]>> = {
  nullsPerKeyField: ['leftOut'],
  dateRange: ['behind'],
  impossibleValues: ['rules'],
  relationshipsHold: ['lists', 'bounds'],
  distributionOfNumbers: ['width', 'tailFrom'],
};

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * The parameters of an EDA-Probe on the fields that are shown, or on those that are not: what they hold per field, and
 * the segments of Distribution of numbers whose field and filter are on them. The other parameters are on no field.
 */
function paramsOn(probe: ProbeKey, params: Record<string, unknown>, on: Shown): Record<string, unknown> {
  const out: Record<string, unknown> = { ...params };
  for (const key of PER_FIELD[probe] ?? []) {
    const value = params[key];
    if (isRecord(value)) out[key] = Object.fromEntries(Object.entries(value).filter(([field]) => on(field)));
  }
  if (probe === 'distributionOfNumbers' && Array.isArray(params.segments)) out.segments = params.segments.filter((one) => segmentOn(one, on));
  return out;
}

/** Whether a segment as kept is on fields that are all on: its field and the field of its filter. */
function segmentOn(segment: unknown, on: Shown): boolean {
  if (!isRecord(segment)) return true;
  const filter = isRecord(segment.filter) ? segment.filter : {};
  return [segment.field, filter.field].every((name) => typeof name !== 'string' || on(name));
}

/** The parameters of an EDA-Probe as eda gives them, and as a run takes them: without what they hold for a Hidden Field. */
export const paramsShown = (probe: ProbeKey, params: Record<string, unknown>, shown: Shown): Record<string, unknown> => paramsOn(probe, params, shown);

/**
 * The parameters a run keeps for its EDA-Probe: those it ran with, and what the EDA held for its Hidden Fields, which a
 * run on the fields that are shown leaves as it was.
 */
export function paramsKept(probe: ProbeKey, params: Record<string, unknown>, held: Record<string, unknown> | undefined, shown: Shown): Record<string, unknown> {
  if (!held) return params;
  const hidden = paramsOn(probe, held, (field) => !shown(field));
  const out: Record<string, unknown> = { ...params };
  for (const key of PER_FIELD[probe] ?? []) {
    const theirs = hidden[key];
    const mine = params[key];
    // One value for every field, such as the width of the bins, holds for a Hidden Field too.
    if (!isRecord(theirs) || Object.keys(theirs).length === 0 || (mine !== undefined && !isRecord(mine))) continue;
    out[key] = { ...theirs, ...(mine ?? {}) };
  }
  if (probe === 'distributionOfNumbers' && Array.isArray(held.segments)) {
    const theirs = held.segments.filter((one) => !segmentOn(one, shown));
    if (theirs.length > 0) out.segments = [...(Array.isArray(params.segments) ? params.segments : []), ...theirs];
  }
  return out;
}

/**
 * Whether the rows a run ran on are chosen on fields that are shown: a run on a selection with a condition on a field
 * hidden since stays out altogether, as if it had not run, for its condition names the field and a value of it
 * (FR-RC-56). Data Hub keeps it, and gives it again once the field is shown.
 */
export const selectionShown = (selection: Selection, shown: Shown): boolean => selection.where.every((condition) => shown(condition.field));

/** A run as eda gives it: its fields, parameters and results on the fields that are shown. */
export function runShown(run: Run, shown: Shown): Run {
  return {
    ...run,
    fields: run.fields.filter(shown),
    params: paramsShown(run.probe, run.params, shown),
    results: run.results.filter((result) => subjectShown(result.subject, shown)),
  };
}

/**
 * What an EDA holds, as eda gives it (TR-ED-26): each EDA-Probe set on the fields that are shown, with its settings for
 * those, and its last run with their results and marks of Seen, unless it ran on rows chosen on a Hidden Field. The
 * rest stays in its tables.
 */
export function stateShown(state: EdaState, shown: Shown): EdaState {
  return {
    probes: state.probes.map((probe) => ({ ...probe, fields: probe.fields.filter(shown), params: paramsShown(probe.probe, probe.params, shown) })),
    lastRuns: state.lastRuns.filter((run) => selectionShown(run.selection, shown)).map((run) => runShown(run, shown)),
    seen: state.seen.filter((mark) => subjectShown(mark.subject, shown)),
  };
}
