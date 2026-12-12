import { addTexts, setLanguage } from '@datahub/ui/foundations/texts.svelte.js';
import { render, screen, waitFor } from '@testing-library/svelte';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { Problem } from '../lib/query.js';
import { TEXTS } from '../texts/index.js';
import ShowSqlSheet from './ShowSqlSheet.svelte';

beforeAll(() => {
  addTexts(TEXTS);
  setLanguage('en');
});

const LINES = ['-- Written by Data Hub', 'with leads as (select lead_id from `p.d.leads`)', '-- Your SQL', 'select lead_id', 'from leads'];

describe('Show SQL (FR-SR-85, DEC-UX-446)', () => {
  it('shows what Data Hub sends to BigQuery, read only, with BigQuery’s line numbers and the User’s', async () => {
    const lines = LINES.map((text, index) => ({ bigQuery: index + 1, yours: index >= 3 ? index - 2 : null, text }));
    render(ShowSqlSheet, { load: async () => ({ kind: 'sql' as const, sql: { sql: LINES.join('\n'), offset: 3, lines, ctes: [] } }), said: () => '', onclose: vi.fn() });
    const table = await screen.findByRole('table', { name: 'The SQL Data Hub sends' });
    const rows = [...table.querySelectorAll('[role="row"]')].map((row) => [...row.querySelectorAll('[role="cell"]')].map((cell) => cell.textContent));
    expect(rows.slice(1)).toEqual([
      ['1', '', '-- Written by Data Hub'],
      ['2', '', 'with leads as (select lead_id from `p.d.leads`)'],
      ['3', '', '-- Your SQL'],
      ['4', '1', 'select lead_id'],
      ['5', '2', 'from leads'],
    ]);
    expect(screen.getByText('Read only')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Copy/ })).toBeTruthy();
  });

  it('says why Data Hub writes no SQL while a Source CTE asks more than the User gets', async () => {
    const problem = { kind: 'clearance', resource: { id: 'r1', displayName: 'Leads' }, source: 'leads', reason: 'field', field: 'email', asked: 'view', gets: 'masked', started: true } as Problem;
    render(ShowSqlSheet, { load: async () => ({ kind: 'refused' as const, problems: [problem] }), said: () => 'It asks email as is; you get it masked.', onclose: vi.fn() });
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Data Hub writes no SQL for you now:'));
    expect(screen.getByRole('alert').textContent).toContain('It asks email as is; you get it masked.');
    expect(screen.queryByRole('button', { name: /Copy/ })).toBeNull();
  });
});
