import { addTexts, setLanguage } from '@datahub/ui/foundations/texts.svelte.js';
import { render, screen } from '@testing-library/svelte';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { Collection } from '../lib/catalogue.js';
import { TEXTS } from '../texts/index.js';
import CollectionForm from './CollectionForm.svelte';

beforeAll(() => {
  addTexts(TEXTS);
  setLanguage('en');
});
afterEach(() => setLanguage('en'));

const credit: Collection = {
  id: 'c-credit',
  name: 'Credit leads',
  description: 'The credit leads Immoscoop sends on.',
  intro: '',
  icon: null,
  ownerUnit: { id: 'g-credit', name: 'Credit team', email: 'credit@example.com' },
  visibility: 'public',
  clearanceStartedAt: '2026-12-11T22:00:00.000Z',
  createdAt: '2026-10-01T09:00:00.000Z',
  createdBy: 'Sam Example',
  canManage: true,
  owned: true,
  resources: [],
  folders: [],
  lensFolders: {},
  lastChange: null,
};
const groups = [{ id: 'g-credit', name: 'Credit team' }];

describe('Who sees it in Edit more, once Clearance started (FR-CO-48, DEC-UX-452)', () => {
  it('gives whoever may manage its Clearances the line with how many and the way to Who sees it', () => {
    render(CollectionForm, { collection: credit, groups, anyOwnerUnit: false, onsave: async () => 'saved' as const, oncancel: () => {}, clearance: { started: true, clearances: 8, whoSees: '/collections/c-credit/who-sees' } });
    expect(document.body.textContent).toContain('Its 8 Clearances decide who sees Credit leads, and what of it.');
    expect(screen.getByRole('link', { name: /Credit leads/ }).getAttribute('href')).toBe('/collections/c-credit/who-sees');
    expect(screen.queryByRole('radio', { name: 'Public' })).toBeNull();
  });

  it('gives whoever may change the Collection but not its Clearances the line alone, without a number or a way, and no field', () => {
    render(CollectionForm, { collection: credit, groups, anyOwnerUnit: false, onsave: async () => 'saved' as const, oncancel: () => {}, clearance: { started: true } });
    expect(document.body.textContent).toContain('Its Clearances decide who sees Credit leads, and what of it. Its Owner changes them');
    expect(screen.queryByRole('link', { name: /Credit leads/ })).toBeNull();
    expect(screen.queryByRole('radio', { name: 'Public' })).toBeNull();
  });

  it('keeps private or public before Clearance starts', () => {
    render(CollectionForm, { collection: { ...credit, clearanceStartedAt: null }, groups, anyOwnerUnit: false, onsave: async () => 'saved' as const, oncancel: () => {} });
    expect(document.body.textContent).not.toContain('decide who sees');
    expect(document.body.textContent).toContain('Public');
  });
});
