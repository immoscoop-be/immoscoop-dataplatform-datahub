import { addTexts, setLanguage } from '@datahub/ui/foundations/texts.svelte.js';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { Field, ResourceDetail } from '../lib/catalogue.js';
import type { Visibility } from '../lib/hiddenFields.js';
import type { Readers } from '../lib/query.js';
import { TEXTS } from '../texts/index.js';
import ResourceColumns from './ResourceColumns.svelte';

beforeAll(() => {
  addTexts(TEXTS);
  setLanguage('en');
});

const HIDDEN = { by: 'u-owner', at: '2026-12-07T10:00:00Z' };

function field(name: string, position: number, dataType: string, more: Partial<Field> = {}): Field {
  return { name, position, dataType, description: `${name} from dbt`, businessDescription: '', hidden: null, locked: [], ...more };
}

/** Weekly lead volume as its Owner Unit reads it: two fields it stands on, a Key Field, two it may hide, two Hidden Fields. */
function weekly(): ResourceDetail {
  return {
    id: 'r-weekly',
    key: 'project.dataset.weekly_lead_volume',
    displayName: 'Weekly lead volume',
    name: 'weekly_lead_volume',
    resourceType: 'model',
    projectId: '9367',
    projectName: 'immoscoop_dataplatform_sql',
    nodeId: 'model.immoscoop_dataplatform_sql.weekly_lead_volume',
    description: 'One row per week and lead source.',
    exposures: [],
    collectionId: 'c-credit',
    level: 2,
    registeredAt: '2026-10-21T08:00:00Z',
    withdrawn: false,
    fields: [
      field('week_start', 1, 'DATE', { locked: [{ reason: 'partition' }, { reason: 'grain' }] }),
      field('lead_source', 2, 'STRING', { locked: [{ reason: 'grain' }, { reason: 'mapped', identity: 'leadSource.leadSourceId' }] }),
      field('lead_count', 3, 'INT64', { locked: [{ reason: 'keyField' }] }),
      field('lead_week_label', 4, 'STRING'),
      field('lead_note', 5, 'STRING'),
      field('is_partner_feed', 6, 'BOOL', { hidden: HIDDEN }),
      field('_loaded_at', 7, 'TIMESTAMP', { hidden: { by: null, at: '2026-12-01T06:00:00Z' } }),
    ],
    leftOut: [],
    details: {
      partition: { field: 'week_start', unit: 'DAY' },
      clusterBy: [],
      partitionFilter: 'none',
      grain: ['week_start', 'lead_source'],
      grainSentence: '',
      modelType: null,
      origins: {},
      release: null,
      mappings: [],
    },
    card: { businessDescription: '', intendedUse: '', pitfalls: '', notes: [], reliableSince: null, dateField: null, keyFields: ['lead_count'] },
    published: false,
    deprecated: false,
    publication: null,
    deprecation: null,
    changes: [],
    descriptionChanges: [],
    canHideFields: true,
  } as unknown as ResourceDetail;
}

const NOBODY: Readers = { lenses: [], queries: 0 };
const KBC: Readers = { lenses: [{ id: 'l-kbc', name: 'Leads per week, for KBC' }], queries: 3 };

function visibility(readers: (fields: readonly string[]) => Readers | null = () => NOBODY) {
  return {
    change: vi.fn<Visibility['change']>(async () => true),
    readers: vi.fn<Visibility['readers']>(async (fields) => readers(fields)),
  };
}

function columns(hiding?: Visibility) {
  return render(ResourceColumns, { resource: weekly(), canEdit: true, relate: false, onsave: async () => true, onrelate: () => {}, ...(hiding ? { visibility: hiding } : {}) });
}

const row = (name: string) => screen.getByText(name, { selector: 'td.mono' }).closest('tr') as HTMLTableRowElement;

describe('Hidden Fields on Columns (FR-RC-55, FR-RC-58, FR-RC-60, DEC-UX-432)', () => {
  it('gives the Owner Unit a first column Colleagues: an eye per field, a lock with its reason, a Hidden Field greyed', () => {
    columns(visibility());
    expect(screen.getByRole('columnheader', { name: 'Colleagues' })).toBeTruthy();
    expect(screen.getByText(/fields visible to colleagues/).textContent).toBe('5 of 7 fields visible to colleagues');

    const partition = within(row('week_start')).getByRole('img', { name: 'Always visible: partition column, in the Grain' });
    expect(partition.textContent).toBe('Partition');
    expect(within(row('lead_source')).getByRole('img', { name: 'Always visible: in the Grain, mapped to leadSource.leadSourceId' }).textContent).toBe('Grain');

    const key = within(row('lead_count')).getByRole('button', { name: 'Visible to colleagues: hide lead_count' });
    expect(key.getAttribute('aria-pressed')).toBe('true');
    expect(key.textContent).toBe('Visible· Key Field');

    const hidden = within(row('is_partner_feed')).getByRole('button', { name: 'Hidden for colleagues: show is_partner_feed' });
    expect(hidden.getAttribute('aria-pressed')).toBe('false');
    expect(row('is_partner_feed').classList.contains('row-hidden')).toBe(true);
    expect(row('lead_week_label').classList.contains('row-hidden')).toBe(false);
  });

  it('shows a colleague none of it', () => {
    columns();
    expect(screen.queryByRole('columnheader', { name: 'Colleagues' })).toBeNull();
    expect(screen.queryByText(/visible to colleagues/)).toBeNull();
    expect(screen.queryByRole('button', { name: /colleagues/ })).toBeNull();
  });

  it('hides a field that nothing reads at once, and shows a Hidden Field at once', async () => {
    const hiding = visibility();
    columns(hiding);
    await fireEvent.click(screen.getByRole('button', { name: 'Visible to colleagues: hide lead_week_label' }));
    await waitFor(() => expect(hiding.change).toHaveBeenCalledWith({ hide: ['lead_week_label'], show: [] }));
    expect(hiding.readers).toHaveBeenCalledWith(['lead_week_label']);
    expect(screen.queryByRole('alertdialog')).toBeNull();

    await fireEvent.click(screen.getByRole('button', { name: 'Hidden for colleagues: show is_partner_feed' }));
    await waitFor(() => expect(hiding.change).toHaveBeenCalledWith({ hide: [], show: ['is_partner_feed'] }));
  });

  it('asks first in a row under a field a Lens or a query of a colleague reads, and hides it on Hide anyway', async () => {
    const hiding = visibility((fields) => (fields.includes('lead_week_label') ? KBC : NOBODY));
    columns(hiding);
    await fireEvent.click(screen.getByRole('button', { name: 'Visible to colleagues: hide lead_week_label' }));
    const ask = await screen.findByRole('alertdialog', { name: 'Hide lead_week_label?' });
    expect(ask.textContent).toContain('Hide lead_week_label for colleagues?');
    expect(ask.textContent).toContain('The Lens Leads per week, for KBC and 3 queries of colleagues read it.');
    expect(within(ask).getByRole('link', { name: 'Leads per week, for KBC' }).getAttribute('href')).toBe('/lenses/l-kbc');
    expect(hiding.change).not.toHaveBeenCalled();
    // The row asks right under its field.
    expect(row('lead_week_label').nextElementSibling?.contains(ask)).toBe(true);

    await fireEvent.click(within(ask).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(hiding.change).not.toHaveBeenCalled();

    await fireEvent.click(screen.getByRole('button', { name: 'Visible to colleagues: hide lead_week_label' }));
    await fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Hide anyway' }));
    await waitFor(() => expect(hiding.change).toHaveBeenCalledWith({ hide: ['lead_week_label'], show: [] }));
  });

  it('says a Key Field stops being one, and hides it only with that (FR-RC-58)', async () => {
    const hiding = visibility();
    columns(hiding);
    await fireEvent.click(screen.getByRole('button', { name: 'Visible to colleagues: hide lead_count' }));
    const ask = await screen.findByRole('alertdialog', { name: 'Hide lead_count?' });
    expect(ask.textContent).toContain('It stops being a Key Field: the Preview no longer offers it, and the EDA leaves it out.');
    expect(ask.textContent).toContain('No Lens or query of a colleague reads it.');
    await fireEvent.click(within(ask).getByRole('button', { name: 'Hide, no longer a Key Field' }));
    await waitFor(() => expect(hiding.change).toHaveBeenCalledWith({ hide: ['lead_count'], show: [], dropKeyFields: true }));
  });

  it('filters All, Visible and Hidden', async () => {
    columns(visibility());
    await fireEvent.click(screen.getByRole('radio', { name: 'Hidden' }));
    expect(screen.getAllByRole('row').slice(1).map((tr) => tr.querySelector('td.mono')?.textContent)).toEqual(['is_partner_feed', '_loaded_at']);
    await fireEvent.click(screen.getByRole('radio', { name: 'Visible' }));
    expect(screen.queryByText('is_partner_feed', { selector: 'td.mono' })).toBeNull();
    expect(screen.getByText('week_start', { selector: 'td.mono' })).toBeTruthy();
  });

  it('shows every Hidden Field with Show all; Hide all hides what nothing reads, asks for the rest, and leaves the locked fields and the Key Field', async () => {
    const hiding = visibility((fields) => (fields.includes('lead_week_label') ? KBC : NOBODY));
    columns(hiding);
    await fireEvent.click(screen.getByRole('button', { name: 'Show all' }));
    await waitFor(() => expect(hiding.change).toHaveBeenCalledWith({ hide: [], show: ['is_partner_feed', '_loaded_at'] }));

    await fireEvent.click(screen.getByRole('button', { name: 'Hide all' }));
    await waitFor(() => expect(hiding.change).toHaveBeenCalledWith({ hide: ['lead_note'], show: [] }));
    expect(hiding.readers).toHaveBeenCalledWith(['lead_week_label', 'lead_note']);
    expect(await screen.findByRole('alertdialog', { name: 'Hide lead_week_label?' })).toBeTruthy();
    expect(screen.queryByRole('alertdialog', { name: 'Hide lead_count?' })).toBeNull();
  });

  it('says so when the change is refused', async () => {
    const hiding = visibility();
    hiding.change.mockResolvedValueOnce(false);
    columns(hiding);
    await fireEvent.click(screen.getByRole('button', { name: 'Hidden for colleagues: show _loaded_at' }));
    expect((await screen.findByRole('alert')).textContent).toBe('The fields could not be changed; try again.');
  });
});

describe('The way to the Classifications on Columns (FR-PL-32, OP-UX-176)', () => {
  it('leads whoever may manage the Clearances of its Collection to the Owner\'s mode, next to Edit', () => {
    render(ResourceColumns, { resource: weekly(), canEdit: true, relate: false, onsave: async () => true, onrelate: () => {}, labelling: '/resources/r-weekly/classifications', collectionName: 'Credit leads' });
    const way = screen.getByRole('link', { name: 'Classifications' });
    expect(way.getAttribute('href')).toBe('/resources/r-weekly/classifications');
    expect(way.getAttribute('title')).toContain('Credit leads');
  });

  it('shows no such way to a colleague', () => {
    columns();
    expect(screen.queryByRole('link', { name: 'Classifications' })).toBeNull();
  });
});

/** Credit lead funnel as a colleague reads it once Clearance started: the fields they get, each in its form (FR-PL-33). */
function funnel(): ResourceDetail {
  const asIs = { form: 'view', personal: false, mask: null } as const;
  return {
    ...weekly(),
    id: 'r-funnel',
    displayName: 'Credit lead funnel',
    fields: [
      field('lead_id', 1, 'STRING', { gets: asIs }),
      field('region', 2, 'STRING', { gets: asIs }),
      field('customer_email', 3, 'STRING', { gets: { form: 'masked', personal: true, mask: 'firstLetterAndDomain' } }),
      field('customer_ref', 4, 'STRING', { gets: { form: 'hashed', personal: true, mask: null } }),
    ],
    details: { ...weekly().details, partition: null, grain: ['lead_id'] },
    card: { ...weekly().card, keyFields: [] },
    canHideFields: false,
    cleared: true,
  } as ResourceDetail;
}

describe('Columns for a colleague once Clearance started (FR-PL-33, DEC-UX-451)', () => {
  const asColleague = (resource = funnel()) => render(ResourceColumns, { resource, canEdit: false, relate: false, onsave: async () => true, onrelate: () => {}, collectionName: 'Credit leads' });

  it('shows the fields they get, each in its form, a masked one with how it looks, and a line that counts them', () => {
    asColleague();
    expect(screen.getByText(/^Every field you get, in the form you get it/)).toBeTruthy();
    expect(screen.getByText(/fields for you:/).closest('.vis-count')?.textContent?.replace(/\s+/g, ' ').trim()).toBe('4 fields for you: 2 as is, 1 masked, 1 hashed, from your Clearances on Credit leads');
    expect(screen.getAllByRole('columnheader').map((header) => header.textContent?.trim())[0]).toBe('What you get');
    const gets = (name: string) => [...row(name).querySelectorAll('td.gets > span')].map((span) => span.textContent?.trim());
    expect(gets('lead_id')).toEqual(['as is']);
    expect(gets('customer_email')).toEqual(['masked', 'j••@example.com']);
    expect(gets('customer_ref')).toEqual(['hashed']);
    expect(within(row('customer_email')).getByRole('img', { name: 'Personal data' })).toBeTruthy();
    expect(within(row('region')).queryByRole('img', { name: 'Personal data' })).toBeNull();
    expect(screen.queryByRole('columnheader', { name: 'Colleagues' })).toBeNull();
  });

  it('says a field differs per row or comes in totals in the words of Test, which rows give which form on its hover (DEC-UX-465)', async () => {
    const flanders = [{ field: 'region', operator: 'eq' as const, values: ['Flanders'] }];
    const resource = {
      ...funnel(),
      fields: [
        ...funnel().fields,
        field('customer_phone', 5, 'STRING', { gets: { form: 'rows', personal: true, mask: 'lastTwo', rows: [{ on: flanders, form: 'masked', by: 'credit-leads.externals' }, { on: 'other', form: 'none', by: null }] } }),
        field('created_at', 6, 'TIMESTAMP', { gets: { form: 'totals', personal: false, mask: null, rows: [{ on: [], form: 'totals', by: 'credit-leads.marketing', k: 5 }] } }),
      ],
    } as ResourceDetail;
    asColleague(resource);
    expect(screen.getByText(/fields for you:/).closest('.vis-count')?.textContent?.replace(/\s+/g, ' ').trim()).toBe(
      '6 fields for you: 2 as is, 1 masked, 1 hashed, 1 differs per row, 1 in totals, from your Clearances on Credit leads',
    );
    const phone = within(row('customer_phone')).getByRole('button', { name: 'differs per row' });
    const tip = document.getElementById(phone.getAttribute('aria-describedby') ?? '') as HTMLElement;
    expect(tip.hidden).toBe(true);
    await fireEvent.focus(phone);
    expect(tip.hidden).toBe(false);
    expect(tip.textContent?.replace(/\s+/g, ' ').trim()).toBe('Masked on the rows where region is Flanders, through credit-leads.externals · ••12Not on every other row');
    await fireEvent.keyDown(phone, { key: 'Escape' });
    expect(tip.hidden).toBe(true);
    const created = within(row('created_at')).getByRole('button', { name: 'in totals' });
    await fireEvent.mouseEnter(created);
    expect(screen.getByRole('tooltip').textContent?.trim()).toBe('Only in totals of at least 5 rows, through credit-leads.marketing');
    await fireEvent.mouseLeave(created);
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('says so when they get none of its fields', () => {
    asColleague({ ...funnel(), fields: [] } as ResourceDetail);
    expect(screen.getByText('No field for you').closest('.vis-count')?.textContent?.replace(/\s+/g, ' ').trim()).toBe('No field for you from your Clearances on Credit leads');
  });

  it('stays as it is before Clearance started', () => {
    columns();
    expect(screen.queryByRole('columnheader', { name: 'What you get' })).toBeNull();
    expect(screen.queryByText(/for you/)).toBeNull();
    expect(screen.getByText(/^Every field with its Business Description/)).toBeTruthy();
  });
});
