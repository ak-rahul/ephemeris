import { describe, expect, it } from 'vitest';
import { classifyOrbit, orbitalElements } from './elements';
import { GOES_16, ISS_2008 } from './fixtures';
import { tleChecksumValid } from './tle';

describe('tleChecksumValid', () => {
  it('accepts valid lines', () => {
    for (const line of [...ISS_2008.tle, ...GOES_16.tle]) expect(tleChecksumValid(line)).toBe(true);
  });

  it('rejects a corrupted line', () => {
    expect(tleChecksumValid(ISS_2008.tle[1].replace('51.6416', '51.6417'))).toBe(false);
  });

  it('rejects truncated lines', () => {
    expect(tleChecksumValid(ISS_2008.tle[0].slice(0, 60))).toBe(false);
  });
});

describe('orbitalElements', () => {
  it('derives orbit shape for the ISS', () => {
    const el = orbitalElements(ISS_2008.omm);
    expect(el.inclinationDeg).toBeCloseTo(51.6416, 4);
    expect(el.eccentricity).toBeCloseTo(0.0006703, 7);
    expect(el.periodMin).toBeCloseTo(91.6, 1);
    expect(el.perigeeKm).toBeGreaterThan(330);
    expect(el.apogeeKm).toBeLessThan(370);
    expect(el.orbitClass).toBe('LEO');
  });

  it('classifies a geostationary satellite', () => {
    const el = orbitalElements(GOES_16.omm);
    expect(el.orbitClass).toBe('GEO');
    expect(el.periodMin).toBeCloseTo(1436, 0);
  });

  it('classifies other orbits', () => {
    expect(classifyOrbit(26_560, 0.01, 20_400)).toBe('MEO');
    expect(classifyOrbit(26_600, 0.74, 39_800)).toBe('HEO');
  });
});
