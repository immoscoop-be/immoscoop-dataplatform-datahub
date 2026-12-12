/**
 * The key of the hashes of Clearance (DEC-PL-34, TR-SR-59): one per environment, in Secret Manager, read by query alone
 * and only when a Source CTE hashes. It is a parameter of the run, never in the SQL, never shown nor kept.
 *
 * Once read, it is kept for as long as query runs, as it never changes. Without a value yet, as before a person added
 * one to the secret (docs/architecture/gcp-setup.md), it is null, and asked again after ten minutes.
 */
export function hashKeyFrom(read: () => Promise<string>, onMissing: (error: unknown) => void, now: () => number = Date.now): () => Promise<string | null> {
  let kept: string | undefined;
  let missingUntil = -Infinity;
  return async () => {
    if (kept !== undefined) return kept;
    if (missingUntil > now()) return null;
    let value: string;
    try {
      value = (await read()).trim();
    } catch (error) {
      // No version yet (404), or none enabled (400 FAILED_PRECONDITION): the value is still to be added.
      if (!(error instanceof Error && /: (404|400)\b/.test(error.message))) throw error;
      onMissing(error);
      value = '';
    }
    if (value === '') {
      missingUntil = now() + 10 * 60 * 1000;
      return null;
    }
    kept = value;
    return kept;
  };
}
