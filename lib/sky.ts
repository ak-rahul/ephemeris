import { RAD } from './orbit/constants';
import type { Vec3 } from './orbit/frames';
import { moonPositionEciKm } from './orbit/moon';
import { planetState, PLANETS } from './orbit/planets';
import { gmstAt, lookAnglesFromEci, type Observer } from './orbit/propagate';
import { sunPositionEciKm } from './orbit/sun';

/** The Moon and the naked-eye planets as seen from one place. */
export interface SkyObject {
  name: string;
  kind: 'moon' | 'planet';
  azimuthDeg: number;
  elevationDeg: number;
  /** Visual magnitude: lower is brighter. */
  magnitude: number;
  /** The Moon's lit fraction, 0 to 1. */
  lit?: number;
}

const angle = (a: Vec3, b: Vec3) =>
  Math.acos(Math.max(-1, Math.min(1, (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (Math.hypot(...a) * Math.hypot(...b)))));

/** The Moon's lit fraction from its elongation from the Sun (the phase angle is its supplement, near enough). */
function moonLit(moon: Vec3, sun: Vec3): number {
  return (1 - Math.cos(angle(moon, sun))) / 2;
}

/** Where the Moon and the five bright planets are, from the observer at `ms`, brightest first. */
export function skyObjects(observer: Observer, ms: number): SkyObject[] {
  const gmst = gmstAt(ms);
  const sun = sunPositionEciKm(ms);
  const moon = moonPositionEciKm(ms);
  const lit = moonLit(moon, sun);
  const moonLook = lookAnglesFromEci(observer, moon, gmst);
  // Allen's formula in the phase angle (about 180° less the elongation): −12.7 full, near −10 at quarter.
  const phase = 180 - angle(moon, sun) * RAD;
  const moonMag = -12.73 + 0.026 * phase + 4e-9 * phase ** 4;
  const out: SkyObject[] = [
    { name: 'Moon', kind: 'moon', azimuthDeg: moonLook.azimuthDeg, elevationDeg: moonLook.elevationDeg, magnitude: moonMag, lit },
  ];
  for (const name of PLANETS) {
    const p = planetState(name, ms);
    const look = lookAnglesFromEci(observer, p.eciKm, gmst);
    out.push({ name, kind: 'planet', azimuthDeg: look.azimuthDeg, elevationDeg: look.elevationDeg, magnitude: p.magnitude });
  }
  return out.sort((a, b) => a.magnitude - b.magnitude);
}

/** The Sun's elevation from the observer, degrees: below −6 the brighter planets show, below −12 all of them. */
export function sunElevationDeg(observer: Observer, ms: number): number {
  return lookAnglesFromEci(observer, sunPositionEciKm(ms), gmstAt(ms)).elevationDeg;
}

/** Elongation of a planet from the Sun, degrees, as seen from the Earth's centre. */
export function elongationDeg(eciKm: Vec3, ms: number): number {
  return angle(eciKm, sunPositionEciKm(ms)) * RAD;
}

/** The ones worth looking for: above the horizon and bright enough to see in a dark sky. */
export function visibleSkyObjects(objects: SkyObject[], minElevationDeg = 5): SkyObject[] {
  return objects.filter((o) => o.elevationDeg >= minElevationDeg && o.magnitude <= 2.5);
}

/** The Sun this far below the horizon leaves the sky dark enough for the planets and the brighter stars. */
export const DARK_SKY_SUN_DEG = -12;

/**
 * The first moment from `from`, within a day, when the sky is dark
 * (to five minutes): `from` itself if it already is; null where it does
 * not get dark, as near midsummer at high latitudes.
 */
export function darkSkyFrom(observer: Observer, from: number): number | null {
  const step = 5 * 60_000;
  for (let t = from; t <= from + 24 * 3_600_000; t += step) {
    if (sunElevationDeg(observer, t) < DARK_SKY_SUN_DEG) return t;
  }
  return null;
}
