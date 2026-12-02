import type { EdaQueryRequest, OpenInQueryAnswer, ProbeRunAnswer, ProbeRunRequest } from '@datahub/contracts/eda';

/** query, which runs the SQL of an EDA-Probe as the User (TR-ED-04): eda reads no data itself (DEC-ED-26). */
export interface Query {
  /** Runs the SQL of an EDA-Probe on the table of a Resource, with the Access Token of the User who runs it. */
  run(resourceId: string, run: ProbeRunRequest, authorization: string): Promise<ProbeRunAnswer>;
  /**
   * Keeps the query of an EDA-Probe in the Project of the EDA, as the User's own, with the Access Token of the User who
   * opens it (DEC-ED-43, DEC-ED-44, TR-ED-13): made the first time, or found, its SQL taken anew with again.
   */
  open(resourceId: string, open: EdaQueryRequest, authorization: string): Promise<OpenInQueryAnswer>;
}

/** query did not answer, or answered with an error of its own; eda answers 503. */
export class QueryUnavailable extends Error {}

/** query refused the User: they may not see the Resource (404), or may not explore or make queries (403). */
export class QueryRefused extends Error {
  constructor(
    readonly status: 403 | 404,
    message: string,
  ) {
    super(message);
  }
}

/** query at its address (DATAHUB_QUERY_URL), asked with the Access Token of the User (TR-ED-04, TR-ED-13). */
export function createQuery(baseUrl: string, request: typeof fetch = fetch): Query {
  /** Posts to query as the User: what it refuses the User is passed on, anything else it answers is unavailable. */
  async function post<T>(path: string, body: unknown, authorization: string, timeout: number, what: string): Promise<T> {
    let response: Response;
    try {
      response = await request(new URL(path, baseUrl), {
        method: 'POST',
        headers: { authorization, 'content-type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(timeout),
      });
    } catch (error) {
      throw new QueryUnavailable('query did not answer', { cause: error });
    }
    if (response.status === 403 || response.status === 404) {
      const answer = (await response.json().catch(() => ({}))) as { message?: string };
      throw new QueryRefused(response.status, answer.message ?? (response.status === 404 ? 'There is no such Resource, or you may not see it.' : 'You may not run this.'));
    }
    if (!response.ok) {
      const answer = (await response.json().catch(() => ({}))) as { message?: string };
      throw new QueryUnavailable(`query answered ${response.status} for ${what}${answer.message ? `: ${answer.message}` : ''}`);
    }
    return (await response.json()) as T;
  }

  return {
    // A run waits for BigQuery: up to a few minutes for a large table.
    run: (resourceId, run, authorization) => post<ProbeRunAnswer>(`/resources/${encodeURIComponent(resourceId)}/eda/runs`, run, authorization, 300_000, 'an EDA-Probe'),
    // Keeping a query reads no data: it answers at once.
    open: (resourceId, open, authorization) => post<OpenInQueryAnswer>(`/resources/${encodeURIComponent(resourceId)}/eda/query`, open, authorization, 30_000, 'the query of an EDA-Probe'),
  };
}
