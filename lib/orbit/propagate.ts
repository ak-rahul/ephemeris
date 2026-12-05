import { ecfToLookAngles, eciToEcf, eciToGeodetic, gstime, propagate, type SatRec } from 'satellite.js';
import { EARTH_RADIUS_KM, RAD } from './constants';
import type { Vec3 } from './frames';
import { isInEarthShadow, sunDirectionEci } from './sun';

export type { SatRec };

export interface StateVector {
  /** ECI position, km */
  r: Vec3;
  /** ECI velocity, km/s */
  v: Vec3;
}

/**
 * SGP4 state at a time, or null if the element set fails (decayed, bad data).
 * The community decay check also rejects the meaningless positions SGP4
 * returns for objects propagated far past their re-entry.
 */
export function stateAt(satrec: SatRec, ms: number): StateVector | null {
  const pv = propagate(satrec, new Date(ms), { communityDecayCheckEnabled: true });
  if (!pv || !pv.position || !pv.velocity) return null;
  const { position: p, velocity: v } = pv;
  if (!Number.isFinite(p.x)) return null;
  return { r: [p.x, p.y, p.z], v: [v.x, v.y, v.z] };
}

export function gmstAt(ms: number): number {
  return gstime(new Date(ms));
}

export interface Telemetry {
  latDeg: number;
  lonDeg: number;
  altKm: number;
  speedKmS: number;
  sunlit: boolean;
}

export function telemetryAt(satrec: SatRec, ms: number): Telemetry | null {
  const s = stateAt(satrec, ms);
  if (!s) return null;
  const geo = eciToGeodetic({ x: s.r[0], y: s.r[1], z: s.r[2] }, gmstAt(ms));
  return {
    latDeg: geo.latitude * RAD,
    lonDeg: normalizeLonDeg(geo.longitude * RAD),
    altKm: geo.height,
    speedKmS: Math.hypot(s.v[0], s.v[1], s.v[2]),
    sunlit: !isInEarthShadow(s.r, sunDirectionEci(ms), EARTH_RADIUS_KM),
  };
}

export interface Observer {
  latDeg: number;
  lonDeg: number;
  /** height above the ellipsoid, km */
  altKm: number;
}

export interface LookAngles {
  azimuthDeg: number;
  elevationDeg: number;
  rangeKm: number;
}

export function lookAnglesFromEci(observer: Observer, rEci: Vec3, gmst: number): LookAngles {
  const ecf = eciToEcf({ x: rEci[0], y: rEci[1], z: rEci[2] }, gmst);
  const look = ecfToLookAngles(
    { latitude: observer.latDeg / RAD, longitude: observer.lonDeg / RAD, height: observer.altKm },
    ecf,
  );
  return {
    azimuthDeg: (((look.azimuth * RAD) % 360) + 360) % 360,
    elevationDeg: look.elevation * RAD,
    rangeKm: look.rangeSat,
  };
}

export function lookAnglesAt(satrec: SatRec, observer: Observer, ms: number): LookAngles | null {
  const s = stateAt(satrec, ms);
  return s ? lookAnglesFromEci(observer, s.r, gmstAt(ms)) : null;
}

export function normalizeLonDeg(lon: number): number {
  return ((((lon + 180) % 360) + 360) % 360) - 180;
}
