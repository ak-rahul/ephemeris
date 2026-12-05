import type { Camera } from 'three';
import { Matrix4 } from 'three';
import { EARTH_POLAR_RATIO } from './orbit/constants';
import type { Swarm } from './swarm';

const viewProj = new Matrix4();

/**
 * Index of the visible satellite nearest to a screen point, within
 * `radiusPx`, skipping any hidden behind the Earth. Projects every point on
 * the CPU: ~15k points costs well under a millisecond and, unlike a
 * world-space raycast threshold, behaves the same at every zoom level.
 */
export function pickSatellite(
  swarm: Swarm,
  camera: Camera,
  xPx: number,
  yPx: number,
  width: number,
  height: number,
  radiusPx = 10,
): number | null {
  viewProj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  const m = viewProj.elements;
  const p = swarm.positions;
  const cx = camera.position.x;
  const cy = camera.position.y;
  const cz = camera.position.z;

  let best: number | null = null;
  let bestD2 = radiusPx * radiusPx;

  for (let i = 0; i < swarm.count; i++) {
    if (!swarm.visible[i]) continue;
    const o = i * 3;
    const x = p[o];
    const y = p[o + 1];
    const z = p[o + 2];
    if (x === 0 && y === 0 && z === 0) continue;

    const w = m[3] * x + m[7] * y + m[11] * z + m[15];
    if (w <= 0) continue;
    const sx = ((m[0] * x + m[4] * y + m[8] * z + m[12]) / w + 1) * 0.5 * width;
    const sy = (1 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / w) * 0.5 * height;
    const d2 = (sx - xPx) ** 2 + (sy - yPx) ** 2;
    if (d2 >= bestD2) continue;
    if (occludedByEarth(cx, cy, cz, x, y, z)) continue;
    best = i;
    bestD2 = d2;
  }
  return best;
}

/**
 * Does the segment camera -> point pass through the Earth? The ellipsoid is
 * stretched back into a unit sphere along the polar (y) axis first; the
 * Earth's spin is about that axis, so its rotation does not matter here.
 */
export function occludedByEarth(cx: number, cy: number, cz: number, x: number, y: number, z: number) {
  const k = 1 / EARTH_POLAR_RATIO;
  const cyk = cy * k;
  const dx = x - cx;
  const dy = (y - cy) * k;
  const dz = z - cz;
  const a = dx * dx + dy * dy + dz * dz;
  const b = 2 * (cx * dx + cyk * dy + cz * dz);
  const c = cx * cx + cyk * cyk + cz * cz - 1;
  const disc = b * b - 4 * a * c;
  if (disc <= 0) return false;
  const t = (-b - Math.sqrt(disc)) / (2 * a);
  return t > 0 && t < 1;
}
