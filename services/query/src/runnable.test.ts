import type { Form, Sight } from '@datahub/contracts/clearance';
import type { SourceAsk } from '@datahub/contracts/source-cte';
import { describe, expect, it } from 'vitest';
import { runnableBy } from './runnable.js';

const LEADS = 'r-leads';
const named = () => 'Credit lead funnel';
/** A Sight of the leads with each field in the form given; a field left out is Not Offered. */
const sight = (forms: Record<string, Form>): Sight => ({
  resource: LEADS,
  fields: Object.entries(forms).map(([field, form]) => ({ field, classification: 'personal-data', rules: [{ kind: 'grant' as const, rows: [], form, by: 'A Clearance' }] })),
  totals: [],
});
const ask = (fields: Record<string, 'view' | 'masked' | 'hashed'>, rows: SourceAsk['rows'] = []): SourceAsk => ({
  name: 'credit_lead_funnel',
  resource: LEADS,
  rows,
  fields: Object.entries(fields).map(([field, form]) => ({ field, form })),
});

describe('Runnable by (FR-SR-84)', () => {
  it('lowers each field that stops someone to the most closed form any of them gets', () => {
    const answer = runnableBy(
      [ask({ lead_id: 'view', customer_email: 'view', phone: 'view' })],
      [LEADS],
      [
        { name: 'Piet', sources: [{ started: true, sight: sight({ lead_id: 'view', customer_email: 'view', phone: 'view' }) }] },
        { name: 'Kim', sources: [{ started: true, sight: sight({ lead_id: 'view', customer_email: 'masked', phone: 'view' }) }] },
        { name: 'Sofie', sources: [{ started: true, sight: sight({ lead_id: 'view', customer_email: 'view', phone: 'hashed' }) }] },
      ],
      named,
    );
    expect(answer.can).toEqual(['Piet']);
    expect(answer.cannot.map((one) => [one.name, one.shortfalls.map((short) => `${short.field} ${short.gets}`)])).toEqual([
      ['Kim', ['customer_email masked']],
      ['Sofie', ['phone hashed']],
    ]);
    expect(answer.lowering?.map((one) => `${one.field} ${one.form}`)).toEqual(['customer_email masked', 'phone hashed']);
  });

  it('offers no lowering when someone does not get a field at all, or a field it filters on', () => {
    const notOffered = runnableBy(
      [ask({ lead_id: 'view', customer_email: 'view' })],
      [LEADS],
      [
        { name: 'Kim', sources: [{ started: true, sight: sight({ lead_id: 'view', customer_email: 'masked' }) }] },
        { name: 'Sofie', sources: [{ started: true, sight: sight({ lead_id: 'view' }) }] },
      ],
      named,
    );
    expect(notOffered.cannot.map((one) => one.shortfalls.map((short) => [short.field, short.asked, short.gets]))).toEqual([[['customer_email', 'view', 'masked']], [['customer_email', 'view', 'none']]]);
    expect(notOffered.lowering).toBeNull();

    const filtered = runnableBy([ask({ lead_id: 'view' }, [{ field: 'region', operator: 'eq', values: ['Flanders'] }])], [LEADS], [{ name: 'Kim', sources: [{ started: true, sight: sight({ lead_id: 'view' }) }] }], named);
    expect(filtered.cannot[0]?.shortfalls).toMatchObject([{ reason: 'field', field: 'region', asked: null, gets: 'none' }]);
    expect(filtered.lowering).toBeNull();
  });

  it('lowers a field its totals group by, as it lowers a field read row by row (DEC-SR-58)', () => {
    const totals: SourceAsk = {
      ...ask({ lead_id: 'view', customer_email: 'view' }),
      totals: { groupBy: [{ field: 'customer_email' }], measures: [{ measure: 'countRows', as: 'leads' }] },
    };
    const answer = runnableBy(
      [totals],
      [LEADS],
      [
        { name: 'Piet', sources: [{ started: true, sight: sight({ lead_id: 'view', customer_email: 'view' }) }] },
        { name: 'Kim', sources: [{ started: true, sight: sight({ lead_id: 'view', customer_email: 'hashed' }) }] },
      ],
      named,
    );
    expect(answer.cannot.map((one) => one.shortfalls.map((short) => [short.field, short.asked, short.gets]))).toEqual([[['customer_email', 'view', 'hashed']]]);
    expect(answer.lowering?.map((one) => `${one.field} ${one.form}`)).toEqual(['customer_email hashed']);
  });

  it('lets everyone run a query that reads no Source CTE', () => {
    expect(runnableBy([], [], [{ name: 'Piet', sources: [] }], named)).toEqual({ can: ['Piet'], cannot: [], lowering: null });
  });
});
