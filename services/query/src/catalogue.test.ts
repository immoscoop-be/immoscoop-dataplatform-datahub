import { describe, expect, it } from 'vitest';
import { createCatalogue } from './catalogue.js';

/** Credit lead funnel as catalogue gives it to a colleague once Clearance started, with placeholder fields only. */
const FUNNEL = {
  resource: {
    id: 'r-funnel',
    key: 'project.dataset.credit_lead_funnel',
    displayName: 'Credit lead funnel',
    collectionId: 'c-credit',
    level: 3,
    deprecated: null,
    published: true,
    details: { partition: { field: 'created_at', unit: 'DAY' }, clusterBy: ['region', 'customer_phone'], partitionFilter: 'required' },
    card: { keyFields: ['lead_id', 'customer_phone'] },
    fields: [
      { name: 'lead_id', dataType: 'STRING', description: '', businessDescription: '', hidden: null, gets: { form: 'view', personal: false, mask: null } },
      { name: 'created_at', dataType: 'TIMESTAMP', description: '', businessDescription: '', hidden: null, gets: { form: 'totals', personal: false, mask: null, rows: [] } },
      { name: 'region', dataType: 'STRING', description: '', businessDescription: '', hidden: null, gets: { form: 'view', personal: false, mask: null } },
      { name: 'customer_phone', dataType: 'STRING', description: '', businessDescription: '', hidden: null, gets: { form: 'rows', personal: true, mask: 'lastTwo', rows: [] } },
    ],
  },
};

const answering = (body: unknown): typeof fetch => (async () => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } })) as typeof fetch;

describe('a Resource as query reads it from catalogue', () => {
  it('leaves out a field a colleague gets differing per row or only in totals, and whatever names it (DEC-UX-465)', async () => {
    const resource = await createCatalogue('http://catalogue', answering(FUNNEL)).resource('r-funnel', 'Bearer kim');
    expect(resource?.fields.map((field) => field.name)).toEqual(['lead_id', 'region']);
    expect(resource).toMatchObject({ partition: null, partitionFilter: 'none', clusterBy: ['region'], keyFields: ['lead_id'] });
  });

  it('keeps every field, its partition and its cluster columns as catalogue gives them otherwise', async () => {
    const fields = FUNNEL.resource.fields.map(({ gets: _gets, ...field }) => field);
    const resource = await createCatalogue('http://catalogue', answering({ resource: { ...FUNNEL.resource, fields } })).resource('r-funnel', 'Bearer an');
    expect(resource?.fields.map((field) => field.name)).toEqual(['lead_id', 'created_at', 'region', 'customer_phone']);
    expect(resource).toMatchObject({ partition: { field: 'created_at', unit: 'DAY' }, partitionFilter: 'required', clusterBy: ['region', 'customer_phone'], keyFields: ['lead_id', 'customer_phone'] });
  });
});
