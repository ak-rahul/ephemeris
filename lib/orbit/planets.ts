import { AU_KM, DEG } from './constants';
import type { Vec3 } from './frames';
import { julianDate } from './sun';

export type PlanetName = 'Mercury' | 'Venus' | 'Mars' | 'Jupiter' | 'Saturn';

/**
 * Keplerian elements and their rates per Julian century, from E. M.
 * Standish, "Keplerian Elements for Approximate Positions of the Major
 * Planets" (JPL), table 1, valid 1800-2050: a (au), e, I, L, long. of
 * perihelion, long. of the ascending node (degrees), on the J2000 ecliptic.
 * Good to a few arcminutes for the inner planets and Jupiter, about ten for
 * Saturn: far finer than the eye needs to find them.
 */
const ELEMENTS: Record<PlanetName | 'Earth', [number, number][]> = {
  Mercury: [
    [0.38709927, 0.00000037],
    [0.20563593, 0.00001906],
    [7.00497902, -0.00594749],
    [252.2503235, 149472.67411175],
    [77.45779628, 0.16047689],
    [48.33076593, -0.12534081],
  ],
  Venus: [
    [0.72333566, 0.0000039],
    [0.00677672, -0.00004107],
    [3.39467605, -0.0007889],
    [181.9790995, 58517.81538729],
    [131.60246718, 0.00268329],
    [76.67984255, -0.27769418],
  ],
  // The Earth-Moon barycentre: within 5,000 km of the Earth, nothing at planetary distances.
  Earth: [
    [1.00000261, 0.00000562],
    [0.01671123, -0.00004392],
    [-0.00001531, -0.01294668],
    [100.46457166, 35999.37244981],
    [102.93768193, 0.32327364],
    [0, 0],
  ],
  Mars: [
    [1.52371034, 0.00001847],
    [0.0933941, 0.00007882],
    [1.84969142, -0.00813131],
    [-4.55343205, 19140.30268499],
    [-23.94362959, 0.44441088],
    [49.55953891, -0.29257343],
  ],
  Jupiter: [
    [5.202887, -0.00011607],
    [0.04838624, -0.00013253],
    [1.30439695, -0.00183714],
    [34.39644051, 3034.74612775],
    [14.72847983, 0.21252668],
    [100.47390909, 0.20469106],
  ],
  Saturn: [
    [9.53667594, -0.0012506],
    [0.05386179, -0.00050991],
    [2.48599187, 0.00193609],
    [49.95424423, 1222.49362201],
    [92.59887831, -0.41897216],
    [113.66242448, -0.28867794],
  ],
};

export const PLANETS: PlanetName[] = ['Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'];

const OBLIQUITY_J2000 = 23.43928 * DEG;
/** General precession in ecliptic longitude, degrees per Julian century. */
const PRECESSION_DEG = 1.396971;

const centuries = (ms: number) => (julianDate(ms) - 2_451_545.0) / 36_525;

/** Heliocentric position on the ecliptic of date, au. */
function heliocentric(name: PlanetName | 'Earth', ms: number): Vec3 {
  const t = centuries(ms);
  const [a, e, i, L, peri, node] = ELEMENTS[name].map(([v, rate]) => v + rate * t);
  const I = i * DEG;
  const omega = (peri - node) * DEG;
  const Omega = node * DEG;
  const M = ((((L - peri) % 360) + 540) % 360) - 180;
  // Kepler's equation by Newton's method, from E = M.
  let E = M * DEG;
  for (let k = 0; k < 8; k++) E -= (E - e * Math.sin(E) - M * DEG) / (1 - e * Math.cos(E));
  const xp = a * (Math.cos(E) - e);
  const yp = a * Math.sqrt(1 - e * e) * Math.sin(E);
  const [cw, sw, cO, sO, cI, sI] = [Math.cos(omega), Math.sin(omega), Math.cos(Omega), Math.sin(Omega), Math.cos(I), Math.sin(I)];
  const x = (cw * cO - sw * sO * cI) * xp + (-sw * cO - cw * sO * cI) * yp;
  const y = (cw * sO + sw * cO * cI) * xp + (-sw * sO + cw * cO * cI) * yp;
  const z = sw * sI * xp + cw * sI * yp;
  // From the J2000 equinox to that of date: a turn about the ecliptic pole.
  const p = PRECESSION_DEG * t * DEG;
  return [x * Math.cos(p) - y * Math.sin(p), x * Math.sin(p) + y * Math.cos(p), z];
}

/** Ecliptic to equatorial axes. */
function toEquatorial([x, y, z]: Vec3): Vec3 {
  const c = Math.cos(OBLIQUITY_J2000);
  const s = Math.sin(OBLIQUITY_J2000);
  return [x, c * y - s * z, s * y + c * z];
}

export interface PlanetState {
  name: PlanetName;
  /** Geocentric, equatorial frame of date (the frame satellites are in), km. */
  eciKm: Vec3;
  /** Apparent visual magnitude: lower is brighter. */
  magnitude: number;
  /** Distance from the Earth, au. */
  distanceAu: number;
}

/** Visual magnitude: H, then a phase term in the phase angle i, degrees (Astronomical Almanac). */
function magnitude(name: PlanetName, r: number, delta: number, i: number): number {
  const base = 5 * Math.log10(r * delta);
  switch (name) {
    case 'Mercury':
      return -0.42 + base + 0.038 * i - 0.000273 * i ** 2 + 0.000002 * i ** 3;
    case 'Venus':
      return -4.4 + base + 0.0009 * i + 0.000239 * i ** 2 - 0.00000065 * i ** 3;
    case 'Mars':
      return -1.52 + base + 0.016 * i;
    case 'Jupiter':
      return -9.4 + base + 0.005 * i;
    case 'Saturn':
      // The rings add up to a magnitude; left out, so Saturn may be a little brighter than said.
      return -8.88 + base;
  }
}

export function planetState(name: PlanetName, ms: number): PlanetState {
  const p = heliocentric(name, ms);
  const earth = heliocentric('Earth', ms);
  const g: Vec3 = [p[0] - earth[0], p[1] - earth[1], p[2] - earth[2]];
  const r = Math.hypot(...p);
  const delta = Math.hypot(...g);
  const R = Math.hypot(...earth);
  const i = Math.acos(Math.max(-1, Math.min(1, (r * r + delta * delta - R * R) / (2 * r * delta)))) / DEG;
  const eq = toEquatorial(g);
  return {
    name,
    eciKm: [eq[0] * AU_KM, eq[1] * AU_KM, eq[2] * AU_KM],
    magnitude: magnitude(name, r, delta, i),
    distanceAu: delta,
  };
}
