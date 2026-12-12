import { addTexts, setLanguage } from '@datahub/ui/foundations/texts.svelte.js';
import { fireEvent, render, screen } from '@testing-library/svelte';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Collection, CollectionItem } from '../lib/catalogue.js';
import { TEXTS } from '../texts/index.js';
import ContentsTable from './ContentsTable.svelte';

beforeAll(() => {
  addTexts(TEXTS);
  setLanguage('en');
});
afterEach(() => setLanguage('en'));

const item = (id: string, displayName: string, published: boolean): CollectionItem => ({
  id,
  key: `project.leads.${id}`,
  displayName,
  level: published ? 4 : 2,
  published,
  deprecated: false,
  withdrawn: false,
  folderId: null,
});
const weekly = item('r-weekly', 'Weekly lead volume', true);
const rejected = item('r-rejected', 'Rejected leads', false);

const credit: Collection = {
  id: 'c-credit',
  name: 'Credit leads',
  description: 'The credit leads Immoscoop sends on.',
  intro: '',
  icon: null,
  ownerUnit: { id: 'g-credit', name: 'Credit team', email: 'credit@example.com' },
  visibility: 'public',
  clearanceStartedAt: null,
  createdAt: '2026-10-01T09:00:00.000Z',
  createdBy: 'Sam Example',
  canManage: true,
  owned: false,
  resources: [weekly, rejected],
  folders: [],
  lensFolders: {},
  lastChange: null,
};

function table(onremove = vi.fn()) {
  render(ContentsTable, {
    collection: credit,
    inside: { folders: [], resources: [weekly, rejected], lenses: [] },
    folderId: null,
    lenses: [],
    details: new Map(),
    manage: true,
    removing: true,
    removes: 'every',
    owned: false,
    making: false,
    onmake: async () => true,
    oncancel: () => {},
    onremove,
    go: vi.fn(),
    onmove: vi.fn(),
    label: 'In Credit leads',
    empty: 'Nothing here yet.',
  });
  return onremove;
}

describe('the button that takes a Resource out of its Collection (DEC-PL-44, FR-CO-43, OP-UX-194)', () => {
  it('asks first, above the table, for a published Resource: it loses its Publication', async () => {
    const onremove = table();
    await fireEvent.click(screen.getByRole('button', { name: 'Remove Weekly lead volume from the Collection' }));
    expect(onremove).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain(
      'Weekly lead volume loses its Publication. Colleagues of the Collection it goes to see it once its Owner publishes it there.',
    );

    await fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(document.body.textContent).not.toContain('loses its Publication');
    expect(onremove).not.toHaveBeenCalled();

    await fireEvent.click(screen.getByRole('button', { name: 'Remove Weekly lead volume from the Collection' }));
    await fireEvent.click(screen.getByRole('button', { name: 'Remove from Credit leads' }));
    expect(onremove).toHaveBeenCalledExactlyOnceWith(weekly);
    expect(document.body.textContent).not.toContain('loses its Publication');
  });

  it('takes one not published out at once, as before', async () => {
    const onremove = table();
    await fireEvent.click(screen.getByRole('button', { name: 'Remove Rejected leads from the Collection' }));
    expect(onremove).toHaveBeenCalledExactlyOnceWith(rejected);
    expect(document.body.textContent).not.toContain('loses its Publication');
  });

  it('says so in Dutch too', async () => {
    setLanguage('nl');
    table();
    await fireEvent.click(screen.getByRole('button', { name: 'Weekly lead volume uit de Collection halen' }));
    expect(document.body.textContent).toContain(
      'Weekly lead volume verliest zijn Publicatie. Collega’s van de Collection waar hij naartoe gaat, zien hem zodra zijn Owner hem daar publiceert.',
    );
    expect(screen.getByRole('button', { name: 'Uit Credit leads halen' })).toBeTruthy();
  });
});
