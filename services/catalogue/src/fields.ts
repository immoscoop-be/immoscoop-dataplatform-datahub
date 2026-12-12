import { createHash } from 'node:crypto';

/** A column of an exposed table, as registry tells it (TR-AR-08). */
export interface Column {
  name: string;
  position: number | null;
  dataType: string | null;
  description: string;
}

/** Why a column is no field of its Resource: it holds several values, a record, JSON or bytes (DEC-SR-33). */
export type LeftOutReason = 'array' | 'struct' | 'json' | 'bytes';

export interface LeftOut {
  name: string;
  dataType: string | null;
  reason: LeftOutReason;
}

/** The types of BigQuery that are no plain field, as the catalog of dbt writes them. */
const LEFT_OUT: readonly [RegExp, LeftOutReason][] = [
  [/^ARRAY\b/i, 'array'],
  [/^(STRUCT|RECORD)\b/i, 'struct'],
  [/^JSON\b/i, 'json'],
  [/^BYTES\b/i, 'bytes'],
];

/**
 * The plain fields of a Resource, and the columns left out of it (DEC-SR-33). The catalog lists the
 * fields inside a record as columns of their own, such as `address.city`; they are left out with
 * the record they are in.
 */
export function splitColumns(columns: readonly Column[]): { fields: Column[]; leftOut: LeftOut[] } {
  const reasons = new Map<string, LeftOutReason>();
  for (const column of columns) {
    const reason = LEFT_OUT.find(([type]) => type.test(column.dataType?.trim() ?? ''))?.[1];
    if (reason && !column.name.includes('.')) {
      reasons.set(column.name.toLowerCase(), reason);
    }
  }
  const fields: Column[] = [];
  const leftOut: LeftOut[] = [];
  for (const column of columns) {
    const [top = column.name] = column.name.split('.');
    const reason = column.name.includes('.') ? (reasons.get(top.toLowerCase()) ?? 'struct') : reasons.get(column.name.toLowerCase());
    if (reason) {
      leftOut.push({ name: column.name, dataType: column.dataType, reason });
    } else {
      fields.push(column);
    }
  }
  return { fields, leftOut };
}

/**
 * Whether a field was retyped (FR-MR-15): only when both types are known and differ, written the same way. A type
 * that becomes known, as when registry reads it from BigQuery for a table the catalog lacked (EC-AR-06), is no change.
 */
export function retyped(before: string | null, after: string | null): boolean {
  const written = (type: string) => type.toUpperCase().replace(/\s+/g, '');
  return before !== null && after !== null && before.trim() !== '' && after.trim() !== '' && written(before) !== written(after);
}

/**
 * Why a Resource has the Level it got, at Registration or since: a code in its Log, never free text (FR-SR-11). `eda`
 * is its EDA: the EDA-Setup complete made it 4 · Explored, or its EDA going took it back to 3 · Confirmed (TR-ED-05).
 * `confirmed` is its Confirmation in a new Collection, which brings back the Level it lost by leaving (DEC-PL-36).
 */
export type LevelReason = 'described' | 'table-undescribed' | 'fields-undescribed' | 'eda' | 'confirmed';

/** 3 · Confirmed: published, its first Publication its first Confirmation (FR-SR-17). */
export const CONFIRMED = 3;
/** 4 · Explored: the EDA-Setup of its EDA is complete (DEC-MR-21). */
export const EXPLORED = 4;

/**
 * The Level of a Resource with whether it is explored (DEC-MR-21, FR-MR-22): 3 · Confirmed becomes 4 · Explored while
 * the EDA-Setup of its EDA is complete, and every other Level stays as it is. Data Hub works the Level out without its
 * EDA first, so a Resource that is not explored is never 4.
 */
export function withEda(level: number, explored: boolean): number {
  return explored && level === CONFIRMED ? EXPLORED : level;
}

/**
 * The Level at Registration (FR-SR-07, DEC-MR-12): 2 · Described when dbt describes the table and at
 * least one of its fields; otherwise 1 · Available. Never higher.
 */
export function levelAtRegistration(description: string, fields: readonly Column[]): { level: 1 | 2; reason: LevelReason } {
  if (description.trim() === '') {
    return { level: 1, reason: 'table-undescribed' };
  }
  if (!fields.some((field) => field.description.trim() !== '')) {
    return { level: 1, reason: 'fields-undescribed' };
  }
  return { level: 2, reason: 'described' };
}

/** The hashes of a Fingerprint (FR-SR-08), each over the fields in the order of their names. */
export interface Fingerprint {
  /** The names of the fields. */
  structure: string;
  /** Each field with its type. */
  types: string;
  /** The description of the table, and each field with its description. */
  descriptions: string;
  /** The checksum of the code in the manifest; none for a source. */
  code: string | null;
}

export function fingerprint(description: string, fields: readonly Column[], checksum: string | null): Fingerprint {
  const sorted = [...fields].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  const hash = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
  return {
    structure: hash(sorted.map((field) => field.name)),
    types: hash(sorted.map((field) => [field.name, field.dataType])),
    descriptions: hash([description, ...sorted.map((field) => [field.name, field.description])]),
    code: checksum,
  };
}
