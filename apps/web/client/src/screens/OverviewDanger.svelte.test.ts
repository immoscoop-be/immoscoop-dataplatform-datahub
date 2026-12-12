import { addTexts, setLanguage } from '@datahub/ui/foundations/texts.svelte.js';
import { render } from '@testing-library/svelte';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { ResourceDetail } from '../lib/catalogue.js';
import { TEXTS } from '../texts/index.js';
import OverviewDanger from './OverviewDanger.svelte';

beforeAll(() => {
  addTexts(TEXTS);
  setLanguage('en');
});
afterEach(() => setLanguage('en'));

const resource = (published: boolean) =>
  ({ id: 'r-weekly', displayName: 'Weekly lead volume', published, withdrawn: false, deprecated: false, deprecation: null }) as unknown as ResourceDetail;

function danger(published: boolean, mode: { collection?: string; later?: string } = { collection: 'Credit leads' }) {
  render(OverviewDanger, {
    resource: resource(published),
    others: [],
    deprecates: false,
    collection: mode.collection ?? null,
    later: mode.later ?? null,
    ondeprecate: async () => true,
    onundeprecate: async () => true,
    onremove: async () => true,
  });
}

describe('Remove from the Collection in the Danger zone (DEC-PL-44, FR-CO-43, OP-UX-194)', () => {
  it('says before a published Resource is taken out that it loses its Publication', () => {
    danger(true);
    expect(document.body.textContent).toContain('It loses its Publication: colleagues of the Collection it goes to see it once its Owner publishes it there.');
  });

  it('says it to its Owner Unit too, who reads that only the Data Team takes it out now', () => {
    danger(true, { later: 'Credit leads' });
    expect(document.body.textContent).toContain('It loses its Publication:');
    expect(document.body.textContent).toContain('only the Data Team takes it out of Credit leads now');
  });

  it('goes without that line for a Resource not published', () => {
    danger(false);
    expect(document.body.textContent).toContain('It leaves Credit leads and its folder:');
    expect(document.body.textContent).not.toContain('Publication');
  });

  it('says so in Dutch too', () => {
    setLanguage('nl');
    danger(true);
    expect(document.body.textContent).toContain(
      'Hij verliest zijn Publicatie: collega’s van de Collection waar hij naartoe gaat, zien hem zodra zijn Owner hem daar publiceert.',
    );
  });
});
