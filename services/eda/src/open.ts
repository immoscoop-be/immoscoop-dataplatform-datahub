import { type Finding, PROBES, type ProbeKey, parseRelationFinding, type RowCondition, type Segment, WHOLE_TABLE } from '@datahub/contracts/eda';
import { parseSelection, type ProbeContext, type RunnableProbe } from './probes/index.js';
import { listed } from './probes/probe.js';
import { conditionKind, TIME_ZONE } from './probes/sql.js';
import { type VolumePer, volumePeriodQuery } from './probes/volume.js';

/**
 * Open in Query from the EDA (DEC-ED-43 to DEC-ED-47): what a User asks to open, and the query it becomes, the SQL an
 * EDA-Probe ran, readable and commented for a person, its name and its question.
 */

/** The label of a finding holds at most this many characters. */
export const MAX_LABEL = 200;
/** A query has a name of at most this many characters, and a question of at most this many (FR-SR-45). */
export const MAX_NAME = 120;
export const MAX_QUESTION = 500;

/** What a User asks to open in Query: a field, or all the fields of the EDA-Probe; a finding; and whether again. */
export interface OpenAsked {
  field: string | null;
  finding: Finding | null;
  again: boolean;
}

/**
 * What to open in Query, from a request (`OpenInQueryAsk`): a field by its name, or none for all the fields of the
 * EDA-Probe; a finding, its label of 1 to 200 characters and its selection of at least one condition, by its shape,
 * and `perGroup` for selected periods of Volume over time counted per group (DEC-ED-123 (5)); and again, to take the SQL
 * of the EDA-Probe as it is now. A string says what does not fit (400).
 */
export function parseOpen(body: unknown): OpenAsked | string {
  if (body === undefined || body === null) return { field: null, finding: null, again: false };
  if (typeof body !== 'object' || Array.isArray(body)) return 'Send a JSON object.';
  const { field = null, finding = null, again = false, ...rest } = body as Record<string, unknown>;
  const unknown = Object.keys(rest)[0];
  if (unknown !== undefined) return `Opening in Query has no field ${unknown}.`;
  if (field !== null && (typeof field !== 'string' || field === '' || field.length > 300)) return 'field is the name of a field, or null for all its fields.';
  if (typeof again !== 'boolean') return 'again is true or false.';
  if (finding === null) return { field, finding: null, again };
  if (typeof finding !== 'object' || Array.isArray(finding)) return 'finding is { label, selection }.';
  const { label, selection, relation, perGroup, ...other } = finding as Record<string, unknown>;
  const extra = Object.keys(other)[0];
  if (extra !== undefined) return `A finding has no ${extra}.`;
  if (perGroup !== undefined && perGroup !== true) return 'perGroup is true, or left out.';
  if (typeof label !== 'string' || !label.isWellFormed() || label.trim() === '' || label.trim().length > MAX_LABEL) return `The label of a finding has 1 to ${MAX_LABEL} characters.`;
  // A finding of Relationships hold names a part of the relationship, which no selection of rows says (TR-ED-16).
  if (relation !== undefined) {
    if (field === null) return 'A finding of a relation is about one field.';
    const part = parseRelationFinding(relation);
    if (typeof part === 'string') return part;
    const rows = selection === undefined ? WHOLE_TABLE : parseSelection(selection);
    if (typeof rows === 'string') return rows;
    if (rows.where.length > 0) return 'A finding of a relation takes no selection of rows.';
    if (perGroup) return 'A finding of a relation is not counted per group.';
    return { field, finding: { label: label.trim(), selection: { where: [] }, relation: part }, again };
  }
  if (selection === undefined) return 'A finding takes a selection of at least one condition.';
  const rows = parseSelection(selection);
  if (typeof rows === 'string') return rows;
  // The whole table is no finding: a finding narrows the EDA-Probe to its rows.
  if (rows.where.length === 0) return 'A finding takes a selection of at least one condition.';
  // Volume over time per week or per month counts selected periods per group (DEC-ED-123 (5)).
  if (perGroup && field === null) return 'A finding counted per group is about one field.';
  return { field, finding: { label: label.trim(), selection: rows, ...(perGroup ? { perGroup } : {}) }, again };
}

/**
 * A text as it stands in a comment of SQL, on one line: a line break, a control character or a separator would end the
 * comment, and what follows it would be SQL; each run of them becomes a space.
 */
export function inComment(text: string): string {
  return text.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, ' ');
}

/** A text cut to at most this many characters, with an ellipsis where it was cut, never in the middle of a character. */
export function cut(text: string, most: number): string {
  if (text.length <= most) return text;
  return `${text.slice(0, most - 1).replace(/[\uD800-\uDBFF]$/, '')}…`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

/** The day of a moment in the time zone of Immoscoop, as a person reads it: `2 Dec 2026`. */
export function dayIn(at: Date): string {
  const [year = '', month = '', day = ''] = new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at).split('-');
  return `${Number(day)} ${MONTHS[Number(month) - 1] ?? ''} ${year}`;
}

/** A value of a condition in words: a text quoted as BigQuery writes it, a number, a day or true or false. */
function valueOf(value: string | number | boolean, kind: 'text' | 'other'): string {
  return kind === 'text' && typeof value === 'string' ? `'${value.replaceAll('\\', '\\\\').replaceAll("'", "\\'")}'` : String(value);
}

/** One condition of a selection in words, such as `week_start is from 2024-04-01 to before 2024-04-08`. */
export function conditionInWords(condition: RowCondition, textFields: ReadonlySet<string>): string {
  const kind = textFields.has(condition.field) ? 'text' : 'other';
  switch (condition.kind) {
    case 'empty':
      return `${condition.field} is empty`;
    case 'saysNothing':
      return `${condition.field} says nothing`;
    case 'equals':
      return `${condition.field} is ${valueOf(condition.value, kind)}`;
    case 'range': {
      const from = condition.from === undefined ? null : `from ${valueOf(condition.from, kind)}`;
      const before = condition.before === undefined ? null : `before ${valueOf(condition.before, kind)}`;
      return `${condition.field} is ${[from, before].filter(Boolean).join(' to ')}`;
    }
    case 'oneOf':
      return `${condition.field} is ${condition.values.map((value) => valueOf(value, kind)).join(' or ')}`;
    case 'notOneOf':
      return `${condition.field} is empty or none of ${condition.values.map((value) => valueOf(value, kind)).join(', ')}`;
    case 'hasValue':
      return `${condition.field} has a value`;
  }
}

/**
 * The fields a question is about: `about`, the one field or each of them, such as `each of week_start and loaded_at`;
 * and `all`, the fields together, such as `week_start and lead_source`.
 */
interface About {
  about: string;
  all: string;
}

/** The fields of a question by their names, or, when there are very many, counted. */
function aboutOf(fields: readonly string[], counted: boolean): About {
  if (counted) return { about: `each of its ${fields.length} fields`, all: `its ${fields.length} fields` };
  return { about: fields.length === 1 ? (fields[0] ?? '') : `each of ${listed(fields)}`, all: listed(fields) };
}

/** What each EDA-Probe Data Hub runs asks, in one sentence, of the fields it is set on. */
const QUESTIONS: Readonly<Partial<Record<ProbeKey, (fields: About) => string>>> = {
  grainHolds: ({ all }) => `Does the grain hold: is each combination of ${all} on one row only, and never empty?`,
  dateRange: ({ about }) => `From which day to which day does ${about} run, and how far behind is it?`,
  volumeOverTime: ({ about }) => `How many rows come in per period of ${about}, and which periods have none?`,
  nullsPerKeyField: ({ about }) => `How many rows leave ${about} empty?`,
  disguisedNulls: ({ about }) => `How many rows of ${about} say nothing: empty, or a value that stands for nothing?`,
  distributionOfNumbers: ({ about }) => `How are the values of ${about} spread, from the lowest to the highest?`,
  distributionOfCategories: ({ about }) => `Which values of ${about} weigh most, and how much do the others weigh?`,
  impossibleValues: ({ about }) => `How many rows of ${about} break a rule, and with which values?`,
  relationshipsHold: ({ about }) => `Does every value of ${about} find exactly one row in the list it is matched against?`,
};

/** A label in a sentence: on one line, without the point it may end with. */
const labelIn = (finding: Finding) => inComment(finding.label).trim().replace(/[.\s]+$/, '');

/**
 * The name of the query of an EDA-Probe (DEC-ED-43): `<EDA-Probe> · <field>`, or the EDA-Probe alone for all its
 * fields, and ` · <finding>` for a finding; at most 120 characters.
 */
export function openName(probe: ProbeKey, field: string | null, finding: Finding | null): string {
  const parts = [PROBES[probe].name, ...(field === null ? [] : [field]), ...(finding ? [labelIn(finding)] : [])];
  return cut(inComment(parts.join(' · ')).trim(), MAX_NAME);
}

/** The question of the query of an EDA-Probe: what it asks of its fields, and the finding; at most 500 characters. */
export function openQuestion(probe: ProbeKey, fields: readonly string[], finding: Finding | null): string {
  const sentence = (counted: boolean) => {
    const about = aboutOf(fields, counted);
    const asks = QUESTIONS[probe]?.(about) ?? `What does ${PROBES[probe].name} find in ${about.about}?`;
    return inComment(finding ? `${asks} The finding: ${labelIn(finding)}.` : asks).trim();
  };
  // With very many fields, the fields are counted rather than named.
  const named = sentence(false);
  return cut(named.length <= MAX_QUESTION || fields.length <= 1 ? named : sentence(true), MAX_QUESTION);
}

/** What the readable SQL of an EDA-Probe is made of: its run as it was, and what was opened. */
export interface Opened {
  probe: ProbeKey;
  runner: RunnableProbe;
  /** Its fields, parameters and rows: those of the run, the field and the finding as opened. */
  context: ProbeContext;
  field: string | null;
  finding: Finding | null;
  /** When the run ran whose settings it holds. */
  ranAt: Date;
  /** The segment opened, its filter among the conditions of the rows it reads (DEC-ED-73); its field is `field`. */
  segment?: Segment;
  /**
   * Volume over time on a date its result counts per week or per month (DEC-ED-120): the step it opens per, and the
   * groups a selection of periods is counted per (DEC-ED-123 (5)). Without it, as the EDA-Probe ran: per day.
   */
  per?: VolumePer;
}

/**
 * The SQL of an EDA-Probe as a User opens it in Query (DEC-ED-44): readable and commented for a person, and runnable as
 * it is. Its comments say where it came from, `-- From the EDA: …, as it ran on 2 Dec 2026`; the finding and the rows
 * it reads, for a finding; its settings then, for an EDA-Probe with settings; and what each column of its answer holds.
 * Then the SQL the EDA-Probe writes for those fields, settings and rows, without its first line, which names it for the
 * Query Log. Every comment stays on one line, whatever a name or a label holds.
 */
export function readableSql({ probe, runner, context, field, finding, ranAt, segment, per }: Opened): string {
  const name = PROBES[probe].name;
  const texts = new Set(context.source.resource.fields.filter((one) => conditionKind(one.dataType) === 'text').map((one) => one.name));
  // The line of the run opens one query over every row of the page, where the EDA-Probe writes one (DEC-ED-73).
  const whole = field === null && finding === null ? (runner.whole?.(context) ?? null) : null;
  // A finding of an EDA-Probe that lists its rows opens those rows (DEC-ED-98).
  const rowsQuery = finding && !finding.relation ? (runner.rows?.(context) ?? null) : null;
  // A date its result counts per week or per month opens per that period, a selection of them per group too (DEC-ED-120).
  const periodQuery = probe === 'volumeOverTime' && field !== null && per ? volumePeriodQuery(context, per) : null;
  const header: string[] = [`From the EDA: ${name} · ${field ?? 'all its fields'}${finding ? `, ${labelIn(finding)}` : ''}, as it ran on ${dayIn(ranAt)}`];
  if (periodQuery && per) {
    const groups = per.groups.length > 0 ? ` and per ${listed([...per.groups])}` : '';
    header.push(`It counts the rows per ${per.step}${groups}: its result counts ${field} per ${per.step}, as its rows come once a ${per.step}.`);
  }
  if (segment) {
    header.push(`A segment of ${segment.field}: it reads only the rows where ${conditionInWords(segment.filter, texts)}, on the bins of ${segment.field} on all rows.`);
  }
  if (finding?.relation) {
    header.push(`The finding: ${labelIn(finding)}. It lists what the finding is about, with its rows here and in the list.`);
  } else if (finding) {
    const where = finding.selection.where.map((condition) => conditionInWords(condition, texts)).join(', and ');
    header.push(rowsQuery ? `The finding: ${labelIn(finding)}. It lists the rows where ${where}.` : `The finding: ${labelIn(finding)}. It reads only the rows where ${where}.`);
  }
  const settings = runner.settings?.(context);
  if (settings) header.push(`Its settings then: ${settings}.`);
  const legend = periodQuery?.legend ?? rowsQuery?.legend ?? whole?.legend ?? runner.legend?.(context) ?? [];
  const lines = [...header.map((line) => `-- ${inComment(line)}`), ...(legend.length ? ['-- Its columns:', ...legend.map((line) => `--   ${inComment(line)}`)] : [])];
  // The first line of the SQL of an EDA-Probe names it for the Query Log; the comments above say more.
  const sql = (periodQuery?.sql ?? rowsQuery?.sql ?? whole?.sql ?? runner.sql(context)).replace(/^-- EDA-Probe [^\n]*\n/, '');
  return `${lines.join('\n')}\n${sql}`;
}
