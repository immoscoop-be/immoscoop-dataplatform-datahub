import { render } from '@testing-library/svelte';
import { describe, expect, it } from 'vitest';
import Gauge from './Gauge.svelte';

describe('the gauge of the Pre-flight (DEC-SR-29)', () => {
  const legend = (container: HTMLElement) => [...container.querySelectorAll('.legend span')].map((label) => label.textContent);

  it('marks the threshold to approve and the one to the Data Team', () => {
    const { container } = render(Gauge, { bytes: 340_000_000, approve: 100_000_000, request: 1_000_000_000 });
    expect(legend(container)).toEqual(['0', '100 MB', '1 GB']);
    expect(container.querySelectorAll('.mark')).toHaveLength(2);
    expect(container.querySelector('.fill')?.classList.contains('approve')).toBe(true);
  });

  it('has one mark and one label where both thresholds are one, as for a Data Admin (DEC-PL-13)', () => {
    const { container } = render(Gauge, { bytes: 1_100_000_000, approve: 1_000_000_000, request: 1_000_000_000 });
    expect(legend(container)).toEqual(['0', '1 GB']);
    expect(container.querySelectorAll('.mark')).toHaveLength(1);
    expect(container.querySelector('.fill')?.classList.contains('request')).toBe(true);
  });
});
