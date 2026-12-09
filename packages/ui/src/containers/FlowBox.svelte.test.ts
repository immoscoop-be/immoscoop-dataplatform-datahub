import { fireEvent, render, screen, within } from '@testing-library/svelte';
import { createRawSnippet } from 'svelte';
import { describe, expect, it, vi } from 'vitest';
import FlowBox, { type FlowStep } from './FlowBox.svelte';

const step = (id: string, number: number | undefined, done: boolean, extra: Partial<FlowStep> = {}): FlowStep => ({
  id,
  name: `Step ${id}`,
  said: done ? `${id} is done` : `${id} is missing`,
  done,
  ...(number === undefined ? { icon: 'globe-simple-fill' as const } : { number }),
  warn: !done,
  what: `What of ${id}`,
  why: `Why of ${id}`,
  how: `How of ${id}`,
  go: `Go to ${id}`,
  ...extra,
});
const STEPS = [step('a', 1, true), step('b', 2, false, { card: { number: 'K5.16', title: 'Pitfalls' }, here: true }), step('c', 3, false), step('end', undefined, false)];

function box(props: Partial<Parameters<typeof render<typeof FlowBox>>[1] & object> = {}) {
  const handlers = { onstep: vi.fn(), oncard: vi.fn(), onobject: vi.fn(), onminimize: vi.fn(), onclose: vi.fn() };
  render(FlowBox, { title: 'Describe and publish', object: { label: 'Weekly lead volume' }, steps: STEPS, now: 'b', progress: '1 of 3 done', foot: 'Two to go.', ...handlers, ...props });
  return handlers;
}

describe('a Flow Box (DEC-UX-299)', () => {
  it('names its flow and its object, with its progress, and opens on the step to do now with Why, What and How, in that order (DEC-UX-334)', () => {
    box();
    const aside = within(screen.getByRole('complementary', { name: 'Describe and publish · Weekly lead volume' }));
    expect(aside.getByText('1 of 3 done')).toBeTruthy();
    expect(aside.getByRole('button', { name: /^Step b/ }).getAttribute('aria-expanded')).toBe('true');
    expect(aside.getByRole('button', { name: /^Step a/ }).getAttribute('aria-expanded')).toBe('false');
    expect(aside.getByText('Why of b')).toBeTruthy();
    const terms = [...(aside.getByText('Why of b').closest('dl')?.querySelectorAll('dt') ?? [])].map((term) => term.textContent);
    expect(terms).toHaveLength(3);
    expect(aside.getByText('Why of b').previousElementSibling?.textContent).toBe(terms[0]);
    expect(aside.getByText('Open op de pagina')).toBeTruthy();
    expect(aside.getByText('Two to go.')).toBeTruthy();
  });

  it('is a guide: a step leads to its place, its card opens, and the object is a way back (DEC-UX-303)', async () => {
    const handlers = box();
    await fireEvent.click(screen.getByRole('button', { name: /Go to b/ }));
    expect(handlers.onstep).toHaveBeenCalledWith(expect.objectContaining({ id: 'b' }));
    await fireEvent.click(screen.getByRole('button', { name: /K5\.16/ }));
    expect(handlers.oncard).toHaveBeenCalledWith('K5.16');
    await fireEvent.click(screen.getByRole('button', { name: 'Weekly lead volume' }));
    expect(handlers.onobject).toHaveBeenCalled();
  });

  it('opens another step by a click, and folds it again', async () => {
    box();
    const row = screen.getByRole('button', { name: /^Step c/ });
    await fireEvent.click(row);
    expect(row.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByRole('button', { name: /^Step b/ }).getAttribute('aria-expanded')).toBe('false');
    await fireEvent.click(row);
    expect(row.getAttribute('aria-expanded')).toBe('false');
  });

  it('minimizes to a strip with its progress, which maximizes it again; and closes (DEC-UX-301, DEC-UX-302)', async () => {
    const handlers = box();
    await fireEvent.click(screen.getByRole('button', { name: 'Minimaliseren' }));
    expect(handlers.onminimize).toHaveBeenCalledWith(true);
    await fireEvent.click(screen.getByRole('button', { name: 'Sluiten' }));
    expect(handlers.onclose).toHaveBeenCalled();
  });

  it('as a strip, counts the steps done and opens again', async () => {
    const handlers = box({ minimized: true });
    const strip = within(screen.getByRole('complementary', { name: 'Describe and publish · Weekly lead volume · 1 of 3 done' }));
    expect(strip.getByText('1')).toBeTruthy();
    await fireEvent.click(strip.getByRole('button', { name: 'Maximaliseren' }));
    expect(handlers.onminimize).toHaveBeenCalledWith(false);
  });

  it('says once that the flow is through, in place of its steps', () => {
    box({ ended: createRawSnippet(() => ({ render: () => '<p>Published and confirmed</p>' })) });
    expect(screen.getByText('Published and confirmed')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Step a/ })).toBeNull();
  });
});

describe('a Flow Box of a flow in groups, with steps still coming (DEC-UX-327)', () => {
  const GROUPED: FlowStep[] = [
    step('a', 1, true, { group: 'Basis', tag: { text: 'As expected', tone: 'healthy' }, said: 'One row per week' }),
    step('b', 2, false, { group: 'Basis', coming: true, warn: false, said: 'Coming', why: undefined, how: undefined }),
    step('c', 3, false, { group: 'Gaps' }),
  ];

  it('names each group once, above its first step, with its own mark', () => {
    box({ steps: GROUPED, now: 'c', icon: 'binoculars-fill' });
    const aside = screen.getByRole('complementary', { name: 'Describe and publish · Weekly lead volume' });
    expect([...aside.querySelectorAll('li.group')].map((group) => group.textContent)).toEqual(['Basis', 'Gaps']);
    expect(aside.querySelector('.mark')?.innerHTML).not.toBe('');
  });

  it('says a step done with its tag, and a step still coming quieter, its number dashed, and counted', async () => {
    box({ steps: GROUPED, now: 'c' });
    const done = screen.getByRole('button', { name: /^Step a/ });
    expect(done.querySelector('.tag.healthy')?.textContent).toBe('As expected');
    const coming = screen.getByRole('button', { name: /^Step b/ });
    expect(coming.textContent).toContain('komt eraan');
    expect(coming.querySelector('.num.coming')?.textContent).toBe('2');
    expect(document.querySelectorAll('.bar span')).toHaveLength(3);
    expect(document.querySelectorAll('.bar span.coming')).toHaveLength(1);
    // Without a why and a how, it says what it asks only.
    await fireEvent.click(coming);
    const detail = document.getElementById('flow-step-b') as HTMLElement;
    expect(within(detail).getByText('What of b')).toBeTruthy();
    expect(within(detail).queryByText('Waarom')).toBeNull();
    expect(within(detail).queryByText('Hoe')).toBeNull();
  });

  it('as a strip, dashes the dot of a step still coming', () => {
    box({ steps: GROUPED, now: 'c', minimized: true });
    expect(document.querySelectorAll('.dots li.coming')).toHaveLength(1);
    expect(document.querySelectorAll('.dots li.done')).toHaveLength(1);
  });
  it('says a second line under what a step holds, when it is given one (DEC-UX-433)', () => {
    box({ steps: [step('a', 1, true, { also: 'Visible to colleagues: 5 of 8 fields.' }), step('b', 2, false)] });
    const line = screen.getByText('Visible to colleagues: 5 of 8 fields.');
    expect(line.closest('button')?.textContent).toMatch(/Step a.*a is done.*Visible to colleagues: 5 of 8 fields\./s);
    expect(within(screen.getByRole('button', { name: /^Step b/ })).queryByText(/Visible to colleagues/)).toBeNull();
  });
});
