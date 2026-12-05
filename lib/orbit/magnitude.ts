import { ecfToEci, geodeticToEcf } from 'satellite.js';
import type { Vec3 } from './frames';
import type { Pass } from './passes';
import { gmstAt, stateAt, type Observer, type SatRec } from './propagate';
import { sunDirectionEci } from './sun';
import { DEG } from './constants';

/**
 * Standard magnitude: how bright an object is at 1000 km range, half lit
 * (phase angle 90 degrees). Approximate figures, set so the best passes come
 * out near what observers report: the ISS about -4, the Chinese station
 * about -2.5, Hubble about +0.5. Other objects have no figure here and get
 * no estimate.
 */
const STANDARD_MAGNITUDE = new Map<number, number>([
  [25544, -1.3], // ISS (ZARYA)
  [48274, 0], // CSS (TIANHE)
  [20580, 2.5], // HST
]);

export function standardMagnitude(noradId: number): number | undefined {
  return STANDARD_MAGNITUDE.get(noradId);
}

/**
 * Apparent magnitude of a satellite modelled as a diffuse sphere, given its
 * standard magnitude, its range and the phase angle (Sun-satellite-observer):
 * 0 is fully lit, as the Moon at full; pi is lit from behind.
 */
export function apparentMagnitude(standard: number, rangeKm: number, phaseRad: number): number {
  const lit = Math.sin(phaseRad) + (Math.PI - phaseRad) * Math.cos(phaseRad);
  return standard + 5 * Math.log10(rangeKm / 1000) - 2.5 * Math.log10(Math.max(lit, 1e-6));
}

/** The observer's position in the inertial frame, km. */
function observerEci(observer: Observer, gmst: number): Vec3 {
  const ecf = geodeticToEcf({ latitude: observer.latDeg * DEG, longitude: observer.lonDeg * DEG, height: observer.altKm });
  const eci = ecfToEci(ecf, gmst);
  return [eci.x, eci.y, eci.z];
}

/** Apparent magnitude at one moment, or null if the element set fails. */
export function magnitudeAt(satrec: SatRec, observer: Observer, standard: number, ms: number): number | null {
  const s = stateAt(satrec, ms);
  if (!s) return null;
  const o = observerEci(observer, gmstAt(ms));
  const toObs: Vec3 = [o[0] - s.r[0], o[1] - s.r[1], o[2] - s.r[2]];
  const range = Math.hypot(...toObs);
  const sun = sunDirectionEci(ms);
  const cos = (toObs[0] * sun[0] + toObs[1] * sun[1] + toObs[2] * sun[2]) / range;
  return apparentMagnitude(standard, range, Math.acos(Math.max(-1, Math.min(1, cos))));
}

/**
 * The brightest the satellite gets while it can be seen on a pass, or null
 * when the pass is not naked-eye visible.
 */
export function peakMagnitude(satrec: SatRec, observer: Observer, standard: number, pass: Pass, stepMs = 5000): number | null {
  if (pass.visibleFrom == null || pass.visibleUntil == null) return null;
  let best: number | null = null;
  // The visible window is sampled every 10 s; its edges are good to that.
  for (let t = pass.visibleFrom; t <= pass.visibleUntil; t += stepMs) {
    const m = magnitudeAt(satrec, observer, standard, t);
    if (m !== null && (best === null || m < best)) best = m;
  }
  return best;
}

/** "−3.6": a magnitude as printed, with a true minus sign. */
export function formatMagnitude(m: number): string {
  const s = Math.abs(m) < 0.05 ? '0.0' : m.toFixed(1);
  return s.replace('-', '−');
}
