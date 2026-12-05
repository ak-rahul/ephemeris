import { DEG, RAD } from './orbit/constants';
import { eciDirToScene, geodeticUp, geoToScene } from './orbit/frames';
import type { Observer } from './orbit/propagate';
import { gmstAt } from './orbit/propagate';
import { isInEarthShadow, sunDirectionEci } from './orbit/sun';
import type { Swarm } from './swarm';

export interface Overhead {
  index: number;
  elevationDeg: number;
  azimuthDeg: number;
  /** In sunlight, and so can be seen against a dark sky; in Earth's shadow it cannot. */
  sunlit: boolean;
}

/**
 * Satellites above `minElevationDeg` for an observer, from the swarm's
 * current positions: observer on the WGS-84 ellipsoid with its geodetic
 * local vertical, as in ecfToLookAngles. Fast enough for ~16k satellites
 * every second.
 */
export function satellitesOverhead(swarm: Swarm, observer: Observer, t: number, minElevationDeg = 10): Overhead[] {
  // Observer position and local east/north/up axes, rotated from Earth-fixed into the scene frame.
  const theta = gmstAt(t);
  const c = Math.cos(theta);
  const s = Math.sin(theta);
  const rotY = (v: [number, number, number]): [number, number, number] => [v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c];

  const lon = observer.lonDeg * DEG;
  const o = rotY(geoToScene(observer.latDeg, observer.lonDeg, observer.altKm));
  const up = rotY(geodeticUp(observer.latDeg, observer.lonDeg));
  const east = rotY([-Math.sin(lon), 0, -Math.cos(lon)]);
  const north = [up[1] * east[2] - up[2] * east[1], up[2] * east[0] - up[0] * east[2], up[0] * east[1] - up[1] * east[0]];

  const sinMin = Math.sin(minElevationDeg * DEG);
  const sun = eciDirToScene(sunDirectionEci(t));
  const here: [number, number, number] = [0, 0, 0];
  const p = swarm.positions;
  const out: Overhead[] = [];

  for (let i = 0; i < swarm.count; i++) {
    if (!swarm.visible[i]) continue;
    const k = i * 3;
    if (p[k] === 0 && p[k + 1] === 0 && p[k + 2] === 0) continue;
    const dx = p[k] - o[0];
    const dy = p[k + 1] - o[1];
    const dz = p[k + 2] - o[2];
    const range = Math.hypot(dx, dy, dz);
    const u = (dx * up[0] + dy * up[1] + dz * up[2]) / range;
    if (u < sinMin) continue;
    const e = dx * east[0] + dy * east[1] + dz * east[2];
    const n = dx * north[0] + dy * north[1] + dz * north[2];
    here[0] = p[k];
    here[1] = p[k + 1];
    here[2] = p[k + 2];
    out.push({
      index: i,
      elevationDeg: Math.asin(u) * RAD,
      azimuthDeg: (((Math.atan2(e, n) * RAD) % 360) + 360) % 360,
      sunlit: !isInEarthShadow(here, sun, 1),
    });
  }
  return out.sort((a, b) => b.elevationDeg - a.elevationDeg);
}
