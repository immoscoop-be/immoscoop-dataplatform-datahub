import { fireEvent, render, screen, within } from '@testing-library/svelte';
import { describe, expect, it, vi } from 'vitest';
import SqlEditor, { TEMPLATES, writtenAs } from './SqlEditor.svelte';

const content = () => screen.getByRole('textbox', { name: 'SQL' });

describe('the SQL editor', () => {
  it('runs the query with Cmd+Enter, or Ctrl+Enter, as its button does (DEC-UX-142)', async () => {
    const onrun = vi.fn();
    render(SqlEditor, { value: 'select 1', suggestions: [], label: 'SQL', onrun });
    await fireEvent.keyDown(content(), { key: 'Enter', ctrlKey: true });
    expect(onrun).toHaveBeenCalledTimes(1);
  });

  it('offers its templates among the suggestions, marked as such (DEC-UX-141)', async () => {
    render(SqlEditor, { value: '', suggestions: [], label: 'SQL' });
    const editor = content();
    editor.focus();
    // Ctrl+Space asks for the suggestions, as typing does.
    await fireEvent.keyDown(editor, { key: ' ', code: 'Space', ctrlKey: true });
    const listed = await vi.waitFor(() => {
      const options = [...document.querySelectorAll('.cm-tooltip-autocomplete li')].map((option) => option.textContent ?? '');
      expect(options.some((option) => option.startsWith('where true and'))).toBe(true);
      return options;
    });
    expect(listed.filter((option) => option.endsWith('Sjabloon')).map((option) => option.replace('Sjabloon', ''))).toEqual(['count(*) as …Count', 'final as … order by', 'select … from … where true', 'where false or', 'where true and', 'with … as']);
    // "select … from" ends on where true, so that every condition after it starts with and (DEC-UX-244).
    expect(TEMPLATES.find((template) => template.label.startsWith('select'))?.template).toBe('select\n    ${}\nfrom\n    ${}\nwhere\n    true${}');
  });

  it('proposes count(*) as …Count on count(*, with the name before Count to type (DEC-UX-235)', async () => {
    render(SqlEditor, { value: 'select\n    count(*', suggestions: [], label: 'SQL' });
    const editor = content();
    editor.focus();
    await fireEvent.keyDown(editor, { key: 'End', code: 'End', ctrlKey: true });
    await fireEvent.keyDown(editor, { key: ' ', code: 'Space', ctrlKey: true });
    const options = await vi.waitFor(() => {
      const listed = [...document.querySelectorAll('.cm-tooltip-autocomplete li')];
      expect(listed.length).toBe(1);
      return listed;
    });
    expect(options[0]?.textContent).toBe('count(*) as …CountSjabloon');
    await fireEvent.mouseDown(options[0] as Element);
    expect(editor.textContent).toContain('count(*) as rowCount');
    // `row` is selected: what the User types takes its place
    expect(document.getSelection()?.toString()).toBe('row');
  });

  it('tells which word the cursor is on that Info explains, and opens it as Info does (DEC-UX-238)', async () => {
    const oncursor = vi.fn();
    const onexplain = vi.fn();
    const { component } = render(SqlEditor, {
      value: 'select\n    lead_source',
      suggestions: [{ name: 'lead_source', type: 'STRING', resource: 'Weekly', role: null, description: '', businessDescription: '' }],
      label: 'SQL',
      oncursor,
      onexplain,
    });
    const editor = content();
    editor.focus();
    expect(component.explainAtCursor()).toBe(false);
    await fireEvent.keyDown(editor, { key: 'End', code: 'End', ctrlKey: true });
    await vi.waitFor(() => expect(oncursor).toHaveBeenLastCalledWith({ kind: 'field', name: 'lead_source' }));
    expect(component.explainAtCursor()).toBe(true);
    expect(onexplain).toHaveBeenCalledWith(expect.objectContaining({ kind: 'field', name: 'lead_source' }));
    // Off the word, it says so once.
    await fireEvent.keyDown(editor, { key: 'Home', code: 'Home', ctrlKey: true });
    await vi.waitFor(() => expect(oncursor).toHaveBeenLastCalledWith(null));
  });

  it('opens nothing on a double-click, and what a selected word names only with its Info (DEC-UX-372)', async () => {
    const onexplain = vi.fn();
    const onmark = vi.fn();
    render(SqlEditor, {
      value: 'lead_source',
      suggestions: [{ name: 'lead_source', type: 'STRING', resource: 'Weekly', role: null, description: '', businessDescription: '' }],
      label: 'SQL',
      onexplain,
      onmark,
    });
    const editor = content();
    editor.focus();
    // A double-click only selects, as in any editor.
    await fireEvent.dblClick(editor);
    expect(onexplain).not.toHaveBeenCalled();
    // Selected, the field has its Info, named for what it opens; a click on it opens the field.
    await fireEvent.keyDown(editor, { key: 'a', code: 'KeyA', ctrlKey: true });
    const button = await vi.waitFor(() => {
      const found = document.querySelector<HTMLButtonElement>('.cm-info');
      expect(found?.getAttribute('aria-label')).toBe('Info over lead_source: het type en de beschrijvingen');
      return found as HTMLButtonElement;
    });
    expect(button.textContent).toBe('Info');
    await fireEvent.click(button);
    expect(onexplain).toHaveBeenCalledWith(expect.objectContaining({ kind: 'field', name: 'lead_source' }));
    expect(button.getAttribute('aria-pressed')).toBe('true');
  });

  it('starts a new line at the indent of the line above on Enter, never more or less (DEC-UX-234)', async () => {
    render(SqlEditor, { value: 'with leads as (\n    select\n        week_start,', suggestions: [], label: 'SQL' });
    const editor = content();
    editor.focus();
    await fireEvent.keyDown(editor, { key: 'End', code: 'End', ctrlKey: true });
    await fireEvent.keyDown(editor, { key: 'Enter', code: 'Enter' });
    const lines = [...editor.querySelectorAll('.cm-line')].map((line) => line.textContent);
    expect(lines).toHaveLength(4);
    expect(lines[3]).toBe('        ');
  });

  it('indents a level of 4 spaces with Tab, as Format does, and takes it back with Shift+Tab (DEC-UX-353)', async () => {
    render(SqlEditor, { value: 'select\na,', suggestions: [], label: 'SQL' });
    const editor = content();
    const lines = () => [...editor.querySelectorAll('.cm-line')].map((line) => line.textContent);
    editor.focus();
    await fireEvent.keyDown(editor, { key: 'End', code: 'End', ctrlKey: true });
    await fireEvent.keyDown(editor, { key: 'Tab', code: 'Tab' });
    expect(lines()[1]).toBe('    a,');
    // Enter keeps that level: the next field lines up under the first, as after Format.
    await fireEvent.keyDown(editor, { key: 'Enter', code: 'Enter' });
    expect(lines()[2]).toBe('    ');
    await fireEvent.keyDown(editor, { key: 'Tab', code: 'Tab', shiftKey: true });
    expect(lines()[2]).toBe('');
  });

  it('suggests the Resources of the query after from, and a new Resource that starts a new query (DEC-UX-148)', async () => {
    const onnewtable = vi.fn();
    // A table outside Data Hub that the query reads is explained, never suggested (FR-SR-62).
    const outside = { id: 'p.staging.stg_leads', name: 'stg_leads', fullName: 'p.staging.stg_leads', outside: true };
    render(SqlEditor, { value: 'select *\nfrom ', suggestions: [], label: 'SQL', tables: [{ id: 'r2', name: 'Weekly lead volume', fullName: 'p.dbt.weekly_lead_Volume' }, outside], onnewtable });
    const editor = content();
    editor.focus();
    await fireEvent.keyDown(editor, { key: 'End', code: 'End', ctrlKey: true });
    await fireEvent.keyDown(editor, { key: ' ', code: 'Space', ctrlKey: true });
    const options = await vi.waitFor(() => {
      const listed = [...document.querySelectorAll('.cm-tooltip-autocomplete li')];
      expect(listed.length).toBe(2);
      return listed;
    });
    expect(options.map((option) => option.textContent)).toEqual(['Weekly lead volumeResource', 'Nieuwe Resource…begint een nieuwe query']);
    await fireEvent.mouseDown(options[1] as Element);
    expect(onnewtable).toHaveBeenCalledTimes(1);
  });

  it('suggests every other Resource the User may use after those of the query, and starts a new query with the one picked (DEC-UX-155)', async () => {
    const onothertable = vi.fn();
    const own = { id: 'r2', name: 'Weekly lead volume', fullName: 'p.dbt.weekly_lead_Volume' };
    const other = { id: 'r5', name: 'Lead sources', fullName: 'p.dbt.lead_sources', other: true };
    render(SqlEditor, { value: 'select *\nfrom ', suggestions: [], label: 'SQL', tables: [own, other], onothertable });
    const editor = content();
    editor.focus();
    await fireEvent.keyDown(editor, { key: 'End', code: 'End', ctrlKey: true });
    await fireEvent.keyDown(editor, { key: ' ', code: 'Space', ctrlKey: true });
    const options = await vi.waitFor(() => {
      const listed = [...document.querySelectorAll('.cm-tooltip-autocomplete li')];
      expect(listed.length).toBe(2);
      return listed;
    });
    expect(options.map((option) => option.textContent)).toEqual(['Weekly lead volumeResource', 'Lead sourcesResource · nieuwe query']);
    await fireEvent.mouseDown(options[1] as Element);
    expect(onothertable).toHaveBeenCalledWith(other);
    expect(editor.textContent).toContain('`p.dbt.lead_sources`');
  });

  it('colours the SQL by kind of word, and puts a dotted line under what Info explains (DEC-UX-222, DEC-UX-223, DEC-UX-372)', async () => {
    render(SqlEditor, {
      value: "select week_start, count(*) as n\nfrom `p.dbt.weekly`\nwhere week_start >= @dateFrom and lead_source = 'web' and n > 1 and channel = @leadChannel",
      suggestions: [{ name: 'week_start', type: 'DATE', resource: 'Weekly', role: { kind: 'partition' }, description: '', businessDescription: '' }],
      parameters: [{ name: 'dateFrom', type: 'DATE', value: '2026-01-01' }],
      tables: [{ id: 'r2', name: 'Weekly', fullName: 'p.dbt.weekly' }],
      marks: [{ from: 131, to: 143, message: '@leadChannel is no Parameter', kind: 'undefined' }],
      label: 'SQL',
    });
    const explained = await vi.waitFor(() => {
      const found = [...document.querySelectorAll('.cm-explain')].map((element) => [element.textContent, element.getAttribute('title')]);
      expect(found.length).toBeGreaterThan(0);
      return found;
    });
    // A Parameter, the Resource by its table and each use of its field; not a word it does not know, nor an error.
    expect(explained).toEqual([
      ['week_start', 'Selecteer het, dan Info, voor de beschrijvingen'],
      ['`p.dbt.weekly`', 'Selecteer het, dan Info, voor de samenvatting'],
      ['week_start', 'Selecteer het, dan Info, voor de beschrijvingen'],
      ['@dateFrom', 'Selecteer het, dan Info, om deze Parameter te openen'],
    ]);
    const words = (kind: string) => [...document.querySelectorAll(`.${kind}`)].map((element) => element.textContent);
    expect(words('cm-kw')).toEqual(expect.arrayContaining(['select', 'count', 'as', 'from', 'where', 'and']));
    expect(words('cm-num')).toEqual(['1']);
    expect(words('cm-string')).toEqual(["'web'"]);
  });

  it('explains a table outside Data Hub and its columns, for what dbt and BigQuery know of them (FR-SR-62)', async () => {
    render(SqlEditor, {
      value: 'select lead_id\nfrom `p.staging.stg_leads`',
      suggestions: [],
      outsideFields: [{ name: 'lead_id', type: 'STRING', resource: 'stg_leads', role: null, description: 'Id of the lead.', businessDescription: '', outside: true }],
      tables: [{ id: 'p.staging.stg_leads', name: 'stg_leads', fullName: 'p.staging.stg_leads', outside: true }],
      label: 'SQL',
    });
    const explained = await vi.waitFor(() => {
      const found = [...document.querySelectorAll('.cm-explain')].map((element) => [element.textContent, element.getAttribute('title')]);
      expect(found.length).toBe(2);
      return found;
    });
    expect(explained).toEqual([
      ['lead_id', 'Selecteer het, dan Info, voor de beschrijvingen'],
      ['`p.staging.stg_leads`', 'Selecteer het, dan Info, voor wat dbt en BigQuery ervan weten'],
    ]);
  });

  it('opens its own find on Ctrl+F in the SQL, in place of the find of the browser, and goes through every match (DEC-UX-376, DEC-UX-378)', async () => {
    render(SqlEditor, { value: 'select\n    lead_source,\n    count(*)\nfrom leads\ngroup by lead_source', suggestions: [], label: 'SQL' });
    const editor = content();
    editor.focus();
    // The browser gets no Ctrl+F: the editor takes it.
    expect(await fireEvent.keyDown(editor, { key: 'f', code: 'KeyF', ctrlKey: true })).toBe(false);
    const bar = await screen.findByRole('search', { name: 'Zoeken in de SQL' });
    const find = screen.getByRole('textbox', { name: 'Zoeken' });
    expect(document.activeElement).toBe(find);
    const count = () => bar.querySelector('.cm-find-count')?.textContent;
    await fireEvent.input(find, { target: { value: 'lead_source' } });
    expect(count()).toBe('2 resultaten');
    await vi.waitFor(() => expect(document.querySelectorAll('.cm-searchMatch').length).toBe(2));
    // Enter and Shift+Enter go to the next and the previous match, the current one marked more strongly.
    await fireEvent.keyDown(find, { key: 'Enter', code: 'Enter' });
    expect(count()).toBe('1 van 2');
    await fireEvent.keyDown(find, { key: 'Enter', code: 'Enter' });
    expect(count()).toBe('2 van 2');
    await vi.waitFor(() => expect(document.querySelector('.cm-searchMatch-selected')?.textContent).toBe('lead_source'));
    await fireEvent.keyDown(find, { key: 'Enter', code: 'Enter', shiftKey: true });
    expect(count()).toBe('1 van 2');
    // Match case, whole word and a regular expression.
    await fireEvent.click(within(bar).getByRole('button', { name: 'Hoofdlettergevoelig' }));
    await fireEvent.input(find, { target: { value: 'LEAD_SOURCE' } });
    expect(count()).toBe('Geen resultaten');
    await fireEvent.click(within(bar).getByRole('button', { name: 'Hoofdlettergevoelig' }));
    await fireEvent.click(within(bar).getByRole('button', { name: 'Reguliere expressie' }));
    await fireEvent.input(find, { target: { value: 'lead_(' } });
    expect(count()).toBe('Geen geldige expressie');
    // Escape closes it and puts the cursor back in the SQL.
    await fireEvent.keyDown(find, { key: 'Escape', code: 'Escape' });
    expect(screen.queryByRole('search')).toBeNull();
    expect(document.activeElement).toBe(editor);
  });

  it('replaces with Ctrl+Alt+F, one match or all, each one step of Undo (DEC-UX-376, DEC-UX-378)', async () => {
    render(SqlEditor, { value: 'select lead_source, lead_source as source\nfrom leads', suggestions: [], label: 'SQL' });
    const editor = content();
    editor.focus();
    await fireEvent.keyDown(editor, { key: 'f', code: 'KeyF', ctrlKey: true, altKey: true });
    const bar = await screen.findByRole('search', { name: 'Zoeken in de SQL' });
    expect(within(bar).getByRole('button', { name: 'Vervangen verbergen' }).getAttribute('aria-expanded')).toBe('true');
    await fireEvent.input(within(bar).getByRole('textbox', { name: 'Zoeken' }), { target: { value: 'lead_source' } });
    await fireEvent.input(within(bar).getByRole('textbox', { name: 'Vervangen door' }), { target: { value: 'leadSource' } });
    // Replace goes to the first match, then replaces it and goes to the next.
    await fireEvent.click(within(bar).getByRole('button', { name: 'Vervangen' }));
    await fireEvent.click(within(bar).getByRole('button', { name: 'Vervangen' }));
    expect(editor.textContent).toBe('select leadSource, lead_source as sourcefrom leads');
    await fireEvent.click(within(bar).getByRole('button', { name: 'Alles vervangen' }));
    expect(editor.textContent).toBe('select leadSource, leadSource as sourcefrom leads');
    editor.focus();
    await fireEvent.keyDown(editor, { key: 'z', code: 'KeyZ', ctrlKey: true });
    expect(editor.textContent).toBe('select leadSource, lead_source as sourcefrom leads');
    await fireEvent.keyDown(editor, { key: 'z', code: 'KeyZ', ctrlKey: true });
    expect(editor.textContent).toBe('select lead_source, lead_source as sourcefrom leads');
  });

  it('finds in a folded CTE too, which it unfolds to show the match (DEC-UX-376)', async () => {
    const { component } = render(SqlEditor, { value: 'with leads as (\n    select\n        lead_source\n    from t\n)\nselect * from leads', suggestions: [], label: 'SQL' });
    const editor = content();
    component.foldAll();
    await vi.waitFor(() => expect(document.querySelector('.cm-fold-lines')).toBeTruthy());
    editor.focus();
    await fireEvent.keyDown(editor, { key: 'f', code: 'KeyF', ctrlKey: true });
    const find = await screen.findByRole('textbox', { name: 'Zoeken' });
    await fireEvent.input(find, { target: { value: 'lead_source' } });
    await fireEvent.keyDown(find, { key: 'Enter', code: 'Enter' });
    expect(screen.getByRole('search').querySelector('.cm-find-count')?.textContent).toBe('1 van 1');
    await vi.waitFor(() => expect(document.querySelector('.cm-fold-lines')).toBeNull());
  });

  it('has no Replace on a query the User only reads (DEC-UX-378)', async () => {
    render(SqlEditor, { value: 'select lead_source\nfrom leads', suggestions: [], label: 'SQL', readonly: true });
    const editor = content();
    editor.focus();
    await fireEvent.keyDown(editor, { key: 'f', code: 'KeyF', ctrlKey: true, altKey: true });
    const bar = await screen.findByRole('search', { name: 'Zoeken in de SQL' });
    expect(within(bar).getByRole('textbox', { name: 'Zoeken' })).toBeTruthy();
    expect(within(bar).queryByRole('textbox', { name: 'Vervangen door' })).toBeNull();
    expect(within(bar).queryByRole('button', { name: /Vervangen/ })).toBeNull();
  });

  it('knows a table as written in the SQL, in full or by its dataset, in any case', () => {
    const table = { fullName: 'Immoscoop-Dataplatform.dbt_prod.Weekly' };
    expect(writtenAs('`immoscoop-dataplatform.dbt_prod.weekly`', table)).toBe(true);
    expect(writtenAs('dbt_prod.WEEKLY', table)).toBe(true);
    expect(writtenAs('weekly', table)).toBe(false);
    expect(writtenAs('v.weekly', table)).toBe(false);
  });
});
