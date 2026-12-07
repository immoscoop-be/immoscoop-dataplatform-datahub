import { render } from '@testing-library/svelte';
import { describe, expect, it } from 'vitest';
import { setLanguage } from '../foundations/texts.svelte.js';
import ScopeSentence from './ScopeSentence.svelte';

const FIELDS = [
  { name: 'lead_source', type: 'STRING' },
  { name: 'lead_channel', type: 'STRING' },
];

describe('ScopeSentence (DEC-UX-423, FR-RC-53)', () => {
  it('names the fields a Note is about with a comma and a space between them', () => {
    setLanguage('en');
    const { container } = render(ScopeSentence, { props: { conditions: [], about: ['lead_source', 'lead_channel'], fields: FIELDS } });
    expect(container.querySelector('p')?.textContent).toContain('about lead_source, lead_channel.');
  });
});
