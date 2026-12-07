import type { FastifyBaseLogger } from 'fastify';
import { describe, expect, it } from 'vitest';
import { type BigQuery, BigQueryRefused } from './bigquery.js';
import type { Catalogue } from './catalogue.js';
import type { Lenses } from './lenses.js';
import type { Queries } from './queries.js';
import { createUpkeep, messageOf } from './upkeep.js';

const resources = [
  { key: 'immoscoop-dataplatform.dbt_prod_stacks.weekly_lead_volume', displayName: 'Weekly lead volume' },
  { key: 'immoscoop-dataplatform.dbt_prod_stacks.lead_sources', displayName: 'Lead sources' },
];

describe('the Message on a Broken query or Lens (MSG-QRY-02, MSG-LEN-05)', () => {
  it('names a missing table by its Resource, and a column with the Resources it reads, on the day it was found', () => {
    const since = '2026-10-28T05:17:03.000Z';
    expect(messageOf({ kind: 'table', name: 'immoscoop-dataplatform.dbt_prod_stacks.Lead_Sources', since }, resources)).toEqual({
      since: '2026-10-28',
      missing: [{ kind: 'resource', resource: 'Lead sources' }],
    });
    // A table that is none of its Resources keeps the name BigQuery gave it.
    expect(messageOf({ kind: 'table', name: 'other.dataset.table', since }, resources).missing).toEqual([{ kind: 'resource', resource: 'other.dataset.table' }]);
    expect(messageOf({ kind: 'column', name: 'lead_channel', since }, resources.slice(0, 1)).missing).toEqual([{ kind: 'column', column: 'lead_channel', resource: 'Weekly lead volume' }]);
    expect(messageOf({ kind: 'column', name: 'lead_channel', since }, resources).missing).toEqual([
      { kind: 'column', column: 'lead_channel', resource: 'Weekly lead volume / Lead sources' },
    ]);
  });
});

describe('what reads a Resource whose table a User did not find (FR-SR-52)', () => {
  it('is checked at most once in ten minutes per Resource, however often they try', async () => {
    const asked: (readonly string[] | undefined)[] = [];
    let clock = 1_000_000;
    const upkeep = createUpkeep({
      queries: {
        toCheck: async (ids?: readonly string[]) => {
          asked.push(ids);
          return [];
        },
      } as unknown as Queries,
      lenses: { list: async () => [] } as unknown as Lenses,
      catalogue: {} as Catalogue,
      bigquery: {} as BigQuery,
      now: () => clock,
    });
    const log = { warn: () => undefined, error: () => undefined } as unknown as FastifyBaseLogger;
    await upkeep.lost(['weekly'], log);
    await upkeep.lost(['weekly', 'sources'], log);
    await upkeep.lost([], log);
    clock += 9 * 60_000;
    await upkeep.lost(['weekly'], log);
    clock += 60_000;
    await upkeep.lost(['weekly'], log);
    expect(asked).toEqual([['weekly'], ['sources'], ['weekly']]);
  });
});

describe('what reads a Resource through its visible fields (TR-SR-53)', () => {
  const leads = { id: 'leads', key: 'p.dbt.leads', displayName: 'Leads' };
  const hidden = { key: 'p.dbt.leads', fullName: 'p.dbt.Leads', partition: 'week', fields: ['week', 'source', 'phone'], leftOut: [], hidden: [{ field: 'phone', by: 'Mia Peeters', at: '2026-12-01T09:00:00.000Z' }] };
  const log = { warn: () => undefined, error: () => undefined } as unknown as FastifyBaseLogger;

  /** Upkeep with one query or Lens that names the phone, and a BigQuery that does not find it through the subquery. */
  function upkeepFor(found: { queries?: unknown[]; lenses?: unknown[] }) {
    const asked: string[] = [];
    const broken: { id: string; missing: unknown }[] = [];
    const upkeep = createUpkeep({
      queries: {
        toCheck: async () => found.queries ?? [],
        breaks: async (id: string, missing: unknown) => {
          broken.push({ id, missing });
          return { query: { id, name: 'q', ownerId: '102', resources: [leads], broken: missing }, changed: true };
        },
      } as unknown as Queries,
      lenses: {
        list: async () => found.lenses ?? [],
        breaks: async (id: string, missing: unknown) => {
          broken.push({ id, missing });
          return { id, resources: [leads], broken: missing };
        },
      } as unknown as Lenses,
      catalogue: { hiddenFields: async (id: string) => (id === 'leads' ? hidden : null), broken: async () => undefined } as unknown as Catalogue,
      bigquery: {
        dryRun: async (sql: string) => {
          asked.push(sql);
          if (sql.includes('(select week, source from `p.dbt.Leads`)') && sql.includes('phone')) throw new BigQueryRefused('Unrecognized name: phone at [1:8]');
          return { bytes: 0, referencedTables: [], statementType: 'SELECT', partitions: null };
        },
      } as unknown as BigQuery,
      project: 'p',
    });
    return { upkeep, asked, broken };
  }

  it('checks a query of a colleague through the visible fields as they are now, and names who hid what it misses', async () => {
    const query = { id: 'q1', kind: 'query', resources: [leads], broken: null, checkSql: 'select phone from `p.dbt.Leads`', checkParameters: [], checkThrough: ['p.dbt.leads'] };
    const { upkeep, asked, broken } = upkeepFor({ queries: [query] });
    expect(await upkeep.checkQueries(undefined, log)).toEqual({ checked: 1, broken: 1, works: 0 });
    expect(asked).toEqual(['select phone from (select week, source from `p.dbt.Leads`) Leads']);
    expect(broken).toEqual([{ id: 'q1', missing: { kind: 'column', name: 'phone', hidden: { by: 'Mia Peeters', at: '2026-12-01T09:00:00.000Z' } } }]);
  });

  it('checks a query of its Owner Unit on the table itself, as they read it', async () => {
    const query = { id: 'q2', kind: 'query', resources: [leads], broken: null, checkSql: 'select phone from `p.dbt.Leads`', checkParameters: [] };
    const { upkeep, asked, broken } = upkeepFor({ queries: [query] });
    expect(await upkeep.checkQueries(undefined, log)).toEqual({ checked: 1, broken: 0, works: 0 });
    expect(asked).toEqual(['select phone from `p.dbt.Leads`']);
    expect(broken).toEqual([]);
  });

  it('checks every Lens through the visible fields, whoever made it', async () => {
    const lens = { id: 'l1', state: 'published', resources: [leads], broken: null, sql: 'select l.phone from `p.dbt.Leads` l', parameters: [] };
    const { upkeep, asked, broken } = upkeepFor({ lenses: [lens] });
    expect(await upkeep.checkReading(['leads'], log)).toMatchObject({ lenses: { checked: 1, broken: 1 } });
    expect(asked).toEqual(['select l.phone from (select week, source from `p.dbt.Leads`) l']);
    expect(broken).toEqual([{ id: 'l1', missing: { kind: 'column', name: 'phone', hidden: { by: 'Mia Peeters', at: '2026-12-01T09:00:00.000Z' } } }]);
  });
});
