import { describe, expect, it } from 'vitest';
import type { Satellite } from './catalog/types';
import { countShown, orbitOf, shownBy } from './filters';
import type { OrbitClass } from './orbit/elements';

const sat = (category: string, MEAN_MOTION: number, ECCENTRICITY = 0.001) =>
  ({ category, omm: { MEAN_MOTION, ECCENTRICITY } }) as unknown as Satellite;

const iss = sat('stations', 15.5);
const gps = sat('gnss', 2.006);
const geo = sat('geo', 1.0027);
const molniya = sat('other', 2.006, 0.7);
const satellites = [iss, gps, geo, molniya];
const orbits: OrbitClass[] = satellites.map(orbitOf);

describe('orbitOf', () => {
  it('sorts satellites into their bands', () => {
    expect(orbits).toEqual(['LEO', 'MEO', 'GEO', 'HEO']);
  });
});

describe('shownBy', () => {
  it('shows everything with no filter', () => {
    const shown = shownBy(satellites, orbits, { hiddenCategories: [], hiddenOrbits: [] });
    expect(satellites.map((_, i) => shown(i))).toEqual([true, true, true, true]);
  });

  it('hides by category and by orbit together', () => {
    const shown = shownBy(satellites, orbits, { hiddenCategories: ['gnss'], hiddenOrbits: ['GEO'] });
    expect(satellites.map((_, i) => shown(i))).toEqual([true, false, false, true]);
  });
});

describe('countShown', () => {
  it('counts what the globe shows', () => {
    expect(countShown(satellites, orbits, { hiddenCategories: [], hiddenOrbits: [] })).toBe(4);
    expect(countShown(satellites, orbits, { hiddenCategories: ['stations'], hiddenOrbits: ['HEO'] })).toBe(2);
  });
});
