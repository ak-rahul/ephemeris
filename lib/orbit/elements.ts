import { EARTH_RADIUS_KM, MU_KM3_S2 } from './constants';
import type { Omm } from './omm';

export type OrbitClass = 'LEO' | 'MEO' | 'GEO' | 'HEO';

export interface OrbitalElements {
  inclinationDeg: number;
  raanDeg: number;
  eccentricity: number;
  argPerigeeDeg: number;
  meanMotionRevPerDay: number;
  periodMin: number;
  semiMajorAxisKm: number;
  /** Heights above the equatorial radius. */
  apogeeKm: number;
  perigeeKm: number;
  orbitClass: OrbitClass;
}

/** Classical elements and derived orbit size from an OMM's mean elements. */
export function orbitalElements(omm: Omm): OrbitalElements {
  const meanMotionRevPerDay = omm.MEAN_MOTION;
  const eccentricity = omm.ECCENTRICITY;
  const periodMin = 1440 / meanMotionRevPerDay;
  const periodS = periodMin * 60;
  const semiMajorAxisKm = Math.cbrt(MU_KM3_S2 * (periodS / (2 * Math.PI)) ** 2);
  const apogeeKm = semiMajorAxisKm * (1 + eccentricity) - EARTH_RADIUS_KM;
  const perigeeKm = semiMajorAxisKm * (1 - eccentricity) - EARTH_RADIUS_KM;

  return {
    inclinationDeg: omm.INCLINATION,
    raanDeg: omm.RA_OF_ASC_NODE,
    eccentricity,
    argPerigeeDeg: omm.ARG_OF_PERICENTER,
    meanMotionRevPerDay,
    periodMin,
    semiMajorAxisKm,
    apogeeKm,
    perigeeKm,
    orbitClass: classifyOrbit(semiMajorAxisKm, eccentricity, apogeeKm),
  };
}

export function classifyOrbit(semiMajorAxisKm: number, eccentricity: number, apogeeKm: number): OrbitClass {
  if (eccentricity > 0.25) return 'HEO';
  if (apogeeKm < 2000) return 'LEO';
  if (Math.abs(semiMajorAxisKm - 42_164) < 1_000 && eccentricity < 0.05) return 'GEO';
  return 'MEO';
}
