import { describe, expect, it } from 'vitest';
import { SUN_DARK_DEG } from './orbit/passes';
import { planetState } from './orbit/planets';
import { darkSkyFrom, elongationDeg, skyObjects, sunElevationDeg, visibleSkyObjects } from './sky';

const at = (iso: string) => Date.parse(iso);
const LONDON = { latDeg: 51.48, lonDeg: 0, altKm: 0 };

describe('planets', () => {
  it('puts the outer planets opposite the Sun at their oppositions', () => {
    // Mars 2025-01-16, Saturn 2025-09-21, Jupiter 2026-01-10.
    for (const [name, iso] of [
      ['Mars', '2025-01-16T00:00:00Z'],
      ['Saturn', '2025-09-21T00:00:00Z'],
      ['Jupiter', '2026-01-10T00:00:00Z'],
    ] as const) {
      expect(elongationDeg(planetState(name, at(iso)).eciKm, at(iso)), name).toBeGreaterThan(175);
    }
  });

  it('keeps the inner planets near the Sun', () => {
    for (let d = 0; d < 400; d += 7) {
      const t = at('2026-01-01T00:00:00Z') + d * 86_400_000;
      expect(elongationDeg(planetState('Venus', t).eciKm, t)).toBeLessThan(48);
      expect(elongationDeg(planetState('Mercury', t).eciKm, t)).toBeLessThan(28.5);
    }
  });

  it('gives magnitudes in their known ranges', () => {
    const t = at('2026-06-01T00:00:00Z');
    expect(planetState('Venus', t).magnitude).toBeGreaterThan(-4.9);
    expect(planetState('Venus', t).magnitude).toBeLessThan(-3.7);
    expect(planetState('Jupiter', at('2026-01-10T00:00:00Z')).magnitude).toBeCloseTo(-2.7, 0);
    expect(planetState('Saturn', t).magnitude).toBeLessThan(1.5);
  });
});

describe('skyObjects', () => {
  it('lists the Moon and five planets, brightest first', () => {
    const objects = skyObjects(LONDON, at('2026-03-01T21:00:00Z'));
    expect(objects.map((o) => o.name).sort()).toEqual(['Jupiter', 'Mars', 'Mercury', 'Moon', 'Saturn', 'Venus']);
    expect(objects[0].name).toBe('Moon');
    for (let i = 1; i < objects.length; i++) expect(objects[i].magnitude).toBeGreaterThanOrEqual(objects[i - 1].magnitude);
  });

  it('gives the full Moon near full light and the new Moon near none', () => {
    // Full Moon 2026-03-03 11:38 UTC; new Moon 2026-03-19 01:23 UTC.
    expect(skyObjects(LONDON, at('2026-03-03T11:38:00Z')).find((o) => o.name === 'Moon')!.lit).toBeGreaterThan(0.98);
    expect(skyObjects(LONDON, at('2026-03-19T01:23:00Z')).find((o) => o.name === 'Moon')!.lit).toBeLessThan(0.02);
  });

  it('keeps only what is up and bright enough', () => {
    const objects = skyObjects(LONDON, at('2026-03-01T21:00:00Z'));
    for (const o of visibleSkyObjects(objects)) {
      expect(o.elevationDeg).toBeGreaterThanOrEqual(5);
      expect(o.magnitude).toBeLessThanOrEqual(2.5);
    }
  });
});

describe('sunElevationDeg', () => {
  it('is high at a London midsummer noon and low at midnight', () => {
    expect(sunElevationDeg(LONDON, at('2026-06-21T12:00:00Z'))).toBeGreaterThan(60);
    expect(sunElevationDeg(LONDON, at('2026-06-21T00:00:00Z'))).toBeLessThan(-10);
  });

  it('finds when the sky gets dark, and says so where it never does', () => {
    const london = { latDeg: 51.48, lonDeg: 0, altKm: 0 };
    // Noon in December: sunset near 15:52 GMT, civil dusk ends about 16:33.
    const noon = Date.parse('2026-12-05T12:00:00Z');
    const dark = darkSkyFrom(london, noon)!;
    expect(dark).toBeGreaterThan(Date.parse('2026-12-05T16:20:00Z'));
    expect(dark).toBeLessThan(Date.parse('2026-12-05T16:45:00Z'));
    expect(sunElevationDeg(london, dark)).toBeLessThanOrEqual(SUN_DARK_DEG);
    // Already dark: now.
    expect(darkSkyFrom(london, Date.parse('2026-12-05T23:00:00Z'))).toBe(Date.parse('2026-12-05T23:00:00Z'));
    // Tromsø in June: never.
    expect(darkSkyFrom({ latDeg: 69.65, lonDeg: 18.96, altKm: 0 }, Date.parse('2026-06-21T00:00:00Z'))).toBeNull();
  });
});
