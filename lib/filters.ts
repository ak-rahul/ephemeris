import type { Satellite } from './catalog/types';
import { orbitalElements, type OrbitClass } from './orbit/elements';

/** The orbit bands the globe can be narrowed to, in order of height. */
export const ORBITS: { id: OrbitClass; label: string; hint: string }[] = [
  { id: 'LEO', label: 'Low', hint: 'Below 2,000 km: stations, Starlink, Earth imaging' },
  { id: 'MEO', label: 'Medium', hint: 'Between low and geostationary: GPS, Galileo, GLONASS, BeiDou' },
  { id: 'GEO', label: 'Geostationary', hint: 'At 35,786 km, fixed over one point of the equator' },
  { id: 'HEO', label: 'Elliptical', hint: 'Long loops far out and back, such as Molniya orbits' },
];

export function orbitOf(sat: Satellite): OrbitClass {
  return orbitalElements(sat.omm).orbitClass;
}

export interface Filter {
  hiddenCategories: readonly string[];
  hiddenOrbits: readonly OrbitClass[];
}

/**
 * A test for whether satellite i is on the globe. The sets are built once,
 * so the returned function is cheap enough to run over the whole catalogue.
 */
export function shownBy(satellites: readonly Satellite[], orbits: readonly OrbitClass[], filter: Filter) {
  const categories = new Set(filter.hiddenCategories);
  const bands = new Set(filter.hiddenOrbits);
  return (i: number) => !categories.has(satellites[i].category) && !bands.has(orbits[i]);
}

export function countShown(satellites: readonly Satellite[], orbits: readonly OrbitClass[], filter: Filter): number {
  if (!filter.hiddenCategories.length && !filter.hiddenOrbits.length) return satellites.length;
  const shown = shownBy(satellites, orbits, filter);
  let n = 0;
  for (let i = 0; i < satellites.length; i++) if (shown(i)) n++;
  return n;
}
