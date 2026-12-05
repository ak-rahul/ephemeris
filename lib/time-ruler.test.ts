import { describe, expect, it } from 'vitest';
import { offsetText, rulerTicks } from './time-ruler';

const HOUR = 3_600_000;

describe('rulerTicks', () => {
  const start = Date.UTC(2026, 11, 3, 20, 17, 7);
  const end = start + 96 * HOUR;
  const ticks = rulerTicks(start, end);

  it('marks every local hour in a 96-hour span', () => {
    // 96 hours hold 96 boundaries (97 if the span starts on one); a DST change moves it by one.
    expect(ticks.length).toBeGreaterThanOrEqual(95);
    expect(ticks.length).toBeLessThanOrEqual(98);
    for (const tick of ticks) {
      const d = new Date(tick.t);
      expect(d.getMinutes()).toBe(0);
      expect(d.getSeconds()).toBe(0);
    }
  });

  it('places ticks in order between 0 and 1', () => {
    for (let i = 0; i < ticks.length; i++) {
      expect(ticks[i].at).toBeGreaterThanOrEqual(0);
      expect(ticks[i].at).toBeLessThanOrEqual(1);
      if (i) expect(ticks[i].at).toBeGreaterThan(ticks[i - 1].at);
    }
  });

  it('calls local midnights days and every sixth hour a six', () => {
    const days = ticks.filter((t) => t.kind === 'day');
    expect(days.length).toBe(4);
    for (const t of days) expect(new Date(t.t).getHours()).toBe(0);
    for (const t of ticks.filter((t) => t.kind === 'six')) expect(new Date(t.t).getHours() % 6).toBe(0);
  });

  it('returns nothing for an empty or reversed span', () => {
    expect(rulerTicks(end, start)).toEqual([]);
    expect(rulerTicks(start, start)).toEqual([]);
    expect(rulerTicks(Number.NaN, end)).toEqual([]);
  });
});

describe('offsetText', () => {
  it('reads now within half a minute', () => {
    expect(offsetText(0)).toBe('now');
    expect(offsetText(0.005)).toBe('now');
  });
  it('gives hours on the ruler', () => {
    expect(offsetText(3.25)).toBe('+3.3 hours');
    expect(offsetText(-47.5)).toBe('−47.5 hours');
  });
  it('gives days past it', () => {
    expect(offsetText(48)).toBe('+2.0 days');
    expect(offsetText(-24 * 9.5)).toBe('−9.5 days');
  });
});
