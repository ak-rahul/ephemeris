import { AU_KM, DEG } from './constants';
import type { Vec3 } from './frames';

/** Julian date of a JS timestamp (ms since Unix epoch). */
export function julianDate(ms: number): number {
  return ms / 86_400_000 + 2_440_587.5;
}

/**
 * Low-precision solar position (Astronomical Almanac, ~0.01 deg accuracy for
 * 1950-2050), as a unit vector in the Earth-centred inertial frame (x toward
 * the vernal equinox, z toward the north pole).
 */
export function sunDirectionEci(ms: number): Vec3 {
  const n = julianDate(ms) - 2_451_545.0;
  const L = (280.46 + 0.9856474 * n) * DEG;
  const g = (357.528 + 0.9856003 * n) * DEG;
  const lambda = L + (1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * DEG;
  const epsilon = (23.439 - 0.0000004 * n) * DEG;
  return [Math.cos(lambda), Math.cos(epsilon) * Math.sin(lambda), Math.sin(epsilon) * Math.sin(lambda)];
}

/** Sun position in ECI, km. */
export function sunPositionEciKm(ms: number): Vec3 {
  const n = julianDate(ms) - 2_451_545.0;
  const g = (357.528 + 0.9856003 * n) * DEG;
  const distAu = 1.00014 - 0.01671 * Math.cos(g) - 0.00014 * Math.cos(2 * g);
  const d = sunDirectionEci(ms);
  return [d[0] * distAu * AU_KM, d[1] * distAu * AU_KM, d[2] * distAu * AU_KM];
}

/**
 * True when a point is inside Earth's shadow, using a cylindrical shadow
 * model (good to a few seconds at shadow entry/exit for low orbits).
 * `r` and `earthRadius` must share units; `sunDir` is a unit vector.
 */
export function isInEarthShadow(r: Vec3, sunDir: Vec3, earthRadius: number): boolean {
  const s = r[0] * sunDir[0] + r[1] * sunDir[1] + r[2] * sunDir[2];
  if (s >= 0) return false;
  const px = r[0] - s * sunDir[0];
  const py = r[1] - s * sunDir[1];
  const pz = r[2] - s * sunDir[2];
  return px * px + py * py + pz * pz < earthRadius * earthRadius;
}
