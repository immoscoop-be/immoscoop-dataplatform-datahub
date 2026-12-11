import { describe, expect, it } from 'vitest';
import { chartPath, classificationPath, clearancePath, clearanceTestPath, whoSeesPath, contextPath, digPath, edaCellPath, edaPlacePath, edaTabPath, editLensPath, GROUPS, groupPath, learningPath, messagePath, messagesOnPath, NEW_GROUP, newLensForPath, objectPath, queryRunsPath, resourcePath, route, seePath, usersPath } from './routes.js';

describe('the addresses of the web app', () => {
  it('opens on the start screen of Collections', () => {
    expect(route('/')).toEqual({ kind: 'redirect', to: '/collections' });
  });

  it('has a start screen per section, with or without a slash at the end', () => {
    for (const id of ['collections', 'query', 'learning']) {
      expect(route(`/${id}`)).toMatchObject({ kind: 'start', section: { id } });
      expect(route(`/${id}/`)).toMatchObject({ kind: 'start', section: { id } });
    }
    // Messages starts on the Message Centre (FR-CV-06).
    expect(route('/messages/')).toMatchObject({ kind: 'messages', id: null, section: { id: 'messages' } });
  });

  it('opens Charts on its first chart, and has a page per chart of semgraph (FR-CH-06, DEC-UX-182)', () => {
    expect(route('/charts')).toEqual({ kind: 'redirect', to: '/charts/movingWindowAverage' });
    expect(route('/charts/')).toEqual({ kind: 'redirect', to: '/charts/movingWindowAverage' });
    expect(route('/charts/kpiTile')).toMatchObject({ kind: 'chart', id: 'kpiTile', section: { id: 'charts' } });
    expect(route(chartPath('kpiStatus'))).toMatchObject({ kind: 'chart', id: 'kpiStatus' });
    expect(route('/charts/%E0%A4%A')).toEqual({ kind: 'notFound' });
    expect(route('/charts/kpiTile/examples')).toEqual({ kind: 'notFound' });
  });

  it('leads the addresses of the first EDA, whose screens are turned off, to the tab EDA of their Resource (DEC-ED-114, TR-ED-25)', () => {
    // The section EDA has no place in the rail any more: its address leads to Collections, where the Resources are.
    expect(route('/eda')).toEqual({ kind: 'redirect', to: '/collections' });
    expect(route('/eda/')).toEqual({ kind: 'redirect', to: '/collections' });
    // The page of an EDA, its tabs Overview and Profile, and the detail of an EDA-Probe, which has no field and so no cell.
    expect(route('/eda/r-1')).toEqual({ kind: 'redirect', to: '/resources/r-1/eda' });
    expect(route('/eda/r-1/')).toEqual({ kind: 'redirect', to: '/resources/r-1/eda' });
    expect(route('/eda/r-1/overview')).toEqual({ kind: 'redirect', to: '/resources/r-1/eda' });
    expect(route('/eda/r-1/profile/')).toEqual({ kind: 'redirect', to: '/resources/r-1/eda' });
    expect(route('/eda/r-1/probes/nullsPerKeyField')).toEqual({ kind: 'redirect', to: '/resources/r-1/eda' });
    expect(route('/eda/a%20b')).toEqual({ kind: 'redirect', to: '/resources/a%20b/eda' });
    // What was no page there stays none.
    expect(route('/eda/r-1/steps')).toEqual({ kind: 'notFound' });
    expect(route('/eda/r-1/probes/rowsAndMore')).toEqual({ kind: 'notFound' });
    expect(route('/eda/r-1/probes')).toEqual({ kind: 'notFound' });
    expect(route('/eda/%E0%A4%A')).toEqual({ kind: 'notFound' });
  });

  it('leads something of the EDA to the cell of its EDA-Probe on its field, or to the tab EDA without one (DEC-ED-114)', () => {
    expect(edaPlacePath('r1', 'nullsPerKeyField', 'lead source')).toBe('/resources/r1/eda/nullsPerKeyField/lead%20source');
    // No field, all of them, or a segment, whose subject is no field.
    expect(edaPlacePath('r1', 'grainHolds', null)).toBe('/resources/r1/eda');
    expect(edaPlacePath('r1', 'nullsPerKeyField')).toBe('/resources/r1/eda');
    expect(edaPlacePath('r1', 'sharePerSegment', 'lead_source · app')).toBe('/resources/r1/eda');
    expect(edaPlacePath('r1', null, 'lead_source')).toBe('/resources/r1/eda');
  });

  it('has Dig into a selection of rows on the tab EDA, the selection and the cell it came from in the query of its address (FR-ED-20, DEC-ED-114)', () => {
    const selection = { where: [{ kind: 'saysNothing' as const, field: 'lead_channel' }, { kind: 'equals' as const, field: 'lead_source', value: 'app & more' }] };
    const path = digPath('r-1', selection, 'disguisedNulls', 'lead_channel');
    expect(path.startsWith('/resources/r-1/eda/dig?from=disguisedNulls&field=lead_channel&selection=')).toBe(true);
    expect(route(path)).toEqual({ kind: 'resource', id: 'r-1', at: 'eda', dig: { selection, from: 'disguisedNulls', field: 'lead_channel' }, section: expect.objectContaining({ id: 'collections' }) });
    expect(route(digPath('r-1', selection, 'disguisedNulls'))).toMatchObject({ kind: 'resource', dig: { selection, from: 'disguisedNulls' } });
    expect((route(digPath('r-1', selection, 'disguisedNulls')) as { dig: object }).dig).not.toHaveProperty('field');
    expect(route(digPath('r-1', selection))).toMatchObject({ kind: 'resource', at: 'eda', dig: { selection, from: null } });
    // A field without the EDA-Probe it was on leads nowhere of its own.
    expect(digPath('r-1', selection, null, 'lead_channel')).not.toContain('field=');
    expect((route(digPath('r-1', selection, 'disguisedNulls', 'lead_channel').replace('from=disguisedNulls&', '')) as { dig: object }).dig).not.toHaveProperty('field');
    // The query belongs to Dig into alone: elsewhere it changes nothing.
    expect(route('/resources/r-1/eda?selection=x')).not.toHaveProperty('dig');
    expect(route('/resources/r1/gaps?error=x')).toMatchObject({ kind: 'resource', id: 'r1', at: 'gaps' });
    // No selection, or one eda would not dig into, is no page; an EDA-Probe that does not exist leads nowhere.
    expect(route('/resources/r-1/eda/dig')).toEqual({ kind: 'notFound' });
    expect(route(`/resources/r-1/eda/dig?selection=${encodeURIComponent('{"where":[]}')}`)).toEqual({ kind: 'notFound' });
    expect(route(`/resources/r-1/eda/dig?selection=${encodeURIComponent('{"where":[{"kind":"like","field":"x"}]}')}`)).toEqual({ kind: 'notFound' });
    expect(route(`/resources/%E0%A4%A/eda/dig?selection=${encodeURIComponent(JSON.stringify(selection))}`)).toEqual({ kind: 'notFound' });
    expect(route(digPath('r-1', selection).replace('dig?', 'dig?from=rowsAndMore&'))).toMatchObject({ dig: { from: null } });
    // Dig into at its old address in the section EDA leads to Dig into on the tab EDA, with what it came from.
    const old = `/eda/r-1/dig?${new URLSearchParams({ from: 'disguisedNulls', selection: JSON.stringify(selection) })}`;
    expect(route(old)).toEqual({ kind: 'redirect', to: digPath('r-1', selection, 'disguisedNulls') });
    expect(route('/eda/r-1/dig')).toEqual({ kind: 'notFound' });
    expect(route(`/eda/r-1/dig?selection=${encodeURIComponent('{"where":[]}')}`)).toEqual({ kind: 'notFound' });
  });

  it('has a page per Resource, in the section Collections', () => {
    expect(route('/resources/0d4b1f0e-2a8e')).toMatchObject({ kind: 'resource', id: '0d4b1f0e-2a8e', section: { id: 'collections' } });
    expect(route('/resources/%E0%A4%A')).toEqual({ kind: 'notFound' });
    expect(route('/resources/a/b')).toEqual({ kind: 'notFound' });
    // A spot on its page: a tab, or a part of its Overview, which a link from Claude opens (DEC-CL-19).
    expect(route('/resources/r1/gaps')).toMatchObject({ kind: 'resource', id: 'r1', at: 'gaps' });
    expect(route('/resources/r1/columns')).toMatchObject({ kind: 'resource', id: 'r1', at: 'columns' });
    expect(route('/resources/r1/gaps/messages')).toMatchObject({ kind: 'resource', id: 'r1', at: 'gaps', messages: true });
    expect(resourcePath('r1', 'behaviour')).toBe('/resources/r1/behaviour');
  });

  it('has the tab EDA of a Resource (edaV2), with a page per cell and the row of a field marked back from one', () => {
    expect(route('/resources/r1/eda')).toMatchObject({ kind: 'resource', id: 'r1', at: 'eda', section: { id: 'collections' } });
    expect(route('/resources/r1/eda')).not.toHaveProperty('cell');
    expect(route('/resources/r1/eda')).not.toHaveProperty('field');
    expect(route(edaTabPath('r1', 'lead source'))).toMatchObject({ kind: 'resource', id: 'r1', at: 'eda', field: 'lead source' });
    expect(edaTabPath('r1')).toBe('/resources/r1/eda');
    expect(edaCellPath('r1', 'nullsPerKeyField', 'lead source')).toBe('/resources/r1/eda/nullsPerKeyField/lead%20source');
    expect(route(edaCellPath('r1', 'nullsPerKeyField', 'lead source'))).toMatchObject({ kind: 'resource', id: 'r1', at: 'eda', cell: { probe: 'nullsPerKeyField', field: 'lead source' } });
    expect((route(edaCellPath('r1', 'nullsPerKeyField', 'lead source')) as { cell: object }).cell).not.toHaveProperty('query');
    // A query of the cell open over it in the query sheet, kept in the address for the back of the browser (DEC-ED-80).
    expect(edaCellPath('r1', 'nullsPerKeyField', 'lead source', 'q 1')).toBe('/resources/r1/eda/nullsPerKeyField/lead%20source?query=q%201');
    expect(route(edaCellPath('r1', 'nullsPerKeyField', 'lead source', 'q 1'))).toMatchObject({ cell: { probe: 'nullsPerKeyField', field: 'lead source', query: 'q 1' } });
    // A query on a part of the result: what the chart shows, a selection, a period or a value off the step (DEC-ED-86, DEC-ED-92).
    const view = { kind: 'view', from: '2025-12-06', to: '2026-12-05' } as const;
    expect(edaCellPath('r1', 'volumeOverTime', 'created_at', view)).toBe('/resources/r1/eda/volumeOverTime/created_at?query=view%3A2025-12-06~2026-12-05');
    expect(route(edaCellPath('r1', 'volumeOverTime', 'created_at', view))).toMatchObject({ cell: { probe: 'volumeOverTime', field: 'created_at', part: view } });
    for (const kind of ['sel', 'period', 'off'] as const) {
      expect((route(`/resources/r1/eda/dateRange/week_start?query=${kind}:2026-11-09~2026-11-23`) as { cell: object }).cell).toEqual({ probe: 'dateRange', field: 'week_start', part: { kind, from: '2026-11-09', to: '2026-11-23' } });
    }
    // A tile of Nulls, by its Key Field and its key, and its few empty rows (DEC-ED-98).
    const tile = { kind: 'tile', key: 'lead_source', tile: 'value:web~app' } as const;
    expect(edaCellPath('r1', 'nullsPerKeyField', 'asking_price', tile)).toBe('/resources/r1/eda/nullsPerKeyField/asking_price?query=tile%3Alead_source~value%3Aweb~app');
    expect(route(edaCellPath('r1', 'nullsPerKeyField', 'asking_price', tile))).toMatchObject({ cell: { probe: 'nullsPerKeyField', field: 'asking_price', part: tile } });
    expect((route(edaCellPath('r1', 'nullsPerKeyField', 'asking_price', { kind: 'few' })) as { cell: object }).cell).toEqual({ probe: 'nullsPerKeyField', field: 'asking_price', part: { kind: 'few' } });
    expect((route('/resources/r1/eda/nullsPerKeyField/asking_price?query=tile:~empty') as { cell: object }).cell).toMatchObject({ query: 'tile:~empty' });
    // Not a part: a query ID as before; a part whose days are reversed or not days is no part.
    expect((route('/resources/r1/eda/dateRange/week_start?query=sel:2026-11-23~2026-11-09') as { cell: object }).cell).toEqual({ probe: 'dateRange', field: 'week_start', query: 'sel:2026-11-23~2026-11-09' });
    expect((route('/resources/r1/eda/dateRange/week_start?query=zoom:2026-11-09~2026-11-23') as { cell: object }).cell).toMatchObject({ query: 'zoom:2026-11-09~2026-11-23' });
    // The field marks the grid of the tab EDA alone; an EDA-Probe that does not exist, or a cell without a field, is no page.
    expect(route('/resources/r1/columns?field=x')).not.toHaveProperty('field');
    expect(route('/resources/r1/eda/rowsAndMore/lead_id')).toEqual({ kind: 'notFound' });
    expect(route('/resources/r1/eda/nullsPerKeyField')).toEqual({ kind: 'notFound' });
    expect(route('/resources/r1/eda/nullsPerKeyField/%E0%A4%A')).toEqual({ kind: 'notFound' });
  });

  it('has a page per Collection, and an empty one to make a new Collection (FR-CO-12, FR-CO-25)', () => {
    expect(route('/collections/c-1')).toMatchObject({ kind: 'collection', id: 'c-1', section: { id: 'collections' } });
    expect(route('/collections/new')).toMatchObject({ kind: 'newCollection', section: { id: 'collections' } });
    expect(route('/collections/c-1/log')).toEqual({ kind: 'notFound' });
    expect(route('/collections/c-1/folders/f-1')).toMatchObject({ kind: 'folder', collection: 'c-1', id: 'f-1', section: { id: 'collections' } });
    expect(route('/collections/c-1/folders')).toEqual({ kind: 'notFound' });
  });

  it('has Who sees a Collection, its tabs, and one Clearance or Classification inside its tab (FR-PL-25, DEC-UX-438)', () => {
    const at = (address: string) => route(address);
    expect(at(whoSeesPath('c-1'))).toMatchObject({ kind: 'whoSees', id: 'c-1', tab: 'clearances', section: { id: 'collections' } });
    expect(at(whoSeesPath('c-1', 'classifications'))).toMatchObject({ kind: 'whoSees', id: 'c-1', tab: 'classifications' });
    expect(at(whoSeesPath('c-1', 'test'))).toMatchObject({ kind: 'whoSees', id: 'c-1', tab: 'test' });
    expect(at(whoSeesPath('c-1', 'movements'))).toMatchObject({ kind: 'whoSees', id: 'c-1', tab: 'movements' });
    expect(at(clearanceTestPath('c-1', 'r-1'))).toMatchObject({ kind: 'whoSees', tab: 'test', resource: 'r-1' });
    expect(at(clearancePath('c-1', 'cl-9'))).toMatchObject({ kind: 'whoSees', tab: 'clearances', open: 'cl-9' });
    expect(at(clearancePath('c-1', 'new'))).toMatchObject({ kind: 'whoSees', tab: 'clearances', making: true });
    expect(at(classificationPath('c-1', 'customer-email'))).toMatchObject({ kind: 'whoSees', tab: 'classifications', open: 'customer-email' });
    // A Classification may be called new: a new one has an address of its own.
    expect(at(classificationPath('c-1', 'new'))).toMatchObject({ kind: 'whoSees', tab: 'classifications', open: 'new' });
    expect(at(classificationPath('c-1', null))).toMatchObject({ kind: 'whoSees', tab: 'classifications', making: true });
    expect(at('/collections/c-1/clearance/everything')).toEqual({ kind: 'notFound' });
    expect(at('/collections/c-1/clearance/clearances')).toEqual({ kind: 'notFound' });
  });

  it('opens the tab Columns of a Resource in the mode of its Owner at an address of its own (FR-PL-32)', () => {
    expect(route(resourcePath('r-1', 'classifications'))).toMatchObject({ kind: 'resource', id: 'r-1', at: 'classifications' });
  });

  it('has a page per query, and a new query, also on a Resource, in the section Query (FR-SR-41, FR-SR-46)', () => {
    expect(route('/query/9f1c')).toMatchObject({ kind: 'query', id: '9f1c', section: { id: 'query' } });
    expect(route('/query/new')).toMatchObject({ kind: 'newQuery', resource: null, section: { id: 'query' } });
    expect(route('/query/new/r-1')).toMatchObject({ kind: 'newQuery', resource: 'r-1', section: { id: 'query' } });
    expect(route('/query/%E0%A4%A')).toEqual({ kind: 'notFound' });
    // Its history, at all its runs or at one, as the panel opens it (DEC-UX-74).
    expect(route('/query/9f1c')).toMatchObject({ run: null });
    expect(route('/query/9f1c/runs')).toMatchObject({ kind: 'query', id: '9f1c', run: 'all' });
    expect(route('/query/9f1c/runs/14')).toMatchObject({ kind: 'query', id: '9f1c', run: 14 });
    expect(queryRunsPath('9f1c', 14)).toBe('/query/9f1c/runs/14');
    expect(route('/query/9f1c/runs/0')).toEqual({ kind: 'notFound' });
    expect(route('/query/9f1c/rows')).toEqual({ kind: 'notFound' });
  });

  it('makes a Lens from a query in Query, and has a page per Lens under Collections (DEC-UX-25, DEC-UX-66)', () => {
    expect(route('/query/9f1c/lens')).toMatchObject({ kind: 'newLens', query: '9f1c', section: { id: 'query' } });
    expect(route('/lenses/7c1f')).toMatchObject({ kind: 'lens', id: '7c1f', section: { id: 'collections' } });
    expect(route('/lenses/7c1f/about')).toEqual({ kind: 'notFound' });
    // Its Owner Unit edits it (FR-LE-06); "New Lens" on a Collection starts a new query for it (DEC-UX-123).
    expect(route(editLensPath('7c1f'))).toMatchObject({ kind: 'editLens', id: '7c1f', section: { id: 'collections' } });
    expect(route(newLensForPath('c-1'))).toMatchObject({ kind: 'newQuery', resource: null, forCollection: 'c-1', section: { id: 'query' } });
  });

  it('has the Message Centre, the Messages on an object and one Message in context (FR-CV-06, FR-CV-07, FR-CV-09)', () => {
    expect(route('/messages')).toMatchObject({ kind: 'messages', id: null, section: { id: 'messages' } });
    expect(route(messagePath('m-1'))).toMatchObject({ kind: 'messages', id: 'm-1', section: { id: 'messages' } });
    expect(route(messagesOnPath({ kind: 'resource', id: 'r-1' }))).toMatchObject({ kind: 'resource', id: 'r-1', messages: true });
    expect(route(contextPath({ kind: 'lens', id: '7c1f' }, 'm-2'))).toMatchObject({ kind: 'lens', id: '7c1f', message: 'm-2', section: { id: 'collections' } });
    expect(route(contextPath({ kind: 'collection', id: 'c-1' }, 'm-3'))).toMatchObject({ kind: 'collection', id: 'c-1', message: 'm-3' });
    // A query has no slide-in of its own; its Request opens on it in context.
    expect(route(contextPath({ kind: 'query', id: '9f1c' }, 'm-4'))).toMatchObject({ kind: 'query', id: '9f1c', run: null, message: 'm-4' });
    expect(route('/query/9f1c/messages')).toEqual({ kind: 'notFound' });
    expect(route('/messages/m-1/replies')).toEqual({ kind: 'notFound' });
    expect(route('/lenses/7c1f/edit/messages')).toEqual({ kind: 'notFound' });
  });

  it('has a page per Learning Card by its number, See it on its own, and its Messages (FR-LR-06, FR-LR-27, FR-LR-29)', () => {
    expect(route(learningPath('K3.4'))).toMatchObject({ kind: 'learningCard', id: 'K3.4', section: { id: 'learning' } });
    expect(route(seePath('1.2.2'))).toMatchObject({ kind: 'learningSee', id: '1.2.2', section: { id: 'learning' } });
    expect(route(messagesOnPath({ kind: 'learningCard', id: 'K3.4' }))).toMatchObject({ kind: 'learningCard', id: 'K3.4', messages: true });
    expect(route(contextPath({ kind: 'learningCard', id: '1.2.2' }, 'm-5'))).toMatchObject({ kind: 'learningCard', id: '1.2.2', message: 'm-5', section: { id: 'learning' } });
    expect(route('/learning/1.2.2/see/messages')).toEqual({ kind: 'notFound' });
    expect(route('/learning/1.2.2/check')).toEqual({ kind: 'notFound' });
    expect(route('/learning/%E0%A4%A')).toEqual({ kind: 'notFound' });
  });

  it('has My page, with the tabs Profile and Background (DEC-UX-84, DEC-UX-108)', () => {
    expect(route('/me')).toEqual({ kind: 'me', tab: 'profile' });
    expect(route('/me/background')).toEqual({ kind: 'me', tab: 'background' });
    expect(route('/me/keys')).toEqual({ kind: 'me', tab: 'keys' });
  });

  it('has Groups, outside the sections of the rail: the list, one Group opened, and a new one (FR-UM-13, FR-UM-18, DEC-UX-200)', () => {
    expect(route('/groups')).toEqual({ kind: 'groups', id: null });
    expect(route('/groups/')).toEqual({ kind: 'groups', id: null });
    expect(route(GROUPS)).toEqual({ kind: 'groups', id: null });
    expect(route('/groups/new')).toEqual({ kind: 'groups', id: null, making: true });
    expect(route(NEW_GROUP)).toEqual({ kind: 'groups', id: null, making: true });
    expect(route('/groups/7b0c6f2e-41d2')).toEqual({ kind: 'groups', id: '7b0c6f2e-41d2' });
    expect(groupPath('03ep 43')).toBe('/groups/03ep%2043');
    expect(route(groupPath('03ep 43'))).toEqual({ kind: 'groups', id: '03ep 43' });
    expect(route('/groups/%E0%A4%A')).toEqual({ kind: 'notFound' });
    expect(route('/groups/g-1/members')).toEqual({ kind: 'notFound' });
  });

  it('has Admin, which opens on its first tool, Webhooks (DEC-UX-130, OP-UX-52)', () => {
    expect(route('/admin')).toEqual({ kind: 'redirect', to: '/admin/webhooks' });
    expect(route('/admin/')).toEqual({ kind: 'redirect', to: '/admin/webhooks' });
    expect(route('/admin/webhooks')).toMatchObject({ kind: 'admin', tool: 'webhooks', section: { id: 'admin' } });
    expect(route('/admin/webhooks/')).toMatchObject({ kind: 'admin', tool: 'webhooks', section: { id: 'admin' } });
    expect(route('/admin/keys')).toMatchObject({ kind: 'admin', tool: 'keys', section: { id: 'admin' } });
    expect(route('/admin/tokens')).toEqual({ kind: 'notFound' });
  });

  it('has Users and Permission groups in Admin, Users also with one User opened, and opens on the first tool the User may (FR-PL-06, FR-PL-09)', () => {
    expect(route('/admin/users')).toMatchObject({ kind: 'admin', tool: 'users' });
    expect(route('/admin/users/1234%205')).toMatchObject({ kind: 'admin', tool: 'users', user: '1234 5' });
    expect(route('/admin/permission-groups')).toMatchObject({ kind: 'admin', tool: 'permissionGroups' });
    expect(route('/admin', ['users', 'permissionGroups'])).toEqual({ kind: 'redirect', to: '/admin/users' });
    expect(usersPath('42')).toBe('/admin/users/42');
  });

  it('leads a Message about a User to My page, and one to the Data Team to that User on Users (FR-PL-12)', () => {
    expect(objectPath({ kind: 'user', id: '42' }, 'MSG-USR-01')).toBe('/me');
    expect(objectPath({ kind: 'user', id: '42' }, 'MSG-USR-02')).toBe('/admin/users/42');
    // A Project shared with the User, or deleted, opens its page; taken out of it, Query (MSG-QRY-03 to MSG-QRY-05).
    expect(objectPath({ kind: 'user', id: '42' }, 'MSG-QRY-03', { projectId: 'p1' })).toBe('/query/projects/p1');
    expect(objectPath({ kind: 'user', id: '42' }, 'MSG-QRY-05', { projectId: 'p1' })).toBe('/query/projects/p1');
    expect(objectPath({ kind: 'user', id: '42' }, 'MSG-QRY-04', { projectId: 'p1' })).toBe('/query');
    expect(route('/query/projects/p1')).toMatchObject({ kind: 'project', id: 'p1' });
    expect(route('/query/projects')).toMatchObject({ kind: 'projects' });
    expect(objectPath({ kind: 'user', id: '42' }, 'MSG-USR-03')).toBe('/admin/users/42');
  });

  it('shows the one page for what does not exist, or may not be seen, at every other address (DEC-UX-32)', () => {
    for (const path of ['/me/profile', '/me/tokens', '/collections/c-1/edit', '/lenses', '/x']) {
      expect([path, route(path)]).toEqual([path, { kind: 'notFound' }]);
    }
  });
});
