import { describe, expect, it } from 'vitest';
import { ISS_2008 } from './fixtures';
import { apparentMagnitude, formatMagnitude, peakMagnitude, standardMagnitude } from './magnitude';
import { ommToSatrec } from './omm';
import { predictPasses } from './passes';

describe('apparentMagnitude', () => {
  it('is the standard magnitude at 1000 km, half lit', () => {
    expect(apparentMagnitude(-1.8, 1000, Math.PI / 2)).toBeCloseTo(-1.8, 9);
  });

  it('brightens with nearness and a fuller phase', () => {
    // Half the range is a quarter the area: 1.5 magnitudes brighter.
    expect(apparentMagnitude(0, 500, Math.PI / 2)).toBeCloseTo(-1.505, 3);
    // Fully lit is pi times brighter than half lit: 1.24 magnitudes.
    expect(apparentMagnitude(0, 1000, 0)).toBeCloseTo(-1.243, 3);
    expect(apparentMagnitude(0, 1000, 2.5)).toBeGreaterThan(apparentMagnitude(0, 1000, 1));
  });
});

describe('peakMagnitude', () => {
  it('puts a visible ISS pass where observers see it', () => {
    const satrec = ommToSatrec(ISS_2008.omm)!;
    const london = { latDeg: 51.48, lonDeg: -0.01, altKm: 0 };
    const passes = predictPasses(satrec, london, Date.UTC(2008, 8, 20, 12), 5 * 86_400_000, { maxPasses: 80 });
    const visible = passes.filter((p) => p.visibility === 'visible');
    expect(visible.length).toBeGreaterThan(0);
    const mags = visible.map((p) => peakMagnitude(satrec, london, standardMagnitude(25544)!, p)!);
    // The best near -4; a pass seen only backlit, at the edge of the shadow, much fainter.
    expect(Math.min(...mags)).toBeGreaterThan(-4.5);
    expect(Math.min(...mags)).toBeLessThan(-3.5);
    expect(Math.max(...mags)).toBeLessThan(3);
  });

  it('has nothing to say about a pass that cannot be seen', () => {
    const satrec = ommToSatrec(ISS_2008.omm)!;
    const london = { latDeg: 51.48, lonDeg: -0.01, altKm: 0 };
    const passes = predictPasses(satrec, london, Date.UTC(2008, 8, 20, 12), 2 * 86_400_000);
    const unseen = passes.find((p) => p.visibility !== 'visible')!;
    expect(peakMagnitude(satrec, london, -1.8, unseen)).toBeNull();
  });
});

it('formats with a true minus sign', () => {
  expect(formatMagnitude(-3.62)).toBe('−3.6');
  expect(formatMagnitude(1.25)).toBe('1.3');
  expect(formatMagnitude(-0.01)).toBe('0.0');
});
