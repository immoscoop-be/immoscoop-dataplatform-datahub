import type { DataHubReading, ProbeKey, ProbeResult, RelationFinding, RelationshipKind } from '@datahub/contracts/eda';
import type { EdaSource } from '../catalogue.js';
import type { Rows } from './sql.js';

/** What a run of an EDA-Probe is set on: its fields, in the order of the Resource Card, and its parameters (DEC-ED-17). */
export interface ProbeSetting {
  fields: string[];
  params: Record<string, unknown>;
}

/**
 * Everything an EDA-Probe needs to write its SQL and read its answer: its setting, and the rows it reads, the whole
 * table or a selection of its rows (OP-ED-12).
 */
export interface ProbeContext extends ProbeSetting, Rows {
  source: EdaSource;
  /** Today, `YYYY-MM-DD`, in the time zone of Immoscoop: what makes a period current (DEC-ED-23). */
  today: string;
  /** Per field, what Relationships hold matches it against (TR-ED-16); only for that EDA-Probe. */
  relations?: Readonly<Record<string, RelationField>>;
  /** A finding of Relationships hold opened in Query: its SQL lists what the finding is about (TR-ED-16). */
  relation?: RelationFinding;
}

/** A list, as Relationships hold reads it: the Resource as the User sees it, and its field that carries the identity. */
export interface ListSource {
  source: EdaSource;
  field: string;
}

/** What Relationships hold matches a field against (DEC-ED-50, DEC-ED-62, TR-ED-16). */
export interface RelationField {
  field: string;
  identity: string;
  /** The kind as recorded, and the relation type of the mapping, if a relation. */
  kind: RelationshipKind;
  relationType: string | null;
  list: ListSource;
  /** For a many to many: the other fields of the Grain, which make the entities of the left side; empty otherwise. */
  entities: string[];
  /** For a many to many whose Grain has one other field: the list of that field, in which the entities without a pair are counted. */
  other: ListSource | null;
}

/** The result of a run for one subject, the table as a whole ('') or a field, with Data Hub's reading (FR-ED-11). */
export interface Outcome {
  subject: string;
  data: ProbeResult;
  reading: DataHubReading;
}

/** An EDA-Probe Data Hub runs (DEC-ED-26): its parameters, its SQL and how its answer becomes results (TR-ED-03). */
export interface RunnableProbe {
  key: ProbeKey;
  /**
   * Its parameters from a request, as kept; a string says what does not fit. `kept` holds its parameters as the EDA keeps
   * them, for an EDA-Probe that takes from them what a request leaves out (`mergesKept`).
   */
  params(given: Record<string, unknown>, source: EdaSource, fields: string[], kept?: Record<string, unknown>): Record<string, unknown> | string;
  /** Whether a request that leaves part of its parameters out keeps that part as the EDA holds it, such as the rules of a field. */
  mergesKept?: boolean;
  /**
   * The fields it cannot run on yet, as set: such as a field without a rule of Impossible values (DEC-ED-30). A run on
   * any of them waits: eda answers 409. Left out for an EDA-Probe that runs on any field it is set on.
   */
  waitsFor?(setting: ProbeSetting): string[];
  /**
   * Its parameters as kept, without what they hold for one field alone, once that field is taken out of it (DEC-ED-40).
   * Left out for an EDA-Probe whose parameters hold nothing per field: they stay as they are.
   */
  paramsWithout?(params: Record<string, unknown>, field: string): Record<string, unknown>;
  /** One `SELECT` over the rows it runs on, through `whereOf`, that returns aggregates only, never rows of the table. */
  sql(context: ProbeContext): string;
  /** The answer of query as results, per subject, in the order of the Resource Card. */
  results(rows: readonly Record<string, unknown>[], context: ProbeContext): Outcome[];
  /**
   * The rows it read, from the answer of query (DEC-UX-426): those of the table, or of the selection it ran on
   * (OP-ED-12), counted in the same scan as the rest of its SQL, so that it reads no more; one number for the run,
   * whatever fields it ran on. Null when the answer does not tell them.
   */
  rowsRead(rows: readonly Record<string, unknown>[], context: ProbeContext): number | null;
  /**
   * Its settings in words, for the query a User opens from the EDA (DEC-ED-44): such as Behind when older than of Date
   * range or the lists of values that say nothing. Left out, or null, for an EDA-Probe without settings.
   */
  settings?(context: ProbeContext): string | null;
  /**
   * What each column of its answer holds, a line per column or group of columns, `name: what it holds`, for the query
   * a User opens from the EDA (DEC-ED-44).
   */
  legend?(context: ProbeContext): string[];
  /**
   * The query over every row of its page at once, for the line of its run opened in Query, with what each column holds
   * (DEC-ED-73): such as Distribution of numbers with segments, a column per row. Left out, or null, for an EDA-Probe
   * whose run is that query already.
   */
  whole?(context: ProbeContext): { sql: string; legend: string[] } | null;
  /**
   * The query a finding of it opens, for an EDA-Probe whose finding lists the rows it is about rather than its own SQL
   * narrowed to them (DEC-ED-98): such as the empty rows of a tile of Nulls. Its rows are those of the finding, through
   * `whereOf`; a query of the User's own in Query, never a run. Left out, a finding opens its SQL narrowed to its rows.
   */
  rows?(context: ProbeContext): { sql: string; legend: string[] };
}

/** Names in a list, as a sentence says them: `a`, `a and b`, `a, b and c`. */
export function listed(names: readonly string[]): string {
  return names.length <= 1 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}

/** Which field each index of an answer stands for, such as `0 for lead_count, 1 for unique_applicants`. */
export function indexed(fields: readonly string[]): string {
  return fields.map((field, index) => `${index} for ${field}`).join(', ');
}

/** A probe without parameters of its own: only `{}` fits. */
export function noParams(given: Record<string, unknown>): Record<string, unknown> | string {
  const unknown = Object.keys(given)[0];
  return unknown === undefined ? {} : `This EDA-Probe has no parameter ${unknown}.`;
}
