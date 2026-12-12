import { describe, expect, it } from 'vitest';
import { createCatalogue, CatalogueUnavailable, sourceOf } from './catalogue.js';
import { CREDIT, WEEKLY_ANSWER } from './testing.js';

const BASE = 'https://catalogue.test';

/** A fetch that answers from a table of paths, and records what was asked. */
function fakeFetch(answers: Record<string, { status: number; body?: unknown }>) {
  const asked: { url: string; method: string; headers: Record<string, string>; body?: string }[] = [];
  const request = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input));
    asked.push({ url: url.pathname, method: init?.method ?? 'GET', headers: (init?.headers ?? {}) as Record<string, string>, body: init?.body as string | undefined });
    const answer = answers[`${init?.method ?? 'GET'} ${url.pathname}`];
    if (!answer) throw new Error('no answer');
    return new Response(answer.body === undefined ? null : JSON.stringify(answer.body), { status: answer.status });
  }) as typeof fetch;
  return { request, asked };
}

describe('a Resource as the EDA sees it, from catalogue (TR-ED-01)', () => {
  it('maps its fields in the order of the Resource Card, with Key Fields, roles, grain and mappings, and keeps its table and partitions', () => {
    expect(sourceOf(WEEKLY_ANSWER)).toEqual({
      resource: {
        id: WEEKLY_ANSWER.id,
        displayName: 'Weekly lead volume',
        modelType: 'aggregate',
        level: 3,
        fields: [
          { name: 'week_start', dataType: 'DATE', keyField: true, role: 'period', grain: true, mapped: false },
          { name: 'lead_source', dataType: 'STRING', keyField: true, role: 'groupedBy', grain: true, mapped: true },
          { name: 'lead_count', dataType: 'INT64', keyField: true, role: 'addsUp', grain: false, mapped: false },
          { name: 'lead_channel', dataType: 'STRING', keyField: true, role: null, grain: false, mapped: false },
          { name: 'lead_origin', dataType: 'STRING', keyField: false, role: null, grain: false, mapped: false },
          { name: 'unique_applicants', dataType: 'INT64', keyField: false, role: 'uniqueCount', grain: false, mapped: false },
          { name: 'loaded_at', dataType: 'TIMESTAMP', keyField: false, role: null, grain: false, mapped: false },
        ],
      },
      collectionId: CREDIT.id,
      fullName: 'immoscoop-dataplatform.dbt_prod_stacks.Weekly_Lead_Volume',
      partition: { field: 'week_start', unit: 'day' },
      partitionFilter: 'dataHub',
      explored: false,
      reliableSince: '2025-01-01',
      notes: WEEKLY_ANSWER.card?.notes,
      visible: null,
      every: null,
    });
  });

  it('works on the fields colleagues see only, for everyone, and knows the Resource has Hidden Fields (TR-ED-26)', () => {
    const at = '2026-12-01T09:00:00.000Z';
    // Its Owner Unit reads every field, a Hidden Field with who hid it: the EDA leaves it out all the same.
    const owner = sourceOf({ ...WEEKLY_ANSWER, hasHiddenFields: true, fields: WEEKLY_ANSWER.fields.map((field) => ({ ...field, hidden: field.name === 'loaded_at' ? { by: null, at } : null })) });
    const names = WEEKLY_ANSWER.fields.map((field) => field.name).filter((name) => name !== 'loaded_at');
    expect(owner.resource.fields.map((field) => field.name)).toEqual(names);
    expect([...(owner.visible ?? [])]).toEqual(names);
    // Every field it was given stays beside them, for once Clearance started (DEC-SR-65).
    expect(owner.every?.map((field) => field.name)).toEqual(WEEKLY_ANSWER.fields.map((field) => field.name));
    // A colleague reads the visible fields alone: the same EDA.
    const colleague = sourceOf({ ...WEEKLY_ANSWER, hasHiddenFields: true, fields: WEEKLY_ANSWER.fields.filter((field) => field.name !== 'loaded_at') });
    expect(colleague.resource).toEqual(owner.resource);
    expect([...(colleague.visible ?? [])]).toEqual(names);
    expect(colleague.every).toBeNull();
    // Without Hidden Fields nothing is left out.
    expect(sourceOf({ ...WEEKLY_ANSWER, hasHiddenFields: false }).visible).toBeNull();
  });

  it('keeps of its Notes in force what the cells of the EDA read, and says nothing when catalogue does not tell them (DEC-ED-78)', () => {
    const issue = { code: 'ISS-7', type: 'issue', status: 'open', removed: null, origin: { kind: 'eda', probe: 'grainHolds', field: null, run: null } } as const;
    const notes = sourceOf({ ...WEEKLY_ANSWER, card: { notes: [{ ...issue, title: 'Two rows for one week', body: '' } as never] } }).notes;
    expect(notes).toEqual([issue]);
    expect(sourceOf({ ...WEEKLY_ANSWER, card: { keyFields: [] } }).notes).toBeNull();
  });

  it('keeps the day of Reliable Since, which only a later day gives (FR-RC-31)', () => {
    const card = (reliableSince: unknown) => sourceOf({ ...WEEKLY_ANSWER, card: { keyFields: [], reliableSince: reliableSince as { from: string } } }).reliableSince;
    expect(card({ from: 'day', day: '2025-01-01', why: 'Loaded once.', setBy: 'An', setAt: '2026-11-15T10:00:00Z' })).toBe('2025-01-01');
    expect(card({ from: 'firstRow', day: null, why: '' })).toBeNull();
    expect(card(null)).toBeNull();
    expect(card({ from: 'day', day: 'soon' })).toBeNull();
  });

  it('reads a Resource without details yet: no model type, no partition, its Key as its full name', () => {
    const { details: _details, card: _card, fullName: _fullName, explored: _explored, ...bare } = WEEKLY_ANSWER;
    const source = sourceOf(bare);
    expect(source).toMatchObject({ fullName: WEEKLY_ANSWER.key, partition: null, partitionFilter: 'none', explored: null, reliableSince: null, notes: null });
    expect(source.resource.modelType).toBeNull();
    expect(source.resource.fields.every((field) => !field.keyField && !field.grain && field.role === null)).toBe(true);
  });

  it('asks with the token of the User, and takes what they may not see as not found', async () => {
    const { request, asked } = fakeFetch({
      [`GET /resources/${WEEKLY_ANSWER.id}`]: { status: 200, body: { resource: { ...WEEKLY_ANSWER, canEdit: true } } },
      'GET /resources/hidden': { status: 404, body: { error: 'not_found' } },
      [`GET /collections/${CREDIT.id}`]: { status: 200, body: { ...CREDIT, ownerUnit: { id: '03credit0000001', name: 'Credit' }, clearanceStartedAt: null, resources: [] } },
      'GET /collections/c-cleared': { status: 200, body: { id: 'c-cleared', name: 'Listings', ownerUnit: { id: '03list00000001', name: 'Listings' }, clearanceStartedAt: '2026-12-10T08:00:00.000Z', resources: [] } },
      'GET /collections/c-older': { status: 200, body: { id: 'c-older', name: 'Offices', ownerUnit: null, resources: [] } },
      'GET /resources/broken': { status: 500 },
    });
    const catalogue = createCatalogue(BASE, request);
    expect((await catalogue.resource(WEEKLY_ANSWER.id, 'Bearer an'))?.resource.displayName).toBe('Weekly lead volume');
    expect(asked[0]?.headers).toEqual({ authorization: 'Bearer an' });
    expect(await catalogue.resource('hidden', 'Bearer an')).toBeNull();
    expect(await catalogue.collection(CREDIT.id, 'Bearer an')).toEqual({ name: 'Credit leads', ownerUnitId: '03credit0000001', clearanceStarted: false });
    // Whether Clearance started for it (DEC-SR-65); a catalogue that does not say is read as before it.
    expect(await catalogue.collection('c-cleared', 'Bearer an')).toEqual({ name: 'Listings', ownerUnitId: '03list00000001', clearanceStarted: true });
    expect(await catalogue.collection('c-older', 'Bearer an')).toEqual({ name: 'Offices', ownerUnitId: null, clearanceStarted: false });
    await expect(catalogue.resource('broken', 'Bearer an')).rejects.toThrow(CatalogueUnavailable);
  });

  it('reads the Resources that carry the identity of each mapping with the token of the User, filling in what an older catalogue does not tell (TR-ED-16)', async () => {
    const carrier = { id: 'r2', displayName: 'Lead sources', level: 3, field: 'code', kind: 'is', modelType: 'dimension', grain: ['code'] };
    const { request, asked } = fakeFetch({
      [`GET /resources/${WEEKLY_ANSWER.id}/related`]: {
        status: 200,
        body: {
          related: [
            { field: 'lead_source', kind: 'relation', relationType: 'references', identity: 'leadSource.code', cardinality: 'one', resources: [carrier] },
            // As a catalogue before the lists answered: no cardinality, nor how a Resource carries the identity.
            { field: 'lead_channel', kind: 'relation', relationType: 'relatesTo', identity: 'channel.code', resources: [{ id: 'r3', displayName: 'Channels', level: 2, field: 'code' }] },
          ],
        },
      },
      'GET /resources/hidden/related': { status: 404, body: { error: 'not_found' } },
      'GET /resources/broken/related': { status: 503 },
    });
    const catalogue = createCatalogue(BASE, request);
    expect(await catalogue.related(WEEKLY_ANSWER.id, 'Bearer an')).toEqual([
      { field: 'lead_source', kind: 'relation', relationType: 'references', identity: 'leadSource.code', cardinality: 'one', resources: [carrier] },
      {
        field: 'lead_channel',
        kind: 'relation',
        relationType: 'relatesTo',
        identity: 'channel.code',
        cardinality: null,
        resources: [{ id: 'r3', displayName: 'Channels', level: 2, field: 'code', kind: 'relation', modelType: null, grain: [] }],
      },
    ]);
    expect(asked[0]?.headers).toEqual({ authorization: 'Bearer an' });
    expect(await catalogue.related('hidden', 'Bearer an')).toBeNull();
    await expect(catalogue.related('broken', 'Bearer an')).rejects.toThrow(CatalogueUnavailable);
  });

  it('tells catalogue an EDA is Explored as eda itself, with its Google ID token for catalogue’s address (TR-ED-05)', async () => {
    const { request, asked } = fakeFetch({ [`POST /internal/resources/${WEEKLY_ANSWER.id}/eda`]: { status: 200, body: { explored: true, level: 4 } } });
    const audiences: string[] = [];
    const catalogue = createCatalogue(BASE, request, async (audience) => {
      audiences.push(audience);
      return 'eda-id-token';
    });
    await catalogue.explored(WEEKLY_ANSWER.id);
    expect(audiences).toEqual([BASE]);
    expect(asked[0]).toMatchObject({ method: 'POST', headers: { authorization: 'Bearer eda-id-token' }, body: '{"explored":true}' });
    await expect(createCatalogue(BASE, request).explored(WEEKLY_ANSWER.id)).rejects.toThrow(CatalogueUnavailable);
    const refused = fakeFetch({ [`POST /internal/resources/${WEEKLY_ANSWER.id}/eda`]: { status: 401 } });
    await expect(createCatalogue(BASE, refused.request, async () => 'x').explored(WEEKLY_ANSWER.id)).rejects.toThrow(CatalogueUnavailable);
  });
});
