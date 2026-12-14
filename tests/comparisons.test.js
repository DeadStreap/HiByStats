import { describe, it, expect } from 'vitest';
import { comparisonFor } from '../src/core/comparisons.js';

describe('comparisons', () => {
  it('picks two different categories from the band for the listening time', () => {
    const picks = comparisonFor(6 * 3600000);
    expect(picks).toHaveLength(2);
    expect(picks[0].kind).not.toBe(picks[1].kind);
    expect(picks[0].count).toBeGreaterThanOrEqual(1);
    expect(picks[1].count).toBeGreaterThanOrEqual(1);
  });

  it('uses giant comparisons for giant totals', () => {
    const picks = comparisonFor(1000 * 3600000);
    expect(picks.every(p => p.hours >= 20)).toBe(true);
    expect(picks[0].kind).not.toBe(picks[1].kind);
  });

  it('never returns a fractional repeat count', () => {
    for (const hours of [0, 0.05, 1, 5, 20, 60, 200, 600, 2000]) {
      const picks = comparisonFor(hours * 3600000);
      expect(picks).toHaveLength(2);
      for (const p of picks) expect(p.count).toBeGreaterThanOrEqual(1);
    }
  });
});
